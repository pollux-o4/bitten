// WF-002: 'ComfyUI에서 편집' 주소. 엔진 주소가 host 기기 안 주소(루프백)면, 지금 이 화면이 host에 닿은 이름으로 바꾼다.
// 같은 기기라도 맞춘다: localhost에서 127.0.0.1로 가면 ComfyUI가 다른 사이트에서 온 것으로 보고 403으로 막는다.
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** base: host에 닿은 주소(다른 서버를 골랐으면 그 주소, 아니면 이 화면의 주소). */
export function editorHref(editor: string, base: string): string {
  const to = new URL(editor);
  const from = new URL(base);
  if (LOOPBACK.has(to.hostname)) to.hostname = from.hostname;
  return to.href;
}
