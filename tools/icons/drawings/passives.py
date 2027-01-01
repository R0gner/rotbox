"""Passive abilities: round badges, the motif climbs out over the rim"""
import math

from kit import HEART, LINE, Icon, both, box, ell, icon, join, poly, sweep, to_path

CX, CY, OUT, IN = 64, 67, 49, 39.5  # centre of the disc, outer and inner edge of the rim


class Badge(Icon):
    """Disc and rim stay in the same place and size in all badges, so nothing is scaled. Keep the motif within 6 to 122.
    A part with tuck=True disappears behind the lower half of the rim."""

    def __init__(self, name, rim, bowl='gun-', light='gun'):
        super().__init__(name)
        ident = (1, 0, 0, 1, 0, 0)
        self.hole = join(to_path(ell(CX, CY, IN + LINE / 2), ident), to_path(box(-40, -40, 208, 40 + CY, 0), ident))
        self.part(ell(CX, CY, OUT), rim, lo=4, hi=3.4)
        self.part(ell(CX, CY, IN), bowl)
        # The rim throws a shadow into the bowl, the light falls on its far side
        self.on(ell(CX + 5, CY + 7, IN), light)

    def part(self, d, c, tuck=False, **kw):
        super().part(d, c, **kw)
        return self.tuck() if tuck else self

    def limb(self, d, w, c, tuck=False, **kw):
        super().limb(d, w, c, **kw)
        return self.tuck() if tuck else self

    def tuck(self):
        self.ops[-1]['p'] = both(self.ops[-1]['p'], self.hole)
        return self

    def svg(self):
        solid = None
        for o in self.ops:
            if o['k'] == 'part' and o['solid']:
                solid = join(solid, o['p']) if solid else o['p']
        x0, y0, x1, y1 = solid.bounds
        self.fill = max(x1 - x0, y1 - y0)
        self.shift = ((x0 + x1) / 2 - 64, (y0 + y1) / 2 - 64)
        return super().svg()


def drop(x, y, s=1):
    """Falling drop, y is its centre"""
    return f'M{x},{y - 12 * s}C{x + 3 * s},{y - 5 * s} {x + 8 * s},{y - 1 * s} {x + 8 * s},{y + 4 * s}C{x + 8 * s},{y + 13 * s} {x - 8 * s},{y + 13 * s} {x - 8 * s},{y + 4 * s}C{x - 8 * s},{y - 1 * s} {x - 3 * s},{y - 5 * s} {x},{y - 12 * s}Z'


@icon('passive-haggler')
def haggler():
    k = Badge('passive-haggler', 'blue', 'ink', 'gun-')
    # A pile that is a little higher every time, and the coin that comes on top
    for i in range(4):
        x, y = 51 + (i % 2) * 4, 92 - i * 13
        k.part(f'M{x - 23},{y - 8}L{x - 23},{y + 4}C{x - 23},{y + 15} {x + 23},{y + 15} {x + 23},{y + 4}L{x + 23},{y - 8}Z', 'gold', lo=4, line=3.2)
    k.part(ell(55, 45, 23, 9), 'gold+', line=3.2)
    k.on(ell(55, 45, 14, 4.6), 'gold')
    with k.at(84, 83, 8):
        coin(k, 0, 0, 23)
    return k


def coin(k, x, y, r):
    k.part(ell(x, y, r), 'gold', lo=r * .22, hi=r * .14)
    k.line(ell(x, y, r * .6), '-', 2.6)
    k.on(box(x - r * .24, y - r * .24, r * .48, r * .48, 1), 'gold-', free=True)


@icon('passive-nimble')
def nimble():
    k = Badge('passive-nimble', 'pink')
    # Gust that carries it
    k.part(sweep(64, 64, 29, 140, -8, 2, 13, 7), 'glass', hi=2, line=3)
    k.part(sweep(66, 66, 31, 176, 262, 2, 11, 5), 'glass', hi=2, line=3)
    with k.at(66, 58, 0, .93):
        k.limb('M-48,46C-42,40 -36,36 -28,28', 8, 'green', line=3)
        k.part('M-30,30C-38,4 -22,-20 8,-30C24,-35 34,-42 46,-50C50,-24 42,4 18,21C2,32 -16,34 -30,30Z', 'green')
        k.lo('M-36,38C-10,14 16,-12 47,-51L64,-48L54,52L-36,52Z')
        k.hi('M-22,10C-20,-6 -8,-15 7,-21C13,-23 15,-18 10,-15C-2,-9 -12,-2 -15,10C-16,16 -23,16 -22,10Z')
        k.line('M-28,29C-6,10 14,-8 30,-28M0,5L18,7M16,-10L31,-10', 'green+', 3.4)
    return k


@icon('passive-spikes')
def spikes():
    k = Badge('passive-spikes', 'red')
    with k.at(64, 70):
        # Quills of steel, the longest at the top
        n = 9
        at = [math.radians(158 + i * 224 / (n - 1)) for i in range(n)]
        gap = math.radians(112 / (n - 1))
        pts = []
        for i, a in enumerate(at):
            r = 59 if i % 2 == 0 else 51
            pts += [(r * math.cos(a), r * math.sin(a), 2), (32 * math.cos(a + gap), 32 * math.sin(a + gap), 1)]
        k.part(poly(pts[:-1] + [(26, 34, 8), (12, 40, 8), (-12, 40, 8), (-26, 34, 8)]), 'steel')
        for a in at:
            with k.at(0, 0, math.degrees(a)):
                k.hi('M24,0L62,0L62,-1L30,-12Z')
        # Somebody has tried
        with k.at(0, 0, math.degrees(at[4])):
            k.on(poly([(41, -9), (64, -9), (64, 9), (38, 9), (46, 1)], 2), 'red')
        k.part('M-31,6C-31,-14 -18,-22 -8,-16L0,-8L8,-16C18,-22 31,-14 31,6C31,28 14,37 0,37C-14,37 -31,28 -31,6Z', 'skin')
        k.lo('M18,-24C26,4 16,26 -26,26L-26,50L50,50L50,-24Z')
        k.on(ell(0, 25, 17, 14), 'bone')
        for s in (-1, 1):
            k.on(ell(s * 15, 4, 6, 7.6), 'ink').on(ell(s * 15 - 2, 1, 2.2), 'bone+')
            k.line(f'M{s * 25},-9L{s * 8},-2', 'ink', 5)
        k.part(ell(0, 17, 9.5, 7.5), 'gun', lo=3, hi=2, line=3)
        k.line('M-8,32C-3,29 3,29 8,32', 'ink', 3)
    return k


@icon('passive-overcharge')
def overcharge():
    k = Badge('passive-overcharge', 'gold', 'ink', 'gun-')
    k.limb('M34,90C24,112 60,116 74,98C84,86 98,92 108,104', 12, 'blue', hi=3, tuck=True)
    with k.at(47, 77, 45, 1.08):
        for x in (-14, 14):
            k.part(box(x - 6.5, -46, 13, 32, 4), 'steel+')
        k.part(poly([(-28, -20, 7), (28, -20, 7), (24, 7, 14), (10, 21, 6), (-10, 21, 6), (-24, 7, 14)]), 'orange', lo=8, hi=4)
        k.part(box(-31, -25, 62, 13, 5), 'orange', lo=4, hi=4)
    with k.at(97, 34, 28, 1.5, 1.1):
        k.part(poly([(9, -30, 2), (-15, 5, 2), (-2, 5, 1), (-10, 30, 2), (17, -8, 2), (4, -8, 1)]), 'gold+')
    return k


@icon('passive-ambusher')
def ambusher():
    k = Badge('passive-ambusher', 'red', 'ink', 'gun-')
    for s in (-1, 1):
        with k.at(63 + s * 17, 54, -s * 6, s, 1):
            k.part('M-13,2L15,-10C19,4 10,13 1,13C-7,13 -12,9 -13,2Z', 'bone+', solid=False, line=0)
            k.on(ell(-1, 4, 4.8, 7), 'red')
    # Dagger, drawn already
    with k.at(56, 90, 65):
        k.part(poly([(-10, -20, 2), (10, -20, 2), (10, -52, 5), (0, -70, 1), (-10, -52, 5)]), 'steel')
        k.lo('M0,-10L0,-80L20,-80L20,-10Z').on('M-20,-60L-2,-60L-2,-26L-6,-26Z', '+')
        k.part(box(-6, -20, 12, 32, 3), 'red', lo=4)
        k.line('M-6,-8L6,-3M-6,2L6,7', 'ink', 2.4)
        k.part(box(-17, -24, 34, 10, 4), 'gold', lo=4)
        k.part(ell(0, 15, 7.5), 'gold', lo=4)
    return k


@icon('passive-bulwark')
def bulwark():
    k = Badge('passive-bulwark', 'steel')
    with k.at(64, 64):
        k.limb('M0,-30L0,-54', 5, 'wood', line=3)
        k.part('M2,-56C12,-60 18,-50 32,-55L27,-46L32,-38C18,-34 12,-43 2,-39Z', 'red', lo=4, line=3)
        k.part(poly([(-25, -14, 3), (25, -14, 3), (31, 60, 3), (-31, 60, 3)]), 'bone', tuck=True)
        k.lo('M10,-20L60,-20L60,60L16,60Z')
        k.on(box(-22, 6, 9, 6, 2) + box(-25, 22, 10, 6, 2), '-')
        k.part(poly([(-34, -36, 3), (-18, -36, 3), (-18, -26, 1), (-8, -26, 1), (-8, -36, 3), (8, -36, 3), (8, -26, 1), (18, -26, 1), (18, -36, 3), (34, -36, 3), (34, -10, 4), (26, -4, 4), (-26, -4, 4), (-34, -10, 4)]), 'bone', lo=6)
        k.on(box(-24, -20, 11, 6, 2), '-')
        k.line('M22,-3L17,5L23,10L19,17', 'ink')
        k.part('M-11,60L-11,20C-11,6 11,6 11,20L11,60Z', 'wood', tuck=True, lo=4)
        k.line('M0,12L0,42', 'ink')
    return k


@icon('passive-akimbo')
def akimbo():
    k = Badge('passive-akimbo', 'rust', 'ink', 'gun-')
    # Back to back and upright, one for each side: two bright bars, two orange grips, and the rim stays visible
    for s in (-1, 1):
        with k.at(64 + s * 20, 64, s * 17, s, 1), k.at(rot=-90):
            k.part('M-34,0L-10,0L-11,14C-12,22 -13,28 -16,38L-38,35C-39,24 -38,12 -34,0Z', 'orange', lo=6, hi=4)
            k.limb('M-8,8C-6,22 10,20 10,7', 5, 'steel', line=3)
            k.part(poly([(-39, -13, 3), (48, -13, 3), (48, 7, 3), (14, 7, 2), (12, 12, 4), (-33, 12, 4)]), 'steel+')
            k.on('M-50,2L70,2L70,30L-50,30Z', 'steel').on(box(-10, -10, 22, 9, 2), 'gun-').on(box(38, -20, 5, 40, 0), 'steel')
    return k


@icon('passive-mason')
def mason():
    k = Badge('passive-mason', 'orange', 'ink', 'gun-')
    # A brick, mortar on it, and a trowel that is much too big
    k.part(box(10, 84, 108, 46, 3), 'red', tuck=True, hi=4)
    k.lo(box(0, 104, 128, 40, 0)).line('M64,84L64,111', 'ink', 4, clip=True)
    k.part('M19,84C20,72 32,71 44,73C56,67 70,73 84,72C98,71 109,75 107,85C102,92 95,88 88,88C83,98 76,96 75,88L46,88C41,94 36,93 34,88C28,90 20,90 19,84Z', 'bone', lo=5, hi=3)
    with k.at(76, 42, 42):
        k.part(poly([(-32, -4, 6), (32, -4, 6), (0, 52, 6)]), 'steel', line=4)
        k.hi('M-50,-10L0,-10L0,70Z')
        k.limb('M0,8L0,-14', 10, 'steel', line=3)
        k.part(box(-11, -47, 22, 34, 9), 'red', lo=6, hi=4)
    return k


@icon('passive-souls')
def souls():
    k = Badge('passive-souls', 'violet')
    with k.at(64, 66):
        k.part('M0,40C-26,42 -42,24 -38,2C-36,-10 -30,-16 -28,-30C-20,-26 -18,-20 -16,-14C-14,-32 -4,-44 8,-60C10,-46 20,-40 24,-26C28,-32 28,-36 28,-40C38,-26 44,-8 40,10C36,30 20,42 0,40Z', 'soul', lo=5)
        k.on('M0,38C-20,38 -32,22 -28,4C-24,-6 -18,-6 -14,2C-14,-16 -2,-26 6,-40C10,-26 22,-18 22,0C26,-4 28,-8 28,-14C36,6 28,38 0,38Z', '+')
        skull(k, 1, 8, 1)
    return k


def skull(k, x, y, s):
    with k.at(x, y, -4, s):
        k.part('M-26,-2C-26,-34 26,-34 26,-2C26,8 22,12 16,14L15,26C6,30 -6,30 -15,26L-16,14C-22,12 -26,8 -26,-2Z', 'bone', lo=6)
        for q in (-1, 1):
            k.on(ell(q * 11, 1, 7.5, 8.5), 'ink')
        k.on('M0,7L5,14L-5,14Z', 'ink')
        k.line('M-5,20L-5,27M5,20L5,27', 'ink', 2.6)


@icon('passive-companion')
def companion():
    k = Badge('passive-companion', 'green')
    with k.at(64, 66):
        k.part('M-24,14L24,14L34,60L-34,60Z', 'wood', tuck=True, lo=6)
        k.part(poly([(-27, 24, 5), (27, 24, 5), (28, 36, 5), (-28, 36, 5)]), 'red', lo=4)
        k.part('M-32,-8C-34,-38 -18,-46 0,-46C18,-46 34,-38 32,-8C32,14 20,26 0,26C-20,26 -32,14 -32,-8Z', 'wood', lo=8, hi=4)
        k.part('M-14,-24C-10,-10 -26,2 -24,12C-20,24 -8,26 0,26C8,26 20,24 24,12C26,2 10,-10 14,-24C8,-38 -8,-38 -14,-24Z', 'bone', lo=6, line=0)
        k.part('M-3,16L13,16L13,32C12,40 -1,40 -3,32Z', 'pink', lo=4, line=3)
        k.line('M0,6L0,14C-4,19 -12,19 -16,14M0,14C4,19 12,19 16,14', 'ink', 3.4)
        k.part('M-10,-4C-6,-8 6,-8 10,-4C10,2 4,8 0,8C-4,8 -10,2 -10,-4Z', 'gun', hi=3, line=3)
        for s in (-1, 1):
            k.on(ell(s * 17, -14, 5.4, 6.6), 'ink', free=True).on(ell(s * 17 - 2, -17, 2), 'bone+', free=True)
        k.part('M-20,-42C-34,-58 -52,-46 -50,-28C-50,-14 -48,-4 -40,-2C-32,-4 -32,-22 -20,-34Z', 'hair', lo=5, hi=3)
        k.part('M20,-42C26,-58 40,-58 46,-46C54,-42 56,-30 48,-26C40,-24 30,-26 22,-32Z', 'hair', lo=5, hi=3)
    return k


@icon('passive-fireproof')
def fireproof():
    k = Badge('passive-fireproof', 'orange')
    with k.at(56, 70, -5):
        k.limb('M6,-34C40,-42 42,-14 40,2', 8, 'steel', hi=2)
        k.part('M-25,-12C-25,-26 -14,-30 0,-30C14,-30 25,-26 25,-12L25,34C25,40 20,42 0,42C-20,42 -25,40 -25,34Z', 'red', lo=8, hi=5)
        k.part('M-25,-2C-10,2 10,2 25,-2L25,17C10,21 -10,21 -25,17Z', 'bone', lo=6, line=3)
        k.on('M0,1C8,8 6,17 0,17C-7,17 -8,9 -3,8C-3,5 -2,3 0,1Z', 'orange')
        k.part(box(-9, -41, 18, 13, 3), 'steel', lo=4)
        k.part(poly([(-30, -58, 4), (14, -51, 4), (14, -39, 4), (-10, -39, 3), (-32, -47, 4)]), 'steel', lo=4, hi=3)
        # Foam
        k.part(ell(33, 33, 10) + ell(44, 27, 13) + ell(54, 33, 9) + ell(43, 39, 11), 'glass', lo=5, hi=6, merge=True)
        k.part(poly([(33, -4, 3), (47, -4, 3), (52, 19, 3), (28, 19, 3)]), 'gun', hi=4)
    return k


@icon('passive-thirst')
def thirst():
    k = Badge('passive-thirst', 'bone')
    with k.at(64, 63, -4):
        k.part('M-43,-8C-34,-26 -19,-37 -10,-33C-4,-31 -3,-28 0,-28C3,-28 4,-31 10,-33C19,-37 34,-26 43,-8C37,18 21,33 0,33C-21,33 -37,18 -43,-8Z', 'red', hi=3)
        k.lo('M52,-14C36,20 10,27 -30,17L-30,50L60,50Z')
        k.part('M-33,-8C-18,-20 18,-20 33,-8C26,11 15,19 0,19C-15,19 -26,11 -33,-8Z', 'blood-', line=3)
        k.on('M-20,20C-14,4 14,4 20,20Z', 'pink-')
        for s in (-1, 1):
            k.part(f'M{s * 5},-18L{s * 26},-15C{s * 26},2 {s * 20},18 {s * 16},28C{s * 10},16 {s * 5},2 {s * 5},-18Z', 'bone+', lo=4, line=3)
    k.part(drop(82, 105, 1.15), 'red', hi=2)
    return k


@icon('passive-bedside')
def bedside():
    k = Badge('passive-bedside', 'glass', 'ink', 'gun-')
    # A heart, and somebody who listens to it
    with k.at(62, 66, -5, .92):
        k.part(HEART, 'red', lo=9)
        k.hi('M-36,-13C-38,-26 -30,-34 -20,-34C-16,-33 -17,-28 -21,-28C-27,-27 -29,-21 -29,-14C-30,-8 -35,-8 -36,-13Z')
    k.limb('M86,10C112,22 114,52 104,66C96,78 84,78 76,76', 8, 'steel', hi=2.4)
    k.part(ell(68, 74, 17), 'steel', lo=4, hi=3)
    k.part(ell(68, 74, 8), 'bone+', line=3)
    return k


@icon('passive-momentum')
def momentum():
    k = Badge('passive-momentum', 'glass', 'ink', 'night-')
    # A reel whose wire swings out over the rim
    for w, c, line in ((15, 'orange', 3.2), (8, 'gold', 0), (3.6, 'bone', 0)):
        k.limb('M58,74C82,92 104,76 100,52C97,34 104,22 118,16', w, c, **({} if line else {'line': 0, 'solid': False}))
    k.part(ell(54, 68, 25), 'steel', lo=7, hi=3)
    k.part(ell(54, 68, 14), 'orange', line=3)
    k.on(ell(52, 66, 6), 'gold')
    return k
