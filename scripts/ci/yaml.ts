// 워크플로에 필요한 만큼의 YAML 직렬화(맵·목록·문자열·수·불린·null). 의존성 없이 결정적 출력.
type Value = string | number | boolean | null | undefined | Value[] | { [k: string]: Value };

const PLAIN = /^[A-Za-z0-9_./@=+][A-Za-z0-9_ ./@=+-]*$/;
/** 큰따옴표가 기본, 값에 큰따옴표만 있으면 작은따옴표(Biome YAML 포맷과 같은 출력). */
const quote = (v: string) => (v.includes('"') && !v.includes("'") ? `'${v}'` : JSON.stringify(v));
const scalar = (v: string | number | boolean | null): string =>
  v === null ? '' : typeof v === 'string' ? (PLAIN.test(v) ? v : quote(v)) : String(v);
const key = (k: string) => (PLAIN.test(k) ? k : JSON.stringify(k));

function lines(v: Value, pad: string): string[] {
  if (Array.isArray(v))
    return v.flatMap((item) => {
      const [first = '', ...rest] = isNode(item) ? lines(item, `${pad}  `) : [`${pad}  ${scalar(item as never)}`];
      return [`${pad}- ${first.trimStart()}`, ...rest];
    });
  return Object.entries(v as Record<string, Value>)
    .filter(([, x]) => x !== undefined)
    .flatMap(([k, x]) => {
      if (typeof x === 'string' && x.includes('\n'))
        return [`${pad}${key(k)}: |`, ...x.split('\n').map((l) => `${pad}  ${l}`)];
      return isNode(x)
        ? [`${pad}${key(k)}:`, ...lines(x, `${pad}  `)]
        : [`${pad}${key(k)}: ${scalar(x as never)}`.trimEnd()];
    });
}
const isNode = (v: Value): v is Value[] | { [k: string]: Value } => typeof v === 'object' && v !== null;

export const toYaml = (v: Value): string => `${lines(v, '').join('\n')}\n`;
