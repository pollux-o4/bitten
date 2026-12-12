import '@bitten/ui/styles.css';
import { locale } from '@bitten/ui';
import { createApp } from 'vue';
import App from './App.vue';
import { startInstall } from './lib/install';
import { memberEntry } from './lib/share-api';
import { applyTheme, calmSystemSwitch, loadTheme } from './lib/theme';

document.documentElement.lang = locale(); // UI-011: 화면 언어를 읽기 도구·글꼴 선택에 알린다
applyTheme(loadTheme()); // 그리기 전에 적용해 깜빡임을 막는다
calmSystemSwitch();
startInstall(); // 설치 신호(beforeinstallprompt)는 설정을 열기 전에 온다

// SHARE-001: 초대 링크로 왔거나 이미 들어온 참여자는 제공자 화면 대신 참여자 앱만 연다.
const member = memberEntry();
if (member) void import('./views/MemberApp.vue').then((m) => createApp(m.default).mount('#app'));
else createApp(App).mount('#app');
