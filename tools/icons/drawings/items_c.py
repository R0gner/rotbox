"""Items with a catch: they change the waves"""
from kit import HEART, Icon, blob, box, ell, flame, icon, poly, star


@icon('item-bell')
def bell():
    k = Icon('item-bell')
    with k.at(64, 64, 14):
        k.part(ell(0, 46, 13), 'gun', lo=6)
        k.limb('M-9,-54C-9,-70 9,-70 9,-54', 8, 'steel')
        k.part('M-14,-54L14,-54C34,-44 32,-10 36,12C40,26 48,30 50,40L-50,40C-48,30 -40,26 -36,12C-32,-10 -34,-44 -14,-54Z', 'gold', lo=13)
        k.hi('M-15,-44C-25,-34 -23,-10 -27,12L-19,12C-16,-10 -18,-30 -10,-43Z')
        k.part(box(-54, 32, 108, 14, 6), 'gold', lo=5, hi=3)
        # Somebody has bitten into the rim
        k.on(ell(34, 47, 8), 'ink').on(ell(46, 44, 6), 'ink')
    return k


@icon('item-socks')
def socks():
    k = Icon('item-socks')
    with k.at(70, 56, 10):
        k.part('M-14,-52L22,-52L20,8C20,18 14,24 6,30L-22,50C-36,60 -56,50 -56,34C-56,24 -48,18 -40,14L-18,2Z', 'bone', lo=10)
        k.on('M-70,20L-38,12L-24,60L-70,70Z', 'red').on('M2,-4L40,-4L40,34L12,30Z', 'red')
        k.on(box(-20, -38, 60, 9, 0), 'red')
        k.part(box(-19, -60, 46, 15, 5), 'red', lo=5, hi=3)
        # A toe looks out
        k.part(ell(-44, 40, 11), 'skin', lo=4, line=3)
        k.on(ell(-48, 38, 4), 'skin+')
    for x, y in ((24, 44), (44, 26)):
        with k.at(x, y):
            k.line('M0,0C-9,-8 7,-14 -2,-24', 'ink', 11).line('M0,0C-9,-8 7,-14 -2,-24', 'green', 6)
    return k


@icon('item-iou')
def iou():
    k = Icon('item-iou')
    with k.at(62, 62, -7):
        k.part(poly([(-42, -54, 5), (24, -54, 3), (44, -34, 3), (42, 54, 5), (22, 47, 4), (2, 55, 4), (-20, 47, 4), (-42, 54, 5)]), 'bone', lo=8)
        k.part(poly([(24, -54, 1), (44, -34, 1), (24, -34, 3)]), 'bone-', line=3)
        k.line('M-28,-34L8,-34M-28,-16L28,-16M-28,2L12,2', 'gun', 6)
        k.line('M-28,26C-20,12 -16,34 -8,22C-2,14 0,32 8,24', 'red', 5)
    # The coin is chained to it
    with k.at(94, 94, 12):
        k.part(ell(0, 0, 25), 'gold', lo=6, hi=4)
        k.part(ell(0, 0, 14), 'gold-', line=2.6)
        k.line('M0,-7L0,7', 'gold+', 5)
    return k


@icon('item-card')
def card():
    k = Icon('item-card')
    with k.at(64, 64, -10):
        k.part(box(-56, -36, 112, 74, 9), 'blue', lo=9, hi=4)
        k.on(box(-70, -25, 140, 13, 0), 'ink')
        # Stamps, the last one is missing
        for i, x in enumerate((-36, -12, 12, 36)):
            k.part(ell(x, 13, 10.5), 'bone', line=2.8)
            if i < 3:
                k.on(star(5, 9, 4, -90, .6, x, 13), 'red')
    return k


@icon('item-serum')
def serum():
    k = Icon('item-serum')
    with k.at(64, 64, 45):
        k.line('M0,-46L0,-76', 'ink', 9).line('M0,-46L0,-76', 'steel+', 4)
        k.part(box(-9, -52, 18, 14, 3), 'steel', lo=5)
        k.limb('M0,36L0,64', 9, 'steel')
        k.part(box(-21, -40, 42, 74, 8), 'glass', lo=8)
        k.on(box(-30, -20, 60, 60, 0), 'red')
        k.lo(box(10, -20, 30, 60, 0))
        k.on(ell(-6, 4, 5), 'orange+').on(ell(5, 18, 3.6), 'orange+').on(ell(3, -9, 3), 'orange+')
        k.on(box(-15, -33, 7, 58, 3), 'glass+')
        k.part(box(-31, 32, 62, 11, 4), 'steel', lo=4)
        k.part(box(-22, 60, 44, 13, 5), 'red', lo=5, hi=3)
    # What drips off it smokes
    k.part('M113,30C120,40 122,44 120,49C117,55 107,55 105,49C104,44 107,39 113,30Z', 'red', line=3)
    return k


@icon('item-target')
def target():
    k = Icon('item-target')
    with k.at(60, 68):
        k.limb('M-22,34L-34,58M22,34L34,58', 10, 'wood')
        k.part(ell(0, 0, 50), 'red', lo=9, hi=4)
        k.part(ell(0, 0, 35), 'bone', line=0, solid=False)
        k.on(ell(0, 0, 23), 'red').on(ell(0, 0, 11), 'bone')
        k.lo('M60,-30C52,30 20,46 -30,46L60,60Z')
    # Right in the middle, nearly
    with k.at(66, 62, 42):
        k.line('M0,0L0,-52', 'ink', 10).line('M0,0L0,-52', 'wood+', 5)
        k.part(poly([(0, -38, 2), (13, -48, 2), (13, -72, 2), (0, -62, 2), (-13, -72, 2), (-13, -48, 2)]), 'blue', lo=5, line=3)
    return k


@icon('item-fuse')
def fuse():
    k = Icon('item-fuse')
    with k.at(64, 64, 32):
        k.part(box(-23, -40, 46, 80, 6), 'glass', lo=8)
        # Soot, and the wire that has melted
        k.on(blob([(-26, -12), (-8, -24), (10, -16), (28, -22), (28, 18), (12, 14), (-4, 24), (-26, 16)]), 'soot-')
        k.line('M0,-40L-3,-20L4,-13M0,40L4,22L-3,15', 'orange', 5.4)
        k.on(ell(4, -12, 4.5), 'gold+').on(ell(-3, 14, 4.5), 'gold+')
        k.on(box(-18, -36, 6, 18, 3), 'glass+')
        for y in (-62, 38):
            k.part(box(-28, y, 56, 24, 5), 'steel', lo=9, hi=4)
    with k.at(22, 30, -30):
        k.part(blob([(-12, 6), (-14, -6), (-4, -14), (8, -12), (14, -2), (10, 8), (0, 12)]), 'soot', lo=5, line=3)
    return k


@icon('item-megaphone')
def megaphone():
    k = Icon('item-megaphone')
    with k.at(47, 68, -18, .8):
        k.limb('M-14,18L-8,42', 15, 'gun', lo=5)
        k.part(box(-46, -15, 24, 30, 6), 'gun', lo=7)
        k.part(poly([(-28, -17, 4), (34, -44, 4), (34, 44, 4), (-28, 17, 4)]), 'bone', lo=11)
        k.on(poly([(-6, -60), (10, -60), (10, 60), (-6, 60)], 0), 'red')
        k.part(ell(35, 0, 13, 46), 'red', lo=5)
        k.on(ell(37, 0, 6.5, 33), 'ink')
        for a in (-30, 0, 30):
            with k.at(42, 0, a):
                k.line('M19,0L31,0', 'ink', 12).line('M19,0L31,0', 'gold', 6.5)
    return k


@icon('item-slip')
def slip():
    k = Icon('item-slip')
    with k.at(60, 66, 7):
        edge = [(x, -56 if i % 2 else -48, 1) for i, x in enumerate(range(-38, 39, 11))]
        edge += [(x, 58 if i % 2 else 50, 1) for i, x in enumerate(range(39, -39, -11))]
        k.part(poly(edge), 'green', lo=8)
        for y in (-28, -6, 16):
            k.on(box(-28, y, 15, 15, 2), 'bone')
            k.line(f'M-4,{y + 8}L27,{y + 8}', 'green-', 6)
        k.line('M-26,-21L-21,-16L-13,-30M-26,1L-21,6L-13,-8', 'red', 5)
    # Behind the ear of whoever fills it in
    with k.at(88, 88, -42):
        k.part(poly([(-8, -34, 3), (8, -34, 3), (8, 22, 1), (0, 40, 1), (-8, 22, 1)]), 'gold', lo=6)
        k.on(poly([(-10, 20), (10, 20), (0, 44)], 0), 'skin').on(poly([(-4, 31), (4, 31), (0, 44)], 0), 'ink')
        k.on(box(-10, -36, 20, 12, 0), 'pink')
    return k


@icon('item-timer')
def timer():
    k = Icon('item-timer')
    with k.at(64, 66, -4):
        # An egg with a dial
        k.part('M0,-58C26,-58 46,-16 46,12C46,40 26,54 0,54C-26,54 -46,40 -46,12C-46,-16 -26,-58 0,-58Z', 'bone', lo=11)
        k.hi('M-24,-24C-18,-38 -10,-46 -4,-46C-6,-38 -14,-32 -18,-20C-21,-15 -27,-18 -24,-24Z')
        k.on(box(-60, 4, 120, 80, 0), 'red').on('M26,4L60,4L60,70L-30,70C10,54 28,34 26,4Z', 'red-')
        k.line('M-47,4L47,4', 'ink', 4)
        k.line('M-30,14L-30,22M-15,14L-15,28M0,14L0,22M15,14L15,28M30,14L30,22', 'bone', 5)
        k.part(poly([(0, -14, 2), (9, 2, 2), (-9, 2, 2)]), 'ink', line=2)
        # Has started to crack
        k.line('M6,-56L-2,-42L10,-36L4,-24', 'ink', 3.4, clip=True)
    k.line('M17,31L10,24M14,47L6,45M111,31L118,24M114,47L122,45', 'ink', 10)
    k.line('M17,31L10,24M14,47L6,45M111,31L118,24M114,47L122,45', 'gold', 5)
    return k


@icon('item-oath')
def oath():
    k = Icon('item-oath')
    # Two fists meet
    for s, sleeve, skin in ((1, 'blue', 'skin'), (-1, 'red', 'umber')):
        with k.at(64, 62, 0, s, 1):
            k.part(poly([(-66, 6, 4), (-42, -14, 4), (-26, 20, 4), (-52, 42, 4)]), sleeve, lo=7)
            k.part(poly([(-42, -20, 8), (-20, -30, 10), (-3, -22, 7), (-2, 22, 7), (-18, 30, 10), (-36, 22, 8)]), skin, lo=7)
            k.line('M-20,-11L-3,-11M-20,1L-3,1M-20,13L-3,13', '-', 3.4)
    with k.at(64, 104, 0, .42):
        k.part(HEART, 'red', lo=8, line=3.2)
    k.line('M64,22L64,8M46,26L38,14M82,26L90,14', 'ink', 11).line('M64,22L64,8M46,26L38,14M82,26L90,14', 'gold', 5.5)
    return k


@icon('item-tooth')
def tooth():
    k = Icon('item-tooth')
    with k.at(62, 66, -8):
        k.part('M0,-38C14,-52 46,-50 46,-20C46,4 36,12 33,34C31,50 25,58 18,56C9,54 11,24 0,24C-11,24 -9,54 -18,56C-25,58 -31,50 -33,34C-36,12 -46,4 -46,-20C-46,-50 -14,-52 0,-38Z', 'gold', lo=11)
        k.hi('M-35,-18C-36,-32 -26,-38 -17,-36C-13,-34 -16,-29 -20,-28C-27,-26 -26,-18 -26,-10C-27,-4 -34,-8 -35,-18Z')
        k.line('M0,-38C2,-32 6,-28 12,-27', '-', 4)
        k.on(ell(24, -6, 6.5), 'gold-')
    k.part(star(4, 22, 6, 0, 1.5, 104, 28), 'gold+', line=3)
    return k


@icon('item-mushroom')
def mushroom():
    k = Icon('item-mushroom')
    with k.at(62, 66, -5):
        k.part('M-19,0C-16,20 -26,34 -26,46C-26,58 26,58 26,46C26,34 16,20 19,0Z', 'bone', lo=9)
        # It looks back
        for s in (-1, 1):
            k.on(ell(s * 9, 27, 4.4, 6), 'ink')
        k.line('M-6,41C-2,45 3,45 7,41', 'ink', 3.4)
        k.part('M-54,4C-58,-30 -30,-56 0,-56C30,-56 58,-30 54,4C36,13 -36,13 -54,4Z', 'violet', lo=11, hi=4)
        for x, y, a, b in ((-28, -20, 11, 9), (6, -35, 12, 9), (32, -10, 9, 8), (-1, -5, 8, 6)):
            k.on(ell(x, y, a, b), 'green+')
    with k.at(104, 96, 12, .4):
        k.part('M-17,0L-20,46L20,46L17,0Z', 'bone', line=3)
        k.part('M-50,6C-54,-30 -30,-52 0,-52C30,-52 54,-30 50,6Z', 'violet', lo=11, line=3)
    return k


@icon('item-metronome')
def metronome():
    k = Icon('item-metronome')
    with k.at(64, 66):
        k.part(poly([(-20, -52, 7), (20, -52, 7), (44, 50, 7), (-44, 50, 7)]), 'wood', lo=11, hi=4)
        k.part(poly([(-11, -38, 4), (11, -38, 4), (23, 22, 4), (-23, 22, 4)]), 'bone', line=3)
        k.line('M-9,-24L-3,-24M9,-24L3,-24M-12,-9L-5,-9M12,-9L5,-9M-15,6L-7,6M15,6L7,6', 'gun', 3.4)
        with k.at(0, 24, 32):
            k.line('M0,0L0,-86', 'ink', 9).line('M0,0L0,-86', 'steel+', 4)
            k.part(poly([(-12, -68, 3), (12, -68, 3), (8, -46, 3), (-8, -46, 3)]), 'red', lo=5, line=3)
        k.part(box(-50, 26, 100, 28, 6), 'wood', lo=8)
        k.part(ell(0, 40, 7), 'gold', line=3)
    k.line('M26,34C18,42 13,52 12,62', 'ink', 11).line('M26,34C18,42 13,52 12,62', 'gold', 5.5)
    return k


@icon('item-hourglass')
def hourglass():
    k = Icon('item-hourglass')
    with k.at(64, 62, 9):
        for x in (-34, 34):
            k.limb(f'M{x},-42L{x},42', 8, 'wood')
        k.part('M-27,-46L27,-46C27,-20 8,-10 6,0C8,10 27,20 27,46L-27,46C-27,20 -8,10 -6,0C-8,-10 -27,-20 -27,-46Z', 'glass', lo=7)
        k.on('M-23,-27C-8,-22 10,-22 23,-27C18,-12 5,-8 3,2L3,24C14,28 22,36 24,50L-24,50C-22,36 -14,28 -3,24L-3,2C-5,-8 -18,-12 -23,-27Z', 'orange')
        k.line('M27,14L15,18L20,28L9,34', 'ink', 4.2, clip=True)
        for y in (-60, 44):
            k.part(box(-44, y, 88, 17, 5), 'wood', lo=6, hi=3)
    # The sand is on its way out
    k.part(poly([(84, 86, 3), (104, 106, 9), (118, 118, 5), (74, 118, 6)]), 'orange', lo=5, line=3)
    return k


@icon('item-invite')
def invite():
    k = Icon('item-invite')
    # The Box looks out of the envelope
    with k.at(64, 44, -5):
        k.part(box(-34, -34, 68, 72, 5), 'red', lo=8)
        for s in (-1, 1):
            k.part(poly([(s * 34, -34, 4), (s * 14, -34, 3), (s * 17, -24, 3), (s * 34, -14, 3)]), 'gold', line=3)
            k.on(poly([(s * 5, -8, 2), (s * 25, -17, 3), (s * 25, 0, 5), (s * 9, 4, 4)]), 'gold+', free=True)
            k.on(ell(s * 15, -5, 3.8), 'ink')
        k.line('M-27,-22L-4,-11L4,-11L27,-22', 'ink', 6)
    with k.at(64, 82, -5):
        k.part(box(-54, -24, 108, 62, 5), 'bone', lo=8)
        k.line('M-52,36L-14,4M52,36L14,4', '-', 4, clip=True)
        k.part(poly([(-54, -24, 4), (0, 18, 6), (54, -24, 4), (54, -16, 2), (0, 27, 6), (-54, -16, 2)]), 'bone', line=3)
        k.part(ell(0, 16, 13), 'violet', lo=5, hi=3, line=3)
    return k


@icon('item-crown')
def crown():
    k = Icon('item-crown')
    with k.at(64, 66, -6):
        # Its points are bones
        for x, y, a in ((-40, -8, -16), (0, -20, 0), (40, -8, 16)):
            with k.at(x, y, a):
                k.part(blob([(-6, 34), (-6, -8), (-13, -15), (-9, -26), (0, -22), (9, -26), (13, -15), (6, -8), (6, 34)], .5), 'bone', lo=5)
        k.part(poly([(-50, 6, 5), (-24, 20, 3), (0, 2, 5), (24, 20, 3), (50, 6, 5), (44, 50, 7), (-44, 50, 7)]), 'gold', lo=9, hi=4)
        # A small skull in the middle
        k.part('M-16,20C-16,2 16,2 16,20C16,27 11,29 10,37L-10,37C-11,29 -16,27 -16,20Z', 'bone', lo=5, line=3)
        k.on(ell(-6.5, 20, 4.4, 5), 'ink').on(ell(6.5, 20, 4.4, 5), 'ink')
        for x in (-32, 32):
            k.part(ell(x, 34, 5.5), 'red', line=2.8)
    return k


@icon('item-pandora')
def pandora():
    k = Icon('item-pandora')
    # Whatever was in there gets out
    flame(k, 64, 58, 0, 1.02, c=('violet-', 'violet', 'pink', 'bone+'))
    with k.at(64, 86, 0):
        k.part('M-42,-26L42,-26L42,24C42,38 -42,38 -42,24Z', 'steel', lo=10)
        k.on('M-60,-10L60,-10L60,16L-60,16Z', 'violet')
        k.lo('M22,-10L60,-10L60,16L22,16Z')
        k.part(poly([(-7, -5, 2), (7, -5, 2), (4, 10, 2), (-4, 10, 2)]), 'gold+', line=0)
        k.part(ell(0, -26, 43, 12), 'steel+', line=3.4)
        k.on(ell(0, -25, 33, 7.5), 'ink')
    # The lid hangs by a thread, with the ring still on it
    with k.at(108, 44, 64):
        k.part(ell(0, 0, 34, 13), 'steel', lo=5, hi=3)
        k.part(ell(2, -2, 9, 4.5), 'gold', line=2.8)
    return k


@icon('item-soup')
def soup():
    k = Icon('item-soup')
    with k.at(64, 70, -4):
        # The ladle stands in it
        k.limb('M18,-6L42,-62', 9, 'steel')
        # A wide bowl of very clear soup
        k.part('M-54,-8L54,-8C54,28 34,46 16,48L-16,48C-34,46 -54,28 -54,-8Z', 'orange', lo=11)
        k.on('M-60,8L60,8L60,17L-60,17Z', 'bone')
        k.part(ell(0, -8, 56, 19), 'orange', lo=3, hi=4)
        k.part(ell(0, -7, 45, 12.5), 'glass', line=3)
        # All that is in it: one eye
        k.part(ell(-16, -13, 14), 'bone', lo=4, line=3.4)
        k.on(ell(-13, -14, 6.5), 'green').on(ell(-12, -14, 3), 'ink')
    # The tap has just helped
    for x, y, s in ((24, 30, 1), (46, 14, .75)):
        with k.at(x, y, 0, s):
            k.part('M0,-15C8,-4 11,1 9,7C6,14 -6,14 -9,7C-11,1 -8,-4 0,-15Z', 'blue', lo=4, line=3)
    return k


@icon('item-gym')
def gym():
    k = Icon('item-gym')
    with k.at(64, 66, -24):
        # A bone with weights on it
        k.limb('M-54,0L54,0', 17, 'bone', lo=5)
        for s in (-1, 1):
            k.part(ell(s * 55, -10, 11), 'bone', lo=4).part(ell(s * 55, 10, 11), 'bone', lo=4)
        for s in (-1, 1):
            k.part(box(s * 34 - 12, -42, 24, 84, 8), 'red', lo=10, hi=5)
        # Whoever trains here has left a hand on it
        k.part(box(-15, -17, 30, 33, 9), 'zombie', lo=7)
        k.line('M-5,-15L-5,5M5,-15L5,5', '-', 3.4)
    return k
