// AGENTS.md 의존 방향: web → contracts ← host → domain ← comfy, ui는 web만 쓴다.
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'no-unresolvable',
      comment: '선언하지 않은 패키지 import도 경계 위반으로 본다',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'domain-no-external',
      comment: 'domain은 외부 패키지·다른 워크스페이스를 import하지 않는다',
      severity: 'error',
      from: { path: '^packages/domain/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-peer', 'npm-optional'], pathNot: '^packages/domain/' },
    },
    {
      name: 'domain-isolated',
      severity: 'error',
      from: { path: '^packages/domain/' },
      to: { path: '^(apps|packages/(?!domain/))' },
    },
    {
      name: 'web-only-contracts-ui',
      comment: 'web은 contracts·ui만 의존한다(host·domain·comfy 직접 사용 금지)',
      severity: 'error',
      from: { path: '^apps/web/' },
      to: { path: '^(apps/host|packages/(domain|comfy))/' },
    },
    {
      name: 'guest-no-owner',
      comment:
        'ADR-0022: 참가자 묶음(guest.ts)은 방장 셸(App)과 방장 포트(owner-gen)에 닿지 않는다. 공용 화면은 GenPort로만 역할 데이터를 받는다. SHARE-012: 초대·기기 공유(SharePanel·ShareSettings·ShareReach·share-invite)는 자기 host로 들어온 방장 화면에만',
      severity: 'error',
      from: { path: '^apps/web/src/guest\\.ts$' },
      to: {
        path: '^apps/web/src/(App\\.vue|lib/owner-gen\\.ts|lib/api\\.ts|lib/store(\\.ts|/)|lib/share-invite\\.ts|views/(SharePanel|ShareReach|settings/ShareSettings)\\.vue)',
        reachable: true,
      },
    },
    {
      name: 'contracts-leaf',
      severity: 'error',
      from: { path: '^packages/contracts/' },
      to: { path: '^(apps|packages/(?!contracts/))' },
    },
    {
      name: 'comfy-only-domain',
      severity: 'error',
      from: { path: '^packages/comfy/' },
      to: { path: '^(apps|packages/(contracts|ui))/' },
    },
    {
      name: 'ui-no-app-logic',
      comment: '.storybook 설정은 조립 지점이라 web의 App 스토리·가짜 host를 불러올 수 있다',
      severity: 'error',
      from: { path: '^packages/ui/', pathNot: '^packages/ui/\\.storybook/' },
      to: { path: '^(apps|packages/(?!ui/))' },
    },
    {
      name: 'ui-layer-control',
      comment: 'DESIGN.md §2: Control은 다른 레이어를 품지 않는다',
      severity: 'error',
      from: { path: '^packages/ui/src/control/' },
      to: { path: '^packages/ui/src/(structure|surface)/' },
    },
    {
      name: 'ui-neutral-no-layer',
      comment: 'DESIGN.md §2: 레이어 밖 공용 동작(measure·motion)은 어느 레이어도 품지 않는다',
      severity: 'error',
      from: { path: '^packages/ui/src/(measure|motion)/' },
      to: { path: '^packages/ui/src/(structure|control|surface)/' },
    },
    {
      name: 'ui-glass-surface-only',
      comment: 'DESIGN.md §6: 유리 스타일은 surface에서만',
      severity: 'error',
      from: { path: '^packages/ui/src/(?!surface/)', pathNot: '\\.stories\\.ts$|^packages/ui/src/index\\.ts$' },
      to: { path: '^packages/ui/src/surface/glass\\.css$' },
    },
    {
      name: 'ui-neu-control-only',
      comment: 'DESIGN.md §2: 뉴모피즘 표면은 control에서만',
      severity: 'error',
      from: { path: '^packages/ui/src/(?!control/)' },
      to: { path: '^packages/ui/src/control/neu\\.css$' },
    },
    { name: 'vendor-untouched', severity: 'error', from: { path: '^vendor/' }, to: { path: '^(apps|packages)/' } },
    {
      name: 'host-asset-table-encapsulated',
      comment: 'apps/host/src에서 asset-table.ts를 import할 수 있는 파일은 store.ts·assets.ts·테스트뿐',
      severity: 'error',
      from: {
        path: '^apps/host/src/',
        pathNot: '^apps/host/src/(store|assets)\\.ts$|\\.test\\.ts$',
      },
      to: { path: '^apps/host/src/asset-table\\.ts$' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(node_modules|storybook-static|dist)' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      extensions: ['.ts', '.vue', '.js'],
    },
  },
};
