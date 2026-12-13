@LIC-001
Feature: Pro 라이선스 오프라인 확인과 14일 체험

  Scenario: 네트워크 없이 서명된 라이선스를 확인한다
    Given 네트워크가 끊겨 있다
    When 발급 키로 서명한 Pro 토큰을 확인하면
    Then 라이선스가 통과하고 등급은 pro다

  Scenario Outline: 위조·손상된 토큰은 거절한다
    When "<토큰>" 토큰을 확인하면
    Then "<사유>"로 거절한다

    Examples:
      | 토큰         | 사유      |
      | 점 없음      | format    |
      | 다른 키 서명 | signature |
      | 본문 바꿈    | signature |
      | 잘못된 본문  | payload   |

  Scenario: 그림을 지워도 체험은 다시 시작되지 않는다
    Given 첫 그림을 15일 전에 만들었다
    When 그림을 모두 지우고 등급을 물으면
    Then 등급은 free다

  Scenario Outline: 등급은 라이선스와 첫 이미지 시각으로 정한다
    Given 라이선스는 "<라이선스>"이고 첫 이미지는 "<첫 이미지>"다
    When 지금 등급을 정하면
    Then 등급은 "<등급>"이다

    Examples:
      | 라이선스 | 첫 이미지 | 등급  |
      | 없음     | 아직      | free  |
      | 없음     | 13일 전   | trial |
      | 없음     | 15일 전   | free  |
      | 유효     | 15일 전   | pro   |
      | 유예 중  | 15일 전   | pro   |
      | 만료     | 13일 전   | trial |
      | 만료     | 15일 전   | free  |
      | 없음     | 내일      | free  |

  Scenario: 결제 기간이 끝나면 3일 유예 동안 Pro이고 유예 끝을 알린다
    Given 결제 기간이 하루 전에 끝난 라이선스
    When 등급을 정하면
    Then 등급은 pro이고 유예는 이틀 뒤에 끝난다

  Scenario: 시계를 되돌려도 라이선스 만료가 늦춰지지 않는다
    Given 유예까지 끝난 라이선스를 이 기기가 이미 확인했다
    When 시계를 결제 기간 안으로 되돌리고 등급을 정하면
    Then 등급은 pro가 아니다
