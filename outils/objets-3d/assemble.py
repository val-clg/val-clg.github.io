# Images → fichiers de l'appli. python3 assemble.py bannieres|cadres dossier-des-images [ids]
#   bannières : assets/cos/a/<id>.mp4 (H.264 muet, 20 images/s) et assets/cos/<id>.webp + p/ tirés de la première image
#   cadres    : assets/cos/a/<id>.webp (WebP animé transparent, 15 images/s) et l'image fixe tirée de la première image
import sys,os,subprocess,struct,glob,tempfile
ICI=os.path.dirname(os.path.abspath(__file__)); RAC=os.path.join(ICI,"../.."); COS=os.path.join(RAC,"assets/cos"); A=os.path.join(COS,"a"); os.makedirs(A,exist_ok=True)
RACCORD=dict(b_lave=16,b_orbite=16); FPS=dict(b_dragon=24)
def lance(*c): subprocess.run(c,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
def webp(paires,q): lance("blender","-b","-P",os.path.join(ICI,"../rangs-3d/webp.py"),"--",str(q),*sum(([a,b] for a,b in paires),[]))
def bannieres(d,ids):
    for i in ids:
        n=len(glob.glob(f"{d}/{i}/*.png")); k=RACCORD.get(i,0); r=str(FPS.get(i,20)); e=["-framerate",r,"-i",f"{d}/{i}/%04d.png"]; s=f"{A}/{i}.mp4"
        # la fin se fond dans le début : les k images en plus recouvrent les k premières
        f=f"[0:v]split[a][b];[a]trim=start_frame={n-k},setpts=PTS-STARTPTS[x];[b]trim=end_frame={n-k},setpts=PTS-STARTPTS[y];[x][y]xfade=transition=fade:duration={k/int(r)}:offset=0,format=yuv420p[v]" if k else "[0:v]format=yuv420p[v]"
        lance("ffmpeg","-y",*e,"-filter_complex",f,"-map","[v]","-an","-c:v","libx264","-profile:v","high","-preset","veryslow","-crf","26","-g","240","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-movflags","+faststart",s); print(i,n,os.path.getsize(s)//1024,"Ko",flush=True)
def morceaux(b):
    p=12; r={}
    while p<len(b): k=b[p:p+4]; l=struct.unpack("<I",b[p+4:p+8])[0]; r[k]=b[p+8:p+8+l]; p+=8+l+(l&1)
    return r
def bloc(k,d): return k+struct.pack("<I",len(d))+d+(b"\0" if len(d)&1 else b"")
def u24(x): return struct.pack("<I",x)[:3]
def cadres(d,ids,ms=67,q=72):
    for i in ids:
        l=sorted(glob.glob(f"{d}/{i}/*.png")); t=tempfile.mkdtemp(); w=[f"{t}/{k:04d}.webp" for k in range(len(l))]; webp(list(zip(l,w)),q); img=[]
        for f in w:
            m=morceaux(open(f,"rb").read())
            if b"VP8X" in m: v=m[b"VP8X"]; L=int.from_bytes(v[4:7],"little")+1; H=int.from_bytes(v[7:10],"little")+1
            c=b"".join(bloc(k,m[k]) for k in (b"ALPH",b"VP8 ",b"VP8L") if k in m); img.append(bloc(b"ANMF",u24(0)*2+u24(L-1)+u24(H-1)+u24(ms)+bytes([2])+c))
        x=bloc(b"VP8X",bytes([0x12,0,0,0])+u24(L-1)+u24(H-1))+bloc(b"ANIM",struct.pack("<IH",0,0))+b"".join(img); s=f"{A}/{i}.webp"; open(s,"wb").write(b"RIFF"+struct.pack("<I",len(x)+4)+b"WEBP"+x); print(i,len(l),os.path.getsize(s)//1024,"Ko",flush=True)
if __name__=="__main__":
    g,d=sys.argv[1:3]; ids=sys.argv[3].split(",") if len(sys.argv)>3 else sorted(os.path.basename(x) for x in glob.glob(d+"/*") if os.path.isdir(x)); (bannieres if g=="bannieres" else cadres)(d,ids)
