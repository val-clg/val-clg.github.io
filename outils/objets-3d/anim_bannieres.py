# Le mouvement de chaque bannière. m_<bannière>(v) reçoit les variables de sa scène (bannieres.py) et inscrit ce qui bouge avec anime(f(t)).
# Boucles de 20 images par seconde (24 pour le dragon). RACCORD : images en plus, fondues avec le début, quand la scène avance sans revenir en arrière.
DUREE=dict(b_dragon=132,b_orbite=100,b_continue=100,b_record=100,b_trounoir=100,b_epee=100,b_mercure=100,b_orliquide=100)      # 80 sinon
RACCORD=dict(b_lave=16,b_orbite=16)
def confettis(n,zone_,coul=("#ffd23f","#ffffff","#ff4d6a"),taille=(.11,.012,.06),graine=5):
    rd=random.Random(graine); cf=[pose(cube(taille,0),plastique(c,.4)) for c in coul]; z0,z1=zone_[2]
    for c in cf: c.location=(0,-60,0)
    l=[(copie(rd.choice(cf),(0,0,0)),rd.uniform(*zone_[0]),rd.uniform(*zone_[1]),rd.random(),rd.choice((-2,-1,1,2)),rd.random()) for _ in range(n)]; chute(l,z0,z1)
def chute(l,z0,z1,vit=1):
    def f(t):
        for k,x,y,u,s,h in l: q=(u-vit*t)%1; k.location=(x+.25*onde(t,1,h),y,z0+q*(z1-z0)); k.rotation_euler=(PI2*(h+s*t),PI2*(h*3+t),PI2*h)
    anime(f)
def eclate(t,taille,ep,b,m,loc,rot):
    """un mot, lettre par lettre : chaque lettre bouge seule (x à droite, y en haut)"""
    g=vide(None,loc,rot); bords=[]; l=[]
    def boite(o): x=[q.co.x for q in o.data.vertices]; return min(x),max(x)
    for i in range(len(t)):
        o=en_maille(texte(t[:i+1],taille,ep,b,POLICE)); x0,x1=boite(o); bords.append(x1-x0); bpy.data.objects.remove(o)
    for i,c in enumerate(t):
        if c==" ": continue
        o=pose(en_maille(texte(c,taille,ep,b,POLICE)),m,g,lisse=False); x0,x1=boite(o); o.location=(bords[i]-(x1-x0)/2-(x0+x1)/2-bords[-1]/2,0,0); l.append(o)
    return g,l
def garde(o): return o,o.location.copy(),o.rotation_euler.copy(),o.scale.copy()
def ecrase(o,s,e): o.scale=(s[0]*(1+e*.6),s[1]*(1-e),s[2]*(1+e*.6))      # écrasement le long de y (hauteur des lettres)

# ---------- lieux ----------
def m_b_arcade(v):
    for i,m in enumerate(matieres("ecr")):
        n=[x for x in m.node_tree.nodes if x.type=="TEX_NOISE"][0]; n.noise_dimensions="4D"; d=plus(m,n.inputs["Vector"]); force(m,.75)
        anime(lambda t,n=n,d=d,i=i:(setattr(d,"default_value",(0,.55*math.cos(PI2*(math.floor(t*32)/32+i*.2)),0)),setattr(n.inputs["W"],"default_value",.55*math.sin(PI2*(math.floor(t*32)/32+i*.2)))))
    # une vraie partie sur chaque écran : les monstres avancent, le vaisseau tire
    bl=emis("jeu","#ffffff",2.6); ja=emis("jeu2","#ffd23f",3); nr=emis("jeu3","#04060c",.1)
    for b,g in enumerate([o for o in sc.collection.objects if o.type=="EMPTY" and o.parent is None][:4]):
        h=vide(g,(0,-.55,1.12),(-14.6,0,0)); troupe=vide(h)
        for r in range(2):
            for c in range(4): q=voxels(MONSTRES[(r+b)%3],.022,{"#":bl if r else ja,"o":nr},.6); q.parent=troupe; q.location=(-.42+c*.28,0,.3-r*.24)
        nef=pose(cube((.16,.02,.05),0),ja,h); pose(cube((.05,.02,.06),0),ja,nef,(0,0,.05)); tir=pose(cube((.022,.02,.1),0),bl,h)
        def f(t,troupe=troupe,nef=nef,tir=tir,b=b):
            p=math.floor(t*16)%16; x=(p if p<8 else 16-p)/8-.5; troupe.location=(x*.36,0,-.05*(p%2)); nx=.42*onde(t,1,b*.3); nef.location=(nx,0,-.42); u=(t*4+b*.3)%1; tir.location=(.42*onde(math.floor(t*4+b*.3)/4-b*.075,1,b*.3),0,-.34+u*.8)
        anime(f)
    st=[garde(o) for o in objets("t")]; bo=[garde(o) for o in sc.collection.objects if o.type=="MESH" and o.parent and abs(o.location.z-.68)<.001]
    anime(lambda t:[(setattr(o,"rotation_euler",(0,R(17)*onde(t,2,i*.3),0)),setattr(q[0],"location",q[1]+Vector((.075*onde(t,2,i*.3),0,0)))) for i,((o,l,r,s),q) in enumerate(zip(st,bo))])
    bt=matieres("bt"); anime(lambda t:[force(m,.6+4.5*coup(t*4%1,(i%4)*.25,.4)) for i,m in enumerate(bt)])
    en=matieres("ens"); anime(lambda t:[force(m,1.8*(.35 if (math.floor(t*48)+i*11)%23 in(0,2) else 1)) for i,m in enumerate(en)])
def m_b_chambre(v):
    pa=[garde(o) for o in objets("pa")]; anime(lambda t:[setattr(o,"rotation_euler",(0,r.y+PI2*6*t,0)) for o,l,r,s in pa])
    vs=matieres("v"); anime(lambda t:[force(m,9+8*onde(t,1,-i/3)) for i,m in enumerate(vs)])
    to=matieres("to"); anime(lambda t:[force(m,.15+3.2*max(0,onde(t,2,-(i%13)/13-(i//13)*.09))**4) for i,m in enumerate(to)])
    e=v.e; cx=v.cx; x=cx.inputs[0].links[0].from_socket; k=3.87
    a=N(e,"ShaderNodeMath",operation="MULTIPLY_ADD"); a.inputs[1].default_value=PI2/k; L(e,x,a.inputs[0])
    for i,op in ((0,"COSINE"),(1,"SINE")): q=N(e,"ShaderNodeMath",operation=op); L(e,a.outputs[0],q.inputs[0]); w=N(e,"ShaderNodeMath",operation="MULTIPLY"); w.inputs[1].default_value=k/PI2; L(e,q.outputs[0],w.inputs[0]); L(e,w.outputs[0],cx.inputs[i])
    anime(lambda t:setattr(a.inputs[2],"default_value",PI2*math.floor(t*86)/86))
    h=vide(v.g,(-.7,-.13,0)); q=voxels(MONSTRES[1],.045,{"#":emis("heros","#ffffff",2.2),"o":emis("h2","#101010",.1)},.4); q.parent=h
    def saute(t): a,e_=saut(t*3%1,.1,.7); q.location=(0,0,.05+.5*a); q.scale=(1+e_*.6,1,1-e_)
    anime(saute); li=matieres("l"); fo=[eclat(m) for m in li]; anime(lambda t:[force(m,f*(.15 if (t+i*.137)%1<.16 else 1)) for i,(m,f) in enumerate(zip(li,fo)) if i%3==0])
    ms=matieres("m"); anime(lambda t:[force(m,9+7*onde(t,1,.2)) for m in ms])
def m_b_ruelle(v):
    pl=[(o,o.location.copy()) for o in copies(v.gt)]; anime(lambda t:[setattr(o,"location",(p.x,p.y,-2+((p.z+2)/7-5*t)%1*7)) for o,p in pl])
    n=matieres("n"); f0=[eclat(m) for m in n]; la=lampes(); en=[l.data.energy for l in la]
    gres=lambda t,s:.12 if math.floor(t*96) in s else 1
    def neons(t):
        k=[gres(t,(20,21,24,25,26,60,61)),1 if (t*3)%1<.62 else .1,gres(t,(40,44,45,46,47,48,80)),.75+.25*onde(t,4),1 if (t*2+.3)%1<.7 else .15,1 if (t*3)%1<.62 else .1]
        for m,f,q in zip(n,f0,k): force(m,f*q)
        for i,q in ((2,k[0]),(3,k[2]),(4,k[1])): la[i].data.energy=en[i]*(.15+.85*q)
    anime(neons); fe=matieres("fe"); f1=[eclat(m) for m in fe]; anime(lambda t:[force(m,f*(.05 if (t+i*.21)%1<.3 else 1)) for i,(m,f) in enumerate(zip(fe,f1)) if i%4==0])
    # gouttes qui éclatent sur le sol mouillé
    rd=random.Random(3); r=pose(tore(1,.05,32,6),emis("rond","#bcd6ff",.8)); r.location=(0,-60,0); l=[(copie(r,(rd.uniform(-2.4,2.4),rd.uniform(-4,5),-1.745)),rd.random(),rd.uniform(.08,.2)) for _ in range(70)]
    def ronds(t):
        for k,h,e in l: u=(t*4+h)%1; k.scale=((.1+u)*e,(.1+u)*e,.35*e*(1-u))
    anime(ronds)
    # des phares passent au fond
    ph=[pose(sphere(.09,12),emis("phare",c,14)) for c in ("#fff2d0","#fff2d0")]; anime(lambda t:[setattr(p,"location",(-.35+.5*i-.6*t,30-27*((t*1.0)%1),-1.35)) for i,p in enumerate(ph)]); anime(lambda t:[setattr(p,"scale",(min(1,t*6,(1-t)*5) if t<1 else 0,)*3) for p in ph])
def m_b_scene(v):
    chute([(k,k.location.x,k.location.y,(k.location.z+1.6)/6.6,random.Random(i).choice((-2,-1,1,2)),i*.317%1) for i,k in enumerate(o for c in v.cf for o in copies(c))],-1.6,5)
    for m in matieres("led"): f=[x for x in m.node_tree.nodes if x.type=="MATH" and x.operation=="FRACT"][0]; d=plus(m,f.inputs[0]); anime(lambda t,d=d:setattr(d,"default_value",-2*t))
    anime(lambda t:setattr(v.g,"rotation_euler",(0,0,PI2*t)))
    te,co,br=[[garde(o) for o in copies(x)] for x in (v.t,v.co,v.br)]
    def foule(t):
        for i,(a,b) in enumerate(zip(te,co)): z=.2*abs(onde(t,2,(i*.618)%1)); a[0].location=a[1]+Vector((0,0,z)); b[0].location=b[1]+Vector((0,0,z))
        for i,(o,l,r,s) in enumerate(br): h=(i//2*.618)%1; o.location=l+Vector((0,0,.24*abs(onde(t,2,h)))); o.rotation_euler=(r.x,r.y+R(15)*onde(t,2,h),r.z)
    anime(foule); sp=[(o,o.rotation_euler.copy(),i) for i,o in enumerate(x for x in lampes() if x.data.type=="SPOT")]
    anime(lambda t:[setattr(o,"rotation_euler",(r.x+R(5)*onde(t,1,i*.21+.25),r.y+R(17)*onde(t,1,i*.17),r.z)) for o,r,i in sp[:6]])
# ---------- matières ----------
def m_b_glace(v):
    cr=[garde(o) for o in objets("glace")]
    def pousse(t):
        for i,(o,l,r,s) in enumerate(cr): k=onde(t,1,-l.x*.09+i*.05); o.scale=(1,1,1+.2*k); o.location=l+Vector((0,0,.1*k))
    anime(pousse); p=[o for o in lampes() if o.data.type=="POINT"][0]; z=[o for o in lampes() if o.data.type=="AREA"][1]; zl=z.location.copy()
    def lueur(t): p.location=(2.2+3.6*onde(t),3.2,-1.2+.9*onde(t,2,.1)); p.data.energy=230+110*onde(t,2); z.location=zl+Vector((-7*max(0,onde(t,1,.25)),0,1.5*onde(t)))
    anime(lueur); fl=enfants(None); ne=objets("br")
    zs=[(o,o.location.copy(),o.scale[0],i*.618%1) for i,o in enumerate(ne)]
    def neige(t):
        for o,l,e,h in zs: u=((l.z+2)/6-t)%1; o.location=(l.x+.3*onde(t,1,h),l.y,-2+6*u); o.scale=(e*1.5*min(1,u*7,(1-u)*7),)*3
    anime(neige)
def m_b_lave(v):
    d=plus(v.m,v.mx.inputs[2]); anime(lambda t:setattr(d,"default_value",(0,1.7*t,.12*onde(t))))
    anime(lambda t:setattr(v.f.inputs[1],"default_value",2.5+.7*onde(t,2)))
    # gerbes de lave derrière les rochers
    rd=random.Random(9); m=emis("gout","#ff4a0a",2.0); b=pose(sphere(1,14),m); b.location=(0,-60,0); l=[]
    for x,y,z in ((3.4,5.6,-1.2),(-2.6,8,-.9),(6.4,6.5,-.7)):
        for _ in range(30): l.append((copie(b,(x,y,z)),Vector((x,y,z)),rd.gauss(0,.75),rd.gauss(0,.4),rd.uniform(1.4,3.4),rd.random(),rd.uniform(.02,.075)))
    def gerbe(t):
        for k,p,vx,vy,h,o,e in l: u=(2*t+o)%1; k.location=p+Vector((vx*u*1.6,vy*u*1.6,h*4*u*(1-u)*.8)); q=e*min(1,(1-u)*4,u*9); k.scale=(q,q,q*(1+1.6*abs(1-2*u)))
    anime(gerbe); la=lampes(); anime(lambda t:setattr(la[0].data,"energy",260+90*onde(t,2)+40*onde(t,5)))
def m_b_mercure(v):
    e=[(x,x.co.copy()) for x in v.mb.elements]; dr=[garde(o) for o in copies(v.b)]
    def coule(t):
        for i,(x,c) in enumerate(e):
            if i<44: k=PI2*(t-i/19); x.co=(c.x,c.y+.32*math.cos(k),c.z+.42*math.sin(k))
            else: k=PI2*(t*(1 if i%2 else -1)+i*.618); q=.34+.05*(i%5); x.co=(c.x+q*math.cos(k),c.y+q*.5*math.sin(k*1),c.z+q*math.sin(k))
        for i,(o,l,r,s) in enumerate(dr): u=((l.z+2.9)/6+t)%1; k=s[0]*min(1,u*6,(1-u)*6); w=.18*onde(t,3,i*.3); o.location=(l.x+.2*onde(t,1,i*.4),l.y,-2.9+6*u); o.scale=(k*(1-w),k*(1-w),k*(1+w))
    anime(coule)
def m_b_orliquide(v):
    import numpy as np
    me=v.o.data; n=len(me.vertices); co=np.empty(n*3); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); a=np.empty((n,3))
    for i,(x,y) in enumerate(co[:,:2]):
        p=Vector((x*.24,y*.24,1.7)); w=Vector((noise.noise(p*1.1),noise.noise(p*1.1+Vector((5,2,0))),0)); q=p+w*1.5; a[i]=(q.x*5.2+q.y*3.1+3*noise.noise(q*1.2),q.y*7.4-q.x*2.3,noise.noise(q*2.2)*.5)
    def vague(t): co[:,2]=np.sin(a[:,0]-PI2*t)*.55+np.sin(a[:,1]+PI2*t)*.26+a[:,2]; me.vertices.foreach_set("co",co.ravel()); me.update()
    anime(vague); dr=[garde(o) for o in copies(v.b)]; anime(lambda t:[(setattr(o,"location",l+Vector((.15*onde(t,1,i*.3),0,.5*onde(t,1,i*.618)))),setattr(o,"scale",(s[0]*(1+.12*onde(t,3,i*.2)),s[0],s[0]*(1-.12*onde(t,3,i*.2))))) for i,(o,l,r,s) in enumerate(dr)])
# ---------- fantastique ----------
def m_b_foret(v):
    g=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]; pt=[o for o in lampes() if o.data.type=="POINT"]; en=[p.data.energy for p in pt]; ch=matieres("chap"); la=matieres("lam"); f1=[eclat(m) for m in ch]; f2=[eclat(m) for m in la]
    def vit(t):
        for i,(o,l,r,s) in enumerate(g):
            h=i*.23; k=1+.42*onde(t,1,h); w=.055*onde(t,2,h); o.rotation_euler=(r.x+R(3)*onde(t,1,h),r.y+R(6)*onde(t,1,h+.2),0); o.scale=(1-w,1-w,1+w*1.3); pt[i].data.energy=en[i]*k; force(ch[i],f1[i]*k); force(la[i],f2[i]*k)
    for o in objets("chap"): q=o.modifiers.new("d","SUBSURF"); q.levels=q.render_levels=2
    anime(vit); penche(objets("foug"),7)
    for i,(k,x,y,z) in enumerate(((1,-1.6,-1.4,.3),(-1,3.2,-1.8,1.2),(1,.4,2.4,1.5))):      # trois lucioles qui se promènent
        o=pose(sphere(.045,16),emis("luc","#e6ff8a",16)); q=point((0,0,0),16,"#d8ff7a",.05); anime(lambda t,o=o,q=q,k=k,x=x,y=y,z=z,i=i:[setattr(a,"location",(x+1.5*onde(t,k,i*.3),y+.5*onde(t,k,i*.3+.25),z-.5+.55*onde(t,2,i*.2))) for a in (o,q)])
def m_b_epee(v):
    ru=objets("rune"); ms=[]
    for o in ru: m=o.data.materials[0].copy(); o.data.materials[0]=m; ms.append(m)
    ge=matieres("gem2")+matieres("gem"); la=lampes(); l0=la[2].location.copy(); p=[x for x in la if x.data.type=="POINT"][0]; z0=v.g.location.z; r0=v.g.rotation_euler.copy()
    leve=[(0,0),(.12,0),(.5,.4),(.66,.44),(.735,0)]
    def f(t):
        h=cle(t,leve); tr=.012*onde(t,24)*(h/.44); v.g.location.z=z0+h; v.g.rotation_euler=(r0.x,r0.y+tr,r0.z); a=h/.44
        for i,m in enumerate(ms): force(m,.5+7*min(1,max(0,(t-.08-(len(ms)-1-i)*.06)*9))*(1 if t<.72 else max(0,1-(t-.72)*5)))
        for m in ge: force(m,2.5+7*a)
        p.data.energy=8+130*a+240*coup(t,.72,.12); la[2].location=l0+Vector((5*onde(t,1,.3),0,1.5*onde(t)))
    anime(f); penche(objets("herbe"),9,2)
    rd=random.Random(4); b=pose(sphere(1,10),emis("etin","#7fe4ff",9)); b.location=(0,-60,0); l=[(copie(b,(0,0,0)),rd.uniform(0,PI2),rd.uniform(.5,2.2),rd.uniform(.3,1.5),rd.uniform(.012,.03)) for _ in range(46)]
    def etin(t):                                    # l'épée retombe : des éclats partent de la pierre
        u=((t-.72)%1)/.24
        for k,a,d,h,e in l: k.scale=((e*(1-u)) if u<1 else 0,)*3; k.location=(2.15+d*math.cos(a)*u,.3+d*math.sin(a)*u*.7,-1.0+h*4*u*(1-u)*1.1)
    anime(etin)
def m_b_portail(v):
    d=plus(v.m,v.ta.inputs[2]); anime(lambda t:setattr(d,"default_value",PI2*t)); anime(lambda t:force(v.m,1.35+.3*onde(t,3)))
    pi=[garde(o) for o in objets("pierre")[:18]]; C=Vector(v.C); rn=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]
    def flotte(t):
        for l0,an in ((pi,18),(rn,6)):
            for i,(o,l,r,s) in enumerate(l0): q=l-C; q.y=0; h=i/an; o.location=l+q.normalized()*(.1+.1*onde(t,1,h*3)); o.rotation_euler=(r.x,r.y+R(2.5)*onde(t,2,h*2),r.z)
    anime(flotte); ru=matieres("r"); anime(lambda t:[force(m,.6+6*max(0,onde(t,1,-i/6))**3) for i,m in enumerate(ru)])
    em=[garde(o) for o in objets("br")]
    def aspire(t):                                  # tout est aspiré en tournant
        for i,(o,l,r,s) in enumerate(em): u=(t+i*.618)%1; w=u*u; q=l-C; a=2.6*w; p=Vector((q.x*math.cos(a)-q.z*math.sin(a),q.y,q.x*math.sin(a)+q.z*math.cos(a)))*(1-w); o.location=C+p; o.scale=(s[0]*1.3*min(1,u*6,(1-u)*5+.15),)*3
    anime(aspire); la=lampes(); anime(lambda t:setattr(la[0].data,"energy",130+45*onde(t,3)))
def m_b_dragon(v):
    C=Vector((v.C[0],1.05,0)); pv=vide(None,C); fe=v.f
    for o in (v.o,fe): o.parent=pv; o.location-=C
    s0=fe.scale.copy(); l0=fe.location.copy()
    # paupières : deux calottes d'écailles qui se referment sur l'œil
    pm=mat("paupiere","#1b4a33",rug=.34,verni=.7,vernirug=.1,metal=.2); vo=N(pm,"ShaderNodeTexVoronoi"); vo.inputs["Scale"].default_value=4.6; tc=N(pm,"ShaderNodeTexCoord"); L(pm,tc.outputs["Object"],vo.inputs["Vector"]); rampe(pm,vo.outputs[0],[(0,"#3f7a34"),(.35,"#1d5a3c"),(.62,"#071a14")],B(pm).inputs["Base Color"]); iv=N(pm,"ShaderNodeMath",operation="SUBTRACT"); iv.inputs[0].default_value=1; L(pm,vo.outputs[0],iv.inputs[1]); relief(pm,iv.outputs[0],1,.14)
    def calotte(sg):
        bm=bmesh.new(); nu,nv=64,24; g=[[bm.verts.new((r_*math.sin(a)*1.0,-r_*math.cos(a)*math.cos(e),sg*r_*math.cos(a)*math.sin(e))) for a in [math.pi*(i/nu-.5) for i in range(nu+1)]] for e in [math.pi*.62*j/nv for j in range(nv+1)] for r_ in (1.95,)]
        [bm.faces.new((g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i])) for j in range(nv) for i in range(nu)]; bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=1e-4); o=maille("paup",bm); s=o.modifiers.new("s","SOLIDIFY"); s.thickness=.09; s.offset=1; ax=vide(None,C,(0,-14,0)); return pose(o,pm,ax)
    ht,ba=calotte(1),calotte(-1); regard=[(0,0),(.09,0),(.125,-26),(.33,-26),(.365,17),(.55,17),(.62,0)]; haut=[(0,0),(.09,0),(.125,-5),(.33,-5),(.365,6),(.55,6),(.62,0)]
    pup=[(0,1),(.09,1),(.14,.55),(.33,.6),(.37,1.35),(.55,1.2),(.66,1),(.76,.42),(.88,.42),(.95,1)]
    def ferme(t): return max(cle(t,[(0,0),(.555,0),(.585,1),(.6,1),(.65,0)]),cle(t,[(0,0),(.90,0),(.925,1),(.935,1),(.975,0)]),.2*cle(t,[(0,0),(.7,0),(.76,1),(.87,1),(.9,0)]))
    def oeil(t):
        q=cle(t,regard); w=cle(t,haut); pv.rotation_euler=(R(-w),0,R(q)); k=cle(t,pup); fe.scale=(s0[0]*k,s0[1],s0[2]*(1.06-.06*k)); c=ferme(t); ht.rotation_euler=(R(-(1-c)*54+3-w*.6),0,0); ba.rotation_euler=(R((1-c)*50-2-w*.4),0,0); force(v.ir,.5+.45*cle(t,[(0,0),(.7,0),(.77,1),(.88,1),(.95,0)]))
    anime(oeil); ec=[(o,o.location.copy()) for o in copies(v.base)]
    def respire(t):
        c=ferme(t)
        for o,l in ec: d=math.hypot(l.x-C.x,l.z)/1.6; k=onde(t,1,-d*.16); z=-.16*c*math.exp(-((d-1)/.45)**2)*(1 if l.z>0 else -1); o.location=(l.x+(l.x-C.x)*.014*k,l.y-.085*k,l.z*(1+.014*k)+z)
    anime(respire); la=lampes(); anime(lambda t:setattr(la[1].data,"energy",520+170*onde(t,2)+60*onde(t,5)))
# ---------- espace et futur ----------
def m_b_orbite(v):
    pl=[o for o in enfants(v.g) if o.data.materials[0]==v.p][0]; anime(lambda t:setattr(pl,"rotation_euler",(0,0,R(42)*t)))
    lu=[o for o in objets("lune")][0]; anime(lambda t:(setattr(lu,"location",(2.7+4.5*math.cos(PI2*(t+.46)),3+3.4*math.sin(-PI2*(t+.46)),.75+1.35*math.cos(PI2*(t+.52)))),setattr(lu,"rotation_euler",(0,0,PI2*t))))
    for o in objets("tr"): bpy.data.objects.remove(o)
    n=v.v; n.scale=(.72,)*3; n.rotation_euler=(R(12),R(-14),R(-64)); d=n.rotation_euler.to_matrix()@Vector((0,-1,0)); p0=n.location.copy(); fl=[]
    for s in (-1,1): o=pose(tour([(0,-1.0),(.02,-.8),(.055,-.2),(.06,0),(0,.02)],20),emis("flam","#6ad0ff",12),n,(s*.12,.8,0),(90,0,0)); fl.append(o)
    tr=tube([(0,.9,0),(0,3.4,0),(0,6.5,0)],.02,emis("tr2","#3ab8ff",2.4)); tr.parent=n; tr.data.splines[0].points[-1].radius=0
    def vole(t): u=(t*1.0+.62)%1; n.location=p0+d*(-12+17*u); n.rotation_euler=(R(12),R(-14)+R(12)*onde(t,2),R(-64)); [setattr(o,"scale",(1,1,1+.35*onde(t,20+3*i))) for i,o in enumerate(fl)]
    anime(vole); et=[garde(o) for o in objets("et")]; anime(lambda t:[setattr(o,"scale",(s[0]*(1+.8*onde(t,2,i*.37)),)*3) for i,(o,l,r,s) in enumerate(et) if i%3==0])
def m_b_neoville(v):
    for o in objets("vo"): bpy.data.objects.remove(o)
    rd=random.Random(6)
    def voiture(l,c1,c2):
        g=vide(); pose(cube((l,l*.42,l*.2),l*.05),mat("caisse","#ffb52e",metal=.2,rug=.3,verni=1),g); pose(cube((l*.45,l*.36,l*.16),l*.05),mat("vitre","#0a1418",rug=.05,verni=1),g,(-.03*l,0,l*.16)); pose(cube((.03*l,l*.34,l*.07),0),emis("av",c1,14),g,(l*.5,0,0)); pose(cube((.03*l,l*.34,l*.07),0),emis("ar",c2,10),g,(-l*.5,0,0)); pose(cube((l*1.5,l*.05,l*.03),0),emis("tn",c2,2.2),g,(-l*1.25,0,0)); return g
    for y,z,s,l,k in ((1.9,-.35,1,.5,4.6),(2.7,1.75,-1,.5,5.2),(2.4,.45,-1,.42,6.4),(9,1.4,1,.8,5.6),(16,.2,-1,1.2,7.5),(3.0,2.6,1,.42,6.0)):
        for i in range(int(30/k)+1):
            g=voiture(l,"#fff0c8","#ff3a2a"); g.rotation_euler=(0,0,0 if s>0 else math.pi); x0=-15+i*k; anime(lambda t,g=g,x0=x0,k=k,s=s,y=y,z=z,i=i:setattr(g,"location",((x0+s*k*t+15)%(math.floor(30/k+1)*k)-15,y,z+.05*onde(t,1,i*.3))))
    big=voiture(1.05,"#fff0c8","#ff3a2a"); anime(lambda t:(setattr(big,"location",(-7+16*((t+.3)%1),-.9,.12+.1*onde(t,2))),setattr(big,"rotation_euler",(R(5)*onde(t,2),R(-3),R(5)))))
    ro=matieres("ro"); anime(lambda t:[force(m,60 if (t*3+i*.31)%1<.4 else 1) for i,m in enumerate(ro)]); pu=matieres("pub"); f0=[eclat(m) for m in pu]; anime(lambda t:[force(m,f*(.25 if (t*2+i*.27)%1<.22 else 1.25)) for i,(m,f) in enumerate(zip(pu,f0))])
    an=objets("an2")
    def monte(t):
        for k,o in enumerate(an): q=k+t; o.location=(0,0,-1.3+3*q); o.scale=((1.42-.22*q)/(1.42-.22*k),)*2+(1,)
    anime(monte); km=matieres("k")[0]; anime(lambda t:force(km,1.7+.9*onde(t,2)))
def m_b_trounoir(v):
    for m,s in ((matieres("d")[0],1),(matieres("h")[0],1)): a=[x for x in m.node_tree.nodes if x.type=="MATH" and x.operation=="MULTIPLY_ADD"][0]; d=plus(m,a.inputs[2]); anime(lambda t,d=d,s=s:setattr(d,"default_value",s*PI2*t))
    anime(lambda t:force(matieres("ph")[0],24+9*onde(t,3)+4*onde(t,7))); C=Vector(v.C); ro=[garde(o) for o in objets("ro")]
    anime(lambda t:[(setattr(o,"location",l+Vector((.45*onde(t,1,i*.3),.2*onde(t,1,i*.3+.25),.16*onde(t,1,i*.6)))),setattr(o,"rotation_euler",(r.x+PI2*t*(1 if i%2 else -1),r.y,r.z+PI2*t))) for i,(o,l,r,s) in enumerate(ro)])
    # des étoiles tombent en spirale dans le trou
    rd=random.Random(8); ma=[emis("mat",c,f) for c,f in (("#fff0d0",11),("#ffb45a",8))]; bs=[pose(sphere(1,12),m) for m in ma]; e=Euler((R(9),R(-13),0)).to_matrix()
    for b in bs: b.location=(0,-60,0)
    l=[(copie(bs[i%5==0],(0,0,0)),rd.random(),0,rd.gauss(0,.05),rd.random()*2.6) for i in range(260)]
    def tombe(t):
        for k,h,q,z,a in l: u=(t+h-q)%1; r=1.25+5.2*(1-u)**1.4; an=a*2.4+7.5*u**2; k.location=C+e@Vector((r*math.cos(an),r*math.sin(an),z)); k.scale=(.009*(1+a*.3)*min(1,u*8,(1-u)*9),)*3
    anime(tombe)
# ---------- objets de jeu ----------
def m_b_grid(v): # les deux lettres sautent l'une après l'autre
    for o in objets("pl"): bpy.data.objects.remove(o)
    g,l=eclate("GG",4.3,.42,.09,plastique("#ffc400"),(2.0,1.2,.35),(88,0,-16)); q=[garde(o) for o in l]
    def f(t):
        for i,(o,p,r,s) in enumerate(q): a=t-i*.13; h,e=saut(a,.05,.3); o.location=p+Vector((0,.95*h-1.0*e,0)); ecrase(o,s,e); u=((a-.05)%1)/.3; o.rotation_euler=(0,PI2*cle(min(1,max(0,(u-.18)/.8)) if u<1 else 0,[(0,0),(.999,1)]) if i else 0,R(-9)*coup(a,.05,.33)*(1 if i else -1))
        k=coup(t,.62,.16); [setattr(o,"scale",(1+.09*k,1+.09*k,1)) for o,*_ in q] if .6<t<.8 else None
    anime(f)
def m_b_points(v): # la croix s'enfonce dans chaque direction : haut, droite, bas, gauche, comme un code secret
    l=enfants(v.g); h=pivot(v.g,l[1:]); fl=l[3:]; dirs=[(0,1),(-1,0),(0,-1),(1,0)]; code=[0,0,2,2,1,3,1,3]
    for o in fl: B(o.data.materials[0]).inputs["Emission Color"].default_value=srgb("#ffd23f")
    def f(t):
        x=y=0; e=[0]*4
        for i,d in enumerate(code): k=coup(t,i/8+.01,.115); x+=dirs[d][0]*k; y+=dirs[d][1]*k; e[d]=max(e[d],k)
        h.rotation_euler=(R(-10)*y,R(10)*x,0); h.location=(0,0,-.05*(abs(x)+abs(y))); [force(o.data.materials[0],2.6*k) for o,k in zip(fl,e)]
    anime(f)
def m_b_diag(v): # les deux barres rebondissent et font un tour
    g=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]
    def f(t):
        for i,(o,p,r,s) in enumerate(g): a=t-i*.12; h,e=saut(a,.06,.34); u=min(1,max(0,((a-.06)%1)/.34)); u=u*u*(3-2*u); o.location=p+Vector((0,0,.55*h-1.75*e)); o.scale=(1+e*.6,1+e*.6,1-e); o.rotation_euler=(r.x,r.y,r.z+math.pi*u); w=coup(t,.68+i*.07,.14); o.scale=(o.scale[0],o.scale[1],o.scale[2]*(1+.12*w))
    anime(f)
def m_b_lignes(v): # la grosse pièce tourne, les autres tombent
    g=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]; o0,p0,r0,s0=g[0]; vol=[g[i] for i in (1,2,3,4,8)]; sol=[g[i] for i in (5,6,7)]
    def f(t):
        o0.rotation_euler=(R(90),0,R(-16)+PI2*t); o0.location=p0+Vector((0,0,.12*onde(t)))
        for i,(o,p,r,s) in enumerate(vol): u=((p.z+2.6)/6.4-t)%1; o.location=(p.x,p.y,-2.6+6.4*u); o.rotation_euler=(r.x+PI2*t*(1 if i%2 else 2),r.y,r.z+PI2*t)
        for i,(o,p,r,s) in enumerate(sol): h,e=saut(t,.3+i*.17,.2); o.location=p+Vector((0,0,.55*h)); o.rotation_euler=(r.x+PI2*(min(1,((t-.3-i*.17)%1)/.2)),r.y,r.z)
    anime(f); confettis_or=v.m; b=pose(tour([(0,-.05),(.8,-.05),(.86,-.09),(1,-.05),(1,.05),(.86,.09),(.8,.05),(0,.05)],40),confettis_or); b.location=(0,-60,0); rd=random.Random(12); chute([(copie(b,(0,0,0),(0,0,0),rd.uniform(.16,.3)),rd.uniform(-5,7),rd.uniform(.5,2.6),rd.random(),rd.choice((-2,-1,1,2)),rd.random()) for _ in range(16)],-2.6,4.2)
def m_b_scan(v): # les monstres défilent en sautillant et clignent des yeux
    g=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]; ey=[[garde(k) for k in enfants(o) if k.data.materials[0]==v.y] for o,*_ in g]; es=[1,.92,.8,.7,.6,.5]; b=[es[i]*.25*4 for i in range(6)]
    def f(t):
        for i,(o,p,r,s) in enumerate(g):
            q=(t*4+i*.5)%2; w=1 if q<1 else -1; h=math.sin(math.pi*(q%1)); e=.14*max(0,1-h*4)+(-.07*h); z=-1.6+b[i]; o.location=(p.x+.1*es[i]*w*h,p.y,z+.55*es[i]*h-b[i]*e); o.scale=(1+e*.7,1+e*.7,1-e); o.rotation_euler=(0,R(8)*w*h,r.z+R(9)*onde(t,2,i*.25)); c=1-.9*coup(t,.2+i*.13,.07)
            for k,kp,kr,ks in ey[i]: k.scale=(ks[0],ks[1],ks[2]*c)
    anime(f)
def m_b_carbon(v): # la flèche fait son tour, avec un petit recul avant de partir
    h=pivot(v.g); anime(lambda t:(setattr(h,"rotation_euler",(0,0,R(cle(t,[(0,0),(.1,0),(.2,24),(.58,-378),(.68,-354),(.76,-360)])) if t<.76 else 0)),setattr(h,"scale",(1+.07*coup(t,.55,.2),)*3)))
def m_b_circuit(v): # le drapeau claque au vent
    import numpy as np
    me=v.o.data; n=len(me.vertices); co=np.empty(n*3); me.vertices.foreach_get("co",co); co=co.reshape(-1,3); x,y=co[:,0].copy(),co[:,1].copy(); a=.03+.075*(x+3.3)
    def f(t): co[:,2]=a*np.sin(x*1.75+y*.45-PI2*2*t)+a*.5*np.sin(x*3.3-y*1.2-PI2*3*t)+a*.25*np.sin(y*2.6+x*.6-PI2*t); co[:,1]=y+.05*(x+3.3)*np.sin(x*1.1-PI2*2*t+.8)*.5; me.vertices.foreach_set("co",co.ravel()); me.update()
    anime(f); g,p,r,s=garde(v.g); anime(lambda t:setattr(g,"rotation_euler",(r.x,r.y+R(2.2)*onde(t,2),r.z+R(1.5)*onde(t,1))))
def m_b_damier(v): # un enchaînement de boutons : A, A, B, Y, X, puis les quatre d'un coup
    l=enfants(v.g)[1:]; b=[[garde(l[i*3+k]) for k in (1,2)] for i in range(4)]; com=[(0,.03),(0,.15),(1,.27),(3,.39),(2,.51)]+[(i,.7) for i in range(4)]
    for i,c in enumerate(("#2fbf5a","#e2342a","#2a6fe2","#ffb400")): B(b[i][0][0].data.materials[0]).inputs["Emission Color"].default_value=srgb(c)
    g0,gp,gr,gs=garde(v.g)
    def f(t):
        for i in range(4): k=max([coup(t,q,.11 if q<.7 else .18) for j,q in com if j==i]); [setattr(o,"location",p+Vector((0,0,-.3*k))) for o,p,r,s in b[i]]; force(b[i][0][0].data.materials[0],1.5*k)
        g0.rotation_euler=(gr.x+R(2)*onde(t),gr.y+R(3)*onde(t,1,.25),gr.z)
    anime(f)
def m_b_topo(v): # le trophée tourne sous les confettis
    h=pivot(v.g); anime(lambda t:(setattr(h,"rotation_euler",(0,0,PI2*t)),setattr(h,"location",(0,0,0)))); confettis(110,((-5.5,7),(-1.8,3),(-2.2,4.2)),("#ffd23f","#ffffff","#ff6a5a","#ffb52e"))
def m_b_soleil(v): # le 1 saute de joie, les marches suivent
    bl=[garde(o) for o in sc.collection.objects if o.type=="MESH" and o.data.materials and o.data.materials[0]==v.b]; un=garde(objets("or")[0]); nb=[garde(o) for o in objets("pl") if o.data.materials[0] !=v.b and o.location.y<.5]; nb=sorted(nb,key=lambda q:q[1].x)
    def f(t):
        h,e=saut(t*2%1,.02,.6); o,p,r,s=un; o.location=p+Vector((0,0,.55*h-1.2*e)); ecrase(o,s,e); u=min(1,max(0,(t-.02)/.36)); u=u*u*(3-2*u); o.rotation_euler=(r.x,r.y,r.z+PI2*u)
        for i,(o,p,r,s) in enumerate(bl): k=[-.09*max(0,e/.16),.2*abs(onde(t,2,.1)),.2*abs(onde(t,2,.35))][i]; o.location=p+Vector((0,0,k)); (nb[i-1][0].__setattr__("location",nb[i-1][1]+Vector((0,0,k))) if i and len(nb)>=2 else None)
    anime(f); confettis(80,((-5.5,7),(2.3,3.6),(-2.2,4.2)),("#ffd23f","#ffffff","#e2342a"))
def m_b_glitch(v): # le cœur bat, de petits cœurs montent
    g=[garde(o) for o in sc.collection.objects if o.type=="EMPTY"]; bat=lambda t:coup(t*3%1,.05,.28)+.6*coup(t*3%1,.33,.26)
    def f(t):
        o,p,r,s=g[0]; k=1+.13*bat(t); o.scale=(k,k,k); o.rotation_euler=(r.x,r.y+R(3)*onde(t,1),r.z+R(7)*onde(t,1,.25))
        for i,(o,p,r,s) in enumerate(g[1:]): h,e=saut(t*3%1,.3+i*.3,.5); o.location=p+Vector((0,0,.5*h-.4*e)); o.scale=(1+e*.6,1+e*.6,1-e)
    anime(f); rd=random.Random(4); m=[plastique("#16110f",.25),plastique("#e8203a",.15),plastique("#ffffff",.15)]; l=[]
    for i in range(9): k=voxels(COEUR,rd.uniform(.035,.075),{"#":m[0],"o":m[1],"i":m[2]},2.0); l.append((k,rd.uniform(-4.5,6),rd.uniform(1.6,3),i/9,rd.random()))
    def monte(t):
        for k,x,y,h,q in l: u=(h+t)%1; k.location=(x+.3*onde(t,2,q),y,-2.4+6.2*u); k.rotation_euler=(0,R(14)*onde(t,2,q),R(-20)); k.scale=(min(1,u*6,(1-u)*6),)*3
    anime(monte)
def m_b_etoiles(v): # la manette joue toute seule : sticks, boutons, gâchettes
    l=enfants(v.g); bo=[garde(o) for o in l[2:6]]; stick=[[garde(o) for o in l[7+i*3:9+i*3]] for i in (0,1)]; g,p,r,s=garde(v.g); og=garde(l[-3])
    for (o,*_),c in zip(bo,("#ffb400","#2fbf5a","#e2342a","#2a6fe2")): B(o.data.materials[0]).inputs["Emission Color"].default_value=srgb(c)
    def f(t):
        g.rotation_euler=(r.x+R(9)*onde(t),r.y+R(9)*onde(t,1,.25),r.z+R(9)*onde(t,1,.1)); g.location=p+Vector((0,0,.16*onde(t,2)))
        for i,(o,q,*_) in enumerate(bo): k=max(coup(t,(1,0,3,2)[i]*.125,.12),coup(t,.5+(0,2,1,3)[i]*.125,.12)); o.location=q+Vector((0,0,-.09*k)); force(o.data.materials[0],1.8*k)
        for i,st in enumerate(stick):
            a=PI2*(2*t if i else -t); d=Vector((math.cos(a),math.sin(a),0))
            for j,(o,q,rr,_) in enumerate(st): o.location=q+d*(.05 if j==0 else .13); o.rotation_euler=(rr.x-.32*d.y,rr.y+.32*d.x,rr.z)
    anime(f)
def m_b_manche(v): # le 3 tombe et tourne, le mot ondule
    tr=[o for o in objets("pl")]; tr.sort(key=lambda o:o.location.x); mot,trois=tr[0],garde(tr[1]); m=mot.data.materials[0]; bpy.data.objects.remove(mot); g,l=eclate("MANCHE",1.0,.14,.03,m,(.3,-.3,-1.05),(90,0,-8)); q=[garde(o) for o in l]
    def f(t):
        o,p,r,s=trois; h,e=saut(t,.05,.36); u=min(1,max(0,((t-.08)%1)/.28)); u=u*u*(3-2*u); o.location=p+Vector((0,0,1.05*h-1.6*e)); ecrase(o,s,e); o.rotation_euler=(r.x,r.y,r.z+PI2*u)
        for i,(o,p,r,s) in enumerate(q): h,e=saut(t,.40+i*.055,.2); o.location=p+Vector((0,.42*h-.35*e,0)); ecrase(o,s,e); o.rotation_euler=(0,0,R(8)*h*(1 if i%2 else -1))
    anime(f)
def m_b_continue(v): # le compte à rebours tourne vraiment, de 9 à 0
    on=emis("s1","#ff2a10",2.8); of=mat("e1","#1c1210",rug=.4); sg=enfants(v.g)[:7]; C={0:"abcdef",1:"bc",2:"abged",3:"abgcd",4:"fgbc",5:"afgcd",6:"afgedc",7:"abc",8:"abcdefg",9:"abfgcd"}; la=lampes()[0]; e0=la.data.energy; tx=matieres("t")[0]; s0=v.g.scale.copy()
    def f(t):
        i=int(t*10+1e-6)%10; u=(t*10+1e-6)%1; ch=C[9-i]
        for o,k in zip(sg,"afbgecd"): o.data.materials[0]=on if k in ch else of
        k=.09*max(0,1-u*4); v.g.scale=s0*(1+k); la.data.energy=e0*(.35+.11*len(ch))*(1.25-.45*u); force(on,3.4-1.2*u); force(tx,2.1 if u<.62 else .12)
    anime(f)
def m_b_record(v): # le score défile et s'arrête sur 999999, les ampoules courent
    for o in [o for o in objets("pl") if len(o.data.vertices)>200 and abs(o.location.y+.5)<.01 and abs(o.location.z)<.01]: bpy.data.objects.remove(o)
    ja=plastique("#ffc400",.3); ch=[]; vol=[]; pn=mat("volet","#2a2d34",rug=.5)
    for i in range(6):
        x=-2.85+i*1.14; l=[]
        for c in "0123456789": o=lettres(c,1.75,.012,.004,ja,(x-.03,-.5,0)); o.parent=v.g; l.append(o)
        ch.append(l); a=vide(v.g,(x,-.5,0)); k=pose(cube((1.0,.03,.84),.02),pn,a,(0,-.03,.44)); vol.append((a,k))
    am=matieres("am"); nr=[o for o in objets("pl") if o.location.z>1.9][0].data.materials[0]; B(nr).inputs["Emission Color"].default_value=srgb("#fff2d8")
    def f(t):
        for i in range(6):
            a,b=.12+.02*i,.46+.075*i; u=min(1,max(0,(t-a)/(b-a))); n=10*(1+i//2); q=n*(1-(1-u)**2.2) if u<1 else n; d=int(q+1e-6); w=q-d; k=(9+d)%10
            for j,o in enumerate(ch[i]): o.hide_render=j!=(k+(1 if w>.5 else 0))%10
            vol[i][1].hide_render=not 0<u<1; vol[i][0].rotation_euler=(-math.pi*w,0,0)
        for i,m in enumerate(am): force(m,.25+4*max(0,onde(t,4,-(i//2)/6+(i%2)*.5)))
        force(nr,0 if t<.86 or (t*24)%2<1 else 1.1)
    anime(f)
