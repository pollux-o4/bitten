@SHARE-011
Feature: 1:1 메시지 종단간 암호화(기기 쪽)

  Background:
    Given 지수와 민지가 각자 메시지 열쇠를 가졌고 방장은 둘 다 모른다

  Scenario: share_011_seal_roundtrip 지수가 봉한 글은 민지와 지수 자신의 기기만 연다
    When 지수가 민지에게 "노을 프롬프트"를 봉해 보내면
    Then 민지 기기는 "노을 프롬프트"를 읽는다
    And 지수의 다른 기기도 자기가 보낸 "노을 프롬프트"를 읽는다
    And 방장 열쇠로는 어느 봉투도 열리지 않는다

  Scenario Outline: share_011_reject_tamper host가 봉투를 <조작>하면 기기는 열 수 없는 글로 둔다
    When 지수가 민지에게 "노을 프롬프트"를 봉해 보내고 host가 <조작>
    Then 민지 기기는 그 글을 열 수 없다

    Examples:
      | 조작                              |
      | nonce를 바꾼다                    |
      | 방장 열쇠로 보낸 것처럼 지어낸다   |
      | 봉투 본문 한 글자를 바꾼다         |

  Scenario: share_011_safety_same 안전 번호는 두 사람 화면에서 같고 열쇠가 바뀌면 달라진다
    Then 지수와 민지가 보는 안전 번호는 60자리로 같다
    And 민지 열쇠가 바뀌면 안전 번호가 달라진다

  Scenario: share_011_outbox 보내기에 실패한 글은 말풍선으로 남고 다시 보내면 한 번만 간다
    Given 민지 열쇠가 아직 host에 없다
    When 지수가 "안녕"을 보내면
    Then 대화에 "안녕"이 실패로 남는다
    When 민지가 열쇠를 등록하고 지수가 다시 보내면
    Then 대화에 "안녕"이 한 번만 보낸 글로 있다

  Scenario: share_011_unlock_in_place 열쇠가 잠긴 기기는 대화 화면에서 풀면 바로 보낸다
    Given 지수 기기 열쇠가 잠겨 있다
    Then 대화는 잠김으로 보인다
    When 지수가 그 자리에서 복구 비밀번호로 풀면
    Then 대화는 잠김이 아니고 "안녕"을 보낸다
