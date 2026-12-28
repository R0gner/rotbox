"""Levels of the necromancer and the vampire: Bone Wand, Skull Staff, Soul Storm, Raise Dead, Claws, Scythe, Wraith Walk, Bat Form, Blood Nova"""
import math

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
def far_bolt():
    k = Icon('weapon-wand-2')
    with k.at(rot=45):
        # The bolt grows on its way
        flame(k, 0, -50, 0, .86, c=SOULFIRE)
        k.part(ell(0, -14, 10), 'soul', line=3.4)
        k.part(ell(0, 9, 6), 'soul', line=3)
        with k.at(0, 34, 0, .8):
            k.part(BONE, 'bone', lo=6)
            k.part(poly([(-11, 14, 3), (11, 10, 3), (11, 22, 3), (-11, 26, 3)]), 'soul', lo=4, line=3)
    return k


@icon('weapon-wand-3')
def growing_curse():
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


@icon('weapon-wand-2b')
def fear_bolt():
    k = Icon('weapon-wand-2b')
    with k.at(rot=45):
        k.part(BONE, 'bone', lo=6)
        k.part(poly([(-11, 12, 3), (11, 8, 3), (11, 20, 3), (-11, 24, 3)]), 'blue', lo=4, line=3)
    # A pale face with its hands at its cheeks
    with k.at(24, -26, 10):
        k.part('M0,-42C24,-42 36,-24 32,0C29,22 16,38 0,38C-16,38 -29,22 -32,0C-36,-24 -24,-42 0,-42Z', 'pale', lo=8, hi=4)
        for s in (-1, 1):
            k.on(ell(s * 13, -10, 8, 10), 'ink').on(ell(s * 13, -8, 3), 'glass+')
            k.limb(f'M{s * 38},34L{s * 29},6', 13, 'pale', line=3.2)
        k.part(ell(0, 19, 9, 13), 'night-', line=3)
    return k


@icon('weapon-wand-3b')
def split_bolt():
    k = Icon('weapon-wand-3b')
    with k.at(rot=45):
        # The tongue of a snake out of the mouth of the bone
        k.part('M-7,-22C-10,-40 6,-44 0,-58C-6,-72 -24,-68 -28,-86C-14,-82 2,-82 4,-68C10,-82 26,-80 38,-84C32,-66 12,-70 12,-54C12,-42 6,-38 7,-22Z', 'red', lo=5, hi=3)
        # A head with two eyes
        k.part('M-10,8C-28,0 -30,-22 -18,-32C-10,-38 10,-38 18,-32C30,-22 28,0 10,8Z', 'green', lo=7, hi=4)
        for s in (-1, 1):
            k.part(ell(s * 13, -14, 6.5, 7.5), 'gold+', line=3).on(ell(s * 13, -14, 2, 6), 'ink')
        k.part(BONE, 'bone', lo=6)
        k.part(poly([(-12, 4, 3), (12, 4, 3), (12, 16, 3), (-12, 16, 3)]), 'green', lo=4, line=3)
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


@icon('weapon-skullstaff-2b')
def bloodhound():
    k = Icon('weapon-skullstaff-2b')
    # Scent streaks behind a fierce forward-lunging hunting skull
    for y, x0, x1 in ((-44, -62, 6), (-18, -64, 14), (10, -56, 8)):
        k.limb(f'M{x0},{y}L{x1},{y - 10}', 8, 'gold', line=3)
    with k.at(rot=42):
        staff(k, 'wood', 'gold', 62)
    side(k, 26, -26, -6, 1.08, eye='gold', open_=18)
    k.part(poly([(6, 22, 3), (38, 14, 3), (42, 26, 3), (10, 34, 3)]), 'red', lo=4, line=3)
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


@icon('weapon-skullstaff-3b')
def grasping_hands():
    k = Icon('weapon-skullstaff-3b')
    # Dark cold grave ring with three bony hands reaching upward
    k.part(ell(0, 38, 58, 22), 'night-', lo=5, line=3.4)
    k.on(ell(0, 36, 42, 13), 'glass-')
    for cx, cy, sc, rot in ((-34, 6, .58, -14), (36, 10, .56, 16), (0, -8, .72, 0)):
        with k.at(cx, cy, rot, sc):
            for fx, fy in ((-26, -42), (-9, -54), (9, -54), (26, -40)):
                k.limb(f'M{fx * 0.45},12L{fx},{fy}', 11, 'bone', line=3)
            k.part(poly([(-20, 4, 6), (20, 4, 6), (16, 46, 6), (-16, 46, 6)]), 'bone', lo=6, hi=3)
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


@icon('weapon-soulstorm-2b')
def will_o_wisp():
    k = Icon('weapon-soulstorm-2b')
    # Focused jet of wisps shooting straight out to the top-right
    with k.at(-18, 22, 45, .82):
        fork(k, 'gun', 'glass')
    for x, y, sc in ((-6, 6, .65), (18, -18, .8), (40, -40, .95)):
        spirit(k, x, y, -45, sc, 'glass')
    k.limb('M-22,22L38,-38', 9, 'soul', line=3)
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


@icon('weapon-soulstorm-3b')
def soul_eater():
    k = Icon('weapon-soulstorm-3b')
    # One massive devoured soul orb pulling four trails into its glowing core
    for a in (30, 120, 210, 300):
        k.part(sweep(0, 0, 48, a, a + 62, 16, 4), 'violet', lo=3, line=3)
    k.part(ell(0, 0, 38), 'violet', lo=9, hi=5)
    k.on(ell(0, 0, 24), 'soul').on(ell(-6, -6, 9), 'bone+')
    for s in (-1, 1):
        k.on(ell(s * 11, -6, 5, 7), 'ink')
    k.on(ell(0, 12, 8, 9), 'ink')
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


# --- Claws ----------------------------------------------------------------------------------------------
def drop(k, x, y, s=1., rot=0, ramp='red', line=3):
    with k.at(x, y, rot, s):
        k.part('M0,-20C10,-6 14,0 14,7C14,16 8,21 0,21C-8,21 -14,16 -14,7C-14,0 -10,-6 0,-20Z', ramp, lo=5, hi=3, line=line)


def nails(k, nail, tip, glove, cuff, long=1.):
    """The hand of the claws as on level I"""
    for x, y, a, s in ((-25, -6, -27, .86), (25, -4, 27, .8), (-9, -12, -9, 1), (10, -12, 9, 1)):
        with k.at(x, y, a, s):
            with k.at(sx=1, sy=long):
                k.part('M-11,-14C-14,-40 -6,-64 10,-82C13,-56 15,-34 11,-14Z', nail, lo=4)
                k.on('M-20,-50C-8,-46 -4,-54 1,-46C4,-41 6,-50 20,-46L30,-100L-20,-100Z', tip)
            k.part(poly([(-11, 8), (-11, -20), (11, -20), (11, 8)], 8), glove, lo=6)
    k.part('M-12,46C-30,36 -38,14 -32,-2C-26,-10 26,-10 32,0C38,16 28,38 12,46Z', glove, lo=10)
    k.part(poly([(-24, 40, 6), (24, 40, 6), (30, 62, 5), (-30, 62, 5)]), cuff, lo=8, hi=3)


@icon('weapon-claws-2')
def wounds():
    k = Icon('weapon-claws-2')
    # Four long wounds, and they run
    for i, (x, y) in enumerate(((22, 8), (50, 0), (78, 4), (106, 14))):
        with k.at(x, y, 14):
            k.part('M0,0C11,22 13,52 4,86C-9,56 -11,24 0,0Z', 'red', lo=4)
            k.on('M1,14C5,30 6,48 3,66C-3,46 -3,30 1,14Z', 'blood-')
    for x, y, s in ((8, 106, .82), (38, 104, 1), (68, 112, .72), (94, 116, .95)):
        drop(k, x, y, s)
    return k


@icon('weapon-claws-2b')
def prowler():
    k = Icon('weapon-claws-2b')
    # Lunging claws with bright speed-streaks rushing behind
    for x, y, w in ((-56, -10, 52), (-62, 16, 62), (-46, 40, 44)):
        with k.at(x, y, -16):
            k.part(poly([(0, 0, 1), (w, -6, 3), (w, 6, 3)]), 'gold', line=3)
    with k.at(16, 4, 52, .86):
        nails(k, 'bone', 'gold', 'soot', 'gold')
    return k


@icon('weapon-claws-3')
def feast():
    k = Icon('weapon-claws-3')
    with k.at(rot=42):
        nails(k, 'soot', 'red', 'violet', 'red')
        # The palm has a mouth
        k.part('M-25,14C-14,0 14,0 25,14C18,34 -18,34 -25,14Z', 'blood-', line=3)
        for x in (-13, 0, 13):
            k.part(poly([(x - 6, 6, 1), (x + 6, 6, 1), (x, 19, 1)]), 'bone', line=2.4)
    return k


@icon('weapon-claws-3b')
def shredder():
    k = Icon('weapon-claws-3b')
    # Wide sweeping crimson claw-fan tearing across the whole width
    for r, w, ramp in ((56, 16, 'red'), (38, 14, 'blood'), (21, 12, 'red')):
        k.part(sweep(0, 34, r, 192, 348, 4, w), ramp, lo=4, line=3)
    with k.at(0, 38, 0, .58):
        nails(k, 'bone', 'red', 'soot', 'red', .9)
    return k


@icon('weapon-claws-4')
def elder():
    k = Icon('weapon-claws-4')
    with k.at(rot=42):
        # A second hand of blood behind the first
        with k.at(0, -20, 0, 1.2):
            for x, y, a, s in ((-28, -6, -36, .9), (28, -4, 36, .86), (0, -16, 0, 1.06)):
                with k.at(x, y, a, s):
                    k.part('M-14,0C-17,-40 -8,-66 8,-88C15,-56 18,-30 14,0Z', 'red', lo=6, hi=4)
        nails(k, 'blood', 'red+', 'soot', 'gold', .78)
    return k


# --- Scythe ---------------------------------------------------------------------------------------------
def scythe(k, wood, steel, edge, bind):
    k.limb('M22,120C40,92 62,74 84,24', 13, wood, lo=4, hi=2.4)
    k.limb('M51,84L67,97', 10, wood, lo=4, hi=2)
    k.part('M98,16C70,-8 14,-2 -10,58C16,34 48,28 84,42Z', steel, lo=5)
    k.on('M-14,62C12,28 50,18 90,33L84,60L-10,70Z', edge)
    with k.at(88, 25, 24):
        k.part(poly([(-11, -18), (11, -18), (11, 18), (-11, 18)], 5), bind, lo=6, hi=2.4)


@icon('weapon-scythe-2')
def harvest():
    k = Icon('weapon-scythe-2')
    # A sheaf in front of the blade
    scythe(k, 'wood', 'steel', 'gold', 'gold')
    for x, a in ((74, -26), (110, 26), (92, 0)):
        with k.at(x, 118, a):
            k.limb('M0,0L0,-36', 5, 'gold', line=3)
            for y in (-30, -42):
                for s in (-1, 1):
                    k.part(ell(s * 6, y, 5.4, 8), 'gold', lo=3, line=2.6)
            k.part(ell(0, -54, 5.4, 9), 'gold', lo=3, line=2.6)
    k.part(poly([(78, 98, 4), (106, 98, 4), (106, 109, 4), (78, 109, 4)]), 'red', lo=4, line=3)
    return k


@icon('weapon-scythe-2b')
def scarecrow():
    k = Icon('weapon-scythe-2b')
    # Outward-sweeping gust arc pushed off the back of the scythe
    k.part(sweep(44, 62, 54, -70, 56, 6, 20), 'glass', lo=4, hi=3, line=3)
    k.part(sweep(44, 62, 34, -58, 44, 5, 14), 'bone', lo=3, line=3)
    with k.at(-14, 0):
        scythe(k, 'wood', 'steel', 'glass', 'gold')
    return k


@icon('weapon-scythe-3')
def due():
    k = Icon('weapon-scythe-3')
    # The skull that hangs over whoever is next
    scythe(k, 'soot', 'night', 'bone', 'violet')
    head(k, 92, 86, 8, .92, 'red')
    return k


@icon('weapon-scythe-3b')
def grapple():
    k = Icon('weapon-scythe-3b')
    # Diagonal chain and barbed hook pulling back toward the lower left
    for i in range(4):
        cx, cy = 22 + i * 21, 106 - i * 21
        with k.at(cx, cy, -45):
            k.part(poly([(-13, -7, 5), (13, -7, 5), (13, 7, 5), (-13, 7, 5)]), 'steel', lo=4, line=3)
            k.on(poly([(-6, -2.5, 2), (6, -2.5, 2), (6, 2.5, 2), (-6, 2.5, 2)]), 'ink')
    with k.at(92, 34, -45):
        k.part('M-18,-8C4,-28 34,-24 38,0C40,18 22,34 2,26L14,12C24,14 24,-10 4,-8L-10,6Z', 'glass', lo=6, hi=4)
        k.part(poly([(-2, 24, 2), (-20, 32, 2), (-8, 12, 2)]), 'glass', lo=4, line=3)
    return k


@icon('weapon-scythe-4')
def last_harvest():
    k = Icon('weapon-scythe-4')
    # A moon that has become a blade, and souls that follow it round
    k.part('M96,0C48,-14 -4,16 -6,66C-8,112 34,136 76,128C46,116 28,92 32,62C36,32 62,10 96,0Z', 'pink', lo=9, hi=6)
    k.on('M96,0C62,10 36,32 32,62C28,92 46,116 76,128L70,128C38,112 20,90 25,60C30,32 58,10 96,0Z', 'red')
    for x, y, r, s in ((92, 34, -62, .9), (98, 74, -96, .8), (92, 112, -128, .68)):
        spirit(k, x, y, r, s, 'pink')
    return k


# --- Wraith Walk ----------------------------------------------------------------------------------------
def bony_hand(k, ramp='bone'):
    for d in ([(26, 60, 15), (18, 38, 13), (14, 18, 11)], [(42, 54, 15), (40, 28, 13), (40, 4, 11)], [(58, 54, 15), (62, 28, 13), (66, 6, 11)], [(72, 62, 15), (82, 42, 13), (90, 24, 11)], [(30, 82, 15), (8, 74, 13), (-6, 62, 11)]):
        k.part(tube(d), ramp, line=3)
    k.part(poly([(20, 58, 9), (76, 58, 9), (68, 100, 8), (34, 100, 8)]), ramp, lo=7, hi=4)


@icon('ability-wraith-2')
def cold_touch():
    k = Icon('ability-wraith-2')
    # A hand of bones, and ice where it touches
    bony_hand(k)
    k.part(poly([(24, 94, 5), (78, 94, 5), (90, 126, 5), (12, 126, 5)]), 'violet', lo=7, hi=4)
    with k.at(94, 76):
        for a in (0, 60, 120):
            k.limb(poly_line(a, 29), 8, 'glass', line=3)
        for a in range(0, 360, 60):
            with k.at(0, 0, a):
                k.limb('M12,-8L19,0L12,8', 5, 'glass', line=2.6)
    return k


def poly_line(a, r):
    x, y = r * math.cos(math.radians(a)), r * math.sin(math.radians(a))
    return f'M{-x:.1f},{-y:.1f}L{x:.1f},{y:.1f}'


@icon('ability-wraith-3')
def collector():
    k = Icon('ability-wraith-3')
    # Three it has already, in a lantern
    k.limb('M38,24C38,-10 90,-10 90,24', 9, 'gun', lo=3)
    k.part(poly([(28, 22, 5), (100, 22, 5), (108, 36, 4), (20, 36, 4)]), 'violet', lo=5, hi=3)
    k.part(poly([(28, 34, 4), (100, 34, 4), (96, 110, 4), (32, 110, 4)]), 'night-', line=3.4)
    for x, y, r, s in ((60, 54, -14, .74), (72, 76, 194, .74), (58, 97, -10, .62)):
        spirit(k, x, y, r, s)
    for x in (34, 94):
        k.limb(f'M{x},36L{x},108', 7, 'violet', line=3)
    k.part(poly([(20, 106, 4), (108, 106, 4), (114, 124, 5), (14, 124, 5)]), 'violet', lo=6, hi=3)
    return k


@icon('ability-wraith-4')
def possession():
    k = Icon('ability-wraith-4')
    # Somebody else looks out of the zombie
    k.part('M24,34C4,30 -4,6 14,-8C16,8 30,10 40,18ZM104,34C124,30 132,6 114,-8C112,8 98,10 88,18Z', 'soul', lo=4, hi=3)
    k.part('M64,8C96,8 108,28 106,56C104,76 98,84 94,92L92,116L36,116L34,92C30,84 24,76 22,56C20,28 32,8 64,8Z', 'zombie', lo=10, hi=5)
    k.part('M22,42C22,16 38,2 64,2C90,2 106,16 106,42C94,30 86,36 78,26C70,34 56,34 48,26C42,36 32,30 22,42Z', 'hair', lo=5, hi=3)
    for s in (-1, 1):
        k.part(ell(64 + s * 20, 56, 13, 14), 'ink', line=3)
        k.part(ell(64 + s * 20, 57, 8, 9), 'soul', line=0)
    k.part(poly([(42, 84, 5), (86, 84, 5), (82, 104, 5), (46, 104, 5)]), 'soul-', line=3)
    for x in (52, 64, 76):
        k.part(poly([(x - 5, 84, 1), (x + 5, 84, 1), (x, 94, 1)]), 'bone', line=2.4)
    return k


@icon('ability-wraith-5')
def banshee():
    k = Icon('ability-wraith-5')
    # Nothing but hair and scream
    k.part('M64,-4C104,-6 118,24 114,56C112,82 128,96 122,126C108,118 104,108 98,104C96,116 90,124 80,130C80,118 74,112 64,112C54,112 48,118 48,130C38,124 32,116 30,104C24,108 20,118 6,126C0,96 16,82 14,56C10,24 24,-6 64,-4Z', 'glass', lo=9, hi=6)
    k.part('M64,12C88,12 98,28 94,54C92,82 80,106 64,106C48,106 36,82 34,54C30,28 40,12 64,12Z', 'pale', lo=8, hi=4)
    for s in (-1, 1):
        k.part(f'M{64 + s * 7},46C{64 + s * 10},30 {64 + s * 24},28 {64 + s * 24},40C{64 + s * 23},52 {64 + s * 12},56 {64 + s * 7},46Z', 'ink', line=0)
        k.part(ell(64 + s * 16, 42, 4), 'glass+', line=0)
    k.part(ell(64, 80, 11, 19), 'night-', line=3)
    return k


# --- Bat Form -------------------------------------------------------------------------------------------
def bat(k, x, y, a, s, wing='red', body='gun', eye='gold+', fangs=False, line=3):
    with k.at(x, y, a, s):
        for side_ in (-1, 1):
            with k.at(0, 0, 0, side_):
                k.part('M6,-2C16,-10 22,-24 26,-46C46,-42 60,-20 62,14C54,4 48,4 42,14C38,4 30,6 26,18C22,10 14,10 6,16Z', wing, lo=5, line=line)
        k.part('M-19,-20L-19,-42L-6,-29L6,-29L19,-42L19,-20C24,-4 18,16 0,25C-18,16 -24,-4 -19,-20Z', body, lo=5, line=line)
        for side_ in (-1, 1):
            k.on(f'M{side_ * 2},-9L{side_ * 17},-19C{side_ * 19},-4 {side_ * 6},2 {side_ * 2},-9Z', eye, free=True)
        if fangs:
            k.on('M-9,5L9,5L6.5,15L3,8L-3,8L-6.5,15Z', 'bone+', free=True)


@icon('ability-bats-2')
def blood_trail():
    k = Icon('ability-bats-2')
    # A trail of drops leads up to it
    for x, y, s, a in ((14, 114, .95, 40), (34, 88, .75, 40), (6, 82, .55, 40)):
        drop(k, x, y, s, a)
    bat(k, 76, 46, 16, 1.02, 'blood', 'gun', 'red+', True, 3.6)
    return k


@icon('ability-bats-3')
def scatter():
    k = Icon('ability-bats-3')
    # Three ways at once
    bat(k, 20, 84, -30, .8, 'blood')
    bat(k, 108, 84, 30, .8, 'blood')
    bat(k, 64, 34, 0, 1.0, fangs=True)
    return k


@icon('ability-bats-4')
def roost():
    k = Icon('ability-bats-4')
    # Two of them hang from a branch, wrapped in their wings
    k.limb('M-4,18C30,6 88,26 134,8', 13, 'wood', lo=4, hi=3)
    k.limb('M100,16L118,34', 8, 'wood', lo=3)
    for x, s in ((36, 1), (88, .86)):
        with k.at(x, 26, 0, s):
            k.limb('M-8,-6L-8,8M8,-6L8,8', 6, 'gun', line=3)
            k.part('M0,76L-6,74C-14,86 -18,88 -20,98L-6,90L6,90L20,98C18,88 14,86 6,74Z', 'gun', line=3)
            k.part(ell(0, 74, 17, 16), 'gun', lo=5)
            for t in (-1, 1):
                k.on(ell(t * 7, 78, 4.4, 4), 'red+')
                k.part(f'M{t * 1},4C{t * 26},2 {t * 34},34 {t * 22},70C{t * 14},60 {t * 6},62 {t * 1},68Z', 'red', lo=6, line=3)
    return k


@icon('ability-bats-5')
def night_court():
    k = Icon('ability-bats-5')
    # The one with the crown, the moon behind, the court around
    k.part(ell(64, 56, 54), 'violet', lo=9, hi=6)
    for x, y, r in ((36, 34, 8), (92, 78, 10), (86, 26, 5)):
        k.on(ell(x, y, r), 'violet-')
    for x, y, a in ((8, 22, -24), (120, 22, 24)):
        bat(k, x, y, a, .36, 'soot', 'gun', 'violet+')
    bat(k, 64, 76, 0, .98, 'red', 'gun', 'gold+', True, 3.6)
    k.part(poly([(44, 42, 2), (39, 17, 2), (54, 28, 2), (64, 10, 2), (74, 28, 2), (89, 17, 2), (84, 42, 2)]), 'gold', lo=5, hi=4)
    return k


# --- Blood Nova -----------------------------------------------------------------------------------------
@icon('ability-bloodnova-2')
def clot():
    k = Icon('ability-bloodnova-2')
    # A drop as hard as a shield
    k.part('M64,-6C88,28 106,48 106,76C106,104 88,122 64,122C40,122 22,104 22,76C22,48 40,28 64,-6Z', 'red', lo=11, hi=6)
    k.part(poly([(64, 38, 3), (90, 48, 6), (88, 80, 10), (64, 104, 4), (40, 80, 10), (38, 48, 6)]), 'blood', lo=7, line=3.4)
    k.on('M64,38L90,48L88,80L64,104Z', 'blood-')
    for x, y, s in ((8, 28, .6), (120, 28, .6)):
        drop(k, x, y, s)
    return k


@icon('ability-bloodnova-3')
def red_tide():
    k = Icon('ability-bloodnova-3')
    # A pool with waves that run outwards, and it is still filling
    k.part(ell(64, 88, 66, 34), 'blood', lo=8, hi=5)
    k.part(ell(64, 86, 47, 22), 'red', lo=5, hi=4, line=3)
    k.part(ell(64, 84, 26, 11), 'blood', lo=0, line=3)
    k.part('M38,82C44,70 48,72 50,62C54,72 58,66 64,54C70,66 74,72 78,62C80,72 84,70 90,82C80,92 48,92 38,82Z', 'red', lo=5, hi=3, line=3)
    drop(k, 64, 16, 1.25)
    for x, y in ((30, 48), (98, 48)):
        drop(k, x, y, .6)
    return k


@icon('ability-bloodnova-4')
def transfusion():
    k = Icon('ability-bloodnova-4')
    # Two hearts on one thread
    k.limb('M34,70C28,122 98,128 98,92', 8, 'red', lo=3)
    for x, y, s, ramp in ((38, 40, .92, 'red'), (98, 78, .62, 'pink')):
        with k.at(x, y, -8, s):
            k.part('M0,44C-20,30 -46,10 -46,-14C-46,-32 -34,-42 -21,-42C-11,-42 -3,-36 0,-27C3,-36 11,-42 21,-42C34,-42 46,-32 46,-14C46,10 20,30 0,44Z', ramp, lo=9, hi=6)
    drop(k, 98, 26, .8)
    return k


@icon('ability-bloodnova-5')
def blood_moon():
    k = Icon('ability-bloodnova-5')
    # A full moon that drips, a bat in front of it
    k.part(ell(64, 54, 58), 'orange', lo=12, hi=7)
    for x, y, r in ((36, 30, 12), (92, 40, 9), (62, 14, 6), (98, 72, 6)):
        k.on(ell(x, y, r), 'orange-')
    k.part('M8,70C20,78 30,70 42,78C54,86 72,70 86,78C98,84 108,74 120,70C116,92 104,96 100,96C98,112 88,112 88,98C84,100 78,102 74,102C74,130 58,130 58,103C50,103 44,101 40,98C38,114 27,112 28,92C18,86 10,80 8,70Z', 'red', lo=6, hi=3)
    bat(k, 64, 56, 0, .62, 'soot', 'gun', 'red+')
    return k
