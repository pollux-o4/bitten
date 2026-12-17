@SHARE-016
Feature: 방장 본인 폰 페어링(QR)

  Scenario: share_016_owner_pairing_normal 루프백에서 발급한 코드로 교환한 토큰이 검증된다
    Given 고정 시계와 난수 생성기를 주입한 방장 페어링 저장소
    When 루프백에서 페어링 코드를 발급하고 그 코드로 토큰을 교환하면
    Then 코드와 토큰은 32바이트 base64url이고 발급된 토큰은 검증을 통과한다

  Scenario: share_016_owner_pairing_remote_forbidden 원격에서 발급을 요청하면 거절된다
    Given 고정 시계와 난수 생성기를 주입한 방장 페어링 저장소
    When 원격에서 페어링 코드 발급을 요청하면
    Then forbidden 오류를 돌려준다

  Scenario: share_016_owner_pairing_expired 2분이 지난 코드는 만료로 거절된다
    Given 고정 시계와 난수 생성기를 주입한 방장 페어링 저장소
    When 루프백에서 코드를 발급하고 2분이 지난 뒤 교환을 시도하면
    Then expired 오류를 돌려준다

  Scenario: share_016_owner_pairing_reuse 이미 쓴 코드는 used, 없는 코드는 invalid로 거절된다
    Given 고정 시계와 난수 생성기를 주입한 방장 페어링 저장소
    When 루프백에서 발급한 코드를 한 번 교환한 뒤 같은 코드와 없는 코드로 다시 시도하면
    Then 같은 코드는 used, 없는 코드는 invalid 오류를 돌려준다

  Scenario: share_016_owner_pairing_revoke_all revokeAll 호출 후 기존 토큰은 무효가 된다
    Given 고정 시계와 난수 생성기를 주입한 방장 페어링 저장소
    When 루프백에서 코드를 발급해 토큰을 받은 뒤 revokeAll을 호출하면
    Then 기존 토큰의 검증 결과는 거짓이다

  Scenario: share_016_owner_pairing_wired 이 PC에서 만든 코드로 밖의 폰이 방장으로 들어온다
    Given host가 떠 있다
    When 밖의 폰이 코드 없이 방장 화면을 열면
    Then 401로 막힌다
    When 밖의 폰이 짝 코드를 만들려 하면
    Then 막힌다
    When 이 PC가 짝 코드를 만들고 밖의 폰이 그 코드로 기기를 등록하면
    Then 폰은 방장 쿠키를 받고 방장 화면을 연다
    And 같은 코드는 다시 쓸 수 없다

  Scenario: share_016_relay_origin_qr_pairing Relay 출처에서 QR 연결
    Given host가 떠 있고 중계 출처가 등록되어 있다
    When 등록되지 않은 출처에서 POST 요청을 보내면
    Then 403으로 막힌다
    When 등록된 중계 출처에서 방장 짝 코드로 기기를 등록하면
    Then 201로 방장 쿠키를 받는다
