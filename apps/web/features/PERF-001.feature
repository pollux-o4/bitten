@PERF-001
Feature: 웹 첫 화면 청크 분리와 프리캐시 축소(화면 불변)

  Scenario: 첫 화면은 다른 화면의 무거운 청크를 미리 받지 않는다
    Given apps/web 빌드 산출물 설정
    When manualChunks 구성을 확인하면
    Then 워크플로 노트 번역 사전은 별도 청크로 분리된다

  Scenario: 서비스 워커 프리캐시는 오프라인 셸에 불필요한 대용량 청크를 제외한다
    Given apps/web 서비스 워커 빌드 플러그인
    When 프리캐시 대상 필터를 적용하면
    Then 노트 번역 사전 청크는 프리캐시 목록에서 제외되고 셸 자산은 포함된다
