@PERF-001
Feature: 전송량 줄이기(화면 불변)

  Scenario Outline: 글 형식 응답은 받는 쪽이 아는 방식으로 압축된다
    Given 웹 산출물을 내는 host
    When "<경로>"를 accept-encoding "<받기>"로 요청하면
    Then content-encoding은 "<압축>"이고 풀면 원본과 같다

    Examples:
      | 경로                 | 받기               | 압축     |
      | /assets/app.js       | br, gzip           | br       |
      | /assets/app.js       | gzip               | gzip     |
      | /assets/app.js       | identity           | 없음     |
      | /assets/font.woff2   | br, gzip           | 없음     |
      | /api/assets          | gzip, deflate, br  | br       |

  Scenario: 해시 이름 산출물은 오래 캐시하고 셸은 매번 확인한다
    Given 웹 산출물을 내는 host
    When "/assets/app.js"와 "/"를 요청하면
    Then 산출물은 immutable 캐시이고 셸은 no-cache다

  Scenario: POST 응답은 압축하지 않는다
    Given 웹 산출물을 내는 host
    When 큰 JSON을 돌려주는 POST를 accept-encoding "br"로 요청하면
    Then content-encoding이 없다

  Scenario: 중계 전달은 압축 없이 받아 머리에 압축 표시를 남기지 않는다
    Given 압축을 켠 host 앞의 중계 전달
    When 휴대폰이 "br" 받기로 산출물을 요청하면
    Then 중계 응답 본문은 원본이고 content-encoding 머리가 없다

  Scenario: 목록 응답은 내부 필드와 기본값을 생략한다
    Given 자산과 작업이 있는 host
    When "/api/assets"와 "/api/jobs"를 요청하면
    Then 자산 목록에는 jobId와 기본 favorite·location이 없고 작업 목록에는 내부 시각 필드가 없다
