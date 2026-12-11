import type { StorybookConfig } from '@storybook/vue3-vite';
import { fakeHost } from '../../../apps/web/src/stories/fake-host';

// Components·Foundations는 ui에, App(검수)은 실제 화면이 있는 web에 둔다. App은 가짜 host 위에서 돈다.
const config: StorybookConfig = {
  framework: '@storybook/vue3-vite',
  stories: ['../src/**/*.stories.ts', '../../../apps/web/src/stories/*.stories.ts'],
  addons: ['@storybook/addon-themes'],
  // 화면 스토리가 쓰는 앱 아이콘 등 웹의 정적 파일.
  staticDirs: ['../../../apps/web/public'],
  core: { disableTelemetry: true },
  viteFinal: (c) => ({ ...c, plugins: [...(c.plugins ?? []), fakeHost()] }),
};
export default config;
