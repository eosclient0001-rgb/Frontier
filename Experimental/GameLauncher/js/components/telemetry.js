// Shelf — Transfer Speed live threshold graph & hairline progress bar
import { S, TARGET_MBPS } from '../data.js';

export const renderTBar=()=>`<div class="tbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="tbar-rail"><span class="tbar-pip" style="left:25%"></span><span class="tbar-pip" style="left:50%"></span><span class="tbar-pip" style="left:75%"></span><div class="tbar-fill"><span class="tbar-thumb"></span></div></div></div>`;

export function seedHist(len=56){
    const arr=[];let p=0;
    for(let i=0;i<len;i++){
        p+=0.34;
        const v=0.98+Math.sin(p)*0.44+Math.sin(p*0.41)*0.24+(Math.sin(i*1.9)*0.16);
        arr.push(+Math.max(0.24,Math.min(1.88,v)).toFixed(2));
    }
    return arr;
}

export function renderDownloadGraph(samples){
    const W=960,H=220,PT=10,PB=8,IH=H-PT-PB;
    const MAX_RATE=2.0; // MB/s scale (0 -> 2.0 MB/s; dashed limit at 1.0 MB/s midpoint)
    const yOf=v=>+(PT+IH*(1-Math.max(0.04,Math.min(MAX_RATE,v))/MAX_RATE)).toFixed(1);
    const ty=yOf(TARGET_MBPS);
    const step=samples.length>1?W/(samples.length-1):W;
    const pts=samples.map((v,i)=>[+(i*step).toFixed(1),yOf(v),v]);

    let bands='',segs='',dots='';
    for(let i=0;i<pts.length-1;i++){
        const a=pts[i],b=pts[i+1];
        const aAbove=a[2]>=TARGET_MBPS,bAbove=b[2]>=TARGET_MBPS;
        if(aAbove===bAbove){
            const col=aAbove?'#f5f5f5':'#f5b731';
            const sw=aAbove?'1.7':'1.55';
            if(aAbove) bands+=`<rect x="${a[0]}" y="${a[1]}" width="${Math.max(1.2,b[0]-a[0])}" height="${Math.max(1,PT+IH-a[1])}" fill="#ffffff0c"/>`;
            segs+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
        } else {
            const t=(TARGET_MBPS-a[2])/(b[2]-a[2]);
            const mx=+(a[0]+(b[0]-a[0])*t).toFixed(1);
            const col1=aAbove?'#f5f5f5':'#f5b731';
            const col2=bAbove?'#f5f5f5':'#f5b731';
            if(aAbove) bands+=`<rect x="${a[0]}" y="${a[1]}" width="${Math.max(1.2,mx-a[0])}" height="${Math.max(1,PT+IH-a[1])}" fill="#ffffff0c"/>`;
            if(bAbove) bands+=`<rect x="${mx}" y="${b[1]}" width="${Math.max(1.2,b[0]-mx)}" height="${Math.max(1,PT+IH-b[1])}" fill="#ffffff0c"/>`;
            segs+=`<line x1="${a[0]}" y1="${a[1]}" x2="${mx}" y2="${ty}" stroke="${col1}" stroke-width="1.6" stroke-linecap="round"/>`;
            segs+=`<line x1="${mx}" y1="${ty}" x2="${b[0]}" y2="${b[1]}" stroke="${col2}" stroke-width="1.6" stroke-linecap="round"/>`;
            dots+=`<circle cx="${mx}" cy="${ty}" r="3.4" fill="${bAbove?'#f5f5f5':'#f5b731'}"/>`;
        }
    }
    const last=pts[pts.length-1];
    const headCol=last[2]>=TARGET_MBPS?'#f5f5f5':'#f5b731';
    const pulseDot=`<circle cx="${last[0]}" cy="${last[1]}" r="6.5" fill="${headCol}" opacity=".22"/><circle cx="${last[0]}" cy="${last[1]}" r="3.4" fill="${headCol}"/>`;

    return `<div class="graph-wrap">
        <svg class="graph-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Live transfer speed graph">
            ${bands}
            <line x1="0" y1="${ty}" x2="${W}" y2="${ty}" stroke="#ffffff38" stroke-dasharray="8 8" stroke-width="1.2" vector-effect="non-scaling-stroke"/>
            ${segs}${dots}${pulseDot}
        </svg>
        <div class="graph-y"><span>2 MB/s</span><span>1.5 MB/s</span><span>1 MB/s</span><span>512 KB/s</span><span>0 KB/s</span></div>
    </div>
    <div class="graph-x"><span>-18s</span><span>-15s</span><span>-12s</span><span>-9s</span><span>-6s</span><span>-3s</span><span>Now</span></div>`;
}
