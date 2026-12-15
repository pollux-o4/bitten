//! 앱 업데이트(DESK-002). Tauri에 기대지 않아 단독으로 테스트한다.
//! 받기(latest.json) → 서명 검증(minisign) → 버전 폴더 교체 → 시작 확인(Supervisor) → 실패 시 되돌리기.
use crate::http;
use crate::supervisor::{HostCommand, Supervisor};
use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

/// `latest.json` 중 설치에 필요한 값. 서명은 Tauri 형식(서명 파일 본문의 base64).
const FETCH_LIMIT: Duration = Duration::from_secs(10);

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
    let decode = |b: &str| {
        STANDARD
            .decode(b.trim())
            .ok()
            .and_then(|d| String::from_utf8(d).ok())
    };
    let sig_b64 = signature_b64.ok_or("서명 없음")?;
    let pk = PublicKey::decode(&decode(pubkey_b64).ok_or("공개키 형식 오류")?)
        .map_err(|e| e.to_string())?;
    let sig =
        Signature::decode(&decode(sig_b64).ok_or("서명 형식 오류")?).map_err(|e| e.to_string())?;
    pk.verify(payload, &sig, false)
        .map_err(|e| format!("서명 불일치: {e}"))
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
        let app = next.join("app");
        fs::write(&app, payload).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&app, fs::Permissions::from_mode(0o700))
                .map_err(|e| e.to_string())?;
        }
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

/// `a`가 `b`보다 새 버전인가. 앞 세 자리 숫자 비교(할당 없음), 숫자 아닌 꼬리(-rc 등)는 0.
pub fn is_newer(a: &str, b: &str) -> bool {
    let key = |v: &str| {
        let mut k = [0u64; 3];
        for (slot, x) in k
            .iter_mut()
            .zip(v.trim_start_matches('v').split(['.', '-', '+']))
        {
            *slot = x.parse().unwrap_or(0);
        }
        k
    };
    key(a) > key(b)
}

/// 시작 시 확인 결과.
#[derive(Debug, PartialEq, Eq)]
pub enum LaunchCheck<T> {
    UpToDate,
    Declined { version: String },
    Done(T),
}

pub fn fetch_manifest(url: &str) -> Result<Manifest, String> {
    parse_manifest(&http::get(url, FETCH_LIMIT)?)
}

/// 시작 시 판단(ADR-0020, 순수): 새 버전일 때만 `ask`(동의 전략)로 묻고, 동의하면 같은 manifest로 `install`.
/// 받기는 호출자가 한 번만 한다. 물은 버전과 설치 버전이 어긋나지 않는다.
pub fn on_launch<T>(
    manifest: &Manifest,
    current: &str,
    ask: impl FnOnce(&Manifest) -> bool,
    install: impl FnOnce(&Manifest) -> Result<T, String>,
) -> Result<LaunchCheck<T>, String> {
    if !is_newer(&manifest.version, current) {
        return Ok(LaunchCheck::UpToDate);
    }
    if !ask(manifest) {
        return Ok(LaunchCheck::Declined {
            version: manifest.version.clone(),
        });
    }
    install(manifest).map(LaunchCheck::Done)
}

/// 받기 → 서명 검증 → 슬롯 교체(직전 버전은 `previous`에 보관). 반환: 검증된 설치 파일 경로.
pub fn stage(manifest: &Manifest, pubkey_b64: &str, slots: &Slots) -> Result<PathBuf, String> {
    let payload = http::get(&manifest.url, FETCH_LIMIT)?;
    verify(pubkey_b64, &payload, manifest.signature.as_deref())?;
    slots.install(&manifest.version, &payload)?;
    Ok(slots.current().join("app"))
}

/// 설치 한 번: 받기 → 서명 검증 → 슬롯 교체 → 시작 확인 → 실패 시 되돌리기.
/// `data_dir`(사용자 데이터)는 `launch`에 넘기기만 하고 쓰지 않는다.
pub fn install(
    manifest: &Manifest,
    pubkey_b64: &str,
    slots: &Slots,
    data_dir: &Path,
    launch: impl Fn(&Path, &Path) -> HostCommand,
    limit: Duration,
) -> Result<Outcome, String> {
    stage(manifest, pubkey_b64, slots)?;
    let mut sup = Supervisor::new(launch(&slots.current(), data_dir));
    match sup.start(limit) {
        Ok(()) => {
            sup.stop();
            Ok(Outcome::Installed {
                version: manifest.version.clone(),
            })
        }
        Err(reason) => {
            slots.rollback()?;
            Ok(Outcome::RolledBack { reason })
        }
    }
}
