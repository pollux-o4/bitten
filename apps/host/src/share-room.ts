// SHARE-001 12 · SHARE-012: 방 설정(이름표·이 PC 기기 공유 링크). 판정은 contracts 함수 하나, 규칙 밖은 400.
import { deviceLink, roomTag } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { AuditRecord, ShareConfig } from './share-records.ts';
import type { Store } from './store.ts';

type Audit = (kind: AuditRecord['kind'], extra?: Omit<AuditRecord, 'id' | 'createdAt' | 'kind'>) => void;

export function roomSettings(store: Store, config: () => ShareConfig, audit: Audit) {
  return {
    /** 12: 방 이름표 바꾸기. */
    setTag(raw: string): void {
      const tag = roomTag(raw);
      if ('rejected' in tag) throw new HttpError(400, 'invalid room tag', 'request.invalid');
      store.shareConfig.save({ ...config(), tag: tag.ok });
      audit('tag', { ref: tag.ok });
    },
    /** SHARE-012: 이 PC 기기 공유 링크 저장·지움. */
    setDeviceLink(raw: string): void {
      const parsed = deviceLink(raw);
      if ('rejected' in parsed) throw new HttpError(400, 'invalid device link', 'request.invalid');
      const { deviceLink: _prev, ...rest } = config();
      store.shareConfig.save(parsed.ok ? { ...rest, deviceLink: parsed.ok } : rest);
      audit('deviceLink', { ref: parsed.ok ? 'set' : 'clear' });
    },
  };
}
