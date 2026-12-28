"""Levels of the hunt: bow, crossbow, triple bow, leap, the dog and the dive roll"""
from kit import Icon, blob, box, ell, flame, icon, poly, star, sweep, tube


# --- Bows: the arrow flies along +x --------------------------------------------------------------------
def arrow(k, x0, x1, fletch='red', w=8, head=11, shaft='wood+', tip='steel'):
    k.part(box(x0 + 4, -w / 2, x1 - x0 - 12, w, 1), shaft, line=3)
    for s in (-1, 1) if fletch else ():
        k.part(poly([(x0 - 6, s * 12, 2), (x0 + 13, s * 12, 2), (x0 + 22, s * 1, 1), (x0 + 2, s * 1, 1)]), fletch, line=3, lo=3 if s > 0 else 0)
    k.part(poly([(x1 + 8, 0, 1), (x1 - 15, -head, 2), (x1 - 10, 0, 2), (x1 - 15, head, 2)]), tip, line=3.2)


def string(k, nock):
    k.limb(f'M-20,-56L{nock},0L-20,56', 6.5, 'bone', line=3)


LIMBS = ((-24, -60, 8), (-10, -50, 10), (10, -28, 14), (17, 0, 15), (10, 28, 14), (-10, 50, 10), (-24, 60, 8))


def limbs(k, wood, fat=1):
    k.part(tube([(x, y, w * fat) for x, y, w in LIMBS]), wood, lo=5, hi=3)


@icon('weapon-bow-2')
def perfect_shot():
    k = Icon('weapon-bow-2')
    with k.at(rot=-45):
        string(k, -44)
        limbs(k, 'gold', 1.1)
        # The tip flashes: now
        k.part(star(4, 34, 9, x=62, y=0), 'glass', line=3.4)
        arrow(k, -46, 58, 'blue')
        k.part(box(9, -11, 16, 22, 4), 'blue', lo=5)
        k.part(ell(66, 0, 8), 'bone+', line=3)
    return k


@icon('weapon-bow-3')
def third_arrow():
    k = Icon('weapon-bow-3')
    # Three arrows in the same head, the third one is the one that counts
    for a, r, wide, shaft, end in ((-140, 60, 8, 'wood+', 'red'), (-40, 60, 8, 'wood+', 'red'), (-90, 62, 13, 'gold', 'gold')):
        with k.at(0, 6, a):
            k.part(box(16, -wide / 2, r - 18, wide, 1), shaft, line=3)
            for s in (-1, 1):
                k.part(poly([(r - 14, s * 1, 1), (r - 4, s * wide * 1.6, 2), (r + 15, s * wide * 1.6, 2), (r + 6, s * 1, 1)]), end, line=3)
    k.part(poly([(-40, -20, 18), (40, -20, 18), (46, 46, 20), (-46, 46, 20)]), 'zombie', lo=9, hi=5)
    for x in (-17, 17):
        k.part(ell(x, 10, 10, 9), 'gold+', line=3)
        k.on(ell(x + 1, 11, 3.6), 'ink')
    k.part(poly([(-20, 27, 4), (20, 27, 4), (15, 38, 4), (-15, 38, 4)]), 'blood-', line=3)
    for x in (-9, 4):
        k.part(box(x, 27, 7, 6, 1), 'bone', line=2.2)
    return k


@icon('weapon-bow-2b')
def draw_on_the_run():
    k = Icon('weapon-bow-2b')
    # The bow has grown wings, and runs
    with k.at(8, 0, -45):
        string(k, -44)
        limbs(k, 'wood', 1.05)
        for s in (-1, 1):
            with k.at(0, 0, 0, 1, s):
                k.part('M10,14C-8,16 -46,18 -74,44C-52,40 -50,44 -60,56C-40,48 -34,50 -40,62C-16,54 10,42 18,24Z', 'glass', lo=6, hi=3)
                k.line('M4,24C-14,28 -32,32 -46,40M4,32C-8,38 -18,42 -26,48', 'glass-', 4)
        arrow(k, -46, 60, None)
        k.part(box(9, -11, 16, 22, 4), 'leather', lo=5)
    return k


@icon('weapon-bow-3b')
def splinter_arrow():
    k = Icon('weapon-bow-3b')
    with k.at(-4, 4, -45):
        # The shaft ends in the middle of its way, everything else flies on by itself
        k.part(star(9, [40, 25], 15, 12, x=26), 'gold', line=3.4)
        for a, d, n in ((-78, 50, 26), (-40, 58, 34), (0, 60, 40), (40, 58, 34), (78, 50, 26)):
            with k.at(24, 0, a):
                k.part(poly([(d - 24, -7, 1), (d + n - 20, -2, 1), (d - 16, 8, 1)]), 'wood', lo=4, line=3)
        k.part(poly([(-64, -8, 2), (18, -8, 1), (30, -14, 1), (24, -3, 1), (38, 2, 1), (22, 6, 1), (16, 8, 1), (-64, 8, 2)]), 'wood', lo=5, hi=3)
        for s in (-1, 1):
            k.part(poly([(-76, s * 25, 2), (-50, s * 25, 2), (-34, s * 5, 1), (-62, s * 5, 1)]), 'green', line=3, lo=4 if s > 0 else 0)
    return k


@icon('weapon-bow-4')
def wild_hunt():
    k = Icon('weapon-bow-4')
    # The head of a stag from the front, white, with green light in the eyes
    for m in (-1, 1):
        with k.at(0, 0, 0, m):
            k.part(tube([(12, -8, 11), (26, -26, 10), (44, -38, 9), (48, -62, 5)]), 'bone', lo=4)
            k.part(tube([(28, -28, 8), (24, -46, 7), (27, -62, 4)]), 'bone', lo=3)
            k.part(tube([(42, -36, 8), (56, -34, 7), (63, -44, 4)]), 'bone', lo=3)
            k.part(poly([(16, 0, 4), (44, -8, 5), (46, 4, 6), (22, 14, 5)]), 'pale', lo=4)
    k.part('M-22,-8C-20,-18 -10,-20 0,-20C10,-20 20,-18 22,-8C24,8 18,18 15,32C14,46 12,58 0,58C-12,58 -14,46 -15,32C-18,18 -24,8 -22,-8Z', 'bone', lo=8, hi=4)
    for m in (-1, 1):
        k.part(ell(m * 12, 8, 6, 5), 'soul', line=3)
    k.part(ell(0, 48, 10, 8), 'gun', lo=4, line=3)
    return k


def crossbow(k, wood='wood', steel='steel', big=1.):
    k.part('M-66,-8C-66,-14 -60,-15 -54,-14L-30,-12L44,-12L44,12L-30,12L-54,16C-60,17 -66,16 -66,10Z', wood, lo=7)
    k.limb('M14,-48L-10,0L14,48', 6.5, 'bone', line=3)
    k.part(tube([(10, -54, 9 * big), (26, -40, 13 * big), (36, -18, 17 * big), (38, 0, 18 * big), (36, 18, 17 * big), (26, 40, 13 * big), (10, 54, 9 * big)]), steel, lo=7, hi=3)


@icon('weapon-crossbow-2')
def harpoon():
    k = Icon('weapon-crossbow-2')
    with k.at(rot=-45):
        # A rope from the end of the shaft, in a loop
        k.limb('M-40,0C-66,-4 -70,-34 -46,-40C-24,-44 -16,-20 -34,-12', 9, 'wood+', line=3.4)
        k.part(box(-44, -6, 92, 12, 2), 'steel', lo=4, line=3.4)
        k.part(poly([(80, 0, 1), (38, -28, 3), (48, -7, 3), (48, 7, 3), (38, 28, 3)]), 'steel+', lo=9)
        k.part(poly([(20, -5, 1), (-2, -22, 2), (6, -5, 1)]), 'steel', line=3.2)
        k.part(poly([(20, 5, 1), (-2, 22, 2), (6, 5, 1)]), 'steel', line=3.2)
        k.part(ell(-44, 0, 11), 'gold', lo=4)
        k.on(ell(-44, 0, 4), 'ink')
    return k


@icon('weapon-crossbow-2b')
def quick_crank():
    k = Icon('weapon-crossbow-2b')
    # A chunky brass gear crank winding a bolt at speed
    k.part(sweep(4, 2, 58, 195, 340, 4, 16, 7), 'gold', line=3.4)
    k.part(poly([(44, -22, 2), (64, 4, 2), (34, 8, 2)]), 'gold', lo=4, line=3.2)
    k.part(star(8, 42, 30, x=-4, y=8), 'gold', lo=8, hi=4)
    k.part(ell(-4, 8, 20), 'steel', lo=5, line=3.2)
    k.part(ell(-4, 8, 9), 'gun', line=3)
    # Crank arm and handle sticking up-right
    k.part(tube([(-4, 8, 13), (26, -16, 11)]), 'steel+', lo=4, line=3.2)
    k.part(box(18, -32, 34, 16, 6), 'wood', lo=5, hi=3)
    # A fast bolt shooting diagonally above
    with k.at(2, -32, -30):
        k.part(box(-48, -5, 72, 10, 2), 'steel', lo=3, line=3)
        k.part(poly([(46, 0, 1), (18, -16, 2), (24, 0, 2), (18, 16, 2)]), 'gold+', lo=5, line=3)
    return k


@icon('weapon-crossbow-3')
def tripwire():
    k = Icon('weapon-crossbow-3')
    # A foot that does not see the wire between two bolts
    for x in (-54, 54):
        with k.at(x, 22, 90):
            k.part(box(-40, -5, 66, 10, 2), 'steel', lo=4, line=3.2)
            for s in (-1, 1):
                k.part(poly([(-46, s * 13, 2), (-26, s * 13, 2), (-18, s * 2, 1), (-38, s * 2, 1)]), 'red', line=3)
    with k.at(2, -10, 24):
        k.part(poly([(-16, -48, 5), (15, -48, 5), (15, -8, 6), (-16, -4, 6)]), 'blue', lo=7)
        k.part('M-20,-12L18,-14C20,0 26,6 42,10C50,13 52,20 50,28L-20,28C-24,14 -20,2 -20,-12Z', 'leather', lo=7, hi=4)
        k.part(poly([(-22, 24, 3), (51, 24, 3), (50, 35, 4), (-22, 35, 4)]), 'gun', lo=3)
    k.limb('M-54,18C-30,24 20,30 54,18', 5.5, 'glass', line=3.4)
    k.line('M-30,-4L-42,-14M-34,-24L-48,-26', 'bone', 5)
    return k


@icon('weapon-crossbow-3b')
def big_game_bolt():
    k = Icon('weapon-crossbow-3b')
    # A giant crimson-gold broadhead splitting a horned brute skull
    for m in (-1, 1):
        with k.at(0, 0, 0, m):
            k.part(tube([(24, -18, 12), (46, -28, 10), (56, -50, 6)]), 'bone', lo=4)
    k.part(poly([(-34, -26, 14), (34, -26, 14), (38, 32, 16), (-38, 32, 16)]), 'zombie', lo=9, hi=5)
    for m in (-1, 1):
        k.part(ell(m * 15, 2, 9, 8), 'gold+', line=3)
        k.on(ell(m * 15, 3, 3.6), 'ink')
    k.part(poly([(-16, 18, 3), (16, 18, 3), (12, 28, 3), (-12, 28, 3)]), 'blood-', line=3)
    # Huge crimson broadhead bolt slamming straight down-right through it
    with k.at(0, 0, -45):
        k.part(star(6, 34, 14, x=14, y=0), 'gold', line=3.2)
        k.part(box(-64, -7, 84, 14, 2), 'steel', lo=4, line=3.2)
        k.part(poly([(68, 0, 1), (10, -28, 3), (24, 0, 3), (10, 28, 3)]), 'red', lo=8, hi=4)
        k.part(poly([(52, 0, 1), (20, -11, 2), (28, 0, 2), (20, 11, 2)]), 'gold+', line=2.8)
    return k


@icon('weapon-crossbow-4')
def ballista():
    k = Icon('weapon-crossbow-4')
    with k.at(rot=-45, sx=.9):
        crossbow(k, 'wood', 'wood-', 1.25)
        for s in (-1, 1):
            k.part(box(16, s * 32 - 11, 26, 22, 5), 'bone', lo=5)
            k.line(f'M24,{s * 32 - 9}L24,{s * 32 + 9}M33,{s * 32 - 9}L33,{s * 32 + 9}', '-', 3)
        k.part(box(-56, -9, 112, 18, 3), 'wood+', lo=6)
        for x in (-36, 14):
            k.part(box(x, -12, 11, 24, 3), 'gun', lo=4, line=3)
        k.part(poly([(94, 0, 1), (46, -26, 3), (56, 0, 3), (46, 26, 3)]), 'steel', lo=10, hi=4)
    return k


@icon('weapon-tribow-2')
def crossfire():
    k = Icon('weapon-tribow-2')
    # All three in the same place
    with k.at(16, -16):
        k.part(ell(0, 0, 40), 'bone', lo=6)
        k.part(ell(0, 0, 28), 'red', lo=5, line=3)
        k.part(ell(0, 0, 14), 'bone+', line=3)
    for a in (-90, 0, -45):
        with k.at(16, -16, a):
            arrow(k, -88, -2, 'blue', 9, 12, 'wood+')
    return k


@icon('weapon-tribow-2b')
def spark_arrows():
    k = Icon('weapon-tribow-2b')
    # Three arrows fanned out, with a bold jagged lightning bolt jumping across them
    for a in (-26, 26, 0):
        with k.at(-22, 22, a - 45):
            arrow(k, -32, 66, 'orange', 8, 12, 'wood+', 'gold')
    # Clean non-crossing lightning bolt cutting across the arrows
    k.part(poly([
        (-46, -24, 1), (-6, -24, 1), (-16, -2, 1), (20, -2, 1), (8, 18, 1), (46, 18, 1),
        (16, 48, 1), (20, 26, 1), (-12, 26, 1), (-4, 8, 1), (-38, 8, 1),
    ]), 'gold+', lo=6, hi=3)
    return k


@icon('weapon-tribow-3')
def frost_arrows():
    k = Icon('weapon-tribow-3')
    # A bold ice crystal star behind three frosted arrows
    k.part(star(6, 54, 24, x=8, y=-8), 'glass', lo=6, hi=4)
    k.part(star(6, 30, 14, x=8, y=-8), 'bone+', line=3)
    for off, d in ((-20, -6), (20, -6), (0, 10)):
        with k.at(off * .6, off * .6, -45):
            k.part(box(-58 + d, -5, 78, 10, 2), 'wood+', line=3)
            for s in (-1, 1):
                k.part(poly([(-62 + d, s * 13, 2), (-44 + d, s * 13, 2), (-36 + d, s * 2, 1), (-54 + d, s * 2, 1)]), 'blue', line=2.8)
            k.part(poly([(52 + d, 0, 1), (26 + d, -15, 2), (14 + d, 0, 2), (26 + d, 15, 2)]), 'glass+', lo=5, line=3.2)
    return k


@icon('weapon-tribow-3b')
def piercing_arrows():
    k = Icon('weapon-tribow-3b')
    # One bright steel arrow ripping straight through three stacked plates in a row
    for d in (-30, 2, 34):
        with k.at(d * .7, -d * .7, -45):
            k.part(box(-8, -32, 16, 64, 5), 'wood', lo=5, hi=3)
            k.part(poly([(-8, -10, 1), (8, -16, 1), (8, 16, 1), (-8, 10, 1)]), 'soot', line=2.4)
    with k.at(0, 0, -45):
        k.part(box(-66, -6, 114, 12, 2), 'steel+', lo=4, line=3.2)
        for s in (-1, 1):
            k.part(poly([(-72, s * 16, 2), (-52, s * 16, 2), (-42, s * 3, 1), (-62, s * 3, 1)]), 'glass', line=3)
        k.part(poly([(72, 0, 1), (38, -20, 2), (46, 0, 2), (38, 20, 2)]), 'glass+', lo=6, hi=3)
    return k


@icon('weapon-tribow-4')
def rain_of_heaven():
    k = Icon('weapon-tribow-4')
    for x, y, c in ((-36, 16, 'glass'), (36, 16, 'gold'), (0, 36, 'orange')):
        with k.at(x, y, 90):
            arrow(k, -54, 24, c, 9, 13, 'wood+')
    k.part(blob([(-60, -26), (-52, -46), (-30, -48), (-16, -64), (12, -62), (26, -48), (50, -46), (60, -26), (46, -12), (16, -14), (-14, -10), (-46, -12)]), 'bone', lo=10, hi=6)
    return k


# --- Leap ---------------------------------------------------------------------------------------------------
def caltrop(k, x, y, a=0, s=1., c='steel'):
    with k.at(x, y, a, s):
        k.part(poly([(0, -34, 1), (11, -6, 2), (30, 16, 1), (-30, 16, 1), (-11, -6, 2)]), c + '+').on('M1,-44L44,-44L44,22L8,22Z', c)


@icon('ability-leap-2')
def barbed():
    k = Icon('ability-leap-2')
    # A bare foot with a spike in it
    with k.at(-4, -8, 14):
        k.part(poly([(-20, -56, 5), (12, -56, 5), (12, -16, 6), (-22, -12, 6)]), 'soot', lo=7)
        k.part('M-22,-22L12,-26C14,-8 24,-4 42,2C54,6 56,14 52,24C40,30 -16,30 -26,22C-30,8 -22,-6 -22,-22Z', 'zombie', lo=8, hi=4)
        for x in (32, 42):
            k.line(f'M{x},14L{x + 2},24', '-', 3)
    caltrop(k, 10, 44, 6, 1.15)
    caltrop(k, -44, 48, -10, .7)
    k.part('M34,20C42,30 44,36 38,41C31,44 26,38 28,32C29,28 32,25 34,20Z', 'blood', line=3)
    return k


@icon('ability-leap-3')
def parting_shot():
    k = Icon('ability-leap-3')
    # Back over the spikes, and an arrow the other way
    k.part(sweep(-4, 40, 58, 200, 318, 4, 17, 7), 'glass', line=3.4)
    k.part(poly([(28, -26, 3), (62, 6, 3), (22, 14, 3)]), 'glass', lo=5, line=3.4)
    with k.at(0, -40, 180):
        arrow(k, -46, 50, 'green', 10, 15)
    for x, a in ((-40, -8), (2, 4), (42, 8)):
        caltrop(k, x, 48, a, .78)
    return k


@icon('ability-leap-4')
def bait():
    k = Icon('ability-leap-4')
    with k.at(-2, -8, -35):
        k.part(box(-62, -7, 60, 14, 4), 'bone', lo=5)
        for s in (-1, 1):
            k.part(ell(-60, s * 9, 11), 'bone', lo=4)
        k.part('M-26,0C-30,-28 -4,-40 22,-36C50,-32 58,-12 54,6C50,30 24,38 2,34C-16,30 -24,18 -26,0Z', 'blood', lo=10, hi=6)
        k.part(ell(24, -2, 22, 19), 'red+', lo=6, line=3)
        k.part(ell(26, -2, 7), 'bone', line=3)
    for x, a in ((-38, -8), (40, 8)):
        caltrop(k, x, 48, a, .72)
    return k


@icon('ability-leap-5')
def owls_flight():
    k = Icon('ability-leap-5')
    for m in (-1, 1):
        with k.at(0, 0, 0, m):
            for a, r in ((58, 46), (34, 58), (10, 66), (-16, 68)):
                with k.at(14, 2, a):
                    k.part(poly([(0, -9, 4), (r - 12, -11, 7), (r, 0, 7), (r - 12, 10, 7), (0, 9, 4)]), 'violet' if a in (58, 10) else 'violet+', lo=5, line=3.2)
    k.part('M-28,-26L-26,-50L-12,-40L12,-40L26,-50L28,-26C34,0 24,46 0,54C-24,46 -34,0 -28,-26Z', 'pale', lo=8, hi=4)
    for m in (-1, 1):
        k.part(ell(m * 13, -16, 13), 'gold', line=3.2)
        k.on(ell(m * 12, -15, 6), 'ink')
    k.part(poly([(-7, -6, 2), (7, -6, 2), (0, 10, 2)]), 'orange', line=3)
    k.line('M-10,22L-4,28L0,22L4,28L10,22M-6,36L0,42L6,36', '-', 3.2)
    return k


# --- The dog -------------------------------------------------------------------------------------------------
def head(k, fur='wood', ear='hair', eye='bone+', jaw=True, plain=False):
    """Head of a dog from the side, looking to the right. plain: small, one of several"""
    if jaw:
        k.part(poly([(-10, 6, 6), (8, 10, 3), (40, 32, 6), (30, 42, 7), (-4, 34, 10)]), fur, lo=6)
        k.part(poly([(-2, 4, 3), (40, 4, 3), (35, 30, 5), (6, 22, 6)]), 'blood-', line=3)
        k.part(poly([(28, 32, 1), (33, 17, 1), (40, 32, 1)]), 'bone', line=2.4)
        for x in (36,) if plain else (18, 36):
            k.part(poly([(x - 6, 4, 1), (x + 6, 4, 1), (x + 1, 20, 1)]), 'bone', line=2.4)
    k.part('M-34,2C-38,-18 -26,-34 -6,-34C6,-34 12,-26 16,-18L40,-16C50,-15 53,-8 51,0C50,7 46,9 40,9L8,10C2,24 -10,30 -20,26C-30,22 -33,12 -34,2Z', fur)
    k.lo('M60,2L14,2C6,2 4,14 -6,18C-14,20 -26,16 -38,8L-38,40L60,40Z')
    k.part(ell(47, -14, 8, 7), 'gun', lo=0 if plain else 3, line=3)
    k.on(ell(3, -10, 7, 7.5), eye, free=True).on(ell(5.5, -9, 3.8), 'ink', free=True)
    k.line('M-8,-21L13,-12', 'ink', 4.6)
    k.part('M-14,-30C-30,-44 -50,-42 -62,-28C-54,-14 -36,-6 -20,-10C-12,-14 -10,-24 -14,-30Z', ear, lo=6, hi=0 if plain else 3)


@icon('ability-sic-2')
def good_boy():
    k = Icon('ability-sic-2')
    k.part(poly([(-46, 26, 6), (-2, 26, 6), (14, 62, 8), (-56, 62, 8)]), 'wood', lo=8)
    k.part(poly([(-52, 24, 6), (4, 24, 6), (0, 42, 5), (-20, 58, 4), (-48, 42, 5)]), 'red', lo=6)
    with k.at(-8, -4, 0, 1.12):
        head(k, jaw=False)
    # What it has found
    k.part(ell(40, 20, 20), 'gold', lo=5, hi=4)
    k.part(ell(40, 20, 11), 'gold+', line=3)
    return k


@icon('ability-sic-3')
def hamstring():
    k = Icon('ability-sic-3')
    # A leg between the teeth
    with k.at(30, 6, 8):
        k.part(poly([(-17, -62, 5), (17, -62, 5), (15, 26, 6), (-15, 26, 6)]), 'zombie', lo=8, hi=4)
        k.part('M-17,22L16,22C18,32 34,34 36,44L36,54L-18,54Z', 'leather', lo=6)
    with k.at(-24, 0, 0, 1.06):
        k.part(poly([(-10, 6, 6), (8, 10, 3), (56, 26, 6), (50, 38, 7), (-4, 38, 10)]), 'wood', lo=6)
        for x in (28, 46):
            k.part(poly([(x - 6, 27, 1), (x + 1, 10, 1), (x + 7, 29, 1)]), 'bone', line=2.6)
        k.part('M-34,2C-38,-18 -26,-34 -6,-34C6,-34 12,-28 16,-22L54,-20C64,-19 67,-12 65,-4C64,3 60,5 54,5L8,8C2,24 -10,30 -20,26C-30,22 -33,12 -34,2Z', 'wood', lo=7, hi=4)
        for x in (30, 48):
            k.part(poly([(x - 6, 3, 1), (x + 6, 3, 1), (x + 1, 17, 1)]), 'bone', line=2.6)
        k.part(ell(61, -18, 8, 7), 'gun', lo=3, line=3)
        k.on(ell(3, -10, 7, 7.5), 'bone+', free=True).on(ell(5.5, -9, 3.8), 'ink', free=True)
        k.line('M-8,-21L13,-12', 'ink', 4.6)
        k.part('M-14,-30C-30,-44 -44,-42 -52,-28C-48,-14 -36,-6 -20,-10C-12,-14 -10,-24 -14,-30Z', 'hair', lo=6, hi=3)
    for x, y in ((14, 46), (28, 58)):
        k.part(f'M{x},{y - 11}C{x + 7},{y - 2} {x + 8},{y + 3} {x + 3},{y + 7}C{x - 4},{y + 9} {x - 8},{y + 4} {x - 6},{y - 1}C{x - 5},{y - 4} {x - 2},{y - 7} {x},{y - 11}Z', 'blood', line=2.8)
    return k


@icon('ability-sic-4')
def pack_call():
    k = Icon('ability-sic-4')
    # A wolf that howls, and the moon behind it
    k.part(ell(18, -14, 46), 'gold+', lo=6)
    k.on(ell(32, -32, 8), 'gold').on(ell(40, -4, 6), 'gold')
    k.part('M-52,60C-56,30 -44,8 -26,-8C-30,-24 -22,-34 -10,-36L20,-62C26,-66 32,-62 30,-55L16,-26C20,-14 12,-2 4,6C14,24 20,42 20,60Z', 'night', lo=9, hi=5)
    k.part('M-26,-20C-46,-26 -56,-20 -62,-8C-48,2 -34,2 -24,-6Z', 'night-', lo=4)
    k.on(ell(-2, -28, 4.6), 'glass+', free=True)
    k.part(ell(26, -60, 6), 'gun', line=3)
    k.line('M-24,20L-14,30L-10,20M-20,40L-8,48L-4,38', '+', 4)
    return k


@icon('ability-sic-5')
def cerberus():
    k = Icon('ability-sic-5')
    # One neck, three heads as a fan, fire behind them
    for y, a in ((-24, -28), (24, 28)):
        k.part(tube([(-62, 0, 40), (-34, y * .9, 30), (-12, y * 1.5, 26)]), 'soot-')
    k.part(tube([(-66, 0, 48), (-30, 0, 36), (0, 0, 28)]), 'soot', lo=8)
    k.limb('M-46,-25C-38,-10 -38,10 -46,25', 10, 'red', line=3.2)
    for x, y, a in ((-4, -46, -20), (-4, 44, 20), (22, -4, 0)):
        with k.at(x, y, a, .72):
            head(k, 'soot', 'night-', 'orange+', plain=True)
    return k


# --- Dive roll ------------------------------------------------------------------------------------------------
@icon('ability-roll-2')
def rolling_start():
    k = Icon('ability-roll-2')
    # Out of the roll straight into a run: a boot, and the dust at its heel
    k.part(blob([(-30, 34), (-44, 22), (-54, 30), (-66, 34), (-58, 46), (-62, 58), (-44, 60), (-26, 58)]), 'bone', lo=6)
    for y, w in ((-26, 34), (-6, 26)):
        k.part(tube([(-28, y, 10), (-28 - w, y + 3, 4)]), 'glass', line=3)
    with k.at(12, 4, -14):
        k.part('M-22,-52L16,-52C16,-28 16,-14 22,-8C32,0 52,4 54,22L54,32L-26,32C-28,10 -20,-10 -22,-52Z', 'blue', lo=9, hi=5)
        k.part(poly([(-29, -60, 6), (23, -60, 6), (23, -43, 6), (-29, -43, 6)]), 'steel', lo=5)
        k.part(poly([(-31, 26, 5), (56, 26, 6), (58, 40, 6), (4, 40, 3), (-8, 36, 2), (-12, 42, 3), (-31, 42, 5)]), 'bone', lo=5)
        k.line('M6,-20L20,-22M9,-8L23,-13M17,2L30,-4', 'bone', 5)
    return k


@icon('ability-roll-3')
def low_profile():
    k = Icon('ability-roll-3')
    # Teeth that close on nothing, just above somebody who is no longer there
    k.part(poly([(-52, -58, 12), (52, -58, 12), (46, -26, 8), (-46, -26, 8)]), 'blood', lo=8)
    for i in range(5):
        x = -36 + i * 18
        k.part(poly([(x - 8, -30, 2), (x + 8, -30, 2), (x, -4, 1)]), 'bone', lo=4, line=3)
    k.part(sweep(0, 72, 66, 208, 330, 4, 13, 7), 'gold', line=3.2)
    with k.at(-6, 40):
        k.part(tube([(-34, 10, 26), (-10, 2, 32), (16, 6, 28)]), 'blue', lo=8)
        k.part(ell(34, 4, 20), 'skin', lo=6)
        k.on('M10,-30L60,-30L60,-2L38,-4L30,6L10,10Z', 'hair')
        k.on(ell(44, 7, 3.6, 5), 'ink', free=True)
    return k


@icon('ability-roll-4')
def bowling():
    k = Icon('ability-roll-4')

    def pin(x, y, a, s=1.):
        with k.at(x, y, a, s):
            k.part('M0,-46C10,-46 13,-36 10,-27C8,-18 10,-12 14,-2C20,14 18,32 10,40L-10,40C-18,32 -20,14 -14,-2C-10,-12 -8,-18 -10,-27C-13,-36 -10,-46 0,-46Z', 'bone', lo=6, hi=4)
            k.on(box(-14, -24, 28, 5, 0), 'red').on(box(-14, -15, 28, 5, 0), 'red')
    pin(-34, -22, -34, .92)
    pin(40, -18, 38, .92)
    pin(4, -20, 6)
    k.part(ell(-4, 34, 31), 'blue', lo=9, hi=6)
    for x, y in ((4, 20), (15, 28), (3, 33)):
        k.on(ell(x, y, 4.4), 'ink')
    return k


@icon('ability-roll-5')
def human_cannonball():
    k = Icon('ability-roll-5')
    # Out of a striped barrel, head first
    with k.at(rot=-42):
        k.part(star(9, [48, 34], 10, 5, x=2, y=0), 'orange').on(star(9, [34, 24], 10, 5, x=2, y=0), 'gold')
        k.part(poly([(-76, -22, 14), (2, -28, 4), (2, 28, 4), (-76, 22, 14)]), 'bone', lo=9)
        for x in (-62, -34, -8):
            k.on(poly([(x, -40, 0), (x + 14, -40, 0), (x + 14, 40, 0), (x, 40, 0)]), 'red')
        k.part(box(-4, -32, 13, 64, 4), 'gold', lo=6)
        k.part(tube([(16, 0, 34), (34, 0, 32)]), 'red', lo=8)
        k.part(ell(54, 0, 25), 'bone', lo=7, hi=5)
        k.part(poly([(56, -15, 8), (76, -13, 8), (76, 13, 8), (56, 15, 8)]), 'skin', line=3.2)
        for s in (-1, 1):
            k.on(ell(66, s * 6, 4, 3.4), 'ink', free=True)
    k.part(ell(-30, 48, 16), 'wood', lo=5)
    k.part(ell(-30, 48, 5), 'gold', line=3)
    return k
