// BRIDGESCENE.JS
// 🌉 100% procedural suspension bridge generator — Level 1 of the racing set. Emits renderer-agnostic primitive
//    lists (axis boxes + round tubes with colors and emissive), plus a live traffic fleet on the deck.
//    Proportions follow a real long-span suspension bridge: sag ≈ span/8.9, tower portal frames on caissons,
//    side-span backstay cables, splayed anchorages, Warren stiffening truss under the deck.

import { Add, Compose, Hex, Lerp, Normalize, NormalOf, Scale, Sub, TubeModel, Clamp } from './BridgeMath.js';

//------------------------------------------------------------------------------------------------------------------------
//                                                    SPECIFICATION (metres)
//------------------------------------------------------------------------------------------------------------------------

export const Spec = {
    MainSpan:   600,            // tower-to-tower
    SideSpan:   220,            // tower-to-anchorage
    Approach:   180,            // viaduct behind each anchorage
    WaterY:     -62,            // bay surface
    DeckWidth:  24,
    Lanes:      6,
    CableSag:   67,
    CableRise:  8,              // cable height above deck at midspan
    CableSpan:  21,             // lateral distance between the two main cables
    CableR:     0.46,
    Bay:        12,             // suspender / truss station spacing
    TowerTopY:  75,             // cable saddle height
    TrussDepth: 7.2,
};
Spec.AnchorX   = Spec.MainSpan / 2 + Spec.SideSpan;              // 520
Spec.RoadEndX  = Spec.AnchorX + Spec.Approach;                   // 700
Spec.TowerX    = Spec.MainSpan / 2;                              // 300

export const Palette = {
    Paint:      Hex('#b0482a'),       // international-orange family, slight variation applied per member
    PaintDark:  Hex('#8d3a22'),
    Cable:      Hex('#b64830'),
    Concrete:   Hex('#84867e'),
    ConcreteDk: Hex('#6a6c66'),
    Asphalt:    Hex('#2e3134'),
    Barrier:    Hex('#9a9c94'),
    Marking:    Hex('#cfd2d4'),
    LampGlow:   Hex('#ffd9a0'),
    Headland:   Hex('#2f4429'),
    Rockface:   Hex('#443f36'),
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CABLE PROFILE
//------------------------------------------------------------------------------------------------------------------------

// 📝 Main span: parabola through (0, CableRise) and (±TowerX, TowerTopY).
export function CableY(X)
{
    const T = Clamp(Math.abs(X) / Spec.TowerX, 0, 1);
    if (Math.abs(X) <= Spec.TowerX)
        return Spec.CableRise + (Spec.TowerTopY - Spec.CableRise) * T * T;
    // Side span: chord tower-top → anchorage with a shallow backstay sag below the chord.
    const S = Clamp((Math.abs(X) - Spec.TowerX) / Spec.SideSpan, 0, 1);
    const Chord = Lerp([0, Spec.TowerTopY, 0], [0, -6, 0], S)[1];
    return Chord - 5 * 4 * S * (1 - S) * 0.25;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    ASSEMBLY
//------------------------------------------------------------------------------------------------------------------------

// Instance record: { Model: f32[16], Normal: f32[12], Color: [r,g,b], Emissive: f }
export function AssembleBridge()
{
    const Boxes = [];    // rendered with the unit box
    const Tubes = [];    // rendered with the unit Y-cylinder

    const Box = (Position, Size, Color, Emissive = 0, Yaw = 0, Pitch = 0, Roll = 0) =>
    {
        const Model = Compose(Position, [Yaw, Pitch, Roll], Size);
        Boxes.push({ Model, Normal: NormalOf(Model), Color, Emissive });
    };
    const Tube = (A, B, Radius, Color, Emissive = 0) =>
    {
        const { Model, Normal } = TubeModel(A, B, Radius);
        Tubes.push({ Model, Normal, Color, Emissive });
    };
    // Variation helper: nudges a colour so large painted surfaces don't read flat.
    const Shade = (C, K) => C.map((V) => Clamp(V * K, 0, 1));

    //--------------------------------------------------------------------------------------------------------------------
    // TOWERS — portal frames on elliptical caissons
    //--------------------------------------------------------------------------------------------------------------------
    for (const Tx of [-Spec.TowerX, Spec.TowerX])
    {
        // Caisson: elliptical shaft from below the bay floor to just under the deck truss, with a flared collar.
        Tube([Tx, Spec.WaterY - 5, 0], [Tx, -9.5, 0], 15.5, Palette.Concrete);
        Tube([Tx, Spec.WaterY + 1.2, 0], [Tx, Spec.WaterY - 1.5, 0], 18.5, Palette.ConcreteDk);   // splash collar
        // Legs: four tapering stacked storeys each, drifting inward toward the saddles.
        const Storeys = [[-9.5, 13], [13, 35], [35, 57], [57, 79]];
        for (const Side of [-1, 1])
        {
            for (let S = 0; S < Storeys.length; S++)
            {
                const [Y0, Y1] = Storeys[S];
                const Z = Side * Lerp([0, 12.6, 0], [0, 10.7, 0], (Y0 + 22) / 96)[1];
                const Wx = Lerp([0, 5.6, 0], [0, 3.8, 0], S / 3)[1];       // taper x-width
                Box([Tx, (Y0 + Y1) / 2, Z], [Wx, Y1 - Y0 + 0.4, 4.2], Shade(Palette.Paint, 1 - S * 0.03));
            }
        }
        // Portal struts: one below deck, two above, plus the saddle cap beam.
        Box([Tx, -6.5, 0], [3.6, 5.5, 22.6], Shade(Palette.Paint, 0.94));
        Box([Tx, 30, 0], [3.4, 5.5, 22.0], Shade(Palette.Paint, 0.97));
        Box([Tx, 58, 0], [3.2, 5.0, 21.2], Palette.Paint);
        Box([Tx, 78.6, 0], [3.0, 4.4, 21.0], Shade(Palette.Paint, 0.97));
        // Cable saddles + aviation beacons.
        for (const Side of [-1, 1])
            Box([Tx, Spec.TowerTopY + 0.9, Side * 10.5], [2.6, 1.8, 2.8], Palette.PaintDark);
        Box([Tx, 81.4, 0], [1.2, 1.2, 1.2], Palette.LampGlow, 2.4);
    }

    //--------------------------------------------------------------------------------------------------------------------
    // MAIN CABLES + SUSPENDERS + BANDS
    //--------------------------------------------------------------------------------------------------------------------
    const CableStep = 7.5;
    for (const Side of [-1, 1])
    {
        const Z = Side * Spec.CableSpan / 2;
        let Prev = [-Spec.AnchorX, CableY(-Spec.AnchorX), Z];
        for (let X = -Spec.AnchorX + CableStep; X <= Spec.AnchorX + 0.01; X += CableStep)
        {
            const Next = [Math.min(X, Spec.AnchorX), CableY(Math.min(X, Spec.AnchorX)), Z];
            Tube(Prev, Next, Spec.CableR, Palette.Cable);
            Prev = Next;
        }
        // Cable splay fan into the anchorage face.
        const End = [Side * 0 + Spec.AnchorX * 1, CableY(Spec.AnchorX), Z];   // (520, -6)
        for (let F = -2; F <= 2; F++)
            Tube(End, [Spec.AnchorX + 17, -4 + Math.abs(F) * 0.4, Z + F * 1.9], 0.13, Palette.PaintDark);
    }
    // Suspenders + cable bands at every bay station where the cable still clears the deck.
    for (let X = -Spec.AnchorX + 6; X <= Spec.AnchorX - 6; X += Spec.Bay)
    {
        const Y = CableY(X);
        if (Y < 2.2) continue;
        const Slope = (CableY(X + 0.5) - CableY(X - 0.5));
        for (const Side of [-1, 1])
        {
            const Z = Side * Spec.CableSpan / 2;
            Tube([X - 0.42, Y - 0.35, Z], [X - 0.42, -1.05, Z], 0.09, Palette.Paint);
            Tube([X + 0.42, Y - 0.35, Z], [X + 0.42, -1.05, Z], 0.09, Palette.Paint);
            Box([X, Y, Z], [1.5, 1.05, Spec.CableR * 2 + 0.5], Shade(Palette.Paint, 0.9), 0, 0, 0, Math.atan(Slope));
        }
    }

    //--------------------------------------------------------------------------------------------------------------------
    // DECK — slab, stiffening truss, barriers, railings, markings, lamps, gantries
    //--------------------------------------------------------------------------------------------------------------------
    const RoadHalf = Spec.RoadEndX;
    // Asphalt slab in bay-sized segments (keeps shadows/culling sane), edge girders and truss chords continuous.
    for (let X = -RoadHalf; X < RoadHalf; X += Spec.Bay)
        Box([X + Spec.Bay / 2, -0.32, 0], [Spec.Bay - 0.25, 0.64, Spec.DeckWidth - 1.2], Palette.Asphalt);
    for (const Side of [-1, 1])
    {
        const Z = Side * 11.55;
        Box([0, -1.35, Z], [RoadHalf * 2, 1.5, 0.7], Shade(Palette.Paint, 0.9));          // edge girder
        Box([0, -1.15, Z], [RoadHalf * 2, 0.8, 0.8], Palette.Paint);                      // truss top chord
        Box([0, -Spec.TrussDepth, Z], [RoadHalf * 2, 0.9, 0.9], Shade(Palette.Paint, 0.92)); // bottom chord
        // Warren truss: verticals at stations, alternating diagonals across each bay.
        for (let X = -Spec.AnchorX; X <= Spec.AnchorX; X += Spec.Bay)
            Tube([X, -1.5, Z], [X, -Spec.TrussDepth + 0.4, Z], 0.26, Shade(Palette.Paint, 0.95));
        let Flip = false;
        for (let X = -Spec.AnchorX; X < Spec.AnchorX; X += Spec.Bay)
        {
            const A = Flip ? -1.5 : -Spec.TrussDepth + 0.4;
            const B = Flip ? -Spec.TrussDepth + 0.4 : -1.5;
            Tube([X, A, Z], [X + Spec.Bay, B, Z], 0.22, Shade(Palette.Paint, 0.88));
            Flip = !Flip;
        }
        // Barrier wall + railing posts + twin handrails.
        Box([0, 0.5, Side * 11.9], [RoadHalf * 2, 1.0, 0.3], Palette.Barrier);
        for (let X = -RoadHalf + 3; X <= RoadHalf - 3; X += 6)
            Box([X, 1.35, Side * 11.75], [0.09, 0.85, 0.09], Palette.Paint);
        for (let X = -RoadHalf; X < RoadHalf; X += Spec.Bay)
        {
            Tube([X, 1.72, Side * 11.75], [X + Spec.Bay, 1.72, Side * 11.75], 0.045, Shade(Palette.Paint, 1.06));
            Tube([X, 1.28, Side * 11.75], [X + Spec.Bay, 1.28, Side * 11.75], 0.035, Shade(Palette.Paint, 1.02));
        }
    }
    Box([0, 0.4, 0], [RoadHalf * 2, 0.8, 0.5], Palette.Barrier);                            // median barrier
    // Lane furniture: solid edge lines, dashed separators (3+3 lanes, 3.6 m each, centres ±1.9/±5.5/±9.1).
    for (const Side of [-1, 1])
        Box([0, 0.012, Side * 10.55], [RoadHalf * 2, 0.025, 0.18], Palette.Marking, 0.18);
    for (const Z of [-7.3, -3.7, 3.7, 7.3])
        for (let X = -RoadHalf + 4.5; X < RoadHalf - 4.5; X += 9)
            Box([X, 0.012, Z], [3.0, 0.025, 0.16], Palette.Marking, 0.18);
    // Lamp posts every 36 m, alternating sides, arm reaching over the outer lane.
    for (let X = -RoadHalf + 18; X <= RoadHalf - 18; X += 36)
    {
        const Side = (Math.round(X / 36) % 2 === 0) ? 1 : -1;
        const Z = Side * 11.2;
        Tube([X, 0, Z], [X, 8.6, Z], 0.11, Shade(Palette.Paint, 0.85));
        Tube([X, 8.6, Z], [X, 9.1, Z - Side * 3.1], 0.08, Shade(Palette.Paint, 0.85));
        Box([X, 9.05, Z - Side * 3.3], [0.9, 0.18, 0.5], Palette.LampGlow, 1.6);
    }
    // Overhead sign gantries.
    for (const Gx of [-430, -150, 150, 430])
    {
        for (const Side of [-1, 1]) Box([Gx, 3.1, Side * 11.3], [0.5, 6.2, 0.5], Palette.ConcreteDk);
        Box([Gx, 6.4, 0], [0.6, 0.9, 23.2], Palette.ConcreteDk);
        Box([Gx, 5.35, -4.6], [0.12, 2.1, 4.4], Hex('#1e5c3a'));
        Box([Gx, 5.35, 4.6], [0.12, 2.1, 4.4], Hex('#1e5c3a'));
    }

    //--------------------------------------------------------------------------------------------------------------------
    // ANCHORAGES + APPROACH VIADUCTS + HEADLANDS
    //--------------------------------------------------------------------------------------------------------------------
    for (const End of [-1, 1])
    {
        const Ax = End * (Spec.AnchorX + 12);
        // Stepped concrete mass the backstays dive into.
        Box([Ax, -7, 0], [34, 16, 27], Palette.Concrete);
        Box([Ax + End * 4, 4.5, 0], [26, 9, 21], Shade(Palette.Concrete, 0.96));
        Box([Ax + End * 8, 11, 0], [16, 6, 15], Palette.ConcreteDk);
        // Portal the roadway threads through.
        for (const Side of [-1, 1]) Box([Ax - End * 10, 5.5, Side * 12.8], [3.2, 19, 3.2], Palette.ConcreteDk);
        Box([Ax - End * 10, 13.6, 0], [3.2, 2.6, 28.8], Palette.ConcreteDk);
        // Approach viaduct: twin-column piers every 45 m.
        for (let X = Spec.AnchorX + 40; X <= Spec.RoadEndX - 12; X += 45)
        {
            for (const Side of [-1, 1])
                Box([End * X, (Spec.WaterY - 2) / 2, Side * 9.4], [2.4, -Spec.WaterY + 2, 3.0], Shade(Palette.Concrete, 0.93));
            Box([End * X, -1.6, 0], [3.4, 2.2, 23.5], Palette.Concrete);
        }
        // Headland the road disappears into.
        Tube([End * (Spec.RoadEndX + 78), Spec.WaterY - 6, 0], [End * (Spec.RoadEndX + 78), 40, 0], 88, Palette.Headland);
        Tube([End * (Spec.RoadEndX + 40), Spec.WaterY - 6, -30], [End * (Spec.RoadEndX + 40), 26, -30], 58, Palette.Rockface);
        Tube([End * (Spec.RoadEndX + 55), Spec.WaterY - 6, 55], [End * (Spec.RoadEndX + 55), 18, 55], 50, Palette.Headland);
        Tube([End * (Spec.RoadEndX + 12), Spec.WaterY - 6, -95], [End * (Spec.RoadEndX + 12), 8, -95], 42, Palette.Rockface);
        Tube([End * (Spec.RoadEndX + 24), Spec.WaterY - 6, 100], [End * (Spec.RoadEndX + 24), 12, 100], 48, Shade(Palette.Headland, 0.9));
    }

    return { Boxes, Tubes };
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TRAFFIC
//------------------------------------------------------------------------------------------------------------------------

const CarColors = ['#c8ccd2', '#20242a', '#e8e9ea', '#7a1f1f', '#24407a', '#c8a020', '#3a5a3a', '#586068', '#8a4a20', '#d8d4c8'].map(Hex);

export function SpawnTraffic(Count = 34)
{
    // Lanes: eastbound (+x) at z = +1.9/+5.5/+9.1, westbound at negatives. Lane speed rises toward the median.
    const Lanes = [];
    for (const Side of [-1, 1])
        for (let L = 0; L < 3; L++)
            Lanes.push({ Dir: Side, Z: Side * (1.9 + L * 3.6), Speed: 22 + (2 - L) * 3.2 });
    let Seed = 1234567;
    const Rand = () => (Seed = (Seed * 16807) % 2147483647) / 2147483647;
    const Cars = [];
    for (let C = 0; C < Count; C++)
    {
        const Lane = Lanes[C % Lanes.length];
        const Truck = Rand() < 0.16;
        Cars.push({
            Lane,
            X: -Spec.RoadEndX + Rand() * Spec.RoadEndX * 2,
            Speed: Lane.Speed * (0.92 + Rand() * 0.16),
            Truck,
            Color: CarColors[Math.floor(Rand() * CarColors.length)],
            Length: Truck ? 9.5 : 4.6,
        });
    }
    return Cars;
}

// 📝 Gap-aware cruise: each car chases its lane speed but yields to the vehicle ahead (min 22 m gap).
export function StepTraffic(Cars, Delta)
{
    for (const Car of Cars)
    {
        let Limit = Car.Lane.Speed;
        let Best = Infinity;
        for (const Other of Cars)
        {
            if (Other === Car || Other.Lane !== Car.Lane) continue;
            const Gap = (Other.X - Car.X) * Car.Lane.Dir - Car.Length;
            if (Gap > -Car.Length && Gap < Best) Best = Gap;
        }
        if (Best < 26) Limit = Math.min(Limit, Car.Speed * Clamp((Best - 9) / 17, 0.05, 1));
        Car.X += Car.Lane.Dir * (Car.Speed = Car.Speed + (Limit - Car.Speed) * Math.min(1, Delta * 2)) * Delta;
        if (Car.X > Spec.RoadEndX + 14) Car.X = -Spec.RoadEndX - 14;
        if (Car.X < -Spec.RoadEndX - 14) Car.X = Spec.RoadEndX + 14;
    }
}

// 📝 Per-frame car instances: body + cabin + lamp strips. Written into the dynamic tail of the box buffer.
export function CarBoxes(Cars, Out, FloatOffset)
{
    let At = FloatOffset;
    const Push = (Position, Size, Color, Emissive, Yaw) =>
    {
        const Model = Compose(Position, [Yaw, 0, 0], Size);
        const Normal = NormalOf(Model);
        Out.set(Model, At); Out.set(Normal, At + 16);
        Out[At + 28] = Color[0]; Out[At + 29] = Color[1]; Out[At + 30] = Color[2]; Out[At + 31] = Emissive;
        At += 32;
    };
    for (const Car of Cars)
    {
        const Yaw = Car.Lane.Dir > 0 ? 0 : Math.PI;
        const F = Car.Lane.Dir;                                              // forward sign
        if (Car.Truck)
        {
            Push([Car.X - F * 1.2, 1.75, Car.Lane.Z], [7.6, 2.6, 2.5], Car.Color, 0, Yaw);
            Push([Car.X + F * 3.3, 1.35, Car.Lane.Z], [2.2, 2.3, 2.4], Car.Color.map((V) => V * 0.85), 0, Yaw);
        }
        else
        {
            Push([Car.X, 0.82, Car.Lane.Z], [4.4, 0.72, 1.85], Car.Color, 0, Yaw);
            Push([Car.X - F * 0.3, 1.42, Car.Lane.Z], [2.2, 0.55, 1.65], Car.Color.map((V) => V * 0.72), 0, Yaw);
        }
        const Front = Car.X + F * (Car.Truck ? 4.45 : 2.25);
        const Rear = Car.X - F * (Car.Truck ? 5.05 : 2.25);
        const LampY = Car.Truck ? 1.0 : 0.72;
        Push([Front, LampY, Car.Lane.Z - 0.6], [0.14, 0.14, 0.4], [1, 0.95, 0.8], 2.2, Yaw);   // headlight
        Push([Front, LampY, Car.Lane.Z + 0.6], [0.14, 0.14, 0.4], [1, 0.95, 0.8], 2.2, Yaw);
        Push([Rear, LampY, Car.Lane.Z], [0.14, 0.12, 1.3], [1, 0.08, 0.05], 2.4, Yaw);         // tail bar
    }
    return At;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    UNIT GEOMETRY
//------------------------------------------------------------------------------------------------------------------------

// 📝 Unit box, 24 verts (pos3+normal3 interleaved), 36 indices, CCW-outward winding (frontFace ccw).
export function UnitBox()
{
    const Faces = [
        [[1, 0, 0],  [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]]],
        [[-1, 0, 0], [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]]],
        [[0, 1, 0],  [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]]],
        [[0, -1, 0], [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]]],
        [[0, 0, 1],  [[0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, -0.5, 0.5]]],
        [[0, 0, -1], [[-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5]]],
    ];
    const Verts = [];
    const Index = [];
    for (const [Normal, Corners] of Faces)
    {
        const Base = Verts.length / 6;
        for (const C of Corners) Verts.push(...C, ...Normal);
        Index.push(Base, Base + 1, Base + 2, Base, Base + 2, Base + 3);
    }
    return { Verts: new Float32Array(Verts), Index: new Uint16Array(Index) };
}

// 📝 Unit Y-cylinder (y ∈ [-0.5, 0.5], r = 1), 20-sided, capped.
export function UnitCylinder(Segments = 20)
{
    const Verts = [];
    const Index = [];
    for (let I = 0; I < Segments; I++)
    {
        const A = (I / Segments) * Math.PI * 2;
        const X = Math.cos(A), Z = Math.sin(A);
        Verts.push(X, -0.5, Z, X, 0, Z);   // side bottom
        Verts.push(X, 0.5, Z, X, 0, Z);    // side top
    }
    for (let I = 0; I < Segments; I++)
    {
        const B0 = I * 2, T0 = I * 2 + 1, B1 = ((I + 1) % Segments) * 2, T1 = ((I + 1) % Segments) * 2 + 1;
        Index.push(B0, T0, B1, B1, T0, T1);
    }
    const TopCenter = Verts.length / 6;
    Verts.push(0, 0.5, 0, 0, 1, 0);
    const TopRing = Verts.length / 6;
    for (let I = 0; I < Segments; I++)
    {
        const A = (I / Segments) * Math.PI * 2;
        Verts.push(Math.cos(A), 0.5, Math.sin(A), 0, 1, 0);
    }
    const BottomCenter = Verts.length / 6;
    Verts.push(0, -0.5, 0, 0, -1, 0);
    const BottomRing = Verts.length / 6;
    for (let I = 0; I < Segments; I++)
    {
        const A = (I / Segments) * Math.PI * 2;
        Verts.push(Math.cos(A), -0.5, Math.sin(A), 0, -1, 0);
    }
    for (let I = 0; I < Segments; I++)
    {
        const N = (I + 1) % Segments;
        Index.push(TopCenter, TopRing + N, TopRing + I);
        Index.push(BottomCenter, BottomRing + I, BottomRing + N);
    }
    return { Verts: new Float32Array(Verts), Index: new Uint16Array(Index) };
}

// 📝 Water sheet: N×N grid of (x, z) pairs over Extent metres; waves run in the vertex shader.
export function WaterGrid(N = 180, Extent = 7000)
{
    const Verts = new Float32Array(N * N * 2);
    let At = 0;
    for (let J = 0; J < N; J++)
        for (let I = 0; I < N; I++)
        {
            Verts[At++] = (I / (N - 1) - 0.5) * Extent;
            Verts[At++] = (J / (N - 1) - 0.5) * Extent;
        }
    const Index = new Uint16Array((N - 1) * (N - 1) * 6);
    At = 0;
    for (let J = 0; J < N - 1; J++)
        for (let I = 0; I < N - 1; I++)
        {
            const A = J * N + I, B = A + 1, C = A + N, D = C + 1;
            Index[At++] = A; Index[At++] = C; Index[At++] = B;   // up-facing CCW
            Index[At++] = B; Index[At++] = C; Index[At++] = D;
        }
    return { Verts, Index };
}
