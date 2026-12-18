import { createApp } from 'vue';
import App from './App.vue';
import { boot } from './lib/boot';
import { watchFailures } from './lib/http';
import { startInstall } from './lib/install';
import { reopenAsMember } from './lib/reopen-member';
import { isMemberEntry, markJoined, ownerPairApi, pairCode, WELCOME_HASH } from './lib/share-api';
import { start } from './lib/store/connection';

boot();

// SHARE-016: 이 PC 화면의 QR로 연 폰은 코드를 방장 쿠키로 바꾸고 주소에서 코드를 지운 뒤 방장 화면으로 연다.
const pairing = pairCode(location.hash);
if (pairing) {
  history.replaceState(null, '', location.pathname);
  await ownerPairApi.claim(pairing).catch(() => undefined);
}
startInstall(); // 설치 신호(beforeinstallprompt)는 설정을 열기 전에 온다

// SHARE-001: 초대 링크로 왔거나 이미 들어온 참여자는 제공자 화면 대신 참여자 앱만 연다(같은 주소로 들어온 경우).
if (isMemberEntry()) void import('./views/MemberApp.vue').then((m) => createApp(m.default).mount('#app'));
else {
  // 방장 화면이 참여자에게 열리면 401(세션 없음)·403(참여자 세션)뿐: 연결 끊김으로 보이지 않게 참여자 화면으로 다시 연다(한 번, SHARE-001 4a).
  let reopening = false;
  watchFailures((err) => {
    const to = reopening ? undefined : reopenAsMember(err);
    if (!to) return;
    reopening = true;
    // 기억(localStorage)은 주소(포트)마다 따로라, 세션 쿠키만 있는 참여자는 여기서 기억을 되살린다.
    if (to === 'member') markJoined(true);
    else location.hash = WELCOME_HASH;
    location.reload();
  });
  void start();
  createApp(App).mount('#app');
}
