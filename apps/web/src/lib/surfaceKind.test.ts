import { describe, expect, it } from 'vitest';
import { boxTag, surfaceKind, wordsOf } from './surfaceKind';

describe('wf_004_surface_kind', () => {
  it('wf_004_surfaceKind_maps_inputs_imgs_tags_and_boxes', () => {
    expect(surfaceKind({ tag: 'input', attrs: { type: 'checkbox' } })).toBe('check');
    expect(surfaceKind({ tag: 'input', attrs: { type: 'hidden' } })).toBe('skip');
    expect(surfaceKind({ tag: 'input', attrs: { type: 'submit' } })).toBe('button');
    expect(surfaceKind({ tag: 'input', attrs: { type: 'number' } })).toBe('field');
    expect(surfaceKind({ tag: 'input' })).toBe('field');

    expect(surfaceKind({ tag: 'img', attrs: { src: '/a.png' } })).toBe('img');
    expect(surfaceKind({ tag: 'img' })).toBe('skip');

    expect(surfaceKind({ tag: 'textarea' })).toBe('textarea');
    expect(surfaceKind({ tag: 'select' })).toBe('select');
    expect(surfaceKind({ tag: 'a' })).toBe('button');
    expect(surfaceKind({ tag: 'div' })).toBe('box');
  });

  it('wf_004_boxTag_and_wordsOf', () => {
    expect(boxTag('h1')).toBe('h1');
    expect(boxTag('ul')).toBe('ul');
    expect(boxTag('custom-el')).toBe('div');

    expect(wordsOf({})).toBe('');
    expect(wordsOf({ kids: ['  hello ', { id: 1, tag: 'span', kids: [' world\n'] }] })).toBe('hello world');
  });
});
