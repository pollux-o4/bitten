@SHARE-007
Feature: 나가기(참여자 스스로)

  Scenario: 기본으로 나가면 모두 지운다
    Given 아무것도 남기지 않기로 고른 참여자
    When 나가면
    Then 세션·대기 작업·봉인본·계정을 지우고 공용 사본을 내린다

  Scenario: 남겨 두기와 공용에 남기기를 고르면
    Given 그림 남겨 두기와 공용에 남기기를 고른 참여자
    When 나가면
    Then 세션·대기 작업만 끊고 봉인본·계정은 두며 공용 사본은 익명으로 남는다

  Scenario: 방장은 나갈 수 없다
    Given 방장
    Then 나가기가 막힌다

  Scenario: 나간 참여자는 다시 바뀌지 않는다
    Given 나간 참여자
    Then 멈춤·내보내기·나가기가 모두 막힌다
