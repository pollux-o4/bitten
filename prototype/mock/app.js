// bitten 인터랙티브 목업 (Apple HIG 패턴). 추론·네트워크는 모두 흉내만 낸다.
'use strict';

/* ───────── 데이터 ───────── */
const WORKFLOWS = [
  { id: 'portrait', name: '인물 v3', desc: 'FLUX · 사실적 인물과 장면', model: 'flux1-dev', mode: 'image',
    nodes: [['Load Checkpoint', 'flux1-dev.safetensors', '#335533', 'model'], ['CLIP Text Encode', '{prompt}', '#553333', 'prompt'], ['Empty Latent Image', '{size}', '#444', 'ratio'], ['KSampler', 'steps {steps} · cfg {cfg}', '#333355', 'steps'], ['Save Image', 'bitten/gallery', '#444', null]] },
  { id: 'sdxl-fast', name: 'SDXL 빠른 초안', desc: 'SDXL Turbo · 몇 초 안에 미리보기', model: 'sdxl-base', mode: 'image',
    nodes: [['Load Checkpoint', 'sdxl_turbo.safetensors', '#335533', 'model'], ['CLIP Text Encode', '{prompt}', '#553333', 'prompt'], ['Empty Latent Image', '{size}', '#444', 'ratio'], ['KSampler', 'steps {steps} · cfg {cfg}', '#333355', 'steps'], ['Save Image', 'bitten/gallery', '#444', null]] },
  { id: 'wan-i2v', name: '이미지 → 영상', desc: 'Wan 2.1 · 짧은 클립', model: 'wan2.1-i2v', mode: 'video',
    nodes: [['Load Diffusion Model', 'wan2.1_i2v_480p.safetensors', '#335533', 'model'], ['CLIP Text Encode', '{prompt}', '#553333', 'prompt'], ['WanImageToVideo', '{size} · 81 frames', '#444', 'ratio'], ['KSampler', 'steps {steps} · cfg {cfg}', '#333355', 'steps'], ['Save Video', 'bitten/gallery', '#444', null]] },
  { id: 'inpaint', name: '부분 다시 그리기', model: 'flux1-dev', mode: 'image', hidden: true, nodes: [] },
  { id: 'upscale', name: '2배 확대', model: '4x-ultrasharp', mode: 'image', hidden: true, nodes: [] },
];
const MODELS = [
  { id: 'flux1-dev', name: 'FLUX.1 dev', kind: '체크포인트', size: 23.8, state: 'installed', color: '#ff6a3d' },
  { id: 'sdxl-base', name: 'SDXL Turbo', kind: '체크포인트', size: 6.9, state: 'installed', color: '#0a84ff' },
  { id: 'wan2.1-i2v', name: 'Wan 2.1 I2V 480p', kind: '영상 모델', size: 16.4, state: 'missing', color: '#bf5af2', need: '이미지 → 영상' },
  { id: 'sam2', name: 'SAM 2', kind: '자동 선택', size: 0.9, state: 'installed', color: '#30d158' },
  { id: '4x-ultrasharp', name: '4x-UltraSharp', kind: '확대', size: 0.07, state: 'installed', color: '#ffd60a' },
];
const RATIOS = { '1:1': [1024, 1024], '4:5': [896, 1120], '3:4': [864, 1152], '16:9': [1344, 768], '9:16': [768, 1344] };
const SUGGEST = ['비 내린 네온 골목, 우산 든 사람', '창가 빛을 받은 세라믹 머그', '수채화로 그린 우주비행사 고양이'];
const DAY = 864e5;

function seedItems() {
  const now = Date.now();
  const P = [
    ['사막의 오후, 필름 질감, 긴 그림자', 0], ['비 내린 네온 골목, 우산 든 사람', 0], ['안개 낀 침엽수림, 새벽빛', 0], ['유리 조각 같은 꽃, 매크로', 0], ['비 내린 네온 골목 · 빨간 우산', 0, 1],
    ['수채화로 그린 우주비행사 고양이', 1], ['우주비행사 고양이, 금색 헬멧', 1], ['파도 위 등대', 1, 0, 'video'], ['세라믹 머그 제품 컷', 1], ['세라믹 머그 · 배경 변형', 1],
    ['구름 위 도시, 유화', 3], ['심해 해파리 군무', 3, 0, 'video'], ['오래된 서재, 먼지 낀 빛줄기', 3], ['금속 질감 추상 조형', 3],
  ];
  return P.map(([prompt, d, child, mode], i) => ({
    id: 'g' + (100 + i), seed: 1000 + i * 7919, prompt, mode: mode || 'image', wf: mode ? 'wan-i2v' : 'portrait',
    model: mode ? 'wan2.1-i2v' : 'flux1-dev', ratio: '4:5', steps: 28, cfg: 3.5, t: now - d * DAY - i * 9e5,
    fav: i === 0 || i === 6, parent: child ? 'g101' : null, kind: child ? 'inpaint' : 'gen',
  }));
}

/* ───────── 상태 ───────── */
const LS = 'bitten-mock-v2';
const saved = (() => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } })();
const S = {
  view: 'create', engine: 'ready', online: true, failNext: false, demo: /[?&]demo/.test(location.search),
  items: saved.items || seedItems(),
  models: saved.models || MODELS.map(m => ({ ...m })),
  jobs: [], filter: 'all', viewer: null, chromeless: false, info: false, editor: null, overlay: null, menu: null,
  wfSel: 'portrait', wfOpen: false,
  draft: Object.assign({ prompt: '', wf: 'portrait', ratio: '4:5', steps: 28, cfg: 3.5, seed: '', batch: 2, secs: 4 }, saved.draft),
  lastBatch: [], lastError: null,
};
const persist = () => localStorage.setItem(LS, JSON.stringify({ items: S.items, models: S.models, draft: S.draft }));
let uid = Date.now() % 100000;
const nid = p => p + (uid++);
const narrow = () => matchMedia('(max-width:820px)').matches;

/* ───────── 유틸 ───────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function artBg(seed) {
  const r = rng(seed), h = Math.floor(r() * 360), h2 = (h + 40 + r() * 120) % 360, h3 = (h + 180 + r() * 60) % 360;
  const x = Math.floor(r() * 80 + 10), y = Math.floor(r() * 80 + 10), t = Math.floor(r() * 3);
  const a = `hsl(${h} 85% 72%)`, b = `hsl(${h2} 55% 42%)`, c = `hsl(${h3} 45% 9%)`;
  return [`radial-gradient(circle at ${x}% ${y}%, ${a}, ${b} 45%, ${c})`, `linear-gradient(${Math.floor(r() * 360)}deg, ${a}, ${b} 55%, ${c})`, `conic-gradient(from ${Math.floor(r() * 360)}deg at ${x}% ${y}%, ${a}, ${b}, ${c}, ${a})`][t];
}
const wf = id => WORKFLOWS.find(w => w.id === id);
const model = id => S.models.find(m => m.id === id);
const item = id => S.items.find(i => i.id === id);
function dayLabel(t) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  if (t >= d0) return '오늘'; if (t >= d0 - DAY) return '어제';
  return new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
}
const clock = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
const ring = (p, size = 18) => { const r = 7.5, c = 2 * Math.PI * r; return `<svg class="ring" viewBox="0 0 18 18" style="width:${size}px;height:${size}px"><circle class="bg" cx="9" cy="9" r="${r}"/><circle class="fg" cx="9" cy="9" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/></svg>`; };

// SF Symbols 비슷한 선 아이콘
const sv = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  create: sv('<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>'),
  gallery: sv('<rect x="3" y="5" width="15" height="14" rx="2.5"/><path d="M21 8v10a3 3 0 0 1-3 3H7"/><circle cx="8.5" cy="10" r="1.5"/><path d="M3 16l4-4 4 4 3-3 4 4"/>'),
  workflow: sv('<rect x="2.5" y="4" width="7" height="6" rx="1.5"/><rect x="14.5" y="14" width="7" height="6" rx="1.5"/><rect x="14.5" y="4" width="7" height="6" rx="1.5"/><path d="M9.5 7h5M9.5 7c3 0 2 10 5 10"/>'),
  models: sv('<path d="M12 2.5l8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z"/><path d="M3.5 7.3L12 12l8.5-4.7M12 12v9.5"/>'),
  heart: sv('<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>'),
  heartF: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/></svg>',
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>'),
  redo: sv('<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>'),
  more: sv('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.6"/>'),
  trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  back: sv('<path d="M15 5l-7 7 7 7"/>'),
  up: sv('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  sliders: sv('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  expand: sv('<path d="M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7"/>'),
  film: sv('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5l4.5 2.5-4.5 2.5z"/>'),
  flow: sv('<rect x="2.5" y="4" width="7" height="6" rx="1.5"/><rect x="14.5" y="14" width="7" height="6" rx="1.5"/><path d="M9.5 7c4 0 1 10 5 10"/>'),
  brush: sv('<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 1-1 2-2 2 2 2 7 2 9-1 1-2 0-4-2-6z"/>'),
  erase: sv('<path d="M8 20h12M5 15l9-9 5 5-9 9H8z"/>'),
  wand: sv('<path d="M4 20L16 8M14 3v3M20 9h-3M18.5 4.5l-2 2"/>'),
  clear: sv('<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>'),
  warn: sv('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>'),
  wifi: sv('<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01"/>'),
  cpu: sv('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>'),
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  dice: sv('<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01" stroke-width="2.6"/>'),
  plus: sv('<path d="M12 5v14M5 12h14"/>'),
};

/* ───────── 가짜 엔진·대기열 ───────── */
const activeJobs = () => S.jobs.filter(j => j.status === 'queued' || j.status === 'running');
function enqueue(job) { S.jobs.unshift(Object.assign({ id: nid('j'), status: 'queued', progress: 0 }, job)); render(); }
function startGenerate() {
  const d = S.draft, w = wf(d.wf), m = model(w.model);
  if (!d.prompt.trim() || S.engine !== 'ready' || m.state !== 'installed') return;
  S.lastError = null; S.lastBatch = [];
  enqueue({ kind: 'gen', label: d.prompt, wf: d.wf, mode: w.mode, params: { ...d, seed: d.seed === '' ? Math.floor(Math.random() * 1e6) : +d.seed }, steps: w.id === 'sdxl-fast' ? 6 : +d.steps });
}
const KIND = { upscale: '2배 확대', video: '영상으로 만들기', inpaint: '부분 다시 그리기' };
function runJob(src, kind) {
  if (kind === 'video' && model('wan2.1-i2v').state !== 'installed') {
    S.viewer = null; S.menu = null; go('models'); toast('영상으로 만들려면 Wan 2.1 모델이 필요해요'); return;
  }
  enqueue({ kind, label: `${KIND[kind]} · ${src.prompt}`, parent: src.id, mode: kind === 'video' ? 'video' : 'image', params: { ...src, seed: src.seed + 17 }, steps: kind === 'upscale' ? 12 : 20 });
  toast(`${KIND[kind]}을 시작했어요`);
}
function finishJob(j) {
  j.status = 'done';
  const p = j.params, n = j.kind === 'gen' ? +p.batch : 1, made = [];
  const wid = j.kind === 'gen' ? j.wf : j.kind === 'video' ? 'wan-i2v' : j.kind;
  for (let k = 0; k < n; k++) {
    const it = { id: nid('g'), seed: p.seed + k * 101, mode: j.mode, wf: wid, model: wf(wid).model, ratio: p.ratio || '4:5', steps: j.steps, cfg: p.cfg ?? 3.5, t: Date.now(), fav: false, parent: j.parent || null, kind: j.kind,
      prompt: j.kind === 'inpaint' ? `${p.prompt.split(' · ')[0]} · ${j.instruction}` : j.kind === 'upscale' ? `${p.prompt} · 2배` : p.prompt };
    S.items.unshift(it); made.push(it.id);
  }
  j.result = made;
  if (j.kind === 'gen') S.lastBatch = made;
  persist();
  if (S.view !== 'create' || j.kind !== 'gen') toast(n > 1 ? `${n}개 항목을 갤러리에 저장했어요` : '갤러리에 저장했어요', { label: '보기', fn: () => openViewer(made[0]) });
}
setInterval(() => {
  if (S.engine !== 'ready') return;
  let run = S.jobs.find(j => j.status === 'running');
  if (!run) { run = [...S.jobs].reverse().find(j => j.status === 'queued'); if (run) { run.status = 'running'; render(); } }
  if (!run) return;
  run.progress = Math.min(1, run.progress + 1 / (run.steps * 2.2));
  if (S.failNext && run.progress > 0.42) {
    S.failNext = false; run.status = 'error';
    const sz = RATIOS[run.params.ratio || '4:5'];
    run.err = { title: '그래픽 메모리가 부족해요', detail: `${sz[0]}×${sz[1]} 크기로 ${run.params.batch || 1}장을 한 번에 만들기엔 VRAM 24GB가 모자랐어요.` };
    if (run.kind === 'gen') S.lastError = run;
    render(); return;
  }
  if (run.progress >= 1) { finishJob(run); render(); return; }
  tick(run);
}, 120);
function tick(j) {
  const pct = Math.round(j.progress * 100), step = Math.max(1, Math.round(j.progress * j.steps));
  const eta = Math.max(1, Math.round((1 - j.progress) * j.steps * 0.26));
  $$(`[data-prog="${j.id}"]`).forEach(el => { el.style.width = pct + '%'; });
  $$(`[data-progtxt="${j.id}"]`).forEach(el => { el.textContent = `${step}/${j.steps}단계 · ${eta}초 남음`; });
  $$(`[data-blur="${j.id}"]`).forEach(el => { el.style.filter = `blur(${Math.round((1 - j.progress) * 28)}px) saturate(${0.4 + j.progress * 0.6})`; });
  const c = 2 * Math.PI * 7.5;
  $$('.activity .fg').forEach(el => { el.style.strokeDashoffset = c * (1 - j.progress); });
  $$('[data-acttxt]').forEach(el => { el.textContent = activityText(); });
}
function activityText() {
  const run = S.jobs.find(j => j.status === 'running'), q = activeJobs().length;
  if (S.engine === 'off') return '엔진 꺼짐'; if (S.engine === 'starting') return '엔진 시작 중';
  if (run) return `만드는 중 ${Math.round(run.progress * run.steps)}/${run.steps}${q > 1 ? ` · 대기 ${q - 1}` : ''}`;
  return '준비됨';
}

/* ───────── 동작 ───────── */
function go(v) { S.view = v; S.overlay = null; S.menu = null; if (location.hash !== '#' + v) history.replaceState(null, '', location.pathname + location.search + '#' + v); render(); }
function openViewer(id) { S.viewer = id; S.info = false; S.chromeless = false; S.overlay = null; S.menu = null; render(); }
const visibleItems = () => S.items.filter(i => S.filter === 'all' || (S.filter === 'fav' ? i.fav : S.filter === 'edit' ? !!i.parent : i.mode === S.filter));
function step(n) { const l = visibleItems(), i = l.findIndex(x => x.id === S.viewer), nx = l[i + n]; if (nx) { S.viewer = nx.id; render(); } }
function remix(it) {
  Object.assign(S.draft, { prompt: it.prompt.split(' · ')[0], wf: wf(it.wf).hidden ? 'portrait' : it.wf, ratio: it.ratio, steps: it.steps, cfg: it.cfg, seed: String(it.seed) });
  S.viewer = null; S.lastBatch = []; persist(); go('create');
  toast('같은 설정을 불러왔어요');
  setTimeout(() => $('#prompt')?.focus(), 60);
}
let trash = null;
function del(it) {
  const l = visibleItems(), li = l.indexOf(it), idx = S.items.indexOf(it);
  S.items.splice(idx, 1); trash = { it, idx };
  const rest = visibleItems(); S.viewer = rest.length ? (rest[Math.min(li, rest.length - 1)]).id : null;
  persist(); render();
  toast('삭제했어요', { label: '실행 취소', fn: () => { if (!trash) return; S.items.splice(trash.idx, 0, trash.it); trash = null; persist(); render(); } });
}
function setEngine(state) {
  S.engine = state; S.overlay = null; render();
  if (state === 'starting') setTimeout(() => { S.engine = 'ready'; render(); }, 2400);
}
function installModel(id) {
  const m = model(id); if (m.state !== 'missing') return;
  m.state = 'downloading'; m.progress = 0; render();
  m.timer = setInterval(() => {
    m.progress = Math.min(1, m.progress + 0.02 + Math.random() * 0.02);
    const c = 2 * Math.PI * 7.5;
    $$(`[data-mring="${id}"] .fg`).forEach(el => el.style.strokeDashoffset = c * (1 - m.progress));
    $$(`[data-msub="${id}"]`).forEach(el => el.textContent = `${(m.size * m.progress).toFixed(1)}GB / ${m.size}GB 받는 중`);
    if (m.progress >= 1) { clearInterval(m.timer); m.state = 'installed'; persist(); render(); toast(`${m.name}을 설치했어요`); }
  }, 150);
}
function stopInstall(id) { const m = model(id); clearInterval(m.timer); m.state = 'missing'; render(); }

/* ───────── 알림 ───────── */
function toast(text, action) {
  const box = $('#toasts'), el = document.createElement('div');
  el.className = 'toast mat'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button>${esc(action.label)}</button>` : '');
  if (action) el.querySelector('button').onclick = () => { el.remove(); action.fn(); };
  box.append(el); while (box.children.length > 2) box.firstChild.remove();
  setTimeout(() => el.remove(), 4000);
}

/* ───────── 셸 ───────── */
const NAV = [['create', '만들기'], ['gallery', '갤러리'], ['workflow', '워크플로'], ['models', '모델']];
function sidebar() {
  const cnt = { gallery: S.items.length, models: S.models.filter(m => m.state !== 'installed').length || '' };
  const it = ([v, l]) => `<button class="sitem" data-go="${v}" ${S.view === v ? 'aria-current="page"' : ''}>${I[v]}<span>${l}</span><span class="cnt">${cnt[v] || ''}</span></button>`;
  return `<aside class="sidebar" aria-label="사이드바"><h6>bitten</h6>${NAV.slice(0, 2).map(it).join('')}<h6>라이브러리</h6>${NAV.slice(2).map(it).join('')}</aside>`;
}
const tabbar = () => `<nav class="tabbar mat" aria-label="탭">${NAV.map(([v, l]) => `<button class="tab" data-go="${v}" ${S.view === v ? 'aria-current="page"' : ''}>${I[v]}<span>${l}</span></button>`).join('')}</nav>`;
function activityBtn() {
  const run = S.jobs.find(j => j.status === 'running');
  const ind = run ? ring(run.progress) : `<span class="eng">${I.cpu}<span class="dot ${S.engine === 'starting' ? 'warn' : S.engine === 'off' ? 'err' : ''}"></span></span>`;
  return `<button class="activity" data-act="activity" aria-label="활동: ${activityText()}" aria-haspopup="dialog">${ind}<span class="txt" data-acttxt>${activityText()}</span></button>`;
}
function nav(title, trail = '', { lead = '', inline = false } = {}) {
  return `<header class="nav ${inline ? 'inline' : ''}">${lead}<h1>${title}</h1><div class="trail">${trail}${activityBtn()}</div></header>`;
}
function banners() {
  let h = '';
  if (!S.online) h += `<div class="banner" role="status">${I.wifi}<span class="sp">PC와 연결이 끊겼어요. 작업은 PC에서 계속돼요.</span><button data-act="reconnect">다시 연결</button></div>`;
  if (S.engine === 'off') h += `<div class="banner err" role="alert">${I.warn}<span class="sp">생성 엔진이 꺼져 있어요.</span><button data-act="engine-start">켜기</button></div>`;
  return h;
}

/* ───────── 만들기 (Image Playground + 메시지 입력창) ───────── */
function viewCreate() {
  const d = S.draft, w = wf(d.wf), m = model(w.model);
  const running = S.jobs.find(j => j.kind === 'gen' && (j.status === 'running' || j.status === 'queued'));
  const ar = RATIOS[d.ratio] || RATIOS['4:5'];
  let stage;
  if (S.lastError) {
    const j = S.lastError;
    stage = `<div class="alert" role="alert">${I.warn.replace('<svg', '<svg class="sym"')}<h3>${esc(j.err.title)}</h3><p>${esc(j.err.detail)}</p>
      <div class="btns"><button class="btn pro" data-act="retry-lower">1장, 1024×1024로 다시 만들기</button><button class="btn plain" data-act="retry-same">같은 설정으로 다시</button><button class="btn plain" data-act="dismiss-err" style="color:var(--label2)">닫기</button></div></div>`;
  } else if (running) {
    stage = `<div class="frame" style="--ar:${ar[0]}/${ar[1]}"><div class="art" data-blur="${running.id}" style="background:${artBg(running.params.seed)};filter:blur(28px) saturate(.4)"></div>
      <div class="hud mat"><div class="bar"><span data-prog="${running.id}" style="width:${Math.round(running.progress * 100)}%"></span></div><span class="t" data-progtxt="${running.id}">${running.status === 'queued' ? '대기 중' : '준비 중'}</span><button data-act="cancel" data-id="${running.id}" aria-label="취소" class="xbtn">✕</button></div></div>`;
  } else if (S.lastBatch.length) {
    const b = S.lastBatch.map(item).filter(Boolean);
    stage = `<div><div class="results" style="grid-template-columns:repeat(${Math.min(b.length, 2)},minmax(0,${b.length > 1 ? '300px' : '420px'}))">${b.map(it => `<button data-open="${it.id}" aria-label="${esc(it.prompt)} 열기"><div class="art" style="position:absolute;inset:0;background:${artBg(it.seed)}"></div></button>`).join('')}</div>
      <div class="after"><button class="btn plain sm" data-act="again">한 번 더 만들기</button><button class="btn plain sm" data-go="gallery">갤러리에서 보기</button></div></div>`;
  } else {
    stage = `<div class="empty">${I.create.replace('<svg', '<svg class="sym"')}<h2>무엇을 만들까요?</h2><p>설명을 한 줄 적으면 ${esc(w.name)} 워크플로로 만들어요.</p>
      <div class="suggest">${SUGGEST.map(s => `<button data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>`;
  }
  const need = m.state !== 'installed' ? `<div class="need"><div class="micon" style="background:${m.color}">${I.models}</div><div class="lbl">${esc(m.name)}이 필요해요<span class="sub" data-msub="${m.id}">${m.state === 'downloading' ? '받는 중' : `${m.size}GB · 받는 동안 다른 작업을 할 수 있어요`}</span></div>${dlControl(m)}</div>` : '';
  const ready = S.engine === 'ready' && m.state === 'installed';
  const summary = `${w.name} · ${d.ratio} · ${w.mode === 'image' ? d.batch + '장' : d.secs + '초'}`;
  return `${nav('만들기')}${banners()}<div class="create"><div class="canvasarea">
      <div class="stage">${stage}</div>
      <div class="composer-wrap">${need}
        <button class="optbtn" data-act="options">${I.sliders}<span>${esc(summary)}</span></button>
        <div class="composer"><label class="sr" for="prompt">설명</label>
          <textarea id="prompt" rows="1" placeholder="만들고 싶은 장면을 설명하세요">${esc(d.prompt)}</textarea>
          <button class="send" data-act="generate" aria-label="만들기 (⌘↩)" ${ready && d.prompt.trim() ? '' : 'disabled'}>${I.up}</button></div>
      </div></div>
    <aside class="inspector" aria-label="옵션">${optionsForm()}</aside></div>`;
}
function optionsForm() {
  const d = S.draft, w = wf(d.wf), adv = d.seed !== '' || +d.steps !== 28 || +d.cfg !== 3.5;
  const count = w.mode === 'image'
    ? `<div class="row"><span class="lbl">장수</span><span class="val">${d.batch}</span><div class="stepper"><button data-batch="-1" aria-label="줄이기" ${d.batch <= 1 ? 'disabled' : ''}>−</button><button data-batch="1" aria-label="늘리기" ${d.batch >= 4 ? 'disabled' : ''}>+</button></div></div>`
    : `<div class="row col"><span>길이</span><div class="seg" role="group" aria-label="길이">${[2, 4, 6].map(n => `<button data-secs="${n}" aria-pressed="${+d.secs === n}">${n}초</button>`).join('')}</div></div>`;
  return `<div class="form">
    <div class="sec-h">워크플로</div><div class="sec"><div class="group">
      <label class="row"><span class="lbl">사용할 워크플로</span><select class="pick" data-draft="wf">${WORKFLOWS.filter(x => !x.hidden).map(x => `<option value="${x.id}" ${x.id === d.wf ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><span class="chev">›</span></label>
    </div></div><div class="sec-f">${esc(w.desc)}. <button data-act="show-wf">노드 그래프 보기</button></div>
    <div class="sec-h">형식</div><div class="sec"><div class="group">
      <div class="row col"><span>비율</span><div class="seg" role="group" aria-label="비율">${Object.keys(RATIOS).map(r => `<button data-ratio="${r}" aria-pressed="${r === d.ratio}">${r}</button>`).join('')}</div></div>
      ${count}
    </div></div>
    <div class="sec-h">세부 조정</div><div class="sec"><details class="group" ${adv ? 'open' : ''}><summary class="row"><span class="lbl">고급</span><span class="disc">›</span></summary>
      <div class="row col"><div class="top"><span>단계 수</span><span class="val" id="steps-v">${d.steps}</span></div><input type="range" min="4" max="60" value="${d.steps}" data-draft="steps" aria-label="단계 수"></div>
      <div class="row col"><div class="top"><span>프롬프트 충실도</span><span class="val" id="cfg-v">${d.cfg}</span></div><input type="range" min="1" max="10" step="0.5" value="${d.cfg}" data-draft="cfg" aria-label="프롬프트 충실도"></div>
      <div class="row"><span class="lbl">시드</span><input class="field mono" style="text-align:right;width:120px;color:var(--label2)" inputmode="numeric" placeholder="무작위" value="${esc(d.seed)}" data-draft="seed" aria-label="시드"><button class="tbtn" data-act="dice" aria-label="무작위 시드">${I.dice}</button></div>
    </details></div><div class="sec-f">같은 시드와 설정이면 같은 결과가 나와요.</div>
  </div>`;
}
function dlControl(m) {
  if (m.state === 'installed') return '<span class="l2" style="font-size:15px">설치됨</span>';
  if (m.state === 'downloading') return `<button class="dl" data-stop="${m.id}" aria-label="받기 중지" data-mring="${m.id}">${ring(m.progress || 0, 30)}<i></i></button>`;
  return `<button class="capsule" data-install="${m.id}">받기</button>`;
}

/* ───────── 갤러리 (사진 앱) ───────── */
function viewGallery() {
  const list = visibleItems();
  const F = [['all', '전체'], ['image', '이미지'], ['video', '영상'], ['fav', '즐겨찾기'], ['edit', '편집본']];
  let body;
  if (!S.items.length) body = `<div class="gempty"><div class="empty">${I.gallery.replace('<svg', '<svg class="sym"')}<h2>아직 비어 있어요</h2><p>만든 이미지와 영상이 날짜별로 여기에 모여요.</p><div class="suggest"><button data-go="create">처음 만들기</button></div></div></div>`;
  else if (!list.length) body = `<div class="gempty"><div class="empty"><h2>항목 없음</h2><p>이 필터에 맞는 항목이 없어요.</p><div class="suggest"><button data-filter="all">전체 보기</button></div></div></div>`;
  else {
    const groups = [];
    list.forEach(it => { const k = dayLabel(it.t); let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, items: [] }); g.items.push(it); });
    body = groups.map(g => `<section><div class="day"><h2>${g.k}</h2><span>${g.items.length}개</span></div>
      <div class="grid">${g.items.map(it => `<button class="tile art ${it.mode === 'video' ? 'video' : ''}" data-open="${it.id}" style="background:${artBg(it.seed)}" aria-label="${esc(it.prompt)}${it.fav ? ', 즐겨찾기' : ''}">
        ${it.mode === 'video' ? '<span class="ov r">0:04</span>' : ''}${it.fav ? `<span class="ov l">${I.heartF}</span>` : ''}</button>`).join('')}</div></section>`).join('');
  }
  return `${nav('갤러리')}${banners()}<div class="scroll"><div class="ghead"><div class="seg" role="group" aria-label="필터" style="max-width:520px">${F.map(([k, l]) => `<button data-filter="${k}" aria-pressed="${S.filter === k}">${l}</button>`).join('')}</div></div>${body}<div style="height:24px"></div></div>`;
}

/* ───────── 뷰어 (사진 앱) ───────── */
function viewer() {
  const it = item(S.viewer); if (!it) { S.viewer = null; return ''; }
  const list = visibleItems(), i = list.indexOf(it);
  return `<div data-k="viewer" class="viewer ${S.chromeless ? 'chromeless' : ''}" role="dialog" aria-modal="true" aria-label="항목 보기">
    <div class="stagev" data-act="toggle-chrome">
      <div class="photo art ${it.mode === 'video' ? 'video' : ''}" id="photo" style="background:${artBg(it.seed)}" role="img" aria-label="${esc(it.prompt)}"></div>
      <div class="vbar top"><button class="tbtn" data-act="close-viewer">${I.back}<span>갤러리</span></button>
        <div class="mid"><b>${dayLabel(it.t)}</b><span>${clock(it.t)}${list.length ? ` · ${i + 1}/${list.length}` : ''}</span></div>
        ${it.mode === 'image' ? '<button class="tbtn" data-act="edit">편집</button>' : '<span style="min-width:64px"></span>'}</div>
      <div class="vbar bot">
        <button class="tbtn" data-act="fav" aria-pressed="${it.fav}" aria-label="즐겨찾기">${it.fav ? I.heartF : I.heart}</button>
        <button class="tbtn" data-act="info" aria-pressed="${S.info}" aria-label="정보">${I.info}</button>
        <button class="tbtn" data-act="remix" aria-label="같은 설정으로 다시 만들기">${I.redo}</button>
        <button class="tbtn" data-act="more" aria-label="더 보기" aria-haspopup="menu">${I.more}</button>
        <button class="tbtn" data-act="delete" aria-label="삭제">${I.trash}</button>
      </div>
    </div>
    ${S.info && !narrow() ? `<aside data-k="info" class="vside" aria-label="정보">${infoBody(it)}</aside>` : ''}
  </div>
  ${S.info && narrow() ? `<div data-k="info-s" class="scrim" data-act="info"></div><div data-k="info" class="sheet vsheet" role="dialog" aria-label="정보"><div class="grab"></div><div class="shead"><span style="min-width:64px"></span><h2>정보</h2><button class="tbtn bold" data-act="info">완료</button></div>${infoBody(it)}</div>` : ''}`;
}
function infoBody(it) {
  const chain = []; let p = it; while (p) { chain.unshift(p); p = p.parent ? item(p.parent) : null; }
  const lineage = [...chain, ...S.items.filter(x => x.parent === it.id)];
  const sz = RATIOS[it.ratio] || [];
  return `<p class="prompt-t">${esc(it.prompt)}</p>
    <div class="sec-h">생성 정보</div><div class="sec"><div class="group">
      <div class="row"><span class="lbl">워크플로</span><span class="val">${esc(wf(it.wf).name)}</span></div>
      <div class="row"><span class="lbl">모델</span><span class="val">${esc(model(it.model)?.name || it.model)}</span></div>
      <div class="row"><span class="lbl">크기</span><span class="val">${it.kind === 'upscale' ? sz.map(n => n * 2).join('×') : sz.join('×')}</span></div>
      <div class="row"><span class="lbl">단계 · 충실도</span><span class="val">${it.steps} · ${it.cfg}</span></div>
      <div class="row"><span class="lbl">시드</span><span class="val mono">${it.seed}</span></div>
      <button class="row btnrow" data-act="open-wf">워크플로에서 열기</button>
    </div></div>
    ${lineage.length > 1 ? `<div class="sec-h">버전</div><div class="sec"><div class="group"><div class="lineage">${lineage.map(x => `<button data-open="${x.id}" aria-current="${x.id === it.id}" style="background:${artBg(x.seed)}" aria-label="${esc(x.prompt)}"></button>`).join('')}</div></div></div><div class="sec-f">편집해도 원본은 그대로 남아요.</div>` : ''}`;
}
function menu() {
  if (!S.menu) return '';
  const it = item(S.viewer), { x, y } = S.menu;
  const left = Math.min(Math.max(8, x - 125), innerWidth - 258), top = Math.max(8, y - (it.mode === 'image' ? 150 : 104));
  return `<div class="scrim clear" data-act="close-menu" style="z-index:61"></div><div data-k="menu" class="menu mat" role="menu" style="left:${left}px;top:${top}px">
    <button role="menuitem" data-act="upscale">2배 확대${I.expand}</button>
    ${it.mode === 'image' ? `<button role="menuitem" data-act="tovideo">영상으로 만들기${I.film}</button>` : ''}
    <button role="menuitem" data-act="open-wf">워크플로에서 열기${I.flow}</button></div>`;
}

/* ───────── 편집 (사진 앱 편집 모드) ───────── */
let ed = { tool: 'brush', size: 48, strength: 0.75, prompt: '', painted: false, snapshot: null };
function editor() {
  const it = item(S.editor), ok = ed.painted && ed.prompt.trim();
  const tool = (k, ic, l, act) => `<button class="edtool" ${act ? `data-act="${act}"` : `data-tool="${k}" aria-pressed="${ed.tool === k}"`}><span class="c">${ic}</span>${l}</button>`;
  return `<div class="editor" role="dialog" aria-modal="true" aria-label="부분 다시 그리기">
    <div class="edtop"><button class="tbtn" data-act="close-editor">취소</button><h2>부분 다시 그리기</h2><button class="tbtn done" data-act="apply-edit" ${ok ? '' : 'disabled'}>완료</button></div>
    <div class="edstage"><div class="edcanvas"><div class="art" style="background:${artBg(it.seed)}"></div><canvas id="mask" aria-label="바꿀 영역을 칠하는 캔버스"></canvas></div></div>
    <div class="edbot">
      <div class="edtools" role="toolbar">${tool('brush', I.brush, '칠하기')}${tool('erase', I.erase, '지우개')}${tool('', I.wand, '자동 선택', 'auto-select')}${tool('', I.clear, '초기화', 'clear-mask')}</div>
      <div class="edslider"><span>크기</span><input id="bsize" type="range" min="8" max="140" value="${ed.size}" aria-label="브러시 크기"><b id="bsize-v">${ed.size}</b></div>
      <label class="edfield"><input id="edprompt" type="text" placeholder="${ed.painted ? '칠한 부분을 무엇으로 바꿀까요?' : '먼저 바꿀 부분을 칠하세요'}" value="${esc(ed.prompt)}"></label>
      <div class="edslider"><span>변화량</span><input id="strength" type="range" min="0.2" max="1" step="0.05" value="${ed.strength}" aria-label="변화량"><b id="str-v">${Math.round(ed.strength * 100)}%</b></div>
    </div></div>`;
}
function setupMask() {
  const c = $('#mask'); if (!c) return;
  const r = c.getBoundingClientRect(); c.width = r.width * devicePixelRatio; c.height = r.height * devicePixelRatio;
  const x = c.getContext('2d'); x.scale(devicePixelRatio, devicePixelRatio);
  if (ed.snapshot) { const img = new Image(); img.onload = () => x.drawImage(img, 0, 0, r.width, r.height); img.src = ed.snapshot; }
  let down = false, last = null;
  const paint = e => {
    const b = c.getBoundingClientRect(), p = [e.clientX - b.left, e.clientY - b.top];
    x.globalCompositeOperation = ed.tool === 'erase' ? 'destination-out' : 'source-over';
    x.strokeStyle = x.fillStyle = 'rgba(255,106,61,.5)'; x.lineWidth = ed.size; x.lineCap = 'round';
    x.beginPath(); if (last) { x.moveTo(...last); x.lineTo(...p); x.stroke(); } else { x.arc(p[0], p[1], ed.size / 2, 0, 7); x.fill(); }
    last = p;
  };
  c.onpointerdown = e => { down = true; last = null; c.setPointerCapture(e.pointerId); paint(e); };
  c.onpointermove = e => { if (down) paint(e); };
  c.onpointerup = () => { down = false; ed.snapshot = c.toDataURL(); if (ed.tool === 'brush') { ed.painted = true; syncEditor(); } };
}
function syncEditor() {
  const b = $('[data-act="apply-edit"]'); if (b) b.disabled = !(ed.painted && ed.prompt.trim());
  const i = $('#edprompt'); if (i) i.placeholder = ed.painted ? '칠한 부분을 무엇으로 바꿀까요?' : '먼저 바꿀 부분을 칠하세요';
}

/* ───────── 워크플로 (분할 뷰) ───────── */
function viewWorkflow() {
  const w = wf(S.wfSel), d = S.draft, m = model(w.model), n = narrow();
  const list = WORKFLOWS.filter(x => !x.hidden);
  const master = `<div class="master ${n && S.wfOpen ? 'hidden' : ''}"><div class="form"><div class="sec-h" style="margin-top:12px">내 워크플로</div><div class="sec"><div class="group">
      ${list.map(x => `<button class="row tap" data-wf="${x.id}" ${!n && x.id === w.id ? 'style="background:var(--fill)"' : ''}><span class="lbl">${esc(x.name)}<span class="sub">${esc(x.desc)}</span></span><span class="chev">›</span></button>`).join('')}
      <button class="row btnrow" data-act="import">${I.plus.replace('<svg', '<svg style="width:20px;height:20px"')}<span>워크플로 가져오기</span></button>
    </div></div><div class="sec-f">ComfyUI .json 파일이나 생성 정보가 담긴 PNG를 끌어다 놓아도 돼요.</div></div></div>`;
  const detail = `<div class="detail ${n && !S.wfOpen ? 'hidden' : ''}"><div class="form">
      <div style="display:flex;align-items:center;gap:8px;padding:16px 20px 12px"><div style="flex:1"><div style="font-size:22px;font-weight:700">${esc(w.name)}</div><div class="l2" style="font-size:15px">${esc(m.name)}${m.state !== 'installed' ? ' · 설치 필요' : ''}</div></div>
        <button class="btn sm" data-act="comfy">ComfyUI에서 열기</button><button class="btn sm pro" data-act="use-wf">사용</button></div>
      ${graph(w, d)}
      <div class="sec-f" style="margin-top:8px">ComfyUI 그래프 그대로예요. 아래 입력을 바꾸면 해당 노드 값이 바뀌어요.</div>
      <div class="sec-h">입력</div><div class="sec"><div class="group">
        <div class="row col" data-hl="prompt"><span class="sub">CLIP Text Encode · text</span><textarea class="field" data-draft="prompt" placeholder="설명">${esc(d.prompt)}</textarea></div>
        <label class="row" data-hl="ratio"><span class="lbl">크기<span class="sub">Empty Latent Image</span></span><select class="pick" data-draft="ratio">${Object.entries(RATIOS).map(([k, v]) => `<option value="${k}" ${k === d.ratio ? 'selected' : ''}>${v[0]}×${v[1]}</option>`).join('')}</select><span class="chev">›</span></label>
        <div class="row col" data-hl="steps"><div class="top"><span>단계 수 <span class="sub" style="display:inline">KSampler · steps</span></span><span class="val" id="steps-v">${d.steps}</span></div><input type="range" min="4" max="60" value="${d.steps}" data-draft="steps" aria-label="단계 수"></div>
        <div class="row" data-hl="model"><span class="lbl">모델<span class="sub">ckpt_name</span></span><span class="val">${esc(m.name)}</span></div>
      </div></div></div></div>`;
  const lead = n && S.wfOpen ? `<button class="tbtn" data-act="wf-back" style="margin-left:-8px">${I.back}<span>워크플로</span></button>` : '';
  return `${nav(n && S.wfOpen ? '' : '워크플로', '', { lead, inline: n && S.wfOpen })}${banners()}<div class="split">${master}${detail}</div>`;
}
function graph(w, d, big) {
  const fill = s => s.replace('{prompt}', d.prompt || '(비어 있음)').replace('{size}', (RATIOS[d.ratio] || []).join('×')).replace('{steps}', d.steps).replace('{cfg}', d.cfg);
  const pos = big ? [[80, 80], [80, 280], [80, 460], [440, 220], [780, 240]] : [[14, 18], [14, 112], [14, 206], [222, 96], [430, 128]];
  const links = [[0, 3], [1, 3], [2, 3], [3, 4]], col = ['#b39ddb', '#ffd500', '#ff9cf9', '#64b5f6'];
  return `<div class="graph" aria-label="노드 그래프"><svg aria-hidden="true">${links.map(([a, b], i) => { const sx = pos[a][0] + 170, sy = pos[a][1] + 24, ex = pos[b][0], ey = pos[b][1] + 24; return `<path d="M${sx} ${sy} C${sx + 60} ${sy} ${ex - 60} ${ey} ${ex} ${ey}" stroke="${col[i]}" stroke-width="2.5" fill="none"/>`; }).join('')}</svg>
    ${w.nodes.map((nd, i) => `<div class="node" data-node="${nd[3] || ''}" style="left:${pos[i][0]}px;top:${pos[i][1]}px"><b style="background:${nd[2]}">${esc(nd[0])}</b><p>${esc(fill(nd[1]))}</p></div>`).join('')}</div>`;
}

/* ───────── 모델 (App Store 받기 + 아이폰 저장 공간) ───────── */
function viewModels() {
  const inst = S.models.filter(m => m.state === 'installed'), used = inst.reduce((a, m) => a + m.size, 0), total = 512;
  return `${nav('모델')}${banners()}<div class="scroll"><div class="form">
    <div class="sec" style="margin-top:8px"><div class="group store"><div style="display:flex;justify-content:space-between"><b>모델 ${used.toFixed(1)}GB</b><span class="l2">디스크 여유 ${(total - used).toFixed(0)}GB</span></div>
      <div class="meter">${inst.map(m => `<span style="width:${(m.size / used) * 100}%;background:${m.color}"></span>`).join('')}</div>
      <div class="legend">${inst.map(m => `<span><i style="background:${m.color}"></i>${esc(m.name)}</span>`).join('')}</div></div></div>
    
    <div class="sec-h">모든 모델</div><div class="sec"><div class="group">
      ${S.models.map(m => `<div class="row ic"><div class="micon" style="background:${m.color}">${I.models}</div><span class="lbl">${esc(m.name)}<span class="sub" data-msub="${m.id}">${m.state === 'downloading' ? '받는 중' : `${esc(m.kind)} · ${m.size}GB${m.need && m.state !== 'installed' ? ` · ${esc(m.need)}에 필요` : ''}`}</span></span>${dlControl(m)}</div>`).join('')}
    </div></div><div class="sec-f">워크플로를 실행할 때 빠진 모델이 있으면 그 자리에서 알려 드려요. 받은 파일은 SHA-256으로 검증해요.</div>
  </div></div>`;
}

/* ───────── 활동 (Safari 다운로드 팝오버 / 시트) ───────── */
function activityPanel() {
  const st = { ready: ['준비됨', 'var(--green)'], starting: ['시작 중', 'var(--yellow)'], off: ['꺼짐', 'var(--red)'] }[S.engine];
  const vram = S.engine === 'ready' ? (activeJobs().length ? 18.7 : 5.3) : 0;
  const jobs = S.jobs.filter(j => j.status !== 'canceled');
  const body = `<div class="sec-h">생성 엔진</div><div class="sec"><div class="group">
      <div class="row"><span class="lbl">ComfyUI</span><span class="val" style="color:${st[1]}">● ${st[0]}</span></div>
      <div class="row col"><div class="top"><span>그래픽 메모리 <span class="sub" style="display:inline">RTX 4090</span></span><span class="val">${vram}/24GB</span></div><div class="meter"><span style="width:${vram / 24 * 100}%;background:var(--green)"></span></div></div>
      ${S.engine === 'off' ? '<button class="row btnrow" data-act="engine-start">엔진 켜기</button>' : '<button class="row btnrow" data-act="engine-restart">엔진 재시작</button><button class="row btnrow destr" data-act="engine-stop">엔진 끄기</button>'}
    </div></div><div class="sec-f">끄더라도 대기 중인 작업은 남아 있어요.</div>
    <div class="sec-h">작업</div><div class="sec"><div class="group">
      ${jobs.length ? jobs.map(j => `<div class="row"><div class="thumb art" style="background:${artBg(j.params.seed)};${j.status === 'done' ? '' : 'filter:blur(5px) saturate(.5)'}"></div>
        <span class="lbl" style="font-size:15px">${esc(j.label)}<span class="sub" ${j.status === 'running' ? `data-progtxt="${j.id}"` : ''} style="${j.status === 'error' ? 'color:var(--red)' : ''}">${j.status === 'error' ? esc(j.err.title) : { queued: '대기 중', running: '준비 중', done: '완료' }[j.status]}</span>
        ${j.status === 'running' || j.status === 'queued' ? `<div class="pbar"><span data-prog="${j.id}" style="width:${Math.round(j.progress * 100)}%"></span></div>` : ''}</span>
        ${j.status === 'running' || j.status === 'queued' ? `<button class="xbtn" data-act="cancel" data-id="${j.id}" aria-label="취소">✕</button>` : j.status === 'done' ? `<button class="tbtn" data-open="${j.result[0]}">보기</button>` : `<button class="tbtn" data-act="retry-job" data-id="${j.id}">다시</button>`}</div>`).join('')
        : '<div class="row"><span class="lbl l2">진행 중인 작업이 없어요</span></div>'}
      ${jobs.some(j => j.status === 'done' || j.status === 'error') ? '<button class="row btnrow" data-act="clear-done">완료된 항목 지우기</button>' : ''}
    </div></div>`;
  if (narrow()) return `<div data-k="act-s" class="scrim" data-act="close-overlay"></div><div data-k="act" class="sheet" role="dialog" aria-label="활동"><div class="grab"></div><div class="shead"><span style="min-width:64px"></span><h2>활동</h2><button class="tbtn bold" data-act="close-overlay">완료</button></div>${body}</div>`;
  return `<div class="scrim clear" data-act="close-overlay"></div><div data-k="act" class="pop" role="dialog" aria-label="활동">${body}</div>`;
}

/* ───────── 렌더 ───────── */
function overlays() {
  let h = '';
  if (S.overlay === 'activity') h += activityPanel();
  if (S.overlay === 'options') h += `<div data-k="opt-s" class="scrim" data-act="close-overlay"></div><div data-k="opt" class="sheet" role="dialog" aria-label="옵션"><div class="grab"></div><div class="shead"><span style="min-width:64px"></span><h2>옵션</h2><button class="tbtn bold" data-act="close-overlay">완료</button></div>${optionsForm()}</div>`;
  if (S.viewer) h += viewer() + menu();
  if (S.editor) h += editor();
  if (S.overlay === 'comfy') h += `<div class="comfy" role="dialog" aria-label="ComfyUI"><header><button class="btn sm" data-act="close-overlay" style="color:#fff">완료</button><span style="opacity:.6">ComfyUI · ${esc(wf(S.wfSel).name)}.json</span></header>${graph(wf(S.wfSel), S.draft, true)}
    <div style="position:absolute;bottom:20px;left:50%;transform:translateX(-50%);background:#000c;border:1px solid #444;border-radius:10px;padding:10px 16px;font:13px system-ui;color:#ccc;text-align:center">실제 제품에서는 이 자리에 ComfyUI 원본 에디터가 수정 없이 떠요 (ADR-0001)</div></div>`;
  return h;
}
function demoPanel() {
  if (!S.demo) return '';
  return `<div class="demo" aria-label="데모 상태"><div class="row" style="font-weight:600">데모 상태 <span class="l3" style="margin-left:auto;font-size:12px">Shift+D</span></div>
    <label class="row"><span class="lbl">PC 연결 끊김</span><input type="checkbox" data-demo="offline" ${!S.online ? 'checked' : ''}></label>
    <label class="row"><span class="lbl">다음 작업 실패</span><input type="checkbox" data-demo="fail" ${S.failNext ? 'checked' : ''}></label>
    <button class="row btnrow destr" data-act="engine-stop">엔진 끄기</button>
    <button class="row btnrow" data-act="demo-empty">갤러리 비우기</button>
    <button class="row btnrow" data-act="demo-reset">처음 상태로</button></div>`;
}
let prevKeys = new Set();
function render() {
  const fa = document.activeElement, fid = fa && fa.id, sel = fa && 'selectionStart' in fa ? [fa.selectionStart, fa.selectionEnd] : null;
  const V = { create: viewCreate, gallery: viewGallery, workflow: viewWorkflow, models: viewModels };
  $('#app').innerHTML = `<div class="app">${sidebar()}<main class="main">${V[S.view]()}</main>${tabbar()}</div>${overlays()}`;
  $('#demo').innerHTML = S.viewer || S.editor ? '' : demoPanel();
  const keys = new Set($$('[data-k]').map(el => el.dataset.k));
  keys.forEach(k => { if (!prevKeys.has(k)) $$(`[data-k="${k}"]`).forEach(el => el.classList.add('enter')); });
  prevKeys = keys;
  if (S.editor) setupMask();
  S.jobs.filter(j => j.status === 'running').forEach(tick);
  const ta = $('#prompt'); if (ta) autosize(ta);
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) try { el.setSelectionRange(...sel); } catch { } } }
}
function autosize(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 140) + 'px'; }

/* ───────── 이벤트 ───────── */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act],[data-open],[data-filter],[data-suggest],[data-ratio],[data-batch],[data-secs],[data-install],[data-stop],[data-wf],[data-tool]');
  if (!t) return;
  const d = t.dataset, cur = S.viewer && item(S.viewer);
  if (d.go) { S.viewer = null; go(d.go); return; }
  if (d.open) { openViewer(d.open); return; }
  if (d.filter) { S.filter = d.filter; render(); return; }
  if (d.suggest) { S.draft.prompt = d.suggest; persist(); render(); $('#prompt')?.focus(); return; }
  if (d.ratio) { S.draft.ratio = d.ratio; persist(); render(); return; }
  if (d.batch) { S.draft.batch = Math.min(4, Math.max(1, S.draft.batch + +d.batch)); persist(); render(); return; }
  if (d.secs) { S.draft.secs = +d.secs; persist(); render(); return; }
  if (d.install) { installModel(d.install); return; }
  if (d.stop) { stopInstall(d.stop); return; }
  if (d.wf) { S.wfSel = d.wf; S.wfOpen = true; render(); return; }
  if (d.tool) { ed.tool = d.tool; $$('[data-tool]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === ed.tool)); return; }
  const A = {
    activity: () => { S.overlay = S.overlay === 'activity' ? null : 'activity'; render(); },
    options: () => { S.overlay = 'options'; render(); },
    'close-overlay': () => { S.overlay = null; render(); },
    'engine-start': () => setEngine('starting'), 'engine-restart': () => setEngine('starting'), 'engine-stop': () => setEngine('off'),
    reconnect: () => { S.online = true; render(); },
    generate: startGenerate, again: startGenerate,
    cancel: () => { const j = S.jobs.find(x => x.id === d.id); if (j) { j.status = 'canceled'; render(); } },
    'retry-job': () => { const j = S.jobs.find(x => x.id === d.id); if (j) { j.status = 'queued'; j.progress = 0; if (S.lastError === j) S.lastError = null; render(); } },
    'retry-same': () => { const j = S.lastError; S.lastError = null; j.status = 'queued'; j.progress = 0; render(); },
    'retry-lower': () => { const j = S.lastError; S.lastError = null; Object.assign(S.draft, { batch: 1, ratio: '1:1' }); j.params = { ...j.params, batch: 1, ratio: '1:1' }; j.status = 'queued'; j.progress = 0; persist(); render(); },
    'dismiss-err': () => { S.lastError = null; render(); },
    'clear-done': () => { S.jobs = activeJobs(); render(); },
    dice: () => { S.draft.seed = String(Math.floor(Math.random() * 1e6)); persist(); render(); },
    'show-wf': () => { S.wfSel = S.draft.wf; S.wfOpen = true; go('workflow'); },
    'toggle-chrome': () => { if (e.target.closest('.vbar')) return; S.chromeless = !S.chromeless; $('.viewer')?.classList.toggle('chromeless', S.chromeless); },
    'close-viewer': () => { S.viewer = null; render(); },
    fav: () => { cur.fav = !cur.fav; persist(); render(); },
    info: () => { S.info = !S.info; render(); },
    more: () => { const r = t.getBoundingClientRect(); S.menu = { x: r.left + r.width / 2, y: r.top }; render(); },
    'close-menu': () => { S.menu = null; render(); },
    delete: () => del(cur), remix: () => remix(cur),
    upscale: () => { S.menu = null; runJob(cur, 'upscale'); }, tovideo: () => { S.menu = null; runJob(cur, 'video'); },
    'open-wf': () => { S.wfSel = wf(cur.wf).hidden ? 'portrait' : cur.wf; S.wfOpen = true; S.viewer = null; go('workflow'); },
    edit: () => { S.editor = cur.id; ed = { tool: 'brush', size: 48, strength: 0.75, prompt: '', painted: false, snapshot: null }; render(); },
    'close-editor': () => { S.editor = null; render(); },
    'clear-mask': () => { const c = $('#mask'); c.getContext('2d').clearRect(0, 0, c.width, c.height); ed.snapshot = null; ed.painted = false; syncEditor(); },
    'auto-select': () => { const c = $('#mask'), x = c.getContext('2d'), r = c.getBoundingClientRect(); x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(255,106,61,.5)'; x.beginPath(); x.ellipse(r.width * .5, r.height * .42, r.width * .2, r.height * .17, .3, 0, 7); x.fill(); ed.snapshot = c.toDataURL(); ed.painted = true; syncEditor(); },
    'apply-edit': () => { const src = item(S.editor); S.editor = null; S.viewer = null; enqueue({ kind: 'inpaint', label: `부분 다시 그리기 · ${ed.prompt}`, instruction: ed.prompt, parent: src.id, mode: 'image', params: { ...src, seed: src.seed + 31 }, steps: 20 }); toast('편집을 시작했어요. 원본은 그대로 남아요'); },
    comfy: () => { S.overlay = 'comfy'; render(); },
    'use-wf': () => { S.draft.wf = S.wfSel; persist(); go('create'); },
    'wf-back': () => { S.wfOpen = false; render(); },
    import: () => toast('.json이나 PNG를 이 창으로 끌어다 놓으세요'),
    'demo-empty': () => { S.items = []; S.lastBatch = []; persist(); render(); },
    'demo-reset': () => { localStorage.removeItem(LS); location.reload(); },
  };
  A[d.act]?.();
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'prompt') { S.draft.prompt = t.value; persist(); autosize(t); const s = $('.send'); if (s) s.disabled = !(t.value.trim() && S.engine === 'ready' && model(wf(S.draft.wf).model).state === 'installed'); return; }
  if (t.dataset.draft) {
    const k = t.dataset.draft; S.draft[k] = t.type === 'range' ? +t.value : t.value; persist();
    const v = document.getElementById(k + '-v'); if (v) v.textContent = t.value;
    $$('.node[data-node="steps"] p, .node[data-node="prompt"] p').forEach(() => { });
    if (t.tagName === 'SELECT') render();
    return;
  }
  if (t.id === 'bsize') { ed.size = +t.value; $('#bsize-v').textContent = t.value; }
  if (t.id === 'strength') { ed.strength = +t.value; $('#str-v').textContent = Math.round(t.value * 100) + '%'; }
  if (t.id === 'edprompt') { ed.prompt = t.value; syncEditor(); }
});
document.addEventListener('change', e => { const k = e.target.dataset.demo; if (k === 'offline') { S.online = !e.target.checked; render(); } if (k === 'fail') S.failNext = e.target.checked; });
document.addEventListener('mouseover', e => {
  const f = e.target.closest('[data-hl]'); $$('.node.hl').forEach(n => n.classList.remove('hl'));
  if (f) $$(`.node[data-node="${f.dataset.hl}"]`).forEach(n => n.classList.add('hl'));
});
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (S.view === 'create') startGenerate(); return; }
  if (e.key === 'Enter' && e.target.id === 'prompt' && !e.shiftKey && !e.isComposing) { e.preventDefault(); startGenerate(); return; }
  if (e.key === 'Escape') { if (S.menu) S.menu = null; else if (S.editor) S.editor = null; else if (S.info) S.info = false; else if (S.viewer) S.viewer = null; else S.overlay = null; render(); return; }
  if (typing) return;
  if (e.key === 'D' && e.shiftKey) { S.demo = !S.demo; render(); return; }
  if (S.viewer && e.key === 'ArrowLeft') step(-1);
  if (S.viewer && e.key === 'ArrowRight') step(1);
  if (S.viewer && e.key === 'i') { S.info = !S.info; render(); }
  if (e.key === '/' && !S.viewer && !S.editor) { e.preventDefault(); if (S.view !== 'create') go('create'); setTimeout(() => $('#prompt')?.focus(), 20); }
});
// 뷰어 좌우 쓸어넘기기
let sx = null;
document.addEventListener('pointerdown', e => { if (e.target.id === 'photo') sx = e.clientX; });
document.addEventListener('pointerup', e => { if (sx !== null && S.viewer) { const dx = e.clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); } sx = null; });
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (NAV.some(n => n[0] === v) && v !== S.view) { S.view = v; render(); } });
let lastNarrow = narrow();
addEventListener('resize', () => { if (S.editor) setupMask(); if (narrow() !== lastNarrow) { lastNarrow = narrow(); render(); } });

{ const v = location.hash.slice(1); if (NAV.some(n => n[0] === v)) S.view = v; }
render();
