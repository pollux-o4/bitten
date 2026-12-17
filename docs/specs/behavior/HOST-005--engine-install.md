# HOST-005 · ComfyUI 자동 설치 오케스트레이터

- 목적: ComfyUI 자동 설치를 `consent → download → verify → extract → register → done` 단계로 오케스트레이션한다(`ADR-0018` m2, Facade).
- 동의: 사용자가 `GPL-3.0` 라이선스에 동의하지 않으면 어떤 I/O 포트도 호출하지 않고 `no_consent`로 종료한다.
- 공간 검사: 다운로드 전에 대상 경로의 남은 공간이 `bytes * 2.5` 미만이면 `no_space`로 중단한다.
- 무결성: 다운로드 파일의 SHA-256 해시가 요청 값과 다르면 압축을 풀지 않고 `hash_mismatch`로 중단한다.
- 실패 처리: 다운로드(`download_failed`)·압축 해제(`extract_failed`) 실패 시 해당 단계에서 `failed`를 알리고 즉시 멈춘다.
- 기기 중립(`CFG-001`): 다운로드 URL과 해시는 호출자가 전달한 값만 사용하며 코드에 하드코딩하지 않는다.
- `GET /api/engine-install/plan`: `probeGpu`+`detectGpuRuntime` 결과와 환경변수(`BITTEN_ENGINE_SOURCE_URL`·`_SHA256`·`_BYTES`) 설치 원본을 반환한다.
- `POST/GET /api/engine-installs`: 방장 전용으로 자동 설치를 시작(202)하고 진행·완료 상태를 조회한다.
- 검증: `host_005_comfy_autoinstall*` · `host_005_install_wired` (거킨 `@HOST-005`, 모든 I/O는 가짜 포트로 주입).
