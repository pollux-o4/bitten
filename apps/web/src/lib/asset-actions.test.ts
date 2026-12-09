import { ko } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { ASSET_ACTIONS, type AssetActionId, assetAction } from './asset-actions';

const ids = Object.keys(ASSET_ACTIONS) as AssetActionId[];

describe('gal_001_asset_actions', () => {
  it('gal_001_reversible_or_confirmed: 모든 동작은 되돌리기와 확인 중 정확히 하나를 가진다', () => {
    expect(ids.filter((id) => !!assetAction(id).undo === !!assetAction(id).confirm)).toEqual([]);
  });
  it('gal_001_undo_is_inverse: 되돌리기의 되돌리기는 자기 자신이다', () => {
    expect(
      ids.filter((id) => {
        const u = assetAction(id).undo;
        return u && assetAction(u).undo !== id;
      }),
    ).toEqual([]);
  });
  it('gal_001_danger_is_distinct: 위험 동작만 danger이고 문구는 모두 사전에 있다', () => {
    const keys = ids.flatMap((id) => {
      const a = assetAction(id);
      return [a.label, a.done, ...(a.confirm ? Object.values(a.confirm) : [])];
    });
    expect(keys.filter((k) => !(k in ko))).toEqual([]);
    expect(assetAction('vault').tone).toBe('default');
    expect(assetAction('purge').tone).toBe('danger');
  });
});
