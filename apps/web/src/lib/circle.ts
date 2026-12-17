import type { ProfileDto } from '@bitten/contracts';
import { computed, type Ref, ref, watch } from 'vue';
import { circleRing, latestByAuthor, storyLanes, useCircleSeen } from './circle-seen';
import { circlePeople, faceOf } from './feed';
import { useRouteItem } from './nav';
import { author, type Photo } from './photo-source';
import type { SharedGalleryApi } from './share-api';

/**
 * SHARE-009 서클: 프로필을 한 번 불러 서클 줄·게시물 머리·댓글·프로필 화면이 같이 쓴다.
 * 사람 찾기는 Map(O(1)), 아바타 주소는 face 하나로만 만든다. 실패하면 목록의 올린 사람만으로(옛 host).
 * 피드 안 자리(프로필·메시지)는 갤러리 항목 주소 하나가 원본이다(placeOf): 폰의 '뒤로'가 한 단계씩 나온다.
 */

/** 피드 안 자리. 묶음 키(#gallery/<key>)와는 '@'·'dm'·'activity'로 갈린다. */
export type Place =
  | { kind: 'feed' }
  | { kind: 'profile'; key: string }
  | { kind: 'inbox' }
  | { kind: 'chat'; key: string }
  | { kind: 'activity' };
const DM = 'dm';
const ACTIVITY = 'activity';
export function placeOf(item: string): Place {
  if (item.startsWith('@')) return { kind: 'profile', key: item.slice(1) };
  if (item === DM) return { kind: 'inbox' };
  if (item === ACTIVITY) return { kind: 'activity' };
  if (item.startsWith(`${DM}/`)) return { kind: 'chat', key: item.slice(DM.length + 1) };
  return { kind: 'feed' };
}
export function placeItem(p: Place): string {
  if (p.kind === 'profile') return `@${p.key}`;
  if (p.kind === 'inbox') return DM;
  if (p.kind === 'activity') return ACTIVITY;
  if (p.kind === 'chat') return `${DM}/${p.key}`;
  return '';
}
export function useCircle(api: Ref<SharedGalleryApi>, items: Ref<readonly Photo[]>, side: string) {
  const profiles = ref<ProfileDto[]>([]);
  const load = async () => {
    profiles.value = await api.value.profiles().catch(() => []);
  };
  watch(api, load, { immediate: true });

  const people = computed(() => circlePeople(items.value, profiles.value));
  const byKey = computed(() => new Map(people.value.map((p) => [p.key, p])));
  const face = (key: string | undefined) => faceOf(api.value, key === undefined ? undefined : byKey.value.get(key));
  const seen = useCircleSeen(side);
  const latest = computed(() => latestByAuthor(items.value));
  const row = computed(() =>
    people.value.map((p) => ({
      key: p.key,
      name: p.name,
      me: p.me,
      host: p.host,
      src: face(p.key),
      ring: circleRing({ me: p.me, latestAt: latest.value.get(p.key), seenAt: seen.seenAt(p.key) }),
    })),
  );
  const myFace = computed(() => face(people.value.find((p) => p.me)?.key));

  const route = useRouteItem('gallery');
  const place = computed(() => placeOf(route.item.value));
  const keyOf = (kind: Place['kind']) => {
    const p = place.value;
    return p.kind === kind && 'key' in p ? p.key : undefined;
  };
  const person = computed(() => {
    const key = keyOf('profile');
    return key ? byKey.value.get(key) : undefined;
  });
  const chatWith = computed(() => keyOf('chat'));

  return {
    load,
    row,
    myFace,
    faceOf: (p: Photo) => face(author(p).key),
    people: byKey,
    face,
    place,
    person,
    chatWith,
    go: (p: Place) => route.open(placeItem(p)),
    visit: (key: string) => {
      const at = latest.value.get(key);
      if (at !== undefined) seen.markSeen(key, at);
      route.open(placeItem({ kind: 'profile', key }));
    },
    leave: route.close,
    /** SHARE-015: 지금 서클로 스토리 줄을 만든다(나는 빠진다: 내 칸은 프로필). */
    stories: () =>
      storyLanes(
        people.value.filter((p) => !p.me),
        items.value,
        seen.seenAt,
      ),
    markSeen: seen.markSeen,
  };
}
