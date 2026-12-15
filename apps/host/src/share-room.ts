// SHARE-001 12 · SHARE-012: 방 설정 칸(이름표·이 PC 기기 공유 링크). 칸 하나 = 표 한 줄(규칙·오류·기록), 바꾸는 길은 하나.
import { deviceLink, roomTag } from '@bitten/contracts';
import { HttpError } from './errors.ts';
import type { AuditRecord, ShareConfig } from './share-records.ts';
import type { Store } from './store.ts';

type Audit = (kind: AuditRecord['kind'], extra?: Omit<AuditRecord, 'id' | 'createdAt' | 'kind'>) => void;
type Field = 'tag' | 'deviceLink';
interface FieldDef {
  /** contracts 규칙(web 입력 판정과 같은 함수). ok '' = 지움. */
  rule: (raw: string) => { ok: string } | { rejected: string };
  error: string;
  /** 기록에 남길 값. 링크는 주소 대신 설정·지움만. */
  ref: (v: string) => string;
}
const FIELDS: Record<Field, FieldDef> = {
  tag: { rule: roomTag, error: 'invalid room tag', ref: (v) => v },
  deviceLink: { rule: deviceLink, error: 'invalid device link', ref: (v) => (v ? 'set' : 'clear') },
};

export function roomSettings(store: Store, config: () => ShareConfig, audit: Audit) {
  /** 규칙 밖은 400(저장값 그대로), 빈 값은 칸을 지운다. O(1). */
  const set = (field: Field, raw: string): void => {
    const def = FIELDS[field];
    const got = def.rule(raw);
    if (!('ok' in got)) throw new HttpError(400, def.error, 'request.invalid');
    const { [field]: _prev, ...rest } = config();
    store.shareConfig.save(got.ok ? { ...rest, [field]: got.ok } : (rest as ShareConfig));
    audit(field, { ref: def.ref(got.ok) });
  };
  return {
    /** 12: 방 이름표 바꾸기. */
    setTag: (raw: string) => set('tag', raw),
    /** SHARE-012: 이 PC 기기 공유 링크 저장·지움. */
    setDeviceLink: (raw: string) => set('deviceLink', raw),
  };
}
