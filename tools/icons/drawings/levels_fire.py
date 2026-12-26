"""Levels of the fire: Flamer, Torch, Flare Gun, Sprayer, Molotov, Dragon, Firedash, Inferno"""
import math

from kit import FLAME, Icon, blob, box, ell, flame, icon, poly, star, sweep, tube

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


@icon('weapon-flaregun-2')
def signal():
    k = Icon('weapon-flaregun-2')
    # High up in the air, with circles around it
    for a0, a1 in ((-60, 30), (240, 150)):
        k.part(sweep(30, -34, 45, a0, a1, 7, 11), 'gold', line=3)
    k.part(star(8, [34, 26], 18, 0, 2, 30, -34), 'red')
    k.on(ell(30, -34, 16), 'pink+').on(ell(30, -34, 10), 'bone+')
    with k.at(-18, 28, -52, .9):
        flaregun(k)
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
def sticky_mix():
    k = Icon('weapon-sprayer-2')
    head(k, 60, 22, 8, .84)
    # Fuel runs over the head
    with k.at(60, 22, 8, .84):
        k.part('M-30,-30L30,-30L30,-4C30,8 20,8 19,-6C17,-12 10,-12 9,-6C8,2 0,2 -1,-8C-3,-14 -10,-14 -12,-4C-14,14 -28,14 -30,-6Z', 'violet', lo=6, hi=4)
    for x, y, a, s in ((50, -44, -62, .8), (78, -28, -40, .62)):
        with k.at(x, y, a, s):
            k.part(DROP, 'violet', lo=5, hi=3)
    with k.at(-14, 0, -5):
        sprayer(k)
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


@icon('weapon-molotov-3')
def cocktail_hour():
    k = Icon('weapon-molotov-3')
    with k.at(-36, 2, -18, .86):
        bottle(k, 'soot', 'ink')
    with k.at(36, 2, 18, .86):
        bottle(k, 'glass', 'blue')
    with k.at(0, 6, 0, 1.02):
        bottle(k, 'green')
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
def young_dragon():
    k = Icon('weapon-dragon-2')
    # Two balls of fire that circle around each other
    for a in (0, 180):
        with k.at(0, 0, a):
            k.part('M-34,-34C-64,-10 -56,44 -8,58C-22,38 -26,20 -14,0Z', 'red', lo=6)
            k.on('M-30,-22C-50,2 -44,30 -24,44C-32,24 -28,8 -16,-4Z', 'orange')
        x, y = (-24, -26) if a == 0 else (24, 26)
        k.part(ell(x, y, 27), 'orange', lo=7)
        k.on(ell(x - 2, y - 2, 18), 'gold').on(ell(x - 4, y - 4, 10), 'gold+')
        k.on(poly([(x - 14, y - 6, 1), (x - 2, y, 1), (x - 12, y + 3, 2)]), 'ink').on(poly([(x + 14, y - 6, 1), (x + 2, y, 1), (x + 12, y + 3, 2)]), 'ink')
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
