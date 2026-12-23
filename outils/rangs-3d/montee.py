# montée de rang : blender -b -P montee.py -- <de> <a> <taille> <samples> <images: 1-48 ou 8,15,20>
import sys, os
AA=sys.argv[sys.argv.index("--")+1:]; DE,VERS,TA,SP,IM=AA[:5]
ICI0=os.path.dirname(os.path.abspath(__file__)); os.environ["RANGS_ICI"]=ICI0; t=open(os.path.join(ICI0,"ecussons.py")).read(); sys.argv=[sys.argv[0],"--",VERS,TA,SP]; exec(compile(t[:t.index('if __name__=="__main__"')],"ecussons.py","exec"))
import mathutils
N=48; HIT=15; FPS=30
sc.render.resolution_x=sc.render.resolution_y=int(TA); cam.location=(0,0,8.2); sc.render.use_persistent_data=True; sc.render.fps=FPS
vide=lambda n: (lambda o:(sc.collection.objects.link(o),o)[1])(bpy.data.objects.new(n,None))
lumieres(VERS); biais=next(o for o in bpy.data.objects if o.name.startswith("biais")); b0=biais.location.copy()
gA,gB=vide("ancien"),vide("nouveau"); av=set(bpy.data.objects); R[DE](gA); anciens=[o for o in bpy.data.objects if o not in av]; av=set(bpy.data.objects); R[VERS](gB); neufs=[o for o in bpy.data.objects if o not in av]
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
# --- l'ancien écusson cassé en morceaux (cellules de Voronoï, coupes franches)
random.seed({"commun":3,"rare":5,"epique":11}[DE]); G=[]
while len(G)<15:
    p=Vector((random.uniform(-.95,.95),random.uniform(-.85,.85)))
    if all((p-q).length>.3 for q in G): G.append(p)
morceaux=[]; casses=[]
for i,p in enumerate(G):
    pv=vide(f"m{i}"); pv.location=(p.x,p.y,0); pv.parent=gA; morceaux.append((pv,p))
for o in anciens:
    if o.type!="MESH": continue
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); c=sum((v.co for v in me.vertices),Vector())/len(me.vertices); r=max((v.co-c).length for v in me.vertices)
    for i,(pv,p) in enumerate(morceaux):
        if r<.12:
            if min(range(len(G)),key=lambda k:(G[k]-c.to_2d()).length)!=i: continue
            m2=me.copy()
        else:
            bm=bmesh.new(); bm.from_mesh(me)
            for j,q in enumerate(G):
                if j==i or not bm.verts: continue
                n=(q-p).to_3d().normalized(); mi=((p+q)/2).to_3d()
                res=bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=mi,plane_no=n,clear_outer=True)
                ed=[e for e in res["geom_cut"] if isinstance(e,bmesh.types.BMEdge)]
                if ed: 
                    try: bmesh.ops.triangle_fill(bm,use_beauty=False,edges=ed)
                    except Exception: pass
            if not bm.verts: bm.free(); continue
            m2=bpy.data.meshes.new("m"); bm.to_mesh(m2); bm.free()
        m2.transform(mathutils.Matrix.Translation((-p.x,-p.y,0))); x=bpy.data.objects.new("e",m2); sc.collection.objects.link(x); x.parent=pv
        if not m2.materials: m2.materials.append(o.active_material)
        for pp in m2.polygons: pp.use_smooth=False
    casses.append(o)
# --- lumière qui sort des fissures, puis éclair
CC={"rare":"#3d8dff","epique":"#a044ff","legendaire":"#ffb21c"}[VERS]
LF=lueur("fissure",CC,4); fis=pose("fissure",[inset(SH,.05)],-.32,-.29,LF,0,1,gA); em=LF.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
onde=[]
for i,(d,ep) in enumerate(((.02,.07),(.02,.03))):
    o=pose("onde",[hors(SH,d+ep),hors(SH,d)],-.55,-.53,LF,0,1,gB if 0 else vide("po")); onde.append(o)
eo=lambda x,n=3:1-(1-max(0,min(1,x)))**n; k01=lambda t,a,b:max(0,min(1,(t-a)/(b-a)))
bpy.context.preferences.edit.keyframe_new_interpolation_type="LINEAR"
def cle(o,f,**k):
    for p,v in k.items(): setattr(o,p,v); o.keyframe_insert(p,frame=f)
def cache(o,f,h): o.hide_render=h; o.keyframe_insert("hide_render",frame=f)
rnd=[(random.uniform(-3,3),random.uniform(-3,3),random.uniform(-2,2),random.uniform(.85,1.25),random.uniform(-.2,1.5)) for _ in G]
ferr=[(o,o.location.copy(),o.scale.copy()) for o in neufs if VERS=="legendaire" and (o.name.startswith("c") and o.type=="MESH" or o.name.startswith("Ico"))]
for f in range(1,N+2):
    u=(f-1)/FPS; h=(HIT-1)/FPS; dt=u-h
    # avant le choc : il prend son élan en arrière et tremble de plus en plus fort
    q=k01(u,0,h); tr=.05*q**2
    cle(gA,f,rotation_euler=(ROT[0]+tr*math.sin(f*2.7),ROT[1]-.55*q**2+tr*math.sin(f*3.9),tr*.8*math.sin(f*3.3)),scale=(1-.1*q**2,)*3)
    em.default_value=.2+9*q**3 if dt<0 else 5*math.exp(-dt*7); em.keyframe_insert("default_value",frame=f)
    for (pv,p),(rx,ry,rz,v,vz) in zip(morceaux,rnd):
        if dt<=0: e=.035*k01(u,.12,h)**1.5; cle(pv,f,location=(p.x*(1+e),p.y*(1+e),0),rotation_euler=(0,0,0),scale=(1,1,1))
        else:
            d=(p.normalized() if p.length>.05 else Vector((0,1))); w=eo(dt/.62,3); cle(pv,f,location=(p.x+d.x*1.15*v*w,p.y+d.y*1.15*v*w-.9*dt*dt,vz*w),rotation_euler=(rx*w,ry*w,rz*w),scale=(max(.001,1-k01(dt,.18,.62)**1.6),)*3)
    # le nouveau : sort du choc en tournant sur lui-même et se pose
    s=eo(dt/.95,4); tour=ROT[1]-2*math.pi*(1-s); pop=1+.22*math.exp(-max(0,dt)*6)*math.cos(max(0,dt)*11)
    cle(gB,f,rotation_euler=(ROT[0],tour,.12*(1-s)),scale=(max(.001,min(1,.45+dt*7))*pop,)*3 if dt>=0 else (.001,)*3)
    for i,o in enumerate(onde):
        w=eo(k01(dt,.0+.05*i,.5+.08*i),2); cle(o.parent,f,rotation_euler=ROT,scale=((.6+1.15*w,)*2+(1,)) if 0<w<.995 else (.001,)*3)
    for i,(o,l,sc0) in enumerate(ferr):
        w=eo(k01(dt,.28+.03*(i%9),.75+.03*(i%9)),4); cle(o,f,location=(l.x*(.5+.5*w),l.y*(.5+.5*w),l.z*w) if l.length>.2 else (0,0,-1.1*(1-w)),scale=tuple(max(.001,w)*x for x in sc0) if l.length>.2 else ((1+.55*(1-w),)*2+(1,) if w>0 else (.001,)*3))
    b=k01(dt,.45,1.05); biais.location=b0+Vector((-3.4*(1-b),2.2*(1-b),0)); biais.keyframe_insert("location",frame=f)
for o in [x for pv,_ in morceaux for x in pv.children]+[fis]: cache(o,1,True); cache(o,5,False); cache(o,HIT+20,True)
cache(fis,HIT+1,True)
for o in neufs: cache(o,1,True); cache(o,HIT+1,False)
for o in casses: cache(o,1,False); cache(o,5,True)          # entier au début, en morceaux dès les premières fissures
sc.render.use_motion_blur=os.environ.get("FLOU","1")=="1"; sc.render.use_persistent_data=os.environ.get("PERS","1")=="1"; sc.render.motion_blur_shutter=.35
d=f"{OUT}/a_{VERS}"; os.makedirs(d,exist_ok=True)
L=range(int(IM.split("-")[0]),int(IM.split("-")[1])+1) if "-" in IM else map(int,IM.split(","))
for f in L: sc.frame_set(f); sc.render.filepath=f"{d}/f_{f:02d}.png"; import time; t0=time.time(); bpy.ops.render.render(write_still=True); print("IMG",f,round(time.time()-t0,1),flush=True)
