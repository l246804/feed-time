import { describe, expect, it } from "vite-plus/test";
import { syncCurrentBabyId } from "./context";

const babies = [
  { id: "a", name: "甲" },
  { id: "b", name: "乙" },
];

describe("syncCurrentBabyId", () => {
  it("存储的宝宝仍存在时沿用", () => {
    expect(syncCurrentBabyId(babies, "b")).toBe("b");
  });

  it("存储的宝宝已不存在时回退到第一个", () => {
    expect(syncCurrentBabyId(babies, "zzz")).toBe("a");
  });

  it("没有宝宝时返回 null", () => {
    expect(syncCurrentBabyId([], "a")).toBeNull();
  });
});
