# M4 워크플로 단위 GPU 빌려주기

- 목표: 호스트가 고른 워크플로만 초대받은 사람에게 공개(허용 입력 칸만 수정), 기한·횟수 한도, 즉시 중지·강퇴, 사용 기록
- 선행: m3-colab-host
- 근거: 함께 쓰기 방(`SHARE-001`)·공정 큐(`JOB-004`·`JOB-005`)는 있으나 워크플로 단위 공개·입력 칸 제한·사용 한도 부재
- 계약: SHARE-017 · JOB-004 · JOB-005 · SHARE-008
- 검사: SHARE-017, share_017_lend_scope, share_017_input_whitelist, share_017_quota_expiry, share_017_revoke, share_017_guest_run_flow
- 리팩토링: packages/domain 공유 권한 · 방 권한과 워크플로 공개 범위를 한 정책 객체로 통합
