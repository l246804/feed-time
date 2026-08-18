import {
  deOptimisePaths,
  IconSet,
  importDirectorySync,
  parseColors,
  runSVGO,
} from "@iconify/tools";
import { compareColors, stringToColor } from "@iconify/utils/lib/colors";
import { defineConfig, presetIcons, presetWind4, transformerDirectives } from "unocss";

/**
 * 本地 SVG 图标集加载器（对齐 h5-portal 的 unocss + iconify 方案）：
 * 将 src/assets/svg 下的 SVG 收集为 `local` 前缀图标集，
 * 颜色统一转为 currentColor，使用方式：`i-local-<文件名>`。
 */
function loadLocalIconSet(prefix: string) {
  const iconSet = new IconSet({ icons: {}, prefix });
  try {
    const loaded = importDirectorySync("src/assets/svg", {
      prefix,
      keyword(file) {
        // file => { file: 'bottle', ext: '.svg', subdir: '', path: 'src/assets/svg/' }
        return file.subdir.replace(/\/$/, "__") + file.file;
      },
    });

    loaded.forEachSync((name) => {
      const svg = loaded.toSVG(name)!;
      const blackColor = stringToColor("black")!;
      parseColors(svg, {
        defaultColor: "currentColor",
        callback: (_attr, colorStr, color) => {
          if (color) {
            if (compareColors(color, blackColor) || ["none", "current"].includes(color.type)) {
              return "currentColor";
            }
          }
          return colorStr;
        },
      });
      runSVGO(svg);
      deOptimisePaths(svg);
      loaded.fromSVG(name, svg);
    });

    return () => loaded.export();
  } catch (error) {
    console.warn(`[unocss] 本地图标集加载失败，将使用空集合：${String(error)}`);
    return () => iconSet.export();
  }
}

export default defineConfig({
  transformers: [transformerDirectives()],
  presets: [
    presetIcons({
      extraProperties: {
        display: "inline-flex",
        "align-items": "center",
        "justify-content": "center",
        flex: "none",
      },
      collections: {
        local: loadLocalIconSet("local"),
      },
    }),
    presetWind4(),
  ],
});
