import { describe, expect, it } from 'vitest';
import type { ApiGraph } from './graph.ts';
import { type WorkerTrustTarget, workerTrust } from './worker-binding.ts';

const graphWith = (serverUrl: string): ApiGraph => ({
  '1': { class_type: 'RemoteWorker', inputs: { server_url: serverUrl } },
});

const workers: WorkerTrustTarget[] = [
  { id: 'eng-owner', url: 'https://owner.example.com' },
  { id: 'eng-minji', url: 'https://minji.example.com', owner: 'mem-minji' },
];

describe('share_018_member_worker_trust', () => {
  it('allows host-owned worker for any runner', () => {
    expect(workerTrust(graphWith('eng-owner'), workers, 'mem-junho')).toBe('ok');
    expect(workerTrust(graphWith('https://owner.example.com/'), workers, undefined)).toBe('ok');
  });

  it('rejects another member worker referenced by id or url', () => {
    expect(workerTrust(graphWith('eng-minji'), workers, 'mem-junho')).toBe('untrusted');
    expect(workerTrust(graphWith('https://minji.example.com/'), workers, 'mem-junho')).toBe('untrusted');
  });

  it('rejects member worker for delegated link run (no runner id)', () => {
    expect(workerTrust(graphWith('eng-minji'), workers, undefined)).toBe('untrusted');
  });

  it('allows provider running on their own worker', () => {
    expect(workerTrust(graphWith('eng-minji'), workers, 'mem-minji')).toBe('ok');
    expect(workerTrust(graphWith('https://minji.example.com'), workers, 'mem-minji')).toBe('ok');
  });
});
