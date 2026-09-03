import { describe, expect, it } from "vitest";
import {
  getLinkFreshness,
  getTreeStats,
  formatBytes,
  type FileTreeNode,
} from "~admin/views/share/detail/utils";

describe("分享详情辅助函数", () => {
  it("将一周内的检测识别为最近检测", () => {
    const result = getLinkFreshness(
      "2026-09-01T00:00:00.000Z",
      new Date("2026-09-03T12:00:00.000Z"),
    );

    expect(result).toEqual({ label: "最近检测", level: "recent" });
  });

  it("将超过三十天的检测识别为建议复检", () => {
    const result = getLinkFreshness(
      "2026-07-01T00:00:00.000Z",
      new Date("2026-09-03T12:00:00.000Z"),
    );

    expect(result).toEqual({ label: "建议复检", level: "stale" });
  });

  it("为缺失或非法时间返回尚未检测", () => {
    expect(
      getLinkFreshness(null, new Date("2026-09-03T12:00:00.000Z")),
    ).toEqual({ label: "尚未检测", level: "unknown" });
    expect(
      getLinkFreshness("not-a-date", new Date("2026-09-03T12:00:00.000Z")),
    ).toEqual({ label: "尚未检测", level: "unknown" });
  });

  it("递归统计目录和文件数量", () => {
    const root: FileTreeNode = {
      name: "根目录",
      type: "dir",
      children: [
        { name: "预告片.mp4", type: "file", size: 1024 },
        {
          name: "正片",
          type: "dir",
          children: [{ name: "第一集.mp4", type: "file", size: 2048 }],
        },
      ],
    };

    expect(getTreeStats(root)).toEqual({ directoryCount: 2, fileCount: 2 });
  });

  it("将字节大小转为可读单位", () => {
    expect(formatBytes(33695985689)).toBe("31.38 GB");
    expect(formatBytes(null)).toBe("大小未知");
  });
});
