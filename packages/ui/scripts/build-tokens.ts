// tokens.ts → tokens.css 생성. 사용: `pnpm --filter @bitten/ui tokens`
import { writeFileSync } from 'node:fs';
import { toCss } from '../src/tokens/tokens.ts';

writeFileSync(new URL('../src/tokens/tokens.css', import.meta.url), toCss());
