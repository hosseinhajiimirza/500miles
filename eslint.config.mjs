import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  ...nextVitals,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "next-env.d.ts",
      "docs/**",
      "public/**",
      "coverage/**",
    ],
  },
];

export default config;
