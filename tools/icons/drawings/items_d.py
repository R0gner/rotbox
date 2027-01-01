"""Items for whoever plays with fire"""
from kit import Icon, box, ell, flame, icon, poly


@icon('item-matches')
def matches():
    k = Icon('item-matches')
    # One burns, and it is much too big
    with k.at(84, 58, 24):
        k.part(box(-6, -18, 12, 74, 2), 'bone', lo=4)
        k.part(ell(0, -22, 12, 14), 'red', lo=4)
        flame(k, 0, -36, -18, .86)
    with k.at(48, 84, -8):
        # Two more look out of the tray
        for x in (-26, -8):
            k.part(box(x, -46, 10, 34, 2), 'bone', lo=3, line=3)
            k.part(ell(x + 5, -46, 9, 10), 'red', lo=3, line=3)
        k.part(box(-42, -24, 76, 52, 4), 'red', lo=9, hi=4)
        k.on(box(-60, 12, 120, 30, 0), 'ink')
        k.part(ell(-4, -6, 15), 'gold', lo=4, line=3)
    return k


@icon('item-pitch')
def pitch():
    k = Icon('item-pitch')
    with k.at(64, 72, 4):
        for x, r, s in ((-22, -12, .72), (24, 12, .66), (1, 0, .95)):
            flame(k, x, -32, r, s)
        k.part('M-46,-22L46,-22C54,6 42,46 24,48L-24,48C-42,46 -54,6 -46,-22Z', 'steel', lo=12, hi=5)
        k.part(box(-54, -34, 108, 18, 8), 'steel', lo=5, hi=3)
        # It runs over, thick and slow
        k.part('M-40,-34L30,-34C36,-34 34,-20 28,-18C24,-16 24,-2 17,-2C10,-2 12,-16 5,-16C-2,-16 0,22 -10,22C-20,22 -16,-12 -24,-14C-32,-16 -28,2 -35,2C-42,2 -42,-20 -42,-30Z', 'ink', line=2.6)
        k.line('M-10,-24L-10,-2', 'steel+', 5)
    return k


@icon('item-bellows')
def bellows():
    k = Icon('item-bellows')
    with k.at(56, 74, -42):
        # Nozzle towards the sparks
        k.part(poly([(36, -12, 2), (62, -7, 2), (62, 7, 2), (36, 12, 2)]), 'gold', lo=5)
        # The leather between two boards, wide open
        k.part('M-40,-30C-14,-34 22,-22 40,-8L40,8C22,22 -14,34 -40,30C-46,12 -46,-12 -40,-30Z', 'red', lo=12)
        k.line('M-26,-40L-26,40M-6,-40L-6,40M14,-34L14,34', 'red-', 6, clip=True)
        k.part('M-66,-50L-44,-44C-10,-46 26,-32 42,-10L38,0C20,-16 -10,-26 -42,-26L-70,-36Z', 'wood', lo=6)
        k.part('M-66,50L-44,44C-10,46 26,32 42,10L38,0C20,16 -10,26 -42,26L-70,36Z', 'wood', lo=6)
    flame(k, 106, 36, 34, .62)
    for x, y, r in ((82, 12, 6.5), (121, 62, 6)):
        k.part(ell(x, y, r), 'gold', line=3)
    return k


@icon('item-chili')
def chili():
    k = Icon('item-chili')
    flame(k, 34, 54, -28, 1.05)
    with k.at(68, 66, 6):
        k.part('M26,-40C50,-34 56,-6 42,18C26,46 -10,58 -48,48C-22,40 -12,24 -6,2C-2,-20 8,-42 26,-40Z', 'red', lo=13)
        k.hi('M22,-30C12,-26 8,-12 5,2C2,16 -4,26 -12,34C2,26 12,12 14,0C16,-12 18,-22 26,-28Z')
        k.part('M8,-30C12,-46 40,-52 50,-28C42,-32 38,-24 32,-30C26,-24 18,-32 8,-30Z', 'green', lo=5)
        k.limb('M30,-42C30,-54 36,-60 44,-60', 9, 'green')
        # It is angry
        k.part(ell(16, -4, 8, 9), 'bone', line=3).part(ell(36, -2, 8, 9), 'bone', line=3)
        k.line('M19,-2L19,-2M34,0L34,0', 'ink', 7)
        k.line('M6,-17L22,-11M46,-14L31,-9', 'ink', 5)
    return k
