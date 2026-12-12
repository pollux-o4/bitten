// UI-001 CDD 계약: 화면·겹침 화면·ui 부품은 Storybook에 상태가 있어야 존재할 수 있다.
// 새 화면을 만들고 스토리를 빠뜨리면 이 검사가 실패한다(문서 대신 실패하는 검사).
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VIEWS } from '../lib/views';
import { SCENARIOS } from './fake-host';

const WEB = join(import.meta.dirname, '..');
const UI = join(WEB, '../../../packages/ui/src');
const walk = (dir: string, ext: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules'
      ? []
      : e.isDirectory()
        ? walk(join(dir, e.name), ext)
        : e.name.endsWith(ext)
          ? [join(dir, e.name)]
          : [],
  );
const read = (files: string[]) => files.map((f) => readFileSync(f, 'utf8')).join('\n');
const webStories = read(walk(join(WEB, 'stories'), '.stories.ts'));
const uiStories = read(walk(UI, '.stories.ts'));
const name = (f: string) => basename(f, '.vue');

describe('ui_001_cdd_coverage', () => {
  it('ui_001_every_screen_has_story: VIEWS의 모든 화면이 scenario로 스토리에 있다', () => {
    const missing = VIEWS.filter((v) => !new RegExp(`scenario\\([^)]*'${v}'\\)`).test(webStories));
    expect(missing).toEqual([]);
  });

  it('ui_001_every_route_item_has_story: 화면 안 항목 주소(useRouteItem)가 있는 화면은 항목을 연 스토리도 있다', () => {
    // 목록 스토리만 있고 상세가 빠지는 일을 막는다: 항목 주소를 쓰는 순간 그 상태도 계약이 된다.
    const routed = [...read(walk(join(WEB, 'views'), '.vue')).matchAll(/useRouteItem\('(\w+)'\)/g)].map((m) => m[1]);
    expect(routed.length).toBeGreaterThan(0);
    const missing = routed.filter((v) => !new RegExp(`scenario\\([^)]*'${v}',\\s*\\w+\\)`).test(webStories));
    expect(missing).toEqual([]);
  });

  it('ui_001_every_scenario_has_story: 가짜 host 시나리오는 모두 어떤 스토리가 쓴다(죽은 상태 없음)', () => {
    const unused = SCENARIOS.filter((s) => !webStories.includes(`'${s}'`));
    expect(unused).toEqual([]);
  });

  it('ui_001_every_overlay_has_story: 겹침 화면(Overlay·Sheet·Panel·Toast)은 스토리에서 직접 띄운다', () => {
    // 이름과 무관하게, 앱 셸이 화면(*View) 말고 띄우는 것은 모두 겹침 화면이다.
    const shell = readFileSync(join(WEB, 'App.vue'), 'utf8').replace(/<\w+View /g, '');
    const overlays = walk(join(WEB, 'views'), '.vue')
      .map(name)
      .filter((n) => /(Overlay|Sheet|Panel|Toast)$/.test(n) || shell.includes(`<${n} `));
    expect(overlays.filter((n) => !new RegExp(`from '\\.\\./views/${n}\\.vue'`).test(webStories))).toEqual([]);
  });

  it('ui_001_story_groups_fit_memory: App 스토리 묶음마다 바로 아래 자리는 5개 이하(Cowan 4±1)', () => {
    const titles = [...webStories.matchAll(/title: '(App\/[^']+)'/g)].map((m) => m[1] ?? '');
    const children = new Map<string, Set<string>>();
    for (const t of titles) {
      const parts = t.split('/');
      for (let i = 1; i < parts.length; i++) {
        const parent = parts.slice(0, i).join('/');
        children.set(parent, (children.get(parent) ?? new Set()).add(parts[i] ?? ''));
      }
    }
    const over = [...children].filter(([, c]) => c.size > 5).map(([p, c]) => `${p}: ${c.size}`);
    expect(over).toEqual([]);
  });

  it('ui_001_every_ui_part_has_story: packages/ui가 내보내는 부품은 Components 스토리에 있다', () => {
    // 내부 부품(index.ts가 안 내보냄)은 그것을 쓰는 부품의 스토리로 덮인다.
    const index = readFileSync(join(UI, 'index.ts'), 'utf8');
    const parts = walk(UI, '.vue')
      .map(name)
      .filter((n) => index.includes(`as ${n} }`));
    expect(parts.filter((n) => !new RegExp(`\\b${n}\\b`).test(uiStories))).toEqual([]);
  });
});
