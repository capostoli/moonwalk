"""Lunar module Falcon, flag and ALSEP. Run: blender -b -P blender/site.py"""
import sys, os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'blender'))
from common import *
from mathutils import Euler
reset(); random.seed(71)
gold = mat('gold_foil', (.80, .50, .17), 1, .30); amber = mat('amber_foil', (.42, .20, .055), 1, .34); silver = mat('silver_foil', (.72, .72, .72), 1, .30)
blk = mat('lm_black', (.022, .022, .024), .3, .55); gry = mat('lm_grey', (.27, .27, .265), .35, .55); lgt = mat('lm_light', (.50, .50, .485), .25, .5)
alu = mat('aluminium', (.62, .63, .64), .95, .38); noz = mat('nozzle', (.16, .15, .145), .7, .5, double=True); glass = mat('lm_glass', (.03, .035, .045), .2, .06)
white = mat('white_paint', (.58, .58, .56), 0, .45); red = mat('flag_red', (.52, .025, .035), 0, .75, double=True); fw = mat('flag_white', (.66, .66, .64), 0, .75, double=True); fb = mat('flag_blue', (.018, .03, .16), 0, .75, double=True)
rust = mat('orange_red', (.55, .13, .04), 0, .7); quartz = mat('quartz', (.62, .66, .70), .3, .12)

def foil(p, pts, z0, z1, m, amp=.018, res=.11, capm=None):
    """Extrude a polygon and crumple it like aluminised Kapton."""
    b = bmesh.new(); lo = [b.verts.new((x, y, z0)) for x, y in pts]; hi = [b.verts.new((x, y, z1)) for x, y in pts]; n = len(pts)
    for i in range(n): b.faces.new((lo[i], lo[(i+1) % n], hi[(i+1) % n], hi[i]))
    b.faces.new(lo[::-1]); b.faces.new(hi)
    bmesh.ops.triangulate(b, faces=b.faces[:])
    for _ in range(6):
        e = [e for e in b.edges if e.calc_length() > res*1.6]
        if not e: break
        bmesh.ops.subdivide_edges(b, edges=e, cuts=1); bmesh.ops.triangulate(b, faces=b.faces[:])
    b.normal_update(); s = Vector((random.random()*40, 3, 9))
    for v in b.verts: v.co += v.normal*amp*(noise.noise(v.co*4.5+s)*1.0+(abs(noise.noise(v.co*11+s))-.25)*1.5) + Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))*amp*.35
    p.absorb(b, m, smooth=False)
octa = lambda r, c: [(r, c), (c, r), (-c, r), (-r, c), (-r, -c), (-c, -r), (c, -r), (r, -c)]

lm = Part('LM')
# ---- descent stage
foil(lm, octa(2.10, 1.02), 1.62, 3.14, gold); foil(lm, octa(2.13, 1.04), 2.80, 3.12, blk, .006, .3); foil(lm, octa(2.14, 1.05), 1.58, 1.74, amber, .012)
for a in range(4):
    R = Matrix.Rotation(a*math.pi/2, 3, 'Z'); q = lambda x, y, z: R @ Vector((x, y, z)); rz = a*90
    lm.box(q(0, 2.115, 2.25), (1.55, .02, .9), (blk, gold, blk, amber)[a], .004, rot=(0, 0, rz), crinkle=.010 if a in (1, 3) else 0)
    lm.box(q(1.57, 1.57, 2.30), (.92, .02, .86), (gold, blk, amber, gold)[a], .004, rot=(0, 0, rz-45), crinkle=.012 if a != 1 else 0)
    # landing gear: primary strut, secondaries, pad
    lm.cyl(q(0, 2.92, 2.62), q(0, 3.86, .72), .105, gold, n=16); lm.cyl(q(0, 3.72, 1.0), q(0, 4.17, .12), .072, alu, n=16)
    lm.cyl(q(0, 2.86, 2.74), q(0, 2.98, 2.50), .135, blk, n=16)
    for s in (-1, 1):
        lm.cyl(q(s*1.02, 2.10, 2.92), q(0, 2.90, 2.66), .048, gold, n=10); lm.cyl(q(s*1.02, 2.10, 1.75), q(0, 2.98, 2.48), .040, blk, n=10)
        lm.cyl(q(s*1.10, 2.02, 1.72), q(0, 3.70, 1.02), .052, gold, n=12); lm.cyl(q(s*.98, 2.12, 2.30), q(s*.55, 2.86, 1.36), .030, alu, n=8)
    P = q(0, 4.18, 0); lm.lathe([(.16, 0), (.17, .10), (.085, .40), (.055, .455), (.0, .42), (-.03, .30), (-.035, 0)], gold if a else amber, 32, axis='Z', center=(P.x, P.y, .06)); lm.sphere((P.x, P.y, .17), .10, alu, 16)
    if a: lm.tube([q(.1, 4.45, .05), q(.35, 4.75, .02), q(.9, 5.05+.2*a, .015)], .016, alu, n=6)     # contact probe, bent over
lm.lathe([(0, .30), (-.08, .36), (-.30, .50), (-.62, .64), (-.95, .735), (-.96, .72), (-.62, .62), (-.30, .48), (-.05, .32)], noz, 40, axis='Z', center=(0, 0, 1.60))
lm.lathe([(0, .85), (-.03, .80), (0, .32)], blk, 32, axis='Z', center=(0, 0, 1.60))
# ladder and porch on the forward (+Y) leg
def lad(t, x): return Vector((x, 2.62+(3.92-2.62)*t, 3.02+(.80-3.02)*t))+Vector((0, .16, .08))
for s in (-1, 1): lm.tube([lad(-.02, s*.21), lad(1, s*.21)], .018, alu)
for i in range(9): lm.tube([lad(.03+i*.115, -.21), lad(.03+i*.115, .21)], .014, alu)
lm.box((0, 2.42, 3.17), (.82, .82, .035), alu, .008)
for i in range(9): lm.box((0, 2.08+i*.085, 3.19), (.78, .02, .018), alud if False else alu, .003)
for s in (-1, 1): lm.tube([(s*.40, 2.05, 3.19), (s*.40, 2.10, 3.62), (s*.40, 2.74, 3.50), (s*.40, 2.80, 3.19)], .015, alu, fillet=.08)
lm.box((-1.35, 1.78, 2.05), (.75, .5, .55), silver, .03, rot=(0, 0, 45), crinkle=.012)               # MESA, folded down
lm.box((1.60, 1.62, 2.62), (.55, .03, .34), white, .004, rot=(0, 0, -45))

# ---- ascent stage
def shell(pts, y0, y1, m): # polygon in x,z swept along y
    b = bmesh.new(); A = [b.verts.new((x, y0, z)) for x, z in pts]; B = [b.verts.new((x, y1, z)) for x, z in pts]; n = len(pts)
    for i in range(n): b.faces.new((A[i], A[(i+1) % n], B[(i+1) % n], B[i]))
    b.faces.new(A[::-1]); b.faces.new(B); bmesh.ops.bevel(b, geom=b.edges[:], offset=.012, segments=2, profile=.5, affect='EDGES'); lm.absorb(b, m)
ZC = 4.62
cab = [(1.17*math.cos(math.radians(a)), ZC+1.17*math.sin(math.radians(a))) for a in range(0, 360, 20)]
shell(cab, .55, 1.35, gry)
# faceted face: slanted window panels, chin and hatch bay
def poly(vs, m, t=.02):
    b = bmesh.new(); vs = [Vector(v) for v in vs]; n = (vs[1]-vs[0]).cross(vs[2]-vs[0]).normalized()
    if n.y < 0: vs = vs[::-1]; n = -n
    A = [b.verts.new(v) for v in vs]; B = [b.verts.new(v-n*t) for v in vs]; b.faces.new(A); b.faces.new(B[::-1]); k = len(vs)
    for i in range(k): b.faces.new((A[i], B[i], B[(i+1) % k], A[(i+1) % k]))
    lm.absorb(b, m, smooth=False); return n
for s in (-1, 1):
    V = [(s*.28, 1.95, 5.05), (s*.98, 1.42, 5.22), (s*.80, 1.42, 5.62), (s*.28, 1.62, 5.74)]; poly(V, lgt)
    n = poly([(s*.40, 1.905, 5.10), (s*.90, 1.525, 5.22), (s*.45, 1.72, 5.56)], glass, .012)
    c = [Vector(v)+Vector((0, .012, .004)) for v in ((s*.40, 1.905, 5.10), (s*.90, 1.525, 5.22), (s*.45, 1.72, 5.56))]; lm.tube(c, .016, blk, n=6, closed=True)
    poly([(s*.28, 1.95, 5.05), (s*.98, 1.42, 5.22), (s*1.15, 1.36, 4.62), (s*.52, 1.95, 4.42)], blk)
    poly([(s*.52, 1.95, 4.42), (s*1.15, 1.36, 4.62), (s*.98, 1.36, 3.95), (s*.52, 1.88, 3.55)], gry)
    poly([(s*.52, 1.88, 3.55), (s*.98, 1.36, 3.95), (s*.62, 1.36, 3.42)], blk); poly([(s*.28, 1.95, 5.05), (s*.52, 1.95, 4.42), (0, 1.96, 4.42), (0, 1.96, 5.05)], lgt); poly([(s*.28, 1.95, 5.05), (0, 1.96, 5.05), (0, 1.64, 5.76), (s*.28, 1.62, 5.74)], blk)
lm.box((0, 1.66, 3.98), (1.04, .58, .90), gry, .01); lm.box((0, 1.955, 3.92), (.81, .03, .81), lgt, .05, seg=4); lm.box((0, 1.975, 3.92), (.70, .02, .70), gry, .04, seg=4); lm.cyl((.28, 1.98, 3.95), (.28, 2.02, 3.95), .035, alu)
# midsection, tank bulges, aft bay
shell([(-1.0, 3.35), (1.0, 3.35), (1.12, 3.7), (1.12, 5.55), (.75, 5.98), (-.75, 5.98), (-1.12, 5.55), (-1.12, 3.7)], -1.0, .58, blk)
foil(lm, [(-1.05, -1.02), (1.05, -1.02), (1.05, -1.72), (-1.05, -1.72)], 3.40, 5.45, gry, .004, .4)
for i, m in enumerate((lgt, blk, lgt, gry)): lm.box((-.78+i*.52, -1.735, 4.45), (.46, .03, 1.85), m, .006)
for sx, r, y in ((-1.50, .70, -.10), (1.42, .60, -.05)):
    lm.sphere((sx*.92, y, 4.02), r, gry if sx < 0 else lgt, 36, (1, 1.05, .98)); lm.box((sx*.80, y, 4.72), (.62, 1.15, .72), blk if sx < 0 else gry, .06, rot=(0, -math.copysign(16, sx), 0))
    lm.box((sx*.98, y, 4.45), (.05, .8, .5), gold, .01, rot=(0, -math.copysign(16, sx), 0), crinkle=.010)
lm.cyl((0, .15, 5.90), (0, .15, 6.18), .47, lgt, n=32, bevel=.02); lm.cyl((0, .15, 6.18), (0, .15, 6.21), .40, blk, n=32); lm.lathe([(0, .47), (.05, .50), (.09, .47), (.05, .44), (0, .47)], alu, 32, axis='Z', center=(0, .15, 6.16))
# RCS quads
for sx in (-1, 1):
    for sy, y in ((1, 1.02), (-1, -1.30)):
        C = Vector((sx*1.66, y+sy*.14, 4.70)); lm.box(C, (.24, .24, .24), blk, .03); 
        for z in (.12, -.12): lm.cyl((sx*1.02, y*.92, 4.7+z*2.2), C+Vector((-sx*.08, 0, z*.5)), .022, alu, n=8)
        for d in ((0, 0, 1), (0, 0, -1), (sx, 0, 0), (0, sy, 0)):
            d = Vector(d); lm.cyl(C+d*.12, C+d*.36, .035, noz, r2=.082, n=16, caps=False)
        lm.box(C+Vector((0, 0, -1.05)), (.62, .5, .02), silver, .004, rot=(sy*18, 0, 0), crinkle=.008); lm.cyl(C+Vector((0, 0, -1.05)), (sx*1.08, y*.9, 3.30), .016, alu, n=6)     # plume deflectors
# antennas
lm.lathe([(0, .02), (.03, .18), (.09, .32), (.10, .33), (.04, .18), (.01, .02)], lgt, 28, axis='Y', center=(0, 1.62, 6.10)); lm.cyl((0, 1.55, 5.75), (0, 1.60, 6.10), .05, blk); lm.tube([(0, 1.65, 6.10), (0, 1.93, 6.10)], .012, alu)
lm.cyl((1.02, .55, 5.70), (1.42, .62, 6.18), .025, alu); lm.lathe([(0, .02), (.03, .18), (.09, .33), (.10, .33), (.04, .18), (.01, .02)], white, 28, axis='X', center=(1.42, .62, 6.22))
for s in (-1, 1): lm.tube([(s*.72, -.7, 5.95), (s*.80, -.78, 6.45)], .014, alu); lm.cyl((s*.80, -.78, 6.45), (s*.82, -.80, 6.86), .036, white, n=12)
lm.tube([(-.35, -1.2, 5.5), (-.35, -1.25, 6.9)], .009, alu)
lm.finish(angle=30)

# ---- flag
f = Part('flag'); f.cyl((0, 0, -.05), (0, 0, 2.18), .0125, alu, n=10); f.cyl((-.01, 0, 2.165), (1.24, 0, 2.165), .008, alu, n=8)
W, H, NX, NY = 1.22, .76, 78, 39; b = bmesh.new(); G = []
for j in range(NY+1):
    row = []
    for i in range(NX+1):
        x, z = i/NX, j/NY; w = .030*math.sin(x*15+z*2.2)*(.35+.65*z)+.016*math.sin(x*34-z*5)*z+.012*math.sin(z*11+x*4)
        row.append(b.verts.new((x*W*(1-.02*z), w, 2.155-z*H-.02*math.sin(x*math.pi)*z)))
    G.append(row)
faces = [[], [], []]
for j in range(NY):
    for i in range(NX):
        q = b.faces.new((G[j][i], G[j][i+1], G[j+1][i+1], G[j+1][i])); st = j//3
        if i < 31 and st < 7:
            u, v = i % 5, j % 4; k = 1 if (u == 2 and v in (1, 2)) or (u in (1, 3) and v == 1) else 2
        else: k = 0 if st % 2 == 0 else 1
        faces[k].append(q)
idx = [f._mi(m) for m in (red, fw, fb)]
b.normal_update(); me = bpy.data.meshes.new('t')
for k in range(3):
    for q in faces[k]: q.material_index = idx[k]; q.smooth = True
b.to_mesh(me); b.free(); f.bm.from_mesh(me); f.finish()

# ---- ALSEP central station, RTG, seismometer
s = Part('alsep'); s.box((0, 0, .18), (.70, .68, .20), white, .01); s.box((0, 0, .66), (.72, .70, .06), silver, .01, crinkle=.004)
for x in (-.32, .32):
    for y in (-.31, .31): s.cyl((x, y, .26), (x, y, .64), .008, alu, n=8)
s.box((0, .33, .45), (.62, .01, .34), silver, .002, crinkle=.004); s.tube([(.1, .1, .69), (.1, .1, 1.15)], .010, alu); s.cyl((.1, .1, 1.15), (.02, -.14, 1.66), .019, white, n=14)
for i in range(8):
    a = i*math.pi/4; s.box((3.4+.13*math.cos(a), -1.6+.13*math.sin(a), .30), (.20, .010, .42), blk, .002, rot=(0, 0, math.degrees(a)))
s.cyl((3.4, -1.6, .08), (3.4, -1.6, .52), .075, blk, n=20, bevel=.01); s.cyl((3.4, -1.6, .0), (3.4, -1.6, .08), .22, alu, n=24)
s.lathe([(.0, .76), (.02, .55), (.05, .25), (.09, .15), (.30, .145), (.34, .10), (.36, 0)], silver, 40, axis='Z', center=(-2.9, 1.0, .01))
for P in ([(.35, 0, .1), (1.2, -.2, .015), (2.3, -1.4, .02), (3.2, -1.6, .06)], [(-.35, 0, .1), (-1.0, .5, .02), (-1.9, .5, .015), (-2.7, .95, .05)], [(0, .35, .1), (.3, 1.6, .02), (-.4, 3.0, .015), (.5, 5.5, .01)]): s.tube(P, .010, rust, n=5, fillet=.5, fseg=8)
s.finish()
# laser reflector: 300 corner cubes, still in use today
l = Part('lrrr'); T = Euler((math.radians(-26), 0, 0)).to_matrix()
def tp(x, y, z=0): return T @ Vector((x, y, z))+Vector((0, 0, .42))
l.box(tp(-.18, 0), (.64, .66, .06), alu, .008, rot=(-26, 0, 0)); l.box(tp(.36, 0), (.36, .66, .06), alu, .008, rot=(-26, 0, 0))
for i in range(15):
    for j in range(10): l.cyl(tp(-.46+i*.0665, -.29+j*.0645, .028), tp(-.46+i*.0665, -.29+j*.0645, .034), .024, quartz, n=10)
for x in (-.4, .4): l.cyl(tp(x, .28), (x, .32, 0), .012, alu, n=8); l.cyl(tp(x, -.28), (x, -.26, 0), .012, alu, n=8)
l.finish()
out = os.path.join(ROOT, 'public', 'models', 'site.glb'); export(out); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets', 'site.blend'))
print('TRIS', sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'), os.path.getsize(out)/1e6, 'MB')
bpy.data.objects['flag'].location = (3.5, 6, 0); bpy.data.objects['alsep'].location = (-6, 4, 0); bpy.data.objects['lrrr'].location = (6, 3, 0)
preview(os.path.join(ROOT, 'shots', 'site.png'), cam=(6.8, 14.5, 2.4), target=(0, 1, 3.0), lens=42)
