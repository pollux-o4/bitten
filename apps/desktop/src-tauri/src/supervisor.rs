//! host 자식 프로세스 실행 관리(DESK-001). Tauri에 기대지 않아 단독으로 테스트한다.
use std::process::{Child, Command, Stdio};
use std::thread::sleep;
use std::time::{Duration, Instant};

/// host 실행 방법. 기기 값(포트·경로)은 호출자가 `.env`·앱 데이터에서 채운다(CFG-001).
#[derive(Clone, Debug)]
pub struct HostCommand {
    pub program: String,
    pub args: Vec<String>,
    pub env: Vec<(String, String)>,
    /// host가 답하는 주소(예: `http://127.0.0.1:<port>`).
    pub origin: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum State {
    Starting,
    Ready,
    Crashed { code: Option<i32> },
    Stopped,
}

pub struct Supervisor {
    cmd: HostCommand,
    child: Option<Child>,
    state: State,
}

/// `GET url`이 2xx로 답하면 true.
pub fn http_ok(url: &str) -> bool {
    crate::http::get(url, Duration::from_secs(2)).is_ok()
}

impl Supervisor {
    pub fn new(cmd: HostCommand) -> Self {
        Self {
            cmd,
            child: None,
            state: State::Stopped,
        }
    }

    /// 창에 열 주소: host 루트. 엔진 찾기는 host의 첫 연결(HOST-004)이 맡는다.
    pub fn window_url(&self) -> String {
        format!("{}/", self.cmd.origin.trim_end_matches('/'))
    }

    /// host를 띄우고 `/api/health`가 답할 때까지 `limit`만큼 기다린다.
    pub fn start(&mut self, limit: Duration) -> Result<(), String> {
        self.stop();
        let child = Command::new(&self.cmd.program)
            .args(&self.cmd.args)
            .envs(self.cmd.env.iter().cloned())
            .stdin(Stdio::null())
            .spawn()
            .map_err(|e| format!("host 실행 실패: {e}"))?;
        self.child = Some(child);
        self.state = State::Starting;
        let health = format!("{}/api/health", self.cmd.origin.trim_end_matches('/'));
        let until = Instant::now() + limit;
        while Instant::now() < until {
            if let State::Crashed { code } = self.poll() {
                return Err(format!("host가 시작 중 끝남(코드 {code:?})"));
            }
            if http_ok(&health) {
                self.state = State::Ready;
                return Ok(());
            }
            sleep(Duration::from_millis(100));
        }
        self.stop();
        Err("host가 제한 시간 안에 답하지 않음".into())
    }

    /// 자식이 끝났으면 충돌로 바꿔 알린다.
    pub fn poll(&mut self) -> State {
        if let Some(child) = self.child.as_mut() {
            if let Ok(Some(status)) = child.try_wait() {
                self.child = None;
                self.state = State::Crashed {
                    code: status.code(),
                };
            }
        }
        self.state.clone()
    }

    /// 자식을 끝내고 회수한다(남기지 않음).
    pub fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        self.state = State::Stopped;
    }

    pub fn restart(&mut self, limit: Duration) -> Result<(), String> {
        self.start(limit)
    }

    /// 실행 중인 host 프로세스 번호(없으면 None).
    pub fn pid(&self) -> Option<u32> {
        self.child.as_ref().map(Child::id)
    }
}

impl Drop for Supervisor {
    fn drop(&mut self) {
        self.stop();
    }
}
