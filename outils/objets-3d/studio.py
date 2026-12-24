# Outils communs des objets 3D de l'appli (nitro, cœur, cadres, bannières) : matières, formes, lumière, rendu. Voir LISEZMOI.md
import bpy, bmesh, math, os, sys, random, json, re
from mathutils import Vector, Euler, noise
ICI=os.path.dirname(os.path.abspath(__file__)); R=math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def srgb(h,a=1): return tuple(((int(h[i:i+2],16)/255+.055)/1.055)**2.4 if int(h[i:i+2],16)/255>.04045 else int(h[i:i+2],16)/255/12.92 for i in (1,3,5))+(a,)
def mat(n,c="#ffffff",e=None,f=0,**k):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value=srgb(c)
    if e: b.inputs["Emission Color"].default_value=srgb(e); b.inputs["Emission Strength"].default_value=f
    for x,v in k.items(): b.inputs[{"metal":"Metallic","rug":"Roughness","verni":"Coat Weight","vernirug":"Coat Roughness","trans":"Transmission Weight","ior":"IOR","sss":"Subsurface Weight","alpha":"Alpha","film":"Thin Film Thickness","spec":"Specular IOR Level","aniso":"Anisotropic"}[x]].default_value=v
    return m
def N(m,k,**p):
    n=m.node_tree.nodes.new(k)
    for a,v in p.items(): setattr(n,a,v)
    return n
def L(m,a,b): m.node_tree.links.new(a,b)
def B(m): return m.node_tree.nodes["Principled BSDF"]
def rampe(m,entree,arrets,sortie=None):
    r=N(m,"ShaderNodeValToRGB"); el=r.color_ramp.elements; el[0].position,el[0].color=arrets[0][0],srgb(arrets[0][1]); el[1].position,el[1].color=arrets[-1][0],srgb(arrets[-1][1])
    for p,c in arrets[1:-1]: x=el.new(p); x.color=srgb(c)
    L(m,entree,r.inputs[0])
    if sortie: L(m,r.outputs[0],sortie)
    return r
def bruit(m,ech=4,det=8,rug=.55,dist=0,coord="Object",vec=None):
    t=N(m,"ShaderNodeTexCoord"); n=N(m,"ShaderNodeTexNoise"); n.inputs["Scale"].default_value=ech; n.inputs["Detail"].default_value=det; n.inputs["Roughness"].default_value=rug; n.inputs["Distortion"].default_value=dist
    L(m,vec or t.outputs[coord],n.inputs["Vector"]); return n
def relief(m,h,force=.3,d=.02,apres=None):
    b=N(m,"ShaderNodeBump"); b.inputs["Strength"].default_value=force; b.inputs["Distance"].default_value=d; L(m,h,b.inputs["Height"])
    if apres: L(m,apres.outputs[0],b.inputs["Normal"])
    L(m,b.outputs[0],B(m).inputs["Normal"]); return b
def pose(o,m=None,parent=None,loc=None,rot=None,ech=None,lisse=True):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if parent: o.parent=parent
    if loc: o.location=loc
    if rot: o.rotation_euler=[R(x) for x in rot]
    if ech is not None: o.scale=(ech,)*3 if isinstance(ech,(int,float)) else ech
    if lisse and o.type=="MESH":
        for p in o.data.polygons: p.use_smooth=True
    return o
def vide(parent=None,loc=(0,0,0),rot=(0,0,0)):
    e=bpy.data.objects.new("g",None); sc.collection.objects.link(e); return pose(e,None,parent,loc,rot)
def maille(nom,bm):
    me=bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(nom,me); sc.collection.objects.link(o); return o
def tour(profil,seg=64,nom="tour"):
    """solide de révolution autour de Z : profil = [(rayon, z)]"""
    bm=bmesh.new(); vs=[bm.verts.new((max(r,1e-4),0,z)) for r,z in profil]; es=[bm.edges.new((a,b)) for a,b in zip(vs,vs[1:])]
    bmesh.ops.spin(bm,geom=vs+es,cent=(0,0,0),axis=(0,0,1),angle=2*math.pi,steps=seg,use_merge=True); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=2e-4); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); return maille(nom,bm)
def arrondi(o,l=.02,s=3,angle=35):
    b=o.modifiers.new("b","BEVEL"); b.width=l; b.segments=s; b.limit_method="ANGLE"; b.angle_limit=R(angle); w=o.modifiers.new("w","WEIGHTED_NORMAL"); w.keep_sharp=True; return o
def cube(d=(1,1,1),b=.03,s=3):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.scale=d; bpy.ops.object.transform_apply(scale=True); return arrondi(o,b,s) if b else o
def cyl(r=1,h=1,seg=48,b=.02): bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,vertices=seg); o=bpy.context.object; return arrondi(o,b) if b else o
def sphere(r=1,s=48): bpy.ops.mesh.primitive_uv_sphere_add(radius=r,segments=s,ring_count=s//2); return bpy.context.object
def tore(R_=1,r=.1,a=96,b=24): bpy.ops.mesh.primitive_torus_add(major_radius=R_,minor_radius=r,major_segments=a,minor_segments=b); return bpy.context.object
def dalle(poly,z0,z1,b=.03,trous=()):
    """forme plate extrudée (contour + trous), arêtes arrondies"""
    c=bpy.data.curves.new("c","CURVE"); c.dimensions="2D"; c.fill_mode="BOTH"; c.extrude=max(1e-4,(z1-z0)/2-b); c.bevel_depth=b; c.bevel_resolution=4; c.offset=-b
    for pts in (poly,*trous):
        s=c.splines.new("POLY"); s.points.add(len(pts)-1); s.use_cyclic_u=True
        for p,(x,y) in zip(s.points,pts): p.co=(x,y,0,1)
    o=bpy.data.objects.new("dalle",c); sc.collection.objects.link(o); o.location.z=(z0+z1)/2; return o
def en_maille(o):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.convert(target="MESH"); return bpy.context.object
def texte(t,taille=1,ep=.1,b=.02,police=None):
    c=bpy.data.curves.new("t","FONT"); c.body=t; c.size=taille; c.extrude=ep; c.bevel_depth=b; c.bevel_resolution=4; c.align_x="CENTER"; c.align_y="CENTER"
    if police: c.font=bpy.data.fonts.load(police)
    o=bpy.data.objects.new("t",c); sc.collection.objects.link(o); return o
def zone(loc,taille,force,c="#ffffff",ty=None,vers=(0,0,0)):
    l=bpy.data.lights.new("a","AREA"); l.shape="RECTANGLE"; l.size=taille; l.size_y=ty or taille; l.energy=force; l.color=srgb(c)[:3]; o=bpy.data.objects.new("a",l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(vers)-Vector(loc)).to_track_quat("-Z","Y").to_euler(); return o
def point(loc,force,c="#ffffff",r=.1):
    l=bpy.data.lights.new("p","POINT"); l.energy=force; l.color=srgb(c)[:3]; l.shadow_soft_size=r; o=bpy.data.objects.new("p",l); sc.collection.objects.link(o); o.location=loc; return o
def monde(force=.8,rot=0,couleur=None,hdr="studio.exr"):
    w=bpy.data.worlds.new("m"); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes["Background"]; bg.inputs[1].default_value=force
    if couleur: bg.inputs[0].default_value=srgb(couleur); return w
    e=w.node_tree.nodes.new("ShaderNodeTexEnvironment"); e.image=bpy.data.images.load(os.path.join(bpy.utils.resource_path("LOCAL"),"datafiles","studiolights","world",hdr)); mp=w.node_tree.nodes.new("ShaderNodeMapping"); co=w.node_tree.nodes.new("ShaderNodeTexCoord")
    w.node_tree.links.new(co.outputs["Generated"],mp.inputs[0]); w.node_tree.links.new(mp.outputs[0],e.inputs[0]); w.node_tree.links.new(e.outputs[0],bg.inputs[0]); mp.inputs["Rotation"].default_value=(R(-90),0,R(rot)); return w
def degrade(arrets,force=1,axe=2):
    """ciel en dégradé, du bas (0) vers le haut (1) de l'axe choisi : ce que reflètent les métaux et les vernis"""
    w=bpy.data.worlds.new("m"); sc.world=w; w.use_nodes=True; nt=w.node_tree; bg=nt.nodes["Background"]; bg.inputs[1].default_value=force
    c=nt.nodes.new("ShaderNodeTexCoord"); s=nt.nodes.new("ShaderNodeSeparateXYZ"); m=nt.nodes.new("ShaderNodeMapRange"); m.inputs["From Min"].default_value=-1; r=nt.nodes.new("ShaderNodeValToRGB"); el=r.color_ramp.elements; el[0].position,el[0].color=arrets[0][0],srgb(arrets[0][1]); el[1].position,el[1].color=arrets[-1][0],srgb(arrets[-1][1])
    for p,k in arrets[1:-1]: x=el.new(p); x.color=srgb(k)
    nt.links.new(c.outputs["Generated"],s.inputs[0]); nt.links.new(s.outputs[axe],m.inputs[0]); nt.links.new(m.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],bg.inputs[0]); return w
def camera(loc=(0,0,6.5),vers=(0,0,0),fov=30,flou=None):
    d=bpy.data.cameras.new("c"); d.lens_unit="FOV"; d.angle=R(fov); o=bpy.data.objects.new("c",d); sc.collection.objects.link(o); sc.camera=o; o.location=loc; o.rotation_euler=(Vector(vers)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    if flou: d.dof.use_dof=True; d.dof.focus_distance=flou[0]; d.dof.aperture_fstop=flou[1]
    return o
def moteur(w,h,spp=96,transparent=True,vue="Khronos PBR Neutral",expo=0,vol=False):
    sc.render.engine="CYCLES"; cp=bpy.context.preferences.addons["cycles"].preferences; cp.compute_device_type="METAL"; cp.get_devices()
    for d in cp.devices: d.use=True
    c=sc.cycles; c.device="GPU"; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.02; c.use_denoising=True; c.denoiser="OPENIMAGEDENOISE"; c.denoising_use_gpu=True; c.denoising_prefilter="FAST"; c.denoising_quality="BALANCED"; c.max_bounces=10; c.transmission_bounces=8; c.transparent_max_bounces=12; c.sample_clamp_indirect=6; c.caustics_reflective=c.caustics_refractive=False
    sc.render.resolution_x,sc.render.resolution_y=w,h; sc.render.film_transparent=transparent; sc.view_settings.view_transform=vue; sc.view_settings.exposure=expo; i=sc.render.image_settings; i.file_format="PNG"; i.color_mode="RGBA" if transparent else "RGB"; sc.render.use_persistent_data=True
def rendu(f): sc.render.filepath=os.path.abspath(f); bpy.ops.render.render(write_still=True)
# ---------- mouvement : chaque scène inscrit des fonctions f(t), t de 0 à 1, et la boucle se referme sur elle-même ----------
ANIMS=[]; PI2=2*math.pi
def anime(f): ANIMS.append(f); return f
def onde(t,k=1,p=0): return math.sin(PI2*(k*t+p))
def cle(t,pts):
    """valeur entre des images clés [(instant, valeur)…], départs et arrivées adoucis, en boucle"""
    t%=1; pts=sorted(pts); pts=[(pts[-1][0]-1,pts[-1][1])]+pts+[(pts[0][0]+1,pts[0][1])]
    for (a,x),(b,y) in zip(pts,pts[1:]):
        if a<=t<=b: u=(t-a)/max(1e-6,b-a); u=u*u*(3-2*u); return x+(y-x)*u
def coup(t,quand,duree=.12):
    """0 → 1 → 0, bref, à l'instant voulu (un appui, un battement)"""
    u=((t-quand)%1)/duree; return math.sin(math.pi*u)**2 if u<1 else 0
def saut(t,quand,duree=.25):
    """(hauteur 0-1, écrasement) d'un saut avec élan et réception"""
    u=((t-quand)%1)/duree
    if u>=1.35: return 0,0
    if u<.18: return 0,.16*math.sin(math.pi*u/.36)
    if u<1: x=(u-.18)/.82; return 4*x*(1-x),.16-.3*x if x<.5 else -.04
    return 0,.15*math.sin(math.pi*(u-1)/.35)
def matieres(nom): return [m for m in bpy.data.materials if m.name.split(".")[0]==nom]
def objets(nom): return [o for o in sc.collection.objects if o.type in("MESH","CURVE") and o.data.materials and o.data.materials[0] and o.data.materials[0].name.split(".")[0]==nom and abs(o.location.y+60)>1]
def copies(o): return [k for k in sc.collection.objects if k.data==o.data and k!=o]
def lampes(): return [o for o in sc.collection.objects if o.type=="LIGHT"]
def enfants(g): return [o for o in sc.collection.objects if o.parent==g]
def force(m,x): B(m).inputs["Emission Strength"].default_value=x
def eclat(m): return B(m).inputs["Emission Strength"].default_value
def plus(m,sock):
    """ajoute un décalage réglable devant une entrée déjà branchée (nombre ou vecteur)"""
    src=sock.links[0].from_socket; v=sock.type=="VECTOR"; a=N(m,"ShaderNodeVectorMath" if v else "ShaderNodeMath",operation="ADD"); L(m,src,a.inputs[0]); L(m,a.outputs[0],sock); a.inputs[1].default_value=(0,0,0) if v else 0; return a.inputs[1]
def pivot(g,l=None,loc=(0,0,0)):
    """glisse un axe entre un groupe et ses enfants, pour les bouger ensemble"""
    l=enfants(g) if l is None else l; h=vide(g,loc)
    for o in l: o.parent=h; o.location-=Vector(loc)
    return h
def penche(objs,deg,vit=1):
    """herbes et fougères : elles se balancent autour de leur pied"""
    d=[(o,Vector(o.data.splines[0].points[0].co[:3]),i*.37%1) for i,o in enumerate(objs)]
    def f(t):
        for o,p,h in d: e=Euler((0,R(deg)*onde(t,vit,h*.5+p.x*.08),R(deg)*.6*onde(t,vit,h))); o.rotation_euler=e; o.location=p-e.to_matrix()@p
    anime(f)
def joue(dossier,n,raccord=0):
    """n images de la boucle (+ quelques-unes en plus quand la scène avance sans revenir : elles se fondent avec le début)"""
    os.makedirs(dossier,exist_ok=True)
    for i in range(n+raccord):
        f=f"{dossier}/{i:04d}.png"
        if os.path.exists(f): continue
        for a in ANIMS: a(i/n)
        rendu(f)
def args(): return sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
