// WF-002 · ADR-0001
import type { Box } from './box';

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
  missing: '#FF4444',
} as const;

// pos.y는 제목 아래 본문 위쪽(LiteGraph 규약)
export const TITLE_H = 30;

export const nodeBox = (n: { x: number; y: number; w: number; h: number }): Box => ({
  x: n.x,
  y: n.y - TITLE_H,
  w: n.w,
  h: n.h + TITLE_H,
});
