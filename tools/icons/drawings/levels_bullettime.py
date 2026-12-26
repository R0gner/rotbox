"""Bullet time of the gunner and its levels: Light Feet, Cut, Freeze Frame, High Noon"""
from kit import Icon, box, ell, icon, poly, polar, star, sweep, tube


def bullet(k, x, y, a, s=1.):
    """One that hangs in the air"""
    with k.at(x, y, a, s, s):
        k.part('M-34,-15L8,-15C26,-13 38,-6 43,0C38,6 26,13 8,15L-34,15Z', 'gold', lo=7, hi=4)
        k.on('M8,-26L50,-26L50,26L8,26Z', 'rust+').on('M8,4L50,4L50,26L8,26Z', 'rust')
        k.line('M8,-15L8,15M-25,-15L-25,15', 'ink', 2.6, clip=True)


@icon('ability-bullettime')
def watch():
    k = Icon('ability-bullettime')
    # A stopwatch, and a bullet that has all the time in the world
    k.part(box(47, 2, 22, 17, 5), 'steel', lo=5, hi=3)
    with k.at(58, 68, 42):
        k.part(box(-7, -61, 14, 14, 4), 'steel', lo=4)
    k.part(ell(58, 68, 48), 'blue', lo=9, hi=5)
    k.on(ell(58, 68, 35), 'bone')
    for i in range(12):
        (x0, y0), (x1, y1) = polar(27 if i % 3 else 24, 30 * i), polar(31, 30 * i)
        k.line(f'M{58 + x0},{68 + y0}L{58 + x1},{68 + y1}', 'gun', 3.4 if i % 3 else 5)
    k.line('M58,68L58,46', 'red', 5.5)
    k.on(ell(58, 68, 5), 'ink')
    bullet(k, 78, 92, -24, 1.12)
    return k


@icon('ability-bullettime-2')
def feet():
    k = Icon('ability-bullettime-2')
    # A boot that weighs nothing
    with k.at(66, 62, -12):
        k.part('M-26,-50L16,-50C16,-26 16,-14 22,-6C34,2 54,6 56,24L56,36L-28,36C-32,14 -22,-10 -26,-50Z', 'rust', lo=9, hi=5)
        k.line('M4,-20L20,-22M7,-7L24,-13M17,4L32,-4', 'bone', 5)
        k.part(poly([(-31, -56, 6), (22, -56, 6), (22, -39, 6), (-31, -39, 6)]), 'gold', lo=5)
        k.part(poly([(-32, 30, 5), (60, 30, 6), (61, 43, 6), (-32, 43, 5)]), 'gun', lo=5)
        # Wing at the heel
        k.part('M-12,14C-26,20 -44,12 -58,-6C-50,-4 -46,-5 -44,-7C-54,-14 -60,-24 -64,-38C-54,-30 -48,-28 -43,-29C-48,-36 -50,-44 -50,-54C-36,-36 -14,-22 -8,-4Z', 'glass', lo=6, hi=4)
        k.line('M-42,-7C-32,-6 -26,-4 -20,0M-42,-29C-34,-24 -26,-18 -20,-12', 'glass-', 3.4)
    k.part(ell(66, 116, 42, 6), 'night', lo=2, line=3)
    return k


@icon('ability-bullettime-3')
def clapper():
    k = Icon('ability-bullettime-3')
    # The clapperboard of a film set
    k.part(box(12, 56, 104, 64, 7), 'gun', lo=8, hi=4)
    k.line('M24,82L104,82M62,82L62,110', 'bone', 4)
    k.on(ell(41, 97, 9), 'red').on(ell(83, 97, 9), 'gold')
    for y, a, s in ((51, 0, 1), (43, -19, -1)):
        with k.at(14, y, a):
            k.part(box(-2, -11, 106, 21, 5), 'bone', lo=5, hi=0)
            for i in range(4):
                x = 6 + i * 27
                k.on(poly([(x, -20, 0), (x + 13, -20, 0), (x + 13 - 12 * s, 20, 0), (x - 12 * s, 20, 0)]), 'ink')
    k.part(ell(20, 48, 7), 'gold', lo=3, line=3)
    return k


@icon('ability-bullettime-4')
def photo():
    k = Icon('ability-bullettime-4')
    # Caught in the act, on an instant photo
    with k.at(64, 64, 7):
        k.part(box(-47, -55, 94, 112, 6), 'bone', lo=7, hi=4)
        k.on(box(-38, -46, 76, 76, 3), 'blue')
        k.on(poly([(-38, 12, 0), (38, 4, 0), (38, 30, 2), (-38, 30, 2)]), 'blue-')
        for path in ('M-14,22L-31,4', 'M14,22L31,2'):
            k.limb(path, 11, 'zombie')
        k.part(poly([(-22, -34, 10), (22, -34, 10), (23, 12, 11), (-23, 12, 11)]), 'zombie', lo=7, hi=5)
        k.on(ell(-9, -15, 8), 'bone').on(ell(11, -15, 9), 'bone').on(ell(-9, -15, 3.2), 'ink').on(ell(11, -15, 3.6), 'ink')
        k.on(ell(1, 2, 8, 6), 'ink')
        k.line('M-26,44L10,44', 'gun', 4)
    return k


@icon('ability-bullettime-5')
def noon():
    k = Icon('ability-bullettime-5')
    # The sun is a clock, and it strikes twelve
    k.part(star(12, [62, 54], 40, 0, 2, 64, 64), 'gold', lo=0)
    k.part(ell(64, 64, 41), 'glass', lo=7, hi=4)
    k.on(ell(64, 64, 31), 'bone')
    for i in range(12):
        if i == 9:
            continue
        (x0, y0), (x1, y1) = polar(22 if i % 3 else 19, 30 * i), polar(27, 30 * i)
        k.line(f'M{64 + x0},{64 + y0}L{64 + x1},{64 + y1}', 'gun', 3.4 if i % 3 else 5.5)
    k.part(poly([(59, 68, 2), (56, 44, 2), (64, 26, 2), (72, 44, 2), (69, 68, 2)]), 'red', lo=4, line=3)
    k.part(ell(64, 66, 7), 'gold', lo=3, line=3)
    return k
