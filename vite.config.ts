import vue from "@vitejs/plugin-vue";
import { VarletImportResolver } from "@varlet/import-resolver";
import { nitro } from "nitro/vite";
import unocss from "unocss/vite";
import vueRouter from "vue-router/vite";
import Components from "unplugin-vue-components/vite";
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
    vueRouter({
      dts: "src/types/typed-router.d.ts",
    }),
    // ⚠️ Vue 必须放在 vueRouter 之后
    vue(),
    unocss(),
    unocssBuildCss(),
    Components({
      resolvers: [VarletImportResolver()],
      dts: "src/types/components.d.ts",
    }),
    nitro({
      serverDir: "./",
      experimental: { database: true },
      database: {
        default: {
          connector: "sqlite",
          options: {},
        },
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    hookTimeout: 120_000,
    globalSetup: ["tests/helpers/global-setup.ts"],
  },
});
