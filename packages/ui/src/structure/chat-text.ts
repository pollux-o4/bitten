// 채팅 답 글을 안전한 조각으로 나눈다(HTML 주입 없이 그린다). 지원 범위 = 문단 · 목록 · 코드 블록 · **굵게** · `코드`.

export type Span = { kind: 'text' | 'bold' | 'code'; text: string };
export type Block =
  | { kind: 'p'; spans: Span[] }
  | { kind: 'list'; ordered: boolean; items: Span[][] }
  | { kind: 'code'; lang: string; text: string; open: boolean }
  | { kind: 'h'; spans: Span[] };

export function spans(line: string): Span[] {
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

/** 스트리밍 중 반쯤 온 코드 블록도 open=true 코드로 보인다(글자가 튀지 않게). */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: 'p', spans: spans(para.join(' ')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const fence = /^\s*```(\S*)/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      let j = i + 1;
      while (j < lines.length && !/^\s*```/.test(lines[j] as string)) body.push(lines[j++] as string);
      out.push({ kind: 'code', lang: fence[1] ?? '', text: body.join('\n'), open: j >= lines.length });
      i = j;
      continue;
    }
    const heading = /^\s*#{1,4}\s+(.*)/.exec(line);
    if (heading) {
      flush();
      out.push({ kind: 'h', spans: spans(heading[1] ?? '') });
      continue;
    }
    const ordered = NUMBER.test(line);
    if (ordered || BULLET.test(line)) {
      flush();
      const item = spans(line.replace(ordered ? NUMBER : BULLET, ''));
      const prev = out[out.length - 1];
      if (prev?.kind === 'list' && prev.ordered === ordered) prev.items.push(item);
      else out.push({ kind: 'list', ordered, items: [item] });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line.trim());
  }
  flush();
  return out;
}
