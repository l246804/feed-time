import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import unocss from "unocss/vite";
import { defineConfig } from "vite-plus";
import { unocssBuildCss } from "./vite/unocss-build-css";

export default defineConfig({
  server: {
    host: true,
  },
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns: [
      ".agents/**",
      ".output/**",
      "src/types/typed-router.d.ts",
      "src/types/components.d.ts",
    ],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  plugins: [
    react(),
    unocss({ mode: "per-module" }),
    unocssBuildCss(),
    nitro({
      serverDir: "./server",
      experimental: { database: true },
      database: {
        default: {
          connector: "sqlite",
          options: { name: "feed-time" },
        },
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
    hookTimeout: 120_000,
    globalSetup: ["tests/helpers/global-setup.ts"],
  },
});
