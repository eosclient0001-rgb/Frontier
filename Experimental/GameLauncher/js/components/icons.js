// Shelf — Status badges, Pixelcoin emblem, minted bullion coin SVGs, formatters & UI icons

export const iconTick=()=>`<span class="sico" aria-label="Downloaded"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#4fd96c"/><path d="M7.6 12.4l3 3 5.8-6.4" fill="none" stroke="#0a0a0a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
export const iconWarn=()=>`<span class="sico" aria-label="Update available"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#f5b731"/><path d="M12 7.2v6M12 16.4v.4" fill="none" stroke="#1b1404" stroke-width="2.2" stroke-linecap="round"/></svg></span>`;
export const iconErr=()=>`<span class="sico" aria-label="Error"><svg viewBox="0 0 24 24"><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" fill="#ef3838"/><path d="M12 9.2v4.6M12 16.9v.3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg></span>`;

export const pixelCoin=(tone='currentColor')=>`<svg viewBox="0 0 40 40" aria-hidden="true">
<path d="M12 3h16v3h3v3h3v3h3v16h-3v3h-3v3h-3v3H12v-3H9v-3H6v-3H3V12h3V9h3V6h3z" fill="${tone}" opacity=".16"/>
<path d="M13 3h14v2h3v3h2v3h3v2h2v14h-2v2h-3v3h-2v2h-3v3H13v-3h-3v-2H8v-3H5v-2H3V13h2v-2h3V8h2V5h3z" fill="none" stroke="${tone}" stroke-width="1.6"/>
<path d="M13 8h14v2h3v3h2v14h-2v3h-3v2H13v-2h-3v-3H8V13h2v-3h3z" fill="none" stroke="${tone}" stroke-width="1" opacity=".48"/>
<path d="M14 11h10v3h3v6h-3v3h-6v6h-4V11zm4 4v4h5v-4h-5z" fill="${tone}"/>
<rect x="27" y="10" width="2" height="2" fill="${tone}" opacity=".85"/>
<rect x="11" y="28" width="2" height="2" fill="${tone}" opacity=".6"/>
</svg>`;

export const bc=n=>{let x=0,o='';for(let i=0;i<46;i++){const w=1+(((n*(i+5)*37)>>3)%4);if(i%2==0)o+=`<rect x="${x}" width="${w}" height="64"/>`;x+=w+1}return `<svg viewBox="0 0 ${x} 64" preserveAspectRatio="none">${o}</svg>`};
export const fmtSplitPrice=p=>{const [whole,cents]=p.toFixed(2).split('.');return `${whole}<span class="dec">.${cents}</span><small> P</small>`};
export const fmtRate=mbps=>mbps<1?{val:String(Math.round(mbps*1024)),dec:'',unit:'KB/s'}:(()=>{const [w,dc]=mbps.toFixed(1).split('.');return {val:w,dec:'.'+dc,unit:'MB/s'}})();
export const fmtRateText=mbps=>mbps<1?`${Math.round(mbps*1024)} KB/s`:`${mbps.toFixed(1)} MB/s`;

export const icoArrow=()=>`<svg class="cv-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>`;
export const icoCard=()=>`<svg class="cv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18"/></svg>`;
export const icoDisk=()=>`<svg class="cv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 13h18"/><circle cx="7.5" cy="16" r="1" fill="currentColor" stroke="none"/></svg>`;
export const icoRuns=()=>`<svg class="cv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>`;
export const icoTime=()=>`<svg class="cv-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;

export function pixelCoinMinted(pack){
    const k=pack.id,isGold=pack.fin==='gold';
    let reeding='';
    for(let i=0;i<72;i++){
        const a=(i/72)*Math.PI*2;
        const x1=(100+Math.cos(a)*93.5).toFixed(2),y1=(100+Math.sin(a)*93.5).toFixed(2);
        const x2=(100+Math.cos(a)*98.5).toFixed(2),y2=(100+Math.sin(a)*98.5).toFixed(2);
        reeding+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isGold?'#5d420c':'#6e665c'}" stroke-width="1.35" opacity=".7"/>`;
    }
    const studs=isGold?'':[
        [36,68],[29,100],[36,132],[164,68],[171,100],[164,132]
    ].map(([cx,cy])=>`<circle cx="${cx}" cy="${cy}" r="3.4" fill="url(#cr-rim-${k})" stroke="#6b6154" stroke-width=".6"/><circle cx="${cx}" cy="${cy}" r="1.8" fill="#5aa866"/><circle cx="${cx-.5}" cy="${cy-.5}" r=".7" fill="#d8ffdc"/>`).join('');

    const defs=isGold?`
        <linearGradient id="cr-rim-${k}" x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stop-color="#f7df94"/><stop offset="28%" stop-color="#c99c38"/>
            <stop offset="52%" stop-color="#fff2bf"/><stop offset="76%" stop-color="#a87c1e"/><stop offset="100%" stop-color="#694b0e"/>
        </linearGradient>
        <linearGradient id="cr-face-${k}" x1="15%" y1="12%" x2="85%" y2="88%">
            <stop offset="0%" stop-color="#ecd07d"/><stop offset="36%" stop-color="#b88b2e"/>
            <stop offset="58%" stop-color="#f6df98"/><stop offset="100%" stop-color="#7c5914"/>
        </linearGradient>
        <radialGradient id="cr-sheen-${k}" cx="36%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#fff8d6" stop-opacity=".55"/><stop offset="48%" stop-color="#c89a34" stop-opacity="0"/><stop offset="100%" stop-color="#2a1b02" stop-opacity=".42"/>
        </radialGradient>
        <linearGradient id="cr-emb-${k}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff5c9"/><stop offset="55%" stop-color="#d8aa42"/><stop offset="100%" stop-color="#8b6416"/>
        </linearGradient>
    `:`
        <linearGradient id="cr-rim-${k}" x1="10%" y1="6%" x2="90%" y2="94%">
            <stop offset="0%" stop-color="#f6ecdf"/><stop offset="30%" stop-color="#cfc3b4"/>
            <stop offset="56%" stop-color="#fffaf2"/><stop offset="80%" stop-color="#a89d90"/><stop offset="100%" stop-color="#786e62"/>
        </linearGradient>
        <linearGradient id="cr-face-${k}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1a1d28"/><stop offset="22%" stop-color="#6ee7f2"/>
            <stop offset="38%" stop-color="#b794ff"/><stop offset="52%" stop-color="#ff9ad5"/>
            <stop offset="68%" stop-color="#ffe8a3"/><stop offset="82%" stop-color="#78f2ba"/><stop offset="100%" stop-color="#12141c"/>
        </linearGradient>
        <radialGradient id="cr-sheen-${k}" cx="48%" cy="62%" r="68%">
            <stop offset="0%" stop-color="#05060a" stop-opacity=".72"/><stop offset="52%" stop-color="#0e1018" stop-opacity=".18"/><stop offset="100%" stop-color="#ffffff" stop-opacity=".28"/>
        </radialGradient>
        <linearGradient id="cr-emb-${k}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="35%" stop-color="#c4f5ff"/>
            <stop offset="62%" stop-color="#e3c6ff"/><stop offset="85%" stop-color="#fff0bf"/><stop offset="100%" stop-color="#9be8ff"/>
        </linearGradient>
        <clipPath id="cr-clip-${k}"><circle cx="100" cy="100" r="65"/></clipPath>
    `;

    const inkDark=isGold?'#4b3406':'#f7f9ff';
    const inkRim=isGold?'#5d420a':'#5b5147';
    const holoSweep=isGold?'':`<g clip-path="url(#cr-clip-${k})"><g class="coin-holo-sweep"><rect x="10" y="10" width="180" height="180" fill="url(#cr-face-${k})" opacity=".42"/><polygon points="100,100 185,35 195,90" fill="#ffffff" opacity=".28"/><polygon points="100,100 15,165 5,110" fill="#82eaff" opacity=".26"/></g></g>`;

    const emblem=isGold
        ? `<g fill="url(#cr-emb-${k})" stroke="#6b4d0e" stroke-width=".9">
            <path d="M84 52h22l12 12-12 12H95v18H84V52zm11 9v7h8l3.5-3.5L103 61h-8z"/>
            <rect x="109" y="79" width="8" height="8" transform="rotate(45 113 83)"/>
            <rect x="74" y="69" width="6.5" height="6.5" transform="rotate(45 77.2 72.2)"/>
           </g>`
        : `<g>
            <path d="M100 47 L125 61 L125 89 L100 103 L75 89 L75 61 Z" fill="url(#cr-emb-${k})" stroke="#ffffff" stroke-width="1.4"/>
            <path d="M100 57 L115 66 L115 84 L100 93 L85 84 L85 66 Z" fill="#181c28" opacity=".78"/>
            <path d="M93 64h10l6 6-6 6h-5v10h-5V64zm5 4.5v3.5h4l1.8-1.8L102 68.5h-4z" fill="#ffffff"/>
           </g>`;

    return `<svg class="coin-mint" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
            ${defs}
            <path id="cr-top-${k}" d="M 24,100 A 76,76 0 1,1 176,100"/>
            <path id="cr-bot-${k}" d="M 30,108 A 72,72 0 0,0 170,108"/>
        </defs>
        <circle cx="100" cy="100" r="98" fill="url(#cr-rim-${k})"/>
        <g>${reeding}</g>
        <circle cx="100" cy="100" r="92" fill="none" stroke="${isGold?'#fff4c4':'#ffffff'}" stroke-width="1.1" opacity=".65"/>
        <circle cx="100" cy="100" r="89" fill="url(#cr-rim-${k})" stroke="${isGold?'#6c4e10':'#7e7468'}" stroke-width="1.2"/>
        <circle cx="100" cy="100" r="68" fill="${isGold?'#5c4009':'#6f665a'}"/>
        <circle cx="100" cy="100" r="65.5" fill="url(#cr-face-${k})"/>
        ${holoSweep}
        <circle cx="100" cy="100" r="65.5" fill="url(#cr-sheen-${k})"/>
        <circle cx="100" cy="100" r="65.5" fill="none" stroke="${isGold?'#fff3c2':'#f2f6ff'}" stroke-width=".9" opacity=".6"/>
        <text font-size="9.6" font-weight="500" letter-spacing="2.3" fill="${inkRim}" text-anchor="middle"><textPath href="#cr-top-${k}" startOffset="50%">${isGold?'PIXELCOIN · FINE 999.9':'PIXELCOIN · HOLO'}</textPath></text>
        <text font-size="10.2" font-weight="500" letter-spacing="2.6" fill="${inkRim}" text-anchor="middle"><textPath href="#cr-bot-${k}" startOffset="50%">2026</textPath></text>
        ${studs}
        ${emblem}
        <text x="100" y="114" text-anchor="middle" font-size="12.5" font-weight="600" letter-spacing="1.4" fill="${inkDark}">PIXELCOIN</text>
        <text x="100" y="128" text-anchor="middle" font-size="8.2" font-weight="500" letter-spacing="1.3" fill="${inkDark}" opacity=".78">№ ${pack.serial}</text>
        <text x="100" y="148" text-anchor="middle" font-size="16" font-weight="600" letter-spacing=".4" fill="${inkDark}">${pack.amount} P</text>
    </svg>`;
}
