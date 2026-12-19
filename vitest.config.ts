import { defineConfig } from "vitest/config";

// Anchored to the root so a run here never picks up tests inside worktrees.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });
