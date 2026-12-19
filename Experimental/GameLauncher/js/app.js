// Shelf — Application orchestrator, action handlers, download loop & bootstrap
import { $, $$, pd, S, TI, DRIVES, COIN_PACKS, getFile, fileDiskMb, syncToCore } from './data.js';
import { bc } from './components/icons.js';
import { renderDownloadGraph, seedHist } from './components/telemetry.js';
import { toast, slideToPage, syncCardCarousel, toggleTopupDrawer, bindCardTilt } from './animations.js';
import { hdr, lib } from './views/library.js';
import { dlv, prog } from './views/downloads.js';
import { wal } from './views/wallet.js';
import { pfv } from './views/profile.js';
import { pnl } from './views/panel.js';

let launchTimer;

function renderAll() {
    hdr();
    lib();
    dlv();
    wal();
    pfv();
    pnl();
    if (S.dl) prog();
}
const R = renderAll;

function fin(){
    const {kind,fileId,dest}=S.dl;S.dl=0;
    const f=getFile(fileId);
    f.dir=dest;f.err=0;
    if(kind==='install'){f.inst=1;S.al.unshift({t:f.name+' installed',d:`Installed to ${dest}.`,u:1});toast(f.name+' installed')}
    else if(kind==='retry'){f.inst=1;f.upd=0;S.al.unshift({t:f.name+' repaired',d:`Verified at ${dest}.`,u:1});toast(f.name+' repaired')}
    else{f.upd=0;f.ver=f.nextVer;S.al.unshift({t:f.name+' updated to '+f.nextVer,d:`Saved to ${dest}.`,u:1});toast('Updated '+f.name)}
    if(f.id==='core')syncFromCore();
    R();
}

function tick(){
    const d=S.dl;
    if(d){
        if(!d.pz){
            S.wavePhase+=0.48;
            // Oscillate naturally between ~420 KB/s (0.41 MB/s) and ~1.72 MB/s so line visibly flips yellow/white across limit
            const raw=1.02+Math.sin(S.wavePhase)*0.48+Math.sin(S.wavePhase*0.37)*0.22+(Math.random()-0.5)*0.18;
            d.sp=Math.max(0.28,Math.min(1.88,raw));
            d.done=Math.min(d.tot,d.done+d.sp*0.95); // scaled demo pacing so 380 MB completes in a reasonable demo window
            S.hist=[...S.hist,d.sp].slice(-56);
            if(d.done>=d.tot)return fin();
        }
        prog();
        const mount=$('#dlGraphMount');
        if(mount)mount.innerHTML=renderDownloadGraph(S.hist);
    }
    if(S.run){const s=Math.floor((Date.now()-S.run)/1e3),t=pd(Math.floor(s/60))+':'+pd(s%60);$$('.run-tm').forEach(e=>e.textContent=t)}
}

function lch() {
    if (S.lt) return;
    clearTimeout(launchTimer);
    S.lt = 1;
    lib();
    launchTimer = setTimeout(() => { S.lt = 0; S.run = Date.now(); R(); toast('Autospace is running.'); }, 650);
}

function stop() {
    clearTimeout(launchTimer);
    const s = (Date.now() - S.run) / 1e3;
    S.min += Math.max(1, Math.round(s / 60));
    S.sess++;
    S.run = 0;
    R();
    toast('Session saved.');
}

function pay(o){
    toast('Updating Pixelcoin wallet');
    setTimeout(()=>{
        o.ok();const d=new Date(),id=10000+Math.floor(Math.random()*89999);
        S.rc.unshift({id,n:o.n,code:o.code,type:o.type,amt:o.p.toFixed(2)+' P',date:d.toLocaleDateString('en-GB'),time:pd(d.getHours())+':'+pd(d.getMinutes())});
        R();A.rc(0);
    },520);
}

const A={
    go(v){slideToPage(v)},
    demoState(mode){
        S.dl=0;
        if(mode==='ready'){S.inst=1;S.upd=0;S.err=0;}
        else if(mode==='update'){S.inst=1;S.upd=1;S.err=0;S.al.unshift({t:'Update 1.4.2 available',d:'120 MB · camera presets and sync fixes.',u:1,a:1});}
        else if(mode==='error'){S.inst=1;S.upd=1;S.err=1;}
        syncToCore();R();
    },
    selFile(id){S.selFile=id;dlv()},
    promptDl(spec){
        const [fileId,kind]=spec.includes(':')?spec.split(':'):[spec,'update'];
        const f=getFile(fileId);
        S.selFile=f.id;
        const tot=kind==='install'?f.baseMb:(f.updMb||f.baseMb);
        const title=kind==='install'?`Install ${f.name}`:kind==='retry'?`Repair ${f.name}`:`Update ${f.name}`;
        S.pendDl={fileId:f.id,kind,tot,dest:f.dir};
        $('#md').innerHTML=`<div class="bk" data-a="cm"></div><div class="sheet">
            <h3 class="md-title">${title}</h3>
            <p class="md-copy">${tot} MB download · choose where to install on your PC.</p>
            <label class="md-lbl" for="dlDirIn">Install folder</label>
            <input id="dlDirIn" class="dir-input" type="text" value="${f.dir}">
            <div class="dir-opts">${DRIVES.map(dr=>{const full=dr.path+f.sub;return `<button type="button" class="dir-opt${f.dir===full?' on':''}" data-a="pickDrive" data-x="${full}"><span>${full}</span><small>${dr.free}</small></button>`}).join('')}</div>
            <div class="bt"><button class="pay" data-a="confirmDl">Start download</button><button class="ghost" data-a="cm">Cancel</button></div>
        </div>`;
        $('#md').classList.add('on');
    },
    pickDrive(path){
        if(!S.pendDl)return;
        S.pendDl.dest=path;
        const inp=$('#dlDirIn');if(inp)inp.value=path;
        $$('.dir-opt').forEach(b=>b.classList.toggle('on',b.dataset.x===path));
    },
    confirmDl(){
        if(!S.pendDl)return;
        const inp=$('#dlDirIn');
        const dest=(inp&&inp.value.trim())||S.pendDl.dest;
        const {fileId,kind,tot}=S.pendDl;
        const f=getFile(fileId);
        S.pendDl=null;A.cm();
        f.err=0;f.dir=dest;S.selFile=f.id;
        if(f.id==='core')syncFromCore();
        S.wavePhase=56*0.34;
        S.dl={fileId:f.id,kind,tot,done:0,sp:kind==='install'?0.85:0.92,dest};
        S.hist=seedHist(56);
        if($('#pn').classList.contains('on'))A.pn();
        R();A.go('dl');toast(`Downloading ${f.name} → ${dest}`);
    },
    ins(){A.promptDl('core:install')},
    upd(){A.promptDl('core:update')},
    retry(){A.promptDl('core:retry')},
    verify(id){
        const f=getFile(id||'core');if(!f.inst)return;
        f.err=0;if(f.id==='core')syncFromCore();
        S.al.unshift({t:`${f.name} verified`,d:`${f.name} v${f.ver} passed integrity check.`,u:1});
        R();toast(`${f.name} verified — 0 issues`);
    },
    repair(id){
        const f=getFile(id||'core');
        f.err=0;if(f.id==='core')syncFromCore();
        S.al.unshift({t:`${f.name} repaired`,d:`Replaced corrupted manifest for ${f.name}.`,u:1});
        R();toast(`${f.name} repaired`);
    },
    moveDir(id){
        const f=getFile(id||'core');
        f.dir=f.dir.startsWith('C:')?'D:\\Shelf\\Autospace'+f.sub:'C:\\Games\\Autospace'+f.sub;
        if(f.id==='core')syncFromCore();
        R();toast(`Moved ${f.name} to ${f.dir}`);
    },
    openDir(id){const f=getFile(id||'core');toast('Opened '+f.dir)},
    askUninstall(id){
        const f=getFile(id||'core'),mb=fileDiskMb(f);
        $('#md').innerHTML=`<div class="bk" data-a="cm"></div><div class="sheet"><h3 class="md-title">Uninstall ${f.name}?</h3><p class="md-copy">Removes ${f.name} v${f.ver} from <span class="dl-path">${f.dir}</span> and frees <b>${mb} MB</b>. Saves stay in your Shelf profile.</p><div class="bt"><button class="danger-btn" data-a="doUninstall" data-x="${f.id}">Uninstall</button><button class="ghost" data-a="cm">Cancel</button></div></div>`;
        $('#md').classList.add('on');
    },
    doUninstall(id){
        const f=getFile(id||'core'),freed=fileDiskMb(f);
        f.inst=0;f.upd=0;f.err=0;f.ver='1.4.1';
        if(f.id==='core'){S.run=0;S.lt=0;syncFromCore();}
        if(S.dl&&S.dl.fileId===f.id)S.dl=0;
        S.al.unshift({t:`${f.name} uninstalled`,d:`Freed ${freed} MB. Reinstall anytime.`,u:1});
        A.cm();R();toast(`Uninstalled ${f.name} — freed ${freed} MB`);
    },
    pz(){S.dl.pz=!S.dl.pz;R()},cx(){S.dl=0;R()},lch,stop,
    pn(){$('#pn').classList.toggle('on');$('#sc').classList.toggle('on');pnl()},
    pt(x){S.pt=+x;pnl()},rd(){S.al.forEach(a=>a.u=0);hdr();pnl()},vote(i){S.votes[i]=!S.votes[i];pnl()},
    card0(){A.go('wl')},
    jumpTopup(){toggleTopupDrawer()},
    topup(id){
        const pk=COIN_PACKS.find(c=>c.id===id);if(!pk)return;
        pay({
            n:`+${pk.amount} P ${pk.label}`,
            code:pk.fin==='gold'?'GLD':'HLO',
            type:'Top-up, Pixelcoin',
            p:pk.amount,
            ok(){
                S.balance=+(S.balance+pk.amount).toFixed(2);
                S.al.unshift({t:`+${pk.amount} P topped up`,d:`${pk.label} coin (№ ${pk.serial}) added to balance.`,u:1});
            }
        });
    },
    ccPrev(){A.ccGo((S.cardIdx-1+TI.length)%TI.length)},
    ccNext(){A.ccGo((S.cardIdx+1)%TI.length)},
    ccGo(i){syncCardCarousel(i)},
    card(i){
        i=+i;S.cardIdx=i;
        if(S.tier==i)return toast(TI[i].name+' is active');
        if(S.owned.includes(i)){S.tier=i;R();return toast('Equipped '+TI[i].name+' card');}
        const t=TI[i];
        if(t.free){S.owned.push(i);S.tier=i;R();return toast('Claimed free '+t.name+' card');}
        if(S.balance<t.price)return toast('Insufficient Pixelcoin balance');
        const kindTxt='Card, monthly';
        pay({n:t.name+' card',code:t.code.split(' · ')[1],type:kindTxt,p:t.price,ok(){S.balance=+(S.balance-t.price).toFixed(2);S.owned.push(i);S.tier=i;S.al.unshift({t:t.name+' card purchased',d:`Assigned to ${S.profile.name} (${S.profile.uid}).`,u:1})}});
    },
    rc(i){const r=S.rc[+i];$('#md').innerHTML=`<div class="bk" data-a="cm"></div><div class="sheet"><div class="tk"><div class="tkt"><small>Ticket number</small><h3>SH${r.id}</h3><div class="od"><div><b>PC</b><small>Pixelcoin</small></div><span>→</span><div><b>${r.code}</b><small>${r.n}</small></div></div><div class="g3">${[['Time',r.time],['Type',r.type.split(',')[0]],['Status','Paid'],['Date',r.date],['Amount',r.amt],['Order','#'+r.id]].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div></div><div class="perf"></div><div class="tkb">${bc(r.id)}</div></div><div class="bt"><button class="pay" data-a="sv">Save</button><button class="ghost" data-a="cm">Close</button></div></div>`;$('#md').classList.add('on')},
    togglePref(k){S.prefs[k]=!S.prefs[k];pfv();toast((S.prefs[k]?'Enabled ':'Disabled ')+({cloud:'Cloud saves',autoUpd:'Auto-update',startup:'Launch on startup',keepSaves:'Keep saves'}[k]||k))},
    editProfile(){
        const p=S.profile;
        $('#md').innerHTML=`<div class="bk" data-a="cm"></div><div class="sheet">
            <h3 class="md-title">Edit profile</h3>
            <p class="md-copy">Update your display name and handle on Shelf.</p>
            <label class="md-lbl" for="pfNameIn">Display name</label>
            <input id="pfNameIn" class="dir-input" type="text" value="${p.name}">
            <label class="md-lbl" for="pfHandleIn">Handle</label>
            <input id="pfHandleIn" class="dir-input" type="text" value="${p.handle}">
            <div class="bt"><button class="pay" data-a="saveProfile">Save</button><button class="ghost" data-a="cm">Cancel</button></div>
        </div>`;
        $('#md').classList.add('on');
    },
    saveProfile(){
        const n=$('#pfNameIn'),h=$('#pfHandleIn');
        if(n&&n.value.trim())S.profile.name=n.value.trim().slice(0,28);
        if(h&&h.value.trim()){const raw=h.value.trim();S.profile.handle=(raw.startsWith('@')?raw:'@'+raw).slice(0,24);}
        A.cm();wal();pfv();toast('Profile updated');
    },
    cm(){$('#md').classList.remove('on')},sv(){toast('Receipt saved');A.cm()}
};

document.addEventListener('click', e => {
    const target = e.target.closest('[data-a]');
    if (target && A[target.dataset.a]) A[target.dataset.a](target.dataset.x);
});
document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.dl-pkg[data-a="selFile"]')) {
        e.preventDefault();
        A.selFile(e.target.dataset.x);
    }
});

bindCardTilt();
renderAll();
setInterval(tick, 320);

export { A, renderAll, tick };
