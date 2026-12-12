@DOC-001
Feature: 문서 ID는 저장소에 하나

  Scenario Outline: 같은 ID를 가진 문서 파일을 찾는다
    Given 문서 파일 "<파일들>"
    When 겹치는 ID를 찾으면
    Then 겹친 ID는 "<겹침>"이다

    Examples:
      | 파일들                                                                    | 겹침     |
      | docs/decisions/a/ADR-0009--x--current.md docs/decisions/b/ADR-0009--y--proposed.md | ADR-0009 |
      | docs/decisions/a/ADR-0009--x--current.md docs/decisions/b/ADR-0019--y--proposed.md |          |
      | docs/specs/behavior/GEN-001--a.md docs/specs/quality/GEN-001--b.md                 | GEN-001  |
