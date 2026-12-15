import type { ProfileDto } from '@bitten/contracts';
import { computed, type Ref, ref, watch } from 'vue';
import { circlePeople } from './feed';
import { useRouteItem } from './nav';
import { author, type Photo } from './photo-source';
import type { SharedGalleryApi } from './share-api';

/**
 * SHARE-009 서클: 프로필을 한 번 불러 서클 줄·게시물 머리·댓글·프로필 화면이 같이 쓴다.
 * 사람 찾기는 Map(O(1)), 아바타 주소는 face 하나로만 만든다. 실패하면 목록의 올린 사람만으로(옛 host).
 * 보고 있는 프로필은 갤러리 항목 주소 #gallery/@<author>(묶음 키와 '@'로 갈린다): 폰의 '뒤로'가 피드로 온다.
 */
export function useCircle(api: Ref<SharedGalleryApi>, items: Ref<readonly Photo[]>) {
  const profiles = ref<ProfileDto[]>([]);
  const load = async () => {
    profiles.value = await api.value.profiles().catch(() => []);
  };
  watch(api, load, { immediate: true });

  const people = computed(() => circlePeople(items.value, profiles.value));
  const byKey = computed(() => new Map(people.value.map((p) => [p.key, p])));
  const face = (key: string | undefined) => {
    const id = key === undefined ? undefined : byKey.value.get(key)?.avatar;
    return id ? api.value.fileUrl(id) : undefined;
  };
  const row = computed(() => people.value.map((p) => ({ key: p.key, name: p.name, me: p.me, src: face(p.key) })));
  const myFace = computed(() => face(people.value.find((p) => p.me)?.key));

  const route = useRouteItem('gallery');
  const viewing = computed(() => (route.item.value.startsWith('@') ? route.item.value.slice(1) : undefined));
  const person = computed(() => (viewing.value ? byKey.value.get(viewing.value) : undefined));
  const postsOf = computed(() => items.value.filter((p) => author(p).key === viewing.value));

  return {
    load,
    row,
    myFace,
    faceOf: (p: Photo) => face(author(p).key),
    person,
    postsOf,
    visit: (key: string) => route.open(`@${key}`),
    leave: route.close,
  };
}
