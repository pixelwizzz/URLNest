/**
 * Root ESLint configuration enforcing strict TypeScript rules, JSDoc comments,
 * and Prettier compatibility across all URLNest workspaces.
 */

import js from "@eslint/js";
import tseslint from "typescript-eslint";
import jsdoc from "eslint-plugin-jsdoc";
import eslintConfigPrettier from "eslint-config-prettier";

export default tseslint.config(
  // Ignore generated artifacts, dependencies, and external skill directories.
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/coverage/**",
      ".agent/**",
      ".agents/**",
      "eslint.config.mjs",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["*/vitest.config.ts", "*/drizzle.config.ts"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      jsdoc,
    },
    rules: {
      // Disallow implicit or explicit `any`; require `unknown` with narrowing.
      "@typescript-eslint/no-explicit-any": "error",
      // Require explicit handling of Promises to avoid swallowed async errors.
      "@typescript-eslint/no-floating-promises": "error",
      // Keep unused variables clean while allowing intentional `_`-prefixed discards.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Enforce JSDoc comments on functions, classes, methods, and types per code-standard.md.
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: false,
          require: {
            FunctionDeclaration: true,
            ClassDeclaration: true,
            MethodDefinition: true,
            ArrowFunctionExpression: false,
            FunctionExpression: false,
          },
          contexts: [
            "TSInterfaceDeclaration",
            "TSTypeAliasDeclaration",
            "ExportNamedDeclaration > VariableDeclaration > VariableDeclarator[init.type='ArrowFunctionExpression']",
          ],
        },
      ],
      "jsdoc/require-description": "error",
    },
  },
  // Relax type-checked rules for plain JS config and k6 benchmark scripts.
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ["scripts/benchmarks/**/*.js"],
    languageOptions: {
      globals: {
        __ENV: "readonly",
      },
    },
  },
  // Disable formatting rules that conflict with Prettier.
  eslintConfigPrettier,
);
