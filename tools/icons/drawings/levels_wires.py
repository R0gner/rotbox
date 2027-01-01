"""Mono-Wire, Twin Mono-Wire and Heavy Mono-Wire with their levels: a fat grip and a wire that glows white inside"""
import math

from kit import Icon, box, ell, flame, icon, poly, star


def wire(k, d, w=13):
    """Glowing wire along an open path: orange outside, white inside"""
    k.limb(d, w, 'orange', line=3.2)
    k.limb(d, w * .56, 'gold', line=0, solid=False)
    k.limb(d, w * .24, 'bone', line=0, solid=False)


def grip(k, x, y, a, s=1., body='gun', band='orange', cap='steel'):
    """The grip, its wire comes out at (0, 0) and it points to the right"""
    with k.at(x, y, a, s):
        k.part(box(-52, -11, 46, 22, 7), body, lo=7)
        for n in range(3):
            k.on(poly([(-43 + n * 11, -14), (-37 + n * 11, -14), (-41 + n * 11, 14), (-47 + n * 11, 14)], 0), band)
        k.hi('M-46,-7.5L-14,-7.5L-14,-4.5L-46,-4.5Z')
        k.part(box(-10, -15, 12, 30, 4), cap, lo=4, hi=2)
        k.part(box(-60, -13, 10, 26, 4), cap, lo=4)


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


LASH = 'M-14,18C6,-4 34,4 30,22C26,38 2,28 12,4C20,-16 36,-22 50,-44'


@icon('weapon-monowire')
def monowire():
    k = Icon('weapon-monowire')
    wire(k, LASH)
    grip(k, -14, 18, -48)
    return k


@icon('weapon-monowire-2')
def hot_tip():
    k = Icon('weapon-monowire-2')
    wire(k, LASH)
    # The end of it glows like a star
    k.part(star(8, 27, 13, 10, 2, 50, -44), 'red')
    k.on(star(8, 20, 11, 10, 2, 50, -44), 'gold').on(ell(50, -44, 8), 'bone+')
    grip(k, -14, 18, -48, 1, 'night', 'glass')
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
def second_helping():
    k = Icon('weapon-monowire-3')
    # There and back again
    wire(k, 'M-20,8C0,-40 40,-52 56,-26C70,0 34,26 4,18')
    k.part(poly([(12, -2, 2), (14, 38, 2), (-16, 16, 2)]), 'gold', lo=4)
    grip(k, -20, 12, -58, 1, 'plum', 'pink')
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
    wire(k, 'M-18,24C2,8 36,14 34,-6C32,-24 10,-20 16,-4C22,10 46,-14 58,-46')
    grip(k, -18, 24, -42, 1, 'red', 'gold', 'gold')
    return k


def fork(k, x, y, a, s=1., body='plum', band='orange', cap='steel'):
    """Two wires come out of it, at (9, -13) and (9, 13)"""
    with k.at(x, y, a, s):
        for d in (-1, 1):
            k.part(box(-6, d * 13 - 5.5, 17, 11, 3), cap, lo=3)
    grip(k, x, y, a, s, body, band, cap)


def pair(k, body, band, cap, more=None):
    with k.at(rot=-45):
        for d in (-1, 1):
            wire(k, f'M6,{d * 13}C20,{d * 48} 44,{d * 2} 50,{d * 24}C54,{d * 42} 66,{d * 42} 74,{d * 30}', 14)
        if more:
            more()
        fork(k, 0, 0, 0, 1, body, band, cap)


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


def heavy(k, body='gun', band='orange', cap='steel', d='M26,-4C40,-44 84,-30 76,2C70,26 42,20 48,-4C54,-26 84,-22 108,-28'):
    """The grip for two hands with a drum"""
    with k.at(rot=-42):
        wire(k, d, 15)
        k.part(box(-62, -10, 64, 20, 6), body, lo=6)
        for n in range(3):
            k.on(poly([(-52 + n * 13, -14), (-45 + n * 13, -14), (-49 + n * 13, 14), (-56 + n * 13, 14)], 0), band)
        k.part(box(-70, -14, 12, 28, 4), cap, lo=4)
        k.part(ell(8, 0, 25), cap, lo=8, hi=3)
        k.part(ell(8, 0, 13), 'orange', lo=3, line=3)
        k.on(ell(7, -1, 6), 'gold')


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
