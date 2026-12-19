"""Port crane scale, ISO interfaces, and sampled inter-link motion checks."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from Parts.PortCranes import PortCraneBuilders, BuildRubberTyredYardGantry
from InspectKit import SolidProbe, PosedRecord, BoxesOverlap, Crossing


class PortCraneTests(unittest.TestCase):
    def test_five_port_designs_have_iso_spreaders_and_rigs(self):
        self.assertEqual(len(PortCraneBuilders),5)
        for build in PortCraneBuilders:
            kit=build(); records={s.Caption:s for s in kit.Solids}
            self.assertEqual(len(kit.Clips),1,kit.Name)
            self.assertTrue(kit.LinkOf('Hoist'),kit.Name)
            self.assertEqual(kit.LinkOf('Hoist').Kind,'Prismatic')
            self.assertEqual(len([n for n in records if n.startswith('Hoist.Rope') and n.endswith('.Core')]),4)
            self.assertEqual(len([n for n in records if n.startswith('Hoist.Rope') and n.endswith('.Sleeve')]),4)
            locks=[s for s in kit.Solids if s.Caption.startswith('Spreader.Twistlock')]
            self.assertEqual(len(locks),4)
            xs=sorted(set(round(s.Frame.Origin[0],3) for s in locks))
            ys=sorted(set(round(s.Frame.Origin[1],3) for s in locks))
            self.assertAlmostEqual(xs[1]-xs[0],2*(1.219-.081),places=3)
            self.assertAlmostEqual(ys[1]-ys[0],2*(6.096-.089),places=3)
            self.assertTrue(all(s.Link=='Hoist' for s in locks))
            self.assertTrue(any('Cab' in n for n in records))
            self.assertFalse(kit.CheckRig(),kit.Name)
        rtg=BuildRubberTyredYardGantry()
        self.assertEqual(len([s for s in rtg.Solids if s.Caption.startswith('Running.') and s.Caption.endswith('.Tread')]),16)

    def test_sampled_motion_has_no_interlink_penetrations_or_floor_intrusion(self):
        # No weld mask is applied here. These samples do not prove every continuous pose.
        for build in PortCraneBuilders:
            kit=build(); clip=kit.Clips[0]
            for step in range(37):
                time=clip.Duration*step/36
                transforms=kit.Pose(clip,time)
                probes=[(s.Link,SolidProbe(PosedRecord(s,transforms[s.Link]),i)) for i,s in enumerate(kit.Solids)]
                for i,(link,a) in enumerate(probes):
                    self.assertGreaterEqual(a.Low[2],-1e-6,(kit.Name,time,a.Caption))
                    for other,b in probes[i+1:]:
                        if link==other or not BoxesOverlap(a,b): continue
                        x,y=Crossing(a,b)
                        self.assertFalse(x>=2 and y>=2,(kit.Name,time,a.Caption,b.Caption,x,y))


if __name__=='__main__': unittest.main()
