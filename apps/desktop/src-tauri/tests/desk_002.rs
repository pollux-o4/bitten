//! DESK-002: 로컬 가짜 릴리스 서버·임시 폴더로 업데이트를 검증한다. 키쌍은 테스트마다 새로 만든다(비밀 아님).
use base64::{engine::general_purpose::STANDARD, Engine};
use bitten_desktop::supervisor::HostCommand;
use bitten_desktop::updater::{on_launch, update, LaunchCheck, Outcome, Slots};
use std::cell::Cell;
use std::collections::HashMap;
use std::io::{Cursor, Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::time::Duration;

const LIMIT: Duration = Duration::from_secs(10);
const GOOD: &str =
    "require('http').createServer((q,s)=>s.end('ok')).listen(Number(process.env.PORT),'127.0.0.1')";
const BAD: &str = "process.exit(1)";

struct Keys {
    pk_b64: String,
    sk: minisign::SecretKey,
}

fn keys() -> Keys {
    let kp = minisign::KeyPair::generate_unencrypted_keypair().unwrap();
    Keys {
        pk_b64: STANDARD.encode(kp.pk.to_box().unwrap().to_string()),
        sk: kp.sk,
    }
}

fn sign(k: &Keys, payload: &str) -> String {
    let sig = minisign::sign(None, &k.sk, Cursor::new(payload.as_bytes()), None, None).unwrap();
    STANDARD.encode(sig.to_string())
}

/// latest.json·설치 파일을 답하는 가짜 릴리스 서버(포트 0). 반환: 주소.
fn serve(payload: &str, signature: Option<String>) -> String {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let origin = format!("http://{}", l.local_addr().unwrap());
    let mut m = serde_json::json!({ "version": "1.0.0", "url": format!("{origin}/app") });
    if let Some(s) = signature {
        m["signature"] = s.into();
    }
    let routes: HashMap<String, String> = HashMap::from([
        ("/latest.json".into(), m.to_string()),
        ("/app".into(), payload.into()),
    ]);
    std::thread::spawn(move || {
        for mut s in l.incoming().flatten() {
            let mut buf = Vec::new();
            let mut chunk = [0u8; 1024];
            while !buf.windows(4).any(|w| w == b"\r\n\r\n") {
                match s.read(&mut chunk) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => buf.extend_from_slice(&chunk[..n]),
                }
            }
            let line = String::from_utf8_lossy(&buf);
            let path = line.split_whitespace().nth(1).unwrap_or("/").to_string();
            let _ = match routes.get(&path) {
                Some(b) => write!(s, "HTTP/1.0 200 OK\r\n\r\n{b}"),
                None => write!(s, "HTTP/1.0 404 Not Found\r\n\r\n"),
            };
        }
    });
    origin
}

fn launch(slot: &Path, data: &Path) -> HostCommand {
    let port = TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port();
    HostCommand {
        program: "node".into(),
        args: vec![slot.join("app").display().to_string()],
        env: vec![
            ("PORT".into(), port.to_string()),
            ("BITTEN_DATA_DIR".into(), data.display().to_string()),
        ],
        origin: format!("http://127.0.0.1:{port}"),
    }
}

fn temp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("desk_002_{name}_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

fn old_version(slots: &Slots) {
    slots.install("0.9.0", GOOD.as_bytes()).unwrap();
}

#[test]
fn desk_002_rejects_unsigned_update() {
    let k = keys();
    let root = temp("unsigned");
    let slots = Slots::new(root.join("slots"));
    old_version(&slots);
    // 서명 없음
    let url = format!("{}/latest.json", serve(GOOD, None));
    assert!(update(&url, &k.pk_b64, &slots, &root, launch, LIMIT)
        .unwrap_err()
        .contains("서명 없음"));
    // 다른 키로 서명
    let other = keys();
    let url = format!("{}/latest.json", serve(GOOD, Some(sign(&other, GOOD))));
    assert!(update(&url, &k.pk_b64, &slots, &root, launch, LIMIT).is_err());
    // 내용 바꿔치기
    let url = format!("{}/latest.json", serve(BAD, Some(sign(&k, GOOD))));
    assert!(update(&url, &k.pk_b64, &slots, &root, launch, LIMIT).is_err());
    assert_eq!(
        slots.current_version().as_deref(),
        Some("0.9.0"),
        "설치하지 않는다"
    );
}

#[test]
fn desk_002_rolls_back_on_failed_start() {
    let k = keys();
    let root = temp("rollback");
    let slots = Slots::new(root.join("slots"));
    old_version(&slots);
    let url = format!("{}/latest.json", serve(BAD, Some(sign(&k, BAD))));
    let out = update(&url, &k.pk_b64, &slots, &root, launch, LIMIT).unwrap();
    assert!(matches!(out, Outcome::RolledBack { .. }), "{out:?}");
    assert_eq!(slots.current_version().as_deref(), Some("0.9.0"));
    assert_eq!(
        std::fs::read_to_string(slots.current().join("app")).unwrap(),
        GOOD
    );
}

#[test]
fn desk_002_keeps_user_data() {
    let k = keys();
    let root = temp("data");
    let data = root.join("appdata");
    std::fs::create_dir_all(&data).unwrap();
    std::fs::write(data.join("bitten.sqlite"), "user").unwrap();
    let snapshot = || {
        let mut v: Vec<_> = std::fs::read_dir(&data)
            .unwrap()
            .flatten()
            .map(|e| (e.file_name(), std::fs::read(e.path()).unwrap()))
            .collect();
        v.sort();
        v
    };
    let before = snapshot();
    let slots = Slots::new(root.join("slots"));
    old_version(&slots);
    // 올바른 서명은 설치되고(GOOD), 시작 실패는 되돌린다(BAD). 어느 쪽도 앱 데이터는 그대로.
    for (payload, installed) in [(GOOD, true), (BAD, false)] {
        let url = format!("{}/latest.json", serve(payload, Some(sign(&k, payload))));
        let out = update(&url, &k.pk_b64, &slots, &data, launch, LIMIT).unwrap();
        assert_eq!(
            matches!(out, Outcome::Installed { .. }),
            installed,
            "{out:?}"
        );
        assert_eq!(
            snapshot(),
            before,
            "업데이트·되돌리기가 앱 데이터를 건드리지 않는다"
        );
    }
}

#[test]
fn desk_002_checks_on_launch() {
    // 가짜 서버의 latest.json은 1.0.0. 현재가 같거나 더 새면 묻지 않는다.
    let url = format!("{}/latest.json", serve(GOOD, None));
    for current in ["1.0.0", "1.2.0"] {
        let asked = Cell::new(false);
        let r = on_launch(
            &url,
            current,
            |_| {
                asked.set(true);
                true
            },
            |_| unreachable!(),
        );
        assert_eq!(r, Ok(LaunchCheck::UpToDate));
        assert!(!asked.get(), "최신이면 묻지 않는다");
    }
    let asked = Cell::new(None);
    let r = on_launch(
        &url,
        "0.9.0",
        |m| {
            asked.set(Some(m.version.clone()));
            false
        },
        |_| unreachable!(),
    );
    assert_eq!(
        asked.take().as_deref(),
        Some("1.0.0"),
        "새 버전이면 시작 시 확인해 묻는다"
    );
    assert!(matches!(r, Ok(LaunchCheck::Declined { .. })));
}

#[test]
fn desk_002_asks_before_install() {
    let k = keys();
    let root = temp("ask");
    let slots = Slots::new(root.join("slots"));
    old_version(&slots);
    let origin = serve(GOOD, Some(sign(&k, GOOD)));
    let url = format!("{origin}/latest.json");
    let install = |_: &_| update(&url, &k.pk_b64, &slots, &root, launch, LIMIT);
    // 거절하면 설치하지 않는다.
    let r = on_launch(&url, "0.9.0", |_| false, install).unwrap();
    assert_eq!(
        r,
        LaunchCheck::Declined {
            version: "1.0.0".into()
        }
    );
    assert_eq!(slots.current_version().as_deref(), Some("0.9.0"));
    // 동의하면 설치한다.
    let r = on_launch(&url, "0.9.0", |_| true, install).unwrap();
    assert_eq!(
        r,
        LaunchCheck::Done(Outcome::Installed {
            version: "1.0.0".into()
        })
    );
    assert_eq!(slots.current_version().as_deref(), Some("1.0.0"));
}
