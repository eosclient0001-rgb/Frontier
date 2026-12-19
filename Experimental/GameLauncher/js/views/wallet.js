// Shelf — Wallet view (hero card, inline slide-out top-up drawer, 5-card carousel & single pricing bar)
import { $, S, TI, STD_CARD, COIN_PACKS } from '../data.js';
import { pixelCoin, pixelCoinMinted } from '../components/icons.js';
import { renderMetalCard, renderCarouselPlanBar } from '../components/cards.js';

export function wal(){
    const cPos=Math.max(0,Math.min(S.cardIdx,TI.length-1));
    const chosen=S.tier<0?STD_CARD:TI[S.tier];
    const planLabel=S.tier<0?'No card selected':TI[S.tier].name+' card active';
    $('#wl').innerHTML=`<div class="v-head"><h2 class="ttl">Wallet</h2></div>
    <div class="wg">
        <div class="wallet-box">
            <div class="wallet-head">
                <div class="wallet-net">${pixelCoin('#f2f4f5')}<div><b>PIXELCOIN</b><small>${planLabel}</small></div></div>
                <small>${chosen.code}</small>
            </div>
            <div class="card-pedestal" style="--rim:${chosen.rim};padding:4px 0 12px">${renderMetalCard(chosen,true,S.tier>=0,true)}</div>
            <div class="wallet-plan-row">
                <div><small>Balance</small><h2>${S.balance.toFixed(2).split('.')[0]}<span class="dec">.${S.balance.toFixed(2).split('.')[1]}</span><small> P</small></h2></div>
                <div class="wallet-bal-r"><small>${S.tier<0?'Standard':`${TI[S.tier].name} · ${TI[S.tier].free?'0.00 P':TI[S.tier].price.toFixed(2)+' P/mo'}`}</small><button class="pill${S.showTopup?'':' on'}" id="topupToggle" type="button" data-a="jumpTopup">${S.showTopup?'Hide top up':'+ Top up'}</button></div>
            </div>
            <div class="topup-drawer${S.showTopup?' open':''}" id="topupShelf" aria-hidden="${!S.showTopup}">
                <div class="topup-drawer-clip">
                    <div class="topup-drawer-inner">
                        <div class="topup-hdr">
                            <h3>Top up Pixelcoin</h3>
                            <small>Choose a minted coin</small>
                        </div>
                        <div class="topup-grid">${COIN_PACKS.map(pk=>`<div class="coin-card ${pk.fin}">
                            <div class="coin-stage">${pixelCoinMinted(pk)}</div>
                            <div class="coin-meta">
                                <div><b>+${pk.amount} P</b><small>${pk.label}</small></div>
                                <button class="pill${pk.fin==='gold'?' on':''}" type="button" data-a="topup" data-x="${pk.id}">Add</button>
                            </div>
                        </div>`).join('')}</div>
                    </div>
                </div>
            </div>
        </div>
        <div><h3>Receipts</h3>${S.rc.length?S.rc.map((r,i)=>`<button class="rc row" data-a="rc" data-x="${i}"><span><b>${r.n}</b><small>${r.date}, ${r.type}</small></span><b>${r.amt}</b></button>`).join(''):'<p class="mt">Selected cards and coin top-ups appear here as tickets.</p>'}</div>
    </div>
    <div class="cards-grid-wrap" style="margin-top:28px">
        <div class="ccar-hdr">
            <div><h3 style="font-size:18px;font-weight:300;letter-spacing:.04em;color:#e5e5e5">Choose a card</h3><small>Core Pixelcoin finishes · Quartz is free</small></div>
            <div class="ccar-ctrl">
                <button class="ccar-btn" type="button" data-a="ccPrev" aria-label="Previous card">‹</button>
                <span class="ccar-count" id="ccCount">${cPos+1} / ${TI.length}</span>
                <button class="ccar-btn" type="button" data-a="ccNext" aria-label="Next card">›</button>
            </div>
        </div>
        <div class="ccar-vp">
            <div class="ccar-track" id="ccTrack" style="transform:translate3d(calc(-${cPos} * (min(380px,84%) + 22px)),0,0)">${TI.map((t,i)=>{const owned=S.owned.includes(i);return `<div class="tc${i===cPos?' cur':''}" data-a="ccGo" data-x="${i}">
                <div class="card-pedestal" style="--rim:${t.rim}">${renderMetalCard(t,false,owned,S.tier===i)}</div>
            </div>`}).join('')}</div>
        </div>
        <div class="ccar-dots">${TI.map((t,i)=>`<button class="ccar-dot${i===cPos?' on':''}" type="button" data-a="ccGo" data-x="${i}" aria-label="Show ${t.name}"></button>`).join('')}</div>
        <div class="ccar-summary" id="ccPlanBar">${renderCarouselPlanBar(cPos)}</div>
    </div>`;
}
