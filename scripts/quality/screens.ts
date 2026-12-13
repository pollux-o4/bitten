// UI-001 화면 지도: 있는 화면·개정 예정·추가 예정을 계산한다. 정본은 셋뿐이고 여기서는 합치기만 한다.
// 있는 화면 = App 스토리(제목·parameters.spec), 추가 예정 = 명세의 `검수:` 줄, 개정 예정 = 남은 마일스톤이 가리키는 명세.

export interface Story {
  readonly title: string;
  readonly specs: readonly string[];
}
export type ScreenState = '있음' | '개정 예정' | '추가 예정';
export interface ScreenRow {
  readonly screen: string;
  readonly state: ScreenState;
  readonly specs: readonly string[];
}

const covers = (title: string, screen: string) => title === screen || title.startsWith(`${screen}/`);

/** declared: 명세 ID → 그 명세가 검수로 선언한 화면. pending: 남은 마일스톤이 가리키는 명세 ID. */
export function screenMap(
  stories: readonly Story[],
  declared: ReadonlyMap<string, readonly string[]>,
  pending: ReadonlySet<string>,
): ScreenRow[] {
  const decl = [...declared].flatMap(([spec, screens]) => screens.map((screen) => ({ spec, screen })));
  const existing = stories.map(({ title, specs }) => {
    const all = [...new Set([...specs, ...decl.filter((d) => covers(title, d.screen)).map((d) => d.spec)])].sort();
    return { screen: title, state: all.some((s) => pending.has(s)) ? '개정 예정' : '있음', specs: all } as const;
  });
  const missing = Map.groupBy(
    decl.filter((d) => !stories.some((s) => covers(s.title, d.screen))),
    (d) => d.screen,
  );
  const added = [...missing].map(([screen, ds]) => ({
    screen,
    state: '추가 예정' as const,
    specs: [...new Set(ds.map((d) => d.spec))].sort(),
  }));
  return [...existing, ...added].sort((a, b) => a.screen.localeCompare(b.screen));
}
