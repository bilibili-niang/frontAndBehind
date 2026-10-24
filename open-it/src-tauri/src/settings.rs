//! 应用设置 KV（SQLite）。契约：value 一律 JSON 字符串；key 强类型清单见设置页文档 §3。
//! WAL 由 migrations/001 统一开启；schema 变更走 migrations 序列文件。

use rusqlite::Connection;
use std::path::Path;
use std::sync::Mutex;

pub const APPEARANCE_MODE_KEY: &str = "appearance.mode";

pub struct SettingsDb(Mutex<Connection>);

impl SettingsDb {
    pub fn open(app_data_dir: &Path) -> Result<Self, Box<dyn std::error::Error>> {
        std::fs::create_dir_all(app_data_dir)?;
        let conn = Connection::open(app_data_dir.join("open-it.db"))?;
        conn.execute_batch(include_str!("../migrations/001_mru.sql"))?;
        conn.execute_batch(include_str!("../migrations/002_settings.sql"))?;
        Ok(Self(Mutex::new(conn)))
    }

    pub fn get(&self, key: &str) -> Result<Option<String>, rusqlite::Error> {
        let conn = self.0.lock().expect("settings db lock poisoned");
        let mut stmt = conn.prepare("SELECT value FROM settings WHERE key = ?1")?;
        let mut rows = stmt.query([key])?;
        match rows.next()? {
            Some(row) => Ok(Some(row.get(0)?)),
            None => Ok(None),
        }
    }

    pub fn set(&self, key: &str, value: &str) -> Result<(), rusqlite::Error> {
        let conn = self.0.lock().expect("settings db lock poisoned");
        conn.execute(
            "INSERT INTO settings(key, value) VALUES(?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [key, value],
        )?;
        Ok(())
    }

    /// 主题三态（appearance.mode），契约默认 system（设置页清单 §1 外观组）。
    pub fn theme_mode(&self) -> Result<String, rusqlite::Error> {
        Ok(self
            .get(APPEARANCE_MODE_KEY)?
            .unwrap_or_else(|| "system".to_string()))
    }
}
