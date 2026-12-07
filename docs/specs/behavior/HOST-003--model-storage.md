# HOST-003 · 모델 용량

- 설정: `BITTEN_MODEL_DIRS="amd=/path/ComfyUI/models,nvidia=/path/ComfyUI/models"`(엔진 id = ComfyUI `models` 폴더). 없는 엔진은 결과에서 빠진다.
- `/api/storage`
  - `disks`: 폴더가 놓인 디스크의 전체·남은 바이트(`statfs`). 같은 장치에 있는 엔진들은 한 칸으로 합치고 라벨을 잇는다.
  - `models`: 모델 프리셋마다 unet·clip·vae 파일 크기 합과 찾지 못한 파일 수. 엔진 폴더 중 파일이 있는 첫 곳을 센다. 폴더는 ComfyUI 이름을 따른다(unet: `diffusion_models`·`unet`, clip: `text_encoders`·`clip`, vae: `vae`).
- 화면: 설정 탭의 저장 공간·모델 타일(`DESIGN.md`).
- 검증: `host_003_*`(임시 폴더).
