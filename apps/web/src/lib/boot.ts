// 두 입구(방장 main.ts · 참가자 guest.ts)가 그리기 전에 같이 하는 준비. 순서가 깜빡임을 정한다.
import '@bitten/ui/styles.css';
import { locale } from '@bitten/ui';
import { applyTheme, calmSystemSwitch, loadTheme } from './theme';

export function boot(): void {
  document.documentElement.lang = locale(); // UI-011: 화면 언어를 읽기 도구·글꼴 선택에 알린다
  applyTheme(loadTheme()); // 그리기 전에 적용해 깜빡임을 막는다
  calmSystemSwitch();
}
