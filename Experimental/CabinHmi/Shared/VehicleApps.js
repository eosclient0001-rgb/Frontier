// VEHICLE APPS
// 🧩 Shared, fully working vehicle apps for the cabin launchers. Each builder takes the HMI's wiring (live
//    readings, commands, the powertrain, announce) and returns { El, Step? } — DOM the HMI drops into its
//    window host, plus an optional per-frame step for live readouts. Styling lives in VehicleApps.css and skins
//    off the HMI's variables.

const Element = (Html) => { const Host = document.createElement('div'); Host.innerHTML = Html.trim(); return Host.firstChild; };

//------------------------------------------------------------------------------------------------------------------------
//                                                    SHARED CONTROLS
//------------------------------------------------------------------------------------------------------------------------

// Horizontal slider: <div class="VaSlider"><i class="VaFill"></i><i class="VaKnob"></i></div>, drag to Change(0..1).
function BindSlider(Slider, Ratio, Change)
{
    const Fill = Slider.querySelector('.VaFill'), Knob = Slider.querySelector('.VaKnob');
    const Apply = (Share, Fire = true) =>
    {
        Share = Math.min(1, Math.max(0, Share));
        Fill.style.width = `${Share * 100}%`;
        Knob.style.left  = `${Share * 100}%`;
        if (Fire) Change(Share);
    };
    const FromPointer = (Event) => { const Box = Slider.getBoundingClientRect(); Apply((Event.clientX - Box.left) / Box.width); };
    Slider.addEventListener('pointerdown', (Press) => { Slider.setPointerCapture(Press.pointerId); FromPointer(Press); });
    Slider.addEventListener('pointermove', (Move) => { if (Slider.hasPointerCapture(Move.pointerId)) FromPointer(Move); });
    Apply(Ratio, false);
    return Apply;
}

// Segment row: one active button; Change(Name, Index).
function SegmentOf(Names, Active, Change)
{
    const Seg = Element(`<div class="VaSeg">${Names.map((Name) => `<button data-name="${Name}">${Name}</button>`).join('')}</div>`);
    const Pick = (Name, Fire = true) =>
    {
        Seg.querySelectorAll('button').forEach((Button) => Button.classList.toggle('On', Button.dataset.name === Name));
        if (Fire) Change(Name, Names.indexOf(Name));
    };
    Seg.addEventListener('click', (Press) => { const Button = Press.target.closest('button'); if (Button) Pick(Button.dataset.name); });
    Pick(Active, false);
    Seg.Pick = Pick;
    return Seg;
}

const ClockOf = (Seconds) => `${Math.floor(Seconds / 60)}:${String(Math.floor(Seconds % 60)).padStart(2, '0')}`;

//------------------------------------------------------------------------------------------------------------------------
//                                                    SUSPENSION
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Per-corner ride height + damping. Ctx: { CornerNames, Range:[Lo,Hi], Corner(i)→mm, AdjustCorner(i, mm),
 *    DampingNames, Damping()→name, ChooseDamping(name), LevelAll(), Rock(), Travel(i)→0..1 (live bar) }.
 */
export function SuspensionApp(Ctx)
{
    const [Lo, Hi] = Ctx.Range;
    const El = Element(`<div class="VaWrap">
        <h2>Suspension</h2><p class="VaLead">Per-corner ride height, damping and live travel.</p>
        <div class="VaCorners">${Ctx.CornerNames.map((Name, Index) => `
            <div class="VaCorner" data-corner="${Index}"><small>${Name}</small>
            <div class="VaSlider"><i class="VaFill"></i><i class="VaKnob"></i></div><b>0 mm</b></div>`).join('')}
        </div>
        <h3 class="VaSub">Damping</h3>
        <div class="VaDampSlot"></div>
        <div class="VaGrid2">
            <button class="VaKey" data-act="level" data-ripple>Level all</button>
            <button class="VaKey" data-act="rock" data-ripple>Rock test</button>
        </div>
        <h3 class="VaSub">Live travel</h3>
        <div class="VaTravel">${Ctx.CornerNames.map((Name, Index) => `
            <div class="VaTCell"><div class="VaTBar"><i data-travel="${Index}"></i></div><small>${Name.split(' ').map((Word) => Word[0]).join('')}</small></div>`).join('')}
        </div>
    </div>`);

    const Corners = [...El.querySelectorAll('.VaCorner')].map((Row, Index) =>
    {
        const Out = Row.querySelector('b');
        const Apply = BindSlider(Row.querySelector('.VaSlider'), (Ctx.Corner(Index) - Lo) / (Hi - Lo), (Share) =>
        {
            const Mm = Math.round((Lo + Share * (Hi - Lo)) / 5) * 5;
            Ctx.AdjustCorner(Index, Mm);
            Out.textContent = `${Mm > 0 ? '+' : ''}${Mm} mm`;
        });
        const Sync = () => { const Mm = Ctx.Corner(Index); Apply((Mm - Lo) / (Hi - Lo), false); Out.textContent = `${Mm > 0 ? '+' : ''}${Mm} mm`; };
        Sync();
        return { Sync };
    });

    const DampSeg = SegmentOf(Ctx.DampingNames, Ctx.Damping(), (Name) => Ctx.ChooseDamping(Name));
    El.querySelector('.VaDampSlot').append(DampSeg);

    El.querySelector('[data-act="level"]').addEventListener('click', () => { Ctx.LevelAll(); Corners.forEach((Corner) => Corner.Sync()); });
    const RockKey = El.querySelector('[data-act="rock"]');
    RockKey.addEventListener('click', () => { Ctx.Rock(); });

    const Bars = [...El.querySelectorAll('[data-travel]')];
    return {
        El,
        Sync() { Corners.forEach((Corner) => Corner.Sync()); DampSeg.Pick(Ctx.Damping(), false); },
        Step()
        {
            Bars.forEach((Bar, Index) => { Bar.style.height = `${Math.min(100, Math.max(0, Ctx.Travel(Index) * 100))}%`; });
        },
    };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    DRIVETRAIN
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Torque split, axle locks and range. Ctx: { Split()→0..1 front share, Balance(f), Axles: [{Name, Sub, Locked(),
 *    Lock(On)}], RangeNames, Range(), ChooseRange(name), Note }.
 */
export function DrivetrainApp(Ctx)
{
    const LockSvg = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V7.8a4 4 0 0 1 8 0v3.2"/></svg>';
    const El = Element(`<div class="VaWrap">
        <h2>Drivetrain</h2><p class="VaLead">Torque split, axle engagement and range.</p>
        <div class="VaSplitOut"><span>Front <b data-split-f>50</b> %</span><span><b data-split-r>50</b> % Rear</span></div>
        <div class="VaSlider" data-split><i class="VaFill"></i><i class="VaKnob"></i></div>
        <h3 class="VaSub">Axles</h3>
        <div class="VaAxles">${Ctx.Axles.map((Axle, Index) => `
            <button class="VaAxle" data-axle="${Index}" data-ripple>${LockSvg}<span><b>${Axle.Name}</b><small>${Axle.Sub}</small></span><span class="VaPill">Open</span></button>`).join('')}
        </div>
        <h3 class="VaSub">Range</h3>
        <div class="VaRangeSlot"></div>
        <p class="VaNote">${Ctx.Note || ''}</p>
    </div>`);

    const FrontOut = El.querySelector('[data-split-f]'), RearOut = El.querySelector('[data-split-r]');
    const ApplySplit = BindSlider(El.querySelector('[data-split]'), Ctx.Split(), (Share) =>
    {
        Ctx.Balance(Share);
        FrontOut.textContent = Math.round(Share * 100);
        RearOut.textContent  = Math.round((1 - Share) * 100);
    });
    ApplySplit(Ctx.Split(), false);
    FrontOut.textContent = Math.round(Ctx.Split() * 100);
    RearOut.textContent  = Math.round((1 - Ctx.Split()) * 100);

    const Rows = [...El.querySelectorAll('.VaAxle')];
    function RefreshAxles()
    {
        Rows.forEach((Row, Index) =>
        {
            const On = Ctx.Axles[Index].Locked();
            Row.classList.toggle('On', On);
            Row.querySelector('.VaPill').textContent = On ? 'Engaged' : 'Open';
        });
    }
    Rows.forEach((Row, Index) => Row.addEventListener('click', () => { const Axle = Ctx.Axles[Index]; Axle.Lock(!Axle.Locked()); RefreshAxles(); }));
    RefreshAxles();

    const RangeSeg = SegmentOf(Ctx.RangeNames, Ctx.Range(), (Name) => Ctx.ChooseRange(Name));
    El.querySelector('.VaRangeSlot').append(RangeSeg);

    return { El, Sync() { RefreshAxles(); RangeSeg.Pick(Ctx.Range(), false); } };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    POWERTRAIN
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Live engine and gearbox from the shared Powertrain: rpm arc, gear, boost, coolant, fuel flow, drive style and
 *    the hands-free demo programme. Ctx: { Train, StyleNames, Style()→name, ChooseStyle(name), Demo(On), Demoing()→bool }.
 */
export function PowertrainApp(Ctx)
{
    const Sweep = 283;                                               // semicircle r=90
    const El = Element(`<div class="VaWrap">
        <h2>Powertrain</h2><p class="VaLead">Live engine and gearbox.</p>
        <div class="VaArcWrap">
            <svg viewBox="0 0 220 130"><path class="VaArcTrack" d="M20 120a90 90 0 0 1 180 0"/><path class="VaArcLive" d="M20 120a90 90 0 0 1 180 0" stroke-dasharray="0 ${Sweep}" data-rpm-arc/></svg>
            <div class="VaArcText"><b data-rpm>0</b><small>rpm</small></div>
            <div class="VaGear"><b data-gear>P</b><small>gear</small></div>
        </div>
        <div class="VaMeters">
            <div class="VaMeter"><span>Boost</span><div class="VaBar"><i data-boost></i></div><b data-boost-v>0.0</b></div>
            <div class="VaMeter"><span>Coolant</span><div class="VaBar"><i data-cool></i></div><b data-cool-v>74°</b></div>
            <div class="VaMeter"><span>Fuel flow</span><div class="VaBar"><i data-flow></i></div><b data-flow-v>0.6</b></div>
        </div>
        <h3 class="VaSub">Drive style</h3>
        <div class="VaStyleSlot"></div>
        <button class="VaKey Accent" data-act="demo" data-ripple>Start demo drive</button>
    </div>`);

    const StyleSeg = SegmentOf(Ctx.StyleNames, Ctx.Style(), (Name) => Ctx.ChooseStyle(Name));
    El.querySelector('.VaStyleSlot').append(StyleSeg);

    const DemoKey = El.querySelector('[data-act="demo"]');
    const RefreshDemo = () =>
    {
        const On = Ctx.Demoing();
        DemoKey.classList.toggle('Running', On);
        DemoKey.classList.toggle('Accent', !On);
        DemoKey.textContent = On ? 'Stop demo drive' : 'Start demo drive';
    };
    DemoKey.addEventListener('click', () => { Ctx.Demo(!Ctx.Demoing()); RefreshDemo(); });

    const Arc = El.querySelector('[data-rpm-arc]'), Rpm = El.querySelector('[data-rpm]'), Gear = El.querySelector('[data-gear]');
    const Boost = El.querySelector('[data-boost]'), BoostV = El.querySelector('[data-boost-v]');
    const Cool = El.querySelector('[data-cool]'), CoolV = El.querySelector('[data-cool-v]');
    const Flow = El.querySelector('[data-flow]'), FlowV = El.querySelector('[data-flow-v]');
    let Tick = 0;
    return {
        El,
        Sync() { StyleSeg.Pick(Ctx.Style(), false); RefreshDemo(); },
        Step(Delta)
        {
            Tick += Delta;
            const Train = Ctx.Train;
            Arc.setAttribute('stroke-dasharray', `${Math.min(1, Train.Rpm / Train.Limit) * Sweep} ${Sweep}`);
            if (Tick < 0.12) return;
            Tick = 0;
            Rpm.textContent  = Math.round(Train.Rpm / 10) * 10;
            Gear.textContent = Train.GearLabel;
            Boost.style.width = `${Math.min(100, Train.Boost / 2.4 * 100)}%`;
            BoostV.textContent = `${Train.Boost.toFixed(1)} bar`;
            Cool.style.width = `${Math.min(100, (Train.Coolant - 60) / 45 * 100)}%`;
            CoolV.textContent = `${Math.round(Train.Coolant)}°`;
            Flow.style.width = `${Math.min(100, Train.Flow / 26 * 100)}%`;
            FlowV.textContent = Train.Flow.toFixed(1);
        },
    };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    NAVIGATE
//------------------------------------------------------------------------------------------------------------------------

const TurnGlyphs = {
    straight: '<path d="M12 20V4"/><path d="M6.5 9.5 12 4l5.5 5.5"/>',
    left:     '<path d="M17 20v-6a4 4 0 0 0-4-4H5"/><path d="M10 5 5 10l5 5"/>',
    right:    '<path d="M7 20v-6a4 4 0 0 1 4-4h8"/><path d="M14 5l5 5-5 5"/>',
    sharp_left:  '<path d="M16 21V9L7 4"/><path d="M3 8.5 7 4l4 4.5"/>',
    sharp_right: '<path d="M8 21V9l9-5"/><path d="M21 8.5 17 4l-4 4.5"/>',
};
const TurnAngles = { straight: 0, left: -48, right: 48, sharp_left: -100, sharp_right: 100 };

/**
 * 📝 Guidance over a canned route; distance ticks down with the car's speed (a gentle simulated cruise while
 *    parked). Ctx: { Speed()→km/h, Heading()→°, Legs: [{Turn, Road, Km}], Announce?(Html) }.
 */
export function NavigateApp(Ctx)
{
    const El = Element(`<div class="VaWrap">
        <h2>Navigate</h2><p class="VaLead" data-lead>Guidance to Lakeside Pier.</p>
        <div class="VaNavHero">
            <div class="VaArrow" data-arrow><svg viewBox="0 0 24 24"><path d="M12 20V4"/><path d="M6.5 9.5 12 4l5.5 5.5"/></svg></div>
            <div><b data-dist>–</b><small data-road>–</small></div>
        </div>
        <h3 class="VaSub">Then</h3>
        <div class="VaLegs" data-legs></div>
        <div class="VaEta">
            <div><b data-eta>–</b><small>eta</small></div>
            <div><b data-arrive>–</b><small>arrival</small></div>
            <div><b data-heading>–</b><small>heading</small></div>
        </div>
        <button class="VaKey" data-act="route" data-ripple>End route</button>
    </div>`);

    const Arrow = El.querySelector('[data-arrow]'), Dist = El.querySelector('[data-dist]'), Road = El.querySelector('[data-road]');
    const Legs  = El.querySelector('[data-legs]'), Eta = El.querySelector('[data-eta]'), Arrive = El.querySelector('[data-arrive]');
    const HeadingOut = El.querySelector('[data-heading]'), RouteKey = El.querySelector('[data-act="route"]'), Lead = El.querySelector('[data-lead]');
    const Compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    const Route = { Active: true, Leg: 0, LeftKm: Ctx.Legs[0]?.Km ?? 0 };

    function RefreshLegs()
    {
        if (!Route.Active) { Dist.textContent = '–'; Road.textContent = 'No active route'; Legs.innerHTML = ''; Eta.textContent = '–'; Arrive.textContent = '–'; RouteKey.textContent = 'Resume route'; Lead.textContent = 'Route paused · resume to continue.'; return; }
        const Leg = Ctx.Legs[Route.Leg];
        Dist.textContent = Route.LeftKm >= 1 ? `${Route.LeftKm.toFixed(1)} km` : `${Math.round(Route.LeftKm * 1000)} m`;
        Road.textContent = Leg.Road;
        Arrow.style.transform = `rotate(${TurnAngles[Leg.Turn]}deg)`;
        Legs.innerHTML = Ctx.Legs.slice(Route.Leg + 1, Route.Leg + 4).map((Next) =>
            `<div class="VaLeg"><svg viewBox="0 0 24 24">${TurnGlyphs[Next.Turn] || TurnGlyphs.straight}</svg><span>${Next.Road}</span><b>${Next.Km.toFixed(1)} km</b></div>`).join('') || '<div class="VaLeg"><span>Destination on arrival</span></div>';
        const RemainKm = Route.LeftKm + Ctx.Legs.slice(Route.Leg + 1).reduce((Sum, Next) => Sum + Next.Km, 0);
        const Minutes  = Math.max(1, Math.round(RemainKm / 38 * 60));
        Eta.textContent = `${Minutes} min`;
        const At = new Date(Date.now() + Minutes * 60000);
        Arrive.textContent = `${String(At.getHours()).padStart(2, '0')}:${String(At.getMinutes()).padStart(2, '0')}`;
        RouteKey.textContent = 'End route';
        Lead.textContent = 'Guidance to Lakeside Pier.';
    }
    RouteKey.addEventListener('click', () => { Route.Active = !Route.Active; RefreshLegs(); Ctx.Announce?.(Route.Active ? 'Route resumed' : 'Route ended'); });
    RefreshLegs();

    let Tick = 0;
    return {
        El,
        Step(Delta)
        {
            const Heading = ((Ctx.Heading() % 360) + 360) % 360;
            HeadingOut.textContent = `${Compass[Math.round(Heading / 45) % 8]} ${String(Math.round(Heading)).padStart(3, '0')}°`;
            if (!Route.Active) return;
            const Speed = Math.max(Ctx.Speed(), 34);               // parked → simulated cruise so guidance lives
            Route.LeftKm -= Speed / 3600 * Delta;
            if (Route.LeftKm <= 0)
            {
                if (Route.Leg < Ctx.Legs.length - 1) { Route.Leg++; Route.LeftKm = Ctx.Legs[Route.Leg].Km; Ctx.Announce?.(`Next · <b>${Ctx.Legs[Route.Leg].Road}</b>`); }
                else { Route.Leg = 0; Route.LeftKm = Ctx.Legs[0].Km; Ctx.Announce?.('Route complete · <b>restarting demo</b>'); }
            }
            Tick += Delta;
            if (Tick > 0.5) { Tick = 0; RefreshLegs(); }
        },
    };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TYRES
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Pressure grid with per-wheel trim and presets. Ctx: { WheelNames, Pressure(i)→bar, Inflate(i, bar),
 *    Presets: [[Label, bar]], Range: [Lo, Hi], Temps?: [°C], Picked?()→i, Pick?(i) } — the optional pair lets the
 *    host's 3D wheel callouts share the selection.
 */
export function TyresApp(Ctx)
{
    const El = Element(`<div class="VaWrap">
        <h2>Tyres</h2><p class="VaLead">Tap a wheel, then trim its pressure.</p>
        <div class="VaTyres">${Ctx.WheelNames.map((Name, Index) => `
            <button class="VaTyre" data-wheel="${Index}" data-ripple><small>${Name}</small><b>0.00</b><em> bar</em></button>`).join('')}
        </div>
        <div class="VaStepper"><button data-step="-0.1" data-ripple>−</button><div><b data-step-v>0.00</b><small data-step-w>–</small></div><button data-step="0.1" data-ripple>+</button></div>
        <div class="VaGrid2">${Ctx.Presets.map(([Label], Slot) => `<button class="VaKey" data-preset="${Slot}" data-ripple>${Label}</button>`).join('')}</div>
    </div>`);

    let Picked = Ctx.Picked?.() ?? 0;
    const Cells = [...El.querySelectorAll('.VaTyre')];
    const StepV = El.querySelector('[data-step-v]'), StepW = El.querySelector('[data-step-w]');
    function Refresh()
    {
        Picked = Ctx.Picked?.() ?? Picked;
        Cells.forEach((Cell, Index) =>
        {
            const Bar = Ctx.Pressure(Index);
            Cell.classList.toggle('Picked', Index === Picked);
            Cell.classList.toggle('Low', Bar < Ctx.Range[0] + 0.35);
            Cell.querySelector('b').textContent = Bar.toFixed(2);
        });
        StepV.textContent = Ctx.Pressure(Picked).toFixed(2);
        StepW.textContent = `${Ctx.WheelNames[Picked]} · bar`;
    }
    Cells.forEach((Cell, Index) => Cell.addEventListener('click', () => { Picked = Index; Ctx.Pick?.(Index); Refresh(); }));
    El.querySelectorAll('[data-step]').forEach((Button) => Button.addEventListener('click', () =>
    {
        const Next = Math.min(Ctx.Range[1], Math.max(Ctx.Range[0], Math.round((Ctx.Pressure(Picked) + Number(Button.dataset.step)) * 10) / 10));
        Ctx.Inflate(Picked, Next);
        Refresh();
    }));
    El.querySelectorAll('[data-preset]').forEach((Button) => Button.addEventListener('click', () =>
    {
        const Bar = Ctx.Presets[Number(Button.dataset.preset)][1];
        Ctx.WheelNames.forEach((_, Index) => Ctx.Inflate(Index, Bar));
        Refresh();
    }));
    Refresh();
    return { El, Sync: Refresh };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLIMATE (compact)
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Two-zone climate: temperatures, fan, A/C and recirculation. Ctx: { ZoneNames, Temp(z), AdjustTemp(z, °C),
 *    Fan()→0..7, AdjustFan(n), Ac(), EnableAc(On), Recirc(), EnableRecirc(On), Announce?(Html) }.
 */
export function ClimateApp(Ctx)
{
    const El = Element(`<div class="VaWrap">
        <h2>Climate</h2><p class="VaLead">Cabin temperature and airflow.</p>
        <div class="VaZones">${Ctx.ZoneNames.map((Name, Zone) => `
            <div class="VaZone" data-zone="${Zone}">
                <div><small>${Name}</small><b>21.0</b><span>°C</span></div>
                <button data-warm="1" data-ripple>+</button>
            </div>`).join('')}
        </div>
        <div class="VaRows" style="grid-template-columns: auto 1fr auto;"><span>Fan</span><div class="VaSlider" data-fan><i class="VaFill"></i><i class="VaKnob"></i></div><b data-fan-v>3</b></div>
        <div class="VaToggleRows">
            <div class="VaToggleRow"><span>Air conditioning</span><button class="VaToggle" data-tog="ac" data-ripple><i></i></button></div>
            <div class="VaToggleRow"><span>Recirculate</span><button class="VaToggle" data-tog="recirc" data-ripple><i></i></button></div>
        </div>
    </div>`);

    const Zones = [...El.querySelectorAll('.VaZone')];
    function RefreshZones()
    {
        Zones.forEach((Zone, Index) => { Zone.querySelector('b').textContent = Ctx.Temp(Index).toFixed(1); });
    }
    Zones.forEach((Zone, Index) =>
    {
        const Read = Zone.querySelector('b').parentElement;
        const Down = document.createElement('button');
        Down.dataset.ripple = ''; Down.textContent = '−';
        Read.after(Down);
        Down.addEventListener('click', () => { Ctx.AdjustTemp(Index, Ctx.Temp(Index) - 0.5); RefreshZones(); });
        Zone.querySelector('[data-warm]').addEventListener('click', () => { Ctx.AdjustTemp(Index, Ctx.Temp(Index) + 0.5); RefreshZones(); });
    });
    const FanV = El.querySelector('[data-fan-v]');
    const ApplyFan = BindSlider(El.querySelector('[data-fan]'), Ctx.Fan() / 7, (Share) => { Ctx.AdjustFan(Math.round(Share * 7)); FanV.textContent = Math.round(Share * 7); });
    const TogAc = El.querySelector('[data-tog="ac"]'), TogRe = El.querySelector('[data-tog="recirc"]');
    const RefreshTogs = () => { TogAc.classList.toggle('On', Ctx.Ac()); TogRe.classList.toggle('On', Ctx.Recirc()); };
    TogAc.addEventListener('click', () => { Ctx.EnableAc(!Ctx.Ac()); RefreshTogs(); Ctx.Announce?.(Ctx.Ac() ? 'A/C on' : 'A/C off · fan only'); });
    TogRe.addEventListener('click', () => { Ctx.EnableRecirc(!Ctx.Recirc()); RefreshTogs(); });
    RefreshZones(); RefreshTogs();
    return { El, Sync() { RefreshZones(); ApplyFan(Ctx.Fan() / 7, false); FanV.textContent = Ctx.Fan(); RefreshTogs(); } };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    MEDIA (compact)
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Small player: transport, scrubber, up-next queue and a spectrum cover. Ctx: { Tracks: [{Title, Artist, Album,
 *    Length, Hue}], Announce?(Html) }.
 */
export function MediaApp(Ctx)
{
    const El = Element(`<div class="VaWrap">
        <h2>Media</h2><p class="VaLead" data-sub>Not playing</p>
        <div class="VaCover"><i data-spectrum>${'<b></b>'.repeat(24)}</i></div>
        <div class="VaTrack"><b data-title>–</b><small data-artist>–</small></div>
        <div class="VaScrub" data-scrub><i></i><u></u></div>
        <div class="VaTimes"><span data-now>0:00</span><span data-all>0:00</span></div>
        <div class="VaTransport">
            <button data-tr="-1" data-ripple><svg viewBox="0 0 24 24"><path d="M6 5h2v14H6Zm3 7 10 7V5Z"/></svg></button>
            <button class="VaMain" data-play data-ripple><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7Z"/></svg></button>
            <button data-tr="1" data-ripple><svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2ZM5 5v14l10-7Z"/></svg></button>
        </div>
        <h3 class="VaSub">Up next</h3>
        <div class="VaQueue" data-queue></div>
    </div>`);

    const Play = { On: false, Track: 0, At: 0 };
    const Cover = El.querySelector('.VaCover'), Spectrum = [...El.querySelectorAll('[data-spectrum] b')];
    const Title = El.querySelector('[data-title]'), Artist = El.querySelector('[data-artist]'), Sub = El.querySelector('[data-sub]');
    const Fill = El.querySelector('[data-scrub] i'), Knob = El.querySelector('[data-scrub] u');
    const Now = El.querySelector('[data-now]'), All = El.querySelector('[data-all]'), Queue = El.querySelector('[data-queue]');
    const PlayGlyph = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7Z"/></svg>', PauseGlyph = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7Zm6 0h4v14h-4Z"/></svg>';

    function ShowTrack(Index, Tell = true)
    {
        Play.Track = (Index + Ctx.Tracks.length) % Ctx.Tracks.length;
        Play.At = 0;
        const Track = Ctx.Tracks[Play.Track];
        Title.textContent  = Track.Title;
        Artist.textContent = `${Track.Artist} · ${Track.Album}`;
        All.textContent    = ClockOf(Track.Length);
        Cover.style.setProperty('--HueA', Track.Hue);
        Cover.style.setProperty('--HueB', (Track.Hue + 70) % 360);
        Queue.innerHTML = [0, 1, 2].map((Step) =>
        {
            const Each = Ctx.Tracks[(Play.Track + Step) % Ctx.Tracks.length];
            return `<button class="VaQueueRow${Step === 0 ? ' On' : ''}" data-q="${(Play.Track + Step) % Ctx.Tracks.length}" data-ripple style="--HueA:${Each.Hue};--HueB:${(Each.Hue + 70) % 360}"><i></i><span><b>${Each.Title}</b><small>${Each.Artist}</small></span><em>${ClockOf(Each.Length)}</em></button>`;
        }).join('');
        if (Tell) Ctx.Announce?.(`Now playing · <b>${Track.Title}</b>`);
    }
    function ShowPlay()
    {
        El.querySelector('[data-play]').innerHTML = Play.On ? PauseGlyph : PlayGlyph;
        Sub.textContent = Play.On ? 'Now playing' : 'Paused';
    }
    El.querySelector('[data-play]').addEventListener('click', () => { Play.On = !Play.On; ShowPlay(); });
    El.querySelectorAll('[data-tr]').forEach((Button) => Button.addEventListener('click', () => ShowTrack(Play.Track + Number(Button.dataset.tr))));
    Queue.addEventListener('click', (Press) => { const Row = Press.target.closest('[data-q]'); if (Row) { ShowTrack(Number(Row.dataset.q)); Play.On = true; ShowPlay(); } });
    {
        const Scrub = El.querySelector('[data-scrub]');
        const FromPointer = (Event) => { const Box = Scrub.getBoundingClientRect(); Play.At = Math.min(1, Math.max(0, (Event.clientX - Box.left) / Box.width)) * Ctx.Tracks[Play.Track].Length; };
        Scrub.addEventListener('pointerdown', (Press) => { Scrub.setPointerCapture(Press.pointerId); FromPointer(Press); });
        Scrub.addEventListener('pointermove', (Move) => { if (Scrub.hasPointerCapture(Move.pointerId)) FromPointer(Move); });
    }
    ShowTrack(0, false);
    ShowPlay();

    return {
        El,
        Step(Delta, Elapsed)
        {
            const Track = Ctx.Tracks[Play.Track];
            if (Play.On)
            {
                Play.At += Delta;
                if (Play.At >= Track.Length) ShowTrack(Play.Track + 1, false);
            }
            const Ratio = Play.At / Track.Length;
            Fill.style.width = `${Ratio * 100}%`;
            Knob.style.left  = `${Ratio * 100}%`;
            Now.textContent  = ClockOf(Play.At);
            Spectrum.forEach((Bar, Index) =>
            {
                const Level = Play.On ? (0.15 + 0.85 * Math.abs(Math.sin(Index * 1.7 + Elapsed * (2.4 + Index * 0.13)))) * (1 - Index / 48) : 0.12;
                Bar.style.height = `${Math.round(Level * 100)}%`;
            });
        },
    };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    SETTINGS
//------------------------------------------------------------------------------------------------------------------------

/**
 * 📝 Display brightness, accent colour and an about block. Ctx: { Brightness()→0..1, AdjustBrightness(v),
 *    Accents: [{Name, A, B}], Accent()→index, PickAccent(i), Rows: [[Label, Text]] }.
 */
export function SettingsApp(Ctx)
{
    const El = Element(`<div class="VaWrap">
        <h2>Settings</h2><p class="VaLead">Display, accent and vehicle details.</p>
        <h3 class="VaSub">Display brightness</h3>
        <div class="VaSlider" data-bright><i class="VaFill"></i><i class="VaKnob"></i></div>
        <h3 class="VaSub">Accent</h3>
        <div class="VaSwatches">${Ctx.Accents.map((Tone, Index) => `
            <button class="VaSwatch" data-accent="${Index}" data-ripple style="--TintA:${Tone.A};--TintB:${Tone.B}" aria-label="${Tone.Name}"></button>`).join('')}
        </div>
        <h3 class="VaSub">About</h3>
        <div class="VaRows">${Ctx.Rows.map(([Label, Text]) => `<span>${Label}</span><b>${Text}</b>`).join('')}</div>
    </div>`);

    const ApplyBright = BindSlider(El.querySelector('[data-bright]'), Ctx.Brightness(), (Share) => Ctx.AdjustBrightness(0.35 + Share * 0.65));
    const Swatches = [...El.querySelectorAll('.VaSwatch')];
    const RefreshSwatches = () => Swatches.forEach((Swatch, Index) => Swatch.classList.toggle('On', Index === Ctx.Accent()));
    Swatches.forEach((Swatch, Index) => Swatch.addEventListener('click', () => { Ctx.PickAccent(Index); RefreshSwatches(); }));
    RefreshSwatches();
    return { El, Sync() { ApplyBright((Ctx.Brightness() - 0.35) / 0.65, false); RefreshSwatches(); } };
}
