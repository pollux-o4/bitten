import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { Place } from './circle';
import { useFeedNav } from './feed-nav';

function setup(place: Place = { kind: 'feed' }, narrow = true, myKey: string | null = 'me1') {
  const d = {
    place: ref<Place>(place),
    myKey: ref<string | undefined>(myKey ?? undefined),
    unread: ref(0),
    fresh: ref(false),
    narrow: ref(narrow),
    go: vi.fn(),
    visit: vi.fn(),
    exit: vi.fn(),
    compose: vi.fn(),
    top: vi.fn(),
  };
  return { d, nav: useFeedNav(d) };
}

describe('SHARE-012 피드 이동 막대', () => {
  it('share_012_좁은_화면만_막대를_쓰고_대화에서는_숨긴다', () => {
    const { d, nav } = setup();
    expect(nav.showDock.value).toBe(true);
    expect(nav.head.value.map((i) => i.id)).toEqual(['activity']);
    d.place.value = { kind: 'chat', key: 'x' };
    expect(nav.showDock.value).toBe(false);
    d.narrow.value = false;
    expect(nav.head.value.map((i) => i.id)).toEqual(['compose', 'activity', 'inbox']);
  });

  it('share_012_현재_자리와_읽지_않은_수를_표시한다', () => {
    const { d, nav } = setup({ kind: 'inbox' });
    expect(nav.current.value).toBe('inbox');
    d.place.value = { kind: 'profile', key: 'me1' };
    expect(nav.current.value).toBe('me');
    d.place.value = { kind: 'profile', key: 'other' };
    expect(nav.current.value).toBe('feed');
    const inbox = () => nav.dock.value.find((i) => i.id === 'inbox');
    expect(inbox()?.badge).toBe(0);
    d.unread.value = 3;
    expect(inbox()?.badge).toBe(3);
    expect(inbox()?.label).not.toBe(setup().nav.dock.value.find((i) => i.id === 'inbox')?.label);
  });

  it('share_012_피드를_다시_누르면_맨_위로_다른_자리면_이동한다', () => {
    const { d, nav } = setup();
    nav.run('feed');
    expect(d.top).toHaveBeenCalled();
    d.place.value = { kind: 'inbox' };
    nav.run('feed');
    expect(d.go).toHaveBeenCalledWith({ kind: 'feed' });
    nav.run('activity');
    expect(d.go).toHaveBeenCalledWith({ kind: 'activity' });
    nav.run('exit');
    nav.run('compose');
    nav.run('me');
    expect([d.exit, d.compose].every((f) => f.mock.calls.length === 1)).toBe(true);
    expect(d.visit).toHaveBeenCalledWith('me1');
  });

  it('share_012_내_키가_없으면_나를_눌러도_아무것도_안_한다', () => {
    const { d, nav } = setup({ kind: 'feed' }, true, null);
    nav.run('me');
    expect(d.visit).not.toHaveBeenCalled();
  });
});
