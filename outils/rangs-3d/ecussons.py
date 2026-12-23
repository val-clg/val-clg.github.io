# Écussons de rang (béton, métal bleu, verre violet, or holographique) : voir LISEZMOI.md
import bpy, bmesh, math, os, sys, random, glob
from mathutils import Vector, Euler
ICI=os.environ.get("RANGS_ICI") or os.path.dirname(os.path.abspath(__file__)); SRC=os.path.join(ICI,"../ecusson-blender/ecusson.py")
A=sys.argv[sys.argv.index("--")+1:]; QUI=A[0].split(","); SIZE=int(A[1]); SPP=A[2]; OUT=os.getcwd()
t=open(SRC).read(); a=t.index("# pièces"); b=t.index("# ---------------------------------------------------------------- lumière"); c=t.index('if "--still" in ARGS')
sys.argv=[sys.argv[0],"--","--samples",SPP]; __file__=SRC
exec(compile(t[:a]+t[b:c],SRC,"exec"))
for o in list(bpy.data.objects):
    if o.type=="LIGHT": bpy.data.objects.remove(o,do_unlink=True)
sc.view_settings.view_transform="Khronos PBR Neutral"; sc.view_settings.exposure=.05
sc.cycles.max_bounces=14; sc.cycles.transmission_bounces=12; sc.cycles.caustics_refractive=False; sc.cycles.caustics_reflective=False; sc.cycles.sample_clamp_indirect=6
SH=[Q(p) for p in GEO["ecu"]]; KP=[Q(p) for p in GEO["k"]]; KC=[Q(p) for p in GEO["k_contour"]]
# vraie lumière de studio (image HDR fournie avec Blender, libre de droits)
HD=os.path.join(bpy.utils.resource_path("LOCAL"),"datafiles","studiolights","world")
nt=w.node_tree; bg=nt.nodes["Background"]; env=nt.nodes.new("ShaderNodeTexEnvironment"); env.image=bpy.data.images.load(os.path.join(HD,"studio.exr")); mp=nt.nodes.new("ShaderNodeMapping"); co=nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(co.outputs["Generated"],mp.inputs[0]); nt.links.new(mp.outputs[0],env.inputs[0]); nt.links.new(env.outputs[0],bg.inputs[0]); mp.inputs["Rotation"].default_value=(math.radians(-90),0,math.radians(0)); bg.inputs[1].default_value=.8
LUM=1
def node(m,k): return m.node_tree.nodes.new(k)
def lien(m,a,b): m.node_tree.links.new(a,b)
def mat(n,c,**k): return principled(n,**{"Base Color":srgb(c),**k})
def pose(n,polys,z0,z1,m,bev,segs,g):
    o=prism(n,polys,z0,z1,bevel=bev,segs=segs); o.data.materials.append(m); o.parent=g; return o
hors=lambda p,d: inset(p,-d)
def dessous(o):  # arrondit aussi l'arrière
    return o

def beton():
    m,b=mat("beton","#7b7c7e",Roughness=.88); tc=node(m,"ShaderNodeTexCoord"); n1=node(m,"ShaderNodeTexNoise"); n1.inputs["Scale"].default_value=3.2; n1.inputs["Detail"].default_value=12; n1.inputs["Roughness"].default_value=.7
    n2=node(m,"ShaderNodeTexNoise"); n2.inputs["Scale"].default_value=70; n2.inputs["Detail"].default_value=6; v=node(m,"ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=15; r=node(m,"ShaderNodeValToRGB"); r.color_ramp.elements[0].position=.34; r.color_ramp.elements[0].color=srgb("#4c4d50"); r.color_ramp.elements[1].position=.66; r.color_ramp.elements[1].color=srgb("#a3a3a2")
    for x in (n1,n2,v): lien(m,tc.outputs["Object"],x.inputs["Vector"])
    lien(m,n1.outputs["Fac"],r.inputs[0]); trou=node(m,"ShaderNodeMapRange"); trou.inputs[1].default_value=.05; trou.inputs[2].default_value=.2; lien(m,v.outputs["Distance"],trou.inputs[0])
    mu=node(m,"ShaderNodeMix"); mu.data_type="RGBA"; mu.blend_type="MULTIPLY"; mu.inputs[0].default_value=.55; lien(m,r.outputs[0],mu.inputs[6]); lien(m,trou.outputs[0],mu.inputs[7]); lien(m,mu.outputs[2],b.inputs["Base Color"])
    b1=node(m,"ShaderNodeBump"); b1.inputs["Strength"].default_value=.5; b1.inputs["Distance"].default_value=.02; lien(m,trou.outputs[0],b1.inputs["Height"]); b2=node(m,"ShaderNodeBump"); b2.inputs["Strength"].default_value=.45; b2.inputs["Distance"].default_value=.012; lien(m,n2.outputs["Fac"],b2.inputs["Height"]); lien(m,b1.outputs[0],b2.inputs["Normal"]); lien(m,b2.outputs[0],b.inputs["Normal"]); return m
def brosse(n,c,rough=.28):
    m,b=mat(n,c,Metallic=1.,Roughness=rough); tc=node(m,"ShaderNodeTexCoord"); mpp=node(m,"ShaderNodeMapping"); mpp.inputs["Rotation"].default_value=(0,0,math.radians(-22)); mpp.inputs["Scale"].default_value=(2,160,2); nz=node(m,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=2; nz.inputs["Detail"].default_value=5
    lien(m,tc.outputs["Object"],mpp.inputs[0]); lien(m,mpp.outputs[0],nz.inputs["Vector"]); mr=node(m,"ShaderNodeMapRange"); mr.inputs[3].default_value=rough-.1; mr.inputs[4].default_value=rough+.14; lien(m,nz.outputs["Fac"],mr.inputs[0]); lien(m,mr.outputs[0],b.inputs["Roughness"])
    bp=node(m,"ShaderNodeBump"); bp.inputs["Strength"].default_value=.09; bp.inputs["Distance"].default_value=.01; lien(m,nz.outputs["Fac"],bp.inputs["Height"]); lien(m,bp.outputs[0],b.inputs["Normal"]); return m
def feuille():
    """or holographique : facettes qui accrochent chacune la lumière, reflet irisé selon l'angle"""
    m,b=mat("feuille","#ffcf3a",Metallic=1.,Roughness=.2); tc=node(m,"ShaderNodeTexCoord"); v=node(m,"ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value=5.5; lien(m,tc.outputs["Object"],v.inputs["Vector"])
    ge=node(m,"ShaderNodeNewGeometry"); sub=node(m,"ShaderNodeVectorMath"); sub.operation="SUBTRACT"; sub.inputs[1].default_value=(.5,.5,.5); lien(m,v.outputs["Color"],sub.inputs[0]); sca=node(m,"ShaderNodeVectorMath"); sca.operation="SCALE"; sca.inputs["Scale"].default_value=.2; lien(m,sub.outputs[0],sca.inputs[0]); ad=node(m,"ShaderNodeVectorMath"); ad.operation="ADD"; lien(m,ge.outputs["Normal"],ad.inputs[0]); lien(m,sca.outputs[0],ad.inputs[1]); no=node(m,"ShaderNodeVectorMath"); no.operation="NORMALIZE"; lien(m,ad.outputs[0],no.inputs[0]); lien(m,no.outputs[0],b.inputs["Normal"])
    # la teinte tourne avec la position en biais et la facette
    d=node(m,"ShaderNodeVectorMath"); d.operation="DOT_PRODUCT"; d.inputs[1].default_value=(.35,.75,0); lien(m,tc.outputs["Object"],d.inputs[0]); s1=node(m,"ShaderNodeSeparateColor"); lien(m,v.outputs["Color"],s1.inputs[0]); ma=node(m,"ShaderNodeMath"); ma.operation="MULTIPLY_ADD"; ma.inputs[1].default_value=.35; lien(m,s1.outputs[0],ma.inputs[0]); lien(m,d.outputs["Value"],ma.inputs[2]); fr=node(m,"ShaderNodeMath"); fr.operation="FRACT"; lien(m,ma.outputs[0],fr.inputs[0])
    r=node(m,"ShaderNodeValToRGB"); el=r.color_ramp.elements; el[0].position=0; el[0].color=srgb("#ffc62e"); el[1].position=1; el[1].color=srgb("#ffc62e")
    for p,c in ((.3,"#ffe07a"),(.58,"#ffc62e"),(.66,"#ff7fb0"),(.74,"#b48bff"),(.82,"#5fd0ff"),(.9,"#ffe07a")): x=el.new(p); x.color=srgb(c)
    lien(m,fr.outputs[0],r.inputs[0]); lien(m,r.outputs[0],b.inputs["Base Color"]); return m
def verre(n,teinte,dens,rough=.0):
    m,b=mat(n,"#ffffff",Roughness=rough,**{"Transmission Weight":1.,"IOR":1.47}); ab=node(m,"ShaderNodeVolumeAbsorption"); ab.inputs["Color"].default_value=srgb(teinte); ab.inputs["Density"].default_value=dens; lien(m,ab.outputs[0],m.node_tree.nodes["Material Output"].inputs["Volume"]); return m
def veines(n,fond,vif,f):
    m,b=mat(n,"#050008",Roughness=.6); tc=node(m,"ShaderNodeTexCoord"); nz=node(m,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=2.4; nz.inputs["Detail"].default_value=5; lien(m,tc.outputs["Object"],nz.inputs["Vector"])
    mx=node(m,"ShaderNodeMix"); mx.data_type="VECTOR"; mx.inputs[0].default_value=.28; lien(m,tc.outputs["Object"],mx.inputs[4]); lien(m,nz.outputs["Color"],mx.inputs[5])
    v=node(m,"ShaderNodeTexVoronoi"); v.feature="DISTANCE_TO_EDGE"; v.inputs["Scale"].default_value=2.6; lien(m,mx.outputs[1],v.inputs["Vector"]); r=node(m,"ShaderNodeValToRGB"); el=r.color_ramp.elements; el[0].position=0; el[0].color=srgb(vif); el[1].position=1; el[1].color=srgb(fond); x=el.new(.035); x.color=srgb("#8a1cff"); x=el.new(.2); x.color=srgb("#3c05a8")
    lien(m,v.outputs["Distance"],r.inputs[0]); lien(m,r.outputs[0],b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value=f; return m
def lueur(n,c,f):
    m,b=mat(n,c,**{"Emission Color":srgb(c),"Emission Strength":f}); return m
CHROME=mat("chrome","#eef1f6",Metallic=1.,Roughness=.06)[0]; NOIRP=mat("noirp","#070708",Roughness=.2,**{"Specular IOR Level":.25,"Coat Weight":.45,"Coat Roughness":.01})[0]; ORP=mat("orp","#ffd04a",Metallic=1.,Roughness=.13)[0]
def casse(o,vox,f1,f2):
    """arêtes ébréchées : maillage serré puis relief"""
    for md in list(o.modifiers): o.modifiers.remove(md)
    r=o.modifiers.new("r","REMESH"); r.mode="VOXEL"; r.voxel_size=vox; r.use_smooth_shade=True
    for i,(s,f) in enumerate(((.22,f1),(.05,f2))):
        tx=bpy.data.textures.new(f"t{i}","CLOUDS"); tx.noise_scale=s; tx.noise_depth=3; d=o.modifiers.new("d","DISPLACE"); d.texture=tx; d.strength=f; d.mid_level=.6
def billes(m,z,g,ech=1.,facette=False,plat=.6):
    for x,y,r in GEO["points"]:
        bx,by=Q((x,y)); s=r/100*1.05*ech
        if s<.012: continue
        if facette: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(bx,by,z))
        else: bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=14,radius=1,location=(bx,by,z))
        o=bpy.context.object; o.scale=(s,s,s*plat); o.data.materials.append(m); o.parent=g
        if not facette: bpy.ops.object.shade_smooth()

def commun(g):
    B=beton(); casse(pose("bloc",[SH],-.2,.1,B,.02,2,g),.014,.035,.012); casse(pose("k",[KP],.02,.27,B,.015,2,g),.012,.018,.01)
def rare(g):
    BL=brosse("bleu","#0f62f0",.26); AC=brosse("acier","#c4cbd8",.2)
    pose("socle",[SH],-.2,.04,CHROME,.03,4,g); pose("bord",[SH,inset(SH,.075)],.04,.17,CHROME,.03,5,g); pose("face",[inset(SH,.07)],0,.1,BL,.004,2,g)
    pose("l",[KC],.09,.125,CHROME,.008,2,g); pose("k",[KP],.09,.27,AC,.035,5,g); billes(CHROME,.1,g)
def epique(g):
    VV=verre("violet","#9a4dff",2.6); LU=veines("coeur","#1c0260","#f0c8ff",2.6); LK=lueur("bordk","#9a2bff",1.5)
    pose("dos",[hors(SH,.03)],-.26,-.2,CHROME,.02,3,g); pose("coeur",[inset(SH,.16)],-.195,-.18,LU,0,1,g); pose("verre",[SH],-.17,.17,VV,.06,6,g)
    pose("bord",[hors(SH,.035),inset(SH,-.005)],-.2,.02,CHROME,.015,3,g)
    pose("l",[KC],.16,.19,LK,.004,2,g); pose("k",[KP],.17,.35,CHROME,.026,5,g); billes(LK,.17,g,.8)
def legendaire(g):
    F=feuille(); DI=mat("diam","#ffffff",Roughness=0.,**{"Transmission Weight":1.,"IOR":2.2})[0]; LO=lueur("lo","#ffb020",3)
    pose("dos",[hors(SH,.09)],-.3,-.16,ORP,.035,4,g); pose("fil",[hors(SH,.045)],-.16,-.12,ORP,0,1,g); pose("socle",[SH],-.12,.06,ORP,.03,4,g); pose("bord",[SH,inset(SH,.09)],.06,.22,ORP,.04,6,g); pose("face",[inset(SH,.08)],.02,.12,F,.004,2,g)
    pose("l",[KC],.11,.17,ORP,.015,3,g); pose("k",[KP],.12,.36,NOIRP,.026,5,g); billes(ORP,.12,g,1.1,False,.8)
    if os.environ.get("ICONE"): return
    # deux contours d'or flottants, ouverts, et des éclats en suspension : personne d'autre n'a ça
    random.seed(7)
    for d,z,ep in ((.2,-.3,.085),(.36,-.42,.065),(.49,-.52,.045)):
        ex,inn=hors(SH,d+ep),hors(SH,d)
        for i in range(6):
            j=(i+1)%6; p=lambda q,u,v: tuple(Vector(q[u]).lerp(Vector(q[v]),.0)); a0,a1,b0,b1=Vector(ex[i]),Vector(ex[j]),Vector(inn[i]),Vector(inn[j]); L_=(a1-a0).length; e0=.0 if L_<.8 else .16; e1=1-e0
            if L_>.8: e0,e1=(.0,.42) if i in(0,3) else (.58,1.); 
            if d>.3 and L_>.8: continue
            pose("c",[[tuple(a0.lerp(a1,e0)),tuple(a0.lerp(a1,e1)),tuple(b0.lerp(b1,e1)),tuple(b0.lerp(b1,e0))][::-1]],z,z+.1,ORP,.018,3,g)
    for i in range(12):
        an=random.uniform(0,2*math.pi); ray=random.uniform(1.22,1.5); s=random.uniform(.035,.085); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(ray*math.cos(an),ray*math.sin(an)*.98,random.uniform(-.5,.45))); o=bpy.context.object; o.scale=(s,s*.8,s*.35); o.rotation_euler=[random.uniform(0,6) for _ in range(3)]; o.data.materials.append(ORP); o.parent=g
COL={"commun":(.8,.86,1),"rare":(.2,.5,1),"epique":(.6,.25,1),"legendaire":(1,.86,.55)}
def lumieres(k):
    M=Euler(ROT).to_matrix(); n=M@Vector((0,0,1)); r=(2*n.z*n-Vector((0,0,1))).normalized(); q=(-r).to_track_quat("-Z","Y")
    # panneaux reflétés par la face : un grand doux, un bord net en biais, comme en photo de produit
    for nom,dec,sx,sy,e,rz in (("fond",(0,0,0),7,7,55,0),("biais",(-.9,.9,0),1.5,7,62,-38),("fin",(1.1,-1.0,0),.22,7,14,-38)):
        o=area(nom,tuple(r*4+M@Vector(dec)),sx,e*{"rare":1,"legendaire":1.05}.get(k,.8),sy=sy); o.rotation_euler=q.to_euler(); o.rotation_euler.rotate_axis("Z",math.radians(rz))
        if k=="commun": o.hide_render=True
    area("cle",(-3.2,3.6,3.6),1.1,190 if k!="commun" else 330,sy=3); area("contre",(3.2,1.2,-1.8),1.2,520,color=COL[k],sy=3); area("contre2",(-3,-2.2,-1.4),1.2,360,color=COL[k],sy=3); area("bas",(1.2,-3.6,2.6),.5,60,sy=3)
R=dict(commun=commun,rare=rare,epique=epique,legendaire=legendaire); ROT=(-.16,.44,.0)
sc.render.resolution_x=sc.render.resolution_y=SIZE; cam.location=(0,0,6.1); fixes=set(bpy.data.objects)
if __name__=="__main__":
    for k in QUI:
        g=bpy.data.objects.new("g",None); sc.collection.objects.link(g); R[k](g); g.rotation_euler=ROT; lumieres(k)
        sc.render.filepath=f"{OUT}/{k}.png"; bpy.ops.render.render(write_still=True)
        for o in [o for o in bpy.data.objects if o not in fixes]: bpy.data.objects.remove(o,do_unlink=True)
