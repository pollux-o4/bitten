// 채팅 답 글을 안전한 조각으로 나눈다(HTML 주입 없이 그린다). 지원 범위 = 문단 · 목록 · 코드 블록 · **굵게** · `코드`.

type Span = { kind: 'text' | 'bold' | 'code'; text: string };
export type Block =
  | { kind: 'p'; spans: Span[] }
  | { kind: 'list'; ordered: boolean; items: Span[][] }
  | { kind: 'code'; lang: string; text: string; open: boolean }
  | { kind: 'h'; spans: Span[] };

function spans(line: string): Span[] {
  const out: Span[] = [];
  const re = /(\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let last = 0;
  for (const m of line.matchAll(re)) {
    if (m.index > last) out.push({ kind: 'text', text: line.slice(last, m.index) });
    out.push(m[2] !== undefined ? { kind: 'bold', text: m[2] } : { kind: 'code', text: m[3] ?? '' });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) });
  return out;
}

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

type Parse = { lines: string[]; out: Block[]; para: string[] };

const flush = (st: Parse): void => {
  if (st.para.length) st.out.push({ kind: 'p', spans: spans(st.para.join(' ')) });
  st.para = [];
};

/** 줄 i가 자기 종류면 블록을 넣고 다음 줄 번호를, 아니면 null을 낸다(Strategy). */
type LineRule = (st: Parse, i: number) => number | null;

const fenceRule: LineRule = (st, i) => {
  const fence = /^\s*```(\S*)/.exec(st.lines[i] as string);
  if (!fence) return null;
  flush(st);
  const body: string[] = [];
  let j = i + 1;
  while (j < st.lines.length && !/^\s*```/.test(st.lines[j] as string)) body.push(st.lines[j++] as string);
  st.out.push({ kind: 'code', lang: fence[1] ?? '', text: body.join('\n'), open: j >= st.lines.length });
  return j + 1;
};

const headingRule: LineRule = (st, i) => {
  const heading = /^\s*#{1,4}\s+(.*)/.exec(st.lines[i] as string);
  if (!heading) return null;
  flush(st);
  st.out.push({ kind: 'h', spans: spans(heading[1] ?? '') });
  return i + 1;
};

const listRule: LineRule = (st, i) => {
  const line = st.lines[i] as string;
  const ordered = NUMBER.test(line);
  if (!(ordered || BULLET.test(line))) return null;
  flush(st);
  const item = spans(line.replace(ordered ? NUMBER : BULLET, ''));
  const prev = st.out[st.out.length - 1];
  if (prev?.kind === 'list' && prev.ordered === ordered) prev.items.push(item);
  else st.out.push({ kind: 'list', ordered, items: [item] });
  return i + 1;
};

const paraRule: LineRule = (st, i) => {
  const line = (st.lines[i] as string).trim();
  if (!line) flush(st);
  else st.para.push(line);
  return i + 1;
};

const RULES: readonly LineRule[] = [fenceRule, headingRule, listRule, paraRule];

/** 스트리밍 중 반쯤 온 코드 블록도 open=true 코드로 보인다(글자가 튀지 않게). */
export function blocks(text: string): Block[] {
  const st: Parse = { lines: text.replace(/\r\n/g, '\n').split('\n'), out: [], para: [] };
  for (let i = 0; i < st.lines.length; ) {
    for (const rule of RULES) {
      const next = rule(st, i);
      if (next !== null) {
        i = next;
        break;
      }
    }
  }
  flush(st);
  return st.out;
}
