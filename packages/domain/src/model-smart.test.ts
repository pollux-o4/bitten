import { describe, expect, it } from 'vitest';
import { classifyLoraFromHeader } from './model-smart.ts';

function encodeSafetensorsHeader(obj: unknown): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(obj));
  const out = new Uint8Array(8 + jsonBytes.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, jsonBytes.byteLength, true);
  view.setUint32(4, 0, true);
  out.set(jsonBytes, 8);
  return out;
}

describe('model-smart', () => {
  it('lib_lora_safetensors_classify_extracts_base_model_and_triggers', () => {
    const buf = encodeSafetensorsHeader({
      __metadata__: {
        ss_base_model_version: 'sdxl_base_v1-0',
        ss_network_module: 'networks.lora',
        ss_tag_frequency: JSON.stringify({
          '10_style': { anime_style: 42, cel_shading: 18 },
        }),
      },
      'lora_unet.weight': { dtype: 'F16', shape: [4, 4], data_offsets: [0, 32] },
    });

    const result = classifyLoraFromHeader(buf);
    expect(result.valid).toBe(true);
    expect(result.baseModel).toBe('sdxl_base_v1-0');
    expect(result.triggers).toEqual(['anime_style', 'cel_shading']);
    expect(result.tags).toContain('lora');
  });

  it('lib_lora_safetensors_classify_handles_invalid_or_truncated_headers_safely', () => {
    expect(classifyLoraFromHeader(new Uint8Array([1, 2, 3])).valid).toBe(false);

    const truncated = new Uint8Array(12);
    new DataView(truncated.buffer).setUint32(0, 999, true);
    expect(classifyLoraFromHeader(truncated).valid).toBe(false);

    const badJson = new Uint8Array(12);
    new DataView(badJson.buffer).setUint32(0, 4, true);
    badJson.set(new TextEncoder().encode('{bad'), 8);
    expect(classifyLoraFromHeader(badJson)).toEqual({
      valid: false,
      baseModel: null,
      triggers: [],
      tags: [],
    });
  });
});
