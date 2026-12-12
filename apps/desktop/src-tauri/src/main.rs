// Tauri 어댑터(얇게): 시작 → host 띄우기 → 창을 host 주소로, 종료 시 host 정리. 끊김은 웹이 health로 알아챈다(DESK-001).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use bitten_desktop::supervisor::{HostCommand, Supervisor};
use bitten_desktop::updater::{fetch_manifest, on_launch, stage, LaunchCheck, Manifest, Slots};
use std::net::TcpListener;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons};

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

/// 배포처·공개키는 빌드할 때 넣는다(DESK-002·CFG-001). 없으면 확인하지 않는다(개발 빌드).
const UPDATE_URL: Option<&str> = option_env!("BITTEN_UPDATE_URL");
const UPDATE_PUBKEY: Option<&str> = option_env!("BITTEN_UPDATE_PUBKEY");

fn ask(app: &tauri::AppHandle, m: &Manifest) -> bool {
    app.dialog()
        .message(format!("새 버전 {}이 있어요. 지금 설치할까요?", m.version))
        .title("bitten 업데이트")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "설치".into(),
            "나중에".into(),
        ))
        .blocking_show()
}

/// 시작 시 한 번(ADR-0020): 묻고 동의하면 검증된 설치 파일을 OS 설치 프로그램으로 넘기고 앱을 닫는다.
fn check_update(app: tauri::AppHandle) -> Result<(), String> {
    let (Some(url), Some(pubkey)) = (UPDATE_URL, UPDATE_PUBKEY) else {
        return Ok(());
    };
    let slots = Slots::new(
        app.path()
            .app_data_dir()
            .map_err(|e| e.to_string())?
            .join("updates"),
    );
    let current = app.package_info().version.to_string();
    let m = fetch_manifest(url)?;
    if let LaunchCheck::Done(installer) =
        on_launch(&m, &current, |m| ask(&app, m), |m| stage(m, pubkey, &slots))?
    {
        std::process::Command::new(installer)
            .spawn()
            .map_err(|e| e.to_string())?;
        app.exit(0);
    }
    Ok(())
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
        .plugin(tauri_plugin_dialog::init())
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
                if let Err(e) = check_update(handle) {
                    eprintln!("업데이트 확인 실패: {e}");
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
