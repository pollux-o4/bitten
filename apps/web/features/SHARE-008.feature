@SHARE-008
Feature: SHARE-008 참여자 결과 옆의 실행 값

  Scenario Outline: share_008_settings 봉인을 푼 실행 값은 프롬프트와 바꾼 값만 꺼내고 깨진 본문은 비운다
    Given 푼 본문이 '<본문>'이다
    Then 프롬프트는 "<프롬프트>"이고 바꾼 값은 <개수>개다

    Examples:
      | 본문                                            | 프롬프트 | 개수 |
      | {"prompt":"고양이","values":{"6.text":"고양이"}} | 고양이   | 1    |
      | {"prompt":"고양이"}                              | 고양이   | 0    |
      | 깨짐                                            |          | 0    |
      | [1,2]                                           |          | 0    |
