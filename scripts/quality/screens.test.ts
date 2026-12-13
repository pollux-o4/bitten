import { describe, expect, it } from 'vitest';
import { screenMap } from './screens.ts';

describe('ui_001_screen_map', () => {
  const stories = [
    { title: 'App/홈/생성', specs: ['GEN-001'] },
    { title: 'App/홈/참여자', specs: ['SHARE-003'] },
  ];
  const declared = new Map([
    ['SHARE-003', ['App/홈/참여자']],
    ['SHARE-005', ['App/홈/계정']],
  ]);
  const rows = screenMap(stories, declared, new Set(['SHARE-003', 'SHARE-005']));

  it('스토리가 있고 남은 마일스톤과 무관하면 있음', () =>
    expect(rows).toContainEqual({ screen: 'App/홈/생성', state: '있음', specs: ['GEN-001'] }));
  it('스토리가 있지만 남은 마일스톤의 명세가 가리키면 개정 예정', () =>
    expect(rows).toContainEqual({ screen: 'App/홈/참여자', state: '개정 예정', specs: ['SHARE-003'] }));
  it('명세가 선언했지만 스토리가 없으면 추가 예정', () =>
    expect(rows).toContainEqual({ screen: 'App/홈/계정', state: '추가 예정', specs: ['SHARE-005'] }));
  it('상위 경로 선언은 그 아래 스토리가 있으면 있는 화면', () =>
    expect(
      screenMap([{ title: 'App/설정/설치/알림', specs: [] }], new Map([['UI-008', ['App/설정/설치']]]), new Set()),
    ).toEqual([{ screen: 'App/설정/설치/알림', state: '있음', specs: ['UI-008'] }]));
  it('화면 › 스토리 선언은 그 스토리가 없으면 추가 예정', () =>
    expect(
      screenMap([{ title: 'App/설정/방', specs: [] }], new Map([['SHARE-007', ['App/설정/방 › 나가기']]]), new Set()),
    ).toContainEqual({ screen: 'App/설정/방 › 나가기', state: '추가 예정', specs: ['SHARE-007'] }));
});
