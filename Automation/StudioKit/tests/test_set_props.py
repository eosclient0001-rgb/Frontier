"""Check the actual rigged display pixels, not just the schedule metadata."""
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from Parts.TrafficSignals import TrafficSignalBuilders, PHASES, DIGITS
from Parts.SetFans import SetFanBuilders
from Parts.StreetTraffic import StreetTrafficBuilders, PEDESTRIAN_PHASES
from InspectKit import InspectPart
from BuildStudioKit import KitCatalogue

class SetPropTests(unittest.TestCase):
    def test_signal_cycle(self):
        for build in TrafficSignalBuilders:
            kit = build()
            clip = kit.Clips[0]
            for second, (state, count) in enumerate(PHASES):
                time = second + .5
                def shown(link):
                    solid = next(s for s in kit.Solids if s.Link == link)
                    return solid.Frame.Origin[1] + clip.Value(link, time) < -.075
                for tag, expected in [('Red','STOP'), ('Green','GO'), ('Amber','WAIT')]:
                    self.assertEqual(shown('Lamp'+tag), state == expected, (kit.Name, second, tag))
                for word in ['STOP','GO','WAIT']:
                    self.assertEqual(shown('Text'+word), state == word, (kit.Name, second, word))
                for segment in 'abcdefg':
                    self.assertEqual(shown('Digit'+segment), segment in DIGITS[str(count)],
                                     (kit.Name, second, segment))
            self.assertEqual(clip.Value('LampRed', 0), clip.Value('LampRed', 12))
    def test_street_signal_phases_and_structure(self):
        for build in StreetTrafficBuilders:
            kit = build()
            clip = kit.Clips[0]
            self.assertFalse(kit.CheckRig())
            def shown(link, time, threshold):
                solid = next(s for s in kit.Solids if s.Link == link)
                return solid.Frame.Origin[1] + clip.Value(link, time) < threshold
            for second, (state, count) in enumerate(PHASES):
                t = second + .5
                for tag, expected in [('Red','STOP'), ('Amber','WAIT'), ('Green','GO')]:
                    self.assertEqual(shown('VehicleLamp'+tag, t, -.225), state == expected,
                                     (kit.Name, second, tag))
                for prefix, schedule in ([('Timer', PHASES), ('CrossTimer', PEDESTRIAN_PHASES)]
                                         if kit.Name == 'CrosswalkCountdownSignal' else [('Timer', PHASES)]):
                    message, remaining = schedule[second]
                    words = ('STOP','WALK') if prefix == 'CrossTimer' else ('STOP','GO','WAIT')
                    for word in words:
                        self.assertEqual(shown(prefix+'Text'+word, t, -.205), message == word,
                                         (kit.Name, second, prefix, word))
                    for digit, number in [('Tens', remaining//10), ('Ones', remaining%10)]:
                        for segment in 'abcdefg':
                            self.assertEqual(shown(prefix+digit+segment, t, -.205), segment in DIGITS[str(number)],
                                             (kit.Name, second, digit, segment))
                if kit.Name == 'CrosswalkCountdownSignal':
                    pedestrian = PEDESTRIAN_PHASES[second][0]
                    for word in ('WALK','STOP'):
                        self.assertEqual(shown('CrossingIcon'+word, t, -.225), pedestrian == word)
                    self.assertEqual(pedestrian == 'WALK', state == 'STOP')
            # Animated display elements retract behind the face, so check the actual static structure separately.
            kit.Solids = [solid for solid in kit.Solids if solid.Link is None]
            result = InspectPart(kit)
            self.assertEqual(len(result['Islands']), 1, kit.Name)
            for key in ('Floating','Buried','Interpenetrating','Grazing'):
                self.assertEqual(result[key], [], (kit.Name, key))

    def test_fans_and_removed_catalogue(self):
        self.assertEqual(len(SetFanBuilders), 3)
        self.assertFalse(any(dept == 'Airlocks' for dept, _ in KitCatalogue))
        for build in SetFanBuilders:
            kit = build()
            self.assertEqual(kit.Clips[0].Value('Rotor', .5), 540)
            self.assertEqual(kit.Clips[0].Value('Rotor', 1.5), 1620)
            self.assertFalse(kit.CheckRig())

if __name__ == '__main__':
    unittest.main()
