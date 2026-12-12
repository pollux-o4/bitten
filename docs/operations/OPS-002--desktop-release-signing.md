# OPS-002 · 데스크톱 업데이트 서명 키·배포

- 대상: `DESK-002` 앱 업데이트 · 배포처: GitHub Releases · 업로드는 외부 공개라 매번 승인 후 실행한다.

## 비밀값 위치

| 값          | 위치                                                                         |
| ----------- | ---------------------------------------------------------------------------- |
| 서명 개인키 | 로컬 파일(예: `~/.tauri/bitten.key`) · 경로·암호는 `.env`에만                |
| 공개키      | 빌드 환경 변수 `BITTEN_UPDATE_PUBKEY`(앱에 들어감, 비밀 아님)                |
| 배포 주소   | 빌드 환경 변수 `BITTEN_UPDATE_URL`(`…/releases/latest/download/latest.json`) |

## 최초 1회: 키 만들기

1. `pnpm --filter @bitten/desktop exec tauri signer generate -w ~/.tauri/bitten.key` · 암호를 정한다.
2. 출력된 공개키(base64 한 줄)를 `.env`의 `BITTEN_UPDATE_PUBKEY`에, 배포 주소를 `BITTEN_UPDATE_URL`에 적는다.
3. 개인키 파일과 암호는 비밀번호 관리자에 백업한다. 잃으면 기존 설치본은 새 업데이트를 받을 수 없다.

## 배포마다

1. `tauri.conf.json`·`Cargo.toml`의 버전을 올린다. 첫 배포는 `bundle.active`를 `true`로 바꾼다.
2. `.env`를 불러온 셸에서 `pnpm --filter @bitten/desktop exec tauri build` · OS별 설치 파일이 생긴다.
3. `pnpm --filter @bitten/desktop exec tauri signer sign -f ~/.tauri/bitten.key <설치 파일>` · `.sig` 내용이 서명이다.
4. `latest.json`을 만든다: `{"version":"<버전>","url":"<설치 파일 Releases 주소>","signature":"<.sig 내용>"}`.
5. 승인 후 `gh release create v<버전> <설치 파일> latest.json`.

## 확인

- 이전 버전 앱을 켜면 "새 버전 … 설치할까요?" 창이 뜬다. 「나중에」는 아무것도 바꾸지 않는다.
- 서명을 지운 `latest.json`으로는 설치되지 않는다(`desk_002_rejects_unsigned_update`).
