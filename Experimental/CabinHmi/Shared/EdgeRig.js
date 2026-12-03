// EDGE RIG
// 🧩 Technical wireframe skin for the ControlVehicle: glowing feature edges over the body and tread edges over the
//    wheels, with an optional dim shell so the lines read through the paint. Front and rear axles take separate
//    tones (the drivetrain app lights the driven axle), and everything fades in and out instead of popping.

import { THREE } from './VehicleAssembly.js';

/**
 * @param {object} Vehicle - result of AssembleVehicle
 * @param {{ BodyTone?: string, WheelTone?: string, FrontTone?: string, RearTone?: string,
 *           Threshold?: number, TyreThreshold?: number, ShellTone?: string, ShellOpacity?: number }} Options
 *   FrontTone / RearTone fall back to WheelTone; ShellTone set → the body dims to a translucent shell while lit.
 */
export function MountEdges(Vehicle, { BodyTone = '#9fe8ff', WheelTone = '#e8eef3', FrontTone = null, RearTone = null, Threshold = 24, TyreThreshold = 28, ShellTone = null, ShellOpacity = 0.07 } = {})
{
    const Lines   = [];                                                 // every edge material (for the fade)
    const Entries = [];                                                 // { Mesh, Solid, Shell }
    let   Goal    = 0, Level = 0, Lit = false;

    const LineMaterial = (Tone, Opacity) =>
    {
        const Material = new THREE.LineBasicMaterial({ color: Tone, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        Material.userData.Full = Opacity;                               // opacity at Level 1
        Lines.push(Material);
        return Material;
    };

    // Body edges + optional dim shell (a single material stands in for the body's per-family array).
    const Shell = ShellTone ? new THREE.MeshBasicMaterial({ color: ShellTone, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }) : null;
    const BodyEdges = new THREE.LineSegments(new THREE.EdgesGeometry(Vehicle.Body.geometry, Threshold), LineMaterial(BodyTone, 0.8));
    Vehicle.Body.add(BodyEdges);
    Entries.push({ Mesh: Vehicle.Body, Solid: Vehicle.Body.material, Shell });

    // Wheels: one material per axle so the driven axle can glow in its own tone.
    const AxleTones  = [FrontTone || WheelTone, RearTone || WheelTone];
    const AxleMats   = AxleTones.map((Tone) => LineMaterial(Tone, 0.62));
    const WheelEdges = [];
    for (const Wheel of Vehicle.Wheels)
    {
        const Material = AxleMats[Wheel.Front ? 0 : 1];
        for (const Part of Wheel.Spin.children[0].children)
        {
            const Edges = new THREE.LineSegments(new THREE.EdgesGeometry(Part.geometry, TyreThreshold), Material);
            Part.add(Edges);
            WheelEdges.push(Edges);
            Entries.push({ Mesh: Part, Solid: Part.material, Shell });
        }
    }

    const Rig = {
        get Lit() { return Lit; },
        get Level() { return Level; },
        // Swap body and wheels between paint and shell; the fade itself runs in Step.
        EnableEdges(On)
        {
            Lit = On;
            Goal = On ? 1 : 0;
            if (On)
            {
                BodyEdges.visible = true;
                for (const Edges of WheelEdges) Edges.visible = true;
                if (Shell) for (const Entry of Entries) Entry.Mesh.material = Entry.Shell;
            }
        },
        // Recolour an axle's edges (null resets to the mounted tones).
        TintAxles(Front, Rear)
        {
            AxleMats[0].color.set(Front || AxleTones[0]);
            AxleMats[1].color.set(Rear || AxleTones[1]);
        },
        // Brighten or hush one axle without recolouring (driven-axle emphasis).
        GlowAxles(FrontLevel, RearLevel)
        {
            AxleMats[0].userData.Full = 0.62 * FrontLevel;
            AxleMats[1].userData.Full = 0.62 * RearLevel;
        },
        Step(Delta)
        {
            Level += (Goal - Level) * (1 - Math.exp(-Delta * 5));
            if (!Lit && Level < 0.01)
            {
                Level = 0;
                BodyEdges.visible = false;
                for (const Edges of WheelEdges) Edges.visible = false;
                if (Shell) for (const Entry of Entries) Entry.Mesh.material = Entry.Solid;
                return;
            }
            for (const Material of Lines) Material.opacity = Material.userData.Full * Level;
            if (Shell) Shell.opacity = ShellOpacity * Level;
        },
    };
    return Rig;
}
