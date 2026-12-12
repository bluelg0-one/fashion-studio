// 자동 제작 화면 공통 UI 조각: 설명은 동그라미 i 아이콘 뒤에 숨기고 누를 때만 펼칩니다.
export function info(...kids) {
  const d = document.createElement('details'), s = document.createElement('summary'), box = document.createElement('div');
  d.className = 'i'; s.textContent = 'i'; s.title = '설명 보기'; s.setAttribute('aria-label', '설명 보기');
  box.className = 'tip'; box.append(...kids);
  d.append(s, box);
  return d;
}

// 사진을 누르면 화면 가득 크게 봅니다(아무 곳이나 누르거나 Esc로 닫기).
export function enableZoom(root = document) {
  let layer = null;
  const close = () => { layer?.remove(); layer = null; };
  root.addEventListener('click', e => {
    const img = e.target.closest?.('.row img, .preview img');
    if (!img) return;
    close();
    layer = document.createElement('div'); layer.className = 'zoom';
    const big = document.createElement('img'); big.src = img.src; big.alt = img.alt || '';
    layer.append(big); layer.onclick = close; document.body.append(layer);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
