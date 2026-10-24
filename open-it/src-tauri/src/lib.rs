//! Tauri 壳入口：插件装配 + tauri-specta 类型管线（ADR-001 壳交给 Tauri）

mod commands;

use std::sync::Mutex;

use tauri::{Emitter, Manager};
use tauri_specta::{collect_commands, Builder};

pub fn run() {
    let builder = Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::open_session,
        commands::read_lines,
        commands::advance_index,
        commands::search_session,
        commands::read_bytes,
        commands::close_session,
        commands::history_list,
        commands::history_touch,
        commands::history_remove,
        commands::history_clear,
        commands::history_toggle_pin,
        commands::history_mark_missing,
    ]);

    // debug 启动时自动导出 TS 绑定（packages/types/src/bindings.ts）——协议改动编译期可见
    #[cfg(debug_assertions)]
    builder
        .export(
            specta_typescript::Typescript::default(),
            "../packages/types/src/bindings.ts",
        )
        .expect("导出 tauri-specta TS 绑定失败");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // 旅程 A：二次启动转发文件路径到已有实例开新标签（ADR-004 单实例）
            let paths: Vec<String> = argv
                .iter()
                .skip(1)
                .filter(|a| std::path::Path::new(a).is_file())
                .cloned()
                .collect();
            if !paths.is_empty() {
                let _ = app.emit("openit/open-paths", paths);
            }
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app);
            // MRU 历史库：app 数据目录（不存在则建），初始化失败直接崩（契约失败不静默降级）
            let data_dir = app.path().app_data_dir().expect("获取数据目录失败");
            std::fs::create_dir_all(&data_dir).expect("创建数据目录失败");
            let history = openit_core::history::HistoryStore::open_at(&data_dir.join("history.db"))
                .expect("历史库初始化失败");
            app.manage(commands::AppState(
                Mutex::new(openit_core::session::SessionManager::new()),
                history,
            ));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Open It 运行失败");
}
