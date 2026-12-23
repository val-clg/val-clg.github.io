// Klutchy — « Exporter pour TikTok » : refait la vidéo d'un de ses clips au format vertical 1080×1920,
// avec le @pseudo et l'écusson en filigrane, et une carte de fin (rang du clip, Hypes, « Hype-le sur Klutchy »).
// Le public est sur TikTok : chaque clip exporté y montre ce que personne d'autre n'a, les rangs de Klutchy.
// Tout se fait sur l'appareil (WebCodecs via mediabunny), rien ne part ailleurs. Module chargé à la demande par app.js.
import { Input, Output, Conversion, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS } from "https://cdn.jsdelivr.net/npm/mediabunny@1.66.0/+esm";

const W = 1080, H = 1920, END = 2.2; // carte de fin : les 2,2 dernières secondes
const img = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export const supported = () => typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined";

// d = { src, handle, tier: [clé, nom, couleur], hypes, site }. onProgress(0..1). Renvoie un File MP4.
export async function tiktok(d, onProgress = () => {}) {
  const blob = await fetch(d.src, { mode: "cors", credentials: "omit" }).then(r => { if (!r.ok) throw new Error("video " + r.status); return r.blob(); });
  const [logo, rank] = await Promise.all([img("assets/brand/k-chrome.png?v=4"), img(`assets/ranks/rang_${d.tier[0]}.webp?v=1`).catch(() => null)]);
  await Promise.all(['800 italic 80px "Barlow Semi Condensed"', '700 40px "Barlow"'].map(f => document.fonts.load(f).catch(() => {})));

  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const dur = await input.computeDuration();
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const disp = "'Barlow Semi Condensed', 'Barlow', system-ui, sans-serif", body = "'Barlow', system-ui, sans-serif";
  const handle = "@" + d.handle, color = d.tier[2] || "#ffffff";

  const shadowText = (t, x, y, font, fill = "#fff", align = "left") => {
    g.font = font; g.textAlign = align; g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 14; g.fillStyle = fill; g.fillText(t, x, y); g.shadowBlur = 0;
  };
  const frame = (sample) => {
    const t = sample.timestamp;
    g.fillStyle = "#0a0b0d"; g.fillRect(0, 0, W, H);
    // fond : la vidéo elle-même agrandie et assombrie, puis la vidéo entière au centre (pas de bandes noires sèches)
    const sw = sample.displayWidth, sh = sample.displayHeight;
    if (sw / sh > W / H + .02) {
      const k = H / sh; g.globalAlpha = .28; sample.draw(g, (W - sw * k) / 2, 0, sw * k, H); g.globalAlpha = 1;
      const k2 = W / sw; sample.draw(g, 0, (H - sh * k2) / 2, W, sh * k2);
    } else sample.drawWithFit(g, { fit: "cover" });
    // filigrane : écusson + @pseudo, sous les onglets de TikTok
    g.drawImage(logo, 56, 196, 76, 76);
    shadowText(handle, 148, 236, `800 italic 46px ${disp}`);
    // carte de fin
    const e = t - (dur - END);
    if (e > 0) {
      const a = Math.min(1, e / .35), up = (1 - a) * 60;
      g.fillStyle = `rgba(10,11,13,${.86 * a})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = a;
      if (rank) { const fw = rank.height, n = Math.max(1, Math.round(rank.width / fw)), fi = Math.floor(e * 12) % n; g.drawImage(rank, fi * fw, 0, fw, rank.height, W / 2 - 170, 560 + up, 340, 340); }
      else g.drawImage(logo, W / 2 - 150, 580 + up, 300, 300);
      shadowText(d.tier[1].toUpperCase(), W / 2, 980 + up, `800 italic 112px ${disp}`, color, "center");
      shadowText(`${d.hypes} HYPE${d.hypes > 1 ? "S" : ""}`, W / 2, 1080 + up, `800 italic 52px ${disp}`, "#fff", "center");
      shadowText(handle, W / 2, 1170 + up, `700 44px ${body}`, "rgba(255,255,255,.8)", "center");
      // plaque jaune coupée en biais, comme le bouton Hype de l'appli
      const pw = 700, ph = 124, px = (W - pw) / 2, py = 1270 + up, cut = 34;
      g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(px + cut, py); g.lineTo(px + pw, py); g.lineTo(px + pw - cut, py + ph); g.lineTo(px, py + ph); g.closePath(); g.fill();
      g.font = `800 italic 60px ${disp}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#0a0b0d"; g.fillText("HYPE-LE SUR KLUTCHY", W / 2, py + ph / 2 + 2);
      shadowText(d.site, W / 2, 1460 + up, `700 40px ${body}`, "rgba(255,255,255,.75)", "center");
      g.globalAlpha = 1;
    }
    return cv;
  };

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const conversion = await Conversion.init({
    input, output,
    video: { codec: "avc", bitrate: 6_000_000, frameRate: 30, forceTranscode: true, process: frame, processedWidth: W, processedHeight: H },
    audio: { codec: "aac", bitrate: 160_000 },
  });
  if (!conversion.isValid) throw new Error("unsupported");
  conversion.onProgress = p => onProgress(p);
  await conversion.execute();
  return new File([target.buffer], `klutchy-${d.handle}.mp4`, { type: "video/mp4" });
}
