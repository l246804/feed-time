/**
 * 从护理字典的选项里挑草稿默认值：优先偏好项，其次第一项，最后兜底。
 * 让默认选项随字典数据变化，而不是散落在组件里硬编码。
 */
export function pickDefaultOption(options: string[], preferred: string, fallback = ""): string {
  if (options.includes(preferred)) return preferred;
  return options[0] ?? fallback;
}
