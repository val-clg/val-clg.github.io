# Cadres de photo de profil en 3D : blender -b -P cadres.py -- dossier taille échantillons id1,id2…  (ou « tout »)
# La photo est un écusson (carré à deux coins coupés) qui occupe le milieu de l'image, sur 1/1,6 de sa largeur : ne rien poser devant.
import os; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"studio.py")).read())
from mathutils import Matrix
out,T,SPP,ids=args()[0],int(args()[1]),int(args()[2]),args()[3]
POLICE=os.path.join(ICI,"BarlowSemiCondensed-ExtraBoldItalic.ttf")
E=[(-.56,1),(1,1),(1,-.48),(.56,-1),(-1,-1),(-1,.48)]                      # écusson, demi-côté 1
def retrait(p,d):
    n=len(p); a=sum(p[i][0]*p[(i+1)%n][1]-p[(i+1)%n][0]*p[i][1] for i in range(n)); k=1 if a>0 else -1; l=[]
    for i in range(n): (x,y),(X,Y)=p[i],p[(i+1)%n]; L_=math.hypot(X-x,Y-y); tx,ty=(X-x)/L_,(Y-y)/L_; l.append((x-ty*d*k,y+tx*d*k,tx,ty))
    r=[]
    for i in range(n): c,q=l[i],l[i-1]; den=q[2]*c[3]-q[3]*c[2]; u=((c[0]-q[0])*c[3]-(c[1]-q[1])*c[2])/den; r.append((q[0]+q[2]*u,q[1]+q[3]*u))
    return r
def contour(d=0,pas=.03,rond=0):
    """points réguliers sur l'écusson agrandi de d : (point, tangente, normale vers l'extérieur, abscisse 0-1)"""
    p=retrait(E,-d); seg=[(p[i],p[(i+1)%6]) for i in range(6)]; tot=sum(math.dist(*s) for s in seg); r=[]; s0=0
    for a,b in seg:
        l=math.dist(a,b); n=max(1,round(l/pas)); tx,ty=(b[0]-a[0])/l,(b[1]-a[1])/l
        for i in range(n): u=i/n; r.append((Vector((a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,0)),Vector((tx,ty,0)),Vector((-ty,tx,0)),(s0+l*u)/tot))
        s0+=l
    if rond:
        for _ in range(rond):
            q=[(r[i-1][0]+r[i][0]*2+r[(i+1)%len(r)][0])/4 for i in range(len(r))]; r=[(q[i],*r[i][1:]) for i in range(len(r))]
        q=[x[0] for x in r]; r=[(q[i],(t:=(q[(i+1)%len(q)]-q[i-1]).normalized()),Vector((-t.y,t.x,0)),r[i][3]) for i in range(len(r))]
    return r
def anneau(d0,d1,z0,z1,b=.02,m=None): o=en_maille(dalle(retrait(E,-d1),z0,z1,b,[retrait(E,-d0)[::-1]])); return pose(o,m,lisse=False)
def boudin(d,r,m,rond=3,f=None,pas=.03,seg=20,plat=1):
    """tuyau qui suit l'écusson ; f(abscisse, angle) déforme le rayon"""
    c=contour(d,pas,rond); bm=bmesh.new(); an=[]
    for p,t,n,s in c: an.append([bm.verts.new(p+(n*math.cos(2*math.pi*k/seg)+Vector((0,0,plat))*math.sin(2*math.pi*k/seg))*r*(f(s,2*math.pi*k/seg) if f else 1)) for k in range(seg)])
    for i in range(len(an)):
        A,B_=an[i],an[(i+1)%len(an)]
        for k in range(seg): bm.faces.new((A[k],B_[k],B_[(k+1)%seg],A[(k+1)%seg]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); return pose(maille("boudin",bm),m)
def pose_sur(o,p,t,n,ech=1,tourne=0,z=0,incl=0):
    k=o.copy(); k.hide_render=False; sc.collection.objects.link(k); ma=Matrix((t,n,t.cross(n))).transposed().to_4x4(); k.matrix_world=Matrix.Translation(p+Vector((0,0,z)))@ma@Matrix.Rotation(R(incl),4,"X")@Matrix.Rotation(R(tourne),4,"Z")@Matrix.Diagonal((*((ech,)*3 if isinstance(ech,(int,float)) else ech),1)); return k
def modele(o): o.hide_render=True; return o        # sert de moule : seules ses copies sont rendues
def plastique(c,rug=.2): return mat("pl",c,rug=rug,verni=.9,vernirug=.05)
DOME=[(0,"#404040"),(.5,"#d8dce4"),(.68,"#ffffff"),(.82,"#5a5e68"),(1,"#30333a")]; METAL=[(0,"#202020"),(.5,"#e8ecf4"),(.62,"#3a3d44"),(.74,"#ffffff"),(.88,"#7c828e"),(1,"#c8ccd4")]
def lum(f=1): degrade(DOME,.75); zone((-3,4,5),2,190*f); zone((4,1,4),1,130*f,ty=5); zone((0,-4,4),3,70*f)
def bosse(r,a,g,s=6):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=s,radius=r); k=bpy.context.object
    for q in k.data.vertices: q.co*=1+a*noise.noise(q.co/r*1.3+Vector((g,0,0)))+a*.4*noise.noise(q.co/r*3.3+Vector((g,4,0)))
    return k

def f_glace(): # Glaçon : cristaux qui poussent sur le bord
    degrade(DOME,.9); zone((-3,4,5),1.5,170,"#ffffff",ty=4); zone((4,0,3),1,200,"#9fdcff",ty=5); g=mat("gl","#9fdcff",rug=.1,trans=.35,ior=1.31,verni=1); B(g).inputs["Emission Color"].default_value=srgb("#1f8fe0"); B(g).inputs["Emission Strength"].default_value=.05; relief(g,bruit(g,5,8,.65).outputs[0],.7,.05); boudin(.1,.095,g,1,lambda s,a:1+.35*noise.noise(Vector((s*60,math.cos(a)*1.2,math.sin(a)*1.2))),.015,24); rd=random.Random(5)
    bm=bmesh.new(); b=[bm.verts.new((math.cos(k*math.pi/3),0,math.sin(k*math.pi/3))) for k in range(6)]; h=[bm.verts.new((.8*math.cos(k*math.pi/3),4.2,.8*math.sin(k*math.pi/3))) for k in range(6)]; p=bm.verts.new((.1,5.6,0)); [bm.faces.new((b[i],b[(i+1)%6],h[(i+1)%6],h[i])) for i in range(6)]; [bm.faces.new((h[i],h[(i+1)%6],p)) for i in range(6)]; bm.faces.new(b[::-1]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); c=modele(pose(maille("c",bm),g,lisse=False))
    for q,t,n,s in contour(.08,.075): 
        k=noise.noise(Vector((s*14,2,0)))*.5+.62; pose_sur(c,q,t,n,(rd.uniform(.035,.07),rd.uniform(.035,.07)*k*1.3,rd.uniform(.035,.065)),rd.uniform(-34,34),rd.uniform(-.04,.08),rd.uniform(-10,24))
    return locals()
def f_ronces(): # Ronces : deux tiges tressées, épines et baies
    lum(1.1); v=mat("tige","#2f5a34",rug=.45); relief(v,bruit(v,14,6).outputs[0],.5,.02); ep=mat("ep","#d9c79a",rug=.35); ba=plastique("#d7261e",.12); rd=random.Random(4); c=contour(.12,.03,3); n=len(c)
    for ph,r in ((0,.05),(math.pi,.045),(1.6,.03)):
        cu=bpy.data.curves.new("r","CURVE"); cu.dimensions="3D"; cu.bevel_depth=r; cu.bevel_resolution=5; s=cu.splines.new("POLY"); s.points.add(n-1); s.use_cyclic_u=True
        for i,(q,(p,t,no,u)) in enumerate(zip(s.points,c)): a=u*2*math.pi*7+ph; w=.062+.02*math.sin(u*31); q.co=(*(p+no*math.cos(a)*w+Vector((0,0,math.sin(a)*w))),1)
        o=bpy.data.objects.new("r",cu); sc.collection.objects.link(o); cu.materials.append(v)
    bpy.ops.mesh.primitive_cone_add(radius1=.03,depth=.15,vertices=16); e=bpy.context.object; e.data.transform(Matrix.Rotation(R(-90),4,"X")@Matrix.Translation((0,0,.09))); modele(pose(e,ep)); [pose_sur(e,p,t,no,rd.uniform(.8,1.35),rd.uniform(-45,45),.03,rd.uniform(-30,60)) for p,t,no,u in c[::5]]
    b=modele(pose(sphere(.055,20),ba))
    for i in rd.sample(range(n),13): p,t,no,u=c[i]; [pose_sur(b,p+no*rd.uniform(-.02,.1)+t*rd.uniform(-.06,.06),t,no,rd.uniform(.75,1.1),0,rd.uniform(.05,.1)) for _ in range(2)]
    return locals()
def f_reacteur(): # Réacteur : bloc de métal et cellules qui brillent
    lum(); me=mat("me","#3a3e47",metal=.9,rug=.34); cl=mat("cl","#c9ced8",metal=1,rug=.22); em=mat("em","#062a30","#19d8ff",1.5); anneau(.01,.07,-.1,.12,.02,cl); anneau(.07,.24,-.12,.05,.03,me); anneau(.115,.185,.02,.07,.008,em); anneau(.24,.27,-.1,.0,.01,cl); d=modele(pose(cube((.055,.17,.13),.015),me,lisse=False)); v=modele(pose(cyl(.028,.06,6,.006),cl))
    for i,(p,t,n,s) in enumerate(contour(.15,.115)): pose_sur(d,p,t,n,1,0,.05)
    for x,y in E: q=Vector((x*1.17,y*1.17,.02)); o=pose(cyl(.095,.2,6,.02),cl,None,q); pose(cyl(.05,.22,24,.01),em,None,q)
    return locals()
def f_lave(): # Coulée : roche craquelée
    lum(.7); m=mat("cr","#141010",rug=.7); v=N(m,"ShaderNodeTexVoronoi",feature="DISTANCE_TO_EDGE"); v.inputs["Scale"].default_value=5.2; t=N(m,"ShaderNodeTexCoord"); nz=bruit(m,6,4); mx=N(m,"ShaderNodeVectorMath",operation="MULTIPLY_ADD"); mx.inputs[1].default_value=(.12,)*3; L(m,nz.outputs[1],mx.inputs[0]); L(m,t.outputs["Object"],mx.inputs[2]); L(m,mx.outputs[0],v.inputs["Vector"]); r=rampe(m,v.outputs[0],[(0,"#ffffff"),(.05,"#ffffff"),(.13,"#000000")]); f=N(m,"ShaderNodeMath",operation="MULTIPLY"); f.inputs[1].default_value=1.7; L(m,r.outputs[0],f.inputs[0]); L(m,f.outputs[0],B(m).inputs["Emission Strength"]); rampe(m,r.outputs[0],[(0,"#ff1a00"),(.5,"#ff5a00"),(1,"#ffb01a")],B(m).inputs["Emission Color"]); h=rampe(m,v.outputs[0],[(0,"#000000"),(.25,"#ffffff")]); relief(m,h.outputs[0],1,.05)
    boudin(.13,.12,m,2,lambda s,a:1+.35*noise.noise(Vector((s*46,math.cos(a)*1.4,math.sin(a)*1.4)))+.16*noise.noise(Vector((s*130,math.cos(a)*3,math.sin(a)*3))),.015,36); rd=random.Random(2); c=contour(.2,.03)
    for _ in range(15): p,t,n,s=rd.choice(c); k=pose(bosse(rd.uniform(.05,.105),.6,_,4),m,None,p+n*rd.uniform(-.02,.1)); k.location.z=rd.uniform(-.05,.05)
    go=mat("go","#ff5a00","#ff6a10",1.3,rug=.2); [pose(sphere(rd.uniform(.012,.03),12),go,None,p+n*rd.uniform(.05,.2)) for p,t,n,s in rd.sample(c,16)]
    return locals()
def f_mercure(): # Mercure : métal liquide qui ondule
    degrade(METAL,1.0); zone((-3,4,4),1,150,"#8adcff",ty=5); zone((4,-2,3),1,130,"#ff8a4a",ty=5); m=mat("me","#eef2f8",metal=1,rug=.045); boudin(.12,.1,m,10,lambda s,a:1+.42*noise.noise(Vector((s*22,math.cos(a)*.5,math.sin(a)*.5+3)))+.2*math.sin(s*2*math.pi*9),.012,40); rd=random.Random(6); c=contour(.24,.03,6); [pose(sphere(r:=rd.uniform(.02,.065),40),m,None,p+n*(rd.uniform(-.03,.1)),None,(1,rd.uniform(.85,1.2),1)) for p,t,n,s in rd.sample(c,17)]
    return locals()
def f_anneau(): # Astéroïdes : ceinture de roches et de glace en orbite
    lum(1.3); ro=mat("ro","#8a7a6c",rug=.9); relief(ro,bruit(ro,5,9,.7,coord="Object").outputs[0],1,.05); r2=mat("r2","#c9b08c",rug=.85); relief(r2,bruit(r2,6,8).outputs[0],1,.05); gl=mat("gl","#8fd8ff","#3aa8ff",.15,rug=.1,verni=1); an=mat("an","#ffb45a","#ff8a2a",.9,rug=.4); anneau(.02,.045,-.02,.02,.008,an); anneau(.235,.25,-.02,.0,.005,an); rd=random.Random(11); mo=[modele(pose(bosse(1,.85,i,4),m)) for i,m in enumerate((ro,ro,r2,ro,gl))]
    for p,t,n,s in contour(.14,.034): k=.5+.9*max(0,noise.noise(Vector((s*17,1,0)))+.35); [pose_sur(rd.choice(mo),p+n*rd.gauss(0,.045),t,n,rd.uniform(.014,.062)*k,rd.uniform(0,360),rd.uniform(-.05,.07),rd.uniform(0,360)) for _ in range(3)]
    for a,e in ((1.05,.16),(3.9,.13)): p=Vector((1.18*math.cos(a),1.18*math.sin(a),.06)); pose(bosse(e,.6,int(a*9),5),ro,None,p)
    return locals()
def f_orliquide(): # Or liquide : coulures épaisses
    degrade(METAL,1.15); zone((-3,4,5),1.2,160,"#fff2d0",ty=5); zone((4,0,3),1,90,"#ffffff",ty=5); m=mat("or","#ffc02e",metal=1,rug=.09); boudin(.11,.1,m,5,lambda s,a:1+.18*noise.noise(Vector((s*18,math.cos(a),math.sin(a)))),.015,36); mb=bpy.data.metaballs.new("g"); mb.resolution=mb.render_resolution=.014; mb.threshold=.3; o=bpy.data.objects.new("g",mb); sc.collection.objects.link(o); mb.materials.append(m); rd=random.Random(8)
    def el(x,y,z,r): e=mb.elements.new(); e.co=(x,y,z); e.radius=r
    for p,t,n,s in contour(.12,.05): el(*p,.13)
    for x,l in ((-.92,.2),(-.66,.38),(-.42,.16),(-.12,.3),(.14,.14),(.4,.42),(.58,.2)):
        y=-1.1
        for k in range(int(l/.022)): el(x+.012*math.sin(k*.6),y-k*.022,0,.074-.018*k*.022/l)
        el(x,y-l,.0,.12)
    for x,l in ((1.12,.34),(1.1,-.1),(-1.12,.05)): [el(x+.03,.45-l-k*.03,.05,.085-.004*k) for k in range(6)]
    return locals()
def f_portail(): # Portail : pierres gravées et énergie
    lum(.85); pi=mat("pi","#7c7570",rug=.8); relief(pi,bruit(pi,7,10,.7).outputs[0],1,.05); en=mat("en","#ff6a10","#ff7a18",1.5); nz=bruit(en,7,6,.6,1.5); rampe(en,nz.outputs[0],[(.32,"#8a1a00"),(.48,"#ff5a08"),(.6,"#ffd27a")],B(en).inputs["Emission Color"]); boudin(.05,.055,en,2,lambda s,a:1+.5*noise.noise(Vector((s*60,math.cos(a),0))),.012,16); ru=mat("ru","#ffb03a","#ffa020",1.6); rd=random.Random(3); c=contour(.18,.02); n=22
    for i in range(n):
        p,t,no,s=c[int(len(c)*i/n)]; b=cube((.3,.22,.22),.03,3); [setattr(v,"co",v.co*(1+.16*noise.noise(v.co*9+Vector((i,0,0))))) for v in b.data.vertices]; modele(pose(b,pi,lisse=False)); pose_sur(b,p,t,no,rd.uniform(.94,1.1),rd.uniform(-4,4),rd.uniform(-.02,.03))
        if i%2==0: q=lettres_rune(i,ru); pose_sur(q,p,t,no,1,0,.105)
    ec=modele(pose(sphere(1,10),ru)); [pose_sur(ec,p+no*rd.uniform(-.02,.2),t,no,rd.uniform(.006,.016),0,.12) for p,t,no,s in rd.sample(c,46)]
    return locals()
def lettres_rune(i,m):
    tr=[[(-1,-1),(-1,1),(1,0)],[(-1,1),(0,-1),(1,1)],[(-1,-1),(1,1)],[(0,-1),(0,1),(1,.2)],[(-1,0),(0,1),(1,0),(0,-1),(-1,0)]][i//2%5]; cu=bpy.data.curves.new("r","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.009; s=cu.splines.new("POLY"); s.points.add(len(tr)-1)
    for q,(x,y) in zip(s.points,tr): q.co=(x*.04,y*.055,0,1)
    o=bpy.data.objects.new("r",cu); sc.collection.objects.link(o); cu.materials.append(m); return modele(o)
def f_dragon(): # Dragon : il s'enroule autour de la photo, la tête posée en bas à droite
    lum(1.15); zone((3,-4,3),1,120,"#ff6a2a"); ec=mat("ec","#a3161c",rug=.3,verni=.7,vernirug=.1,metal=.2); oi=N(ec,"ShaderNodeObjectInfo"); rampe(ec,oi.outputs["Random"],[(0,"#5a0a10"),(.5,"#a8161c"),(1,"#e2401e")],B(ec).inputs["Base Color"]); co=mat("co","#f0d9a8",rug=.35,verni=.4); sb=mat("sb","#3a0a0c",rug=.5); c=contour(.1,.02,8); n=len(c); deb=int(n*.44)
    long_=int(n*.985); r=lambda u:.125*(min(1,.22+u*1.5))*(1-.12*max(0,(u-.85)/.15))    # u : 0 queue, 1 cou
    def pt(i): p,t,no,s=c[(deb+i)%n]; u=i/long_; return p+no*(.03*math.sin(u*26)),t,no,u
    bm=bmesh.new(); an=[]
    for i in range(0,long_,2): p,t,no,u=pt(i); an.append([bm.verts.new(p+(no*math.cos(a)+Vector((0,0,1))*math.sin(a))*r(u)*.93) for a in [2*math.pi*k/16 for k in range(16)]])
    for A,B_ in zip(an,an[1:]): [bm.faces.new((A[k],B_[k],B_[(k+1)%16],A[(k+1)%16])) for k in range(16)]
    pose(maille("corps",bm),sb)
    bm=bmesh.new(); g=[[bm.verts.new(((k/8*2-1)*(1-v**3)*1.0,-1+v*2.3,.34*(1-(k/8*2-1)**2)*(1-v**4)+.1)) for k in range(9)] for v in [j/7 for j in range(8)]]; [bm.faces.new((g[j][k],g[j][k+1],g[j+1][k+1],g[j+1][k])) for j in range(7) for k in range(8)]; e=maille("e",bm); s=e.modifiers.new("s","SOLIDIFY"); s.thickness=.12; modele(pose(e,ec)); i=0; rang=0
    while i<long_:
        p,t,no,u=pt(i); ra=r(u)
        for k in range(7):
            a=R(-20+k*220/6+(18 if rang%2 else 0)); d=(no*math.cos(a)+Vector((0,0,1))*math.sin(a)); q=p+d*ra; y=-t; x=y.cross(d).normalized(); o=e.copy(); o.hide_render=False; sc.collection.objects.link(o); w=ra*.4; o.matrix_world=Matrix.Translation(q)@Matrix((x,y,d)).transposed().to_4x4()@Matrix.Rotation(R(14),4,"X")@Matrix.Diagonal((w,w*.95,w,1))
        if rang%2==0 and .12<u<.97: bpy.ops.mesh.primitive_cone_add(radius1=ra*.3,depth=ra*1.25,vertices=12); k=bpy.context.object; pose(k,co); d=(no*.9+Vector((0,0,.45))-t*.55).normalized(); k.matrix_world=Matrix.Translation(p+(no*.8+Vector((0,0,.6))).normalized()*ra*1.3)@d.to_track_quat("Z","Y").to_matrix().to_4x4()
        i+=max(3,round(ra*.62/.02)); rang+=1
    # tête
    p,t,no,u=pt(long_-1); g=vide(None,p+t*.12+Vector((0,0,.08))); g.matrix_world=Matrix.Translation(p+t*.1+no*.04+Vector((0,0,.1)))@Matrix((t,no,t.cross(no))).transposed().to_4x4()@Matrix.Rotation(R(-14),4,"Z"); g.scale=(1.28,)*3
    cr=pose(bosse(.15,.12,2,5),ec,g,(0,0,0),None,(1.15,.95,.8)); pose(bosse(.1,.14,5,5),ec,g,(.19,-.01,-.02),None,(1.5,.8,.6)); pose(bosse(.085,.1,7,5),sb,g,(.15,-.02,-.075),None,(1.7,.85,.4)); jau=mat("oeil","#ffd23f","#ffc020",1.6,rug=.1)
    for s in (-1,1):
        pose(sphere(.03,20),jau,g,(.09,s*.095,.075)); pose(sphere(.012,12),mat("pu","#000000",rug=.1),g,(.112,s*.108,.09),None,(.6,1,1.8)); pose(bosse(.05,.1,3,4),ec,g,(.07,s*.09,.115),(0,18,s*20),(1.7,.6,.45)); pose(sphere(.014,12),sb,g,(.33,s*.035,.03))
        cu=bpy.data.curves.new("corne","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.042; cu.bevel_resolution=6; q=cu.splines.new("NURBS"); q.points.add(3); q.use_endpoint_u=True; q.order_u=4
        for w,(x,y,z,ry) in zip(q.points,((-.05,s*.07,.08,1),(-.18,s*.12,.17,.85),(-.3,s*.17,.17,.55),(-.42,s*.17,.25,.04))): w.co=(x,y,z,1); w.radius=ry
        o=bpy.data.objects.new("corne",cu); sc.collection.objects.link(o); pose(o,None,g); cu.materials.append(co); [pose(tooth(co),None,g,(.2+.05*k,s*.062,-.055),(180,0,0)) for k in range(3)]
    return locals()
def tooth(m): bpy.ops.mesh.primitive_cone_add(radius1=.012,depth=.05,vertices=8); return pose(bpy.context.object,m)

# ---------- cadres d'avant, refaits en volume ----------
def f_neon(): # Sauce : ketchup et moutarde en zigzag
    lum(); k=plastique("#c8140e",.12); y=plastique("#ffb400",.12); boudin(.11,.1,k,4,lambda s,a:1+.12*noise.noise(Vector((s*20,math.cos(a),math.sin(a)))),.02,28); c=contour(.11,.016,4); cu=bpy.data.curves.new("m","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.03; cu.bevel_resolution=6; s=cu.splines.new("NURBS"); pts=[p+n*.075*math.sin(u*2*math.pi*26)+Vector((0,0,.1)) for p,t,n,u in c][::2]; s.points.add(len(pts)-1); s.use_cyclic_u=True; s.order_u=4
    for q,p in zip(s.points,pts): q.co=(*p,1)
    o=bpy.data.objects.new("m",cu); sc.collection.objects.link(o); cu.materials.append(y)
    return locals()
def rayures(coul,pas,mu=.03):
    m=plastique("#ffffff",.16); t=N(m,"ShaderNodeTexCoord"); s=N(m,"ShaderNodeSeparateXYZ"); L(m,t.outputs["Object"],s.inputs[0]); a=N(m,"ShaderNodeMath",operation="ADD"); L(m,s.outputs[0],a.inputs[0]); L(m,s.outputs[1],a.inputs[1]); d=N(m,"ShaderNodeMath",operation="MULTIPLY"); d.inputs[1].default_value=1/pas; L(m,a.outputs[0],d.inputs[0]); f=N(m,"ShaderNodeMath",operation="FRACT"); L(m,d.outputs[0],f.inputs[0]); r=rampe(m,f.outputs[0],[(i/len(coul),c) for i,c in enumerate(coul)]+[(1,coul[-1])],B(m).inputs["Base Color"]); r.color_ramp.interpolation="CONSTANT"; return m
def f_pixel(): lum(); boudin(.115,.1,rayures(("#6e9a1f","#f4f1e4"),.27),2,None,.02,28); return locals() # Rayures : sucre d'orge
def f_point(): # Décalé : deux anneaux qui se chevauchent
    lum(); a=anneau(.02,.13,-.12,-.02,.025,plastique("#ff6a9c")); a.location.x+=.075; a.location.y-=.075; b=anneau(.02,.13,.0,.1,.025,plastique("#6fdcb0")); b.location.x-=.045; b.location.y+=.045
    return locals()
def f_givre(): # Carreaux : dés de deux couleurs
    lum(); a,b=[modele(pose(cube((.13,.115,.13),.022),plastique(c,.25),lisse=False)) for c in ("#e9cf9b","#1a1613")]
    for k,d in enumerate((.075,.19)): [pose_sur((a,b)[(i+k)%2],p,t,n,1,0,.02 if (i+k)%2 else -.01) for i,(p,t,n,s) in enumerate(contour(d,.132))]
    return locals()
def f_prism(): # Serpent : corps à anneaux et tête
    lum(); m=rayures(("#ff7aa8","#ff7aa8","#5a1020"),.42); c=contour(.1,.02,6); n=len(c); bm=bmesh.new(); an=[]; fin=int(n*.94)
    for i in range(fin): p,t,no,s=c[(i+int(n*.5))%n]; u=i/fin; r=.1*min(1,.12+u*3); an.append([bm.verts.new(p+no*.035*math.sin(u*40)+(no*math.cos(a)+Vector((0,0,1))*math.sin(a))*r) for a in [2*math.pi*k/24 for k in range(24)]])
    for A,B_ in zip(an,an[1:]): [bm.faces.new((A[k],B_[k],B_[(k+1)%24],A[(k+1)%24])) for k in range(24)]
    pose(maille("s",bm),m); p,t,no,s=c[(fin+int(n*.5))%n]; g=vide(); g.matrix_world=Matrix.Translation(p+no*.03)@Matrix((t,no,t.cross(no))).transposed().to_4x4(); pose(sphere(.15,40),plastique("#ff7aa8",.18),g,(.06,0,.03),None,(1.35,1,.8)); [(pose(sphere(.045,24),plastique("#ffffff",.1),g,(.13,s*.085,.1)),pose(sphere(.024,20),plastique("#0a0a0c",.05),g,(.158,s*.095,.128))) for s in (-1,1)]; la=plastique("#c8140e",.2); pose(cube((.16,.02,.012),.004),la,g,(.31,0,0)); [pose(cube((.07,.018,.012),.004),la,g,(.41,s*.02,0),(0,0,s*32)) for s in (-1,1)]
    return locals()
def f_circuit(): # Défilé : fanions
    lum(); no=plastique("#16181c",.3); boudin(.05,.032,no,1,None,.03,16); col=[plastique(c,.25) for c in ("#ff7a1a","#ffc400","#f4f1e4","#2a9fd8")]; tri=[modele(pose(en_maille(dalle([(-.085,0),(.085,0),(0,.2)],-.014,.014,.01)),m,lisse=False)) for m in col]; [pose_sur(tri[i%4],p,t,n,1,0,.0,(12 if i%2 else -8)) for i,(p,t,n,s) in enumerate(contour(.06,.168))]
    return locals()
def f_orbit(): # Battement : cœurs et pouls
    lum(); ro=plastique("#e2203a",.14); no=plastique("#1a0a0e",.25); anneau(.01,.21,-.1,.0,.025,no); em=mat("em","#ff4d6a","#ff3a5a",1.5); c=contour(.11,.012); cu=bpy.data.curves.new("p","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.013; s=cu.splines.new("POLY"); s.points.add(len(c)-1); s.use_cyclic_u=True
    def h(u): f=(u*14)%1; return .085*(1-abs(f-.3)/.05) if abs(f-.3)<.05 else -.065*(1-abs(f-.4)/.05) if abs(f-.4)<.05 else 0
    for q,(p,t,n,u) in zip(s.points,c): q.co=(*(p+n*h(u)+Vector((0,0,.03))),1)
    o=bpy.data.objects.new("p",cu); sc.collection.objects.link(o); cu.materials.append(em); pt=[(16*math.sin(a)**3/17,(13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a))/17) for a in [2*math.pi*i/60 for i in range(60)]]; co=en_maille(dalle([(x*.2,y*.2) for x,y in pt],-.03,.1,.018)); pose(co,ro,None,(1.02,-1.0,.08),(0,0,-10)); k=co.copy(); sc.collection.objects.link(k); k.location=(-1.06,1.02,.06); k.scale=(.7,)*3; k.rotation_euler=(0,0,R(14))
    return locals()
def f_onde(): # Guirlande : ampoules allumées
    lum(.8); no=plastique("#14251c",.4); boudin(.06,.028,no,1,lambda s,a:1+.25*math.sin(s*400+a),.012,12); cs=("#ff3a4d","#ffc400","#3ddc84","#2a9fff","#ff8a2a"); am=[modele(pose(tour([(0,.27),(.03,.262),(.06,.235),(.072,.19),(.055,.12),(.036,.075),(.036,.06),(0,.06)],24),mat("am",c,c,.45,rug=.12,verni=1))) for c in cs]; [o.data.transform(Matrix.Rotation(R(-90),4,"X")) for o in am]; do=modele(pose(cyl(.042,.075,16,.008),no)); do.data.transform(Matrix.Rotation(R(-90),4,"X")@Matrix.Translation((0,0,.03))); rd=random.Random(2)
    for i,(p,t,n,s) in enumerate(contour(.07,.19)): a=rd.uniform(-26,26); pose_sur(am[i%5],p,t,n,.92,a,.02,14); pose_sur(do,p,t,n,.92,a,.02,14)
    return locals()
def f_legend(): # Holo : verre taillé qui change de couleur
    degrade(METAL,1.0); zone((-3,4,4),1,120,"#ff9ad0",ty=5); zone((4,0,3),1,120,"#7fe8ff",ty=5); zone((0,-4,3),2,70,"#ffe27a"); m=mat("ho","#ffffff",metal=.9,rug=.12,verni=1,vernirug=.02); la=N(m,"ShaderNodeLayerWeight"); la.inputs[0].default_value=.5; nz=bruit(m,1.1,1); a=N(m,"ShaderNodeMath",operation="MULTIPLY_ADD"); a.inputs[1].default_value=1.4; L(m,la.outputs["Facing"],a.inputs[0]); L(m,nz.outputs[0],a.inputs[2]); f=N(m,"ShaderNodeMath",operation="FRACT"); L(m,a.outputs[0],f.inputs[0]); rampe(m,f.outputs[0],[(0,"#ff7ab8"),(.2,"#ffd23f"),(.4,"#7dffb0"),(.6,"#6fdcff"),(.8,"#c08aff"),(1,"#ff7ab8")],B(m).inputs["Base Color"])
    bm=bmesh.new(); vs=[bm.verts.new(v) for v in ((0,1,0),(.5,.1,.35),(.5,-.6,.3),(-.5,-.6,.3),(-.5,.1,.35),(0,.1,.62),(0,-1,0))]; [bm.faces.new([vs[i] for i in q]) for q in ((0,1,5),(0,5,4),(1,2,5),(2,3,5),(3,4,5),(2,6,3))]; g=modele(pose(arrondi(maille("g",bm),.03,2,5),m,lisse=False)); rd=random.Random(5); anneau(.0,.06,-.06,.05,.02,m)
    for i,(p,t,n,s) in enumerate(contour(.13,.125)): pose_sur(g,p,t,n,(.135,.15*rd.uniform(.85,1.35),.15),rd.uniform(-9,9),-.02,rd.uniform(-8,8))
    return locals()
def f_eclipse(): # Pile : batterie avec ses segments
    lum(); no=plastique("#15171b",.28); cl=mat("cl","#d9dde6",metal=1,rug=.18); anneau(.005,.23,-.12,.02,.03,no); anneau(.23,.255,-.09,-.01,.01,cl); vi=[modele(pose(cube((.135,.115,.1),.022),mat("v",c,c,k,rug=.2,verni=1),lisse=False)) for c,k in (("#2fe07a",.35),("#ffc400",.3),("#ff3a2a",.35),("#23262c",0))]; c=contour(.117,.17); n=len(c)
    for i,(p,t,no_,s) in enumerate(c): u=i/n; pose_sur(vi[0 if u<.66 else 1 if u<.82 else 2 if u<.9 else 3],p,t,no_,1,0,.03)
    pose(cyl(.075,.2,32,.015),cl,None,(-.28,1.27,-.05),(90,0,0)); pose(cyl(.075,.2,32,.015),cl,None,(.32,1.27,-.05),(90,0,0)); pose(en_maille(dalle([(.02,.17),(-.1,-.02),(-.01,-.02),(-.03,-.17),(.1,.03),(.01,.03)],0,.05,.014)),plastique("#ffc400",.15),None,(1.06,-1.03,.05),None,1.35)
    return locals()
def f_braise(): # Gravé : bronze ancien à volutes
    degrade(METAL,1.0); zone((-3,4,5),1,190,"#ffe2b8",ty=5); zone((4,0,3),1,180,ty=5); m=mat("br","#c98a4a",metal=1,rug=.27); ao=N(m,"ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value=.06; rampe(m,ao.outputs[1],[(.35,"#241208"),(.8,"#d89a55")],B(m).inputs["Base Color"]); anneau(.0,.05,-.1,.12,.02,m); anneau(.05,.2,-.12,.03,.03,m); anneau(.2,.24,-.1,.09,.018,m); c=contour(.125,.21)
    def vol():
        cu=bpy.data.curves.new("v","CURVE"); cu.dimensions="3D"; cu.bevel_depth=.0135; cu.bevel_resolution=4; s=cu.splines.new("NURBS"); q=[(.058*(1-a/11)*math.cos(a)-.02,.058*(1-a/11)*math.sin(a),0) for a in [k*.45 for k in range(22)]]; s.points.add(len(q)-1); s.order_u=4; s.use_endpoint_u=True
        for w,p in zip(s.points,q[::-1]): w.co=(*p,1)
        o=bpy.data.objects.new("v",cu); sc.collection.objects.link(o); cu.materials.append(m); return modele(o)
    v=vol(); pe=modele(pose(sphere(.02,16),m)); [(pose_sur(v,p,t,n,(1 if i%2 else -1,1,1.1),0,.04),pose_sur(pe,p+t*.1,t,n,1,0,.04)) for i,(p,t,n,s) in enumerate(c)]
    ru=mat("ru","#ff2d45",rug=.03,verni=1,trans=.4); [ (pose(cyl(.1,.12,40,.02),m,None,(x*1.13,y*1.13,.03)),pose(sphere(.07,32),ru,None,(x*1.13,y*1.13,.1),None,(1,1,.6))) for x,y in ((1,1),(-1,-1))]
    return locals()
def f_couronne(): # Prisme → Couronne : pointes d'or et pierres
    degrade(METAL,1.0); zone((-3,4,5),1.2,170,"#fff2d0",ty=5); zone((4,0,3),1,220,ty=5); m=mat("or","#ffb52e",metal=1,rug=.13); ve=mat("ve","#7a0f22",rug=.8); anneau(.0,.055,-.1,.12,.022,m); anneau(.055,.15,-.1,.05,.02,ve); anneau(.15,.2,-.1,.1,.02,m); pi=[mat("p",c,rug=.03,verni=1,trans=.35) for c in ("#e2203a","#1f7fff","#1fbf6a")]; g=[modele(pose(sphere(.045,24),q,None,None,None,(1,1,.7))) for q in pi]; [pose_sur(g[i%3],p,t,n,1,0,.05) for i,(p,t,n,s) in enumerate(contour(.103,.2))]
    P=en_maille(dalle([(-.16,0),(.16,0),(.03,.36),(-.03,.36)],-.05,.05,.02)); modele(pose(P,m,lisse=False)); b=modele(pose(sphere(.055,24),m))
    y=1.19
    for x,h in ((-.38,.6),(-.05,.76),(.29,.88),(.62,.76),(.95,.6)): k=pose_sur(P,Vector((x,y,0)),Vector((1,0,0)),Vector((0,1,0)),(1,h,1)); pose_sur(b,Vector((x,y+.36*h+.03,0)),Vector((1,0,0)),Vector((0,1,0)),1); pose_sur(g[0],Vector((x,y+.1,.05)),Vector((1,0,0)),Vector((0,1,0)),.8)
    return locals()
def f_scotch(): # Scotch : adhésif de chantier
    lum(); bl=plastique("#f2efe6",.6); anneau(.0,.13,-.08,.0,.02,bl); m=rayures(("#ffc400","#121212"),.2)
    for x,y,a,l in ((-1.0,.96,42,.95),(1.02,-.98,42,.95),(1.0,.98,-40,.62),(-.98,-1.0,-38,.62)):
        g=grille_(40,8,l,.3,lambda u,v:(u,v,.012*math.sin(u*22+v*6)+.1)); [setattr(v,"co",(v.co.x+(.018*math.sin(v.co.y*70) if abs(v.co.x)>l*.46 else 0),v.co.y,v.co.z)) for v in g.data.vertices]; s=g.modifiers.new("s","SOLIDIFY"); s.thickness=.012; pose(g,m,None,(x,y,0),(0,0,a))
    return locals()
def grille_(nx,ny,lx,ly,f):
    bm=bmesh.new(); vs=[[bm.verts.new(f(lx*(i/nx-.5),ly*(j/ny-.5))) for j in range(ny+1)] for i in range(nx+1)]; [bm.faces.new((vs[i][j],vs[i+1][j],vs[i+1][j+1],vs[i][j+1])) for i in range(nx) for j in range(ny)]; return maille("g",bm)
def f_cartouche(): # Cartouche : la photo est l'étiquette
    lum(); gr=plastique("#8d9098",.42); f=plastique("#5d6068",.45); p=[(-1.3,-1.16),(1.3,-1.16),(1.3,1.12),(1.16,1.28),(-1.16,1.28),(-1.3,1.12)]; pose(en_maille(dalle(p,-.16,.06,.05,[retrait(E,-.02)[::-1]])),gr,lisse=False); anneau(.0,.05,.03,.1,.015,f)
    for i in range(6): [pose(cube((.15,.035,.05),.012),f,None,(s*1.19,-.9+i*.13,.06)) for s in (-1,1)]
    pose(cube((2.0,.26,.12),.03),plastique("#17191d",.4),None,(0,-1.24,-.06)); o=mat("co","#ffb52e",metal=1,rug=.2); [pose(cube((.1,.24,.03),.008),o,None,(-.84+i*.186,-1.26,.01)) for i in range(10)]; t=en_maille(texte("KLUTCHY",.17,.012,.004,POLICE)); pose(t,plastique("#ffc400",.3),None,(.25,1.145,.075),lisse=False); pose(cube((.55,.12,.03),.01),plastique("#c8140e",.3),None,(-.75,1.17,.06))
    return locals()
def f_pv(): # Points de vie : segments de vie
    lum(); no=plastique("#101215",.3); anneau(.0,.24,-.12,.0,.03,no); v=[modele(pose(cube((.075,.15,.1),.016),mat("v",c,c,k,rug=.2,verni=1),lisse=False)) for c,k in (("#2fe07a",.35),("#ff3a4d",.4),("#25282e",0))]; c=contour(.12,.098); n=len(c); [pose_sur(v[0 if i<n*.8 else 1 if i<n*.88 else 2],p,t,no_,1,-12,.03) for i,(p,t,no_,s) in enumerate(c)]
    cr=plastique("#ffffff",.15); g=vide(None,(-1.03,1.02,.1)); pose(cube((.4,.4,.12),.05),plastique("#e2203a",.16),g,None,(0,0,8)); pose(en_maille(dalle([(a*x,a*y) for a in (1,) for x,y in ((-.045,-.14),(.045,-.14),(.045,-.045),(.14,-.045),(.14,.045),(.045,.045),(.045,.14),(-.045,.14),(-.045,.045),(-.14,.045),(-.14,-.045),(-.045,-.045))],.05,.1,.012)),cr,g,(0,0,.075),(0,0,8))
    return locals()
def f_escouade(): # Escouade : bande de danger et quatre places
    lum(); anneau(.0,.05,-.08,.1,.02,plastique("#111215",.3)); anneau(.05,.21,-.1,.03,.025,rayures(("#ffc400","#111215"),.21)); anneau(.21,.25,-.08,.08,.015,plastique("#111215",.3)); y=mat("y","#ffc400","#ffb400",1.0,rug=.2,verni=1); g=vide(None,(0,-1.24,.08)); pose(cube((1.16,.27,.14),.04),plastique("#111215",.3),g)
    for i in range(4): k=pose(en_maille(dalle([(-.075,-.075),(.055,-.075),(.075,.075),(-.055,.075)],0,.06,.015)),y,g,(-.4+i*.267,0,.07),lisse=False)
    return locals()

exec(open(os.path.join(ICI,"anim_cadres.py")).read())
if __name__=="__main__":
    NB=int(args()[4]) if len(args())>4 else None      # 5e réglage : images animées (0 = la durée prévue)
    tous=[k for k in list(globals()) if k.startswith("f_") and callable(globals()[k])]; liste=tous if ids=="tout" else ids.split(",")
    for i in liste:
        for d in (bpy.data.objects,bpy.data.lights,bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.metaballs,bpy.data.cameras):
            for x in list(d): d.remove(x)
        ANIMS.clear(); v=__import__("types").SimpleNamespace(**globals()[i]()); bpy.context.view_layer.update(); globals()["m_"+i](v); c=camera((0,0,12),(0,0,0),30); c.data.type="ORTHO"; c.data.ortho_scale=3.2; moteur(T,T,SPP,True,expo=.15)
        # la place de la photo reste vide : un trou qui efface ce qui dépasse dedans
        h=en_maille(dalle(retrait(E,.012),2,2.02,.0001)); hm=bpy.data.materials.new("trou"); hm.use_nodes=True; nt=hm.node_tree; nt.nodes.clear(); q=nt.nodes.new("ShaderNodeHoldout"); w=nt.nodes.new("ShaderNodeOutputMaterial"); nt.links.new(q.outputs[0],w.inputs[0]); pose(h,hm); h.visible_diffuse=h.visible_glossy=h.visible_transmission=h.visible_shadow=False
        if NB is None:
            for a in ANIMS: a(0)
            rendu(f"{out}/{i}.png")
        else: sc.cycles.max_bounces=6; sc.cycles.adaptive_threshold=.04; joue(f"{out}/{i}",NB or DUREE.get(i,60))
        print("RENDU",i,flush=True)
