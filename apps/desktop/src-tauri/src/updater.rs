//! 앱 업데이트(DESK-002). Tauri에 기대지 않아 단독으로 테스트한다.
//! 받기(latest.json) → 서명 검증(minisign) → 버전 폴더 교체 → 시작 확인(Supervisor) → 실패 시 되돌리기.
use crate::supervisor::{HostCommand, Supervisor};
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::fs;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// `latest.json` 중 설치에 필요한 값. 서명은 Tauri 형식(서명 파일 본문의 base64).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Manifest {
    pub version: String,
    pub url: String,
    pub signature: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Installed { version: String },
    RolledBack { reason: String },
}

/// `GET url` 본문(2xx만). HTTP/1.0 한 번, 의존성 없음.
pub fn http_get(url: &str) -> Result<Vec<u8>, String> {
    let rest = url.strip_prefix("http://").ok_or("http:// 주소만 지원(테스트·로컬)")?;
    let (host, path) = rest.split_once('/').map_or((rest, "/".to_string()), |(h, p)| (h, format!("/{p}")));
    let mut s = TcpStream::connect(host).map_err(|e| e.to_string())?;
    s.set_read_timeout(Some(Duration::from_secs(10))).map_err(|e| e.to_string())?;
    s.write_all(format!("GET {path} HTTP/1.0\r\nHost: {host}\r\n\r\n").as_bytes()).map_err(|e| e.to_string())?;
    let mut buf = Vec::new();
    s.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    let end = buf.windows(4).position(|w| w == b"\r\n\r\n").ok_or("응답 머리 없음")?;
    if !(buf.starts_with(b"HTTP/1.") && buf.get(9) == Some(&b'2')) {
        return Err(format!("응답 실패: {}", String::from_utf8_lossy(&buf[..end.min(32)])));
    }
    Ok(buf[end + 4..].to_vec())
}

pub fn parse_manifest(body: &[u8]) -> Result<Manifest, String> {
    let v: serde_json::Value = serde_json::from_slice(body).map_err(|e| e.to_string())?;
    let field = |k: &str| v.get(k).and_then(|x| x.as_str()).map(String::from);
    Ok(Manifest {
        version: field("version").ok_or("version 없음")?,
        url: field("url").ok_or("url 없음")?,
        signature: field("signature").filter(|s| !s.is_empty()),
    })
}

/// 공개키·서명은 Tauri 설정 형식(minisign 파일 본문의 base64). 누락·불일치면 Err.
pub fn verify(pubkey_b64: &str, payload: &[u8], signature_b64: Option<&str>) -> Result<(), String> {
    let decode = |b: &str| STANDARD.decode(b.trim()).ok().and_then(|d| String::from_utf8(d).ok());
    let sig_b64 = signature_b64.ok_or("서명 없음")?;
    let pk = PublicKey::decode(&decode(pubkey_b64).ok_or("공개키 형식 오류")?).map_err(|e| e.to_string())?;
    let sig = Signature::decode(&decode(sig_b64).ok_or("서명 형식 오류")?).map_err(|e| e.to_string())?;
    pk.verify(payload, &sig, false).map_err(|e| format!("서명 불일치: {e}"))
}

/// 앱 버전 폴더: `<root>/current`, `<root>/previous`. 설치 파일은 슬롯 안 `app`.
pub struct Slots {
    root: PathBuf,
}

impl Slots {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }
    pub fn current(&self) -> PathBuf {
        self.root.join("current")
    }
    pub fn previous(&self) -> PathBuf {
        self.root.join("previous")
    }

    /// 새 버전을 `next`에 쓰고 current → previous, next → current로 바꾼다.
    pub fn install(&self, version: &str, payload: &[u8]) -> Result<(), String> {
        let next = self.root.join("next");
        let _ = fs::remove_dir_all(&next);
        fs::create_dir_all(&next).map_err(|e| e.to_string())?;
        fs::write(next.join("app"), payload).map_err(|e| e.to_string())?;
        fs::write(next.join("version"), version).map_err(|e| e.to_string())?;
        let _ = fs::remove_dir_all(self.previous());
        if self.current().exists() {
            fs::rename(self.current(), self.previous()).map_err(|e| e.to_string())?;
        }
        fs::rename(&next, self.current()).map_err(|e| e.to_string())
    }

    /// previous → current. 실패한 새 버전은 버린다.
    pub fn rollback(&self) -> Result<(), String> {
        if !self.previous().exists() {
            return Err("되돌릴 이전 버전 없음".into());
        }
        let _ = fs::remove_dir_all(self.current());
        fs::rename(self.previous(), self.current()).map_err(|e| e.to_string())
    }

    pub fn current_version(&self) -> Option<String> {
        fs::read_to_string(self.current().join("version")).ok()
    }
}

/// 업데이트 한 번. `data_dir`(사용자 데이터)는 `launch`에 넘기기만 하고 쓰지 않는다.
pub fn update(
    manifest_url: &str,
    pubkey_b64: &str,
    slots: &Slots,
    data_dir: &Path,
    launch: impl Fn(&Path, &Path) -> HostCommand,
    limit: Duration,
) -> Result<Outcome, String> {
    let manifest = parse_manifest(&http_get(manifest_url)?)?;
    let payload = http_get(&manifest.url)?;
    verify(pubkey_b64, &payload, manifest.signature.as_deref())?;
    slots.install(&manifest.version, &payload)?;
    let mut sup = Supervisor::new(launch(&slots.current(), data_dir));
    match sup.start(limit) {
        Ok(()) => {
            sup.stop();
            Ok(Outcome::Installed { version: manifest.version })
        }
        Err(reason) => {
            slots.rollback()?;
            Ok(Outcome::RolledBack { reason })
        }
    }
}
