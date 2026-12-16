// ASSIST-001·003
import type { AssistSettingsDto } from '@bitten/contracts';
export const showKeyField = (s: { keyOpened: boolean; hasKey: boolean; keyDraft: string }) =>
  s.keyOpened || s.hasKey || s.keyDraft !== '';

export const showToggle = (s: { canToggle: boolean; on: boolean }) => s.canToggle || s.on;

export function assistLinkRows(s: AssistSettingsDto) {
  const rows = s.links.map((link) => ({ link, active: link.id === s.activeId }));
  return { rows, addOpen: rows.length === 0 };
}

export function modelChoice(current: string, found?: readonly string[]) {
  if (!found) return { model: current, options: current ? [current] : undefined };
  const model = found.includes(current) ? current : (found[0] ?? '');
  return { model, options: found.length > 1 ? [...found] : undefined };
}
