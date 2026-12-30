"""Levels of the fire: Flamer, Torch, Flare Gun, Sprayer, Molotov, Dragon, Firedash, Inferno"""
import math

from kit import FLAME, HEART, Icon, blob, box, ell, flame, icon, poly, star, sweep, tube

BLUEFIRE = ('blue-', 'blue', 'blue+', 'glass+')


def spot(r, a):
    return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))


def ring(rx, ry, w, h=None):
    """A closed band around the middle, wide w at the sides and h above and below"""
    h = w if h is None else h
    a, b = rx - w, ry - h
    return ell(0, 0, rx, ry) + f'M{a},0A{a},{b} 0 1 0 {-a},0A{a},{b} 0 1 0 {a},0Z'


def head(k, x, y, a=0, s=.6, skin='zombie', eyes='gold'):
    """One of them, only the head"""
    with k.at(x, y, a, s):
        k.part(poly([(-26, -26, 9), (26, -26, 9), (26, 24, 9), (-26, 24, 9)]), skin, lo=8)
        k.on(ell(-9, -2, 6), eyes).on(ell(12, -2, 6), eyes)
        if eyes != 'ink':
            k.on(ell(-8, -2, 2.4), 'ink').on(ell(13, -2, 2.4), 'ink')
        k.line('M-10,14L12,12', 'ink', 4)


# --- Flamer ---------------------------------------------------------------------------------------------
def flamer(k, tank='red', body='gun'):
    k.part(box(6, -16, 30, 22, 4), 'steel', lo=8, hi=3)
    k.part(poly([(26, -18, 3), (46, -27, 4), (46, 17, 4), (26, 8, 3)]), 'gun', lo=8, hi=3)
    k.limb('M-40,30C-72,30 -72,-10 -38,-10', 10, 'steel', line=3.4, lo=3)
    k.part(poly([(-46, -14, 7), (-36, -26, 6), (12, -26, 6), (17, 8, 5), (-46, 8, 6)]), body, lo=8)
    k.hi('M-32,-20L2,-20L2,-14.5L-35,-14.5Z')
    k.part(poly([(-46, 0, 14), (12, 0, 14), (20, 22, 12), (12, 44, 14), (-46, 44, 14), (-54, 22, 12)]), tank, lo=11)
    k.hi('M-36,7L-22,7C-19,7.5 -19,13 -22,13.5L-36,13.5C-39,13 -39,7.5 -36,7Z')


@icon('weapon-flamer-2')
def backdraft():
    k = Icon('weapon-flamer-2')
    # Who dies burning goes up in flames
    k.part(star(9, [40, 31], 21, 4, 2, 40, -38), 'red')
    k.on(star(9, [30, 23], 16, 4, 2, 40, -38), 'orange')
    head(k, 40, -36, 8, .66)
    with k.at(-8, 14, -37, .92):
        flamer(k)
        k.on(poly([(-8, 7, 3), (9, 36, 3), (-25, 36, 3)]), 'gold')
    return k


@icon('weapon-flamer-2b')
def fire_lance():
    k = Icon('weapon-flamer-2b')
    with k.at(rot=45):
        # The flame is a lance, long and thin
        for d in (-1, 1):
            k.part(f'M{d * 5},22C{d * 30},12 {d * 24},-8 {d * 30},-26C{d * 15},-20 {d * 11},-28 {d * 13},-46L0,-30Z', 'red', lo=4)
        k.part('M0,-92C12,-56 17,-22 12,22L-12,22C-17,-22 -12,-56 0,-92Z', 'orange', lo=6)
        k.on('M0,-76C7,-46 9,-18 6,20L-6,20C-9,-18 -7,-46 0,-76Z', 'gold+')
        k.part(box(-19, 20, 38, 13, 5), 'steel', lo=5)
        k.part(box(-8, 32, 16, 48, 4), 'red', lo=5)
        k.part(ell(0, 82, 12, 9), 'steel', lo=4)
    return k


@icon('weapon-flamer-3')
def blue_flame():
    k = Icon('weapon-flamer-3')
    with k.at(rot=-37):
        # A straight, pointed jet
        k.part('M44,-26C66,-34 92,-28 124,-6C92,14 66,22 44,16Z', 'blue', lo=9)
        k.on('M44,-17C62,-23 82,-19 104,-6C82,7 62,12 44,8Z', 'blue+').on('M44,-10C56,-13 68,-11 80,-5C68,1 56,3 44,1Z', 'bone+')
        flamer(k, 'blue', 'steel')
        k.on(star(6, 15, 7, 0, 1, -17, 23), 'glass+')
    return k


@icon('weapon-flamer-3b')
def firewall():
    k = Icon('weapon-flamer-3b')
    for x, y, s in ((-44, -22, .9), (44, -22, .9), (0, -32, 1.15)):
        flame(k, x, y, 0, s)
    # Bricks
    k.part(box(-68, -8, 136, 70, 5), 'bone', lo=6)
    for y, xs in ((-5, ((-65, 40), (-21, 42), (25, 40))), (17, ((-65, 18), (-43, 41), (2, 41), (47, 18))), (39, ((-65, 40), (-21, 42), (25, 40)))):
        for x, w in xs:
            k.on(box(x, y, w, 19, 3), 'red')
    return k


@icon('weapon-flamer-4')
def dragons_lung():
    k = Icon('weapon-flamer-4')
    # The wall that walks ahead
    for x, y, s in ((-6, -52, .72), (54, 14, .72), (16, -42, .96), (46, -14, .96), (37, -33, 1.18)):
        flame(k, x, y + 8, 24, s)
    with k.at(-20, 26, -37, .84):
        flamer(k, 'gold')
        # Ribs around the tank: it breathes
        for x in (-34, -17, 0):
            k.part(f'M{x - 4},-4C{x + 5},12 {x + 5},32 {x - 4},48L{x + 5},48C{x + 14},32 {x + 14},12 {x + 5},-4Z', 'red', line=3)
    return k


# --- Torch ----------------------------------------------------------------------------------------------
def stick(k, wood='wood', rags='bone'):
    k.part(poly([(-11, -20, 2), (11, -20, 2), (10, 64, 6), (-10, 64, 6)]), wood, lo=7, hi=3.4)
    k.part(poly([(-24, -36, 6), (24, -36, 6), (17, 12, 6), (-17, 12, 6)]), rags, lo=9)
    k.line('M-26,-7L26,-19', 'ink', 3.6, clip=True)


@icon('weapon-torch-2')
def pitch():
    k = Icon('weapon-torch-2')
    flame(k, 22, -36, 8, 1.2)
    with k.at(rot=28):
        stick(k, 'wood', 'soot')
        # Pitch runs down
        k.part('M-26,-12C-10,-4 10,-4 26,-14L25,2C24,20 14,20 13,6C8,4 4,6 3,12C2,38 -12,38 -12,12C-14,8 -18,8 -20,4Z', 'soot', lo=5, hi=3)
    # The drops burn on the ground
    for x, y, s in ((38, 26, .5), (14, 60, .62)):
        k.part(ell(x, y + 8, 25 * s + 6, 8), 'soot', line=3)
        flame(k, x, y, 6, s, False)
    return k


@icon('weapon-torch-2b')
def branding_iron():
    k = Icon('weapon-torch-2b')
    with k.at(rot=40):
        k.part(box(-6, -34, 12, 76, 3), 'steel', lo=4)
        k.part(box(-11, 38, 22, 44, 8), 'wood', lo=7, hi=3)
        # What it burns in glows
        with k.at(0, -62):
            k.part(ring(34, 34, 13), 'red', line=5)
            k.on(ring(31, 31, 7), 'orange')
            with k.at(0, 6, -40, .52):
                k.part(FLAME, 'red', line=6)
                with k.at(1, 5, 0, .62):
                    k.on(FLAME, 'gold+')
    return k


@icon('weapon-torch-3')
def fire_eater():
    k = Icon('weapon-torch-3')
    # The breath
    k.part('M2,2C24,-12 40,-40 78,-46C70,-34 76,-28 90,-24C78,-18 78,-8 92,4C78,4 74,12 84,28C52,30 26,24 2,14Z', 'red')
    k.on('M4,4C28,-6 42,-28 64,-33C58,-22 66,-14 72,-13C64,-6 66,0 74,7C62,8 60,14 64,20C40,22 24,18 4,12Z', 'orange')
    k.on('M4,6C24,0 34,-10 46,-14C44,-6 50,-2 54,1C48,6 48,8 50,12C32,15 18,13 4,10Z', 'gold')
    # The face from the side, cheeks full
    k.part('M-14,-46C-44,-52 -70,-34 -70,-4C-70,16 -62,30 -50,38L-48,56L-14,56L-12,40C-2,40 6,34 5,24L3,14L-2,8L4,2C6,-2 5,-6 2,-8L8,-14C6,-22 4,-26 0,-30C-2,-38 -8,-44 -14,-46Z', 'skin', lo=11)
    k.part('M-2,-34C-12,-54 -44,-62 -64,-44C-82,-28 -80,4 -66,18C-60,14 -58,4 -58,-6C-50,-10 -44,-18 -44,-26C-30,-22 -14,-24 -2,-34Z', 'rust', lo=8, hi=3)
    k.on(ell(-14, -10, 5, 6), 'ink').line('M-24,-22L-6,-20', 'ink', 4.4)
    k.on(ell(-24, 14, 11, 9), 'pink')
    return k


@icon('weapon-torch-3b')
def fire_wheel():
    k = Icon('weapon-torch-3b')
    # Flames that all lean the same way
    for n in range(6):
        a = n * 60
        x, y = spot(47, a)
        flame(k, x, y, a + 125, .78)
    k.part(ring(47, 47, 15), 'wood', lo=6)
    for a in (0, 60, 120):
        with k.at(0, 0, a):
            k.part(box(-36, -5, 72, 10, 2), 'wood', lo=3, line=3)
    k.part(ell(0, 0, 14), 'gold', lo=4)
    return k


@icon('weapon-torch-4')
def phoenix():
    k = Icon('weapon-torch-4')
    # Tail of long feathers
    for a, l in ((24, 58), (-24, 58), (0, 68)):
        with k.at(0, 14, a):
            k.part(f'M-6,0C-14,{l * .5} -8,{l * .8} 0,{l}C8,{l * .8} 14,{l * .5} 6,0Z', 'red', lo=4)
            k.on(ell(0, l * .72, 5, 7), 'gold')
    for s in (-1, 1):
        with k.at(0, 0, 0, s, 1):
            k.part('M6,-10C18,-26 26,-46 48,-62C48,-54 52,-50 62,-50C60,-42 64,-38 74,-34C68,-28 70,-22 78,-16C70,-12 68,-6 70,2C58,2 52,6 48,14C40,10 32,12 28,20C20,16 12,18 4,20Z', 'red', lo=7)
            k.on('M6,-6C20,-18 32,-32 46,-42C46,-34 52,-32 58,-26C52,-22 54,-14 58,-10C48,-10 44,-4 40,2C32,0 24,4 20,10L4,14Z', 'orange')
            k.on('M6,-2C18,-8 28,-18 38,-24C38,-16 40,-12 42,-10C34,-10 30,-4 26,0C20,0 12,6 6,10Z', 'gold')
    k.part('M0,-46C12,-46 17,-36 14,-26C20,-8 16,18 0,28C-16,18 -20,-8 -14,-26C-17,-36 -12,-46 0,-46Z', 'gold', lo=9, hi=4)
    k.part(poly([(-4, -48, 1), (-14, -68, 2), (-2, -60, 1), (2, -74, 2), (6, -60, 1), (16, -66, 2), (6, -46, 1)]), 'red', line=3)
    k.on(ell(-6, -32, 3), 'ink').on(ell(6, -32, 3), 'ink')
    k.part(poly([(-6, -27, 1), (6, -27, 1), (0, -16, 1)]), 'orange', line=2.6)
    return k


# --- Flare gun ------------------------------------------------------------------------------------------
def flaregun(k, c='orange'):
    k.limb('M-12,8C-12,32 14,32 14,8', 7, 'gun', line=3.2)
    k.part(poly([(-46, -8, 8), (-10, -4, 4), (-18, 24, 6), (-24, 50, 8), (-54, 46, 8), (-46, 20, 8)]), c, lo=9)
    k.part(poly([(-46, -30, 3), (-34, -30, 3), (-32, -14, 2), (-44, -12, 2)]), 'gun', line=3.2)
    k.part(box(-34, -36, 66, 42, 7), c, lo=11)
    k.hi('M-24,-30L14,-30L14,-24L-24,-24Z')
    k.part(box(24, -42, 17, 54, 6), 'gun', lo=6).hi(box(28, -36, 4.5, 22, 1.5))


def moth(k, x, y, a, s=1.):
    with k.at(x, y, a, s):
        for d in (-1, 1):
            k.part(f'M{d * 3},-4C{d * 14},-32 {d * 42},-34 {d * 42},-18C{d * 42},-6 {d * 34},0 {d * 27},2C{d * 33},14 {d * 24},26 {d * 14},22C{d * 7},19 {d * 3},8 {d * 3},-4Z', 'bone', lo=6)
            k.on(ell(d * 27, -15, 7), 'rust').on(ell(d * 18, 11, 4.4), 'rust')
        k.part(ell(0, 1, 6.4, 19), 'wood', lo=3, line=3.2)


@icon('weapon-flaregun-2')
def like_moths():
    k = Icon('weapon-flaregun-2')
    # They fly to the light
    k.part(star(10, [56, 40], 32, 0, 2, 0, 4), 'red', lo=6)
    k.on(star(10, [42, 30], 24, 0, 2, 0, 4), 'orange').on(ell(0, 4, 21), 'gold').on(ell(0, 4, 13), 'bone+')
    moth(k, -46, -36, 42, .92)
    moth(k, 50, -26, -52, .78)
    moth(k, 30, 50, -150, .84)
    return k


@icon('weapon-flaregun-2b')
def sparkler():
    k = Icon('weapon-flaregun-2b')
    head(k, -14, 34, -6, 1.02)
    # It sticks in the head and sprays
    with k.at(6, 6, 32):
        k.part(box(-4.5, -44, 9, 58, 2), 'steel', lo=3, line=3.2)
    k.part(star(12, [58, 42], 20, 0, 1.5, 30, -40), 'orange', line=3.2)
    k.on(star(12, [44, 30], 14, 15, 1, 30, -40), 'gold+').on(ell(30, -40, 12), 'bone+')
    return k


@icon('weapon-flaregun-3')
def illumination():
    k = Icon('weapon-flaregun-3')
    # A light on a parachute and the cone below it
    k.part(poly([(-10, -14, 2), (10, -14, 2), (56, 50, 6), (-56, 50, 6)]), 'gold+', lo=0)
    k.part(ell(0, 50, 56, 15), 'gold')
    k.on(ell(0, 50, 42, 10), 'gold+')
    head(k, 0, 40, -4, .62)
    k.line('M-38,-50L-3,-20M38,-50L3,-20M0,-50L0,-20', 'ink', 3.4)
    k.part('M-44,-48C-44,-94 44,-94 44,-48C36,-56 24,-56 15,-48C8,-56 -8,-56 -15,-48C-24,-56 -36,-56 -44,-48Z', 'red', lo=9)
    k.on('M-15,-48C-14,-70 -8,-80 0,-84C8,-80 14,-70 15,-48C8,-56 -8,-56 -15,-48Z', 'bone')
    k.part(star(8, 19, 10, 0, 2, 0, -16), 'gold')
    k.on(ell(0, -16, 8), 'bone+')
    return k


@icon('weapon-flaregun-3b')
def rapid_fire():
    k = Icon('weapon-flaregun-3b')
    # Three flares right behind one another
    for x, y, s, c in ((-2, -52, .62, 'blue'), (34, -34, .8, 'gold'), (62, 0, 1, 'red')):
        with k.at(x, y, -40, s):
            k.part(star(8, [30, 21], 13, 0, 2), c, lo=4)
            k.on(ell(0, 0, 9), 'bone+')
    with k.at(-20, 30, -40, .92):
        flaregun(k)
    return k


@icon('weapon-flaregun-4')
def fire_mission():
    k = Icon('weapon-flaregun-4')
    # The crosshair on the ground, shells above it
    with k.at(0, 40, 0, 1):
        k.part(ring(62, 28, 15, 10), 'red', lo=4)
        for x0, y0, w, h in ((-74, -6, 24, 12), (50, -6, 24, 12), (-6, 14, 12, 22)):
            k.part(box(x0, y0, w, h, 2), 'red', line=3)
    for x, y, s in ((-36, -20, .74), (38, -28, .74), (2, 6, 1.08)):
        with k.at(x, y, 14, s):
            k.part('M-10,-44C-16,-58 -8,-66 -6,-78C2,-70 12,-66 10,-44Z', 'orange', line=3).on('M-5,-44C-8,-54 -3,-58 -1,-64C4,-58 6,-54 5,-44Z', 'gold')
            k.part(poly([(-17, -46, 2), (17, -46, 2), (10, -26, 2), (-10, -26, 2)]), 'gun', line=3.2)
            k.part('M-14,-32L14,-32L14,4C14,18 6,28 0,36C-6,28 -14,18 -14,4Z', 'steel', lo=9, hi=4)
            k.on(box(-16, -20, 32, 9, 0), 'red')
    return k


# --- Sprayer --------------------------------------------------------------------------------------------
def sprayer(k, c='red', mark=True):
    k.part('M-34,-8L-14,-8C-12,6 4,8 6,24L8,58C8,64 4,68 -2,68L-46,68C-52,68 -56,64 -56,58L-54,24C-52,8 -36,6 -34,-8Z', c, lo=11)
    k.hi('M-44,24C-43,18 -38,15 -36,13L-33,17C-36,20 -38,22 -38,27L-39,44L-45,44Z')
    if mark:
        with k.at(-20, 47, 0, .52):
            k.on(FLAME, 'gold')
    k.part('M0,-26L14,-26C12,-14 18,-6 24,2C20,8 14,6 10,2C2,-6 0,-14 0,-26Z', 'gun', lo=4, line=3.2)
    k.part(box(-37, -18, 26, 15, 3), 'steel', lo=5)
    k.part(poly([(-54, -44, 9), (-34, -52, 8), (20, -52, 4), (20, -26, 4), (-8, -24, 5), (-10, -14, 3), (-38, -14, 3), (-42, -28, 5)]), 'steel', lo=8)
    k.hi('M-40,-45L6,-46L6,-40L-42,-38Z')
    k.part(box(16, -55, 14, 32, 4), 'gold', lo=5)


DROP = 'M0,-20C10,-6 15,0 15,9C15,18 8,24 0,24C-8,24 -15,18 -15,9C-15,0 -10,-6 0,-20Z'


@icon('weapon-sprayer-2')
def slow_burn():
    k = Icon('weapon-sprayer-2')
    # One of them as a candle: wax runs down, the flame has a long way to go
    flame(k, 2, -44, 0, 1.12)
    k.part(box(-3, -34, 7, 16, 2), 'ink', line=2)
    head(k, 0, 24, 0, 1.34)
    k.part('M-38,-14C-38,-24 38,-24 38,-14L38,4C38,14 27,14 27,4C27,-3 18,-3 18,4L18,8C18,16 8,16 8,8L8,2C8,-5 -3,-5 -3,2C-3,10 -14,10 -14,2C-14,-4 -23,-4 -23,4L-23,28C-23,38 -38,38 -38,28Z', 'bone', lo=6, hi=4)
    return k


@icon('weapon-sprayer-2b')
def caramel():
    k = Icon('weapon-sprayer-2b')
    # A boot that does not come off the ground
    k.part('M-66,52C-66,38 -40,34 -18,36C0,38 30,34 50,38C70,42 70,60 48,64C20,68 -30,68 -50,64C-60,62 -66,58 -66,52Z', 'gold', lo=8)
    for x0, x1, w in ((-22, -34, 6), (-2, -4, 5), (18, 20, 6), (36, 44, 5)):
        k.part(poly([(x0 - w - 3, 4, 1), (x0 + w + 3, 4, 1), (x1 * .55 + x0 * .45 + w * .5, 26, 3), (x1 + w + 5, 46, 1), (x1 - w - 5, 46, 1), (x1 * .55 + x0 * .45 - w * .5, 26, 3)]), 'gold', lo=3, line=3)
    with k.at(0, -22, -12, 1.02):
        k.part('M-22,-46L14,-46L13,-8C22,0 44,2 46,16L46,28L-24,28L-24,6C-20,-10 -21,-28 -22,-46Z', 'rust', lo=9, hi=4)
        k.part(box(-27, -52, 46, 14, 5), 'bone', lo=4)
    k.on(ell(-40, 50, 9, 3.4), 'gold+').on(ell(10, 53, 12, 3.4), 'gold+')
    return k


@icon('weapon-sprayer-3')
def pressure():
    k = Icon('weapon-sprayer-3')
    with k.at(rot=-5):
        k.part('M28,-52C58,-60 84,-58 110,-70C102,-58 106,-48 118,-42C100,-38 88,-24 28,-28Z', 'red')
        k.on('M28,-47C58,-52 80,-50 96,-58C92,-48 94,-44 100,-42C84,-38 70,-31 28,-33Z', 'orange')
        k.on('M28,-43C48,-46 62,-45 76,-47C70,-42 58,-37 28,-37Z', 'gold+')
        sprayer(k, 'steel', False)
        # Gauge, its needle in the red
        k.part(ell(-23, 38, 23), 'bone', lo=5)
        k.on('M-23,38L-10,14C4,18 6,40 0,48Z', 'red')
        k.line('M-23,38L-8,26', 'ink', 4.4).on(ell(-23, 38, 4.4), 'ink')
    return k


@icon('weapon-sprayer-3b')
def watering_can():
    k = Icon('weapon-sprayer-3b')
    # Three streams of fire out of the rose
    for x, y, a in ((46, -34, 62), (62, -2, 92), (54, 34, 124)):
        flame(k, x, y, a, .78)
    k.part(tube([(-22, 34, 20), (4, 14, 15), (24, -6, 12)]), 'green', lo=5)
    k.limb('M-34,-6C-34,-44 -76,-44 -72,-8C-70,8 -66,18 -60,24', 9, 'steel', line=3.4)
    k.part(poly([(-58, -8, 5), (-10, -8, 5), (-6, 54, 7), (-64, 54, 7)]), 'green', lo=11)
    k.hi('M-50,0L-24,0L-24,6L-50,6Z')
    with k.at(28, -10, 45):
        k.part(poly([(-9, 8, 3), (9, 8, 3), (22, -12, 3), (-22, -12, 3)]), 'steel', lo=4)
    return k


@icon('weapon-sprayer-4')
def hellhound():
    k = Icon('weapon-sprayer-4')
    # Three heads of fire
    for x, y, a, s in ((-34, 10, -26, .76), (34, 10, 26, .76), (0, 0, 0, 1.08)):
        with k.at(x, y, a, s):
            k.part('M0,46C-22,46 -36,30 -36,8C-36,-4 -34,-10 -36,-20L-44,-52C-30,-48 -22,-42 -16,-32C-10,-38 -8,-46 0,-58C8,-46 10,-38 16,-32C22,-42 30,-48 44,-52L36,-20C34,-10 36,-4 36,8C36,30 22,46 0,46Z', 'red', lo=9)
            k.on('M0,46C-14,46 -24,34 -26,14C-20,8 -14,-4 -10,-18C-6,-24 -3,-30 0,-38C3,-30 6,-24 10,-18C14,-4 20,8 26,14C24,34 14,46 0,46Z', 'orange')
            k.on('M-28,-8L-8,2C-8,10 -24,10 -28,-8Z', 'gold+').on('M28,-8L8,2C8,10 24,10 28,-8Z', 'gold+')
            k.part(poly([(-13, 16, 4), (13, 16, 4), (10, 34, 5), (-10, 34, 5)]), 'gun', line=3)
            k.on(poly([(-8, 30, 1), (-4, 42, 1), (0, 30, 1), (4, 42, 1), (8, 30, 1)]), 'bone+')
    return k


# --- Molotov --------------------------------------------------------------------------------------------
def bottle(k, c, label='red', tip=True):
    if tip:
        flame(k, 0, -50, -18, .96)
    k.part(poly([(-11, -52, 4), (11, -52, 4), (12, -28, 3), (32, -10, 4), (19, -2, 4), (6, -24, 3), (-12, -28, 3)]), 'bone', lo=5)
    k.part('M-10,-34L10,-34L11,-14C12,-4 29,0 29,16L29,58C29,64 25,67 20,67L-20,67C-25,67 -29,64 -29,58L-29,16C-29,0 -12,-4 -11,-14Z', c, lo=11)
    k.hi('M-21,18C-20,12 -16,10 -12,7L-9,12C-13,15 -14,16 -14,21L-14,28L-21,28Z')
    k.part(box(-14, -36, 28, 11, 4), c, lo=4)
    k.part(poly([(-31, 28, 2), (31, 28, 2), (31, 56, 2), (-31, 56, 2)]), 'bone', lo=6)
    k.on('M0,28C8,36 11,39 11,44C11,55 -11,55 -11,44C-11,39 -8,36 0,28Z', label)


@icon('weapon-molotov-2')
def house_blend():
    k = Icon('weapon-molotov-2')
    # Two pools that have run into one, flames all around
    for x, y, s in ((-46, 10, .62), (46, 10, .62), (-24, -2, .8), (24, -2, .8)):
        flame(k, x, y + 14, 0, s)
    k.part('M-68,40C-68,24 -46,16 -26,20C-12,23 12,23 26,20C46,16 68,24 68,40C68,58 42,64 24,59C10,55 -10,55 -24,59C-42,64 -68,58 -68,40Z', 'orange', lo=8)
    k.on('M-54,40C-54,30 -38,27 -24,30C-10,33 10,33 24,30C38,27 54,30 54,40C54,50 38,52 24,49C10,46 -10,46 -24,49C-38,52 -54,50 -54,40Z', 'gold')
    with k.at(0, -10, 14, .84):
        bottle(k, 'green')
    return k


@icon('weapon-molotov-2b')
def quarterback():
    k = Icon('weapon-molotov-2b')
    # A football with a burning rag
    with k.at(rot=48):
        for x, h in ((-20, 40), (0, 54), (20, 40)):
            k.part(poly([(x - 5, 44, 2), (x + 5, 44, 2), (x, 44 + h, 1)]), 'glass', line=3)
        flame(k, 0, -60, 0, .84)
        k.part(box(-10, -62, 20, 18, 3), 'bone', lo=4)
        k.part('M0,-52C28,-34 36,-14 36,4C36,22 28,42 0,58C-28,42 -36,22 -36,4C-36,-14 -28,-34 0,-52Z', 'rust', lo=11, hi=5)
        k.on(box(-3, -24, 6, 52, 2), 'bone+')
        for y in (-18, -5, 8, 21):
            k.on(box(-13, y, 26, 6, 2), 'bone+')
    return k


@icon('weapon-molotov-3')
def tar_pit():
    k = Icon('weapon-molotov-3')
    # One of them up to the neck in it, a hand still reaches out
    head(k, -8, -8, -8, 1.24)
    with k.at(50, 6, 14):
        k.part(box(-9, -30, 18, 56, 6), 'zombie', lo=5)
        for x, y in ((-12, -40), (-1, -46), (10, -41)):
            k.part(box(x - 5, y, 10, 22, 5), 'zombie', lo=3, line=3)
    k.part('M-70,40C-70,24 -52,24 -46,18C-40,12 -30,26 -20,24C-10,22 -4,30 6,26C18,20 26,28 34,22C42,16 50,20 56,24C66,28 72,34 70,44C68,60 40,66 0,66C-40,66 -70,60 -70,40Z', 'soot', lo=9, hi=5)
    k.on(ell(-36, 40, 13, 5), 'steel').on(ell(22, 48, 9, 3.6), 'steel')
    return k


@icon('weapon-molotov-3b')
def headache():
    k = Icon('weapon-molotov-3b')
    head(k, 0, 28, 0, 1.3, eyes='ink')
    # The bottle breaks right on top
    k.part(star(9, [52, 36], 24, 0, 2, 0, -26), 'gold', lo=4)
    with k.at(4, -30, 24, .82):
        k.part(poly([(-28, 14, 1), (-28, -14, 8), (-11, -34, 5), (-10, -62, 4), (10, -62, 4), (11, -34, 5), (28, -14, 8), (28, 14, 1), (17, 4, 1), (8, 20, 1), (-3, 5, 1), (-14, 20, 1)]), 'green', lo=8, hi=4)
        k.part(box(-14, -66, 28, 12, 4), 'bone', lo=3)
    for x, y, a in ((-52, -10, 20), (54, 0, -30), (44, -50, 60)):
        with k.at(x, y, a):
            k.part(poly([(-9, 7, 1), (0, -11, 1), (9, 8, 1)]), 'green', line=3)
    return k


@icon('weapon-molotov-4')
def last_orders():
    k = Icon('weapon-molotov-4')
    for x, c in ((-38, 'green'), (0, 'glass'), (38, 'green')):
        with k.at(x, -14, 0, .8):
            flame(k, 0, -46, -10, 1.0)
            k.part(poly([(-9, -52, 3), (9, -52, 3), (10, -28, 3), (-10, -28, 3)]), 'bone', lo=4)
            k.part('M-10,-34L10,-34L11,-14C12,-4 25,0 25,16L25,60L-25,60L-25,16C-25,0 -12,-4 -11,-14Z', c, lo=9)
            k.hi('M-17,18C-16,12 -13,10 -10,7L-7,12C-10,15 -11,16 -11,21L-11,28L-17,28Z')
    # The crate
    for y in (6, 38):
        k.part(box(-66, y, 132, 27, 4), 'wood', lo=8, hi=4)
    for x in (-66, 50):
        k.part(box(x, 2, 16, 67, 3), 'wood', lo=5)
        k.on(ell(x + 8, 19, 3.2), 'ink').on(ell(x + 8, 52, 3.2), 'ink')
    with k.at(0, 45, 0, .62):
        k.part(FLAME, 'red', line=5)
        with k.at(1, 6, 0, .55):
            k.on(FLAME, 'gold')
    return k


# --- Dragon ---------------------------------------------------------------------------------------------
@icon('weapon-dragon-2')
def big_mouth():
    k = Icon('weapon-dragon-2')
    # From the front, and almost nothing but mouth
    for d in (-1, 1):
        k.part(f'M{d * 34},-34C{d * 40},-56 {d * 54},-66 {d * 70},-68C{d * 66},-50 {d * 66},-34 {d * 56},-18Z', 'bone', lo=5)
    k.part('M-60,6C-66,-30 -38,-52 0,-52C38,-52 66,-30 60,6C66,40 38,62 0,62C-38,62 -66,40 -60,6Z', 'green', lo=11, hi=5)
    for d in (-1, 1):
        k.part(ell(d * 24, -37, 13, 12), 'gold', line=3.2).on(ell(d * 22, -36, 3.4, 8), 'ink')
    k.part('M-52,6C-50,-16 -24,-20 0,-20C24,-20 50,-16 52,6C54,36 30,52 0,52C-30,52 -54,36 -52,6Z', 'soot')
    for x in (-19, 19):
        k.part(ell(x, 21, 19), 'orange', line=3).on(ell(x, 21, 12), 'gold').on(ell(x, 21, 6), 'gold+')
    for x in (-34, -12, 12, 34):
        k.part(poly([(x - 9, -19 + abs(x) * .16, 1), (x + 9, -19 + abs(x) * .16, 1), (x, 4, 1)]), 'bone', line=2.8)
    return k


@icon('weapon-dragon-2b')
def heartburn():
    k = Icon('weapon-dragon-2b')
    for x, y, a, s in ((-34, -32, -14, .82), (34, -32, 14, .82), (0, -36, 0, 1)):
        flame(k, x, y, a, s)
    with k.at(0, 14, 0, 1.12):
        k.part(HEART, 'red', lo=11, hi=5)
        # It burns inside
        with k.at(0, 6, 0, .74):
            k.on(FLAME, 'orange')
            with k.at(1, 5, 0, .58):
                k.on(FLAME, 'gold+')
    return k


@icon('weapon-dragon-3')
def hoard():
    k = Icon('weapon-dragon-3')
    # Gold and in it a ball of fire
    flame(k, 0, 4, 6, 1.35)
    k.part('M-66,58C-60,30 -40,12 -18,14C-6,4 14,6 22,16C44,14 60,34 66,58Z', 'gold', lo=11)
    for x, y in ((-44, 34), (-18, 24), (12, 22), (38, 32), (-30, 48), (0, 42), (28, 50), (-54, 52), (54, 50)):
        k.part(ell(x, y, 12, 8), 'gold', line=2.8).on(ell(x - 1, y - 1.5, 7, 3.6), 'gold+')
    for x, y, c in ((-24, 36, 'red'), (22, 36, 'blue')):
        k.part(poly([(x - 10, y, 1), (x - 5, y - 8, 1), (x + 5, y - 8, 1), (x + 10, y, 1), (x, y + 12, 1)]), c, line=2.8, lo=3)
    # The claw on top
    k.part(tube([(-70, -26, 24), (-46, -14, 24), (-30, 6, 20)]), 'zombie', lo=7, hi=3)
    for x, y, a in ((-40, 14, 24), (-27, 16, 4), (-15, 10, -20)):
        with k.at(x, y, a):
            k.part(poly([(-6, -8, 2), (6, -8, 2), (1, 16, 1)]), 'bone', line=2.8)
    return k


@icon('weapon-dragon-3b')
def cold_feet():
    k = Icon('weapon-dragon-3b')
    # Two feet, blue with cold
    for x, y, a, d in ((-34, 12, -16, -1), (34, -4, 16, 1)):
        with k.at(x, y, a, 1.02 * d, 1.02):
            k.part('M-20,-24C-24,-40 18,-44 22,-22C24,-6 14,4 15,20C16,36 12,52 -2,52C-16,52 -18,38 -16,22C-14,8 -17,-8 -20,-24Z', 'blue', lo=8, hi=4)
            for tx, ty, r in ((-17, -42, 9.6), (-2, -50, 7.4), (10, -48, 6.4), (20, -42, 5.6), (27, -33, 5)):
                k.part(ell(tx, ty, r), 'blue', lo=2, line=3)
            k.on(ell(1, -20, 13, 9), 'glass').on(ell(-1, 34, 9, 10), 'glass')
    return k


@icon('weapon-dragon-4')
def ancient_one():
    k = Icon('weapon-dragon-4')
    # A long body of fire in a double bend
    body = [(-58, 50, 5), (-34, 56, 15), (-8, 42, 23), (-14, 16, 27), (-38, -2, 28), (-32, -32, 28), (0, -40, 28), (26, -26, 28)]
    k.part(tube(body), 'red', lo=9)
    k.on(tube([(x, y, w * .5) for x, y, w in body]), 'orange').on(tube([(x, y, w * .2) for x, y, w in body]), 'gold')
    for x, y, a in ((-60, -16, -80), (-44, -52, -36), (-8, -62, 0), (14, 32, 86), (0, 62, 140)):
        with k.at(x, y, a, .36):
            k.part(FLAME, 'orange', line=7)
    # Head
    with k.at(38, -18, 26, .92):
        for d in (-1, 1):
            k.part(f'M-12,{d * 14}C-30,{d * 22} -44,{d * 34} -62,{d * 32}C-48,{d * 18} -38,{d * 6} -20,{d * 4}Z', 'bone', lo=4)
        k.part(poly([(24, 2, 1), (52, 4, 3), (40, 34, 5), (6, 32, 6), (-6, 16, 4)]), 'gold', lo=6)
        k.part(poly([(-24, -18, 8), (0, -28, 8), (26, -18, 6), (56, -16, 7), (60, 2, 5), (34, 8, 3), (14, 10, 4), (-6, 22, 8), (-24, 14, 8)]), 'gold', lo=8, hi=4)
        k.part(poly([(48, 0, 1), (58, -1, 1), (53, 15, 1)]), 'bone', line=2.6).part(poly([(30, 5, 1), (40, 4, 1), (35, 17, 1)]), 'bone', line=2.6)
        k.on(poly([(-2, -14, 1), (20, -7, 2), (8, 1, 4), (0, -2, 4)]), 'ink').on(ell(9, -6, 3.6), 'red+')
    return k


# --- Firedash -------------------------------------------------------------------------------------------
BOOT = 'M-22,-46L14,-46L13,-8C22,0 44,2 46,16L46,28L-24,28L-24,6C-20,-10 -21,-28 -22,-46Z'


def boot(k, c='rust'):
    k.part(BOOT, c, lo=9, hi=4)
    k.part(box(-28, 24, 78, 13, 4), 'gun', lo=4)
    k.part(box(-27, -54, 46, 14, 5), 'bone', lo=4)


@icon('ability-firedash-2')
def rocket_boots():
    k = Icon('ability-firedash-2')
    with k.at(rot=-16):
        for x, s in ((-12, .8), (26, .72)):
            flame(k, x, 50, 180, s + .16)
        k.part(box(-24, 34, 24, 15, 3), 'steel', lo=4).part(box(14, 34, 22, 15, 3), 'steel', lo=4)
        boot(k)
        # Wing-like fin with a small tank
        k.part(poly([(-20, -26, 4), (-54, -40, 4), (-48, -14, 4), (-20, 0, 4)]), 'red', lo=6)
        k.line('M-6,-24L10,-26M-5,-12L10,-14', 'gold', 4)
    return k


@icon('ability-firedash-3')
def burning_circle():
    k = Icon('ability-firedash-3')
    # A closed circle of fire, two of them inside
    spots = [spot(1, a) for a in range(-90, 270, 36)]
    with k.at(0, 14):
        k.part(ell(0, 0, 58, 40), 'red', lo=0).on(ell(0, 0, 44, 28), 'soot')
        back = sorted(((x * 52, y * 34) for x, y in spots), key=lambda p: p[1])
        for x, y in back[:5]:
            flame(k, x, y + 4, 0, .62, False)
        head(k, -14, -6, -8, .5)
        head(k, 16, 4, 8, .5)
        for x, y in back[5:]:
            flame(k, x, y + 6, 0, .68, False)
    return k


@icon('ability-firedash-4')
def smoke_screen():
    k = Icon('ability-firedash-4')
    # Billows behind a burning foot
    flame(k, 40, 34, 14, .82)
    for x, y, r, c in ((-36, -28, 26, 'soot'), (8, -38, 25, 'soot'), (-54, 8, 23, 'soot'), (-24, 2, 31, 'pale-'), (20, -4, 25, 'pale-'), (-40, 34, 22, 'pale-'), (-4, 34, 27, 'pale-')):
        k.part(ell(x, y, r), c, line=3.4)
        k.on(ell(x - r * .22, y - r * .26, r * .56, r * .48), 'pale' if c != 'soot' else 'soot+')
    # A drop of acid goes out in it
    with k.at(-22, 0, 24, .92):
        k.part(DROP, 'green', lo=5, hi=3)
    k.line('M-40,-20L-2,24', 'red', 7)
    return k


@icon('ability-firedash-5')
def comet():
    k = Icon('ability-firedash-5')
    # The bent trail bursts from start to end
    k.part('M-62,58C-64,8 -34,-34 22,-52L46,-8C8,0 -22,20 -40,60C-46,52 -54,52 -62,58Z', 'red', lo=8)
    k.on('M-54,44C-50,8 -24,-22 24,-40L38,-16C2,-8 -26,12 -42,42Z', 'orange')
    k.on('M-44,24C-34,0 -12,-18 24,-30L32,-20C4,-12 -20,4 -34,24Z', 'gold')
    for x, y, r in ((-50, 48, 26), (-34, 6, 21), (-2, -22, 17)):
        k.part(star(8, [r, r * .78], r * .52, x, 1.5, x, y), 'gold', line=3.2)
        k.on(ell(x, y, r * .4), 'gold+')
    k.part(ell(38, -32, 29), 'orange', lo=8)
    k.on(ell(36, -34, 20), 'gold').on(ell(34, -36, 11), 'bone+')
    return k


# --- Inferno --------------------------------------------------------------------------------------------
@icon('ability-inferno-2')
def kindling():
    k = Icon('ability-inferno-2')
    flame(k, 2, 20, 4, 1.7)
    for a, x, y in ((-24, -4, 40), (24, 4, 40), (0, 0, 52)):
        with k.at(x, y, a):
            k.part(box(-56, -10, 112, 20, 7), 'wood', lo=7, hi=3)
            k.part(ell(-52, 0, 7, 10), 'wood+', line=3).on(ell(-52, 0, 3, 5), 'wood-')
    # Small ones that already burn feed it
    for x, s in ((-54, -1), (54, 1)):
        flame(k, x, -8, s * 10, .6)
    return k


@icon('ability-inferno-3')
def firestorm():
    k = Icon('ability-inferno-3')
    # A whirl that runs inwards
    arm = 'M6,-8C-6,-34 8,-62 42,-64C34,-58 34,-52 40,-46C22,-46 16,-30 24,-8Z'
    for i in range(5):
        with k.at(0, 0, i * 72):
            k.part(arm, 'red', lo=5)
            k.on('M8,-10C0,-32 12,-50 30,-56C26,-50 26,-46 28,-42C14,-38 12,-26 18,-10Z', 'orange')
    k.part(ell(0, 0, 25), 'orange', lo=6)
    k.on(ell(0, 0, 18), 'gold').on(ell(0, 0, 10), 'gold+')
    return k


@icon('ability-inferno-4')
def ash():
    k = Icon('ability-inferno-4')
    # One of them as a statue that crumbles, glowing in the cracks
    for x, s in ((-46, .8), (46, .8)):
        flame(k, x, 46, 0, s)
    k.part(tube([(-22, 4, 20), (-46, -6, 17), (-64, -22, 15)]), 'pale-', lo=6)
    k.part(tube([(22, 4, 20), (44, 4, 17), (56, -14, 15)]), 'pale-', lo=6)
    k.part(poly([(-28, -8, 10), (28, -8, 10), (24, 56, 6), (-24, 56, 6)]), 'pale-', lo=10, hi=4)
    k.line('M-12,6L2,18L-6,30L8,44', 'orange', 4.6)
    k.part('M-70,64C-60,48 -30,46 0,48C30,46 60,48 70,64Z', 'pale-', lo=5, hi=4)
    head(k, 0, -34, -5, 1.12, 'pale-', 'ink')
    with k.at(0, -34, -5, 1.12):
        k.line('M10,-26L4,-16L12,-10', 'orange', 4)
    for x, y, r in ((40, -52, 6), (54, -40, 4), (36, -34, 4)):
        k.part(box(x - r, y - r, 2 * r, 2 * r, 1), 'pale-', line=2.6)
    return k


@icon('ability-inferno-5')
def sunrise():
    k = Icon('ability-inferno-5')
    # The sun over the edge of the world, one ray much longer
    for i in range(9):
        a, long = 180 + i * 22.5, i % 2 == 0
        x, y = spot(1, a)
        with k.at(0, 26, a + 90):
            k.part(poly([(-9, -44, 1), (0, -86 if long else -68, 1), (9, -44, 1)]), 'gold' if long else 'orange', line=3)
    k.part(ell(0, 26, 41), 'orange', lo=0)
    k.on(ell(0, 26, 33), 'gold').on(ell(-3, 22, 22), 'gold+').on(ell(-5, 19, 11), 'bone+')
    k.part('M-66,44C-40,30 40,30 66,44L62,60C40,68 -40,68 -62,60Z', 'soot', lo=8, hi=4)
    for x, s in ((-44, .46), (0, .56), (44, .46)):
        flame(k, x, 56, 0, s)
    return k
