// DESIGN.md(같은 폴더)를 절 단위로 나눠 HTML로 바꾼다. 문서 문장은 DESIGN.md에만 있고, 스토리는 렌더 + 시연만 붙인다.

/** 시연을 붙이는 절 번호. 코드·문서가 `DESIGN.md §N`으로 부르는 번호가 고정 ID라 제목 문구는 자유롭게 바꿔도 된다. */
export const DEMO_IDS = ['1', '2', '5'] as const;
export type DemoId = (typeof DEMO_IDS)[number];

/** id = 제목 앞 번호(`## 2. …` → '2'). 번호 없는 절은 undefined. */
export type Section = { id: string | undefined; heading: string; html: string };

export const isDemoId = (id: string | undefined): id is DemoId => DEMO_IDS.includes(id as DemoId);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s: string) =>
  esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

// 들여쓰기(2칸) 단위 중첩 목록. 열린 <ul> 깊이를 스택 대신 정수로 추적 → O(줄 수).
const listHtml = (lines: string[]): string => {
  let out = '';
  let depth = 0;
  for (const line of lines) {
    const m = line.match(/^( *)- (.*)$/);
    if (!m) continue;
    const level = Math.floor((m[1]?.length ?? 0) / 2) + 1;
    if (level > depth) out += '<ul>'.repeat(level - depth);
    else out += '</li>' + '</ul></li>'.repeat(depth - level);
    out += `<li>${inline(m[2] ?? '')}`;
    depth = level;
  }
  return out + '</li></ul>'.repeat(depth);
};

// DESIGN.md가 쓰는 문법(머리말·제목·표·목록·문단)만 다룬다. 새 문법을 쓰면 여기에 추가한다.
const blockHtml = (block: string): string => {
  const lines = block.trim().split('\n');
  const first = lines[0] ?? '';
  if (!first) return '';
  const h = first.match(/^(#{1,4})\s+(.*)$/);
  if (h && lines.length === 1) return `<h${h[1]?.length}>${inline(h[2] ?? '')}</h${h[1]?.length}>`;
  if (first.startsWith('|')) {
    const [head, , ...rows] = lines;
    const th = cells(head ?? '')
      .map((c) => `<th>${inline(c)}</th>`)
      .join('');
    const tr = rows
      .map(
        (r) =>
          `<tr>${cells(r)
            .map((c) => `<td>${inline(c)}</td>`)
            .join('')}</tr>`,
      )
      .join('');
    return `<table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
  }
  if (first.startsWith('- ')) return listHtml(lines);
  return `<p>${inline(lines.join(' '))}</p>`;
};

export const sections = (md: string): Section[] => {
  const front = md.match(/^---\n([\s\S]*?)\n---\n/);
  const body = front ? md.slice(front[0].length) : md;
  const parts = body.split(/\n(?=## )/);
  return parts.map((part, i) => {
    const heading = part.match(/^## (.*)$/m)?.[1] ?? '';
    const html =
      (i === 0 && front ? `<pre class="fm">${esc(front[1]?.trim() ?? '')}</pre>` : '') +
      part
        .split(/\n{2,}/)
        .map(blockHtml)
        .join('\n');
    return { id: heading.match(/^(\d+)\./)?.[1], heading, html };
  });
};
