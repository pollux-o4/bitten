//! 로컬 HTTP GET 하나(host health·가짜 릴리스 서버). 의존성 없이 HTTP/1.0, 2xx 본문만 돌려준다.
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

pub fn get(url: &str, timeout: Duration) -> Result<Vec<u8>, String> {
    let rest = url
        .strip_prefix("http://")
        .ok_or("http:// 주소만 지원(로컬)")?;
    let (host, path) = rest
        .split_once('/')
        .map_or((rest, "/".to_string()), |(h, p)| (h, format!("/{p}")));
    let mut s = TcpStream::connect(host).map_err(|e| e.to_string())?;
    s.set_read_timeout(Some(timeout))
        .map_err(|e| e.to_string())?;
    s.write_all(format!("GET {path} HTTP/1.0\r\nHost: {host}\r\n\r\n").as_bytes())
        .map_err(|e| e.to_string())?;
    let mut buf = Vec::new();
    s.read_to_end(&mut buf).map_err(|e| e.to_string())?;
    let end = buf
        .windows(4)
        .position(|w| w == b"\r\n\r\n")
        .ok_or("응답 머리 없음")?;
    if !(buf.starts_with(b"HTTP/1.") && buf.get(9) == Some(&b'2')) {
        return Err(format!(
            "응답 실패: {}",
            String::from_utf8_lossy(&buf[..end.min(32)])
        ));
    }
    Ok(buf[end + 4..].to_vec())
}
