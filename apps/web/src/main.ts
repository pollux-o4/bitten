import '@bitten/ui/styles.css';
import { createApp } from 'vue';
import App from './App.vue';
import { applyTheme, loadTheme } from './lib/theme';

applyTheme(loadTheme()); // 그리기 전에 적용해 깜빡임을 막는다

createApp(App).mount('#app');
