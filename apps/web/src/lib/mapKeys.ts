// WF-002: 그래프 지도 단축키.
import type { usePanZoom } from './panZoom';

/** 확대 단축키(Command 표). 수정 키와 함께면 브라우저·편집 단축키에 맡긴다. */
export function mapKeys(pz: ReturnType<typeof usePanZoom>, showFocus: () => void) {
  const KEYS: Record<string, () => void> = {
    '+': pz.zoomIn,
    '=': pz.zoomIn,
    '-': pz.zoomOut,
    _: pz.zoomOut,
    'Shift+Digit1': pz.fitAll,
    'Shift+Digit0': pz.actual,
    'Shift+Digit2': showFocus,
  };
  return (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const act = (e.shiftKey ? KEYS[`Shift+${e.code}`] : undefined) ?? KEYS[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  };
}
