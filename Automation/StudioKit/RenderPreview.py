#==========================================================================================================================================
#                                                        RENDERPREVIEW.PY
#==========================================================================================================================================
# 🧩 Software turntable renderer for the studio kit — no numpy, no PIL, no GPU. Scanline rasteriser with a depth
#    buffer, per-material shading from Materials.StudioFinishes, a three-point studio rig and a contact shadow,
#    written straight out as PNG. Used to eyeball the assets without opening SolidArc.
#
#    python3 Automation/StudioKit/RenderPreview.py [--only Name] [--width 1000] [--samples 2] [--sheet]

import argparse
import fnmatch
import math
import struct
import sys
import time
import zlib
from array import array
from pathlib import Path

ToolRoot = Path(__file__).resolve().parent
RepositoryRoot = ToolRoot.parents[1]
sys.path.insert(0, str(ToolRoot))

from Materials import StudioFinishes                                                         # noqa: E402
from MeshKit import Mesh, SolveNormals                                                       # noqa: E402

PreviewRoot = RepositoryRoot / 'Content' / 'Geometry' / 'StudioKit' / 'Previews'

KeyLight = (-0.42, -0.64, 0.64)
FillLight = (0.72, -0.30, 0.22)
RimLight = (0.30, 0.78, 0.44)
Backdrop = ((0.123, 0.133, 0.152), (0.031, 0.034, 0.041))                                    # top, bottom
GroundTone = (0.074, 0.078, 0.088)


#------------------------------------------------------------------------------------------------------------------------
#                                                      SMALL VECTOR HELPERS
#------------------------------------------------------------------------------------------------------------------------

def Unit(Vector):
    Magnitude = math.sqrt(Vector[0] ** 2 + Vector[1] ** 2 + Vector[2] ** 2)
    return (0.0, 0.0, 1.0) if Magnitude < 1.0e-12 else (Vector[0] / Magnitude, Vector[1] / Magnitude,
                                                        Vector[2] / Magnitude)


def Cross(A, B):
    return (A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0])


def Minus(A, B):
    return (A[0] - B[0], A[1] - B[1], A[2] - B[2])


def Dot(A, B):
    return A[0] * B[0] + A[1] * B[1] + A[2] * B[2]


#------------------------------------------------------------------------------------------------------------------------
#                                                         PNG OUTPUT
#------------------------------------------------------------------------------------------------------------------------

def WritePng(Path_, Width, Height, Pixels):
    """Pixels is a bytearray of Width · Height · 3 bytes."""
    Raw = bytearray()
    Stride = Width * 3
    for Row in range(Height):
        Raw.append(0)
        Raw += Pixels[Row * Stride:(Row + 1) * Stride]

    def Chunk(Kind, Payload):
        return (struct.pack('>I', len(Payload)) + Kind + Payload
                + struct.pack('>I', zlib.crc32(Kind + Payload) & 0xFFFFFFFF))

    Path_.parent.mkdir(parents=True, exist_ok=True)
    Path_.write_bytes(
        b'\x89PNG\r\n\x1a\n'
        + Chunk(b'IHDR', struct.pack('>IIBBBBB', Width, Height, 8, 2, 0, 0, 0))
        + Chunk(b'IDAT', zlib.compress(bytes(Raw), 6))
        + Chunk(b'IEND', b''))


#------------------------------------------------------------------------------------------------------------------------
#                                                          SHADING
#------------------------------------------------------------------------------------------------------------------------

def ShadeMaterial(Finish, Normal, Eye):
    """Three-point studio rig: a soft key, a cool fill, a warm rim, plus a Blinn highlight scaled by the finish."""
    BaseColour = Finish.get('BaseColour', (0.6, 0.6, 0.6))
    Metallic = Finish.get('Metallic', 0.0)
    Roughness = max(0.04, Finish.get('Roughness', 0.5))
    Emissive = Finish.get('Emissive', (0.0, 0.0, 0.0))

    Key = max(0.0, Dot(Normal, KeyLight))
    Fill = max(0.0, Dot(Normal, FillLight))
    Rim = max(0.0, Dot(Normal, RimLight))
    Wrap = 0.5 + 0.5 * Normal[2]

    Gloss = (2.0 / (Roughness ** 4 + 1.0e-4)) - 2.0
    Gloss = min(Gloss, 2048.0)
    Half = Unit((KeyLight[0] + Eye[0], KeyLight[1] + Eye[1], KeyLight[2] + Eye[2]))
    Specular = (max(0.0, Dot(Normal, Half)) ** Gloss) * (0.04 + 0.96 * Metallic) * (1.0 - Roughness * 0.6)
    Facing = 1.0 - max(0.0, Dot(Normal, Eye))
    Fresnel = (Facing ** 5) * (0.30 - 0.22 * Metallic)

    Ambient = 0.21 + 0.20 * Wrap
    Diffuse = 1.30 * Key + 0.42 * Fill + 0.26 * Rim ** 2
    Tint = 1.0 - 0.72 * Metallic                                                             # metals lose diffuse

    Output = []
    for Channel in range(3):
        Cool = (0.94, 0.97, 1.06)[Channel]
        Warm = (1.07, 0.99, 0.90)[Channel]
        Value = BaseColour[Channel] * (Ambient * Cool + Diffuse * Tint * Warm)
        Value += BaseColour[Channel] * Metallic * (0.42 * Key + 0.18 * Fill)
        Value += Specular * (0.85 + 0.15 * BaseColour[Channel]) * 1.5
        Value += Fresnel * 0.6
        Value += Emissive[Channel] * 2.6
        Output.append(Value)
    return Output


def ToneMap(Value):
    Value = max(0.0, Value)
    Value = (Value * (2.51 * Value + 0.03)) / (Value * (2.43 * Value + 0.59) + 0.14)         # ACES-ish
    return min(255, int((Value ** (1.0 / 2.2)) * 255.0 + 0.5))


#------------------------------------------------------------------------------------------------------------------------
#                                                        THE RASTERISER
#------------------------------------------------------------------------------------------------------------------------

def RenderMesh(Mesh_, Width, Height, Azimuth=38.0, Elevation=20.0, CreaseAngle=42.0, Margin=1.06,
               Focus=None):
    """📝 `Focus` is an optional (Low, High) box to frame instead of the whole part — a close-up on one joint.

       Whole-part previews are how the barn-door overlap and the leg-into-collar butt joints got through: at
       760 pixels a tripod leg is four pixels wide and a missing hinge looks like a shadow. Joints have to be
       rendered at the scale they are inspected at."""
    Positions, Normals, Groups = SolveNormals(Mesh_, CreaseAngle)
    if not Positions:
        return bytearray(Width * Height * 3)

    Low = [min(Point[Axis] for Point in Positions) for Axis in range(3)]
    High = [max(Point[Axis] for Point in Positions) for Axis in range(3)]
    Floor = Low[2]                                   # the part's own ground plane, never the close-up's bottom
    if Focus is not None:
        Low, High = [list(Edge) for Edge in Focus]
    Centre = [(Low[Axis] + High[Axis]) * 0.5 for Axis in range(3)]
    Span = max(max(High[Axis] - Low[Axis] for Axis in range(3)), 1.0e-4)

    Swing, Lift = math.radians(Azimuth), math.radians(Elevation)
    Direction = (math.cos(Lift) * math.cos(Swing), math.cos(Lift) * math.sin(Swing), math.sin(Lift))
    Distance = Span * 3.10
    EyePoint = tuple(Centre[Axis] + Direction[Axis] * Distance for Axis in range(3))
    Forward = Unit(Minus(Centre, EyePoint))
    Right = Unit(Cross(Forward, (0.0, 0.0, 1.0)))
    Up = Cross(Right, Forward)
    Eye = tuple(-Value for Value in Forward)

    Focal = (Width * 0.5) / math.tan(math.radians(26.0))

    #-- Auto-frame: project the bounding box and solve the zoom that just fits it -----------------------------------
    Extremes = []
    for Corner in range(8):
        Point = (Low[0] if Corner & 1 else High[0], Low[1] if Corner & 2 else High[1],
                 Low[2] if Corner & 4 else High[2])
        Offset = Minus(Point, EyePoint)
        Depth = max(Dot(Offset, Forward), 1.0e-4)
        Extremes.append((Focal * Dot(Offset, Right) / Depth, Focal * Dot(Offset, Up) / Depth))
    Reach = max(max(abs(Horizontal) / (Width * 0.5), abs(Vertical) / (Height * 0.5))
                for Horizontal, Vertical in Extremes)
    Scale = 1.0 / (Reach * Margin) if Reach > 1.0e-6 else 1.0

    #-- Project ---------------------------------------------------------------------------------------------------------
    Screen = []
    for Point in Positions:
        Offset = Minus(Point, EyePoint)
        Depth = Dot(Offset, Forward)
        if Depth < 1.0e-5:
            Screen.append(None)
            continue
        Screen.append((Width * 0.5 + Focal * Scale * Dot(Offset, Right) / Depth,
                       Height * 0.52 - Focal * Scale * Dot(Offset, Up) / Depth,
                       Depth))

    Frame = bytearray(Width * Height * 3)
    Depths = array('f', [1.0e30]) * (Width * Height)

    #-- Backdrop and ground ---------------------------------------------------------------------------------------------
    for Row in range(Height):
        Blend = Row / max(1, Height - 1)
        Soft = Blend ** 1.35
        Tone = [Backdrop[0][Channel] * (1.0 - Soft) + Backdrop[1][Channel] * Soft for Channel in range(3)]
        Vignette = 1.0 - 0.22 * abs(Blend - 0.42)
        Packed = bytes(ToneMap(Tone[Channel] * Vignette) for Channel in range(3))
        Frame[Row * Width * 3:(Row + 1) * Width * 3] = Packed * Width

    #-- Contact shadow: splat the silhouette onto the ground plane before the solids go down ----------------------------
    GroundZ = Floor
    Shadow = {}
    if GroundZ > -1.0e5:
        for Material, Indices in Groups.items():
            for Slot in range(0, len(Indices), 3):
                for Corner in Indices[Slot:Slot + 3]:
                    Point = Positions[Corner]
                    Drop = (Point[0] - (Point[2] - GroundZ) * 0.34, Point[1] + (Point[2] - GroundZ) * 0.20, GroundZ)
                    Offset = Minus(Drop, EyePoint)
                    Depth = Dot(Offset, Forward)
                    if Depth < 1.0e-5:
                        continue
                    Column = int(Width * 0.5 + Focal * Scale * Dot(Offset, Right) / Depth)
                    Row = int(Height * 0.52 - Focal * Scale * Dot(Offset, Up) / Depth)
                    Height_ = min(1.0, max(0.0, (Point[2] - GroundZ) / max(Span * 0.35, 1.0e-5)))
                    Key = (Column, Row)
                    Previous = Shadow.get(Key)
                    if Previous is None or Height_ < Previous:
                        Shadow[Key] = Height_
        for (Column, Row), Height_ in Shadow.items():
            Strength = 0.66 * (1.0 - Height_) ** 2
            for Du in (-1, 0, 1):
                for Dv in (-1, 0, 1):
                    X, Y = Column + Du, Row + Dv
                    if 0 <= X < Width and 0 <= Y < Height:
                        Slot = (Y * Width + X) * 3
                        Falloff = Strength * (1.0 if Du == 0 and Dv == 0 else 0.45)
                        for Channel in range(3):
                            Frame[Slot + Channel] = max(0, min(255, int(
                                Frame[Slot + Channel] * (1.0 - Falloff)
                                + GroundTone[Channel] * 255.0 * Falloff)))

    #-- Solids ----------------------------------------------------------------------------------------------------------
    for Material, Indices in Groups.items():
        Finish = StudioFinishes.get(Material, {})
        Opacity = Finish.get('Opacity', 1.0)
        Cache = {}
        for Slot in range(0, len(Indices), 3):
            A, B, C = Indices[Slot], Indices[Slot + 1], Indices[Slot + 2]
            PointA, PointB, PointC = Screen[A], Screen[B], Screen[C]
            if PointA is None or PointB is None or PointC is None:
                continue
            Area = ((PointB[0] - PointA[0]) * (PointC[1] - PointA[1])
                    - (PointB[1] - PointA[1]) * (PointC[0] - PointA[0]))
            if Area >= -1.0e-9 and not Finish.get('DoubleSided', False):
                continue                                                                     # back face
            if abs(Area) < 1.0e-9:
                continue

            Left = max(0, int(min(PointA[0], PointB[0], PointC[0])))
            RightEdge = min(Width - 1, int(max(PointA[0], PointB[0], PointC[0])) + 1)
            Top = max(0, int(min(PointA[1], PointB[1], PointC[1])))
            Bottom = min(Height - 1, int(max(PointA[1], PointB[1], PointC[1])) + 1)
            if Left > RightEdge or Top > Bottom:
                continue

            Flip = -1.0 if Area > 0.0 else 1.0
            Shades = []
            for Corner in (A, B, C):
                Normal = Normals[Corner]
                if Flip < 0.0:
                    Normal = (-Normal[0], -Normal[1], -Normal[2])
                Rounded = (round(Normal[0], 3), round(Normal[1], 3), round(Normal[2], 3))
                Tone = Cache.get(Rounded)
                if Tone is None:
                    Tone = ShadeMaterial(Finish, Normal, Eye)
                    Cache[Rounded] = Tone
                Shades.append(Tone)

            Inverse = 1.0 / Area
            OneA, OneB, OneC = 1.0 / PointA[2], 1.0 / PointB[2], 1.0 / PointC[2]
            for Row in range(Top, Bottom + 1):
                PixelY = Row + 0.5
                RowBase = Row * Width
                for Column in range(Left, RightEdge + 1):
                    PixelX = Column + 0.5
                    WeightA = ((PointB[0] - PixelX) * (PointC[1] - PixelY)
                               - (PointB[1] - PixelY) * (PointC[0] - PixelX)) * Inverse
                    if WeightA < 0.0:
                        continue
                    WeightB = ((PointC[0] - PixelX) * (PointA[1] - PixelY)
                               - (PointC[1] - PixelY) * (PointA[0] - PixelX)) * Inverse
                    if WeightB < 0.0:
                        continue
                    WeightC = 1.0 - WeightA - WeightB
                    if WeightC < 0.0:
                        continue
                    Depth = 1.0 / (WeightA * OneA + WeightB * OneB + WeightC * OneC)
                    Pixel = RowBase + Column
                    if Depth >= Depths[Pixel]:
                        continue
                    if Opacity >= 0.999:
                        Depths[Pixel] = Depth
                    Slot3 = Pixel * 3
                    for Channel in range(3):
                        Value = (Shades[0][Channel] * WeightA + Shades[1][Channel] * WeightB
                                 + Shades[2][Channel] * WeightC)
                        Mapped = ToneMap(Value)
                        if Opacity < 0.999:
                            Mapped = int(Mapped * Opacity + Frame[Slot3 + Channel] * (1.0 - Opacity))
                        Frame[Slot3 + Channel] = Mapped
    return Frame


def Downsample(Frame, Width, Height, Factor):
    if Factor <= 1:
        return Frame, Width, Height
    OutWidth, OutHeight = Width // Factor, Height // Factor
    Output = bytearray(OutWidth * OutHeight * 3)
    Weight = Factor * Factor
    for Row in range(OutHeight):
        for Column in range(OutWidth):
            Totals = [0, 0, 0]
            for Du in range(Factor):
                Base = ((Row * Factor + Du) * Width + Column * Factor) * 3
                for Dv in range(Factor):
                    Slot = Base + Dv * 3
                    Totals[0] += Frame[Slot]
                    Totals[1] += Frame[Slot + 1]
                    Totals[2] += Frame[Slot + 2]
            Slot = (Row * OutWidth + Column) * 3
            Output[Slot] = Totals[0] // Weight
            Output[Slot + 1] = Totals[1] // Weight
            Output[Slot + 2] = Totals[2] // Weight
    return Output, OutWidth, OutHeight



#------------------------------------------------------------------------------------------------------------------------
#                                                   CONTACT SHEET LABELLING
#------------------------------------------------------------------------------------------------------------------------
# 📝 A 5 x 7 cell font, one hex digit per row, so the sheet can caption itself without shipping a typeface.

Glyphs = {
    'A': '6999F99', 'B': 'E99E99E', 'C': '6988896', 'D': 'E99999E', 'E': 'F88E88F', 'F': 'F88E888',
    'G': '698B996', 'H': '999F999', 'I': 'E44444E', 'J': '3111996', 'K': '9ACCA99', 'L': '888888F',
    'M': '9FF9999', 'N': '9DDBB99', 'O': '6999996', 'P': 'E99E888', 'Q': '69999B5', 'R': 'E99EA99',
    'S': '788611E', 'T': 'F444444', 'U': '9999996', 'V': '9999966', 'W': '9999FF9', 'X': '9966699',
    'Y': '9996444', 'Z': 'F12488F', '0': '69BD996', '1': '4C4444E', '2': '691248F', '3': 'F126196',
    '4': '26AF222', '5': 'F8E1196', '6': '698E996', '7': 'F112444', '8': '6996996', '9': '6997196',
    '.': '0000004', '-': '000E000', ':': '0040040', ',': '0000044', '/': '1124488', ' ': '0000000',
}


def DrawText(Frame, Width, Height, Column, Row, Text, Tone=(235, 238, 245), Scale=2):
    for Letter in Text.upper():
        Pattern = Glyphs.get(Letter, Glyphs.get(Letter.lower(), Glyphs[' ']))
        for LineIndex in range(min(7, len(Pattern))):
            Bits = int(Pattern[LineIndex], 16)
            for BitIndex in range(4):
                if Bits & (8 >> BitIndex):
                    for Du in range(Scale):
                        for Dv in range(Scale):
                            X = Column + BitIndex * Scale + Du
                            Y = Row + LineIndex * Scale + Dv
                            if 0 <= X < Width and 0 <= Y < Height:
                                Slot = (Y * Width + X) * 3
                                Frame[Slot] = Tone[0]
                                Frame[Slot + 1] = Tone[1]
                                Frame[Slot + 2] = Tone[2]
        Column += 5 * Scale
    return Column


def FocusBox(Kit, Pattern, Pad, Motion=None, Time=0.0):
    """The bounding box of every solid whose caption matches `Pattern`, grown by `Pad` metres of context.

       📝 The box has to be taken in the SAME pose the frame is rendered in. Focus on a ram at rest and
       then render the boom up and the close-up looks at where the ram used to be."""
    from Assembly import RigApply, RigIdentity
    World = Kit.Pose(Motion, Time) if getattr(Kit, 'Links', None) else {None: RigIdentity()}
    Edges = []
    for Record in Kit.Solids:
        Caption = getattr(Record, 'Caption', '')
        if not (fnmatch.fnmatch(Caption, Pattern) or Pattern.lower() in Caption.lower()):
            continue
        Scratch = Mesh()
        Record.Tessellate(Scratch)
        Transform = World.get(getattr(Record, 'Link', None), RigIdentity())
        Edges.extend(RigApply(Transform, Point) for Point in Scratch.Positions)
    if not Edges:
        return None
    Low = tuple(min(Point[Axis] for Point in Edges) - Pad for Axis in range(3))
    High = tuple(max(Point[Axis] for Point in Edges) + Pad for Axis in range(3))
    return Low, High


def Main():
    #-- 📝 One catalogue, imported, not three lists kept in step by hand. A part that is in the build
    #   but not in this list is worse than a part that is in neither: it ships, and nothing ever looks
    #   at it. That is exactly how the first aeroplane here passed its build and rendered nothing.
    from BuildStudioKit import KitCatalogue

    Catalogue = list(KitCatalogue)

    Parser = argparse.ArgumentParser(description='Render preview sheets for the studio kit.')
    Parser.add_argument('--only', default='')
    #-- 📝 `--only` matches part names, and a department is not a name: parts in a department may share
    #   no substring at all. The catalogue already knows which shelf each part came off, so ask it.
    Parser.add_argument('--department', default='', help='render one department, e.g. Fixtures')
    Parser.add_argument('--width', type=int, default=760)
    Parser.add_argument('--height', type=int, default=0)
    Parser.add_argument('--samples', type=int, default=2, help='supersampling factor')
    Parser.add_argument('--azimuth', type=float, default=None)
    Parser.add_argument('--elevation', type=float, default=None)
    Parser.add_argument('--focus', default='', help='frame a close-up on the solids matching this pattern')
    Parser.add_argument('--pad', type=float, default=0.040, help='metres of context around a --focus close-up')
    Parser.add_argument('--pose', default='', help='render a clip instead of the rest pose: "name" or "index"')
    Parser.add_argument('--time', type=float, default=0.0, help='seconds into --pose to freeze the rig at')
    Parser.add_argument('--suffix', default='', help='write to Name+suffix.png instead of Name.png')
    Parser.add_argument('--sheet', action='store_true', help='also tile every preview into one sheet')
    Parser.add_argument('--columns', type=int, default=4)
    Options = Parser.parse_args()
    Height = Options.height or int(Options.width * 0.72)
    #   📝 A few parts have a business end, and the house angle looks at the wrong one. A reefer seen from
    #      its doors is a white box: everything that makes it a reefer is on the other end.
    HouseAngles = {'SwitchbackIndustrialStair': (-38.0, 18.0),
                   'Iso20Refrigerated': (-150.0, 16.0),
                   'Iso20Freight': (-38.0, 18.0),
                   'Iso40HighCubeFreight': (-38.0, 18.0),
                   'Iso10SecureStore': (-38.0, 18.0),
                   'StudioOfficeContainer': (-38.0, 18.0),
                   'WorkshopServiceContainer': (-38.0, 18.0),
                   'MarketKioskContainer': (-38.0, 18.0),
                   'GeometricTriangleCeilingMatrix': (38.0, -30.0),
                   'TrackMountedCobSpotlight': (38.0, -20.0),
                   'VisoredStreetSignal': (-70.0, 10.0),
                   'MastArmCountdownSignal': (-70.0, 10.0),
                   'CrosswalkCountdownSignal': (-70.0, 10.0),
                   'PortableCountdownSignal': (-90.0, 0.0),
                   'StreetCountdownSignal': (-90.0, 0.0),
                   'PedestalSetFan': (-60.0, 18.0),
                   'FloorTurboFan': (-60.0, 18.0),
                   'LargeDrumSetFan': (-60.0, 18.0)}

    PreviewRoot.mkdir(parents=True, exist_ok=True)
    Tiles = []
    for Department, Builder in Catalogue:
        if Options.department and Options.department.lower() != Department.lower():
            continue
        Kit = Builder()
        if Options.only and Options.only.lower() not in Kit.Name.lower():
            continue
        Started = time.time()
        #-- 📝 A rest-pose render proves as little as a rest-pose audit: a linkage only reads as connected
        #   or broken once it has moved. `--pose` freezes the rig mid-clip and renders THAT.
        Clip = None
        if Options.pose:
            Choices = getattr(Kit, 'Clips', [])
            if Options.pose.isdigit() and int(Options.pose) < len(Choices):
                Clip = Choices[int(Options.pose)]
            else:
                Clip = next((Each for Each in Choices if Options.pose.lower() in Each.Name.lower()), None)
            if Clip is None:
                print('%-24s no clip matches %r' % (Kit.Name, Options.pose))
                continue
        Mesh_ = Kit.Tessellate(Clip, Options.time)
        Focus = FocusBox(Kit, Options.focus, Options.pad, Clip, Options.time) if Options.focus else None
        if Options.focus and Focus is None:
            print('%-24s no solid matches %r' % (Kit.Name, Options.focus))
            continue
        Azimuth, Elevation = HouseAngles.get(Kit.Name, (38.0, 18.0))
        if Options.azimuth is not None:
            Azimuth = Options.azimuth
        if Options.elevation is not None:
            Elevation = Options.elevation
        Frame = RenderMesh(Mesh_, Options.width * Options.samples, Height * Options.samples,
                           Azimuth, Elevation, Focus=Focus)
        Frame, OutWidth, OutHeight = Downsample(Frame, Options.width * Options.samples,
                                                Height * Options.samples, Options.samples)
        Low, High = Mesh_.Bounds()
        if Focus is None:
            Caption = '%s  %dx%dx%d MM' % (Kit.Name, round((High[0] - Low[0]) * 1000),
                                           round((High[1] - Low[1]) * 1000), round((High[2] - Low[2]) * 1000))
        else:
            Caption = '%s  %s' % (Kit.Name, Options.focus.upper())
        DrawText(Frame, OutWidth, OutHeight, 14, OutHeight - 24, Caption, (226, 232, 244), 2)
        Destination = PreviewRoot / ('%s%s.png' % (Kit.Name, Options.suffix))
        WritePng(Destination, OutWidth, OutHeight, Frame)
        Tiles.append((Frame, OutWidth, OutHeight))
        print('%-24s %4d x %-4d  %6.1f s  %s' % (Kit.Name, OutWidth, OutHeight, time.time() - Started,
                                                 Destination.relative_to(RepositoryRoot)))

    if Options.sheet and Tiles:
        Columns = Options.columns
        Rows = (len(Tiles) + Columns - 1) // Columns
        TileWidth, TileHeight = Tiles[0][1], Tiles[0][2]
        Gap, Lip = 6, 46
        SheetWidth = Columns * TileWidth + (Columns + 1) * Gap
        SheetHeight = Rows * TileHeight + (Rows + 1) * Gap + Lip
        Sheet = bytearray([17, 18, 22] * (SheetWidth * SheetHeight))
        DrawText(Sheet, SheetWidth, SheetHeight, Gap + 8, 14,
                 'FRONTIER STUDIO KIT - %d PARTS - SOLIDARC PARAMETRIC SOURCE - METRES Z UP' % len(Tiles),
                 (210, 218, 236), 3)
        for Index, (Frame, TileW, TileH) in enumerate(Tiles):
            Column = Gap + (Index % Columns) * (TileWidth + Gap)
            Row = Lip + Gap + (Index // Columns) * (TileHeight + Gap)
            for Line in range(TileH):
                Start = ((Row + Line) * SheetWidth + Column) * 3
                Sheet[Start:Start + TileW * 3] = Frame[Line * TileW * 3:(Line + 1) * TileW * 3]
        SheetPath = PreviewRoot / 'StudioKitContactSheet.png'
        WritePng(SheetPath, SheetWidth, SheetHeight, Sheet)
        print('Contact sheet -> %s (%d x %d)' % (SheetPath.relative_to(RepositoryRoot), SheetWidth, SheetHeight))
    return 0


if __name__ == '__main__':
    raise SystemExit(Main())
