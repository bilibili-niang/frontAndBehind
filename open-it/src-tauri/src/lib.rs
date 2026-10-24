//! 应用入口。插件注册顺序铁律：single-instance 必须第一个（官方约束）。
//! FOUC 防线（主题文档 §2.3）：窗口由 Rust 侧创建，initialization_script
//! 在任何页面脚本之前注入配置主题——settings 表是首帧主题的唯一真源。

mod commands;
mod encoding;
mod history;
mod platform;
mod search;
mod session;
mod settings;

use crate::session::SessionManager;
use settings::SettingsDb;
use tauri::Manager;

/// 注入脚本：设置 data-mode 并解析 data-theme。在任何页面脚本（含 index.html
/// 内联兜底）之前执行，锁定模式不会被内联脚本的 system 解析覆盖。
fn theme_init_script(mode: &str) -> String {
    format!(
        r#"(() => {{
  const mode = "{mode}";
  window.__OPEN_IT_THEME_MODE__ = mode;
  document.documentElement.dataset.mode = mode;
  document.documentElement.dataset.theme = mode === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : mode;
}})();"#
    )
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri_specta::Builder::<tauri::Wry>::new().commands(
        tauri_specta::collect_commands![
            commands::settings_get,
            commands::settings_set,
            commands::theme_mode_get,
            commands::session_open,
            commands::session_lines,
            commands::session_status,
            commands::session_close,
            commands::session_search,
            commands::session_reopen,
            commands::session_hex_bytes,
        ],
    );

    #[cfg(debug_assertions)]
    builder
        .export(
            specta_typescript::Typescript::new(),
            "../packages/types/bindings.ts",
        )
        .expect("导出 TS 绑定失败");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {
            // 二次启动转发路径到已有实例开新标签（ADR-004）——M1 接会话层时实现
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);

            let db = SettingsDb::open(&app.path().app_data_dir()?)?;
            let mode = db.theme_mode()?;

            tauri::WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::default())
                .title("Open It")
                .inner_size(1100.0, 720.0)
                .decorations(false)
                .initialization_script(&theme_init_script(&mode))
                .build()?;

            app.manage(db);
            app.manage(SessionManager::default());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
