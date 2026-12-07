// 아래 단계 화면(#models 등)으로 들어가고 나오는 규칙. 탭 전환은 기록을 남기지 않고(App.go), 아래 단계만 기록을 쌓아 '뒤로'가 한 단계 위로 간다.
const MARK = 'bitten-drill';

export function drillInto(view: string) {
  history.pushState({ [MARK]: true }, '', `#${view}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

/** 우리가 쌓은 기록이면 되돌아가고, 바로 열린 주소면 위 화면으로 바꾼다(앱 밖으로 나가지 않는다). */
export function backTo(parent: string) {
  if ((history.state as Record<string, unknown> | null)?.[MARK]) {
    history.back();
    return;
  }
  history.replaceState(null, '', `#${parent}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}
