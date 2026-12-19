/**
 * color.js — canonical OKLCH ramp derivation for brand colour scales.
 *
 * buildRamp(seedHex, referenceRamp) takes a new anchor colour and the ramp
 * it is replacing, and returns a full ramp where every step adopts the
 * seed's hue and chroma while keeping the lightness of the corresponding
 * step in referenceRamp. Lightness is what drives contrast, so AA
 * guarantees computed against the reference ramp survive a rebrand.
 *
 * The step in referenceRamp whose lightness is closest to the seed's own
 * becomes the anchor: its output value is the seed hex verbatim, and every
 * other step's chroma is scaled by the seed-to-anchor chroma ratio at the
 * seed's hue.
 *
 * Works the same from Node (module.exports) and the browser (the global
 * ColorRamp, via a plain <script> tag — no bundler needed).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ColorRamp = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // --- sRGB <-> OKLab -------------------------------------------------------

  function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function linearToSrgb(c) { return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }

  function hexToRgb(hex) {
    var h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) {
      var n = Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).toUpperCase();
      return n.length === 1 ? '0' + n : n;
    }).join('');
  }

  function rgbToOklab(rgb) {
    var r = srgbToLinear(rgb[0]), g = srgbToLinear(rgb[1]), b = srgbToLinear(rgb[2]);
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    ];
  }

  function oklabToRgb(lab) {
    var l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    var m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    var s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.2914855480 * lab[2], 3);
    return [
      linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    ];
  }

  function toLch(hex) {
    var lab = rgbToOklab(hexToRgb(hex));
    return { L: lab[0], C: Math.hypot(lab[1], lab[2]), h: Math.atan2(lab[2], lab[1]) };
  }

  function inGamut(rgb) {
    return rgb.every(function (v) { return v >= -0.001 && v <= 1.001; });
  }

  function fromLch(L, C, h) {
    // Reduce chroma until the colour fits in sRGB, so no step clips.
    var lo = 0, hi = C, rgb = oklabToRgb([L, C * Math.cos(h), C * Math.sin(h)]);
    if (inGamut(rgb)) return rgbToHex(rgb);
    for (var i = 0; i < 24; i++) {
      var mid = (lo + hi) / 2;
      rgb = oklabToRgb([L, mid * Math.cos(h), mid * Math.sin(h)]);
      if (inGamut(rgb)) lo = mid; else hi = mid;
    }
    return rgbToHex(oklabToRgb([L, lo * Math.cos(h), lo * Math.sin(h)]));
  }

  /**
   * Derive a full ramp from a seed colour.
   *
   * @param {string} seedHex - the new anchor colour, e.g. "#4A63F0".
   * @param {Object<string,string>} referenceRamp - step name -> hex, the
   *   ramp being replaced (e.g. a brand slot's current values). Its keys
   *   become the output ramp's steps; its per-step OKLab lightness is the
   *   template every output step preserves.
   * @returns {{ramp: Object<string,string>, anchor: string}} the derived
   *   ramp and the step name that exactly matches seedHex.
   */
  function buildRamp(seedHex, referenceRamp) {
    var steps = Object.keys(referenceRamp);
    var picked = toLch(seedHex);
    var reference = {};
    steps.forEach(function (step) { reference[step] = toLch(referenceRamp[step]); });

    // Anchor on whichever step sits closest in lightness to the picked colour.
    var anchor = steps[0];
    steps.forEach(function (step) {
      if (Math.abs(reference[step].L - picked.L) < Math.abs(reference[anchor].L - picked.L)) anchor = step;
    });

    var scale = reference[anchor].C > 0.001 ? picked.C / reference[anchor].C : 1;
    var ramp = {};
    steps.forEach(function (step) {
      ramp[step] = step === anchor
        ? seedHex.toUpperCase()
        : fromLch(reference[step].L, reference[step].C * scale, picked.h);
    });
    return { ramp: ramp, anchor: anchor };
  }

  return {
    srgbToLinear: srgbToLinear,
    linearToSrgb: linearToSrgb,
    hexToRgb: hexToRgb,
    rgbToHex: rgbToHex,
    rgbToOklab: rgbToOklab,
    oklabToRgb: oklabToRgb,
    toLch: toLch,
    fromLch: fromLch,
    buildRamp: buildRamp
  };
});
