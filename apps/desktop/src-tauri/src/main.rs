// Tauri 어댑터(얇게): 시작 → host 띄우기 → 창을 host 주소로, 종료 시 host 정리, 충돌 시 이벤트.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use bitten_desktop::supervisor::{HostCommand, State, Supervisor};
use std::net::TcpListener;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Emitter, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

const START_LIMIT: Duration = Duration::from_secs(30);
struct Host(Mutex<Supervisor>);

/// 기기 값은 실행 시 정한다(CFG-001): 빈 포트, 앱 데이터 폴더, host 진입점은 환경 변수나 개발 트리.
fn host_command(app: &tauri::AppHandle) -> HostCommand {
    let port = TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map(|a| a.port())
        .unwrap_or(0);
    let entry = std::env::var("BITTEN_HOST_ENTRY")
        .unwrap_or_else(|_| concat!(env!("CARGO_MANIFEST_DIR"), "/../../host/src/main.ts").into());
    let data = app
        .path()
        .app_data_dir()
        .map(|p| p.display().to_string())
        .unwrap_or_default();
    HostCommand {
        program: "node".into(),
        args: vec![entry],
        env: vec![
            ("BITTEN_PORT".into(), port.to_string()),
            ("BITTEN_DATA_DIR".into(), data),
        ],
        origin: format!("http://127.0.0.1:{port}"),
    }
}

#[tauri::command]
fn host_restart(host: tauri::State<'_, Host>) -> Result<(), String> {
    host.0
        .lock()
        .map_err(|e| e.to_string())?
        .restart(START_LIMIT)
}

fn main() {
    let app = tauri::Builder::default()
        // DESK-002: 공개키·엔드포인트는 tauri.conf.json plugins.updater, 서명 개인키는 .env(TAURI_SIGNING_PRIVATE_KEY)만.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![host_restart])
        .setup(|app| {
            let mut sup = Supervisor::new(host_command(app.handle()));
            sup.start(START_LIMIT)?;
            let url = sup.window_url().parse()?;
            app.manage(Host(Mutex::new(sup)));
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("bitten")
                .build()?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let mut last = State::Ready;
                loop {
                    std::thread::sleep(Duration::from_secs(1));
                    let host = handle.state::<Host>();
                    let Ok(state) = host.0.lock().map(|mut s| s.poll()) else {
                        continue;
                    };
                    if let State::Crashed { code } = &state {
                        if state != last {
                            let _ = handle.emit("host-crashed", code);
                        }
                    }
                    last = state;
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("bitten 앱 시작 실패");
    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Ok(mut s) = handle.state::<Host>().0.lock() {
                s.stop();
            }
        }
    });
}
