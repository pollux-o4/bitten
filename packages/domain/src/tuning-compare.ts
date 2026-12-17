export type TuningParamValue = string | number | boolean | null;

export interface TuningSnapshot {
  id: string;
  params: Record<string, TuningParamValue>;
}

export interface TuningParamDiff {
  key: string;
  values: Record<string, TuningParamValue>;
}

export interface TuningComparison {
  snapshotIds: string[];
  diffs: TuningParamDiff[];
  winnerId: string | null;
}

function collectSortedKeys(snapshots: readonly TuningSnapshot[]): string[] {
  const allKeys = new Set<string>();
  for (const snap of snapshots) {
    for (const key of Object.keys(snap.params)) {
      allKeys.add(key);
    }
  }
  return [...allKeys].sort();
}

function diffKey(snapshots: readonly TuningSnapshot[], key: string): TuningParamDiff | null {
  const firstVal = snapshots[0]?.params[key] ?? null;
  let differs = false;
  const values: Record<string, TuningParamValue> = {};

  for (const snap of snapshots) {
    const val = key in snap.params ? (snap.params[key] ?? null) : null;
    values[snap.id] = val;
    if (val !== firstVal) {
      differs = true;
    }
  }

  return differs ? { key, values } : null;
}

/**
 * Extracts only parameters that differ across the given generation snapshots
 * and builds a comparison set with an optional winner selection.
 */
export function buildTuningComparison(
  snapshots: readonly TuningSnapshot[],
  winnerId: string | null = null,
): TuningComparison {
  if (snapshots.length === 0) {
    return { snapshotIds: [], diffs: [], winnerId: null };
  }

  const snapshotIds = snapshots.map((s) => s.id);
  const resolvedWinner = winnerId !== null && snapshotIds.includes(winnerId) ? winnerId : null;
  const diffs: TuningParamDiff[] = [];

  for (const key of collectSortedKeys(snapshots)) {
    const diff = diffKey(snapshots, key);
    if (diff) {
      diffs.push(diff);
    }
  }

  return {
    snapshotIds,
    diffs,
    winnerId: resolvedWinner,
  };
}
