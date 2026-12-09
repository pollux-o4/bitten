import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createFileStore, type JobRecord } from './store.ts';

const job = (id: string, at: number, status: JobRecord['status'] = 'running'): JobRecord => ({
  id,
  prompt: 'p',
  model: 'z-image-turbo',
  aspect: '1:1',
  width: 1024,
  height: 1024,
  engine: 'amd',
  status,
  progress: 0.5,
  assetIds: [],
  createdAt: at,
  promptId: `pid-${id}`,
  seed: 1,
});

describe('JOB-003 영속화', () => {
  it('job_003_jobs_assets_and_images_survive_reopen', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-store-'));
    const a = createFileStore(dir);
    a.saveJob(job('j1', 1));
    a.saveJob(job('j2', 2, 'done'));
    a.saveJob({ ...job('j1', 1), progress: 0.7 }); // 같은 id는 덮어쓴다
    await a.assets.put(
      {
        id: 'a1',
        jobId: 'j2',
        prompt: 'p',
        model: 'm',
        width: 1,
        height: 1,
        seed: 1,
        createdAt: 3,
        favorite: false,
        location: 'trash',
        trashedAt: 10,
      },
      Uint8Array.from([1, 2, 3]),
    );
    a.close();

    const b = createFileStore(dir);
    expect(b.listJobs().map((j) => [j.id, j.progress])).toEqual([
      ['j2', 0.5],
      ['j1', 0.7],
    ]);
    expect(b.getJob('j1')?.promptId).toBe('pid-j1');
    expect(b.assets.list()).toEqual([]);
    expect(b.assets.list('trash').map((x) => x.id)).toEqual(['a1']);
    expect(b.assets.get('a1')?.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(await b.readImage('a1')).toEqual(Uint8Array.from([1, 2, 3]));
    b.close();
  });

  it('job_003_migrates_legacy_assets_json_once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-store-'));
    const legacy = [
      {
        id: 'old',
        jobId: 'j',
        prompt: 'p',
        model: 'm',
        width: 1,
        height: 1,
        seed: 1,
        createdAt: 1,
        favorite: true,
        hidden: false,
      },
    ];
    writeFileSync(join(dir, 'assets.json'), JSON.stringify(legacy));
    const s = createFileStore(dir);
    expect(s.assets.list()[0]?.favorite).toBe(true);
    expect(existsSync(join(dir, 'assets.json'))).toBe(false);
    expect(JSON.parse(readFileSync(join(dir, 'assets.json.migrated'), 'utf8'))).toHaveLength(1);
    s.close();
  });

  it('job_003_subscribers_hear_job_changes', () => {
    const s = createFileStore(mkdtempSync(join(tmpdir(), 'bitten-store-')));
    let n = 0;
    const off = s.subscribe(() => n++);
    s.saveJob(job('j', 1));
    off();
    s.saveJob(job('j', 1));
    expect(n).toBe(1);
    s.close();
  });
});
