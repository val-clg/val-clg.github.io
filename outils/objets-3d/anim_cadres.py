# Le mouvement de chaque cadre. m_<cadre>(v) reçoit les variables de sa scène (cadres.py). Boucles de 15 images par seconde.
DUREE=dict(f_dragon=84,f_prism=84,f_eclipse=75,f_pv=75)
RAIL=contour(.1,.02,14); NR=len(RAIL)
def rail(i):
    """repère sur le tour de la photo à l'indice i (à virgule) : point, tangente, vers l'extérieur"""
    a=int(math.floor(i)); u=i-a; A,B_=RAIL[a%NR],RAIL[(a+1)%NR]; t=(A[1]*(1-u)+B_[1]*u).normalized(); return A[0]*(1-u)+B_[0]*u,t,Vector((-t.y,t.x,0))
def cadre_(i): p,t,n=rail(i); return Matrix.Translation(p)@Matrix((t,n,Vector((0,0,1)))).transposed().to_4x4()
def pres(q): return min(range(NR),key=lambda i:(RAIL[i][0].x-q.x)**2+(RAIL[i][0].y-q.y)**2)
def suivre(objs,k=1):
    """les objets avancent le long du tour ; k : part du tour parcourue par boucle"""
    l=[]
    for o in objs: i=pres(o.matrix_world.translation); l.append((o,i,cadre_(i).inverted()@o.matrix_world))
    def f(t):
        for o,i,m in l: o.matrix_world=cadre_(i+k*NR*t)@m
    return anime(f)
def suivre_maille(o,k=1):
    l=[]
    for v in o.data.vertices: i=pres(v.co); p,t,n=rail(i); d=v.co-p; l.append((i,d.dot(t),d.dot(n),v.co.z))
    def f(tt):
        c={}
        for v,(i,a,b,z) in zip(o.data.vertices,l):
            if i not in c: c[i]=rail(i+k*NR*tt)
            p,t,n=c[i]; v.co=p+t*a+n*b; v.co.z=z
        o.data.update()
    return anime(f)
def visibles(o): return [k for k in sc.collection.objects if k.data is not None and k.data==o.data and not k.hide_render]
def depose(objs): return [(o,o.matrix_world.copy(),pres(o.matrix_world.translation)/NR) for o in objs]
def vif(o,c,seg,g):
    """tuyau vivant : g(abscisse, angle, t) multiplie son épaisseur"""
    l=[]; vs=o.data.vertices
    for i,(p,t,n,s) in enumerate(c): [l.append((p,vs[i*seg+k].co-p,s,PI2*k/seg)) for k in range(seg)]
    def f(t):
        for v,(p,d,s,a) in zip(vs,l): v.co=p+d*g(s,a,t)
        o.data.update()
    return anime(f)
def tuyau(): return [o for o in sc.collection.objects if o.name.startswith("boudin")][0]
def a_part(o,m): o.material_slots[0].link="OBJECT"; o.material_slots[0].material=m
def tourne_autour(o,r,z,k=1,h=0): anime(lambda t:setattr(o,"location",(r*math.cos(PI2*(k*t+h)),r*math.sin(PI2*(k*t+h)),z)))
def defile(m,k): f=[x for x in m.node_tree.nodes if x.type=="MATH" and x.operation=="FRACT"][0]; d=plus(m,f.inputs[0]); anime(lambda t:setattr(d,"default_value",k*t))
def balai(c="#ffffff",f=120,k=1,h=0): p=point((0,0,1.6),f,c,.25); tourne_autour(p,1.5,1.3,k,h); return p      # une lumière fait le tour : les reflets courent
def dehors(m): return (m.translation-Vector((0,0,m.translation.z))).normalized()

def m_f_glace(v): # les cristaux poussent en vague
    l=depose(visibles(v.c)); [None for _ in ()]
    def f(t):
        for i,(o,m,s) in enumerate(l): k=1+.4*onde(t,1,-2*s+.1*(i%3)); o.matrix_world=m@Matrix.Diagonal((1,k,1,1))
    anime(f); balai("#e8fbff",190); force(v.g,.05); anime(lambda t:force(v.g,.1+.12*max(0,onde(t,1,.25))))
def m_f_ronces(v): # les tiges se tordent, les baies battent
    cu=[o for o in sc.collection.objects if o.type=="CURVE"]; c=v.c
    def f(t):
        for o,ph in zip(cu,(0,math.pi,1.6)):
            for q,(p,tt,no,u) in zip(o.data.splines[0].points,c): a=u*PI2*7+ph+PI2*t; w=.062+.02*math.sin(u*31); q.co=(*(p+no*math.cos(a)*w+Vector((0,0,math.sin(a)*w))),1)
    anime(f); e=depose(visibles(v.e)); b=depose(visibles(v.b))
    def g(t):
        for i,(o,m,s) in enumerate(e): k=1+.32*onde(t,1,-3*s); o.matrix_world=m@Matrix.Rotation(R(14)*onde(t,1,i*.3),4,"Z")@Matrix.Diagonal((1,k,1,1))
        for i,(o,m,s) in enumerate(b): k=1+.22*onde(t,2,-2*s); o.matrix_world=m@Matrix.Diagonal((k,k,k,1))
    anime(g)
def m_f_reacteur(v): # l'énergie fait le tour
    e=emis_("ener","#9ff6ff",9); b=pose(sphere(.05,16),e); b.location=(0,-9,0); q=[]
    for j in range(4):
        for i in range(9): o=b.copy(); sc.collection.objects.link(o); q.append((o,j/4-i*.009,(1-i/9)))
    def f(t):
        for o,h,k in q: p,tt,n=rail((h+.5*t)*NR); o.matrix_world=Matrix.Translation(p+n*.05+Vector((0,0,.135)))@Matrix((tt,n,Vector((0,0,1)))).transposed().to_4x4()@Matrix.Diagonal((1.9*k,1.0*k,.5,1))
    anime(f); anime(lambda t:force(v.em,1.2+1.1*max(0,onde(t,4)))); h=[o for o in sc.collection.objects if o.type=="MESH" and abs(o.location.z-.02)<1e-3 and abs(o.location.x)>.5]; anime(lambda t:[setattr(o,"rotation_euler",(0,0,R(60)*cle(t*2%1,[(0,0),(.5,1),(.99,1)]) if (t*2)%1<.99 else 0)) for o in h])
def m_f_lave(v): # la roche se fend, des gouttes giclent
    w=plus(v.m,v.mx.inputs[2]); v.v.voronoi_dimensions="4D"; e_=v.r.color_ramp.elements; e_[1].position=.022; e_[2].position=.062
    anime(lambda t:(setattr(w,"default_value",(0,0,.13*onde(t))),setattr(v.v.inputs["W"],"default_value",.13*onde(t,1,.25)),setattr(v.f.inputs[1],"default_value",2.0+.9*onde(t,2))))
    l=[(o,o.location.copy(),i*.618%1) for i,o in enumerate(objets("go"))]
    def f(t):
        for o,p,h in l: u=(2*t+h)%1; d=p.normalized(); o.location=p-d*.12+d*.62*u*(1.6-u)*.75+Vector((0,-.28*u*u,.1)); o.scale=(1.25*min(1,u*7,(1-u)*3.5),)*3
    anime(f)
def m_f_mercure(v): # la vague court dans le métal
    o=tuyau(); c=contour(.12,.012,10); vif(o,c,40,lambda s,a,t:1+.24*math.sin(PI2*(6*s-t))+.14*math.sin(PI2*(11*s+2*t))); l=depose([k for k in sc.collection.objects if k.type=="MESH" and k!=o])
    def f(t):
        for i,(o,m,s) in enumerate(l): d=dehors(m); o.matrix_world=Matrix.Translation(d*.09*onde(t,1,i*.37)+Vector((-d.y,d.x,0))*.07*onde(t,1,i*.37+.25))@m@Matrix.Diagonal((1+.14*onde(t,2,i*.2),1-.14*onde(t,2,i*.2),1,1))
    anime(f)
def m_f_anneau(v): # la ceinture d'astéroïdes tourne
    for g in v.mo: [bpy.data.objects.remove(k) for k in visibles(g)]
    rd=random.Random(11); base=[]
    for i in range(62):
        s=i/62; k=.5+.9*max(0,math.sin(PI2*2*s)*.45+.35); base+=[(rd.choice(v.mo),s,rd.gauss(.04,.045),rd.uniform(-.05,.07),rd.uniform(.014,.062)*k,rd.uniform(0,PI2),rd.choice((-1,1))) for _ in range(3)]
    l=[]
    for q in range(4):
        for m,s,d,z,e,a,sg in base: o=m.copy(); o.hide_render=False; sc.collection.objects.link(o); l.append((o,(q+s)/4,d,z,e,a,sg))
    def f(t):
        for o,s,d,z,e,a,sg in l: p,tt,n=rail((s+t/4)*NR); w=a+sg*PI2*t; o.matrix_world=Matrix.Translation(p+n*d+Vector((0,0,z)))@Euler((a,w,a*.5)).to_matrix().to_4x4()@Matrix.Diagonal((e,e,e,1))
    anime(f); g=[garde_(o) for o in objets("ro") if o.data not in [m.data for m in v.mo]]; anime(lambda t:[(setattr(o,"rotation_euler",(PI2*t,0,PI2*t)),setattr(o,"location",p+p.normalized()*.05*onde(t,1,i*.5))) for i,(o,p) in enumerate(g)]); an=v.an; anime(lambda t:force(an,.9+.7*onde(t,2)))
def garde_(o): return o,o.location.copy()
def emis_(n,c,f): return mat(n,"#000000",c,f,rug=1)
def m_f_orliquide(v): # l'or coule et goutte
    o=tuyau(); vif(o,contour(.11,.015,5),36,lambda s,a,t:1+.16*math.sin(PI2*(5*s-t))+.08*math.sin(PI2*(9*s+t)*1)); e=[(x,x.co.copy()) for x in v.mb.elements if x.co.y<-1.115 and x.co.z<.02 and abs(x.co.x)<.98]; cols=((-.92,.2),(-.66,.38),(-.42,.16),(-.12,.3),(.14,.14),(.4,.42),(.58,.2)); go=[pose(sphere(.05,24),v.m) for _ in cols]
    def etire(j,t): u=(t+j*.29)%1; return cle(u,[(0,.55),(.55,1.12),(.68,.55),(.99,.55)]),u
    def f(t):
        for x,c in e:
            j=min(range(7),key=lambda i:abs(cols[i][0]-c.x)); k,u=etire(j,t); x.co=(c.x,-1.1+(c.y+1.1)*k,c.z)
        for j,(g,(x,l)) in enumerate(zip(go,cols)): k,u=etire(j,t); w=(u-.56)/.36; g.location=(x,-1.1-l*1.1-.75*max(0,w)**2,0); s=1.2 if 0<w<1 else 0; g.scale=(s*.85,s*1.25,s*.85)
    anime(f); balai("#fff2d0",110)
def m_f_portail(v): # l'énergie tourne, les runes s'allument
    v.nz.noise_dimensions="4D"; mp=N(v.en,"ShaderNodeMapping"); L(v.en,v.nz.inputs["Vector"].links[0].from_socket,mp.inputs[0]); L(v.en,mp.outputs[0],v.nz.inputs["Vector"]); anime(lambda t:(setattr(v.nz.inputs["W"],"default_value",.5*onde(t)),setattr(mp.inputs["Location"],"default_value",(0,0,.5*onde(t,1,.25)))))
    st=depose([o for o in objets("pi") if not o.hide_render]); ru=depose([o for o in sc.collection.objects if o.type=="CURVE" and not o.hide_render]); ms=[]
    for i,(o,m,s) in enumerate(ru): q=v.ru.copy(); a_part(o,q); ms.append((q,s))
    def f(t):
        for o,m,s in st+ru: k=onde(t,1,-round(s*22)/22*3); o.matrix_world=Matrix.Translation(dehors(m)*(.03+.035*k))@m@Matrix.Rotation(R(3)*k,4,"Z")
        for q,s in ms: force(q,.4+5*max(0,onde(t,1,-2*s))**2)
        force(v.en,1.0+.35*onde(t,3))
    anime(f); suivre(visibles(v.ec),1/1)
def m_f_dragon(v): # il file autour de la photo et cligne des yeux
    ob=[o for o in sc.collection.objects if o.type in("MESH","CURVE","EMPTY") and o.parent is None and not o.hide_render and not o.name.startswith("corps")]; suivre(ob); suivre_maille([o for o in sc.collection.objects if o.name.startswith("corps")][0])
    y=[o for o in enfants(v.g) if o.data.materials[0].name.split(".")[0] in("oeil","pu")]; s0=[o.scale.copy() for o in y]; anime(lambda t:[setattr(o,"scale",(s[0],s[1],s[2]*(1-.95*max(coup(t,.2,.07),coup(t,.7,.07))))) for o,s in zip(y,s0)])
    fe=[pose(sphere(.05,14),emis_("feu",c,f)) for c,f in (("#fff0a0",6),("#ffa020",5),("#ff5010",4))]; l=[]
    for i in range(27): o=fe[i%3] if i<3 else fe[i%3].copy(); (sc.collection.objects.link(o) if i>=3 else None); o.parent=v.g; l.append((o,i/27))
    def souffle(t):                                 # une flamme sort de la gueule deux fois par tour
        a=max(coup(t,.02,.3),coup(t,.52,.3))
        for i,(o,h) in enumerate(l): u=(t*9+h)%1; o.location=(.38+.55*u,.05*u*onde(t,5,h),-.03+.03*u*onde(t,7,h*2)); s=a*(.6+1.9*u)*(1-u)**.6; o.scale=(s*1.3,s*.8,s*.8)
    anime(souffle)
def m_f_neon(v): # la moutarde serpente
    o=[k for k in sc.collection.objects if k.type=="CURVE"][0]; c=v.c[::2]
    def f(t):
        for q,(p,tt,n,u) in zip(o.data.splines[0].points,c): q.co=(*(p+n*.075*math.sin(PI2*(u*26-2*t))+Vector((0,0,.1))),1)
    anime(f); vif(tuyau(),contour(.11,.02,4),28,lambda s,a,t:1+.13*math.sin(PI2*(7*s+t)))
def m_f_pixel(v): defile(objets("pl")[0].data.materials[0],2)      # le sucre d'orge tourne
def m_f_point(v): # les deux anneaux se courent après
    anime(lambda t:(setattr(v.a,"location",(.085*math.cos(PI2*(t-.125)),.085*math.sin(PI2*(t-.125)),v.a.location.z)),setattr(v.b,"location",(-.075*math.cos(PI2*(t-.125)),-.075*math.sin(PI2*(t-.125)),v.b.location.z))))
def m_f_givre(v): # les dés se retournent en vague
    l=depose(visibles(v.a)+visibles(v.b))
    def f(t):
        for o,m,s in l: u=((2*t-s*2)%1); w=min(1,u/.32); w=w*w*(3-2*w); o.matrix_world=Matrix.Translation((0,0,.11*math.sin(math.pi*w)))@m@Matrix.Rotation(math.pi*w,4,"X")
    anime(f)
def m_f_prism(v): # le serpent fait le tour et tire la langue
    suivre_maille([o for o in sc.collection.objects if o.name.startswith("s") and o.type=="MESH" and len(o.data.vertices)>2000 and o.parent is None][0]); suivre([v.g]); la=[(o,o.location.copy(),o.scale.copy()) for o in enfants(v.g) if o.data.materials[0]==v.la]; ye=[(o,o.scale.copy()) for o in enfants(v.g) if o.location.z>.09]
    def f(t):
        k=max(coup(t,q,.1) for q in (.05,.3,.55,.8)); [(setattr(o,"location",(.12+(p.x-.12)*(.35+.75*k),p.y*(.3+.7*k),p.z)),setattr(o,"scale",(.3+.8*k,s[1],s[2]))) for o,p,s in la]; c=1-.93*coup(t,.45,.06); [setattr(o,"scale",(s[0],s[1],s[2]*c)) for o,s in ye]
    anime(f)
def m_f_circuit(v): # les fanions claquent au vent
    l=depose([o for q in v.tri for o in visibles(q)])
    def f(t):
        for i,(o,m,s) in enumerate(l): k=onde(t,2,-5*s); o.matrix_world=m@Matrix.Rotation(R(38)*k,4,"X")@Matrix.Rotation(R(9)*onde(t,2,-5*s+.25),4,"Z")
    anime(f)
def m_f_orbit(v): # le pouls court, les cœurs battent
    cu=[k for k in sc.collection.objects if k.type=="CURVE"][0]; c=v.c; h0=v.h; bt=lambda t:coup(t*4%1,.05,.3)+.6*coup(t*4%1,.36,.26)
    def f(t):
        for q,(p,tt,n,u) in zip(cu.data.splines[0].points,c): q.co=(*(p+n*h0((u-t/14*2)%1)+Vector((0,0,.03))),1)
        for o,s in ((v.co,1),(v.k,.7)): o.scale=(s*(1+.2*bt(t)),)*3
        force(v.em,1.4+1.6*bt(t))
    anime(f)
def m_f_onde(v): # les ampoules s'allument l'une après l'autre
    anime(lambda t:[force(matieres("am")[i],.08+1.9*max(0,onde(t,2,-i/5))**1.5) for i in range(5)]); l=depose([o for q in v.am+[v.do] for o in visibles(q)]); anime(lambda t:[setattr(o,"matrix_world",m@Matrix.Rotation(R(7)*onde(t,1,round(s*40)*.13),4,"Z")) for o,m,s in l])
def m_f_legend(v): # les couleurs tournent dans le verre
    defile(v.m,1); balai("#ffffff",140); l=depose(visibles(v.g)); anime(lambda t:[setattr(o,"matrix_world",m@Matrix.Diagonal((1,1+.2*onde(t,1,-3*s),1+.25*onde(t,1,-3*s),1))) for o,m,s in l])
def niveaux(l,mats,f): # allume une part des cases d'une jauge
    [o.material_slots.__getitem__(0) for o in l]
    def g(t):
        q,c=f(t); k=round(q*len(l))
        for i,o in enumerate(l): a_part(o,mats[c] if i<k else mats[-1])
    anime(g)
def m_f_eclipse(v): # la pile se vide puis se recharge
    l=[o for o in sc.collection.objects if o.type=="MESH" and any(o.data==q.data for q in v.vi) and not o.hide_render]; ms=[q.data.materials[0] for q in v.vi]; niv=lambda t:cle(t,[(0,.9),(.05,.9),(.5,.06),(.6,.06),(.66,.3),(.74,.45),(.82,.65),(.92,.9)]); niveaux(l,ms,lambda t:(niv(t),0 if niv(t)>.5 else 1 if niv(t)>.24 else 2)); e=[o for o in objets("pl") if abs(o.location.x-1.06)<.01][0]; s=e.scale.copy(); m=e.data.materials[0]; B(m).inputs["Emission Color"].default_value=srgb("#ffc400"); anime(lambda t:(setattr(e,"scale",[x*(1+(.16*coup(t*6%1,0,.9) if .58<t<.92 else 0)) for x in s]),force(m,1.6 if .58<t<.92 else 0)))
def m_f_braise(v): # une braise court dans la gravure, les volutes tournent
    l=depose(visibles(v.v)); anime(lambda t:[setattr(o,"matrix_world",m@Matrix.Rotation(PI2*t*(1 if i%2 else -1),4,"Z")) for i,(o,m,s) in enumerate(l)]); p=[point((0,0,0),10,"#ff7a1a",.04) for _ in range(3)]
    def f(t):
        for i,o in enumerate(p): q,tt,n=rail((i/3+t/3)*NR); o.location=q+n*.03+Vector((0,0,.2))
    anime(f); B(v.ru).inputs["Emission Color"].default_value=srgb("#ff2d45"); anime(lambda t:force(v.ru,.1+1.3*max(0,onde(t,2)))); balai("#fff0d8",130)
def m_f_couronne(v): # les pierres scintillent, la lumière tourne sur l'or
    ms=v.pi; [B(m).inputs["Emission Color"].__setattr__("default_value",srgb(c)) for m,c in zip(ms,("#ff2a4a","#2f8fff","#2fe07a"))]; anime(lambda t:[force(m,.05+1.7*max(0,onde(t,2,-i/3))**2) for i,m in enumerate(ms)]); balai("#fff6e0",220); pt=depose(visibles(v.b)+visibles(v.P)); anime(lambda t:[setattr(o,"matrix_world",Matrix.Translation((0,.03*onde(t,2,-m.translation.x*.35)-.03,0))@m) for o,m,s in pt])
def m_f_scotch(v): defile(v.m,2)                                     # la bande de chantier défile
def m_f_cartouche(v): # les contacts s'allument, des pixels s'envolent
    co=objets("co"); ms=[]
    for o in co: q=v.o.copy(); a_part(o,q); B(q).inputs["Emission Color"].default_value=srgb("#ffc020"); ms.append(q)
    anime(lambda t:[force(q,3.2*max(0,onde(t,2,-i/10))**3) for i,q in enumerate(ms)]); m=v.t.data.materials[0]; B(m).inputs["Emission Color"].default_value=srgb("#ffc400"); anime(lambda t:force(m,.9 if (t*4)%1<.6 else .1)); rd=random.Random(3); px=[]
    for i in range(26): o=pose(cube((.055,.055,.055),.006),plastique(rd.choice(("#ffc400","#ff4d6a","#4da3ff","#3ddc84")),.3),lisse=False); px.append((o,rd.choice((-1,1)),rd.uniform(-1.1,1.1),rd.random(),rd.uniform(.05,.24)))
    def f(t):
        for o,s,y,h,d in px: u=(t+h)%1; o.location=(s*(1.2+d*u*1.3),y+.5*u,.2); o.scale=(min(1,u*6,(1-u)*2.4),)*3; o.rotation_euler=(0,0,PI2*t*s)
    anime(f)
def m_f_pv(v): # un coup, la vie descend ; la croix soigne
    l=[o for o in sc.collection.objects if o.type=="MESH" and any(o.data==q.data for q in v.v) and not o.hide_render]; ms=[q.data.materials[0] for q in v.v]; niv=lambda t:cle(t,[(0,.88),(.1,.88),(.13,.62),(.3,.62),(.33,.3),(.46,.3),(.49,.12),(.62,.12),(.88,.88)]); niveaux(l,[ms[0],ms[1],ms[2]],lambda t:(niv(t),0 if niv(t)>.35 else 1)); g=v.g; p=g.location.copy(); c=enfants(g)[0].data.materials[0]; B(c).inputs["Emission Color"].default_value=srgb("#ff3a4d")
    def f(t): s=.62<t<.9; k=coup(t*8%1,0,.9) if s else 0; h=sum(coup(t,q,.07) for q in (.1,.3,.46)); g.scale=(1+.18*k-.1*h,)*3; g.location=p+Vector((.05*h*math.sin(t*300),0,0)); force(c,.9*k)
    anime(f)
def m_f_escouade(v): # la bande défile, les quatre places se remplissent
    defile([m for m in bpy.data.materials if m.node_tree and any(x.type=="MATH" and x.operation=="FRACT" for x in m.node_tree.nodes)][0],1); y=[o for o in enfants(v.g) if o.data.materials and o.data.materials[0]==v.y]; ms=[]; s0=[o.scale.copy() for o in y]
    for o in y: q=v.y.copy(); a_part(o,q); ms.append(q)
    def f(t):
        for i,(o,q,s) in enumerate(zip(y,ms,s0)): a=.1+i*.17; on=a<t<.93; force(q,1.4+2.5*coup(t,a,.14) if on else 0); B(q).inputs["Base Color"].default_value=srgb("#ffc400" if on else "#2a2c31"); o.scale=[x*(1+.3*coup(t,a,.14)) for x in s]
    anime(f)
