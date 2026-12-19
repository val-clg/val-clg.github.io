// Supabase adapter: turns database rows into the shapes app.js already uses, and back.
// The Supabase library is loaded by app.js as one file (faster on phones than many small modules).
const { createClient } = window.supabase;

export function createCloud(cfg) {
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

  return {
    sb,
    image: uploadImage,
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user?.id || null; },
    async signIn(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })).user.id; },
    async signUp(email, password) {
      const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } }));
      return { uid: d.session ? d.user.id : null, needsConfirm: !d.session };
    },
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

    // Everything the app needs, loaded in one go (fine for a young network; paginate later).
    async loadAll(uid) {
      const [profiles, games, clips, likes, hypes, comments, cmlikes, saves, follows, notifs, convos, members, messages, blocks, priv] = await Promise.all([
        all(sb.from("profiles").select("*")),
        all(sb.from("games").select("*").order("created_at", { ascending: false })),
        all(sb.from("clips").select("*").order("created_at", { ascending: false }).limit(500)),
        all(sb.from("likes").select("clip_id,uid")),
        all(sb.from("hypes").select("clip_id,uid,created_at")),
        all(sb.from("comments").select("*").order("created_at", { ascending: false })),
        all(sb.from("comment_likes").select("*")),
        all(sb.from("saves").select("clip_id").eq("uid", uid)),
        all(sb.from("follows").select("*")),
        all(sb.from("notifs").select("*").order("created_at", { ascending: false }).limit(300)),
        all(sb.from("convos").select("*")),
        all(sb.from("convo_members").select("*")),
        all(sb.from("messages").select("*").order("created_at", { ascending: true }).limit(3000)),
        sb.from("blocks").select("uid,blocked").then(r => r.data || []), // tolérant : la table peut manquer sur une vieille base
        sb.from("profile_private").select("*").eq("id", uid).maybeSingle().then(r => r.error ? { missing: true } : r.data),
      ]);
      const cmLikes = {}; cmlikes.forEach(l => (cmLikes[l.comment_id] ||= []).push(l.uid));
      const byClip = (rows, map) => { const o = {}; rows.forEach(r => (o[r.clip_id] ||= []).push(map(r))); return o; };
      const L = byClip(likes, r => r.uid), H = byClip(hypes, r => ({ u: r.uid, at: ms(r.created_at) })),
        CM = byClip(comments, r => ({ id: r.id, u: r.uid, t: r.t, hidden: !!r.hidden, at: ms(r.created_at), likes: cmLikes[r.id] || [] }));
      const mem = {}, read = {}; members.forEach(m => { (mem[m.convo_id] ||= []).push(m.uid); (read[m.convo_id] ||= {})[m.uid] = ms(m.read_at); });
      const msgs = {}; messages.forEach(m => (msgs[m.convo_id] ||= []).push({ id: m.id, u: m.uid, t: m.t, at: ms(m.created_at), clipId: m.clip_id || undefined, sys: m.sys }));
      return {
        users: profiles.map(p => ({ id: p.id, handle: p.handle, name: p.name, bio: p.bio, avatar: p.avatar_url, tags: p.tags || {}, verified: !!p.verified, mod: !!p.is_mod, banned: !!p.banned, created: ms(p.created_at), xp: p.xp || 0, cos: p.cosmetics || {} })),
        games: games.map(g => ({ id: g.id, name: g.name, genre: g.genre, cover: g.cover_url, custom: true, by: g.created_by })),
        clips: clips.map(c => ({ id: c.id, uid: c.uid, game: c.game, cat: c.cat, cap: c.cap, music: c.music || null, created: ms(c.created_at), src: c.video_url, path: c.video_path, poster: c.poster_url || "", hidden: !!c.hidden, views: c.views || 0, likes: L[c.id] || [], hypes: H[c.id] || [], cm: CM[c.id] || [] })),
        saved: saves.map(s => s.clip_id),
        blocks: blocks.filter(b => b.uid === uid).map(b => b.blocked), blockedBy: blocks.filter(b => b.blocked === uid).map(b => b.uid),
        priv,
        follows: follows.map(f => ({ from: f.from_id, to: f.to_id, at: ms(f.created_at) })),
        notifs: notifs.map(n => ({ id: n.id, to: n.to_id, from: n.from_id, type: n.type, clipId: n.clip_id, text: n.text, at: ms(n.created_at), read: n.read })),
        convos: convos.filter(c => (mem[c.id] || []).includes(uid)).map(c => ({ id: c.id, group: c.is_group, name: c.name, by: c.created_by, members: mem[c.id] || [], read: read[c.id] || {}, msgs: msgs[c.id] || [], last: ms(c.last_at) })),
      };
    },

    // Visiteur sans compte (mode invité) : seulement ce qui est public, en lecture seule
    // (règles de supabase/11-visiteurs.sql ; les profils n'exposent que leurs colonnes publiques).
    async loadPublic() {
      const [profiles, games, clips, likes, hypes, comments, follows] = await Promise.all([
        all(sb.from("profiles").select("id,handle,name,bio,avatar_url,verified,xp,cosmetics,created_at")),
        all(sb.from("games").select("*").order("created_at", { ascending: false })),
        all(sb.from("clips").select("*").order("created_at", { ascending: false }).limit(500)),
        all(sb.from("likes").select("clip_id,uid")),
        all(sb.from("hypes").select("clip_id,uid,created_at")),
        all(sb.from("comments").select("*").order("created_at", { ascending: false })),
        all(sb.from("follows").select("*")),
      ]);
      const byClip = (rows, map) => { const o = {}; rows.forEach(r => (o[r.clip_id] ||= []).push(map(r))); return o; };
      const L = byClip(likes, r => r.uid), H = byClip(hypes, r => ({ u: r.uid, at: ms(r.created_at) })),
        CM = byClip(comments, r => ({ id: r.id, u: r.uid, t: r.t, hidden: !!r.hidden, at: ms(r.created_at), likes: [] }));
      return {
        users: profiles.map(p => ({ id: p.id, handle: p.handle, name: p.name, bio: p.bio, avatar: p.avatar_url, tags: {}, verified: !!p.verified, created: ms(p.created_at), xp: p.xp || 0, cos: p.cosmetics || {} })),
        games: games.map(g => ({ id: g.id, name: g.name, genre: g.genre, cover: g.cover_url, custom: true, by: g.created_by })),
        clips: clips.map(c => ({ id: c.id, uid: c.uid, game: c.game, cat: c.cat, cap: c.cap, music: c.music || null, created: ms(c.created_at), src: c.video_url, path: c.video_path, poster: c.poster_url || "", hidden: !!c.hidden, views: c.views || 0, likes: L[c.id] || [], hypes: H[c.id] || [], cm: CM[c.id] || [] })),
        follows: follows.map(f => ({ from: f.from_id, to: f.to_id, at: ms(f.created_at) })),
      };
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
      ok(await sb.from("clips").insert({ id: meta.id, uid, game: meta.game, cat: meta.cat, cap: meta.cap, video_url, video_path, poster_url, ...(meta.music ? { music: meta.music } : {}) }));
      return { src: video_url, path: video_path, poster: poster_url };
    },
    view: id => sb.rpc("add_view", { clip: id }).then(() => {}, () => {}),

    // ---- Objectifs, inventaire, boosts (récompenses données par la base seulement) ----
    async quests() {
      const [list, prog, inv] = await Promise.all([all(sb.from("quests").select("*").order("sort")), sb.rpc("my_quests").then(ok), all(sb.from("inventory").select("item,qty"))]);
      const P = {}; prog.forEach(r => P[r.id] = r);
      return { list: list.map(q => ({ ...q, progress: P[q.id]?.progress || 0, claimed: !!P[q.id]?.claimed })), inv: Object.fromEntries(inv.map(i => [i.item, i.qty])) };
    },
    claimQuest: id => sb.rpc("claim_quest", { q: id }).then(ok),
    useBoost: (clip, tier) => sb.rpc("use_boost", { clip, tier }).then(ok),
    boosts: () => all(sb.from("boosts").select("clip_id,uid,tier,ends_at").gt("ends_at", new Date(Date.now() - 864e5).toISOString())),
    equip: (uid, cosmetics) => sb.from("profiles").update({ cosmetics }).eq("id", uid).select("cosmetics").single().then(ok),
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

    subscribe(onChange) {
      const ch = sb.channel("respawn");
      ["clips", "likes", "hypes", "comments", "follows", "notifs", "convos", "convo_members", "messages", "boosts"].forEach(table =>
        ch.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange(table)));
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
  };
}
