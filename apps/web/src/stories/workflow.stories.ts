import App from '../App.vue';
import { scenario } from './scenario';

// WF-002·WF-003 워크플로 탭: 실제 화면(App.vue)을 가짜 host 위에서 상태마다 띄운다.
// 상세는 주소(#workflow/<id>)로 바로 연다. 실제 앱의 새로 고침·폰 뒤로 가기와 같은 길이다.
const ID = 'local:edit/head-swap.json';
const press =
  (label: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    // 상세를 불러온 뒤의 버튼을 누른다(가짜 host 응답을 기다린다).
    for (let i = 0; i < 40; i++) {
      const btn = [...canvasElement.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent?.trim() === label,
      );
      if (btn) return btn.click();
      await new Promise((r) => setTimeout(r, 50));
    }
  };

export default {
  title: 'App/워크플로',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'WF-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const List = { name: '목록 · 템플릿 업데이트 알림', loaders: [scenario('idle', 'workflow')] };
export const Empty = { name: '목록 · 비어 있음', loaders: [scenario('workflows-empty', 'workflow')] };
export const Detail = { name: '상세 · 지도와 실행 값', loaders: [scenario('idle', 'workflow', ID)] };
export const Blocked = { name: '상세 · 엔진에 없는 노드', loaders: [scenario('workflow-blocked', 'workflow', ID)] };
export const Editing = {
  name: '상세 · 배치 편집',
  parameters: { spec: 'WF-003' },
  loaders: [scenario('idle', 'workflow', ID)],
  play: press('배치 편집'),
};
export const DeleteConfirm = {
  name: '상세 · 삭제 확인 시트',
  loaders: [scenario('idle', 'workflow', ID)],
  play: press('삭제'),
};
