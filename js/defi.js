/* Défi du jour (version 109, règles en base : supabase/19-defi-du-jour.sql). Un thème par jour, le même pour tous les jeux.
   Un défi va de 19 h à 19 h (heure de Paris) : le podium sort et le thème suivant commence au même moment.
   · la page : premier onglet du Classement (page, appelée par renderRanking) ;
   · la carte : en tête de Pour toi, une fois par défi (carte, appelée par renderFeed) ;
   · l'étiquette : sous la vidéo d'un clip inscrit, jamais dessus (puce, appelée par clipHTML) ;
   · la case dans Publier (champ, choisi, inscrire) ; · le vote entre deux clips (vote) ; · la notification du podium (notif).
   Les résultats en cours ne sont jamais envoyés par la base : rien à afficher avant 19 h. Sans réponse de la base, tout reste caché. */
const Defi = (() => {
  let E = null, at = 0, encours = null, coche = false; // E : l'état donné par la base
  const DE = new Map(); // clip → { jour, titre, place }
  const H = 36e5, reste = () => E ? E.fin - Date.now() : 0;
  const pret = () => !!E && reste() > 0;
  const moi = () => E?.moi && S.clips.some(c => c.id === E.moi) ? E.moi : null; // clip supprimé : la place est libre
  const nieme = n => n === 1 ? "1er" : n + "e", pl = (n, m) => `${fmt(n)} ${m}${n > 1 ? "s" : ""}`;
  const peutVoter = () => E.votables >= 2, enRoute = () => UPJOBS.some(j => j.defi && j.state === "run"); // un clip inscrit est en train de partir

  /* ---- chargement : à l'ouverture, avec le reste, puis quand quelque chose a changé ---- */
  function charge(vite) {
    if (!cloud?.defiEtat) return Promise.resolve();
    if (vite && Date.now() - at < 60e3) return Promise.resolve();
    encours ||= Promise.all([cloud.defiEtat(), cloud.defiClips().catch(() => [])]).then(([e, l]) => {
      at = Date.now(); if (!e?.jour) return;
      E = { ...e, fin: Date.parse(e.fin), passes: (e.passes || []).filter(p => p.podium?.length) };
      DE.clear(); l.forEach(r => DE.set(r.clip_id, { jour: r.jour, titre: r.defis?.titre || "", place: r.place }));
      redessine(); // arrivé après l'affichage du Classement
    }).catch(e => console.warn("défi", e)).finally(() => { encours = null; });
    return encours;
  }
  const redessine = () => { if (S.view === "classement" && (S.rkPer || "defi") === "defi") renderRanking(); window.Desktop?.cote?.(); };
  // un clip du défi que l'appli n'a pas encore chargé
  async function avoir(id) {
    let c = clipById(id); if (c) return c;
    c = await cloud.clip(id, S.session).catch(() => null); if (!c?.id || c.hidden) return null;
    await needUser(c.uid); if (!clipById(c.id)) S.clips.push(c); return clipById(c.id);
  }
  const cherche = new Set(); // une seule demande par clip manquant : un clip effacé ne doit pas être redemandé à chaque affichage
  function complete(ids) {
    const l = ids.filter(id => !clipById(id) && !cherche.has(id)); if (!l.length) return;
    l.forEach(id => cherche.add(id)); Promise.all(l.map(avoir)).then(r => { if (r.some(Boolean)) redessine(); });
  }

  /* ---- morceaux communs à la page et à la carte ---- */
  const temps = () => { const r = reste(); return r <= 0 ? "Le podium arrive" : r < 6e4 ? "Encore moins d'une minute" : r < H ? `Encore ${Math.floor(r / 6e4)} min` : `Encore ${Math.floor(r / H)} h`; };
  const boutons = () => {
    const v = peutVoter(), m = moi(), jaune = m ? "" : `<button class="btn primary" data-defi="participer">Participer</button>`;
    return `<div class="df-b">${jaune}${v ? `<button class="btn ${m ? "primary" : "sec"}" data-defi="voter">Voter</button>` : ""}</div>`;
  };
  const etat = () => {
    const bouts = [`<b data-df-t>${temps()}</b>`]; if (E.clips) bouts.push(pl(E.clips, "clip"));
    return `<p class="df-e">${bouts.join(" · ")}</p>`;
  };
  const podium = (p, petit) => {
    const l = p.podium.map(x => ({ ...x, c: clipById(x.clip) })).filter(x => x.c && !isBlocked(x.uid)); complete(p.podium.map(x => x.clip));
    if (!l.length) return "";
    const bloc = x => { const u = userById(x.uid);
      return `<button class="pod-c n${x.place}" data-defi-clip="${esc(x.clip)}" data-j="${esc(p.jour)}" aria-label="${nieme(x.place)} : @${esc(u.handle)}"><span class="pod-m">${thumbMedia(x.c)}</span><span class="pod-t"><b class="pod-n">${x.place}</b>${petit ? "" : `<span class="pod-cap">@${esc(u.handle)}</span><small>${x.gagnes} sur ${pl(x.duels, "duel")}</small>`}</span></button>`; };
    const place = n => { const x = l.find(y => y.place === n); return x ? bloc(x) : `<div class="pod-c empty n${n}"></div>`; };
    return `<div class="podium df-pod">${petit ? place(1) + place(2) + place(3) : place(2) + place(1) + place(3)}</div>`;
  };
  const hier = () => { const p = E.passes[0]; return p && (Date.parse(E.jour) - Date.parse(p.jour)) <= 864e5 ? p : null; };

  /* ---- la page, dans le Classement ---- */
  function page() {
    const p = hier(), avant = E.passes.filter(x => x !== p), m = moi() && clipById(moi());
    const pod = p && podium(p);
    complete(avant.map(x => x.podium[0].clip));
    const ligne = x => { const w = x.podium[0], c = clipById(w.clip); if (!c || isBlocked(w.uid)) return "";
      return `<button class="rk-row" data-defi-clip="${esc(w.clip)}" data-j="${esc(x.jour)}"><span class="rk-th">${thumbMedia(c)}</span><span class="rk-tx"><b>${esc(x.titre)}</b><small>Gagné par @${esc(userById(w.uid).handle)}</small></span></button>`; };
    const vieux = avant.map(ligne).join("");
    return `<section class="df"><p class="df-k">Défi du jour, tous les jeux</p><h3 class="df-t">${esc(E.titre)}</h3><p class="df-a">${esc(E.aide)}</p>${etat()}
      ${m ? `<button class="df-moi" data-defi-clip="${esc(m.id)}"><span class="rk-th">${thumbMedia(m)}</span><span><b>Ton clip est dans le défi</b><small>Podium à 19 h, avec le thème suivant</small></span></button>` : ""}
      ${boutons()}
      ${peutVoter() || S.guest ? "" : `<p class="df-n">${E.clips ? "Le vote ouvre dès que deux autres joueurs ont posté." : "Personne n'a encore posté. Lance le défi."}</p>`}</section>
      ${pod ? `<section class="df-s"><h3>Podium d'hier <small>${esc(p.titre)}</small></h3>${pod}</section>` : ""}
      ${vieux ? `<section class="df-s"><h3>Défis précédents</h3><div class="rk-list">${vieux}</div></section>` : ""}`;
  }

  /* ---- la carte en tête de Pour toi : une fois par défi, vue dès qu'on l'a passée ---- */
  const vue = () => { if (E) store.set("defiVu", E.jour); };
  function carte() {
    if (!pret() || S.guest || store.get("defiVu", "") === E.jour) return "";
    const p = hier(), pod = p && podium(p, true);
    setTimeout(guette, 0);
    return `<section class="feed-day" aria-label="Défi du jour"><div class="fd-in"><p class="df-k">Défi du jour, tous les jeux</p><h2 class="df-t">${esc(E.titre)}</h2><p class="df-a">${esc(E.aide)}</p>${etat()}${boutons()}
      ${pod ? `<div class="df-s"><h3>Podium d'hier <small>${esc(p.titre)}</small></h3>${pod}</div>` : ""}</div>
      <button class="fd-go" data-defi="clips">${icon("back")}<span>Voir les clips</span></button></section>`;
  }
  let io2 = null;
  function guette() {
    io2?.disconnect(); const el = $("#feed .feed-day"); if (!el) return; let montree = false;
    io2 = new IntersectionObserver(es => es.forEach(e => { if (e.intersectionRatio > .6) montree = true; else if (montree && e.intersectionRatio < .3 && S.view === "feed" && el.isConnected) { vue(); io2.disconnect(); } }), { threshold: [.2, .7] });
    io2.observe(el);
  }

  /* ---- l'étiquette sous la vidéo ---- */
  function puce(c) {
    const d = DE.get(c.id); if (!d?.titre) return "";
    const gagne = d.place && d.place <= 3;
    return `<button class="df-puce${gagne ? " or" : ""}" data-defi="page"><b>${gagne ? `${nieme(d.place)} du défi` : "Défi"}</b><span>${esc(d.titre)}</span></button>`;
  }

  /* ---- la case dans Publier ---- */
  function champ(oui = false) {
    const el = $("#uDefi"); if (!el) return; coche = false;
    if (!pret() || S.guest || moi() || enRoute()) { el.innerHTML = ""; return; }
    coche = oui;
    el.innerHTML = `<h4>Défi du jour</h4><label class="df-case"><input type="checkbox" id="uDefiC"${oui ? " checked" : ""}><i aria-hidden="true"></i><span><b>${esc(E.titre)}</b><small id="uDefiT">Participer avec ce clip</small></span></label>`;
    $("#uDefiC").onchange = e => { coche = e.target.checked; };
  }
  // un clip programmé sort plus tard : il ne peut pas être dans le défi d'aujourd'hui
  function plan(t) { const b = $("#uDefiC"); if (!b) return; b.disabled = !!t; if (t) b.checked = coche = false; $("#uDefiT").textContent = t ? "Seulement pour un clip publié maintenant" : "Participer avec ce clip"; }
  const choisi = () => coche && pret() ? E.jour : null;
  // après l'envoi du clip : vrai s'il est dans le défi. Le clip est publié dans tous les cas
  async function inscrire(c, jour) {
    try {
      await cloud.defiParticiper(c.id, jour);
      if (E?.jour === jour) { E.moi = c.id; E.clips++; DE.set(c.id, { jour, titre: E.titre, place: null }); }
      redessine(); return true;
    } catch (e) { toast(/defi_fini/.test(e.message) ? "Clip publié, mais le défi s'est terminé pendant l'envoi" : `Clip publié, mais pas dans le défi. ${errMsg(e)}`); return false; }
  }
  function participer() {
    if (S.guest) return askAccount("participer au défi", participer);
    vue(); openUpload(); champ(true); // un brouillon gardé participe aussi
    if (window.Createur?.plan()) plan(1);
  }

  /* ---- le vote : deux clips, muets et en boucle ; toucher une vidéo lui donne le son ---- */
  let n = 0;
  const boite = () => {
    let el = $("#defivote"); if (el) return el;
    el = document.createElement("div"); el.id = "defivote"; el.className = "scrim"; el.innerHTML = `<div class="sheet dv"></div>`; ($("#upload")?.parentElement || document.body).append(el);
    el.addEventListener("click", clic);
    // fermée par la croix, Échap ou autrement : les vidéos s'arrêtent et se déchargent
    new MutationObserver(() => { if (!el.classList.contains("open") && el.firstElementChild.childElementCount) { el.querySelectorAll("video").forEach(v => { v.pause(); v.removeAttribute("src"); v.load(); }); el.firstElementChild.innerHTML = ""; redessine(); } }).observe(el, { attributes: true, attributeFilter: ["class"] });
    return el;
  };
  const ouvert = () => $("#defivote")?.classList.contains("open");
  const haut = () => `<header class="dv-h"><div><p class="df-k">${esc(E.titre)}</p><h2>Lequel est le meilleur ?</h2></div><button class="iconbtn ghost" data-dv="fermer" aria-label="Fermer">${icon("x")}</button></header>`;
  function voter() {
    if (S.guest) return askAccount("voter", () => charge().then(voter));
    vue(); n = 0; const el = boite(); el.firstElementChild.innerHTML = haut() + `<div class="dv-2"><div class="dv-c"></div><div class="dv-c"></div></div>`; open("defivote");
    cloud.defiPaire().then(montre).catch(rate);
  }
  const rate = e => { if (!ouvert()) return; if (/defi_paire_perimee/.test(e?.message)) return cloud.defiPaire().then(montre).catch(e2 => { toast(errMsg(e2)); close("defivote"); }); toast(errMsg(e)); close("defivote"); };
  async function montre(paire) {
    if (!ouvert()) return; const box = $("#defivote .dv");
    if (!paire) return fini(box);
    const cs = await Promise.all(paire.map(avoir)); if (!ouvert()) return;
    if (cs.some(c => !c)) { toast("Ces clips ne se chargent pas. Réessaie dans un instant"); return close("defivote"); }
    const un = (c, i) => { const g = gameById(c.game);
      return `<article class="dv-c" data-id="${esc(c.id)}"><button class="dv-v" data-dv="son" aria-pressed="false" aria-label="Clip ${"AB"[i]} : écouter"><video src="${esc(c.src)}"${c.poster ? ` poster="${esc(c.poster)}"` : ""} muted loop playsinline autoplay preload="auto" disablepictureinpicture></video><i class="dv-s">${icon("muted")}</i></button>
        <footer><span><b>${"AB"[i]}</b>${esc(g.name)}</span><button class="btn sec" data-dv="choix" data-id="${esc(c.id)}">Celui-là</button></footer></article>`; };
    box.innerHTML = haut() + `<div class="dv-2">${cs.map(un).join("")}</div>`;
    box.querySelectorAll("video").forEach(v => { v.muted = true; v.play().catch(() => {}); });
  }
  function fini(box) {
    box.innerHTML = haut().replace("Lequel est le meilleur ?", n ? "Tu as tout départagé" : "Rien à départager") + `<div class="empty"><h2>${n ? pl(n, "vote") + (n > 1 ? " comptés" : " compté") : "Il manque des clips"}</h2><p>Podium à 19 h. De nouveaux clips peuvent encore arriver d'ici là.</p>${moi() ? "" : `<button class="btn primary" data-dv="participer">Participer</button>`}</div>`;
    box.querySelector(".empty .btn")?.focus({ preventScroll: true });
  }
  function clic(e) {
    const b = e.target.closest("[data-dv]"); if (!b) return; const a = b.dataset.dv;
    if (a === "fermer") return close("defivote");
    if (a === "participer") { close("defivote"); return participer(); }
    if (a === "son") {
      const on = b.getAttribute("aria-pressed") !== "true";
      $$("#defivote .dv-v").forEach(x => { const s = on && x === b; x.setAttribute("aria-pressed", s); x.querySelector("video").muted = !s; x.querySelector(".dv-s").innerHTML = icon(s ? "sound" : "muted"); });
      b.querySelector("video").play().catch(() => {}); return;
    }
    const box = $("#defivote .dv"); if (a !== "choix" || box.classList.contains("fait")) return;
    box.classList.add("fait"); b.classList.replace("sec", "primary"); b.closest(".dv-c").classList.add("pris"); try { navigator.vibrate?.(12); } catch (x) {}
    // le choix reste visible un instant, même si la base répond tout de suite
    Promise.all([cloud.defiVote(b.dataset.id), new Promise(r => setTimeout(r, 420))]).then(([p]) => { n++; E.mesvotes++; return montre(p); }).catch(rate).finally(() => box.classList.remove("fait"));
  }

  /* ---- la notification du podium : « place:total:thème » ---- */
  function notif(x) {
    const [p, tot, ...t] = String(x.text || "").split(":"), place = +p || 0, titre = esc(t.join(":")), c = x.clipId ? clipById(x.clipId) : null;
    const txt = place === 1 ? `Ton clip <b>gagne</b> le défi « ${titre} ».` : place ? `Ton clip finit <b>${nieme(place)}</b> sur ${+tot || place} au défi « ${titre} ».` : `Le podium du défi « ${titre} » est sorti.`;
    return `<div class="nrow t-podium ${x.read ? "" : "unread"}" data-n="${esc(x.id)}"><span class="df-place${place && place <= 3 ? " or" : ""}">${place || icon("trophy")}</span><span class="txt">${txt}<time>${ago(x.at)}</time></span>${c ? `<span class="thumb">${thumbMedia(c)}</span>` : ""}</div>`;
  }
  // l'encart de la colonne de droite, sur ordinateur
  const cote = () => pret() ? `<h3>Défi du jour</h3><button class="ct-defi" data-defi="page"><b>${esc(E.titre)}</b><small><span data-df-t>${temps()}</span>${E.clips ? ` · ${pl(E.clips, "clip")}` : ""}</small></button>` : "";
  function ouvre() { S.rkPer = "defi"; setView("classement"); charge(true).then(redessine); }

  document.addEventListener("click", e => {
    let b = e.target.closest("[data-defi]");
    if (b) { const a = b.dataset.defi; if (a === "participer") return participer(); if (a === "voter") return voter(); if (a === "page") return ouvre();
      if (a === "clips") return b.closest(".feed-day").nextElementSibling?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" }); return; }
    if ((b = e.target.closest("[data-defi-clip]"))) {
      const p = E?.passes.find(x => x.jour === b.dataset.j), ids = p ? p.podium.map(x => x.clip).filter(clipById) : [b.dataset.defiClip];
      if (S.view === "classement") S.back = "classement"; openClip(b.dataset.defiClip, ids, `Défi · <b>${esc(p?.titre || E?.titre || "")}</b>`);
    }
  });
  // le temps qui reste, et 19 h qui sonne pendant que l'appli est ouverte
  setInterval(() => {
    if (!E || document.hidden) return;
    if (reste() <= 0) { if (Date.now() - at > 20e3) charge().then(() => { if (pret()) redessine(); }); }
    $$("[data-df-t]").forEach(x => { const t = temps(); if (x.textContent !== t) x.textContent = t; });
  }, 15e3);

  return { charge, pret, page, carte, puce, champ, plan, choisi, inscrire, notif, ouvre, cote };
})();
window.Defi = Defi;
