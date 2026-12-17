Feature: JOB-003 작업·에셋 영속화

  Scenario: 재시작 후 끝난 작업과 에셋이 그대로 보인다
    Given SQLite 저장소에 완료된 작업과 에셋을 저장한다
    When 같은 DB 파일로 저장소를 다시 연다
    Then 완료된 작업과 에셋을 그대로 읽을 수 있다

  Scenario: 재시작 후 끝나지 않은 작업은 저장된 prompt id를 유지한다
    Given SQLite 저장소에 실행 중인 작업과 엔진 prompt id를 저장한다
    When 같은 DB 파일로 저장소를 다시 연다
    Then 작업의 상태와 엔진 prompt id가 그대로 복구된다

  Scenario: 이전 assets.json이 있으면 첫 실행에 가져오고 migrated로 이름을 바꾼다
    Given 데이터 디렉터리에 이전 assets.json 파일이 있다
    When SQLite 저장소를 처음 연다
    Then 에셋이 저장소로 가져와지고 assets.json.migrated로 이름이 바뀐다
