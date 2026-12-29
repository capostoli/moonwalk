"""Download the public NASA / LROC / MIT source rasters (about 1.6 GB) into data/raw."""
import pathlib, subprocess, sys
RAW = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
L = "https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001"
URLS = [
    f"{L}/DATA/SDP/NAC_DTM/APOLLO15/NAC_DTM_APOLLO15.TIF",
    f"{L}/DATA/SDP/NAC_DTM/APOLLO15_2/NAC_DTM_APOLLO15_2.TIF",
    f"{L}/EXTRAS/BROWSE/NAC_DTM/APOLLO15/NAC_DTM_APOLLO15_M111571816_50CM.TIF",
    f"{L}/EXTRAS/BROWSE/NAC_DTM/APOLLO15_2/NAC_DTM_APOLLO15_2_M1121224102_120CM.TIF",
    "https://imbrium.mit.edu/DATA/SLDEM2015/TILES/JP2/SLDEM2015_512_00N_30N_000_045.JP2",
]
RAW.mkdir(parents=True, exist_ok=True)
procs = []
for u in URLS:
    out = RAW / u.rsplit("/", 1)[1]
    if out.exists():
        print("have", out.name); continue
    part = out.with_suffix(out.suffix + ".part")
    procs.append((out, part, subprocess.Popen(["curl", "-fsSL", "--retry", "5", "-C", "-", "-o", str(part), u])))
bad = 0
for out, part, p in procs:
    if p.wait() == 0: part.rename(out); print("ok", out.name)
    else: bad = 1; print("FAILED", out.name)
sys.exit(bad)
