@WF-004
Feature: WF-004 확장 단추·대화창 — ComfyUI 화면이 그리는 조작면을 bitten에서 쓴다

  Scenario Outline: wf_004_policy 확장의 POST 조회는 지나가고 ComfyUI 본체 쓰기는 막힌다
    Given 엔진 출처가 "http://127.0.0.1:8188"이다
    When "<방법>" "<주소>"로 요청하면
    Then 판정은 "<판정>"이다

    Examples:
      | 방법 | 주소                                     | 판정 |
      | POST | /remote-prompt-enhancer/profile-options  | 허용 |
      | POST | /api/prompt                              | 막힘 |
      | POST | /userdata/workflows%2Fa.json             | 막힘 |
      | GET  | /api/userdata?dir=workflows              | 허용 |
      | GET  | https://evil.test/x                      | 막힘 |

  Scenario: wf_004_press 단추를 누르면 확장이 채운 목록과 바꾼 값이 상세에 반영된다
    Given 프롬프트 개선 노드 9에 "프로필 새로고침" 단추가 있는 워크플로가 있다
    And 단추를 누르면 확장이 "9.profile_id" 목록을 "a,b"로 채우고 값을 "b"로 바꾼다
    When 이번 실행 값 "9.server_url=http://peer"로 단추 "9.프로필 새로고침"을 누르면
    Then 엔진 화면은 실행 값 "9.server_url=http://peer"을 얹고 단추를 부른다
    And 결과 값은 "9.profile_id=b"이다
    And 상세의 "9.profile_id" 선택지는 "a,b"이다
    And 지도 노드 9의 단추 줄 이름은 "프로필 2개 · 새로고침"이다

  Scenario: wf_004_surface 단추가 띄운 대화창을 비추고 입력을 되돌려 보낸다
    Given 단추를 누르면 확장이 제목 "프로필 관리"와 이름 칸, "저장" 단추가 있는 대화창을 띄운다
    When 단추를 누르면
    Then 결과의 대화창 제목은 "프로필 관리"이고 칸 하나와 단추 하나가 있다
    When 이름 칸에 "night"를 넣고 "저장"을 누르면
    Then 엔진 화면에 "input" 다음 "click"이 전해진다
    And 확장이 대화창을 닫으면 결과에 대화창이 없다
