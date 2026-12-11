import { PromptRejected } from '@bitten/domain';
import { describe, expect, it } from 'vitest';
import type { SocketFactory } from '../live.ts';
import { createClient } from './client.ts';
import { createJobs } from './jobs.ts';
import { rejectionMessage } from './rejection.ts';

const dummySocket: SocketFactory = () => ({
  binaryType: 'arraybuffer',
  onmessage: null,
  onclose: null,
  onerror: null,
  close() {},
});

function makeJobs(response: () => Response) {
  const client = createClient('http://comfy.test', async () => response());
  return createJobs(client, 'test', dummySocket);
}

describe('POST /prompt 거절 사유 파싱', () => {
  it('wf_002_formats_real_comfy_node_error', () => {
    const body = {
      error: {
        type: 'prompt_outputs_failed_validation',
        message: 'Prompt outputs failed validation',
        details: 'Required input is missing: editor_state',
      },
      node_errors: {
        '25': {
          class_type: 'CreateBoundingBoxes',
          errors: [
            {
              type: 'required_input_missing',
              message: 'Required input is missing',
              details: 'editor_state',
            },
          ],
        },
      },
    };
    expect(rejectionMessage(body)).toBe('CreateBoundingBoxes #25: Required input is missing(editor_state)');
  });

  it('wf_002_caps_node_errors_at_three_and_counts_rest', () => {
    const body = {
      node_errors: {
        '1': { class_type: 'A', errors: [{ message: 'm1', details: 'd1' }] },
        '2': { class_type: 'B', errors: [{ message: 'm2', details: '' }] },
        '3': { class_type: 'C', errors: [{ message: 'm3: d3', details: 'd3' }] },
        '4': { class_type: 'D', errors: [{ message: 'm4' }] },
        '5': { class_type: 'E', errors: [{ message: 'm5' }] },
      },
    };
    expect(rejectionMessage(body)).toBe('A #1: m1(d1) · B #2: m2 · C #3: m3: d3 외 2개');
  });

  it('wf_002_falls_back_to_top_error_when_node_errors_empty', () => {
    const body = {
      error: { message: 'Invalid prompt', details: 'missing output' },
      node_errors: { '1': { class_type: 'A', errors: [] } },
    };
    expect(rejectionMessage(body)).toBe('Invalid prompt(missing output)');
    expect(rejectionMessage({ error: { message: 'Invalid prompt: foo', details: 'foo' } })).toBe('Invalid prompt: foo');
    expect(rejectionMessage({ error: 'plain error' })).toBe('plain error');
  });

  it('wf_002_returns_undefined_for_unknown_shapes', () => {
    expect(rejectionMessage(null)).toBeUndefined();
    expect(rejectionMessage('oops')).toBeUndefined();
    expect(rejectionMessage({})).toBeUndefined();
    expect(rejectionMessage({ error: { details: 'no message' } })).toBeUndefined();
  });
});

describe('createJobs queue 거절 처리', () => {
  it('gen_002_throws_prompt_rejected_on_400_with_reason', async () => {
    const jobs = makeJobs(
      () =>
        new Response(
          JSON.stringify({
            node_errors: {
              '25': {
                class_type: 'CreateBoundingBoxes',
                errors: [{ message: 'Required input is missing', details: 'editor_state' }],
              },
            },
          }),
          { status: 400 },
        ),
    );
    await expect(jobs.submitGraph({})).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof PromptRejected &&
        err.message === 'CreateBoundingBoxes #25: Required input is missing(editor_state)',
    );
  });

  it('gen_002_throws_prompt_rejected_fallback_on_400_without_body', async () => {
    const jobs = makeJobs(() => new Response('bad request', { status: 400 }));
    await expect(jobs.submitGraph({})).rejects.toSatisfy(
      (err: unknown) => err instanceof PromptRejected && err.message === 'HTTP 400 /prompt',
    );
  });

  it('gen_002_throws_http_error_on_non_400_failure', async () => {
    const jobs = makeJobs(() => new Response('boom', { status: 500 }));
    await expect(jobs.submitGraph({})).rejects.toSatisfy(
      (err: unknown) => !(err instanceof PromptRejected) && err instanceof Error && err.message === 'HTTP 500 /prompt',
    );
  });

  it('gen_002_handles_200_with_errors_by_prompt_id_presence', async () => {
    const noId = makeJobs(() => new Response(JSON.stringify({ error: 'invalid graph' }), { status: 200 }));
    await expect(noId.submitGraph({})).rejects.toSatisfy(
      (err: unknown) => err instanceof PromptRejected && err.message === 'invalid graph',
    );

    const withId = makeJobs(
      () =>
        new Response(
          JSON.stringify({
            prompt_id: 'p1',
            node_errors: { '1': { class_type: 'A', errors: [{ message: 'bad' }] } },
          }),
          { status: 200 },
        ),
    );
    await expect(withId.submitGraph({})).rejects.toSatisfy(
      (err: unknown) => !(err instanceof PromptRejected) && err instanceof Error && err.message === 'A #1: bad',
    );
  });
});
