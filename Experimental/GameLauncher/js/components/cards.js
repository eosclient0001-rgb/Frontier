// Shelf — Pixelcoin card surface renderers & shared carousel pricing bar
import { S, TI } from '../data.js';
import { pixelCoin, fmtSplitPrice } from './icons.js';

export const carbonRibbons=(tag='sm')=>`<svg class="mcard-ribbons" viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true">
    <defs>
        <linearGradient id="crb1-${tag}" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#8c9096" stop-opacity="0.46"/>
            <stop offset="48%" stop-color="#3c3e42" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#18191b" stop-opacity="0.06"/>
        </linearGradient>
        <linearGradient id="crb2-${tag}" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#6e7278" stop-opacity="0.34"/>
            <stop offset="52%" stop-color="#2c2e32" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#121315" stop-opacity="0.04"/>
        </linearGradient>
    </defs>
    <path d="M-10 156 C 88 156 176 116 238 -12 L 266 -12 C 202 134 104 184 -10 184 Z" fill="url(#crb1-${tag})"/>
    <path d="M-10 192 C 110 192 214 142 280 -12 L 298 -12 C 232 152 122 212 -10 212 Z" fill="url(#crb2-${tag})"/>
</svg>`;
export const emeraldAurora=()=>`<div class="em-aurora" aria-hidden="true"><span class="em-orb o1"></span><span class="em-orb o2"></span><span class="em-orb o3"></span></div>`;
export const arcticAurora=()=>`<div class="em-aurora" aria-hidden="true"><span class="arc-orb o1"></span><span class="arc-orb o2"></span><span class="arc-orb o3"></span></div>`;

export function renderMetalCard(spec, large=false, isOwned=false, showPrice=false){
    const cls=spec.kind?` mcard-${spec.kind}`:'';
    const fx=spec.kind==='carbon'?carbonRibbons(large?'lg':'sm'):spec.kind==='emerald'?emeraldAurora():spec.kind==='arctic'?arcticAurora():'';
    const mid=isOwned?`<div class="mcard-owner"><b>${S.profile.name}</b><small>${S.profile.uid}</small></div>`:`<span class="mcard-serial">${spec.code}</span>`;
    const priceTxt=typeof spec.price==='number'?(spec.free?'0.00 P · Free':`${spec.price.toFixed(2)} P/mo`):'';
    const priceTag=showPrice&&priceTxt?`<span class="mcard-price">${priceTxt}</span>`:'';
    return `<div class="mcard${large?' mcard-lg':''}${cls}" style="--metal:${spec.metal};--conic:${spec.conic};--conic-op:${spec.conicOp};--ink:${spec.ink};--edge:${spec.edge};--spec:${spec.spec};--rail:${spec.rail};--rim:${spec.rim}">
        <span class="mcard-grain" aria-hidden="true"></span>
        ${fx}
        <span class="mcard-ring" aria-hidden="true"></span>
        <span class="mcard-edge" aria-hidden="true">PIXELCOIN</span>
        <div class="mcard-top">
            <div class="mcard-bal">${pixelCoin(spec.ink)}<span class="mcard-bal-txt"><strong>${S.balance.toFixed(2)} P</strong><small>Balance</small></span></div>
            <span class="mcard-tier">${spec.name}</span>
        </div>
        <div class="mcard-mid">${mid}${priceTag}</div>
        <div class="mcard-bot" aria-hidden="true"></div>
    </div>`;
}

export function renderCarouselPlanBar(idx){
    const t=TI[idx],owned=S.owned.includes(idx);
    return `<div class="ccar-sum-l">
        <span class="ccar-sum-name">${t.name}</span>
        <span class="plan-note">${t.note}</span>
    </div>
    <div class="ccar-sum-r">
        <div class="plan-price">${fmtSplitPrice(t.price)}${t.free?'':'<small>/mo</small>'}</div>
        <button class="pill${S.tier==idx?' on':''}" type="button" data-a="card" data-x="${idx}">${S.tier==idx?'Active':owned?'Equip':t.free?'Claim':'Buy'}</button>
    </div>`;
}
