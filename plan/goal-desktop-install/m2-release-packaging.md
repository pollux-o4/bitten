# M2 3OS 코드 서명·공증 및 정적 품질 게이트 정리

- 목표: 3OS CI 패키징·코드 서명·공증을 자동화하고 정적 검사 포맷 오류를 해소해 배포 파이프라인 고정
- 선행: m1-comfy-autoinstall
- 근거: 단위 테스트·typecheck·knip·depcruise·quality는 통과하나 pnpm static에서 TEST-001 표 포맷 오류 1건 실패 및 3OS 서명 배포 파이프라인 미완
- 계약: TEST-001 · DESK-002
- 검사: TEST-001, desk_ci_packaging_3os, desk_updater_signature_verify
- 승인: 외부 릴리스 배포·발행 및 코드 서명 인증서 등록 전 사용자 승인
- 리팩토링: apps/desktop 릴리스 워크플로 · 서명·공증 단계와 업데이터 검증 공통화
