// ComfyPort 구현: 실제 HTTP 어댑터와 GPU 없는 가짜.
export { createFakeComfy } from './fake.ts';
export { createFrontendReader, type FrontendReader } from './frontend/reader.ts';
/** WF-002: 그래프 보기 묶음(단계별). */
export { type NodeTerm, nodeTerm } from './glossary/index.ts';
export { type ComfyHttpOptions, createComfyHttp } from './http.ts';
export { groupsOf } from './layout.ts';
/** EDIT-001: 편집 작업 표시 정보. 원본은 tasks.ts. */
export { TASKS } from './tasks.ts';
/** GEN-002: 프리셋 표시 정보(id·이름·단계). 원본은 templates.ts. */
export { MODEL_PRESETS } from './templates.ts';
