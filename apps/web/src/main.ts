import '@bitten/ui/styles.css';
import { createApp } from 'vue';
import App from './App.vue';
import { startInstall } from './lib/install';
import { applyTheme, calmSystemSwitch, loadTheme } from './lib/theme';

applyTheme(loadTheme()); // 그리기 전에 적용해 깜빡임을 막는다
calmSystemSwitch();
startInstall(); // 설치 신호(beforeinstallprompt)는 설정을 열기 전에 온다

createApp(App).mount('#app');
