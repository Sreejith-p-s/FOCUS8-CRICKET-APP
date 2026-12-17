import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const isWeb = /[\\/]apps[\\/]web$/i.test(process.cwd());

const typeCheckedFiles = [
  "src/**/*.ts",
  "src/**/*.tsx",
  "test/**/*.ts",
  "apps/*/src/**/*.ts",
  "apps/*/src/**/*.tsx",
  "apps/*/test/**/*.ts",
  "packages/*/src/**/*.ts",
];

const standardTsFiles = [
  "vitest.config.ts",
  "vitest.setup.ts",
  "playwright.config.ts",
  "**/vitest.config.ts",
  "**/vitest.setup.ts",
  "**/playwright.config.ts",
  "tests/**/*.ts",
];

const webFiles = isWeb
  ? ["src/**/*.ts", "src/**/*.tsx", "vitest.setup.ts"]
  : ["apps/web/**/*.ts", "apps/web/**/*.tsx"];

export default [
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/coverage/**",
      "**/node_modules/**",
      "**/next-env.d.ts",
      "cricket_scorer_codex_pack/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: typeCheckedFiles,
  })),
  {
    files: typeCheckedFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: process.cwd(),
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: standardTsFiles,
  })),
  {
    files: standardTsFiles,
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    files: webFiles,
    plugins: {
      "@next/next": nextPlugin,
      "react-hooks": reactHooks,
    },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
];
