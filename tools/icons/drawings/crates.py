"""Crates, and the weapons that only come out of them"""
from kit import Icon, box, cross, ell, flame, icon, poly, star

QUESTION = 'M-17,-14C-17,-38 19,-38 19,-15C19,-2 1,-3 1,8'


def crate(k, planks, steel):
    k.part(box(-54, -46, 108, 92, 7), planks, lo=10)
    k.hi('M-46,-40L34,-40L34,-34L-46,-34Z')
    k.line('M-54,-16L54,-16M-54,15L54,15', '-', 4, clip=True)
    for x in (-1, 1):
        for y in (-1, 1):
            k.part(poly([(x * 58, y * 50, 6), (x * 30, y * 50, 4), (x * 30, y * 38, 3), (x * 44, y * 24, 3), (x * 58, y * 24, 4)]), steel, lo=4, line=3)


@icon('thing-crate')
def weapon_crate():
    k = Icon('thing-crate')
    with k.at(rot=-4):
        crate(k, 'green', 'steel')
        k.part(ell(0, 0, 36), 'gun', lo=6)
        k.line(QUESTION, 'gold', 11).line('M1,25L1,25.1', 'gold', 12)
    return k


@icon('thing-medcrate')
def medical_crate():
    k = Icon('thing-medcrate')
    with k.at(rot=4):
        crate(k, 'bone', 'pink')
        k.part(cross(0, 0, 33, 12, 3), 'red', lo=6, hi=3)
    return k


@icon('thing-supply')
def supply_drop():
    k = Icon('thing-supply')
    with k.at(rot=-5):
        # A parachute that is too small for what hangs on it
        k.line('M-50,-22L-22,26M50,-22L22,26M0,-22L0,26', 'bone-', 6)
        k.part('M-60,-18C-60,-78 60,-78 60,-18C48,-30 30,-30 20,-18C10,-28 -10,-28 -20,-18C-30,-30 -48,-30 -60,-18Z', 'bone', lo=8)
        k.on('M-20,-18C-26,-46 -14,-62 0,-64C14,-62 26,-46 20,-18C10,-28 -10,-28 -20,-18Z', 'red')
        k.part(box(-42, 8, 84, 60, 6), 'orange', lo=9)
        k.hi('M-36,13L30,13L30,19L-36,19Z')
        for x in (-30, 30):
            k.part(box(x - 6, 8, 12, 60, 2), 'gun', line=3)
        k.part(star(5, 20, 9, x=0, y=39), 'bone+', line=3)
    return k


@icon('weapon-vulcan')
def vulcan():
    k = Icon('weapon-vulcan')
    with k.at(rot=-36):
        # Drum of gold below, as big as the gun
        k.part(ell(-26, 26, 34), 'gold', lo=11)
        k.hi('M-52,20C-50,4 -38,-1 -26,-1L-26,6C-36,6 -44,11 -45,21Z')
        k.part(ell(-26, 26, 11), 'gun', lo=4, line=3)
        # Six barrels, three to be seen, in two rings
        for y in (-32, -2, -17):
            k.part(box(4, y - 8, 90, 16, 3), 'steel', lo=4, line=3)
        for x in (30, 76):
            k.part(box(x, -46, 15, 58, 5), 'red', lo=6, hi=3)
        # Body
        k.part(poly([(-62, -34, 9), (-46, -46, 8), (10, -46, 6), (16, -34, 5), (16, 4, 5), (8, 14, 6), (-50, 12, 8), (-62, 0, 8)]), 'green', lo=9)
        k.hi('M-48,-38L0,-38L0,-31L-52,-31Z')
        k.on(box(-40, -20, 32, 8, 3), '-')
    return k


@icon('weapon-bazooka')
def bazooka():
    k = Icon('weapon-bazooka')
    with k.at(rot=-36):
        # Funnel at the back, grips
        k.part(poly([(-78, -32, 4), (-50, -17, 3), (-50, 13, 3), (-78, 28, 4)]), 'gun', lo=7)
        for x in (-22, 12):
            k.part(poly([(x, 10, 3), (x + 16, 10, 3), (x + 10, 40, 6), (x - 6, 38, 6)]), 'gun', lo=5, line=3.2)
        # Rocket with a bright head, half out of the tube
        k.part('M40,-24L58,-24C80,-20 92,-10 94,-2C92,6 80,16 58,20L40,20Z', 'red', lo=9, hi=4)
        # Tube
        k.part(box(-56, -20, 106, 36, 5), 'green', lo=10, hi=4)
        for x in (-40, 34):
            k.part(box(x, -25, 13, 46, 4), 'gold', lo=5, line=3)
        # Sight
        k.part(box(-14, -42, 28, 20, 5), 'gun', lo=4, hi=3)
    return k


@icon('weapon-railgun')
def railgun():
    k = Icon('weapon-railgun')
    with k.at(rot=-38):
        k.part(poly([(-46, 8, 4), (-22, 8, 4), (-28, 42, 6), (-50, 38, 6)]), 'gun', lo=6)
        # Glow between the rails
        k.part(box(-10, -13, 100, 26, 3), 'violet', line=3)
        k.on('M-10,-5L100,-5L100,5L-10,5Z', 'violet+')
        k.line('M4,2L18,-7L30,6L44,-6L58,6L72,-6L86,2', '#ffffff', 3.4, clip=True)
        for y in (-29, 13):
            k.part(poly([(-10, y, 3), (92, y, 5), (92, y + 16, 5), (-10, y + 16, 3)]), 'gun', lo=5, hi=3)
        for x in (18, 54):
            k.part(box(x, -35, 12, 70, 4), 'steel', lo=5, line=3)
        # White body
        k.part(poly([(-76, -18, 6), (-56, -30, 7), (2, -30, 6), (2, 26, 6), (-48, 22, 6), (-76, 26, 6)]), 'bone', lo=10)
        k.on(box(-46, -14, 34, 13, 4), 'violet')
    return k


@icon('weapon-firehose')
def firehose():
    k = Icon('weapon-firehose')
    # Tank on the left, a hose in a big loop and a nozzle of brass
    k.limb('M-34,40C-10,64 26,54 22,30C18,8 -8,14 4,-4', 15, 'leather', lo=5, hi=3)
    with k.at(-40, 12, 0):
        k.part(box(-24, -44, 48, 92, 20), 'red', lo=11)
        k.hi(box(-15, -30, 8, 46, 4))
        k.part(box(-11, -58, 22, 16, 4), 'gold', lo=4, line=3)
        k.part(box(-24, 6, 48, 12, 2), 'gold', lo=5, line=3)
    with k.at(4, -4, -44):
        flame(k, 62, 0, 86, 1.05)
        k.part(poly([(-8, -9, 3), (22, -11, 3), (50, -23, 4), (50, 23, 4), (22, 11, 3), (-8, 9, 3)]), 'gold', lo=8, hi=4)
        k.part(box(10, -15, 12, 30, 4), 'gun', lo=4, line=3)
    return k


@icon('weapon-tesla')
def tesla():
    k = Icon('weapon-tesla')
    with k.at(rot=-40):
        k.part(poly([(-44, 8, 4), (-20, 8, 4), (-26, 44, 6), (-48, 40, 6)]), 'gun', lo=6)
        # Sparks around the ball
        k.part(star(9, [46, 37], 26, 8, x=66, y=-4), 'blue', line=3.2)
        # Coil of copper
        k.part(box(-6, -11, 60, 16, 3), 'gun', line=3)
        for i, h in enumerate((29, 26, 23, 20)):
            k.part(box(-4 + i * 13, -4 - h, 10, h * 2, 5), 'orange', lo=4, line=3)
        k.part(ell(66, -4, 21), 'glass', lo=7)
        k.hi(ell(59, -11, 6, 5))
        # Body with a dial
        k.part(poly([(-64, -22, 7), (-6, -26, 5), (-6, 18, 5), (-64, 14, 7)]), 'night', lo=8, hi=4)
        k.part(ell(-32, -4, 11), 'gold', line=3)
        k.line('M-32,-4L-26,-10', 'ink', 3)
    return k


@icon('weapon-buzzsaw')
def buzzsaw():
    k = Icon('weapon-buzzsaw')
    with k.at(rot=-38):
        k.part(poly([(-52, 8, 4), (-28, 8, 4), (-36, 42, 6), (-58, 38, 6)]), 'gun', lo=6)
        # Fork that holds the blade
        k.part(box(-14, -14, 54, 24, 4), 'gun', lo=6, hi=3)
        # The blade is the biggest part
        k.part(star(12, 50, 37, 6, r=2, x=46, y=-2), 'steel', lo=12)
        k.hi('M14,-14C20,-28 32,-34 44,-34L44,-28C34,-28 25,-22 20,-12Z')
        k.part(ell(46, -2, 15), 'red', lo=5, line=3)
        k.part(ell(46, -2, 4.5), 'ink', line=0)
        # Yellow body
        k.part(poly([(-72, -20, 6), (-14, -26, 6), (-6, -14, 4), (-6, 10, 4), (-14, 18, 5), (-72, 16, 6)]), 'gold', lo=8, hi=4)
        k.line('M-52,-22L-62,18M-32,-24L-42,18', 'ink', 6, clip=True)
    return k


@icon('weapon-blunderbuss')
def blunderbuss():
    k = Icon('weapon-blunderbuss')
    with k.at(rot=-35):
        # Stock
        k.part('M-20,-18C-40,-18 -54,-10 -76,-10C-84,-8 -82,30 -74,34C-64,36 -56,16 -38,13L-14,13Z', 'wood', lo=9, hi=4)
        k.limb('M-22,12C-22,34 4,34 4,12', 6.5, 'gold', line=3.2)
        # Scrap flies out
        for x, y, a in ((86, -34, 20), (96, 0, 60), (86, 32, 10)):
            with k.at(x, y, a):
                k.part(box(-7, -7, 14, 14, 3), 'rust', lo=4, line=3)
        # Barrel that ends like a trumpet
        k.part('M-24,-16L26,-15C44,-16 54,-28 66,-44L66,42C54,26 44,12 26,11L-24,12Z', 'gold', lo=11, hi=4)
        k.part(ell(66, -1, 11, 44), 'gold', hi=4)
        k.part(ell(68, -1, 7, 34), 'ink', line=0)
        # Lock
        k.part(box(-24, -24, 24, 38, 5), 'steel', lo=6, hi=3)
        k.limb('M-10,-22C-10,-38 -22,-40 -28,-36', 8, 'gun', line=3)
    return k


@icon('weapon-waterpistol')
def waterpistol():
    k = Icon('weapon-waterpistol')
    with k.at(rot=-22):
        # Drops, on their way down already
        for x, y, s in ((78, -22, 1), (92, 6, .75)):
            with k.at(x, y, 20, s):
                k.part('M0,-18C8,-6 13,0 13,7C13,22 -13,22 -13,7C-13,0 -8,-6 0,-18Z', 'blue', lo=4, line=3)
        # Trigger and grip
        k.limb('M-4,8C-4,28 20,28 20,6', 6.5, 'orange', line=3)
        k.part(poly([(-46, 0, 6), (-8, 0, 5), (-14, 50, 9), (-50, 46, 9)]), 'green', lo=9)
        # Muzzle
        k.part(box(44, -26, 20, 18, 5), 'orange', lo=5, hi=3)
        # Body
        k.part(poly([(-56, -36, 12), (36, -36, 10), (48, -28, 6), (48, -6, 6), (34, 8, 8), (-56, 8, 12)]), 'green', lo=8, hi=4)
        # Tank full of water
        k.part(ell(-10, -42, 25, 19), 'glass', lo=6)
        k.on('M-40,-42C-28,-47 -18,-37 -8,-42C0,-46 8,-40 20,-43L20,-10L-40,-10Z', 'blue')
        k.hi(ell(-20, -51, 5, 3))
    return k


@icon('weapon-chicken')
def chicken():
    k = Icon('weapon-chicken')
    with k.at(rot=34):
        # Legs that dangle
        for x in (-12, 12):
            k.limb(f'M{x},40C{x - 4},54 {x + 4},60 {x},72', 7, 'orange', line=3)
            k.limb(f'M{x - 9},78L{x},71L{x + 9},78', 6, 'orange', line=3)
        # Plucked body and a long neck
        k.part('M-11,-44L11,-44C10,-20 30,-10 31,14C32,38 18,48 0,48C-18,48 -32,38 -31,14C-30,-10 -10,-20 -11,-44Z', 'gold', lo=11, hi=4)
        k.limb('M-20,6C-28,18 -20,30 -10,24', 9, 'gold', line=3)
        k.line('M8,20L12,24M14,8L18,12M2,34L6,37', '-', 3.4)
        # Comb, head, beak wide open
        k.part('M-20,-62C-24,-78 -12,-80 -9,-72C-8,-86 8,-86 8,-72C12,-80 24,-76 18,-60Z', 'red', lo=5, line=3.2)
        k.part(ell(0, -52, 22, 19), 'gold', lo=6, hi=3)
        k.part(poly([(14, -58, 3), (44, -64, 2), (24, -50, 2), (42, -38, 2), (14, -42, 3)]), 'orange', lo=3, line=3)
        k.part('M10,-38C18,-34 18,-20 11,-20C4,-20 4,-32 10,-38Z', 'red', line=3)
        k.part(ell(4, -57, 7.5), 'bone', line=2.8)
        k.part(ell(6, -57, 2.8), 'ink', line=0)
    return k
