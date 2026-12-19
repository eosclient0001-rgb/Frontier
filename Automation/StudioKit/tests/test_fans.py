"""Checks independent fan bodies and the articulated aim/rotor mechanism without weld masking."""
import itertools
import math
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from Parts.SetFans import SetFanBuilders
from InspectKit import SolidProbe, PosedRecord, BoxesOverlap, Crossing


class AimPose:
    def __init__(self,yaw,pitch,rotor):
        self.values={'Yaw':yaw,'Pitch':pitch,'Rotor':rotor}
    def Value(self,name,time):
        return self.values.get(name,0)


class FanTests(unittest.TestCase):
    def test_aim_hierarchy_and_constant_rotor_speed(self):
        for build in SetFanBuilders:
            kit=build(); clip=kit.Clips[0]
            self.assertEqual(clip.Record()['TrackInterpolations']['Rotor'],'Linear')
            self.assertIsNone(kit.LinkOf('Yaw').Parent)
            self.assertEqual(kit.LinkOf('Pitch').Parent,'Yaw')
            self.assertEqual(kit.LinkOf('Rotor').Parent,'Pitch')
            self.assertEqual(kit.LinkOf('Pitch').Axis,(1.0,0.0,0.0))
            self.assertEqual(kit.LinkOf('Rotor').Axis,(0.0,1.0,0.0))
            for start in (0,.107,.499,3.901,7.477,11.995):
                delta=(clip.Value('Rotor',start+.01)-clip.Value('Rotor',start)) % 360
                self.assertAlmostEqual(delta,10.8,places=6,msg=(kit.Name,start))
            self.assertNotEqual(clip.Value('Yaw',3),0)
            self.assertNotEqual(clip.Value('Pitch',3),0)
            for blade in (s for s in kit.Solids if s.Caption.startswith('Rotor.Blade')):
                self.assertTrue(blade.MatchVertices,blade.Caption)
                self.assertEqual(len(blade.Sections),12)
                self.assertTrue(all(len(loop)==10 for loop,_ in blade.Sections))
                hub=.24*next(s for s in kit.Solids if s.Caption=='Case.Shell').Radius
                self.assertAlmostEqual(blade.Sections[0][1],hub*math.cos(math.pi/40))

    def test_bored_mounts_and_attachments(self):
        for build in SetFanBuilders:
            kit=build(); records={s.Caption:s for s in kit.Solids}
            for name in ('Yaw.BaseFlange','Yaw.Bearing','Yaw.Spindle','Yoke.Cradle'):
                self.assertIn(name,records)
            self.assertEqual(records['Yaw.Spindle'].Link,'Yaw')
            cradle=records['Yoke.Cradle']
            self.assertEqual(cradle.Link,'Yaw')
            self.assertGreater(len(cradle.Loop),50)  # curved profile, not a rectangular crossbar
            for sx in (-1,1):
                self.assertEqual(records['Yoke.Side%d'%sx].Link,'Yaw')
                self.assertEqual(records['Tilt.Saddle%d'%sx].Link,'Pitch')
                self.assertEqual(records['Tilt.Pin%d'%sx].Link,'Pitch')
                self.assertEqual(records['Tilt.Knob%d'%sx].Link,'Pitch')
                self.assertIn('Yoke.Washer%d'%sx,records)
                self.assertEqual(len([n for n in records if n.startswith('Tilt.Fix%d'%sx)]),4)
            self.assertEqual(records['Case.Shell'].Link,'Pitch')
            self.assertEqual(records['Rotor.Hub'].Link,'Rotor')
        pedestal=SetFanBuilders[0](); names={s.Caption for s in pedestal.Solids}
        self.assertTrue({'Control.Clamp','Control.Standoff','Control.DialBezel','Control.Dial'} <= names)
        floor=SetFanBuilders[1](); names={s.Caption for s in floor.Solids}
        self.assertEqual(len([n for n in names if n.startswith('Stand.Pad') and not n.startswith('Stand.PadBolt')]),4)
        large=SetFanBuilders[2](); names={s.Caption for s in large.Solids}
        self.assertTrue({'Carry.Frame','Carry.Grip','Carry.Saddle-1','Carry.Saddle1'} <= names)

    def test_discrete_parts_do_not_intersect(self):
        for build in SetFanBuilders:
            kit=build()
            self.assertFalse(kit.WeldGroups,kit.Name)
            probes=[SolidProbe(record,index) for index,record in enumerate(kit.Solids)]
            for i,a in enumerate(probes):
                for b in probes[i+1:]:
                    if BoxesOverlap(a,b):
                        first,second=Crossing(a,b)
                        self.assertFalse(first>=2 and second>=2,(kit.Name,a.Caption,b.Caption,first,second))

    def test_sampled_independent_aim_and_rotor_clearance(self):
        for build in SetFanBuilders:
            kit=build()
            # Independent extremes, centre and mixed poses, not only frames from the demo clip.
            samples=list(itertools.product((-35,0,35),(-15,0,15)))
            samples+=list(itertools.product((-17.5,17.5),(-7.5,7.5)))
            for yaw,pitch in samples:
                transforms=kit.Pose(AimPose(yaw,pitch,43),0)
                probes=[(s.Link,SolidProbe(PosedRecord(s,transforms[s.Link]),i)) for i,s in enumerate(kit.Solids)]
                for i,(link,a) in enumerate(probes):
                    self.assertGreaterEqual(a.Low[2],-1e-6,(kit.Name,yaw,pitch,a.Caption))
                    for other,b in probes[i+1:]:
                        if link!=other and BoxesOverlap(a,b):
                            first,second=Crossing(a,b)
                            self.assertFalse(first>=2 and second>=2,
                                             (kit.Name,yaw,pitch,a.Caption,b.Caption,first,second))
            # Radial/axial envelopes bound the rotor over the complete revolution in head coordinates.
            static=[SolidProbe(s,i) for i,s in enumerate(kit.Solids) if s.Link=='Pitch']
            moving=[s for s in kit.Solids if s.Link=='Rotor']
            case=next(p for p in static if p.Caption=='Case.Shell')
            motor=next(p for p in static if p.Caption=='Motor.Case')
            centre=kit.LinkOf('Rotor').Origin[2]
            blades=[SolidProbe(s,i) for i,s in enumerate(moving) if s.Caption.startswith('Rotor.Blade')]
            radius=max(math.hypot(x,z-centre) for blade in blades for x,y,z in blade.Positions)
            duct=next(s for s in kit.Solids if s.Caption=='Case.Shell')
            self.assertLess(radius,duct.Inner-.003,kit.Name)
            for blade in blades:
                self.assertGreater(blade.Low[1],case.Low[1]+.02,kit.Name)
                self.assertLess(blade.High[1],case.High[1]-.02,kit.Name)
                self.assertLess(blade.High[1],motor.Low[1]-.02,kit.Name)
            shaft=next(s for s in moving if s.Caption=='Rotor.Shaft')
            motor_solid=next(s for s in kit.Solids if s.Caption=='Motor.Case')
            self.assertGreater(motor_solid.Inner,shaft.Radius,kit.Name)


if __name__=='__main__':
    unittest.main()
