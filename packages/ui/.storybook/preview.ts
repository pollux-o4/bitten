import { withThemeByDataAttribute } from '@storybook/addon-themes';
import type { Preview } from '@storybook/vue3-vite';
import '../src/tokens/tokens.css';

// 툴바의 테마 전환 = <html data-theme>. 컴포넌트는 토큰만 보므로 같은 스토리가 두 테마에서 그대로 동작한다.
const preview: Preview = {
  parameters: { layout: 'padded', backgrounds: { disable: true } },
  decorators: [
    withThemeByDataAttribute({
      themes: { light: 'light', dark: 'dark' },
      defaultTheme: 'light',
      attributeName: 'data-theme',
      parentSelector: 'html',
    }),
  ],
};
export default preview;
