# Renders the toon pawn sprite sheets used by the game (js/23-pawns.js).
#
#   pip install bpy            (Blender as a Python module; headless EEVEE needs libegl1 + libgl1-mesa-dri)
#   python3 tools/blender/pawn_sheets.py -- assets/pawns          # everything
#   ONLY=f_long,m_spiky python3 tools/blender/pawn_sheets.py -- /tmp/out   # a few hair rows only
#
# Output: body_F.png, body_M.png (8 facings each, torso and head; the game adds animated arms and boots), hair_<style>.png (8 facings each) and pawns.json.
# Cloth and hair are rendered in four flat greys (outline, shadow, base, highlight) so the game can recolour them
# with any class or hair colour; skin, belt, boots and hair ties keep their own colours. Hair rows are rendered with
# the body and head as holdouts, so hair behind the body is already cut away and the game just draws hair over body.
# Every shape here is a placeholder made of simple parts: low-poly lathe bodies, an anime-proportioned head with no
# face, and hair built from tapered angular clumps.
import bpy, bmesh, math, sys, os, json, random
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'assets/pawns'
os.makedirs(OUT, exist_ok=True)
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]

PXU = 12  # pixels per Blender unit in the sheet (the game draws it at the 'scale' below)
CELL_W, CELL_H = 8.0, 13.5  # cell size in Blender units, in screen space
CELL_CY = -1.0  # screen-space height of the cell centre
ELEV = 30  # camera elevation: matches the game's 2:1 isometric projection
ZSQUASH = 0.9  # the whole pawn is squashed a little in height
DIRS = 8  # facings, 45 degrees apart, starting at game +x and turning towards game +y

SKIN = '#f6dcc8'
BELT = '#4a3428'
BOOT = '#3a2a2a'
TIE = '#2c3a58'  # ribbons, clips and hair ties
GREY = 'grey'  # tintable material
LP = 12  # sphere segments


def lin(h, f=1.0):
    h = h.lstrip('#')
    return tuple(min(1, int(h[i:i + 2], 16) / 255 * f) ** 2.2 for i in (0, 2, 4)) + (1,)


MATS, OUTL = {}, {}


def emission(col, backface=False):
    m = bpy.data.materials.new('em')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value = col
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], out.inputs[0])
    m.use_backface_culling = backface
    return m


def toon(base, shadow, hi=None, hi_at=0.8, band=0.38):
    m = bpy.data.materials.new('toon')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    d = nt.nodes.new('ShaderNodeBsdfDiffuse')
    s2 = nt.nodes.new('ShaderNodeShaderToRGB')
    cr = nt.nodes.new('ShaderNodeValToRGB')
    em = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    r = cr.color_ramp
    r.interpolation = 'CONSTANT'
    r.elements[0].color = shadow
    r.elements[1].position = band
    r.elements[1].color = base
    if hi:
        e = r.elements.new(hi_at)
        e.color = hi
    nt.links.new(d.outputs[0], s2.inputs[0])
    nt.links.new(s2.outputs[0], cr.inputs[0])
    nt.links.new(cr.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


# The four tint greys, linear. In sRGB they come out at about 48, 124, 188 and 255 (js/23-pawns.js maps them back).
G_OUT, G_SHADOW, G_BASE, G_HI = 0.03, 0.2, 0.5, 1.0


def mat(h, f=1.0, hair=False):
    k = (h, f, hair)
    if k not in MATS:
        if h == GREY:
            g = lambda v: (v, v, v, 1)
            MATS[k] = toon(g(G_BASE), g(G_SHADOW), g(G_HI) if hair else None)
            OUTL[k] = emission(g(G_OUT), True)
        else:
            base = lin(h, f)
            sh = tuple(min(1, base[i] * 0.55 + (0.05, 0.02, 0.07)[i]) for i in range(3)) + (1,)
            hi = tuple(min(1, base[i] * 0.4 + 0.62) for i in range(3)) + (1,) if hair else None
            MATS[k] = toon(base, sh, hi)
            OUTL[k] = emission(tuple(base[i] * 0.32 for i in range(3)) + (1,), True)
    return MATS[k]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    OUTL.clear()
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    L = bpy.data.lights.new('sun', 'SUN')
    L.energy = 3.2
    L.use_shadow = False
    lo = bpy.data.objects.new('sun', L)
    sc.collection.objects.link(lo)
    lo.rotation_euler = (math.radians(55), 0, math.radians(20))
    sc.eevee.taa_render_samples = 8
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    root = bpy.data.objects.new('root', None)
    sc.collection.objects.link(root)
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    co = bpy.data.objects.new('cam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    co.rotation_euler = (math.radians(90 - ELEV), 0, math.radians(45))
    return root


def cam_axes():
    co = bpy.context.scene.camera
    co.rotation_euler = (math.radians(90 - ELEV), 0, math.radians(45))
    bpy.context.view_layer.update()
    m = co.matrix_world.to_3x3()
    return m @ Vector((1, 0, 0)), m @ Vector((0, 1, 0)), m @ Vector((0, 0, -1))


def finish(ob, root, m, outline=0.075):
    ob.parent = root
    o = next((OUTL[k] for k in MATS if MATS[k] is m), None)
    if ob.data.materials:
        ob.data.materials[0] = m
    else:
        ob.data.materials.append(m)
    for p in ob.data.polygons:
        p.use_smooth = True
    if o and outline:
        ob.data.materials.append(o)
        sd = ob.modifiers.new('outline', 'SOLIDIFY')
        sd.thickness = outline
        sd.offset = 1
        sd.use_flip_normals = True
        sd.use_rim = False
        sd.material_offset = 1
    return ob


def uvsphere(r, loc, seg=LP, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(3, seg // 2), radius=r, location=loc)
    ob = bpy.context.active_object
    ob.scale = scale
    bpy.ops.object.transform_apply(location=True, scale=True)
    return ob


def capsule(r, z0, z1, seg=6):
    bm = bmesh.new()
    zc0, zc1 = z0 + r * 0.7, z1 - r * 0.7
    prof = [(math.cos(a) * r, zc0 + math.sin(a) * r * 0.7) for a in (-math.pi / 2, -math.pi / 4, 0)]
    prof += [(math.cos(a) * r, zc1 + math.sin(a) * r * 0.7) for a in (0, math.pi / 4, math.pi / 2)]
    rings = [[bm.verts.new((math.cos(2 * math.pi * j / seg) * rad, math.sin(2 * math.pi * j / seg) * rad, z)) for j in range(seg)] for rad, z in prof]
    for a, b in zip(rings, rings[1:]):
        for j in range(seg):
            bm.faces.new([a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new('cap')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('cap', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---------- head: anime proportions, no face ----------
HEAD_C = Vector((0, 0, 1.58))
HEADW = 1.28  # head half-width (narrowest of the three sampled widths)
HR = Vector((1.55 * (0.6 + 0.4 * HEADW / 1.62), HEADW, 1.6))  # head radii (forward, side, up)


def head(root):
    ob = uvsphere(1, HEAD_C, LP, HR)
    for v in ob.data.vertices:
        p = v.co - HEAD_C
        t = max(0.0, -p.z / HR.z)
        v.co.y = HEAD_C.y + p.y * (1 - 0.42 * t ** 1.3)  # narrow jaw
        v.co.x = HEAD_C.x + p.x * (1 - 0.18 * t) + 0.18 * t * t  # chin forward a little
        v.co.z = HEAD_C.z + p.z * (1 - 0.08 * t)
        if p.x > 0:
            v.co.x = HEAD_C.x + (v.co.x - HEAD_C.x) * 0.93  # flatter face
    out = [finish(ob, root, mat(SKIN))]
    out.append(finish(capsule(0.42, -0.4, 0.9), root, mat(SKIN, 0.9)))
    return out


# ---------- bodies: lathe profiles ----------
def lathe(prof, seg=12):
    """loft through rings (z, side half-width, forward half-depth), closed with a point at each end"""
    bm = bmesh.new()
    rings = [[bm.verts.new((math.cos(2 * math.pi * j / seg) * rx, math.sin(2 * math.pi * j / seg) * ry, z)) for j in range(seg)] for z, ry, rx in prof]
    for a, b in zip(rings, rings[1:]):
        for j in range(seg):
            bm.faces.new([a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]])
    for ring, z in ((rings[0], prof[0][0] - 0.15), (rings[-1], prof[-1][0] + 0.12)):
        c = bm.verts.new((0, 0, z))
        for j in range(seg):
            try:
                bm.faces.new([ring[j], ring[(j + 1) % seg], c])
            except ValueError:
                pass
    bm.normal_update()
    me = bpy.data.meshes.new('lathe')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('lathe', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# z, side half-width, forward half-depth (head base at z 0, feet at about -8)
FEMALE = [(-7.9, 0.5, 0.45), (-6.4, 0.72, 0.6), (-5.0, 1.02, 0.78), (-4.2, 1.16, 0.85), (-3.5, 1.02, 0.78),
          (-2.8, 0.74, 0.6), (-2.1, 0.82, 0.72), (-1.5, 1.02, 0.9), (-0.9, 1.08, 0.82), (-0.45, 0.98, 0.66), (-0.1, 0.55, 0.45)]
MALE = [(-7.9, 0.55, 0.5), (-6.4, 0.8, 0.65), (-5.0, 1.0, 0.75), (-4.2, 1.05, 0.78), (-3.5, 1.02, 0.78),
        (-2.8, 1.08, 0.82), (-2.0, 1.35, 0.95), (-1.3, 1.62, 1.0), (-0.7, 1.7, 0.95), (-0.3, 1.45, 0.75), (-0.05, 0.62, 0.5)]
FOOT_Z = -8.2  # bottom of the boots


def body(root, g, limbs=False):
    """torso, belt and head base. Arms, hands and boots are drawn and animated by the game (js/23-pawns.js, PAWN_RIG
    there holds their sizes); limbs=True adds static ones for stills."""
    cloth = mat(GREY)
    prof, belt, arm, hand, boot = (
        (FEMALE, [(-2.95, 0.78, 0.64), (-2.6, 0.8, 0.66)], (1.2, 1.75, 0.28, 0.22), (1.8, 0.27), (0.32, 0.42))
        if g == 'F' else
        (MALE, [(-3.0, 1.06, 0.82), (-2.6, 1.1, 0.84)], (1.75, 1.95, 0.42, 0.32), (2.0, 0.34), (0.38, 0.46)))
    obs = [finish(lathe(prof), root, cloth), finish(lathe(belt), root, mat(BELT))]
    for s in ((-1, 1) if limbs else ()):
        obs.append(clump(root, cloth, [Vector((0, arm[0] * s, -0.75)), Vector((0.08, (arm[0] + arm[1]) / 2 * s, -2.1)), Vector((0.15, arm[1] * s, -3.5 - (0.1 if g == 'M' else 0)))], [arm[2], (arm[2] + arm[3]) / 2, arm[3]], 0, 4))
        obs.append(finish(uvsphere(hand[1], (0.2, hand[0] * s, -3.75 - (0.15 if g == 'M' else 0)), 6), root, mat(SKIN)))
        obs.append(finish(uvsphere(boot[1], (0.3, boot[0] * s, -7.95), 6, (1.4, 0.9, 0.55)), root, mat(BOOT)))
    return obs


# ---------- hair building blocks ----------
def clump(root, m, pts, r0, r1=0.0, res=10, outline=0.075):
    """a tapered angular tube along a smooth path: the building block of the hair"""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = 1.0
    cu.bevel_resolution = 0
    cu.resolution_u = 2
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    n = len(pts)
    for i, p in enumerate(pts):
        t = i / (n - 1)
        sp.points[i].co = (p[0], p[1], p[2], 1)
        sp.points[i].radius = r0[i] if isinstance(r0, (list, tuple)) else r0 * (1 - t) + r1 * t
    sp.use_endpoint_u = True
    sp.order_u = min(4, n)
    ob = bpy.data.objects.new('clump', cu)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.active_object
    ob.select_set(False)
    return finish(ob, root, m, outline)


def V(*a):
    return Vector(a)


def on_head(theta, phi, k=1.06):
    """point on the scalp: theta = azimuth (0 = face, +90 = the pawn's left), phi = elevation (90 = crown, >90 = over to the back)"""
    t, p = math.radians(theta), math.radians(phi)
    return V(HEAD_C.x + math.cos(t) * math.cos(p) * HR.x * k, HEAD_C.y + math.sin(t) * math.cos(p) * HR.y * k, HEAD_C.z + math.sin(p) * HR.z * k)


def outward(theta):
    return V(math.cos(math.radians(theta)), math.sin(math.radians(theta)), 0)


def scalp(root, m, cut_back=-0.15, k=1.08, face_top=0.45):
    """rounded hair shell over the head with the face left open"""
    ob = uvsphere(1, HEAD_C + V(-0.04, 0, 0.08), LP, (HR.x * k, HR.y * k, HR.z * k))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median() - HEAD_C
        if c.z < cut_back * HR.z or (c.x / (HR.x * k) > 0.15 and c.z < face_top * HR.z):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.08)
    bm.to_mesh(ob.data)
    bm.free()
    return finish(ob, root, m)


def bangs(root, m, spread=(-70, 70), n=5, length=1.2, curl=0.35, seed=1, sweep=0.0):
    """fringe locks; sweep pushes every tip sideways (degrees)"""
    rnd = random.Random(seed)
    for i in range(n):
        th = spread[0] + (spread[1] - spread[0]) * i / max(1, n - 1)
        a = on_head(th * 0.8, 70, 0.98)
        b = on_head(th * 1.02 + sweep * 0.3, 50, 1.12)
        L = length * (0.8 + 0.4 * rnd.random()) * (1 - 0.25 * abs(th) / 90)
        tip = on_head(th * 1.08 + sweep + rnd.uniform(-6, 6), 52 - L * 32, 1.1)
        clump(root, m, [a, b, (b + tip) / 2 + V(curl * 0.3, 0, 0), tip], [0.22, 0.48, 0.34, 0.0])


def parted(root, m, n=3, length=1.6, spread=60):
    """centre-parted fringe: locks curve out from the parting to the temples"""
    for s in (-1, 1):
        for i in range(n):
            th0 = s * (6 + 8 * i)
            a = on_head(th0, 80, 1.0)
            b = on_head(s * (22 + spread * 0.35 * (i + 1) / n), 58, 1.12)
            tip = on_head(s * (30 + spread * (i + 1) / n), 58 - length * 28, 1.12)
            clump(root, m, [a, b, (b + tip) / 2 + V(0.12, 0, 0), tip], [0.2, 0.42, 0.3, 0.0])


def side_locks(root, m, length=2.2, th=62, width=0.32):
    for s in (-1, 1):
        a = on_head(th * s, 40, 0.98)
        b = on_head(th * 1.15 * s, -5, 1.14)
        clump(root, m, [a, b, b + V(0.15, 0.12 * s, -length * 0.5), b + V(0.25, 0.05 * s, -length)], [0.15, width, width * 0.75, 0.0])


def back_fall(root, m, length=4.5, n=6, width=150, flare=0.25, seed=3, wave=0.0):
    rnd = random.Random(seed)
    for i in range(n):
        th = 180 - width / 2 + width * i / (n - 1)
        a, b = on_head(th, 40, 0.96), on_head(th, 0, 1.16)
        out = outward(th)
        L = length * (0.85 + 0.25 * rnd.random())
        if wave:
            side = V(-out.y, out.x, 0)
            pts = [a, b] + [b + out * (0.3 + flare * (1 + j / 4)) + side * (wave if j % 2 else -wave) + V(0, 0, -L * j / 5) for j in range(1, 6)]
            clump(root, m, pts, [0.25, 0.5, 0.5, 0.46, 0.42, 0.3, 0.02])
        else:
            clump(root, m, [a, b, b + out * (0.35 + flare) + V(0, 0, -L * 0.5), b + out * (0.25 + flare * 1.5) + V(0, 0, -L)], [0.25, 0.5, 0.42, 0.03])


def flare(root, m, n=4, length=1.5, seed=7, span=22, start=70):
    """short locks flicking out round the sides and nape"""
    rnd = random.Random(seed)
    for s in (-1, 1):
        for i in range(n):
            th = s * (start + span * i)
            a = on_head(th, 25, 1.0)
            out = outward(th)
            tip = a + out * (0.9 + 0.3 * rnd.random()) + V(0, 0, -length * (0.7 + 0.4 * rnd.random()))
            clump(root, m, [a, a + out * 0.45 + V(0, 0, -0.25), tip], [0.42, 0.4, 0.0], 0, 4)


def spikes(root, m, n=8, seed=5, lo=1.0, hi=1.6, r=0.5, bias=V(-0.3, 0, 0.35), phi=(15, 75), theta=(-180, 180)):
    rnd = random.Random(seed)
    for i in range(n):
        th, ph = rnd.uniform(*theta), rnd.uniform(*phi)
        a = on_head(th, ph, 0.95)
        out = (a - HEAD_C).normalized()
        tip = a + out * rnd.uniform(lo, hi) + bias
        clump(root, m, [a, a + out * 0.4, tip], r, 0.0, 8)


def sweep_back(root, m, thetas, end_phi=160, k=1.1, r=0.42):
    """locks combed from the hairline over the crown to the back"""
    for th in thetas:
        pts = [on_head(th, ph, k + (0.04 if 60 < ph < 140 else 0)) for ph in (50, 78, 105, 135, end_phi)]
        clump(root, m, pts, [0.2, r, r, r * 0.8, 0.0])


def knot(root, tie, p, r=0.26):
    return finish(uvsphere(r, p, 6), root, tie)


def tail(root, m, tie, base, length=4.0, width=0.55, sway=V(-0.55, 0, 0)):
    """ponytail from base, tied with a knot, falling down with a little outward sway"""
    knot(root, tie, base)
    pts = [base, base + sway * 0.8 + V(0, 0, 0.25), base + sway * 1.4 + V(0, 0, -length * 0.35), base + sway * 1.2 + V(0, 0, -length * 0.75), base + sway * 0.8 + V(0, 0, -length)]
    clump(root, m, pts, [width * 0.7, width, width * 0.9, width * 0.6, 0.0], 0, 12)


def braid(root, m, tie, pts, n=7, w=0.3):
    """plaited lock: a chain of low-poly beads along a path, with a tie and a short tip at the end"""
    path = [V(*p) for p in pts]

    def at(t):
        seg = min(int(t * (len(path) - 1)), len(path) - 2)
        u = t * (len(path) - 1) - seg
        return path[seg].lerp(path[seg + 1], u)
    for i in range(n):
        t = i / n
        p = at(t)
        q = at(min(1, t + 1 / n))
        d = (q - p).normalized()
        side = d.cross(V(0, 0, 1))
        if side.length < 0.1:
            side = V(0, 1, 0)
        side.normalize()
        c = p + side * (0.08 if i % 2 else -0.08)
        b = uvsphere(w * (1 - 0.25 * t), c, 6, (1, 1, 1.35))
        finish(b, root, m)
    end = at(1)
    knot(root, tie, end, w * 0.6)
    clump(root, m, [end, end + V(0, 0, -0.35), end + V(0.05, 0, -0.75)], [w * 0.6, w * 0.5, 0.0], 0, 4)


def bun(root, m, p, r=0.75, scale=(0.8, 1, 0.85)):
    finish(uvsphere(r, p, 8, scale), root, m)


def bow(root, tie, p, size=0.55, side=V(0, 1, 0)):
    """ribbon bow: two flattened loops and a knot"""
    for s in (-1, 1):
        q = p + side * s * size * 0.8
        finish(uvsphere(size * 0.55, q, 6, (0.5, 1.1, 0.8)), root, tie)
    knot(root, tie, p, size * 0.3)


def ahoge(root, m, k=1.0):
    a = on_head(10, 85, 1.0)
    clump(root, m, [a, a + V(0.3, 0.1, 0.7) * k, a + V(0.8, -0.15, 0.85) * k, a + V(0.95, -0.4, 0.55) * k], 0.12, 0.0)


def shine(root, m, k=1.19, elev=50, span=(-60, 60)):
    hi = mat('#ffffff', 1.0)
    for a0 in range(span[0], span[1], 30):
        pts = [on_head(th, elev + 5 * math.cos(math.radians(th)), k) for th in (a0 + 4, a0 + 14, a0 + 24)]
        clump(root, hi, pts, [0.03, 0.1, 0.03], 0, 4, outline=0)


BACK = 180
NAPE = on_head(BACK, -10, 1.0)


# ---------- the 30 hairstyles (ids match js/19-hair.js; inspirations are listed there) ----------
def s_m_spiky(r, m, t):
    scalp(r, m, -0.25); bangs(r, m, (-75, 75), 6, 1.1, 0.5, 9); spikes(r, m, 9)


def s_m_swept(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-60, 75), 6, 1.3, 0.3, 4, sweep=-28); spikes(r, m, 4, 11, 0.6, 1.0, 0.42, V(-0.4, 0, -0.1), (5, 40), (110, 250))


def s_m_slick(r, m, t):
    scalp(r, m, -0.1, 1.06, 0.55); sweep_back(r, m, (-50, -25, 0, 25, 50)); spikes(r, m, 3, 2, 0.4, 0.7, 0.35, V(-0.4, 0, -0.3), (0, 20), (150, 210))


def s_m_curtain(r, m, t):
    scalp(r, m, -0.2); parted(r, m, 3, 1.3); flare(r, m, 2, 0.8, 3, 30, 110)


def s_m_ponytail(r, m, t):
    scalp(r, m, -0.3); bangs(r, m, (-65, 65), 4, 0.9, 0.3, 6); flare(r, m, 3, 1.0, 8, 25, 95)
    tail(r, m, mat(TIE), on_head(BACK, 20, 1.05), 1.8, 0.4)


def s_m_layered(r, m, t):
    scalp(r, m, -0.1); bangs(r, m, (-65, 65), 5, 1.35, 0.3, 2); flare(r, m, 4, 1.3, 7, 24, 66); back_fall(r, m, 1.3, 5, 130, 0.1)


def s_m_undercut(r, m, t):
    scalp(r, m, -0.45, 1.02, 0.55); scalp(r, m, 0.35, 1.1); parted(r, m, 3, 1.1, 50)


def s_m_messy(r, m, t):
    scalp(r, m, -0.15, 1.12); bangs(r, m, (-70, 70), 6, 1.3, 0.2, 13)
    spikes(r, m, 12, 21, 0.8, 1.3, 0.45, V(-0.1, 0, -0.55), (0, 60))


def s_m_crop(r, m, t):
    scalp(r, m, -0.3, 1.05, 0.58); bangs(r, m, (-50, 50), 4, 0.55, 0.2, 3); spikes(r, m, 5, 4, 0.35, 0.55, 0.4, V(0, 0, 0.1), (55, 85))


def s_m_fluffy(r, m, t):
    scalp(r, m, -0.2, 1.14); bangs(r, m, (-70, 70), 5, 1.0, 0.5, 5); spikes(r, m, 14, 31, 0.6, 0.95, 0.62, V(-0.1, 0, 0.15), (0, 80))


def s_m_braid(r, m, t):
    scalp(r, m, -0.2); parted(r, m, 2, 1.0, 40); side_locks(r, m, 1.8, 58, 0.26); ahoge(r, m, 1.2)
    braid(r, m, mat(TIE), [on_head(BACK, 0, 1.05), (-1.75, 0, -1.2), (-1.4, 0, -4.4)], 9, 0.3)


def s_m_wavy(r, m, t):
    scalp(r, m, -0.15, 1.12); bangs(r, m, (-70, 70), 5, 1.0, 0.6, 8)
    for i, th in enumerate(range(-150, 180, 40)):
        a = on_head(th, 55 + (i % 2) * 18, 1.08)
        o = (a - HEAD_C).normalized()
        side = o.cross(V(0, 0, 1)).normalized()
        clump(r, m, [a, a + o * 0.5 + side * 0.3, a + o * 0.7 - side * 0.2 + V(0, 0, 0.15), a + o * 0.9 + side * 0.25 + V(0, 0, -0.2)], [0.35, 0.4, 0.32, 0.0])
    flare(r, m, 3, 0.9, 2, 28, 85)


def s_m_lowtail(r, m, t):
    scalp(r, m, -0.15); bangs(r, m, (-60, 60), 5, 1.4, 0.2, 7); side_locks(r, m, 2.4, 55, 0.3)
    tail(r, m, mat(TIE), NAPE + V(-0.25, 0, 0), 3.6, 0.42, V(-0.35, 0, 0))


def s_m_upswept(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-60, 60), 4, 0.9, 0.3, 12, sweep=-15)
    spikes(r, m, 9, 41, 1.0, 1.6, 0.55, V(-0.2, -0.9, 1.0), (25, 85))


def s_m_bald(r, m, t):
    pass


def s_f_twintails(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, n=5, length=1.1); side_locks(r, m, 1.4)
    for s in (-1, 1):
        base = V(-0.55, (HR.y - 0.17) * s, HEAD_C.z + 1.0)
        knot(r, t, base, 0.28)
        clump(r, m, [base, base + V(-0.3, 0.75 * s, 0.25), base + V(-0.4, 1.35 * s, -1.4), base + V(-0.2, 1.2 * s, -3.0), base + V(0.0, 0.85 * s, -4.0)], 0.55, 0.0, 14)


def s_f_long(r, m, t):
    scalp(r, m, -0.1); bangs(r, m); flare(r, m, 3, 1.3); side_locks(r, m, 2.6); back_fall(r, m, 5.0)


def s_f_ponytail(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-70, 70), 5, 1.15, 0.35, 3); side_locks(r, m, 1.3, 64, 0.24)
    tail(r, m, t, on_head(BACK, 55, 1.05), 4.6, 0.62, V(-0.7, 0, 0))


def s_f_bob(r, m, t):
    scalp(r, m, -0.55, 1.1); flare(r, m, 4, 1.0); bangs(r, m, (-60, 60), 5, 0.95, 0.2, 4); side_locks(r, m, 1.1, 70)
    back_fall(r, m, 1.0, 5, 120, 0.1); ahoge(r, m)


def s_f_braid(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-70, 70), 5, 1.1, 0.35, 5); flare(r, m, 2, 0.8, 4, 30, 100)
    a = on_head(-68, 10, 1.05)
    braid(r, m, t, [a, a + V(0.55, -0.45, -1.0), (1.2, -1.15, -2.4), (1.15, -1.0, -3.9)], 8, 0.3)


def s_f_parted(r, m, t):
    scalp(r, m, -0.1); parted(r, m, 3, 1.6); side_locks(r, m, 3.0, 60, 0.36); back_fall(r, m, 4.8)


def s_f_sideswept(r, m, t):
    scalp(r, m, -0.1); bangs(r, m, (-55, 75), 6, 1.4, 0.3, 14, sweep=-30); side_locks(r, m, 3.4, 60, 0.36); back_fall(r, m, 5.2)
    for z in (0.0, 0.35):
        finish(uvsphere(0.16, on_head(68, 38 + z * 40, 1.14), 4, (0.6, 1.6, 0.6)), r, t)


def s_f_eyebob(r, m, t):
    scalp(r, m, -0.5, 1.1); flare(r, m, 4, 0.95, 9); back_fall(r, m, 0.9, 5, 120, 0.1)
    bangs(r, m, (-75, 0), 4, 1.0, 0.2, 2); bangs(r, m, (10, 70), 3, 1.9, 0.15, 6, sweep=8)
    finish(uvsphere(0.18, on_head(-55, 52, 1.15), 4, (0.6, 1.7, 0.6)), r, t)


def s_f_sidelocks(r, m, t):
    scalp(r, m, -0.3); bangs(r, m, (-70, 70), 5, 1.05, 0.3, 10); flare(r, m, 3, 0.9, 5, 26, 100)
    for s in (-1, 1):
        a = on_head(60 * s, 35, 0.98)
        b = on_head(70 * s, -5, 1.14)
        end = b + V(0.35, 0.05 * s, -2.6)
        clump(r, m, [a, b, b + V(0.2, 0.1 * s, -1.3), end], [0.15, 0.32, 0.28, 0.22])
        knot(r, t, end, 0.2)
        clump(r, m, [end, end + V(0.02, 0, -0.6)], [0.2, 0.0], 0, 3)


def s_f_verylong(r, m, t):
    scalp(r, m, -0.1); bangs(r, m); side_locks(r, m, 3.6, 60, 0.34); back_fall(r, m, 6.8, 7, 160)
    for i, th in enumerate(range(100, 265, 22)):
        finish(uvsphere(0.24, on_head(th, 28, 1.14), 6, (1.3, 1.3, 1)), r, m)
    finish(uvsphere(0.18, on_head(-62, 48, 1.15), 4, (0.6, 1.4, 0.8)), r, t)


def s_f_updo(r, m, t):
    scalp(r, m, -0.15); bangs(r, m, (-70, 70), 5, 1.15, 0.3, 11); side_locks(r, m, 2.8, 60, 0.3)
    bun(r, m, on_head(BACK, 18, 1.15), 0.85, (0.75, 1.25, 0.9))
    clump(r, t, [on_head(BACK, 50, 1.2), on_head(BACK, 20, 1.6), on_head(BACK, -15, 1.25)], 0.09, 0.05, 4)


def s_f_tribraids(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-70, 70), 5, 1.1, 0.3, 15)
    braid(r, m, t, [on_head(BACK, 0, 1.05), (-1.7, 0, -1.4), (-1.35, 0, -4.6)], 9, 0.32)
    for s in (-1, 1):
        a = on_head(68 * s, 5, 1.08)
        braid(r, m, t, [a, a + V(0.45, 0.25 * s, -1.0), (1.2, 1.15 * s, -2.2), (1.15, 1.05 * s, -3.6)], 7, 0.28)


def s_f_bun(r, m, t):
    scalp(r, m, -0.2); bangs(r, m, (-70, 70), 5, 1.15, 0.3, 16); side_locks(r, m, 2.2, 58, 0.3)
    p = on_head(BACK, -5, 1.15)
    bun(r, m, p, 0.7, (0.8, 1.2, 0.9))
    for i in range(4):
        finish(uvsphere(0.2, p + V(-0.35, -0.55 + 0.37 * i, 0.15 * (-1) ** i), 6), r, m)
    bow(r, t, on_head(BACK, 32, 1.2), 0.5)


def s_f_wavy(r, m, t):
    scalp(r, m, -0.1); bangs(r, m, (-70, 70), 5, 1.15, 0.35, 17); back_fall(r, m, 6.2, 6, 150, 0.25, 9, 0.3)
    for s in (-1, 1):
        a, b = on_head(62 * s, 40, 0.98), on_head(70 * s, -5, 1.14)
        clump(r, m, [a, b, b + V(0.25, 0.3 * s, -0.9), b + V(0.3, -0.05 * s, -1.8), b + V(0.35, 0.25 * s, -2.7)], [0.15, 0.34, 0.3, 0.26, 0.0])
    bow(r, t, on_head(BACK, 45, 1.2), 0.6)


def s_f_clipbob(r, m, t):
    scalp(r, m, -0.35, 1.08); bangs(r, m, (-70, 70), 5, 1.05, 0.3, 18); flare(r, m, 2, 0.8, 2, 28, 80)
    bun(r, m, on_head(BACK, 30, 1.12), 0.6, (0.8, 1.3, 0.9))
    bow(r, t, on_head(BACK, 58, 1.22), 0.55)


STYLES = {k[2:]: v for k, v in globals().items() if k.startswith('s_m_') or k.startswith('s_f_')}


# ---------- rendering a row of 8 facings ----------
def copy_tree(root, k, R):
    """copy everything under root into a new root turned to facing k and shifted to cell k"""
    nr = bpy.data.objects.new(f'root{k}', None)
    bpy.context.scene.collection.objects.link(nr)
    for ob in list(root.children):
        c = ob.copy()  # shares the mesh, keeps the modifiers
        bpy.context.scene.collection.objects.link(c)
        c.parent = nr
    place(nr, k, R)
    return nr


def place(rt, k, R):
    rt.scale = (1, 1, ZSQUASH)
    rt.rotation_euler = (0, 0, -k * math.pi / 4)  # game facing angle theta -> Blender z rotation -theta
    rt.location = R * ((k - (DIRS - 1) / 2) * CELL_W)


def render_row(path, build):
    root = reset()
    R, U, F = cam_axes()
    holdouts = build(root)
    for ob in holdouts:
        ob.is_holdout = True
    roots = [root] + [copy_tree(root, k, R) for k in range(1, DIRS)]
    place(root, 0, R)
    co = bpy.context.scene.camera
    co.location = U * CELL_CY - F * 60
    co.data.ortho_scale = CELL_W * DIRS
    co.data.clip_end = 200
    sc = bpy.context.scene
    sc.render.resolution_x = int(CELL_W * DIRS * PXU)
    sc.render.resolution_y = int(CELL_H * PXU)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return roots


def build_body(g):
    def b(root):
        body(root, g)
        head(root)
        return []
    return b


def build_hair(sid):
    g = 'F' if sid.startswith('f_') else 'M'

    def b(root):
        hold = body(root, g) + head(root)
        m = mat(GREY, 1.0, True)
        STYLES[sid](root, m, mat(TIE))
        if sid != 'm_bald':
            shine(root, m)
        return hold
    return b


R_, U_, F_ = None, None, None
rows = []
if not ONLY:
    for g in ('F', 'M'):
        render_row(f'{OUT}/body_{g}.png', build_body(g))
for sid in STYLES:
    if ONLY and sid not in ONLY:
        continue
    render_row(f'{OUT}/hair_{sid}.png', build_hair(sid))

# where the ground point under the pawn lands in a cell (px from the cell's top-left)
R_, U_, F_ = cam_axes()
foot = V(0, 0, FOOT_Z * ZSQUASH)
anchor = [CELL_W * PXU / 2, (CELL_CY + CELL_H / 2 - U_.dot(foot)) * PXU]
head_top = V(0, 0, (HEAD_C.z + HR.z) * ZSQUASH)
meta = {
    'note': 'Generated by tools/blender/pawn_sheets.py. Each png is one row of 8 cells, facing k = 0..7 at game angle k*45 degrees.',
    'cell': [int(CELL_W * PXU), int(CELL_H * PXU)],
    'dirs': DIRS,
    'pxu': PXU,
    'footZ': FOOT_Z,
    'zsquash': ZSQUASH,
    'scale': 0.62,  # game draw scale of the sheet (12 px per unit in the sheet -> about 7.4 on screen)
    'anchor': [round(anchor[0], 1), round(anchor[1], 1)],
    'headTop': round((CELL_CY + CELL_H / 2 - U_.dot(head_top)) * PXU, 1),
    'greys': [48, 124, 188, 255],
    'styles': sorted(STYLES),
}
if not ONLY:
    with open(f'{OUT}/pawns.json', 'w') as f:
        json.dump(meta, f, indent=1)
print('ALL DONE', json.dumps(meta))
