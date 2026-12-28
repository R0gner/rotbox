"""Levels of the guns: submachine gun, shotgun, rifle, grenade launcher, minigun and the bullet storm"""
import math

from kit import Icon, box, ell, flame, icon, polar, poly, star, sweep


# --- Submachine gun ------------------------------------------------------------------------------------
def smg(k, body='gun', jacket='steel', long=60):
    """Everything but the magazine"""
    k.limb('M-34,-12L-72,-12L-72,20L-40,8', 9, 'steel', line=3.4)
    k.part(poly([(-34, 4, 4), (-12, 4, 4), (-20, 40, 6), (-42, 36, 6)]), 'gun', lo=6)
    k.part(box(long - 8, -16, 22, 19, 4), 'gun', lo=6, hi=3)
    k.part(box(20, -23, long - 20, 33, 7), jacket, lo=9, hi=3.6)
    k.part(poly([(-42, -26, 7), (24, -26, 6), (24, 12, 6), (-42, 12, 6)]), body, lo=8)
    k.hi('M-34,-20L10,-20L10,-14L-34,-14Z')


@icon('weapon-smg-2')
def stitcher():
    k = Icon('weapon-smg-2')
    with k.at(rot=-36):
        smg(k, long=74)
        for x in (36, 48, 60):
            k.line(f'M{x},-12L{x},-1', 'ink', 4.5)
        k.part(poly([(-2, 8, 4), (18, 8, 4), (24, 50, 5), (4, 53, 5)]), 'blue', lo=6, hi=3)
    # A seam: every stitch sits where it should
    for i in range(4):
        with k.at(-46 + i * 27, 66, 0):
            k.part(poly([(-10, -5, 4), (10, -5, 4), (10, 5, 4), (-10, 5, 4)]), 'gold', line=3)
    return k


@icon('weapon-smg-3')
def double_stack():
    k = Icon('weapon-smg-3')
    with k.at(rot=-36):
        smg(k, 'soot')
        k.line('M43,-12L43,-1', 'ink', 4.5)
        # Two magazines, one of them upside down, and a lot of tape
        k.part(poly([(-10, 6, 4), (12, 6, 4), (16, 62, 5), (-6, 64, 5)]), 'gun', lo=6, hi=3)
        k.part(poly([(14, 14, 4), (36, 13, 4), (41, 70, 5), (19, 72, 5)]), 'gold', lo=6, hi=3)
        k.part(poly([(-10, 32, 3), (41, 28, 3), (42, 47, 3), (-8, 51, 3)]), 'bone', lo=5)
        k.line('M4,33L6,49M22,32L24,48', '-', 3)
    return k


@icon('weapon-smg-4')
def hornet():
    k = Icon('weapon-smg-4')
    with k.at(-8, 4, -36, .92):
        smg(k, 'gold', 'gun')
        for x in (-30, -12, 6):
            k.on(box(x, -40, 9, 70, 0), 'ink')
        k.part(ell(8, 24, 29), 'soot', lo=9)
        k.part(ell(8, 24, 14), 'gold', lo=5, line=3.2)
        k.on(ell(8, 24, 5), 'ink')
    # The hornet, on its way
    with k.at(44, 34, -150, .86):
        for s in (-1, 1):
            k.part(poly([(2, s * 6, 3), (-14, s * 36, 9), (14, s * 38, 9), (12, s * 8, 3)]), 'glass', lo=4, line=3)
        k.part(poly([(-46, 0, 1), (-28, -8, 3), (-28, 8, 3)]), 'soot', line=3)
        k.part(ell(-4, 0, 30, 16), 'gold', lo=6, hi=3)
        for x in (-22, -8, 6):
            k.on(box(x, -30, 7, 60, 0), 'ink')
        k.part(ell(28, 0, 12), 'soot', line=3)
        k.on(ell(32, -5, 4), 'red+').on(ell(32, 5, 4), 'red+')
    return k


@icon('weapon-smg-2b')
def run_and_gun():
    k = Icon('weapon-smg-2b')
    # Three streaks behind it, and a boot that is already gone
    for x, y, w in ((-58, -30, 46), (-68, 2, 40), (-54, 34, 30)):
        k.part(box(x - w / 2, y - 5, w, 10, 5), 'orange', line=3)
    with k.at(12, -18, -36, .84):
        smg(k, 'rust', long=66)
        k.part(poly([(-2, 8, 4), (18, 8, 4), (24, 44, 5), (4, 47, 5)]), 'gun', lo=6, hi=3)
    with k.at(16, 48, -12):
        k.part(poly([(-26, -26, 5), (2, -26, 5), (4, -4, 6), (34, 2, 9), (36, 18, 5), (-28, 18, 5)]), 'red', lo=8, hi=4)
        k.part(box(-31, 13, 70, 11, 4), 'bone', lo=4, line=3)
    return k


@icon('weapon-smg-3b')
def sprinkler():
    k = Icon('weapon-smg-3b')
    with k.at(-14, 14, -45, .86):
        # Rounds to all sides, out of the rose of a watering can
        for turn in (-44, 0, 44):
            with k.at(70, -8, turn):
                for x in (30, 58):
                    k.part('M%s,-7L%s,-7C%s,-6 %s,-2 %s,0C%s,2 %s,6 %s,7L%s,7Z' % (x - 12, x + 1, x + 8, x + 12, x + 13, x + 12, x + 8, x + 1, x - 12), 'gold', lo=3, line=3)
        smg(k, 'soot', long=54)
        k.part(poly([(-2, 8, 4), (18, 8, 4), (24, 50, 5), (4, 53, 5)]), 'gun', lo=6, hi=3)
        k.part(poly([(44, -16, 3), (70, -38, 4), (70, 22, 4), (44, 0, 3)]), 'glass', lo=8, hi=4)
        k.part(box(66, -42, 12, 68, 5), 'glass', lo=5, hi=3, line=3.2)
    return k


# --- Shotgun ---------------------------------------------------------------------------------------------
STOCK = 'M-26,-19C-36,-19 -40,-13 -50,-11L-74,-9C-79,-8 -80,-4 -79,0L-73,31C-72,36 -67,37 -63,35L-46,23C-42,21 -41,23 -39,27C-36,33 -28,32 -27,26C-26,20 -24,15 -21,12Z'


def stock(k, c='wood'):
    k.limb('M-28,10C-28,34 0,34 0,10', 6.5, 'steel', line=3.2)
    k.part(STOCK, c)
    k.lo('M-86,24L-70,29C-62,22 -52,13 -39,11C-33,10 -28,10 -20,6L-10,40L-86,50Z')
    k.hi('M-42,-9L-66,-5C-69,-4 -68,1.5 -65,1.5L-41,-3C-38,-4 -38,-9 -42,-9Z')


@icon('weapon-shotgun-2')
def slam_fire():
    k = Icon('weapon-shotgun-2')
    with k.at(rot=-37, sy=1.1):
        k.part(box(-6, -25, 80, 24, 3), 'steel').lo('M-10,-10L90,-10L90,4L-10,4Z')
        k.part(box(60, -29, 17, 32, 5), 'gun', lo=6, hi=3)
        k.part(poly([(24, -7, 5), (54, -7, 5), (57, 4, 6), (52, 21, 7), (26, 21, 7), (22, 6, 5)]), 'wood', lo=8)
        stock(k)
        k.part(poly([(-33, -17, 7), (-26, -26, 6), (14, -26, 5), (17, 14, 5), (-27, 17, 6), (-33, 9, 6)]), 'steel', lo=8)
        k.on(box(-26, -14, 38, 22, 4), 'ink')
        # The big red one jumps into the open chamber
        with k.at(-6, -42, -14):
            k.part(box(-14, -15, 46, 30, 6), 'red', lo=8, hi=4)
            k.part(box(-28, -17, 18, 34, 4), 'gold', lo=5, hi=3)
    return k


@icon('weapon-shotgun-3')
def knockdown():
    k = Icon('weapon-shotgun-3')
    with k.at(-6, 6, -37, .92):
        k.part(box(-6, -25, 74, 24, 3), 'steel').lo('M-10,-10L90,-10L90,4L-10,4Z')
        stock(k, 'soot')
        k.part(poly([(-33, -17, 7), (-26, -28, 6), (4, -28, 5), (7, 14, 5), (-27, 17, 6), (-33, 9, 6)]), 'steel', lo=8)
        # The fist that comes out of it
        k.part(star(8, [30, 22], 12, 10, 3, 84, -12), 'gold', line=3)
        k.part(box(44, -34, 14, 44, 5), 'bone', lo=5, hi=3)
        k.part(poly([(56, -40, 12), (92, -42, 16), (102, -14, 14), (90, 16, 14), (56, 14, 8)]), 'red', lo=10, hi=5)
        k.part(poly([(60, -8, 6), (82, -10, 7), (84, 6, 7), (62, 8, 6)]), 'red', lo=5, hi=3, line=3)
    return k


@icon('weapon-shotgun-4')
def thunderhead():
    k = Icon('weapon-shotgun-4')
    with k.at(rot=-37, sy=1.05):
        # A bolt of lightning leaves the muzzle
        k.part(poly([(62, -40, 1), (98, -30, 1), (86, -8, 1), (108, -2, 1), (66, 40, 1), (78, 8, 1), (58, 4, 1)], 1), 'gold', lo=5, line=3.2)
        # Four short barrels
        for y in (-34, 22, -15, 4):
            k.part(box(0, y - 9, 66, 19, 4), 'blue', lo=5, hi=3.4)
            k.on(box(56, y - 5, 20, 11, 3), 'ink')
        k.part(box(32, -47, 13, 82, 4), 'gun', lo=5, hi=3)
        stock(k, 'night')
        k.part(poly([(-36, -24, 8), (-24, -40, 7), (8, -44, 6), (14, 28, 6), (-22, 24, 8), (-36, 12, 6)]), 'night', lo=9, hi=4)
        k.part(ell(-10, -7, 12), 'glass', lo=4, line=3)
    return k


@icon('weapon-shotgun-2b')
def sawn_off():
    k = Icon('weapon-shotgun-2b')
    with k.at(-12, 12, -37, 1):
        # Pellets everywhere
        for a, d in ((-52, 58), (-26, 62), (0, 60), (26, 62), (52, 58)):
            x, y = polar(d, a)
            k.part(ell(24 + x, -10 + y, 8.5), 'gold', lo=3, line=3)
        # A stump of a barrel with a ragged mouth
        k.part(poly([(-6, -25, 3), (22, -28, 2), (46, -48, 2), (40, -30, 1), (52, -24, 1), (42, -13, 1), (54, -4, 1), (42, 4, 1), (48, 22, 2), (22, 4, 2), (-6, -1, 3)]), 'orange', lo=9, hi=4)
        stock(k)
        k.part(poly([(-33, -17, 7), (-26, -28, 6), (4, -28, 5), (7, 14, 5), (-27, 17, 6), (-33, 9, 6)]), 'gun', lo=8, hi=3)
    return k


@icon('weapon-shotgun-3b')
def long_shot():
    k = Icon('weapon-shotgun-3b')
    with k.at(-18, 18, -42, .74):
        # Far too long, and the shot is still going
        k.part(box(-6, -25, 122, 22, 3), 'glass', lo=7, hi=3)
        k.part(box(6, -5, 96, 12, 3), 'steel', lo=4)
        for x in (32, 74):
            k.part(box(x, -29, 11, 38, 4), 'gun', lo=4, hi=2.6, line=3)
        k.part(box(108, -31, 14, 34, 4), 'gold', lo=5, hi=3)
        stock(k)
        k.part(poly([(-33, -17, 7), (-26, -28, 6), (4, -28, 5), (7, 14, 5), (-27, 17, 6), (-33, 9, 6)]), 'steel', lo=8)
        for x in (138, 160):
            k.part(ell(x, -14, 9), 'gold', lo=3, line=3)
    return k


# --- Rifle -----------------------------------------------------------------------------------------------
def rifle(k, wood, lens='glass', barrel='steel', to=88):
    k.part(box(20, -9, to - 20, 12, 2), barrel, lo=5)
    k.limb('M-26,10C-26,29 -2,29 -2,10', 6, 'steel', line=3)
    k.part('M46,-6C50,-4 50,8 44,11L-12,14C-22,15 -24,18 -27,25C-30,31 -39,30 -40,23L-42,19L-76,33C-81,35 -84,32 -85,28L-89,2C-89,-3 -86,-5 -82,-6L-38,-10Z', wood)
    k.lo('M-92,24L-46,9L-20,6L60,2L60,40L-92,50Z').hi('M-46,-4L-76,0C-79,1 -78,6 -75,6L-46,1Z')
    k.part(box(-24, -22, 11, 18, 2), 'gun', line=3).part(box(14, -22, 11, 18, 2), 'gun', line=3)
    k.part(box(-34, -41, 66, 23, 4), 'steel', lo=8, hi=3.4)
    k.part(poly([(-46, -44, 4), (-32, -42, 3), (-32, -17, 3), (-46, -15, 4)]), 'gun', lo=5, hi=2.6)
    k.part(poly([(18, -41, 3), (40, -54, 4), (40, -5, 4), (18, -18, 3)]), 'gun', lo=8, hi=3)
    k.part(ell(42, -29.5, 12, 24), lens, lo=5)
    k.on(ell(39, -38, 4, 7), lens + '+')


@icon('weapon-rifle-2')
def spotter():
    k = Icon('weapon-rifle-2')
    with k.at(-6, 8, -40, .9):
        rifle(k, 'rust', 'red')
        k.part(box(78, -13, 13, 20, 4), 'gun', lo=4, hi=2.4)
    # A bracket around whoever it has seen
    for a in range(4):
        with k.at(42, -44, 90 * a):
            k.part(poly([(-28, -28, 2), (-9, -28, 2), (-9, -19, 2), (-19, -19, 1), (-19, -9, 2), (-28, -9, 2)]), 'red', line=3)
    k.part(ell(42, -44, 7), 'red+', line=3)
    return k


@icon('weapon-rifle-3')
def overpenetration():
    k = Icon('weapon-rifle-3')
    with k.at(rot=-40):
        # Rings that get wider with every body
        for x, r in ((62, 17), (80, 25), (98, 33)):
            k.part(ell(x, -3, r * .42, r), 'orange', lo=3, hi=2.4, line=3.2)
            k.on(ell(x, -3, r * .42 - 5, r - 7), 'ink')
        k.part(poly([(24, -11, 2), (96, -11, 2), (116, -3, 2), (96, 5, 2), (24, 5, 2)]), 'gold', lo=5, hi=3)
        rifle(k, 'soot', 'glass', 'gold', 50)
    return k


@icon('weapon-rifle-4')
def longinus():
    k = Icon('weapon-rifle-4')
    with k.at(rot=-45):
        # Legs, folded out
        k.limb('M36,4L22,46', 8, 'steel', line=3.2).limb('M44,4L58,44', 8, 'steel', line=3.2)
        # The lance
        k.part(box(10, -10, 84, 15, 2), 'bone', lo=5)
        k.part(poly([(84, -22, 2), (126, -2.5, 1), (84, 17, 2), (92, -2.5, 1)]), 'bone', lo=7)
        k.part(box(72, -16, 13, 27, 3), 'red', lo=5, hi=3)
        k.part('M46,-8C50,-6 50,9 44,12L-12,15C-22,16 -24,19 -27,26C-30,32 -39,31 -40,24L-42,20L-76,34C-81,36 -84,33 -85,29L-89,2C-89,-3 -86,-5 -82,-6L-38,-12Z', 'bone', lo=9)
        k.part(poly([(-92, -9, 4), (-76, -10, 3), (-69, 34, 3), (-85, 38, 4)]), 'red', lo=5, hi=3)
        k.part(box(4, -12, 12, 28, 3), 'red', lo=5, hi=3)
        k.part(box(-34, -33, 54, 19, 4), 'gun', lo=6, hi=3)
        k.part(ell(20, -23.5, 9, 14), 'red', lo=4)
        k.on(ell(18, -29, 3, 4.5), 'red+')
    return k


@icon('weapon-rifle-2b')
def follow_up():
    k = Icon('weapon-rifle-2b')
    with k.at(-4, -10, -40, .9):
        rifle(k, 'wood')
    # The bolt, much too big, on its way back
    k.part(sweep(20, 26, 40, 200, 20, 3, 13), 'orange', hi=3, line=3.2)
    k.part(poly([(48, 32, 2), (74, 26, 2), (60, 54, 3)]), 'orange', line=3.2)
    with k.at(12, 28, 24):
        k.part(box(-7, -22, 14, 48, 5), 'gold', lo=5, hi=3)
        k.part(ell(0, 32, 15), 'gold', lo=6, hi=4)
    return k


@icon('weapon-rifle-3b')
def take_aim():
    k = Icon('weapon-rifle-3b')
    with k.at(-10, 14, -40, .84):
        rifle(k, 'soot', 'green')
    # A ring to look through, and one calm dot in it
    with k.at(38, -38):
        k.part(ell(0, 0, 37), 'green', lo=5, hi=4)
        k.on(ell(0, 0, 26), 'ink').on(ell(0, 0, 22), 'soot-')
        for a in range(4):
            with k.at(0, 0, 90 * a):
                k.part(box(-4, -42, 8, 22, 2), 'bone', line=3)
        k.part(ell(0, 0, 8), 'green+', line=3)
    return k


# --- Grenade launcher --------------------------------------------------------------------------------------
def launcher(k, c='green', drum='green'):
    k.part(poly([(-72, -14, 5), (-38, -14, 3), (-38, 6, 3), (-60, 28, 6), (-74, 28, 5)]), 'steel', lo=6)
    k.part(poly([(-34, 10, 3), (-14, 10, 3), (-20, 46, 6), (-42, 43, 6)]), 'steel', lo=6)
    k.part(poly([(14, -21, 3), (54, -25, 3), (54, 23, 3), (14, 19, 3)]), c, lo=11, hi=4)
    k.part(poly([(-42, -24, 7), (-34, -32, 7), (14, -32, 7), (22, -24, 7), (22, 22, 7), (14, 30, 7), (-34, 30, 7), (-42, 22, 7)]), drum, lo=11)
    k.hi('M-30,-26L6,-26L6,-20.5L-30,-20.5Z')
    k.on(box(-29, -13, 37, 10, 5), '-').on(box(-29, 3, 37, 10, 5), '-')


@icon('weapon-launcher-2')
def bouncer():
    k = Icon('weapon-launcher-2')
    with k.at(-14, -14, -20, .84):
        launcher(k)
        k.part(ell(54, -1, 15, 36), 'gun', hi=4)
        k.part(ell(59, -1, 12, 29), 'ink', line=0)
    # It jumps: down, up, and on
    k.part(sweep(40, 62, 34, 176, 262, 3, 11), 'bone', line=3)
    k.part(poly([(-4, 68, 3), (18, 60, 3), (18, 76, 3)]), 'bone', line=3)
    with k.at(56, 34, 18):
        k.part(poly([(-26, -17, 7), (8, -17, 5), (28, 0, 8), (8, 17, 5), (-26, 17, 7)]), 'gold', lo=8, hi=4)
        k.on(box(-14, -30, 12, 60, 0), 'green')
    return k


@icon('weapon-launcher-3')
def bomblets():
    k = Icon('weapon-launcher-3')
    with k.at(-12, 8, -36, .86):
        launcher(k, 'leather', 'leather')
        k.part(ell(54, -1, 15, 36), 'leather', hi=4)
        k.part(ell(59, -1, 12, 29), 'ink', line=0)
    for x, y, r in ((22, -58, 13), (62, -56, 16), (52, -22, 13), (78, -14, 12)):
        k.part(ell(x, y, r), 'orange', lo=r * .4, hi=3)
        k.on(box(x - 30, y - 2.5, 60, 5, 0), 'rust-')
    return k


@icon('weapon-launcher-4')
def hole():
    k = Icon('weapon-launcher-4')
    with k.at(-14, 12, -36, .84):
        launcher(k, 'violet', 'plum')
        k.part(poly([(40, -28, 4), (66, -42, 4), (66, 40, 4), (40, 26, 4)]), 'violet', lo=9, hi=4)
    # What comes out of it: a hole that pulls everything in
    with k.at(42, -36):
        for a in (20, 140, 260):
            k.part(sweep(0, 0, 38, a, a + 86, 2, 13), 'violet', hi=2.4, line=3)
        k.part(ell(0, 0, 25), 'ink', line=0)
        k.on(ell(0, 0, 21), 'violet-').on(ell(1, 1, 16), 'ink')
        k.on(ell(-8, -9, 3.6), 'violet+')
    return k


@icon('weapon-launcher-2b')
def direct_hit():
    k = Icon('weapon-launcher-2b')
    # Right into the middle
    with k.at(28, -28):
        k.part(ell(0, 0, 47), 'red', lo=8, hi=4)
        k.on(ell(0, 0, 33), 'bone').on(ell(0, 0, 20), 'red')
    with k.at(-22, 24, -45, .9):
        for y in (-14, 14):
            k.part(box(-62, y - 4.5, 34, 9, 4), 'bone', line=3)
        k.part(poly([(-28, -26, 8), (24, -26, 8), (62, 0, 10), (24, 26, 8), (-28, 26, 8)]), 'green', lo=11, hi=5)
        k.on(box(0, -40, 13, 80, 0), 'gold')
    return k


@icon('weapon-launcher-3b')
def sky_high():
    k = Icon('weapon-launcher-3b')
    # A grenade with wings
    for s in (-1, 1):
        with k.at(0, 4, 0, s, 1):
            k.part(poly([(12, 8, 4), (30, -34, 8), (72, -52, 5), (66, -32, 4), (70, -18, 4), (56, -6, 4), (56, 8, 4), (38, 14, 5), (16, 24, 4)]), 'bone', lo=8, hi=4)
            k.line('M32,-14L58,-28M30,2L50,-6', 'bone-', 4)
    with k.at(0, -4, -90):
        k.part(poly([(-34, -23, 7), (12, -23, 6), (44, 0, 9), (12, 23, 6), (-34, 23, 7)]), 'green', lo=10, hi=5)
        k.on(box(-18, -40, 13, 80, 0), 'gold')
    # The air it leaves behind
    for x, h in ((-20, 18), (0, 26), (20, 18)):
        k.part(box(x - 5, 42, 10, h, 5), 'glass', line=3)
    return k


# --- Minigun -------------------------------------------------------------------------------------------------
def minigun(k, body='gun', barrel='steel', band='gun', rows=(-24, 24, 0), mouth='ink'):
    k.limb('M-46,-28L-42,-50L-10,-50L-6,-28', 11, 'gun', hi=2.6)
    for y in rows:
        k.part(box(6, y - 12, 84, 24, 4), barrel, lo=5)
        k.hi(box(0, y - 8, 90, 7, 0)).on(box(78, y - 7, 20, 14, 4), mouth)
    k.part(box(46, -42, 15, 84, 5), band, lo=5, hi=3)
    k.part(poly([(-66, -20, 9), (-54, -36, 9), (8, -42, 6), (20, -34, 6), (20, 34, 6), (8, 42, 6), (-54, 30, 9), (-66, 15, 9)]), body, lo=10)
    k.hi('M-53,-29L-30,-31.5L-30,-23L-56,-20Z')


def belt(k):
    for x, y, a in ((-16, 62, 12), (-12, 34, 5), (-12, 5, 0)):
        with k.at(x, y, a):
            k.part(poly([(-26, -14, 3), (9, -14, 4), (30, 0, 5), (9, 14, 4), (-26, 14, 3)]), 'gold', lo=7, line=3)
            k.on('M8,-20L40,-20L40,20L8,20Z', 'orange').line('M8,-20L8,20', 'ink', 2.4, clip=True)


@icon('weapon-minigun-2')
def warm():
    k = Icon('weapon-minigun-2')
    with k.at(rot=-34):
        flame(k, 92, -10, 62, .8)
        minigun(k, barrel='orange', mouth='gold+')
        for y in (-24, 0, 24):
            k.on(box(62, y - 12, 40, 24, 0), 'gold', free=False)
        belt(k)
    return k


@icon('weapon-minigun-3')
def wall_of_lead():
    k = Icon('weapon-minigun-3')
    with k.at(-10, 10, -34, .84):
        minigun(k, band='gold')
        # Shield plates left and right of the barrels
        k.part(poly([(16, -78, 7), (36, -74, 5), (38, -36, 3), (18, -36, 3)]), 'blue', lo=7, hi=4)
        k.part(poly([(18, 36, 3), (38, 36, 3), (36, 74, 5), (16, 78, 7)]), 'blue', lo=7, hi=4)
        # The wall that goes ahead of it
        for x in (102, 124):
            k.part(poly([(x - 10, -52, 4), (x + 4, -46, 4), (x + 14, 0, 6), (x + 4, 46, 4), (x - 10, 52, 4), (x - 2, 0, 5)]), 'blue', lo=5, hi=4, line=3.4)
        belt(k)
    return k


@icon('weapon-minigun-2b')
def reverse_gear():
    k = Icon('weapon-minigun-2b')
    with k.at(6, -6, -34, .84):
        # It pulls its owner back: an arrow the wrong way round
        k.part(poly([(-128, 2, 3), (-88, -36, 3), (-88, -15, 2), (-60, -15, 2), (-60, 19, 2), (-88, 19, 2), (-88, 40, 3)]), 'blue', lo=8, hi=4)
        minigun(k, 'gun', 'steel', 'blue')
        belt(k)
    return k


@icon('weapon-minigun-3b')
def giant_killer():
    k = Icon('weapon-minigun-3b')
    with k.at(-12, 12, -34, .82):
        minigun(k, 'leather', 'steel', 'bone')
        belt(k)
        # The tusk of a giant, tied to the barrels
        k.part('M14,-44C44,-86 92,-86 122,-52C94,-62 62,-58 40,-30Z', 'bone', lo=8, hi=5)
        k.part(poly([(10, -52, 4), (30, -58, 4), (46, -30, 4), (26, -22, 4)]), 'red', lo=6, hi=3)
    return k


@icon('weapon-minigun-4')
def hurricane():
    k = Icon('weapon-minigun-4')
    # The whirl of brass around it
    k.part(sweep(0, 0, 66, 150, 262, 3, 15), 'glass', hi=3, line=3.2)
    k.part(sweep(0, 0, 66, -30, 82, 3, 15), 'glass', hi=3, line=3.2)
    with k.at(rot=-34, sx=.82):
        minigun(k, 'bone', 'bone', 'glass', (-32, 32, -16, 16, 0))
        # The turbine
        k.part(ell(-24, -1, 27), 'glass', lo=7)
        for a in range(6):
            with k.at(-24, -1, 60 * a):
                k.on(poly([(3, -3, 1), (22, -9, 2), (24, 3, 2)], 1), 'night')
        k.part(ell(-24, -1, 7), 'bone', line=3)
    for a in (268, 292, 88, 112):
        with k.at(*polar(66, a), a + 70):
            k.part(box(-10, -6, 20, 12, 3), 'gold', lo=4, line=3)
    return k


# --- Bullet storm ------------------------------------------------------------------------------------------------
def bullet(k, x, y, a, s=1., tip='rust'):
    """One round, its tip to the right"""
    with k.at(x, y, a, s):
        k.part('M-19,-11.5L7,-11.5C21,-10 29,-4 32,0C29,4 21,10 7,11.5L-19,11.5Z', 'gold', lo=5, line=3.4)
        k.on('M7,-20L40,-20L40,20L7,20Z', tip + '+').on('M7,2L40,2L40,30L7,30Z', tip)
        k.line('M7,-11L7,11', 'ink', 2.4, clip=True)


def muzzle(k, r=29, c='steel'):
    """The barrels of the minigun, from the front"""
    k.part(ell(0, 0, r), c, lo=7, hi=3)
    for i in range(6):
        k.on(ell(*polar(r * .6, 60 * i + 30), r * .22), 'ink')
    k.on(ell(0, 0, r * .17), 'gun')


@icon('ability-storm-2')
def brass_rain():
    k = Icon('ability-storm-2')
    with k.at(0, -18, 0, .8):
        k.part(star(6, 47, 26, 2), 'red', line=3)
        k.on(star(6, 40, 22, 2), 'orange')
        for i in range(6):
            bullet(k, *polar(47, 60 * i + 32), 60 * i + 52)
        muzzle(k)
    # A heap of empty shells
    for x, y, a in ((-44, 48, -20), (44, 48, 24), (-20, 42, 70), (22, 44, -64), (0, 54, 6),):
        with k.at(x, y, a):
            k.part(box(-17, -8.5, 34, 17, 3), 'gold', lo=5, hi=3, line=3)
            k.on(box(11, -10, 10, 20, 0), 'ink')
    return k


@icon('ability-storm-3')
def crescendo():
    k = Icon('ability-storm-3')
    # The rounds get bigger all around
    for i in range(7):
        a = -150 + i * 47
        bullet(k, *polar(44 + i * 1.8, a), a + 22, .52 + i * .1)
    k.part(star(8, 36, 24, 6, 2), 'orange', line=3)
    muzzle(k, 23)
    return k


@icon('ability-storm-4')
def encirclement():
    k = Icon('ability-storm-4')
    # Two arms close around whoever is in the middle
    for s in (-1, 1):
        with k.at(0, 6, 0, s, 1):
            k.part(sweep(0, 0, 50, 95, -48, 4, 21), 'orange', lo=5, hi=4, line=3.4)
            k.part(poly([(12, -56, 2), (46, -54, 3), (36, -22, 3)]), 'orange', hi=3, line=3.4)
    with k.at(0, 16):
        muzzle(k, 23)
    bullet(k, 0, -34, -90, .95, 'red')
    return k


@icon('ability-storm-5')
def finale():
    k = Icon('ability-storm-5')
    # All of them turn around and point at the middle
    k.part(star(8, [66, 52], 38, 22.5, 2), 'soot', line=3)
    k.on(star(8, [54, 42], 30, 22.5, 2), 'soot-')
    for i in range(8):
        a = 45 * i
        bullet(k, *polar(52, a), a + 180, .74, 'red')
    k.part(ell(0, 0, 15), 'bone', line=3)
    k.on(ell(0, 0, 9), 'red+')
    return k
