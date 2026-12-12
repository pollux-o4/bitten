// SHARE-002 보호 모드: Go 게스트 노드의 중계 접두가 contracts 경로와 어긋나지 않는지 본다(정본: contracts).
import { readFileSync } from 'node:fs';
import { API, MEMBER_API_PREFIX } from '@bitten/contracts';
import { expect, it } from 'vitest';

it('share_002_guest_node_relay_matches_contracts', () => {
  const go = readFileSync(new URL('../../guest-node/internal/relay/relay.go', import.meta.url), 'utf8');
  const allowed = [...(go.match(/var Allowed = \[\]string\{([^}]*)\}/)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(
    ([, p]) => p,
  );
  expect(allowed.sort()).toEqual([API.shareJoin, MEMBER_API_PREFIX].sort());
});
