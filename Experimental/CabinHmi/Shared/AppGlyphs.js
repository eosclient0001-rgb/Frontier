// APP GLYPHS
// 🧩 Icon library for the cabin launchers: one 24 × 24 stroke pictogram per vehicle app. Glyphs ship as inner-SVG
//    markup and inherit currentColor, so each HMI dresses them with its own tile style (line, gloss or flat).

const G = (Inner) => `<svg viewBox="0 0 24 24">${Inner}</svg>`;

export const AppGlyphs = {
    Terrain:    G('<path d="M3 18 9.5 6.5 13.5 13l2.5-3.5L21 18Z"/><path d="M2 21h20"/>'),
    Suspension: G('<path d="M12 1.5V4"/><path d="M7.5 4h9"/><path d="M9.2 6.8l5.6 1.7-5.6 1.7 5.6 1.7-5.6 1.7 5.6 1.7-5.6 1.7"/><path d="M12 16.5v3"/><path d="M8 22h8"/><path d="M12 19.5V22"/>'),
    Drivetrain: G('<rect x="2.5" y="4" width="3.4" height="5.4" rx="1.2"/><rect x="18.1" y="4" width="3.4" height="5.4" rx="1.2"/><rect x="2.5" y="14.6" width="3.4" height="5.4" rx="1.2"/><rect x="18.1" y="14.6" width="3.4" height="5.4" rx="1.2"/><path d="M5.9 6.7H18.1M5.9 17.3H18.1"/><circle cx="12" cy="6.7" r="1.9"/><circle cx="12" cy="17.3" r="1.9"/><path d="M12 8.6v6.8"/><circle cx="12" cy="12" r="1.2"/>'),
    Powertrain: G('<rect x="4" y="8.5" width="16" height="10.5" rx="2"/><path d="M8 8.5V5.5M12 8.5V5.5M16 8.5V5.5"/><path d="M6.5 5.5h3M10.5 5.5h3M14.5 5.5h3"/><path d="M4 13H2.5M21.5 13H20"/><circle cx="12" cy="13.5" r="2.2"/>'),
    Tyres:      G('<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="3.4"/><path d="M12 3.4v2.6M12 18v2.6M3.4 12h2.6M18 12h2.6M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18"/>'),
    Tilt:       G('<path d="M3.5 19.5 20.5 9"/><circle cx="8" cy="17.2" r="2.1"/><circle cx="16.5" cy="11.8" r="2.1"/><path d="M12 2.5v4"/><path d="M9.5 4.5 12 2.5l2.5 2"/>'),
    Sensors:    G('<rect x="9" y="16.5" width="6" height="5" rx="1.4"/><path d="M7.2 13.2a6.8 6.8 0 0 1 9.6 0"/><path d="M4.5 10.4a10.6 10.6 0 0 1 15 0"/><path d="M1.8 7.6a14.4 14.4 0 0 1 20.4 0"/>'),
    Lights:     G('<path d="M14 5.5c5 0 8 3 8 6.5s-3 6.5-8 6.5Z"/><path d="M2.5 8l7 1.6M2.5 12l7 1.2M2.5 16l7-1.2"/>'),
    Navigate:   G('<path d="M12 2.5 19.5 21 12 17.2 4.5 21Z"/><path d="M12 17.2v-6"/>'),
    Climate:    G('<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7"/><path d="M12 6.5 9.8 4.3M12 6.5l2.2-2.2M12 17.5l-2.2 2.2M12 17.5l2.2 2.2"/>'),
    Media:      G('<path d="M9 18.5V5.5l11-2v13"/><circle cx="6.4" cy="18.5" r="2.6"/><circle cx="17.4" cy="16.5" r="2.6"/>'),
    Vehicle:    G('<path d="M4 16.5v-3.2L6.6 7.5h10.8L20 13.3v3.2Z"/><path d="M4 13.3h16"/><circle cx="8" cy="17" r="2"/><circle cx="16" cy="17" r="2"/><path d="M10 17h4"/>'),
    Settings:   G('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.2v2.8M12 19v2.8M2.2 12h2.8M19 12h2.8M4.9 4.9l2 2M17.1 17.1l2 2M19.1 4.9l-2 2M6.9 17.1l-2 2"/>'),
    Charge:     G('<path d="M13 2 4.5 14H11l-1 8 8.5-12H12Z"/>'),
    Rest:       G('<path d="M20 14.2A8.4 8.4 0 1 1 9.8 3.4a7 7 0 0 0 10.2 10.8Z"/><path d="M15 3.5h4l-4 4h4"/>'),
    Horizon:    G('<path d="M7 16.5a5 5 0 0 1 10 0"/><path d="M12 6V3M5.5 8.7 3.6 6.8M18.5 8.7l1.9-1.9"/><path d="M2.5 16.5h19"/><path d="M5 20.5h14"/>'),
    Drive:      G('<path d="M4 16.5a8 8 0 1 1 16 0"/><path d="M12 13.5 15.5 9"/><circle cx="12" cy="13.8" r="1.4"/><path d="M12 6.5v1.6M6.2 9.5l1.2 1.1M17.8 9.5l-1.2 1.1"/>'),
    Comfort:    G('<path d="M7.5 3.5V13H16l2.5 6.5"/><path d="M7.5 13 5 19.5"/><path d="M5 8.5a2.5 2.5 0 0 1 5 0"/>'),
    Seats:      G('<path d="M7.5 3.5V13H16l2.5 6.5"/><path d="M7.5 13 5 19.5"/><path d="M5 8.5a2.5 2.5 0 0 1 5 0"/>'),
    Home:       G('<path d="M4 11.2 12 4l8 7.2V20h-5.4v-5.2H9.4V20H4Z"/>'),
    Tray:       G('<circle cx="6" cy="6" r="1.35"/><circle cx="12" cy="6" r="1.35"/><circle cx="18" cy="6" r="1.35"/><circle cx="6" cy="12" r="1.35"/><circle cx="12" cy="12" r="1.35"/><circle cx="18" cy="12" r="1.35"/><circle cx="6" cy="18" r="1.35"/><circle cx="12" cy="18" r="1.35"/><circle cx="18" cy="18" r="1.35"/>'),
    Search:     G('<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20.5 20.5"/>'),
    Close:      G('<path d="M6 6l12 12M18 6 6 18"/>'),
    Back:       G('<path d="M14.5 5 7.5 12l7 7"/>'),
    NavBack:    G('<path d="M14.5 5.5 6 12l8.5 6.5Z"/>'),
    NavHome:    G('<circle cx="12" cy="12" r="8"/>'),
    NavRecents: G('<rect x="5.5" y="5.5" width="13" height="13" rx="2.2"/>'),
    Satellite:  G('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5M12 6.2a5.8 5.8 0 0 1 5.8 5.8"/><circle cx="12" cy="12" r="0.6"/>'),
    Lock:       G('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V7.8a4 4 0 0 1 8 0V11"/>'),
    Unlock:     G('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V7.8a4 4 0 0 1 8-.7"/>'),
    Route:      G('<circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="5" r="2.2"/><path d="M6 16.8V11a3 3 0 0 1 3-3h6.8"/>'),
    Brightness: G('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M4.8 4.8l1.5 1.5M17.7 17.7l1.5 1.5M19.2 4.8l-1.5 1.5M6.3 17.7l-1.5 1.5"/>'),
    Link:       G('<path d="M9.5 14.5 14.5 9.5"/><path d="M11 6.5 13 4.5a3.5 3.5 0 0 1 5 5l-2 2"/><path d="M13 17.5l-2 2a3.5 3.5 0 0 1-5-5l2-2"/>'),
    Fan:        G('<path d="M12 12c0-4 1.8-7 4-7 2.8 0 2.8 4-4 7Z"/><path d="M12 12c4 0 7 1.8 7 4 0 2.8-4 2.8-7-4Z"/><path d="M12 12c0 4-1.8 7-4 7-2.8 0-2.8-4 4-7Z"/><path d="M12 12c-4 0-7-1.8-7-4 0-2.8 4-2.8 7 4Z"/><circle cx="12" cy="12" r="1.2"/>'),
};

// Fills a slot with the glyph (slot receives innerHTML); missing names get a ring placeholder.
export function GlyphOf(Name)
{
    return AppGlyphs[Name] || G('<circle cx="12" cy="12" r="8"/>');
}
