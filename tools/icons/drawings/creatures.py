"""Enemies and things like coins and ammunition"""
from kit import SOULFIRE, Icon, box, cartridge, ell, flame, poly, star, icon

ACID = 'green+'


def bust(k, shirt, w=52, top=92):
    """Shoulders of a normal build, w: half the width"""
    k.part(poly([(62 - w, 128, 6), (62 - w + 4, top + 12, 16), (62 - w * .4, top, 10), (62 + w * .4, top, 10), (62 + w - 4, top + 11, 16), (62 + w, 128, 6)]), shirt)
    k.lo(f'M0,121L{62 + w * .5},122L{62 + w * .62},80L140,80L140,140L0,140Z')


def eye(k, x, y, r, dx=0, dy=0, pupil=.42, c='gold+'):
    """A round eye that stands out of its socket and glows"""
    k.part(ell(x, y, r), c, line=4, solid=False)
    k.on(ell(x + dx, y + dy, r * pupil), 'ink')


def teeth(k, pts, c='bone'):
    for p in pts:
        k.part(poly(p, 2), c, line=2.6, solid=False)


@icon('enemy-walker')
def walker():
    k = Icon('enemy-walker')
    # Office clothes, the tie is still on
    bust(k, 'steel', 46)
    k.part(poly([(40, 90), (80, 90), (62, 112)], 4), 'bone')
    k.part(poly([(53, 98, 3), (70, 98, 3), (67, 107, 2), (74, 128, 2), (52, 128, 2), (57, 107, 2)]), 'red')
    with k.at(54, 50, -6, 1.1):
        # The brain shows where a corner of the head is missing
        k.part('M4,-22C0,-42 14,-52 25,-46C38,-50 49,-37 44,-24C50,-13 41,-4 30,-6Z', 'pink', lo=6, hi=4)
        k.line('M15,-36C23,-40 28,-32 23,-26', '-', 3.4)
        k.part(poly([(-44, -40, 14), (2, -40, 4), (9, -28, 3), (17, -29, 3), (21, -16, 3), (31, -18, 3), (43, -8, 5), (43, 26, 12), (28, 41, 14), (-32, 41, 16), (-44, 24, 14)]), 'zombie')
        k.lo('M27,-50C24,-10 28,10 24,25C20,35 0,36 -40,35L-40,60L60,60L60,-50Z')
        # Eyes that do not agree
        eye(k, -17, -5, 16, 4, 3)
        eye(k, 18, -2, 11, -3, -2, .46)
        # Jaw hangs open
        k.part('M-27,18C-14,14 6,14 21,19C25,27 18,38 6,38C-6,39 -22,39 -28,32C-31,27 -31,20 -27,18Z', 'blood-', line=3, solid=False)
        teeth(k, [[(-19, 15), (-7, 14), (-8, 26), (-17, 26)], [(4, 15), (16, 17), (13, 27), (6, 26)]], 'bone+')
        # Greasy hair
        k.part('M-47,-14C-54,-34 -46,-50 -32,-49C-22,-56 -6,-54 3,-45L0,-32L-12,-26L-22,-35L-37,-26Z', 'hair', lo=4)
    # A hand reaches for you, three fat fingers
    with k.at(107, 92, 10, 1.12):
        k.limb('M2,34L0,14', 20, 'steel', lo=6)
        for d in ('M-10,-4L-18,-22', 'M1,-8L3,-32', 'M11,0L24,-20'):
            k.limb(d, 14, 'zombie', hi=3, line=3.4)
        k.part(poly([(-18, -10, 8), (18, -10, 8), (14, 17, 8), (-13, 17, 8)]), 'zombie', lo=6)
    return k


@icon('enemy-runner')
def runner():
    k = Icon('enemy-runner')
    with k.at(4, 0, 0):
        bust(k, 'red', 40, 96)
        k.limb('M57,84L60,100', 24, 'zombie', lo=8)
    with k.at(56, 54, -13):
        # Hair in the wind
        k.part(poly([(-20, -46, 6), (14, -52, 5), (76, -58, 2), (52, -42, 3), (84, -34, 2), (54, -24, 3), (74, -8, 2), (30, -4, 5)]), 'rust', lo=7)
        # Long narrow head
        k.part(poly([(-38, -40, 13), (32, -40, 13), (33, 24, 10), (22, 45, 12), (-26, 45, 13), (-38, 22, 12)]), 'zombie')
        k.lo('M20,-50C18,-10 20,10 17,30C12,40 0,40 -30,39L-30,60L60,60L60,-50Z')
        # Eyes wide open
        eye(k, -20, -10, 13, -3, 1, .3, 'bone+')
        eye(k, 12, -11, 13, -3, 1, .3, 'bone+')
        # Screaming, with the tongue flapping behind
        k.part('M-29,12C-18,6 8,6 20,11C25,22 18,39 4,40C-8,41 -22,40 -27,34C-32,28 -33,16 -29,12Z', 'blood-', line=3, solid=False)
        teeth(k, [[(-24, 8), (-14, 7), (-15, 17), (-22, 17)], [(-9, 6), (1, 6), (0, 16), (-8, 16)]])
        k.part('M-10,28C6,18 24,22 38,18C52,14 60,20 70,14C74,24 66,36 54,35C40,34 28,42 12,38C0,38 -12,38 -10,28Z', 'pink', lo=6, line=3.4)
        k.line('M6,30C22,29 36,28 54,25', '-', 2.6)
        k.part('M-41,-22C-46,-44 -34,-54 -16,-53L36,-52L34,-36C22,-38 14,-30 4,-36C-6,-28 -14,-38 -22,-31C-30,-34 -34,-24 -41,-22Z', 'rust', hi=4)
        k.on(poly([(26, -49, 2), (44, -49, 2), (44, -39, 2), (26, -39, 2)], 2), 'rust', free=True)
    return k


@icon('enemy-spitter')
def spitter():
    k = Icon('enemy-spitter')
    bust(k, 'wood', 46, 94)
    with k.at(62, 52, 3):
        # Cheeks full of acid
        k.part('M-22,-42L22,-42C34,-42 38,-36 38,-24C38,-12 40,-6 48,-3C64,3 69,16 66,29C63,43 48,50 28,49L-28,49C-48,50 -63,43 -66,29C-69,16 -64,3 -48,-3C-40,-6 -38,-12 -38,-24C-38,-36 -34,-42 -22,-42Z', 'green')
        k.lo('M25,-50C23,-20 24,-6 40,4C54,14 56,24 50,32C40,42 0,42 -56,36L-70,60L80,60L80,-50Z')
        k.hi('M-58,22C-59,12 -54,5 -46,4C-41,4 -42,9 -45,10C-51,12 -52,17 -52,22C-52,27 -57,27 -58,22Z')
        k.hi('M-30,-24C-30,-32 -26,-36 -20,-36C-16,-36 -16,-32 -20,-31C-24,-30 -25,-27 -25,-23C-25,-19 -30,-19 -30,-24Z')
        eye(k, -19, -18, 10.5, 2, 2, .46)
        eye(k, 17, -18, 10.5, -2, 2, .46)
        k.line('M-33,-31L-11,-24M31,-31L9,-24', 'ink', 5)
        # The mouth is a hole, and it runs over
        k.part(ell(-1, 21, 29, 23), 'ink', line=3, solid=False)
        k.part('M-23,24C-14,17 10,17 21,24C24,36 22,46 21,58C20,66 11,66 10,58C10,54 6,53 5,58L4,76C3,85 -9,85 -10,76L-11,62C-12,56 -16,57 -17,61C-19,67 -26,64 -25,56C-24,44 -27,34 -23,24Z', ACID, line=3.4)
        k.on('M10,22L30,20L30,70L14,70C16,50 16,34 10,22ZM-2,60L8,58L8,90L-4,90Z', 'green')
        k.on(ell(-12, 32, 5, 4), 'bone+')
        teeth(k, [[(-19, 3), (-8, 0), (-10, 14)], [(6, -1), (17, 3), (9, 14)]])
    return k


@icon('enemy-bloater')
def bloater():
    k = Icon('enemy-bloater')
    # Little arms, far away from each other
    k.limb('M24,72L1,80', 19, 'violet', lo=5)
    k.limb('M104,72L127,80', 19, 'violet', lo=5)
    k.part('M64,32C98,32 116,54 116,82C116,112 94,126 64,126C34,126 12,112 12,82C12,54 30,32 64,32Z', 'violet')
    k.lo('M100,34C108,80 84,114 20,110L20,140L130,140L130,34Z')
    k.hi('M22,74C23,62 30,54 38,50C43,49 43,54 40,56C33,61 29,67 28,76C27,81 21,80 22,74Z')
    # Boils
    for x, y, r in ((36, 92, 14), (90, 78, 12), (72, 110, 9)):
        k.part(ell(x, y, r), ACID, line=4, solid=False)
        k.on(f'M{x + r * .5},{y - r * 1.2}C{x + r * .6},{y + r * .5} {x - r * .4},{y + r * .7} {x - r * 1.2},{y + r * .5}L{x},{y + r * 2}L{x + r * 2},{y}Z', 'green')
        k.on(ell(x - r * .3, y - r * .3, r * .28), 'bone+')
    with k.at(64, 34, 4, 1.12):
        k.part(poly([(-27, -26, 10), (27, -26, 10), (31, 14, 11), (20, 25, 10), (-20, 25, 10), (-31, 14, 11)]), 'violet')
        k.lo('M16,-40C18,0 20,18 -30,18L-30,40L50,40L50,-40Z')
        k.part('M-29,-14C-30,-34 -14,-33 0,-33C16,-33 30,-32 29,-14C18,-20 10,-16 2,-20C-8,-14 -18,-20 -29,-14Z', 'hair', line=3)
        eye(k, -13, -4, 10, 1.5, 2, .45)
        eye(k, 13, -4, 8.5, -1, 2, .45)
        k.part('M-13,12C-6,9 6,9 13,12C14,19 8,21 0,21C-8,21 -14,19 -13,12Z', 'blood-', line=3, solid=False)
        k.on(box(-5, 8, 7, 7, 1), 'bone')
    return k


@icon('enemy-brute')
def brute():
    k = Icon('enemy-brute')
    # Nothing but shoulders
    k.part(poly([(8, 132, 12), (4, 66, 22), (34, 44, 14), (94, 44, 14), (124, 66, 22), (120, 132, 12)]), 'zombie', lo=9)
    k.part(poly([(32, 130, 5), (24, 60, 10), (104, 60, 10), (96, 130, 5)]), 'wood', lo=7)
    # Steel plates with spikes
    for s in (-1, 1):
        with k.at(64 + s * 47, 52, s * 14, s, 1):
            for x, r in ((-8, -8), (12, 10)):
                with k.at(x, -12, r):
                    k.part(poly([(-8, 6, 2), (0, -20, 2), (8, 6, 2)]), 'steel', lo=4, line=3.2)
            k.part('M-23,14C-24,-10 -12,-18 2,-18C18,-18 26,-6 25,16C10,10 -8,10 -23,14Z', 'steel', lo=0)
        k.lo(f'M{64 + s * 47 + 6},20C{64 + s * 47 + 16},50 {64 + s * 47},62 {64 + s * 47 - 30},62L{64 + s * 47 - 30},90L{64 + s * 47 + 40},90L{64 + s * 47 + 40},20Z')
        k.on(ell(64 + s * 47, 48, 5), 'ink')
    with k.at(64, 58, 0, 1.3):
        # Small head, huge jaw
        k.part(poly([(-24, -38, 9), (24, -38, 9), (28, -2, 5), (38, 8, 9), (36, 36, 13), (-36, 36, 13), (-38, 8, 9), (-28, -2, 5)]), 'zombie')
        k.lo('M17,-50C16,-10 28,8 26,20C22,30 0,30 -40,28L-40,60L60,60L60,-50Z')
        eye(k, -14, -7, 9.5, 1.5, 1.5, .42)
        eye(k, 14, -7, 9.5, 0, 0, 0, 'bone')
        k.line('M13,0L11,8', 'blood', 3.4)
        k.part(poly([(-28, -28, 4), (-3, -17, 3), (3, -17, 3), (28, -28, 4), (28, -19, 4), (4, -10, 4), (-4, -10, 4), (-28, -19, 4)]), 'zombie-', line=3)
        k.part(poly([(-28, 11, 5), (28, 11, 5), (27, 24, 5), (-27, 24, 5)]), 'blood-', line=3, solid=False)
        teeth(k, [[(-25, 24), (-22, 0), (-12, 24)], [(25, 24), (22, 0), (12, 24)], [(-5, 24), (-4, 15), (4, 15), (5, 24)]])
        k.part('M-28,-22C-28,-42 -14,-44 0,-44C16,-44 28,-41 28,-22L20,-30L12,-25L4,-32L-6,-26L-14,-32Z', 'hair', line=3)
    return k


@icon('enemy-boss')
def boss():
    k = Icon('enemy-boss')
    # Armour with studs
    k.part(poly([(2, 84, 8), (126, 84, 8), (132, 134, 8), (-4, 134, 8)]), 'gun', lo=7)
    for x in (20, 49, 79, 108):
        k.part(ell(x, 123.5, 5), 'gold', line=3)
    with k.at(64, 56, -2):
        # A head like a crate
        k.part(poly([(-57, -54, 5), (57, -54, 5), (57, 54, 5), (-57, 54, 5)]), 'red')
        k.lo('M42,-70L42,42L-70,42L-70,70L70,70L70,-70Z')
        # Iron edge pieces
        for x, y in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            k.part(poly([(x * 61, y * 58, 5), (x * 27, y * 58, 4), (x * 30, y * 42, 4), (x * 45, y * 42, 4), (x * 45, y * 30, 4), (x * 61, y * 27, 4)]), 'gold', lo=5)
        # Glowing eyes under one long brow
        for s in (-1, 1):
            k.part(poly([(s * 6, -10, 3), (s * 40, -24, 5), (s * 40, -2, 8), (s * 14, 4, 7)]), 'gold+', line=4, solid=False)
            k.on(ell(s * 23, -7, 5.5), 'ink')
        k.part(poly([(-44, -36, 5), (-4, -20, 4), (4, -20, 4), (44, -36, 5), (43, -23, 5), (6, -5, 5), (-6, -5, 5), (-43, -23, 5)]), 'blood-', line=3)
        # Teeth like a lid that does not close
        k.part(poly([(-41, 12, 6), (41, 12, 6), (39, 42, 8), (-39, 42, 8)]), 'ink', line=3, solid=False)
        teeth(k, [[(x - 7, 11), (x + 7, 11), (x + 1, 28), (x - 1, 28)] for x in (-30, -10, 10, 30)] + [[(x - 7, 43), (x - 1, 28), (x + 1, 28), (x + 7, 43)] for x in (-20, 0, 20)])
    return k


@icon('enemy-brood')
def brood():
    k = Icon('enemy-brood')
    # A bag full of eggs, far bigger than she is
    k.part('M64,44C104,44 126,66 126,92C126,122 100,134 64,134C28,134 2,122 2,92C2,66 24,44 64,44Z', 'pink')
    k.lo('M108,42C118,84 92,122 14,114L14,146L140,146L140,42Z')
    k.hi('M12,86C13,74 20,66 28,62C33,61 33,66 30,68C23,73 19,79 18,88C17,93 11,92 12,86Z')
    for x, y, r, a in ((26, 104, 12, -14), (55, 116, 12.5, 8), (86, 112, 12.5, -8), (110, 92, 10.5, 18)):
        with k.at(x, y, a):
            k.part(ell(0, 0, r * .86, r * 1.16), 'soul', line=3.4, solid=False)
            k.on(ell(-r * .28, -r * .42, r * .24, r * .34), 'soul+')
    # Thin arms with claws that cradle it
    for s in (-1, 1):
        k.limb(f'M{64 + s * 22},70C{64 + s * 44},70 {64 + s * 50},76 {64 + s * 38},92', 10, 'plum')
    with k.at(64, 38, -4, 1.12):
        # Hair in a bun
        k.part(ell(0, -33, 14, 11), 'soot', lo=4)
        k.part(poly([(-27, -26, 10), (27, -26, 10), (30, 14, 10), (18, 26, 10), (-18, 26, 10), (-30, 14, 10)]), 'pink')
        k.lo('M16,-40C18,0 20,17 -30,17L-30,40L50,40L50,-40Z')
        k.part('M-29,0C-32,-34 -16,-34 0,-34C16,-34 32,-34 29,0C24,-14 14,-19 0,-20C-14,-19 -24,-14 -29,0Z', 'soot', line=3)
        eye(k, -12, -3, 9.5, 1, 2, .42, 'soul+')
        eye(k, 12, -3, 9.5, -1, 2, .42, 'soul+')
        # Mouth wide open
        k.part(ell(0, 15, 10, 8), 'blood-', line=3, solid=False)
        teeth(k, [[(-6, 6), (-1, 6), (-3.5, 14)], [(1, 6), (6, 6), (3.5, 14)]])
    return k


@icon('enemy-egg')
def egg():
    k = Icon('enemy-egg')
    with k.at(64, 66, 5):
        k.part('M0,-60C30,-60 46,-16 46,12C46,42 26,58 0,58C-26,58 -46,42 -46,12C-46,-16 -30,-60 0,-60Z', 'soul')
        k.lo('M24,-62C38,4 20,44 -50,34L-50,70L60,70L60,-62Z')
        k.hi('M-30,-4C-29,-22 -22,-36 -14,-42C-8,-44 -7,-37 -11,-33C-18,-25 -21,-14 -22,-3C-23,3 -30,3 -30,-4Z')
        # The first crack, and somebody who looks out of it
        k.part(poly([(-38, 2, 2), (-24, -10, 2), (-12, 2, 2), (2, -12, 2), (15, 1, 2), (28, -9, 2), (39, 3, 2), (32, 28, 4), (14, 22, 2), (2, 32, 2), (-13, 22, 2), (-32, 28, 4)]), 'ink', line=3, solid=False)
        eye(k, -14, 9, 9, 2, 1, .42, 'gold+')
        eye(k, 13, 9, 9, -1, 1, .42, 'gold+')
        k.line('M-8,-60L-2,-46L-9,-36', 'soul-', 4, clip=True)
    return k


@icon('enemy-hatchling')
def hatchling():
    k = Icon('enemy-hatchling')
    # Arms and legs are hardly there
    for s in (-1, 1):
        k.limb(f'M{64 + s * 20},112L{64 + s * 28},126', 15, 'pink', lo=4)
        k.limb(f'M{64 + s * 42},88L{64 + s * 58},70', 14, 'pink', lo=4)
    with k.at(64, 70, 4):
        k.part(poly([(-46, -34, 14), (46, -34, 14), (46, 32, 14), (32, 46, 14), (-32, 46, 14), (-46, 32, 14)]), 'pink')
        k.lo('M30,-50C32,4 24,32 -48,30L-48,60L60,60L60,-50Z')
        eye(k, -19, -1, 15, 3, 2, .42, 'gold+')
        eye(k, 19, -1, 15, -2, 2, .42, 'gold+')
        k.part('M-26,20C-10,25 10,25 26,20C26,34 14,40 0,40C-14,40 -26,34 -26,20Z', 'blood-', line=3, solid=False)
        teeth(k, [[(-19, 20), (-8, 22), (-13, 32)], [(19, 20), (8, 22), (13, 32)]])
        # Half the shell is still on top
        k.part(poly([(-50, -20, 3), (-46, -44, 16), (-22, -62, 18), (22, -62, 18), (46, -44, 16), (50, -20, 3), (34, -30, 2), (20, -16, 2), (4, -30, 2), (-12, -16, 2), (-28, -30, 2)]), 'soul', lo=7, hi=4)
    return k


@icon('enemy-digger')
def digger():
    k = Icon('enemy-digger')
    # The shovel stands behind the shoulder
    with k.at(107, 60, 9):
        k.part(box(-5, -22, 10, 92, 3), 'wood', lo=4)
        k.part('M-17,-56C-17,-48 -17,-30 -15,-22L15,-22C17,-30 17,-48 17,-56C10,-61 -10,-61 -17,-56Z', 'steel', lo=6, hi=4)
    # A coat with a high torn collar
    k.part(poly([(6, 134, 6), (10, 92, 18), (40, 74, 8), (84, 74, 8), (110, 92, 18), (114, 134, 6)]), 'gun', lo=8)
    k.part(poly([(40, 134, 3), (46, 96, 4), (74, 96, 4), (80, 134, 3)]), 'ink', line=3, solid=False)
    with k.at(60, 66, -4, 1.12):
        k.part(poly([(-31, -22, 6), (31, -22, 6), (31, 20, 9), (21, 34, 9), (-21, 34, 9), (-31, 20, 9)]), 'zombie')
        k.lo('M18,-30C20,6 16,20 -34,18L-34,50L50,50L50,-30Z')
        eye(k, -13, 0, 9, 1, 1.5, .42, 'gold+')
        eye(k, 14, 0, 9, -1, 1.5, .42, 'gold+')
        k.part(poly([(-18, 16, 4), (18, 16, 4), (15, 27, 4), (-15, 27, 4)]), 'blood-', line=3, solid=False)
        teeth(k, [[(-13, 16), (-4, 16), (-9, 24)], [(4, 16), (13, 16), (9, 24)]])
        for s in (-1, 1):
            k.part(poly([(s * 16, 44, 3), (s * 44, 36, 4), (s * 40, 6, 4), (s * 27, 26, 4)]), 'gun', lo=4)
        # The hat
        k.part('M-52,-14C-52,-24 -30,-26 0,-26C30,-26 52,-24 52,-14C52,-6 30,-9 0,-9C-30,-9 -52,-6 -52,-14Z', 'soot', lo=5)
        k.part('M-27,-22C-29,-46 -23,-57 -8,-55C-2,-54 2,-54 8,-55C23,-57 29,-46 27,-22C12,-18 -12,-18 -27,-22Z', 'soot', lo=6, hi=4)
        k.part('M-28,-23C-28,-28 -28,-31 -27.5,-34C-12,-30 12,-30 27.5,-34C28,-31 28,-28 28,-23C12,-19 -12,-19 -28,-23Z', 'gold', line=3)
    return k


# --- Things ---------------------------------------------------------------------------------------------
@icon('thing-coin')
def coin():
    k = Icon('thing-coin')
    with k.at(64, 64, -14):
        k.part(ell(8, 3, 46, 52), 'gold-')
        k.line('M42,-27L47,-25M46,-11L51,-10M47,4L52,5M45,19L50,21M39,33L44,36', 'ink', 3)
        k.part(ell(-4, 0, 45, 52), 'gold', lo=6, hi=4)
        k.part(ell(-5, 0, 31, 37), 'gold', line=3)
        k.on('M-60,60L-60,-60L60,-60L-40,30Z', '-')
        k.on(ell(-1, 4, 28, 33), 'gold')
        # A box head as its coat of arms
        k.part(poly([(-21, -18, 6), (12, -18, 6), (12, 8, 5), (5, 11, 3), (5, 21, 4), (-14, 21, 4), (-14, 11, 3), (-21, 8, 5)]), 'gold-', line=0, solid=False)
        k.on(ell(-12, -3, 5, 6), 'gold+').on(ell(4, -3, 5, 6), 'gold+')
        k.on(box(-7, 11, 4, 12, 1), 'gold+')
    return k


@icon('thing-medkit')
def medkit():
    k = Icon('thing-medkit')
    with k.at(64, 66, -4):
        k.limb('M-20,-34L-20,-46C-20,-52 -16,-54 -12,-54L12,-54C16,-54 20,-52 20,-46L20,-34', 11, 'gun', hi=2.6)
        k.part(poly([(-56, -36, 12), (56, -36, 12), (56, 42, 12), (-56, 42, 12)]), 'bone')
        k.lo('M43,-60L43,20C43,30 38,31 30,31L-70,31L-70,60L70,60L70,-60Z')
        for x in (-38, 38):
            k.part(box(x - 7, -39, 14, 20, 4), 'gun', hi=2.4, line=3)
        k.part(poly([(-10, -26, 4), (10, -26, 4), (10, -8, 1), (28, -8, 4), (28, 12, 4), (10, 12, 1), (10, 30, 4), (-10, 30, 4), (-10, 12, 1), (-28, 12, 4), (-28, -8, 4), (-10, -8, 1)]), 'green', lo=5, hi=3)
        # Somebody was in a hurry
        k.on('M-60,16C-50,14 -48,22 -42,20C-36,20 -38,28 -32,30C-28,34 -36,38 -40,44L-60,50Z', 'blood')
    return k


@icon('thing-barrel')
def barrel():
    k = Icon('thing-barrel')
    with k.at(64, 66, 4):
        k.part('M-40,-46L40,-46L40,46C40,58 -40,58 -40,46Z', 'red')
        k.lo('M18,-60L18,70L60,70L60,-60Z')
        k.hi(box(-33, -30, 7, 74, 3))
        for y in (-16, 28):
            k.part(f'M-44,{y}C-20,{y + 9} 20,{y + 9} 44,{y}L44,{y + 9}C20,{y + 19} -20,{y + 19} -44,{y + 9}Z', 'red', line=3)
            k.lo(f'M20,{y - 10}L60,{y - 10}L60,{y + 30}L20,{y + 30}Z')
        k.part(ell(0, -46, 43, 13), 'red', lo=0)
        k.on(ell(2, -44, 33, 7.5), '-')
        k.part(ell(16, -45, 8, 4), 'ink', line=0, solid=False)
        # Warning sign
        k.part(poly([(0, -14, 5), (29, 36, 6), (-29, 36, 6)]), 'gold', line=3.6)
        k.on('M1,2C9,10 13,17 11,24C9,30 -8,31 -10,24C-12,18 -6,16 -6,10C-3,11 -2,13 -1,15C1,11 2,8 1,2Z', 'ink')
    return k


# --- Ammunition: shown at 14 px, so two or three colours and nothing else -----------------------------------
@icon('ammo-magazine')
def magazine():
    k = Icon('ammo-magazine')
    with k.at(64, 64, 3):
        k.part('M-24,-34L-24,-46C-24,-54 -18,-58 -10,-58L10,-58C24,-57 32,-50 34,-34Z', 'gold', lo=7, hi=4)
        k.part('M-37,-38L37,-38C37,-12 42,10 54,34C56,38 54,41 51,43L2,62C-2,64 -6,62 -8,58C-28,28 -37,-2 -37,-38Z', 'steel', lo=11, hi=6)
        # Rounds behind a slot in the side
        k.limb('M0,-16C1,4 6,20 15,36', 20, 'gold', line=5, solid=False)
        k.line('M-8,-3L10,-5M-2,17L16,11', 'ink', 5, clip=True)
    return k


@icon('ammo-shells')
def shells():
    k = Icon('ammo-shells')
    with k.at(64, 64, 8):
        k.part(box(-25, -52, 50, 80, 8), 'red', lo=13, hi=7)
        k.part(box(-29, 18, 58, 34, 6), 'gold', lo=12, hi=6)
    return k


@icon('ammo-rounds')
def rounds():
    k = Icon('ammo-rounds')
    with k.at(64, 64, 8):
        cartridge(k, 0, 54, 42, 112, 'orange', 3)
        k.line('M-21,42L21,42', 'ink', 5)
    return k


@icon('ammo-grenades')
def grenades():
    k = Icon('ammo-grenades')
    k.limb('M66,20C92,14 106,30 104,56', 11, 'steel', lo=3)
    k.part(ell(58, 78, 42), 'green', lo=14, hi=7)
    k.part(box(42, 16, 34, 26, 6), 'steel', lo=8, hi=4)
    return k


@icon('ammo-tank')
def tank():
    k = Icon('ammo-tank')
    k.part(box(52, 8, 24, 24, 5), 'steel', lo=7)
    k.part(box(30, 28, 68, 92, 24), 'orange', lo=15, hi=7)
    k.part(ell(64, 78, 1), 'ink', line=0, solid=False)
    k.part('M66,50C84,68 88,78 84,92C78,106 50,106 45,92C41,80 50,76 52,64C57,67 59,70 60,74C65,68 68,60 66,50Z', 'gold+', line=0, solid=False)
    return k


@icon('ammo-belt')
def belt():
    k = Icon('ammo-belt')
    with k.at(64, 64, -6):
        for x in (-38, 0, 38):
            cartridge(k, x, 48, 30, 100, 'orange', 2)
        k.part(box(-60, 4, 120, 20, 5), 'gun', hi=5)
    return k


@icon('ammo-blades')
def blades():
    k = Icon('ammo-blades')
    with k.at(64, 64, 14):
        k.part(star(4, 62, 24, -90, 3), 'steel+')
        for a in range(4):  # one ground edge per point
            with k.at(rot=a * 90):
                k.on('M0,0L0,-80L24,-24Z', 'steel' if a in (0, 3) else 'steel-')
        k.part(ell(0, 0, 10), 'ink', line=3)
    return k


@icon('ammo-bottles')
def bottles():
    k = Icon('ammo-bottles')
    with k.at(64, 64, 8):
        flame(k, 0, -28, 0, .95, False)
        k.part('M-14,-24L14,-24L14,-12C14,-2 36,2 36,20L36,50C36,60 32,64 22,64L-22,64C-32,64 -36,60 -36,50L-36,20C-36,2 -14,-2 -14,-12Z', 'green', lo=11, hi=6)
        k.part(box(-19, -28, 38, 14, 4), 'bone', lo=5)
    return k


@icon('ammo-traps')
def traps():
    k = Icon('ammo-traps')
    for x, h in ((28, 74), (100, 74), (64, 98)):
        with k.at(x, 92):
            k.part(f'M-21,6L0,{-h}L21,6Z', 'steel+')
            k.on(f'M3,{-h - 9}L4,20L60,20L60,{-h}Z', 'steel')
    k.part(box(4, 90, 120, 28, 8), 'rust', lo=9, hi=5)
    return k


@icon('ammo-mana')
def mana():
    k = Icon('ammo-mana')
    flame(k, 64, 64, 0, 1.3, False, SOULFIRE)
    return k
