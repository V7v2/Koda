// src-tauri/src/main.rs
// Entrypoint for Koda Desktop Tauri 2 application.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod sidecar;

use sidecar::SidecarManager;
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};

struct AppState {
    sidecar: Arc<Mutex<Option<SidecarManager>>>,
}

#[tauri::command]
fn get_backend_url(state: State<'_, AppState>) -> Result<String, String> {
    let guard = state.sidecar.lock().map_err(|e| e.to_string())?;
    match guard.as_ref() {
        Some(mgr) => Ok(mgr.base_url.clone()),
        None => Err("Sidecar is not running".to_string()),
    }
}

fn main() {
    let sidecar_state: Arc<Mutex<Option<SidecarManager>>> = Arc::new(Mutex::new(None));
    let sidecar_clone = sidecar_state.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(AppState {
            sidecar: sidecar_state,
        })
        .invoke_handler(tauri::generate_handler![get_backend_url])
        .setup(move |app| {
            println!("[desktop] Launching Koda Go sidecar daemon...");
            match SidecarManager::start() {
                Ok(manager) => {
                    let base_url = manager.base_url.clone();
                    println!("[desktop] Sidecar healthy at: {}", base_url);

                    // Inject the dynamic backend URL into the webview before scripts run
                    if let Some(window) = app.get_webview_window("main") {
                        let init_script = format!(
                            r#"window.__KODA_BACKEND_URL__ = "{}"; try {{ localStorage.setItem("koda_backend_url", "{}"); }} catch (_) {{}}; console.log("[Koda Desktop] Connected to local sidecar at {}");"#,
                            base_url, base_url, base_url
                        );
                        let _ = window.eval(&init_script);
                    }

                    if let Ok(mut lock) = sidecar_clone.lock() {
                        *lock = Some(manager);
                    }
                }
                Err(e) => {
                    eprintln!("[desktop] Failed to start Go sidecar: {}", e);
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                println!("[desktop] Window closed; terminating sidecar...");
                let app = window.app_handle();
                if let Some(state) = app.try_state::<AppState>() {
                    if let Ok(mut lock) = state.sidecar.lock() {
                        if let Some(mgr) = lock.take() {
                            mgr.stop();
                        }
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Koda desktop application");
}
