// SHARE-012 피드 안 이동(SSoT): 머리 동작과 아래 막대가 같은 동작 표(Command)를 나눠 쓴다.
// 어느 자리에서 무엇이 보이고 켜지는지는 이 한 곳에서 정한다. 화면(FeedView)은 결과만 그린다.

import { type NavItem, t } from '@bitten/ui';
import { computed, type Ref } from 'vue';
import type { Place } from './circle';

export type FeedAction = 'exit' | 'feed' | 'compose' | 'activity' | 'inbox' | 'me';
type Item = NavItem & { id: FeedAction; dot?: boolean };

interface FeedNavDeps {
  place: Ref<Place>;
  myKey: Ref<string | undefined>;
  unread: Ref<number>;
  /** 새 활동 있음(하트의 점). */
  fresh: Ref<boolean>;
  narrow: Ref<boolean>;
  go: (p: Place) => void;
  visit: (key: string) => void;
  exit: () => void;
  compose: () => void;
  top: () => void;
}

/** 좁은 화면: 아래 막대 5칸 + 머리에는 활동만. 넓은 화면: 막대 없이 머리에 올리기·활동·메시지. */
const DOCK: readonly FeedAction[] = ['exit', 'feed', 'compose', 'inbox', 'me'];
const HEAD_NARROW: readonly FeedAction[] = ['activity'];
const HEAD_WIDE: readonly FeedAction[] = ['compose', 'activity', 'inbox'];

export function useFeedNav(d: FeedNavDeps) {
  const items = computed<Record<FeedAction, Item>>(() => {
    const n = d.unread.value;
    return {
      exit: { id: 'exit', label: t('feed.dock.exit'), icon: 'photos' },
      feed: { id: 'feed', label: t('feed.dock.feed'), icon: 'home' },
      compose: { id: 'compose', label: t('feed.post.compose'), icon: 'plus' },
      activity: { id: 'activity', label: t('activity.list.open'), icon: 'heart', dot: d.fresh.value },
      inbox: {
        id: 'inbox',
        label: n ? `${t('dm.inbox.open')} ${t('feed.dock.unread', { count: n })}` : t('dm.inbox.open'),
        icon: 'send',
        badge: n,
      },
      me: { id: 'me', label: t('feed.dock.me'), icon: 'person' },
    };
  });
  const pick = (ids: readonly FeedAction[]) => ids.map((id) => items.value[id]);
  const kind = computed(() => d.place.value.kind);
  return {
    /** 피드 안 모든 자리가 같은 막대. 한 사람 대화만 입력칸이 그 자리를 쓴다(인스타 관례). */
    showDock: computed(() => d.narrow.value && kind.value !== 'chat'),
    dock: computed(() => pick(DOCK)),
    head: computed(() => pick(d.narrow.value ? HEAD_NARROW : HEAD_WIDE)),
    /** 켜진 칸: 내 프로필 → 나, 메시지 목록 → 메시지, 나머지는 피드. */
    current: computed<FeedAction>(() => {
      const p = d.place.value;
      if (p.kind === 'inbox') return 'inbox';
      if (p.kind === 'profile' && p.key === d.myKey.value) return 'me';
      return 'feed';
    }),
    run(id: string) {
      const a = id as FeedAction;
      if (a === 'exit') d.exit();
      else if (a === 'compose') d.compose();
      else if (a === 'feed') kind.value === 'feed' ? d.top() : d.go({ kind: 'feed' });
      else if (a === 'activity' || a === 'inbox') d.go({ kind: a });
      else if (a === 'me' && d.myKey.value) d.visit(d.myKey.value);
    },
  };
}
