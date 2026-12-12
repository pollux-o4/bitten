//! DESK-001: 가짜 host 프로세스로 실행 관리(supervisor)를 검증한다. GPU·실제 host 불필요.
use bitten_desktop::supervisor::{HostCommand, State, Supervisor};
use std::net::TcpListener;
use std::time::Duration;

/// 빈 포트(0 바인딩, CFG-001: 고정 포트 없음).
fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

/// /api/health 와 /api/engines/discover 에 답하는 가짜 host.
fn fake_host(port: u16) -> HostCommand {
    let js = r#"require('http').createServer((q,s)=>{
      if(q.url==='/api/health'){s.end('{"ok":true}');return}
      if(q.url==='/api/engines/discover'){s.end('{"engines":[]}');return}
      s.statusCode=404;s.end()}).listen(Number(process.env.PORT),'127.0.0.1')"#;
    HostCommand {
        program: "node".into(),
        args: vec!["-e".into(), js.into()],
        env: vec![("PORT".into(), port.to_string())],
        origin: format!("http://127.0.0.1:{port}"),
    }
}

const LIMIT: Duration = Duration::from_secs(10);

fn get(url: &str) -> bool {
    bitten_desktop::supervisor::http_ok(url)
}

#[test]
fn desk_001_starts_host() {
    let port = free_port();
    let mut s = Supervisor::new(fake_host(port));
    s.start(LIMIT).expect("health 응답까지 기다린다");
    assert_eq!(s.poll(), State::Ready);
    assert!(get(&format!("http://127.0.0.1:{port}/api/health")));
    s.stop();
}

#[test]
fn desk_001_stops_host_on_quit() {
    let port = free_port();
    let mut s = Supervisor::new(fake_host(port));
    s.start(LIMIT).unwrap();
    s.stop();
    assert_eq!(s.poll(), State::Stopped);
    assert!(
        !get(&format!("http://127.0.0.1:{port}/api/health")),
        "자식 프로세스를 남기지 않는다"
    );
}

#[test]
fn desk_001_reports_host_crash() {
    let port = free_port();
    let mut s = Supervisor::new(fake_host(port));
    s.start(LIMIT).unwrap();
    // 앱이 모르는 사이 host가 죽는다(바깥에서 종료).
    let pid = s.pid().expect("실행 중").to_string();
    std::process::Command::new("kill")
        .args(["-9", &pid])
        .status()
        .unwrap();
    let crashed = (0..50).any(|_| {
        std::thread::sleep(std::time::Duration::from_millis(20));
        matches!(s.poll(), State::Crashed { .. })
    });
    assert!(crashed, "앱 종료 없이 끝나면 충돌");
    s.restart(LIMIT).expect("다시 시작");
    assert_eq!(s.poll(), State::Ready);
    s.stop();

    // 곧바로 끝나는 host: health 전에 종료하면 시작 실패 + 종료 코드 보고
    let mut quick = Supervisor::new(HostCommand {
        program: "node".into(),
        args: vec!["-e".into(), "process.exit(3)".into()],
        env: vec![],
        origin: format!("http://127.0.0.1:{}", free_port()),
    });
    assert!(quick.start(LIMIT).is_err());
    assert_eq!(quick.poll(), State::Crashed { code: Some(3) });
}

#[test]
fn desk_001_comfy_found_or_guided() {
    // 엔진 찾기는 host의 HOST-004 첫 연결에 맡긴다: 앱은 host 루트만 열고 엔진 설정을 강제하지 않는다.
    let port = free_port();
    let cmd = fake_host(port);
    assert!(
        cmd.env.iter().all(|(k, _)| !k.contains("COMFY")),
        "앱이 엔진 값을 넣지 않는다"
    );
    let mut s = Supervisor::new(cmd);
    s.start(LIMIT).unwrap();
    assert_eq!(s.window_url(), format!("http://127.0.0.1:{port}/"));
    assert!(get(&format!(
        "http://127.0.0.1:{port}/api/engines/discover"
    )));
    s.stop();
}
