"""Apollo 15 Lunar Roving Vehicle (LRV-1) with two suited crew. Run: blender -b -P blender/rover.py"""
import sys, os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'blender'))
from common import *
reset(); random.seed(15)

alu   = mat('aluminium', (.62, .63, .64), .95, .38)
alud  = mat('alu_dark', (.30, .31, .32), .9, .5)
zinc  = mat('wire', (.50, .50, .48), .9, .42)
tita  = mat('titanium', (.42, .40, .37), .9, .45)
fend  = mat('fender', (.40, .22, .10), 0, .55, double=True)
web   = mat('webbing', (.62, .60, .53), 0, .85, double=True)
white = mat('white_paint', (.58, .58, .56), 0, .45)
gold  = mat('gold_foil', (.85, .55, .20), 1, .26)
silver= mat('silver_foil', (.80, .80, .80), 1, .22)
black = mat('black', (.018, .018, .02), .0, .5)
grey  = mat('grey_panel', (.16, .17, .18), .1, .5)
gmesh = mat('gold_mesh', (.80, .58, .28), .9, .35, double=True)
beta  = mat('beta_cloth', (.50, .49, .46), 0, .92, double=True)
suit  = mat('suit', (.55, .545, .52), 0, .9)
red   = mat('red', (.55, .03, .025), 0, .7)
visor = mat('visor', (1.0, .62, .20), 1, .06)
rub   = mat('rubber_blue', (.10, .13, .19), 0, .75)
glove = mat('glove', (.33, .34, .35), 0, .8)
dial  = mat('dial', (.85, .85, .80), 0, .4, emit=(.10, .10, .09))

WB, TR, R = 1.143, .915, .409   # half wheelbase, half track, wheel radius
root = empty('LRV')

# ------------------------------------------------------------------ wheel (axis = X, outboard = +X)
def wheel_mesh():
    p = Part('wheel')
    W = .115
    def prof(u):  # u -1..1 across the tyre
        return u*W, R - .012 - .055*abs(u)**2.6
    N, S = 84, 8
    for sgn in (1, -1):
        for i in range(N):
            pts = []
            for k in range(S+1):
                u = -1+2*k/S; x, r = prof(u)
                a = 2*math.pi*i/N + sgn*u*.20
                rr = r + (.0016 if (i+k) % 2 else -.0016)*sgn
                pts.append((x, rr*math.cos(a), rr*math.sin(a)))
            p.tube(pts, .0019, zinc, n=3)
    for s in (-1, 1):      # rim bead + sidewall down to the hub disc
        p.lathe([(s*W, R-.070), (s*(W+.006), R-.064), (s*(W+.004), R-.052), (s*(W-.004), R-.060), (s*W, R-.070)], alu, 72)
    # titanium chevrons
    n = 26
    for i in range(n):
        for s in (-1, 1):
            b = bmesh.new(); top = []; bot = []
            for k in range(6):
                u = k/5; x, r = prof(s*u*.93)
                a = 2*math.pi*(i+(.0 if s > 0 else .0))/n + u*.17
                for lst, dr in ((top, .0065), (bot, .001)):
                    lst.append([b.verts.new((x, (r+dr)*math.cos(a+da), (r+dr)*math.sin(a+da))) for da in (-.036, .036)])
            for k in range(5):
                b.faces.new((top[k][0], top[k][1], top[k+1][1], top[k+1][0]))
                b.faces.new((top[k][0], top[k+1][0], bot[k+1][0], bot[k][0]))
                b.faces.new((top[k][1], bot[k][1], bot[k+1][1], top[k+1][1]))
            b.faces.new((top[5][0], top[5][1], bot[5][1], bot[5][0]))
            p.absorb(b, tita, smooth=False)
    # inner titanium bump-stop hoop
    p.lathe([(-.05, .27), (.05, .27), (.05, .276), (-.05, .276), (-.05, .27)], tita, 48)
    for i in range(12):
        a = 2*math.pi*i/12
        p.tube([(0, .27*math.cos(a), .27*math.sin(a)), (.045, .19*math.cos(a), .19*math.sin(a))], .006, tita, n=5)
    # spun aluminium hub disc (dished)
    p.lathe([(.111, R-.066), (.100, .32), (.070, .27), (.050, .20), (.062, .13), (.075, .115), (.078, .0)], alu, 64)
    p.lathe([(-.111, R-.066), (.090, .318), (.060, .268), (.040, .20), (.050, .13), (.050, .10)], alud, 64)
    for i in range(16):
        a = 2*math.pi*i/16
        p.cyl((.060, .155*math.cos(a), .155*math.sin(a)), (.068, .155*math.cos(a), .155*math.sin(a)), .008, tita, n=6)
    p.cyl((.07, 0, 0), (.092, 0, 0), .07, alud, n=24, bevel=.006)
    for i in range(8):
        a = 2*math.pi*i/8
        p.cyl((.09, .05*math.cos(a), .05*math.sin(a)), (.097, .05*math.cos(a), .05*math.sin(a)), .006, tita, n=6)
    return p.finish(angle=40)
wm = wheel_mesh(); wdata = wm.data; bpy.data.objects.remove(wm)

for fr, y in (('F', WB), ('R', -WB)):
    for sd, s in (('L', -1), ('R', 1)):
        tag = fr+sd; hub = (s*TR, y, R)
        d = 1 if fr == 'F' else -1
        # suspension arms pivot at the chassis rail; game code rotates "arm_*" about its Y axis
        piv = (s*.44, y, .47)
        arm = Part('arm_'+tag, piv)
        for z0, z1 in ((.52, .47), (.41, .345)):
            for yo in (-.13, .13):
                arm.tube([(s*.44, y+yo, z0), (s*.735, y+yo*.35, z1)], .0135, alu, n=10)
            arm.cyl((s*.44, y-.16, z0), (s*.44, y+.16, z0), .017, alud, n=12)
        arm.tube([(s*.46, y+.05*d, .56), (s*.70, y+.03*d, .37)], .021, alud, n=12)
        arm.tube([(s*.46, y+.05*d, .56), (s*.58, y+.04*d, .465)], .028, black, n=12)
        arm.finish(root)
        # steering knuckle: carries drive housing and fender, wheel hangs from it
        kn = Part('steer_'+tag, hub)
        kn.box((s*.745, y, .41), (.05, .10, .20), alu, .012)
        kn.cyl((s*.745, y, .30), (s*.745, y, .53), .022, alud, n=14)
        kn.cyl((s*.75, y, R), (s*.93, y, R), .085, alud, r2=.075, n=28, bevel=.008)
        for k in range(5): kn.lathe([(s*(.775+k*.014), .086), (s*(.778+k*.014), .100), (s*(.783+k*.014), .100), (s*(.786+k*.014), .086)], alud, 28, center=(0, y, R))
        kn.tube([(s*.745, y-.05*d, .45), (s*.62, y-.17*d, .47)], .010, tita, n=8)
        a0, a1 = (12, 158) if fr == 'F' else (22, 168)
        fr_ = R+.052; fw = .150
        cx = s*TR
        prof = [(-fw, fr_-.055), (-fw, fr_-.020), (-fw+.018, fr_), (0, fr_+.006), (fw-.018, fr_), (fw, fr_-.020), (fw, fr_-.055),
                (fw-.005, fr_-.055), (fw-.006, fr_-.022), (fw-.022, fr_-.005), (0, fr_+.001), (-fw+.022, fr_-.005), (-fw+.006, fr_-.022), (-fw+.005, fr_-.055), (-fw, fr_-.055)]
        kn.lathe(prof, fend, 36, center=(cx, y, R), arc=(a0, a1))
        # fender extension overlapping the trailing edge
        e0, e1 = (a1-22, a1+16)
        kn.lathe([(h*1.03, r+.007) for h, r in prof], fend, 10, center=(cx, y, R), arc=(e0, e1))
        for aa in (50, 120):
            c_, s_ = math.cos(math.radians(aa)), math.sin(math.radians(aa))
            kn.tube([(s*.745, y+.02*(1 if aa < 90 else -1), .50), (s*.74, y+(fr_-.05)*c_, R+(fr_-.05)*s_), (cx-s*.02, y+(fr_-.004)*c_, R+(fr_-.004)*s_)], .0075, alu, n=7, fillet=.04)
        k = kn.finish(root)
        w = bpy.data.objects.new('wheel_'+tag, wdata); bpy.context.scene.collection.objects.link(w)
        w.parent = k; w['org'] = list(hub)
        if s < 0: w.rotation_euler = (0, 0, math.pi)

# ------------------------------------------------------------------ chassis
c = Part('chassis')
Z = .475
for s in (-1, 1):
    c.box((s*.44, 0, Z), (.05, 3.02, .055), alu, .006)
    c.tube([(s*.44, -.62, Z+.04), (s*.60, -.55, Z+.06), (s*.60, .55, Z+.06), (s*.44, .66, Z+.04)], .016, alu, fillet=.08)
    # outboard handholds and toe loops
    c.tube([(s*.17, .50, .52), (s*.17, .50, 1.02), (s*.17, .36, 1.05), (s*.17, .30, .98)], .011, alu, fillet=.05)
    c.tube([(s*.22, .78, .56), (s*.22, .90, .68), (s*.62, .90, .68), (s*.62, .78, .56)], .012, alu, fillet=.05)
    c.box((s*.42, .83, .62), (.38, .012, .15), alud, .004, rot=(42, 0, 0))
    for k in range(5): c.box((s*.42, .795+.014*k, .578+.0155*k+.012), (.36, .006, .004), alu, 0, rot=(42, 0, 0))
for y in (-1.49, -1.143, -.62, .0, .66, 1.143, 1.49): c.box((0, y, Z), (.88, .042, .05), alu, .005)
# corrugated floor
c.box((0, .10, Z+.018), (.86, 1.24, .012), alud, .002)
for i in range(29): c.box((-.40+i*.0286, .10, Z+.028), (.011, 1.20, .010), alu, .003, seg=1)
c.box((0, 1.08, Z+.02), (.86, .84, .012), alud, .002); c.box((0, -1.06, Z+.02), (.86, .88, .012), alud, .002)
# torsion bars, steering motors
for y in (WB, -WB):
    c.cyl((-.40, y, Z-.05), (.40, y, Z-.05), .016, tita)
    c.cyl((-.10, y*.90, Z-.05), (.10, y*.90, Z-.05), .042, alud, bevel=.006)
    for s in (-1, 1): c.tube([(s*.1, y*.90, Z-.05), (s*.40, y*.93, Z-.02)], .009, tita)

# batteries, signal unit, drive electronics under thermal blankets
c.box((-.215, 1.02, .625), (.385, .30, .245), silver, .025, crinkle=.0065)
c.box((.215, 1.02, .625), (.385, .30, .245), silver, .025, crinkle=.0065)
c.box((0, 1.31, .600), (.78, .20, .185), silver, .022, crinkle=.0065)
c.box((0, 1.31, .698), (.70, .16, .010), white, .003)
for s in (-1, 1): c.box((s*.215, 1.02, .752), (.34, .25, .010), white, .003)
# LCRU
c.box((.02, 1.56, .665), (.56, .17, .25), white, .02, crinkle=.003)
c.box((.02, 1.56, .795), (.48, .13, .012), silver, .003)
c.box((.02, 1.475, .67), (.30, .01, .14), grey, .003)
for i in range(5): c.cyl((-.08+i*.05, 1.468, .70), (-.08+i*.05, 1.455, .70), .010, black, n=12)
c.box((0, 1.50, .53), (.86, .05, .05), alu, .006)

# ------------------------------------------------------------------ control + display console
c.box((0, .50, .62), (.07, .09, .30), alu, .01)
c.tube([(0, .56, .50), (0, .60, .80), (0, .50, .92)], .018, alu, fillet=.05)
c.box((0, .47, .985), (.36, .16, .24), grey, .014, rot=(-24, 0, 0))
c.box((0, .4, 1.115), (.36, .10, .025), grey, .010, rot=(-10, 0, 0))
from mathutils import Euler
PR = Euler((math.radians(-24), 0, 0)).to_matrix()
def panel(x, z, off=0): return Vector((0, .47, .985)) + PR @ Vector((x, -.081-off, z))
def pdial(x, z, r, face=dial):
    a, b_ = panel(x, z), panel(x, z, .007); c.cyl(a, b_, r, alud, n=28); c.cyl(panel(x, z, .0072), panel(x, z, .0085), r*.86, face, n=28)
pdial(-.095, .055, .048); pdial(-.095, -.045, .030, black); pdial(.0, .070, .026); pdial(.0, .005, .026)
for i in range(4):
    for j in range(3):
        c.cyl(panel(.055+i*.030, .080-j*.045), panel(.055+i*.030, .080-j*.045, .020), .0035, alu, n=8)
        c.box(panel(.055+i*.030, .080-j*.045-.014, .001), (.020, .002, .005), dial, 0, rot=(-24, 0, 0))
for i in range(9): c.cyl(panel(-.14+i*.035, -.092), panel(-.14+i*.035, -.092, .014), .0035, alu, n=8)
c.box(panel(-.095, .055, .009), (.003, .001, .060), red, 0, rot=(-24, 0, 0))
# T-handle hand controller on the armrest pedestal
c.box((0, .16, .80), (.10, .34, .035), beta, .014)
c.box((0, .16, .64), (.05, .10, .30), alu, .008)
c.cyl((0, .31, .81), (0, .31, .915), .012, alud); c.sphere((0, .31, .825), .026, black)
c.tube([(-.055, .31, .925), (.055, .31, .925)], .015, black, n=12)

# ------------------------------------------------------------------ seats: tube frames with woven webbing
def webbing(p0, ex, ey, nx, ny, w):
    ex, ey = Vector(ex), Vector(ey); p0 = Vector(p0); nz = ex.cross(ey).normalized()
    for along, n, across in ((ex, ny, ey), (ey, nx, ex)):
        for i in range(n):
            b = bmesh.new(); t = (i+.5)/n; K = 14; prev = None
            hw = across.normalized()*w/2
            for k in range(K+1):
                u = k/K
                sag = nz*(-.018*math.sin(math.pi*u)*math.sin(math.pi*t))
                o = nz*.0022*(1 if (i+k+(along is ex)) % 2 else -1)
                q = p0+along*u+across*t+sag+o
                r = (b.verts.new(q-hw), b.verts.new(q+hw))
                if prev: b.faces.new((prev[0], prev[1], r[1], r[0]))
                prev = r
            c.absorb(b, web)
for s in (-1, 1):
    x0, x1 = s*.40-.215, s*.40+.215
    zs = .775
    c.tube([(x0, .17, zs), (x1, .17, zs), (x1, -.27, zs-.02), (x0, -.27, zs-.02)], .0125, alu, closed=True, fillet=.05)
    c.tube([(x0, -.24, zs-.02), (x0, -.42, 1.23), (x1, -.42, 1.23), (x1, -.24, zs-.02)], .0125, alu, fillet=.06)
    webbing((x0+.01, -.265, zs-.018), (.41, 0, 0), (0, .43, .02), 7, 7, .046)
    webbing((x0+.012, -.268, zs+.055), (.406, 0, 0), (0, -.145, .385), 7, 6, .046)
    for y in (.15, -.25):
        for x in (x0+.02, x1-.02): c.tube([(x, y, Z+.03), (x, y, zs-.01)], .010, alu)
    c.tube([(x0+.02, .15, Z+.05), (x0+.02, -.25, zs-.05)], .007, alu); c.tube([(x1-.02, .15, Z+.05), (x1-.02, -.25, zs-.05)], .007, alu)
    c.box((s*.40, -.055, .60), (.36, .33, .19), beta, .035, crinkle=.006)         # under-seat bags
    c.tube([(s*.625, .10, zs), (s*.64, .10, .97), (s*.64, -.24, .97), (s*.625, -.27, zs+.05)], .010, alu, fillet=.05)

# ------------------------------------------------------------------ aft payload pallet
for x in (-.38, .38):
    c.tube([(x, -.70, .50), (x, -.70, 1.12), (x, -.80, 1.16), (x, -1.42, 1.02), (x, -1.46, .50)], .012, alu, fillet=.06)
for y, z in ((-.70, 1.10), (-.70, .82), (-1.45, .80)): c.tube([(-.38, y, z), (.38, y, z)], .010, alu)
c.box((-.17, -1.10, .60), (.40, .46, .20), alu, .02); c.box((-.17, -1.10, .707), (.36, .42, .012), alud, .003)      # rock box
c.tube([(-.27, -1.34, .62), (-.27, -1.37, .66), (-.07, -1.37, .66), (-.07, -1.34, .62)], .007, alud, fillet=.02)
c.box((.20, -1.02, .665), (.26, .30, .30), beta, .04, crinkle=.007); c.box((.19, -1.33, .64), (.24, .20, .25), beta, .04, crinkle=.007)
c.box((-.20, -.76, .92), (.30, .10, .30), beta, .04, crinkle=.007); c.box((.17, -.77, .93), (.26, .12, .28), white, .03, crinkle=.004)
for x, l, m in ((-.33, .62, alu), (-.27, .70, alud), (.33, .66, alu)):          # tongs, scoop, rake handles
    c.cyl((x, -.88, .55), (x, -.95, .55+l), .009, m)
c.box((-.33, -.955, 1.20), (.09, .02, .11), alud, .004, rot=(12, 0, 0))
c.cyl((.33, -.955, 1.19), (.33, -.965, 1.26), .035, tita, n=16)
c.box((0, -1.60, .60), (.62, .10, .20), grey, .012); c.box((0, -1.655, .60), (.10, .01, .05), red, 0)

# maps and holder
c.box((.17, .38, 1.10), (.22, .008, .17), dial, .001, rot=(-35, 0, 12))
# front TV camera staff + hand rail
c.tube([(.36, 1.56, .55), (.36, 1.58, 1.03)], .012, alu)
c.tube([(-.36, 1.52, .55), (-.36, 1.54, 1.60)], .014, alu)
# cable runs
for k in range(4): c.tube([(-.2+.05*k, 1.47, .60), (-.24+.05*k, 1.20, .775+.004*k), (-.06+.02*k, .85, .77), (-.02+.012*k, .60, .56)], .0055, black, n=6, fillet=.08)
c.tube([(-.33, 1.52, .62), (-.35, 1.51, .9), (-.35, 1.53, 1.5)], .005, black, n=6)
# low-gain antenna on the left handhold
c.tube([(.17, .46, 1.02), (.22, .52, 1.50)], .008, alu); c.cyl((.22, .52, 1.50), (.225, .53, 1.66), .024, white, r2=.019, n=20, bevel=.006)
c.finish(root)

# GCTA television camera
t = Part('tvcam', (.36, 1.58, 1.06))
t.cyl((.36, 1.58, 1.02), (.36, 1.58, 1.10), .045, alud, bevel=.004); t.box((.36, 1.58, 1.13), (.16, .10, .05), white, .01)
t.box((.36, 1.56, 1.225), (.12, .30, .14), white, .015); t.box((.36, 1.53, 1.302), (.12, .24, .012), silver, .002)
t.cyl((.36, 1.70, 1.225), (.36, 1.80, 1.225), .045, black, n=24); t.cyl((.36, 1.80, 1.225), (.36, 1.83, 1.225), .050, alud, n=24, caps=False)
t.cyl((.36, 1.799, 1.225), (.36, 1.802, 1.225), .036, visor, n=24)
t.finish(root)

# high-gain umbrella antenna (aims at Earth in game)
h = Part('dish', (-.36, 1.54, 1.62))
hx, hy, hz = -.36, 1.54, 1.62
RIBS = 16; RD = .49; dep = .17
def dz(r): return hz+.10+dep*(r/RD)**2
b = bmesh.new(); rows = []
for j in range(9):
    r = .03+(RD-.03)*j/8; ring = []
    for i in range(RIBS*3):
        a = 2*math.pi*i/(RIBS*3); k = abs(math.sin(a*RIBS/2)); rr = r*(1-.045*k*(j/8))
        ring.append(b.verts.new((hx+rr*math.cos(a), hy+rr*math.sin(a), dz(rr)-.012*k*(j/8))))
    rows.append(ring)
for j in range(8):
    for i in range(RIBS*3): b.faces.new((rows[j][i], rows[j][(i+1) % (RIBS*3)], rows[j+1][(i+1) % (RIBS*3)], rows[j+1][i]))
h.absorb(b, gmesh)
for i in range(RIBS):
    a = 2*math.pi*i/RIBS; h.tube([(hx+r*math.cos(a), hy+r*math.sin(a), dz(r)-.004) for r in [.03+.46*k/7 for k in range(8)]], .0035, alu, n=5)
h.cyl((hx, hy, hz-.05), (hx, hy, hz+.12), .026, alud, bevel=.004); h.cyl((hx, hy, hz+.10), (hx, hy, hz+.44), .010, alu)
h.lathe([(.0, .03), (.05, .035), (.09, .02), (.095, 0)], white, 20, axis='Z', center=(hx, hy, hz+.42))
h.cyl((hx+.03, hy, hz), (hx+.14, hy, hz+.03), .012, alud); h.cyl((hx+.14, hy, hz-.03), (hx+.14, hy, hz+.12), .016, black)
h.finish(root)

# ------------------------------------------------------------------ crew: capsules -> voxel remesh -> wrinkles
def crew(name, s, commander):
    X = s*.40
    def P(x, y, z): return Vector((X+x, y, z))
    out = -1 if s < 0 else 1     # outboard direction
    bm = bmesh.new()
    def cap(a, b_, r1, r2=None, sc=None):
        r2 = r2 or r1; a, b_ = P(*a), P(*b_); n = 8
        for k in range(n+1):
            t = k/n; m4 = Matrix.LocRotScale(a.lerp(b_, t), None, Vector(sc or (1, 1, 1)))
            bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r1+(r2-r1)*t, matrix=m4)
    cap((0, -.13, .90), (0, -.17, 1.27), .195, .205, (1.12, .86, 1)); cap((-.11, -.15, 1.36), (.11, -.15, 1.36), .115)
    cap((-.09, -.08, .895), (.09, -.08, .895), .135)
    inh = -out                      # inboard side; commander's right hand is on the T-handle
    hand = {}
    for sd in (-1, 1):
        cap((sd*.115, -.06, .895), (sd*.135, .40, .945), .108, .092)       # thigh
        cap((sd*.135, .40, .945), (sd*.135, .655, .66), .093, .082)        # shin
        sh = (sd*.225, -.14, 1.36)
        if sd == inh and commander: el, wr = (sd*.31, .02, 1.07), (inh*.385, .24, .985)
        elif sd == inh: el, wr = (sd*.29, .04, 1.09), (sd*.17, .27, 1.045)
        else: el, wr = (sd*.31, .02, 1.09), (sd*.17, .30, 1.05)
        cap(sh, el, .096, .078); cap(el, wr, .078, .062); hand[sd] = (el, wr)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .0105
    sm = o.modifiers.new('s', 'SMOOTH'); sm.iterations = 7; sm.factor = .5
    bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='s')
    me = o.data; joints = [P(*hand[k][0]) for k in hand]+[P(sd*.135, .40, .945) for sd in (-1, 1)]+[P(0, -.1, .98)]
    axes = [(P(*hand[k][1])-P(*hand[k][0])).normalized() for k in hand]+[Vector((0, .3, -.9)).normalized()]*2+[Vector((0, .1, 1)).normalized()]
    nr = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, nr):
        q = v.co; w = 0
        for j, ax in zip(joints, axes):
            d = q-j; f = math.exp(-(d.length/.17)**2); w += f*math.sin(d.dot(ax)*165+4*noise.noise(q*9))*.0062
        n1 = noise.noise(Vector((q.x*9, q.y*9, q.z*16))+Vector((s*7, 0, 0))); n2 = 1-abs(noise.noise(q*21+Vector((3, s, 1))))*2
        v.co += n*(w+n1*.010+n2*.0035)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .42; bpy.ops.object.modifier_apply(modifier='d')
    for f in o.data.polygons: f.use_smooth = True
    o.data.materials.append(suit); o.parent = root; o['org'] = [0, 0, 0]
    k = Part(name+'_gear')
    # PLSS + OPS backpack
    k.box((X, -.455, 1.235), (.47, .22, .60), suit, .05, seg=4, crinkle=.004); k.box((X, -.455, 1.60), (.46, .21, .14), suit, .045, seg=4, crinkle=.004)
    k.box((X, -.57, 1.18), (.34, .012, .38), beta, .01); k.box((X, -.571, 1.42), (.10, .012, .06), red if commander else white, .003)
    k.box((X, .055, 1.215), (.24, .10, .15), beta, .025, crinkle=.003)                                # RCU chest pack
    k.box((X+.06, .108, 1.245), (.05, .012, .03), black, .004)
    for sd in (-1, 1): k.tube([P(sd*.13, -.35, 1.48), P(sd*.15, -.15, 1.485), P(sd*.13, .02, 1.35), P(sd*.09, .05, 1.25)], .016, beta, n=8, fillet=.08)
    for sd in (-1, 1):
        k.tube([P(sd*.20, -.36, 1.10), P(sd*.28, -.12, 1.08), P(sd*.14, .10, 1.12), P(sd*.08, .09, 1.17)], .013, rub if sd < 0 else beta, n=8, fillet=.09)
        k.cyl(P(sd*.085, .06, 1.31), P(sd*.085, .09, 1.315), .022, red if sd < 0 else rub, n=16, bevel=.003)
    # helmet: neck ring, LEVA shell, gold visor
    H = P(0, -.115, 1.605)
    k.cyl(P(0, -.13, 1.45), P(0, -.13, 1.485), .135, alud, n=32, bevel=.005)
    k.sphere(H, .150, visor, 40, (.98, 1.05, 1.08))
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=48, v_segments=32, radius=.163)
    kill = [v for v in b.verts if v.co.y > .035 and -.085 < v.co.z < .098+.25*max(0, .06-v.co.y) and abs(v.co.x) < .150]
    bmesh.ops.delete(b, geom=kill, context='VERTS'); bmesh.ops.scale(b, vec=(1, 1.05, 1.08), verts=b.verts)
    bmesh.ops.solidify(b, geom=b.faces[:], thickness=-.008); k.absorb(b, suit, Matrix.Translation(H))
    if commander: k.lathe([(-.016, .170), (-.016, .1905), (.016, .1905), (.016, .170)], red, 40, axis='X', center=H, arc=(62, 190))
    k.box(H+Vector((0, .14, .128)), (.21, .09, .008), suit, .003, rot=(-14, 0, 0))
    for sd in (-1, 1):
        el, wr = P(*hand[sd][0]), P(*hand[sd][1]); dr = (wr-el).normalized()
        k.cyl(wr-dr*.012, wr+dr*.028, .062, red if sd < 0 else rub, n=24, bevel=.004)
        k.cyl(wr+dr*.02, wr+dr*.085, .056, glove, r2=.046, n=20, bevel=.006)
        pm = wr+dr*.115; k.sphere(pm, .048, glove, 18, (1, 1.15, .72))
        for f in range(4):
            sx = (f-1.5)*.022; a = pm+Vector((sx, .03, .008)); k.tube([a, a+Vector((0, .042, -.002)), a+Vector((0, .050, -.040)), a+Vector((0, .018, -.052))], .0125, glove, n=8, fillet=.02)
        k.tube([pm+Vector((-sd*.03, .0, 0)), pm+Vector((-sd*.058, .03, -.012)), pm+Vector((-sd*.048, .058, -.03))], .0135, glove, n=8, fillet=.02)
        if commander:
            q = P(sd*.225, -.14, 1.36).lerp(el, .52); dq = (el-P(sd*.225, -.14, 1.36)).normalized(); k.cyl(q-dq*.016, q+dq*.016, .102, red, n=28, caps=False)
            q = P(sd*.135, .26, .927); k.cyl(q-Vector((0, .016, 0)), q+Vector((0, .016, 0)), .111, red, n=28, caps=False)
        # lunar overshoes
        A = P(sd*.135, .668, .645)
        k.cyl(A+Vector((0, -.018, .06)), A+Vector((0, .02, -.03)), .098, beta, r2=.092, n=24, bevel=.008)
        k.box(A+Vector((0, .085, -.035)), (.135, .315, .105), beta, .045, rot=(40, 0, 0), seg=4); k.box(A+Vector((0, .055, -.077)), (.142, .325, .028), rub, .012, rot=(40, 0, 0))
    k.box(P(-out*.0, .10, 1.10), (.12, .07, .10), alud, .008); k.cyl(P(0, .13, 1.10), P(0, .19, 1.10), .030, black, n=20)   # chest Hasselblad
    k.finish(o)
    return o
crew('crew_L', -1, True); crew('crew_R', 1, False)

out = os.path.join(ROOT, 'public', 'models', 'rover.glb')
export(out); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets', 'rover.blend'))
tris = sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'); print('TRIS', tris, os.path.getsize(out)/1e6, 'MB')
preview(os.path.join(ROOT, 'shots', 'rover1.png'), cam=(-3.3, 3.7, 1.9), target=(0, .1, .85))
bpy.context.scene.camera.location = (3.4, -3.4, 2.1); bpy.context.scene.camera.rotation_euler = (Vector((0, -.1, .85))-Vector((3.4, -3.4, 2.1))).to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.render.filepath = os.path.join(ROOT, 'shots', 'rover2.png'); bpy.ops.render.render(write_still=True)
