# PERF-001 · 전송량·응답 예산(화면 불변)

- 상태: draft · 기준선: `scripts/perf/baseline.json`(`node scripts/perf/measure.ts`, 시드 301장·5회 중앙값) · 화면 불변 증명: `scripts/perf/visual.ts`
- 원칙: 모양·동작·문구 변화 없이 전송 바이트와 대기만 줄임. 효과는 측정값으로만 주장.

1. **압축**: host가 내는 글 형식(HTML·JS·CSS·JSON·SVG)은 요청의 `accept-encoding`에 따라 br 우선, 다음 gzip. 1KB 미만·이미 압축된 형식(woff2·png·jpeg·webp)·SSE는 제외. 응답에 `vary: accept-encoding`.
2. **API 압축 범위**: `GET` 응답만(비밀값이 섞일 수 있는 `POST` 응답은 BREACH 계열 위험으로 제외).
3. **정적 캐시**: 해시 이름 산출물(`/assets/*`)은 `cache-control: public, max-age=31536000, immutable`, 셸(`index.html` 등)은 `no-cache`. 정적 압축 결과는 파일 수정 시각 기준으로 메모리에 한 번만 만듦.
4. **중계 경로**: 중계 전달(`RELAY-001`)은 host에 `accept-encoding: identity`로 요청(종단간 채널 안 이중 처리 방지), 응답 머리의 `content-encoding`·`content-length` 비전달.
5. **예산**: 첫 화면 전송 바이트·갤러리 전송 바이트는 기준선의 절반 이하. 회귀 시 원인 자원을 `measure.ts --detail`로 확인.
6. **목록 응답 경량화**: `GET /api/jobs`는 `JobDto` 밖 내부 필드(`startedAt`·`finishedAt`)를 제외하고, `GET /api/assets`는 화면 목록에서 쓰지 않는 `jobId`와 기본값(`favorite: false`, `location: 'library'`)을 생략. 응답 생성은 O(n) 유지.

## 검증

- 시나리오: `apps/host/features/PERF-001.feature`
- 단위: `perf_001_*`
