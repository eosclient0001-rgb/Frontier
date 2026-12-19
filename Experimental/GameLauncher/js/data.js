// Shelf — Core constants, Pixelcoin catalog, state store & shared helpers

export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const f = n => Math.round(n).toLocaleString('en-US');
export const pd = n => String(n).padStart(2, '0');

export const PAGES = ['lib', 'dl', 'wl', 'pf'];

export const M='<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M0 100 45 0h17l38 100H78L54 38 22 100z"/><path d="M40 80 56 50l10 30z"/></svg>';

// Status icons: green tick (downloaded), yellow alert (update), red warning triangle (error)

export const TI=[
{
    name:'Quartz',code:'0000 · Qz',price:0.00,note:'Free · Clear glass',kind:'quartz',free:true,
    metal:'transparent',conic:'none',conicOp:'0',
    ink:'#f2f7ff',edge:'#ffffff52',spec:'#ffffff90',rail:'#dceaff',rim:'#c6e0ff',chipFill:'#e4efff',chipLine:'#18202c66'
},
{
    name:'Carbon',code:'0006 · C',price:2.99,note:'Mirror + storage',kind:'carbon',
    metal:'#060607',conic:'none',conicOp:'0',
    ink:'#eceef2',edge:'#ffffff2c',spec:'#ffffff4c',rail:'#8c929c',rim:'#6a707a',chipFill:'#b8bcc4',chipLine:'#0e1014aa'
},
{
    name:'Emerald',code:'0532 · Em',price:5.99,note:'Sync + priority',kind:'emerald',
    metal:'#03120a',conic:'none',conicOp:'0',
    ink:'#ebfff2',edge:'#5cf09448',spec:'#beffd660',rail:'#4fd96c',rim:'#34d96d',chipFill:'#a6f0be',chipLine:'#052611a8'
},
{
    name:'Amber',code:'0016 · Ab',price:9.99,note:'Early builds',kind:'neo',
    metal:'linear-gradient(138deg,#3a2006 0%,#1d0f03 52%,#0c0601 100%)',
    conic:'conic-gradient(from 24deg at 46% 52%,#140a02,#7a3f08,#221104,#b06010,#180b02,#5f3107,#140a02)',
    conicOp:'.76',ink:'#ffeed2',edge:'#f5a63844',spec:'#ffd89464',rail:'#f5a638',rim:'#d9861f',chipFill:'#f0c175',chipLine:'#261302aa'
},
{
    name:'Arctic',code:'0032 · Ar',price:14.99,note:'Frost sync',kind:'arctic',
    metal:'#04111c',conic:'none',conicOp:'0',
    ink:'#eefaff',edge:'#92e4ff4c',spec:'#d6f6ff66',rail:'#7ce8ff',rim:'#58d0f5',chipFill:'#bfefff',chipLine:'#062030aa'
},
{
    name:'Chrome',code:'0024 · Cr',price:19.99,note:'Private rooms',kind:'chrome',
    metal:'#aeb6c2',conic:'none',conicOp:'0',
    ink:'#111419',edge:'#f0f5fc6a',spec:'#ffffffc8',rail:'#e4eaf4',rim:'#cfd6e2',chipFill:'#dce1ea',chipLine:'#181b22aa'
}
];

export const STD_CARD={
    name:'Standard',code:'0000 · PC',
    metal:'linear-gradient(145deg,#181818 0%,#0f0f0f 55%,#070707 100%)',
    conic:'conic-gradient(from 180deg at 50% 50%,#0a0a0a,#222222,#0a0a0a,#1a1a1a,#0a0a0a)',
    conicOp:'.45',ink:'#e5e5e5',edge:'#ffffff20',spec:'#ffffff30',rail:'#d4d4d4',rim:'#ffffff40',chipFill:'#a3a3a3',chipLine:'#11111188'
};

export const TARGET_MBPS=1.0;

export const RM=[['In progress','Photo mode and replays',42],['In progress','Cross-save between devices',31],['In progress','Input calibration presets',18],['Planned','Team lobbies',39],['Planned','Mod workshop',27]];
export const PN=[['1.4.2','Camera presets, sync fixes, smaller install footprint.'],['1.4.1','New content pack, controller dead-zone options, stability fixes.']];
export const DRIVES=[
    {path:'C:\\Games\\Autospace',free:'184 GB free'},
    {path:'D:\\Shelf\\Autospace',free:'612 GB free'},
    {path:'E:\\FastSSD\\Autospace',free:'92 GB free'}
];

export const S={
    inst:1,upd:0,err:0,dl:0,run:0,lt:0,sess:219,min:8520,tier:0,dir:'C:\\Games\\Autospace',
    selFile:'core',pendDl:null,
    files:[
        {id:'core',name:'Autospace Core',tag:'Core engine',inst:1,ver:'1.4.1',nextVer:'1.4.2',upd:0,err:0,baseMb:240,updMb:120,nextMb:268,sub:'',dir:'C:\\Games\\Autospace'},
        {id:'hd-tex',name:'HD Texture Pack',tag:'Optional',inst:1,ver:'1.4.1',nextVer:'1.4.2',upd:1,err:0,baseMb:184,updMb:42,nextMb:206,sub:'\\Content\\Textures',dir:'C:\\Games\\Autospace\\Content\\Textures'},
        {id:'audio-bank',name:'Spatial Audio Bank',tag:'Optional',inst:1,ver:'1.4.1',nextVer:'1.4.1',upd:0,err:0,baseMb:64,updMb:0,nextMb:64,sub:'\\Content\\Audio',dir:'C:\\Games\\Autospace\\Content\\Audio'},
        {id:'shaders',name:'Telemetry & Shaders',tag:'Cache',inst:1,ver:'1.4.1',nextVer:'1.4.1',upd:0,err:1,baseMb:38,updMb:18,nextMb:38,sub:'\\Saved\\Shaders',dir:'C:\\Games\\Autospace\\Saved\\Shaders'}
    ],
    votes:{},rc:[],pt:0,ver:'1.4.1',hist:[],wavePhase:0,
    profile:{name:'Pilot One',handle:'@shelf-pilot',uid:'#SH-4082',region:'ZA · UTC+2',since:'Dec 2026'},
    balance:120.00,owned:[0],cardIdx:0,showTopup:false,
    prefs:{cloud:true,autoUpd:true,startup:false,keepSaves:true},
    al:[{t:'Autospace is installed',d:'Build 1.4.1 verified.',u:1}]
};

export const getFile = id => S.files.find(file => file.id === id) || S.files[0];
export const fileDiskMb = file => file.inst ? (file.ver === file.nextVer ? file.nextMb : file.baseMb) : 0;
export const pcDiskMb = () => S.inst ? (S.ver === '1.4.2' ? 268 : 240) : 0;
export const syncFromCore = () => { const c = getFile('core'); S.inst = c.inst; S.upd = c.upd; S.err = c.err; S.ver = c.ver; S.dir = c.dir; };
export const syncToCore = () => { const c = getFile('core'); c.inst = S.inst; c.upd = S.upd; c.err = S.err; c.ver = S.ver; c.dir = S.dir; };

export function activeMode() {
    if (S.err) return 'error';
    if (S.dl) return S.dl.kind === 'update' ? 'update' : 'downloading';
    if (S.upd) return 'update';
    if (!S.inst) return 'install';
    return 'ready';
}

export const COIN_PACKS=[
    {id:'p25',amount:25,label:'Fine Gold',serial:'PC0025',fin:'gold',note:'Starter bullion'},
    {id:'p50',amount:50,label:'Holo Edition',serial:'PC0050',fin:'holo',note:'Prismatic coin'},
    {id:'p100',amount:100,label:'Fine Gold',serial:'PC0100',fin:'gold',note:'Classic bullion'},
    {id:'p250',amount:250,label:'Holo Edition',serial:'PC0250',fin:'holo',note:'Collector coin'}
];
