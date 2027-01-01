"""The Livewire: Swing and Pole with their levels"""
import math

from kit import Icon, box, ell, flame, icon, poly, star, sweep, tube
from .levels_wires import head, wire


def cold(k, d, w=10):
    """A wire that is not hot: the blue of the Livewire"""
    k.limb(d, w, 'blue', line=3.2)
    k.limb(d, w * .46, 'glass', line=0, solid=False)


def pole(k, x, y, s=1., a=0., lamp='glass', band='glass', foot=True):
    """Its foot is at (0, 50), its lamp at (0, -50)"""
    with k.at(x, y, a, s):
        if foot:
            k.part(poly([(-26, 52, 4), (-18, 38, 4), (18, 38, 4), (26, 52, 4)]), 'gun', lo=4)
        k.part(box(-8, -40, 16, 82, 4), 'steel', lo=6, hi=2)
        for n in (-14, 8):
            k.on(box(-20, n, 40, 9, 0), band)
        k.part(box(-15, -58, 30, 24, 7), 'night', lo=5)
        k.on(box(-9, -52, 18, 11, 4), lamp)


def figure(k, x, y, a=0., s=1.):
    """Somebody in a dark coat who hangs on an arm: the hand is at (0, 0)"""
    with k.at(x, y, a, s):
        # The coat flies
        k.part(poly([(-10, 34, 4), (12, 32, 4), (10, 64, 6), (-10, 60, 4), (-44, 84, 4), (-30, 54, 4)]), 'night', lo=7)
        k.line('M2,40L-4,58L-34,76', 'glass', 4, clip=True)
        k.part(tube([(0, 2, 11), (-3, 18, 13), (0, 38, 15)]), 'night', lo=3)
        k.part(ell(0, 0, 8), 'skin', lo=3)
        with k.at(16, 26, 8, .52):
            k.part(poly([(-28, -27, 9), (28, -27, 9), (28, 25, 9), (-28, 25, 9)]), 'skin', lo=8)
            k.part('M-31,-6C-34,-34 -14,-38 4,-36C24,-35 34,-24 31,-8L10,-16Z', 'plum', lo=5)
            k.part(box(-14, -9, 46, 17, 6), 'ink', line=2)
            k.on(box(-8, -4, 36, 7, 3), 'glass')


@icon('ability-swing')
def swing():
    k = Icon('ability-swing')
    k.part(sweep(30, 2, 92, 78, 24, 2, 11, 6), 'glass', line=3)
    cold(k, 'M20,-34L66,20')
    pole(k, 20, 20, 1.05)
    figure(k, 66, 20, -18, 1.05)
    return k


@icon('ability-swing-2')
def hot_line():
    k = Icon('ability-swing-2')
    wire(k, 'M-50,-38L58,-10', 15)
    flame(k, -12, 14, -6, .95)
    flame(k, 28, 24, 6, 1.1)
    pole(k, -50, 14, 1.)
    with k.at(60, -8):
        k.part(ell(0, 0, 11), 'skin', lo=4)
    return k


@icon('ability-swing-3')
def grand_exit():
    k = Icon('ability-swing-3')
    k.part(star(12, [66, 50], 40, 8, 2), 'orange', lo=6)
    k.on(star(12, [48, 37], 30, 8, 2), 'gold')
    figure(k, -2, -36, -14, 1.05)
    return k


@icon('ability-swing-4')
def wrecking_ball():
    k = Icon('ability-swing-4')
    for n in range(3):
        k.limb(f'M{-52 + n * 16},{-58 + n * 15}L{-46 + n * 16},{-52 + n * 15}', 13, 'steel', line=3)
    k.part(ell(14, 8, 36), 'gun', lo=9, hi=4)
    k.on(box(-10, -2, 52, 15, 6), 'ink')
    k.on(box(-4, 2, 40, 7, 3), 'glass')
    head(k, 62, -30, 32, .72)
    for a, b in ((52, 26), (60, 12)):
        k.part(star(4, 11, 4, 20, 1, a, b + 10), 'gold', line=3)
    return k


@icon('ability-swing-5')
def ring_of_fire():
    k = Icon('ability-swing-5')
    for n in range(7):
        a = math.radians(n * 360 / 7 - 116)
        flame(k, 56 * math.cos(a), 40 * math.sin(a) + 10, 0, .78 + .16 * math.sin(a))
    pole(k, 0, -6, .95, 0, 'gold', 'orange')
    return k


@icon('ability-pylon')
def pylon():
    k = Icon('ability-pylon')
    # The ring around it, broken like on the ground: behind the pole first
    for a0, a1 in ((190, 238), (252, 288), (302, 350)):
        ring(k, a0, a1)
    pole(k, 0, -14, 1.2)
    for a0, a1 in ((10, 58), (72, 108), (122, 170)):
        ring(k, a0, a1)
    return k


def ring(k, a0, a1, c='glass', rx=62, ry=25, y=36, w=12):
    pts = [(rx * math.cos(math.radians(a)), y + ry * math.sin(math.radians(a))) for a in range(a0, a1 + 1, 6)]
    k.limb('M' + 'L'.join(f'{x:.1f},{v:.1f}' for x, v in pts), w, c, line=3.2)


@icon('ability-pylon-2')
def afterglow():
    k = Icon('ability-pylon-2')
    # Somebody runs out of the ring and still glows
    k.part(star(10, [56, 46], 38, 0, 3, 14, -2), 'blue')
    k.on(star(10, [44, 36], 30, 0, 3, 14, -2), 'glass')
    for y in (-24, 2, 28):
        k.limb(f'M-62,{y}L-34,{y}', 9, 'glass', line=3)
    with k.at(14, -4, 6, .95):
        k.part(poly([(-28, -27, 9), (28, -27, 9), (28, 25, 9), (-28, 25, 9)]), 'skin', lo=8)
        k.part('M-31,-6C-34,-34 -14,-38 4,-36C24,-35 34,-24 31,-8L10,-16Z', 'plum', lo=5)
        k.part(box(-14, -9, 46, 17, 6), 'ink', line=2)
        k.on(box(-8, -4, 36, 7, 3), 'glass')
        k.line('M2,17L18,15', 'ink', 4)
    return k


@icon('ability-pylon-3')
def tripwire():
    k = Icon('ability-pylon-3')
    pole(k, -48, 0, 1., -4, 'gold', 'orange')
    pole(k, 48, 0, 1., 4, 'gold', 'orange')
    wire(k, 'M-46,-16L46,-16', 11)
    wire(k, 'M-44,14L44,14', 11)
    flame(k, 0, 10, 0, 1.)
    return k


@icon('ability-pylon-4')
def half_a_dozen():
    k = Icon('ability-pylon-4')
    for x, y in ((-36, -20), (0, -26), (36, -20), (-46, 20), (46, 20), (0, 26)):
        pole(k, x, y, .62 if y < 0 else .72, 0, 'glass' if (x, y) != (0, 26) else 'gold', 'glass' if (x, y) != (0, 26) else 'gold')
    return k


@icon('ability-pylon-5')
def timber():
    k = Icon('ability-pylon-5')
    k.part(poly([(-46, 54, 4), (-38, 34, 4), (-20, 24, 3), (-10, 36, 3), (-4, 54, 4)]), 'gun', lo=5)
    wire(k, 'M-22,8C-58,-14 -30,-58 16,-52C64,-46 74,2 40,34', 13)
    pole(k, 14, -4, 1., 52, 'gold', 'gold', False)
    k.part(star(8, 17, 8, 10, 1.5, -24, 24), 'gold', line=3)
    return k
