// Shelf — Header badge & Library view (Autospace final card)
import { $, f, M, S, TI, activeMode, pcDiskMb } from '../data.js';
import { iconTick, iconWarn, iconErr, icoArrow, icoCard, icoDisk, icoRuns, icoTime } from '../components/icons.js';

export function hdr(){const n=S.al.filter(a=>a.u).length,b=$('#bl');n?b.setAttribute('data-n',n):b.removeAttribute('data-n')}

export function lib(){
    const d=(S.dl&&S.dl.fileId==='core')?S.dl:0;
    const mode=S.err?'error':d?(d.kind==='update'?'update':'downloading'):S.upd?'update':!S.inst?'install':'ready';
    let ico=iconTick(),stLabel='Downloaded';
    if(mode==='error'){ico=iconErr();stLabel='Error'}
    else if(mode==='update'){ico=iconWarn();stLabel=d?'Updating':'Update ready'}
    else if(mode==='downloading'){ico=iconWarn();stLabel='Downloading'}
    else if(mode==='install'){ico=iconWarn();stLabel='Not installed'}
    else if(S.run){ico=iconTick();stLabel='Running'}
    else if(S.lt){ico=iconWarn();stLabel='Starting'}

    const hrs=Math.round(S.min/60);
    const ver=S.inst?'v'+S.ver:'—';
    const diskMb=pcDiskMb();
    const diskTxt=diskMb?`${diskMb} MB`:'0 MB';
    const activeCard=S.tier<0?'Standard':TI[S.tier].name;
    const cardShort=S.tier<0?'STD':TI[S.tier].code.split(' · ')[1].toUpperCase();

    const fleet4=()=>`<div class="cv03-cluster">
        <div class="cv-03-box">
            <div><div class="cv-03-box-top">${icoRuns()}</div><div class="cv-03-lbl">Runs</div></div>
            <div class="cv-03-num">${S.sess}</div>
        </div>
        <div class="cv-03-box">
            <div><div class="cv-03-box-top">${icoTime()}</div><div class="cv-03-lbl">Hours</div></div>
            <div class="cv-03-num">${hrs}<small>h</small></div>
        </div>
        <div class="cv-03-box">
            <div><div class="cv-03-box-top">${icoDisk()}</div><div class="cv-03-lbl">Storage</div></div>
            <div class="cv-03-num">${diskMb}<small>MB</small></div>
        </div>
        <button class="cv-03-box" type="button" data-a="card0" aria-label="Change active card">
            <div><div class="cv-03-box-top">${icoCard()}${icoArrow()}</div><div class="cv-03-lbl">Card</div></div>
            <div class="cv-03-num" style="font-size:26px;font-weight:200">${cardShort}</div>
        </button>
    </div>`;

    const top=()=>`<div class="pcard-top"><span class="pcard-status">${ico}<span>${stLabel}</span></span><span class="pcard-ver">${ver}</span></div>`;

    $('#libStates').innerHTML=`
        <button class="${!S.upd&&!S.err?'on':''}" data-a="demoState" data-x="ready">Installed</button>
        <button class="${S.upd&&!S.err?'on':''}" data-a="demoState" data-x="update">Update 1.4.2</button>
        <button class="${S.err?'on':''}" data-a="demoState" data-x="error">Error</button>`;

    const act03=()=>{
        if(d) return `<div class="pg">${renderTBar()}<div class="pcard-act"><button class="pill" style="flex:1" data-a="pz">${d.pz?'Resume':'Pause'}</button><button class="pill" data-a="cx">Cancel</button></div></div>`;
        if(S.err) return `<div class="pcard-act"><button class="go-sm err" data-a="retry">Retry</button></div>`;
        if(S.lt) return `<div class="pcard-act"><button class="go-sm" disabled>Starting…</button></div>`;
        if(!S.inst) return `<div class="pcard-act"><button class="go-sm" data-a="ins">Install</button></div>`;
        if(S.run) return `<div class="pcard-act"><button class="go-sm stop" data-a="stop">Stop <small class="run-tm">00:00</small></button></div>`;
        if(S.upd) return `<div class="pcard-act"><button class="go-sm warn" data-a="upd">Update</button><button class="pill" data-a="lch">Play</button></div>`;
        return `<div class="pcard-act"><button class="go-sm" data-a="lch">Play</button></div>`;
    };

    $('#libg').innerHTML=`<article class="pcard cv-03">${top()}
        <div class="cv-03-hero">${M}<h3>AUTOSPACE</h3><span class="pcard-sub">${stLabel} · ${ver}</span></div>
        ${fleet4()}
        ${act03()}
    </article>`;
}
