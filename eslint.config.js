import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "pipeline/raw/**",
      "packages/*/data/**",
      "apps/web/ios/**",
      "apps/web/android/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
