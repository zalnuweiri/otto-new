import world from './worldmap.json';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Menu on small screens, and the current section in the nav */
const nav = $('.nav'), menu = $('.nav-menu');
const setMenu = (on) => { nav.classList.toggle('is-open', on); menu.setAttribute('aria-expanded', String(on)); };
menu.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
$('#nav-links').addEventListener('click', (e) => e.target.closest('a') && setMenu(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); menu.focus(); } });
const within = { layer: 'layer', flow: 'layer', industries: 'industries', products: 'products', proof: 'proof', deployments: 'proof', why: 'why', privacy: 'why', rollout: 'why' };
const spy = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  $$('#nav-links a').forEach((a) => { const on = a.hash === `#${within[e.target.id]}`; on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
}), { rootMargin: '-45% 0px -50% 0px' });
$$('main > section').forEach((s) => spy.observe(s));

/* Real footage: a video in /media with a figure's name replaces that illustration at the next build */
const files = import.meta.glob('/media/*.mp4', { query: '?url', import: 'default', eager: true });
const live = {};
function useVideo(fig) {
  const src = files[`/media/${fig.dataset.video}.mp4`]; if (!src) return false;
  const v = Object.assign(document.createElement('video'), { src, muted: true, loop: true, playsInline: true, controls: reduced, className: 'scene-video' });
  fig.append(v); fig.classList.add('has-video');
  if (!reduced) new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.2 }).observe(v);
  return true;
}

/* 3D scenes load as they approach; the still underneath stays if WebGL is unavailable */
async function start(fig) {
  const [{ mount }, scenes] = await Promise.all([import('./engine.js'), import('./scenes.js')]);
  const name = fig.dataset.scene, m = mount(fig, scenes[name]);
  if (!m) return; live[name] = m;
  if (name === 'crossing') {
    const tags = $$('[data-queue]', fig), tick = () => { const q = m.world.queues(); tags.forEach((t) => { t.textContent = `Lane ${+t.dataset.queue + 1} · ${q[t.dataset.queue]} queued`; }); };
    tick(); if (!reduced) setInterval(tick, 700);
  }
  if (name === 'corridor' && state !== 'verify') m.world.set(state);
}
const near = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); start(e.target); } }), { rootMargin: '500px' });
$$('[data-scene]').forEach((f) => { if (!useVideo(f)) near.observe(f); });

/* The operator's decision */
let state = 'verify';
const card = $('[data-incident]'), row = $('[data-board-live] .st'), tag = $('[data-incident-tag]');
const COPY = {
  verify: ['Awaiting verification', 'Stalled vehicle, lane 2', 'Detected at 14:02:37 on camera C-14. Is this a real incident?', 'st-wait', 'Awaiting verification', 'Stalled vehicle · Lane 2'],
  verified: ['Verified by operator', 'Lane 2 closed, help on the way', 'Traffic is merging early and a responder is arriving on the shoulder.', 'st-act', 'Responder dispatched', 'Verified · Lane 2 closed'],
  dismissed: ['Dismissed by operator', 'No action needed', 'The vehicle is moving again. The decision is logged with the alert.', 'st-done', 'Dismissed', 'Vehicle moving'],
};
card.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
  state = act; const [s, t, m, cls, b, lab] = COPY[act];
  card.dataset.state = act; $('[data-i-state]').textContent = s; $('[data-i-title]').textContent = t; $('[data-i-meta]').textContent = m;
  row.className = `st ${cls}`; row.textContent = b; tag.textContent = lab; tag.classList.toggle('stag-red', act !== 'dismissed'); tag.classList.toggle('stag-blue', act === 'dismissed');
  $$('[data-act]', card).forEach((x) => { x.hidden = (x.dataset.act === 'verify') === (act === 'verify'); });
  $('[data-i-live]').textContent = `${s}. ${t}.`;
  $('[data-act]:not([hidden])', card).focus({ preventScroll: true });
  live.corridor?.world.set(act); live.corridor?.settle();
});

/* Demo or real footage, in the same place. Footage downloads only when it is chosen */
const tabs = $$('.view-switch [role=tab]'), footage = $('#view-footage video');
function view(tab, focus) {
  tabs.forEach((t) => { const on = t === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; $(`#${t.getAttribute('aria-controls')}`).hidden = !on; });
  if (focus) tab.focus();
  if (tab.id === 'tab-footage') { if (!reduced) footage.play().catch(() => {}); } else footage.pause();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => view(t));
  t.addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); view(tabs[1 - i], true); } });
});
$$('[data-seek]').forEach((b) => b.addEventListener('click', () => {
  const go = () => { footage.currentTime = +b.dataset.seek; footage.play().catch(() => {}); };
  if (footage.readyState) go(); else { footage.addEventListener('loadedmetadata', go, { once: true }); footage.load(); }
}));
new IntersectionObserver(([e]) => { if (!e.isIntersecting) footage.pause(); }).observe(footage);

/* Deployment map: regions, never sites */
(() => {
  const svg = $('[data-world]'); svg.setAttribute('viewBox', `0 0 ${world.w} ${world.h}`);
  // the North American crossing: a small cluster around pin 1, indicative rather than a site
  const group = ([x, y, g]) => (g === 1 && Math.hypot(x - 210, y - 105) < 15 ? 2 : g);
  const path = [0, 1, 2, 3].map((g) => world.dots.filter((d) => group(d) === g).map(([x, y]) => `M${x} ${y}h0`).join(''));
  const pin = (n, x, y, lx, name, end) => `<g class="wpin"><path d="M${x} ${y}V${y - 40}H${lx}"/><circle cx="${x}" cy="${y}" r="4"/><g transform="translate(${lx} ${y - 40})"><circle class="wn" r="12"/><text class="wnum" y="4.4" text-anchor="middle">${n}</text><text x="${end ? -20 : 20}" y="5" text-anchor="${end ? 'end' : 'start'}">${name}</text></g></g>`;
  svg.innerHTML = path.map((d, g) => `<path class="wd wd-${g}" d="${d}"/>`).join('') + pin(1, 210, 105, 250, 'North America') + pin(2, 262, 192, 330, 'Southeast USA') + pin(3, 864, 226, 820, 'Middle East', true);
})();

/* Detection outlines draw in once, when the step is reached */
const boxes = $('.boxes');
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { boxes.classList.add('is-on'); o.disconnect(); } }, { threshold: 0.5 }).observe(boxes);
