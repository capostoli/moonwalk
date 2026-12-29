"""Eight fractured basalt / breccia boulders, two levels of detail each. Run: blender -b -P blender/rocks.py"""
import sys, os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'blender'))
from common import *
reset(); m = mat('rock', (.2, .19, .18), 0, 1)
for k in range(8):
    for lod, sub in ((0, 5), (1, 2)):
        random.seed(100+k); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        planes = []
        for _ in range(random.randint(7, 13)):
            n = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, .8))).normalized(); planes.append((n, random.uniform(.50, .88)))
        sc = Vector((random.uniform(.85, 1.25), random.uniform(.7, 1.05), random.uniform(.5, .85))); o = Vector((k*11.3, k*5.1, 2))
        for v in bm.verts:
            p = v.co.copy(); r = 1.0
            for n, d in planes:                       # soft-min against the cleavage planes
                c = p.dot(n)
                if c > .05: q = d/c; h = max(.055-abs(r-q), 0)/.055; r = min(r, q)-h*h*.055*.25
            r += noise.noise(p*1.6+o)*.10 + noise.noise(p*4.2+o)*.045 + (noise.noise(p*11+o)*.018 + (abs(noise.noise(p*23+o))-.2)*.014 if lod == 0 else 0)
            if lod == 0:                              # micrometeorite pits
                w = noise.voronoi(p*6+o)[0][0]; r -= max(0, .16-w)*.18
            v.co = Vector((p.x*sc.x, p.y*sc.y, p.z*sc.z))*r
        me = bpy.data.meshes.new(f'rock{k}_{lod}'); bm.to_mesh(me); bm.free(); me.materials.append(m)
        for f in me.polygons: f.use_smooth = True
        ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob)
        if lod == 0:
            bpy.context.view_layer.objects.active = ob; ob.select_set(True); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = .30; bpy.ops.object.modifier_apply(modifier='d'); ob.select_set(False)
export(os.path.join(ROOT, 'public', 'models', 'rocks.glb')); print('ROCK KB', os.path.getsize(os.path.join(ROOT, 'public', 'models', 'rocks.glb'))/1e3)
