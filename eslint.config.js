import tseslint from "typescript-eslint";

const files = [
  "src/card/**/*.{ts,tsx}",
  "src/lib/slug.ts",
  "src/lib/vcard.ts",
  "src/lib/slug.test.ts",
  "src/lib/vcard.test.ts",
  "src/erp/pages/BusinessCards.tsx",
  "src/main.tsx",
];

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**"] },
  {
    files,
    extends: [tseslint.configs.recommended],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
);
