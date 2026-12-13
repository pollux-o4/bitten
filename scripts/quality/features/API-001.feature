@API-001
Feature: HTTP 경로는 자원 중심

  Scenario Outline: 경로 하나를 판정한다
    When 경로 "<경로>"를 재면
    Then 동사 조각은 "<동사>"이고 모양 위반은 "<모양>"이다

    Examples:
      | 경로                              | 동사   | 모양                     |
      | /api/member/sessions              |        |                          |
      | /api/jobs/:id/cancel              | cancel |                          |
      | /api/share/members/:id/kick       | kick   |                          |
      | /api/app.webmanifest              |        |                          |
      | /api/workflowFolders              |        | /api/workflowFolders     |
      | /health                           |        | /health                  |
      | /mcp                              |        |                          |
