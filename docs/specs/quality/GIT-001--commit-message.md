# GIT-001 · 커밋 메시지 형식

- 제목: `<타입>(<범위>)?: <요약>`. 범위는 선택, 요약에 관련 명세 ID를 괄호로 단다(`feat(host): …(SHARE-001)`).
- 타입: `feat` `fix` `refactor` `perf` `test` `docs` `style` `build` `ci` `chore` `revert` `merge` `release`. `release:`는 `dev→main` 출시 병합 전용.
- Git이 만드는 `Merge …`·`Revert "…"`·`fixup!`·`squash!` 제목은 통과시킨다.
- 강제: lefthook `commit-msg`. 검증: `scripts/quality/features/GIT-001.feature`.
