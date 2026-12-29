"""Shared modelling helpers. Blender axes: +X right, +Y forward, +Z up, metres."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, noise

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

MATS = {}
def mat(name, color, metal=0.0, rough=0.6, emit=None, alpha=1.0, double=False):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 1
    m.use_backface_culling = not double
    MATS[name] = m
    return m

class Part:
    """Collects geometry into one mesh object with several materials."""
    def __init__(self, name, origin=(0, 0, 0)):
        self.name, self.o = name, Vector(origin)
        self.bm = bmesh.new(); self.mats = []
    def _mi(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)
    def absorb(self, bm2, m, mtx=None, smooth=True):
        if mtx is not None: bmesh.ops.transform(bm2, matrix=mtx, verts=bm2.verts)
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
        i = self._mi(m)
        for f in bm2.faces: f.material_index = i; f.smooth = smooth
        me = bpy.data.meshes.new('tmp'); bm2.to_mesh(me); bm2.free()
        self.bm.from_mesh(me); bpy.data.meshes.remove(me)
    def box(self, c, s, m, bevel=0.006, rot=(0, 0, 0), seg=2, crinkle=0, cuts=0):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
        bmesh.ops.scale(b, vec=s, verts=b.verts)
        if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bevel, min(s)*.45), segments=seg, profile=.5, affect='EDGES')
        if crinkle:
            bmesh.ops.triangulate(b, faces=b.faces[:])
            for _ in range(cuts or 4):
                long = [e for e in b.edges if e.calc_length() > 0.035]
                if not long: break
                bmesh.ops.subdivide_edges(b, edges=long, cuts=1)
                bmesh.ops.triangulate(b, faces=b.faces[:])
            sd = Vector((random.random()*50, random.random()*50, 0))
            b.normal_update()
            for v in b.verts:
                n = noise.noise(v.co*14+sd)*.7 + (abs(noise.noise(v.co*33+sd))-.25)*.8
                v.co += v.normal*n*crinkle
        R = Matrix.LocRotScale(Vector(c), __import__('mathutils').Euler([math.radians(a) for a in rot]), None)
        self.absorb(b, m, R)
    def cyl(self, a, b_, r, m, r2=None, n=16, bevel=0.0, caps=True):
        a, b_ = Vector(a), Vector(b_); d = b_-a
        b = bmesh.new()
        bmesh.ops.create_cone(b, cap_ends=caps, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        if bevel:
            es = [e for e in b.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)]
            bmesh.ops.bevel(b, geom=es, offset=bevel, segments=2, profile=.5, affect='EDGES')
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        self.absorb(b, m, Matrix.LocRotScale((a+b_)/2, q, None))
    def sphere(self, c, r, m, seg=24, scale=(1, 1, 1), rot=(0,0,0)):
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=seg//2, radius=r)
        e = __import__('mathutils').Euler([math.radians(a) for a in rot])
        self.absorb(b, m, Matrix.LocRotScale(Vector(c), e, Vector(scale)))
    def tube(self, pts, r, m, n=8, closed=False, fillet=0.0, fseg=4):
        """Sweep a circle along a polyline, rounding the corners by `fillet`."""
        P = [Vector(p) for p in pts]
        if fillet and len(P) > 2:
            Q = []
            L = len(P)
            for i, p in enumerate(P):
                if not closed and i in (0, L-1): Q.append(p); continue
                a, c = P[i-1], P[(i+1) % L]
                f = min(fillet, (a-p).length*.45, (c-p).length*.45)
                s, e = p+(a-p).normalized()*f, p+(c-p).normalized()*f
                for k in range(fseg+1):
                    t = k/fseg; Q.append(s*(1-t)**2 + p*2*t*(1-t) + e*t*t)
            P = Q
        b = bmesh.new(); rings = []; L = len(P)
        nrm = None
        for i, p in enumerate(P):
            t = (P[(i+1) % L]-P[i-1]) if (closed or 0 < i < L-1) else (P[1]-P[0] if i == 0 else P[-1]-P[-2])
            t.normalize()
            if nrm is None: nrm = t.orthogonal().normalized()
            nrm = (nrm - t*nrm.dot(t)).normalized(); bi = t.cross(nrm)
            rings.append([b.verts.new(p + (nrm*math.cos(2*math.pi*k/n)+bi*math.sin(2*math.pi*k/n))*r) for k in range(n)])
        for i in range(L if closed else L-1):
            A, B = rings[i], rings[(i+1) % L]
            for k in range(n): b.faces.new((A[k], A[(k+1) % n], B[(k+1) % n], B[k]))
        if not closed: b.faces.new(rings[0][::-1]); b.faces.new(rings[-1])
        self.absorb(b, m)
    def lathe(self, prof, m, n=48, axis='X', center=(0, 0, 0), arc=(0, 360)):
        """prof = [(along axis, radius)]."""
        b = bmesh.new(); full = abs(arc[1]-arc[0]) >= 360; cols = []
        for i in range(n if full else n+1):
            a = math.radians(arc[0]+(arc[1]-arc[0])*i/n); c, s = math.cos(a), math.sin(a)
            cols.append([b.verts.new({'X': (h, r*c, r*s), 'Z': (r*c, r*s, h), 'Y': (r*c, h, r*s)}[axis]) for h, r in prof])
        for i in range(n):
            A, B = cols[i], cols[(i+1) % len(cols)]
            for k in range(len(prof)-1):
                try: b.faces.new((A[k], A[k+1], B[k+1], B[k]))
                except ValueError: pass
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
        self.absorb(b, m, Matrix.Translation(center))
    def finish(self, parent=None, angle=35):
        bmesh.ops.translate(self.bm, vec=-self.o, verts=self.bm.verts)
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(ob)
        ob.location = self.o - (Vector(parent['org']) if parent else Vector())
        ob['org'] = list(self.o)
        if parent: ob.parent = parent
        me.set_sharp_from_angle(angle=math.radians(angle))
        return ob

def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o)
    o['org'] = list(loc); o.location = Vector(loc) - (Vector(parent['org']) if parent else Vector()); o.parent = parent
    return o

def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
                              export_animations=False, export_extras=False)

def preview(path, cam=(3.2, 3.6, 2.0), target=(0, 0, .8), lens=50, res=(1400, 900), ground=True):
    sc = bpy.context.scene
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.context.object
        g.data.materials.append(mat('gnd', (.12, .115, .11), 0, 1))
    s = bpy.data.lights.new('sun', 'SUN'); s.energy = 6; s.angle = .0093
    so = bpy.data.objects.new('sun', s); sc.collection.objects.link(so); so.rotation_euler = (math.radians(58), 0, math.radians(140))
    c = bpy.data.cameras.new('c'); c.lens = lens; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co)
    co.location = cam; co.rotation_euler = (Vector(target)-Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    for n in w.node_tree.nodes:
        if n.type == 'BACKGROUND': n.inputs[0].default_value = (.02, .02, .02, 1)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e: print('gpu', e)
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
