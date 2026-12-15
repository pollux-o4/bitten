import App from '../App.vue';
import WorkflowFolderSheet from '../views/WorkflowFolderSheet.vue';
import WorkflowNewFolder from '../views/WorkflowNewFolder.vue';
import { scenario } from './scenario';

// WF-002 워크플로 목록: 실제 화면(App.vue)을 가짜 host 위에서 상태마다 띄운다.
export default {
  title: 'App/방장/워크플로/목록',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'WF-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const List = { name: '목록 · 템플릿 업데이트 알림', loaders: [scenario('idle', 'workflow')] };
export const Empty = { name: '목록 · 비어 있음', loaders: [scenario('workflows-empty', 'workflow')] };
export const FolderSheet = {
  name: '폴더 관리 시트',
  render: () => ({ components: { WorkflowFolderSheet }, template: '<WorkflowFolderSheet dir="edit" />' }),
};
export const NewFolder = {
  name: '새 폴더 시트 · 긴 이름',
  loaders: [scenario('workflows-long', 'workflow')],
  render: () => ({ components: { App, WorkflowNewFolder }, template: '<App /><WorkflowNewFolder />' }),
};
export const LongNames = { name: '목록 · 긴 이름', loaders: [scenario('workflows-long', 'workflow')] };
