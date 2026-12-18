import type { HostEntry } from '../lib/host-book';
import HostSwitcher from '../views/HostSwitcher.vue';

const NOW = 1_700_000_000_000;

const sample: HostEntry[] = [
  { url: 'http://127.0.0.1:7860', label: '내 PC', role: 'owner', kind: 'pc', lastSeen: NOW - 10_000 },
  {
    url: 'https://relay.example/r/colab-1',
    label: '내 Colab',
    role: 'owner',
    kind: 'colab',
    lastSeen: NOW - 600_000,
    endsAt: NOW + 3_600_000,
  },
  {
    url: 'https://relay.example/r/friend-2',
    label: '민지 Colab',
    role: 'member',
    kind: 'colab',
    lastSeen: NOW - 7_200_000,
    endsAt: NOW - 60_000,
  },
];

const meta = {
  title: 'App/참여자/설정/호스트 목록',
  component: HostSwitcher,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'HOST-008' },
};

export default meta;

export const Mixed = {
  args: { hosts: sample, currentUrl: 'http://127.0.0.1:7860', now: NOW },
};

export const Empty = {
  args: { hosts: [], currentUrl: 'http://127.0.0.1:7860', now: NOW },
};
