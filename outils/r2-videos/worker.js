/* Klutchy — relais des vidéos sur Cloudflare R2 (Worker).
   Les vidéos et les couvertures des clips sont rangées dans R2, où les visionnages sont gratuits.
   - GET / HEAD /<clé>        : lire un fichier (public), avec la lecture par morceaux (Range) dont les vidéos ont besoin
   - PUT /<clé>               : envoyer un fichier, seulement dans son propre dossier (session Klutchy vérifiée auprès de Supabase)
   - DELETE /<clé>            : supprimer un de ses fichiers (un modérateur peut supprimer celui d'un autre)
   - DELETE /_account         : supprimer tous ses fichiers (suppression du compte)
   - GET /c/<id du clip>      : page d'aperçu d'un clip partagé (couverture, @pseudo, rang) pour Discord, WhatsApp…,
                                qui renvoie aussitôt vers le clip dans l'appli
   - tâche quotidienne        : une lecture de la base pour que Supabase gratuit ne la mette pas en pause
   Clés acceptées : clips/, posters/ et images/ + <id utilisateur>/<nom>. */

const KEY_RE = /^(clips|posters|images)\/([0-9a-f-]{36})\/[A-Za-z0-9._-]{1,100}$/;
const IMMUABLE = "public, max-age=31536000, immutable"; // un fichier ne change jamais : chaque envoi a un nom neuf

export default {
  // tâche quotidienne (wrangler.toml › triggers) : garder le projet Supabase gratuit actif
  async scheduled(event, env, ctx) {
    ctx.waitUntil(fetch(`${env.SUPABASE_URL}/rest/v1/games?select=id&limit=1`, { headers: { apikey: env.SUPABASE_KEY } })
      .then(r => console.log("Supabase gardé actif :", r.status)));
  },
  async fetch(req, env) {
    const url = new URL(req.url), cors = corsHeaders(req, env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const key = decodeURIComponent(url.pathname.slice(1));
    try {
      const pv = /^c\/([0-9a-f-]{36})$/.exec(key);
      if (pv && (req.method === "GET" || req.method === "HEAD")) return await preview(env, pv[1], url);
      if (req.method === "GET" || req.method === "HEAD") return await serve(req, env, key, cors);
      const user = await who(req, env);
      if (key === "_account" && req.method === "DELETE") { await wipe(env, user.id); return json({ ok: true }, 200, cors); }
      const m = KEY_RE.exec(key); if (!m) return json({ message: "Chemin refusé" }, 400, cors);
      if (req.method === "PUT") {
        if (m[2] !== user.id) return json({ message: "Ce dossier n'est pas le tien" }, 403, cors);
        const len = Number(req.headers.get("content-length") || 0), max = Number(env.MAX_MB || 60) * 1024 * 1024;
        if (!len) return json({ message: "Taille du fichier inconnue" }, 411, cors);
        if (len > max) return json({ message: `Fichier trop lourd (${env.MAX_MB || 60} Mo au plus)` }, 413, cors);
        const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), genre = m[1] === "clips" ? "video" : "image";
        if (!TYPES[genre].includes(type)) return json({ message: genre === "video" ? "Cette vidéo n'est pas dans un format accepté" : "Cette image n'est pas dans un format accepté" }, 415, cors);
        if (genre === "image" && len > 8 * 1024 * 1024) return json({ message: "Image trop lourde (8 Mo au plus)" }, 413, cors);
        await ticket(req, env, len);
        await env.MEDIA.put(key, req.body, { httpMetadata: { contentType: type, cacheControl: IMMUABLE } });
        // le type annoncé ne prouve rien : on relit le début du fichier, et on l'efface si ce n'est ni une vidéo ni une image
        const debut = await env.MEDIA.get(key, { range: { offset: 0, length: 16 } });
        if (!debut || !signature(new Uint8Array(await debut.arrayBuffer()), genre)) { await env.MEDIA.delete(key); return json({ message: "Ce fichier n'est pas une " + (genre === "video" ? "vidéo" : "image") + " valide" }, 415, cors); }
        return json({ ok: true, key }, 200, cors);
      }
      if (req.method === "DELETE") {
        if (m[2] !== user.id && !(await isMod(req, env, user.id))) return json({ message: "Ce fichier n'est pas le tien" }, 403, cors);
        await env.MEDIA.delete(key);
        return json({ ok: true }, 200, cors);
      }
      return json({ message: "Méthode refusée" }, 405, cors);
    } catch (e) {
      return json({ message: e.message || "Erreur" }, e.status || 500, cors);
    }
  },
};

// lecture publique, par morceaux : un lecteur vidéo demande « les octets 0 à 1 Mo », puis la suite
async function serve(req, env, key, cors) {
  if (!KEY_RE.test(key)) return new Response("Introuvable", { status: 404, headers: cors });
  const obj = await env.MEDIA.get(key, { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response("Introuvable", { status: 404, headers: cors });
  const h = new Headers(cors);
  obj.writeHttpMetadata(h);
  h.set("x-content-type-options", "nosniff"); h.set("content-security-policy", "default-src 'none'; sandbox"); // un fichier ne peut jamais s'exécuter comme une page
  h.set("etag", obj.httpEtag); h.set("accept-ranges", "bytes"); h.set("cache-control", IMMUABLE);
  if (!("body" in obj)) return new Response(null, { status: 304, headers: h }); // le navigateur l'a déjà
  let status = 200;
  if (obj.range && req.headers.has("range")) {
    const r = obj.range, off = r.offset ?? (obj.size - r.suffix), len = r.length ?? (obj.size - off);
    h.set("content-range", `bytes ${off}-${off + len - 1}/${obj.size}`); h.set("content-length", String(len)); status = 206;
  } else h.set("content-length", String(obj.size));
  return new Response(req.method === "HEAD" ? null : obj.body, { status, headers: h });
}

// qui envoie ? Supabase dit à qui appartient la session (le jeton de connexion de l'appli)
async function who(req, env) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw httpErr(401, "Connexion requise");
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, { headers: { apikey: env.SUPABASE_KEY, authorization: "Bearer " + token } });
  if (!r.ok) throw httpErr(401, "Session expirée, reconnecte-toi");
  const u = await r.json();
  if (!u?.id) throw httpErr(401, "Session expirée, reconnecte-toi");
  return u;
}
// limites par joueur et par jour, comptées par la base (supabase/16-protection.sql) ; sans réponse claire de sa part, on refuse
const REFUS = { trop_vite: [429, "Tu envoies trop de fichiers d'un coup. Réessaie dans une minute."], limite_jour: [429, "Tu as atteint la limite d'envois du jour. Reviens demain."],
  limite_generale: [429, "Klutchy a reçu trop de fichiers aujourd'hui. Réessaie demain."], compte_suspendu: [403, "Ton compte est suspendu : tu ne peux plus publier"] };
async function ticket(req, env, octets) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/upload_ticket`, { method: "POST", body: JSON.stringify({ octets }),
    headers: { apikey: env.SUPABASE_KEY, authorization: req.headers.get("authorization"), "content-type": "application/json" } });
  if (r.ok) return;
  const t = await r.text(), k = Object.keys(REFUS).find(x => t.includes(x));
  throw k ? httpErr(...REFUS[k]) : httpErr(503, "L'envoi est indisponible pour le moment, réessaie");
}
// formats acceptés, et leurs premiers octets (pas de SVG : il peut contenir du script)
const TYPES = { video: ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "video/x-matroska"], image: ["image/jpeg", "image/png", "image/webp", "image/gif"] };
function signature(o, genre) {
  const txt = (a, b) => String.fromCharCode(...o.slice(a, b)), hex = [...o.slice(0, 4)].map(x => x.toString(16).padStart(2, "0")).join("");
  if (genre === "video") return ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(txt(4, 8)) || hex === "1a45dfa3"; // MP4, MOV ; WebM, MKV
  return hex.startsWith("ffd8ff") || hex === "89504e47" || txt(0, 4) === "GIF8" || (txt(0, 4) === "RIFF" && txt(8, 12) === "WEBP");
}
async function isMod(req, env, uid) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${uid}&select=is_mod`, { headers: { apikey: env.SUPABASE_KEY, authorization: req.headers.get("authorization") } });
  if (!r.ok) return false;
  return !!(await r.json())[0]?.is_mod;
}
async function wipe(env, uid) {
  for (const p of ["clips/", "posters/", "images/"]) {
    let cursor;
    do {
      const l = await env.MEDIA.list({ prefix: `${p}${uid}/`, cursor });
      if (l.objects.length) await env.MEDIA.delete(l.objects.map(o => o.key));
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
  }
}

function corsHeaders(req, env) {
  const origin = req.headers.get("origin") || "", ok = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).includes(origin);
  return {
    "access-control-allow-origin": ok ? origin : "*",
    "access-control-allow-methods": "GET, HEAD, PUT, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, range",
    "access-control-expose-headers": "content-range, content-length, accept-ranges, etag",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}
const httpErr = (status, message) => Object.assign(new Error(message), { status });
const json = (o, status, cors) => new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });

// aperçu d'un clip partagé : les robots de Discord, WhatsApp, iMessage… lisent les balises, les gens sont renvoyés vers l'appli
const RANKS = [["Légendaire", 50], ["Épique", 15], ["Rare", 3]];
const escH = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
async function preview(env, id, url) {
  const app = env.APP_URL || "https://val-clg.github.io/", dest = app + url.search + "#clip-" + id, h = { apikey: env.SUPABASE_KEY };
  let clip = null, user = null, hypes = 0;
  try {
    clip = (await (await fetch(`${env.SUPABASE_URL}/rest/v1/clips?id=eq.${id}&select=uid,cap,poster_url`, { headers: h })).json())[0] || null;
    if (clip) {
      const [u, r] = await Promise.all([
        fetch(`${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${clip.uid}&select=handle,name`, { headers: h }).then(r => r.json()),
        fetch(`${env.SUPABASE_URL}/rest/v1/hypes?clip_id=eq.${id}&select=w&limit=1000`, { headers: h }).then(r => r.json()),
      ]);
      user = u[0] || null; hypes = r.reduce((n, x) => n + (x.w || 1), 0); // une Super Hype compte pour 3
    }
  } catch (e) {}
  const rank = RANKS.find(([, n]) => hypes >= n)?.[0];
  const title = user ? `@${user.handle} sur Klutchy${rank ? ` · clip ${rank}` : ""}` : "Klutchy";
  const desc = clip?.cap || (rank ? `${hypes} Hypes. Regarde ce clip sur Klutchy, le réseau des clips de jeux vidéo.` : "Regarde ce clip sur Klutchy, le réseau des clips de jeux vidéo.");
  const image = clip?.poster_url || app + "assets/brand/apercu.jpg?v=2";
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${escH(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0a0b0d">
<meta property="og:type" content="website"><meta property="og:site_name" content="Klutchy"><meta property="og:locale" content="fr_FR">
<meta property="og:url" content="${escH(url.origin + url.pathname)}"><meta property="og:title" content="${escH(title)}">
<meta property="og:description" content="${escH(desc)}"><meta property="og:image" content="${escH(image)}">
<meta name="twitter:card" content="summary_large_image"><meta name="description" content="${escH(desc)}">
<meta http-equiv="refresh" content="0;url=${escH(dest)}"><link rel="canonical" href="${escH(dest)}"></head>
<body style="background:#0a0b0d;color:#fff;font-family:system-ui;text-align:center;padding:40px">
<p><a href="${escH(dest)}" style="color:#ffd23f">Ouvrir le clip sur Klutchy</a></p>
<script>location.replace(${JSON.stringify(dest).replace(/</g, "\\u003c")})</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
