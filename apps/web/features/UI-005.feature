@UI-005
Feature: 화면 문구는 사람 말로 읽힌다

  Scenario Outline: 이름 뒤 조사는 받침에 맞춰 하나로 고른다
    Given 문구 "<틀>"
    When 이름 "<이름>"을 넣으면
    Then "<결과>"로 보인다

    Examples:
      | 틀                 | 이름     | 결과             |
      | {name}(으)로 보임  | 9JB      | 9JB로 보임       |
      | {name}(으)로 보임  | 한별     | 한별로 보임      |
      | {name}(으)로 보임  | 서울숲   | 서울숲으로 보임  |
      | {name}(으)로 보임  | TOM      | TOM으로 보임     |
      | {name}을(를) 지움  | 갤러리   | 갤러리를 지움    |
      | {name}이(가) 켜짐  | AMD      | AMD가 켜짐       |
      | {name}이(가) 켜짐  | 작업실   | 작업실이 켜짐    |

  Scenario: 사전 문구는 이름 없는 조사 표시나 개발 용어를 보이지 않는다
    Given 한국어 사전
    When 문구 규칙으로 훑으면
    Then 어긋난 키가 없다
