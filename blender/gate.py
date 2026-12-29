"""Course marker: aluminium pole with an orange pennant on a wire, as there is no wind. Run: blender -b -P blender/gate.py"""
import sys, os; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'blender'))
from common import *
reset(); alu = mat('aluminium', (.62, .63, .64), .95, .38); org = mat('pennant', (.75, .19, .02), 0, .7, double=True); wh = mat('white_paint', (.58, .58, .56), 0, .45)
p = Part('gate'); p.cyl((0, 0, -.2), (0, 0, 2.6), .016, alu, n=12)
for i in range(4): p.cyl((0, 0, .5+i*.5), (0, 0, .75+i*.5), .0175, org if i % 2 else wh, n=12)
p.tube([(0, 0, 2.58), (.95, 0, 2.52)], .005, alu, n=6)
b = bmesh.new(); N = 24; R = []
for i in range(N+1):
    u = i/N; x = .012+.92*u; h = .56*(1-u)+.02
    R.append([b.verts.new((x, .028*math.sin(u*13+j*1.1)*(.3+u*.7), 2.575-.06*u-h*j/5)) for j in range(6)])
for i in range(N):
    for j in range(5): b.faces.new((R[i][j], R[i+1][j], R[i+1][j+1], R[i][j+1]))
p.absorb(b, org); p.finish(); export(os.path.join(ROOT, 'public', 'models', 'gate.glb'))
