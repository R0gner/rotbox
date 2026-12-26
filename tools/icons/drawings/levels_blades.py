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


@icon('weapon-machete-3')
def lopper():
    k = Icon('weapon-machete-3')
    with k.at(rot=-46):
        back = [(-24, -12, 1), (-12, -14, 1), (-4, -33, 2), (6, -16, 1), (18, -37, 2), (27, -18, 1), (39, -40, 2), (48, -20, 1), (62, -42, 2), (70, -16, 2), (90, 2, 3), (78, 24, 8), (50, 28, 8), (-24, 15, 1)]
        k.part(poly(back), 'steel').on('M-30,9C0,10 24,16 46,19C62,19 72,10 80,-8L110,0L80,50L-30,50Z', '+')
        k.on('M44,50L46,14C52,4 56,16 62,8C68,0 72,8 80,-14L110,0L90,50Z', 'blood')
        grip(k, 'rust', 'gold')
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
def clean_cut():
    k = Icon('weapon-katana-2')
    # What it has cut slides apart along one straight line
    with k.at(rot=45):
        k.part('M-6,-42L-6,-4L-44,-4C-44,-26 -28,-42 -6,-42Z'.replace('-6,', '40,').replace('-44,', '-40,').replace('-28,', '-24,'), 'zombie', lo=8)
        k.part('M-32,8L48,8C48,32 32,46 8,46C-16,46 -32,30 -32,8Z', 'zombie', lo=9)
        k.on(box(-40, 4, 100, 9, 0), 'blood')
    with k.at(rot=-45):
        katana(k, 'pale', 'blue-', 'steel')
    return k


@icon('weapon-katana-3')
def sheath():
    k = Icon('weapon-katana-3')
    # Half drawn, light where blade and sheath meet
    with k.at(rot=-45):
        with k.at(0, 0):
            k.part('M8,-15C40,-15 66,-20 94,-36C102,-34 103,-22 98,-12C70,10 40,18 8,19Z', 'red')
            k.hi('M14,-9C40,-9 62,-13 84,-24L84,-19C62,-7 40,-3 14,-3Z')
            k.part(poly([(4, -20), (20, -20), (20, 23), (4, 23)], 4), 'gold', lo=5, hi=3)
            k.part(poly([(66, -31), (78, -36), (84, 5), (72, 11)], 3), 'gold', lo=4, line=3)
        k.part('M-26,-9L6,-11L6,14L-26,13Z', 'steel').on('M-30,4L10,2L10,30L-30,30Z', 'bone+')
        k.part(poly([(-88, 0, 4), (-36, -10, 2), (-36, 14, 2), (-85, 21, 4)]), 'night', lo=6)
        for x, y in ((-75, 8.8), (-60, 6.4), (-46, 4)):
            k.on(poly([(x - 6.4, y), (x, y - 7), (x + 6.4, y), (x, y + 7)], .5), 'gold')
        k.part(poly([(-39, -22), (-26, -22), (-25, 26), (-38, 26)], 6), 'gold', lo=5, hi=3)
        k.part(star(4, [34, 24], 6, 0, 1, x=-10, y=1), 'gold+', line=3)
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
def pinned():
    k = Icon('weapon-kunai-2')
    # Two of them stick in the ground through a boot
    k.part('M-34,-8L4,-8L6,18C24,20 42,26 44,44L-34,44Z', 'leather', lo=8, hi=3)
    k.part(poly([(-44, 42), (50, 42), (54, 56), (-48, 56)], 4), 'soot', lo=5)
    with k.at(-18, 2, 192, .8):
        knife(k, 'blue')
    with k.at(26, 2, 164, .8):
        knife(k, 'blue')
    return k


@icon('weapon-kunai-3')
def seals():
    k = Icon('weapon-kunai-3')
    with k.at(rot=42):
        with k.at(sx=1.2):
            knife(k)
    paper(k, -32, 6, 14, 'bone', 1.15)
    k.part(star(8, [25, 17], 10, 8, x=36, y=38), 'orange', line=3).on(star(8, [15, 10], 6, 8, x=36, y=38), 'gold+')
    return k


@icon('weapon-kunai-4')
def thunder():
    k = Icon('weapon-kunai-4')
    k.part(poly([(-64, 0, 2), (-22, -58, 2), (-20, -22, 1), (12, -40, 2), (-28, 28, 2), (-30, 0, 1)]), 'gold', lo=5)
    k.part(poly([(66, 2, 2), (24, 62, 2), (22, 28, 1), (-8, 44, 2), (30, -24, 2), (32, 4, 1)]), 'gold', lo=5)
    with k.at(rot=42):
        for s in (-1, 1):
            k.part(poly([(s * 6, -8, 2), (s * 32, -30, 2), (s * 28, -58, 2), (s * 17, -34, 2), (s * 6, -24, 2)]), 'gold', lo=4)
        with k.at(sx=1.15):
            knife(k, 'gun', 'bone')
        with k.at(0, 6):
            k.part(box(-14, -2, 28, 22, 2), 'gold', lo=4, line=3).line('M-7,5L7,5M0,2L0,16', 'red', 4.4)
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
def splitting():
    k = Icon('weapon-axe-2')
    # It sticks in a block that is about to come apart
    with k.at(2, -8, 152, 1.0):
        axe(k, wrap='gold')
    k.part('M-48,24L-6,20L2,34L10,20L50,24L48,60C30,68 -30,68 -46,60Z', 'wood', lo=8)
    k.hi('M-42,28L-10,25L-10,30L-42,33Z').line('M2,34L-4,46L4,54L0,66', 'ink', 4)
    return k


@icon('weapon-axe-3')
def berserk():
    k = Icon('weapon-axe-3')
    for r, a in ((62, 150), (62, 330)):
        k.part(sweep(0, 0, r, a, a + 66, 2, 13), 'orange', line=3)
    with k.at(rot=42):
        axe(k, 'soot', 'red', 'gold', 'orange')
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
def hover():
    k = Icon('weapon-fuma-2')
    # It stands in the air above its own shadow
    k.part(ell(0, 58, 42, 9), 'night', line=3)
    for y, w in ((40, 46),):
        k.part(sweep(0, y - 40, 62, 40, 140, 3, 8), 'glass', line=3)
    with k.at(0, -12, 20, .82):
        fuma(k, 'night', 'blue', 'blue', 'glass+')
    return k


@icon('weapon-fuma-3')
def dance():
    k = Icon('weapon-fuma-3')
    # The way behind it bends
    k.part('M-64,60C-76,20 -20,34 -26,0C-14,20 -4,30 -22,44C-36,52 -48,40 -64,60Z', 'glass', lo=4, line=3)
    k.part('M-36,68C-8,70 26,64 22,30L38,28C44,66 6,84 -36,68Z', 'soul', lo=4, line=3)
    with k.at(10, -12, 38, .86):
        fuma(k, 'gun', 'soul', 'bone', 'soul+')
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
