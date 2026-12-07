/** 경로 값(모델 파일·워크플로 경로)을 파일 이름과 폴더로 나눈다. '/'와 '\\' 둘 다 구분자. 목록·지도·고르기 칸이 같은 규칙을 쓴다. */
export function splitPath(path: string): { name: string; dir: string } {
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return { name: path.slice(cut + 1), dir: cut < 0 ? '' : path.slice(0, cut) };
}

/** 여러 단어 거르기용 색인: 항목마다 소문자를 한 번만 만들어 두고, 입력마다 단어 전부를 포함하는 것만 남긴다. */
export function wordFilter<T>(items: readonly T[], text: (item: T) => string) {
  const index = items.map((item) => ({ item, hay: text(item).toLowerCase() }));
  return (query: string): T[] => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? index.filter((e) => words.every((w) => e.hay.includes(w))).map((e) => e.item) : [...items];
  };
}
