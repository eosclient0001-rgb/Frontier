// Shelf — Dedicated motion controller (toast, 3D tilt rotation, page carousel & card parallax)
import { $, $$, PAGES, S, TI } from './data.js';
import { renderCarouselPlanBar } from './components/cards.js';

let toastTimer;

export function toast(msg) {
    const el = $('#ts');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
}

export function slideToPage(viewId) {
    const idx = Math.max(0, PAGES.indexOf(viewId));
    const tr = $('#track');
    if (tr) tr.style.transform = `translate3d(-${idx * 100}%,0,0)`;
    $$('.v').forEach(el => {
        const on = el.id === viewId;
        el.classList.toggle('on', on);
        if (on && el.scrollTo) el.scrollTo(0, 0);
    });
    $$('#nv button').forEach(btn => btn.classList.toggle('on', btn.dataset.x === viewId));
}

export function syncCardCarousel(idx) {
    idx = +idx;
    if (idx < 0 || idx >= TI.length) return;
    S.cardIdx = idx;
    const tr = $('#ccTrack');
    if (tr) tr.style.transform = `translate3d(calc(-${idx} * (min(380px,84%) + 22px)),0,0)`;
    const cnt = $('#ccCount');
    if (cnt) cnt.textContent = `${idx + 1} / ${TI.length}`;
    $$('#ccTrack .tc').forEach((el, i) => el.classList.toggle('cur', i === idx));
    $$('.ccar-dot').forEach((el, i) => el.classList.toggle('on', i === idx));
    const bar = $('#ccPlanBar');
    if (bar) bar.innerHTML = renderCarouselPlanBar(idx);
}

export function toggleTopupDrawer() {
    S.showTopup = !S.showTopup;
    const sh = $('#topupShelf');
    const btn = $('#topupToggle');
    if (sh) {
        sh.classList.toggle('open', S.showTopup);
        sh.setAttribute('aria-hidden', String(!S.showTopup));
    }
    if (btn) {
        btn.textContent = S.showTopup ? 'Hide top up' : '+ Top up';
        btn.classList.toggle('on', !S.showTopup);
    }
}

// 3D card tilt rotation only (zero glowing cursor spotlight)
export function bindCardTilt() {
    document.addEventListener('pointermove', e => {
        const card = e.target.closest('.mcard');
        if (!card) return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', (x - 0.5) * 14 + 'deg');
        card.style.setProperty('--rx', (0.5 - y) * 10 + 'deg');
    });
    document.addEventListener('pointerout', e => {
        const card = e.target.closest('.mcard');
        if (card && !card.contains(e.relatedTarget)) {
            card.style.setProperty('--rx', '0deg');
            card.style.setProperty('--ry', '0deg');
        }
    });
}
