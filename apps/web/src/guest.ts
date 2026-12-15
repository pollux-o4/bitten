// 참가자 입구(ADR-0022): 게스트 노드가 내보내는 묶음은 이 파일에서 닿는 것만 담는다. 방장 화면(App)은 import 금지(depcruise guest-no-owner).
import { createApp } from 'vue';
import { boot } from './lib/boot';
import { guestInstall } from './lib/install/core';
import MemberApp from './views/MemberApp.vue';

boot();
guestInstall.startInstall();
createApp(MemberApp).mount('#app');
