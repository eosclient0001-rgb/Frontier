// Shelf — Profile view
import { $, S, TI, fileDiskMb } from '../data.js';

export function pfv(){
    const p=S.profile,hrs=Math.round(S.min/60);
    const totalMb=S.files.reduce((a,f)=>a+fileDiskMb(f),0);
    const activeCard=S.tier<0?'Standard':TI[S.tier].name;
    const initials=p.name.trim().split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase()||'SH';
    const prefList=[
        ['cloud','Cloud saves','Sync Autospace progress across devices'],
        ['autoUpd','Auto-update Autospace','Stage verified updates in the background'],
        ['startup','Launch Shelf on startup','Start minimized to tray on Windows'],
        ['keepSaves','Keep saves on uninstall','Preserve local & profile saves']
    ];
    $('#pf').innerHTML=`<div class="v-head"><h2 class="ttl">Profile</h2></div>
    <div class="pf-shell">
        <div class="pf-hero">
            <div class="pf-id">
                <div class="pf-av" aria-hidden="true">${initials}</div>
                <div class="pf-meta">
                    <h3>${p.name}</h3>
                    <div class="pf-handle"><span class="pf-dot"></span><span>${p.handle}</span><span>·</span><span>${p.region}</span><span>·</span><span>Member since ${p.since}</span></div>
                </div>
            </div>
            <div class="dl-pkg-r">
                <button class="pill" data-a="card0">${activeCard} card</button>
                <button class="pill on" data-a="editProfile">Edit profile</button>
            </div>
        </div>
        <div class="dl-pillbar">
            <span class="dl-chip on">${S.sess} Runs</span>
            <span class="dl-chip">${hrs} Hours</span>
            <span class="dl-chip">${totalMb} MB Installed</span>
            <span class="dl-chip">${activeCard} · ${S.tier<0?'0.00 P':TI[S.tier].price.toFixed(2)+' P'}</span>
        </div>
        <div class="pf-grid">
            <div class="pf-card">
                <h4>Preferences</h4>
                ${prefList.map(([k,t,d])=>`<div class="pf-row"><div><b>${t}</b><small>${d}</small></div><button class="sw${S.prefs[k]?' on':''}" type="button" role="switch" aria-checked="${S.prefs[k]}" aria-label="${t}" data-a="togglePref" data-x="${k}"></button></div>`).join('')}
            </div>
            <div class="pf-card">
                <h4>Recent activity</h4>
                ${S.al.slice(0,5).map(a=>`<div class="pf-act-item"><div><b>${a.t}</b><small>${a.d}</small></div>${a.u?'<span class="pf-dot" style="margin-top:6px"></span>':''}</div>`).join('')}
            </div>
        </div>
    </div>`;
}
