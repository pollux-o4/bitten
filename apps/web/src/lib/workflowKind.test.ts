import { describe, expect, it } from 'vitest';
import { workflowKind } from './workflowKind';

describe('workflowKind', () => {
  it('wf_002_이름으로 종류를 짐작하고 모르면 워크플로', () => {
    expect(workflowKind('head-swap').label).toBe('교체');
    expect(workflowKind('KREA-2-EDIT-Inpainting').label).toBe('편집');
    expect(workflowKind('t2i-krea2-turbo').icon).toBe('sparkles');
    expect(workflowKind('clear-cache').label).toBe('도구');
    expect(workflowKind('my-graph').icon).toBe('workflow');
  });
});
