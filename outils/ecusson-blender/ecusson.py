# Écusson Klutchy dans Blender : un vrai pin's émaillé.
# Même dessin que le logo (forme, K, liseré et billes lus dans hf-ecusson/.../ecusson3d.js),
# mais fabriqué comme un pin's : socle en métal doré, bord en relief, émail jaune coulé
# dans la cuvette, K en laque noire posé dessus, billes noires serties.
#
# Image fixe :  blender -b -P ecusson.py -- --still sortie.png
# Intro :       blender -b -P ecusson.py -- --intro dossier/   (images PNG, voir LISEZMOI.md)
import bpy, bmesh, json, math, os, re, sys
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default

ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ICI, "..", "..", "hf-ecusson", "ecusson-detoure", "assets", "ecusson3d.js")
GEO = json.loads(re.search(r"export const GEO = (\{.*?\});\n", open(SRC).read(), re.S).group(1))

# ---------------------------------------------------------------- géométrie
P = lambda p: ((p[0] - 128) / 100, (128 - p[1]) / 100)
xs = [P(p)[0] for p in GEO["ecu"]]; ys = [P(p)[1] for p in GEO["ecu"]]
CX, CY = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
Q = lambda p: (P(p)[0] - CX, P(p)[1] - CY)

def inset(poly, d):
    """Décale un polygone convexe vers l'intérieur de d (bords parallèles, coins en onglet)."""
    n = len(poly); area = sum(poly[i][0]*poly[(i+1)%n][1] - poly[(i+1)%n][0]*poly[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    lines = []
    for i in range(n):
        a, b = Vector(poly[i]), Vector(poly[(i+1)%n]); t = (b - a).normalized()
        nrm = Vector((-t.y, t.x)) * s
        lines.append((a + nrm*d, t))
    out = []
    for i in range(n):
        (p1, t1), (p2, t2) = lines[i-1], lines[i]
        den = t1.x*t2.y - t1.y*t2.x
        u = ((p2 - p1).x*t2.y - (p2 - p1).y*t2.x) / den
        out.append(tuple(p1 + t1*u))
    return out

def prism(name, polys, z0, z1, bevel=0.0, segs=4):
    """Prisme droit à partir d'un ou plusieurs contours (le 2e et suivants = trous), arêtes arrondies."""
    bm = bmesh.new()
    loops = []
    for poly in polys:
        vs = [bm.verts.new((x, y, z0)) for x, y in poly]
        loops.append(vs)
    for vs in loops:
        for i in range(len(vs)): bm.edges.new((vs[i], vs[(i+1) % len(vs)]))
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=bm.edges[:])
    bot = bm.faces[:]
    r = bmesh.ops.extrude_face_region(bm, geom=bot)
    up = [v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=up, vec=(0, 0, z1 - z0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel > 0:
        # seulement les arêtes du dessus qui touchent un flanc (pas celles des triangles du dessus)
        top = [e for e in bm.edges if all(abs(v.co.z - z1) < 1e-6 for v in e.verts)
               and any(abs(f.normal.z) < .5 for f in e.link_faces)]
        bmesh.ops.bevel(bm, geom=top, offset=bevel, segments=segs, profile=.5, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new("lisse", "WEIGHTED_NORMAL"); mod.keep_sharp = True
    return ob

# ---------------------------------------------------------------- scène
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# matières
def principled(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items(): b.inputs[k].default_value = v
    return m, b
srgb = lambda h, a=1: tuple(((int(h[i:i+2], 16)/255 + .055)/1.055)**2.4 if int(h[i:i+2], 16)/255 > .04045 else int(h[i:i+2], 16)/255/12.92 for i in (1, 3, 5)) + (a,)

# métal doré du socle et du bord (laiton doré, brossé très finement)
OR, orb = principled("or", **{"Base Color": srgb("#e8b53a"), "Metallic": 1.0, "Roughness": .2, "Anisotropic": .35})
# émail jaune : légère translucidité et vernis épais, avec une peau d'orange à peine visible
EMAIL, emb = principled("email", **{"Base Color": srgb("#ffd23f"), "Roughness": .45, "Subsurface Weight": .15,
                                    "Subsurface Radius": (.4, .25, .05), "Subsurface Scale": .02,
                                    "Coat Weight": 1.0, "Coat Roughness": .04, "Coat IOR": 1.5})
nt = EMAIL.node_tree
nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 38; nz.inputs["Detail"].default_value = 2
bmp = nt.nodes.new("ShaderNodeBump"); bmp.inputs["Strength"].default_value = .025
nt.links.new(nz.outputs["Fac"], bmp.inputs["Height"]); nt.links.new(bmp.outputs["Normal"], emb.inputs["Coat Normal"])
# laque noire du K et des billes
LAQUE, _ = principled("laque", **{"Base Color": srgb("#060607"), "Roughness": .3, "Coat Weight": 1.0, "Coat Roughness": .015})
# liseré brun sous le K
BRUN, _ = principled("brun", **{"Base Color": srgb("#5a3a10"), "Metallic": .7, "Roughness": .32})

# --- remplissage de l'émail (intro) : un front qui monte en biais, comme le bouton Hype
fill = nt.nodes.new("ShaderNodeValue"); fill.name = "niveau"; fill.outputs[0].default_value = 1.2
tc = nt.nodes.new("ShaderNodeTexCoord")
dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"; dot.inputs[1].default_value = (.35, .94, 0)
nt.links.new(tc.outputs["Object"], dot.inputs[0])
mapr = nt.nodes.new("ShaderNodeMapRange"); mapr.inputs["From Min"].default_value = -1.1; mapr.inputs["From Max"].default_value = 1.1
nt.links.new(dot.outputs["Value"], mapr.inputs["Value"])
cmp = nt.nodes.new("ShaderNodeMath"); cmp.operation = "LESS_THAN"
nt.links.new(mapr.outputs["Result"], cmp.inputs[0]); nt.links.new(fill.outputs[0], cmp.inputs[1])
tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mixs = nt.nodes.new("ShaderNodeMixShader")
out = nt.nodes["Material Output"]
nt.links.new(cmp.outputs[0], mixs.inputs[0]); nt.links.new(tr.outputs[0], mixs.inputs[1]); nt.links.new(emb.outputs[0], mixs.inputs[2])
nt.links.new(mixs.outputs[0], out.inputs["Surface"])

# pièces
SH = [Q(p) for p in GEO["ecu"]]
RIM = .032                       # largeur du bord en métal
LAITON, _ = principled("laiton", **{"Base Color": srgb("#6e5320"), "Metallic": 1.0, "Roughness": .42})
socle = prism("socle", [SH], -.10, .07, bevel=.025); socle.data.materials.append(LAITON)
bord  = prism("bord", [SH, inset(SH, RIM)], .07, .125, bevel=.012, segs=3); bord.data.materials.append(OR)
email = prism("email", [inset(SH, RIM - .002)], .06, .112); email.data.materials.append(EMAIL)

kpiv = bpy.data.objects.new("K_pivot", None); sc.collection.objects.link(kpiv)
lis = prism("liseré", [[Q(p) for p in GEO["k_contour"]]], .11, .122, bevel=.004, segs=2); lis.data.materials.append(BRUN)
K   = prism("K", [[Q(p) for p in GEO["k"]]], .11, .21, bevel=.022, segs=5); K.data.materials.append(LAQUE)
lis.parent = kpiv; K.parent = kpiv

billes = []
for i, (x, y, r) in enumerate(GEO["points"]):
    bx, by = Q((x, y))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(bx, by, .112))
    b = bpy.context.object; b.name = f"bille{i:02d}"
    s = r / 100 * 1.05; b.scale = (s, s, s * .55); b.data.materials.append(LAQUE)
    bpy.ops.object.shade_smooth(); billes.append(b)

badge = bpy.data.objects.new("badge", None); sc.collection.objects.link(badge)
for o in [socle, bord, email, kpiv] + billes: o.parent = badge

# ---------------------------------------------------------------- lumière : studio sombre, boîtes à lumière longues
LUM = float(arg("--lum", .22))   # réglage global de la lumière
def area(name, loc, size, power, color=(1, 1, 1), shape="RECTANGLE", sy=None):
    l = bpy.data.lights.new(name, "AREA"); l.shape = shape; l.size = size; l.size_y = sy or size
    l.energy = power * LUM; l.color = color
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc
    d = Vector((0, 0, 0)) - Vector(loc); o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return o
area("bande_gauche", (-3.2, 2.2, 3.6), .6, 900, sy=5)          # la longue bande blanche en haut à gauche (comme le logo)
area("dessus", (0, 4.5, 2.2), 4, 260)
area("droite", (3.4, -.4, 2.6), .5, 380, sy=4)
area("rebond_jaune", (0, -3.4, 1.6), 3, 120, color=(1, .82, .35), sy=1.2)
balai = area("balai", (-6, 1.5, 3), .25, 1400, sy=6)                # la bande qui passe pour le poli (intro)

w = bpy.data.worlds.new("monde"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (.004, .004, .005, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 1

cam_d = bpy.data.cameras.new("cam"); cam_d.lens_unit = "FOV"; cam_d.angle = math.radians(30)
cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, 0, 6.5)

# ---------------------------------------------------------------- rendu
sc.render.engine = "CYCLES"
cp = bpy.context.preferences.addons["cycles"].preferences
try:
    cp.compute_device_type = "METAL"; cp.get_devices()
    for d in cp.devices: d.use = True
    sc.cycles.device = "GPU"
except Exception as e:
    print("GPU indisponible :", e)
sc.cycles.samples = int(arg("--samples", 160))
sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 8; sc.cycles.transparent_max_bounces = 8
sc.view_settings.view_transform = arg("--vue", "Standard")
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"

if "--still" in ARGS:
    size = int(arg("--size", 1024))
    sc.render.resolution_x = int(arg("--w", size)); sc.render.resolution_y = int(arg("--h", size))
    # même cadrage que les images du logo (hf-ecusson) : champ vertical de 30°, et décalage pour le logo complet
    cam_d.sensor_fit = "VERTICAL"; cam_d.angle_y = math.radians(30)
    cam_d.shift_x = float(arg("--shiftx", 0))
    badge.rotation_euler = (0, 0, 0)
    cam.location = (0, 0, float(arg("--cam", 4.6)))
    sc.render.filepath = os.path.abspath(arg("--still"))
    bpy.ops.render.render(write_still=True)

if "--pieces" in ARGS:
    # l'ouverture de l'appli : trois images transparentes au même cadrage, animées dans l'appli (js/ouverture.js).
    # creux = le pin's sans son K (il reste l'empreinte), k = le K seul, complet = le pin's fini.
    size = int(arg("--size", 720)); sc.render.resolution_x = sc.render.resolution_y = size
    cam.location = (0, 0, float(arg("--cam", 4.9))); dossier = os.path.abspath(arg("--pieces")); os.makedirs(dossier, exist_ok=True)
    autres = [socle, bord, email, lis] + billes
    for nom in ("creux", "k", "complet"):
        K.hide_render = nom == "creux"
        for o in autres: o.visible_camera = nom != "k"      # invisibles, mais ils éclairent encore le K par reflet
        sc.render.filepath = os.path.join(dossier, nom + ".png"); bpy.ops.render.render(write_still=True)
    d = 2 * (cam.location.z - .125) * math.tan(math.radians(15))
    print("CONTOUR", [(round(x / d, 4), round(-y / d, 4)) for x, y in SH])   # en largeurs d'image, depuis le centre

if "--intro" in ARGS:
    # 4,4 s à 30 images/s, carré (l'appli l'affiche dans un carré sur fond noir)
    FPS, N = 30, 132
    size = int(arg("--size", 720))
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.fps = FPS; sc.frame_start, sc.frame_end = 1, N
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .45
    cam.location = (0, 0, 6.6)
    f = lambda t: 1 + round(t * FPS)
    def key(ob, path, t, val, interp="BEZIER"):
        setattr(ob, path, val) if not isinstance(val, tuple) else setattr(ob, path, val)
        ob.keyframe_insert(path, frame=f(t))
        for fc in (ob.animation_data.action.fcurves if hasattr(ob.animation_data.action, "fcurves") else []):
            for kp in fc.keyframe_points:
                if kp.co.x == f(t): kp.interpolation = interp

    # 1. le pin's nu (métal doré, cuvette vide) tombe et se pose de face, avec un petit rebond
    key(badge, "location", 0.0, (0, 3.2, 0)); key(badge, "rotation_euler", 0.0, (.5, -.9, .12))
    key(badge, "location", .5, (0, 0, 0), "LINEAR")
    key(badge, "rotation_euler", .5, (.04, -.05, 0))
    key(badge, "location", .62, (0, .07, 0)); key(badge, "location", .76, (0, 0, 0))
    key(badge, "rotation_euler", .9, (0, 0, 0))
    # 2. l'émail est coulé : il monte en biais dans la cuvette
    fill.outputs[0].default_value = 0; fill.outputs[0].keyframe_insert("default_value", frame=f(.65))
    fill.outputs[0].default_value = 1.05; fill.outputs[0].keyframe_insert("default_value", frame=f(1.45))
    # 3. le K tombe dedans et s'enfonce (secousse)
    for o in (K, lis):
        o.hide_render = True; o.keyframe_insert("hide_render", frame=1)
        o.hide_render = False; o.keyframe_insert("hide_render", frame=f(1.4))
    key(kpiv, "location", 0, (0, 2.6, 1.2)); key(kpiv, "scale", 0, (1.12, 1.12, 1))
    key(kpiv, "location", 1.4, (0, 2.6, 1.2), "LINEAR"); key(kpiv, "rotation_euler", 1.4, (-.35, 0, .08))
    key(kpiv, "rotation_euler", 1.72, (0, 0, 0))
    key(kpiv, "location", 1.72, (0, 0, -.012), "LINEAR"); key(kpiv, "scale", 1.72, (1, 1, 1))
    key(kpiv, "location", 1.86, (0, 0, 0))
    key(badge, "location", 1.72, (0, 0, 0)); key(badge, "location", 1.76, (0, -.04, -.03)); key(badge, "location", 1.95, (0, 0, 0))
    # 4. les billes sont serties une à une, depuis le K vers le bord
    kc = Vector((-.25, .05))
    d = [ (Vector(b.location[:2]) - kc).length for b in billes ]
    dmin, dmax = min(d), max(d)
    for b, di in zip(billes, d):
        t0 = 1.9 + (di - dmin) / (dmax - dmin) * .55
        s = tuple(b.scale)
        b.scale = (0, 0, 0); b.keyframe_insert("scale", frame=1); b.keyframe_insert("scale", frame=f(t0))
        b.scale = (s[0]*1.3, s[1]*1.3, s[2]*1.3); b.keyframe_insert("scale", frame=f(t0) + 3)
        b.scale = s; b.keyframe_insert("scale", frame=f(t0) + 6)
    # 5. le poli : une bande de lumière passe une fois sur le vernis
    balai.location = (-6, 1.5, 3); balai.keyframe_insert("location", frame=f(2.6))
    balai.location = (6, 1.5, 3); balai.keyframe_insert("location", frame=f(3.5))
    balai.data.energy = 0; balai.data.keyframe_insert("energy", frame=f(2.5)); balai.data.keyframe_insert("energy", frame=f(3.6))
    balai.data.energy = 1400 * LUM; balai.data.keyframe_insert("energy", frame=f(2.62)); balai.data.keyframe_insert("energy", frame=f(3.48))
    # 6. léger recul de la caméra jusqu'à la fin, pour que l'image ne soit jamais figée
    cam.location = (0, 0, 6.6); cam.keyframe_insert("location", frame=1)
    cam.location = (0, 0, 6.2); cam.keyframe_insert("location", frame=N)

    os.makedirs(arg("--intro"), exist_ok=True)
    sc.render.filepath = os.path.join(os.path.abspath(arg("--intro")), "f_")
    if "--frames" in ARGS:
        a, b = map(int, arg("--frames").split("-")); sc.frame_start, sc.frame_end = a, b
    bpy.ops.render.render(animation=True)

if "--court" in ARGS:
    # l'écusson de chaque ouverture : 1,5 s, déjà fini. Il se pose de face, une bande de lumière passe sur le vernis.
    FPS, N = 30, 45
    size = int(arg("--size", 480))
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.fps = FPS; sc.frame_start, sc.frame_end = 1, N
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .4
    f = lambda t: 1 + round(t * FPS)
    cam.location = (0, 0, float(arg("--cam", 4.9)))
    badge.rotation_euler = (.32, -.26, .04); badge.scale = (.86, .86, .86); badge.location = (0, -.08, 0)
    for p in ("rotation_euler", "scale", "location"): badge.keyframe_insert(p, frame=1)
    badge.rotation_euler = (0, 0, 0); badge.scale = (1, 1, 1); badge.location = (0, 0, 0)
    for p in ("rotation_euler", "scale", "location"): badge.keyframe_insert(p, frame=f(.62))
    balai.location = (-6, 1.5, 3); balai.keyframe_insert("location", frame=f(.35))
    balai.location = (6, 1.5, 3); balai.keyframe_insert("location", frame=f(1.15))
    balai.data.energy = 0; balai.data.keyframe_insert("energy", frame=f(.3)); balai.data.keyframe_insert("energy", frame=f(1.2))
    balai.data.energy = 1400 * LUM; balai.data.keyframe_insert("energy", frame=f(.4)); balai.data.keyframe_insert("energy", frame=f(1.1))
    os.makedirs(arg("--court"), exist_ok=True)
    sc.render.filepath = os.path.join(os.path.abspath(arg("--court")), "f_")
    bpy.ops.render.render(animation=True)

if "--connexion" in ARGS:
    # l'écran de connexion : boucle de 5 s, 800×600 (l'appli la recadre en « cover »). L'écusson est posé de face ;
    # une pichenette le fait sauter vers nous en faisant un tour complet sur lui-même, comme une pièce qu'on lance ;
    # il retombe de face avec un petit tassement, une bande de lumière passe sur le vernis, puis il reste immobile.
    FPS, N = 30, 150
    W = int(arg("--w", 800)); sc.render.resolution_x, sc.render.resolution_y = W, W * 3 // 4
    sc.render.fps = FPS; sc.frame_start, sc.frame_end = 1, N
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .5
    cam.location = (0, 0, float(arg("--cam", 11.5))); cam_d.shift_y = -.04
    po = lambda n: (lambda p: 1 - (1 - p) ** n)
    sine = lambda p: -(math.cos(math.pi * p) - 1) / 2
    def pose(t):
        z, rx, rz, sc_ = 0.0, 0.0, 0.0, 1.0
        if t < .22:                                    # il se tasse avant le saut
            p = po(3)(t / .22); z = -.12 * p; sc_ = 1 - .03 * p
        elif t < 1.0:                                  # le saut : un tour complet, vers la caméra
            p = (t - .22) / .78
            z = -.12 * (1 - p) + 6.2 * p * (1 - p); sc_ = .97 + .03 * p
            rx = -2 * math.pi * (.65 * p + .35 * sine(p)); rz = .16 * math.sin(math.pi * p)
        elif t < 1.6:                                  # il retombe de face, tassement puis petit rebond amorti
            u = t - 1.0
            z = -.06 * math.exp(-u * 9) * math.sin(min(u / .3, 1) * math.pi) if u < .3 else 0
            rx = .07 * math.exp(-u * 7) * math.sin(u * 2 * math.pi / .32)
            sc_ = 1 - .025 * math.exp(-u * 10) * math.sin(min(u / .2, 1) * math.pi)
        return z, rx, rz, sc_
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    for fr in range(1, N + 2):
        z, rx, rz, s_ = pose((fr - 1) / FPS)
        badge.location = (0, 0, z); badge.rotation_euler = (rx, 0, rz); badge.scale = (s_, s_, s_)
        for p_ in ("location", "rotation_euler", "scale"): badge.keyframe_insert(p_, frame=fr)
    f = lambda t: 1 + round(t * FPS)
    balai.location = (-6, 1.5, 3); balai.keyframe_insert("location", frame=f(1.35))
    balai.location = (6, 1.5, 3); balai.keyframe_insert("location", frame=f(2.15))
    balai.data.energy = 0; balai.data.keyframe_insert("energy", frame=f(1.3)); balai.data.keyframe_insert("energy", frame=f(2.2))
    balai.data.energy = 1400 * LUM; balai.data.keyframe_insert("energy", frame=f(1.4)); balai.data.keyframe_insert("energy", frame=f(2.1))
    os.makedirs(arg("--connexion"), exist_ok=True)
    sc.render.filepath = os.path.join(os.path.abspath(arg("--connexion")), "f_")
    if "--frames" in ARGS:
        a_, b_ = map(int, arg("--frames").split("-")); sc.frame_start, sc.frame_end = a_, b_
    bpy.ops.render.render(animation=True)

if "--tour" in ARGS:
    # l'écusson interactif de l'écran de connexion : un tour complet sur l'axe vertical, en 72 vues (5° chacune),
    # carrées, sans flou. L'appli les range dans une planche et affiche la vue qui suit le doigt (js/ecusson-tour.js).
    N = int(arg("--vues", 72))
    size = int(arg("--size", 300))
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.frame_start, sc.frame_end = 1, N
    cam.location = (0, 0, float(arg("--cam", 6.4)))
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    for i in range(N + 1):
        badge.rotation_euler = (0, 2 * math.pi * i / N, 0); badge.keyframe_insert("rotation_euler", frame=1 + i)
    os.makedirs(arg("--tour"), exist_ok=True)
    sc.render.filepath = os.path.join(os.path.abspath(arg("--tour")), "v_")
    if "--frames" in ARGS:
        a_, b_ = map(int, arg("--frames").split("-")); sc.frame_start, sc.frame_end = a_, b_
    bpy.ops.render.render(animation=True)

if "--blend" in ARGS:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg("--blend")))
