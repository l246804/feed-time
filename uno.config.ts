import { defineConfig, presetIcons, presetWind3, transformerDirectives } from "unocss";

export default defineConfig({
  transformers: [transformerDirectives()],
  presets: [
    presetIcons({
      iconifyCollectionsNames: ["lucide"],
      extraProperties: {
        display: "inline-flex",
        "align-items": "center",
        "justify-content": "center",
        flex: "none",
      },
    }),
    presetWind3(),
  ],
});
