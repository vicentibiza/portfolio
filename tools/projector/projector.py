"""A 16 mm film projector, built in layers and path traced with Cycles.

Usage: python projector.py MODE [OUTDIR]
  preview  one quick picture with every light on
  stages   the build, one picture per layer
  final    the passes the home page needs: room light, screen light, lamp light, and the reels turning
"""
import bpy, bmesh, math, sys, json, os
from mathutils import Vector, Matrix

MODE = sys.argv[1] if len(sys.argv) > 1 else 'preview'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/user/cine/out'
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- 1. The room, measured
# Metres. X to the right, Y away from the viewer, Z up. The viewer stands 9 m from the screen wall; the projector is on a stand in the aisle.
W_PX, H_PX, F_PX = 1440, 900, 1236           # the page at its reference size and the lens that matches it
EYE = Vector((0, 0, 2.30))                 # standing at the back, on the raised row
WALL_Y, LEFT_X, RIGHT_X, CEIL_Z = 9.0, -2.88, 5.4, 4.86
SCREEN = dict(x0=-2.453, x1=5.098, z0=0.276, z1=4.52)     # a 7.55 x 4.25 m screen
LENS_TIP = Vector((-1.37, 3.3, 2.70))       # where the light leaves the projector
AIM = Vector(((SCREEN['x0'] + SCREEN['x1']) / 2, WALL_Y, (SCREEN['z0'] + SCREEN['z1']) / 2))

scene = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
col = scene.collection
ROOT = bpy.data.objects.new('projector', None); col.objects.link(ROOT)
REELS = []
LENS_LOCAL = Vector((0.236, 0, 0.150))

# ---------------------------------------------------------------- materials
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs[0]); return m, nt, b

def N(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n

WEAR = 1.0   # 0 = factory new
DUST = 1.0
CLAY = False
EMIT = {}    # name -> emission node, switched per light pass

def rounded(nt, radius=0.0012):
    bv = N(nt, 'ShaderNodeBevel', samples=6); bv.inputs['Radius'].default_value = radius; return bv

def edge_mask(nt, bv, lo=0.02, hi=0.25):
    """Where the rounded normal leaves the true one there is an edge: paint wears there first."""
    geo = N(nt, 'ShaderNodeNewGeometry'); dot = N(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    nt.links.new(bv.outputs[0], dot.inputs[0]); nt.links.new(geo.outputs['True Normal'], dot.inputs[1])
    inv = N(nt, 'ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; nt.links.new(dot.outputs['Value'], inv.inputs[1])
    ramp = N(nt, 'ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = lo; ramp.inputs['From Max'].default_value = hi
    nt.links.new(inv.outputs[0], ramp.inputs['Value']); return ramp

def dust_layer(nt, bsdf_out, amount=0.5):
    """Dust settles on what faces up."""
    geo = N(nt, 'ShaderNodeNewGeometry'); sep = N(nt, 'ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], sep.inputs[0])
    up = N(nt, 'ShaderNodeMapRange'); up.inputs['From Min'].default_value = 0.35; up.inputs['From Max'].default_value = 0.95; nt.links.new(sep.outputs['Z'], up.inputs['Value'])
    nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 22; nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = 0.7
    mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.35; mr.inputs['From Max'].default_value = 0.75; nt.links.new(nz.outputs['Fac'], mr.inputs['Value'])
    mul = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(up.outputs[0], mul.inputs[0]); nt.links.new(mr.outputs[0], mul.inputs[1])
    amt = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(mul.outputs[0], amt.inputs[0]); amt.inputs[1].default_value = amount * DUST
    d = N(nt, 'ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (0.42, 0.39, 0.35, 1); d.inputs['Roughness'].default_value = 1
    mix = N(nt, 'ShaderNodeMixShader'); nt.links.new(amt.outputs[0], mix.inputs[0]); nt.links.new(bsdf_out, mix.inputs[1]); nt.links.new(d.outputs[0], mix.inputs[2])
    return mix.outputs[0]

def finish(m, nt, b, dust=0.5):
    out = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    if DUST > 0 and dust > 0 and not CLAY: nt.links.new(dust_layer(nt, b.outputs[0], dust), out.inputs[0])
    return m

def mat_clay():
    m, nt, b = nodes('clay'); b.inputs['Base Color'].default_value = (0.5, 0.48, 0.45, 1); b.inputs['Roughness'].default_value = 0.7
    bv = rounded(nt, 0.001); nt.links.new(bv.outputs[0], b.inputs['Normal']); return m

def mat_paint(name, color, rough=0.5, hammer=1.0, wear=1.0):
    """Hammered enamel over aluminium; it chips on the edges and scuffs in patches."""
    m, nt, b = nodes(name); bv = rounded(nt, 0.0016)
    # the hammered texture
    vor = N(nt, 'ShaderNodeTexVoronoi', feature='F1'); vor.inputs['Scale'].default_value = 380
    nz = N(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 3
    add = N(nt, 'ShaderNodeMath', operation='ADD'); nt.links.new(vor.outputs['Distance'], add.inputs[0]); nt.links.new(nz.outputs['Fac'], add.inputs[1])
    bump = N(nt, 'ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.22 * hammer; bump.inputs['Distance'].default_value = 0.0006
    nt.links.new(add.outputs[0], bump.inputs['Height']); nt.links.new(bv.outputs[0], bump.inputs['Normal']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    # wear: edges, broken up by noise, plus a few scuffs
    em = edge_mask(nt, bv); wn = N(nt, 'ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 60; wn.inputs['Detail'].default_value = 8; wn.inputs['Roughness'].default_value = 0.75
    wr = N(nt, 'ShaderNodeMapRange'); wr.inputs['From Min'].default_value = 0.42; wr.inputs['From Max'].default_value = 0.62; nt.links.new(wn.outputs['Fac'], wr.inputs['Value'])
    chip = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(em.outputs[0], chip.inputs[0]); nt.links.new(wr.outputs[0], chip.inputs[1])
    sn = N(nt, 'ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 9; sn.inputs['Detail'].default_value = 10; sn.inputs['Roughness'].default_value = 0.8
    sr = N(nt, 'ShaderNodeMapRange'); sr.inputs['From Min'].default_value = 0.68; sr.inputs['From Max'].default_value = 0.74; nt.links.new(sn.outputs['Fac'], sr.inputs['Value'])
    scuff = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); nt.links.new(sr.outputs[0], scuff.inputs[0]); scuff.inputs[1].default_value = 0.35
    mx = N(nt, 'ShaderNodeMath', operation='MAXIMUM'); nt.links.new(chip.outputs[0], mx.inputs[0]); nt.links.new(scuff.outputs[0], mx.inputs[1])
    amt = N(nt, 'ShaderNodeMath', operation='MULTIPLY', use_clamp=True); nt.links.new(mx.outputs[0], amt.inputs[0]); amt.inputs[1].default_value = WEAR * wear
    colmix = N(nt, 'ShaderNodeMix', data_type='RGBA'); colmix.inputs['A'].default_value = (*color, 1); colmix.inputs['B'].default_value = (0.62, 0.6, 0.57, 1)
    nt.links.new(amt.outputs[0], colmix.inputs['Factor']); nt.links.new(colmix.outputs['Result'], b.inputs['Base Color']); nt.links.new(amt.outputs[0], b.inputs['Metallic'])
    # grease and handling change the gloss
    gn = N(nt, 'ShaderNodeTexNoise'); gn.inputs['Scale'].default_value = 14; gn.inputs['Detail'].default_value = 5
    gr = N(nt, 'ShaderNodeMapRange'); gr.inputs['To Min'].default_value = rough - 0.12 * WEAR; gr.inputs['To Max'].default_value = rough + 0.15 * WEAR; nt.links.new(gn.outputs['Fac'], gr.inputs['Value'])
    nt.links.new(gr.outputs[0], b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = 0.15
    return finish(m, nt, b, 0.55)

def mat_metal(name, color, rough=0.25, brushed=0.0, dust=0.35):
    m, nt, b = nodes(name); bv = rounded(nt, 0.0008); b.inputs['Metallic'].default_value = 1; b.inputs['Base Color'].default_value = (*color, 1)
    n = N(nt, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 30; n.inputs['Detail'].default_value = 8
    r = N(nt, 'ShaderNodeMapRange'); r.inputs['To Min'].default_value = max(0.03, rough - 0.1 * WEAR); r.inputs['To Max'].default_value = rough + 0.22 * WEAR
    nt.links.new(n.outputs['Fac'], r.inputs['Value']); nt.links.new(r.outputs[0], b.inputs['Roughness'])
    if brushed:
        # fine concentric / drawn scratches
        w = N(nt, 'ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 260; mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 40, 1)
        tc = N(nt, 'ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], w.inputs['Vector'])
        bump = N(nt, 'ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.08 * brushed; bump.inputs['Distance'].default_value = 0.0002
        nt.links.new(w.outputs['Fac'], bump.inputs['Height']); nt.links.new(bv.outputs[0], bump.inputs['Normal']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    else: nt.links.new(bv.outputs[0], b.inputs['Normal'])
    return finish(m, nt, b, dust)

def mat_plain(name, color, rough=0.5, dust=0.4, coat=0.0, bevel=0.001):
    m, nt, b = nodes(name); bv = rounded(nt, bevel); nt.links.new(bv.outputs[0], b.inputs['Normal'])
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat
    return finish(m, nt, b, dust)

def mat_film():
    """Acetate film wound on the reel: dark, glossy, with the fine ridges of the winding."""
    m, nt, b = nodes('film'); b.inputs['Base Color'].default_value = (0.035, 0.022, 0.014, 1); b.inputs['Roughness'].default_value = 0.22
    w = N(nt, 'ShaderNodeTexWave', wave_type='RINGS', rings_direction='Y'); w.inputs['Scale'].default_value = 520; w.inputs['Distortion'].default_value = 0.4
    tc = N(nt, 'ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], w.inputs['Vector'])
    bump = N(nt, 'ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.0003; nt.links.new(w.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = 0.4; return m

def mat_strip():
    m, nt, b = nodes('strip'); b.inputs['Base Color'].default_value = (0.09, 0.05, 0.03, 1); b.inputs['Roughness'].default_value = 0.15; b.inputs['Transmission Weight'].default_value = 0.35; b.inputs['Coat Weight'].default_value = 0.5; return m

def mat_glass():
    m, nt, b = nodes('glass'); b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = 0.02; b.inputs['IOR'].default_value = 1.6
    b.inputs['Base Color'].default_value = (0.9, 0.93, 1, 1); b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat IOR'].default_value = 1.9; b.inputs['Coat Tint'].default_value = (0.55, 0.45, 1, 1); return m

def mat_emit(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*color, 1); e.inputs['Strength'].default_value = 0
    nt.links.new(e.outputs[0], out.inputs[0]); EMIT[name] = e; return m

def mat_wood():
    m, nt, b = nodes('wood'); bv = rounded(nt, 0.002)
    tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 14, 14); nt.links.new(tc.outputs['Object'], mp.inputs[0])
    n = N(nt, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 6; n.inputs['Detail'].default_value = 10; n.inputs['Distortion'].default_value = 1.6; nt.links.new(mp.outputs[0], n.inputs['Vector'])
    cr = N(nt, 'ShaderNodeMix', data_type='RGBA'); cr.inputs['A'].default_value = (0.02, 0.011, 0.006, 1); cr.inputs['B'].default_value = (0.055, 0.03, 0.015, 1); nt.links.new(n.outputs['Fac'], cr.inputs['Factor'])
    nt.links.new(cr.outputs['Result'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.38; b.inputs['Coat Weight'].default_value = 0.25
    bump = N(nt, 'ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.12; bump.inputs['Distance'].default_value = 0.0004; nt.links.new(n.outputs['Fac'], bump.inputs['Height']); nt.links.new(bv.outputs[0], bump.inputs['Normal']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return finish(m, nt, b, 0.7)

M = {}
def make_materials(stage):
    global CLAY, WEAR, DUST
    CLAY = stage < 5; WEAR = 1.0 if stage >= 6 else 0.0; DUST = 1.0 if stage >= 6 else 0.0
    M.clear(); EMIT.clear()
    if CLAY:
        c = mat_clay()
        for k in ('body', 'body2', 'chrome', 'alu', 'black', 'rubber', 'brass', 'film', 'strip', 'glass', 'wood', 'leather', 'cable'): M[k] = c
    else:
        M['body'] = mat_paint('body', (0.060, 0.072, 0.066))                    # grey-green hammered enamel
        M['body2'] = mat_paint('body2', (0.022, 0.022, 0.021), rough=0.62, hammer=1.6, wear=0.8)  # black crinkle
        M['chrome'] = mat_metal('chrome', (0.62, 0.62, 0.6), rough=0.16, brushed=0.6, dust=0.25)
        M['alu'] = mat_metal('alu', (0.5, 0.5, 0.49), rough=0.42, brushed=1.0, dust=0.3)
        M['black'] = mat_plain('bakelite', (0.012, 0.011, 0.01), rough=0.28, coat=0.3)
        M['rubber'] = mat_plain('rubber', (0.01, 0.01, 0.01), rough=0.85, dust=0.6)
        M['brass'] = mat_metal('brass', (0.78, 0.6, 0.3), rough=0.3, brushed=0.4)
        M['film'] = mat_film(); M['strip'] = mat_strip(); M['glass'] = mat_glass(); M['wood'] = mat_wood()
        M['leather'] = mat_plain('leather', (0.05, 0.028, 0.016), rough=0.6, dust=0.5)
        M['cable'] = mat_plain('cable', (0.015, 0.014, 0.013), rough=0.5, dust=0.5)
    M['glow'] = mat_emit('glow', (1.0, 0.62, 0.3)); M['lensglow'] = mat_emit('lensglow', (1.0, 0.95, 0.88))

# ---------------------------------------------------------------- mesh helpers
def obj(name, bm, mat, parent=None, smooth=False, split=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); col.objects.link(o); o.parent = parent or ROOT
    if mat: me.materials.append(M[mat] if isinstance(mat, str) else mat)
    if split:
        md = o.modifiers.new('split', 'EDGE_SPLIT'); md.split_angle = math.radians(split)
    return o

def box(name, lo, hi, mat, rot=None, parent=None):
    lo, hi = Vector(lo), Vector(hi); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=hi - lo, verts=bm.verts)
    o = obj(name, bm, mat, parent); o.location = (lo + hi) / 2
    if rot: o.rotation_euler = rot
    return o

AX = {'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(-math.pi / 2, 4, 'X'), 'Z': Matrix.Identity(4)}
def lathe(name, c, axis, profile, mat, seg=64, parent=None):
    """Turn a closed outline (radius, height) around an axis, as on a lathe."""
    bm = bmesh.new(); rings = []
    for r, h in profile:
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), h)) for i in range(seg)])
    n = len(rings)
    for k in range(n):
        a, b = rings[k], rings[(k + 1) % n]
        if profile[k][0] == 0 and profile[(k + 1) % n][0] == 0: continue
        for i in range(seg):
            j = (i + 1) % seg
            try: bm.faces.new((a[i], a[j], b[j], b[i]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj(name, bm, mat, parent, smooth=True, split=35); o.matrix_local = Matrix.Translation(Vector(c)) @ AX[axis]; return o

def cyl(name, c, axis, r, h, mat, seg=48, parent=None):
    return lathe(name, c, axis, [(0, -h / 2), (r, -h / 2), (r, h / 2), (0, h / 2)], mat, seg, parent)

def ring(name, c, axis, r_out, r_in, h, mat, seg=72, parent=None):
    return lathe(name, c, axis, [(r_in, -h / 2), (r_out, -h / 2), (r_out, h / 2), (r_in, h / 2)], mat, seg, parent)

def smooth_path(pts, n=14):
    """Catmull-Rom through the points."""
    P = [Vector(p) for p in pts]; P = [P[0]] + P + [P[-1]]; out = []
    for i in range(1, len(P) - 2):
        for k in range(n):
            t = k / n; p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2]); return out

def ribbon(name, pts_xz, y0, width, mat, parent=None):
    """A strip of film: a path in the plane of the mechanism, 16 mm wide."""
    path = smooth_path([(x, 0, z) for x, z in pts_xz]); bm = bmesh.new(); prev = None
    for p in path:
        a = bm.verts.new((p.x, y0, p.z)); b = bm.verts.new((p.x, y0 - width, p.z))
        if prev: bm.faces.new((prev[0], a, b, prev[1]))
        prev = (a, b)
    return obj(name, bm, mat, parent, smooth=True)

def wire(name, pts, radius, mat, closed=False, parent=None):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 4
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    sp.use_cyclic_u = closed; sp.resolution_u = 16
    o = bpy.data.objects.new(name, cu); col.objects.link(o); o.parent = parent or ROOT; cu.materials.append(M[mat]); return o

def screw(c, axis, r=0.0042, mat='chrome'):
    """A slotted pan-head screw."""
    d = {'X': Vector((1, 0, 0)), 'Y': Vector((0, 1, 0)), 'Z': Vector((0, 0, 1))}[axis[-1]] * (-1 if axis[0] == '-' else 1)
    a = axis[-1]; c = Vector(c)
    lathe('screw', c + d * 0.0008, a, [(0, -0.0012), (r, -0.0012), (r * 0.95, 0.0004), (r * 0.6, 0.0012), (0, 0.0013)], mat, 20)
    # the slot
    s = {'X': (0.0009, r * 1.7, 0.0011), 'Y': (r * 1.7, 0.0009, 0.0011), 'Z': (r * 1.7, 0.0011, 0.0009)}[a]
    box('slot', c + d * 0.0019 - Vector(s) / 2, c + d * 0.0019 + Vector(s) / 2, 'black')

# ---------------------------------------------------------------- the projector
def reel(name, c, r, film_r, phase):
    """A spoked aluminium reel with film on it. It turns about Y."""
    hub = bpy.data.objects.new(name, None); col.objects.link(hub); hub.parent = ROOT; hub.location = c; hub.rotation_euler = (0, phase, 0)
    for side in (-1, 1):
        y = side * 0.0095
        ring('rim', (0, y, 0), 'Y', r, r - 0.016, 0.0022, 'alu', parent=hub)
        ring('inner', (0, y, 0), 'Y', r * 0.42, r * 0.16, 0.0022, 'alu', parent=hub)
        for k in range(3):
            a = k * 2 * math.pi / 3; ln = r * 0.92 - r * 0.36; mid = r * 0.36 + ln / 2
            s = box('spoke', (-0.013, y - 0.0011, -ln / 2 - 0.004), (0.013, y + 0.0011, ln / 2 + 0.004), 'alu', parent=hub)
            s.location = (mid * math.sin(a), y, mid * math.cos(a)); s.rotation_euler = (0, a, 0)
            # a round lightening hole marker and the rivet that holds the spoke
            cyl('rivet', (r * 0.93 * math.sin(a), y + side * 0.0014, r * 0.93 * math.cos(a)), 'Y', 0.0028, 0.0012, 'alu', 16, parent=hub)
    cyl('core', (0, 0, 0), 'Y', r * 0.17, 0.018, 'black', parent=hub)
    if film_r: lathe('film', (0, 0, 0), 'Y', [(r * 0.17, -0.0082), (film_r, -0.0082), (film_r, 0.0082), (r * 0.17, 0.0082)], 'film', 96, parent=hub)
    lathe('nut', (0, -0.013, 0), 'Y', [(0, -0.004), (0.009, -0.004), (0.009, -0.001), (0.006, 0.003), (0, 0.003)], 'chrome', 6, parent=hub)
    box('key', (-0.0015, -0.018, -0.012), (0.0015, -0.012, 0.012), 'chrome', parent=hub)
    REELS.append((hub, phase)); return hub

def build(stage):
    """stage 2 blockout · 3 modelling · 4 small parts · 5 paint · 6 wear · 7 film threaded"""
    make_materials(stage)
    Yo = -0.086   # the operator's side of the housing
    # --- blockout: the big volumes
    box('base', (-0.20, -0.105, 0.0), (0.16, 0.105, 0.022), 'body2')
    box('housing', (-0.17, -0.085, 0.022), (0.105, 0.085, 0.262), 'body')
    box('lamphouse', (-0.165, -0.074, 0.262), (-0.02, 0.074, 0.345), 'body2')
    f_c, r_c = Vector((0.185, Yo - 0.034, 0.45)), Vector((-0.27, Yo - 0.034, 0.415)); fr, rr = 0.135, 0.135
    if stage == 2:
        cyl('lens', (0.17, 0, 0.150), 'X', 0.034, 0.13, 'chrome')
        cyl('reelF', f_c, 'Y', fr, 0.022, 'alu'); cyl('reelR', r_c, 'Y', rr, 0.022, 'alu')
    fp, rp = Vector((0.06, Yo - 0.012, 0.245)), Vector((-0.12, Yo - 0.012, 0.25))
    for nm, p, c in (('armF', fp, f_c), ('armR', rp, r_c)):
        d = Vector((c.x - p.x, 0, c.z - p.z)); ln = d.length; ang = math.atan2(d.x, d.z)
        a = box(nm, (-0.017, -0.006, -0.018), (0.017, 0.006, ln + 0.018), 'body'); a.location = (p.x + d.x / 2, p.y, p.z + d.z / 2); a.rotation_euler = (0, ang, 0)
        # lift box so it runs pivot -> reel
        a.data.transform(Matrix.Translation((0, 0, -ln / 2)))
    box('table', (-0.36, -0.24, -0.03), (0.30, 0.22, 0.0), 'wood'); box('apron', (-0.33, -0.21, -0.09), (0.27, 0.19, -0.03), 'wood')
    if stage == 2: return
    # --- modelling
    # lens: barrel, focusing ring, hood, glass
    lathe('barrel', (0.105, 0, 0.150), 'X', [(0, 0), (0.030, 0), (0.030, 0.022), (0.0335, 0.024), (0.0335, 0.046), (0.030, 0.048), (0.030, 0.085), (0.038, 0.090), (0.040, 0.131), (0.0365, 0.131), (0.0345, 0.100), (0.029, 0.094), (0.029, 0.06), (0, 0.06)], 'chrome', 96)
    lathe('knurl', (0.105, 0, 0.150), 'X', [(0.0335, 0.025), (0.0352, 0.026), (0.0352, 0.045), (0.0335, 0.046)], 'black', 96)
    lathe('glass', (0.105, 0, 0.150), 'X', [(0, 0.082), (0.029, 0.086), (0.029, 0.090), (0.02, 0.094), (0, 0.096)], 'glass', 64)
    cyl('lensglow', (0.105 + 0.07, 0, 0.150), 'X', 0.027, 0.001, 'lensglow')
    lathe('mount', (0.092, 0, 0.150), 'X', [(0, 0), (0.046, 0), (0.046, 0.010), (0.040, 0.016), (0, 0.016)], 'body2', 72)
    # reels and their arms
    reel('reelF', f_c, fr, 0.108, 0.3); reel('reelR', r_c, rr, 0.062, 1.4)
    for p in (fp, rp): lathe('pivot', (p.x, p.y - 0.004, p.z), 'Y', [(0, -0.008), (0.022, -0.008), (0.022, 0.004), (0.016, 0.008), (0, 0.008)], 'body', 48)
    for c in (f_c, r_c): cyl('spindle', (c.x, c.y + 0.016, c.z), 'Y', 0.011, 0.02, 'chrome')
    # mechanism plate on the operator's side, with the film path hardware
    box('plate', (-0.155, Yo - 0.006, 0.04), (0.092, Yo, 0.25), 'body2')
    for z in (0.205, 0.092):
        lathe('sprocket', (0.018, Yo - 0.017, z), 'Y', [(0, -0.011), (0.019, -0.011), (0.019, -0.008), (0.0165, -0.007), (0.0165, 0.007), (0.019, 0.008), (0.019, 0.011), (0, 0.011)], 'chrome', 48)
        box('shoe', (0.040, Yo - 0.026, z - 0.016), (0.048, Yo - 0.006, z + 0.016), 'chrome')
    box('gate', (0.060, Yo - 0.030, 0.118), (0.092, Yo - 0.006, 0.182), 'chrome')
    box('gatedoor', (0.052, Yo - 0.034, 0.124), (0.064, Yo - 0.008, 0.176), 'body2')
    for x, z in ((-0.03, 0.222), (-0.035, 0.075), (-0.075, 0.12), (0.045, 0.235), (0.048, 0.062)):
        lathe('roller', (x, Yo - 0.016, z), 'Y', [(0, -0.010), (0.008, -0.010), (0.008, -0.008), (0.0062, -0.007), (0.0062, 0.007), (0.008, 0.008), (0.008, 0.010), (0, 0.010)], 'alu', 32)
    # lamp house: louvres on the side and a vented cap
    box('lampglow', (-0.150, -0.0752, 0.275), (-0.035, -0.0748, 0.335), 'glow')
    for i in range(9):
        z = 0.279 + i * 0.0065
        s = box('louvre', (-0.152, -0.0005, -0.0042), (-0.033, 0.0005, 0.0042), 'body2'); s.location = (-0.0925, -0.0775, z); s.rotation_euler = (math.radians(-38), 0, 0)
        s.data.transform(Matrix.Translation((0.0925, 0, 0)))
    box('capglow', (-0.140, -0.05, 0.3452), (-0.045, 0.05, 0.3456), 'glow')
    for i in range(11):
        x = -0.137 + i * 0.0089
        box('capfin', (x, -0.056, 0.345), (x + 0.0045, 0.056, 0.353), 'body2')
    box('caprail', (-0.148, -0.062, 0.345), (-0.037, -0.056, 0.355), 'body2'); box('caprail', (-0.148, 0.056, 0.345), (-0.037, 0.062, 0.355), 'body2')
    # the back of the housing: a service door with cooling slots, and ribs along the far side
    box('door', (-0.174, -0.066, 0.05), (-0.17, 0.066, 0.24), 'body')
    for i in range(7): box('slot', (-0.1745, -0.045, 0.078 + i * 0.011), (-0.1735, 0.045, 0.083 + i * 0.011), 'black')
    lathe('latch', (-0.174, 0, 0.215), 'X', [(0, 0), (0.011, 0), (0.011, -0.004), (0.007, -0.007), (0, -0.007)], 'chrome', 32)
    for i in range(6): box('rib', (-0.14 + i * 0.04, 0.085, 0.06), (-0.132 + i * 0.04, 0.089, 0.23), 'body')
    box('shoulder', (-0.17, -0.085, 0.250), (0.105, 0.085, 0.262), 'body2')
    # feet and the tilt screw
    for x in (-0.17, 0.13):
        for y in (-0.082, 0.082): cyl('foot', (x, y, -0.004), 'Z', 0.014, 0.01, 'rubber', 32)
    lathe('tilt', (0.165, 0, 0.022), 'Z', [(0, -0.03), (0.012, -0.03), (0.012, -0.022), (0.005, -0.02), (0.005, 0.012), (0.014, 0.014), (0.014, 0.024), (0, 0.024)], 'chrome', 32)
    if stage == 3: return
    # --- small parts: knobs, switch, nameplate, screws, belt, handle, cord
    lathe('knob', (-0.075, Yo - 0.006, 0.075), 'Y', [(0, 0), (0.024, 0), (0.024, -0.004), (0.020, -0.006), (0.018, -0.020), (0.015, -0.023), (0, -0.023)], 'black', 64)
    box('knobmark', (-0.0762, Yo - 0.0296, 0.078), (-0.0738, Yo - 0.0285, 0.094), 'alu')
    lathe('knob2', (-0.125, Yo - 0.006, 0.075), 'Y', [(0, 0), (0.014, 0), (0.014, -0.003), (0.011, -0.014), (0, -0.015)], 'black', 48)
    lathe('collar', (-0.125, Yo - 0.006, 0.122), 'Y', [(0, 0), (0.009, 0), (0.009, -0.004), (0, -0.004)], 'chrome', 24)
    t = box('toggle', (-0.0022, -0.02, -0.0022), (0.0022, 0, 0.0022), 'chrome'); t.location = (-0.125, Yo - 0.012, 0.125); t.rotation_euler = (math.radians(-22), 0, 0)
    box('nameplate', (-0.135, Yo - 0.0072, 0.165), (-0.055, Yo - 0.006, 0.198), 'brass')
    for x in (-0.131, -0.059):
        for z in (0.169, 0.194): cyl('rivet', (x, Yo - 0.0078, z), 'Y', 0.0016, 0.0012, 'brass', 12)
    for x in (-0.148, 0.085):
        for z in (0.048, 0.242): screw((x, Yo - 0.006, z), '-Y')
    for y in (-0.058, 0.058):
        for z in (0.058, 0.232): screw((-0.174, y, z), '-X', 0.0035)
    for x in (-0.16, -0.03, 0.095):
        for z in (0.04, 0.245): screw((x, 0.085, z), 'Y')
    for x, y in ((-0.19, -0.095), (-0.19, 0.095), (0.15, -0.095), (0.15, 0.095)): screw((x, y, 0.022), 'Z')
    for p in (fp, rp): screw((p.x, p.y - 0.012, p.z), '-Y', 0.006)
    for (x, z) in ((-0.155, 0.272), (-0.03, 0.272), (-0.155, 0.338), (-0.03, 0.338)): screw((x, -0.074, z), '-Y', 0.003)
    # focus lever on the lens, thumbscrew on the gate
    lathe('thumb', (0.076, Yo - 0.030, 0.150), 'Y', [(0, 0), (0.007, 0), (0.007, -0.006), (0.004, -0.008), (0, -0.008)], 'chrome', 12)
    # spring belt from the rear arm to the take-up spindle
    a, b, ra, rb = Vector((rp.x, 0, rp.z)), Vector((r_c.x, 0, r_c.z)), 0.016, 0.02; d = (b - a).normalized(); n = Vector((-d.z, 0, d.x)); pts = []
    for k in range(7): th = math.pi / 2 + math.pi * k / 6; pts.append(a + (n * math.cos(th - math.pi / 2) - d * math.sin(th - math.pi / 2)) * ra)
    for k in range(7): th = math.pi * k / 6; pts.append(b + (-n * math.cos(th) + d * math.sin(th)) * rb)
    wire('belt', [Vector((p.x, Yo - 0.024, p.z)) for p in pts], 0.0013, 'alu', closed=True)
    # carrying handle
    hp = [(-0.01 + 0.09 * math.cos(math.pi * k / 10) * -1 + 0.04, 0, 0.262 + 0.032 * math.sin(math.pi * k / 10)) for k in range(11)]
    hb = ribbon('handle', [(x, z) for x, _, z in hp], 0.012, 0.024, 'leather')
    for x in (-0.05, 0.13): box('bracket', (x - 0.008, -0.016, 0.262), (x + 0.008, 0.016, 0.268), 'chrome')
    # mains cord leaving the back and dropping off the table
    wire('cord', [Vector(p) for p in ((-0.17, 0.04, 0.06), (-0.23, 0.05, 0.05), (-0.27, 0.09, 0.008), (-0.30, 0.16, 0.004), (-0.33, 0.20, 0.004), (-0.37, 0.215, -0.02), (-0.385, 0.22, -0.30))], 0.0035, 'cable')
    lathe('grommet', (-0.17, 0.04, 0.06), 'X', [(0, -0.008), (0.008, -0.008), (0.006, 0.004), (0, 0.004)], 'rubber', 24)
    if stage < 7: return
    # --- the film, threaded: feed reel, sprocket, loop, gate, loop, sprocket, take-up
    y = Yo - 0.009
    ribbon('thread', [(f_c.x - 0.108, f_c.z - 0.01), (0.062, 0.30), (0.045, 0.247), (0.036, 0.222), (0.037, 0.205), (0.050, 0.196), (0.074, 0.200), (0.079, 0.185), (0.077, 0.15), (0.079, 0.115), (0.074, 0.098), (0.050, 0.103), (0.037, 0.092), (0.040, 0.072), (0.048, 0.051), (0.01, 0.052), (-0.035, 0.064), (-0.066, 0.108), (-0.086, 0.125), (-0.10, 0.20), (-0.16, 0.30), (r_c.x + 0.055, r_c.z - 0.03)], y, 0.016, 'strip')

def place():
    """Stand the projector where the room plan says, aimed at the middle of the screen."""
    d = (AIM - LENS_TIP).normalized(); rot = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
    ROOT.matrix_world = Matrix.Translation(LENS_TIP) @ rot @ Matrix.Translation(-LENS_LOCAL)

# ---------------------------------------------------------------- room, camera, lights
def room():
    m, nt, b = nodes('room'); b.inputs['Base Color'].default_value = (0.06, 0.052, 0.045, 1); b.inputs['Roughness'].default_value = 0.9
    def plane(name, c, sx, sy, rot):
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5); bmesh.ops.scale(bm, vec=(sx, sy, 1), verts=bm.verts)
        o = obj(name, bm, m, parent=None); o.parent = None; o.location = c; o.rotation_euler = rot; o.visible_camera = False; return o
    plane('floor', (1.3, 4, 0), 9, 12, (0, 0, 0)); plane('ceil', (1.3, 4, CEIL_Z), 9, 12, (math.pi, 0, 0))
    plane('left', (LEFT_X, 4, CEIL_Z / 2), 12, 5, (math.pi / 2, 0, math.pi / 2)); plane('back', (1.3, WALL_Y + 0.02, CEIL_Z / 2), 9, 5, (math.pi / 2, 0, 0))
    plane('behind', (1.3, -2, CEIL_Z / 2), 9, 5, (-math.pi / 2, 0, 0)); plane('right', (RIGHT_X, 4, CEIL_Z / 2), 12, 5, (math.pi / 2, 0, -math.pi / 2))

LIGHTS = {}
def lights():
    def area(name, loc, size, size_y, power, color, aim):
        l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = size; l.size_y = size_y; l.energy = power; l.color = color
        o = bpy.data.objects.new(name, l); col.objects.link(o); o.location = loc
        o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); LIGHTS[name] = (l, power); return o
    sw, sh = SCREEN['x1'] - SCREEN['x0'], SCREEN['z1'] - SCREEN['z0']
    area('screen', (AIM.x, WALL_Y - 0.02, AIM.z), sw, sh, 3200, (1, 1, 1), (AIM.x, 0, AIM.z))
    # the room itself: a door left ajar behind the viewer, a cool glow from low on the right
    area('amb', (2.4, 0.2, 3.6), 1.6, 1.0, 40, (1.0, 0.86, 0.72), LENS_TIP)
    area('amb2', (-2.6, 1.6, 1.6), 0.8, 0.8, 2, (0.7, 0.8, 1.0), LENS_TIP)

def set_pass(name):
    """amb = the room's own light · screen = light thrown back by the picture · lamp = the projector's lamp leaking out · beauty = all"""
    on = lambda k: name in (k, 'beauty')
    LIGHTS['screen'][0].energy = LIGHTS['screen'][1] * (0.55 if name == 'beauty' else 1) if on('screen') else 0
    for k in ('amb', 'amb2'): LIGHTS[k][0].energy = LIGHTS[k][1] if on('amb') else 0
    EMIT['glow'].inputs['Strength'].default_value = 90 if on('lamp') else 0
    EMIT['lensglow'].inputs['Strength'].default_value = 900 if on('lamp') else 0

def camera(scale=2.0):
    cam = bpy.data.cameras.new('cam'); cam.sensor_width = 36; cam.lens = 36 * F_PX / W_PX; cam.clip_start = 0.05
    o = bpy.data.objects.new('cam', cam); col.objects.link(o); o.location = EYE; o.rotation_euler = (math.pi / 2, 0, 0); scene.camera = o
    r = scene.render; r.resolution_x = int(W_PX * scale); r.resolution_y = int(H_PX * scale); r.resolution_percentage = 100
    return o

def px(world):
    """Where a point of the room lands on the 1440 x 900 page."""
    v = Vector(world) - EYE; return (W_PX / 2 + v.x / v.y * F_PX, H_PX / 2 - v.z / v.y * F_PX)

def bounds_px(objs=None):
    xs, ys = [], []; dg = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type not in ('MESH', 'CURVE') or not o.visible_camera: continue
        p = o
        while p.parent: p = p.parent
        if p is not ROOT: continue
        if objs and not any(o is r or o.parent is r for r in objs): continue
        if not objs and o.name.split('.')[0] in ('cord', 'table', 'apron'): continue
        e = o.evaluated_get(dg)
        for c in e.bound_box:
            x, y = px(e.matrix_world @ Vector(c)); xs.append(x); ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)

def setup(samples):
    scene.render.engine = 'CYCLES'; c = scene.cycles; c.samples = samples; c.use_denoising = True; c.device = 'CPU'
    c.max_bounces = 8; c.glossy_bounces = 6; c.transmission_bounces = 8; c.sample_clamp_indirect = 8
    scene.render.film_transparent = True; scene.view_settings.view_transform = 'Standard'; scene.view_settings.look = 'None'
    scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'; scene.render.image_settings.color_depth = '16'
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); scene.world = w
    scene.render.threads_mode = 'AUTO'

def render(path, rect=None):
    r = scene.render
    if rect:
        x0, y0, x1, y1 = rect; r.use_border = True; r.use_crop_to_border = True
        r.border_min_x = x0 / W_PX; r.border_max_x = x1 / W_PX; r.border_min_y = 1 - y1 / H_PX; r.border_max_y = 1 - y0 / H_PX
    else: r.use_border = False
    r.filepath = path; bpy.ops.render.render(write_still=True)

def turn(deg):
    for hub, phase in REELS: hub.rotation_euler = (0, phase + math.radians(deg), 0)

def clear_projector():
    for o in list(bpy.data.objects):
        p = o
        while p.parent: p = p.parent
        if p is ROOT and o is not ROOT: bpy.data.objects.remove(o)
    REELS.clear()

def frame_rect():
    x0, y0, x1, y1 = pad(bounds_px(), 14); ly = px(LENS_TIP)[1]
    return (max(0, x0), max(0, y0), int(px(LENS_TIP)[0] + 124), int(min(y1, ly + 120)))

def pad(rect, m=10):
    x0, y0, x1, y1 = rect; return (math.floor(x0 - m), math.floor(y0 - m), math.ceil(x1 + m), math.ceil(y1 + m))

if __name__ == '__main__':
    scale = float(os.environ.get('SCALE', '2')); spp = int(os.environ.get('SPP', '96'))
    setup(spp); room(); lights(); camera(scale)
    if MODE == 'preview':
        build(int(os.environ.get('STAGE', '7'))); place(); bpy.context.view_layer.update()
        rect = frame_rect()
        for p in os.environ.get('PASSES', 'beauty').split(','):
            set_pass(p); render(f'{OUT}/preview-{p}.png', rect)
        print('RECT', rect, 'LENS', px(LENS_TIP))
    elif MODE == 'stages':
        for st in (2, 3, 4, 5, 6, 7):
            clear_projector(); build(st); place(); bpy.context.view_layer.update()
            rect = frame_rect()
            set_pass('beauty')
            if st < 5: LIGHTS['screen'][0].energy = LIGHTS['screen'][1] * 0.12; LIGHTS['amb'][0].energy = 60
            render(f'{OUT}/stage-{st}.png', rect)
    elif MODE == 'final':
        build(7); place(); bpy.context.view_layer.update()
        rect = frame_rect()
        rr = pad(bounds_px([h for h, _ in REELS]), 6)
        meta = dict(rect=rect, reels=rr, lens=px(LENS_TIP), scale=scale, frames=12)
        json.dump(meta, open(f'{OUT}/meta.json', 'w'))
        for p in ('amb', 'screen', 'lamp'):
            turn(0); set_pass(p); render(f'{OUT}/full-{p}.png', rect)
        for k in range(12):
            turn(k * 10)
            for p in ('amb', 'screen'):
                set_pass(p); render(f'{OUT}/reel-{p}-{k:02d}.png', rr)
        print('META', meta)
