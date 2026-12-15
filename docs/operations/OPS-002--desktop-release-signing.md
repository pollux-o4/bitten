# OPS-002 · 데스크톱 업데이트 서명 키·배포

- 대상: `DESK-002` 앱 업데이트 · 배포처: GitHub Releases.
- 매니페스트 하나에 설치 파일 하나를 담는다. 자동화 대상은 Linux AppImage 한 아키텍처다.
- 현재 데스크톱 앱은 Node와 host 진입점(`BITTEN_HOST_ENTRY` 또는 개발 트리)이 필요하다. 배포 대상 환경에서 앱 시작을 확인한 뒤 공개한다.

## 최초 1회

1. 터미널에서 `pnpm desktop:release key`를 실행하고 키 암호를 설정한다. 기본 키 경로는 `~/.tauri/bitten.key`이며, 기존 키는 보존한다.
2. `.env`에 `TAURI_SIGNING_PRIVATE_KEY_PATH`(개인키의 절대 경로), `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, `BITTEN_UPDATE_PUBKEY`(`.pub` 파일 내용), `BITTEN_UPDATE_URL`(`https://github.com/<소유자>/<저장소>/releases/latest/download/latest.json`)을 설정한다.
3. 개인키와 암호를 비밀번호 관리자에 백업한다. 잃으면 기존 설치본은 새 업데이트를 받을 수 없다.

## 배포마다

1. `tauri.conf.json`과 `Cargo.toml`을 같은 정식 버전으로 올린다. `pnpm desktop:release build`는 이 빌드에 AppImage 번들 설정을 적용한다.
2. 생성된 AppImage로 `pnpm desktop:release prepare <버전> <AppImage 경로> <새 출력 디렉터리>`를 실행한다. 복사한 파일에 서명하고 `latest.json`을 마지막에 쓴다. 실패한 작업은 새 출력 디렉터리에서 다시 실행한다.
3. 배포할 커밋에 원격 `v<버전>` 태그가 있는지 확인한다. 태그 푸시와 배포는 승인 후 진행한다.
4. 승인 후 `pnpm desktop:release publish <출력 디렉터리>`로 AppImage와 `latest.json`을 올린다. GitHub CLI 로그인과 원격 태그가 필요하다.

## 확인

- `pnpm test:desktop`에서 임시 Tauri 키로 서명한 로컬 파일의 매니페스트 파싱, 검증, 실행과 unsigned·위변조 거부를 확인한다.
- 실제 배포에서는 이전 버전에서 업데이트 알림과 설치 후 시작을 확인한다.
