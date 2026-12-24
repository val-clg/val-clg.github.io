# Bannières de profil en 3D : blender -b -P bannieres.py -- dossier largeur échantillons id1,id2…  (ou « tout »)
# Caméra : x vers la droite, y vers le fond, z vers le haut. Le sujet est à droite : la photo et le pseudo se posent à gauche.
import os; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"studio.py")).read())
out,W,SPP,ids=args()[0],int(args()[1]),int(args()[2]),args()[3]
H=round(W*8/15); POLICE=os.path.join(ICI,"BarlowSemiCondensed-ExtraBoldItalic.ttf"); POLICE=POLICE if os.path.exists(POLICE) else None

# ---------- outils ----------
def emis(n,c,f): return mat(n,"#000000",c,f,rug=1)
def tube(pts,r,m,ferme=False,lisse=True):
    c=bpy.data.curves.new("t","CURVE"); c.dimensions="3D"; c.bevel_depth=r; c.bevel_resolution=5; c.resolution_u=10; s=c.splines.new("NURBS" if lisse else "POLY"); s.points.add(len(pts)-1)
    for p,q in zip(s.points,pts): p.co=(*q,1)
    s.use_cyclic_u=ferme
    if lisse: s.use_endpoint_u=not ferme; s.order_u=4
    c.use_fill_caps=True; o=bpy.data.objects.new("t",c); sc.collection.objects.link(o); c.materials.append(m); return o
def copie(o,loc,rot=(0,0,0),ech=1,m=None):
    k=o.copy(); sc.collection.objects.link(k); k.location=loc; k.rotation_euler=[R(x) for x in rot]; k.scale=(ech,)*3 if isinstance(ech,(int,float)) else ech
    if m: k.data=o.data.copy(); k.data.materials.clear(); k.data.materials.append(m)
    return k
def grille(nx,ny,lx,ly,f=None):
    bm=bmesh.new(); vs=[[bm.verts.new((lx*(i/nx-.5),ly*(j/ny-.5),0)) for j in range(ny+1)] for i in range(nx+1)]
    for i in range(nx):
        for j in range(ny): bm.faces.new((vs[i][j],vs[i+1][j],vs[i+1][j+1],vs[i][j+1]))
    if f:
        for v in bm.verts: v.co=f(v.co.x,v.co.y)
    return maille("grille",bm)
def fondu(c,bas=-1.6,fond=4.2,m=None):
    """sol et mur d'une seule couleur, sans arête (studio photo)"""
    m=m or mat("fond",c,rug=.62); pr=[(-14,bas)]+[(fond-2+2*math.sin(a),bas+2-2*math.cos(a)) for a in [i*math.pi/24 for i in range(13)]]+[(fond,14)]
    bm=bmesh.new(); vs=[[bm.verts.new((x,y,z)) for y,z in pr] for x in (-30,30)]
    for i in range(len(pr)-1): bm.faces.new((vs[0][i],vs[1][i],vs[1][i+1],vs[0][i+1]))
    return pose(maille("fondu",bm),m)
def brume(d=.03,c="#ffffff",ani=.4,taille=(40,40,20),loc=(0,6,4)):
    m=bpy.data.materials.new("brume"); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); v=nt.nodes.new("ShaderNodeVolumeScatter"); v.inputs["Density"].default_value=d; v.inputs["Anisotropy"].default_value=ani; v.inputs["Color"].default_value=srgb(c); o=nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(v.outputs[0],o.inputs["Volume"])
    b=cube(taille,0); b.location=loc; b.data.materials.append(m); sc.cycles.volume_step_rate=4; sc.cycles.volume_bounces=1; return b
def projecteur(loc,vers,force,c,angle=20,flou=.4):
    l=bpy.data.lights.new("s","SPOT"); l.energy=force; l.color=srgb(c)[:3]; l.spot_size=R(angle); l.spot_blend=flou; l.shadow_soft_size=.08; o=bpy.data.objects.new("s",l); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(vers)-Vector(loc)).to_track_quat("-Z","Y").to_euler(); return o
def mouille(c="#0a0b0d",ech=1.2,mini=.03,maxi=.5):
    """sol mouillé : flaques lisses et zones mates"""
    m=mat("mouille",c,spec=.7); n=bruit(m,ech,6,.6); r=rampe(m,n.outputs[0],[(.42,"#000000"),(.6,"#ffffff")]); mr=N(m,"ShaderNodeMapRange"); mr.inputs["To Min"].default_value=mini; mr.inputs["To Max"].default_value=maxi; L(m,r.outputs[0],mr.inputs[0]); L(m,mr.outputs[0],B(m).inputs["Roughness"]); relief(m,bruit(m,30,3).outputs[0],.06,.01); return m
def braises(n,zone_,c,f,r=(.008,.03),graine=1,sens=1):
    """poussières de lumière ; sens : 1 elles montent, -1 elles tombent, 0 elles flottent sur place"""
    rd=random.Random(graine); m=emis("br",c,f); base=pose(sphere(1,10),m); base.location=(0,-60,0); l=[]
    for _ in range(n): p=[rd.uniform(*z) for z in zone_]; e=rd.uniform(*r); l.append((copie(base,p,ech=e),p,e,p[0]*3.7%1))
    z0,z1=zone_[2]
    def bouge(t):
        for k,(x,y,z),e,h in l:
            if sens: u=((z-z0)/(z1-z0)+sens*t)%1; k.location=(x+.16*onde(t,1,h),y,z0+u*(z1-z0)); k.scale=(e*min(1,u*7,(1-u)*7),)*3
            else: k.location=(x+.35*onde(t,1,h),y+.2*onde(t,1,h*2),z+.22*onde(t,2 if h>.5 else 1,h*3)); k.scale=(e*(.35+.65*abs(onde(t,1,h*5))),)*3
    anime(bouge); return l
def plastique(c,rug=.22): return mat("pl",c,rug=rug,verni=.8,vernirug=.05)
def studio(c,forte=1,cote=-1):
    """éclairage des objets posés sur un fond de couleur"""
    monde(.35,40); zone((cote*5,-5,7),3,900*forte); zone((-cote*7,-2,3),2,380*forte,ty=6); zone((2,2.5,7),5,300*forte); zone((2,-9,4.5),4,330*forte)
def vue(loc=(0,-11,.6),vers=(0,0,.1),fov=45,flou=None,expo=0,vol=False): camera(loc,vers,fov,flou); moteur(W,H,SPP,False,expo=expo)
def lettres(t,taille,ep,b,m,loc,rot=(90,0,0)): o=en_maille(texte(t,taille,ep,b,POLICE)); return pose(o,m,None,loc,rot,lisse=False)
def pixels(m,ech,coul,seuils):
    """écran de jeu : gros pixels de couleur qui brillent"""
    t=N(m,"ShaderNodeTexCoord"); sn=N(m,"ShaderNodeVectorMath",operation="SNAP"); sn.inputs[1].default_value=(1/ech,)*3; L(m,t.outputs["Object"],sn.inputs[0]); n=N(m,"ShaderNodeTexNoise"); n.inputs["Scale"].default_value=2.4; n.inputs["Detail"].default_value=2; L(m,sn.outputs[0],n.inputs["Vector"]); r=rampe(m,n.outputs[0],list(zip(seuils,coul)),B(m).inputs["Emission Color"]); r.color_ramp.interpolation="CONSTANT"
def voxels(motif,taille,m,ep=1,creux=.06):
    """dessin en pixels → cubes ; motif : liste de lignes, m : {caractère: matière}"""
    g=vide(); base={}
    for k,mm in m.items(): c=cube((taille*(1-creux),taille*ep,taille*(1-creux)),taille*.09); pose(c,mm,lisse=False); base[k]=c
    h=len(motif); l=len(motif[0])
    for j,li in enumerate(motif):
        for i,ch in enumerate(li):
            if ch in base: k=base[ch].copy(); sc.collection.objects.link(k); k.parent=g; k.location=((i-(l-1)/2)*taille,0,((h-1)/2-j)*taille)
    for c in base.values(): bpy.data.objects.remove(c)
    return g

# ---------- lieux de joueurs ----------
def b_arcade():
    monde(.02,0,"#0a1020"); sol=pose(cube((40,40,.1),0),mouille("#0c0d12",.8,.05,.28)); sol.location=(0,6,-1.7); mur=pose(cube((40,.2,14),0),mat("mur","#1a1420",rug=.8)); mur.location=(0,5.2,3)
    prof=[(-.75,-1.65),(.85,-1.65),(.85,2.3),(-.55,2.3),(-.7,1.85),(-.35,1.7),(-.05,.55),(-.95,.25),(-.95,-.05),(-.75,-.15)]
    def borne(x,y,rz,c,titre,ecr):
        g=vide(None,(x,y,0),(0,0,rz)); fl=plastique(c,.3); noir=plastique("#0d0e11",.4)
        for s in (-1,1): o=en_maille(dalle(prof,-.05,.05,.02)); pose(o,fl,g,(s*.78,0,0),(90,0,90),lisse=False)
        dos=pose(cube((1.5,1.5,3.9),.02),noir,g,(0,.12,.33)); dos.scale=(1,.72,1)
        e=mat("ecr","#000000","#ffffff",1.7); pixels(e,26,*ecr); pose(cube((1.36,.05,1.1),.01),e,g,(0,-.5,1.12),(-14.6,0,0)); pose(cube((1.5,.05,1.3),.03),noir,g,(0,-.44,1.12),(-14.6,0,0))
        pose(cube((1.5,.12,.42),.02),emis("ens",titre,1.8),g,(0,-.62,2.08),(18,0,0)); pose(cube((1.5,1.0,.09),.03),noir,g,(0,-.52,.36),(16,0,0))
        pose(cyl(.03,.3,16,.005),mat("t","#dddddd",metal=1,rug=.2),g,(-.4,-.6,.5)); pose(sphere(.09,24),plastique("#ff2d45",.15),g,(-.4,-.62,.68))
        for i,k in enumerate(("#ffd23f","#4da3ff","#3ddc84","#ff4d6a")): pose(cyl(.075,.07,24,.015),mat("bt",k,k,1.6,rug=.2),g,(.08+.2*(i%2)+.1*(i//2),-.72+.24*(i//2),.4+.06*(i//2)),(16,0,0))
        pose(cube((.7,.05,.5),.02),mat("mon","#20232a",metal=.8,rug=.3),g,(0,-.72,-.75)); [pose(cube((.06,.03,.22),.005),emis("f","#ff5a10",3),g,(s*.17,-.76,-.72)) for s in (-1,1)]
    A=(("#04122e","#0a4bd6","#12c6ff","#ffd23f","#ff4d6a"),(0,.42,.55,.62,.68)); C=(("#1a0420","#ff2d6a","#ff9f2a","#fff2a8","#3ddc84"),(0,.44,.56,.64,.7)); D=(("#02170c","#0fae5a","#9cff6a","#ffffff","#ffd23f"),(0,.44,.56,.64,.7))
    borne(3.0,-.6,-14,"#d7261e","#ffb03a",A); borne(1.0,1.0,-10,"#ffc400","#ff5a2a",C); borne(-.75,2.3,-7,"#1d6fd8","#7fe0ff",D); borne(-2.4,3.4,-5,"#d7261e","#ffb03a",A)
    tube([(-6,5,3.4),(-1,5,3.4),(0,5,2.7),(9,5,2.7)],.05,emis("n","#ff5a2a",26),lisse=False); tube([(-6,5,3.1),(-1.1,5,3.1),(-.1,5,2.4),(9,5,2.4)],.05,emis("n2","#22c4ff",18),lisse=False)
    zone((5,-6,5),2,520,"#ffcf9a"); zone((-6,-4,3),2,260,"#5aa8ff"); zone((1,-3,6),4,240,"#ff7a5a",vers=(1,2,0)); brume(.008,"#ffffff"); vue((-2.6,-8.2,.7),(.6,0,.35),46,(8.6,2.2),expo=.55); return locals()
def b_chambre():
    monde(.03,0,"#101a30"); bois=mat("bois","#3a2417",rug=.45,verni=.3); n=bruit(bois,3,8,.6,2); relief(bois,n.outputs[0],.1); t=pose(cube((14,4.4,.16),.04),bois); t.location=(1,.6,-1.2)
    noir=plastique("#0d0e11",.35); mur=pose(cube((30,.2,12),0),mat("mur","#232833",rug=.9)); mur.location=(0,4.6,2)
    e=mat("ecr","#000000","#ffffff",1.25); s=N(e,"ShaderNodeSeparateXYZ"); tc=N(e,"ShaderNodeTexCoord"); sn=N(e,"ShaderNodeVectorMath",operation="SNAP"); sn.inputs[1].default_value=(.045,)*3; L(e,tc.outputs["Object"],sn.inputs[0]); L(e,sn.outputs[0],s.inputs[0]); nz=N(e,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=1.7; nz.inputs["Detail"].default_value=3; cx=N(e,"ShaderNodeCombineXYZ"); L(e,s.outputs[0],cx.inputs[0]); L(e,cx.outputs[0],nz.inputs["Vector"])
    ad=N(e,"ShaderNodeMath",operation="MULTIPLY_ADD"); ad.inputs[1].default_value=-1.3; ad.inputs[2].default_value=.62; L(e,nz.outputs[0],ad.inputs[0]); a2=N(e,"ShaderNodeMath",operation="ADD"); L(e,s.outputs[2],a2.inputs[0]); L(e,ad.outputs[0],a2.inputs[1]); mm=N(e,"ShaderNodeMapRange"); mm.inputs["From Min"].default_value=-1; mm.inputs["From Max"].default_value=1; L(e,a2.outputs[0],mm.inputs[0])
    r=rampe(e,mm.outputs[0],[(0,"#0b3d2a"),(.3,"#1fae5a"),(.46,"#8fe36a"),(.52,"#ffd9a0"),(.66,"#ff9a4a"),(.82,"#e2486a"),(1,"#5a2a8a")],B(e).inputs["Emission Color"]); r.color_ramp.interpolation="CONSTANT"
    g=vide(None,(2.0,1.1,.55),(0,0,-10)); pose(cube((3.9,.16,2.3),.05),noir,g); pose(cube((3.72,.04,2.12),.01),e,g,(0,-.09,0)); pose(cube((.3,.2,.9),.04),noir,g,(0,.15,-1.4)); pose(cube((1.3,.8,.06),.03),noir,g,(0,.1,-1.66))
    k=vide(None,(1.7,-1.05,-1.06),(0,0,-6)); pose(cube((2.5,.86,.1),.03),noir,k); rd=random.Random(4)
    for j in range(4):
        for i in range(13): c=("#ff5a2a","#ffd23f","#ff5a2a","#22c4ff")[j]; pose(cube((.155,.155,.09),.025),mat("to","#16181d",c,.35 if rd.random()<.8 else 1.6,rug=.4),k,(-1.1+i*.183,.29-j*.195,.08))
    so=vide(None,(3.6,-1.1,-1.02),(0,0,-20)); o=pose(sphere(.3,32),noir,so,ech=(.62,1,.5)); pose(cube((.05,.12,.06),.02),emis("m","#ff5a2a",12),so,(0,-.12,.15))
    pc=vide(None,(5.1,1.2,.3),(0,0,-26)); pose(cube((1.3,2.2,2.9),.05),noir,pc)
    for i,c in enumerate(("#ff5a2a","#ffd23f","#22c4ff")): pose(tore(.36,.035),emis("v",c,14),pc,(0,-1.12,.92-i*.92),(90,0,0)); [pose(cube((.05,.02,.62),.01),mat("pa","#22252c",rug=.5),pc,(0,-1.11,.92-i*.92),(0,60*q+20,0)) for q in range(3)]
    ma=vide(None,(-.6,-.5,-1.1)); pose(tour([(0,0),(.24,0),(.27,.05),(.27,.62),(.235,.62),(.235,.08),(0,.08)]),plastique("#ffd23f",.3),ma); pose(tore(.17,.035),plastique("#ffd23f",.3),ma,(.32,0,.33),(90,0,0))
    # fenêtre et ville au loin
    f=vide(None,(-3.2,4.4,2)); pose(cube((4.6,.1,3.4),0),emis("nuit","#0b1730",.7),f); [pose(cube((.12,.2,3.6),.02),noir,f,(x,-.1,0)) for x in (-2.3,0,2.3)]; [pose(cube((4.7,.2,.12),.02),noir,f,(0,-.1,z)) for z in (-1.75,1.75)]
    for _ in range(230): c=rd.choice(("#ffd9a0","#ffb45a","#9fd0ff","#ff7a5a")); pose(cube((.06,.02,.08),0),emis("l",c,rd.uniform(3,12)),f,(rd.uniform(-2.2,2.2),-.06,-1.7+abs(rd.gauss(0,1.1))))
    zone((2,-.2,.9),3.2,60,"#ffb48a",ty=1.8,vers=(1,-6,-.6)); point((-3,2,-.4),40,"#ff7a3a"); zone((-5,-5,5),3,260,"#5a86ff"); zone((5,-3,5),1.5,190,"#ff9a5a"); zone((-3.2,4,2),3,120,"#4a86e0",vers=(-2,0,-1)); vue((-.9,-8.6,1.3),(.7,0,.1),46,(9.4,2.8),expo=.75); return locals()
def b_ruelle():
    monde(.03,0,"#0c1626"); sol=pose(cube((14,60,.1),0),mouille("#0b0d10",.55,.02,.34)); sol.location=(0,18,-1.8); br=mat("mur","#2b2f38",rug=.75); b=N(br,"ShaderNodeTexBrick"); b.inputs["Scale"].default_value=1.6; tc=N(br,"ShaderNodeTexCoord"); mp=N(br,"ShaderNodeMapping"); mp.inputs["Rotation"].default_value=(0,R(90),R(90)); L(br,tc.outputs["Object"],mp.inputs[0]); L(br,mp.outputs[0],b.inputs["Vector"]); relief(br,b.outputs["Fac"],.35,.03).invert=True
    rd=random.Random(7)
    for s in (-1,1):
        for i in range(8): m=pose(cube((3,3.6,rd.uniform(9,15)),.04),br); m.location=(s*(4.3+rd.uniform(-.25,.5)),-2+i*3.9,2.5)
        for i in range(26): y=rd.uniform(0,26); z=rd.uniform(1,7); pose(cube((.05,.6,.8),.01),emis("fe",rd.choice(("#ffb45a","#ffd9a0","#7fc4ff")),rd.uniform(1,4)),None,(s*2.77,y,z))
        for i in range(6): pose(cube((.7,.7,.5),.04),mat("clim","#4a4f59",rug=.5,metal=.5),None,(s*2.5,2+i*4+rd.random(),rd.uniform(.6,3.5)))
        tube([(s*2.6,-4,3.9),(s*2.6,30,3.9)],.07,mat("tu","#3a3f49",metal=.8,rug=.4),lisse=False)
    def enseigne(t,c,x,y,z,ta,f=16): o=lettres(t,ta,.03,.008,emis("n",c,f*.16),(x,y,z),(90,0,-68 if x>0 else 68)); pose(cube((.05,ta*len(t)*.62,ta*1.25),.02),mat("pl","#0d0e11",rug=.5),None,(x+(.09 if x>0 else -.09),y,z),(0,0,22 if x>0 else -22))
    enseigne("GG",'#ffd23f',2.05,1.2,1.9,1.15); enseigne("CLUTCH","#ff3a4d",2.1,5.0,3.2,.95); enseigne("PLAY","#22c4ff",-2.15,3.8,2.5,.9); enseigne("24/7","#ff8a2a",-2.1,8,1.2,.8); enseigne("WIN","#3ddc84",2.1,10.5,1.6,1.0)
    tube([(1.7,2.7,-.2),(1.7,2.7,1.0),(2.1,2.7,1.4),(2.5,2.7,1.0),(2.5,2.7,-.2)],.035,emis("n","#ff3a4d",3),lisse=False)
    for x,y in ((.6,14),(-.8,20)): zone((x,y,3),2.5,150,"#ff9a5a",vers=(0,0,0))
    pl=emis("pluie","#a8c8ff",.7); gt=pose(cyl(.006,1,6,0),pl); gt.location=(0,-60,0)
    for _ in range(420): copie(gt,(rd.uniform(-3,3),rd.uniform(-4,12),rd.uniform(-2,5)),(4,6,0),(1,1,rd.uniform(.25,.7)))
    zone((1.5,1.2,1.8),1.4,80,"#ffd23f",vers=(-2,0,-1.8)); zone((-1.8,3.8,2.4),1.2,90,"#22c4ff",vers=(2,2,-1.8)); zone((1.9,5,3.1),1.6,120,"#ff3a4d",vers=(-1,3,-1.8)); zone((0,-5,8),5,520,"#5a9ad8",vers=(0,6,0)); zone((0,26,6),8,900,"#2a8a9a",vers=(0,0,1)); brume(.02,"#9fd0ff",.45,(12,44,20),(0,16,6)); vue((-.7,-7.6,-.35),(.45,6,.75),50,expo=.75); return locals()
def b_scene():
    monde(.01,0,"#0a0b10"); sol=pose(cube((30,14,.6),.05),mat("sc","#0c0d11",rug=.16,verni=1)); sol.location=(0,5,-1.9); noir=plastique("#0d0e11",.4)
    for i in range(-4,5):
        e=mat("led","#000000","#ffffff",1.0); t=N(e,"ShaderNodeTexCoord"); s=N(e,"ShaderNodeSeparateXYZ"); L(e,t.outputs["Object"],s.inputs[0]); ad=N(e,"ShaderNodeMath",operation="MULTIPLY_ADD"); ad.inputs[1].default_value=.9; L(e,s.outputs[0],ad.inputs[0]); L(e,s.outputs[2],ad.inputs[2]); f=N(e,"ShaderNodeMath",operation="FRACT"); L(e,ad.outputs[0],f.inputs[0]); r=rampe(e,f.outputs[0],[(0,"#061a5a"),(.45,"#0d3fd0"),(.55,"#3a8aff"),(.6,"#061a5a")],B(e).inputs["Emission Color"]); r.color_ramp.interpolation="CONSTANT"
        h=2.2+1.4*(1-abs(i)/4); p=pose(cube((1.5,.15,h*2),.02),e); p.location=(1.9+i*1.75,9.6-.12*i*i,h-1.5)
    or_=mat("or","#ffb52e",metal=1,rug=.13); g=vide(None,(1.9,2.3,-1.25)); pose(cyl(1.25,.35,6,.03),noir,g,(0,0,-.15),(0,0,30)); pose(cyl(1.28,.05,6,0),emis("l","#ffd23f",10),g,(0,0,.03),(0,0,30)); pose(cyl(.95,.35,6,.03),noir,g,(0,0,.2),(0,0,30))
    pose(tour([(0,.38),(.52,.38),(.52,.52),(.3,.6),(.14,.8),(.13,1.05),(.2,1.18),(.52,1.5),(.68,1.95),(.72,2.5),(.68,2.5),(.6,1.95),(.4,1.6),(0,1.5)]),or_,g)
    for s in (-1,1): o=tube([(s*.66,0,2.3),(s*1.12,0,2.35),(s*1.15,0,1.85),(s*.72,0,1.55),(s*.46,0,1.5)],.06,or_); o.parent=g
    for i,(x,c) in enumerate(((-6,"#8ab8ff"),(-2.6,"#ffffff"),(.6,"#ffd9a0"),(3.2,"#ffd9a0"),(6.4,"#ffffff"),(9.5,"#8ab8ff"))): projecteur((x,7.5,7.2),(1.9+(x-1.9)*-.25,1.5,-1.4),2600,c,13,.25); pose(cyl(.22,.4,20,.03),noir,None,(x,7.5,7.3))
    projecteur((1.9,-4,7),(1.9,2.3,.4),2600,"#fff2d0",18); zone((-4,-3,4),2,420,"#ffd9a0",vers=(1.9,2.3,.3)); zone((6,0,2),1,260,"#ffffff",ty=4,vers=(1.9,2.3,.3)); rd=random.Random(3); t=pose(sphere(.3,16),mat("foule","#050507",rug=.9)); t.location=(0,-60,0); co=pose(sphere(.55,16),mat("foule2","#050507",rug=.9)); co.location=(0,-60,0); br=pose(cyl(.042,.8,10,.015),mat("foule3","#050507",rug=.9)); br.location=(0,-60,0)
    for r in range(3):
        for i in range(26): x=-8.5+i*.68+rd.uniform(-.2,.2); y=-3.4+r*1.0; z=-1.15-r*.1+rd.uniform(-.12,.12); copie(t,(x,y,z)); copie(co,(x,y,z-.75));
        for i in range(9): x=rd.uniform(-8,8); a=rd.uniform(-16,16); [copie(br,(x+s*.2,-3.4+r,-1.0+rd.uniform(0,.15)),(0,a+s*9,0)) for s in (-1,1)]
    rc=[emis("c",c,3) for c in ("#ffd23f","#ffffff","#ff8a2a")]; cf=[pose(cube((.09,.01,.05),0),m) for m in rc]
    for c in cf: c.location=(0,-60,0)
    for _ in range(240): copie(rd.choice(cf),(rd.uniform(-7,9),rd.uniform(-1,8),rd.uniform(-1,5)),[rd.uniform(0,360) for _ in range(3)])
    brume(.014,"#ffffff",.5); vue((-.6,-8.8,.2),(.55,2,.7),44,expo=.25); return locals()

# ---------- matières vivantes ----------
def b_glace():
    degrade([(0,"#0a3a5a"),(.45,"#7fd0f0"),(.6,"#ffffff"),(1,"#2a7ab0")],.8); fm=mat("f","#000000",rug=1); tc=N(fm,"ShaderNodeTexCoord"); sx=N(fm,"ShaderNodeSeparateXYZ"); L(fm,tc.outputs["Generated"],sx.inputs[0]); rampe(fm,sx.outputs[2],[(.3,"#bff0ff"),(.45,"#4fb4e0"),(.65,"#0f5a94"),(1,"#062a50")],B(fm).inputs["Emission Color"]); B(fm).inputs["Emission Strength"].default_value=.8; fd=pose(cube((40,.2,16),0),fm); fd.location=(0,9,1); g=mat("glace","#d8f2ff",rug=.02,trans=1,ior=1.31); B(g).inputs["Base Color"].default_value=srgb("#c6ebff"); n=bruit(g,2.2,6,.6); relief(g,n.outputs[0],.25,.05); rd=random.Random(12)
    def cristal(h,r):
        bm=bmesh.new(); a=[(r*rd.uniform(.8,1.1)*math.cos(k*math.pi/3),r*rd.uniform(.8,1.1)*math.sin(k*math.pi/3)) for k in range(6)]; b=[bm.verts.new((x*1.05,y*1.05,0)) for x,y in a]; t=[bm.verts.new((x*.86,y*.86,h*rd.uniform(.74,.86))) for x,y in a]; p=bm.verts.new((r*rd.uniform(-.3,.3),r*rd.uniform(-.3,.3),h)); bm.faces.new(b[::-1])
        for i in range(6): j=(i+1)%6; bm.faces.new((b[i],b[j],t[j],t[i])); bm.faces.new((t[i],t[j],p))
        return arrondi(maille("cr",bm),.012,2,8)
    for i in range(24): a=rd.gauss(0,36); h=rd.uniform(1.4,4.6)*(1.15-abs(a)/90); o=pose(cristal(h,rd.uniform(.18,.5)*(.6+h/5)),g,lisse=False); o.location=(2.2+a*.042+rd.uniform(-.5,.5),rd.uniform(-.8,2.4),-2.6); o.rotation_euler=(R(rd.uniform(-16,14)),R(a),R(rd.uniform(0,60)))
    for i in range(30): h=rd.uniform(.4,1.4); o=pose(cristal(h,rd.uniform(.12,.3)),g,lisse=False); o.location=(rd.uniform(-7,8),rd.uniform(-1.5,2.5),-2.4); o.rotation_euler=(R(rd.uniform(-25,25)),R(rd.uniform(-30,30)),0)
    s=pose(cube((40,14,.3),0),mat("neige","#dff3ff",rug=.7,sss=.3)); s.location=(0,3,-2.6); point((2.2,3.6,-1.4),160,"#1fa8ff",.5); zone((-5,-3,5),2,340,"#ffffff",ty=6); zone((6,0,5),1.5,320,"#9fdcff",ty=6); zone((0,7,3),8,260,"#0a7ad6",vers=(0,9,0)); braises(90,((-6,7),(-3,3),(-2,4)),"#ffffff",1.6,(.006,.022)); vue((-.4,-9.4,.1),(.3,0,-.1),36,(9.4,1.6),expo=.1); return locals()
def b_lave():
    monde(.02,0,"#1a0a06"); m=mat("croute","#0d0b0b",rug=.72); t=N(m,"ShaderNodeTexCoord"); nz=bruit(m,1.6,5,.6); mx=N(m,"ShaderNodeVectorMath",operation="MULTIPLY_ADD"); mx.inputs[1].default_value=(.45,)*3; L(m,nz.outputs[1],mx.inputs[0]); L(m,t.outputs["Object"],mx.inputs[2]); v=N(m,"ShaderNodeTexVoronoi",feature="DISTANCE_TO_EDGE"); v.inputs["Scale"].default_value=.95; L(m,mx.outputs[0],v.inputs["Vector"]); v2=N(m,"ShaderNodeTexVoronoi",feature="DISTANCE_TO_EDGE"); v2.inputs["Scale"].default_value=3.4; L(m,mx.outputs[0],v2.inputs["Vector"])
    r=rampe(m,v.outputs[0],[(0,"#ffffff"),(.035,"#ffffff"),(.09,"#000000")]); r2=rampe(m,v2.outputs[0],[(0,"#8a8a8a"),(.035,"#000000")]); ma=N(m,"ShaderNodeMath",operation="MAXIMUM"); L(m,r.outputs[0],ma.inputs[0]); L(m,r2.outputs[0],ma.inputs[1]); f=N(m,"ShaderNodeMath",operation="MULTIPLY"); f.inputs[1].default_value=2.2; L(m,ma.outputs[0],f.inputs[0]); L(m,f.outputs[0],B(m).inputs["Emission Strength"]); rampe(m,ma.outputs[0],[(0,"#ff1a00"),(.4,"#ff4a00"),(.8,"#ff9a1a"),(1,"#ffd860")],B(m).inputs["Emission Color"])
    bs=bruit(m,9,10,.65); hh=N(m,"ShaderNodeMath",operation="MULTIPLY_ADD"); hh.inputs[1].default_value=.35; L(m,bs.outputs[0],hh.inputs[0]); rr=rampe(m,v.outputs[0],[(0,"#000000"),(.3,"#ffffff")]); L(m,rr.outputs[0],hh.inputs[2]); relief(m,hh.outputs[0],1,.16)
    def z(x,y): d=noise.noise(Vector((x*.35,y*.35,3)))*.9+noise.noise(Vector((x*1.1,y*1.1,8)))*.28; return (x,y,d+max(0,y-4)*.22+max(0,x-1)*.1)
    o=pose(grille(180,130,34,24,z),m); o.location=(0,5,-1.9); o.rotation_euler=(R(3),0,0)
    rd=random.Random(5); ro=mat("roche","#0b0a0b",rug=.8); relief(ro,bruit(ro,3,10,.7).outputs[0],1,.2)
    for x,y,e in ((4.6,4.5,1.9),(6.6,3,1.5),(2.4,7.5,2.1),(-4.6,9,2.2),(7.8,8,3.2),(-7.5,7,2)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1); k=bpy.context.object
        for q in k.data.vertices: q.co*=1+.55*noise.noise(q.co*1.3+Vector((x,y,0)))+.2*noise.noise(q.co*3.7)
        pose(k,ro,None,(x,y,-1.3),(rd.uniform(0,90),0,rd.uniform(0,360)),(e*.8,e*.8,e*1.5))
    zone((3,13,1.5),12,230,"#ff4a10",ty=4,vers=(0,4,1)); zone((-5,-4,6),3,260,"#8aa8ff"); zone((6,-2,4),1,160,"#ffb48a",ty=5); braises(170,((-6,9),(-3,8),(-1.6,4.2)),"#ff7a1a",3,(.008,.032)); brume(.012,"#ff8a5a",.6); vue((-.8,-7.6,1.1),(.7,3,-.35),42,(8,1.8),expo=.25); return locals()
def b_mercure():
    degrade([(0,"#5a1a10"),(.3,"#ff7a3a"),(.42,"#ffd9b8"),(.5,"#0a1420"),(.6,"#8fc8ea"),(.8,"#ffffff"),(1,"#2a6a9a")],1.0); m=mat("merc","#e9eef6",metal=1,rug=.035); rd=random.Random(21); mb=bpy.data.metaballs.new("mb"); mb.resolution=.06; mb.render_resolution=.045; mb.threshold=.35; o=bpy.data.objects.new("mb",mb); sc.collection.objects.link(o); mb.materials.append(m)
    def el(x,y,z,r): e=mb.elements.new(); e.co=(x,y,z); e.radius=r
    for i in range(44): t=i/43; a=t*7.5; x=-5.5+t*13; el(x,.8*math.sin(a*.9),-.35+.85*math.sin(a*.62+.4)+.35*math.sin(a*2),.62+.62*math.exp(-((x-2.4)/2)**2)+rd.uniform(-.12,.2))
    for i in range(16): el(2.3+rd.gauss(0,1.5),rd.uniform(-.9,.9),.35+rd.gauss(0,1.1),rd.uniform(.25,.85))
    b=pose(sphere(1,48),m); b.location=(0,-60,0)
    for _ in range(34): x=rd.uniform(-5.5,7); copie(b,(x,rd.uniform(-1.8,2),rd.uniform(-2.6,2.8)),ech=rd.choice((.04,.06,.09,.14,.22)))
    fd=mat("f","#0b1a2a",rug=1); t=N(fd,"ShaderNodeTexCoord"); s=N(fd,"ShaderNodeSeparateXYZ"); L(fd,t.outputs["Generated"],s.inputs[0]); rampe(fd,s.outputs[2],[(.2,"#ff6a2a"),(.45,"#8a2f4a"),(.62,"#12304a"),(1,"#04121f")],B(fd).inputs["Emission Color"]); B(fd).inputs["Emission Strength"].default_value=1.1; p=pose(cube((40,.2,16),0),fd); p.location=(0,9,0)
    zone((-6,-4,2),1,260,"#5ad0ff",ty=8); zone((7,-3,1),1,260,"#ff7a3a",ty=8); zone((1,-2,7),6,420,"#ffffff",ty=1.2); zone((0,-6,-6),6,160,"#ff9a6a"); vue((0,-10.5,.2),(.2,0,0),36,(10.3,2.2),expo=-.05); return locals()
def b_orliquide():
    degrade([(0,"#3a1a00"),(.3,"#ff9a3a"),(.44,"#fff6e0"),(.52,"#5a3408"),(.64,"#ffe2a0"),(.8,"#ffffff"),(1,"#a8783a")],1.05); m=mat("or","#ffbe2e",metal=1,rug=.13)
    def z(x,y):
        p=Vector((x*.24,y*.24,1.7)); w=Vector((noise.noise(p*1.1),noise.noise(p*1.1+Vector((5,2,0))),0)); q=p+w*1.5; h=math.sin(q.x*5.2+q.y*3.1+3*noise.noise(q*1.2))*.55+math.sin(q.y*7.4-q.x*2.3)*.26+noise.noise(q*2.2)*.5; return (x,y,h)
    o=pose(grille(420,260,19,12.5,z),m); o.rotation_euler=(R(62),0,R(-6)); o.location=(.4,1.2,0); s=o.modifiers.new("s","SMOOTH"); s.iterations=6
    zone((-6,-5,5),1.6,260,"#fff2c8",ty=8); zone((7,-4,3),1,200,"#ffffff",ty=8); b=pose(sphere(1,48),m); b.location=(0,-60,0); rd=random.Random(2)
    for _ in range(16): copie(b,(rd.uniform(-1,6.5),rd.uniform(-2.6,-1.4),rd.uniform(-1.8,2.6)),ech=rd.choice((.05,.08,.12,.2,.3)))
    vue((0,-10.5,0),(0,0,0),33,(9.4,2.4),expo=-.15); return locals()

# ---------- fantastique ----------
def b_foret():
    monde(.05,0,"#0a2a2c"); so=mat("mousse","#12301c",rug=.95); relief(so,bruit(so,14,8,.7).outputs[0],1,.08); o=pose(grille(120,90,30,22,lambda x,y:(x,y,.35*noise.noise(Vector((x*.4,y*.4,0)))+.12*noise.noise(Vector((x*2,y*2,0)))+max(0,y-3)*.05)),so); o.location=(0,5,-1.9); rd=random.Random(8)
    ec=mat("ecorce","#1c1712",rug=.9); t=N(ec,"ShaderNodeTexCoord"); mp=N(ec,"ShaderNodeMapping"); mp.inputs["Scale"].default_value=(5,5,.7); L(ec,t.outputs["Object"],mp.inputs[0]); relief(ec,bruit(ec,2,8,.7,vec=mp.outputs[0]).outputs[0],1,.15)
    for x,y,r in ((4.9,3.4,.75),(-5.2,4.6,.8),(1.2,7,.55),(-2.4,8.2,.5),(3.4,9.5,.55),(7.4,7,.7),(-7.6,8,.8),(-.6,11,.45),(5.8,12,.5)):
        a=tour([(r*1.9,-2.3),(r*1.25,-1.6),(r,-.6),(r*.88,3),(r*.8,9)],28); [setattr(v,"co",v.co+Vector((noise.noise(v.co*.8+Vector((x,y,0))),noise.noise(v.co*.8+Vector((y,x,3))),0))*.35*r*2) for v in a.data.vertices]; pose(a,ec,None,(x,y,0),(0,rd.uniform(-4,4),0))
        for k in range(4): b=rd.uniform(0,6.28); q=tube([(x+r*.8*math.cos(b),y+r*.8*math.sin(b),-1.2),(x+r*1.8*math.cos(b),y+r*1.8*math.sin(b),-1.75),(x+r*3*math.cos(b+.3),y+r*3*math.sin(b+.3),-2.05)],r*.2,ec)
    def champ(x,y,h,r,c,f,pen):
        g=vide(None,(x,y,-1.95),(pen[0],pen[1],0)); pi=mat("pied","#e8dcc0",c,.35,rug=.6,sss=.4); pose(tour([(0,0),(.17*r+.05,0),(.1*r+.03,h*.35),(.09*r+.02,h*.8),(.12*r+.03,h),(0,h)],24),pi,g)
        ch=mat("chap",c,c,f,rug=.28,sss=.3,verni=.6); vv=N(ch,"ShaderNodeTexVoronoi"); vv.inputs["Scale"].default_value=3.2/r; tt=N(ch,"ShaderNodeTexCoord"); L(ch,tt.outputs["Object"],vv.inputs["Vector"]); rr=rampe(ch,vv.outputs[0],[(.12,"#ffffff"),(.17,c)],B(ch).inputs["Emission Color"]); pose(tour([(0,.62*r),(.35*r,.57*r),(.7*r,.38*r),(.94*r,.08*r),(1.0*r,-.1*r),(.93*r,-.13*r),(.6*r,.02*r),(0,.1*r)],40),ch,g,(0,0,h)); la=emis("lam",c,f*2.4)
        pose(tour([(0,.06*r),(.55*r,-.01*r),(.9*r,-.12*r)],40),la,g,(0,0,h-.015)); point((x,y-.1,-1.95+h-.25*r),110*r*r*f,c,.2*r)
    champ(1.9,.2,1.9,1.35,"#0fb8a8",.42,(0,5)); champ(3.5,-.9,1.1,.8,"#ff8a1a",.5,(0,-8)); champ(.1,.9,1.1,.66,"#ff8a1a",.5,(0,-6)); champ(4.7,1.1,1.9,.8,"#0fb8a8",.42,(0,8)); champ(-2.6,2.2,1.5,.7,"#0fb8a8",.42,(0,-4)); champ(-4.4,1.2,.9,.5,"#ff8a1a",.5,(0,6))
    for _ in range(26): x=rd.uniform(-6.5,7); y=rd.uniform(-1.5,6); champ(x,y,rd.uniform(.18,.5),rd.uniform(.1,.24),rd.choice(("#0fb8a8","#ff8a1a","#5ad84a")),.7,(rd.uniform(-10,10),rd.uniform(-14,14)))
    fg=mat("foug","#1d5a30",rug=.6)
    for _ in range(46):
        x=rd.uniform(-7,8); y=rd.uniform(-2,5)
        for k in range(6): a=rd.uniform(0,6.28); l=rd.uniform(.35,.8); tube([(x,y,-1.95),(x+.35*l*math.cos(a),y+.35*l*math.sin(a),-1.95+.8*l),(x+l*math.cos(a),y+l*math.sin(a),-1.95+.55*l)],.014,fg)
    projecteur((-3,10,9),(1.0,1,-1.8),5200,"#bfe8ff",34,.6); projecteur((6,12,8),(2,3,-1),3000,"#9fe8c8",26,.6); zone((-6,-5,5),3,420,"#6ac8ff"); zone((0,14,3),10,700,"#2aa890",vers=(0,0,1)); braises(130,((-6,8),(-2.5,6),(-1.6,3.4)),"#c8ff7a",2.4,(.007,.022)); brume(.04,"#c8fff0",.45); vue((-.6,-8.2,-.5),(.6,1,.1),40,(8.2,1.7),expo=.65); return locals()
def b_epee():
    degrade([(0,"#0a0e16"),(.4,"#3a4a62"),(.55,"#a8c0e0"),(.7,"#24324a"),(1,"#101826")],.34); ro=mat("roche","#3a3d44",rug=.8); relief(ro,bruit(ro,2.4,12,.68).outputs[0],1,.22); rd=random.Random(6)
    def bloc(x,y,z,e,g_):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6,radius=1); k=bpy.context.object
        for q in k.data.vertices: q.co*=1+.4*noise.noise(q.co*1.2+Vector((g_,0,0)))+.16*noise.noise(q.co*3.1+Vector((g_,4,0)))
        return pose(k,ro,None,(x,y,z),(0,0,g_*50),e)
    bloc(2.3,1.2,-2.35,(2.6,1.8,1.35),1.3); bloc(5.6,2.4,-2.4,(1.7,1.5,1.0),2.2); bloc(-1.0,2.6,-2.6,(1.8,1.4,.9),3.1); bloc(-5.5,4,-2.4,(2.4,1.6,1.3),4.4); bloc(7.8,6,-1.6,(2.2,2,2.6),5.2)
    s=pose(grille(90,70,34,24,lambda x,y:(x,y,.3*noise.noise(Vector((x*.5,y*.5,2))))),ro); s.location=(0,6,-2.7)
    ac=mat("acier","#e8eef8",metal=1,rug=.26); or_=mat("or","#ffb52e",metal=1,rug=.2); cu=mat("cuir","#5a1f16",rug=.55); g=vide(None,(2.2,.55,-1.75),(4,9,8)); g.scale=(1.0,)*3; la=[(-.26,0),(-.24,2.55),(.24,2.55),(.26,0),(.2,-.7),(-.2,-.7)]
    bm=bmesh.new(); pr=[(-.27,0),(0,.07),(.27,0),(0,-.07)]; b=[bm.verts.new((x*.86,y,-.8)) for x,y in pr]; h=[bm.verts.new((x,y,2.55)) for x,y in pr]
    for i in range(4): bm.faces.new((b[i],b[(i+1)%4],h[(i+1)%4],h[i]))
    pose(arrondi(maille("lame",bm),.006,2,10),ac,g,lisse=False); ru=emis("rune","#2ac8ff",2.4)
    for i,t in enumerate(("K","L","U","T","C","H")): o=lettres(t,.24,.004,0,ru,(0,-.068,2.2-i*.33)); o.parent=g
    pose(cube((1.5,.2,.2),.07),or_,g,(0,0,2.65)); [pose(sphere(.15,24),or_,g,(x,0,2.65)) for x in (-.78,.78)]; pose(cyl(.085,.85,24,.02),cu,g,(0,0,3.15)); [pose(tore(.09,.018,32,10),or_,g,(0,0,2.85+i*.13),(14,0,0)) for i in range(6)]; pose(sphere(.19,32),or_,g,(0,0,3.68)); pose(sphere(.1,24),mat("gem","#ff2d45","#ff2d45",3,rug=.05,verni=1),g,(0,-.14,3.68)); pose(sphere(.13,24),mat("gem2","#22c4ff","#22c4ff",5,rug=.05,verni=1),g,(0,-.1,2.65))
    projecteur((4.6,5,10),(2.25,.75,0),7200,"#ffe2b0",20,.5); projecteur((-1,7,10),(-1.5,2.6,-2),2200,"#ffd9a0",12,.5); zone((-3.5,-4,1.5),1,420,"#bcd8ff",ty=6,vers=(2.2,.5,.5)); zone((6,-3,1),1.2,340,"#ffb45a",ty=5,vers=(2.2,.5,.5)); point((2.1,.1,-.9),14,"#5ae0ff",.2)
    he=mat("herbe","#4a5a2a",rug=.8); [tube([(x,y,-2.5),(x+rd.uniform(-.1,.1),y,-2.1),(x+rd.uniform(-.35,.35),y,-2.0+rd.uniform(0,.35))],.012,he) for x,y in ((rd.uniform(-7,8),rd.uniform(-2.5,4)) for _ in range(260))]; braises(70,((-4,7),(-2,5),(-2,3.5)),"#ffd89a",2,(.006,.018)); brume(.013,"#ffffff",.6); vue((-.6,-9.0,-.1),(.45,1,.05),46,(9.2,2.8),expo=.5); return locals()
def b_portail():
    monde(.03,0,"#160c10"); pi=mat("pierre","#6a6468",rug=.8); relief(pi,bruit(pi,3,12,.7).outputs[0],.9,.12); rd=random.Random(9); C=(2.2,2.2,.25); n=18
    for i in range(n):
        a=2*math.pi*i/n; o=pose(cube((.82,.9,.9),.07,2),pi,lisse=False); [setattr(v,"co",v.co*(1+.09*noise.noise(v.co*3+Vector((i*3,0,0))))) for v in o.data.vertices]; o.location=(C[0]+2.35*math.cos(a),C[1]+rd.uniform(-.06,.06),C[2]+2.35*math.sin(a)); o.rotation_euler=(rd.uniform(-.05,.05),-a+math.pi/2,0); o.scale=(1,1,1.1 if i%3 else 1.32)
        if i%3==0: r=emis("r","#ff9a1a",2.6); g=vide(None,(C[0]+2.38*math.cos(a),C[1]-.47,C[2]+2.38*math.sin(a)),(0,math.degrees(-a+math.pi/2),0)); [pose(cube((.075,.03,.3),.005),r,g,(s*.085,0,h),(0,s*-38,0)) for s in (-1,1) for h in (-.1,.1)]
    m=mat("tourb","#000000","#ff6a1a",1,rug=1); t=N(m,"ShaderNodeTexCoord"); s=N(m,"ShaderNodeSeparateXYZ"); L(m,t.outputs["Object"],s.inputs[0]); le=N(m,"ShaderNodeVectorMath",operation="LENGTH"); L(m,t.outputs["Object"],le.inputs[0]); at=N(m,"ShaderNodeMath",operation="ARCTAN2"); L(m,s.outputs[1],at.inputs[0]); L(m,s.outputs[0],at.inputs[1])
    ta=N(m,"ShaderNodeMath",operation="MULTIPLY_ADD"); ta.inputs[1].default_value=-2.9; L(m,le.outputs["Value"],ta.inputs[0]); L(m,at.outputs[0],ta.inputs[2]); si=N(m,"ShaderNodeMath",operation="SINE"); co=N(m,"ShaderNodeMath",operation="COSINE"); L(m,ta.outputs[0],si.inputs[0]); L(m,ta.outputs[0],co.inputs[0]); cx=N(m,"ShaderNodeCombineXYZ"); L(m,si.outputs[0],cx.inputs[0]); L(m,co.outputs[0],cx.inputs[1]); L(m,le.outputs["Value"],cx.inputs[2]); nz=N(m,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=1.9; nz.inputs["Detail"].default_value=9; nz.inputs["Roughness"].default_value=.62; L(m,cx.outputs[0],nz.inputs["Vector"])
    ml=N(m,"ShaderNodeMath",operation="MULTIPLY_ADD"); ml.inputs[1].default_value=-.13; L(m,le.outputs["Value"],ml.inputs[0]); L(m,nz.outputs[0],ml.inputs[2]); rampe(m,ml.outputs[0],[(.18,"#1a0206"),(.31,"#a01208"),(.4,"#ff5a10"),(.5,"#ffc23a"),(.6,"#fff6d0")],B(m).inputs["Emission Color"]); B(m).inputs["Emission Strength"].default_value=1.25; d=pose(cyl(1.98,.02,96,0),m); d.location=C; d.rotation_euler=(R(90),0,0)
    for k in range(5): w=5-k*.75; o=pose(cube((w,.75,.26),.05),pi,lisse=False); o.location=(C[0],.3+k*.42,-2.62+k*.2)
    s=pose(grille(80,60,34,22,lambda x,y:(x,y,.25*noise.noise(Vector((x*.6,y*.6,2))))),pi); s.location=(0,5,-2.75)
    for x,y,h,p in ((-3.6,4.4,3.4,4),(6.6,3.4,2.3,-6),(-6.4,6,4.6,-3),(8.4,6,5,3)): o=pose(tour([(.62,-2.8),(.62,-2.5),(.46,-2.35),(.43,h-2.6),(.6,h-2.4),(.6,h-2.15),(0,h-2.15)],20),pi,None,(x,y,0),(0,p,0),lisse=False)
    zone((2.2,1.7,.25),3.2,110,"#ff7a2a",vers=(.5,-6,-2)); zone((-6,-5,5),2,620,"#7a9aff",ty=5); zone((7,-4,3),1,260,"#ffb48a",ty=5); braises(150,((-2,6),(-2.5,1.6),(-2.4,3.6)),"#ffa02a",3,(.008,.026)); brume(.01,"#ffd0b0",.55); vue((-1.0,-9.6,-.3),(.75,1.5,.05),46,(11.4,2.8),expo=.4); return locals()
def b_dragon():
    monde(.12,30); ec=mat("ecaille","#1c4a34",rug=.32,verni=.6,vernirug=.12,metal=.25); oi=N(ec,"ShaderNodeObjectInfo"); rampe(ec,oi.outputs["Random"],[(0,"#0b2a22"),(.55,"#1d5a3c"),(1,"#5a7a2a")],B(ec).inputs["Base Color"]); relief(ec,bruit(ec,7,8,.6).outputs[0],.4,.04)
    # une écaille : goutte bombée avec une arête
    def ecaille():
        bm=bmesh.new(); n,mm=12,10; g=[]
        for j in range(mm+1):
            v=j/mm; l=math.sin(math.pi*min(1,v*.62+.2))**.8*(1-v**4)*1.0+.02; g.append([bm.verts.new((l*(i/n*2-1),v*2.1-1,.42*(1-(i/n*2-1)**2)*(.35+v*.8)*(1-v**6)+.16*math.exp(-((i/n*2-1)*5)**2)*(1-v)+.18*v)) for i in range(n+1)])
        for j in range(mm):
            for i in range(n): bm.faces.new((g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i]))
        o=maille("ec",bm); s=o.modifiers.new("s","SOLIDIFY"); s.thickness=.08; return pose(o,ec)
    base=ecaille(); base.location=(0,-60,0); C=(2.1,0); a_,b_=1.95,1.12
    def bord(t): # œil en amande penché
        x=a_*math.cos(t); y=b_*math.sin(t)*(1-.22*math.cos(t)); q=R(14); return x*math.cos(q)-y*math.sin(q),x*math.sin(q)+y*math.cos(q)
    rd=random.Random(3)
    for k in range(17):
        e=1.0+k*.235+.012*k*k; tn=int(17+k*3.1); ta=.2+.055*k
        for i in range(tn):
            t=2*math.pi*(i+.5*(k%2))/tn; x,z=bord(t); x*=e; z*=e*(1+.02*k)
            if abs(x+C[0])>9 or abs(z)>5: continue
            x2,z2=bord(t+.02); ang=math.atan2(z,x); h=-.55*math.exp(-((e-1.15)/.45)**2)-.25+.1*k; copie(base,(C[0]+x,h+.12*rd.random(),z),(78+rd.uniform(-6,6),0,0),1).rotation_euler=Euler((R(72),0,0)).to_matrix().to_euler()
            o=sc.collection.objects[-1]; q=Vector((math.cos(ang),0,math.sin(ang))); nn=Vector((q.x*.35,-1,q.z*.35)).normalized(); ti=(-q-nn*(-q).dot(nn)).normalized(); xx=ti.cross(nn); from_=__import__("mathutils").Matrix((xx,ti,nn)).transposed(); o.rotation_euler=from_.to_euler(); o.scale=(ta*rd.uniform(.95,1.15),ta*1.25,ta*1.1)
    pa=mat("paup","#0c1f18",rug=.3,verni=1); relief(pa,bruit(pa,9,8).outputs[0],.5,.04)
    for e,r,y in ((1.0,.17,-.42),(1.1,.13,-.3)): p=[(C[0]+bord(2*math.pi*i/40)[0]*e,y,bord(2*math.pi*i/40)[1]*e) for i in range(40)]; tube(p,r,pa,True)
    fo=pose(cube((24,.2,14),0),mat("d","#06120e",rug=.9)); fo.location=(0,2.6,0)
    ir=mat("iris","#ff9a1a",rug=.35,verni=1,vernirug=.0); t=N(ir,"ShaderNodeTexCoord"); s=N(ir,"ShaderNodeSeparateXYZ"); L(ir,t.outputs["Object"],s.inputs[0]); at=N(ir,"ShaderNodeMath",operation="ARCTAN2"); L(ir,s.outputs[2],at.inputs[0]); L(ir,s.outputs[0],at.inputs[1]); cx=N(ir,"ShaderNodeCombineXYZ"); mu=N(ir,"ShaderNodeMath",operation="MULTIPLY"); mu.inputs[1].default_value=7; L(ir,at.outputs[0],mu.inputs[0]); L(ir,mu.outputs[0],cx.inputs[0]); sx=N(ir,"ShaderNodeCombineXYZ"); L(ir,s.outputs[0],sx.inputs[0]); L(ir,s.outputs[2],sx.inputs[2]); le=N(ir,"ShaderNodeVectorMath",operation="LENGTH"); L(ir,sx.outputs[0],le.inputs[0]); L(ir,le.outputs["Value"],cx.inputs[1]); nz=N(ir,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=2.2; nz.inputs["Detail"].default_value=8; L(ir,cx.outputs[0],nz.inputs["Vector"])
    ad=N(ir,"ShaderNodeMath",operation="MULTIPLY_ADD"); ad.inputs[1].default_value=.55; L(ir,nz.outputs[0],ad.inputs[0]); L(ir,le.outputs["Value"],ad.inputs[2]); rr=rampe(ir,ad.outputs[0],[(.3,"#fff08a"),(.55,"#ffb01a"),(.9,"#e2480a"),(1.0,"#5a0a02")],B(ir).inputs["Emission Color"]); mp=N(ir,"ShaderNodeMapRange"); mp.inputs["From Max"].default_value=1.75; L(ir,ad.outputs[0],mp.inputs[0]); L(ir,mp.outputs[0],rr.inputs[0]); L(ir,rr.outputs[0],B(ir).inputs["Base Color"]); B(ir).inputs["Emission Strength"].default_value=.55
    o=pose(sphere(1.85,96),ir); o.location=(C[0],1.05,0); fe=mat("fente","#000000",rug=.45,spec=.2); f=pose(sphere(1,64),fe); f.location=(C[0]-.12,-.72,.02); f.scale=(.2,.14,1.12); f.rotation_euler=(0,R(8),0)
    zone((-4,-5,5),1.2,560,"#ffe2b8",ty=5); zone((7,-3,3),1,520,"#ff6a2a",ty=6); zone((1,-4,-5),3,120,"#3ad0a0"); braises(50,((-5,7),(-3,-1),(-2.6,2.6)),"#ff8a2a",3,(.006,.018)); vue((-.2,-10.5,.2),(.35,0,0),39,(10,2.4),expo=.3); return locals()

# ---------- espace et futur ----------
def etoiles(n=500,y=40,graine=2):
    rd=random.Random(graine); bs=[pose(sphere(1,8),emis("et",c,f)) for c,f in (("#ffffff",6),("#ffe2b8",9),("#b8d8ff",9))]
    for b in bs: b.location=(0,-90,0)
    for _ in range(n): copie(rd.choice(bs),(rd.uniform(-20,20),y+rd.uniform(0,3),rd.uniform(-11,11)),ech=rd.choice((.012,.016,.02,.02,.035)))
def b_orbite():
    monde(.02,0,"#05070d"); etoiles(); p=mat("planete","#e2884a",rug=.8); t=N(p,"ShaderNodeTexCoord"); nz=bruit(p,1.6,6,.6); mx=N(p,"ShaderNodeVectorMath",operation="MULTIPLY_ADD"); mx.inputs[1].default_value=(.16,.16,.1); L(p,nz.outputs[1],mx.inputs[0]); L(p,t.outputs["Object"],mx.inputs[2]); s=N(p,"ShaderNodeSeparateXYZ"); L(p,mx.outputs[0],s.inputs[0]); w=N(p,"ShaderNodeTexNoise"); w.noise_dimensions="1D"; w.inputs["Scale"].default_value=3.0; w.inputs["Detail"].default_value=6; L(p,s.outputs[2],w.inputs["W"]); rampe(p,w.outputs[0],[(.3,"#7a2a18"),(.42,"#d8622a"),(.5,"#f2b070"),(.56,"#fff0d8"),(.64,"#e08a4a"),(.75,"#a8401e")],B(p).inputs["Base Color"])
    g=vide(None,(2.7,3,.35),(16,-20,0)); pose(sphere(2.15,128),p,g); at=mat("atmo","#ffb070",rug=1); fr=N(at,"ShaderNodeLayerWeight"); fr.inputs[0].default_value=.22; tr=N(at,"ShaderNodeBsdfTransparent"); mi=N(at,"ShaderNodeMixShader"); ou=[x for x in at.node_tree.nodes if x.type=="OUTPUT_MATERIAL"][0]; B(at).inputs["Emission Color"].default_value=srgb("#ff9a4a"); B(at).inputs["Emission Strength"].default_value=.5; L(at,fr.outputs["Facing"],mi.inputs[0]); L(at,tr.outputs[0],mi.inputs[1]); L(at,B(at).outputs[0],mi.inputs[2]); L(at,mi.outputs[0],ou.inputs[0]); pose(sphere(2.2,96),at,g)
    an=mat("anneau","#e8c8a0",rug=.8); tc=N(an,"ShaderNodeTexCoord"); le=N(an,"ShaderNodeVectorMath",operation="LENGTH"); L(an,tc.outputs["Object"],le.inputs[0]); n1=N(an,"ShaderNodeTexNoise"); n1.noise_dimensions="1D"; n1.inputs["Scale"].default_value=6; n1.inputs["Detail"].default_value=8; L(an,le.outputs["Value"],n1.inputs["W"]); rampe(an,n1.outputs[0],[(.3,"#6a4a36"),(.5,"#e2b888"),(.7,"#fff2dc")],B(an).inputs["Base Color"]); rampe(an,n1.outputs[0],[(.36,"#000000"),(.47,"#ffffff")],B(an).inputs["Alpha"])
    pose(tour([(2.75,0),(3.4,0),(4.6,0)],160),an,g); lu=mat("lune","#a8a6a4",rug=.95); vv=N(lu,"ShaderNodeTexVoronoi"); vv.inputs["Scale"].default_value=4; relief(lu,vv.outputs[0],.8,.1); o=pose(sphere(.38,64),lu); o.location=(-1.7,1.5,1.65)
    # petit vaisseau
    v=vide(None,(-.2,-1.4,-.95),(12,-14,-64)); co=mat("coque","#e8eaee",rug=.35,metal=.4); so=mat("sombre","#1b1d21",rug=.4); pose(tour([(0,1.05),(.1,.9),(.2,.5),(.24,0),(.2,-.6),(.14,-.72),(0,-.72)],32),co,v,(0,0,0),(90,0,0)); pose(cube((1.5,.5,.04),.015),co,v,(0,.35,-.02)); [pose(cube((.09,.8,.12),.03),mat("al","#ffc400",rug=.4),v,(s*.74,.3,0)) for s in (-1,1)]; pose(sphere(.13,24),mat("ver","#0a1420",rug=.03,verni=1),v,(0,-.38,.12),ech=(.8,1.8,.8)); [pose(cyl(.075,.12,20,.01),emis("mo","#5ac8ff",40),v,(s*.12,.72,0),(90,0,0)) for s in (-1,1)]; tube([(-.42,-1.1,-.9),(-2.6,-.3,-.62),(-5.8,1.2,-.25)],.012,emis("tr","#3ab8ff",1.6))
    l=bpy.data.lights.new("so","SUN"); l.energy=5.5; l.angle=.01; l.color=srgb("#fff0dc")[:3]; o=bpy.data.objects.new("so",l); sc.collection.objects.link(o); o.rotation_euler=(R(62),0,R(-58)); zone((-6,-6,2),3,40,"#5a90ff"); vue((0,-11,0),(.2,0,0),34,expo=.1); return locals()
def b_neoville():
    monde(.05,0,"#15323a"); rd=random.Random(15); fa=[]
    for k in range(5):
        m=mat("fac","#12171c",rug=.35,metal=.4); tc=N(m,"ShaderNodeTexCoord"); b=N(m,"ShaderNodeTexBrick"); b.offset=0; b.inputs["Scale"].default_value=1; b.inputs["Mortar Size"].default_value=.017; b.inputs["Brick Width"].default_value=.07+.018*k; b.inputs["Row Height"].default_value=.085+.012*(k%3); sx=N(m,"ShaderNodeSeparateXYZ"); L(m,tc.outputs["Object"],sx.inputs[0]); ad=N(m,"ShaderNodeMath",operation="ADD"); L(m,sx.outputs[0],ad.inputs[0]); L(m,sx.outputs[1],ad.inputs[1]); cx=N(m,"ShaderNodeCombineXYZ"); L(m,ad.outputs[0],cx.inputs[0]); L(m,sx.outputs[2],cx.inputs[1]); L(m,cx.outputs[0],b.inputs["Vector"]); b.inputs["Color1"].default_value=srgb("#000000"); b.inputs["Color2"].default_value=srgb("#ffffff"); b.inputs["Mortar"].default_value=srgb("#000000"); r=rampe(m,b.outputs[0],[(0,"#000000"),(.6,"#000000"),(.8,"#ffffff")]); c=("#ffc46a","#7fe8d8","#ffb03a","#ffd9a0","#5ad0ff")[k]; B(m).inputs["Emission Color"].default_value=srgb(c); mu=N(m,"ShaderNodeMath",operation="MULTIPLY"); mu.inputs[1].default_value=1.0; L(m,r.outputs[0],mu.inputs[0]); L(m,mu.outputs[0],B(m).inputs["Emission Strength"]); fa.append(m)
    for j in range(13):
        for i in range(-9,10):
            y=3.5+j*2.1; x=i*1.55+rd.uniform(-.35,.35)+.6
            if abs(x-1.2)<1.0 and y<17: continue
            h=rd.uniform(2.5,6.5)+(3.5 if rd.random()<.2 else 0)+j*.28; w=rd.uniform(.8,1.3); o=pose(cube((w,w,h),.02),rd.choice(fa),lisse=False); o.location=(x,y,-5+h/2)
            if rd.random()<.4: q=pose(cube((w*.6,w*.6,h*.3),.02),rd.choice(fa),lisse=False); q.location=(x,y,-5+h*1.15)
            if rd.random()<.3: pose(cyl(.015,1.4,6,0),mat("an","#30363c",metal=1,rug=.4),None,(x,y,-5+h+.7)); pose(sphere(.035,8),emis("ro","#ff2d2d",40),None,(x,y,-5+h+1.4))
            if rd.random()<.24: c=rd.choice(("#ff8a2a","#22e0c8","#ffd23f","#ff4d3a")); pose(cube((w*.5,.03,rd.uniform(.6,1.6)),.01),emis("pub",c,1.5),None,(x,y-w/2-.04,-5+h*rd.uniform(.55,.85)))
    # grande tour au K et voitures volantes
    t=vide(None,(3.0,7.5,0)); [pose(cyl(1.35-.22*k,3.4,6,.03),fa[k%5],t,(0,0,-3+k*3.0),(0,0,30)) for k in range(4)]; [pose(tore(1.42-.22*k,.05),emis("an2","#ffc21f",1.8),t,(0,0,-1.3+k*3.0)) for k in range(3)]; o=lettres("K",1.7,.06,.02,emis("k","#ffc21f",1.6),(3.0,6.05,1.0))
    for _ in range(46): x0=rd.uniform(-9,9); y=rd.uniform(1.5,16); z=rd.choice((-1.6,-.9,.6,1.4,2.3))+rd.uniform(-.1,.1); l=rd.uniform(.5,1.8); av=rd.random()<.5; tube([(x0,y,z),(x0+l,y+.02,z+.01),(x0+l*1.4,y,z)],.016,emis("vo","#ffd08a" if av else "#ff3a2a",3),lisse=False)
    for y,c,z in ((14,"#ff8a3a",-3),(26,"#22c8b8",-1),(30,"#ffb45a",4)): zone((2,y,z),10,620,c,ty=5,vers=(0,0,2))
    zone((-6,-6,8),4,220,"#5ac8d8"); brume(.028,"#bfe8e8",.5,(60,40,26),(0,20,4)); vue((-.8,-7,1.0),(.6,6,.7),44,expo=.5); return locals()
def b_trounoir():
    monde(.01,0,"#030406"); etoiles(420); C=(2.3,2,.1)
    def disque(nom,r0,r1,f,inc):
        m=mat(nom,"#000000","#ffffff",1,rug=1); t=N(m,"ShaderNodeTexCoord"); s=N(m,"ShaderNodeSeparateXYZ"); L(m,t.outputs["Object"],s.inputs[0]); le=N(m,"ShaderNodeVectorMath",operation="LENGTH"); L(m,t.outputs["Object"],le.inputs[0]); at=N(m,"ShaderNodeMath",operation="ARCTAN2"); L(m,s.outputs[1],at.inputs[0]); L(m,s.outputs[0],at.inputs[1]); a2=N(m,"ShaderNodeMath",operation="MULTIPLY_ADD"); a2.inputs[1].default_value=.9; L(m,le.outputs["Value"],a2.inputs[0]); L(m,at.outputs[0],a2.inputs[2]); si=N(m,"ShaderNodeMath",operation="SINE"); co=N(m,"ShaderNodeMath",operation="COSINE"); L(m,a2.outputs[0],si.inputs[0]); L(m,a2.outputs[0],co.inputs[0]); lr=N(m,"ShaderNodeMath",operation="MULTIPLY"); lr.inputs[1].default_value=5.5; L(m,le.outputs["Value"],lr.inputs[0]); cx=N(m,"ShaderNodeCombineXYZ"); L(m,si.outputs[0],cx.inputs[0]); L(m,co.outputs[0],cx.inputs[1]); L(m,lr.outputs[0],cx.inputs[2]); nz=N(m,"ShaderNodeTexNoise"); nz.inputs["Scale"].default_value=1.3; nz.inputs["Detail"].default_value=10; nz.inputs["Roughness"].default_value=.6; L(m,cx.outputs[0],nz.inputs["Vector"])
        rr=N(m,"ShaderNodeMapRange"); rr.inputs["From Min"].default_value=r0; rr.inputs["From Max"].default_value=r1; L(m,le.outputs["Value"],rr.inputs[0]); rampe(m,rr.outputs[0],[(0,"#fff6e0"),(.18,"#ffd27a"),(.5,"#ff8a2a"),(1,"#c2300a")],B(m).inputs["Emission Color"]); fo=rampe(m,rr.outputs[0],[(0,"#000000"),(.04,"#ffffff"),(.45,"#8a8a8a"),(1,"#000000")]); nr=rampe(m,nz.outputs[0],[(.3,"#101010"),(.62,"#ffffff")]); mu=N(m,"ShaderNodeMath",operation="MULTIPLY"); L(m,fo.outputs[0],mu.inputs[0]); L(m,nr.outputs[0],mu.inputs[1]); L(m,mu.outputs[0],B(m).inputs["Alpha"]); B(m).inputs["Emission Strength"].default_value=f
        o=pose(tour([(r0,0),((r0+r1)/2,0),(r1,0)],200),m); o.location=C; o.rotation_euler=inc; return o
    no=pose(sphere(1.12,96),mat("noir","#000000",rug=1,spec=0)); no.location=C; disque("d",1.45,4.6,3.2,(R(9),R(-13),0))
    # lumière courbée : l'arrière du disque se voit au-dessus et au-dessous
    disque("h",1.18,2.05,2.0,(R(90),R(-13),0)).location=(C[0],C[1]+.35,C[2]); an=pose(tore(1.19,.018,200,12),emis("ph","#fff2d0",22)); an.location=(C[0],C[1]-.1,C[2]); an.rotation_euler=(R(90),0,0)
    rd=random.Random(4); ro=mat("ro","#4a4644",rug=.9); relief(ro,bruit(ro,3,8).outputs[0],1,.1)
    for _ in range(26):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1); k=bpy.context.object; [setattr(v,"co",v.co*(1+.5*noise.noise(v.co*1.4+Vector((_,0,0))))) for v in k.data.vertices]; pose(k,ro,None,(rd.uniform(-7,7),rd.uniform(-3.5,1),rd.uniform(-2.6,-.9) if rd.random()<.7 else rd.uniform(1.4,2.6)),[rd.uniform(0,360) for _ in range(3)],rd.uniform(.04,.2))
    zone((2.3,2,.1),3,240,"#ff9a4a",vers=(-4,-4,-1)); zone((2.3,0,3),2,60,"#ffb46a",vers=(0,-2,-2)); vue((0,-10.5,.55),(.1,0,.05),36,expo=.1); return locals()

# ---------- objets de jeu, posés sur un fond de couleur ----------
def b_grid(): # GG
    studio("#d7261e"); fondu("#d7261e"); lettres("GG",4.3,.42,.09,plastique("#ffc400"),(2.0,1.2,.35),(88,0,-16)); vue(); return locals()
def b_points(): # Croix directionnelle
    studio("#1f8f7a"); fondu("#1f8f7a"); g=vide(None,(2.5,.6,.35),(52,14,-18)); noir=plastique("#15171b",.3); c=[(-.55,-1.7),(.55,-1.7),(.55,-.55),(1.7,-.55),(1.7,.55),(.55,.55),(.55,1.7),(-.55,1.7),(-.55,.55),(-1.7,.55),(-1.7,-.55),(-.55,-.55)]
    pose(cyl(2.3,.4,96,.08),plastique("#e9e4d6",.35),g,(0,0,-.35)); pose(en_maille(dalle(c,-.15,.55,.13)),noir,g); pose(sphere(.4,40),plastique("#22252b",.35),g,(0,0,.5),ech=(1,1,.28)); [pose(en_maille(dalle([(-.2,-.13),(.2,-.13),(0,.2)],0,.05,.015)),plastique("#ffc400"),g,(1.2*math.sin(R(-a)),1.2*math.cos(R(a)),.54),(0,0,a)) for a in (0,90,180,270)]; vue(); return locals()
def b_diag(): # Pause
    studio("#ffb400"); fondu("#ffb400"); m=plastique("#111215",.2); [pose(cube((.95,.9,3.5),.16,5),m,vide(None,(x,.8,.4),(0,13,-20))) for x in (1.45,3.25)]; vue(); return locals()
def b_lignes(): # Pièce
    studio("#0f5f8a"); fondu("#0f5f8a"); m=mat("or","#ffb01e",metal=1,rug=.16); rd=random.Random(3)
    def piece(loc,rot,e): g=vide(None,loc,rot); g.scale=(e,)*3; pose(tour([(0,-.09),(1.15,-.09),(1.2,-.16),(1.38,-.16),(1.44,-.1),(1.44,.1),(1.38,.16),(1.2,.16),(1.15,.09),(0,.09)],96),m,g); [pose(en_maille(texte("K",1.7,.05,.02,POLICE)),m,g,(-.05,0 if s>0 else 0,s*.12),(0 if s>0 else 180,0,0),lisse=False) for s in (1,-1)]
    piece((2.5,.4,.75),(64,-14,0),1.15); [piece(l,r,e) for l,r,e in (((.0,1.6,2.3),(20,40,0),.5),((4.8,1.4,2.2),(75,30,0),.55),((-1.0,.6,-.5),(80,-50,0),.45),((4.9,-.4,-.7),(60,40,0),.5),((1.0,-.6,-1.35),(4,3,0),.55),((1.25,-.5,-1.15),(3,-5,20),.55),((3.3,-.8,-1.38),(2,4,0),.55),((-2.6,2,1.4),(40,20,0),.35))]; vue(expo=-.05); return locals()
MONSTRES=[["..#....#..","...#..#...","..######..",".##o##o##.","##########","#.######.#","#.#....#.#","...#..#..."],["...####...",".########.","##o####o##","##########","..##..##..",".##.##.##.","##......##"],["....##....","...####...","..######..",".##o##o##.",".########.","...#..#...","..#.##.#..",".#.#..#.#."]]
def b_scan(): # Cortège de petits monstres
    studio("#2b3fbf"); fondu("#1f3a8a"); y=plastique("#0d0e11",.15)
    for i,(k,c,x,e) in enumerate(((0,"#ff4d6a",4.1,1.0),(1,"#ffc400",1.9,.92),(2,"#3ddc84",-.1,.8),(0,"#ff8a2a",-1.9,.7),(1,"#f4f4f5",-3.5,.6),(2,"#ff4d6a",-4.9,.5))): g=voxels(MONSTRES[k],.25*e,{"#":plastique(c,.25),"o":y},1.6); g.location=(x,.4+i*.5,-1.6+.25*e*len(MONSTRES[k])/2+(.22*e if i%2 else 0)); g.rotation_euler=(0,R(5 if i%2 else -5),R(-26))
    vue(expo=.05); return locals()
def b_carbon(): # Rejouer
    studio("#e2480a"); fondu("#ff7a1a"); g=vide(None,(2.5,.7,.5),(80,0,-20)); m=plastique("#f7f3e8",.2); p=[(1.45*math.cos(R(a)),1.45*math.sin(R(a))) for a in range(60,361,6)]; q=[(.85*math.cos(R(a)),.85*math.sin(R(a))) for a in range(360,59,-6)]; pose(en_maille(dalle(p+q,-.35,.35,.1)),m,g); pose(en_maille(dalle([(-.75,-.6),(.75,-.6),(0,.62)],-.35,.35,.1)),m,g,(1.15*math.cos(R(57))+.18,1.15*math.sin(R(57))+.14,0),(0,0,-118)); vue(); return locals()
def b_circuit(): # Drapeau à damier
    studio("#101214",1.1); fondu("#2f9e5a"); m=mat("dam","#ffffff",rug=.6); t=N(m,"ShaderNodeUVMap"); c=N(m,"ShaderNodeTexChecker"); c.inputs["Scale"].default_value=12; c.inputs[1].default_value=srgb("#0d0e11"); c.inputs[2].default_value=srgb("#f7f7f4"); nx,ny=120,70; o=grille(nx,ny,6.6,3.9,lambda x,y:(x,y,(.12+.055*(x+3.3))*math.sin(x*1.75+y*.45)+.1*math.sin(x*3.3-y*1.2))); uv=o.data.uv_layers.new(name="u")
    for lp in o.data.loops: v=o.data.vertices[lp.vertex_index].co; uv.data[lp.index].uv=(v.x/6.6+.5,(v.y/3.9)*.59+.5)
    L(m,uv and t.outputs[0],c.inputs[0]); L(m,c.outputs[0],B(m).inputs["Base Color"]); s=o.modifiers.new("s","SOLIDIFY"); s.thickness=.03; pose(o,m); g=vide(None,(-.6,1.1,-1.6),(0,14,-14)); o.parent=g; o.location=(3.35,0,2.95); o.rotation_euler=(R(90),0,0); pose(cyl(.075,6.4,24,.02),mat("ma","#e8eaee",metal=1,rug=.2),g,(0,0,1.9)); pose(sphere(.15,24),plastique("#ffc400"),g,(0,0,5.1)); vue((0,-11,.6),(0,0,.35),45); return locals()
def b_damier(): # Boutons A B X Y
    studio("#c9c4b6"); fondu("#e6dfcc"); g=vide(None,(2.5,.5,.4),(56,10,-16)); pose(cube((5.2,5.2,.5),.24,6),plastique("#24262c",.4),g,(0,0,-.35))
    for t,c,x,y in (("A","#2fbf5a",0,-1.25),("B","#e2342a",1.25,0),("X","#2a6fe2",-1.25,0),("Y","#ffb400",0,1.25)): pose(cyl(.86,.3,72,.05),plastique("#0d0e11",.3),g,(x,y,-.08)); pose(tour([(0,.62),(.4,.6),(.64,.5),(.72,.34),(.72,0),(0,0)],72),mat("b",c,rug=.12,verni=1,trans=.15),g,(x,y,0)); pose(en_maille(texte(t,.8,.015,.006,POLICE)),plastique("#ffffff",.3),g,(x-.02,y,.6),lisse=False)
    vue(); return locals()
def b_topo(): # Trophée
    studio("#5a0f1c",1.1); fondu("#8a1426"); or_=mat("or","#ffb52e",metal=1,rug=.13); g=vide(None,(2.5,.5,-1.6)); g.scale=(1.35,)*3; pose(cube((1.3,1.3,.5),.05),plastique("#111215",.2),g,(0,0,.25)); pose(cube((.7,.02,.22),.01),or_,g,(0,-.66,.25)); pose(tour([(0,.5),(.5,.5),(.5,.6),(.25,.7),(.12,.9),(.12,1.08),(.24,1.2),(.6,1.5),(.8,1.95),(.86,2.6),(.8,2.6),(.72,2.0),(.45,1.6),(0,1.5)],96),or_,g)
    for s in (-1,1): tube([(s*.78,0,2.35),(s*1.3,0,2.45),(s*1.38,0,1.9),(s*.95,0,1.55),(s*.58,0,1.48)],.075,or_).parent=g
    e=[(math.sin(k*math.pi/5)*(.36 if k%2==0 else .15),math.cos(k*math.pi/5)*(.36 if k%2==0 else .15)) for k in range(10)]; pose(en_maille(dalle(e,-.03,.05,.02)),plastique("#e2342a",.15),g,(0,-.78,2.05),(83,0,0)); vue(expo=-.05); return locals()
def b_soleil(): # Numéro 1 sur le podium
    studio("#1f7a4a"); fondu("#146b43"); b=plastique("#f7f3e8",.35); [pose(cube((1.75,1.7,h),.05),b,None,(x,1.2,-1.6+h/2),(0,0,0),lisse=False) for x,h in ((2.5,1.35),(.65,.85),(4.35,.55))]; lettres("1",3.4,.4,.09,mat("or","#ffc02e",metal=.85,rug=.3,verni=1),(2.5,1.1,1.0),(90,0,-14)); [lettres(t,.7,.03,.01,plastique("#e2342a",.3),(x,.32,z)) for t,x,z in (("2",.65,-1.15),("3",4.35,-1.3))]; vue((0,-11,.6),(0,0,.2),43); return locals()
COEUR=["..##..##..",".#oo##oo#.","#oooooooo#","#ooioooo.#","#oioooooo#",".#oooooo#.","..#oooo#..","...#oo#...","....##...."]; COEUR=[l.replace(".#","o#") if i==3 else l for i,l in enumerate(COEUR)]
def b_glitch(): # Cœur en pixels
    studio("#ff9ab8",.95); fondu("#ff8fb0"); g=voxels(COEUR,.44,{"#":plastique("#16110f",.25),"o":plastique("#e8203a",.15),"i":plastique("#ffffff",.15)},2.0); g.location=(2.5,.8,.4); g.rotation_euler=(0,R(-7),R(-27))
    for x,z,e,r in ((-.6,-1.12,.12,14),(-2.0,-1.12,.12,-12)): k=voxels(COEUR,e,{"#":plastique("#16110f",.25),"o":plastique("#e8203a",.15),"i":plastique("#ffffff",.15)},2.0); k.location=(x,.4,z); k.rotation_euler=(0,0,R(r-10))
    vue(); return locals()
def b_etoiles(): # Manette
    studio("#2a6fe2"); fondu("#1c5fd0"); g=vide(None,(2.5,.4,.45),(58,8,-22)); co=plastique("#f4f1e8",.3); no=plastique("#16181c",.3)
    c=[(-1.1,.95),(1.1,.95),(1.75,.85),(2.15,.3),(2.45,-.75),(2.3,-1.4),(1.85,-1.55),(1.45,-1.25),(.95,-.55),(-.95,-.55),(-1.45,-1.25),(-1.85,-1.55),(-2.3,-1.4),(-2.45,-.75),(-2.15,.3),(-1.75,.85)]
    cu=bpy.data.curves.new("m","CURVE"); cu.dimensions="2D"; cu.fill_mode="BOTH"; cu.extrude=.12; cu.bevel_depth=.24; cu.bevel_resolution=8; cu.offset=-.2; s=cu.splines.new("NURBS"); s.points.add(len(c)-1); s.use_cyclic_u=True; s.order_u=3
    for p,(x,y) in zip(s.points,c): p.co=(x,y,0,1)
    o=bpy.data.objects.new("m",cu); sc.collection.objects.link(o); pose(en_maille(o),co,g)
    pose(en_maille(dalle([(-.17,-.5),(.17,-.5),(.17,-.17),(.5,-.17),(.5,.17),(.17,.17),(.17,.5),(-.17,.5),(-.17,.17),(-.5,.17),(-.5,-.17),(-.17,-.17)],0,.14,.04)),no,g,(-1.35,.35,.34))
    for k,x,y in (("#ffb400",0,.36),("#2fbf5a",0,-.36),("#e2342a",.36,0),("#2a6fe2",-.36,0)): pose(cyl(.17,.18,40,.05),plastique(k,.12),g,(1.35+x,.35+y,.38))
    for x in (-.68,.68): pose(cyl(.42,.08,48,.03),no,g,(x,-.32,.36)); pose(cyl(.15,.3,32,.02),no,g,(x,-.32,.5)); pose(tour([(0,.06),(.24,.05),(.33,.11),(.36,.05),(.33,-.04),(0,-.04)],48),no,g,(x,-.32,.68))
    pose(en_maille(dalle([(-.18,-.15),(.12,-.15),(.18,.15),(-.12,.15)],0,.06,.02)),plastique("#ffc400"),g,(0,.42,.36)); [pose(cube((.95,.4,.3),.1,5),no,g,(s*1.45,.98,.0),(0,0,-s*8)) for s in (-1,1)]; vue(); return locals()
def b_manche(): # Manche 3
    studio("#ff6a3a"); fondu("#5a2ea6" if False else "#c23a1e"); lettres("3",4.6,.45,.1,plastique("#f7f3e8",.18),(2.8,1.0,.4),(88,0,-18)); lettres("MANCHE",1.0,.14,.03,plastique("#ffc400",.2),(.3,-.3,-1.05),(90,0,-8)); vue(); return locals()
def b_continue(): # Continue ?
    monde(.03,0,"#0a1420"); m=mouille("#0c0f14",.6,.03,.25); fondu("#0c0f14",-1.7,3.6,m); s=.42; seg=lambda x,z,h,al,g:pose(cube((.2,.16,1.0) if h else (1.0,.16,.2),.07),emis("s","#ff2a10",2.6) if al else mat("e","#1c1210",rug=.4),g,(x,0,z))
    g=vide(None,(3.4,.9,.35),(0,0,-16)); g.scale=(1.25,)*3; [seg(x,z,h,a,g) for x,z,h,a in ((0,1.2,0,1),(-.6,.6,1,1),(.6,.6,1,1),(0,0,0,1),(-.6,-.6,1,0),(.6,-.6,1,1),(0,-1.2,0,1))]; pose(cube((2.2,.3,3.2),.1),plastique("#0d0e11",.3),g,(0,.2,0))
    lettres("CONTINUE ?",.9,.05,.012,emis("t","#ffc21f",1.7),(-.35,.4,.15),(90,0,-6)); zone((3.2,.4,.4),2,130,"#ff4a2a",vers=(2,-5,-2)); zone((-5,-4,4),2,60,"#5a90ff",ty=5); vue((0,-11,.3),(0,0,0),44,expo=.3); return locals()
def b_record(): # Nouveau record : tableau à palettes
    studio("#0d0e11",.9); fondu("#1a7f8a"); g=vide(None,(1.6,.7,.35),(0,0,-15)); pose(cube((7.2,.8,2.5),.14,5),plastique("#111215",.3),g); pa=mat("pal","#1f2126",rug=.55); pb=mat("pal2","#282b31",rug=.5)
    for i,t in enumerate("999999"):
        x=-2.85+i*1.14; pose(cube((1.0,.12,.86),.06),pb,g,(x,-.42,.45)); pose(cube((1.0,.12,.86),.06),pa,g,(x,-.42,-.45)); o=lettres(t,1.75,.012,.004,plastique("#ffc400",.3),(x-.03,-.5,0)); o.parent=g; pose(cube((1.02,.05,.028),0),plastique("#050506",.5),g,(x,-.515,0))
    [pose(sphere(.13,20),mat("am","#fff2c0","#ffc85a",1.6,rug=.3),g,(-3.45+i*.627,-.1,z)) for i in range(12) for z in (1.42,-1.42)]; o=lettres("NOUVEAU RECORD",.62,.05,.015,plastique("#f7f3e8",.25),(0,-.1,1.95)); o.parent=g; vue((0,-11,.6),(0,0,.45),45); return locals()

exec(open(os.path.join(ICI,"anim_bannieres.py")).read())
if __name__=="__main__":
    tous=[k for k in list(globals()) if k.startswith("b_") and callable(globals()[k])]; liste=tous if ids=="tout" else ids.split(",")
    # 5e réglage : dossier des images animées (« images », puis combien par boucle ; 0 = la durée prévue pour chaque scène)
    NB=int(args()[4]) if len(args())>4 else None
    for i in liste:
        for d in (bpy.data.objects,bpy.data.lights,bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.metaballs,bpy.data.cameras):
            for x in list(d): d.remove(x)
        ANIMS.clear(); v=__import__("types").SimpleNamespace(**globals()[i]()); globals()["m_"+i](v)
        if NB is None:
            for a in ANIMS: a(0)
            rendu(f"{out}/{i}.png")
        else: sc.cycles.max_bounces=6; sc.cycles.adaptive_threshold=.04; joue(f"{out}/{i}",NB or DUREE.get(i,80),0 if NB else RACCORD.get(i,0))
        print("RENDU",i,len(bpy.data.objects),flush=True)
