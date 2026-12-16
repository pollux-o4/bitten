// GAL-001 7: 결과 파일의 종류를 머리 바이트로 정한다(확장자·엔진 말은 믿지 않는다).
import { type AssetDto, soundFields, soundInfo } from '@bitten/contracts';
import { imageInfo } from './image.ts';

type MediaFields = Pick<AssetDto, 'width' | 'height'> & Partial<Pick<AssetDto, 'media' | 'mime' | 'duration'>>;

/** 자산 기록에 넣을 종류 칸. 그림이면 크기만, 소리면 media·mime·duration. */
export function mediaFields(b: Uint8Array): MediaFields {
  const image = imageInfo(b);
  if (image) return { width: image.width, height: image.height };
  const sound = soundInfo(b);
  return sound ? soundFields(sound) : { width: 0, height: 0 };
}
