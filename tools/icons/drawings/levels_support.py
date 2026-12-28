"""Levels of the things of the builder and the medic"""
from kit import HEART, Icon, box, cross, ell, icon, poly, star, sweep, tube


def spark(k, x, y, s=1.0, ramp='gold+'):
    with k.at(x, y, 12, s):
        k.part(star(4, 20, 6, 0, 1), ramp, line=3)


def bolt(k, x, y, turn=0, s=1.0, ramp='gold'):
    with k.at(x, y, turn, s):
        k.part(poly([(-4, -28, 2), (14, -28, 2), (5, -7, 1), (17, -7, 2), (-9, 30, 2), (-2, 3, 1), (-15, 3, 2)]), ramp, lo=3, hi=3, line=3.4)


def bricks(k, x, y, w, h, rows=2, ramp='rust'):
    k.part(box(x, y, w, h, 3), 'bone-')
    step = h / rows
    for r in range(rows):
        cuts = (0, .5, 1) if r % 2 == 0 else (0, .28, .74, 1)
        for i in range(len(cuts) - 1):
            k.part(box(x + w * cuts[i], y + r * step, w * (cuts[i + 1] - cuts[i]), step, 3), 'red' if (r + i) % 2 else ramp, lo=4, hi=3, line=3.6)


# --- Hammer ---------------------------------------------------------------------------------------------
def hammer(k, metal, grip, handle='wood', level=False, wide=0):
    k.part(poly([(-30, -8), (30, -7), (30, 7), (-30, 8)], 3), handle, lo=5)
    k.part('M-66,-12C-56,-14 -48,-9 -40,-10L-18,-12L-18,12L-40,11C-48,10 -56,16 -66,14C-73,10 -73,-8 -66,-12Z', grip, lo=7)
    k.line('M-30,3L-30,14M-39,3L-39,14M-48,3L-48,14', clip=True)
    k.part('M38,-10C40,-34 26,-50 -4,-50C6,-45 14,-36 16,-10Z', metal, lo=6)
    k.part('M46,-8C52,-36 38,-58 6,-60C22,-50 26,-34 20,-8Z', metal, lo=6)
    k.part(poly([(19, 8), (43, 8), (45, 32), (17, 32)], 2), metal, lo=8)
    k.part(poly([(13, -14), (49, -14), (49, 14), (13, 14)], 6), metal, lo=8, hi=3)
    k.part(poly([(10 - wide, 27), (52 + wide, 27), (52 + wide, 43 + wide), (10 - wide, 43 + wide)], 6), metal, lo=7, hi=3)
    if level:
        k.part(box(-14, -7, 26, 14, 6), 'green+', line=3)
        k.on(ell(2, 0, 4.5), 'bone+')


@icon('weapon-hammer-2')
def nail_gun():
    k = Icon('weapon-hammer-2')
    # A nail as big as the hammer, driven in right next to it
    with k.at(rot=-46):
        hammer(k, 'steel', 'orange')
    with k.at(38, 34, -8):
        k.part(poly([(-6, -22), (6, -22), (5, 22), (0, 36), (-5, 22)], 1), 'steel', lo=3, line=3.6)
        k.part(poly([(-19, -34), (19, -34), (19, -20), (-19, -20)], 5), 'steel+', lo=4, line=3.6)
    return k


@icon('weapon-hammer-2b')
def dead_blow():
    k = Icon('weapon-hammer-2b')
    # Heavy brass-weighted head slamming straight onto a bright impact star
    with k.at(rot=-46):
        hammer(k, 'gold', 'orange', wide=6)
        k.part(star(8, 30, 13, 0, 1, x=31, y=72), 'orange+', line=3.4)
        k.on(ell(31, 72, 10), 'bone+')
    return k


@icon('weapon-hammer-3')
def foreman():
    k = Icon('weapon-hammer-3')
    with k.at(rot=-46):
        hammer(k, 'gun+', 'red', wide=4)
        # The blow comes out on the other side
        for x, y, a in ((2, 66, 24), (31, 74, 0), (60, 66, -24)):
            with k.at(x, y, a):
                k.part(poly([(-7, -8), (7, -8), (0, 17)], 2), 'gold', line=3.4)
    return k


@icon('weapon-hammer-3b')
def jackhammer():
    k = Icon('weapon-hammer-3b')
    # Bold speed arcs sweeping behind a yellow-trimmed rapid hammer
    with k.at(rot=-42):
        k.part(sweep(-22, 6, 86, -110, 42, 16, 4), 'gold+', line=3.4)
        k.part(sweep(-22, 6, 66, -105, 36, 12, 3), 'orange', line=3.2)
        hammer(k, 'steel+', 'gold', 'gun')
        k.part(box(-12, -11, 22, 22, 5), 'gold', lo=4, line=3.2)
        k.line('M-4,-10L-4,10M4,-10L4,10', 'ink', 3.4, clip=True)
    return k


@icon('weapon-hammer-4')
def master_builder():
    k = Icon('weapon-hammer-4')
    with k.at(rot=-46):
        hammer(k, 'gold', 'night', 'wood', level=True, wide=5)
    spark(k, 50, 34, 1.15)
    spark(k, -46, -30, .85)
    return k


# --- Spike trap -----------------------------------------------------------------------------------------
def spike(k, x, y, h, w, lean=0, red=False):
    with k.at(x, y, lean):
        k.part(f'M{-w},0L0,{-h}L{w},0C{w * .5},{w * .5} {-w * .5},{w * .5} {-w},0Z', 'steel+')
        k.on(f'M2,{-h - 9}L{w * .1},20L60,20L60,{-h}Z', 'red' if red else 'steel')


@icon('weapon-trap-2')
def spring_trap():
    k = Icon('weapon-trap-2')
    # The plate has just shot up on its coil
    k.part('M10,100L10,106C10,130 118,130 118,106L118,100Z', 'gun', lo=5)
    k.part(ell(64, 100, 54, 19), 'rust', lo=4)
    for y in (94, 82, 70):
        k.limb(f'M34,{y}C40,{y + 14} 88,{y + 12} 94,{y - 4}', 8, 'green')
    k.part('M8,48L8,55C8,78 120,78 120,55L120,48Z', 'gun', lo=5)
    k.part(ell(64, 48, 56, 19), 'rust', lo=4)
    spike(k, 38, 46, 46, 14, -6)
    spike(k, 90, 46, 46, 14, 6)
    spike(k, 64, 58, 62, 17)
    return k


@icon('weapon-trap-2b')
def wolf_trap():
    k = Icon('weapon-trap-2b')
    # Heavy serrated steel jaws snapping shut around a red trigger plate
    k.part(ell(64, 86, 52, 22), 'gun', lo=5)
    k.part(ell(64, 82, 30, 12), 'red', lo=4, line=3.2)
    # Upper and lower jaw arcs
    k.part('M12,72C18,22 110,22 116,72L102,74C96,38 32,38 26,74Z', 'steel', lo=6)
    k.part('M12,80C22,120 106,120 116,80L100,78C92,104 36,104 28,78Z', 'steel+', lo=5)
    # Jagged teeth biting toward center
    for x in (34, 52, 76, 94):
        k.part(poly([(x - 8, 54), (x + 8, 54), (x, 75)], 1), 'bone+', line=3.2)
        k.part(poly([(x - 8, 96), (x + 8, 96), (x, 76)], 1), 'bone+', line=3.2)
    return k


@icon('weapon-trap-3')
def linked():
    k = Icon('weapon-trap-3')
    # Two of them, with a wire between them that is alive
    for x, y in ((92, 40), (36, 100)):
        k.part(ell(x, y + 5, 36, 17), 'gun', lo=4)
        k.part(ell(x, y, 36, 16), 'rust', lo=4)
    k.limb('M88,34L40,94', 6, 'glass')
    k.part(star(6, 15, 7, 10, 1, x=64, y=64), 'gold+', line=3.4)
    for x, y in ((92, 40), (36, 100)):
        spike(k, x - 17, y, 30, 9, -7)
        spike(k, x + 17, y, 30, 9, 7)
        spike(k, x, y + 8, 42, 12)
    return k


@icon('weapon-trap-3b')
def booby_trap():
    k = Icon('weapon-trap-3b')
    # Trap base launching three bright darts sharply outward
    k.part(ell(64, 98, 48, 18), 'gun', lo=5)
    k.part(ell(64, 92, 46, 16), 'rust', lo=4)
    for x, y, a in ((28, 36, -34), (64, 22, 0), (100, 36, 34)):
        with k.at(x, y, a):
            k.part(poly([(-5, 0), (5, 0), (5, 42), (-5, 42)], 2), 'steel', lo=3, line=3.2)
            k.part(poly([(-13, 6), (13, 6), (0, -20)], 2), 'gold+', lo=4, line=3.4)
    return k


@icon('weapon-trap-4')
def assembly_line():
    k = Icon('weapon-trap-4')
    # A saw blade as big as the trap on a rail
    for y in (100, 116):
        k.limb(f'M0,{y}L128,{y}', 7, 'gun+')
    for x in (16, 64, 112):
        k.part(box(x - 7, 92, 14, 34, 3), 'wood', lo=3, line=3.4)
    k.part(star(12, 58, 45, 8, 2, x=64, y=56), 'steel', lo=9)
    k.part(ell(64, 56, 36), 'steel+', line=3)
    k.part(ell(64, 56, 17), 'red', lo=5, hi=3, line=3.6)
    k.on(ell(64, 56, 6), 'ink')
    k.part('M84,8C96,14 106,24 110,36L98,42C94,30 88,24 78,20Z', 'blood', line=3)
    return k


# --- Defibrillator --------------------------------------------------------------------------------------
def pads(k, ramp, plate='steel', gap=0):
    for s in (-1, 1):
        with k.at(gap * s, 0, 0, s, 1):
            k.limb('M40,-20L58,-20C66,-20 68,-16 68,-10L68,10C68,16 66,20 58,20L40,20', 16, ramp, lo=4, hi=3)
            k.part(box(30, -42, 20, 84, 7), ramp, lo=6, hi=4)
            k.part(box(16, -47, 16, 94, 5), plate + '+')


@icon('weapon-defib-2')
def live_wire():
    k = Icon('weapon-defib-2')
    with k.at(64, 64, -38):
        pads(k, 'orange')
        bolt(k, 0, 0, 8, 1.35)
    bolt(k, 106, 100, -30, .85, 'glass')
    bolt(k, 24, 26, -30, .85, 'glass')
    return k


@icon('weapon-defib-2b')
def heartstopper():
    k = Icon('weapon-defib-2b')
    # Paddles focused onto one massive blazing golden bolt
    with k.at(64, 64, -30, .92):
        pads(k, 'red', 'gold', 4)
    k.part(star(8, 36, 18, 0, 1, x=64, y=64), 'gold+', line=3.4)
    bolt(k, 64, 64, 4, 1.75, 'bone+')
    return k


@icon('weapon-defib-3')
def aftershock():
    k = Icon('weapon-defib-3')
    # A ring of white light runs outward
    k.part(ell(64, 64, 62), 'glass', lo=5)
    k.part(ell(64, 64, 47), 'night', line=3.6)
    with k.at(64, 64, -38, .82):
        pads(k, 'red')
        bolt(k, 0, 0, 8, 1.4, 'bone')
    return k


@icon('weapon-defib-3b')
def pacemaker():
    k = Icon('weapon-defib-3b')
    # Fast sweeping recharge arc around cyan-gold paddles
    k.part(sweep(64, 64, 54, -80, 195, 14, 4), 'glass+', line=3.4)
    k.part(poly([(56, 2), (76, 14), (56, 26)], 2), 'gold+', line=3.2)
    with k.at(64, 68, -28, .78):
        pads(k, 'blue', 'steel')
        bolt(k, 0, 0, 6, 1.35, 'gold+')
    return k


@icon('weapon-defib-4')
def lazarus():
    k = Icon('weapon-defib-4')
    with k.at(64, 64, -20, .95):
        pads(k, 'violet', 'gold', 8)
    with k.at(64, 66, -6, .84):
        k.part(HEART, 'pink', lo=10, hi=6)
        k.line('M-40,-4L-18,-4L-8,-24L6,18L16,-4L40,-4', 'bone+', 9, clip=True)
    return k


# --- Wall hop -------------------------------------------------------------------------------------------
def jumper(k, x, y, a=0, s=1.0, hat='gold', vest='orange'):
    with k.at(x, y, a, s):
        k.part(tube([(4, 24, 26), (26, 32, 22), (42, 24, 18)]), 'blue', lo=5)
        k.part(poly([(36, 10, 5), (50, 12, 4), (50, 24, 4), (64, 30, 6), (60, 42, 5), (34, 36, 4)]), 'rust', lo=5)
        k.part(tube([(-6, 0, 30), (2, 24, 32)]), vest, lo=6, hi=4)
        k.line('M-20,10L14,2', 'bone+', 5, clip=True)
        k.part(tube([(-2, 6, 14), (16, 12, 12), (32, 0, 10)]), vest, lo=3)
        k.part(ell(34, -2, 8), 'skin', lo=3)
        with k.at(0, -14, 8, .74):
            k.part(poly([(-22, -20, 10), (24, -20, 10), (25, 16, 9), (16, 24, 9), (-14, 24, 9), (-22, 14, 9)]), 'skin', lo=7)
            k.on(ell(14, 4, 4, 5.6), 'ink', free=True)
            k.part('M-29,-8C-30,-40 28,-42 28,-10L38,-8L38,-1L-29,-1Z', hat, lo=6, hi=3)


@icon('ability-hop-2')
def hard_hat():
    k = Icon('ability-hop-2')
    # Coming down on somebody, with a big yellow helmet
    k.part(poly([(28, 82, 14), (100, 82, 14), (100, 126), (28, 126)]), 'zombie', lo=8)
    for x, y in ((48, 104), (80, 104)):
        k.line(f'M{x - 7},{y - 7}L{x + 7},{y + 7}M{x + 7},{y - 7}L{x - 7},{y + 7}', 'ink', 5)
    k.part(star(8, 26, 13, 0, 1, x=64, y=80), 'gold+', line=3.4)
    jumper(k, 54, 40, 0, 1.05)
    return k


@icon('ability-hop-3')
def scaffold():
    k = Icon('ability-hop-3')
    # Two floors of planks and poles to jump from
    for x in (12, 60):
        k.limb(f'M{x},54L{x},126', 8, 'steel')
    k.limb('M14,122L58,84', 6, 'steel')
    for y in (72, 100):
        k.part(box(0, y, 74, 12, 3), 'wood', lo=4, hi=3)
    jumper(k, 74, 34, -6, .95)
    return k


@icon('ability-hop-4')
def double_jump():
    k = Icon('ability-hop-4')
    # A second start from a cloud in the air
    k.part(sweep(20, 120, 40, 200, 268, 3, 12, 6), 'glass', line=3)
    for x, y, r in ((34, 104, 17), (58, 98, 21), (84, 104, 17)):
        k.part(ell(x, y, r), 'bone', lo=5, merge=True)
    k.part(sweep(64, 92, 66, 186, 240, 3, 12, 6), 'glass', line=3)
    jumper(k, 60, 34, -12, 1.0)
    return k


@icon('ability-hop-5')
def crane_drop():
    k = Icon('ability-hop-5')
    # A hook that lets a load of bricks go
    k.limb('M64,-8L64,18', 7, 'gun+')
    k.part(box(44, 10, 40, 18, 5), 'gold', lo=5, hi=3)
    k.line('M54,8L48,30M68,8L62,30M82,8L76,30', 'ink', 5, clip=True)
    k.limb('M64,28L64,38C80,38 80,58 64,58C54,58 50,52 50,46', 8, 'steel')
    k.limb('M62,52L26,74', 9, 'steel')
    k.limb('M66,52L102,74', 9, 'steel')
    with k.at(0, 0, 0):
        bricks(k, 16, 74, 96, 46, 2)
    return k


# --- Wall -----------------------------------------------------------------------------------------------
@icon('ability-wall-2')
def barbed():
    k = Icon('ability-wall-2')
    bricks(k, 2, 56, 124, 70, 3)
    # Coils of wire on top
    for x in (22, 64, 106):
        k.limb(f'M{x - 21},52C{x - 20},18 {x + 20},18 {x + 21},52', 11, 'steel', hi=3)
    for x, y in ((8, 34), (43, 50), (64, 24), (85, 50), (120, 34), (22, 24), (106, 24)):
        with k.at(x, y, 20, .8):
            k.part(star(4, 20, 6, 0, .5), 'steel+', line=3)
    return k


@icon('ability-wall-3')
def reinforced():
    k = Icon('ability-wall-3')
    bricks(k, 2, 20, 124, 96, 4)
    # Iron clamps over the joints
    for x, y in ((18, 34), (66, 80)):
        k.part(poly([(x, y), (x + 44, y), (x + 44, y + 22), (x + 32, y + 22), (x + 32, y + 13), (x + 12, y + 13), (x + 12, y + 22), (x, y + 22)], 2), 'gun+', lo=4, hi=3)
        for dx in (6, 38):
            k.part(ell(x + dx, y + 7, 4), 'steel+', line=2.6)
    return k


@icon('ability-wall-4')
def gate():
    k = Icon('ability-wall-4')
    bricks(k, 0, 14, 128, 112, 4)
    k.part('M34,126L34,62C34,24 94,24 94,62L94,126Z', 'soot')
    # The door stands open
    k.part(poly([(34, 50, 5), (76, 68, 4), (76, 136, 3), (34, 126, 3)]), 'wood', lo=6, hi=4)
    k.line('M48,58L48,130M62,64L62,134', 'wood-', 4, clip=True)
    k.part(ell(67, 98, 5), 'gold+', line=3)
    return k


@icon('ability-wall-5')
def fortress():
    k = Icon('ability-wall-5')
    # A tower with a flag over the wall, and an arrow that leaves it
    k.limb('M64,-12L64,18', 5, 'wood')
    k.part(poly([(66, -12), (104, 0), (66, 13)], 2), 'blue', lo=4, hi=3, line=3.6)
    bricks(k, 0, 86, 128, 40, 2)
    k.part(poly([(36, 40), (92, 40), (96, 126), (32, 126)], 3), 'red', lo=9, hi=5)
    k.part(poly([(24, 18), (38, 18), (38, 30), (50, 30), (50, 18), (78, 18), (78, 30), (90, 30), (90, 18), (104, 18), (104, 50), (24, 50)], 3), 'rust', lo=6, hi=4)
    k.part('M52,96L52,74C52,58 76,58 76,74L76,96Z', 'soot', line=3.6)
    k.on(ell(59, 78, 3.6, 4.6), 'gold+')
    k.on(ell(69, 78, 3.6, 4.6), 'gold+')
    return k


# --- First aid pack -------------------------------------------------------------------------------------
def pack(k, x, y, a, s=1.0, ramp='red', sign='bone+'):
    with k.at(x, y, a, s):
        k.limb('M-13,-34C-13,-50 13,-50 13,-34', 9, 'gun', hi=2.6)
        k.part(poly([(-42, -32, 12), (42, -32, 12), (46, 34, 14), (-46, 34, 14)]), ramp, lo=9, hi=4)
        k.part(cross(0, 1, 25, 9), sign, lo=4, line=3)


@icon('ability-medpack-2')
def good_throw():
    k = Icon('ability-medpack-2')
    # On its way in an arc
    k.part(sweep(78, 108, 82, 190, 262, 2, 15, 6), 'green', lo=3, line=3)
    k.part(sweep(88, 112, 58, 194, 250, 2, 12, 6), 'green+', line=3)
    pack(k, 84, 54, 20, .95)
    return k


@icon('ability-medpack-3')
def second_dose():
    k = Icon('ability-medpack-3')
    # What is left over: a bubble all around it
    k.part(ell(64, 64, 62), 'glass', lo=8, hi=6)
    pack(k, 64, 68, -8, .88)
    k.line('M22,48C28,32 38,22 52,17', 'bone+', 8)
    return k


@icon('ability-medpack-4')
def house_call():
    k = Icon('ability-medpack-4')
    # It runs by itself
    for y, x in ((42, -6), (62, -14), (82, -4)):
        k.limb(f'M{x},{y}L{x + 22},{y}', 7, 'green')
    k.limb('M58,82L46,100L28,96', 11, 'pink', lo=3)
    k.part(poly([(32, 86, 4), (32, 110, 4), (12, 110, 5), (16, 88, 5)]), 'gun+', lo=4)
    k.limb('M80,82L96,94L92,110', 11, 'pink', lo=3)
    k.part(poly([(84, 104, 4), (100, 104, 4), (118, 114, 5), (114, 124, 4), (84, 124, 4)]), 'gun+', lo=4)
    pack(k, 70, 52, 10, 1.0)
    return k


@icon('ability-medpack-5')
def field_hospital():
    k = Icon('ability-medpack-5')
    # A white tent with a red cross, and somebody asleep in front of it
    k.limb('M64,2L64,-10', 6, 'wood')
    k.part(poly([(64, 0, 4), (126, 108, 5), (2, 108, 5)]), 'bone', lo=10, hi=5)
    k.part(poly([(64, 62, 3), (86, 110, 2), (42, 110, 2)]), 'soot')
    k.part(cross(64, 38, 19, 7.5), 'red', lo=3, line=3.4)
    k.part(tube([(18, 116, 15), (46, 116, 15)]), 'zombie', lo=5)
    k.line('M28,117L35,117', 'ink', 3.4)
    k.line('M8,88L20,88L8,100L20,100', 'ink', 9)
    k.line('M8,88L20,88L8,100L20,100', 'gold+', 4.4)
    return k


# --- Adrenaline -----------------------------------------------------------------------------------------
def runner(k, ramp='pink', trace='bone+', eyes=False):
    k.limb('M62,88L50,104L34,102', 11, ramp, lo=3)
    k.part(poly([(38, 92, 4), (38, 114, 4), (20, 112, 5), (24, 92, 5)]), 'gun+', lo=4)
    k.limb('M80,88L94,98L92,112', 11, ramp, lo=3)
    k.part(poly([(84, 106, 4), (100, 106, 4), (116, 116, 5), (112, 124, 4), (84, 124, 4)]), 'gun+', lo=4)
    with k.at(74, 52, 12):
        k.part(HEART, ramp, lo=10, hi=6)
        k.line('M-40,-4L-18,-4L-8,-24L6,18L16,-4L40,-4', trace, 8, clip=True)


@icon('ability-adrenaline-2')
def shared_needle():
    k = Icon('ability-adrenaline-2')
    # A needle in a small heart next to the big one
    with k.at(34, 88, -10, .74):
        k.part(HEART, 'gold', lo=9, hi=6)
    with k.at(84, 44, 8, 1.0):
        k.part(HEART, 'pink', lo=10, hi=6)
        k.line('M-40,-4L-18,-4L-8,-24L6,18L16,-4L40,-4', 'bone+', 8, clip=True)
    with k.at(66, 74, -40):
        k.part(box(-24, -9, 40, 18, 4), 'glass', lo=5, line=3.6)
        k.on(box(-24, -9, 22, 18, 0), 'gold')
        k.part(box(16, -14, 7, 28, 3), 'steel', line=3.4)
        k.limb('M24,0L36,0', 6, 'steel')
        k.limb('M-26,0L-44,0', 4, 'steel+')
    return k


@icon('ability-adrenaline-3')
def overdose():
    k = Icon('ability-adrenaline-3')
    k.part(star(10, 68, 42, 0, 2, x=66, y=62), 'gold', lo=6, hi=4)
    with k.at(0, 0):
        runner(k)
    return k


@icon('ability-adrenaline-4')
def second_life():
    k = Icon('ability-adrenaline-4')
    # A white heart that somebody has patched up, with wings of light
    for s in (-1, 1):
        with k.at(64, 60, 0, s, 1):
            k.part('M30,-10C50,-38 70,-36 72,-24C74,-14 66,-12 66,-12C72,-6 66,4 58,4C60,12 48,18 36,14Z', 'gold', lo=5, hi=4)
    with k.at(64, 64, -4, 1.12):
        k.part(HEART, 'bone', lo=11, hi=6)
        k.line('M-40,-4L-18,-4L-8,-24L6,18L16,-4L40,-4', 'red', 8, clip=True)
    return k


@icon('ability-adrenaline-5')
def code_red():
    k = Icon('ability-adrenaline-5')
    # The monitor beeps, and the lamp on it is on
    k.part('M46,12C46,-16 82,-16 82,12Z', 'red', lo=5, hi=4)
    for x, y, a in ((28, 0, -40), (100, 0, 40)):
        with k.at(x, y, a):
            k.part(poly([(-5, -9), (5, -9), (3, 9), (-3, 9)], 2), 'gold+', line=3)
    k.part(box(2, 12, 124, 92, 12), 'gun', lo=8, hi=4)
    k.part(box(14, 24, 100, 62, 6), 'blood', line=3.6)
    k.line('M14,58L38,58L50,34L66,80L78,48L86,58L114,58', 'gold+', 9, clip=True)
    k.part(poly([(44, 104), (84, 104), (94, 122), (34, 122)], 4), 'gun', lo=5)
    for x in (34, 50):
        k.part(ell(x, 95, 4), 'green+', line=2.6)
    return k
