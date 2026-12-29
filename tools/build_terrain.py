"""Merge the public rasters into the game's terrain pyramid.

Local frame: metres, origin at the Apollo 15 lunar module, +x east, +y north, heights relative to the LM.
Level 0: 2 m   x 4096^2 (8.2 km)   LROC NAC stereo DTMs
Level 1: 16 m  x 2048^2 (32.8 km)  NAC 5 m DTM + SLDEM2015
Level 2: 160 m x 1024^2 (164 km)   SLDEM2015 (LOLA + Kaguya)
"""
import numpy as np, rasterio, json, gzip, pathlib, math
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from rasterio.crs import CRS
from scipy import ndimage as ndi
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW, OUT = ROOT/'data/raw', ROOT/'public/terrain'; OUT.mkdir(parents=True, exist_ok=True)
RM = 1737400.0
LAT0, LON0 = 26.13239, 3.63330                     # LM Falcon (LROC 2016 coordinates)
LOCAL = CRS.from_proj4(f"+proj=eqc +lat_ts={LAT0} +lat_0={LAT0} +lon_0={LON0} +R={RM} +units=m +no_defs")
LEVELS = [dict(n=4096, res=2.0, cx=-1100.0, cy=-1900.0), dict(n=2048, res=16.0, cx=-1100.0, cy=-1900.0), dict(n=1024, res=160.0, cx=0.0, cy=0.0)]

def tf(l, res=None):
    h = l['n']*l['res']/2; r = res or l['res']; return from_origin(l['cx']-h, l['cy']+h, r, r)
def warp(name, l, n=None, res=None, how=Resampling.average, dtype='float32', nodata=None):
    n = n or l['n']; dst = np.full((n, n), np.nan, 'float32')
    with rasterio.open(RAW/name) as s:
        reproject(rasterio.band(s, 1), dst, src_nodata=nodata if nodata is not None else s.nodata, dst_nodata=np.nan,
                  dst_transform=tf(l, res), dst_crs=LOCAL, resampling=how, num_threads=8)
    return dst
def fill(a, sig=None):
    m = np.isnan(a)
    if not m.any(): return a
    i = ndi.distance_transform_edt(m, return_distances=False, return_indices=True); return a[tuple(i)]
def destripe(z, tall, grow, thr=2.0):
    """SLDEM keeps laser-altimeter ground tracks as rough, dead straight north-south lines. Find columns that stay rough and bridge them from clean ground on both sides."""
    c = np.abs(z[:, 2:]-2*z[:, 1:-1]+z[:, :-2]); c = np.pad(c, ((0, 0), (1, 1)), mode='edge')
    a = ndi.uniform_filter1d(np.minimum(c, 3), tall, axis=0); bg = ndi.median_filter(a[::4], (3, 41)).repeat(4, 0)[:len(a)]
    m = ndi.binary_dilation(a > thr*bg+.10, np.ones((tall//2, grow)))
    x = np.arange(z.shape[1]); s = ndi.median_filter(z, (1, 3)); out = z.copy()
    for j in range(len(z)):
        b = m[j]
        if b.any() and not b.all(): out[j, b] = np.interp(x[b], x[~b], s[j, ~b])
    w = ndi.gaussian_filter(m.astype('f4'), (4, 1.5)); sm = ndi.gaussian_filter(out, (2.5, 1)); return np.where(m, sm*w+out*(1-w), out).astype('f4')
def heal(z, knots, half=40, reach=60):
    """Close the thin crease where two stereo strips were joined: trace it, measure the step across it, spread that step out and bridge the gap."""
    n = len(z); rows = np.arange(n); guide = np.interp(rows, *zip(*knots)).round().astype(int); cols = guide[:, None]+np.arange(-half, half+1); R = rows[:, None]
    c = np.abs(z[R, cols+1]-2*z[R, cols]+z[R, cols-1]); c = ndi.uniform_filter1d(np.minimum(c, .5), 25, axis=0); c = c/(np.median(c, 1, keepdims=True)+.01)
    cost = -c.astype('f8'); back = np.zeros(cost.shape, int); acc = cost[0].copy()
    for r in range(1, n):
        sh = guide[r]-guide[r-1]; prev = np.stack([np.roll(acc, -sh+k)+(.6 if k else 0) for k in (-1, 0, 1)]); b = prev.argmin(0); acc = prev.min(0)+cost[r]; back[r] = b
    p = np.zeros(n, int); p[-1] = acc.argmin()
    for r in range(n-1, 0, -1): p[r-1] = np.clip(p[r]+(guide[r]-guide[r-1])-(back[r, p[r]]-1), 0, 2*half)
    x = np.round(ndi.gaussian_filter1d((p+guide-half).astype('f8'), 6)).astype(int); g = 5
    L, Q = z[rows, x-g], z[rows, x+g]; sl = ((z[rows, x+g+12]-Q)+(L-z[rows, x-g-12]))/24; st = ndi.gaussian_filter1d(ndi.median_filter(Q-L-sl*2*g, 61), 20)
    d = np.arange(n)[None]-x[:, None]; out = z-np.where(np.abs(d) < reach*3, np.sign(d)*st[:, None]/2*np.exp(-(d/reach)**2), 0).astype('f4')
    A, B = out[rows, x-g], out[rows, x+g]; k = np.abs(d) <= g; t = (d+g)/(2*g); br = A[:, None]*(1-t)+B[:, None]*t
    print('   seam', x[::512], 'step m', np.round(st[::512], 2)); return np.where(k, br, out).astype('f4')
SEAMS = [[(0,1993),(1280,1986),(2300,1944),(2816,1964),(4095,2030)],[(0,2535),(1792,2504),(2300,2492),(2816,2484),(3400,2430),(4095,2340)]]
def feather(base, top, px, min_valid=.0):
    """Blend `top` over `base`, matching the smooth vertical offset between them."""
    m = ~np.isnan(top); m = ndi.binary_erosion(m, iterations=3)
    d = np.where(m, top-base, 0).astype('f4'); s = px
    w = ndi.gaussian_filter(m.astype('f4'), s); off = ndi.gaussian_filter(d, s)/np.maximum(w, 1e-3)
    med = np.median(d[m]); print('   offset median', med, 'std', d[m].std())
    a = np.clip(ndi.distance_transform_edt(m)/px, 0, 1).astype('f4'); a = a*a*(3-2*a)
    return base + np.where(m, a*(np.nan_to_num(top)-base-med), 0) , a

def write_h(name, z, q):
    """Quantise, 2-D delta predict, split bytes, gzip."""
    i = np.round(z/q).astype(np.int64); p = np.zeros_like(i)
    p[1:, 1:] = i[1:, :-1]+i[:-1, 1:]-i[:-1, :-1]; p[0, 1:] = i[0, :-1]; p[1:, 0] = i[:-1, 0]
    d = i-p; zz = np.where(d >= 0, 2*d, -2*d-1); assert zz.max() < 2**24, zz.max()
    planes = [((zz >> s) & 255).astype('u1').tobytes() for s in (0, 8, 16)]
    b = gzip.compress(b''.join(planes), 9); (OUT/name).write_bytes(b); print(name, len(b)/1e6, 'MB', z.min(), z.max())

def relief(l, z):
    gy, gx = np.gradient(z, l['res']); return -gx, gy   # d/deast sign -> normal east, north
def delight(img, nx, ny, valid):
    """Fit brightness as a smooth function of slope and divide it out, leaving albedo."""
    inv = 1/np.sqrt(1+nx**2+ny**2); a, b = nx*inv, ny*inv
    idx = np.flatnonzero(valid.ravel()); idx = idx[np.random.default_rng(1).integers(0, len(idx), 400000)]
    F = lambda a, b: np.stack([np.ones_like(a), a, b, a*a, a*b, b*b, a**3, a*a*b, a*b*b, b**3], -1)
    A = F(a.ravel()[idx], b.ravel()[idx]); y = img.ravel()[idx]; c = np.linalg.lstsq(A, y, rcond=None)[0]
    pred = np.zeros_like(img)
    for k in range(0, img.shape[0], 512): pred[k:k+512] = F(a[k:k+512], b[k:k+512])@c
    print('   delight coef', np.round(c[:3], 2), 'r2', 1-((y-A@c)**2).mean()/y.var())
    return img/np.maximum(pred, c[0]*.30)

def detail(n, size, rmin, rmax, dens, seed, rough, clods=0):
    rng = np.random.default_rng(seed); z = np.zeros((n, n), 'f8'); res = size/n
    f = np.fft.fftfreq(n, 1/n); kr = np.hypot(*np.meshgrid(f, f)); kr[0, 0] = 1
    ph = np.fft.fft2(rng.normal(size=(n, n))); fb = np.real(np.fft.ifft2(ph/kr**1.75*(kr > 3))); z += fb/fb.std()*rough
    N = int(dens*size*size*(1/rmin**2-1/rmax**2)); u = rng.random(N); R = (1/rmin**2-u*(1/rmin**2-1/rmax**2))**-.5
    for r in np.sort(R)[::-1]:
        cx, cy = rng.random(2)*n; age = rng.random()**.26; ext = r*2.3; w = int(ext/res)+2
        ix, iy = np.arange(int(cx)-w, int(cx)+w+1), np.arange(int(cy)-w, int(cy)+w+1)
        X, Y = np.meshgrid((ix-cx)*res, (iy-cy)*res); an = np.arctan2(Y, X); d = np.hypot(X, Y)/r
        irr = rng.uniform(.02, .11)  # no two outlines alike: lopsided, scalloped, some nearly filled in
        d = d*(1+sum(irr/m**.6*rng.normal()*np.sin(an*m+rng.random()*6.283) for m in (1, 2, 3, 5, 7)))
        d = np.hypot(d, 0)*(1+rng.uniform(-.12, .12)*np.cos(an-rng.random()*6.283)); lum = 1+.45*rng.random()*np.sin(an*2+rng.random()*6.283)+.3*rng.random()*np.sin(an*5+rng.random()*6.283)
        dep = r*(.36*(1-age)+.075)*rng.uniform(.45, 1.15); rim = dep*.24*lum
        bowl = np.where(d < 1, -dep*(1-d**2)**(1+.6*age)+rim*d**4, rim*np.exp(-(d-1)/(.35+.35*age))); bowl *= np.clip((2.3-d)/.6, 0, 1)
        g = np.ix_(iy % n, ix % n); old = z[g]; k = np.clip(1.15-d, 0, 1)*.6*(1-age); z[g] = old*(1-k)+bowl
        # clods: loose crumbs of soil in clusters, the lumpy look of undisturbed regolith close up
    if clods:
        C = int(clods*size*size); cl = rng.random((max(C//30, 1), 2))*n; who = rng.integers(0, len(cl), C); sp = rng.exponential(1.1/res, C)*(1+3*(rng.random(C) < .4)); th = rng.random(C)*6.283
        for i in range(C):
            cx, cy = (cl[who[i]]+sp[i]*np.array([np.cos(th[i]), np.sin(th[i])])) % n; r = .016*(1-rng.random()*.93)**-.45; w = int(r*1.4/res)+2
            ix, iy = np.arange(int(cx)-w, int(cx)+w+1), np.arange(int(cy)-w, int(cy)+w+1); X, Y = np.meshgrid((ix-cx)*res, (iy-cy)*res); a = rng.random()*3.14; e = rng.uniform(.6, 1)
            d2 = ((X*np.cos(a)+Y*np.sin(a))/r)**2+((Y*np.cos(a)-X*np.sin(a))/(r*e))**2; z[np.ix_(iy % n, ix % n)] += r*.36*np.clip(1-d2, 0, 1)**.8
    return z-np.mean(z)
def details():
    dA = ndi.gaussian_filter(detail(1024, 96.0, .50, 6.5, .017, 4, .06), .9, mode='wrap')
    dB = ndi.gaussian_filter(detail(1024, 17.0, .04, .5, .060, 9, .015, 32), .7, mode='wrap')
    write_h('detailA.bin', dA, .0005); write_h('detailB.bin', dB, .0001); return dA, dB
if '--detail' in __import__('sys').argv: details(); raise SystemExit
print('SLDEM'); L0, L1, L2 = LEVELS
with rasterio.open(RAW/'SLDEM2015_512_00N_30N_000_045.JP2') as s:
    r, c = s.index(LON0, LAT0); print('sldem LM raw', s.read(1, window=((r, r+1), (c, c+1))))
SC = .5
g2 = fill(warp('SLDEM2015_512_00N_30N_000_045.JP2', L2, nodata=-32768))*SC
g1 = fill(warp('SLDEM2015_512_00N_30N_000_045.JP2', L1, how=Resampling.cubic, nodata=-32768))*SC
g0 = fill(warp('SLDEM2015_512_00N_30N_000_045.JP2', L0, how=Resampling.cubic_spline, nodata=-32768))*SC
g2 = destripe(g2, 9, 3); g1 = destripe(g1, 41, 5)
print('NAC 5 m'); n1 = warp('NAC_DTM_APOLLO15_2.TIF', L1); n1 = np.where(np.isnan(n1), np.nan, ndi.gaussian_filter(ndi.median_filter(fill(n1), (1, 5)), .6)); n0b = warp('NAC_DTM_APOLLO15_2.TIF', L0, how=Resampling.cubic_spline)
print('   heights', np.nanmedian(n1), np.median(g1)); h1, _ = feather(g1, n1, 60)
print('NAC 2 m'); n0a = warp('NAC_DTM_APOLLO15.TIF', L0, how=Resampling.bilinear)
# stereo-matching noise: median then a touch of gaussian, weaker on real relief
f = fill(n0a); fm = ndi.median_filter(f, 3); fs = ndi.gaussian_filter(fm, 1.25)
rough = ndi.gaussian_filter(np.abs(fm-ndi.gaussian_filter(fm, 4)), 3); w = np.clip((rough-.12)/.35, 0, 1)
n0a = np.where(np.isnan(n0a), np.nan, fs*(1-w)+fm*w)
b0, _ = feather(g0, n0b, 200); h0, a0 = feather(b0, n0a, 160)
for k in SEAMS: h0 = heal(h0, k)
ds = h0.reshape(512, 8, 512, 8).mean((1, 3)); k = (2048-512)//2; print('L0-L1 seam', np.median(ds-h1[k:k+512, k:k+512]))
corr = ndi.gaussian_filter(np.pad(ds-h1[k:k+512, k:k+512], k, mode='edge'), 6); h1 = h1+0
sub = h1[k:k+512, k:k+512]; e = np.minimum.outer(np.minimum(np.arange(512), np.arange(512)[::-1]), np.full(512, 999)); e = np.minimum(e, e.T); t = np.clip(e/24, 0, 1)
h1[k:k+512, k:k+512] = sub*(1-t)+ds*t
# level 0 must meet level 1 at its border
up = ndi.zoom(h1[k-2:k+514, k-2:k+514], 8, order=1, grid_mode=True, mode='nearest')[16:-16, 16:-16]
e0 = np.minimum(np.arange(4096), np.arange(4096)[::-1]); e0 = np.minimum.outer(e0, e0); t0 = np.clip((e0-4)/160, 0, 1).astype('f4'); t0 = t0*t0*(3-2*t0)
h0 = up*(1-t0)+h0*t0
def at(h, l, x, y): return h[int((l['cy']+l['n']*l['res']/2-y)/l['res']), int((x-l['cx']+l['n']*l['res']/2)/l['res'])]
z0 = at(h0, L0, 0, 0); print('LM elevation', z0)
off2 = np.median(h1[::10, ::10][:204, :204]-0) ; h0, h1, g2 = h0-z0, h1-z0, g2-z0-(np.median(g1)-np.median(h1+z0)-0)*0
k2 = [int((L1['cx']-L1['n']*8+81920)/160), int((81920-(L1['cy']+L1['n']*8))/160)]; print('seam L1-L2', np.median(h1.reshape(-1)) , np.median(g2[k2[1]:k2[1]+204, k2[0]:k2[0]+204]))

print('albedo'); A0 = dict(L0, n=8192, res=1.0)
hi = warp('NAC_DTM_APOLLO15_M111571816_50CM.TIF', A0, nodata=0); mid = warp('NAC_DTM_APOLLO15_2_M1121224102_120CM.TIF', A0, how=Resampling.bilinear, nodata=0)
nx, ny = relief(L0, ndi.gaussian_filter(h0, .7)); nx, ny = (np.repeat(np.repeat(q, 2, 0), 2, 1) for q in (nx, ny))
vh, vm = ~np.isnan(hi), ~np.isnan(mid); hi = delight(np.nan_to_num(hi), nx, ny, vh); mid = delight(np.nan_to_num(mid), nx, ny, vm)
hi /= np.median(hi[vh]); mid /= np.median(mid[vm])
# regional tone comes from the wider frame, local texture from the sharper one, both with matched contrast
hi, mid = np.clip(np.where(vh, hi, 1), .2, 3), np.clip(np.where(vm, mid, 1), .2, 3)
def split(q, v):
    w = ndi.gaussian_filter(v.astype('f4'), 40)+1e-3; lo = ndi.gaussian_filter(q*v, 40)/w; r = np.log(q/np.maximum(lo, .1)); return lo, np.where(v, r/np.std(r[v][::50]), 0)
lm, rm = split(mid, vm); _, rh = split(hi, vh)
a = np.clip(ndi.distance_transform_edt(vh)/150, 0, 1); r = rm*(1-a)+rh*a
tone = 1+.45*np.tanh((ndi.gaussian_filter(lm, 25)-np.median(lm))/.8)
alb = tone*np.exp(.10*2.2*np.tanh(r/2.2)); print('   tone', np.percentile(tone, [1, 50, 99]))
Image.fromarray((np.clip(alb/2, 0, 1)**(1/2.2)*255+.5).astype('u1')).save(OUT/'albedo0.webp', quality=86, method=6)
m1 = warp('NAC_DTM_APOLLO15_2_M1121224102_120CM.TIF', L1, nodata=0); nx, ny = relief(L1, h1); v = ~np.isnan(m1)
q = delight(np.nan_to_num(m1), nx, ny, v); q /= np.median(q[v]); sl = np.hypot(nx, ny)
hl = 1+.30*np.clip((ndi.gaussian_filter(h1, 8)-150)/900, 0, 1)      # Apennine highlands are brighter than the mare
a = np.clip(ndi.distance_transform_edt(v)/50, 0, 1); q = np.clip(1+.5*(np.where(v, q, 1)-1), .6, 1.5)*a+hl*(1-a)
s0 = alb.reshape(512, 16, 512, 16).mean((1, 3)); q[k:k+512, k:k+512] = q[k:k+512, k:k+512]*(1-t)+s0*t
Image.fromarray((np.clip(q/2, 0, 1)**(1/2.2)*255+.5).astype('u1')).save(OUT/'albedo1.webp', quality=90, method=6)

dA, dB = details()
write_h('height0.bin', h0, .01); write_h('height1.bin', h1, .05); write_h('height2.bin', g2, .5)
(OUT/'terrain.json').write_text(json.dumps(dict(lat0=LAT0, lon0=LON0, radius=RM, lmElevation=float(z0), levels=LEVELS, quant=[.01, .05, .5], detail=[dict(n=1024, size=96.0, q=.0005), dict(n=1024, size=17.0, q=.0001)]), indent=1))
# debug sheets
def hs(z, res, az=100, el=20):
    gy, gx = np.gradient(z, res); L = [math.sin(math.radians(az))*math.cos(math.radians(el)), math.cos(math.radians(az))*math.cos(math.radians(el)), math.sin(math.radians(el))]
    return np.clip((-gx*L[0]+gy*L[1]+L[2])/np.sqrt(1+gx**2+gy**2), 0, 1)
S = lambda a: Image.fromarray((np.clip(a, 0, 1)*255).astype('u1'))
sh = Image.new('L', (3000, 2000)); 
for i, im in enumerate([S(hs(h0, 2)[::4, ::4]), S(alb[::8, ::8]/2), S(hs(h1, 16)[::2, ::2]), S(hs(g2, 160)), S(hs(dA, 96/1024)), S(hs(dB, 17/1024))]): sh.paste(im.resize((1000, 1000)), ((i % 3)*1000, i//3*1000))
sh.save(ROOT/'shots/terrain.png'); print('LM local neighbourhood', h0[2048-950-5:2048-950+5, 2048+550-5:2048+550+5].std())
