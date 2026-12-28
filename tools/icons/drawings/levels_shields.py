"""Levels of the knight: Buckler, Kite Shield, Spiked Shield, Tower Shield, Shield Bash, Taunt"""
import math

from kit import Icon, box, ell, icon, poly, star, sweep

KITE = 'M0,-56C18,-56 36,-50 44,-42C48,-6 32,34 0,62C-32,34 -48,-6 -44,-42C-36,-50 -18,-56 0,-56Z'
TOWER = 'M-41,-54C-16,-63 16,-63 41,-54L41,54C16,63 -16,63 -41,54Z'
SMALL = 'M-30,-42C-14,-42 0,-46 8,-52C16,-46 28,-42 36,-42C40,-6 32,28 4,52C-22,34 -34,0 -30,-42Z'


def spot(r, a):
    return r * math.cos(math.radians(a)), r * math.sin(math.radians(a))


def ring(r, w):
    """A closed band around the middle"""
    return ell(0, 0, r + w / 2) + f'M{r - w / 2},0A{r - w / 2},{r - w / 2} 0 1 0 {w / 2 - r},0A{r - w / 2},{r - w / 2} 0 1 0 {r - w / 2},0Z'


# --- Buckler --------------------------------------------------------------------------------------------
def blade(k, x, y, rot, s=1.):
    """A sword on its way, the point up"""
    with k.at(x, y, rot, s):
        k.part(poly([(-9, 26, 2), (-9, -50, 2), (0, -68, 2), (9, -50, 2), (9, 26, 2)]), 'bone', lo=6, hi=3)
        k.part(box(-24, 22, 48, 11, 4), 'gold', lo=4)
        k.part(box(-6, 32, 12, 24, 4), 'leather', lo=3)


@icon('weapon-buckler-2')
def riposte():
    k = Icon('weapon-buckler-2')
    # The sword comes out from behind the shield before anybody can blink
    k.part(sweep(-8, 14, 66, -128, -44, 2, 20, 8), 'gold', lo=5, hi=4)
    blade(k, 28, -16, 44, .95)
    with k.at(-20, 18, -8, .8):
        k.part(ell(0, 0, 50), 'gold', lo=7, hi=4)
        k.part(ell(0, 0, 37), 'wood', lo=8)
        k.line('M-13,-50L-13,50M13,-50L13,50', clip=True)
        k.part(ell(0, 0, 18), 'gold', lo=7, hi=4)
    return k


@icon('weapon-buckler-2b')
def tortoise():
    k = Icon('weapon-buckler-2b')
    # It carries the shield on its back, and there is no way in
    for x, y, a in ((-40, 34, 24), (32, 36, -20)):
        with k.at(x, y, a):
            k.part(box(-12, -14, 24, 34, 9), 'green', lo=6, hi=3)
    k.part(poly([(-70, 30, 2), (-46, 8, 5), (-40, 26, 5)]), 'green', line=3)
    with k.at(54, 8, -8):
        k.part(ell(0, 0, 21, 18), 'green', lo=6, hi=3)
        k.part(ell(6, -6, 6.5), 'bone+', line=2.6)
        k.on(ell(8, -6, 3.2), 'ink')
        k.line('M6,8C11,9 15,7 18,3', 'ink', 3)
    k.part('M-58,24C-56,-26 -34,-52 -4,-52C26,-52 46,-26 48,24C20,34 -30,34 -58,24Z', 'gold', lo=8, hi=4)
    k.part('M-44,16C-42,-20 -26,-40 -4,-40C18,-40 32,-20 34,16C12,23 -22,23 -44,16Z', 'wood', lo=7, line=3)
    k.line('M-24,-30L-18,20M14,-30L10,20', clip=True)
    k.part(ell(-5, -10, 13), 'steel', lo=5, hi=3)
    return k


@icon('weapon-buckler-3')
def discus():
    k = Icon('weapon-buckler-3')
    # Flat through the air, with a sharp edge
    for y, r0 in ((-20, -20), (4, -30), (28, -18)):
        k.part(poly([(-66, y + 14, 2), (r0, y - 2, 2), (r0, y + 8, 2)]), 'glass', line=3)
    with k.at(20, 0, -18, 1, .72):
        k.part(star(10, 60, 47, 0), 'steel', lo=7, hi=4)
        k.part(ell(0, 0, 38), 'blue', lo=8)
        k.on(ring(27, 5), 'blue+')
        k.part(ell(0, 0, 16), 'steel', lo=6, hi=4)
    return k


@icon('weapon-buckler-3b')
def knuckleduster():
    k = Icon('weapon-buckler-3b')
    # A fist with four rings of brass right through the middle of it
    k.part(star(9, [66, 56], 40, 10, x=16, y=0), 'red', lo=0)
    with k.at(-24, 6, -6, .84):
        k.part(ell(0, 0, 50), 'steel', lo=7, hi=4)
        k.part(ell(0, 0, 37), 'wood', lo=8)
    with k.at(20, 0, -10, 1.02):
        k.part(box(-34, -20, 36, 40, 8), 'leather', lo=6, hi=3)
        for i, y in enumerate((-33, -15, 3, 21)):
            k.part(box(-14, y, 40 - abs(i - 1.2) * 4, 18, 8), 'skin', lo=4, hi=2, line=3)
        for i, y in enumerate((-35, -17, 1, 19)):
            k.part(box(14 - abs(i - 1.2) * 4, y, 17, 21, 6), 'gold', lo=4, hi=3, line=3)
    return k


@icon('weapon-buckler-4')
def echo():
    k = Icon('weapon-buckler-4')
    # A mirror, and three rings that ring on around it
    for x, r in ((38, 58), (24, 50), (10, 42)):
        k.part(sweep(x - 26, 0, r, -48, 48, 9, 9, 8), 'glass+' if x == 24 else 'glass', line=3)
    with k.at(-26, 0, -6, .92):
        k.part(ell(0, 0, 50), 'steel', lo=6, hi=4)
        k.part(ell(0, 0, 38), 'glass', lo=8)
        k.on('M-40,8L8,-40L22,-34L-34,22ZM-26,32L32,-26L36,-18L-18,36Z', 'bone+')
        for a in (0, 90, 180, 270):
            k.part(ell(*spot(44, a + 45), 5), 'gold', line=2.6)
    return k


# --- Kite shield ----------------------------------------------------------------------------------------
@icon('weapon-kite-2')
def umbrella():
    k = Icon('weapon-kite-2')
    # A shield that keeps the rain off, with a handle to match
    with k.at(rot=10):
        k.limb('M0,-20L0,46C0,64 24,64 24,46', 9, 'wood', lo=3)
        k.part('M-64,6C-62,-40 -30,-62 0,-62C30,-62 62,-40 64,6C54,-6 42,-6 32,6C22,-6 10,-6 0,6C-10,-6 -22,-6 -32,6C-42,-6 -54,-6 -64,6Z', 'blue', lo=8, hi=4)
        k.on(box(-7, -64, 14, 80, 0), 'bone+').on(box(-70, -36, 140, 12, 0), 'bone+')
        k.line('M-32,4C-30,-28 -18,-50 0,-62M32,4C30,-28 18,-50 0,-62', clip=True)
        k.part(poly([(-5, -58, 1), (0, -76, 2), (5, -58, 1)]), 'steel', line=3)
        for x, y in ((-40, 34), (-22, 54), (50, 32)):
            k.part(f'M{x},{y - 12}C{x + 8},{y} {x + 7},{y + 8} {x},{y + 8}C{x - 7},{y + 8} {x - 8},{y} {x},{y - 12}Z', 'glass', line=3)
    return k


@icon('weapon-kite-2b')
def featherweight():
    k = Icon('weapon-kite-2b')
    # It has grown a wing and is on its way up
    with k.at(20, -2, 8):
        for y, long, a in ((22, 52, 10), (6, 62, 22), (-12, 70, 34)):
            with k.at(-14, y, a):
                k.part(poly([(0, -11, 4), (-long, -9, 9), (-long + 8, 9, 7), (0, 12, 4)]), 'bone', lo=6, hi=3)
                k.line(f'M-4,0L{-long + 12},0', '-', 3, clip=True)
    with k.at(24, 4, 10, .84):
        k.part(KITE, 'bone', lo=6, hi=3)
        with k.at(0, -1, 0, .77):
            k.part(KITE, 'green', lo=9, hi=4)
        k.part(poly([(-16, 10, 2), (0, -8, 2), (16, 10, 2), (16, -4, 2), (0, -24, 2), (-16, -4, 2)]), 'bone', line=3)
    return k


@icon('weapon-kite-3')
def phalanx():
    k = Icon('weapon-kite-3')
    # Rammed into the ground up to the ankles
    for s in (-1, 1):
        with k.at(s * 30, 22, -s * 14):
            k.part(poly([(-9, -20, 2), (9, -20, 2), (3, 48, 2), (-3, 48, 2)]), 'steel', lo=4, hi=3)
    k.part(KITE, 'steel', lo=6, hi=4)
    with k.at(0, -1, 0, .77):
        k.part(KITE, 'night', lo=10, hi=4)
    k.part(box(-7, -50, 14, 96, 3), 'steel', lo=4, line=3)
    k.part(box(-34, -22, 68, 13, 3), 'steel', lo=4, line=3)
    k.part(poly([(-64, 58, 4), (-48, 40, 5), (-26, 50, 4), (-10, 38, 5), (12, 50, 4), (34, 40, 5), (52, 46, 4), (64, 60, 4), (50, 70, 5), (-50, 70, 5)]), 'leather', lo=6, hi=3)
    return k


@icon('weapon-kite-3b')
def thunder_block():
    k = Icon('weapon-kite-3b')
    # Lightning goes off right in front of it
    k.part(star(10, [68, 54], 40, 6), 'gold', lo=0)
    k.part(KITE, 'steel', lo=6, hi=4)
    with k.at(0, -1, 0, .77):
        k.part(KITE, 'night', lo=10, hi=4)
    k.part(poly([(10, -62, 2), (-30, 8, 2), (-6, 6, 2), (-16, 62, 2), (32, -14, 2), (6, -12, 2), (26, -56, 2)]), 'gold', lo=7, hi=4)
    return k


@icon('weapon-kite-4')
def lionheart():
    k = Icon('weapon-kite-4')
    k.part(KITE, 'red', lo=8, hi=3)
    with k.at(0, -8, 0, 1.12):
        # The mane is as wide as the shield
        k.part(star(13, [50, 44], 33, 14, 3), 'orange', lo=7, hi=3)
        for s in (-1, 1):
            k.part(ell(s * 21, -24, 8), 'gold', line=3)
        k.part('M0,-30C20,-30 26,-16 24,-2C22,12 14,24 0,28C-14,24 -22,12 -24,-2C-26,-16 -20,-30 0,-30Z', 'gold', lo=6, hi=4)
        for s in (-1, 1):
            k.on(poly([(s * 4, -8, 1), (s * 18, -15, 1), (s * 17, -4, 1), (s * 8, -2, 1)]), 'ink').on(ell(s * 11.5, -7, 3.4), 'red+')
        k.on(poly([(-8, 4, 2), (8, 4, 2), (0, 13, 2)]), 'ink')
        k.line('M0,12L0,19M-9,20C-4,23 4,23 9,20', 'ink', 3)
    return k


# --- Spiked shield --------------------------------------------------------------------------------------
def skull(k, s=1.25, eyes='ink'):
    with k.at(0, 0, 0, s):
        k.part('M-20,-4C-20,-28 20,-28 20,-4C20,4 17,8 12,9L12,19L-12,19L-12,9C-17,8 -20,4 -20,-4Z', 'bone', lo=5)
        k.on(ell(-8.5, -2, 5.8), eyes).on(ell(8.5, -2, 5.8), eyes)
        k.line('M-4,13L-4,22M4,13L4,22', w=2.8, clip=True)


@icon('weapon-spiked-2')
def barbs():
    k = Icon('weapon-spiked-2')
    with k.at(rot=-4):
        for i in range(6):
            with k.at(rot=i * 60 + 30):
                # Every spike is a hook that does not come out again
                k.part(poly([(-8, -36, 1), (-7, -50, 1), (-19, -45, 1), (0, -74, 1.5), (19, -45, 1), (7, -50, 1), (8, -36, 1)]), 'steel', lo=4, hi=3)
        k.part(ell(0, 0, 45), 'gun', lo=7, hi=3)
        k.part(ell(0, 0, 33), 'orange', lo=8)
        skull(k, 1.1)
    return k


@icon('weapon-spiked-2b')
def jawbreaker():
    k = Icon('weapon-spiked-2b')
    # Two jaws have a go at it, and it is the teeth that give way
    k.part(ell(0, 0, 45), 'gun', lo=8, hi=4)
    k.part(ell(0, 0, 25), 'orange', lo=7)
    for a in range(0, 360, 60):
        k.part(ell(*spot(35, a), 4.4), 'steel', line=2.6)
    for s in (-1, 1):
        with k.at(0, s * 44, 0, 1, s):
            k.part(poly([(-56, 26, 10), (-60, -10, 5), (-44, -4, 5), (44, -4, 5), (60, -10, 5), (56, 26, 10)]), 'blood', lo=6, hi=3)
            for i, x in enumerate((-40, -20, 0, 20, 40)):
                low = -18 if (i + (s > 0)) % 2 else -9
                k.part(poly([(x - 9, 2, 2), (x - 8, low, 1), (x - 2, low + 6, 1), (x + 3, low - 1, 1), (x + 8, low + 5, 1), (x + 9, 2, 2)]), 'bone', lo=3, line=3)
    return k


@icon('weapon-spiked-3')
def porcupine():
    k = Icon('weapon-spiked-3')
    # Quills all around, and the snout of the beast itself
    for i in range(14):
        with k.at(rot=i * 360 / 14):
            k.part(poly([(-11, -28, 1), (0, -70 if i % 2 else -60, 1.5), (11, -28, 1)]), 'soot', line=3)
            k.on(box(-12, -80, 24, 34, 0), 'bone+')
    k.part(ell(0, 0, 38), 'leather', lo=8, hi=3)
    k.part(ell(0, 9, 24, 21), 'skin', lo=5)
    for s in (-1, 1):
        k.part(ell(s * 14, -9, 7.5, 8.5), 'bone+', line=3)
        k.on(ell(s * 12, -8, 3.8, 4.6), 'ink')
    k.part(ell(0, 5, 8.5, 6.5), 'ink', line=1)
    k.line('M-9,18C-4,23 4,23 9,18', 'ink', 3)
    return k


@icon('weapon-spiked-3b')
def pressure_cooker():
    k = Icon('weapon-spiked-3b')
    # The needle is in the red, and the spikes are about to go
    for x, y, r in ((-46, -50, 12), (-58, -34, 9), (46, -50, 12), (58, -34, 9)):
        k.part(ell(x, y, r), 'bone', lo=4, line=3)
    for i in range(8):
        with k.at(rot=i * 45):
            k.part(poly([(-10, -36, 1), (0, -68, 1.5), (10, -36, 1)]), 'steel', lo=4, hi=3)
    k.part(ell(0, 0, 47), 'red', lo=8, hi=4)
    k.part(ell(0, 0, 33), 'bone', lo=6)
    k.on(poly([(0, 0, 0), (10, -40, 0), (50, -40, 0), (44, 12, 0)], 0), 'red+')
    k.line('M-26,4L-19,2M-20,-18L-14,-13M0,-28L0,-20M20,-18L14,-13M26,4L19,2', 'ink', 3.4)
    k.part(poly([(-5, 5, 2), (24, -17, 1), (4, 9, 2)]), 'ink', line=2)
    k.part(ell(0, 6, 7), 'gold', line=3)
    return k


@icon('weapon-spiked-4')
def maiden():
    k = Icon('weapon-spiked-4')
    # Two doors with teeth, and it glows between them
    k.part(box(-28, -46, 56, 100, 12), 'red', lo=0)
    k.on(box(-14, -60, 28, 130, 8), 'orange').on(box(-6, -60, 12, 130, 5), 'gold+')
    for s in (-1, 1):
        with k.at(s * 13, 0, s * 7, s, 1):
            for y in (-32, -8, 16, 38):
                k.part(poly([(4, y - 8, 1), (-18, y, 1.5), (4, y + 8, 1)]), 'bone', line=3)
            k.part('M2,-58C30,-56 46,-38 46,-8L46,58L2,58Z', 'gun', lo=8, hi=4)
            k.part(box(0, 26, 46, 9, 2), 'steel', line=2.6)
            k.part(poly([(12, -26, 2), (34, -20, 2), (30, -8, 2), (12, -12, 2)]), 'red', line=3)
            k.on(ell(22, -16, 3.6), 'gold+')
    return k


# --- Tower shield ---------------------------------------------------------------------------------------
@icon('weapon-tower-2')
def loophole():
    k = Icon('weapon-tower-2')
    with k.at(-10, 0, 4):
        k.part(TOWER, 'steel', lo=6, hi=3)
        k.part('M-30,-45C-12,-51 12,-51 30,-45L30,45C12,51 -12,51 -30,45Z', 'night', lo=8, hi=3)
        k.part(box(-24, -24, 48, 34, 5), 'steel', lo=5, hi=3)
        k.part(box(-16, -15, 32, 16, 3), 'ink', line=2)
        k.on(box(-16, -15, 32, 16, 3), 'gold')
    # The sword comes straight out of it
    with k.at(26, -16, -14):
        k.part(poly([(-28, -8, 1), (30, -8, 2), (50, 0, 2), (30, 8, 2), (-28, 8, 1)]), 'bone', lo=5, hi=3)
        k.line('M-26,0L30,0', '-', 3, clip=True)
    return k


@icon('weapon-tower-2b')
def plan_b():
    k = Icon('weapon-tower-2b')
    # The first one is in pieces, the second one stands there already
    with k.at(16, -6, 5, .96):
        k.part(TOWER, 'orange', lo=7, hi=4)
        k.part('M-30,-45C-12,-51 12,-51 30,-45L30,45C12,51 -12,51 -30,45Z', 'wood', lo=8, hi=3)
        k.part(box(-6, -48, 12, 96, 2), 'gold', lo=4, line=3)
        k.part(box(-32, -8, 64, 12, 2), 'gold', lo=4, line=3)
    with k.at(-26, 26, -16, .72):
        k.part(poly([(-41, -30, 4), (-22, -46, 1), (-14, -22, 1), (2, -34, 1), (12, -10, 1), (30, -18, 1), (41, 4, 2), (41, 54, 6), (0, 62, 9), (-41, 54, 6)]), 'steel', lo=7, hi=4)
        k.line('M-14,-22L-20,8L-4,22M12,-10L8,14', w=3.4, clip=True)
    with k.at(-46, -34, -30, .6):
        k.part(poly([(-22, -20, 5), (18, -24, 4), (10, 2, 1), (-4, -4, 1), (-14, 18, 1)]), 'steel', lo=5, hi=3)
    return k


@icon('weapon-tower-3')
def drawbridge():
    k = Icon('weapon-tower-3')
    with k.at(0, -4):
        # A gate that comes down on its chains
        k.part(poly([(-56, 60, 3), (-56, -46, 10), (-36, -62, 12), (36, -62, 12), (56, -46, 10), (56, 60, 3)]), 'steel', lo=7, hi=4)
        k.on(poly([(-34, 80, 0), (-34, -24, 14), (-18, -38, 14), (18, -38, 14), (34, -24, 14), (34, 80, 0)], 0), 'ink')
        for s in (-1, 1):
            for i in range(4):
                k.part(ell(s * (37 + i * 2.6), -26 + i * 17, 6.4, 8.4), 'gold', line=3)
        k.part(poly([(-32, 4, 3), (32, 4, 3), (52, 66, 4), (-52, 66, 4)]), 'wood', lo=6, hi=4)
        k.line('M-12,4L-19,66M12,4L19,66', clip=True)
        k.part(poly([(-38, 20, 2), (38, 20, 2), (41, 31, 2), (-41, 31, 2)]), 'gun', hi=3, line=3)
        k.part(poly([(-46, 46, 2), (46, 46, 2), (49, 57, 2), (-49, 57, 2)]), 'gun', hi=3, line=3)
    return k


@icon('weapon-tower-3b')
def plough():
    k = Icon('weapon-tower-3b')
    # A blade at the front, and one of them is taken along whether they like it or not
    with k.at(38, -26, 22, 1.05):
        k.part(poly([(-22, -26, 9), (22, -26, 9), (22, 24, 7), (-22, 24, 7)]), 'zombie', lo=7, hi=3)
        for x in (-9, 9):
            k.part(ell(x, -6, 8), 'bone+', line=3)
            k.on(ell(x, -6, 3.4), 'ink')
        k.part(ell(0, 13, 6, 5), 'ink', line=1)
    with k.at(-40, -14, 0, .72):
        k.part(TOWER, 'steel', lo=7, hi=4)
        k.part('M-28,-42C-12,-48 12,-48 28,-42L28,44C12,50 -12,50 -28,44Z', 'red', lo=9, hi=3)
    k.part('M-26,-44C-8,-42 -2,-30 4,-10C12,16 34,34 68,40C64,58 40,66 -26,64Z', 'gold', lo=10, hi=6)
    k.line('M-14,-32C-6,8 14,40 58,48', '-', 4, clip=True)
    return k


@icon('weapon-tower-4')
def castle():
    k = Icon('weapon-tower-4')
    # The shield is the gate of its own castle
    for s in (-1, 1):
        with k.at(s * 46, 12, 0, s, 1):
            k.part(poly([(-18, 48, 2), (-18, -32, 1), (-8, -32, 1), (-8, -20, 1), (2, -20, 1), (2, -32, 1), (12, -32, 1), (12, -20, 1), (20, -20, 1), (20, 48, 2)], 1), 'bone-', lo=5, hi=3)
            k.line('M-20,0L30,0M-20,22L30,22M4,0L4,22M12,22L12,50', w=2.6, clip=True)
    with k.at(0, 0, 0, .92):
        for x in (-28, 0, 28):
            k.part(box(x - 10, -70, 20, 26, 2), 'steel', lo=4, hi=3)
        k.part(TOWER, 'steel', lo=7, hi=4)
        k.part('M-28,-42C-12,-48 12,-48 28,-42L28,44C12,50 -12,50 -28,44Z', 'blue', lo=9, hi=3)
        k.part(poly([(-17, 14, 2), (-21, -16, 2), (-9, -5, 2), (0, -24, 2), (9, -5, 2), (21, -16, 2), (17, 14, 2)]), 'gold', lo=5, line=3)
    return k


# --- Shield Bash ----------------------------------------------------------------------------------------
def shield(k, ramp='steel', field='red'):
    """The shield of the bash, 104 high, goes to the right"""
    k.part(SMALL, ramp, lo=6, hi=4)
    with k.at(1, 0, 0, .68):
        k.part(SMALL, field, lo=8, line=3)
    k.part(ell(3, -5, 12, 13), ramp, lo=4, hi=3)


@icon('ability-bash-2')
def follow_through():
    k = Icon('ability-bash-2')
    # The sword is already on its way over the edge of the shield
    k.part(sweep(-4, 10, 62, -150, -14, 2, 26, 9), 'gold', lo=5, hi=4)
    with k.at(26, -14, 62):
        k.part(poly([(-9, 26, 2), (-9, -50, 2), (0, -68, 2), (9, -50, 2), (9, 26, 2)]), 'bone', lo=6, hi=3)
        k.part(box(-24, 22, 48, 11, 4), 'gold', lo=4)
        k.part(box(-6, 32, 12, 24, 4), 'leather', lo=3)
    with k.at(-22, 22, 8, .8):
        shield(k)
    return k


@icon('ability-bash-3')
def domino():
    k = Icon('ability-bash-3')
    # Three of them fall like the stones they are named after
    for x, rot, s in ((52, 14, .86), (26, 30, .96), (-2, 46, 1.06)):
        with k.at(x, 16, rot, s):
            k.part(box(-15, -52, 30, 78, 8), 'zombie', lo=7, hi=3)
            k.line('M-9,-38L1,-29M1,-38L-9,-29', 'ink', 4)
            k.line('M-15,-10L15,-10', 'ink', 3, clip=True)
            for dx, dy in ((-6, 2), (6, 12)):
                k.on(ell(dx, dy, 4), 'bone+')
    with k.at(-50, 6, 10, .66):
        shield(k)
    return k


@icon('ability-bash-4')
def bounce():
    k = Icon('ability-bash-4')
    # A spring between the wall and the shield
    k.part(box(44, -56, 26, 112, 3), 'rust', lo=5, hi=3)
    k.line('M44,-28L70,-28M44,0L70,0M44,28L70,28M57,-28L57,0M57,28L57,56', w=3, clip=True)
    for x in (34, 20, 6):
        k.part(ell(x, 0, 9, 34) + f'M{x - 3},0A3,25 0 1 0 {x + 3},0A3,25 0 1 0 {x - 3},0Z', 'gold', lo=3, line=3)
    with k.at(-34, 0, -8, .98):
        shield(k, 'steel', 'green')
    return k


@icon('ability-bash-5')
def siege_ram():
    k = Icon('ability-bash-5')
    # The head of a ram of iron and light, its horns as wide as a gate
    k.part(star(11, [68, 56], 42, 6), 'glass', lo=0, line=3)
    for s in (-1, 1):
        with k.at(sx=s, sy=1):
            k.part('M10,-38C44,-54 72,-26 62,8C56,30 32,32 27,14C24,2 38,-6 44,4C46,-12 34,-20 14,-12Z', 'gold', lo=7, hi=4)
            k.line('M30,-46L28,-18M52,-36L42,-14M65,-12L47,-4M60,14L45,7', '-', 3.4, clip=True)
    k.part('M0,-44C18,-44 26,-32 24,-14L15,34C13,48 -13,48 -15,34L-24,-14C-26,-32 -18,-44 0,-44Z', 'steel', lo=7, hi=4)
    for s in (-1, 1):
        k.on(poly([(s * 5, -8, 1), (s * 20, -17, 1), (s * 17, -4, 1)]), 'ink').on(ell(s * 13, -9, 2.8), 'glass+')
    k.on(ell(-6, 34, 3, 4), 'ink').on(ell(6, 34, 3, 4), 'ink')
    k.part(box(-11, -44, 22, 30, 4), 'blue', line=3)
    return k


# --- Taunt ----------------------------------------------------------------------------------------------
@icon('ability-taunt-2')
def insult():
    k = Icon('ability-taunt-2')
    # Two of them have a go at each other
    k.part(star(9, [30, 23], 14, 8, y=-30), 'red').on(star(9, [20, 15], 9, 8, y=-30), 'gold')
    for s in (-1, 1):
        with k.at(s * 33, 14, s * -10, -s, 1):
            k.part(poly([(-28, -30, 10), (24, -30, 9), (28, -4, 5), (28, 0, 3), (4, 8, 3), (28, 18, 4), (24, 32, 8), (-28, 32, 10)]), 'zombie', lo=8, hi=3)
            k.on(poly([(28, -2, 0), (6, 8, 0), (28, 19, 0)], 0), 'blood')
            for x in (14, 22):
                k.part(poly([(x - 4, 0, 1), (x + 4, -3, 1), (x + 1, 8, 1)]), 'bone+', line=2)
            k.part(ell(6, -14, 8), 'bone+', line=3)
            k.on(ell(9, -13, 3.6), 'ink')
            k.line('M-6,-28L14,-21', 'ink', 4.6)
    return k


@icon('ability-taunt-3')
def duel():
    k = Icon('ability-taunt-3')
    # The gauntlet, thrown down
    k.part(star(10, [62, 50], 34, 9, y=12), 'red', lo=0)
    with k.at(0, -2, 200, 1.1):
        k.part(poly([(-26, 56, 4), (-17, 18, 4), (17, 18, 4), (26, 56, 4)]), 'gold', lo=7, hi=4)
        k.part(poly([(-24, -20, 8), (24, -20, 8), (22, 24, 6), (-22, 24, 6)]), 'steel', lo=8, hi=4)
        for i, x in enumerate((-19, -6.5, 6.5, 19)):
            k.part(box(x - 7, -46 + abs(i - 1.5) * 4, 14, 34, 6), 'steel', lo=4, hi=2, line=3)
        with k.at(-28, -2, -34):
            k.part(box(-8, -18, 16, 34, 7), 'steel', lo=4, hi=3, line=3)
        k.line('M-22,8L22,8', '-', 3.4, clip=True)
    return k


@icon('ability-taunt-4')
def line():
    k = Icon('ability-taunt-4')
    # A breastplate that nobody gets past, with more plates coming
    for s in (-1, 1):
        with k.at(s * 44, -26, s * 18, s, 1):
            for y in (24, 10, -4):
                k.part(f'M-20,{y - 14}C4,{y - 20} 24,{y - 8} 26,{y + 14}C10,{y + 8} -6,{y + 8} -20,{y + 12}Z', 'steel', lo=5, hi=3, line=3)
    k.part('M-36,-40C-24,-46 -18,-34 0,-34C18,-34 24,-46 36,-40C44,-14 42,16 32,48C14,58 -14,58 -32,48C-42,16 -44,-14 -36,-40Z', 'steel', lo=8, hi=4)
    k.line('M0,-34L0,54M-38,18C-14,28 14,28 38,18M-35,34C-14,42 14,42 35,34', w=3, clip=True)
    k.part(poly([(-17, 10, 2), (-21, -18, 2), (-9, -7, 2), (0, -24, 2), (9, -7, 2), (21, -18, 2), (17, 10, 2)]), 'gold', lo=5, line=3)
    return k


@icon('ability-taunt-5')
def king():
    k = Icon('ability-taunt-5')
    k.part(box(-5, -66, 10, 134, 3), 'wood', lo=4)
    k.part(poly([(-46, -50, 2), (46, -50, 2), (46, 40, 2), (23, 22, 2), (0, 46, 2), (-23, 22, 2), (-46, 40, 2)]), 'violet', lo=9, hi=4)
    k.on(poly([(-46, -50, 0), (46, -50, 0), (46, -40, 0), (-46, -40, 0)], 0), 'gold')
    k.part(box(-54, -58, 108, 12, 5), 'gold', lo=4, hi=3)
    k.part(ell(0, -68, 9), 'gold', lo=3, hi=3)
    k.part(poly([(-28, 14, 3), (-34, -24, 2), (-15, -9, 2), (0, -34, 2), (15, -9, 2), (34, -24, 2), (28, 14, 3)]), 'gold', lo=6, hi=4)
    k.on(ell(0, 4, 5), 'red').on(ell(-17, 5, 3.6), 'glass').on(ell(17, 5, 3.6), 'glass')
    return k
