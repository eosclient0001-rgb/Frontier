"""Animated countdown traffic-signal props, not certified real-world traffic-control equipment."""
from Assembly import Part
from Geometry import FloorFrame, FrameAt

# Three-by-five pixel letters; readable from the front of the physical signal head.
FONT = {
    'S': ('111','100','111','001','111'), 'T': ('111','010','010','010','010'),
    'O': ('111','101','101','101','111'), 'P': ('111','101','111','100','100'),
    'G': ('111','100','101','101','111'), 'W': ('101','101','101','111','101'),
    'A': ('010','101','111','101','101'), 'I': ('111','010','010','010','111'),
}
DIGITS = {'0':'abcdef', '1':'bc', '2':'abged', '3':'abgcd', '4':'fgbc',
          '5':'afgcd', '6':'afgecd', '7':'abc', '8':'abcdefg', '9':'abfgcd'}
# STOP for six seconds, GO for four, then WAIT for two: exact remaining seconds.
PHASES = [('STOP', n) for n in range(6, 0, -1)] + [('GO', n) for n in range(4, 0, -1)] + [('WAIT', n) for n in range(2, 0, -1)]


def MakeSignal(Name, Title, Portable):
    kit = Part(Name, Title, 'Minimal LED traffic signal · STOP / GO / WAIT text · synchronized seconds countdown',
               'Animated demonstration prop, not a certified or safe traffic control device.')
    # Head faces world -Y. Its front surface is y=-0.075; hidden elements retract inside it.
    bottom = 1.18 if Portable else 2.05
    width = .30
    kit.Block('Base', 'CameraShell', FloorFrame((0, 0, 0)), .52 if Portable else .35,
              .38 if Portable else .35, .045, Round=.035)
    kit.Cylinder('Post', 'PowderCoatGrey', FloorFrame((0, 0, .04)), .034, bottom-.02, Segments=24)
    kit.Block('Head', 'AnodizedBlack', FloorFrame((0, 0, bottom)), width, .15, .83, Round=.032)
    # High contrast face overlays and a soft rounded body for a minimal appearance.
    kit.Block('Face', 'MattPlastic', FloorFrame((0, -.077, bottom+.015)), .272, .006, .80, Round=.012)
    kit.Weld('Base', 'Post', 'Head', 'Face')
    for index, (tag, z) in enumerate((('Red', .69), ('Amber', .55), ('Green', .41))):
        kit.Cylinder('Lens'+tag, 'CameraShell', FrameAt((0, -.081, bottom+z), (0, -1, 0)), .056, .004, Segments=28)

    clip = kit.Motion('Signal cycle', 12, Note='STOP 6 seconds, GO 4 seconds, WAIT 2 seconds; repeat. Illustrative only.')
    def toggle(name, visible, front=-.0808):
        # Animated graphics retract into the opaque face when off. The rest pose is the first STOP frame.
        initial = bool(visible(PHASES[0]))
        kit.Joint(name, (0,0,0), (0,1,0), Kind='Prismatic', Limits=(-.030,.030), Note='display pixel visibility')
        keys = [(0, 0)]
        for t in range(1, len(PHASES)):
            old = 0 if bool(visible(PHASES[t-1])) == initial else (.025 if initial else -.025)
            new = 0 if bool(visible(PHASES[t])) == initial else (.025 if initial else -.025)
            if old != new:
                keys.extend([(t-.01, old), (t, new)])
        last = 0 if bool(visible(PHASES[-1])) == initial else (.025 if initial else -.025)
        if last: keys.extend([(11.99,last),(12,0)])
        else: keys.append((12,0))
        clip.Track(name, keys)
        return front if initial else front + .025

    for tag, z, state, mat in (('Red',.69,'STOP','SignalRedLight'), ('Amber',.55,'WAIT','WarningAmber'),
                               ('Green',.41,'GO','StatusLamp')):
        y = toggle('Lamp'+tag, lambda phase, state=state: phase[0] == state, front=-.0855)
        with kit.On('Lamp'+tag):
            kit.Cylinder('Lit'+tag, mat, FrameAt((0,y,bottom+z), (0,-1,0)), .047, .003, Segments=28)

    # Single large seven-segment countdown, one second per step, always the current phase's remaining time.
    shapes = {'a':(0,.222,.074,.010), 'g':(0,.174,.074,.010), 'd':(0,.126,.074,.010),
              'f':(-.038,.198,.010,.038), 'b':(.038,.198,.010,.038),
              'e':(-.038,.150,.010,.038), 'c':(.038,.150,.010,.038)}
    for seg, (x,z,w,h) in shapes.items():
        y = toggle('Digit'+seg, lambda phase, seg=seg: seg in DIGITS[str(phase[1])])
        with kit.On('Digit'+seg):
            kit.Block('Digit.'+seg, 'LampEmissive', FloorFrame((x,y,bottom+z-h/2)), w, .003, h, Round=.002)

    # Render the actual words, not just a legend; each appears only during its phase.
    for word, mat in (('STOP','SignalRedLight'), ('GO','StatusLamp'), ('WAIT','WarningAmber')):
        y = toggle('Text'+word, lambda phase, word=word: phase[0] == word)
        pitch = .011
        total = (len(word)*4-1)*pitch
        with kit.On('Text'+word):
            for n, letter in enumerate(word):
                for row, line in enumerate(FONT[letter]):
                    for col, bit in enumerate(line):
                        if bit == '1':
                            x = -total/2 + (n*4+col+.5)*pitch
                            z = bottom + .048 + (4-row)*pitch
                            kit.Block('Text.%s.%d.%d.%d' % (word,n,row,col), mat,
                                      FloorFrame((x,y,z)), .009, .003, .009, Round=.001)
    kit.Note('Press Signal cycle to play the 12-second STOP/GO/WAIT loop; countdown displays seconds left. Not for live traffic.')
    return kit


def BuildPortableCountdownSignal():
    return MakeSignal('PortableCountdownSignal', 'Portable Countdown Traffic Signal', True)


def BuildStreetCountdownSignal():
    return MakeSignal('StreetCountdownSignal', 'Street Countdown Traffic Signal', False)


TrafficSignalBuilders = (BuildPortableCountdownSignal, BuildStreetCountdownSignal)
