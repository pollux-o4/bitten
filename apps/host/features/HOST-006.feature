@HOST-006
Feature: Colab을 GPU 제공자(일꾼)로 내 방 엔진에 연결

  Scenario: 방장이 Colab 일꾼 주소와 토큰을 등록하면 일꾼으로 보이고 토큰은 드러나지 않는다
    Given 엔진이 없는 방장 host가 있다
    When Colab 노트북이 낸 일꾼 주소와 토큰을 일꾼 역할로 등록하면
    Then 엔진 목록과 상태에 역할 worker로 보이고 토큰은 어느 응답에도 없다
    And 일꾼 연결에는 그 토큰이 전달된다

  Scenario: 일꾼은 bitten 작업 배정 후보에서 빠진다
    Given 켜진 내 엔진 하나와 켜진 Colab 일꾼 하나가 있다
    When 작업 배정 후보를 고르면
    Then 내 엔진만 후보로 남는다

  Scenario: host 전체 세션 값은 상태에 싣지 않는다
    Given 일꾼 없이 뜬 host가 있다
    When 상태를 조회하면
    Then 세션 정보가 없다

  Scenario: 일꾼 세션 끝 시각을 등록하면 상태의 그 일꾼 항목에 싣는다
    Given 엔진이 없는 방장 host가 있다
    When 세션 끝 시각과 함께 Colab 일꾼을 등록하면
    Then 상태의 그 일꾼 항목에 끝 시각이 보인다

  Scenario: 노트북이 낸 일꾼 코드를 bitten이 그대로 읽는다
    Given Colab 노트북 마지막 칸의 일꾼 코드 함수가 있다
    When 일꾼 주소·토큰·세션 끝으로 코드를 만들면
    Then bitten 일꾼 코드 해석기가 같은 주소·토큰·세션 끝을 읽는다

  Scenario: RemoteWorker 서버 칸이 등록된 일꾼을 가리키면 제출 순간 실제 주소로 바꾼다
    Given 서버 칸에 일꾼 엔진 id를 적은 워크플로와 등록된 Colab 일꾼이 있다
    When 그 워크플로를 내 엔진에서 실행하면
    Then 엔진에 제출된 그래프의 서버 칸은 일꾼의 실제 주소이고 토큰은 없다

  Scenario: 일꾼 토큰은 RemoteWorker 토큰 표로만 나간다
    Given 토큰 표 경로가 정해진 방장 host가 있다
    When Colab 일꾼을 등록하면
    Then 토큰 표 파일에 일꾼 origin과 토큰이 기록되고 응답에는 토큰이 없다
    When 그 일꾼을 삭제하면
    Then 토큰 표 파일에서 그 일꾼이 빠진다

  Scenario: 노트북의 방 칸은 host가 읽는 설정 이름과 API 경로만 쓴다
    Given 노트북의 방 켜기 칸이 있다
    When 칸이 쓰는 설정 이름과 API 경로를 모으면
    Then 모두 host가 읽는 환경변수와 계약 경로에 있다
