import { describe, expect, it } from 'vitest';
import { parseRoute, routeHash } from './views';

describe('wf_002_route', () => {
  it('wf_002_route_round_trip: 항목 id의 / · : 도 한 조각으로 돌아온다', () => {
    const id = 'local:edit/head-swap.json';
    expect(parseRoute(`#${routeHash('workflow', id)}`)).toEqual({ view: 'workflow', item: id });
  });
  it('wf_002_route_plain_view: 항목 없는 화면', () => {
    expect(parseRoute('#gallery')).toEqual({ view: 'gallery', item: '' });
    expect(routeHash('gallery')).toBe('gallery');
  });
  it('wf_002_route_unknown: 모르는 화면·깨진 인코딩은 안전하게 떨어진다', () => {
    expect(parseRoute('#nope/x')).toEqual({ view: 'home', item: '' });
    expect(parseRoute('')).toEqual({ view: 'home', item: '' });
    expect(parseRoute('#workflow/%E0%A4%A')).toEqual({ view: 'workflow', item: '' });
  });
});
