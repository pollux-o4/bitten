@HOST-005
Feature: ComfyUI 자동 설치 오케스트레이터

  Scenario: host_005_comfy_autoinstall 정상 설치는 동의·공간·다운로드·해시·압축해제·등록 순으로 끝난다
    Given 설치 소스와 충분한 남은 공간이 있고 사용자가 동의했다
    When 엔진 자동 설치를 실행하면
    Then 결과는 성공이고 모든 단계를 순서대로 거쳐 엔진이 등록된다

  Scenario: host_005_comfy_autoinstall 동의가 없으면 I/O 없이 no_consent로 멈춘다
    Given 설치 소스가 있고 사용자가 동의하지 않았다
    When 엔진 자동 설치를 실행하면
    Then 결과는 no_consent 실패이고 어떤 I/O 포트도 호출되지 않는다

  Scenario: host_005_comfy_autoinstall 남은 공간이 부족하면 다운로드 전에 no_space로 멈춘다
    Given 설치 소스의 2.5배보다 적은 남은 공간이 있고 사용자가 동의했다
    When 엔진 자동 설치를 실행하면
    Then 결과는 no_space 실패이고 다운로드는 호출되지 않는다

  Scenario: host_005_comfy_autoinstall 해시가 다르면 압축을 풀지 않고 hash_mismatch로 멈춘다
    Given 설치 소스와 충분한 남은 공간이 있고 다운로드 파일의 해시가 다르다
    When 엔진 자동 설치를 실행하면
    Then 결과는 hash_mismatch 실패이고 압축 해제와 등록은 호출되지 않는다

  Scenario: host_005_install_wired 배선된 host 라우트에 POST하면 완료 상태가 된다
    Given 가짜 포트와 설치 원본 환경변수가 주입된 host 앱이 있다
    When 방장이 엔진 설치 API에 동의로 POST 요청을 보내면
    Then 202로 수락되고 상태 조회에서 완료 결과가 반환된다
