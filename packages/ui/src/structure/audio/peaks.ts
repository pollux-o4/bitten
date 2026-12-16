// 재생기 파형: 디코드한 표본 → 막대 높이(0~1). 소리 정본에서 직접 잰다(꾸민 파형 없음).

/** 채널들을 count 구간으로 나눠 구간 최대 절댓값을 잰 뒤 가장 큰 값으로 맞춘다. 무음이면 모두 0. */
export function peaksOf(channels: readonly Float32Array[], count: number): number[] {
  const length = channels[0]?.length ?? 0;
  const out = new Array<number>(count).fill(0);
  if (!length || count <= 0) return out;
  const step = length / count;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    let peak = 0;
    for (const ch of channels)
      for (let k = from; k < to && k < length; k++) peak = Math.max(peak, Math.abs(ch[k] ?? 0));
    out[i] = peak;
  }
  const top = Math.max(...out);
  return top > 0 ? out.map((p) => p / top) : out;
}

/** 0:07 · 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mm = Math.floor(s / 60) % 60;
  const ss = String(s % 60).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}
