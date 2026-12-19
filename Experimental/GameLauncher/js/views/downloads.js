// Shelf — Downloads view & live Transfer Speed progress updater
import { $, $$, S, TARGET_MBPS, getFile, fileDiskMb } from '../data.js';
import { iconTick, iconWarn, iconErr, icoArrow, fmtRate, fmtRateText } from '../components/icons.js';
import { renderTBar, renderDownloadGraph, seedHist } from '../components/telemetry.js';

export function renderFileRow(f,isActiveDl){
    const isSel=S.selFile===f.id;
    const mb=fileDiskMb(f);
    let ico=iconTick(),sub=`${f.tag} · ${mb} MB on PC`,right='<small>Up to date</small>';
    if(isActiveDl){
        ico=iconWarn();
        sub=`${S.dl.kind==='update'?'Updating':'Installing'} · ${S.dl.tot} MB`;
        right='<small id="dlPctMini">0%</small>';
    } else if(f.err){
        ico=iconErr();
        sub=`Checksum failed · ${mb} MB on PC`;
        right=`<button class="pill" data-a="promptDl" data-x="${f.id}:retry">Retry, ${f.updMb||f.baseMb} MB</button>`;
    } else if(f.upd){
        ico=iconWarn();
        sub=`Update ${f.nextVer} ready · ${f.updMb} MB · ${mb} MB on PC`;
        right=`<button class="pill on" data-a="promptDl" data-x="${f.id}:update">Update, ${f.updMb} MB</button>`;
    } else if(!f.inst){
        ico=iconWarn();
        sub=`Not installed · ${f.baseMb} MB required`;
        right=`<button class="pill on" data-a="promptDl" data-x="${f.id}:install">Install, ${f.baseMb} MB</button>`;
    }
    const ops=(f.inst&&!isActiveDl)?`<div class="dl-ops">
        <button class="pill" data-a="verify" data-x="${f.id}">Verify files</button>
        ${f.err?`<button class="pill" data-a="repair" data-x="${f.id}">Repair</button>`:''}
        <button class="pill" data-a="moveDir" data-x="${f.id}">Move folder</button>
        <button class="pill" data-a="openDir" data-x="${f.id}">Open folder</button>
        <span class="spacer"></span>
        <button class="pill danger" data-a="askUninstall" data-x="${f.id}">Uninstall</button>
    </div>`:'';
    return `<div class="dl-pkg${isSel?' sel':''}" data-a="selFile" data-x="${f.id}" role="button" tabindex="0">
        <div class="dl-pkg-top">
            <div class="dl-pkg-l">${ico}<div><b>${f.name} ${f.inst?`<small style="display:inline;color:#6f6f6f">v${f.ver}</small>`:''}${isSel?'<span class="dl-sel-tag">Selected</span>':''}</b><small>${sub}</small><span class="dl-path">${f.dir}</span></div></div>
            <div class="dl-pkg-r">${right}</div>
        </div>
        ${ops}
    </div>`;
}

export function dlv(){
    const d=S.dl;
    const totalMb=S.files.reduce((a,f)=>a+fileDiskMb(f),0);
    const listHtml=`<div class="dl-files">
        <div class="dl-files-hdr"><span><b>${S.files.length} files</b> · Click any file to inspect in cards above</span><span>Total on PC: <b>${totalMb} MB</b></span></div>
        ${S.files.map(f=>renderFileRow(f,Boolean(d&&d.fileId===f.id))).join('')}
    </div>`;

    if(d){
        const f=getFile(d.fileId);
        const curRate=d.pz?0:d.sp;
        const rt=fmtRate(curRate);
        const samples=S.hist.length>=2?S.hist:seedHist(56);
        const aboveCnt=samples.filter(v=>v>=TARGET_MBPS).length;
        const belowCnt=samples.length-aboveCnt;
        $('#dl').innerHTML=`<div class="v-head"><h2 class="ttl">Downloads</h2></div>
        <div class="dl-shell">
            <div class="dl-pillbar">
                <span class="dl-chip on">1 Active · ${f.name}</span>
                <span class="dl-chip">${d.tot} MB</span>
                <span class="dl-chip">1.0 MB/s Limit</span>
                <span class="dl-chip">${d.kind==='update'?'v'+f.nextVer:'v'+f.ver}</span>
            </div>
            <div class="dl-dual">
                <div class="dl-statbox">
                    <div class="dl-statbox-l">${iconTick()}<div><span class="dl-statbox-lbl">Above limit</span><div class="dl-statbox-sub">${f.name}</div></div></div>
                    <span class="dl-statbox-num" id="dlAboveCnt">${aboveCnt}</span>
                </div>
                <div class="dl-statbox">
                    <div class="dl-statbox-l">${iconErr()}<div><span class="dl-statbox-lbl">Below limit</span><div class="dl-statbox-sub">${d.dest}</div></div></div>
                    <span class="dl-statbox-num" id="dlBelowCnt">${belowCnt}</span>
                </div>
            </div>
            <div class="graph-card">
                <div class="graph-head">
                    <div>
                        <div class="graph-title"><span>Transfer Speed</span></div>
                        <div class="graph-big" id="dlBigRate">${rt.val}<span class="dec">${rt.dec}</span><span class="unit">${rt.unit}</span></div>
                    </div>
                    <div class="graph-head-r">
                        <button class="pill" data-a="pz">${d.pz?'Resume':'Pause'}</button>
                        <button class="pill" data-a="cx">Cancel</button>
                        <span class="graph-arrow-btn" aria-hidden="true">${icoArrow()}</span>
                    </div>
                </div>
                <div>
                    <div class="graph-target-row"><span>Installing to <span class="dl-path">${d.dest}</span></span><span id="dlStatusChip">&gt;1.0 MB/s · ${d.pz?'Paused':curRate>=TARGET_MBPS?'Above':'Below'}</span></div>
                    <div id="dlGraphMount">${renderDownloadGraph(samples)}</div>
                    <div class="graph-legend">
                        <div class="graph-legend-l">
                            <span><i style="background:#f5f5f5"></i>Above limit</span>
                            <span><i style="background:#f5b731"></i>Below limit</span>
                        </div>
                        <span>Live · 320 ms</span>
                    </div>
                </div>
                ${renderTBar()}
                <div class="dl-stats">
                    <div><small>Speed</small><b id="d1">–</b></div>
                    <div><small>Downloaded</small><b id="d2">–</b></div>
                    <div><small>Remaining</small><b id="d3">–</b></div>
                    <div><small>Time left</small><b id="d4">–</b></div>
                </div>
            </div>
            ${listHtml}
        </div>`;
        prog();
        return;
    }

    const sf=getFile(S.selFile);
    const sfMb=fileDiskMb(sf);
    const sfIco=sf.err?iconErr():sf.upd||!sf.inst?iconWarn():iconTick();
    const sfStatus=sf.err?'Checksum error':sf.upd?`Update ${sf.nextVer} · ${sf.updMb} MB`:!sf.inst?`Not installed · ${sf.baseMb} MB req`:'Up to date';
    const sfIssueNum=sf.err?1:sf.upd?sf.updMb:!sf.inst?sf.baseMb:0;
    const sfIssueUnit=sf.err?'':sf.upd||!sf.inst?'MB':'';
    const sfIssueLbl=sf.err?'Error':sf.upd?'Update size':!sf.inst?'Install size':'Issues';
    const sfIssueSub=sf.err?`${sf.name} · repair needed`:sf.upd?`${sf.name} · v${sf.ver} → v${sf.nextVer}`:!sf.inst?`${sf.name} · ready to install`:`${sf.name} · all files verified`;

    $('#dl').innerHTML=`<div class="v-head"><h2 class="ttl">Downloads</h2></div>
    <div class="dl-shell">
        <div class="dl-pillbar">
            <span class="dl-chip on">${sf.name}</span>
            <span class="dl-chip">${sfMb} MB on PC</span>
            <span class="dl-chip">${sfStatus}</span>
            <span class="dl-chip">${sf.inst?'v'+sf.ver:'Uninstalled'}</span>
        </div>
        <div class="dl-dual">
            <div class="dl-statbox">
                <div class="dl-statbox-l">${sfIco}<div><span class="dl-statbox-lbl">File size on PC</span><div class="dl-statbox-sub">${sf.name} · ${sf.tag}</div></div></div>
                <span class="dl-statbox-num">${sfMb}<small>MB</small></span>
            </div>
            <div class="dl-statbox">
                <div class="dl-statbox-l">${sf.err?iconErr():sf.upd||!sf.inst?iconWarn():iconTick()}<div><span class="dl-statbox-lbl">${sfIssueLbl}</span><div class="dl-statbox-sub">${sfIssueSub}</div></div></div>
                <span class="dl-statbox-num">${sfIssueNum}${sfIssueUnit?`<small>${sfIssueUnit}</small>`:''}</span>
            </div>
        </div>
        ${listHtml}
    </div>`;
}

export function prog(){
    const d=S.dl,p=Math.min(100,d.done/d.tot*100),sp=d.pz?0:d.sp,eta=sp?Math.ceil((d.tot-d.done)/sp)+' s':'Paused',set=(s,v)=>{const e=$(s);if(e)e.textContent=v},setAll=(s,v)=>$$(s).forEach(e=>e.textContent=v);
    setAll('.pp',Math.floor(p)+'%');
    setAll('.ps',sp?fmtRateText(sp):'Paused');
    set('#d1',sp?fmtRateText(sp):'Paused');
    set('#d2',d.done.toFixed(1)+' / '+d.tot+' MB');
    set('#d3',Math.max(0,d.tot-d.done).toFixed(1)+' MB');
    set('#d4',eta);
    set('#dlPctMini',Math.floor(p)+'%');
    const aboveCnt=S.hist.filter(v=>v>=TARGET_MBPS).length;
    set('#dlAboveCnt',String(aboveCnt));
    set('#dlBelowCnt',String(Math.max(0,S.hist.length-aboveCnt)));
    const below=d.pz||sp<TARGET_MBPS;
    $$('.tbar').forEach(b=>{b.classList.toggle('warn',below);b.setAttribute('aria-valuenow',String(Math.floor(p)));});
    $$('.tbar-fill').forEach(e=>e.style.width=p+'%');
    const big=$('#dlBigRate');
    if(big){const rt=fmtRate(sp);big.innerHTML=`${rt.val}<span class="dec">${rt.dec}</span><span class="unit">${rt.unit}</span>`;}
    const st=$('#dlStatusChip');
    if(st)st.textContent='>1.0 MB/s · '+(d.pz?'Paused':sp>=TARGET_MBPS?'Above':'Below');
}
