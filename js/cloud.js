// Supabase adapter: turns database rows into the shapes app.js already uses, and back.
// The Supabase library is loaded by app.js as one file (faster on phones than many small modules).
const { createClient } = window.supabase;

export function createCloud(cfg) {
  // retour d'un lien « mot de passe oublié » : la bibliothèque efface l'adresse en ouvrant la session, on la lit avant
  const hash = location.hash, recovery = /type=recovery/.test(hash), linkError = /error_code=otp_expired|error=access_denied/.test(hash);
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const ms = s => new Date(s).getTime();
  const now = () => new Date().toISOString();

  /* vidéos et couvertures des clips : sur Cloudflare R2 quand cfg.mediaUrl est rempli (visionnages gratuits, voir outils/r2-videos),
     sinon dans le stockage Supabase comme avant. Un chemin « r2:… » dit où le fichier se trouve, pour pouvoir le supprimer. */
  const MEDIA = (cfg.mediaUrl || "").replace(/\/$/, "");
  const token = async () => (await sb.auth.getSession()).data.session?.access_token;
  function send(method, url, body, headers, onProgress = () => {}) {
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open(method, url);
      for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
      x.upload.onprogress = e => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = () => x.status < 300 ? res() : rej(new Error((() => { try { return JSON.parse(x.responseText).message; } catch (e) { return "upload " + x.status; } })()));
      x.onerror = () => rej(new Error("Failed to fetch"));
      x.send(body);
    });
  }
  async function mediaPut(key, body, type, onProgress) {
    await send("PUT", `${MEDIA}/${key}`, body, { Authorization: "Bearer " + await token(), "Content-Type": type }, onProgress);
    return `${MEDIA}/${key}`;
  }
  async function removeClipFile(path) {
    if (!path) return;
    if (path.startsWith("r2:")) { if (MEDIA) await fetch(`${MEDIA}/${path.slice(3)}`, { method: "DELETE", headers: { Authorization: "Bearer " + await token() } }).catch(() => {}); return; }
    await sb.storage.from("clips").remove([path]).catch(() => {});
  }

  async function uploadImage(uid, dataUrl, name) {
    if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl || "";
    const blob = await (await fetch(dataUrl)).blob(), path = `${uid}/${name}-${Date.now()}.jpg`;
    if (MEDIA) return mediaPut(`images/${path}`, blob, "image/jpeg"); // photos de profil, icônes de QG, couvertures de jeu : sur R2 (bande passante gratuite)
    ok(await sb.storage.from("images").upload(path, blob, { contentType: "image/jpeg" })); // chemin toujours nouveau : pas d'« upsert », qui exige des droits de lecture et de mise à jour que le stockage ne donne pas
    return sb.storage.from("images").getPublicUrl(path).data.publicUrl;
  }
  const all = (q) => q.then(ok);
  /* Supabase ne renvoie jamais plus de 1 000 lignes à la fois, sans le dire : on lit page par page.
     make() doit refaire la requête à chaque page, avec un ordre stable. */
  async function pages(make, max = 20000) {
    const out = [];
    for (let i = 0; i < max; i += 1000) { const r = ok(await make().range(i, i + 999)); out.push(...r); if (r.length < 1000) break; }
    return out;
  }

  /* ---- lignes de la base → objets de l'appli ----
     Tout ce qui finit dans une adresse, un identifiant ou une classe est vérifié ici (safeUrl, safeId, safeCos dans app.js) :
     n'importe quel compte peut écrire ces champs en passant par l'API, sans l'appli. */
  const toUser = p => ({ id: p.id, handle: p.handle, name: p.name, bio: p.bio, avatar: safeUrl(p.avatar_url), tags: p.tags || {}, verified: !!p.verified, mod: !!p.is_mod, banned: !!p.banned, created: ms(p.created_at), xp: p.xp || 0, cos: safeCos(p.cosmetics), ...("tags" in p ? {} : { pub: true }) }); // pub : profil lu sans compte, incomplet
  const toGame = g => ({ id: safeId(g.id), name: g.name, genre: g.genre, cover: safeUrl(g.cover_url), custom: true, by: g.created_by });
  const toMsg = m => ({ id: m.id, u: m.uid, t: m.t, at: ms(m.created_at), clipId: m.clip_id || undefined, sys: m.sys });
  const toNotif = n => ({ id: n.id, to: n.to_id, from: n.from_id, type: n.type, clipId: n.clip_id, text: n.text, at: ms(n.created_at), read: n.read });
  // likesBase : les j'aime des autres (un nombre), likes : seulement le mien ; nc : nombre de commentaires, chargés à l'ouverture
  const toClip = (c, resume, uid) => { const mine = !!c.mien?.length && uid, hypes = deplier(resume, c.mahype); return ({ id: c.id, uid: c.uid, game: safeId(c.game), cat: safeId(c.cat), cap: c.cap, music: c.music || null, created: ms(c.created_at), src: safeUrl(c.video_url), path: c.video_path, poster: safeUrl(c.poster_url), hidden: !!c.hidden, views: c.views || 0,
    likesBase: Math.max(0, (c.likes?.[0]?.count || 0) - (mine ? 1 : 0)), likes: mine ? [mine] : [], hypes, reperes: false, nc: c.comments?.[0]?.count || 0 }); };
  const PUBLIC = "id,handle,name,bio,avatar_url,verified,xp,cosmetics,created_at", MEMBRE = PUBLIC + ",tags,is_mod,banned";
  const colonnes = compte => compte ? MEMBRE : PUBLIC;
  /* Un clip arrive avec son auteur, ses j'aime et ses commentaires en nombres, et ce que j'y ai mis moi (mien, mahype).
     Ne jamais redemander tous les profils, tous les abonnements ou toutes les Hypes : à 1 000 joueurs, chaque ouverture pesait 1,4 Mo. */
  const clipsQ = uid => {
    const r = sb.from("clips").select(`*,likes(count),comments(count),auteur:profiles!clips_uid_fkey(${colonnes(uid)})${uid ? ",mien:likes(uid),mahype:hypes(uid,w,created_at)" : ""}`);
    return uid ? r.eq("mien.uid", uid).eq("mahype.uid", uid) : r;
  };
  const resumes = async ids => {
    const { data, error } = await sb.rpc("hypes_resume", ids ? { ids } : {}); if (!error) return new Map(data.map(r => [r.c, r]));
    console.warn(error); // la fonction ne répond pas : l'appli s'ouvre quand même, avec les 1 000 dernières Hypes
    const q = sb.from("hypes").select("clip_id,w,created_at").order("created_at", { ascending: false }).limit(1000), l = (await (ids ? q.in("clip_id", ids.slice(0, 100)) : q)).data || [], m = new Map();
    l.forEach(h => { const e = m.get(h.clip_id) || { n: 0, j1: 0, j3: 0, j7: 0 }, j = (Date.now() - ms(h.created_at)) / 864e5; e.n += h.w; if (j < 7) e[j < 1 ? "j1" : j < 3 ? "j3" : "j7"] += h.w; m.set(h.clip_id, e); });
    return m;
  };
  // une Super Hype (w = 3) compte pour trois : la sienne (s: 1), plus deux entrées sans joueur
  const nommee = h => { const at = ms(h.created_at); return h.w === 3 ? [{ u: h.uid, at, s: 1 }, { u: null, at }, { u: null, at }] : [{ u: h.uid, at }]; };
  /* L'appli compte les Hypes avec c.hypes.length : on refait une liste de la bonne longueur à partir du résumé (hypes_resume).
     Seules celles qu'on connaît portent un joueur ; les autres sont anonymes (x: 1), placées au milieu de leur période. */
  function deplier(r, connues = []) {
    const l = (connues || []).flatMap(nommee), t = Date.now(), entre = (a, b) => l.filter(h => { const j = (t - h.at) / 864e5; return j >= a && j < b; }).length;
    const tas = r ? [[r.j1 - entre(-9, 1), .4], [r.j3 - entre(1, 3), 2], [r.j7 - entre(3, 7), 5], [Infinity, 30]] : [];
    let reste = (r?.n || 0) - l.length;
    for (const [n, jours] of tas) for (let i = 0; i < n && reste > 0; i++, reste--) l.push({ u: null, at: t - jours * 864e5, x: 1 });
    return l;
  }
  const auteurs = rows => rows.map(c => c.auteur).filter(Boolean);
  const uniques = l => [...new Map(l.filter(Boolean).map(p => [p.id, p])).values()].map(toUser);
  const paquets = (ids, n = 100) => Array.from({ length: Math.ceil(ids.length / n) }, (_, i) => ids.slice(i * n, i * n + n)); // une adresse trop longue est refusée
  // des clips précis, avec leurs auteurs : { clips, users }
  async function lire(rows, uid) { const R = rows.length ? await resumes(rows.map(c => c.id)) : new Map(); return { clips: rows.map(c => toClip(c, R.get(c.id), uid)), users: uniques(auteurs(rows)) }; }
  let questList = null, questAt = 0; // la liste des objectifs ne change presque jamais : gardée une demi-heure

  return {
    sb, recovery, linkError,
    image: uploadImage,
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user?.id || null; },
    async signIn(email, password, captchaToken) { return ok(await sb.auth.signInWithPassword({ email, password, options: { captchaToken } })).user.id; },
    async signUp(email, password, captchaToken) {
      const d = ok(await sb.auth.signUp({ email, password, options: { captchaToken, emailRedirectTo: location.href.split("#")[0] } }));
      return { uid: d.session ? d.user.id : null, needsConfirm: !d.session };
    },
    async forgot(email, captchaToken) { ok(await sb.auth.resetPasswordForEmail(email, { captchaToken, redirectTo: location.href.split("#")[0] })); },
    async newPassword(password) { ok(await sb.auth.updateUser({ password })); },
    // Apple ou Google : on part sur leur page puis on revient ici, déjà connecté
    async oauth(provider) { ok(await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.href.split("#")[0] } })); },
    // Classement calculé par la base (supabase/12-classement.sql)
    async ranking(depuis, jeux) { return ok(await sb.rpc("classement", { depuis, jeux, n: 30 })); },
    // déconnexion de cet appareil seulement (les autres appareils du même compte restent connectés)
    async signOut() { await sb.auth.signOut({ scope: "local" }); },
    // plusieurs comptes : on garde la session de chacun et on passe de l'une à l'autre
    async fullSession() { const { data } = await sb.auth.getSession(); return data.session || null; },
    async useSession(a) { return ok(await sb.auth.setSession({ access_token: a.at, refresh_token: a.rt })).user.id; },
    onTokens(cb) { sb.auth.onAuthStateChange((ev, s) => cb(ev, s)); },
    async createProfile(uid, p) {
      const avatar_url = await uploadImage(uid, p.avatar, "avatar");
      ok(await sb.from("profiles").insert({ id: uid, handle: p.handle, name: p.name, avatar_url, tags: p.tags || {} }));
      return avatar_url;
    },
    async updateProfile(uid, p) {
      const avatar_url = await uploadImage(uid, p.avatar, "avatar");
      ok(await sb.from("profiles").update({ handle: p.handle, name: p.name, bio: p.bio, avatar_url, tags: p.tags }).eq("id", uid));
      return avatar_url;
    },
    // supprimer son compte : d'abord ses fichiers (vidéos, photos), puis tout le reste côté serveur
    async deleteAccount(uid) {
      for (const bucket of ["clips", "images"]) {
        try {
          const { data } = await sb.storage.from(bucket).list(uid, { limit: 1000 });
          const paths = (data || []).filter(f => f.name).map(f => `${uid}/${f.name}`);
          if (paths.length) await sb.storage.from(bucket).remove(paths);
        } catch (e) { console.warn(e); }
      }
      if (MEDIA) await fetch(`${MEDIA}/_account`, { method: "DELETE", headers: { Authorization: "Bearer " + await token() } }).catch(e => console.warn(e));
      ok(await sb.rpc("delete_my_account")); await sb.auth.signOut({ scope: "local" });
    },

    /* ---- modération ---- */
    report: (kind, target, reason, note) => sb.from("reports").insert({ kind, target, reason, note: note || "" }).then(ok),
    block: (blocked, on) => on ? sb.from("blocks").insert({ blocked }).then(ok) : sb.from("blocks").delete().eq("blocked", blocked).then(ok),
    contact: m => sb.from("contact_messages").insert({ email: m.email || "", subject: m.subject || "autre", t: m.t }).then(ok),
    savePrivate: (uid, p) => sb.from("profile_private").upsert({ id: uid, ...p }).then(ok),
    deleteComment: id => sb.from("comments").delete().eq("id", id).then(ok),
    modQueue: () => sb.rpc("mod_queue").then(ok),
    async modAct(kind, target, action) {
      const path = ok(await sb.rpc("mod_act", { p_kind: kind, p_target: target, p_action: action }));
      await removeClipFile(path);
    },
    pushRegister: sub => { const j = sub.toJSON(); return sb.rpc("push_register", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }).then(ok); },
    pushUnregister: endpoint => sb.rpc("push_unregister", { p_endpoint: endpoint }).then(ok),
    modUnban: uid => sb.rpc("mod_unban", { p_uid: uid }).then(ok),
    banned: () => sb.from("profiles").select("id,handle,name").eq("banned", true).then(ok),
    contacts: () => sb.from("contact_messages").select("*").eq("done", false).order("created_at").then(ok),
    contactDone: id => sb.from("contact_messages").update({ done: true }).eq("id", id).then(ok),

    toMsg, toNotif,
    /* Tout ce qu'il faut pour démarrer, et rien de plus : les clips avec leurs auteurs, ses abonnements, ses conversations et ses
       notifications avec les joueurs concernés. Les autres joueurs arrivent quand on les affiche (needUser, joueursServeur dans app.js).
       Les messages les plus récents d'abord (au-delà de 1 000, ce sont les vieux qui manquent). */
    async loadAll(uid) {
      const [moi, games, clips, R, saves, follows, notifs, convos, members, messages, blocks, priv] = await Promise.all([
        sb.from("profiles").select(MEMBRE).eq("id", uid).maybeSingle().then(ok),
        all(sb.from("games").select("*").order("created_at", { ascending: false })),
        all(clipsQ(uid).order("created_at", { ascending: false }).limit(500)), resumes(),
        pages(() => sb.from("saves").select("clip_id").eq("uid", uid).order("clip_id")),
        pages(() => sb.from("follows").select("to_id,created_at").eq("from_id", uid).order("to_id")),
        all(sb.from("notifs").select(`*,de:profiles!notifs_from_id_fkey(${MEMBRE})`).order("created_at", { ascending: false }).limit(300)),
        all(sb.from("convos").select("*")),
        all(sb.from("convo_members").select(`*,joueur:profiles!convo_members_uid_fkey(${MEMBRE})`)),
        all(sb.from("messages").select("*").order("created_at", { ascending: false }).limit(1000)).then(r => r.reverse()),
        sb.from("blocks").select("uid,blocked").then(r => r.data || []), // tolérant : la table peut manquer sur une vieille base
        sb.from("profile_private").select("*").eq("id", uid).maybeSingle().then(r => r.error ? { missing: true } : r.data),
      ]);
      const mem = {}, read = {}; members.forEach(m => { (mem[m.convo_id] ||= []).push(m.uid); (read[m.convo_id] ||= {})[m.uid] = ms(m.read_at); });
      const msgs = {}; messages.forEach(m => (msgs[m.convo_id] ||= []).push(toMsg(m)));
      return {
        users: uniques([...auteurs(clips), ...members.map(m => m.joueur), ...notifs.map(n => n.de), moi]), games: games.map(toGame),
        clips: clips.map(c => toClip(c, R.get(c.id), uid)), tronque: clips.length >= 500,
        saved: saves.map(s => s.clip_id),
        blocks: blocks.filter(b => b.uid === uid).map(b => b.blocked), blockedBy: blocks.filter(b => b.blocked === uid).map(b => b.uid),
        priv,
        follows: follows.map(f => ({ from: uid, to: f.to_id, at: ms(f.created_at) })),
        notifs: notifs.map(toNotif),
        convos: convos.filter(c => (mem[c.id] || []).includes(uid)).map(c => ({ id: c.id, group: c.is_group, name: c.name, by: c.created_by, members: mem[c.id] || [], read: read[c.id] || {}, msgs: msgs[c.id] || [], last: ms(c.last_at) })),
      };
    },

    // Visiteur sans compte (mode invité) : seulement ce qui est public, en lecture seule
    // (règles de supabase/11-visiteurs.sql ; les profils n'exposent que leurs colonnes publiques).
    async loadPublic() {
      const [games, clips, R] = await Promise.all([all(sb.from("games").select("*").order("created_at", { ascending: false })), all(clipsQ().order("created_at", { ascending: false }).limit(500)), resumes()]);
      return { users: uniques(auteurs(clips)), games: games.map(toGame), clips: clips.map(c => toClip(c, R.get(c.id))), tronque: clips.length >= 500, follows: [] };
    },

    /* ---- à la demande ---- */
    // les commentaires d'un clip, au moment où on les ouvre (les visiteurs ne voient pas qui a aimé un commentaire)
    async comments(clip_id, guest) {
      const rows = ok(await sb.from("comments").select(guest ? "*" : "*,comment_likes(uid)").eq("clip_id", clip_id).order("created_at", { ascending: false }).limit(500));
      return rows.map(r => ({ id: r.id, u: r.uid, t: r.t, hidden: !!r.hidden, at: ms(r.created_at), likes: (r.comment_likes || []).map(l => l.uid) }));
    },
    async clip(id, uid) {
      const [c, R] = await Promise.all([clipsQ(uid).eq("id", id).maybeSingle().then(ok), resumes([id])]);
      return c && toClip(c, R.get(id), uid);
    },
    // des clips qui ne sont pas parmi les 500 chargés : une liste (gardés, hypés, classement) ou tous ceux d'un joueur
    async clips(ids, uid) { const l = await Promise.all(paquets(ids).map(x => all(clipsQ(uid).in("id", x)))); return lire(l.flat(), uid); },
    async clipsDe(joueur, uid) { return lire(await all(clipsQ(uid).eq("uid", joueur).order("created_at", { ascending: false }).limit(300)), uid); },
    // les 3 premiers à avoir hypé un clip et ses Super Hypes, pour la fiche de rang
    async reperes(id) {
      const q = () => sb.from("hypes").select("uid,w,created_at").eq("clip_id", id).order("created_at").order("uid").limit(3), [p, s] = await Promise.all([all(q()), all(q().eq("w", 3))]);
      return [...new Map([...p, ...s].map(h => [h.uid, h])).values()].map(nommee);
    },
    hypesJoueur: j => sb.rpc("hypes_joueur", { j }).then(ok),
    async joueurs(ids, guest) { const l = await Promise.all(paquets(ids).map(x => all(sb.from("profiles").select(colonnes(!guest)).in("id", x)))); return l.flat().map(toUser); },
    compte: ids => sb.rpc("joueurs_compte", { ids }).then(ok),
    chercher: (q, n = 30) => sb.rpc("chercher_joueurs", { q, n }).then(ok),
    async pseudoLibre(h, uid) { const p = ok(await sb.from("profiles").select("id").eq("handle", h).maybeSingle()); return !p || p.id === uid; },
    async game(id) { const g = ok(await sb.from("games").select("*").eq("id", id).maybeSingle()); return g && toGame(g); },
    // rattrapage : seulement ce qui est arrivé depuis la dernière ligne connue de chaque table
    async since(uid, t) {
      const iso = x => new Date(x || 0).toISOString(), get = (table, x) => all(sb.from(table).select("*").gt("created_at", iso(x)).order("created_at", { ascending: false }).limit(200)).then(r => r.reverse());
      const [clips, notifs, messages] = await Promise.all([get("clips", t.clips), get("notifs", t.notifs), get("messages", t.messages)]);
      return { clips, notifs, messages };
    },

    like: (clip_id, uid, on) => on ? sb.from("likes").insert({ clip_id, uid }).then(ok) : sb.from("likes").delete().match({ clip_id, uid }).then(ok),
    hype: (clip_id, uid, on) => on ? sb.from("hypes").insert({ clip_id, uid }).then(ok) : sb.from("hypes").delete().match({ clip_id, uid }).then(ok),
    save: (clip_id, uid, on) => on ? sb.from("saves").insert({ clip_id, uid }).then(ok) : sb.from("saves").delete().match({ clip_id, uid }).then(ok),
    follow: (from_id, to_id, on) => on ? sb.from("follows").insert({ from_id, to_id }).then(ok) : sb.from("follows").delete().match({ from_id, to_id }).then(ok),
    comment: (clip_id, uid, m) => sb.from("comments").insert({ id: m.id, clip_id, uid, t: m.t }).then(ok),
    cmLike: (comment_id, uid, on) => on ? sb.from("comment_likes").insert({ comment_id, uid }).then(ok) : sb.from("comment_likes").delete().match({ comment_id, uid }).then(ok),
    markNotifsRead: uid => sb.from("notifs").update({ read: true }).eq("to_id", uid).eq("read", false).then(ok),
    async addGame(uid, g) {
      const cover_url = await uploadImage(uid, g.cover, "cover");
      ok(await sb.from("games").insert({ id: g.id, name: g.name, genre: g.genre, cover_url, created_by: uid }));
      return cover_url;
    },
    // sent with XHR so the app can show real upload progress
    async uploadClip(uid, meta, file, poster, onProgress = () => {}) {
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4", type = file.type || "video/mp4";
      let video_url, video_path, posterP;
      if (MEDIA) {
        const key = `clips/${uid}/${meta.id}.${ext}`;
        posterP = poster?.startsWith("data:") ? fetch(poster).then(r => r.blob()).then(b => mediaPut(`posters/${uid}/${meta.id}.jpg`, b, "image/jpeg")).catch(() => "") : Promise.resolve(poster || "");
        video_url = await mediaPut(key, file, type, onProgress); video_path = "r2:" + key;
      } else {
        const path = `${uid}/${meta.id}.${ext}`;
        posterP = uploadImage(uid, poster, `poster-${meta.id}`).catch(() => "");
        await send("POST", `${cfg.supabaseUrl}/storage/v1/object/clips/${path}`, file, { Authorization: "Bearer " + await token(), apikey: cfg.supabaseAnonKey, "Content-Type": type, "cache-control": "max-age=31536000" }, onProgress);
        video_url = sb.storage.from("clips").getPublicUrl(path).data.publicUrl; video_path = path;
      }
      const poster_url = await posterP;
      ok(await sb.from("clips").insert({ id: meta.id, uid, game: meta.game, cat: meta.cat, cap: meta.cap, video_url, video_path, poster_url, ...(meta.music ? { music: meta.music } : {}), ...(meta.plan > Date.now() ? { created_at: new Date(meta.plan).toISOString() } : {}) }));
      return { src: video_url, path: video_path, poster: poster_url };
    },
    view: id => sb.rpc("add_view", { clip: id }).then(() => {}, () => {}),

    // ---- Objectifs, inventaire, boosts (récompenses données par la base seulement) ----
    async quests() {
      const [list, prog, inv] = await Promise.all([questList && Date.now() - questAt < 18e5 ? questList : all(sb.from("quests").select("*").order("sort")), sb.rpc("my_quests").then(ok), all(sb.from("inventory").select("item,qty"))]);
      if (list !== questList) { questList = list; questAt = Date.now(); }
      const P = {}; prog.forEach(r => P[r.id] = r);
      return { list: list.map(q => ({ ...q, progress: P[q.id]?.progress || 0, claimed: !!P[q.id]?.claimed })), inv: Object.fromEntries(inv.map(i => [i.item, i.qty])) };
    },
    pass: () => sb.rpc("pass_etat").then(ok),
    passPrendre: () => sb.rpc("pass_prendre").then(ok),
    // Défi du jour (js/defi.js, supabase/19-defi-du-jour.sql)
    defiEtat: () => sb.rpc("defi_etat").then(ok),
    defiClips: () => all(sb.from("defi_clips").select("clip_id,jour,place,defis(titre)").order("jour", { ascending: false }).order("clip_id").limit(1000)),
    defiParticiper: (clip, j) => sb.rpc("defi_participer", { clip, j }).then(ok),
    defiPaire: () => sb.rpc("defi_paire").then(ok),
    defiVote: gagnant => sb.rpc("defi_vote", { gagnant }).then(ok),
    claimQuest: id => sb.rpc("claim_quest", { q: id }).then(ok),
    superHype: clip => sb.rpc("super_hype", { clip }).then(ok),
    useBoost: (clip, tier) => sb.rpc("use_boost", { clip, tier }).then(ok),
    boosts: () => all(sb.from("boosts").select("clip_id,uid,tier,ends_at").gt("ends_at", new Date(Date.now() - 864e5).toISOString())),
    equip: (uid, cosmetics) => sb.from("profiles").update({ cosmetics }).eq("id", uid).select("cosmetics").single().then(ok),
    clipStats: clip => sb.rpc("clip_stats", { clip }).then(ok),
    // changer la date d'un clip programmé (la base refuse si le clip est déjà sorti)
    moveClip: (id, t) => sb.from("clips").update({ created_at: new Date(t).toISOString() }).eq("id", id).select("created_at").single().then(ok).then(r => ms(r.created_at)),
    async deleteClip(c) {
      ok(await sb.from("clips").delete().eq("id", c.id));
      await removeClipFile(c.path);
    },
    async createConvo(uid, c) {
      ok(await sb.from("convos").insert({ id: c.id, is_group: c.group, name: c.name || "", created_by: uid }));
      ok(await sb.from("convo_members").insert(c.members.map(m => ({ convo_id: c.id, uid: m }))));
    },
    addMembers: (convo_id, uids) => sb.from("convo_members").insert(uids.map(uid => ({ convo_id, uid }))).then(ok),
    sendMsg: (convo_id, uid, m) => sb.from("messages").insert({ id: m.id, convo_id, uid, t: m.t || "", clip_id: m.clipId || null, sys: !!m.sys }).then(ok),
    markRead: (convo_id, uid) => sb.from("convo_members").update({ read_at: now() }).match({ convo_id, uid }).then(ok),
    rename: (id, name) => sb.from("convos").update({ name }).eq("id", id).then(ok),
    leave: (convo_id, uid) => sb.from("convo_members").delete().match({ convo_id, uid }).then(ok),

    /* Le direct, réduit à ce qui te concerne : tes notifications, tes messages, et l'arrivée d'un nouveau clip.
       Avant, chaque j'aime, chaque vue et chaque commentaire de n'importe qui faisait recharger toute la base à toutes les
       applis ouvertes (c'est ce qui a épuisé la bande passante de l'ancien projet). Ne pas y ajouter likes, hypes ou les
       modifications de clips : une vue suffirait à prévenir tout le monde. */
    subscribe(uid, onEvent, onBack) {
      const ch = sb.channel("moi:" + uid), on = (event, table, filter) => ch.on("postgres_changes", { event, schema: "public", table, ...(filter ? { filter } : {}) }, p => onEvent(table, p));
      on("INSERT", "clips"); on("INSERT", "notifs", `to_id=eq.${uid}`); on("INSERT", "messages"); on("*", "convo_members"); on("UPDATE", "convos");
      let seen = false; ch.subscribe(st => { if (st === "SUBSCRIBED") { if (seen) onBack(); seen = true; } });
      return () => sb.removeChannel(ch);
    },
    watchComments(clip_id, onNew) {
      const ch = sb.channel("cm:" + clip_id).on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: `clip_id=eq.${clip_id}` }, p => onNew({ id: p.new.id, u: p.new.uid, t: p.new.t, hidden: !!p.new.hidden, at: ms(p.new.created_at), likes: [] }));
      ch.subscribe(); return () => sb.removeChannel(ch);
    },
  };
}
