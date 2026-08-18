import { loadConfig } from "@unocss/config";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createGenerator } from "unocss";
import type { HtmlTagDescriptor, Plugin } from "vite-plus";

const CSS_SOURCE_EXTENSIONS = new Set([".vue", ".ts", ".tsx", ".js", ".jsx", ".html", ".css"]);

async function collectSourceFiles(dir: string, out: string[]) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectSourceFiles(full, out);
    } else {
      const ext = entry.name.slice(entry.name.lastIndexOf("."));
      if (CSS_SOURCE_EXTENSIONS.has(ext)) out.push(full);
    }
  }
}

/**
 * vite-plus-core（rolldown 内核）不提供 vite:css-post 钩子，UnoCSS 全局构建
 * 模式无法在产物中注入生成的样式。此插件在构建期用 UnoCSS 官方 API 直接扫描
 * src 生成 uno.css 资产并注入构建后的 index.html；dev 仍走 virtual:uno.css。
 * emittedCss 是「资产已产出」的唯一事实源，链接注入与产物生成保持一致，
 * 避免产物目录命名变化时出现静默 404。
 */
export function unocssBuildCss(): Plugin {
  let emittedCss = false;
  return {
    name: "unocss:build-css",
    apply: "build",
    transformIndexHtml(): HtmlTagDescriptor[] {
      if (!emittedCss) return [];
      return [
        {
          tag: "link",
          attrs: { rel: "stylesheet", href: "/assets/uno.css" },
          injectTo: "head-prepend",
        },
      ];
    },
    async generateBundle(outputOptions) {
      emittedCss = false;
      const outDir = outputOptions.dir ?? "";
      if (!outDir.endsWith("public")) return;
      const { config } = await loadConfig(process.cwd());
      const uno = await createGenerator(config);
      const tokens = new Set<string>();
      const files: string[] = [];
      await collectSourceFiles("src", files);
      for (const file of files) {
        const code = await readFile(file, "utf8");
        await uno.applyExtractors(code, undefined, tokens);
      }
      const { css } = await uno.generate(tokens);
      if (!css) return;
      this.emitFile({ type: "asset", fileName: "assets/uno.css", source: css });
      emittedCss = true;
    },
  };
}
