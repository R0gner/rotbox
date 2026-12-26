"""Levels of the necromancer: Bone Wand, Skull Staff, Soul Storm, Raise Dead"""
from kit import SOULFIRE, Icon, box, ell, flame, icon, poly, star, sweep, tube

BONE = 'M-8,-2C-7,8 -7,30 -8,40C-18,38 -22,50 -14,55C-14,64 -3,66 0,59C3,66 14,64 14,55C22,50 18,38 8,40C7,30 7,8 8,-2Z'


def head(k, x, y, rot=0, s=1., eyes='soul', bone='bone'):
    """A skull from the front, 80 high"""
    with k.at(x, y, rot, s):
        k.part(poly([(-20, 16, 4), (20, 16, 4), (18, 40, 6), (-18, 40, 6)]), bone, lo=6)
        k.line('M-7,25L-7,38M7,25L7,38', 'ink', 3)
        k.part('M0,-42C28,-42 38,-25 37,-4C36,12 29,21 20,23L-20,23C-29,21 -36,12 -37,-4C-38,-25 -28,-42 0,-42Z', bone, lo=8, hi=4)
        for s_ in (-1, 1):
            k.on(ell(s_ * 16, -2, 11, 12), 'ink').on(ell(s_ * 16, -1, 6), eyes)
        k.on('M0,8L5,17L-5,17Z', 'ink')


def side(k, x, y, rot=0, s=1., eye='soul', open_=22):
    """A skull from the side that looks to the right, its jaw wide open"""
    with k.at(x, y, rot, s):
        with k.at(-8, 16, open_):
            k.part(poly([(-8, -4, 5), (4, 4, 3), (42, 4, 5), (40, 20, 6), (0, 20, 8), (-12, 8, 5)]), 'bone', lo=6)
            for x_ in (14, 24, 34):
                k.on(poly([(x_ - 4, 4, 0), (x_ + 4, 4, 0), (x_, 12, 0)]), 'ink')
        k.part('M-6,-42C22,-44 38,-28 38,-10L42,2L36,8L36,18L4,18C-4,22 -18,20 -28,10C-46,-10 -34,-40 -6,-42Z', 'bone', lo=8, hi=4)
        k.on(ell(16, -8, 11, 12), 'ink').on(ell(18, -7, 6), eye)
        k.on('M34,-2L38,6L31,6Z', 'ink')
        k.line('M10,18L10,10M19,18L19,10M28,18L28,10', 'ink', 3)


def spirit(k, x, y, rot, s=1., ramp='soul'):
    """A soul with a tail, its head to the right"""
    with k.at(x, y, rot, s):
        k.part('M18,-13C32,-11 34,11 18,14C2,18 -14,8 -40,14C-26,4 -30,0 -44,-6C-20,-4 -6,-16 18,-13Z', ramp, lo=5, hi=3)
        k.on(ell(17, -4, 3.4, 4.4), 'ink').on(ell(17, 6, 3.4, 4.4), 'ink')


# --- Bone Wand -----------------------------------------------------------------------------------------
@icon('weapon-wand-2')
def whisper():
    k = Icon('weapon-wand-2')
    with k.at(rot=45):
        # Two bony hands listen for the dead
        for s in (-1, 1):
            with k.at(sx=s, sy=1):
                k.part('M4,-2C24,-2 40,-16 38,-40C37,-52 28,-60 20,-56C30,-46 26,-24 6,-18Z', 'bone', lo=5)
        flame(k, 0, -20, 0, .74, c=SOULFIRE)
        k.part(BONE, 'bone', lo=6)
        for y in (6, 24):
            k.part(poly([(-11, y, 3), (11, y - 4, 3), (11, y + 8, 3), (-11, y + 12, 3)]), 'soul', lo=4, line=3)
    return k


@icon('weapon-wand-3')
def hex_():
    k = Icon('weapon-wand-3')
    with k.at(rot=45):
        # A violet eye in three claws of black bone
        for s in (-1, 1):
            with k.at(sx=s, sy=1):
                k.part('M2,0C26,0 42,-18 36,-44C34,-56 26,-66 14,-72C22,-56 24,-34 4,-20Z', 'soot', lo=5, hi=3)
        k.part(ell(0, -36, 25), 'violet', lo=7, hi=4)
        k.on('M-24,-36C-12,-52 12,-52 24,-36C12,-20 -12,-20 -24,-36Z', 'bone+')
        k.on(ell(0, -36, 11), 'violet-').on(ell(0, -36, 4, 10), 'ink')
        k.part(BONE, 'soot', lo=5, hi=3)
        k.part(poly([(-11, 8, 3), (11, 8, 3), (11, 26, 3), (-11, 26, 3)]), 'violet', lo=5, line=3)
    return k


@icon('weapon-wand-4')
def conductor():
    k = Icon('weapon-wand-4')
    # The baton, and a note whose head is a skull
    with k.at(48, 72, 45):
        k.part(poly([(-5, 6, 3), (-3, -74, 3), (3, -74, 3), (5, 6, 3)]), 'bone', lo=3)
        k.part('M-9,4L9,4C10,18 17,24 14,38C11,50 -11,50 -14,38C-17,24 -10,18 -9,4Z', 'night', lo=6, hi=4)
        k.part(box(-11, 0, 22, 10, 3), 'gold', lo=3, line=3)
    k.limb('M32,34L32,-12', 7, 'night', line=3)
    k.limb('M94,60L94,4', 7, 'night', line=3)
    k.part(poly([(28, -20, 3), (98, -2, 3), (98, 14, 3), (28, -4, 3)]), 'night', lo=4, hi=4)
    head(k, 20, 34, -8, .5, 'night')
    head(k, 82, 62, -8, .5, 'night')
    return k


# --- Skull Staff ---------------------------------------------------------------------------------------
def staff(k, ramp='wood', ring='gold', length=66):
    k.part(poly([(-8, -14, 3), (8, -14, 3), (7, length, 5), (-7, length, 5)]), ramp, lo=6, hi=3)
    k.part(poly([(-15, -2, 4), (15, -2, 4), (11, 13, 4), (-11, 13, 4)]), ring, lo=5)


@icon('weapon-skullstaff-2')
def chatterer():
    k = Icon('weapon-skullstaff-2')
    with k.at(rot=38):
        staff(k)
    side(k, 24, -32, -14, 1.2, open_=34)
    return k


@icon('weapon-skullstaff-3')
def company():
    k = Icon('weapon-skullstaff-3')
    with k.at(rot=30):
        staff(k, 'soot', 'soul')
        k.limb('M-34,-26C-28,-8 28,-8 34,-26', 9, 'soot', line=3)
        head(k, -38, -34, -20, .6)
        head(k, 38, -34, 20, .6)
        head(k, 0, -48, 0, .92)
    return k


@icon('weapon-skullstaff-4')
def lich():
    k = Icon('weapon-skullstaff-4')
    with k.at(rot=30):
        staff(k, 'violet', 'gold', 74)
    with k.at(26, -34, 8, 1.1):
        for s in (-1, 1):
            with k.at(sx=s, sy=1):
                k.part('M20,-26C40,-26 46,-44 34,-66C62,-52 66,-12 28,2Z', 'violet', lo=5, hi=3)
        k.part(poly([(-28, -26, 3), (-34, -62, 2), (-15, -46, 2), (0, -72, 2), (15, -46, 2), (34, -62, 2), (28, -26, 3)]), 'gold', lo=6, hi=4)
        head(k, 0, 0, 0, 1, 'violet+')
        k.on(ell(0, -30, 5), 'violet')
    return k


# --- Soul Storm ----------------------------------------------------------------------------------------
def fork(k, wood='gun', horn='bone', big=0):
    k.part('M-9,20L9,20L8,84L-8,84Z', wood, lo=6, hi=3)
    for s in (-1, 1):
        with k.at(sx=s, sy=1):
            if big:
                k.part('M2,58C-26,58 -50,40 -50,10C-36,24 -24,38 2,40Z', horn, lo=4)
            k.part('M0,40C-24,40 -40,20 -34,-14C-23,2 -20,20 0,22Z', horn, lo=4)


@icon('weapon-soulstorm-2')
def undertow():
    k = Icon('weapon-soulstorm-2')
    with k.at(rot=45):
        fork(k)
        k.part(ell(0, 0, 20), 'soul', lo=6, hi=4).on(ell(-3, -3, 8), 'bone+')
    # They come back to it, one behind the other
    k.part(sweep(0, 0, 47, 165, 290, 3, 17), 'soul-', line=3)
    k.part(sweep(0, 0, 47, -10, 60, 3, 15), 'soul-', line=3)
    spirit(k, 24, -44, 28, .86)
    spirit(k, 12, 50, 170, .7)
    return k


@icon('weapon-soulstorm-3')
def lament():
    k = Icon('weapon-soulstorm-3')
    with k.at(rot=45):
        fork(k, 'soot')
    # The orb is a face, and it screams
    k.part(ell(0, -4, 32, 37), 'soul', lo=8, hi=5)
    for s in (-1, 1):
        k.on(poly([(s * 4, -13, 3), (s * 21, -23, 4), (s * 20, -7, 5), (s * 9, -5, 4)]), 'ink')
    k.on(ell(0, 14, 9.5, 14), 'ink').on(ell(0, 22, 5, 5), 'soul-')
    for s in (-1, 1):
        for r, w in ((44, 7), (57, 6)):
            k.part(sweep(0, -4, r, 90 - s * 90 - 26, 90 - s * 90 + 26, w, w), 'bone', line=3)
    return k


@icon('weapon-soulstorm-4')
def storm_eye():
    k = Icon('weapon-soulstorm-4')
    # A whirl with an eye in it
    for a in range(0, 360, 60):
        k.part(sweep(0, 0, 45, a, a + 74, 24, 3), 'soul' if a % 120 else 'soul-', lo=3, line=3)
    k.part(ell(0, 0, 37), 'gun', lo=5)
    k.part('M-36,2C-18,-28 18,-28 36,2C18,28 -18,28 -36,2Z', 'gold', lo=6, hi=4)
    k.on(ell(0, 0, 16), 'green').on(ell(0, 0, 5.5, 15), 'ink').on(ell(-6, -7, 3.6), 'bone+')
    return k


# --- Raise Dead ----------------------------------------------------------------------------------------
def earth(k, y=108):
    with k.at(0, y - 108):
        k.part('M0,122C0,108 12,106 18,100C26,94 36,102 46,100C56,96 66,96 74,101C86,96 94,96 104,101C114,100 126,110 126,122C100,128 26,128 0,122Z', 'hair', lo=6, hi=4)


@icon('ability-raise-2')
def pallbearers():
    k = Icon('ability-raise-2')
    # Two of them carry a coffin on their shoulders
    for x in (28, 98):
        k.limb(f'M{x - 8},96L{x - 12},122M{x + 8},96L{x + 12},122', 10, 'bone', line=3)
        k.part(poly([(x - 18, 62, 6), (x + 18, 62, 6), (x + 15, 102, 5), (x - 15, 102, 5)]), 'soot', lo=6, hi=3)
        head(k, x, 52, 0, .6)
    k.part(poly([(-8, 12, 4), (18, -4, 4), (124, 2, 4), (138, 12, 4), (124, 24, 4), (18, 30, 4)]), 'wood', lo=7, hi=5)
    k.part(poly([(44, 9, 1), (54, 9, 1), (54, 2, 1), (62, 2, 1), (62, 9, 1), (88, 9, 1), (88, 17, 1), (62, 17, 1), (62, 24, 1), (54, 24, 1), (54, 17, 1), (44, 17, 1)]), 'gold', line=3)
    return k


@icon('ability-raise-3')
def habits():
    k = Icon('ability-raise-3')
    # A runner that still runs, and leaps
    for x, y, w in ((-22, 22, 46), (-34, 44, 36), (-10, 112, 40)):
        with k.at(x, y, 18):
            k.part(poly([(0, 0, 1), (w, -5, 3), (w, 5, 3)]), 'soul', line=3)
    with k.at(66, 58, 18):
        k.limb('M-14,26L-40,30L-56,48', 11, 'bone', line=3)
        k.limb('M-10,28L16,42L8,62', 11, 'bone', line=3)
        k.limb('M6,-6L34,8L54,-2', 10, 'bone', line=3)
        k.limb('M2,-4L30,-18L52,-28', 10, 'bone', line=3)
        k.part(tube([(-14, 30, 17), (-2, 10, 22), (12, -10, 26)]), 'soot', lo=5)
        k.line('M-10,8L8,18M-3,-2L16,9', 'bone', 5, clip=True)
    side(k, 92, 26, 4, .82, 'gold')
    return k


@icon('ability-raise-4')
def again():
    k = Icon('ability-raise-4')
    # Down, and up again: an arrow of soul fire around a skull with a crack
    k.part(sweep(64, 58, 50, 150, 380, 6, 17), 'soul', lo=4, hi=3)
    with k.at(112, 72, 104):
        k.part(poly([(-8, -21, 3), (27, 0, 3), (-8, 21, 3)]), 'soul', lo=4)
    head(k, 62, 58, -8, .92)
    with k.at(62, 58, -8, .92):
        k.line('M4,-42L-3,-30L6,-22L1,-13', 'ink', 3)
    earth(k)
    return k


@icon('ability-raise-5')
def king():
    k = Icon('ability-raise-5')
    # Many necks out of one grave, the middle one wears the crown
    necks = ((12, 62, -10), (116, 62, 10), (30, 20, -26), (98, 20, 26))
    for x, y, dx in necks[2:] + necks[:2]:
        k.limb(f'M{64 + dx * .8},114Q{(64 + x) / 2 + dx * 1.3},90 {x},{y + 6}', 10, 'bone', line=3)
    for x, y, _ in necks:
        with k.at(x, y, -14 if x < 64 else 14):
            k.part(poly([(-19, -20, 9), (19, -20, 9), (19, 9, 6), (10, 20, 3), (-10, 20, 3), (-19, 9, 6)]), 'bone')
            for s in (-1, 1):
                k.on(ell(s * 8, -2, 6), 'ink').on(ell(s * 8, -1, 3), 'gold')
    k.part(tube([(64, 116, 22), (62, 84, 18), (64, 56, 15)]), 'bone', lo=5)
    k.part(poly([(42, 14, 2), (37, -14, 2), (52, -2, 2), (64, -22, 2), (76, -2, 2), (91, -14, 2), (86, 14, 2)]), 'gold', lo=5, hi=4)
    head(k, 64, 38, 0, .8, 'gold')
    earth(k)
    return k
