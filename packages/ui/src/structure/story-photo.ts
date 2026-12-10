// 스토리 전용 고정 사진. 스토리 파일의 이름 있는 내보내기는 모두 스토리가 되므로 따로 둔다.
// 바깥 네트워크 없이 그리도록 색 그라데이션 SVG(스토리 검사가 외부 요청에 기대지 않게).
const HUES = [12, 48, 96, 160, 200, 240, 280, 320];
export const src = (n: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${HUES[n % 8]} 60% 55%)"/><stop offset="1" stop-color="hsl(${(HUES[n % 8] ?? 0) + 40} 50% 30%)"/></linearGradient></defs><rect width="8" height="8" fill="url(#g)"/></svg>`)}`;
