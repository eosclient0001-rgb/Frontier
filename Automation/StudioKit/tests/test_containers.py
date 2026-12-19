"""Regression coverage for the replacement cargo catalogue and conceptual site modules."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from BuildStudioKit import KitCatalogue
from InspectKit import (InspectPart, InspectPose, SolidProbe, PosedRecord, PointInside,
                        BoxesOverlap, Crossing)
from Parts.ContainerRedesign import (BuildIso20Freight, BuildIso40HighCubeFreight,
                                     BuildIso20Refrigerated, BuildIso10SecureStore)
from Parts.ErgonomicContainers import ErgonomicContainerBuilders


class ContainerTests(unittest.TestCase):
    def test_catalogue_and_realistic_hardware(self):
        builds = (BuildIso20Freight, BuildIso40HighCubeFreight,
                  BuildIso20Refrigerated, BuildIso10SecureStore)
        cargo = [build().Name for dept, build in KitCatalogue if dept == 'Cargo']
        self.assertEqual(set(cargo), {b().Name for b in (*builds, *ErgonomicContainerBuilders)})
        for build in builds:
            kit = build()
            captions = {solid.Caption for solid in kit.Solids}
            for leaf in (1, 2):
                for hinge in range(1, 5):
                    self.assertIn('Leaf%d.Hinge%d' % (leaf, hinge), captions)
                for bar in (1, 2):
                    self.assertIn('Leaf%d.Bar%d' % (leaf, bar), captions)
            self.assertTrue(any(c.startswith('Mark.Brand') for c in captions))
        self.assertEqual(len(ErgonomicContainerBuilders), 3)

    def test_static_assembly_and_access_details(self):
        for build in (BuildIso20Freight, BuildIso40HighCubeFreight, BuildIso20Refrigerated,
                      BuildIso10SecureStore, *ErgonomicContainerBuilders):
            kit = build()
            result = InspectPart(kit)
            self.assertEqual(len(result['Islands']), 1, kit.Name)
            for key in ('Floating', 'Buried', 'Interpenetrating', 'Grazing'):
                self.assertEqual(result[key], [], (kit.Name, key))
            if build in ErgonomicContainerBuilders:
                names = {s.Caption for s in kit.Solids}
                self.assertIn('Ramp.Slope', names)
                self.assertIn('Door.Leaf', names)

    def test_freight_perimeter_rails_and_casting_ports(self):
        models = ((BuildIso20Freight,6.058,2.591,True),
                  (BuildIso40HighCubeFreight,12.192,2.896,False),
                  (BuildIso20Refrigerated,6.058,2.591,True),
                  (BuildIso10SecureStore,2.991,2.591,False))
        for build,length,height,pockets in models:
            kit=build()
            records={s.Caption:s for s in kit.Solids}
            for i in range(1,9):
                for face in ('Top','Bottom','Long-1','Long1','End-1','End1'):
                    self.assertIn('Shell.Casting%d.%s'%(i,face),records)
            probes=[SolidProbe(s,i) for i,s in enumerate(kit.Solids)
                    if s.Caption.startswith(('Shell.RailLow1','Shell.PocketLip','Shell.RailTop1'))]
            for x in (-.40*length,-1.04,.113,1.04,.40*length):
                for z in (.015,height-.020):
                    self.assertTrue(any(PointInside(p,(x,-1.188,z)) for p in probes), (kit.Name,x,z))
            if pockets:
                # The actual fork opening remains a hole above the closed lower lip.
                self.assertFalse(any(PointInside(p,(-1.04,-1.188,.09)) for p in probes),kit.Name)

    def test_site_module_corners_and_perimeter(self):
        for build in ErgonomicContainerBuilders:
            kit=build()
            records={s.Caption:s for s in kit.Solids}
            self.assertEqual(len([n for n in records if n.startswith('Frame.Corner') and n.endswith('.Top')]),8)
            for side in (-1,1):
                low=SolidProbe(records['Frame.LowSide%d'%side],0)
                top=SolidProbe(records['Frame.TopSide%d'%side],1)
                for x in (-2.5,-1.0,.3,1.0,2.5):
                    self.assertTrue(PointInside(low,(x,side*1.185,.05)),(kit.Name,side,x))
                    self.assertTrue(PointInside(top,(x,side*1.185,2.85)),(kit.Name,side,x))

    def test_roof_seams_and_corner_ports_are_clear(self):
        for build, length, height in ((BuildIso20Freight,6.058,2.591),
                                      (BuildIso40HighCubeFreight,12.192,2.896),
                                      (BuildIso20Refrigerated,6.058,2.591),
                                      (BuildIso10SecureStore,2.991,2.591)):
            kit=build()
            probes=[SolidProbe(s,i) for i,s in enumerate(kit.Solids)]
            roof=[p for p in probes if p.Caption in ('Shell.Roof','Shell.Header','Nose.Header','Shell.NoseHeader')]
            # Both sides of each roof/header joint have metal at roof height: no open slit.
            for x in (-length/2+.177,-length/2+.179,length/2-.191,length/2-.189):
                self.assertTrue(any(PointInside(p,(x,0,height-.025)) for p in roof),(kit.Name,x))
            # A casting's real twist-lock port must not be filled by a rail or roof.
            for x in (-length/2+.089,length/2-.089):
                for y in (-1.219+.081,1.219-.081):
                    spot=(x,y,height-.006)
                    self.assertFalse(any(PointInside(p,spot) for p in probes),(kit.Name,spot))

    def test_site_roof_joints_and_casting_ports(self):
        length, width, height = 6.058, 2.438, 2.896
        for build in ErgonomicContainerBuilders:
            kit=build()
            probes=[SolidProbe(s,i) for i,s in enumerate(kit.Solids)]
            roof=[p for p in probes if p.Caption.startswith(('Frame.Roof','Frame.TopSide','Frame.TopEnd'))]
            for x,y in ((0,width/2-.081),(0,width/2-.079),
                        (length/2-.091,0),(length/2-.089,0)):
                self.assertTrue(any(PointInside(p,(x,y,height-.05)) for p in roof),(kit.Name,x,y))
            for x in (-length/2+.089,length/2-.089):
                for y in (-width/2+.081,width/2-.081):
                    spot=(x,y,height-.006)
                    self.assertFalse(any(PointInside(p,spot) for p in probes),(kit.Name,spot))

    def test_roof_and_hardware_pairs_without_weld_masking(self):
        builds=(BuildIso20Freight,BuildIso40HighCubeFreight,BuildIso20Refrigerated,
                BuildIso10SecureStore,*ErgonomicContainerBuilders)
        for build in builds:
            kit=build()
            probes=[SolidProbe(s,i) for i,s in enumerate(kit.Solids)]
            for i,a in enumerate(probes):
                for b in probes[i+1:]:
                    relevant = (
                        (a.Caption.startswith(('Shell.Casting','Frame.Corner')) and
                         b.Caption.startswith(('Shell.Rail','Shell.Header','Shell.Sill','Nose.Header',
                                               'Nose.Sill','Frame.Top','Frame.Low','Frame.Post','Frame.Roof','Facade.'))) or
                        (a.Caption.startswith(('Shell.RailTop','Frame.TopSide','Frame.TopEnd')) and
                         b.Caption.startswith(('Shell.Side','Shell.Roof','Frame.Roof','Facade.'))) or
                        (a.Caption.startswith(('Leaf1.','Leaf2.','Shell.Pin','Shell.Blade','Shell.Header')) and
                         b.Caption.startswith(('Leaf1.','Leaf2.','Shell.Pin','Shell.Blade','Shell.Keeper'))))
                    if relevant and BoxesOverlap(a,b):
                        first,second=Crossing(a,b)
                        self.assertFalse(first>=2 and second>=2,(kit.Name,a.Caption,b.Caption,first,second))

    def test_dry_freight_rest_parts_without_weld_masking(self):
        for build in (BuildIso20Freight, BuildIso40HighCubeFreight, BuildIso10SecureStore):
            kit=build()
            probes=[SolidProbe(s,i) for i,s in enumerate(kit.Solids)]
            for i,a in enumerate(probes):
                for b in probes[i+1:]:
                    # Ignore exact face-to-face joints; those are butted, not interpenetrating.
                    if not BoxesOverlap(a,b) or any(min(a.High[j],b.High[j])-max(a.Low[j],b.Low[j])<=.0001
                                                   for j in range(3)):
                        continue
                    first,second=Crossing(a,b)
                    self.assertFalse(first>=2 and second>=2,(kit.Name,a.Caption,b.Caption,first,second))

    def test_site_facade_has_no_unintended_vertical_holes(self):
        for build in ErgonomicContainerBuilders:
            kit=build()
            panels=[SolidProbe(s,i) for i,s in enumerate(kit.Solids) if s.Caption.startswith('Facade.')]
            for x,z in ((-2.8,.5),(-2.8,1.5),(-2.8,2.5),(.985,1.5)):
                self.assertTrue(any(PointInside(p,(x,-1.20,z)) for p in panels),(kit.Name,x,z))

    def test_freight_door_sweep_clears_fixed_hardware(self):
        for build in (BuildIso20Freight,BuildIso40HighCubeFreight,BuildIso20Refrigerated,BuildIso10SecureStore):
            kit=build(); clip=kit.Clips[0]
            fixed=[SolidProbe(s,i) for i,s in enumerate(kit.Solids) if not s.Link and
                   s.Caption.startswith(('Shell.Keeper','Shell.Pin','Shell.Blade','Shell.Header',
                                         'Shell.Sill','Shell.Casting','Shell.Rail','Shell.Post','Shell.Jamb','Shell.HeaderEnd'))]
            for t in (0,1.25,2,2.25,2.5,3,3.5,4,4.5,5,5.5,7,8,8.5,9,9.5,10,11):
                pose=kit.Pose(clip,t)
                moving=[SolidProbe(PosedRecord(s,pose[s.Link]),i) for i,s in enumerate(kit.Solids) if s.Link]
                for a in moving:
                    for b in fixed:
                        if BoxesOverlap(a,b):
                            first,second=Crossing(a,b)
                            self.assertFalse(first>=2 and second>=2,(kit.Name,t,a.Caption,b.Caption,first,second))

    def test_all_doors_animated_and_components_attached(self):
        for build in (BuildIso20Freight, BuildIso40HighCubeFreight, BuildIso20Refrigerated,
                      BuildIso10SecureStore, *ErgonomicContainerBuilders):
            kit=build()
            self.assertFalse(kit.CheckRig(),kit.Name)
            clip=next(c for c in kit.Clips if c.Name=='Door cycle')
            self.assertTrue(clip.Tracks,kit.Name)
            for name in clip.Tracks:
                self.assertAlmostEqual(clip.Value(name,0),0,msg=(kit.Name,name))
                self.assertNotEqual(clip.Value(name,5.5),0,(kit.Name,name))
                self.assertAlmostEqual(clip.Value(name,12),0,msg=(kit.Name,name))
                self.assertTrue(any(s.Link==name for s in kit.Solids),(kit.Name,name))
            if kit.Name.startswith('Iso'):
                for s in kit.Solids:
                    if s.Caption.startswith('Leaf1.'): self.assertEqual(s.Link,'DoorLeft',s.Caption)
                    if s.Caption.startswith('Leaf2.'): self.assertEqual(s.Link,'DoorRight',s.Caption)
                    if s.Caption.startswith(('Shell.Pin','Shell.Blade','Shell.Keeper')):
                        self.assertIsNone(s.Link,s.Caption)
            else:
                self.assertEqual(next(s for s in kit.Solids if s.Caption=='Door.Leaf').Link,'EntryDoor')
                self.assertIsNone(next(s for s in kit.Solids if s.Caption=='Door.Frame').Link)
            # The open pose remains an assembled mechanism, not just a clear rest pose.
            report=InspectPose(kit,clip,5.5)
            self.assertEqual(len(report['Islands']),1,kit.Name)
            for key in ('Floating','Buried','Interpenetrating','Grazing'):
                self.assertEqual(report[key],[],(kit.Name,key))


if __name__ == '__main__':
    unittest.main()
