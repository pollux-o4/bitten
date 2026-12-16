@SEC-001
Feature: SEC-001 워크플로 비밀 칸 — 키는 파일에만 있고 응답·기록에는 없다

  Scenario Outline: sec_001_name 입력 이름으로 비밀 칸을 가른다
    When 입력 이름 "<이름>"을 판정하면
    Then 비밀 칸 여부는 "<비밀>"이다

    Examples:
      | 이름           | 비밀 |
      | api_key        | 예   |
      | OPENAI_API_KEY | 예   |
      | password       | 예   |
      | max_tokens     | 아니오 |
      | tokenizer      | 아니오 |

  Scenario: sec_001_detail 상세 응답은 비밀 칸 값을 비우고 상태만 싣는다
    Given 노드 3의 api_key가 "sk-123"이고 text가 "cat"인 워크플로 상세가 있다
    When 상세를 가리면
    Then 옵션 "3.api_key"의 값은 ""이고 상태는 "set"이다
    And 지도 위젯 api_key의 값은 ""이고 상태는 "set"이다
    And 그래프의 api_key는 ""이다
    And 옵션 "3.text"의 값은 "cat" 그대로다

  Scenario: sec_001_values 기록·확장 결과 값에서는 비밀 칸이 빠진다
    Given 보낸 값이 "3.api_key=sk-new,3.text=dog"이다
    When 기록용 값을 만들면
    Then 값은 "3.text=dog"만 남는다
