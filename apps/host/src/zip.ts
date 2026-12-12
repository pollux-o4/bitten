// BAK-001: 백업 아카이브 코덱(zip 쓰기·읽기). 백업 서비스는 이 모듈의 ZipBuilder·readZip만 안다.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { HttpError } from './errors.ts';

/** 되살리기 한 번에 풀 수 있는 최대 바이트(메모리 상한). */
const MAX_RESTORE_BYTES = 2 * 2 ** 30;

const ZIP_LOCAL_SIG = 0x04034b50;
const ZIP_CENTRAL_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
export const UTF8_ENC = new TextEncoder();
export const UTF8_DEC = new TextDecoder();

/** Builder: 파일 하나씩 deflateRawSync + crc32로 zip을 조립한다. */
export class ZipBuilder {
  private entries: Array<{
    nameBytes: Uint8Array;
    data: Uint8Array;
    crc: number;
    compressed: Uint8Array;
    method: number;
  }> = [];

  add(name: string, data: Uint8Array): this {
    const nameBytes = UTF8_ENC.encode(name);
    const crc = crc32(data) >>> 0;
    const deflated = deflateRawSync(data);
    const useDeflate = deflated.length < data.length;
    this.entries.push({
      nameBytes,
      data,
      crc,
      compressed: useDeflate ? deflated : data,
      method: useDeflate ? 8 : 0,
    });
    return this;
  }

  build(): Uint8Array {
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    for (const e of this.entries) {
      const localHeader = new Uint8Array(30 + e.nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, ZIP_LOCAL_SIG, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, e.method, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, e.crc, true);
      lv.setUint32(18, e.compressed.length, true);
      lv.setUint32(22, e.data.length, true);
      lv.setUint16(26, e.nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(e.nameBytes, 30);

      localParts.push(localHeader, e.compressed);

      const centralHeader = new Uint8Array(46 + e.nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, ZIP_CENTRAL_SIG, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, e.method, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, e.crc, true);
      cv.setUint32(20, e.compressed.length, true);
      cv.setUint32(24, e.data.length, true);
      cv.setUint16(28, e.nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(e.nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + e.compressed.length;
    }

    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, ZIP_EOCD_SIG, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, this.entries.length, true);
    ev.setUint16(10, this.entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const total = offset + cdSize + eocd.length;
    const out = new Uint8Array(total);
    let pos = 0;
    for (const p of [...localParts, ...centralParts, eocd]) {
      out.set(p, pos);
      pos += p.length;
    }
    return out;
  }
}

export function invalidBackup(): never {
  throw new HttpError(400, '백업 파일 손상', 'backup.invalid');
}

/** 끝에서부터 EOCD 서명을 찾는다(주석 최대 64KiB까지). 없으면 backup.invalid. */
function findEocd(bytes: Uint8Array, dv: DataView): number {
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) if (dv.getUint32(i, true) === ZIP_EOCD_SIG) return i;
  return invalidBackup();
}

interface CentralEntry {
  name: string;
  method: number;
  expectedCrc: number;
  compSize: number;
  rawSize: number;
  localOffset: number;
  next: number;
}

/** 중앙 디렉터리 항목 하나를 읽는다. next는 다음 항목 위치. */
function readCentral(bytes: Uint8Array, dv: DataView, pos: number, eocdPos: number): CentralEntry {
  if (pos + 46 > eocdPos || dv.getUint32(pos, true) !== ZIP_CENTRAL_SIG) invalidBackup();
  const nameLen = dv.getUint16(pos + 28, true);
  const extraLen = dv.getUint16(pos + 30, true);
  const commentLen = dv.getUint16(pos + 32, true);
  return {
    method: dv.getUint16(pos + 10, true),
    expectedCrc: dv.getUint32(pos + 16, true),
    compSize: dv.getUint32(pos + 20, true),
    rawSize: dv.getUint32(pos + 24, true),
    localOffset: dv.getUint32(pos + 42, true),
    name: UTF8_DEC.decode(bytes.subarray(pos + 46, pos + 46 + nameLen)),
    next: pos + 46 + nameLen + extraLen + commentLen,
  };
}

/** 로컬 헤더를 건너 압축 데이터 조각을 돌려준다. */
function compressedOf(bytes: Uint8Array, dv: DataView, e: CentralEntry): Uint8Array {
  const at = e.localOffset;
  if (at + 30 > bytes.length || dv.getUint32(at, true) !== ZIP_LOCAL_SIG) invalidBackup();
  const dataStart = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true);
  if (dataStart + e.compSize > bytes.length) invalidBackup();
  return bytes.subarray(dataStart, dataStart + e.compSize);
}

/** 저장(0)·deflate(8)만 푼다. 선언 크기까지만 풀고 크기·CRC를 확인한다. */
function inflateEntry(e: CentralEntry, comp: Uint8Array): Uint8Array {
  let data: Uint8Array;
  try {
    data =
      e.method === 0
        ? new Uint8Array(comp)
        : e.method === 8
          ? new Uint8Array(inflateRawSync(comp, { maxOutputLength: Math.max(e.rawSize, 1) }))
          : invalidBackup();
  } catch {
    invalidBackup();
  }
  if (data.length !== e.rawSize || crc32(data) >>> 0 !== e.expectedCrc) invalidBackup();
  return data;
}

/** zip 바이트를 읽어 파일명 → 압축 해제된 바이트 맵으로 반환. CRC·구조 불일치 시 backup.invalid. */
export function readZip(bytes: Uint8Array): Map<string, Uint8Array> {
  if (bytes.length < 22) invalidBackup();
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdPos = findEocd(bytes, dv);
  const totalEntries = dv.getUint16(eocdPos + 10, true);
  const cdOffset = dv.getUint32(eocdPos + 16, true);
  if (cdOffset > eocdPos) invalidBackup();

  const files = new Map<string, Uint8Array>();
  let pos = cdOffset;
  let totalRaw = 0;
  for (let i = 0; i < totalEntries; i++) {
    const e = readCentral(bytes, dv, pos, eocdPos);
    // 압축 폭탄 방지: 선언 크기 합에 상한을 두고, 풀 때도 선언 크기까지만 푼다.
    totalRaw += e.rawSize;
    if (totalRaw > MAX_RESTORE_BYTES) invalidBackup();
    pos = e.next;
    files.set(e.name, inflateEntry(e, compressedOf(bytes, dv, e)));
  }
  return files;
}
