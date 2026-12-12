@GIT-001
Feature: 커밋 메시지 형식

  Scenario Outline: 제목 줄의 형식을 판정한다
    Given 커밋 제목 "<제목>"
    When 형식을 검사하면
    Then 통과는 "<통과>"다

    Examples:
      | 제목                                      | 통과   |
      | feat(host): 참여자 정책(SHARE-001)        | 예     |
      | docs: 계획 정리                           | 예     |
      | Merge branch 'dev'                        | 예     |
      | fixup! feat: 무엇                         | 예     |
      | design(ui): 버튼                          | 아니오 |
      | 버튼 색 바꿈                              | 아니오 |
      | feat:붙여 씀                              | 아니오 |
