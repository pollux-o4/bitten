// 화면 목록 정본 하나(SSoT): 앱 라우팅·탭·Storybook 시나리오·스토리 계약 검사가 모두 여기서 읽는다.
export const VIEWS = ['home', 'gallery', 'workflow', 'settings', 'models', 'vault'] as const;
export type View = (typeof VIEWS)[number];
