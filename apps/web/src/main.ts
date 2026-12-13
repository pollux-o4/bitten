import { createApp } from 'vue';
import App from './App.vue';
import { boot } from './lib/boot';
import { startInstall } from './lib/install';
import { isMemberEntry } from './lib/share-api';

boot();
startInstall(); // 설치 신호(beforeinstallprompt)는 설정을 열기 전에 온다

// SHARE-001: 초대 링크로 왔거나 이미 들어온 참여자는 제공자 화면 대신 참여자 앱만 연다(같은 주소로 들어온 경우).
if (isMemberEntry()) void import('./views/MemberApp.vue').then((m) => createApp(m.default).mount('#app'));
else createApp(App).mount('#app');
