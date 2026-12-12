import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/vue3-vite';
import { fakeHost } from '../../../apps/web/src/stories/fake-host';

const WEB_PUBLIC = '../../../apps/web/public';

// Components·Foundations는 ui에, App(검수)은 실제 화면이 있는 web에 둔다. App은 가짜 host 위에서 돈다.
const config: StorybookConfig = {
  framework: '@storybook/vue3-vite',
  stories: ['../src/**/*.stories.ts', '../../../apps/web/src/stories/*.stories.ts'],
  addons: ['@storybook/addon-themes'],
  core: { disableTelemetry: true },
  // 화면 스토리가 쓰는 앱 아이콘 등 웹의 정적 파일: 복사는 staticDirs, 빌드 중 `/icons/…` 해석은 publicDir.
  staticDirs: [WEB_PUBLIC],
  viteFinal: (c) => ({
    ...c,
    publicDir: fileURLToPath(new URL(WEB_PUBLIC, import.meta.url)),
    plugins: [...(c.plugins ?? []), fakeHost()],
  }),
};
export default config;
