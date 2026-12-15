//! DESK-002: 로컬 가짜 릴리스 서버·임시 폴더로 업데이트를 검증한다. 키쌍은 테스트마다 새로 만든다(비밀 아님).
use base64::{engine::general_purpose::STANDARD, Engine};
use bitten_desktop::supervisor::HostCommand;
use bitten_desktop::updater::{
    fetch_manifest, install, on_launch, LaunchCheck, Manifest, Outcome, Slots,
};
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

/// 받기 + 설치 한 번.
fn update(url: &str, k: &Keys, slots: &Slots, data: &Path) -> Result<Outcome, String> {
    install(&fetch_manifest(url)?, &k.pk_b64, slots, data, launch, LIMIT)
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
    assert!(update(&url, &k, &slots, &root)
        .unwrap_err()
        .contains("서명 없음"));
    // 다른 키로 서명
    let other = keys();
    let url = format!("{}/latest.json", serve(GOOD, Some(sign(&other, GOOD))));
    assert!(update(&url, &k, &slots, &root).is_err());
    // 내용 바꿔치기
    let url = format!("{}/latest.json", serve(BAD, Some(sign(&k, GOOD))));
    assert!(update(&url, &k, &slots, &root).is_err());
    assert_eq!(
        slots.current_version().as_deref(),
        Some("0.9.0"),
        "설치하지 않는다"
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
        let out = update(&url, &k, &slots, &data).unwrap();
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
        assert_eq!(
            slots.current_version().as_deref(),
            Some("1.0.0"),
            "실패한 시작은 직전 버전으로 되돌린다"
        );
    }
}

/// `.feature`의 Examples 표(정본)를 행마다 열 이름 → 값으로 읽는다.
fn examples(feature: &str) -> Vec<HashMap<String, String>> {
    let cells = |l: &str| -> Vec<String> {
        l.trim()
            .trim_matches('|')
            .split('|')
            .map(|c| c.trim().to_string())
            .collect()
    };
    let mut rows = feature
        .lines()
        .skip_while(|l| !l.trim().starts_with("Examples:"))
        .skip(1)
        .filter(|l| l.trim().starts_with('|'));
    let head = rows.next().map(cells).unwrap_or_default();
    rows.map(|l| head.iter().cloned().zip(cells(l)).collect())
        .collect()
}

#[test]
fn desk_002_launch_decision() {
    let feature = include_str!("../../features/DESK-002.feature");
    let rows = examples(feature);
    assert!(!rows.is_empty());
    for ex in rows {
        let m = Manifest {
            version: ex["배포"].clone(),
            url: String::new(),
            signature: None,
        };
        let asked = Cell::new(false);
        let r = on_launch(
            &m,
            &ex["현재"],
            |_| {
                asked.set(true);
                ex["답"] == "동의"
            },
            |m| {
                Ok(Outcome::Installed {
                    version: m.version.clone(),
                })
            },
        )
        .unwrap();
        let got = match r {
            LaunchCheck::UpToDate => "최신",
            LaunchCheck::Declined { .. } => "거절",
            LaunchCheck::Done(_) => "설치",
        };
        assert_eq!(
            (if asked.get() { "함" } else { "안 함" }, got),
            (ex["묻기"].as_str(), ex["결과"].as_str()),
            "{ex:?}"
        );
    }
}

#[cfg(target_os = "linux")]
#[test]
fn desk_002_ops_release_is_verified_and_executable() {
    use bitten_desktop::updater::stage;
    use std::fs;
    use std::process::Command;

    let root = temp("ops_release");
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    let key = root.join("test.key");
    let password = "local-test-key";
    let output = Command::new("pnpm")
        .current_dir(&repo)
        .args([
            "--filter",
            "@bitten/desktop",
            "exec",
            "tauri",
            "signer",
            "generate",
            "--ci",
            "-p",
            password,
            "-w",
        ])
        .arg(&key)
        .output()
        .unwrap();
    assert!(output.status.success(), "임시 Tauri 키 생성 실패");

    let pubkey = fs::read_to_string(key.with_extension("key.pub")).unwrap();
    let fixture = root.join("bitten.AppImage");
    let payload = "#!/bin/sh\nprintf update-ok";
    fs::write(&fixture, payload).unwrap();
    let prepared = root.join("release");
    let output = Command::new("node")
        .current_dir(&repo)
        .args(["scripts/ops/desktop-release.mjs", "prepare", "1.0.0"])
        .arg(&fixture)
        .arg(&prepared)
        .env("TAURI_SIGNING_PRIVATE_KEY_PATH", &key)
        .env("TAURI_SIGNING_PRIVATE_KEY_PASSWORD", password)
        .env("BITTEN_UPDATE_PUBKEY", &pubkey)
        .env(
            "BITTEN_UPDATE_URL",
            "https://github.com/example/bitten/releases/latest/download/latest.json",
        )
        .output()
        .unwrap();
    assert!(output.status.success(), "OPS-002 서명·매니페스트 생성 실패");

    let manifest = fs::read(prepared.join("latest.json")).unwrap();
    let mut manifest = bitten_desktop::updater::parse_manifest(&manifest).unwrap();
    assert_eq!(manifest.version, "1.0.0");
    assert_eq!(
        manifest.url,
        "https://github.com/example/bitten/releases/download/v1.0.0/bitten.AppImage"
    );
    let origin = serve(payload, manifest.signature.take());
    let manifest = fetch_manifest(&format!("{origin}/latest.json")).unwrap();
    let slots = Slots::new(root.join("slots"));
    let installer = stage(&manifest, &pubkey, &slots).unwrap();
    let output = Command::new(installer).output().unwrap();
    assert!(output.status.success());
    assert_eq!(output.stdout, b"update-ok");
    fs::remove_dir_all(root).unwrap();
}
