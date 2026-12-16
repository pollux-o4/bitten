import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { biteLoaderSvg } from '../../../packages/ui/src/structure/bite-loader.ts';

const ui = (path: string) => readFileSync(new URL(`../../../packages/ui/src/${path}`, import.meta.url), 'utf8');

/** 앱 코드가 오기 전 첫 화면(UI-012): BLoader와 같은 그림을 #app 안에 둔다. Vue가 붙으면 자리를 바꾼다. */
export function withBootLoader(html: string): string {
  const css = ui('tokens/tokens.css') + ui('structure/bite-loader.css');
  const body = `<div class="b-loader" data-screen role="status" aria-label="bitten">${biteLoaderSvg('bl-boot')}</div>`;
  return html
    .replace('</head>', `<style>${css.replace(/\s+/g, ' ')}</style>\n</head>`)
    .replace('<div id="app"></div>', `<div id="app">${body}</div>`);
}

export const bootLoader = (): Plugin => ({ name: 'bitten-boot-loader', transformIndexHtml: withBootLoader });
