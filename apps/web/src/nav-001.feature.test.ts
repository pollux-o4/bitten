import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { HybridRouter } from './lib/router';
import { HashOrMemoryAdapter } from './lib/router-adapters';

const feature = await loadFeature('apps/web/features/NAV-001.feature');

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline(
    'nav_001_gallery_routes 하이브리드 RESTful 갤러리 경로를 파싱하고 직렬화한다',
    ({ Given, When, Then }, ex) => {
      const router = new HybridRouter(new HashOrMemoryAdapter());
      let path = '';
      let parsed: ReturnType<typeof router.parse>;

      Given('경로가 "<경로>"이다', () => {
        path = ex.경로 ?? '';
      });
      When('라우터가 URL을 파싱한다', () => {
        parsed = router.parse(path);
      });
      Then('뷰는 "<뷰>"이고 자원 종류는 "<종류>"이며 식별자는 "<식별자>"다', () => {
        expect(parsed.view).toBe(ex.뷰);
        const kindMap: Record<string, string> = {
          root: 'gallery',
          post: 'gallery.post',
          author: 'gallery.author',
          message: 'gallery.dm',
          activity: 'gallery.activity',
        };
        expect(parsed.kind).toBe(kindMap[ex.종류 ?? '']);
        const id = parsed.params.postId ?? parsed.params.authorId ?? '';
        expect(id).toBe(ex.식별자 ?? '');
      });
    },
  );

  ScenarioOutline(
    'nav_001_legacy_hash_redirect 레거시 해시 URL을 RESTful 경로로 손실 없이 리다이렉트한다',
    ({ Given, When, Then }, ex) => {
      const router = new HybridRouter(new HashOrMemoryAdapter());
      let hash = '';
      let redirected: string | null = null;

      Given('레거시 해시 "<해시>"가 주어졌다', () => {
        hash = ex.해시 ?? '';
      });
      When('라우터가 레거시 해시를 정규화한다', () => {
        redirected = router.resolveLegacyHash(hash);
      });
      Then('리다이렉트 경로는 "<경로>"다', () => {
        expect(redirected).toBe(ex.경로);
      });
    },
  );

  Scenario(
    'nav_001_query_and_fragment 쿼리 상태는 유지하고 민감한 토큰은 프래그먼트에만 격리한다',
    ({ Given, When, Then }) => {
      const router = new HybridRouter(new HashOrMemoryAdapter());
      let input = '';
      let serialized = '';

      Given('경로 "/gallery/authors/host?sort=recent&tab=posts#invite=secret-token"가 주어졌다', () => {
        input = '/gallery/authors/host?sort=recent&tab=posts#invite=secret-token';
      });
      When('라우터가 URL을 파싱하고 다시 직렬화한다', () => {
        const parsed = router.parse(input);
        serialized = router.serialize({
          kind: parsed.kind,
          params: parsed.params,
          query: parsed.query,
          hash: parsed.hash,
        });
      });
      Then(
        '경로 부분은 "/gallery/authors/host"이고 쿼리는 "sort=recent&tab=posts"이며 프래그먼트는 "#invite=secret-token"이다',
        () => {
          const [beforeHash = '', hashPart = ''] = serialized.split('#');
          const [pathPart = '', queryPart = ''] = beforeHash.split('?');
          expect(pathPart).toBe('/gallery/authors/host');
          expect(queryPart).toBe('sort=recent&tab=posts');
          expect(`#${hashPart}`).toBe('#invite=secret-token');
        },
      );
    },
  );
});
