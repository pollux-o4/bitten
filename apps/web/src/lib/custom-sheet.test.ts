import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { describe, expect, it } from 'vitest';
import { filterSections, rowPreview, type SheetRow, sheetSections } from './custom-sheet';

const sw = {
  key: 'group:1.on',
  node: 'group:1',
  input: 'on',
  type: 'Group',
  controls: [],
  kind: 'boolean',
  value: true,
  role: 'etc',
  label: 'img1',
} as WorkflowOptionDto;
const layout: WorkflowLayoutDto = {
  nodes: [
    {
      id: '7',
      type: 'FastGroupsBypasser',
      title: 'Fast Groups Bypasser',
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      mode: 0,
      widgets: [{ name: 'on', from: 'group:1', value: true }],
    },
  ],
  links: [],
  groups: [],
};

describe('CUS-001 커스텀 칸 찾기', () => {
  it('cus_001_search_host_node: 칸을 그리는 노드 이름으로도 찾는다', () => {
    const hit = filterSections(sheetSections([sw], [], layout), 'fast');
    expect(hit.flatMap((s) => s.rows.map((r) => r.id))).toEqual(['group:1.on']);
  });

  it('cus_001_switches_section: 묶음 켜기 칸은 제 구역(켜고 끄는 묶음)에 모이고 실행 포함 여부로 읽힌다', () => {
    const [section] = sheetSections([sw], [], layout);
    expect(section?.key).toBe('switches');
    expect(rowPreview(section?.rows[0] as SheetRow)).toBe('실행에 포함');
  });
});
