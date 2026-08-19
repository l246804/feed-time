import { describe, expect, it } from "vite-plus/test";
import { pickDefaultOption } from "./dictionary";

describe("pickDefaultOption", () => {
  it("优先选中偏好项", () => {
    expect(pickDefaultOption(["少", "中", "多", "超多"], "中")).toBe("中");
  });

  it("偏好项不存在时回退到第一项", () => {
    expect(pickDefaultOption(["少", "多"], "中")).toBe("少");
  });

  it("选项为空时使用调用方提供的兜底值", () => {
    expect(pickDefaultOption([], "中", "中")).toBe("中");
  });
});
