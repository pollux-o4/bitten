// 스타일 시안 공용: 가짜 결과 이미지(그라디언트), 시안 목록, 상단 이동 막대.
const STYLES = [
  ['editorial', '에디토리얼'], ['neumorph', '뉴모피즘'], ['glass', '글래스모피즘'], ['minimal', '미니멀리즘'],
  ['brutal', '브루털리즘'], ['clay', '클레이모피즘'], ['bento', '벤토 그리드'], ['skeuo', '스큐어모피즘'],
  ['y2k', 'Y2K · 레트로 퓨처'], ['material', '머티리얼 유'], ['hybrid', '하이브리드'],
];
const PAL = [['#f4a261', '#3a86ff'], ['#ff006e', '#8338ec'], ['#2a9d8f', '#e9c46a'], ['#264653', '#e76f51'], ['#ffbe0b', '#fb5607'], ['#06d6a0', '#118ab2'], ['#ef476f', '#ffd166'], ['#3d348b', '#f7b801'], ['#7209b7', '#4cc9f0'], ['#588157', '#dad7cd'], ['#9d4edd', '#ff9e00'], ['#023e8a', '#90e0ef']];
const img = i => { const [a, b] = PAL[i % PAL.length]; return `background:radial-gradient(circle at ${20 + (i * 37) % 60}% ${25 + (i * 23) % 50}%,${a},transparent 70%),conic-gradient(from ${i * 40}deg,${b},${a},${b})`; };
const PROMPTS = ['비 내린 네온 골목, 우산 든 사람', '창가 빛을 받은 세라믹 머그', '수채화로 그린 우주비행사 고양이', '안개 낀 소나무 숲 새벽', '레트로 SF 포스터, 붉은 행성'];
document.addEventListener('DOMContentLoaded', () => {
  const id = document.body.dataset.style, k = STYLES.findIndex(s => s[0] === id);
  const p = STYLES[(k + STYLES.length - 1) % STYLES.length], n = STYLES[(k + 1) % STYLES.length];
  const bar = document.createElement('nav');
  bar.className = 'sbar';
  bar.innerHTML = `<a href="index.html">← 전체</a><b>${String(k + 1).padStart(2, '0')} ${STYLES[k][1]}</b><span><a href="${p[0]}.html">‹ ${p[1]}</a> · <a href="${n[0]}.html">${n[1]} ›</a></span>`;
  document.body.prepend(bar);
  document.querySelectorAll('[data-img]').forEach(el => el.setAttribute('style', (el.getAttribute('style') || '') + ';' + img(+el.dataset.img)));
  addEventListener('keydown', e => { if (e.key === 'ArrowLeft') location.href = p[0] + '.html'; if (e.key === 'ArrowRight') location.href = n[0] + '.html'; });
});
