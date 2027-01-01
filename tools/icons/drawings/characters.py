"""Characters"""
import math

from kit import Icon, box, cross, ell, poly, star, icon

HEAD = [(-43, -38, 14), (42, -38, 14), (42, 25, 12), (28, 39, 14), (-31, 39, 16), (-43, 21, 14)]
HEAD_SHADE = 'M26,-50C24,-10 27,10 23,23C19,33 0,34 -40,33L-40,60L60,60L60,-50Z'


# --- What all share -------------------------------------------------------------------------------------
def bust(k, c, slim=0, neck=None):
    """Shoulders, optionally with a neckline of another colour"""
    k.part(poly([(12 + slim, 128, 6), (15 + slim, 104, 16), (43, 92, 10), (84, 92, 10), (110 - slim, 102, 16), (115 - slim, 128, 6)]), c)
    k.lo('M0,120L88,122L96,90L130,90L130,140L0,140Z')
    if neck:
        k.part(poly([(44, 90), (82, 90), (64, 113)], 5), neck, lo=6)


def head(k, skin, ear=True, top=-38):
    """The box: front lit, right side in shadow"""
    k.part(poly([(-43, top, 14), (42, top, 14), *HEAD[2:]]), skin).lo(HEAD_SHADE)
    if ear:
        k.part(poly([(28, -2, 7), (42, -4, 7), (42, 15, 7), (30, 16, 7)]), skin, lo=5, line=3)


def eye(k, x, y, rx=5.4, ry=7.6, c='ink'):
    k.on(ell(x, y, rx, ry), c, free=True).on(ell(x - 1.8, y - ry * .4, 1.9), 'bone+', free=True)


def nose(k, x=-10, y=4):
    k.on(f'M{x},{y}C{x + 3},{y + 4} {x + 5},{y + 8} {x + 4},{y + 11}C{x + 1},{y + 13} {x - 4},{y + 12} {x - 5},{y + 10}C{x - 3},{y + 8} {x},{y + 5} {x},{y}Z', '-', free=True)


@icon('character-survivor')
def survivor():
    k = Icon('character-survivor')
    # Shoulders with the straps of the backpack
    k.part(poly([(12, 128, 6), (15, 104, 16), (42, 92, 10), (84, 92, 10), (110, 102, 16), (115, 128, 6)]), 'blue')
    k.lo('M10,120L88,122L96,90L130,90L130,140L10,140Z')
    k.part(poly([(46, 90), (80, 90), (64, 112)], 5), 'bone', lo=6)
    for d in ('M27,92L38,92L42,128L30,128Z', 'M88,92L99,92L98,128L86,128Z'):
        k.part(d, 'wood', lo=4)
    with k.at(60, 56, -4):
        # Loose ends of the bandage
        k.part('M40,-22C52,-26 58,-14 70,-18L68,-6C58,-2 50,-12 40,-12Z', 'bone', lo=5)
        k.part('M40,-18C48,-12 50,2 62,4L55,13C44,8 38,-2 38,-12Z', 'bone', lo=5)
        # Box head: front lit, right side in shadow
        k.part(poly([(-45, -40, 14), (43, -40, 14), (43, 26, 12), (28, 40, 14), (-32, 40, 16), (-45, 22, 14)]), 'skin')
        k.lo('M27,-50C24,-10 28,10 24,24C20,34 0,35 -40,34L-40,60L60,60L60,-50Z')
        k.part(poly([(28, -2, 7), (42, -4, 7), (42, 15, 7), (30, 16, 7)]), 'skin', lo=5, line=3)
        k.on('M22,-20L50,-20L50,-3L34,-4L30,4L23,-2Z', 'hair')
        # Eyes, brows
        for x, y in ((-24, 3), (8, 2)):
            k.on(ell(x, y, 5.4, 7.6), 'ink', free=True).on(ell(x - 1.8, y - 3, 1.9), 'bone+', free=True)
        k.line('M-35,-7L-18,-5', 'hair-', 5).line('M1,-7C7,-12 13,-12 19,-8', 'hair-', 5)
        k.on('M-9,4C-6,8 -4,12 -5,15C-8,17 -13,16 -14,14C-12,13 -9,10 -9,4Z', '-', free=True)
        # Clenched teeth
        k.part('M-25,22C-16,20 -4,19 8,20C11,21 10,29 6,30C-4,31 -14,32 -22,32C-27,31 -28,23 -25,22Z', 'bone', line=3, solid=False)
        k.line('M-16,22L-16,31M-7,21L-7,31M1,20.5L1,30', 'ink', 1.8)
        # Hair
        k.part('M-46,-20C-54,-36 -48,-52 -36,-53L-40,-62C-28,-63 -20,-60 -15,-56C-8,-66 8,-68 20,-61L16,-56C32,-58 45,-48 46,-34L45,-20Z', 'hair')
        k.lo('M60,-60L30,-60C32,-46 20,-36 -50,-32L-50,-10L60,-10Z')
        k.hi('M-36,-46C-32,-50 -26,-51 -20,-49C-24,-46 -30,-43 -38,-39C-40,-41 -39,-44 -36,-46ZM-10,-52C-4,-57 4,-58 9,-57C4,-52 -2,-49 -9,-48C-12,-49 -12,-50 -10,-52Z')
        # Bandage
        k.part('M-47,-29C-20,-24 20,-24 46,-30L46,-14C20,-9 -20,-9 -47,-14Z', 'bone')
        k.lo('M60,-40L30,-40L28,-14C0,-12 -20,-12 -50,-17L-50,0L60,0Z')
        k.on('M-36,-34C-37,-26 -34,-24 -32,-23C-30,-22 -31,-16 -28,-16C-25,-16 -27,-21 -24,-21C-21,-21 -22,-12 -18,-12C-14,-12 -16,-20 -12,-22C-9,-24 -10,-30 -11,-34Z', 'red')
        k.on('M-32,-34C-32,-28 -29,-26 -25,-26C-20,-26 -17,-27 -16,-34Z', 'blood')
    return k


@icon('character-engineer')
def engineer():
    k = Icon('character-engineer')
    # Tool pack with antenna and a spanner
    k.limb('M22,92L12,14', 6.5, 'steel', line=3)
    k.part(ell(12, 9, 7), 'red', lo=4)
    k.on(ell(10, 7, 2), '+')
    k.part(poly([(4, 78, 7), (40, 78, 6), (40, 124, 6), (4, 124, 7)]), 'gun', lo=6)
    k.on(box(10, 86, 6, 20, 2), 'orange')
    with k.at(108, 84, 14):
        k.part('M-6,40L-6,6C-16,0 -17,-14 -8,-21L-6,-9L6,-9L8,-21C17,-14 16,0 6,6L6,40Z', 'steel', lo=5)
    k.part(poly([(14, 128, 6), (18, 104, 16), (44, 92, 10), (84, 92, 10), (108, 102, 16), (113, 128, 6)]), 'blue')
    k.lo('M10,120L88,122L96,90L130,90L130,140L10,140Z')
    k.part(poly([(46, 90), (82, 90), (64, 112)], 5), 'orange', lo=6)
    for d in ('M29,92L40,92L44,128L32,128Z', 'M88,92L99,92L98,128L86,128Z'):
        k.part(d, 'wood', lo=4)
    with k.at(62, 58, 3):
        k.part(poly([(-42, -34, 14), (41, -34, 14), (41, 24, 12), (28, 38, 14), (-30, 38, 16), (-42, 20, 14)]), 'skin')
        k.lo('M26,-50C24,-10 27,10 23,22C19,32 0,33 -40,32L-40,60L60,60L60,-50Z')
        k.part(poly([(27, -2, 7), (41, -4, 7), (41, 15, 7), (29, 16, 7)]), 'skin', lo=5, line=3)
        # Safety glasses
        k.line('M20,1L38,1', 'ink', 4)
        for x in (-25, 7):
            k.part(ell(x, 2, 13.5), 'glass', line=4.4)
            k.on(f'M{x - 14},2L{x - 2},-14L{x + 5},-14L{x - 9},8Z', '+')
            k.on(ell(x + 2, 3, 4.4, 5.6), 'ink')
        k.line('M-12,0L-7,0', 'ink', 4)
        # Moustache and grin
        k.part('M-20,26C-14,24 -6,24 2,26C4,32 -2,37 -9,37C-16,37 -22,32 -20,26Z', 'bone', line=3)
        k.part('M-9,14C-4,12 4,13 9,17C14,21 18,21 20,18C22,26 14,31 6,29C0,28 -4,26 -9,26C-14,26 -18,28 -24,29C-32,31 -40,26 -38,18C-36,21 -32,21 -27,17C-22,13 -14,12 -9,14Z', 'hair', lo=4, line=3)
        # Hard hat
        k.part('M-47,-12C-50,-50 -28,-66 -2,-66C26,-66 48,-50 46,-13C20,-20 -20,-20 -47,-12Z', 'gold')
        k.lo('M60,-70L22,-70C34,-56 34,-36 28,-24C10,-28 -20,-28 -50,-20L-50,0L60,0Z')
        k.hi('M-39,-30C-39,-44 -32,-53 -24,-57C-22,-55 -23,-52 -26,-49C-31,-43 -33,-36 -34,-29C-35,-26 -39,-27 -39,-30Z')
        k.part('M-14,-20C-16,-40 -14,-58 -12,-68C-8,-72 4,-72 8,-68C10,-58 10,-40 8,-21Z', 'gold', lo=5, hi=3, line=3)
        k.part('M-58,-12C-40,-26 36,-28 54,-14C58,-10 56,-5 50,-6C20,-14 -24,-13 -52,-3C-58,-2 -62,-8 -58,-12Z', 'gold', lo=5)
    return k


@icon('character-acrobat')
def acrobat():
    k = Icon('character-acrobat')
    bust(k, 'umber', 6)
    # Leotard with a star
    k.part('M30,128L33,96L43,94C46,112 82,112 86,94L96,96L98,128Z', 'pink', lo=6)
    k.on(star(5, 12, 6, -90, 2, 64, 122), 'gold')
    with k.at(63, 60, -5):
        # Two puffs of hair
        for x, y in ((-45, -41), (44, -42)):
            k.part(''.join(ell(x + 14 * math.cos(a * math.pi / 3), y + 14 * math.sin(a * math.pi / 3), 10.5) for a in range(6)) + ell(x, y, 14), 'plum', lo=8, merge=True)
            k.hi(f'M{x - 19},{y - 1}C{x - 20},{y - 12} {x - 10},{y - 21} {x},{y - 19}C{x + 1},{y - 12} {x - 9},{y - 11} {x - 11},{y - 1}C{x - 12},{y + 4} {x - 19},{y + 4} {x - 19},{y - 1}Z')
        head(k, 'umber')
        k.part('M-45,-18C-47,-36 -40,-47 -26,-48C-10,-52 10,-52 26,-48C40,-47 46,-36 44,-18Z', 'plum', lo=6)
        k.hi('M-34,-30C-34,-38 -28,-42 -14,-43C-8,-43 -8,-37 -14,-36C-22,-35 -26,-34 -27,-29C-28,-26 -34,-26 -34,-30Z')
        k.part('M-46,-27C-20,-22 20,-22 45,-28L45,-14C20,-9 -20,-9 -46,-14Z', 'pink', lo=4, hi=3)
        # A big star around the open eye, the other one winks
        k.part(star(5, 22, 12, -98, 3, -21, 6), 'gold', line=2.6, solid=False)
        eye(k, -21, 7, 5.8, 7.6)
        k.line('M5,7C10,-1 18,-1 24,6', 'ink', 4.8)
        # Laugh
        k.part('M-18,22C-6,25 8,24 23,16C23,31 11,38 0,38C-11,38 -18,32 -18,22Z', 'blood', line=3, solid=False)
        k.on('M-24,18L27,11L25,25C11,31 -8,32 -22,28Z', 'bone+')
    return k


@icon('character-tank')
def tank():
    k = Icon('character-tank')
    bust(k, 'rust', -4)
    # Shoulder plates with a spike
    for x, s in ((18, 1), (110, -1)):
        with k.at(x, 114, -14 * s):
            k.part(poly([(-10, -12), (0, -37, 2), (10, -12)], 3), 'bone', lo=4)
        k.part(f'M{x - 20},128C{x - 22},106 {x - 12},96 {x},96C{x + 12},96 {x + 22},106 {x + 20},128Z', 'steel', lo=7, hi=4)
    with k.at(64, 60, 2):
        # Horns
        for s in (1, -1):
            k.part(f'M{-32 * s},-20C{-52 * s},-18 {-66 * s},-34 {-60 * s},-64C{-51 * s},-48 {-42 * s},-48 {-26 * s},-46Z', 'bone', lo=6)
        # More jaw than head
        k.part(poly([(-40, -30, 10), (40, -30, 10), (46, 18, 12), (38, 42, 14), (-38, 42, 16), (-46, 18, 14)]), 'ruddy')
        k.lo('M28,-50C26,-10 32,10 27,24C22,35 0,36 -44,35L-44,60L60,60L60,-50Z')
        for x in (-22, 22):
            eye(k, x, 1, 6.4, 7.4)
        # Nose with a ring that is too big
        k.part('M-11,-2C-13,4 -18,6 -17,11C-15,17 11,17 13,11C14,6 9,4 7,-2Z', 'ruddy', lo=4, line=3, solid=False)
        k.line('M-9,14C-15,32 11,32 5,14', 'ink', 9.6).line('M-9,14C-15,32 11,32 5,14', 'gold', 5.4)
        # Underbite
        k.line('M-31,36C-20,33 -16,32 -12,32M9,32C14,32 20,33 29,35', 'ink', 4.6)
        for x in (-24, 20):
            k.part(poly([(x - 7, 36, 2), (x - 5, 18, 2.5), (x + 4, 18, 2.5), (x + 6, 36, 2)]), 'bone+', line=3, solid=False)
        # Helmet, pulled down to the eyes, the brows are part of it
        k.part('M-47,-8C-50,-44 -30,-58 0,-58C30,-58 50,-44 47,-8L30,-9L4,-3L-6,-3L-32,-9Z', 'steel')
        k.lo('M60,-70L20,-70C32,-54 34,-36 30,-22L4,-14L-6,-14L-32,-20L-50,-18L-50,0L60,0Z')
        k.hi('M-39,-28C-39,-41 -30,-50 -19,-52C-16,-48 -18,-44 -22,-42C-29,-38 -31,-33 -31,-27C-32,-23 -38,-23 -39,-28Z')
        k.part('M-11,-58L11,-58L7,-2L-8,-2Z', 'steel', lo=4, hi=4, line=3)
    return k


@icon('character-gunner')
def gunner():
    k = Icon('character-gunner')
    bust(k, 'red')
    # Crossed belts of cartridges
    for x, s in ((26, 1), (102, -1)):
        with k.at(x, 92, 42 * s):
            k.on(box(-20, -8, 90, 16, 0) if s > 0 else box(-70, -8, 90, 16, 0), 'ink')
            for i in range(6):
                k.on(box((i * 11 - 14) * s - 3.6, -6, 7.2, 12, 2.5), 'gold')
    k.part(poly([(38, 88, 6), (88, 88, 6), (80, 104, 6), (62, 114, 6), (46, 104, 6)]), 'bone', lo=6)
    with k.at(62, 64, 3):
        head(k, 'tan', top=-24)
        # Stubble
        k.on('M-50,14C-34,16 -30,17 -22,17C-10,13 4,13 14,17C22,17 25,8 27,8L27,50L-50,50Z', '-')
        # Narrow eyes
        for x in (-24, 9):
            k.on(ell(x, 1, 7, 4), 'bone+', free=True).on(ell(x + 1.5, 1, 3.8, 4.2), 'ink', free=True)
            k.line(f'M{x - 9},-3L{x + 9},-3', 'ink', 4)
        nose(k, -9, 3)
        # Cigar
        k.line('M-20,25C-12,23 -2,24 8,22', 'ink', 4)
        with k.at(-18, 25, 164):
            k.part(box(0, -4.5, 26, 9, 3), 'leather', line=3)
            k.part(box(20, -5, 9, 10, 4), 'orange', line=3, hi=2)
        # Hat
        k.part('M-34,-16C-38,-40 -34,-62 -20,-63C-10,-64 -6,-57 0,-57C6,-57 12,-65 22,-62C36,-58 38,-38 34,-16Z', 'wood')
        k.lo('M60,-70L18,-70C24,-54 24,-40 20,-10L60,-10Z')
        k.hi('M-28,-36C-28,-48 -25,-56 -18,-57C-14,-56 -20,-48 -21,-36Z')
        k.on('M-50,-33C-20,-27 20,-27 50,-34L50,-10L-50,-10Z', 'red')
        k.part('M-68,-30C-58,-20 -44,-24 -30,-23C-10,-20 12,-20 32,-24C46,-25 56,-22 66,-32C68,-18 54,-6 34,-7C12,-10 -12,-10 -34,-6C-54,-4 -70,-14 -68,-30Z', 'wood', lo=6, hi=3)
        k.part(star(5, 11, 5.5, -90, 2, 0, -33), 'gold', line=2.8, solid=False)
    return k


@icon('character-ninja')
def ninja():
    k = Icon('character-ninja')
    # Sword on the back
    with k.at(26, 48, -30):
        k.part(box(-7.5, -42, 15, 60, 4), 'red', lo=4)
        k.line('M-7,-30L7,-20M-7,-16L7,-6M-7,-2L7,8', 'ink', 3, clip=True)
        k.part(box(-10, -51, 20, 12, 4), 'gold', lo=4)
    bust(k, 'night')
    k.part(poly([(40, 90), (86, 90), (62, 122)], 4), 'gun', lo=6)
    k.line('M44,94L74,126', 'night+', 4, clip=True)
    with k.at(62, 58, -3):
        # Ends of the band
        k.part('M38,-24C46,-34 52,-28 61,-37L58,-21C51,-15 50,-18 38,-12Z', 'red', lo=5)
        k.part('M38,-20C46,-16 48,-4 57,-3L52,9C43,6 38,-4 36,-12Z', 'red', lo=5)
        k.part(poly([(-45, -55, 30), (44, -55, 30), (44, 26, 14), (28, 41, 16), (-32, 41, 18), (-45, 22, 16)]), 'night')
        k.lo('M26,-50C24,-10 27,10 23,24C19,34 0,34 -44,33L-44,60L60,60L60,-50Z')
        # Slit with the eyes
        k.part('M-38,-14L30,-16C36,-8 35,6 30,13C10,17 -16,17 -36,13C-41,5 -41,-6 -38,-14Z', 'skin', solid=False)
        k.lo('M20,-20L40,-20L40,20L16,20Z')
        for x, s in ((-22, 1), (9, -1)):
            k.on(ell(x, 3, 6.4, 6.4), 'ink', free=True).on(ell(x - 1.8, 1.6, 1.9), 'bone+', free=True)
            k.on(f'M{x - 13 * s},-10L{x + 11 * s},1L{x + 11 * s},-14L{x - 13 * s},-14Z', 'ink')
        # Folds of the mask
        k.line('M-30,24C-20,28 -8,27 -2,23', 'night-', 3.4)
        k.hi('M-34,-34C-34,-44 -26,-49 -12,-49C-8,-49 -9,-45 -13,-44C-22,-43 -26,-40 -27,-34C-28,-31 -34,-31 -34,-34Z')
        # Band with a plate
        k.part('M-47,-29C-20,-24 20,-24 46,-30L46,-14C20,-9 -20,-9 -47,-14Z', 'red', lo=4, hi=2)
        k.part(poly([(-24, -31, 4), (10, -31, 4), (9, -8, 4), (-23, -8, 4)]), 'steel', lo=4, hi=3, line=3)
    return k


@icon('character-knight')
def knight():
    k = Icon('character-knight')
    bust(k, 'blue')
    k.on('M56,90L72,90L72,130L56,130Z', 'gold')
    for x in (18, 108):
        k.part(f'M{x - 19},128C{x - 21},106 {x - 12},96 {x},96C{x + 12},96 {x + 21},106 {x + 19},128Z', 'steel', lo=6, hi=3)
        k.line(f'M{x - 18},117C{x - 8},112 {x + 8},112 {x + 18},117', 'ink', clip=True)
    with k.at(62, 61, -3):
        # Plume
        k.part('M-8,-38C-20,-58 -4,-68 14,-66C36,-68 56,-58 60,-38C68,-30 70,-14 62,-2C60,-12 54,-14 50,-18C48,-28 40,-34 28,-36Z', 'red', lo=8)
        k.hi('M-6,-52C-4,-60 6,-62 16,-60C28,-60 36,-56 42,-50C30,-54 18,-54 8,-51C2,-49 -4,-46 -6,-52Z')
        # Great helm
        k.part(poly([(-41, -44, 12), (40, -44, 12), (43, 28, 8), (0, 46, 10), (-44, 28, 8)]), 'steel')
        k.lo('M24,-50L60,-50L60,60L-50,60L-50,24L2,38L22,30Z')
        k.hi('M-35,-34C-35,-38 -32,-39 -26,-39L-18,-39L-20,-20L-35,-20Z')
        # Slits with someone in there
        k.part(poly([(-39, -12, 4), (34, -12, 4), (33, 7, 4), (-38, 7, 4)]), 'ink', line=2, solid=False)
        for x in (-22, 14):
            k.on(ell(x, -2.4, 8, 6.8), 'bone+').on(ell(x + 3.4, -1.6, 3.6, 4.8), 'ink')
        # Gold cross
        k.part('M-10,-46L4,-46L4,46L-10,40Z', 'gold', lo=4, hi=3, line=3)
        for x, y in ((14, 17), (24, 15), (14, 27), (-30, 16), (-20, 18), (-20, 28)):
            k.on(ell(x, y, 2.6), 'ink', free=True)
    return k


@icon('character-builder')
def builder():
    k = Icon('character-builder')
    # High-visibility vest
    bust(k, 'orange')
    for d in ('M27,90L40,90L45,128L31,128Z', 'M87,90L100,90L98,128L84,128Z'):
        k.part(d, 'gold+', lo=0, line=3, solid=False)
    with k.at(62, 60, -3):
        head(k, 'umber', False)
        for x in (-24, 9):
            eye(k, x, 0)
        # Beard with a grin that lacks a tooth
        k.part('M-46,-2C-36,2 -36,12 -28,14C-18,8 4,8 14,13C24,12 26,0 42,-4C47,20 40,48 -2,49C-42,48 -50,22 -46,-2Z', 'soot', lo=8)
        k.part('M-25,19C-10,23 4,22 15,18C14,30 6,36 -5,36C-17,36 -24,29 -25,19Z', 'bone', line=3, solid=False)
        k.on('M-9,18L1,18L1,29L-9,29Z', 'ink')
        k.on(ell(-8, 9, 8, 6.5), 'umber', free=True).on('M-15,11C-12,17 -3,17 0,9C2,16 -5,18 -8,17C-12,17 -15,15 -15,11Z', 'umber-', free=True)
        # Ear protectors
        for x in (-47, 45):
            k.part(box(x - 9, -14, 18, 34, 8), 'orange', lo=6, hi=3)
        # White helmet with a peak
        k.part('M-45,-16C-48,-50 -28,-64 -1,-64C27,-64 48,-50 45,-16Z', 'bone')
        k.lo('M60,-70L22,-70C34,-56 32,-36 28,-28L-50,-28L-50,0L60,0Z')
        k.part('M-15,-20C-17,-40 -15,-56 -13,-68C-9,-72 7,-72 11,-68C13,-56 14,-40 12,-20Z', 'orange', lo=5, hi=3, line=3)
        k.part('M-59,-13C-48,-27 -28,-31 -1,-31C28,-31 46,-27 57,-13C60,-8 56,-5 51,-7C26,-15 -26,-15 -53,-7C-58,-5 -62,-8 -59,-13Z', 'bone', lo=5)
    return k


@icon('character-necromancer')
def necromancer():
    k = Icon('character-necromancer')
    bust(k, 'violet')
    # Torn shoulder cape
    k.part('M8,128L12,106L36,90L90,90L114,104L120,128L104,118L94,128L80,117L64,128L48,117L34,128L22,118Z', 'violet', lo=5)
    with k.at(62, 60, 3):
        # Hood with a bent tip
        k.part('M-48,36C-56,4 -48,-34 -20,-50C-6,-60 14,-68 36,-64C32,-60 30,-54 32,-48C48,-32 54,6 46,36C30,48 -32,48 -48,36Z', 'violet')
        k.lo('M22,-70L60,-70L60,60L-50,60L-46,36C0,46 30,40 34,20C38,-10 34,-30 18,-46C16,-54 18,-62 22,-70Z')
        k.hi('M-42,-4C-42,-24 -32,-38 -14,-46C-8,-46 -12,-42 -18,-38C-30,-30 -34,-18 -35,-4C-36,2 -42,2 -42,-4Z')
        # Nothing but darkness, eyes and a grin
        k.part('M-34,28C-42,4 -34,-26 -4,-32C26,-26 36,4 28,28C14,38 -20,38 -34,28Z', 'ink', line=3, solid=False)
        for x, s in ((-19, 1), (12, -1)):
            k.on(f'M{x - 11 * s},-10L{x + 9 * s},0C{x + 8 * s},9 {x - 9 * s},10 {x - 11 * s},-10Z', 'soul', free=True)
            k.on(ell(x, 1, 3.2), 'soul+', free=True)
        k.on('M-24,14L-17,18L-11,15L-5,19L1,15L7,18L16,13C14,26 4,30 -4,30C-13,30 -22,25 -24,14Z', 'soul', free=True)
        k.line('M-15,18L-14,30M-4,18L-4,31M7,18L6,30', 'ink', 2.4)
    # Clasp: a small skull
    k.part('M53,108C51,96 77,96 75,108C76,114 72,115 71,122L57,122C56,115 52,114 53,108Z', 'bone', lo=4, line=3)
    k.on(ell(59.5, 109, 3), 'ink').on(ell(68.5, 109, 3), 'ink')
    return k


@icon('character-hunter')
def hunter():
    k = Icon('character-hunter')
    # Quiver
    with k.at(113, 58, 16):
        k.line('M0,0L0,40', 'ink', 10).line('M0,0L0,40', 'wood', 5)
        k.part(poly([(-11, -22, 2), (0, -13, 1), (11, -22, 2), (11, 8, 3), (0, 17, 2), (-11, 8, 3)]), 'bone', lo=7)
        k.line('M0,-11L0,15', 'ink', 2.8)
    with k.at(108, 94, 16):
        k.part(box(-15, -14, 28, 44, 6), 'leather')
        k.on(box(-15, -14, 28, 11, 1), 'gold')
    bust(k, 'green', 0, 'wood')
    with k.at(62, 60, 3):
        head(k, 'skin', False)
        for x in (-20, 11):
            eye(k, x, 4, 6, 8)
        k.line('M-31,-7C-25,-11 -18,-11 -13,-8M4,-9C10,-14 17,-13 22,-9', 'ginger-', 5)
        nose(k, -5, 7)
        for x, y in ((-28, 18), (-21, 20), (19, 17)):
            k.on(ell(x, y, 2.1), 'ginger', free=True)
        k.line('M-14,28C-3,30 9,28 15,19M11,18L19,20', 'ink', 4.4)
        # Fringe
        k.part('M-40,8C-44,-14 -36,-34 -4,-36C26,-36 38,-20 34,4C28,-6 24,-14 17,-21C2,-12 -16,-12 -26,-14C-30,-7 -34,0 -40,8Z', 'ginger', lo=4, hi=3)
        # Hood
        k.part('M-50,34C-58,-4 -50,-38 -26,-48C-10,-56 -2,-62 4,-68C10,-58 22,-52 32,-44C50,-30 54,8 46,34C42,42 32,42 31,36C40,10 36,-27 0,-33C-36,-29 -44,8 -35,36C-38,44 -46,42 -50,34Z', 'green', lo=6)
        k.hi('M10,-55C16,-49 24,-45 30,-39C28,-36 24,-37 20,-40C14,-44 8,-47 6,-52ZM-47,8C-49,-10 -45,-22 -39,-30C-35,-28 -40,-14 -41,6C-41,12 -47,12 -47,8Z')
        # Feather
        with k.at(-31, -36, -28, 1.12):
            k.part('M-6,8C-14,-6 -8,-26 6,-34C14,-20 10,-2 4,9Z', 'red', lo=5, hi=3)
            k.line('M0,12L4,-20', 'ink', 2.4)
    return k


@icon('character-pyro')
def pyro():
    k = Icon('character-pyro')
    # Tanks
    for x in (14, 113):
        k.part(box(x - 14, 62, 28, 66, 13), 'red', lo=7, hi=3)
        k.on(box(x - 14, 92, 28, 8, 0), 'gold')
    bust(k, 'rust', 6)
    with k.at(63, 64, -3):
        # The head is on fire
        k.part('M-36,-20C-48,-38 -36,-48 -38,-60C-28,-56 -24,-50 -22,-46C-20,-58 -10,-62 -8,-74C6,-68 12,-58 12,-48C18,-50 22,-56 22,-62C36,-52 42,-36 34,-20Z', 'orange')
        k.on('M-28,-20C-36,-34 -28,-40 -28,-46C-20,-42 -18,-38 -16,-34C-14,-44 -6,-50 -4,-58C6,-50 8,-40 8,-34C14,-36 18,-40 20,-44C28,-36 30,-28 26,-20Z', 'gold')
        k.part(poly([(-44, -34, 18), (43, -34, 18), (43, 26, 14), (28, 41, 16), (-32, 41, 18), (-44, 22, 16)]), 'leather')
        k.lo(HEAD_SHADE)
        k.hi('M-36,-14C-37,-26 -30,-29 -20,-29L-14,-29C-16,-24 -28,-24 -30,-14C-31,-10 -36,-10 -36,-14Z')
        k.line('M-44,2L43,2', 'ink', 9, clip=True)
        # Gas mask
        k.part(poly([(-30, 4, 8), (18, 4, 8), (14, 34, 10), (4, 44, 8), (-18, 44, 8), (-27, 34, 10)]), 'gun', lo=5)
        for x in (-25, 11):
            k.part(ell(x, -2, 16), 'steel', lo=4)
            k.part(ell(x, -2, 10.5), 'gold', line=3, solid=False)
            k.on(f'M{x + 12},-8C{x + 8},4 {x},8 {x - 8},8L{x + 12},14Z', 'orange')
            k.on(ell(x - 3, -6, 3), 'bone+')
        k.part(ell(-7, 31, 14, 13), 'steel', lo=5, hi=3)
        k.line('M-13,27L-1,27M-14,33L0,33', 'ink', 3)
    return k


@icon('character-vampire')
def vampire():
    k = Icon('character-vampire')
    bust(k, 'soot', 2)
    k.part(poly([(42, 90), (84, 90), (64, 124)], 4), 'bone', lo=6)
    # High collar
    for s in (1, -1):
        k.part(poly([(64 - 66 * s, 50, 3), (64 - 30 * s, 72), (64 - 4 * s, 122, 3), (64 - 42 * s, 112, 6), (64 - 56 * s, 88, 14)]), 'red', lo=7 if s < 0 else 5)
    with k.at(63, 58, 3):
        # Pointed ears
        k.part('M-36,-14L-60,-27L-53,4L-36,12Z', 'pale')
        k.lo('M-40,-10L-53,-17L-48,2L-36,8Z')
        k.part('M36,-14L59,-28L52,4L36,12Z', 'pale', lo=8)
        head(k, 'pale', False)
        for x, s in ((-22, 1), (9, -1)):
            k.on(ell(x, 4, 7, 7.5), 'red', free=True).on(ell(x + .5, 5, 3, 4), 'ink', free=True).on(ell(x - 2.4, 1, 1.9), 'bone+', free=True)
            k.line(f'M{x - 11 * s},-9L{x + 9 * s},-2', 'soot-', 5)
        nose(k, -6, 6)
        # Smile with fangs
        k.line('M-24,23C-12,29 6,28 18,20', 'ink', 4)
        for x, y in ((-14, 26), (7, 25)):
            k.part(poly([(x - 4.5, y - 1), (x + 4.5, y - 1), (x, y + 11, 1)], 1.5), 'bone', line=2.6, solid=False)
        k.on('M7,34C10,37 10,42 7,42C4,42 4,37 7,34Z', 'red', free=True)
        # Slicked back, with a widow's peak
        k.part('M-46,4C-52,-34 -40,-60 -2,-61C38,-60 50,-34 45,4C39,-2 37,-14 31,-21C16,-26 4,-22 -4,-8C-12,-22 -24,-26 -34,-20C-40,-12 -40,-4 -46,4Z', 'soot', lo=8)
        k.hi('M-36,-34C-32,-46 -22,-52 -12,-53C-18,-46 -24,-40 -28,-32ZM-4,-54C2,-55 8,-54 12,-52C4,-46 0,-38 -3,-28C-8,-36 -8,-46 -4,-54Z')
    # Brooch
    k.part(ell(64, 113, 7.5), 'red', line=3)
    k.on(ell(62, 111, 2.4), '+')
    return k


@icon('character-medic')
def medic():
    k = Icon('character-medic')
    bust(k, 'bone', 0, 'glass')
    # Strap of the satchel
    k.part(poly([(82, 92, 3), (96, 97, 3), (56, 128, 2), (34, 128, 2)]), 'red', lo=4, line=3)
    with k.at(63, 62, 3):
        head(k, 'skin')
        for x in (-22, 12):
            eye(k, x, 4, 6, 8)
        k.line('M-31,-7C-27,-11 -20,-12 -15,-10M5,-10C10,-12 17,-11 21,-7', 'hair', 5)
        nose(k, -6, 6)
        # Everything will be fine
        k.part('M-19,22C-8,25 6,24 17,19C17,30 8,35 -1,35C-11,35 -18,30 -19,22Z', 'blood', line=3, solid=False)
        k.on('M-24,18L22,14L20,26C8,30 -8,31 -22,28Z', 'bone+')
        # Round helmet with a cross that nobody can miss
        k.part('M-46,-14C-52,-50 -32,-68 0,-68C32,-68 52,-50 46,-14Z', 'bone')
        k.lo('M60,-80L20,-80C36,-60 38,-34 30,-22L-60,-20L-60,0L60,0Z')
        k.hi('M-39,-30C-40,-46 -34,-54 -26,-58C-22,-56 -24,-52 -27,-49C-32,-44 -33,-38 -33,-30C-34,-26 -39,-26 -39,-30Z')
        k.part(cross(-2, -40, 22, 7.5), 'red', lo=4, line=3)
        k.part(poly([(-55, -20, 5), (55, -20, 5), (52, -8, 5), (-52, -8, 5)]), 'bone', lo=5)
    return k


@icon('character-livewire')
def livewire():
    k = Icon('character-livewire')
    bust(k, 'night', 2)
    # High collar with the seam that glows
    for s in (1, -1):
        k.part(poly([(64 - 50 * s, 74, 6), (64 - 26 * s, 78), (64 - 2 * s, 126, 3), (64 - 36 * s, 118, 6), (64 - 50 * s, 98, 10)]), 'gun', lo=6)
        k.line(f'M{64 - 44 * s},80L{64 - 40 * s},100L{64 - 8 * s},122', 'glass', 5, clip=True)
    with k.at(62, 58, 3):
        # A tuft tied back
        k.part('M28,-44C44,-66 62,-60 66,-46C56,-48 52,-40 54,-28C48,-34 38,-32 32,-28Z', 'plum', lo=6)
        head(k, 'tan')
        nose(k, -8, 12)
        # Knows something
        k.line('M-22,29C-12,31 2,29 14,22', 'ink', 4.4)
        k.part('M-46,-12C-52,-40 -38,-58 -8,-58C26,-60 48,-46 46,-14C34,-16 30,-26 22,-32C4,-24 -24,-22 -46,-12Z', 'plum', lo=8)
        k.hi('M-36,-32C-32,-44 -22,-50 -12,-51C-18,-45 -24,-38 -28,-30Z')
        # One visor from ear to ear
        k.part(poly([(-50, -12, 7), (46, -14, 7), (47, 10, 8), (8, 12, 6), (-8, 9, 4), (-20, 13, 6), (-48, 11, 8)]), 'gun', lo=5)
        k.on(poly([(-42, -6, 4), (36, -7, 4), (36, 3, 4), (-42, 4, 4)]), 'glass', free=True)
        k.on(poly([(-36, -5), (-22, -5), (-28, 3), (-42, 3)], 1), 'glass+', free=True)
    return k
