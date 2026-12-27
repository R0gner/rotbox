"""Levels of the longsword: Whirling Blade or Lunge, Oathblade or Counter, Dawnbringer"""
from kit import Icon, ell, icon, poly, star, sweep
from drawings.melee import handle


@icon('weapon-sword-2')
def whirling():
    k = Icon('weapon-sword-2')
    # The way of the blade, all around
    k.part(sweep(0, 0, 60, 5, 280, 4, 20, 9), 'glass', line=3)
    k.part(sweep(0, 0, 40, 60, 250, 3, 11, 7), 'blue', line=3)
    with k.at(rot=-46):
        k.part(poly([(-16, -13, 1), (56, -12, 5), (78, 0, 2), (56, 12, 5), (-16, 13, 1)]), 'steel')
        k.hi('M-30,-30L90,-30L90,-2L-30,-2Z').lo('M-30,6L56,6L80,0L90,40L-30,40Z')
        k.on(poly([(-30, -3), (42, -2), (46, 0), (42, 2), (-30, 3)], 1), 'blue')
        handle(k, -52, -22, 15, 'blue', 2)
        k.part(ell(-58, 0, 10), 'steel', lo=4, hi=2)
        # Guard with two hooks
        k.part('M-30,-24C-40,-30 -36,-42 -24,-40C-12,-38 -12,-22 -14,0C-12,22 -12,38 -24,40C-36,42 -40,30 -30,24C-26,14 -26,-14 -30,-24Z', 'steel', lo=5, hi=2)
    return k


@icon('weapon-sword-3')
def oath():
    k = Icon('weapon-sword-3')
    # A crescent leaves the tip
    with k.at(rot=-46):
        k.part('M66,-38C106,-26 106,26 66,38C86,18 86,-18 66,-38Z', 'glass', line=3)
        k.hi('M74,-30C96,-18 100,0 96,12C92,-4 86,-18 74,-30Z')
        k.part(poly([(-26, -16, 1), (44, -15, 5), (66, 0, 2), (44, 15, 5), (-26, 16, 1)]), 'blue')
        k.on(poly([(-30, -10), (42, -9), (56, 0), (42, 9), (-30, 10)], 2), 'glass+')
        k.line('M-10,-6L-4,6L2,-6M12,-6L18,6L24,-6M34,-5L38,5L44,-3', 'blue-', 4)
        handle(k, -62, -30, 16, 'night', 2)
        k.part(ell(-68, 0, 11), 'glass', lo=5, hi=2)
        k.part(poly([(-38, -34, 6), (-22, -30, 4), (-14, 0, 6), (-22, 30, 4), (-38, 34, 6), (-32, 0, 6)]), 'night', lo=5, hi=3)
        k.part(ell(-25, 0, 7), 'glass', line=2.8).on(ell(-27, -2, 3), 'glass+')
    return k


@icon('weapon-sword-4')
def dawnbringer():
    k = Icon('weapon-sword-4')
    with k.at(rot=-46):
        # The sun rises behind the guard
        k.part(star(12, [58, 42], 30, 0, x=-22), 'orange')
        k.on(ell(-22, 0, 31), 'gold')
        k.part(poly([(-20, -19, 1), (48, -17, 5), (84, 0, 2), (48, 17, 5), (-20, 19, 1)]), 'gold')
        k.on(poly([(-24, -12), (46, -11), (72, 0), (46, 11), (-24, 12)], 2), 'bone+')
        k.on(poly([(-24, 3), (52, 3), (72, 0), (46, 11), (-24, 12)], 2), 'gold+')
        k.on(poly([(-24, -3.4), (36, -2.6), (44, 0), (36, 2.6), (-24, 3.4)], 1), 'orange')
        handle(k, -66, -34, 17, 'red', 2)
        k.part(ell(-72, 0, 11), 'gold', lo=5, hi=2)
        # Wings for a guard
        k.part('M-38,-8C-44,-30 -34,-46 -8,-46C-20,-34 -14,-22 -16,0C-14,22 -20,34 -8,46C-34,46 -44,30 -38,8Z', 'gold', lo=6, hi=3)
        k.part(ell(-27, 0, 10), 'red', lo=4, line=3).on(ell(-30, -3, 4), 'red+')
    return k


@icon('weapon-sword-2b')
def lunge():
    k = Icon('weapon-sword-2b')
    with k.at(rot=-46):
        # Straight ahead: two streaks along the blade, and what it goes into
        k.part(star(8, [34, 20], 12, 8, x=82), 'orange', line=3)
        k.on(star(8, [20, 13], 8, 8, x=82), 'gold+')
        for y in (-29, 29):
            k.part(poly([(-30, y - 1, 1), (30, y - 7, 4), (46, y, 4), (30, y + 7, 4), (-30, y + 1, 1)]), 'orange', line=3)
        # A needle of a blade
        k.part(poly([(-26, -11, 1), (44, -9, 4), (92, 0, 1), (44, 9, 4), (-26, 11, 1)]), 'steel')
        k.hi('M-30,-30L90,-30L90,-1L-30,-2Z').lo('M-30,5L56,4L92,0L90,40L-30,40Z')
        handle(k, -62, -30, 15, 'red', 2)
        k.part(ell(-68, 0, 10), 'steel', lo=4, hi=2)
        # A cup for a guard
        k.part('M-20,-26C-42,-24 -42,24 -20,26C-26,12 -26,-12 -20,-26Z', 'gold', lo=5, hi=2)
    return k


@icon('weapon-sword-3b')
def counter():
    k = Icon('weapon-sword-3b')
    # A claw that gets no further
    with k.at(24, -26, 42):
        for x in (-19, 0, 19):
            k.part(poly([(x - 9, -50, 3), (x + 9, -50, 3), (x + 2, 2, 2)]), 'bone', lo=4, line=3)
    with k.at(rot=-46):
        k.part(poly([(-26, -15, 1), (50, -14, 5), (74, 0, 2), (50, 14, 5), (-26, 15, 1)]), 'steel')
        k.hi('M-30,-30L90,-30L90,-2L-30,-2Z').lo('M-30,6L56,6L80,0L90,40L-30,40Z')
        handle(k, -62, -30, 16, 'violet', 2)
        k.part(ell(-68, 0, 11), 'gold', lo=5, hi=2)
        # The guard has prongs
        k.part('M-34,-10C-42,-40 -20,-52 12,-46C-8,-40 -16,-28 -16,0C-16,28 -8,40 12,46C-20,52 -42,40 -34,10Z', 'gold', lo=6, hi=3)
    # Where they meet
    with k.at(22, -24):
        k.part(star(8, [25, 15], 9, 10), 'gold', line=3).on(star(8, [14, 9], 6, 10), 'gold+')
    return k
