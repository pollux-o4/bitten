import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build, type Plugin, type Rolldown } from 'vite';
import { en } from '../../../packages/ui/src/copy/en.ts';
import { ko } from '../../../packages/ui/src/copy/ko.ts';
import { kindText } from '../src/lib/notify/copy.ts';
import type { NoticeText } from '../src/lib/notify/sw-core.ts';

/** NOTI-002 9: 서비스 워커가 그릴 문구만 사전 정본(@bitten/ui)에서 뽑는다. */
export const noticeText = (): NoticeText => ({ ko: kindText(ko), en: kindText(en) });

/** 푸시 처리(sw-push.ts)를 의존성까지 한 덩어리 스크립트로 묶는다: 서비스 워커는 모듈 분할을 못 읽는다. */
async function bundlePush(): Promise<string> {
  const out = (await build({
    configFile: false,
    logLevel: 'warn',
    define: { __NOTIFY_TEXT__: JSON.stringify(noticeText()) },
    build: {
      write: false,
      minify: true,
      emptyOutDir: false,
      lib: { entry: fileURLToPath(new URL('./sw-push.ts', import.meta.url)), formats: ['iife'], name: 'bittenPush' },
    },
  })) as Rolldown.RolldownOutput | Rolldown.RolldownOutput[];
  const first = (Array.isArray(out) ? out[0] : out)?.output[0];
  if (first?.type !== 'chunk') throw new Error('sw-push bundle missing');
  return first.code;
}

/** 빌드 결과에 sw.js를 더한다. 파일 이름·내용이 바뀌면 VERSION이 바뀌어 브라우저가 새 버전으로 알아챈다. */
export function serviceWorker(): Plugin {
  return {
    name: 'bitten-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        const body = `${readFileSync(new URL('./sw.js', import.meta.url), 'utf8')}\n${await bundlePush()}`;
        const files = [
          '/',
          ...Object.keys(bundle)
            .filter((f) => /^assets\/.*\.(js|css)$/.test(f) && !f.startsWith('assets/note-translations-'))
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
