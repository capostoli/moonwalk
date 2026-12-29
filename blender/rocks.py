"""Eight fractured basalt / breccia boulders, two levels of detail each. Run: blender -b -P blender/rocks.py"""
import sys, os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'blender'))
from common import *
reset(); m = mat('rock', (.2, .19, .18), 0, 1)
for k in range(8):
    for lod, sub in ((0, 6), (1, 3)):
        random.seed(100+k); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        planes = []
        for _ in range(random.randint(9, 16)):
            n = Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, .8))).normalized(); planes.append((n, random.uniform(.46, .84)))
        sc = Vector((random.uniform(.85, 1.25), random.uniform(.7, 1.05), random.uniform(.5, .85))); o = Vector((k*11.3, k*5.1, 2))
        for v in bm.verts:
            p = v.co.copy(); r = 1.0
            for n, d in planes:                       # soft-min against the cleavage planes
                c = p.dot(n)
                if c > .05: q = d/c; h = max(.018-abs(r-q), 0)/.018; r = min(r, q)-h*h*.018*.25
            r += noise.noise(p*1.6+o)*.07 + noise.noise(p*4.2+o)*.030
            if lod == 0:
                q = p+Vector((noise.noise(p*3+o), noise.noise(p*3+o*2), noise.noise(p*3+o*3)))*.12
                d1, pt = noise.voronoi(q*2.1+o); step = noise.cell(pt[0]*7.7)*.055                    # blocks spalled off along joints
                r += step*min(1, (d1[1]-d1[0])*9) - max(0, .05-(d1[1]-d1[0]))*.9
                r += noise.noise(p*11+o)*.014 + (.25-abs(noise.noise(p*19+o)))*.022 + noise.noise(p*38+o)*.006
            if lod == 0:                              # micrometeorite pits
                w = noise.voronoi(p*6+o)[0][0]; r -= max(0, .15-w)*.22
            v.co = Vector((p.x*sc.x, p.y*sc.y, p.z*sc.z))*r
        me = bpy.data.meshes.new(f'rock{k}_{lod}'); bm.to_mesh(me); bm.free(); me.materials.append(m)
        for f in me.polygons: f.use_smooth = True
        ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob)
        if lod == 0:
            bpy.context.view_layer.objects.active = ob; ob.select_set(True); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = .22; bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48)); ob.select_set(False)
export(os.path.join(ROOT, 'public', 'models', 'rocks.glb')); print('ROCK KB', os.path.getsize(os.path.join(ROOT, 'public', 'models', 'rocks.glb'))/1e3)
