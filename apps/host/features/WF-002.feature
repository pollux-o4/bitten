@WF-002
Feature: 워크플로 옵션 — ComfyUI가 고칠 수 있는 값은 모두 칸이 된다

  Scenario: 객체 값 안의 글·숫자도 칸이 된다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    And editor_state는 ComfyUI 전용 편집 칸이다
    When 옵션을 뽑으면
    Then 칸 "25.editor_state#/__value__/0/metadata/text"의 값은 "MOSS"다
    And 칸 "25.editor_state#/__value__/0/x"의 값은 0이다

  Scenario: 객체 안 칸에 값을 넣으면 그 자리만 바뀌고 원본은 그대로다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    When 칸 "25.editor_state#/__value__/0/metadata/text"에 "CAT"을 넣으면
    Then 새 그래프의 박스 글은 "CAT"이고 박스 위치는 그대로다
    And 원본 그래프의 박스 글은 "MOSS"다

  Scenario: 같은 값을 비춰 든 입력은 칸을 만들지 않고 값 넣기에도 그대로다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    And last_incoming이 editor_state와 같은 값을 들고 있다
    When 칸 "25.editor_state#/__value__/0/metadata/text"에 "CAT"을 넣으면
    Then last_incoming 칸은 따로 없다
    And last_incoming의 박스 글은 "MOSS" 그대로다

  Scenario: 객체 안 칸 이름은 입력·순번·끝 이름만 쓴다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    When 옵션을 뽑으면
    Then 칸 "25.editor_state#/__value__/0/metadata/text"의 이름은 "editor_state 1 text"다

  Scenario Outline: 그림 이름은 보낸 프롬프트, 없으면 주 프롬프트다
    Given 프롬프트 역할 칸이 "25.s#/0/text=MOSS,27.prompt=<그래프 값>"이다
    When "<보낸 칸>"을 보내 실행한다
    Then 그림 이름은 "<이름>"이다

    Examples:
      | 그래프 값        | 보낸 칸   | 이름             |
      | korean apartment | 27.prompt | korean apartment |
      | korean apartment |           | korean apartment |

  Scenario Outline: 보낸 칸만 바뀌고 보내지 않은 칸은 워크플로 값 그대로다
    Given 주 프롬프트 "27.prompt"의 글이 "poster"이고 박스 입력 "25.s"에 글 "MOSS"가 있다
    When "<보낸 값>"으로 실행한다
    Then 주 프롬프트는 "<프롬프트>"이고 박스 글은 "<박스>"이다

    Examples:
      | 보낸 값                                  | 프롬프트   | 박스   |
      | 27.prompt=korean cat                     | korean cat | MOSS   |
      | 25.s#/0/text=고양이                      | poster     | 고양이 |
      | 27.prompt=korean cat,25.s#/0/text=고양이 | korean cat | 고양이 |

  Scenario: wf_002_widget_kind 빈 프롬프트·스위치·숫자·고르기 위젯이 종류와 함께 지도 줄로 온다
    Given 빈 프롬프트 CLIPTextEncode, 숫자·고르기 KSampler, 이미지 올리기 LoadImage가 있는 워크플로가 있다
    When fake reading과 layoutOf로 지도를 만들면
    Then CLIPTextEncode의 "text" 위젯은 빈 글이고 종류가 "textarea"다
    And KSampler의 "seed" 위젯은 종류가 "number"이고 "sampler_name"은 "combo"다
    And LoadImage의 "image" 위젯은 종류가 "upload"이고 uploads에 "3.image"가 있다

  Scenario: wf_002_widget_sockets 선 꽂힌 위젯은 linked, 소켓·출력이 순서대로 온다
    Given 위젯에 선이 꽂히고 입력 소켓과 출력이 있는 KSampler 워크플로가 있다
    When fake reading과 layoutOf로 지도를 만들면
    Then 선이 꽂힌 "seed" 위젯은 linked가 true다
    And KSampler의 입력 소켓은 "model", "positive", "negative", "latent_image" 순서다
    And KSampler의 출력은 "LATENT"다

  Scenario: wf_002_promoted_prompt 서브그래프에 올린 글 상자는 바깥 이름으로 보이고, 프롬프트 입력에 이어지면 주요 프롬프트다
    Given 글 상자 노드 "18:17"이 TextGenerate의 "prompt"로 이어지고 서브그래프에 "positive_prompt"로 올려져 있다
    When 옵션과 이름을 만들면
    Then "18:17.value"의 역할은 "prompt"이고 이름은 "positive_prompt"다

  Scenario: wf_002_prompt_source 글을 잇는 노드의 구분자는 프롬프트가 아니고, 맨 위 글 상자가 프롬프트다
    Given 사용자 요청 "18:44"와 시스템 지시 "18:14"를 구분자 "$"로 이어 LLM을 거쳐 CLIPTextEncode에 넣는 워크플로가 있다
    When 옵션을 만들고 "18:44.value"에 "돗자리 위 여성"을 넣어 실행하면
    Then 프롬프트 역할 칸은 "18:14.value,18:44.value"다
    And 결과에 남는 프롬프트는 "돗자리 위 여성"이다

  Scenario: wf_002_definitions_stale 노드 정의를 다시 묻는 동안에도 워크플로는 기다리지 않고 열린다
    Given 엔진의 노드 정의를 한 번 받아 두었다
    And 기억 간격이 지나 엔진이 노드 정의에 답하지 않는다
    When 워크플로를 읽으면
    Then 받아 둔 노드 정의로 바로 읽는다
    And 새 노드 정의는 뒤에서 한 번만 다시 묻는다

  Scenario: wf_002_warm 목록을 보면 워크플로를 뒤에서 하나씩 미리 읽어 둔다
    Given 워크플로 "a", "b", "c"가 있고 "b"는 읽다가 실패한다
    When 목록을 두 번 잇달아 보면
    Then 읽기는 "a", "b", "c" 차례로 한 번씩만 한다
    And 동시에 읽는 것은 하나뿐이다

  Scenario: wf_002_locale_name 노드 이름은 ComfyUI 화면 언어의 번역 그대로다
    Given 엔진의 한국어 번역에 VAEDecode가 "VAE 디코드", 입력 samples가 "잠재 데이터"다
    When 한국어로 VAEDecode 노드가 든 워크플로 상세를 받으면
    Then VAEDecode의 이름은 "VAE 디코드"이고 입력 samples의 이름은 "잠재 데이터"다
    And 칸 samples가 아닌 값 칸의 이름도 번역을 따른다

  Scenario: wf_002_locale_desc 번역이 설명을 주지 않으면 용어집 설명으로 채운다
    Given 엔진의 한국어 번역에 VAEDecode 설명이 없다
    When 한국어로 VAEDecode 노드가 든 워크플로 상세를 받으면
    Then VAEDecode의 설명은 용어집 설명이다

  Scenario: wf_002_idle_branch 꺼진 스위치 쪽 노드는 실행 그래프에서 빠진다
    Given 스위치가 꺼져 있고 켜졌을 때만 쓰는 쪽에 설치 안 된 모델 로더가 달린 그래프가 있다
    When 실행 그래프를 만들면
    Then 꺼진 쪽 로더와 그 로더만 쓰는 노드는 빠지고 다른 곳에서도 쓰는 노드는 남는다

  Scenario: wf_002_live_combo 확장이 실행 중에 채운 콤보 목록도 선택지가 된다
    Given 노드 정의의 profile_id 목록은 "krea2"뿐이고 확장이 위젯 목록에 "minimax3"를 더했다
    When 선택지를 합치면
    Then profile_id 선택지는 "krea2", "minimax3" 차례다

  Scenario: wf_002_runtime_label 확장이 실행 중에 바꾼 칸 이름은 화면이 읽어 보낸다
    Given 프롬프트 개선 노드가 만들어질 때 profile_id 이름은 번역 "모델·프로필"이고 확장이 "모델"로 바꾼다
    When 엔진 화면이 워크플로를 읽으면
    Then profile_id 줄의 이름은 "모델"이고 바꾸지 않은 server_url 줄에는 이름이 없다

  Scenario: wf_002_label_priority 실행 중 이름이 번역 이름보다 먼저고 설명은 번역 그대로다
    Given 번역은 "40.profile_id"를 "모델·프로필"과 설명 "서버 종류에 따라"로 주고 화면은 "모델"로 읽었다
    When 이름을 합치면
    Then "40.profile_id"의 이름은 "모델"이고 설명은 "서버 종류에 따라"다

  Scenario Outline: wf_002_group_off 꺼진 묶음 안 노드는 실행에서 건너뛴다
    Given 묶음 "img2" 안에 이미지 노드 2가 있다
    When 묶음 스위치를 "<스위치>"로 두고 실행 그래프를 만들면
    Then 노드 2의 mode는 <mode>다

    Examples:
      | 스위치 | mode |
      | 켬     | 0    |
      | 끔     | 4    |
