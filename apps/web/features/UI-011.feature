@UI-011
Feature: 화면 언어

  Scenario Outline: 저장한 언어가 없으면 브라우저 언어로 시작한다
    Given 저장한 언어가 없고 브라우저 언어가 "<브라우저>"
    When 화면 언어를 정하면
    Then 화면 언어는 "<언어>"다

    Examples:
      | 브라우저 | 언어 |
      | ko-KR    | ko   |
      | en-US    | en   |
      | fr-FR    | en   |

  Scenario: 설정에서 고른 언어는 다시 열어도 유지된다
    Given 브라우저 언어가 "ko-KR"인 기기
    When 설정에서 "en"을 고르고 화면을 다시 열면
    Then 화면 언어는 "en"이고 문구도 영어다
