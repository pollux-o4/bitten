export type GpuFitLevel = 'fits' | 'tight' | 'too_large';

export interface GpuFitAssessment {
  fit: GpuFitLevel;
  requiredBytes: number;
  vramBytes: number;
  ratio: number;
  reason: string;
}

export interface LoraHeaderClassification {
  valid: boolean;
  baseModel: string | null;
  triggers: string[];
  tags: string[];
}

const DEFAULT_OVERHEAD_RATIO = 1.2;
const TIGHT_THRESHOLD = 0.85;
const MAX_HEADER_BYTES = 16 * 1024 * 1024;

export function assessModelGpuFit(
  modelBytes: number,
  vramBytes: number,
  overheadRatio = DEFAULT_OVERHEAD_RATIO,
): GpuFitAssessment {
  if (
    !Number.isFinite(modelBytes) ||
    !Number.isFinite(vramBytes) ||
    !Number.isFinite(overheadRatio) ||
    modelBytes < 0 ||
    vramBytes <= 0 ||
    overheadRatio <= 0
  ) {
    return {
      fit: 'too_large',
      requiredBytes: Number.POSITIVE_INFINITY,
      vramBytes: Math.max(0, vramBytes),
      ratio: Number.POSITIVE_INFINITY,
      reason: 'invalid_size_or_vram',
    };
  }

  const requiredBytes = Math.ceil(modelBytes * overheadRatio);
  const ratio = requiredBytes / vramBytes;

  if (ratio <= TIGHT_THRESHOLD) {
    return { fit: 'fits', requiredBytes, vramBytes, ratio, reason: 'comfortable_vram_headroom' };
  }
  if (ratio <= 1) {
    return { fit: 'tight', requiredBytes, vramBytes, ratio, reason: 'near_vram_limit_offload_recommended' };
  }
  return { fit: 'too_large', requiredBytes, vramBytes, ratio, reason: 'exceeds_available_vram' };
}

function emptyClassification(): LoraHeaderClassification {
  return { valid: false, baseModel: null, triggers: [], tags: [] };
}

function extractTopTags(rawTagFreq: unknown, limit = 8): string[] {
  if (typeof rawTagFreq !== 'string') return [];
  try {
    const parsed = JSON.parse(rawTagFreq) as Record<string, Record<string, number>>;
    const counts = new Map<string, number>();
    for (const bucket of Object.values(parsed)) {
      if (!bucket || typeof bucket !== 'object') continue;
      for (const [tag, count] of Object.entries(bucket)) {
        if (typeof count === 'number' && tag.trim()) {
          counts.set(tag.trim(), (counts.get(tag.trim()) ?? 0) + count);
        }
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([tag]) => tag);
  } catch {
    return [];
  }
}

export function classifyLoraFromHeader(headerBuffer: Uint8Array): LoraHeaderClassification {
  if (headerBuffer.byteLength < 8) return emptyClassification();

  const view = new DataView(headerBuffer.buffer, headerBuffer.byteOffset, headerBuffer.byteLength);
  const low = view.getUint32(0, true);
  const high = view.getUint32(4, true);
  const headerLen = low + high * 0x1_0000_0000;

  if (!Number.isSafeInteger(headerLen) || headerLen <= 0 || headerLen > MAX_HEADER_BYTES) {
    return emptyClassification();
  }
  if (8 + headerLen > headerBuffer.byteLength) {
    return emptyClassification();
  }

  let parsed: Record<string, unknown>;
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(headerBuffer.subarray(8, 8 + headerLen));
    const obj = JSON.parse(jsonText);
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return emptyClassification();
    parsed = obj as Record<string, unknown>;
  } catch {
    return emptyClassification();
  }

  const meta =
    parsed.__metadata__ && typeof parsed.__metadata__ === 'object' && !Array.isArray(parsed.__metadata__)
      ? (parsed.__metadata__ as Record<string, unknown>)
      : {};

  const baseModelRaw = meta.ss_base_model_version ?? meta['modelspec.architecture'] ?? meta.ss_sd_model_name ?? null;
  const baseModel = typeof baseModelRaw === 'string' && baseModelRaw.trim() ? baseModelRaw.trim() : null;

  const triggers = extractTopTags(meta.ss_tag_frequency);
  const tagSet = new Set<string>(triggers);
  if (baseModel) tagSet.add(baseModel);
  if (typeof meta.ss_network_module === 'string' && meta.ss_network_module.includes('lora')) {
    tagSet.add('lora');
  }

  return {
    valid: true,
    baseModel,
    triggers,
    tags: [...tagSet],
  };
}
