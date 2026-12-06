import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// Storybook(vue3-vite)이 이 설정으로 .vue를 변환한다.
export default defineConfig({ plugins: [vue()] });
