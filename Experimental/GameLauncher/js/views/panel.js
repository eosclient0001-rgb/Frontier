// Shelf — Updates slide-over drawer (Alerts, Roadmap, Patch notes)
import { $, S, RM, PN } from '../data.js';

export function pnl(){
    const n=S.al.filter(a=>a.u).length;let b;
    if(S.pt==0)b=(n?'<button class="lnk" data-a="rd">Mark all read</button>':'')+S.al.map(a=>`<div class="al${a.u?' u':''}"><b>${a.t}</b><p>${a.d}</p>${a.a&&S.upd?'<button class="pill" data-a="upd">Update now</button>':''}</div>`).join('');
    else if(S.pt==1)b=['In progress','Planned'].map(g=>`<small class="gl">${g}</small>`+RM.map((r,i)=>r[0]==g?`<div class="al row"><b>${r[1]}</b><button class="vt${S.votes[i]?' on':''}" data-a="vote" data-x="${i}">♥ ${r[2]+(S.votes[i]?1:0)}</button></div>`:'').join('')).join('');
    else b=PN.map(p=>`<div class="al"><b>Version ${p[0]}</b>${S.ver==p[0]?' <em>Installed</em>':p[0]=='1.4.2'?' <em>Pending</em>':''}<p>${p[1]}</p></div>`).join('');
    $('#pn').innerHTML=`<div class="ph"><button class="x" data-a="pn" aria-label="Close">×</button><h2>Updates</h2><small>Alerts, roadmap &amp; notes</small></div><div class="pbd">${b}</div><div class="pt">${['Alerts','Roadmap','Patch notes'].map((t,i)=>`<button class="${S.pt==i?'on':''}" data-a="pt" data-x="${i}">${t}</button>`).join('')}</div>`;
}
