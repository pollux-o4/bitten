# NOTI-003 · 앱 아이콘 배지

- 상태: draft · 상위: `NOTI-001` · 정본: `apps/web/pwa/sw.js`(늘리기), `apps/web/src/lib/notify/badge.ts`(비우기)

1. 배지 숫자 = 앱이 안 보이는 동안 기기 알림으로 보인 사건 수. 푸시마다 서비스 워커가 1씩 늘린다(다시 세지 않는다, O(1)).
2. 앱이 보이게 되면 0으로 비운다. 앱이 보이는 동안 온 사건은 세지 않는다(토스트로 이미 봤다).
3. 숫자는 서비스 워커와 앱이 같이 읽는 기기 저장소 하나에 둔다(Cache Storage `bitten-notify` 키). host에 쓰지 않는다.
4. 배지 API(`setAppBadge`)가 없는 기기(Android Chrome)는 OS가 알림 점을 대신 그린다: 우리 쪽 할 일 없음.

## 검증

- web Gherkin `NOTI-003.feature`(푸시 두 번 → 2, 앱 열면 0, 보이는 동안은 그대로)
