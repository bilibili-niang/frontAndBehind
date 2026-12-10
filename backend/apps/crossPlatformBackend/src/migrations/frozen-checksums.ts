/**
 * 迁移发布指纹基线（2026-12-10 建立）
 *
 * 背景：checksum 防篡改只校验「库内记录 vs 当前文件」，但无法阻止「已发布迁移文件被原地改动」。
 * 一次真实事故：草稿版迁移连共享 dev 库执行并写下 checksum，之后文件被改成最终版才提交，
 * 导致所有拉取最新代码的开发环境启动即 fail-fast。根因是「发布后冻结」契约没有机器约束。
 *
 * 本文件把全部已登记迁移的源码 sha256 固化为「发布指纹」：
 *   - frozen-baseline.test.ts 校验磁盘实际 checksum === 基线 → 改已发布迁移即红灯
 *   - 新增迁移必须同步在此登记（测试会拦截漏登记/幽灵条目）
 *   - 已发布迁移若要变更结构，只能新增一个新迁移文件，禁止原地修改
 *
 * 口径：与 runner.checksumFor() 完全一致 = sha256(迁移文件源码字节)。
 * 生成命令（在 src/migrations 下）：
 *   for f in $(ls *.ts | grep -vE '^(manifest|runner|types|cli|frozen-checksums)\.ts$'); do
 *     printf "  '%s': '%s',\n" "$f" "$(sha256sum "$f" | cut -d' ' -f1)";
 *   done
 */

export const FROZEN_CHECKSUMS: Readonly<Record<string, string>> = {
  '2026-07-17-001-share.ts': 'f00e63f04e9de414085ff87c129cb092e4ede321b4ef68cb497524d3463ecd3f',
  '2026-08-21-001-resume-isPublic.ts': '83967f700908f0b920a5d01bfabdc46690300f01ff303e529a3375a2b2df0c38',
  '2026-08-25-001-share-source-type.ts': 'a9b95d3e39800e2b3e8086d1601fa3b800c0da089e7945b349564a3b885d4ca8',
  '2026-08-27-001-share-link-status.ts': 'b677197124217d6e51ba9b9ed9209d136a937e29f4e047a5a8ae5c7d4b86bb0e',
  '2026-08-27-002-share-drop-publish-columns.ts': '7e7a35545fa57aee70f07efde72551348d96b80c73802684bece2d308095b142',
  '2026-08-29-001-pan-crawl-task-config.ts': '75f1336e204cc286823471752191bd03e262d61b68f0b3cdbf60038060f9fe63',
  '2026-09-03-001-share-file-tree.ts': 'e26f18b1d1f4e7598837e0e7b486bec911707e5e3973a471be886fe1d99e6c51',
  '2026-09-03-002-share-tmdb-meta.ts': '8d91c6077520166dcba8fcd47fc6f115b8f79c8e57207d2a89f3897369fabea4',
  '2026-09-07-001-share-manual-match.ts': '35c285bb3ad24508e7896683d8fed153a6f39a7a56e795f23f6a2a9f790a2f32',
  '2026-09-20-001-share-film-content-type.ts': '318d59ffd566aa057d645fc411fe7d09c1be4ad18d358fdf94d76ec9f9325e90',
  '2026-10-08-001-share-has-tree.ts': 'daf2f412e3b9a842bec3b2c722cc343ce1bb1f7e1596cdb6f747ca55656be18b',
  '2026-10-15-001-share-film-item-origin-countries.ts': '0aca591a09989f9af8a3d27e4a70d44110c9134afa7c0bb8ff952e42ae5918fa',
  '2026-10-16-001-blog-juejin-columns.ts': '4a38ba4a5d6b47915ebe19113c7dcdc3d0be1c46945c01c9fe2cfd6e5e5c741e',
  '2026-11-11-001-market-event-followups.ts': 'f206469312e9b1469f2a551042070b140a9fcc9f0f445d564e01ab49a8492ada',
  '2026-11-12-001-resume-img-text.ts': '48ee910995ae76367bb51e758b64a1bc9d12486d59c919b07b85232f64c798c1',
  '2026-11-12-002-resume-viewcount.ts': '3d8ef7d73e6bd86a037f1b0776ab7088d642e5ca8e28842db60d92073f864bce',
  '2026-11-12-003-resume-lang.ts': 'da68d7ffc55479096b9c0361645d345eba24221ac164d281e348c5e89c221ec0',
  '2026-11-13-001-market-prompt-version.ts': '755f6471582ec184b7da2ccf24adee6025261f3c8617c966aaab197ad4365bc3',
  '2026-11-13-002-seo-push-log-engine-baidu.ts': '5160f8fa7a32f44c0ff367b33e7afbc4013309d5e04ca5b8ebf14c9e9cc367d7',
  '2026-11-13-003-market-event-impact-direction.ts': '48e1558603116931502cfa28590b41965e299afc6492efaf92bc0f781ea632ad',
  '2026-11-19-001-user-drop-dual-track.ts': 'c014860313dba5f6e11a2ee8fd044f831011e9e966a8303952aca798ccdccb88',
  '2026-12-03-001-share-search-fulltext.ts': '9fc344035f5af3edc94561f0de0ca7e7a10db3487003ba71fe2cc53a38e0d087',
  '2026-12-06-001-schema-alignment.ts': '58f988caf3a096a0bd5251b380930fbe9a43e312f54fa01d9adf73244da9a29c',
  '2026-12-09-001-share-work-key-alias.ts': 'd6d144fe80bd94f500e20256283614f8375483473e7e0987ca0453c6755aecfe'
}

/** 不参与迁移身份的基础设施文件（冻结基线只覆盖迁移本体） */
export const MIGRATION_INFRA_FILES = new Set([
  'manifest.ts',
  'runner.ts',
  'types.ts',
  'cli.ts',
  'frozen-checksums.ts'
])
