// SHARE-012

import { type NavItem, t } from '@bitten/ui';
import { computed, type Ref } from 'vue';
import type { Place } from './circle';

export type FeedAction = 'exit' | 'feed' | 'compose' | 'activity' | 'inbox' | 'me';
type Item = NavItem & { id: FeedAction; dot?: boolean };

interface FeedNavDeps {
  place: Ref<Place>;
  myKey: Ref<string | undefined>;
  unread: Ref<number>;
  fresh: Ref<boolean>;
  narrow: Ref<boolean>;
  go: (p: Place) => void;
  visit: (key: string) => void;
  exit: () => void;
  compose: () => void;
  top: () => void;
}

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
