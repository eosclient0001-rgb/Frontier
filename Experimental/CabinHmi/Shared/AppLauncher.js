// APP LAUNCHER
// 🧩 Android-style window chrome for the cabin HMIs: a paged home grid with widgets, a dock of favourites, an app app
//    tray with search, a recents shelf and a back/home/recents nav. Apps are plain DOM bodies hosted in the HMI's
//    own window slot (panel stack, sheet or full-bleed layer); the launcher owns icons, paging and transitions and
//    calls Present(App, Icon, Open) so the HMI can run its camera and scene effects for each app.

import { GlyphOf } from './AppGlyphs.js';

const Element = (Html) => { const Host = document.createElement('div'); Host.innerHTML = Html.trim(); return Host.firstChild; };

// Window zoom from the tapped icon to the host rect (and back). Both live in the same scaled display, so the
// client rects line up in visual pixels.
export function ZoomFromIcon(Host, Icon, Open = true, Duration = 460)
{
    if (!Host || !Icon) return;
    const A  = Icon.getBoundingClientRect(), B = Host.getBoundingClientRect();
    const Dx = A.left + A.width / 2 - (B.left + B.width / 2);
    const Dy = A.top + A.height / 2 - (B.top + B.height / 2);
    const Sx = Math.max(0.02, A.width / B.width), Sy = Math.max(0.02, A.height / B.height);
    const From = `translate(${Dx.toFixed(1)}px, ${Dy.toFixed(1)}px) scale(${Sx.toFixed(3)}, ${Sy.toFixed(3)})`;
    Host.getAnimations().forEach((Playing) => Playing.cancel());
    Host.animate(
        Open ? [{ transform: From, opacity: 0 }, { transform: 'none', opacity: 1 }]
             : [{ transform: 'none', opacity: 1 }, { transform: From, opacity: 0 }],
        { duration: Duration, easing: Open ? 'cubic-bezier(.2,.9,.25,1)' : 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
}

/**
 * @param {HTMLElement} Display - the fixed-size display host
 * @param {{ Apps: { Id, Name, Glyph, Tint?: [string, string], Blurb?: string }[],
 *           HomeIds: string[], DockIds: string[], Widgets?: HTMLElement[], Variant?: 'Line'|'Gloss'|'Flat',
 *           Cols?: number, PerPage?: number, NavStyle?: 'bar'|'rail', SearchPlaceholder?: string, TrayFoot?: string,
 *           Present?: (App, IconEl: HTMLElement|null, Open: boolean) => void,
 *           Announce?: (Html: string) => void }} Options
 */
export function MountLauncher(Display, Options)
{
    const {
        Apps, HomeIds, DockIds, Widgets = [], Variant = 'Line', Cols = 5, PerPage = Cols * 2,
        NavStyle = 'bar', SearchPlaceholder = 'Search apps', TrayFoot = 'All apps',
        Present = () => {}, Announce = () => {},
    } = Options;

    const ById = new Map(Apps.map((App) => [App.Id, App]));
    let Current = null;                                     // the app in the window slot
    const Running = [];                                     // recents order, most recent last

    // ------------------------------------------------------------------ DOM
    const Root = Element(`<div class="LRoot L${Variant} ${NavStyle === 'rail' ? 'LRail' : ''}">
        <div class="LScrim"></div>
        <div class="LHome"><div class="LPager"></div><div class="LDots"></div></div>
        <div class="LTray">
            <div class="LTrayBar">
                <label class="LTrayFind">${GlyphOf('Search')}<input type="text" placeholder="${SearchPlaceholder}" spellcheck="false"></label>
                <button class="LTrayClose" aria-label="Close">${GlyphOf('Close')}</button>
            </div>
            <div class="LTrayGrid"></div>
            <div class="LTrayFoot">${TrayFoot}</div>
        </div>
        <div class="LRecents"><div class="LRecentRow"></div></div>
        <div class="LDock"></div>
        <nav class="LNav">
            <button data-nav="back" aria-label="Back">${GlyphOf('NavBack')}</button>
            <button data-nav="home" aria-label="Home">${GlyphOf('NavHome')}</button>
            <button data-nav="recents" aria-label="Recent apps">${GlyphOf('NavRecents')}</button>
        </nav>
        <i class="LHomeBar"></i>
    </div>`);
    Display.append(Root);
    const Pager     = Root.querySelector('.LPager');
    const Dots      = Root.querySelector('.LDots');
    const Dock      = Root.querySelector('.LDock');
    const Tray      = Root.querySelector('.LTray');
    const TrayGrid  = Root.querySelector('.LTrayGrid');
    const FindInput = Root.querySelector('.LTrayFind input');
    const Recents   = Root.querySelector('.LRecents');
    const RecentRow = Root.querySelector('.LRecentRow');

    // Icon press → open, unless the pager just dragged.
    let Dragged = 0;
    function IconOf(App)
    {
        const Button = Element(`<button class="LIcon" data-app="${App.Id}" data-ripple style="--TintA:${App.Tint[0]};--TintB:${App.Tint[1]}"><i class="LTile">${GlyphOf(App.Glyph)}</i><span>${App.Name}</span></button>`);
        Button.addEventListener('click', () => { if (performance.now() - Dragged > 240) OpenApp(App.Id, Button); });
        return Button;
    }

    // Home pages: widgets on page one, then icons chunked by PerPage.
    const HomeApps = HomeIds.map((Id) => ById.get(Id)).filter(Boolean);
    const Pages = [];
    for (let At = 0; At < HomeApps.length; At += PerPage) Pages.push(HomeApps.slice(At, At + PerPage));
    if (!Pages.length) Pages.push([]);
    Pages.forEach((Chunk, Page) =>
    {
        const Section = Element(`<section class="LPage"><div class="LGrid"></div></section>`);
        if (Page === 0 && Widgets.length)
        {
            const Strip = Element('<div class="LWidgets"></div>');
            Strip.append(...Widgets);
            Section.prepend(Strip);
        }
        const Grid = Section.querySelector('.LGrid');
        for (const App of Chunk) Grid.append(IconOf(App));
        Pager.append(Section);
        const Dot = Element('<i></i>');
        Dot.addEventListener('click', () => Pager.scrollTo({ left: Page * Pager.clientWidth, behavior: 'smooth' }));
        Dots.append(Dot);
    });
    if (Pages.length < 2) Dots.style.display = 'none';
    function RefreshDots()
    {
        const Page = Math.round(Pager.scrollLeft / Math.max(1, Pager.clientWidth));
        [...Dots.children].forEach((Dot, Index) => Dot.classList.toggle('On', Index === Page));
    }
    Pager.addEventListener('scroll', () => { Dragged = performance.now(); RefreshDots(); }, { passive: true });
    Pager.addEventListener('pointerdown', () => { Dragged = performance.now(); });
    RefreshDots();

    // Dock favourites + tray key.
    for (const Id of DockIds) { const App = ById.get(Id); if (App) Dock.append(IconOf(App)); }
    const TrayKey = Element(`<button class="LIcon LTrayKey" data-ripple aria-label="All apps"><i class="LTile">${GlyphOf('Tray')}</i><span>Apps</span></button>`);
    TrayKey.addEventListener('click', () => ShowTray(true));
    Dock.append(TrayKey);

    // Tray: every app, filtered by the search field.
    for (const App of Apps) TrayGrid.append(IconOf(App));
    FindInput.addEventListener('input', () =>
    {
        const Needle = FindInput.value.trim().toLowerCase();
        let Shown = 0;
        TrayGrid.querySelectorAll('.LIcon').forEach((Icon) =>
        {
            const Hit = !Needle || ById.get(Icon.dataset.app).Name.toLowerCase().includes(Needle);
            Icon.classList.toggle('Hidden', !Hit);
            if (Hit) Shown++;
        });
        TrayGrid.querySelector('.LTrayNone')?.remove();
        if (!Shown) TrayGrid.append(Element(`<div class="LTrayNone">No apps match “${FindInput.value.trim()}”.</div>`));
    });
    Root.querySelector('.LTrayClose').addEventListener('click', () => ShowTray(false));

    // ------------------------------------------------------------------ overlays
    function ShowTray(On)
    {
        Root.classList.toggle('TrayOpen', On);
        if (On)
        {
            ShowRecents(false);
            FindInput.value = '';
            FindInput.dispatchEvent(new Event('input'));
            setTimeout(() => FindInput.focus({ preventScroll: true }), 350);
        }
    }
    function ShowRecents(On)
    {
        Root.classList.toggle('RecentsOpen', On);
        if (On) { ShowTray(false); BuildRecents(); }
    }
    function BuildRecents()
    {
        RecentRow.replaceChildren();
        Recents.querySelector('.LRecentFoot')?.remove();
        Recents.querySelector('.LRecentsEmpty')?.remove();
        if (!Running.length)
        {
            Recents.append(Element('<div class="LRecentsEmpty">No recent apps</div>'));
            return;
        }
        for (const App of [...Running].reverse())
        {
            const Recent = Element(`<button class="LRecent" style="--TintA:${App.Tint[0]};--TintB:${App.Tint[1]}">
                <span class="LRecentShut">${GlyphOf('Close')}</span>
                <span class="LRecentTop">${GlyphOf(App.Glyph)}</span>
                <span class="LRecentBody"><b>${App.Name}</b><small>${App.Blurb || ''}</small></span>
            </button>`);
            Recent.addEventListener('click', (Press) =>
            {
                if (Press.target.closest('.LRecentShut')) { CloseApp(App.Id); if (!Running.length) ShowRecents(false); else BuildRecents(); return; }
                ShowRecents(false);
                ResumeApp(App);
            });
            RecentRow.append(Recent);
        }
        const Foot = Element('<div class="LRecentFoot"><button class="LClearAll" data-ripple>Close all</button></div>');
        Foot.querySelector('.LClearAll').addEventListener('click', () => { while (Running.length) CloseApp(Running[0].Id, true); ShowRecents(false); });
        Recents.append(Foot);
    }
    Root.querySelector('.LScrim').addEventListener('click', () => { ShowTray(false); ShowRecents(false); });

    // ------------------------------------------------------------------ apps
    function RefreshLive()
    {
        Root.querySelectorAll('.LIcon[data-app]').forEach((Icon) => Icon.classList.toggle('Live', Running.some((App) => App.Id === Icon.dataset.app)));
    }
    function IconFor(App)
    {
        return Dock.querySelector(`.LIcon[data-app="${App.Id}"]`) || Pager.querySelector(`.LIcon[data-app="${App.Id}"]`) || TrayGrid.querySelector(`.LIcon[data-app="${App.Id}"]`);
    }
    function OpenApp(Id, IconEl = null)
    {
        const App = ById.get(Id);
        if (!App || Current === App) { ShowTray(false); return; }
        ShowTray(false); ShowRecents(false);
        if (Current) Present(Current, null, false);
        Current = App;
        const At = Running.indexOf(App);
        if (At >= 0) Running.splice(At, 1);
        Running.push(App);
        Root.classList.add('AppsOpen');
        RefreshLive();
        Present(App, IconEl || IconFor(App), true);
    }
    function ResumeApp(App)
    {
        if (Current === App) return;
        if (Current) Present(Current, null, false);
        Current = App;
        const At = Running.indexOf(App);
        if (At >= 0) Running.splice(At, 1);
        Running.push(App);
        Root.classList.add('AppsOpen');
        RefreshLive();
        Present(App, IconFor(App), true);
    }
    function GoHome()
    {
        ShowTray(false); ShowRecents(false);
        if (!Current) return;
        Present(Current, IconFor(Current), false);
        Current = null;
        Root.classList.remove('AppsOpen');
        RefreshLive();
    }
    function CloseApp(Id, Quiet = false)
    {
        const App = ById.get(Id);
        const Slot = Running.indexOf(App);
        if (Slot >= 0) Running.splice(Slot, 1);
        if (Current === App)
        {
            Present(App, Quiet ? null : IconFor(App), false);
            Current = null;
            Root.classList.remove('AppsOpen');
        }
        RefreshLive();
    }
    function GoBack()
    {
        if (Root.classList.contains('TrayOpen')) { ShowTray(false); return; }
        if (Root.classList.contains('RecentsOpen')) { ShowRecents(false); return; }
        if (Current) CloseApp(Current.Id);
    }
    function ToggleRecents()
    {
        if (Root.classList.contains('RecentsOpen')) { ShowRecents(false); return; }
        if (!Running.length) { Announce('No recent apps'); return; }
        ShowRecents(true);
    }

    Root.querySelector('.LNav').addEventListener('click', (Press) =>
    {
        const Key = Press.target.closest('[data-nav]')?.dataset.nav;
        if (Key === 'back') GoBack();
        else if (Key === 'home') GoHome();
        else if (Key === 'recents') ToggleRecents();
    });
    window.addEventListener('keydown', (Press) => { if (Press.key === 'Escape') GoBack(); });

    return {
        Root, OpenApp, GoHome, GoBack, CloseApp, ResumeApp,
        ShowTray, ToggleRecents,
        get Current() { return Current; },
        get Running() { return [...Running]; },
        IconFor,
    };
}
