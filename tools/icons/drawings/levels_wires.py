"""Mono-Wire, Twin Mono-Wire and Heavy Mono-Wire with their levels: the hand of an android, and a wire that glows white inside and comes out of its wrist"""
import math

from kit import Icon, box, ell, flame, icon, poly, star


def wire(k, d, w=13):
    """Glowing wire along an open path: orange outside, white inside"""
    k.limb(d, w, 'orange', line=3.2)
    k.limb(d, w * .56, 'gold', line=0, solid=False)
    k.limb(d, w * .24, 'bone', line=0, solid=False)


def port(k, x, y, r=8):
    """Where a wire comes out of the metal"""
    k.part(ell(x, y, r), 'gun', line=3.2)
    k.on(ell(x, y, r * .62), 'gold').on(ell(x, y, r * .3), 'bone+')


def hand(k, metal='steel', joint='gun'):
    """A mechanical hand that points to the right, its wrist at (0, 0): thumb, four fingers in two pieces, the back of the hand"""
    with k.at(16, 15, 42):
        k.part(box(-4, -7, 21, 14, 5), metal, lo=4)
        k.part(box(14, -6, 16, 12, 5), metal, lo=4)
    for y, a, n in ((-16.5, -11, .9), (-5.5, -3, 1.06), (5.5, 4, 1), (16, 12, .82)):
        with k.at(36, y, a):
            k.part(box(-5, -5.6, 21 * n, 11.2, 4), metal, lo=4)
            k.part(box(21 * n - 7, -5.2, 19 * n, 10.4, 5), metal, lo=4, hi=2)
    k.part(poly([(5, -15, 5), (36, -22, 6), (40, 20, 6), (5, 15, 5)]), metal, lo=7, hi=3)
    for y in (-15, -5, 6, 15):
        k.on(ell(35, y, 3.6), joint)


def arm(k, body='gun', band='orange', half=14, long=48, metal='steel'):
    """The forearm it grows out of, with a ring at the wrist"""
    k.part(poly([(-long, -half - 3, 6), (-4, -half, 4), (-4, half, 4), (-long, half + 3, 6)]), body, lo=8, hi=3)
    k.on(box(-long + 9, -40, 7, 80, 0), band)
    k.part(box(-8, -half - 3, 15, half * 2 + 6, 5), metal, lo=5, hi=2)


def single(k, d, body='gun', band='orange', metal='steel', w=13):
    """One wire out of the middle of the wrist, over the back of the hand"""
    arm(k, body, band, 17, metal=metal)
    with k.at(0, 0, 0, 1.3):
        hand(k, metal)
    wire(k, d, w)
    port(k, 0, 0, 9)


def legs(k, x, y, s=1.):
    """Two legs of one of them, in torn trousers"""
    with k.at(x, y, 0, s):
        k.part(poly([(-25, -34, 6), (25, -34, 6), (23, 26, 3), (5, 26, 3), (1, -8, 2), (-3, 26, 3), (-21, 26, 3)]), 'night', lo=7, hi=3)
        for d in (-14, 15):
            k.part(poly([(d - 10, 22, 4), (d + 10, 22, 4), (d + 15, 38, 5), (d - 10, 38, 4)]), 'zombie', lo=4)


def head(k, x, y, a=0, s=.6, eyes='gold'):
    with k.at(x, y, a, s):
        k.part(poly([(-26, -26, 9), (26, -26, 9), (26, 24, 9), (-26, 24, 9)]), 'zombie', lo=8)
        k.on(ell(-9, -2, 6), eyes).on(ell(12, -2, 6), eyes)
        k.on(ell(-8, -2, 2.4), 'ink').on(ell(13, -2, 2.4), 'ink')
        k.line('M-10,14L12,12', 'ink', 4)


LASH = 'M0,0C2,-62 62,-82 84,-54C98,-34 74,-18 68,-36C64,-58 102,-70 122,-48'


@icon('weapon-monowire')
def monowire():
    k = Icon('weapon-monowire')
    with k.at(rot=-45):
        single(k, LASH)
    return k


@icon('weapon-monowire-2')
def hot_tip():
    k = Icon('weapon-monowire-2')
    with k.at(rot=-45):
        single(k, LASH, 'night', 'glass')
        # The end of it glows like a star
        k.part(star(8, 27, 13, 10, 2, 122, -48), 'red')
        k.on(star(8, 20, 11, 10, 2, 122, -48), 'gold').on(ell(122, -48, 8), 'bone+')
    return k


@icon('weapon-monowire-2b')
def deadline():
    k = Icon('weapon-monowire-2b')
    # A burning line on the ground, and one foot too far
    for x, y, a, s in ((-50, 22, -14, .7), (-24, 30, -6, .85), (4, 34, 0, .8), (34, 30, 8, .85), (58, 20, 16, .66)):
        flame(k, x, y, a, s)
    with k.at(0, -24, 14, 1.15):
        k.part(poly([(-15, -40, 4), (15, -40, 4), (13, 6, 4), (-13, 6, 4)]), 'night', lo=6, hi=3)
        k.part(poly([(-14, 2, 4), (14, 2, 4), (38, 14, 7), (38, 25, 4), (-14, 25, 4)]), 'zombie', lo=5)
    wire(k, 'M-64,32C-30,60 34,60 68,30', 15)
    return k


@icon('weapon-monowire-3')
def merry_go_round():
    k = Icon('weapon-monowire-3')
    # All the way round the hand that holds it up, behind it and in front of it
    wire(k, 'M-50,-4C-50,-34 50,-34 50,-4', 13)
    with k.at(0, 20, -90, .8):
        arm(k, 'plum', 'pink')
        hand(k)
    wire(k, 'M0,20C-20,26 -52,20 -50,-4', 13)
    wire(k, 'M50,-4C50,16 26,26 8,38', 13)
    k.part(poly([(20, 22, 2), (18, 54, 2), (-10, 46, 2)]), 'gold', lo=4)
    port(k, 0, 20, 8)
    return k


@icon('weapon-monowire-3b')
def house_arrest():
    k = Icon('weapon-monowire-3b')
    legs(k, 0, 0, 1.25)
    for y in (2, 18):
        wire(k, f'M-36,{y - 5}C-28,{y + 9} 26,{y + 9} 36,{y - 5}', 9)
    wire(k, 'M34,14C52,10 50,-14 62,-26', 8)
    return k


@icon('weapon-monowire-4')
def burnout():
    k = Icon('weapon-monowire-4')
    k.part(star(11, [44, 34], 23, 6, 2, 22, -20), 'red')
    k.on(star(11, [33, 26], 18, 6, 2, 22, -20), 'orange').on(star(11, [23, 18], 13, 6, 2, 22, -20), 'gold')
    with k.at(-18, 24, -45, .8):
        single(k, LASH, 'red', 'gold', 'gold')
    return k


def pair(k, body, band, metal, more=None):
    """Two wires, out of both sides of the wrist"""
    with k.at(rot=-45):
        arm(k, body, band, 17, metal=metal)
        with k.at(0, 0, 0, 1.3):
            hand(k, metal)
        for d in (-1, 1):
            wire(k, f'M0,{d * 18}C4,{d * 62} 48,{d * 66} 72,{d * 46}C88,{d * 32} 100,{d * 52} 118,{d * 36}', 13)
            port(k, 0, d * 18, 9)
        if more:
            more()


@icon('weapon-twinwire')
def twinwire():
    k = Icon('weapon-twinwire')
    pair(k, 'plum', 'pink', 'steel')
    return k


@icon('weapon-twinwire-2')
def hot_gossip():
    k = Icon('weapon-twinwire-2')
    # One whispers fire into the ear of the other
    head(k, -34, 16, -6, 1.05)
    head(k, 36, 16, 6, 1.05)
    wire(k, 'M-34,-22C-26,-58 26,-58 34,-24', 9)
    flame(k, -34, -8, -4, .8)
    flame(k, 36, -8, 6, .8)
    return k


@icon('weapon-twinwire-3')
def hands_off():
    k = Icon('weapon-twinwire-3')
    # A hand that should have stayed where it was, inside a ring of wire
    wire(k, 'M0,-52A52,52 0 1 1 -.1,-52', 11)
    with k.at(2, 4, 8, 1.05):
        for x, y, a, n in ((-17, -6, -16, 26), (-6, -12, -5, 31), (6, -12, 5, 29), (17, -6, 16, 23)):
            with k.at(x, y, a):
                k.part(box(-5.5, -n, 11, n + 8, 5), 'zombie', lo=3)
        k.part(poly([(-22, -8, 6), (22, -8, 6), (18, 26, 10), (-16, 26, 10)]), 'zombie', lo=7)
        with k.at(-20, 12, -58):
            k.part(box(-5.5, -22, 11, 28, 5), 'zombie', lo=3)
    return k


@icon('weapon-twinwire-4')
def in_it_together():
    k = Icon('weapon-twinwire-4')
    head(k, 0, -32, 0, .92)
    head(k, -36, 28, -8, .92)
    head(k, 36, 28, 8, .92)
    wire(k, 'M0,-16L-32,34L32,34L0,-16', 9)
    k.part(star(8, 15, 7, 10, 1.5, 0, -14), 'gold', line=3)
    return k


def heavy(k, body='gun', band='orange', metal='steel'):
    """A forearm like a cannon, with the drum for a thick wire in it"""
    with k.at(rot=-42):
        with k.at(4, 0, 0, 1.15):
            hand(k, metal)
        k.part(poly([(-84, -30, 9), (-22, -40, 10), (6, -27, 6), (6, 27, 6), (-22, 40, 10), (-84, 30, 9)]), body, lo=13, hi=5)
        for x in (-76, -62):
            k.on(box(x, -50, 7, 100, 0), band)
        k.part(ell(-24, 0, 27), metal, lo=9, hi=4)
        wire(k, 'M-24,0C-22,-88 62,-96 108,-44', 27)
        port(k, -24, 0, 16)


@icon('weapon-longwire')
def longwire():
    k = Icon('weapon-longwire')
    heavy(k)
    return k


@icon('weapon-longwire-2')
def sonic_boom():
    k = Icon('weapon-longwire-2')
    # The bang at its end, in rings
    wire(k, 'M-58,54C-30,48 -36,10 -4,10', 15)
    with k.at(18, -12):
        k.part(star(12, [54, 42], 32, 5, 2), 'steel', lo=6)
        k.on(ell(0, 0, 29), 'bone+').on(ell(0, 0, 23), 'orange').on(ell(0, 0, 15), 'gold').on(ell(0, 0, 8), 'bone+')
    return k


@icon('weapon-longwire-3')
def campfire():
    k = Icon('weapon-longwire-3')
    flame(k, 0, 12, 0, 1.75)
    # A bone among the logs
    for a, c in ((20, 'wood'), (-20, 'wood')):
        with k.at(0, 34, a):
            k.part(box(-50, -8.5, 100, 17, 7), c, lo=6, hi=2)
            k.part(ell(50 if a > 0 else -50, 0, 7, 8.5), 'hair', line=3)
    return k


@icon('weapon-longwire-4')
def lighthouse():
    k = Icon('weapon-longwire-4')
    # Its light is a wire
    wire(k, 'M4,-34L74,-50', 15)
    wire(k, 'M-4,-34L-56,-22', 11)
    k.part(poly([(-17, -18, 2), (17, -18, 2), (27, 58, 4), (-27, 58, 4)]), 'bone', lo=9)
    for y in (-4, 28):
        k.on(box(-40, y, 80, 16, 0), 'red')
    k.lo('M12,-24L40,-24L40,70L18,70Z')
    k.part(box(-14, -46, 28, 24, 3), 'gold', line=3.2)
    k.on(ell(0, -34, 7), 'bone+')
    k.part(box(-23, -25, 46, 9, 3), 'gun', lo=3)
    k.part(poly([(-20, -44, 3), (0, -64, 4), (20, -44, 3)]), 'red', lo=6)
    return k
