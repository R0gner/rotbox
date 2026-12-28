"""Levels of the blades, the thrown weapons, vanish and clone"""
from kit import Icon, box, ell, icon, poly, star, sweep
from drawings.specials import ninja


def flower(k, x, y, s=1.0):
    with k.at(x, y, 0, s):
        k.part(''.join(ell(*p, 7.6) for p in ((0, -9), (8.6, -2.8), (5.3, 7.3), (-5.3, 7.3), (-8.6, -2.8))), 'pink', lo=3, line=3, merge=True)
        k.on(ell(0, 0, 4.4), 'gold+')


def leaf(k, x, y, turn, s=1.0, ramp='green'):
    with k.at(x, y, turn, s):
        k.part('M-20,0C-10,-15 10,-15 22,0C10,15 -10,15 -20,0Z', ramp, lo=5, hi=2, line=3).line('M-14,0L14,0', ramp + '-', 2.6)


def grip(k, ramp='wood', band='bone'):
    k.part('M-70,-9C-62,-13 -54,-8 -46,-9L-22,-13.5L-18,-10L-18,11L-22,14L-46,10C-54,10 -58,20 -68,19C-75,17 -76,-5 -70,-9Z', ramp, lo=6)
    for x in (-56, -43, -30):
        k.on(poly([(x - 3, -20), (x + 4, -20), (x, 22), (x - 7, 22)], 1), band)


HEART = 'M0,30C-14,18 -34,6 -34,-12C-34,-30 -10,-34 0,-16C10,-34 34,-30 34,-12C34,6 14,18 0,30Z'
BLADE = 'M-24,-12L46,-20L62,-21C70,-10 78,-6 86,2C82,17 66,26 50,25L24,20C6,17 -10,14 -24,13Z'


def machete(k, handle='wood', band='bone', ramp='steel'):
    k.part(BLADE, ramp).on('M-30,8C0,9 24,14 44,17.5C60,18 70,10 77,-8L100,0L80,50L-30,50Z', '+').hi('M-15,-8L44,-16L44,-11L-15,-3Z')
    grip(k, handle, band)


# --- Machete --------------------------------------------------------------------------------------------
@icon('weapon-machete-2')
def path_cutter():
    k = Icon('weapon-machete-2')
    leaf(k, -26, -36, 40, 1.15)
    leaf(k, 44, 40, -20, 1.1)
    with k.at(rot=-46):
        k.part('M-24,-12L46,-20L62,-21C70,-10 78,-6 86,2C82,17 66,26 50,25L24,20C6,17 -10,14 -24,13Z', 'steel')
        k.on('M-30,8C0,9 24,14 44,17.5C60,18 70,10 77,-8L100,0L80,50L-30,50Z', '+').hi('M-15,-8L44,-16L44,-11L-15,-3Z')
        k.part('M-62,10C-72,26 -62,36 -76,48L-66,50C-52,40 -58,26 -50,12Z', 'green', lo=4, line=3)
        grip(k, 'green', 'green+')
    return k


@icon('weapon-machete-2b')
def quality_time():
    k = Icon('weapon-machete-2b')
    # Only the two of them
    with k.at(rot=-46):
        machete(k, 'red', 'pink+')
    with k.at(26, 32, -10, 1.0):
        k.part(HEART, 'pink', lo=6, hi=3)
    return k


@icon('weapon-machete-3')
def disarming():
    k = Icon('weapon-machete-3')
    # An arm that nobody bites with any more
    with k.at(rot=-46):
        machete(k, 'rust', 'gold')
    with k.at(20, 28, 40):
        k.part('M-34,-11L12,-10C18,-20 26,-22 30,-16L42,-15C50,-12 50,-6 44,-5L48,-2C52,3 48,8 42,7L42,12C36,17 24,16 14,11L-34,12Z', 'zombie', lo=7, hi=3)
        k.part(poly([(-46, -14, 3), (-28, -14, 2), (-28, 15, 2), (-46, 15, 3)]), 'blood', lo=4, line=3)
        k.part(ell(-46, 0, 5, 7), 'bone', lo=2, line=3)
    return k


@icon('weapon-machete-3b')
def bulk_discount():
    k = Icon('weapon-machete-3b')
    with k.at(rot=-46):
        machete(k, 'soot', 'gold')
    # A price tag
    with k.at(20, 26, 24):
        k.part(poly([(-44, 0, 5), (-24, -25, 5), (38, -25, 5), (38, 25, 5), (-24, 25, 5)]), 'gold', lo=6, hi=3)
        k.part(ell(-27, 0, 5.4), 'ink', line=1)
        k.line('M20,-15L-6,15', 'ink', 6.4).on(ell(-8, -9, 7.4), 'red').on(ell(23, 9, 7.4), 'red')
    return k


@icon('weapon-machete-4')
def jungle_king():
    k = Icon('weapon-machete-4')
    # A crown of leaves around the black blade
    for x, y, a in ((-46, -28, 60), (-22, -50, 35), (46, 26, 65), (24, 50, 40)):
        leaf(k, x, y, a, 1.05)
    with k.at(rot=-46):
        k.part(poly([(-24, -14, 1), (-8, -16, 1), (4, -36, 2), (16, -18, 2), (52, -30, 4), (72, -22, 5), (96, 0, 2), (78, 28, 6), (48, 29, 6), (-24, 17, 1)]), 'soot')
        k.on('M-30,9C10,11 30,15 48,16C64,15 78,6 92,-20L120,0L90,50L-30,50Z', 'green+').hi('M-12,-10L56,-22L56,-17L-12,-5Z')
        grip(k, 'gun', 'green')
        k.part(ell(-16, 1, 9), 'gold', lo=4, line=3)
    return k


# --- Katana ---------------------------------------------------------------------------------------------
def katana(k, wrap, gem, guard, edge='bone+'):
    k.part('M-22,-10C14,-9 54,-13 92,-32C87,-8 54,14 -22,15Z', 'steel')
    k.on('M-30,5C-10,3 -4,7 8,4C20,0 28,4 40,0C54,-5 66,-7 96,-36L110,40L-30,40Z', edge).hi('M-14,-5C14,-4 44,-7 68,-16L68,-12C44,-2 14,0 -14,0Z')
    k.part(poly([(-86, 0, 4), (-32, -9, 2), (-32, 13, 2), (-83, 21, 4)]), wrap, lo=6)
    for x, y in ((-73, 8.8), (-58, 6.4), (-43, 4)):
        k.on(poly([(x - 6.4, y), (x, y - 7), (x + 6.4, y), (x, y + 7)], .5), gem)
    k.part(poly([(-35, -21), (-22, -21), (-21, 25), (-34, 25)], 6), guard, lo=5, hi=3)


@icon('weapon-katana-2')
def paper_cut():
    k = Icon('weapon-katana-2')
    # A sheet, cut in two
    with k.at(-12, -10, -10):
        k.part(poly([(-40, -46, 3), (34, -46, 3), (34, -22, 1), (-40, 32, 1)]), 'pale', lo=6, hi=3)
        k.line('M-28,-30L16,-30M-28,-12L0,-12', 'ink', 4.4)
    with k.at(14, 16, 2):
        k.part(poly([(38, -34, 1), (38, 44, 3), (-38, 44, 3), (-38, 22, 1)]), 'pale', lo=6, hi=3)
        k.line('M-4,28L26,28M12,12L26,12', 'ink', 4.4)
    with k.at(4, 0, -36, 1.04):
        katana(k, 'red', 'gold+', 'gold', 'red+')
    return k


@icon('weapon-katana-2b')
def chop_chop():
    k = Icon('weapon-katana-2b')
    # Slices of a carrot, cut in no time
    with k.at(4, 34, 0):
        k.part('M-64,2C-60,-10 -46,-14 -34,-15L-34,17C-48,16 -60,12 -64,2Z', 'orange', lo=6)
        for x in (-16, 10, 36):
            k.part(ell(x, 0, 11, 18), 'orange', lo=5, line=3.2).on(ell(x - 2, 0, 5, 10), 'gold+')
    for y, a in ((-6, 0), (8, 0)):
        k.line(f'M{-58},{y - 44}L{-24},{y - 46}', 'orange', 6)
    with k.at(2, -18, -28, .98):
        katana(k, 'rust', 'gold+', 'gold')
    return k


@icon('weapon-katana-3')
def horizon():
    k = Icon('weapon-katana-3')
    # The sun behind a blade that is the horizon
    k.part('M-46,14A46,46 0 0 1 46,14Z', 'orange', lo=7, hi=4).on('M-30,14A30,30 0 0 1 30,14Z', 'gold+')
    for a in (-150, -120, -90, -60, -30):
        with k.at(0, 14, a):
            k.part(poly([(53, -5, 2), (70, 0, 2), (53, 5, 2)]), 'gold', lo=2, line=3)
    k.line('M-34,46L30,46M-16,58L14,58', 'gold', 6)
    with k.at(0, 20, 8, .86):
        katana(k, 'night', 'gold', 'gold')
    return k


@icon('weapon-katana-3b')
def rear_view():
    k = Icon('weapon-katana-3b')
    # Who is behind can be seen in the mirror
    with k.at(-4, 10, -45, .98):
        katana(k, 'night', 'blue+', 'blue')
    with k.at(4, -20, -6):
        k.part(box(-6, -48, 12, 26, 3), 'gun', lo=4, line=3)
        k.part(box(-58, -28, 116, 56, 20), 'gun', lo=6, hi=3)
        k.part(box(-48, -19, 96, 38, 13), 'glass', line=3)
        k.on('M-20,30C-20,-14 20,-14 20,30Z', 'zombie').on(ell(-8, 6, 5), 'bone+').on(ell(8, 6, 5), 'bone+').on(ell(-7, 7, 2.2), 'ink').on(ell(9, 7, 2.2), 'ink')
        k.hi('M-42,4L-26,-15L-18,-15L-38,10Z')
    return k


@icon('weapon-katana-4')
def petals():
    k = Icon('weapon-katana-4')
    for r, a in ((58, 20), (58, 200)):
        k.part(sweep(0, 0, r, a, a + 62, 2, 12), 'pink', line=3)
    with k.at(rot=-45):
        katana(k, 'plum', 'pink+', 'pink', 'pink+')
    flower(k, -24, -34, 1.35)
    flower(k, 34, 36, 1.2)
    flower(k, 14, -4, .95)
    return k


# --- Shuriken -------------------------------------------------------------------------------------------
def shuriken(k, n, out, inner, ramp, hole=11):
    pts = []
    from kit import polar
    for i in range(n):
        pts += [(*polar(out, 360 * i / n), 2), (*polar(inner, 360 * i / n + 270 / n), 4)]
    k.part(poly(pts), ramp)
    for i in range(n):
        x, y = polar(out + 12, 360 * i / n)
        a, b = polar(inner, 360 * i / n + 270 / n)
        k.on(f'M0,0L{x},{y}L{a},{b}Z', '-' if i * 360 / n < 170 else '+')
    k.part(ell(0, 0, hole), 'gun', line=3.4).on(ell(0, 0, hole / 2), 'ink')


@icon('weapon-shuriken-2')
def returns():
    k = Icon('weapon-shuriken-2')
    # A red bow leads back
    k.part('M-62,34C-50,64 14,72 46,30L56,40L62,4L28,12L36,20C12,48 -30,44 -44,24Z', 'red', lo=5, hi=2)
    with k.at(-4, -12, 14):
        shuriken(k, 4, 52, 20, 'steel')
        k.part(ell(0, 0, 15), 'red', lo=5, line=3.4).on(ell(0, 0, 6), 'ink')
    return k


@icon('weapon-shuriken-2b')
def pinball():
    k = Icon('weapon-shuriken-2b')
    # Off one bumper to the next
    k.line('M-52,54L-34,-34L40,-22L4,34', 'ink', 12).line('M-52,54L-34,-34L40,-22L4,34', 'gold+', 5.6)
    for x, y, c in ((-34, -40, 'pink'), (44, -26, 'blue')):
        k.part(ell(x, y, 23), c, lo=6, hi=3).part(ell(x, y, 11), 'bone+', lo=3, line=3)
    with k.at(8, 34, 20):
        shuriken(k, 4, 38, 15, 'steel', 9)
    return k


@icon('weapon-shuriken-3')
def chart():
    k = Icon('weapon-shuriken-3')
    with k.at(-36, 38, 10):
        shuriken(k, 6, 24, 11, 'gold', 5)
    with k.at(42, 36, 30):
        shuriken(k, 6, 24, 11, 'gold', 5)
    with k.at(2, -14, 0):
        shuriken(k, 6, 52, 25, 'gold')
    return k


@icon('weapon-shuriken-3b')
def circular_saw():
    k = Icon('weapon-shuriken-3b')
    # Teeth all around, and sparks where it cuts
    from kit import polar
    pts = []
    for i in range(14):
        pts += [(*polar(62, 360 * i / 14 + 16), 1), (*polar(46, 360 * i / 14 + 20), 2)]
    k.part(poly(pts), 'steel', lo=8, hi=4)
    k.on(ell(0, 0, 36), '-')
    with k.at(rot=12):
        shuriken(k, 4, 38, 15, 'orange', 9)
    for a in (52, 74, 30):
        x, y = polar(66, a)
        k.part(star(4, 10, 4, a, 1, x=x, y=y), 'gold+', line=3)
    return k


@icon('weapon-shuriken-4')
def constellation():
    k = Icon('weapon-shuriken-4')
    k.line('M-50,36L-28,-44L44,-34L52,38L-50,36', 'ink', 13).line('M-50,36L-28,-44L44,-34L52,38L-50,36', 'blue+', 6)
    for x, y in ((-50, 36), (-28, -44), (44, -34), (52, 38)):
        k.part(star(4, 18, 6, 0, 1, x=x, y=y), 'glass+', line=3)
    with k.at(2, 0, 8):
        shuriken(k, 8, 44, 24, 'blue', 10)
        k.on(ell(0, 0, 5), 'glass+')
    return k


# --- Kunai ----------------------------------------------------------------------------------------------
KNIFE = [(0, -72, 2), (20, -24, 5), (8, 0, 3), (-8, 0, 3), (-20, -24, 5)]


def knife(k, wrap='red', ramp='steel'):
    k.part('M0,30A13,13 0 1 1 -.1,30ZM0,37A6,6 0 1 0 .1,37Z', ramp, lo=3)
    k.part(box(-7.5, -6, 15, 40, 3), wrap, lo=5).line('M-8,7L8,2M-8,18L8,13M-8,29L8,24', 'ink', 2.8, clip=True)
    k.part(poly(KNIFE), ramp).lo('M0,-90L40,-24L8,4L0,4Z').hi('M0,-90L-8,-24L0,4L-40,-24Z')


def paper(k, x, y, turn, ramp='bone', s=1.0):
    with k.at(x, y, turn, s):
        k.part(poly([(-15, -4, 2), (15, -4, 2), (17, 46, 2), (0, 40, 2), (-15, 47, 2)]), ramp, lo=5, line=3)
        k.line('M-7,8L8,8M0,2L0,34M-8,20L8,24', 'red', 5)


@icon('weapon-kunai-2')
def thumbtack():
    k = Icon('weapon-kunai-2')
    # A tack with the tip of a knife
    with k.at(4, 0, 38):
        k.part(poly([(-9, 0, 2), (9, 0, 2), (18, 26, 4), (0, 70, 2), (-18, 26, 4)]), 'steel', lo=7, hi=3)
        k.part(poly([(-15, -30, 3), (15, -30, 3), (20, 0, 4), (-20, 0, 4)]), 'red', lo=6, hi=3)
        k.part(ell(0, 2, 30, 11), 'red', lo=5, hi=3)
        k.part(ell(0, -38, 38, 17), 'red', lo=7, hi=4)
        k.hi('M-26,-42C-18,-50 -6,-51 4,-50L4,-46C-8,-46 -16,-44 -22,-38Z')
    return k


@icon('weapon-kunai-2b')
def money_back():
    k = Icon('weapon-kunai-2b')
    with k.at(-8, -6, 42, 1.0):
        with k.at(sx=1.15):
            knife(k, 'green')
    # A coin, and an arrow that leads back
    k.part(ell(32, 32, 28), 'gold', lo=6, hi=3).part(ell(32, 32, 18), 'gold+', lo=3, line=3)
    k.line('M39,24C30,18 24,25 28,30C32,34 40,32 38,39C35,46 26,43 24,39M32,17L32,48', 'ink', 4.6)
    return k


@icon('weapon-kunai-3')
def firecracker():
    k = Icon('weapon-kunai-3')
    # A cracker is tied to it, and the fuse burns
    with k.at(-12, 4, 42):
        with k.at(sx=1.15):
            knife(k)
    with k.at(16, 18, 24):
        k.part(box(-17, -24, 34, 58, 5), 'red', lo=8, hi=4)
        k.on(box(-24, -14, 48, 8, 0), 'gold').on(box(-24, 18, 48, 8, 0), 'gold')
        k.line('M0,-24C0,-38 10,-36 14,-46', 'ink', 9).line('M0,-24C0,-38 10,-36 14,-46', 'bone', 4)
        k.part(star(8, [22, 15], 9, 8, x=17, y=-52), 'orange', line=3).on(star(8, [13, 9], 5, 8, x=17, y=-52), 'gold+')
    return k


@icon('weapon-kunai-3b')
def coffin_nail():
    k = Icon('weapon-kunai-3b')
    # The last nail of a coffin
    with k.at(-6, 8, 14):
        k.part(poly([(-20, -58, 3), (20, -58, 3), (40, -26, 3), (24, 56, 3), (-24, 56, 3), (-40, -26, 3)]), 'wood', lo=8, hi=4)
        k.on(poly([(-13, -47, 2), (13, -47, 2), (28, -24, 2), (16, 45, 2), (-16, 45, 2), (-28, -24, 2)]), 'wood-')
    with k.at(16, -14, 214, .95):
        with k.at(sx=1.1):
            knife(k, 'violet')
    return k


@icon('weapon-kunai-4')
def dandelion():
    k = Icon('weapon-kunai-4')
    # Every seed is a small knife
    from kit import polar
    k.part('M-4,6C-2,28 -8,46 -18,66L-9,68C2,48 6,28 5,6Z', 'green', lo=3, line=3)
    leaf(k, 12, 54, -28, .7)
    for i in range(9):
        a = 360 * i / 9 - 90
        x, y = polar(14, a)
        with k.at(x, y - 10, a + 90):
            k.part(poly([(0, -46, 1), (10, -24, 3), (4, -10, 1), (4, 2, 1), (-4, 2, 1), (-4, -10, 1), (-10, -24, 3)]), 'gold' if i % 2 else 'bone', lo=3, line=3)
    k.part(ell(0, -10, 15), 'gold', lo=5, hi=3)
    return k


# --- Axe ------------------------------------------------------------------------------------------------
def axe(k, handle='wood', head='steel', edge='steel+', wrap='red'):
    k.part('M-6,-52L7,-52C7,-20 6,10 12,48C13,56 9,60 2,60L-6,60C-12,59 -13,54 -11,48C-6,20 -6,-10 -6,-52Z', handle, lo=5)
    k.part(poly([(-10, 24, 3), (9, 24, 3), (12, 46, 3), (-12, 46, 3)]), wrap, lo=6)
    k.part(poly([(-8, -46, 3), (-8, -26, 3), (-30, -33, 2)]), 'gun', lo=5)
    k.part('M-10,-50L10,-50C20,-51 28,-56 36,-66C54,-46 56,-14 38,10C32,-6 24,-18 10,-20L-10,-20C-12,-20 -13,-21 -13,-23L-13,-47C-13,-49 -12,-50 -10,-50Z', head, lo=7)
    k.on('M24,-80C39,-50 39,-20 24,16L80,16L80,-80Z', edge)
    k.part(ell(-1, -34, 5), 'gun', line=2.8)


@icon('weapon-axe-2')
def egg_hunt():
    k = Icon('weapon-axe-2')
    with k.at(-8, -6, 38):
        axe(k, wrap='gold')
    # Found in the grass
    with k.at(26, 30, 16):
        k.part('M0,-32C17,-32 27,-6 27,8C27,24 15,32 0,32C-15,32 -27,24 -27,8C-27,-6 -17,-32 0,-32Z', 'pink', lo=7, hi=4)
        k.on('M-40,-6L-20,4L-10,-6L0,4L10,-6L20,4L40,-6L40,6L20,16L10,6L0,16L-10,6L-20,16L-40,6Z', 'gold+')
    k.part(poly([(-26, 66, 2), (-22, 50, 1), (-14, 58, 1), (-4, 46, 1), (4, 58, 1), (16, 50, 1), (24, 58, 1), (36, 46, 1), (42, 58, 1), (54, 50, 1), (58, 66, 2)]), 'green', lo=4, line=3)
    return k


@icon('weapon-axe-2b')
def cartwheel():
    k = Icon('weapon-axe-2b')
    # Over and over along the ground
    k.part(sweep(0, -2, 57, 150, 262, 3, 17), 'blue', lo=4, line=3)
    k.part(sweep(0, -2, 57, -30, 82, 3, 17), 'blue', lo=4, line=3)
    with k.at(-4, -2, 40, .92):
        axe(k, wrap='blue')
    return k


@icon('weapon-axe-3')
def empty_pockets():
    k = Icon('weapon-axe-3')
    with k.at(4, -10, 40, .98):
        axe(k, 'soot', 'red', 'gold', 'orange')
    # The pocket is turned inside out
    k.part(poly([(-60, 4, 4), (14, 4, 4), (14, 30, 4), (-60, 30, 4)]), 'blue', lo=7, hi=3)
    k.line('M-54,11L8,11', 'gold+', 3.4)
    k.part('M-46,24L0,24C4,42 0,60 -8,66C-16,58 -20,58 -26,66C-34,58 -38,58 -44,62C-52,50 -50,36 -46,24Z', 'bone', lo=7, hi=3)
    k.line('M-34,34L-35,50M-22,34L-22,52M-10,34L-9,50', 'bone-', 3)
    return k


@icon('weapon-axe-3b')
def belly_flop():
    k = Icon('weapon-axe-3b')
    # Flat into the water
    with k.at(2, -18, 84, .9):
        axe(k, wrap='blue')
    k.part('M-64,40C-60,22 -54,10 -58,-6C-44,4 -38,16 -34,26C-26,18 -24,8 -28,-2C-12,8 -8,18 -4,26C4,20 14,8 26,2C22,12 24,20 32,26C38,14 46,4 60,-6C54,10 60,24 64,40C52,64 -52,64 -64,40Z', 'glass', lo=9, hi=4)
    k.on('M-50,42C-36,34 -24,50 -8,42C8,34 22,50 48,40L48,47C22,57 8,42 -8,50C-24,57 -36,42 -50,49Z', 'glass+')
    return k


@icon('weapon-axe-4')
def ragnarok():
    k = Icon('weapon-axe-4')
    with k.at(rot=42):
        k.part('M-7,-52L8,-52C8,-20 7,10 13,52C14,60 9,64 2,64L-6,64C-12,63 -14,58 -12,52C-7,20 -7,-10 -7,-52Z', 'night', lo=5)
        k.part(poly([(-10, 26, 3), (10, 26, 3), (13, 46, 3), (-12, 46, 3)]), 'gold', lo=5)
        # Two blades of ice
        for s in (-1, 1):
            with k.at(0, -28, 0, s, 1):
                k.part(poly([(0, -16, 2), (22, -20, 2), (34, -46, 2), (44, -28, 2), (58, -30, 2), (54, -8, 2), (64, 8, 2), (48, 14, 2), (42, 36, 2), (22, 14, 2), (0, 12, 2)]), 'glass', lo=7)
                k.on(poly([(40, -60), (80, -60), (80, 50), (44, 50), (42, 14), (46, -6)], 1), 'glass+')
        k.part(ell(0, -30, 13), 'blue', lo=5, line=3.4).on(ell(-3, -33, 4.5), 'glass+')
    return k


# --- Fuma -----------------------------------------------------------------------------------------------
def fuma(k, dark, light, hub, bright=None):
    for a in range(4):
        with k.at(rot=a * 90):
            k.part('M-9,-6C-19,-26 -16,-54 16,-69C11,-54 14,-43 24,-32C26,-26 18,-14 9,-6Z', dark)
            k.on('M-9,0C-10,-28 -4,-46 20,-74L-30,-74L-30,0Z', (bright or light) if a in (0, 3) else light)
    k.part(ell(0, 0, 20), hub, lo=6, hi=3).part(ell(0, 0, 9), 'ink', line=3)


@icon('weapon-fuma-2')
def blender():
    k = Icon('weapon-fuma-2')
    # What stands in there cuts everything
    k.part(box(-30, 34, 60, 32, 6), 'red', lo=7, hi=3)
    k.part(ell(0, 50, 9), 'bone+', lo=3, line=3).line('M0,50L4,44', 'ink', 3)
    k.part('M34,-34C62,-36 62,16 28,16L28,6C46,6 48,-24 34,-23Z', 'gun', lo=3, line=3)
    k.part(poly([(-42, -52, 4), (42, -52, 4), (28, 36, 4), (-28, 36, 4)]), 'glass', lo=7, hi=4)
    with k.at(0, -6, 22, .5):
        fuma(k, 'night', 'blue', 'blue', 'steel')
    k.part(box(-46, -66, 92, 15, 5), 'gun', lo=5, line=3.4)
    return k


LOOP = 'M-13,0A13,13 0 1 1 13,0A13,13 0 1 1 -13,0ZM-6,0A6,6 0 1 0 6,0A6,6 0 1 0 -6,0Z'


@icon('weapon-fuma-2b')
def yoyo():
    k = Icon('weapon-fuma-2b')
    # A string that brings it back into the hand
    with k.at(0, -66):
        k.part(LOOP, 'bone', lo=2, line=3)
    with k.at(0, 24, 45, .74):
        fuma(k, 'gun', 'red', 'red', 'orange')
    k.part(ell(0, 24, 22), 'red', lo=6, hi=3)
    k.part(poly([(-4, -54, 1), (4, -54, 1), (4, 24, 1), (-4, 24, 1)]), 'bone', lo=2, line=3)
    k.part(ell(0, 24, 9), 'gold', lo=3, line=3)
    return k


@icon('weapon-fuma-3')
def walkies():
    k = Icon('weapon-fuma-3')
    # On a leash
    with k.at(-52, -50, 0, 1.15):
        k.part(LOOP, 'orange', lo=2, line=3)
    k.part('M-57,-36C-74,20 -50,66 -8,64C18,62 24,44 22,14L12,14C13,38 8,54 -10,55C-42,56 -62,16 -48,-36Z', 'orange', lo=3, line=3)
    with k.at(17, -12, 38, .72):
        fuma(k, 'gun', 'soul', 'red', 'soul+')
    k.part(ell(17, 14, 10), 'gold', lo=3, hi=2, line=3)
    return k


@icon('weapon-fuma-3b')
def ferris_wheel():
    k = Icon('weapon-fuma-3b')
    k.part(poly([(-7, -6, 2), (7, -6, 2), (36, 66, 3), (22, 66, 3), (0, 12, 2), (-22, 66, 3), (-36, 66, 3)]), 'gun', lo=5)
    k.line('M0,-54A46,46 0 1 1 -.1,-54Z', 'ink', 12).line('M0,-54A46,46 0 1 1 -.1,-54Z', 'gold', 5.6)
    with k.at(0, -8, 22, .74):
        fuma(k, 'night', 'steel', 'gold', 'steel+')
    # A cabin on every arm
    for x, y, c in ((0, -54, 'red'), (46, -8, 'blue'), (0, 38, 'green'), (-46, -8, 'orange')):
        k.part(f'M{x - 14},{y - 4}A14,12 0 0 1 {x + 14},{y - 4}Z', 'bone', lo=2, line=3)
        k.part(poly([(x - 14, y - 3, 2), (x + 14, y - 3, 2), (x + 10, y + 13, 4), (x - 10, y + 13, 4)]), c, lo=4, line=3)
    return k


@icon('weapon-fuma-4')
def black_moon():
    k = Icon('weapon-fuma-4')
    # A black wheel in front of a pale moon
    k.part(ell(0, 0, 60), 'pale', lo=9, hi=4)
    k.on(ell(-30, -22, 8), 'pale-').on(ell(34, 26, 10), 'pale-').on(ell(36, -26, 6), 'pale-')
    with k.at(rot=20):
        with k.at(sx=.9):
            fuma(k, 'soot', 'soot-', 'bone', 'soot')
    return k


# --- Vanish ---------------------------------------------------------------------------------------------
def eyes(k, x=0, y=0, ramp='bone+', s=1.0):
    for d in (-15, 15):
        with k.at(x + d * s, y, 0, s):
            k.part(ell(0, 0, 9, 11), ramp, line=3).on(ell(2, 1, 4.4, 6), 'ink')


def cloud(k, circles, ramp, lo=8):
    k.part(''.join(ell(*c) for c in circles), ramp, lo=lo, merge=True)


@icon('ability-vanish-2')
def smoke():
    k = Icon('ability-vanish-2')
    cloud(k, ((-34, 22, 26), (0, 34, 28), (36, 22, 26), (-28, -12, 26), (28, -14, 26), (0, -32, 27), (0, 6, 34)), 'violet')
    k.hi('M-46,-14C-44,-30 -30,-34 -22,-34C-18,-50 -4,-56 6,-54L6,-47C-4,-48 -12,-42 -14,-28C-28,-28 -36,-22 -38,-12Z')
    k.part(poly([(-34, -12, 8), (34, -12, 8), (32, 16, 8), (-32, 16, 8)]), 'soot', line=3.2)
    eyes(k, 0, 2)
    return k


@icon('ability-vanish-3')
def footsteps():
    k = Icon('ability-vanish-3')
    # Three prints, and over each the blade that will fall
    for x, y, a in ((-38, 40, 12), (2, 14, 12), (40, -12, 12)):
        with k.at(x, y, a, .92):
            k.part('M-9,-8C-12,-26 8,-30 12,-12C14,-2 8,4 9,12C10,24 -6,26 -7,14C-7,6 -8,0 -9,-8Z', 'violet', lo=4, hi=2)
        with k.at(x - 4, y - 42, 180, .52):
            k.part(poly([(0, -44, 2), (15, -14, 3), (15, 16, 2), (-15, 16, 2), (-15, -14, 3)]), 'red', lo=6)
            k.part(box(-24, 14, 48, 10, 3), 'gold', lo=3).part(box(-6, 24, 12, 24, 3), 'soot', lo=3)
    return k


@icon('ability-vanish-4')
def borrowed():
    k = Icon('ability-vanish-4')
    # An hourglass with somebody hiding in it
    k.part('M-32,-46L32,-46C32,-22 10,-12 8,0C10,12 32,22 32,46L-32,46C-32,22 -10,12 -8,0C-10,-12 -32,-22 -32,-46Z', 'glass')
    k.on('M-40,46C-30,20 -8,28 0,16C8,28 30,20 40,46L40,60L-40,60Z', 'violet').on('M-22,-28L22,-28C16,-14 5,-10 0,-2C-5,-10 -16,-14 -22,-28Z', 'violet')
    for y in (-54, 46):
        k.part(box(-42, y, 84, 13, 5), 'gold', lo=5, hi=3)
    with k.at(0, -34, 0, .72):
        eyes(k)
    return k


@icon('ability-vanish-5')
def night():
    k = Icon('ability-vanish-5')
    k.part(ell(0, 0, 60), 'night', lo=10)
    k.on('M-70,18C-40,2 -20,24 0,14C24,2 40,22 70,8L70,70L-70,70Z', 'night-')
    k.part('M10,-50C-14,-46 -20,-14 2,-4C20,4 36,-6 38,-20C24,-12 8,-20 10,-50Z', 'gold', lo=4, line=3)
    for x, y, r in ((-34, -24, 9), (42, -38, 7), (-12, -44, 6)):
        k.part(star(4, r + 3, r * .36, 0, .5, x=x, y=y), 'bone+', line=2.4)
    eyes(k, 0, 32, 'red+', 1.0)
    return k


# --- Clone ----------------------------------------------------------------------------------------------
def shadow(k, glow='bone+', coat='violet'):
    ninja(k, coat, coat, False)
    for x in (-17, 13):
        k.on(poly([(x - 10, -11, 2), (x + 10, -5, 2), (x + 8, 7, 4), (x - 8, 6, 4)] if x < 0 else [(x - 10, -5, 2), (x + 10, -11, 2), (x + 8, 6, 4), (x - 8, 7, 4)]), glow, free=True)


@icon('ability-clone-2')
def boxing():
    k = Icon('ability-clone-2')
    with k.at(-22, 8, -4, .95):
        shadow(k)
    k.part(star(9, [30, 23], 14, 6, x=44, y=-26), 'gold', line=3)
    # Its fist comes along
    k.limb('M-2,52C14,40 26,18 40,-10', 20, 'violet')
    k.part(poly([(26, -30, 8), (52, -38, 8), (62, -16, 8), (38, -4, 8)]), 'violet', lo=5, hi=3).line('M36,-32L41,-20M46,-35L51,-23', 'violet-', 3)
    return k


@icon('ability-clone-3')
def gift():
    k = Icon('ability-clone-3')
    for x, y, a in ((-50, -36, 10), (50, -36, 30), (-54, 32, 40), (54, 32, 20)):
        with k.at(x, y, a, .42):
            shuriken(k, 4, 50, 19, 'steel', 9)
    k.part(star(10, [50, 40], 28, 4, y=6), 'violet', lo=6).on(star(10, [38, 30], 20, 4, y=6), 'violet+')
    # A present with a mask on it
    k.part(box(-24, -14, 48, 40, 6), 'soot', lo=6)
    k.on(box(-30, -6, 60, 15, 0), 'red').on(ell(-9, 2, 5), 'bone+').on(ell(9, 2, 5), 'bone+')
    k.part('M0,-14C-22,-34 -26,-10 0,-14C26,-10 22,-34 0,-14Z', 'red', lo=3, line=3)
    return k


@icon('ability-clone-4')
def places():
    k = Icon('ability-clone-4')
    with k.at(-36, 22, -5, .72):
        shadow(k)
    with k.at(36, -12, 5, .72):
        ninja(k, 'night', 'red', True)
        k.part(poly([(-31, -9, 6), (31, -9, 6), (31, 12, 7), (-31, 12, 7)]), 'skin', lo=6, line=3.2)
        for x in (-13, 13):
            k.on(ell(x, 1.5, 4.8, 6.8), 'ink', free=True)
    # Two ways, there and back
    k.part('M-46,-22C-40,-50 -16,-58 2,-54L0,-66L22,-48L-4,-32L-2,-42C-16,-46 -28,-38 -32,-20Z', 'gold', lo=4, line=3)
    k.part('M48,46C42,66 18,72 0,66L2,78L-20,60L6,46L4,56C16,60 30,56 34,44Z', 'gold', lo=4, line=3)
    return k


@icon('ability-clone-5')
def three():
    k = Icon('ability-clone-5')
    for x, y, a in ((-38, -10, -8), (38, -10, 8)):
        with k.at(x, y, a, .84):
            shadow(k, 'red+', 'soot')
    with k.at(0, 18, 0, 1.02):
        shadow(k, 'red+')
    return k
