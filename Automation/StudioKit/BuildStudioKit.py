#==========================================================================================================================================
#                                                        BUILDSTUDIOKIT.PY
#==========================================================================================================================================
# 🧩 Generate the camera, lighting, fixture, grip and traffic asset kit: parametric .solidarc documents plus tessellated .glb/.obj
#    meshes, then validate every document against the Sketcher decoder rules.
#
#    python3 Automation/StudioKit/BuildStudioKit.py [--only Name] [--skip-mesh] [--crease 42]

import argparse
import collections
import json
import sys
import time
from pathlib import Path

ToolRoot = Path(__file__).resolve().parent
RepositoryRoot = ToolRoot.parents[1]
sys.path.insert(0, str(ToolRoot))

import MeshKit                                                                               # noqa: E402
from Materials import StudioFinishes                                                         # noqa: E402
from Parts.Aircraft import (BuildCarrierFighter, BuildInlineFighter,                          # noqa: E402
                            BuildTwinBoomFighter)
from Parts.Camera import (BuildBallHeadTravelTripod, BuildCameraSliderRail, BuildCameraSliderTrack,  # noqa: E402,E501
                            BuildCameraTripod)                          # noqa: E402
from Parts.CineCameras import (                                                             # noqa: E402
    BuildCompactCinemaCamera, BuildMediumFormatStudioCamera, BuildMirrorlessHybridCamera,
    BuildProductionCinemaCamera,
)
from Parts.Armour import BuildMainBattleTank, BuildReconTank, BuildTrackedIfv, BuildTrackUnit  # noqa: E402,E501
from Parts.Ships import BuildGreekTrireme, BuildRomanMerchantman, BuildVikingLongship  # noqa: E402,E501
from Parts.Automation import (BuildDeckCarrierAgv, BuildForkStackerAgv,                       # noqa: E402
                              BuildHeavyTransporterAgv, BuildTuggerAgv)
from Parts.Cones import (                                                                    # noqa: E402
    BuildConstructionCone, BuildDrivingCone, BuildRacingPylon, BuildWarningCone,
)
from Parts.Cranes import (                                                                   # noqa: E402
    BuildCargoDeckGrabCrane, BuildContainerGantryCrane, BuildPillarJibCrane,
    BuildTelescopicBoomCrane,
)
from Parts.PortCranes import PortCraneBuilders
from Parts.ContainerRedesign import (BuildIso20Freight, BuildIso40HighCubeFreight,
                                     BuildIso10SecureStore, BuildIso20Refrigerated)
from Parts.ErgonomicContainers import ErgonomicContainerBuilders
from Parts.Fixtures import (                                                                 # noqa: E402
    BuildChevronLineArray, BuildDomeShadePendant, BuildFoldedPlatePendant, BuildLinearTubePendant,
    BuildStrapSpotPendant, BuildTrackSpotRun, BuildTroughBattenPendant, BuildTwinTubeYokePendant,
)
from Parts.IndustrialFactory import IndustrialFactoryBuilders
from Parts.SetFans import SetFanBuilders                                                    # noqa: E402
from Parts.StreetTraffic import StreetTrafficBuilders                                          # noqa: E402
from Parts.TrafficSignals import TrafficSignalBuilders                                      # noqa: E402
from Parts.ArchitecturalLighting import ArchitecturalLightingBuilders                        # noqa: E402

from Parts.Garage import (BuildCordlessDrill, BuildHydraulicFloorJack,
                            BuildGasCylinderTrolley, BuildJackStandPair, BuildRollingToolCabinet, BuildTyreCarouselRack, BuildWorkbench,
                            BuildHighBayLight, BuildHorizontalAxleTyreCarousel,
                            BuildVerticalTyreCarousel, BuildTwoPostVehicleLift, BuildCircularRotatorCrane)                                                  # noqa: E402,E501
from Parts.Grip import (                                                                     # noqa: E402
    BuildAppleBox, BuildCableCoil, BuildCenturyStand, BuildCStandGripArm, BuildLightingTruss,
    BuildPolyBounceBoardStand, BuildRoundReflector,
    BuildSandBag, BuildSolidFlag, BuildVideoVillageCart,
)
from Parts.Lighting import (BuildArriHmiFresnelLight, BuildCobMonolightFresnel,            # noqa: E402,E501
                            BuildEllipsoidalProfileSpot, BuildFresnelSpotLight,
                            BuildHmiBallastUnit, BuildLedPanelLight, BuildLowFloorHmiFresnel,
                            BuildParabolicSoftbox, BuildRectangularSoftbox, BuildSlimSoftbox,
                            BuildStageFogMachine, BuildStripSoftbox, BuildTwinHeadWorkLight)
from Parts.MotorsportTrackProps import MotorsportTrackPropBuilders                           # noqa: E402
from Parts.Robots import (                                                                   # noqa: E402
    BuildCarWashGantry, BuildEngineTechnician, BuildPaintRobot, BuildSpotWeldRobot,
    BuildWheelCarryFitRobot, BuildWheelChangeRobot,
)
from ValidateSolidArc import ValidateDocument                                                # noqa: E402

DocumentRoot = RepositoryRoot / 'Content' / 'SolidArc' / 'StudioKit'
MeshRoot = RepositoryRoot / 'Content' / 'Geometry' / 'StudioKit'

GroundTolerance = 0.0005                                                                     # half a millimetre

KitCatalogue = [
    ('Camera', BuildMirrorlessHybridCamera),
    ('Camera', BuildCompactCinemaCamera),
    ('Camera', BuildProductionCinemaCamera),
    ('Camera', BuildMediumFormatStudioCamera),
    ('Camera', BuildCameraTripod),
    ('Camera', BuildCameraSliderTrack),
    ('Camera', BuildBallHeadTravelTripod),
    ('Camera', BuildCameraSliderRail),
    *[('Lighting', Builder) for Builder in SetFanBuilders],
    ('Lighting', BuildFresnelSpotLight),
    ('Lighting', BuildArriHmiFresnelLight),
    ('Lighting', BuildLowFloorHmiFresnel),
    ('Lighting', BuildHmiBallastUnit),
    ('Lighting', BuildParabolicSoftbox),
    ('Lighting', BuildLedPanelLight),
    ('Lighting', BuildEllipsoidalProfileSpot),
    ('Lighting', BuildStripSoftbox),
    ('Lighting', BuildCobMonolightFresnel),
    ('Lighting', BuildTwinHeadWorkLight),
    ('Lighting', BuildRectangularSoftbox),
    ('Lighting', BuildSlimSoftbox),
    ('Lighting', BuildStageFogMachine),
    *[('Fixtures', Builder) for Builder in ArchitecturalLightingBuilders],
    ('Fixtures', BuildLinearTubePendant),
    ('Fixtures', BuildTwinTubeYokePendant),
    ('Fixtures', BuildTroughBattenPendant),
    ('Fixtures', BuildFoldedPlatePendant),
    ('Fixtures', BuildStrapSpotPendant),
    ('Fixtures', BuildTrackSpotRun),
    ('Fixtures', BuildDomeShadePendant),
    ('Fixtures', BuildChevronLineArray),
    *[('Traffic', Builder) for Builder in TrafficSignalBuilders],
    *[('Traffic', Builder) for Builder in StreetTrafficBuilders],
    ('Traffic', BuildConstructionCone),
    ('Traffic', BuildWarningCone),
    ('Traffic', BuildRacingPylon),
    ('Traffic', BuildDrivingCone),
    ('Cargo', BuildIso20Freight),
    ('Cargo', BuildIso40HighCubeFreight),
    ('Cargo', BuildIso20Refrigerated),
    ('Cargo', BuildIso10SecureStore),
    *[('Cargo', Builder) for Builder in ErgonomicContainerBuilders],
    ('Grip', BuildCenturyStand),
    ('Grip', BuildCStandGripArm),
    ('Grip', BuildRoundReflector),
    ('Grip', BuildPolyBounceBoardStand),
    ('Grip', BuildSolidFlag),
    ('Grip', BuildLightingTruss),
    *[('Traffic', Builder) for Builder in MotorsportTrackPropBuilders],
    *[('Industrial', Builder) for Builder in IndustrialFactoryBuilders],
    ('Robotics', BuildCarWashGantry),
    ('Robotics', BuildWheelChangeRobot),
    ('Robotics', BuildWheelCarryFitRobot),
    ('Robotics', BuildPaintRobot),
    ('Robotics', BuildEngineTechnician),
    ('Robotics', BuildSpotWeldRobot),
    ('Grip', BuildAppleBox),
    ('Grip', BuildSandBag),
    ('Grip', BuildCableCoil),
    ('Grip', BuildVideoVillageCart),
    ('Aircraft', BuildCarrierFighter),
    ('Aircraft', BuildInlineFighter),
    ('Aircraft', BuildTwinBoomFighter),
    ('Automation', BuildDeckCarrierAgv),
    ('Automation', BuildTuggerAgv),
    ('Automation', BuildForkStackerAgv),
    ('Automation', BuildHeavyTransporterAgv),
    *[('Cranes', Builder) for Builder in PortCraneBuilders],
    ('Cranes', BuildContainerGantryCrane),
    ('Cranes', BuildCargoDeckGrabCrane),
    ('Cranes', BuildPillarJibCrane),
    ('Cranes', BuildTelescopicBoomCrane),
    ('Armour', BuildTrackUnit),
    ('Armour', BuildMainBattleTank),
    ('Armour', BuildTrackedIfv),
    ('Armour', BuildReconTank),
    ('Ships', BuildVikingLongship),
    ('Ships', BuildGreekTrireme),
    ('Garage', BuildCordlessDrill),
    ('Garage', BuildHydraulicFloorJack),
    ('Garage', BuildJackStandPair),
    ('Garage', BuildGasCylinderTrolley),
    ('Garage', BuildRollingToolCabinet),
    ('Garage', BuildWorkbench),
    ('Garage', BuildTyreCarouselRack),
    ('Garage', BuildHighBayLight),
    ('Garage', BuildVerticalTyreCarousel),
    ('Garage', BuildHorizontalAxleTyreCarousel),
    ('Garage', BuildTwoPostVehicleLift),
    ('Garage', BuildCircularRotatorCrane),
    ('Ships', BuildRomanMerchantman),
]


def FormatBounds(Low, High):
    return '%.0f x %.0f x %.0f mm' % tuple((High[Axis] - Low[Axis]) * 1000.0 for Axis in range(3))


def SweptPoses(Kit, Samples=5):
    """📝 Rest pose plus a handful of sampled frames from every clip.

       A rigged part has no single shape, so the gates that make the kit trustworthy — does it stay on its
       declared plane, does it stay inside the extent the manifest advertises — have to be asked of the
       motion, not of one frame of it. A boom that rises through the ceiling of its own bounds, or a wheel
       trolley whose lift dips below the floor, is a fault you would otherwise meet in the viewer."""
    Poses = [('rest', None, 0.0)]
    for Motion in Kit.Clips:
        for Step in range(Samples):
            Time = Motion.Duration * Step / float(Samples)
            Poses.append(('%s@%.1fs' % (Motion.Name, Time), Motion, Time))
    if Kit.Name in ('ShipToShoreContainerCrane','RailYardContainerGantry','RubberTyredContainerGantry',
                     'MobileHarbourContainerCrane','RailPortalHarbourCrane'):
        for Motion in Kit.Clips:
            for Step in range(37):
                Time = Motion.Duration * Step / 36.0
                Poses.append(('%s@%.2fs' % (Motion.Name, Time), Motion, Time))
    # Fan sliders can select pitch/yaw independently, beyond the demo clip's sampled path.
    # Sample their full range for floor and extent checks, with a small conservative envelope below.
    if all(Kit.LinkOf(Name) for Name in ('Yaw', 'Pitch', 'Rotor')):
        class AimPose:
            def __init__(self, Yaw, Pitch):
                self.Values = {'Yaw': Yaw, 'Pitch': Pitch, 'Rotor': 0}
            def Value(self, Name, Time):
                return self.Values.get(Name, 0.0)
        for Yaw in (-35, -17.5, 0, 17.5, 35):
            for Pitch in (-15, 0, 15):
                Poses.append(('aim %s/%s' % (Yaw,Pitch), AimPose(Yaw,Pitch), 0))
    return Poses


def OpenSolids(Kit):
    """📝 Name every solid of this part whose surface is not closed.

       `InspectKit` decides what is inside what by casting a ray and counting crossings, and `MeshKit`'s GLB
       writer solves normals across shared edges — both are only meaningful on a closed surface. So this is a
       standing contract rather than a sentence in a README, and the build enforces it.

       Coincident vertices are merged first. A revolve or a loft deliberately duplicates its seam ring so the
       two sides can carry different normals, which leaves unmatched directed edges in a surface that is
       perfectly closed geometrically; comparing raw indices would fail a quarter of the kit for shading
       bookkeeping. Merge by position, then every directed edge must have exactly one opposite."""
    Faults = []
    for Record in Kit.Solids:
        Mesh = MeshKit.Mesh()
        Record.Tessellate(Mesh)
        Merge, Lookup = {}, {}
        for Index, Point in enumerate(Mesh.Positions):
            Merge[Index] = Lookup.setdefault(tuple(round(Value, 7) for Value in Point), Index)
        Edges = collections.Counter()
        for Face in Mesh.Triangles:
            Welded = [Merge[Index] for Index in Face]
            for Step in range(3):
                Edges[(Welded[Step], Welded[(Step + 1) % 3])] += 1
        if any(Edges[(Second, First)] != Count for (First, Second), Count in Edges.items()):
            Faults.append(getattr(Record, 'Caption', '?'))
    return Faults


def Main():
    Parser = argparse.ArgumentParser(description='Build the Frontier studio asset kit.')
    Parser.add_argument('--only', default='', help='build a single part by name')
    Parser.add_argument('--skip-mesh', action='store_true', help='author the .solidarc documents only')
    Parser.add_argument('--crease', type=float, default=42.0, help='smoothing crease angle in degrees')
    Options = Parser.parse_args()

    DocumentRoot.mkdir(parents=True, exist_ok=True)
    MeshRoot.mkdir(parents=True, exist_ok=True)

    Manifest = []
    CatalogueNames = []          # every part's name, in catalogue order — even the ones --only skips
    FaultCount = 0
    Started = time.time()
    Width = max(len(Builder.__name__) for _Department, Builder in KitCatalogue)

    print('Frontier Studio Kit — camera, lighting and grip assets (metres, Z up)')
    print('-' * 118)
    print('%-26s %-9s %7s %7s %9s %9s %-22s %s' %
          ('PART', 'DEPT', 'BODIES', 'PARAMS', 'TRIS', 'VERTS', 'BOUNDS', 'SOLIDARC'))
    print('-' * 118)

    for Department, Builder in KitCatalogue:
        Kit = Builder()
        CatalogueNames.append(Kit.Name)
        if Options.only and Options.only.lower() not in Kit.Name.lower():
            continue

        Document = Kit.Author()
        DocumentPath = DocumentRoot / ('%s.solidarc' % Kit.Name)
        Document.Write(DocumentPath)

        Faults, Facts = ValidateDocument(DocumentPath)
        Faults.extend(Kit.CheckRig())
        FaultCount += len(Faults)

        Triangles = Vertices = 0
        Low = High = RestLow = RestHigh = (0.0, 0.0, 0.0)
        if not Options.skip_mesh:
            Mesh = Kit.Tessellate()
            Low, High = Mesh.Bounds()
            RestLow, RestHigh = Low, High          # the one pose the GLB and the previews actually hold
            #-- A rigged part is measured over its whole motion, so the manifest extent is the envelope the
            #   machine actually sweeps and the floor check cannot be passed by a lucky rest pose.
            for Label, Motion, Time in SweptPoses(Kit)[1:]:
                Posed = Kit.Tessellate(Motion, Time)
                Near, Far = Posed.Bounds()
                if Near[2] < Kit.Hover - GroundTolerance:
                    Faults.append('%s drives %.1f mm through the floor' % (Label, (Kit.Hover - Near[2]) * 1000.0))
                    FaultCount += 1
                Low = tuple(min(Low[Axis], Near[Axis]) for Axis in range(3))
                High = tuple(max(High[Axis], Far[Axis]) for Axis in range(3))
            if all(Kit.LinkOf(Name) for Name in ('Yaw', 'Pitch', 'Rotor')):
                # Covers between-grid arc extrema without altering the floor contact plane.
                Low = (Low[0]-.012, Low[1]-.012, Low[2])
                High = (High[0]+.012, High[1]+.012, High[2]+.012)
            if Builder in PortCraneBuilders:
                # A little extra horizontal envelope for the interpolated slew between samples.
                Low = (Low[0]-.10, Low[1]-.10, Low[2])
                High = (High[0]+.10, High[1]+.10, High[2]+.02)
            #-- Contract: a part sits exactly on the plane it declares, so it drops into a scene with no
            #   fix-up transform. Standing props declare nothing and land on z = 0; a pendant declares the
            #   clearance it hangs at, because a luminaire resting its lens on the floor is the wrong
            #   model of a luminaire and nothing downstream can tell that from a part that fell short.
            if abs(Low[2] - Kit.Hover) > GroundTolerance:
                Faults.append('sits %+.1f mm off its %s — declared hover is %.0f mm'
                              % ((Low[2] - Kit.Hover) * 1000.0,
                                 'hanging plane' if Kit.Hover else 'floor', Kit.Hover * 1000.0))
                FaultCount += 1
            #-- Contract: every solid is closed, or the auditor's ray casts and the normal solver are guesses -
            Leaks = OpenSolids(Kit)
            if Leaks:
                Faults.append('%d solid(s) are not closed: %s' % (len(Leaks), ', '.join(Leaks[:4])))
                FaultCount += 1
            MeshKit.WriteBinaryGltf(Mesh, StudioFinishes, MeshRoot / ('%s.glb' % Kit.Name), Kit.Name,
                                    Options.crease, (Kit.Links, Kit.LinkMeshes()) if Kit.Links else None,
                                    Clips=Kit.Clips if (Department == 'Cargo' or Builder in SetFanBuilders or Builder in PortCraneBuilders) else None)
            Vertices, Triangles = MeshKit.WriteWavefront(
                Mesh, StudioFinishes, MeshRoot / ('%s.obj' % Kit.Name), MeshRoot / ('%s.mtl' % Kit.Name),
                Kit.Name, Options.crease)

        Verdict = 'ok' if not Faults else '%d FAULT(S)' % len(Faults)
        print('%-26s %-9s %7d %7d %9d %9d %-22s %s' %
              (Kit.Name, Department, Facts.get('Bodies', 0), Facts.get('Parameters', 0),
               Triangles, Vertices, FormatBounds(Low, High), Verdict))
        if Kit.Links:
            print('    ⤷ rig: %d links, %d clip(s): %s' %
                  (len(Kit.Links), len(Kit.Clips), ', '.join('%s %.0fs' % (Motion.Name, Motion.Duration)
                                                             for Motion in Kit.Clips)))
        for Fault in Faults:
            print('    ✗ %s' % Fault)

        Manifest.append({
            'Name': Kit.Name,
            'Title': Kit.Title,
            'Department': Department,
            'Description': Kit.Description,
            'Summary': Kit.Summary,
            'Notes': Kit.Notes,
            'Document': str(DocumentPath.relative_to(RepositoryRoot)).replace('\\', '/'),
            'Mesh': 'Content/Geometry/StudioKit/%s.glb' % Kit.Name,
            'Wavefront': 'Content/Geometry/StudioKit/%s.obj' % Kit.Name,
            'Bodies': Facts.get('Bodies', 0),
            'Steps': Facts.get('Steps', 0),
            'Modifiers': Facts.get('Modifiers', 0),
            'Parameters': [
                {'Name': Entry.Name, 'Value': Entry.Value, 'Low': Entry.Low, 'High': Entry.High,
                 'Description': Entry.Description}
                for Entry in Document.Parameters],
            'Triangles': Triangles,
            'Vertices': Vertices,
            'Hover': round(Kit.Hover, 4),
            'Links': [Entry.Record() for Entry in Kit.Links],
            'Clips': [Motion.Record() for Motion in Kit.Clips],
            'Extent': [round((High[Axis] - Low[Axis]) * 1000.0, 1) for Axis in range(3)],
            'Rest': [round((RestHigh[Axis] - RestLow[Axis]) * 1000.0, 1) for Axis in range(3)],
            'Minimum': [round(Low[Axis], 4) for Axis in range(3)],
            'Maximum': [round(High[Axis], 4) for Axis in range(3)],
        })

    print('-' * 118)
    Totals = (sum(Entry['Triangles'] for Entry in Manifest), sum(Entry['Bodies'] for Entry in Manifest),
              sum(Entry['Modifiers'] for Entry in Manifest))
    print('%d parts · %d bodies · %d live modifiers · %d triangles · %.1f s'
          % (len(Manifest), Totals[1], Totals[2], Totals[0], time.time() - Started))

    ManifestPath = MeshRoot / 'StudioKitManifest.json'
    if Options.only and ManifestPath.exists():
        #-- a single-part build must not erase the rest of the catalogue: keep the entries it did not
        #   rebuild, then re-order the merged list into catalogue order -------------------------------
        Existing = json.loads(ManifestPath.read_text(encoding='utf-8')).get('Parts', [])
        Rebuilt = {Entry['Name'] for Entry in Manifest}
        Merged = {Entry['Name']: Entry for Entry in Existing if Entry['Name'] not in Rebuilt}
        Merged.update({Entry['Name']: Entry for Entry in Manifest})
        Manifest = [Merged[Name] for Name in CatalogueNames if Name in Merged]
        Manifest.extend(Entry for Entry in Merged.values() if Entry['Name'] not in CatalogueNames)
    ManifestPath.write_text(json.dumps({
        'Kit': 'Frontier Studio Kit',
        'Units': 'metres',
        'UpAxis': 'Z',
        'Generator': 'Automation/StudioKit/BuildStudioKit.py',
        'Finishes': StudioFinishes,
        'Parts': Manifest,
    }, indent=2), encoding='utf-8')
    print('Manifest → %s' % ManifestPath.relative_to(RepositoryRoot))

    if FaultCount:
        print('\n%d fault(s) — fix these before the kit ships.' % FaultCount)
        return 1
    print('Every document passes the Sketcher decoder rules; every solid is closed; '
          'every part sits on the plane it declares.')
    return 0


if __name__ == '__main__':
    raise SystemExit(Main())
