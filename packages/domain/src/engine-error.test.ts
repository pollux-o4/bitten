import { describe, expect, it } from 'vitest';
import { executionErrorText } from './engine-error.ts';

describe('JOB-001 엔진 실패 까닭', () => {
  it('job_001_execution_error_names_node_and_message', () => {
    const messages = [
      ['execution_start', { prompt_id: 'p' }],
      ['execution_error', { node_type: 'UNETLoader', exception_message: 'OOM\n' }],
    ];
    expect(executionErrorText(messages)).toBe('UNETLoader: OOM');
    expect(executionErrorText([['execution_error', { exception_type: 'KeyError' }]])).toBe('KeyError');
    expect(executionErrorText([['execution_start', {}]])).toBeUndefined();
  });
});
