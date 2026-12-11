import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** 빌드 결과에 sw.js를 더한다. 파일 이름·내용이 바뀌면 VERSION이 바뀌어 브라우저가 새 버전으로 알아챈다. */
export function serviceWorker(): Plugin {
  return {
    name: 'bitten-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const body = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
        const files = [
          '/',
          ...Object.keys(bundle)
            .filter((f) => /^assets\/.*\.(js|css)$/.test(f))
            .map((f) => `/${f}`),
        ];
        const html = bundle['index.html'];
        const hash = createHash('sha256').update(body).update(files.join());
        if (html?.type === 'asset') hash.update(html.source);
        const head = `const VERSION = '${hash.digest('hex').slice(0, 12)}';\nconst FILES = ${JSON.stringify(files)};\n`;
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: head + body });
      },
    },
  };
}
