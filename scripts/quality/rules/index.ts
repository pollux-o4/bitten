// 검사 규칙 목록 한 곳: check.ts가 돌리고, rule.test가 계약(센 값엔 자리)을 확인한다.
import type { Rule } from '../rule.ts';
import { assistive } from './assistive.ts';
import { comments, fileSize, shortcuts } from './basic.ts';
import { copy } from './copy.ts';
import { deviceNeutral } from './device-neutral.ts';
import { docIds } from './doc-ids.ts';
import { docStyle } from './doc-style.ts';
import { e2eSteps } from './e2e-steps.ts';
import { glossary } from './glossary.ts';
import { motion } from './motion.ts';
import { plan } from './plan.ts';
import { publicBoundary } from './public-boundary.ts';
import { rest } from './rest.ts';
import { specCoverage } from './spec-coverage.ts';
import { duplication } from './structure.ts';
import { trace } from './trace.ts';

const base: Rule[] = [
  fileSize,
  shortcuts,
  comments,
  copy,
  motion,
  deviceNeutral,
  glossary,
  trace,
  plan,
  publicBoundary,
  docIds,
  docStyle,
  duplication,
  rest,
  e2eSteps,
  assistive,
];
export const rules = [...base, specCoverage(new Set(base.map((r) => r.spec)))];
