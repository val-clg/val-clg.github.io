# Bouteilles de nitro (boosts) et cœur du j'aime : blender -b -P nitro_coeur.py -- nitro|coeur dossier taille
import os; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"studio.py")).read())
quoi,out,T=args()[0],args()[1],int(args()[2])
TEINTE={"rare":("#0a5cff","#7fd0ff"),"epique":("#7a1dff","#e08bff"),"legendaire":("#ffb400","#fff0a0")}
def bouteille(g,c,vif,chrome,laiton,noir):
    corps=mat("corps",c,metal=.85,rug=.24,verni=1,vernirug=.04)
    pose(tour([(0,-1.0),(.2,-1.0),(.34,-.97),(.41,-.88),(.43,-.74),(.43,.5),(.415,.62),(.36,.74),(.26,.83),(.17,.88),(.16,.95),(0,.95)]),corps,g)
    for z in (-.62,.36): pose(tour([(.425,z-.035),(.45,z-.025),(.45,z+.025),(.425,z+.035)]),chrome,g)      # colliers
    et=mat("etiq","#f4f4f5",rug=.35,verni=.6); t=N(et,"ShaderNodeTexCoord"); s=N(et,"ShaderNodeSeparateXYZ"); L(et,t.outputs["Object"],s.inputs[0])
    at=N(et,"ShaderNodeMath",operation="ARCTAN2"); L(et,s.outputs[0],at.inputs[0]); L(et,s.outputs[1],at.inputs[1]); a=N(et,"ShaderNodeMath",operation="MULTIPLY_ADD"); a.inputs[1].default_value=1.27; L(et,at.outputs[0],a.inputs[0]); z=N(et,"ShaderNodeMath",operation="MULTIPLY"); z.inputs[1].default_value=2.1; L(et,s.outputs[2],z.inputs[0]); L(et,z.outputs[0],a.inputs[2]); f=N(et,"ShaderNodeMath",operation="FRACT"); L(et,a.outputs[0],f.inputs[0])
    r=rampe(et,f.outputs[0],[(0,"#0a0a0c"),(.5,"#ffd23f"),(1,"#ffd23f")],B(et).inputs["Base Color"]); r.color_ramp.interpolation="CONSTANT"
    pose(tour([(.431,-.42),(.437,-.41),(.437,.16),(.431,.17)]),et,g)                                          # bande de danger
    pose(tour([(.15,.93),(.19,.95),(.19,1.05),(.12,1.08),(.12,1.2),(0,1.2)]),laiton,g); pose(cyl(.075,.34,24,.015),laiton,g,(.17,0,1.12),(0,90,0)); pose(cyl(.11,.09,6,.012),chrome,g,(.36,0,1.12),(0,90,0))
    pose(cyl(.045,.16,24,.01),chrome,g,(0,0,1.26)); v=pose(tore(.17,.042),noir,g,(0,0,1.33))
    for k in range(3): pose(cyl(.028,.32,12,.005),noir,g,(0,0,1.33),(90,0,60*k))
    pose(cyl(.15,.07,48,.015),chrome,g,(-.2,-.05,1.12),(90,0,0)); cad=mat("cadran","#f7f7f7",rug=.3,verni=1); pose(cyl(.125,.075,48,.004),cad,g,(-.2,-.052,1.12),(90,0,0)); ai=mat("aig","#ff2d45",rug=.4); pose(cube((.018,.01,.12),.003),ai,g,(-.18,-.095,1.14),(0,35,0))
if quoi=="nitro":
    monde(.75,20); zone((-3,-3,4),1.2,260,ty=5); zone((4,-1,1),.8,200,ty=5); zone((0,3,4),4,160)
    chrome=mat("chrome","#eef1f6",metal=1,rug=.07); laiton=mat("laiton","#ffc04a",metal=1,rug=.18); noir=mat("noir","#101114",rug=.3,verni=1)
    camera((0,-9,.55),(0,0,.1),18.5); moteur(T,T,140,expo=.35)
    for r,n in (("rare",1),("epique",2),("legendaire",3)):
        c,v=TEINTE[r]; g=vide(None,(0,0,0),(0,17,0)); pos={1:[(0,0,0)],2:[(-.44,.1,-.02),(.44,-.1,.06)],3:[(-.8,.25,-.12),(.8,.25,-.12),(0,-.2,.12)]}[n]
        for p in pos: bouteille(vide(g,p,(0,0,20)),c,v,chrome,laiton,noir)
        if n>1:
            for z in (-.5,.28): pose(cube((1.75 if n==2 else 2.35,.1,.1),.03),noir,g,(0,-.02 if n==2 else .3,z))
        g.scale=(1.06,)*3 if n==1 else (.94,)*3 if n==2 else (.8,)*3
        rendu(f"{out}/nitro_{r}.png")
        for o in list(bpy.data.objects):
            if o.type in ("MESH","EMPTY"): bpy.data.objects.remove(o,do_unlink=True)
else:
    n=int(args()[3]); vues=[int(x) for x in args()[4].split("-")] if len(args())>4 else [0,n-1]
    pts=[]
    for i in range(120): a=2*math.pi*i/120; pts.append((16*math.sin(a)**3/16.5,(13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a)+2)/16.5))
    # galet : l'épaisseur suit la distance au bord, puis on lisse
    o=en_maille(dalle(pts,-.1,.1,.0001)); m=o.modifiers.new("r","REMESH"); m.mode="VOXEL"; m.voxel_size=.026; o=en_maille(o)
    def bord(x,y):
        d=9
        for (ax,ay),(bx,by) in zip(pts,pts[1:]+pts[:1]):
            ux,uy=bx-ax,by-ay; k=max(0,min(1,((x-ax)*ux+(y-ay)*uy)/(ux*ux+uy*uy+1e-9))); d=min(d,math.hypot(x-ax-k*ux,y-ay-k*uy))
        return d
    for v in o.data.vertices: k=min(1,bord(v.co.x,v.co.y)/.5); v.co.z=(1 if v.co.z>0 else -1)*(.02+.46*math.sqrt(1-(1-k)**2))
    s=o.modifiers.new("s","SMOOTH"); s.iterations=14; s.factor=.5
    rouge=mat("rouge","#ff1f45",rug=.22,verni=1,vernirug=.03,sss=.12); B(rouge).inputs["Subsurface Radius"].default_value=(1,.2,.15); B(rouge).inputs["Subsurface Scale"].default_value=.12
    pose(o,rouge,None,None,None,1.12); monde(.7,30); zone((-3,3,4),.8,300,ty=4); zone((4,-1,2),.6,220,"#ffd0c0",ty=4); zone((0,-3,-3),3,60,"#ff5a8a"); camera((0,0,6.5),(0,0,0),25); moteur(T,T,64)
    for i in range(vues[0],vues[1]+1): o.rotation_euler=(R(4),R(360*i/n),0); rendu(f"{out}/coeur_{i:02d}.png")
