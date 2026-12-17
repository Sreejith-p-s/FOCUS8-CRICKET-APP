import { defineConfig } from "vitest/config";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: [
        "src/lib/**/*.ts",
        "src/components/**/*.{ts,tsx}",
        "src/app/live/**/*.{ts,tsx}",
        "src/app/players/**/*.{ts,tsx}",
      ],
      exclude: ["**/*.spec.ts", "**/*.spec.tsx"],
      thresholds: {
        lines: 25,
        statements: 25,
      },
    },
  },
});
