# WF-002 · 워크플로 보관·보기·실행

- 원본: 가져온 ComfyUI API 그래프 JSON(`{ "<노드 id>": { class_type, inputs } }`). host가 SQLite에 그대로 보관한다(`ADR-0003`).
- 가져오기: 화면의 파일 선택 또는 `bitten workflow import <file.json>`. 형식이 다르면 400(노드가 하나도 없거나 class_type·inputs가 빠짐).
- 옵션: 링크가 아닌 입력값 하나 = 옵션 하나. 키 `<노드 id>.<입력 이름>`, 종류는 값으로 정한다(text·number·boolean), `LoadImage.image`는 image.
- 보기: 단계(불러오기·입력·조건·샘플링·출력, `WF-001` 규칙) = 묶음, 왼쪽→오른쪽. 묶음 안 노드가 `SUBGRAPH_THRESHOLD`(5)개를 넘으면 접어 보여주고 열면 펼친다.
- 세부 설정: 옵션 값을 바꾸면 원본 그래프 값이 바뀐다(`PATCH`). 배선은 ComfyUI 에디터에서.
- 실행: 지금 값으로 큐에 넣는다. 엔진은 up인 엔진 중 한가한 순, 엔진이 거절(모델·노드 없음)하면 다음 엔진(HOST-002).
- 검증: `wf_002_*`(옵션 추출·값 적용·묶음), host 라우트 테스트, e2e 가져오기→실행.
