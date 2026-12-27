"""Levels of the pistol: Last Shot or Reload Shove, Double Shot or Fan Shot, The Judge"""
from kit import Icon, box, ell, icon, poly, star


def body(k, slide, frame, grip):
    """The pistol of guns.py in other colours"""
    k.limb('M-8,10C-6,34 24,34 24,8', 7, frame, line=3.2)
    k.limb('M6,8C7,14 6,17 3,20', 5, 'gun+', line=2.4)
    k.part(poly([(-46, 0, 6), (-8, 0, 4), (-14, 26, 8), (-20, 56, 7), (-58, 52, 8), (-50, 22, 8)]), grip)
    k.lo('M-22,-4L10,-4L0,70L-70,70L-60,45L-34,45Z').hi('M-41,13L-34,13L-39,34L-46,33Z')
    k.part(box(-46, -8, 92, 18, 5), frame, lo=6)
    k.part(poly([(-54, -38, 8), (52, -38, 6), (56, -32, 5), (56, 0, 5), (-54, 0, 6)]), slide)


@icon('weapon-pistol-2')
def last_shot():
    k = Icon('weapon-pistol-2')
    with k.at(rot=-24):
        # The last round leaves the barrel: one big burst
        k.part(star(8, [40, 26], 15, 8, x=78, y=-20), 'orange')
        k.on(star(8, [26, 17], 9, 8, x=76, y=-20), 'gold').on(ell(72, -20, 9), 'gold+')
        body(k, 'gold', 'gun', 'red')
        k.lo('M-60,-13L62,-13L62,10L-60,10Z').hi('M4,-32L42,-32L42,-26L4,-26Z')
        k.line('M-43,-27L-43,-10M-33,-27L-33,-10', 'ink', 3.4)
        # A window, and the round that is left
        k.part(box(-20, -30, 34, 17, 4), 'gun', line=3)
        k.on(box(-14, -26, 22, 9, 3), 'red+')
    return k


@icon('weapon-pistol-3')
def double_shot():
    k = Icon('weapon-pistol-3')
    with k.at(rot=-24):
        # Two bullets, one right behind the other
        for x in (90, 62):
            with k.at(x, -20):
                k.part('M-20,-12L4,-12C16,-10 22,-5 25,0C22,5 16,10 4,12L-20,12Z', 'gold', lo=6, hi=3)
                k.on(box(-20, -13, 9, 26, 1), 'orange')
        with k.at(-14, 4, 0, .9):
            body(k, 'night', 'gun', 'gun')
            k.lo('M-60,-13L62,-13L62,10L-60,10Z').hi('M-14,-32L40,-32L40,-26L-14,-26Z')
            for x in (-36, -14):
                k.on(ell(x, -18, 8), 'ink').on(ell(x, -18, 5), 'gold+')
    return k


@icon('weapon-pistol-4')
def judge():
    k = Icon('weapon-pistol-4')
    with k.at(rot=-24):
        k.limb('M-14,14C-10,38 20,36 20,12', 7, 'gold', line=3.2)
        k.limb('M2,12C4,18 3,22 0,25', 5, 'gun+', line=2.4)
        # Curved grip of bone
        k.part('M-40,-6L-12,2C-14,22 -22,34 -24,50C-26,64 -62,62 -62,46C-62,32 -46,20 -40,-6Z', 'bone')
        k.lo('M-22,-6L0,0L-10,70L-62,70L-58,52C-40,54 -28,34 -22,-6Z')
        k.on(ell(-42, 36, 5), 'gold-')
        # A barrel as long as an arm, with a rib
        k.part(box(6, -36, 84, 24, 4), 'steel', lo=8)
        k.hi(box(24, -32, 56, 5, 2))
        k.part(box(80, -42, 15, 35, 4), 'gold', lo=6, hi=3)
        k.limb('M-36,-26L-54,-42', 9, 'steel', line=3)
        k.part(poly([(-46, -40, 9), (14, -40, 5), (14, 12, 5), (-40, 12, 9)]), 'steel', lo=7)
        # Cylinder
        k.part(box(-28, -46, 40, 56, 9), 'gun', lo=8, hi=4)
        for y in (-34, -17, 0):
            k.part(box(-22, y - 5, 28, 10, 5), 'gold', line=2.4)
    return k


@icon('weapon-pistol-2b')
def reload_shove():
    k = Icon('weapon-pistol-2b')
    with k.at(rot=-24):
        # A shove to all sides, the pistol stands in the middle of it
        k.part(star(9, [92, 74], 56, 10, x=-4, y=4), 'glass', lo=8)
        k.on(star(9, [70, 58], 44, 10, x=-4, y=4), 'glass+')
        body(k, 'blue', 'gun', 'gun')
        k.lo('M-60,-13L62,-13L62,10L-60,10Z').hi('M-46,-32L40,-32L40,-26L-46,-26Z')
        # The bumper, padded and sewn
        k.part(box(-34, -31, 60, 26, 11), 'bone', lo=6)
        k.line('M-14,-29L-14,-7M6,-29L6,-7', 'bone-', 3.6)
    return k


@icon('weapon-pistol-3b')
def fan_shot():
    k = Icon('weapon-pistol-3b')
    with k.at(rot=-24):
        # Three bullets at once, spread like a hand of cards
        for turn in (-34, 34, 0):
            with k.at(34, -20, turn):
                k.part('M34,-13L62,-13C78,-11 86,-5 90,0C86,5 78,11 62,13L34,13Z', 'gold', lo=6, hi=3)
                k.on(box(34, -14, 12, 28, 1), 'orange')
        body(k, 'orange', 'gun', 'red')
        k.lo('M-60,-13L62,-13L62,10L-60,10Z').hi('M-46,-32L40,-32L40,-26L-46,-26Z')
        # Slots that let the heat out
        k.line('M-30,-26L-36,-12M-12,-26L-18,-12M6,-26L0,-12', 'ink', 4.4)
    return k
