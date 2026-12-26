"""Barrels that do not explode, and the loot runner"""
from drawings.creatures import bust, eye, teeth
from kit import Icon, box, ell, icon, poly


@icon('thing-icebarrel')
def ice_barrel():
    k = Icon('thing-icebarrel')
    with k.at(64, 66, -4):
        # Six corners from above, that is how it stands on the field
        k.part(poly([(-46, -40, 4), (46, -40, 4), (42, 50, 8), (-42, 50, 8)]), 'glass')
        k.lo('M20,-60L20,70L60,70L60,-60Z')
        k.part(poly([(-48, -42, 4), (-24, -58, 4), (24, -58, 4), (48, -42, 4), (24, -28, 4), (-24, -28, 4)]), 'bone', lo=0)
        # Icicles from the rim
        for x, n in ((-40, 24), (-24, 36), (28, 30), (41, 18)):
            k.part(poly([(x - 7, -36, 2), (x + 7, -36, 2), (x, -36 + n, 1)]), 'bone+', line=2.6, solid=False)
        k.line('M0,-22L0,42M-28,-6L28,26M28,-6L-28,26', 'blue-', 13)
        k.line('M0,-22L0,42M-28,-6L28,26M28,-6L-28,26M-9,-16L0,-8L9,-16M-9,36L0,28L9,36', 'bone+', 6)
    return k


@icon('thing-voltbarrel')
def volt_barrel():
    k = Icon('thing-voltbarrel')
    with k.at(64, 68, 4):
        # Square, with a pole on top
        for x in (-22, 22):
            k.part(box(x - 7, -62, 14, 22, 3), 'steel', line=3)
        k.part(box(-46, -44, 92, 96, 7), 'gold')
        k.lo('M20,-60L20,70L60,70L60,-60Z')
        k.hi(box(-40, -38, 60, 6, 2))
        k.part(box(-34, -28, 68, 66, 5), 'gun', line=3)
        k.part(poly([(12, -34, 2), (-24, 10, 2), (-3, 10, 2), (-12, 46, 2), (25, -4, 2), (4, -4, 2)]), 'gold+', line=3.4)
    return k


@icon('thing-generator')
def generator():
    k = Icon('thing-generator')
    with k.at(60, 70, -4):
        # The lamp on its pole behind, bigger than it should be
        k.part(box(20, -50, 9, 50, 2), 'steel', line=3)
        k.part(poly([(-2, -76, 5), (46, -86, 5), (54, -50, 5), (6, -40, 5)]), 'gun', lo=5)
        k.part(poly([(5, -70, 3), (41, -78, 3), (46, -55, 3), (10, -47, 3)]), 'bone+', line=3)
        # Feet, body
        for x in (-38, 28):
            k.part(box(x - 9, 38, 20, 16, 3), 'gun', line=3)
        k.part(box(-60, -24, 112, 68, 9), 'gold', lo=10)
        k.hi(box(-52, -18, 78, 6, 2))
        k.part(box(-50, -8, 40, 42, 4), 'gun', line=3)
        for y in (2, 13, 24):
            k.line(f'M-42,{y}L-18,{y}', 'steel', 5)
        k.part(poly([(28, -18, 2), (0, 14, 2), (15, 14, 2), (8, 38, 2), (40, 4, 2), (24, 4, 2)]), 'red', line=3.2)
    return k


@icon('enemy-looter')
def looter():
    k = Icon('enemy-looter')
    # The sack behind the shoulder, bigger than everything else
    k.part(poly([(66, 26, 12), (104, 18, 16), (126, 58, 22), (120, 108, 22), (66, 112, 18)]), 'leather', lo=10, hi=5)
    k.part(ell(100, 68, 15), 'gold', line=3.4, solid=False)
    k.on(ell(100, 68, 7), 'gold-')
    bust(k, 'bone', 42, 96)
    for y in (102, 115):
        k.line(f'M18,{y}C36,{y - 5} 84,{y - 5} 104,{y}', 'ink', 6, clip=True)
    with k.at(50, 58, -7, 1.06):
        k.part(poly([(-38, -34, 12), (36, -34, 12), (38, 24, 12), (24, 40, 13), (-26, 40, 13), (-38, 22, 12)]), 'zombie')
        k.lo('M22,-50C20,-10 22,10 19,30C12,40 0,40 -30,39L-30,60L60,60L60,-50Z')
        # Mask
        k.part(poly([(-42, -18, 5), (42, -18, 5), (42, 7, 6), (8, 8, 5), (0, 2, 3), (-8, 8, 5), (-42, 7, 6)]), 'soot', line=3)
        eye(k, -17, -6, 10.5, 3, 1)
        eye(k, 18, -6, 10.5, 3, 1)
        # Grins
        k.part('M-22,17C-8,24 10,24 25,14C24,32 10,36 -4,35C-14,34 -21,28 -22,17Z', 'blood-', line=3, solid=False)
        teeth(k, [[(-13, 19), (-2, 21), (-4, 29), (-12, 28)], [(7, 21), (17, 18), (15, 27), (8, 28)]], 'bone+')
        # Cap
        k.part('M-42,-18C-46,-50 -22,-58 0,-58C24,-58 46,-48 42,-18C20,-26 -20,-26 -42,-18Z', 'night', lo=6, hi=5)
        k.part(poly([(-45, -30, 6), (45, -30, 6), (45, -16, 6), (-45, -16, 6)]), 'gun', line=3)
    return k
