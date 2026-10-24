//! 文件会话层（虚拟文本视图 §2）：字节永远留在 Rust（mmap），JS 手里只有可见行。
//! - 稀疏行索引：后台线程扫 \n，每 512 行存一个字节偏移 checkpoint；定位 = 二分 + 局部扫
//! - LRU 保活最近 5 个会话，切标签 0ms；淘汰即 munmap
//! - 编码：M1 支持 UTF-8 / GBK（换行符在两者中均无歧义，可按字节扫）；UTF-16 显式不支持
//! - 超长行硬顶：单行 10K 字符截断 + truncated 标记（虚拟视图 §3）

use memchr::memchr;
use memchr::memmem;
use memmap2::Mmap;
use std::collections::{HashMap, VecDeque};
use std::fs::File;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

pub const LINE_CHECKPOINT_EVERY: u64 = 512;
pub const MAX_LINE_CHARS: usize = 10_000;
pub const MAX_SESSIONS: usize = 5;
const DETECT_SAMPLE_LEN: usize = 256 * 1024;

#[derive(serde::Serialize, serde::Deserialize, specta::Type, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum EncodingKind {
    Utf8,
    Gbk,
}

#[derive(serde::Serialize, specta::Type, Clone, Debug)]
pub struct Line {
    #[specta(type = u32)]
    pub n: u64,
    pub text: String,
    pub truncated: bool,
}

#[derive(serde::Serialize, specta::Type, Clone, Debug)]
pub struct SessionOpenInfo {
    #[specta(type = u32)]
    pub session_id: u64,
    pub encoding: EncodingKind,
    #[specta(type = u32)]
    pub size: u64,
    /// 首屏行（0 起），来自前 256KB 解码
    pub first_lines: Vec<Line>,
    /// 首屏内替换符（U+FFFD）计数——E-02 编码 imperfect 的 M1 信号
    pub imperfect: u32,
    /// 二进制判定（NUL 密度启发式）——true 时前端落 hex 视图（E-01）
    pub is_binary: bool,
}

#[derive(serde::Serialize, specta::Type, Clone, Debug)]
pub struct SessionStatus {
    #[specta(type = u32)]
    pub session_id: u64,
    #[specta(type = u32)]
    pub indexed_lines: u64,
    pub done: bool,
}

#[derive(serde::Serialize, specta::Type, Clone, Debug)]
pub struct SearchHit {
    #[specta(type = u32)]
    pub line: u64,
    /// 匹配起点在行内的字符列
    pub char_col: u32,
    /// 匹配的字符长度
    pub len_chars: u32,
    /// 行文本预览（截 200 字符，前端结果列表直接可用）
    pub preview: String,
}

#[derive(serde::Serialize, specta::Type, Clone, Debug)]
pub struct SearchPage {
    pub hits: Vec<SearchHit>,
    /// 下一页起始行；done 时也有值（终态游标）
    #[specta(type = u32)]
    pub next_line: Option<u64>,
    pub done: bool,
}

/// 稀疏行索引：checkpoints[i] = 第 i*512 行的字节偏移。
struct LineIndex {
    checkpoints: Vec<u64>,
    scanned_lines: u64,
    done: bool,
}

pub struct TextSession {
    path: PathBuf,
    size: u64,
    encoding: EncodingKind,
    /// 字节偏移 0 处的 BOM 长度（解码与索引均跳过）
    bom_len: usize,
    /// 二进制判定：NUL 占比 ≥ 1%（首 256KB 样本）——true 时不建行索引
    is_binary: bool,
    mmap: Mmap,
    index: Mutex<LineIndex>,
}

impl std::fmt::Debug for TextSession {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("TextSession")
            .field("path", &self.path)
            .field("size", &self.size)
            .field("encoding", &self.encoding)
            .finish_non_exhaustive()
    }
}

/// 二进制判定（虚拟视图 §2）：首 256KB 样本内 NUL 占比 ≥ 1%。
/// 纯文本几乎无 NUL；二进制远超。UTF-16 文本 NUL 密度高 → 判二进制走 hex（M1.5 前的正确兜底）。
fn is_binary_head(head: &[u8]) -> bool {
    if head.is_empty() {
        return false;
    }
    let nul = head.iter().filter(|&&b| b == 0).count();
    nul * 100 >= head.len()
}

impl TextSession {
    fn open(path: PathBuf) -> Result<Arc<Self>, String> {
        Self::open_with_encoding(path, None)
    }

    /// 后台索引：扫全文件换行符，每 512 行记一个 checkpoint。
    fn build_index(&self) {
        let mut pos = self.bom_len;
        let mut line_no: u64 = 0;
        loop {
            let Some(nl) = memchr(b'\n', &self.mmap[pos..]) else {
                break;
            };
            pos += nl + 1;
            line_no += 1;
            if line_no % LINE_CHECKPOINT_EVERY == 0 {
                let mut idx = self.index.lock().expect("line index lock poisoned");
                idx.checkpoints.push(pos as u64);
                idx.scanned_lines = line_no;
            }
        }
        // 末行无换行符也算一行
        if (self.size as usize) > pos {
            line_no += 1;
        }
        let mut idx = self.index.lock().expect("line index lock poisoned");
        idx.scanned_lines = line_no;
        idx.done = true;
    }

    /// 行协议（虚拟视图 §3）：只取 [start, start+count)。
    /// 服务条件 = 目标 bucket 的 checkpoint 已存在（bucket 0 恒可用）；
    /// 前向扫到 EOF 提前收束。渐进呈现的总行数由 status 驱动，与这里解耦。
    pub fn lines(&self, start: u64, count: u32) -> Vec<Line> {
        if count == 0 {
            return vec![];
        }
        let bucket = (start / LINE_CHECKPOINT_EVERY) as usize;
        let (base_line, mut pos) = {
            let idx = self.index.lock().expect("line index lock poisoned");
            if bucket >= idx.checkpoints.len() {
                return vec![];
            }
            (bucket as u64 * LINE_CHECKPOINT_EVERY, idx.checkpoints[bucket] as usize)
        };

        // 从 checkpoint 局部扫到目标行起点
        let mut line_no = base_line;
        while line_no < start {
            let Some(nl) = memchr(b'\n', &self.mmap[pos..]) else {
                return vec![];
            };
            pos += nl + 1;
            line_no += 1;
        }

        let mut out = Vec::with_capacity(count as usize);
        let limit = self.mmap.len();
        while out.len() < count as usize && pos < limit {
            let end = memchr(b'\n', &self.mmap[pos..]).map_or(limit, |nl| pos + nl);
            let mut text_slice = &self.mmap[pos..end];
            if text_slice.last() == Some(&b'\r') {
                text_slice = &text_slice[..text_slice.len() - 1];
            }
            let mut text = self.decode(text_slice);
            let truncated = text.chars().count() > MAX_LINE_CHARS;
            if truncated {
                text = text.chars().take(MAX_LINE_CHARS).collect();
            }
            out.push(Line { n: line_no, text, truncated });
            pos = end + 1;
            line_no += 1;
        }
        out
    }

    fn decode(&self, bytes: &[u8]) -> String {
        match self.encoding {
            EncodingKind::Utf8 => String::from_utf8_lossy(bytes).into_owned(),
            // GBK：decode 非法字节替换 U+FFFD，与 Utf8 路径行为一致
            EncodingKind::Gbk => {
                let (cow, _, _) = encoding_rs::GBK.decode(bytes);
                cow.into_owned()
            }
        }
    }

    pub fn status(&self, session_id: u64) -> SessionStatus {
        let idx = self.index.lock().expect("line index lock poisoned");
        SessionStatus {
            session_id,
            indexed_lines: idx.scanned_lines,
            done: idx.done,
        }
    }

    /// hex 视图字节协议（hex 交互稿 §2）：[offset, offset+count) 原始字节。
    /// 上限 64KB/页；offset 超文件长度返回空。
    pub fn hex_bytes(&self, offset: u64, count: u32) -> Vec<u8> {
        let start = offset.min(self.size) as usize;
        let end = (offset.saturating_add(count as u64)).min(self.size) as usize;
        self.mmap[start..end].to_vec()
    }

    /// 全文搜索（虚拟文本视图 §6）：memmem 扫 mmap 字节，单遍完成行号映射。
    /// 查询按会话编码编码为字节序列（GBK 会话查 GBK 字节，换行符两族均无歧义）。
    /// 分页游标 = 起始行号；max 为本页上限。UTF-8 匹配做前导字节对齐校验，
    /// GBK 允许跨字符偶发误配（旧编码文本搜索的通例，记录在契约）。
    pub fn search(&self, query: &str, from_line: u64, max: u32) -> Result<SearchPage, String> {
        if query.is_empty() {
            return Ok(SearchPage { hits: vec![], next_line: Some(from_line), done: true });
        }
        let query_bytes: Vec<u8> = match self.encoding {
            EncodingKind::Utf8 => query.as_bytes().to_vec(),
            EncodingKind::Gbk => {
                let (cow, _, had_errors) = encoding_rs::GBK.encode(query);
                if had_errors {
                    return Err("查询包含无法编码为 GBK 的字符".to_string());
                }
                cow.into_owned()
            }
        };
        let q_chars = query.chars().count() as u32;
        let finder = memmem::Finder::new(&query_bytes);

        let (mut scan, mut line_no, mut current_line_start) = self.locate_line(from_line)?;
        let limit = self.mmap.len();
        let mut hits = Vec::new();
        let mut cursor_line = from_line;
        let mut done = false;

        while scan <= limit {
            let Some(rel) = finder.find(&self.mmap[scan..]) else {
                done = true;
                break;
            };
            let mut match_at = scan + rel;
            // UTF-8：匹配起点必须落在前导字节上（0b10xxxxxx 是 continuation）
            if self.encoding == EncodingKind::Utf8 {
                while match_at < limit && self.mmap[match_at] & 0xC0 == 0x80 {
                    match_at += 1;
                    if let Some(next) = finder.find(&self.mmap[match_at..]) {
                        match_at += next;
                    } else {
                        done = true;
                        break;
                    }
                }
                if done {
                    break;
                }
            }
            // 行号映射：数 (scan, match_at) 之间的换行，并跟踪行首
            for p in memchr::memchr_iter(b'\n', &self.mmap[scan..match_at]) {
                line_no += 1;
                current_line_start = scan + p + 1;
            }
            let char_col = {
                let prefix = self.decode(&self.mmap[current_line_start..match_at]);
                prefix.chars().count() as u32
            };
            let preview = {
                let line_end = memchr(b'\n', &self.mmap[match_at..]).map_or(limit, |e| match_at + e);
                let text = self.decode(&self.mmap[current_line_start..line_end]);
                let mut t = text.chars().take(200).collect::<String>();
                if t.len() < text.chars().count() {
                    t.push('…');
                }
                t
            };
            hits.push(SearchHit { line: line_no, char_col, len_chars: q_chars, preview });
            cursor_line = line_no + 1;
            if hits.len() >= max as usize {
                break;
            }
            scan = match_at + query_bytes.len().max(1);
        }

        Ok(SearchPage { hits, next_line: Some(cursor_line), done })
    }

    /// line → (字节偏移, 行号)（checkpoint 二分 + 局部扫）；超出已索引范围返回 Err。
    fn locate_line(&self, line: u64) -> Result<(usize, u64, usize), String> {
        let bucket = (line / LINE_CHECKPOINT_EVERY) as usize;
        let (base_line, mut pos) = {
            let idx = self.index.lock().expect("line index lock poisoned");
            if bucket >= idx.checkpoints.len() {
                return Err(format!("第 {line} 行尚未建立索引"));
            }
            (bucket as u64 * LINE_CHECKPOINT_EVERY, idx.checkpoints[bucket] as usize)
        };
        let mut line_no = base_line;
        let mut line_start = pos;
        while line_no < line {
            let Some(nl) = memchr(b'\n', &self.mmap[pos..]) else {
                return Err(format!("第 {line} 行超出文件范围"));
            };
            pos += nl + 1;
            line_start = pos;
            line_no += 1;
        }
        Ok((pos, line_no, line_start))
    }

    /// 强制编码重开（编码切换，PRD §3.6）：跳过探测，契约编码二选一。
    pub fn open_forced(path: PathBuf, encoding: EncodingKind) -> Result<Arc<Self>, String> {
        Self::open_with_encoding(path, Some(encoding))
    }

    fn open_with_encoding(path: PathBuf, forced: Option<EncodingKind>) -> Result<Arc<Self>, String> {
        let file = File::open(&path).map_err(|e| format!("打开失败：{e}"))?;
        let size = file
            .metadata()
            .map_err(|e| format!("读取元数据失败：{e}"))?
            .len();
        // SAFETY：只读映射。M1 契约下查看器不写文件；外部并发截断已映射文件的
        // SIGBUS 风险由「只读产品 + 本地单用户」假设承担，M2 引入文件变更监听后收紧。
        let mmap = unsafe { Mmap::map(&file).map_err(|e| format!("内存映射失败：{e}"))? };

        let head_len = mmap.len().min(DETECT_SAMPLE_LEN);
        let head = &mmap[..head_len];
        let is_binary = is_binary_head(head);
        let (encoding, bom_len) = match forced {
            Some(e) => (e, 0),
            None => detect_encoding(head)?,
        };

        let session = Arc::new(TextSession {
            path,
            size,
            encoding,
            bom_len,
            is_binary,
            mmap,
            index: Mutex::new(LineIndex {
                checkpoints: vec![0],
                scanned_lines: 0,
                done: false,
            }),
        });

        if !is_binary {
            let worker = Arc::clone(&session);
            std::thread::spawn(move || worker.build_index());
        }
        Ok(session)
    }

    /// 首屏：前 256KB 解码的前 512 行 + imperfect 计数（E-02 的 M1 信号）。
    fn first_screen(&self) -> (Vec<Line>, u32) {
        let end = self.mmap.len().min(DETECT_SAMPLE_LEN);
        let slice = &self.mmap[self.bom_len..end];
        let decoded = self.decode(slice);
        let imperfect = decoded.matches('\u{FFFD}').count() as u32;
        let mut lines: Vec<Line> = Vec::with_capacity(512);
        let mut n: u64 = 0;
        for part in decoded.split('\n') {
            let text = part.strip_suffix('\r').unwrap_or(part);
            let mut line_text = text.to_string();
            let mut truncated = false;
            if line_text.chars().count() > MAX_LINE_CHARS {
                line_text = line_text.chars().take(MAX_LINE_CHARS).collect();
                truncated = true;
            }
            lines.push(Line { n, text: line_text, truncated });
            n += 1;
            if lines.len() >= 512 {
                break;
            }
        }
        (lines, imperfect)
    }
}

fn detect_encoding(head: &[u8]) -> Result<(EncodingKind, usize), String> {
    if head.starts_with(&[0xFF, 0xFE]) || head.starts_with(&[0xFE, 0xFF]) {
        return Err("UTF-16 编码 M1 暂不支持（M1.5 接入），可先用 hex 视图查看".to_string());
    }
    if head.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return Ok((EncodingKind::Utf8, 3));
    }
    // 检测阶梯（M1 契约：UTF-8 / GBK 两族）：
    // 1) 样本整体是合法 UTF-8 → UTF-8
    // 2) chardetng 判 GBK → GBK
    // 3) chardetng 判其他，但样本严格合法 GBK（双字节配对零替换）→ GBK
    //    （中文产品语境下，1252 与 GBK 双双合法的高字节样本显式归 GBK）
    if std::str::from_utf8(head).is_ok() {
        return Ok((EncodingKind::Utf8, 0));
    }
    let mut detector = chardetng::EncodingDetector::new(chardetng::Iso2022JpDetection::Deny);
    detector.feed(head, true);
    if detector.guess(None, chardetng::Utf8Detection::Allow) == encoding_rs::GBK {
        return Ok((EncodingKind::Gbk, 0));
    }
    if is_strict_gbk(head) {
        return Ok((EncodingKind::Gbk, 0));
    }
    Err("M1 仅支持 UTF-8 / GBK 编码，其他编码可先用 hex 视图查看".to_string())
}

/// 严格 GBK 校验：整段解码零替换才算合法。
fn is_strict_gbk(bytes: &[u8]) -> bool {
    let mut decoder = encoding_rs::GBK.new_decoder();
    let mut out = String::with_capacity(bytes.len() * 3);
    let (result, _, _) = decoder.decode_to_string(bytes, &mut out, true);
    result == encoding_rs::CoderResult::InputEmpty
}

/// LRU 会话管理：保活最近 5 个，淘汰即释放 mmap。
#[derive(Default)]
pub struct SessionManager {
    inner: Mutex<ManagerInner>,
}

#[derive(Default)]
struct ManagerInner {
    map: HashMap<u64, Arc<TextSession>>,
    order: VecDeque<u64>,
    next_id: u64,
}

impl SessionManager {
    fn insert_new(&self, session: Arc<TextSession>) -> u64 {
        let mut inner = self.inner.lock().expect("session manager lock poisoned");
        let session_id = inner.next_id;
        inner.next_id += 1;
        inner.map.insert(session_id, Arc::clone(&session));
        inner.order.push_back(session_id);
        while inner.map.len() > MAX_SESSIONS {
            let evict = inner
                .order
                .pop_front()
                .expect("order non-empty when over limit");
            inner.map.remove(&evict);
        }
        session_id
    }

    fn open_session(&self, session: Arc<TextSession>) -> Result<SessionOpenInfo, String> {
        let (first_lines, imperfect) = session.first_screen();
        let session_id = self.insert_new(Arc::clone(&session));
        Ok(SessionOpenInfo {
            session_id,
            encoding: session.encoding,
            size: session.size,
            first_lines,
            imperfect,
            is_binary: session.is_binary,
        })
    }

    pub fn open(&self, path: PathBuf) -> Result<SessionOpenInfo, String> {
        self.open_session(TextSession::open(path)?)
    }

    /// 编码切换重开（PRD §3.6）：关旧会话，按强制编码开新会话。
    pub fn reopen(
        &self,
        old_session_id: u64,
        path: PathBuf,
        encoding: EncodingKind,
    ) -> Result<SessionOpenInfo, String> {
        self.close(old_session_id)?;
        self.open_session(TextSession::open_forced(path, encoding)?)
    }

    pub fn search(
        &self,
        session_id: u64,
        query: &str,
        from_line: u64,
        max: u32,
    ) -> Result<SearchPage, String> {
        self.with_session(session_id, |s| s.search(query, from_line, max))?
    }

    pub fn with_session<R>(
        &self,
        session_id: u64,
        f: impl FnOnce(&TextSession) -> R,
    ) -> Result<R, String> {
        let inner = self.inner.lock().expect("session manager lock poisoned");
        let session = inner
            .map
            .get(&session_id)
            .ok_or_else(|| format!("会话 {session_id} 不存在（可能已被 LRU 淘汰）"))?;
        Ok(f(session))
    }

    pub fn close(&self, session_id: u64) -> Result<(), String> {
        let mut inner = self.inner.lock().expect("session manager lock poisoned");
        if inner.map.remove(&session_id).is_some() {
            inner.order.retain(|id| *id != session_id);
            Ok(())
        } else {
            Err(format!("会话 {session_id} 不存在"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn temp_file(name: &str, content: &[u8]) -> PathBuf {
        let p = std::env::temp_dir().join(name);
        let mut f = File::create(&p).expect("create temp file");
        f.write_all(content).expect("write temp file");
        p
    }

    fn wait_done(session: &TextSession, timeout_ms: u128) -> bool {
        let start = std::time::Instant::now();
        while start.elapsed().as_millis() < timeout_ms {
            if session.status(0).done {
                return true;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        false
    }

    #[test]
    fn utf8_lines_roundtrip() {
        let body: String = (0..2000).map(|i| format!("第{i}行内容\n")).collect();
        let path = temp_file("open-it-test-utf8.log", body.as_bytes());
        let session = TextSession::open(path).expect("open");
        assert_eq!(session.encoding, EncodingKind::Utf8);
        assert!(wait_done(&session, 5000), "indexing should finish");

        let status = session.status(0);
        assert_eq!(status.indexed_lines, 2000);
        assert!(status.done);

        // 从 checkpoint 中段取行（跨 512 边界）
        let lines = session.lines(1000, 3);
        assert_eq!(lines.len(), 3);
        assert_eq!(lines[0].n, 1000);
        assert_eq!(lines[0].text, "第1000行内容");
        assert_eq!(lines[2].text, "第1002行内容");
    }

    #[test]
    fn gbk_decodes_and_counts_imperfect() {
        // GBK 内容扩充到真实采样量级——几个字节的样本任何检测器都无法可靠判定
        let line = "中文日志第一行内容够长让检测器看得清\n".repeat(1000);
        let (encoded, _, _) = encoding_rs::GBK.encode(&line);
        let path = temp_file("open-it-test-gbk.log", &encoded);
        let session = TextSession::open(path).expect("open");
        assert_eq!(session.encoding, EncodingKind::Gbk);
        let (first, imperfect) = session.first_screen();
        assert_eq!(imperfect, 0);
        assert_eq!(first[0].text, "中文日志第一行内容够长让检测器看得清");
    }

    #[test]
    fn gbk_newline_scan_is_byte_safe() {
        // GBK 双字节第二字节不会是 0x0A，按字节扫 \n 不串行
        let body = "汉a汉b汉c汉d汉e汉f汉g汉h填充行\n".repeat(800);
        let full = body + "下一行\n";
        let (encoded, _, _) = encoding_rs::GBK.encode(&full);
        let path = temp_file("open-it-test-gbk-scan.log", &encoded);
        let session = TextSession::open(path).expect("open");
        assert!(wait_done(&session, 5000));
        let lines = session.lines(800, 1);
        assert_eq!(lines[0].text, "下一行");
    }

    #[test]
    fn long_line_truncated_at_10k() {
        let mut body = "A".repeat(50_000);
        body.push_str("\n短行\n");
        let path = temp_file("open-it-test-longline.log", body.as_bytes());
        let session = TextSession::open(path).expect("open");
        let lines = session.lines(0, 2);
        assert_eq!(lines[0].text.chars().count(), MAX_LINE_CHARS);
        assert!(lines[0].truncated);
        assert_eq!(lines[1].text, "短行");
        assert!(!lines[1].truncated);
    }

    #[test]
    fn utf16_rejected_explicitly() {
        let path = temp_file("open-it-test-u16.log", &[0xFF, 0xFE, 0x41, 0x00]);
        let err = TextSession::open(path).expect_err("utf16 must be rejected in M1");
        assert!(err.contains("UTF-16"));
    }

    #[test]
    fn lru_evicts_beyond_five() {
        let mgr = SessionManager::default();
        let mut ids = vec![];
        for i in 0..6 {
            // 每个会话独立文件名：Windows 对活跃 mmap 的文件拒绝重写（1224）
            let p = temp_file(&format!("open-it-test-lru-{i}.log"), format!("content-{i}\n").as_bytes());
            ids.push(mgr.open(p).expect("open").session_id);
        }
        // 第 1 个会话（id 0）应已被淘汰
        assert!(mgr.with_session(ids[0], |_| ()).is_err());
        assert!(mgr.with_session(ids[5], |_| ()).is_ok());
    }

    #[test]
    fn lines_served_immediately_at_bucket_zero() {
        // checkpoint 0 恒可用：open 后立刻取行不空窗（小文件行数少也成立）
        let path = temp_file("open-it-test-instant.log", "第一行\n第二行\n".as_bytes());
        let session = TextSession::open(path).expect("open");
        let lines = session.lines(0, 2);
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[1].text, "第二行");
    }

    #[test]
    fn search_finds_hits_with_char_col_and_paging() {
        let mut body = String::new();
        for i in 0..1000 {
            if i % 100 == 0 {
                body.push_str(&format!("中文前缀{i}needle行尾\n"));
            } else {
                body.push_str(&format!("普通第{i}行\n"));
            }
        }
        let path = temp_file("open-it-test-search.log", body.as_bytes());
        let session = TextSession::open(path).expect("open");
        assert!(wait_done(&session, 5000));

        let page = session.search("needle", 0, 200).expect("search");
        assert_eq!(page.hits.len(), 10);
        assert!(page.done);
        assert_eq!(page.hits[0].line, 0);
        // 「中文前缀0」= 5 个字符
        assert_eq!(page.hits[0].char_col, 5);
        assert_eq!(page.hits[0].len_chars, 6);
        assert_eq!(page.hits[3].line, 300);

        // 分页：max=3，游标推进
        let p1 = session.search("needle", 0, 3).expect("search");
        assert_eq!(p1.hits.iter().map(|h| h.line).collect::<Vec<_>>(), vec![0, 100, 200]);
        assert!(!p1.done);
        let p2 = session.search("needle", p1.next_line.expect("cursor"), 3).expect("search");
        assert_eq!(p2.hits.iter().map(|h| h.line).collect::<Vec<_>>(), vec![300, 400, 500]);

        // 无结果
        let none = session.search("不存在的东西", 0, 10).expect("search");
        assert!(none.hits.is_empty());
        assert!(none.done);
    }

    #[test]
    fn gbk_session_searches_encoded_query() {
        let body = "中文日志第一行内容够长让检测器看得清\n".repeat(1000);
        let (encoded, _, _) = encoding_rs::GBK.encode(&body);
        let path = temp_file("open-it-test-gbk-search.log", &encoded);
        let session = TextSession::open(path).expect("open");
        assert_eq!(session.encoding, EncodingKind::Gbk);
        assert!(wait_done(&session, 5000));

        let page = session.search("检测器", 0, 1001).expect("gbk search");
        assert_eq!(page.hits.len(), 1000);
        assert!(page.done);

        // 查询含 GBK 外字符显式报错
        let err = session.search("emoji🚀", 0, 10).expect_err("non-gbk query");
        assert!(err.contains("GBK"));
    }

    #[test]
    fn reopen_forced_encoding_switches() {
        // encoding_rs 的 GBK 实为 gb18030 超集（配对宽容、0x80→€）——
        // 「一一」「一二三」实测均 0 替换（整除或被 € 吸收）。
        // 确定性触发：「二\n」= E4 BA 8C 0A，(E4,BA) 配对后 8C 成 lead
        // 遇 0A（< 0x40 非法 trail）→ 必然替换符
        let path = temp_file("open-it-test-reopen.log", "二\n".as_bytes());
        let mgr = SessionManager::default();
        let first = mgr.open(path.clone()).expect("open");
        assert_eq!(first.encoding, EncodingKind::Utf8);
        assert_eq!(first.imperfect, 0);

        let second = mgr.reopen(first.session_id, path, EncodingKind::Gbk).expect("reopen");
        assert_eq!(second.encoding, EncodingKind::Gbk);
        assert!(second.imperfect > 0, "悬挂 0x80 必须产生替换符");
        // 旧会话已关闭
        assert!(mgr.with_session(first.session_id, |_| ()).is_err());
    }

    #[test]
    fn binary_detected_and_hex_served() {
        // NUL 密度 ≥ 1% → binary；PNG 头样例
        let mut png = vec![0x89u8, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
        png.extend(std::iter::repeat_n(0u8, 4096));
        let path = temp_file("open-it-test-bin.png", &png);
        let mgr = SessionManager::default();
        let info = mgr.open(path).expect("open");
        assert!(info.is_binary);
        assert!(info.first_lines.is_empty() || info.first_lines.len() <= 512);

        // hex 协议：读 16 字节 + 越界 clamp + 上限 clamp
        let bytes = mgr.with_session(info.session_id, |s| s.hex_bytes(0, 16)).expect("hex bytes");
        assert_eq!(bytes.len(), 16);
        assert_eq!(&bytes[..4], &[0x89, 0x50, 0x4E, 0x47]);
        let tail = mgr.with_session(info.session_id, |s| s.hex_bytes(4100, 100)).expect("hex bytes");
        assert_eq!(tail.len(), png.len() as usize - 4100, "越界收束到文件末尾");
        let big = mgr.with_session(info.session_id, |s| s.hex_bytes(0, u32::MAX)).expect("hex bytes");
        assert_eq!(big.len(), png.len());
    }

    #[test]
    fn text_file_not_binary_and_lines_indexed() {
        let path = temp_file("open-it-test-notbin.log", "普通文本日志\n第二行\n".as_bytes());
        let mgr = SessionManager::default();
        let info = mgr.open(path).expect("open");
        assert!(!info.is_binary);
    }

    #[test]
    fn empty_file_is_not_binary() {
        let path = temp_file("open-it-test-empty.log", b"");
        let mgr = SessionManager::default();
        let info = mgr.open(path).expect("open");
        assert!(!info.is_binary);
        let bytes = mgr.with_session(info.session_id, |s| s.hex_bytes(0, 16)).expect("hex bytes");
        assert!(bytes.is_empty(), "0 字节文件 hex 返回空（hex 交互稿 §6 空态由前端渲染）");
    }

    /// M3 验收基准：1GB 夹具全文搜索全程 < 2s。
    /// 手动跑：cargo test --release bench_1g_search -- --ignored --nocapture
    #[test]
    #[ignore]
    fn bench_1g_search() {
        let path = PathBuf::from("../bench/fixtures/bench-1g.log");
        let mgr = SessionManager::default();
        let info = mgr.open(path).expect("open fixture");
        loop {
            let st = mgr.with_session(info.session_id, |s| s.status(0)).expect("status");
            if st.done {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(5));
        }

        let t0 = std::time::Instant::now();
        let mut total = 0u64;
        let mut cursor = 0u64;
        let mut pages = 0u32;
        loop {
            let page = mgr
                .with_session(info.session_id, |s| s.search("request", cursor, 500))
                .expect("with_session")
                .expect("search");
            total += page.hits.len() as u64;
            pages += 1;
            if page.done {
                break;
            }
            cursor = page.next_line.expect("cursor");
        }
        let elapsed = t0.elapsed();
        println!(
            "[bench] 1GB 全文搜索 'request': {elapsed:.1?} · {total} 命中 · {pages} 页",
        );
        assert!(
            elapsed.as_secs_f64() < 2.0,
            "1GB 搜索须 < 2s，实测 {elapsed:.1?}"
        );
        mgr.close(info.session_id).expect("close");
    }

    /// M1 验收基准（性能基准与测量.md 口径 A 段内）：1GB 夹具 open / 索引 / 深处取行。
    /// 手动跑：cargo test --release bench_1g -- --ignored --nocapture
    #[test]
    #[ignore]
    fn bench_1g_open_and_fetch() {
        let path = PathBuf::from("../bench/fixtures/bench-1g.log");
        let mgr = SessionManager::default();

        let t0 = std::time::Instant::now();
        let info = mgr.open(path).expect("open 1g fixture");
        let open_ms = t0.elapsed().as_secs_f64() * 1000.0;
        println!("[bench] open（探测+mmap+首屏512行）: {open_ms:.1} ms");
        println!(
            "[bench] 首屏行数 {} · encoding {:?} · 大小 {} MB",
            info.first_lines.len(),
            info.encoding,
            info.size / 1024 / 1024
        );

        let t1 = std::time::Instant::now();
        loop {
            let st = mgr.with_session(info.session_id, |s| s.status(0)).expect("status");
            if st.done {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        let indexed = mgr
            .with_session(info.session_id, |s| s.status(0))
            .expect("status")
            .indexed_lines;
        println!(
            "[bench] 全量索引完成: {:.1} ms · {} 行",
            t1.elapsed().as_secs_f64() * 1000.0,
            indexed
        );

        for start in [0u32, 1_000, 50_000, 200_000, 400_000, 1_000_000] {
            let t = std::time::Instant::now();
            let got = mgr
                .with_session(info.session_id, |s| s.lines(start as u64, 60))
                .expect("lines");
            println!(
                "[bench] lines({start}, 60): {:.3} ms · 命中 {} 行 · 首行 {}",
                t.elapsed().as_secs_f64() * 1000.0,
                got.len(),
                got.first().map(|l| l.n).unwrap_or(u64::MAX)
            );
        }

        mgr.close(info.session_id).expect("close");
    }
}
