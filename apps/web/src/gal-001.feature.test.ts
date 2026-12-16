import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { JobDto } from '@bitten/contracts';
import { expect } from 'vitest';
import { type GalleryRole, galleryActs, galleryViews, viewerActs } from './lib/gallery-port';
import { galleryCells } from './lib/galleryCells';
import { memberPhoto } from './lib/member-gallery';

const feature = await loadFeature('apps/web/features/GAL-001.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  let role: GalleryRole = 'owner';
  let sharing = false;
  const given = (ex: Record<string, string>) => {
    role = ex['역할'] as GalleryRole;
    sharing = (ex['함께'] ?? '켜짐') === '켜짐';
  };

  ScenarioOutline('gal_001_views 보기 차례는 하나이고 역할에 없는 보기만 빠진다', ({ Given, Then }, ex) => {
    Given('역할이 "<역할>"이고 함께 쓰기가 "<함께>"다', () => given(ex));
    Then('보기는 "<보기>"다', () => {
      expect(galleryViews(role, sharing).join()).toBe(ex['보기']);
    });
  });

  ScenarioOutline(
    'gal_001_acts 고른 사진 동작은 역할 표 차례이고 올리기는 한 장일 때만',
    ({ Given, When, Then }, ex) => {
      let count = 0;
      Given('역할이 "<역할>"이고 함께 쓰기가 "켜짐"이다', () => given(ex));
      When('<장수>장을 고른다', () => {
        count = Number(ex['장수']);
      });
      Then('쓸 수 있는 동작은 "<동작>"이다', () => {
        expect(galleryActs(role, count, sharing).join()).toBe(ex['동작'] ?? '');
      });
    },
  );

  ScenarioOutline(
    'gal_001_viewer_acts 뷰어 아이콘은 고르기 막대와 같은 역할 표이고 격자 밖 사진은 즐겨찾기만',
    ({ Given, When, Then }, ex) => {
      let inGallery = true;
      Given('역할이 "<역할>"이고 함께 쓰기가 "켜짐"이다', () => given(ex));
      When('뷰어로 "<자리>" 사진을 연다', () => {
        inGallery = ex['자리'] === '갤러리';
      });
      Then('뷰어 동작은 "<동작>"이다', () => {
        expect(viewerActs(role, { inGallery, sharing }).join()).toBe(ex['동작']);
      });
    },
  );

  Scenario('gal_001_member_cells 참여자 봉인본도 방장과 같은 날짜·더미 칸이 된다', ({ Given, When, Then }) => {
    let job: JobDto;
    let cells: ReturnType<typeof galleryCells>;
    Given('참여자 작업 "노을"이 그림 2장을 냈다', () => {
      job = {
        id: 'j1',
        prompt: '노을',
        model: 'sdxl',
        width: 512,
        height: 768,
        assetIds: ['s1', 's2'],
        createdAt: Date.now(),
      } as JobDto;
    });
    When('이 기기에서 두 장을 풀었다', () => {
      const photos = job.assetIds.map((id) =>
        memberPhoto({ id, createdAt: job.createdAt, alt: '', settings: { prompt: '노을' } }, job),
      );
      cells = galleryCells(photos, (id) => `blob:${id}`);
    });
    Then('칸은 더미 하나이고 2장을 든다', () => {
      const all = cells.days.flatMap((d) => d.cells);
      expect(all).toHaveLength(1);
      expect(all[0]?.kind).toBe('stack');
      expect(all[0]?.ids).toEqual(['s1', 's2']);
    });
  });
});
