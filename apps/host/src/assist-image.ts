// ASSIST-002 · 도우미 사진 정규화: 어디서 왔든 같은 규칙(긴 변·용량·JPEG)으로 LLM에 보낼 data URL 하나가 된다.

import { ASSIST_IMAGE } from '@bitten/contracts';
import sharp from 'sharp';
import { HttpError } from './errors.ts';

const QUALITIES = [82, 65, 50] as const;
export const badImage = () => new HttpError(400, 'unreadable image', 'assist.image');

/** 그림 바이트 → `data:image/jpeg;base64,…`. JPEG = 모든 OpenAI 호환 서버가 읽는 형식(llama.cpp는 WebP 불가). 그림이 아니면 400. 용량을 넘으면 화질을 낮춰 다시 맞춘다. */
export async function toLlmImage(bytes: Uint8Array): Promise<string> {
  try {
    const base = sharp(bytes, { limitInputPixels: 64e6 })
      .rotate()
      .resize(ASSIST_IMAGE.edge, ASSIST_IMAGE.edge, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fff' }); // 투명 → 흰 바탕
    let out: Buffer | undefined;
    for (const quality of QUALITIES) {
      out = await base.clone().jpeg({ quality, mozjpeg: true }).toBuffer();
      if (out.byteLength <= ASSIST_IMAGE.bytes) break;
    }
    return `data:image/jpeg;base64,${(out as Buffer).toString('base64')}`;
  } catch {
    throw badImage();
  }
}
