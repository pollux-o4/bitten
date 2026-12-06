// 아트 디렉션 전환: ?theme=<id> 우선, 없으면 마지막 선택. ?embed 는 칩을 숨긴다(비교 화면용).
(() => {
  const T = [
    ['apple', '순정 Apple'], ['glass', '리퀴드 글래스'], ['pro', '프로 툴'], ['warm', '스튜디오 웜'],
    ['museum', '갤러리 화이트'], ['cinema', '시네마'], ['mono', '뉴트럴 미니멀'], ['pastel', '소프트 파스텔'],
    ['brutal', '브루털'], ['term', '터미널'], ['aurora', '오로라'], ['film', '종이·필름'],
  ];
  const q = new URLSearchParams(location.search), root = document.documentElement;
  if (q.has('embed')) root.classList.add('embed');
  let i = Math.max(0, T.findIndex(t => t[0] === (q.get('theme') || (!q.has('embed') && localStorage.getItem('bitten-theme')) || 'apple')));
  const chip = document.createElement('div');
  chip.className = 'thm';
  const set = n => {
    i = (n + T.length) % T.length;
    root.dataset.theme = T[i][0];
    if (!q.has('embed')) localStorage.setItem('bitten-theme', T[i][0]);
    chip.innerHTML = `<span>${String(i + 1).padStart(2, '0')} ${T[i][1]}</span><button aria-label="이전 테마">‹</button><button aria-label="다음 테마">›</button>`;
  };
  chip.addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(i + (b.previousElementSibling?.tagName === 'BUTTON' ? 1 : -1)); });
  addEventListener('keydown', e => { if (e.target.closest('input,textarea')) return; if (e.key === '[') set(i - 1); if (e.key === ']') set(i + 1); });
  set(i);
  document.addEventListener('DOMContentLoaded', () => document.body.append(chip));
  window.BITTEN_THEMES = T;
})();
