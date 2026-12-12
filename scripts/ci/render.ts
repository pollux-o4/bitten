// `pnpm ci:render`: 작업 정의(TEST-002)로 워크플로 파일을 다시 쓴다.
import { writeFileSync } from 'node:fs';
import { renderWorkflow } from './pipeline.ts';

writeFileSync('.github/workflows/ci.yml', renderWorkflow());
