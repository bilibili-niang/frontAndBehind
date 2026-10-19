/* zcode-workflow
description: 按剧名批量找夸克网盘资源：猎手子代理查库+浏览器搜链接，确定性闸门脚本验证真实性（过滤假货/引流包）后转存最大单片到网盘 movie
  目录并收录资源库，输出结果一览表与报告
whenToUse: 用户给出一批剧名/电影名，要求找到夸克网盘资源、转存到自己网盘 movie 目录并收录进资源站时使用
args:
  titles:
    type: json
    description: 要找的剧名数组，如 ["命运石之门","咲良田"]
    required: true
  topN:
    type: number
    description: 每部转存的最大单片数（按体积降序）
    required: false
    default: 2
*/
/* 夸克网盘资源批量「搜寻→验证→转存→收录」工作流。
 * 每部剧：一个猎手子代理找分享链接（库内 MySQL + 浏览器搜 Google/Bing），
 * 然后逐候选跑确定性闸门 save_cli.py（验证真实性→转存最大单片→收录 share 表），
 * 候选全灭则标记失败。最后汇总报告。
 */

interface Candidate {
  /** 夸克分享 pwd_id（pan.quark.cn/s/ 后面那串） */
  pid: string;
  /** 提取码，没有则空串 */
  code: string;
  /** 候选来源（库内/Google/Bing + 站点名） */
  from: string;
}

interface HuntResult {
  /** 归一化剧名 */
  title: string;
  /** 找到的候选链接，按可信度排序，最多 4 个 */
  candidates: Candidate[];
  /** 一句话说明找了哪些渠道 */
  channels: string;
}

interface TitleOutcome {
  /** 剧名 */
  title: string;
  /** success=已转存收录；failed=所有候选都是假资源或已失效 */
  status: "success" | "failed";
  /** 成功时：实际转存的文件与体积 */
  transferred: string;
  /** 成功时：收录的分享链接 */
  link: string;
  /** 失败时：各候选的死因 */
  failures: string;
  /** 找链接用的渠道 */
  channels: string;
}

const titles = (Array.isArray(args.titles) ? args.titles : []).map((t) => String(t));
const topN = typeof args.topN === "number" ? args.topN : 2;
if (titles.length === 0) {
  log("未提供剧名列表（args.titles），结束。");
  return { conclusion: "没有传入要找的剧名。", findings: [], verified: [], notCovered: ["titles 参数为空"] };
}
log(`开始处理 ${titles.length} 部：${titles.join("、")}（每部转存最大 ${topN} 个单片）`);

artifact.table("results", {
  title: "转存结果一览",
  columns: [
    { field: "title", label: "剧名" },
    { field: "status", label: "状态" },
    { field: "transferred", label: "转存文件" },
    { field: "link", label: "分享链接" },
    { field: "failures", label: "失败原因" },
  ],
  key: "title",
});

// 每部剧一条独立流水线：猎手找链接 → 逐候选过确定性闸门，互不等待
const outcomes: TitleOutcome[] = await Promise.all(
  titles.map(async (title) => {
    const hunter = agent(`猎手·${title}`, {
      system:
        "你是网盘资源猎手：为指定剧名找夸克网盘(pan.quark.cn)分享链接。" +
        "先查本地资源库（python + pymysql 连 122.51.117.18:23303 root/mysql_azHdJz 库 admin_project，" +
        "SELECT id,title,url FROM share WHERE title LIKE %标题% AND platform='QUARK' AND status=0），" +
        "再用浏览器像人一样搜 Google（site:pan.quark.cn 或 \"pan.quark.cn/s\" 关键词组合），Google 无果换 Bing。" +
        "论坛/聚合站帖子摘要里常直接暴露链接，优先用摘要；提取码通常在链接旁边，一并记录。" +
        "最多返回 4 个候选，按可信度排序（BD/REMUX/4K > 1080P > 未知）。找不到就返回空列表，不要编造链接。" +
        "若指令自相矛盾或环境不可用，直接升级说明而不是硬编。",
    });
    const hunt = await hunter.ask<HuntResult>(
      `为《${title}》找夸克网盘分享链接候选（pwd_id 是 pan.quark.cn/s/ 后面那串小写字母数字）。` +
      `最多 4 个候选。`,
    );
    log(`《${title}》猎手返回 ${hunt.candidates.length} 个候选（${hunt.channels}）`);

    phase("验证候选并转存收录");
    const failures: string[] = [];
    for (const [i, cand] of hunt.candidates.entries()) {
      const run = await world.run("python", [
        ".temp/quark-movie-save/save_cli.py",
        title,
        cand.pid,
        cand.code || "",
        String(topN),
      ]);
      if (run.exitCode === 0) {
        const done = run.stdout.split("\n").filter((l) => l.startsWith("[OK]") || l.startsWith("  pick")).join("；");
        const outcome: TitleOutcome = {
          title,
          status: "success",
          transferred: done.slice(0, 400),
          link: `https://pan.quark.cn/s/${cand.pid}`,
          failures: "",
          channels: hunt.channels + `；采用候选${i + 1}（${cand.from}）`,
        };
        report(outcome, "results");
        return outcome;
      }
      failures.push(`候选${i + 1}(${cand.from}): ${run.stderr.trim().slice(0, 160) || `exit ${run.exitCode}`}`);
      log(`《${title}》候选${i + 1} 被闸门拦下，试下一个`);
    }
    const failed: TitleOutcome = {
      title,
      status: "failed",
      transferred: "",
      link: "",
      failures: failures.join("；") || "猎手未找到任何候选链接",
      channels: hunt.channels,
    };
    report(failed, "results");
    return failed;
  }),
);

phase("汇总转存报告");
const ok = outcomes.filter((o) => o.status === "success");
const bad = outcomes.filter((o) => o.status === "failed");
const lines = [
  `# 夸克转存报告（${ok.length}/${outcomes.length} 成功）`,
  "",
  ...outcomes.map((o) =>
    o.status === "success"
      ? `- ✅ **${o.title}** — [分享链接](${o.link})\n  - ${o.transferred}`
      : `- ❌ **${o.title}** — ${o.failures}`,
  ),
];
try {
  await artifact.markdown("report-md", lines.join("\n"), {
    title: "夸克转存报告",
    description: `${ok.length} 成功 / ${bad.length} 失败，明细含每个候选的死因`,
    primary: true,
  });
} catch {
  log("报告产物发布失败，仅返回文字结果");
}

return {
  conclusion:
    outcomes.length === 0
      ? "没有处理任何剧。"
      : `${outcomes.length} 部里 ${ok.length} 部转存成功入库（${bad.map((b) => b.title).join("、") || "无"} 失败）。` +
        (bad.length ? "失败剧名可换关键词重跑，或人工提供分享链接走闸门单测。" : ""),
  findings: outcomes.map((o) => ({
    where: o.title,
    what: o.status === "success" ? `转存成功：${o.transferred.slice(0, 200)}` : `失败：${o.failures.slice(0, 300)}`,
    evidence: o.status === "success" ? `闸门脚本 save_cli.py 退出码 0（验证+转存+收录全过）` : o.failures,
    status: "verified" as const,
    severity: (o.status === "success" ? "low" : "medium") as "low" | "medium",
  })),
  verified: [
    "每个候选链接均经 save_cli.py 确定性闸门：stoken 验证 → 实时列目录（仅视频扩展名）→ 转存 → share 表收录",
    "假资源（非视频文件、引流包、失效链接）会被闸门以非零退出码拦下并自动换下一候选",
  ],
  notCovered: [
    "闸门只验「是视频且能转存」，不验内容与剧名是否相符——同名假货若伪装成视频文件仍可能漏网，建议抽查文件名",
  ],
};
