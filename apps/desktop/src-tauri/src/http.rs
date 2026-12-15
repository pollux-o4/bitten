//! 로컬 HTTP와 배포용 HTTPS GET. HTTPS는 데스크톱 host와 같은 Node 런타임을 사용한다.
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

pub fn get(url: &str, timeout: Duration) -> Result<Vec<u8>, String> {
    if url.starts_with("https://") {
        return get_https(url, timeout);
    }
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

fn get_https(url: &str, timeout: Duration) -> Result<Vec<u8>, String> {
    const DOWNLOAD: &str = r#"
        const [address, limit] = process.argv.slice(1);
        const signal = AbortSignal.timeout(Number(limit));
        let url = new URL(address);
        for (let remaining = 5; remaining >= 0; remaining--) {
            if (url.protocol !== 'https:') throw new Error('HTTPS required');
            const response = await fetch(url, { signal, redirect: 'manual' });
            if (response.ok) {
                process.stdout.write(Buffer.from(await response.arrayBuffer()));
                process.exitCode = 0;
                break;
            }
            await response.body?.cancel();
            const location = response.headers.get('location');
            if (response.status < 300 || response.status >= 400 || !location || remaining === 0)
                throw new Error('download failed');
            url = new URL(location, url);
        }
    "#;
    let response = std::process::Command::new("node")
        .args(["--input-type=module", "-e", DOWNLOAD, "--", url])
        .arg(timeout.as_millis().to_string())
        .output()
        .map_err(|err| format!("다운로드 실행 실패: {err}"))?;
    if !response.status.success() {
        return Err("HTTPS 다운로드 실패".into());
    }
    Ok(response.stdout)
}
