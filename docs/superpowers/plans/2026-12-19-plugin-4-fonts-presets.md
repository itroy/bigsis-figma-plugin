# Step 4: Fonts, Text Styles and Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Designers pick fonts from Figma's own list, get text styles bound to the variables, and choose viewports by device name.

**Architecture:** `desiredTextStyles(tokens)` sits beside `desiredCollections(tokens)`. `planFile` and `applyFile` wrap the variable sync and add text styles, so the controller has one plan and one Apply. The panel gets the font families in a message of their own.

**Tech Stack:** As before. No new dependencies.

**Spec:** [design](../specs/2026-12-19-bigsis-figma-plugin-design.md), sections 2, 5 and 6.

## Global Constraints

- Text styles are matched by name and updated, never recreated or deleted.
- A style whose font lacks the weight is left unchanged and named, with the weight. Nothing else is blocked.
- Nothing is written before Apply.
- The panel never types in a token value. Default widths come from `DEFAULT_SETTINGS`.
- Panel text without words in the spec starts `TODO-TROY`.

## Decisions

- **Bound to variables:** family, weight, size and line height. Figma's number variables can't carry a percentage, so letter spacing is written on the style as a percentage.
- **Weight** binds to the style's `fontStyle` field, because the weight variables hold names such as "Bold".
- **A changed family with a missing weight:** the style is bound to the family variable, so it would change when the variable does. Its family and weight are unbound first, which keeps its current look. The next Apply with a font that has the weight binds it again.
- **A font missing from this computer** is reported the same way. If the family isn't changing, the binding stays.
- **One option per width.** Only the width is saved, so devices that share one share an option ("iPhone 17, iPhone 17 Pro").

## Preset widths (for Troy to approve)

Width = the maker's published pixels ÷ the display scale. Apple publishes the pixels; the scales (3 for these iPhones, 2 for iPads and MacBooks) match the point sizes in the second source.

| Mode | Option | Width | Pixels | Source |
|---|---|---|---|---|
| Mobile | iPhone 17, iPhone 17 Pro | 402 | 1206 ÷ 3 | [17](https://www.apple.com/iphone-17/specs/), [17 Pro](https://support.apple.com/en-us/125090), [points](https://useyourloaf.com/blog/iphone-17-screen-sizes/) |
| Mobile | iPhone Air | 420 | 1260 ÷ 3 | [Apple](https://www.apple.com/iphone-air/specs/), [points](https://useyourloaf.com/blog/iphone-17-screen-sizes/) |
| Mobile | iPhone 17 Pro Max | 440 | 1320 ÷ 3 | [Apple](https://www.apple.com/iphone/compare/), [points](https://useyourloaf.com/blog/iphone-17-screen-sizes/) |
| Mobile | Google Pixel 10 (default) | 412 | 1080 ÷ 2.625 = 411.4, rounded up | [Google](https://store.google.com/product/pixel_10_specs), [420 dpi in Android Studio's device list](https://android.googlesource.com/platform/tools/base/+/refs/heads/mirror-goog-studio-main/sdklib/src/main/resources/com/android/sdklib/devices/nexus.xml) |
| Mobile | Samsung Galaxy S26 | 360 | 1080 ÷ 3 | [third party only](https://www.whatismyscreensize.com/blog/android-css-viewport-sizes) |
| Tablet | default | 768 | | spec |
| Tablet | iPad mini | 756 | 1512 ÷ 2 | [Apple](https://www.apple.com/ipad-mini/specs/) (the 8.5" model; the older 8.3" one is 744) |
| Tablet | iPad, iPad Air 11" | 820 | 1640 ÷ 2 | [iPad](https://www.apple.com/ipad-11/specs/), [Air](https://www.apple.com/ipad-air/specs/) |
| Tablet | iPad Pro 13" | 1032 | 2064 ÷ 2 | [Apple](https://www.apple.com/ipad-pro/specs/) |
| Desktop | 1280, 1366, 1440 (default) | | | spec, plain widths |
| Desktop | MacBook Pro 14" | 1512 | 3024 ÷ 2 | [Apple](https://www.apple.com/macbook-pro/specs/) |
| Desktop | MacBook Pro 16" | 1728 | 3456 ÷ 2 | [Apple](https://www.apple.com/macbook-pro/specs/) |
| Wide | Full HD (default), QHD, Ultrawide | 1920, 2560, 3440 | | spec, plain widths |

**Left out until someone reads the width on a device:**

- Galaxy S26+ and S26 Ultra: Samsung publishes no width. Other sites say 384, 412 or 480 ([a](https://screensize.net/devices/galaxy-s26-ultra), [b](https://yesviz.com/devices/samsung-s26-ultra/), [c](https://www.whatismyscreensize.com/blog/android-css-viewport-sizes)).
- Galaxy Tab S10: there is no plain S10, only the [S10+ and Ultra](https://news.samsung.com/global/galaxy-tab-s10-series) and FE models, and no source gives a width for the S10+.

## Review Focus

- The saved font isn't installed on this computer: styles are named, bindings stay, variables still update.
- A designer's own style shares one of our names: it is updated in place and listed in the preview.
- A style already bound correctly while a variable changes: not listed as a style change, and not rewritten.
- One style fails to write: it is reported and the others are still written.
- Text typed in the font field that matches no font: the setting doesn't change.

## Task 1: Text style plan and apply

**Files:** modify `src/sync/desired.ts`; create `src/sync/text-styles.ts`, `src/sync/file.ts`, `tests/support/fake-text.ts`; test `tests/sync/text-styles.test.ts`

**Produces:**

- `desiredTextStyles(tokens: TokenSet): DesiredTextStyle[]`
- `planFile(api: FilePort, tokens: TokenSet, fonts: readonly FontName[]): Promise<FilePlan>` where `FilePlan = SyncPlan & { textStyles: TextStylePlan }`
- `TextStylePlan { created: string[]; changed: { name; fields }[]; missing: { name; role; family; weight }[]; unchanged: number }`
- `applyFile(api, tokens, fonts): Promise<SyncResult>`; a style failure joins `failures` under the collection "Text styles"
- `needsApply(plan: FilePlan): boolean`

The fake throws when a style is written before its font is loaded, and follows bound variables.

- [ ] Tests: a new file gets 12 styles, bound and with the right values; a second Apply writes nothing; IDs survive a baseline and font change; a missing weight leaves one style's look alone while the rest change, and binds again later; an uninstalled font keeps bindings; an unbound field is planned as that field and repaired; a failure doesn't stop the others.
- [ ] Run them, see them fail, implement, see them pass, commit.

## Task 2: Fonts through the controller and session

**Files:** modify `src/plugin/{messages,controller}.ts`, `src/code.ts`, `src/ui/session.ts`; tests in `tests/plugin`, `tests/ui`

**Produces:** `ToPanel` `{ type: "fonts"; families: string[] }`, sent after `init`; `SessionState.families?: string[]`; `Host.text`

- [ ] Tests: families arrive once each, in order; applying writes styles; counts include styles; a missing weight doesn't block Apply.
- [ ] Red, green, commit.

## Task 3: Presets

**Files:** create `src/ui/presets.ts`; test `tests/ui/presets.test.ts`

**Produces:** `presetsFor(mode: GridMode): { width: number; name?: string }[]`, default first

- [ ] Tests: the default is first for every mode; widths are unique per mode; each generates without an error at every baseline.
- [ ] Red, green, commit.

## Task 4: Panel

**Files:** create `src/ui/font-search.ts`, `src/ui/sections/font-picker.ts`; modify `sections/{fonts,viewports,changes,footer}.ts`, `copy.ts`, `styles.css`; test `tests/ui/font-search.test.ts`

**Produces:** `searchFonts(families, query, limit): string[]` (names starting with the query first), `exactFont(families, text): string | undefined`

- [ ] Font fields become a searchable list with arrow keys, Enter and Escape. Leaving the field without a match puts the chosen font back.
- [ ] Viewports get a preset menu beside the width. A width that matches no preset shows as a custom width.
- [ ] Missing weights appear under the font they belong to. Text styles appear in the change preview and the counts.
- [ ] Check screenshots in light and dark, then commit.
