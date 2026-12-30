"""Levels of the heavy things: Bat, Sledgehammer, Chainsaw, Ram, Shockwave, Dash, Grenade"""
import math

from kit import Icon, blob, box, ell, flame, icon, poly, star, sweep, tube


def spot(r, a):
    return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))


def ring(rx, ry, w, h=None):
    """A closed band around the middle, wide w at the sides and h above and below"""
    h = w if h is None else h
    a, b = rx - w, ry - h
    return ell(0, 0, rx, ry) + f'M{a},0A{a},{b} 0 1 0 {-a},0A{a},{b} 0 1 0 {a},0Z'


# --- Bat ------------------------------------------------------------------------------------------------
BARREL = 'M-60,-6.5C-44,-6.5 -34,-7 -22,-9.5C-6,-13 4,-20 20,-22L58,-23.5C68,-22 73,-14 73,0C73,14 68,22 58,23.5C44,24.5 32,24 20,22C4,19 -6,13 -22,9C-34,6.5 -44,6.5 -60,6.5Z'


def bat(k, wood, tape, wraps='bone-'):
    k.part(BARREL, wood)
    k.lo('M-60,2C-30,2 -14,4 2,9C20,14 44,15 56,12C64,9 67,-2 67,-14L90,-10L80,40L-60,30Z')
    k.hi('M-18,-5.5C-4,-8 6,-15 20,-17.5L50,-19C54,-19 54,-14.5 50,-14C16,-12.5 4,-6 -14,-2C-20,-1 -22,-4.5 -18,-5.5Z')
    k.part(poly([(-62, -8.5), (-20, -10.5), (-19, 10.5), (-62, 8.5)], 4), tape, lo=6)
    k.line('M-49,-8.5L-55,8.5M-39,-9L-45,9M-29,-9.5L-35,9.5', wraps, 3.4)


@icon('weapon-bat-2')
def slugger():
    k = Icon('weapon-bat-2')
    # Two that fall over each other, hit by the same blow
    for x, y, a in ((-38, -30, -30), (-14, -48, 10)):
        with k.at(x, y, a, .62):
            k.part(poly([(-26, -26, 9), (26, -26, 9), (26, 24, 9), (-26, 24, 9)]), 'zombie', lo=8)
            k.on(ell(-9, -2, 6), 'gold').on(ell(12, -2, 6), 'gold').on(ell(-8, -2, 2.4), 'ink').on(ell(13, -2, 2.4), 'ink')
            k.line('M-10,14L12,12', 'ink', 4)
    with k.at(8, 14, -46):
        bat(k, 'wood', 'bone')
        k.part(poly([(4, -16, 1), (13, -19, 1), (13, 19, 1), (4, 16, 1)]), 'rust', line=3)
        k.on(ell(50, 6, 6, 5), '-')
    return k


def tooth(k, c='bone+'):
    k.part('M-24,-26C-14,-32 -6,-24 0,-24C6,-24 14,-32 24,-26C32,-18 28,-4 24,6C22,18 20,34 13,34C6,34 8,12 0,12C-8,12 -6,34 -13,34C-20,34 -22,18 -24,6C-28,-4 -32,-18 -24,-26Z', c, lo=6)


@icon('weapon-bat-2b')
def tooth_fairy():
    k = Icon('weapon-bat-2b')
    with k.at(-12, 14, -46):
        bat(k, 'wood', 'glass')
    # The tooth flies off, on two small wings
    with k.at(26, -26, 14, 1.0):
        for s in (-1, 1):
            k.part(poly([(s * 20, -6, 4), (s * 46, -28, 7), (s * 44, -8, 5), (s * 36, 2, 5), (s * 22, 8, 4)]), 'glass', line=3)
        tooth(k)
    return k


@icon('weapon-bat-3')
def home_run():
    k = Icon('weapon-bat-3')
    with k.at(rot=-46):
        for x, s, a in ((24, -1, -14), (42, -1, 0), (60, -1, 14), (30, 1, -10), (50, 1, 8)):
            with k.at(x, s * 20, a if s < 0 else 180 + a):
                k.part(poly([(-4.5, 4, 1), (0, -20, 1), (4.5, 4, 1)]), 'steel', line=3)
        bat(k, 'rust', 'red')
        for x, y in ((28, -8), (45, -7), (36, 6), (56, 4)):
            k.part(ell(x, y, 4.4), 'steel', line=2.4)
    # The way out of the field
    k.part(sweep(-6, 34, 74, 198, 262, 3, 12, 6), 'glass', line=3)
    return k


@icon('weapon-bat-3b')
def rush_hour():
    k = Icon('weapon-bat-3b')
    # The same bat again and again, each closer to the last
    with k.at(-10, 22):
        for a, c in ((-122, 'umber'), (-80, 'rust')):
            with k.at(rot=a, sx=.92):
                k.part(BARREL, c, line=3)
        with k.at(rot=-34):
            bat(k, 'orange', 'soot')
    # Hurry
    for x in (18, 38):
        k.part(poly([(x, 30, 2), (x + 13, 30, 2), (x + 27, 45, 2), (x + 13, 60, 2), (x, 60, 2), (x + 13, 45, 2)]), 'gold', line=3)
    return k


@icon('weapon-bat-4')
def grand_slam():
    k = Icon('weapon-bat-4')
    with k.at(-8, 10, -46):
        for s in (-1, 1):
            for x, l in ((-50, 30), (-58, 38), (-66, 30)):
                k.part(poly([(x + 6, s * 6, 2), (x - 14, s * l, 3), (x - 4, s * 8, 2)]), 'bone', line=2.8)
        bat(k, 'bone+', 'gold', 'gold-')
        k.part(poly([(4, -16, 1), (12, -19, 1), (12, 19, 1), (4, 16, 1)]), 'gold', line=3)
    # The ball of light
    with k.at(44, -40):
        k.part(star(8, 28, 15, 10), 'gold')
        k.part(ell(0, 0, 13), 'gold+', line=3)
        k.line('M-8,-7C-3,-3 -3,4 -8,8M8,-7C3,-3 3,4 8,8', 'red', 2.4)
    return k


# --- Sledgehammer ---------------------------------------------------------------------------------------
def shaft(k, wood, tape, end=67):
    k.part(poly([(-78, -7), (end, -7), (end, 7), (-78, 7)], 4), wood, lo=4)
    k.hi('M-34,-3.6L8,-3.2L8,-.4L-34,-.4Z')
    k.part(poly([(-80, -9), (-42, -8.5), (-42, 8.5), (-80, 9)], 4), tape, lo=5)


@icon('weapon-sledge-2')
def cracked_ground():
    k = Icon('weapon-sledge-2')
    # The ground, split under the head
    k.part(poly([(-60, 34, 4), (-16, 26, 3), (4, 40, 1), (24, 28, 3), (62, 34, 4), (58, 58, 6), (-56, 58, 6)]), 'umber', lo=8)
    k.on(poly([(0, 26), (10, 26), (18, 40), (8, 48), (16, 62), (-2, 62), (2, 50), (-8, 42)], 1), 'ink')
    k.line('M-8,42L-30,48M18,40L38,46', 'ink', 4)
    with k.at(0, -12, 62, .92):
        shaft(k, 'wood', 'gold', 40)
        k.part(poly([(14, -40, 3), (46, -40, 3), (56, -28, 3), (44, 0, 3), (56, 28, 3), (46, 40, 3), (14, 40, 3), (8, 28, 3), (18, 0, 3), (8, -28, 3)]), 'steel', lo=8, hi=4)
        k.part(box(20, -10, 18, 20, 3), 'gun', line=3)
    return k


@icon('weapon-sledge-2b')
def tee_time():
    k = Icon('weapon-sledge-2b')
    with k.at(-24, 6, -58, .84):
        shaft(k, 'wood', 'green', 40)
        k.part(poly([(14, -36, 4), (48, -36, 4), (48, 36, 4), (14, 36, 4)]), 'steel', lo=8, hi=4)
    # The rock and how fast it goes
    for y, l in ((16, 22), (32, 34), (48, 22)):
        k.part(poly([(2 - l, y, 1), (16, y - 5, 2), (16, y + 5, 2)]), 'bone', line=2.6)
    k.part(poly([(16, 20, 5), (32, 8, 5), (54, 12, 5), (64, 32, 5), (54, 52, 5), (30, 54, 5), (14, 40, 5)]), 'rust', lo=9, hi=5)
    return k


@icon('weapon-sledge-3')
def nutcracker():
    k = Icon('weapon-sledge-3')
    # The hammer comes down on a nut that breaks in two
    for s in (-1, 1):
        with k.at(s * 20, 36, s * 20):
            k.part(f'M0,-26C{s * 30},-24 {s * 34},20 0,26L{-s * 6},10L{s * 5},0L{-s * 6},-12Z', 'wood', lo=6, hi=3)
    k.part(star(7, 26, 11, 6, x=0, y=16), 'gold', line=3)
    with k.at(4, -22, 62, .8):
        shaft(k, 'soot', 'red', 40)
        k.part(poly([(10, -38, 4), (50, -38, 4), (50, 38, 4), (10, 38, 4)]), 'gun', lo=9, hi=4)
        k.part(poly([(42, -38, 3), (54, -38, 3), (54, 38, 3), (42, 38, 3)]), 'orange', line=3)
    return k


@icon('weapon-sledge-3b')
def watermelon():
    k = Icon('weapon-sledge-3b')
    # A slice, and what flies out of it
    k.part('M-62,-6A62,62 0 0 0 62,-6L50,-12L-50,-12Z', 'green', lo=8)
    k.part('M-50,-8A50,50 0 0 0 50,-8Z', 'red', lo=7, hi=4)
    for x, y in ((-26, 6), (0, 4), (26, 6), (-12, 22), (13, 22)):
        k.on(ell(x, y, 3.6, 5.4), 'ink')
    for x, y, r in ((-38, -36, 8), (-14, -50, 10), (14, -34, 7), (40, -46, 9), (58, -26, 5), (-58, -24, 5)):
        k.part(ell(x, y, r), 'red', line=3)
    return k


@icon('weapon-sledge-4')
def meteor():
    k = Icon('weapon-sledge-4')
    # It comes down with a tail of fire, its chain behind it
    k.part(blob([(22, 42), (-24, 40), (-20, 4), (6, -18), (22, -56), (30, -30), (56, -58), (50, -24), (62, -10), (46, 30)]), 'orange', lo=8)
    k.on(blob([(18, 34), (-8, 28), (4, 4), (22, -12), (30, -28), (34, -12), (44, -18), (36, 8), (38, 24)]), 'gold')
    with k.at(-12, 22, 12):
        k.part(poly([(-38, -12, 5), (-20, -36, 5), (10, -38, 5), (36, -18, 5), (38, 12, 5), (18, 36, 5), (-14, 38, 5), (-36, 18, 5)]), 'soot', lo=10, hi=5)
        k.line('M-24,-18L-6,-4L10,-24M-6,-4L-12,22M-6,-4L20,8L14,26M20,8L34,2', 'orange', 6)
        k.line('M-24,-18L-6,-4L10,-24M-6,-4L-12,22M-6,-4L20,8', 'gold+', 2.4)
    return k


# --- Chainsaw -------------------------------------------------------------------------------------------
def saw(k, body, light, tooth='steel', high=12, bar='steel', y=0):
    with k.at(0, y):
        for i, x in enumerate((10, 26, 42, 58)):
            for s in (-1, 1):
                k.part(poly([(x - 8, s * 12, 1), (x + (4 if s < 0 else -2), s * (16 + high), 1), (x + 9, s * 12, 1)]), tooth, line=3)
        k.part(poly([(62, -14, 2), (62 + high + 8, 0, 1), (62, 14, 2)]), tooth, line=3)
        k.part('M-8,-16L54,-16A16,16 0 0 1 54,16L-8,16Z', bar, lo=6, hi=3)
        k.line('M6,0L48,0', 'gun', 4)
    return k


def motor(k, body, light):
    k.limb('M-46,-10C-74,-14 -78,20 -48,20', 12, 'gun', lo=5, hi=2.6)
    k.part(poly([(-54, -12, 10), (-40, -26, 9), (4, -24, 8), (11, -10, 6), (11, 20, 8), (2, 30, 8), (-44, 30, 10), (-54, 20, 8)]), body, lo=8, hi=4)
    k.part(ell(-24, 4, 14), light, lo=5, line=3.2)


@icon('weapon-chainsaw-2')
def bite():
    k = Icon('weapon-chainsaw-2')
    with k.at(rot=-40):
        saw(k, 'orange', 'gun', 'bone', 16)
        k.on('M80,-30L44,-30L45,-8C48,-5 44,0 48,2C51,3 51,-2 54,-1C57,1 52,7 47,7C42,7 44,12 39,12C34,12 36,20 31,24L40,40L80,40Z', 'blood')
        motor(k, 'orange', 'gun')
        k.line('M-32,-1L-16,-1M-34,5L-14,5M-32,11L-16,11', 'steel', 2.8)
    return k


@icon('weapon-chainsaw-2b')
def giraffe():
    k = Icon('weapon-chainsaw-2b')
    # A bar that goes on and on, spotted like a neck
    with k.at(-22, 22, -45, .82):
        for x in (12, 32, 52, 72, 92):
            for s in (-1, 1):
                k.part(poly([(x - 7, s * 10, 1), (x + (3 if s < 0 else -1), s * 25, 1), (x + 8, s * 10, 1)]), 'steel', line=3)
        k.part('M-8,-14L92,-14A14,14 0 0 1 92,14L-8,14Z', 'gold', lo=5, hi=3)
        for x, y, r in ((22, -3, 5.5), (38, 5, 6), (55, -4, 5.5), (72, 4, 6), (89, -2, 5)):
            k.on(ell(x, y, r), 'rust')
        motor(k, 'orange', 'gun')
    return k


@icon('weapon-chainsaw-3')
def red_line():
    k = Icon('weapon-chainsaw-3')
    with k.at(rot=-40):
        # Two pipes, and what comes out of them
        for y in (-34, -50):
            flame(k, -56, y + 2, -90, .5)
            k.limb(f'M-4,{y + 12}L-12,{y}L-46,{y}', 10, 'steel', lo=3, hi=2)
        saw(k, 'soot', 'red', 'steel', 13, 'gun')
        k.line('M4,0L50,0', 'red', 5)
        motor(k, 'soot', 'bone')
        # The needle is in the red
        k.line(sweep(-24, 4, 9, -70, 50, 5, 5, 4), 'red', 2.6)
        k.line('M-24,4L-14,-2', 'red', 4)
    return k


@icon('weapon-chainsaw-3b')
def bear_hug():
    k = Icon('weapon-chainsaw-3b')
    with k.at(8, -6, -90, .86):
        saw(k, 'red', 'gun', 'bone', 13)
    # Two arms around it that let nobody go
    for s in (-1, 1):
        k.limb(f'M{s * 62},50C{s * 66},10 {s * 48},-14 {s * 16},-8', 24, 'rust', lo=6, hi=4)
        for y in (-20, -8, 4):
            k.part(poly([(s * 16, y - 5, 1), (s * 1, y, 1), (s * 16, y + 5, 1)]), 'bone', line=2.6)
    # Whose arms they are
    for s in (-1, 1):
        k.part(ell(s * 25, 22, 11), 'rust', lo=4)
    k.part(ell(0, 42, 33, 25), 'rust', lo=9, hi=5)
    k.part(ell(0, 51, 14, 10), 'bone', line=3)
    k.on(ell(0, 47, 6, 4), 'ink').on(ell(-14, 36, 4), 'ink').on(ell(14, 36, 4), 'ink')
    return k


@icon('weapon-chainsaw-4')
def waltz():
    k = Icon('weapon-chainsaw-4')
    # Around and around: a blade on each side
    for a in (0, 180):
        k.part(sweep(0, 0, 54, a + 28, a + 128, 3, 15, 8), 'red', line=3)
    with k.at(rot=-40):
        for a in (0, 180):
            with k.at(rot=a):
                for x in (18, 32, 46):
                    k.part(poly([(x - 7, -8, 1), (x + 5, -22, 1), (x + 8, -8, 1)]), 'bone', line=3)
                    k.part(poly([(x - 7, 8, 1), (x - 1, 20, 1), (x + 8, 8, 1)]), 'bone', line=3)
                k.part(poly([(50, -10, 1), (70, 0, 1), (50, 10, 1)]), 'bone', line=3)
                k.part('M4,-12L48,-12A12,12 0 0 1 48,12L4,12Z', 'red', lo=6, hi=3)
        k.part(ell(0, 0, 25), 'soot', lo=8, hi=4)
        k.part(ell(0, 0, 12), 'gold', lo=4, line=3)
    return k


# --- Ram ------------------------------------------------------------------------------------------------
def zombie(k, x, y, a, s=.5):
    with k.at(x, y, a, s):
        k.part(poly([(-26, -26, 9), (26, -26, 9), (26, 24, 9), (-26, 24, 9)]), 'zombie', lo=8)
        k.on(ell(-9, -2, 6), 'gold').on(ell(12, -2, 6), 'gold').on(ell(-8, -2, 2.4), 'ink').on(ell(13, -2, 2.4), 'ink')
        k.line('M-10,14L12,12', 'ink', 4)


def blade(k, c, edge):
    k.part('M-22,-52C10,-56 34,-30 36,4C38,30 30,48 20,58L-14,52C-2,36 2,16 -4,-8C-8,-26 -14,-40 -22,-52Z', c, lo=9, hi=5)
    k.line('M-6,-46C16,-40 28,-16 28,6C28,28 22,44 16,54', edge, 5)


@icon('ability-ram-2')
def snowplough():
    k = Icon('ability-ram-2')
    for x, y, a in ((30, -32, 24), (44, -2, -14), (34, 30, 34)):
        zombie(k, x, y, a, .62)
    for y in (-28, 0, 28):
        k.part(poly([(-64, y + 6, 1), (-34, y - 2, 2), (-34, y + 12, 2)]), 'glass', line=3)
    with k.at(-16, 0, 0, .98):
        blade(k, 'steel', 'bone')
    return k


@icon('ability-ram-3')
def wrecking_ball():
    k = Icon('ability-ram-3')
    # A wall that falls apart
    for x, y, a, c in ((40, -44, 14, 'rust'), (50, -16, -8, 'red'), (52, 14, 10, 'rust'), (40, 44, -18, 'red'), (18, -56, 40, 'red')):
        with k.at(x, y, a):
            k.part(box(-18, -10, 36, 20, 3), c, lo=6, line=3.2)
    k.part(star(9, 40, 18, 4, x=22, y=4), 'gold').on(star(9, 25, 12, 4, x=22, y=4), 'gold+')
    k.limb('M-22,-8C-32,-28 -42,-42 -56,-56', 9, 'steel', lo=3)
    with k.at(-14, 8):
        k.part(ell(0, 0, 37), 'gun', lo=12, hi=6)
        k.on(blob([(-24, -10), (-14, -24), (-4, -24), (-12, -14), (-18, -4)]), 'bone')
    return k


@icon('ability-ram-4')
def second_gear():
    k = Icon('ability-ram-4')
    # An arrow that turns off
    k.part('M-58,56L-58,30L-12,30C-4,30 0,26 0,18L0,-8L-20,-8L14,-52L48,-8L28,-8L28,22C28,46 14,56 -8,56Z', 'orange', lo=8, hi=4)
    with k.at(-30, -24, 10, .8):
        k.part(star(8, 38, 28, 11, r=3), 'steel', lo=8, hi=4)
        k.part(ell(0, 0, 13), 'ink')
    return k


@icon('ability-ram-5')
def juggernaut():
    k = Icon('ability-ram-5')
    # Steam, horns of light, and a front like that of a locomotive
    for x, y, r in ((-40, -34, 15), (-22, -48, 17), (4, -52, 13)):
        k.part(ell(x, y, r), 'bone', lo=5, line=3.2)
    for s in (-1, 1):
        k.part(poly([(s * 26, -22, 3), (s * 52, -26, 6), (s * 62, -50, 1), (s * 64, -14, 6), (s * 44, 0, 4), (s * 26, -2, 3)]), 'gold', lo=5, hi=3)
    k.part(ell(0, -2, 38), 'gun', lo=10, hi=6)
    k.part(ell(0, -2, 24), 'red', lo=8)
    k.part(ell(0, -4, 11), 'gold+', line=3)
    k.part(poly([(-46, 26, 4), (46, 26, 4), (58, 58, 4), (0, 50, 4), (-58, 58, 4)]), 'steel', lo=7, hi=4)
    k.line('M-26,28L-34,53M-8,28L-10,50M10,28L12,50M28,28L36,53', 'ink', 4)
    return k


# --- Shockwave ------------------------------------------------------------------------------------------
def boot(k, x, y, s, shaft='blue', sole='gold'):
    with k.at(x, y, 3, s):
        k.part(poly([(-29, -62, 5), (17, -62, 5), (16, -22, 5), (-27, -22, 5)]), shaft, lo=12, hi=3.4)
        k.part(poly([(-31, -30, 7), (19, -30, 7), (20, -4, 9), (44, 4, 14), (50, 20, 8), (49, 32, 4), (-33, 32, 4), (-33, 8, 8)]), sole, lo=8, hi=4)
        k.part(poly([(-37, 28, 4), (54, 28, 5), (54, 42, 4), (-37, 42, 4)]), 'gun', lo=5, hi=2.8)


@icon('ability-shockwave-2')
def aftershock():
    k = Icon('ability-shockwave-2')
    with k.at(0, 30):
        k.part(ring(62, 30, 11, 7), 'blue', lo=3)
        k.part(ring(43, 19, 10, 6), 'glass', lo=3)
    boot(k, -6, -8, .84)
    return k


@icon('ability-shockwave-3')
def upheaval():
    k = Icon('ability-shockwave-3')
    with k.at(0, 44):
        k.part(ell(0, 0, 58, 17), 'blue', lo=5, hi=3)
        k.part(ell(0, 0, 34, 9), 'glass', line=3)
    for x in (-34, 0, 34):
        k.part(poly([(x - 5, 34, 1), (x, 6 if x else -4, 1), (x + 5, 34, 1)]), 'glass', line=2.8)
    zombie(k, -34, -18, -34, .66)
    zombie(k, 34, -14, 30, .66)
    zombie(k, 0, -38, 8, .74)
    return k


@icon('ability-shockwave-4')
def fault_line():
    k = Icon('ability-shockwave-4')
    k.part(poly([(0, -62, 6), (62, 0, 6), (0, 62, 6), (-62, 0, 6)]), 'umber', lo=10, hi=5)
    crack = [(0, 0)]
    for a in (0, 90, 180, 270):
        with k.at(rot=a):
            k.on(poly([(0, -9), (16, -7), (26, 3), (38, -5), (60, 1), (40, 5), (26, 13), (14, 5), (0, 9)], 1), 'ink')
            k.on(poly([(0, -4), (15, -2), (26, 7), (38, 0), (26, 9), (14, 2), (0, 4)], 1), 'glass')
    k.part(star(8, 21, 11, 10), 'glass+', line=3)
    return k


@icon('ability-shockwave-5')
def tectonic():
    k = Icon('ability-shockwave-5')
    # Plates that stand up around the boot, embers in between
    k.part(ell(0, 42, 60, 18), 'orange', lo=5)
    k.on(ell(0, 40, 40, 9), 'gold+')
    for pts in ([(-64, 38, 3), (-52, 0, 3), (-28, 14, 3), (-34, 48, 3)], [(64, 38, 3), (54, -6, 3), (30, 12, 3), (32, 48, 3)]):
        k.part(poly(pts), 'umber', lo=7, hi=5)
    boot(k, -4, -14, .82, 'soot', 'orange')
    k.part(poly([(-46, 60, 3), (-30, 36, 3), (4, 42, 3), (0, 62, 3)]), 'umber', lo=6, hi=5)
    k.part(poly([(10, 62, 3), (14, 40, 3), (44, 38, 3), (52, 58, 3)]), 'umber', lo=6, hi=5)
    return k


# --- Dash -----------------------------------------------------------------------------------------------
def shoe(k, x, y, s, a=-14, c='rust', sole='bone'):
    with k.at(x, y, a, s):
        k.part('M-22,-46L18,-46C18,-26 18,-14 22,-8C32,0 50,4 52,20L52,30L-26,30C-28,10 -20,-10 -22,-46Z', c, lo=9, hi=4)
        k.line('M6,-18L20,-20M8,-7L22,-12M16,2L29,-4', sole, 5)
        k.part(poly([(-29, -54, 6), (24, -54, 6), (24, -38, 6), (-29, -38, 6)]), 'wood' if c == 'rust' else c, lo=5)
        k.part(poly([(-31, 24, 5), (54, 24, 6), (56, 38, 6), (-31, 40, 5)]), sole, lo=5)


@icon('ability-dash-2')
def slipstream():
    k = Icon('ability-dash-2')
    # A round that rides on the wind
    for y, x0, w in ((-38, -58, 5), (-6, -66, 7), (26, -56, 5)):
        k.part(tube([(26, y * .5, 13), (-14, y * .9, 11), (x0, y, w)]), 'glass', lo=3, line=3)
    k.part('M-8,-20L18,-20C42,-18 56,-8 62,0C56,8 42,18 18,20L-8,20Z', 'gold', lo=8, hi=5)
    k.part(box(-20, -22, 16, 44, 4), 'rust', lo=5, line=3.4)
    return k


@icon('ability-dash-3')
def shoulder():
    k = Icon('ability-dash-3')
    zombie(k, 40, -36, 36, .68)
    zombie(k, 44, 34, 150, .68)
    k.part(star(8, 32, 15, 0, x=22, y=0), 'gold').on(star(8, 19, 10, 0, x=22, y=0), 'gold+')
    # Shoulder first
    k.part(tube([(-60, 30, 24), (-34, 14, 42), (-4, 2, 44)]), 'blue', lo=10, hi=6)
    k.part(ell(0, 0, 24), 'steel', lo=8, hi=5)
    with k.at(-26, -26, 14, .78):
        k.part(poly([(-26, -28, 11), (26, -28, 11), (27, 18, 10), (18, 27, 10), (-16, 27, 10), (-26, 18, 10)]), 'skin', lo=8)
        k.on('M-40,-40L40,-40L40,-12L-10,-12L-13,10L-20,14L-40,14Z', 'hair')
        k.part('M-28,-17C-10,-14 10,-14 28,-17L28,-5C10,-2 -10,-2 -28,-5Z', 'bone', lo=4, line=3)
        k.on(ell(15, 6, 4, 5.6), 'ink', free=True).line('M12,18L22,16', 'ink', 3.4)
    return k


@icon('ability-dash-4')
def encore():
    k = Icon('ability-dash-4')
    # The same shoe once more, and a star for it
    shoe(k, -24, 14, .82, -14, 'soot', 'gun')
    shoe(k, 12, 10, .92)
    k.part(star(5, 25, 11, -18, x=40, y=-38), 'gold', lo=5, hi=3)
    return k


@icon('ability-dash-5')
def afterimage():
    k = Icon('ability-dash-5')

    def head(x, y, s, skin, hair, band):
        with k.at(x, y, 0, s):
            k.part(tube([(-22, 66, 30), (0, 48, 48), (20, 66, 30)]), band, lo=8)
            k.part(poly([(-26, -28, 11), (26, -28, 11), (27, 18, 10), (18, 27, 10), (-16, 27, 10), (-26, 18, 10)]), skin, lo=8)
            k.on('M-40,-40L40,-40L40,-12L-10,-12L-13,10L-20,14L-40,14Z', hair)
            k.part('M-28,-17C-10,-14 10,-14 28,-17L28,-5C10,-2 -10,-2 -28,-5Z', 'bone', lo=4, line=3)
            k.on(ell(15, 6, 4, 5.6), 'ink', free=True).line('M12,18L22,17', 'ink', 3)
    head(-32, -10, .98, 'blue+', 'blue-', 'blue')
    head(-6, -10, .98, 'blue', 'blue-', 'blue')
    head(22, -10, 1.04, 'skin', 'hair', 'rust')
    return k


# --- Grenade --------------------------------------------------------------------------------------------
EGG = 'M0,-36C26,-36 40,-18 40,6C40,32 22,50 0,50C-22,50 -40,32 -40,6C-40,-18 -26,-36 0,-36Z'


def egg(k, c, lever='steel', grooves=True):
    k.part(EGG, c)
    k.lo('M10,-50C30,-20 30,18 -2,32C-14,38 -30,34 -44,22L-44,60L60,60L60,-50Z')
    k.hi('M-31,0C-31,-14 -24,-24 -14,-27C-9,-28 -8,-23 -12,-20C-19,-15 -22,-8 -22,0C-22,5 -31,5 -31,0Z')
    if grooves:
        k.line('M-42,-6C-16,2 16,2 42,-6M-40,20C-16,28 16,28 40,20M-14,-38C-20,-10 -20,24 -12,52M14,-38C20,-10 20,24 12,52', 'ink', 3.6, clip=True)
    k.part('M-6,-62L16,-64C38,-64 52,-48 57,-24C59,-15 47,-12 45,-21C40,-39 32,-48 14,-48L-6,-46Z', lever, lo=4, hi=2.6)
    k.part(poly([(-19, -48, 4), (19, -48, 4), (21, -30, 4), (-21, -30, 4)]), 'gun', lo=6, hi=2.8)


@icon('ability-grenade-2')
def pineapple():
    k = Icon('ability-grenade-2')
    for a in range(18, 360, 45):
        x, y = spot(53, a)
        with k.at(x, y, a):
            k.part(poly([(-11, -8, 1), (13, 0, 1), (-9, 8, 1)]), 'steel', lo=4, line=3)
    with k.at(0, 2, 16, .8):
        egg(k, 'gold')
        k.line('M-42,8C-16,16 16,16 42,8M0,-38L0,52', 'ink', 3.6, clip=True)
    return k


@icon('ability-grenade-3')
def cooked():
    k = Icon('ability-grenade-3')
    # It glows, and the clock runs
    flame(k, -2, 60, 0, 1.36, core=False)
    with k.at(0, 14, 14, .9):
        egg(k, 'red', grooves=False)
        k.part(ell(0, 8, 24), 'bone', lo=5, line=3.4)
        k.line('M0,8L0,-8M0,8L11,14', 'ink', 4.6)
    return k


@icon('ability-grenade-4')
def pocketful():
    k = Icon('ability-grenade-4')
    with k.at(26, -20, 26, .62):
        egg(k, 'green')
    with k.at(-22, -10, -10, .8):
        egg(k, 'green')
    # The pocket they come out of
    k.part('M-56,10C-30,20 30,20 56,10L52,48C50,58 44,62 34,62L-34,62C-44,62 -50,58 -52,48Z', 'leather', lo=9, hi=4)
    k.line('M-46,22C-24,30 24,30 46,22', 'gold', 3)
    k.part(ell(0, 40, 7), 'gold', line=3)
    return k


@icon('ability-grenade-5')
def holy():
    k = Icon('ability-grenade-5')
    # Three rings, and light all around
    k.part(ring(63, 63, 7), 'gold', line=2.8)
    k.part(ring(51, 51, 6), 'bone', line=2.8)
    k.part(ell(0, 4, 36), 'gold', lo=10, hi=6)
    k.part(poly([(-14, -46, 3), (14, -46, 3), (17, -28, 3), (-17, -28, 3)]), 'gold', lo=5)
    # A cross on top and one on its belly
    k.part(poly([(-4, -66, 1), (4, -66, 1), (4, -60, 1), (11, -60, 1), (11, -52, 1), (4, -52, 1), (4, -44, 1), (-4, -44, 1), (-4, -52, 1), (-11, -52, 1), (-11, -60, 1), (-4, -60, 1)]), 'bone', line=3)
    k.part(poly([(-6, -18, 1), (6, -18, 1), (6, -4, 1), (20, -4, 1), (20, 8, 1), (6, 8, 1), (6, 28, 1), (-6, 28, 1), (-6, 8, 1), (-20, 8, 1), (-20, -4, 1), (-6, -4, 1)]), 'bone', lo=4, line=3)
    return k
