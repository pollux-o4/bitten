import { describe, expect, it } from 'vitest';
import { readWorkflowFile } from './workflow-file.ts';

const enc = new TextEncoder();

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  return out;
}

function buildPng(chunks: Uint8Array[]): Uint8Array {
  const sig = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const total = sig.length + chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  out.set(sig, 0);
  let pos = sig.length;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function textChunk(key: string, value: string): Uint8Array {
  const k = enc.encode(key);
  const v = enc.encode(value);
  const data = new Uint8Array(k.length + 1 + v.length);
  data.set(k, 0);
  data[k.length] = 0;
  data.set(v, k.length + 1);
  return pngChunk('tEXt', data);
}

function itxtChunk(key: string, value: string, compressed = false): Uint8Array {
  const k = enc.encode(key);
  const v = enc.encode(value);
  const data = new Uint8Array(k.length + 5 + v.length);
  data.set(k, 0);
  data[k.length] = 0;
  data[k.length + 1] = compressed ? 1 : 0;
  data[k.length + 2] = 0;
  data[k.length + 3] = 0;
  data[k.length + 4] = 0;
  data.set(v, k.length + 5);
  return pngChunk('iTXt', data);
}

function buildWebp(entries: string[], little: boolean, withExifPrefix: boolean): Uint8Array {
  const encoded = entries.map((s) => enc.encode(`${s}\0`));
  const ifdSize = 2 + entries.length * 12;
  const tiffHeaderSize = 8;
  let dataOffset = tiffHeaderSize + ifdSize;
  const tiffLen = dataOffset + encoded.reduce((s, b) => s + b.length, 0);
  const exifLen = (withExifPrefix ? 6 : 0) + tiffLen;

  const exif = new Uint8Array(exifLen);
  let base = 0;
  if (withExifPrefix) {
    exif.set(enc.encode('Exif\0\0'), 0);
    base = 6;
  }
  const dv = new DataView(exif.buffer, base);
  exif[base] = little ? 0x49 : 0x4d;
  exif[base + 1] = little ? 0x49 : 0x4d;
  dv.setUint16(2, 42, little);
  dv.setUint32(4, tiffHeaderSize, little);
  dv.setUint16(tiffHeaderSize, entries.length, little);

  for (let i = 0; i < entries.length; i++) {
    const val = encoded[i];
    if (!val) continue;
    const e = tiffHeaderSize + 2 + i * 12;
    dv.setUint16(e, 0x010e + i, little);
    dv.setUint16(e + 2, 2, little);
    dv.setUint32(e + 4, val.length, little);
    dv.setUint32(e + 8, dataOffset, little);
    exif.set(val, base + dataOffset);
    dataOffset += val.length;
  }

  const pad = exifLen % 2;
  const riffSize = 4 + 8 + exifLen + pad;
  const webp = new Uint8Array(8 + riffSize);
  const wdv = new DataView(webp.buffer);
  webp.set(enc.encode('RIFF'), 0);
  wdv.setUint32(4, riffSize, true);
  webp.set(enc.encode('WEBP'), 8);
  webp.set(enc.encode('EXIF'), 12);
  wdv.setUint32(16, exifLen, true);
  webp.set(exif, 20);
  return webp;
}

describe('readWorkflowFile', () => {
  it('wf_002_json_prompt_and_workflow_and_templates', () => {
    const prompt = { '1': { class_type: 'KSampler', inputs: {} } };
    expect(readWorkflowFile('a.json', enc.encode(JSON.stringify(prompt)))).toEqual({ prompt });

    const wf = { nodes: [{ id: 1, type: 'KSampler' }], links: [] };
    expect(readWorkflowFile('b.JSON', enc.encode(JSON.stringify(wf)))).toEqual({ workflow: wf });

    const tpl = { templates: [{ name: 't' }] };
    expect(readWorkflowFile('c.json', enc.encode(JSON.stringify(tpl)))).toBeUndefined();
    expect(readWorkflowFile('empty.json', enc.encode('{}'))).toBeUndefined();
    expect(readWorkflowFile('bad.json', enc.encode('{'))).toBeUndefined();
  });

  it('wf_002_png_text_and_itxt_chunks', () => {
    const wf = { nodes: [] };
    const prompt = { '1': { class_type: 'SaveImage', inputs: {} } };
    const png = buildPng([
      textChunk('workflow', JSON.stringify(wf)),
      itxtChunk('Prompt', JSON.stringify(prompt)),
      itxtChunk('workflow', '{"ignored":true}', true),
    ]);
    expect(readWorkflowFile('img.png', png)).toEqual({ workflow: wf, prompt });
    expect(readWorkflowFile('empty.png', buildPng([]))).toBeUndefined();
  });

  it('wf_002_webp_exif_ii_and_mm', () => {
    const wf = { nodes: [{ id: 1 }] };
    const prompt = { '1': { class_type: 'CheckpointLoaderSimple', inputs: {} } };
    const webpII = buildWebp([`workflow:${JSON.stringify(wf)}`, `prompt:${JSON.stringify(prompt)}`], true, true);
    expect(readWorkflowFile('a.webp', webpII)).toEqual({ workflow: wf, prompt });

    const webpMM = buildWebp([`Workflow:${JSON.stringify(wf)}`], false, false);
    expect(readWorkflowFile('b.webp', webpMM)).toEqual({ workflow: wf });
  });

  it('wf_002_unknown_extension_returns_undefined', () => {
    expect(readWorkflowFile('notes.txt', enc.encode('hello'))).toBeUndefined();
  });
});
