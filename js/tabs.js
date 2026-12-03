// Kayar sekmeler: üstte sekme çubuğu, altta yana kaydırılan paneller (CSS scroll-snap).
// Parmakla kaydırırken gösterge birlikte kayar; dokunma, ok tuşları ve Home/End ile de geçilir.
// Etkin olmayan paneller "inert": klavye ve ekran okuyucu yalnızca açık sekmede dolaşır.
export function setupSlideTabs({ tablist, track, onChange }) {
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panes = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));
  const ink = tablist.querySelector('.tabs-ink');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const behavior = (smooth) => (smooth && !reduce.matches ? 'smooth' : 'auto');
  const width = () => track.clientWidth || 1;
  let current = 0;
  let settle = 0;

  // Gösterge: iki sekme arasındaki konuma göre konum ve genişlik ara değer alır
  function placeInk(f) {
    const n = tabs.length - 1;
    const x = Math.max(0, Math.min(n, f));
    const i = Math.floor(x), j = Math.min(n, i + 1), t = x - i;
    const a = tabs[i], b = tabs[j];
    ink.style.transform = `translateX(${a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t}px)`;
    ink.style.width = `${a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t}px`;
  }
  function edges() {
    const max = tablist.scrollWidth - tablist.clientWidth;
    tablist.toggleAttribute('data-l', tablist.scrollLeft > 4);
    tablist.toggleAttribute('data-r', tablist.scrollLeft < max - 4);
  }
  function reveal(i, smooth) {
    const t = tabs[i];
    tablist.scrollTo({ left: t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2, behavior: behavior(smooth) });
  }
  function mark(i, { focus = false, smooth = true } = {}) {
    tabs.forEach((t, k) => {
      const on = k === i;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panes[k].inert = !on;
    });
    if (focus) tabs[i].focus({ preventScroll: true });
    reveal(i, smooth);
    const changed = i !== current;
    current = i;
    if (changed && onChange) onChange(tabs[i].dataset.tab);
  }
  function go(i, { smooth = true, focus = false } = {}) {
    i = Math.max(0, Math.min(tabs.length - 1, i));
    panes[i].inert = false;
    track.scrollTo({ left: i * width(), behavior: behavior(smooth) });
    mark(i, { focus, smooth });
    if (!smooth || reduce.matches) placeInk(i);
  }
  const settleNow = () => { ink.classList.remove('moving'); mark(Math.round(track.scrollLeft / width())); };

  track.addEventListener('scroll', () => {
    ink.classList.add('moving');
    placeInk(track.scrollLeft / width());
    clearTimeout(settle);
    settle = setTimeout(settleNow, 120);
  }, { passive: true });
  track.addEventListener('scrollend', () => { clearTimeout(settle); settleNow(); });
  tablist.addEventListener('scroll', edges, { passive: true });
  tabs.forEach((t, i) => t.addEventListener('click', () => go(i)));
  tablist.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); go((current + step + tabs.length) % tabs.length, { focus: true }); }
    else if (e.key === 'Home') { e.preventDefault(); go(0, { focus: true }); }
    else if (e.key === 'End') { e.preventDefault(); go(tabs.length - 1, { focus: true }); }
  });
  // Pencere boyutu ya da diyalog açılınca paneli ve göstergeyi hizala
  new ResizeObserver(() => {
    track.scrollTo({ left: current * width(), behavior: 'auto' });
    placeInk(current);
    edges();
  }).observe(track);
  mark(0, { smooth: false });

  return {
    go(name, opts) { const i = tabs.findIndex((t) => t.dataset.tab === name); if (i >= 0) go(i, opts); },
    paneOf(el) { const i = panes.indexOf(el && el.closest('[role="tabpanel"]')); return i >= 0 ? tabs[i].dataset.tab : null; },
    get current() { return tabs[current].dataset.tab; },
  };
}
