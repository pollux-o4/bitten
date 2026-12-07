import { describe, expect, it } from 'vitest';
import { splitPath, wordFilter } from './path';

describe('path', () => {
  it('wf_002_splitPath_파일과_폴더를_나눈다', () => {
    expect(splitPath('a/b/c.safetensors')).toEqual({ name: 'c.safetensors', dir: 'a/b' });
    expect(splitPath('win\\m.ckpt')).toEqual({ name: 'm.ckpt', dir: 'win' });
    expect(splitPath('top.json')).toEqual({ name: 'top.json', dir: '' });
  });
  it('wf_002_wordFilter_모든_단어를_포함한_항목만', () => {
    const f = wordFilter(['Z_Image/turbo.st', 'flux/dev.st', 'z_image/base.st'], (s) => s);
    expect(f('z image')).toHaveLength(2);
    expect(f('z_image tur')).toEqual(['Z_Image/turbo.st']);
    expect(f('  ')).toHaveLength(3);
  });
});
