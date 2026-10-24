//! invoke 薄层：参数校验 + 转发（技术选型 §5）。
//! 类型管线：tauri-specta 在 debug 构建时导出 bindings.ts → packages/types。

use crate::session::{
    EncodingKind, Line, SearchPage, SessionManager, SessionOpenInfo, SessionStatus,
};
use crate::settings::SettingsDb;
use std::path::PathBuf;
use tauri::State;

/// 读取设置项。返回原始 JSON 字符串；不存在返回 null。
#[tauri::command]
#[specta::specta]
pub fn settings_get(db: State<'_, SettingsDb>, key: String) -> Result<Option<String>, String> {
    db.get(&key).map_err(|e| e.to_string())
}

/// 写入设置项。value 为 JSON 字符串，由调用方按 key 契约序列化。
#[tauri::command]
#[specta::specta]
pub fn settings_set(db: State<'_, SettingsDb>, key: String, value: String) -> Result<(), String> {
    db.set(&key, &value).map_err(|e| e.to_string())
}

/// 主题三态（system | light | dark），契约默认 system。
#[tauri::command]
#[specta::specta]
pub fn theme_mode_get(db: State<'_, SettingsDb>) -> Result<String, String> {
    db.theme_mode().map_err(|e| e.to_string())
}

/// 打开文件会话：编码探测 + mmap + 后台行索引，立即带回首屏。
#[tauri::command]
#[specta::specta]
pub fn session_open(
    path: String,
    mgr: State<'_, SessionManager>,
) -> Result<SessionOpenInfo, String> {
    mgr.open(PathBuf::from(path))
}

/// 行协议：取 [start, start+count) 的可见行。行号上限 u32（≈40GB 级文本才触界）。
#[tauri::command]
#[specta::specta]
pub fn session_lines(
    session_id: u32,
    start: u32,
    count: u32,
    mgr: State<'_, SessionManager>,
) -> Result<Vec<Line>, String> {
    mgr.with_session(session_id as u64, |s| s.lines(start as u64, count))
}

/// 会话状态：已索引行数（渐进呈现）与索引完成标记。
#[tauri::command]
#[specta::specta]
pub fn session_status(
    session_id: u32,
    mgr: State<'_, SessionManager>,
) -> Result<SessionStatus, String> {
    mgr.with_session(session_id as u64, |s| s.status(session_id as u64))
}

/// 显式关闭会话并释放 mmap。
#[tauri::command]
#[specta::specta]
pub fn session_close(session_id: u32, mgr: State<'_, SessionManager>) -> Result<(), String> {
    mgr.close(session_id as u64)
}

/// 全文搜索（分页游标 = 起始行号，max 本页上限）。
#[tauri::command]
#[specta::specta]
pub fn session_search(
    session_id: u32,
    query: String,
    from_line: u32,
    max: u32,
    mgr: State<'_, SessionManager>,
) -> Result<SearchPage, String> {
    mgr.search(session_id as u64, &query, from_line as u64, max)
}

/// 编码切换重开：关旧会话，按指定编码重开同一文件。
#[tauri::command]
#[specta::specta]
pub fn session_reopen(
    session_id: u32,
    path: String,
    encoding: EncodingKind,
    mgr: State<'_, SessionManager>,
) -> Result<SessionOpenInfo, String> {
    mgr.reopen(session_id as u64, PathBuf::from(path), encoding)
}

/// hex 视图字节协议：[offset, offset+count) 原始字节（上限 64KB/页）。
#[tauri::command]
#[specta::specta]
pub fn session_hex_bytes(
    session_id: u32,
    offset: u32,
    count: u32,
    mgr: State<'_, SessionManager>,
) -> Result<Vec<u8>, String> {
    mgr.with_session(session_id as u64, |s| s.hex_bytes(offset as u64, count))
}
