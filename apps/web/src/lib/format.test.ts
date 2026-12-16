import { t } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { ago, altText, bytes, dayGroups, gpuName, looksStructured, progressText, ratioOf, softBreaks } from './format';

describe('format', () => {
  it('host_003 bytes는 GB(2^30 단위) 한 자리, 1GB 미만은 MB', () => {
    expect(bytes(12.3 * 2 ** 30)).toBe('12.3GB');
    expect(bytes(450 * 2 ** 20)).toBe('450MB');
    expect(bytes(300 * 1024)).toBe('300KB');
    expect(bytes(0)).toBe('0KB');
    expect(bytes(10)).toBe('1KB');
  });
  it('host_001 gpuName은 장치 문자열에서 GPU 이름만 남긴다', () => {
    expect(gpuName('cuda:0 AMD Radeon RX 9060 XT : native')).toBe('Radeon RX 9060 XT');
    expect(gpuName('cuda:0 NVIDIA GeForce RTX 4060 : cudaMallocAsync')).toBe('RTX 4060');
    expect(gpuName()).toBe('');
  });
  it('job_002_progress_text_drops_engine_when_single', () => {
    expect(progressText({ status: 'queued', progress: 0, ahead: 3 } as never, '')).toBe(t('job.wait.ahead', { n: 3 }));
    expect(progressText({ status: 'queued', progress: 0 } as never, '')).toBe('');
  });
  it('job_002_soft_breaks_at_name_joints', () => {
    expect(softBreaks('SDXL_FaceDetailer-v2')).toBe('SDXL_\u200BFace\u200BDetailer-\u200Bv2');
  });
  it('ratioOf·ago', () => {
    expect(ratioOf('16:9')).toBeCloseTo(16 / 9);
    expect(ago(0, 30_000)).toBe('방금');
    expect(ago(0, 7_200_000)).toBe('2시간 전');
    expect(ago(0, 6 * 86_400_000)).toBe('6일 전');
    expect(ago(0, 8 * 86_400_000)).not.toMatch(/전$/);
  });
});

describe('JOB-002 진행 문구', () => {
  it('job_002_progress_text_shows_steps_eta_and_engine', () => {
    const base = { status: 'running', engine: 'amd' } as const;
    expect(progressText({ ...base, step: 3, steps: 8, eta: 4 }, 'AMD')).toBe('3/8단계 · 약 4초 · AMD');
    expect(progressText({ ...base, step: 8, steps: 8, eta: 0 }, 'AMD')).toBe('8/8단계 · 곧 완료 · AMD');
    // 극한: 한 시간 이상은 시간·분만
    expect(progressText({ ...base, step: 1, steps: 8, eta: 3900 }, '')).toBe('1/8단계 · 약 1시간 5분');
    expect(progressText({ ...base, step: 1, steps: 8, eta: 359_999 }, '')).toBe('1/8단계 · 약 99시간 59분');
    expect(progressText({ ...base, eta: 75 }, 'AMD')).toBe('약 1분 15초 · AMD');
    expect(progressText({ ...base, status: 'queued' }, 'NVIDIA')).toBe('NVIDIA 대기열');
  });

  it('job_002_wait_text_keeps_own_job_and_ahead', () => {
    expect(progressText({ status: 'queued', ahead: 2 }, 'AMD')).toBe('앞에 2건 · AMD');
    expect(progressText({ status: 'queued', ahead: 0 }, 'AMD')).toBe('AMD 대기열');
  });
});

describe('dayGroups', () => {
  const now = new Date(2026, 11, 7, 15).getTime();
  const at = (d: number, m = 11, y = 2026) => ({ createdAt: new Date(y, m, d, 9).getTime() });
  it('gal_003 최신순을 오늘·어제·이번 주·월로 묶는다', () => {
    const g = dayGroups([at(7), at(7), at(6), at(3), at(20, 10), at(2, 10)], now);
    expect(g.map((x) => [x.label, x.items.length])).toEqual([
      ['오늘', 2],
      ['어제', 1],
      ['이번 주', 1],
      ['2026년 11월', 2],
    ]);
  });
});

describe('altText', () => {
  it('짧은 프롬프트는 그대로, 긴 값은 첫 줄을 120자로 줄인다', () => {
    expect(altText('고양이')).toBe('고양이');
    expect(altText('x'.repeat(3000))).toHaveLength(120);
    expect(altText('첫 줄\n둘째 줄')).toBe('첫 줄');
  });
  it('워크플로 JSON이면 원문 대신 안의 글, 글이 없으면 대체 문구', () => {
    const wf = JSON.stringify({
      9: { class_type: 'SaveImage', inputs: { filename_prefix: 'moss' } },
      6: { inputs: { text: '안개 낀 숲 속의 기사' } },
    });
    expect(altText(wf)).toBe('안개 낀 숲 속의 기사');
    const sys = JSON.stringify({
      1: { inputs: { value: 'You are a prompt engineer '.repeat(9), prompt: '이끼 덮인 기사' } },
    });
    expect(altText(sys)).toBe('이끼 덮인 기사');
    expect(altText('{"9":{"inputs":{"seed":1}}}')).toBe('워크플로로 만든 이미지');
    expect(altText('{"9": 잘림')).toBe('워크플로로 만든 이미지');
  });
  it('JSON처럼 시작하는 프롬프트를 구조 값으로 본다', () => {
    expect(looksStructured(' {"9":{}}')).toBe(true);
    expect(looksStructured('안개 낀 숲')).toBe(false);
  });
});
