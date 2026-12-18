@SHARE-018
Feature: 방 연결

  Background:
    Given 함께 쓰기를 켠 방 "가" host와 방 "나" host

  Rule: 연결 코드와 승인

    Scenario: 코드를 붙이면 양쪽에 대기 연결이 생기고 승인하면 함께 활성이다
      When "가" 방장이 연결 코드를 만들고 "나" 방장이 그 코드를 붙이면
      Then "가"에는 "pending-in", "나"에는 "pending-out" 연결이 생긴다
      And 두 연결의 안전 번호는 같은 30자리 숫자다
      When "가" 방장이 승인하면
      Then 두 연결 모두 "active"다

    Scenario: 쓴 코드와 지난 코드는 다시 쓸 수 없고 없는 코드와 응답이 구분된다
      Given "가" 방장이 만든 연결 코드
      When "나" 방장이 그 코드를 두 번 붙이면
      Then 두 번째는 409 "link.codeUsed"다
      When 1시간 넘게 지난 코드를 붙이면
      Then 410 "link.codeExpired"다
      When 비밀이 틀린 코드를 붙이면
      Then 401 "link.codeInvalid"다

    Scenario: 응답한 방 지문이 코드와 다르면 연결을 맺지 않는다
      Given 코드의 지문과 다른 방 키로 응답하는 "가"
      When "나" 방장이 그 코드를 붙이면
      Then 400 "link.keyMismatch"이고 "나"에 연결이 없다

  Rule: 방 사이 호출 서명

    Scenario Outline: 서명이 맞지 않는 방 사이 호출은 거절된다
      Given 활성 연결
      When "나"가 "<문제>" 서명으로 워크플로 목록을 부르면
      Then <상태> "<코드>"다

      Examples:
        | 문제           | 상태 | 코드             |
        | 5분 넘게 어긋난 시각 | 401  | link.clock       |
        | 다시 쓴 nonce  | 401  | link.replay      |
        | 다른 방 키     | 401  | link.keyMismatch |

    Scenario: 고정한 키와 다른 키로 오면 연결이 깨짐으로 바뀐다
      Given 활성 연결
      When "나"가 다른 방 키로 서명해 부르면
      Then "가"의 그 연결은 "broken"이다

    Scenario: 승인 전 연결로는 위임 실행을 받지 않는다
      Given 대기 연결
      When "나"가 위임 실행을 보내면
      Then 403 "link.notActive"다

  Rule: 위임 실행과 봉인

    Scenario: 연결에 공개한 워크플로의 바꿀 칸만 상대에게 보인다
      Given 활성 연결과 "가"가 그 연결에 공개한 워크플로 "풍경"
      When "나"가 워크플로 목록을 부르면
      Then 목록에는 "풍경"의 이름과 바꿀 칸만 있고 그래프·엔진 정보는 없다

    Scenario: 위임 실행 결과는 맡긴 사람 키로 봉인되어 회수 뒤 받은 방에서 지워진다
      Given 활성 연결과 "가"가 공개한 워크플로 "풍경"
      When "나" 방장이 "풍경"을 "가"에 위임 실행하면
      Then "가"는 봉인본만 보관하고 "가" 방장은 그것을 열 수 없다
      And "나"가 조각을 받아 열면 그림이고 "나" 갤러리에 저장된다
      And 회수를 확인하면 "가"의 봉인본은 사라진다

    Scenario: 공개 칸 밖 값이 섞인 위임 실행은 통째로 거절된다
      Given 활성 연결과 "가"가 공개한 워크플로 "풍경"
      When "나"가 공개 안 된 칸 값을 섞어 위임 실행하면
      Then 400이고 작업이 생기지 않는다

    Scenario: 같은 requestId는 같은 작업으로 응답한다
      Given 활성 연결과 "가"가 공개한 워크플로 "풍경"
      When "나"가 같은 requestId로 위임 실행을 두 번 보내면
      Then 두 응답의 jobId가 같고 "가"의 작업은 하나다

  Rule: 한도와 해제

    Scenario: 연결 한도를 넘으면 받은 방이 거절하고 실패 작업은 세지 않는다
      Given 하루 1회 한도의 활성 연결
      And 실패한 위임 작업 하나
      When "나"가 위임 실행을 두 번 보내면
      Then 첫 번째는 받고 두 번째는 429 "link.quotaExhausted"다

    Scenario: 한쪽이 연결을 끊으면 양쪽 연결이 사라지고 진행 중 위임 작업은 취소된다
      Given 활성 연결과 "가"에서 대기 중인 "나"의 위임 작업
      When "나" 방장이 연결을 끊으면
      Then 두 host 모두 그 연결이 없다
      And "가"의 그 작업은 "canceled"다

  Rule: 참여자 일꾼

    Scenario: 참여자가 보탠 일꾼은 방장 승인 뒤 일꾼 엔진이 되고 토큰은 응답에 없다
      Given "가"의 참여자 "민지"
      When 민지가 약관에 동의하고 일꾼 코드를 보태면
      Then 상태는 "pending"이다
      When "가" 방장이 승인하면
      Then "가"에 일꾼 엔진이 생기고 어떤 응답에도 토큰이 없다

    Scenario: 약관 동의 없는 일꾼 보태기는 거절된다
      Given "가"의 참여자 "민지"
      When 민지가 약관 동의 없이 일꾼 코드를 보태면
      Then 400이다

    Scenario: 남의 일꾼을 거치는 참여자 실행은 거절된다
      Given "가"의 참여자 "민지"가 보탠 활성 일꾼
      When 참여자 "준호"가 그 일꾼을 가리키는 워크플로를 실행하면
      Then 403 "worker.untrusted"다
