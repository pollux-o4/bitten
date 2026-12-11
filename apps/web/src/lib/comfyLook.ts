// WF-002 · ADR-0001: 그래프 지도가 쓰는 ComfyUI 기본(dark) 팔레트 값. 노드 편집기 영역은 bitten 토큰 밖이다.
import type { Box } from './box';

/** 타입별 연결선 색(ComfyUI dark 팔레트 link_type_colors). */
const LINK: Record<string, string> = {
  MODEL: '#B39DDB',
  CLIP: '#FFD500',
  VAE: '#FF6E6E',
  CONDITIONING: '#FFA931',
  LATENT: '#FF9CF9',
  IMAGE: '#64B5F6',
  MASK: '#81C784',
  CONTROL_NET: '#6EE7B7',
  CLIP_VISION: '#A8DADC',
  CLIP_VISION_OUTPUT: '#AD7452',
  STYLE_MODEL: '#C2FFAE',
  NOISE: '#B0B0B0',
  GUIDER: '#66FFFF',
  SAMPLER: '#ECB4B4',
  SIGMAS: '#CDFFCD',
  TAESD: '#DCC274',
};

export const linkColor = (type: string) => LINK[type.toUpperCase()] ?? '#99AA99';

/** LiteGraph 기본 노드·바탕 색. */
export const NODE = {
  canvas: '#202020',
  title: '#333333',
  body: '#353535',
  text: '#DDDDDD',
  dim: '#999999',
  widget: '#222222',
  dot: '#888888',
  grid: '#3A3A3A',
  group: '#3F789E',
  bypass: '#FF00FF',
  /** ComfyUI가 엔진에 없는 노드에 쓰는 빨강. */
  missing: '#FF4444',
} as const;

/** 제목 막대 높이(LiteGraph NODE_TITLE_HEIGHT). pos.y는 제목 아래 본문 위쪽이다. */
export const TITLE_H = 30;

/** 노드의 화면 상자(제목 막대 포함). 지도·미니맵·가이드가 같은 상자를 쓴다. */
export const nodeBox = (n: { x: number; y: number; w: number; h: number }): Box => ({
  x: n.x,
  y: n.y - TITLE_H,
  w: n.w,
  h: n.h + TITLE_H,
});
