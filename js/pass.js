/* Klutchy — page Objectifs en trois onglets (24 décembre 2026) :
   · Pass : la saison, 30 paliers, une ligne gratuite et une ligne payante (supabase/18-pass-de-saison.sql) ;
   · Missions : celles du jour et de la semaine, le mois replié ;
   · Collection : tous les objets, avec comment les gagner.
   Les récompenses et les achats sont donnés par la base, jamais par l'appli. Tant que « vente » est faux dans js/config.js, rien ne s'achète.
   Script classique chargé après createur.js : remplace la page de js/quests.js. */
"use strict";
const Pass = (() => {
  const PRIX = { pass: "0,99 €", pack_rare: "1,99 €", pack_epique: "3,99 €", pack_legendaire: "6,99 €" }, VENTE = !!window.RESPAWN_CONFIG?.vente;
  const TYPES = [["banner", "Bannières"], ["frame", "Cadres"], ["title", "Titres"], ["color", "Pseudos"], ["join", "Arrivées"], ["card", "Cartes"], ["emote", "Emotes"], ["unlock", "Fonctions"], ["boost", "Boosts"]];
  const empile = id => /^(boost_|super_hype)/.test(id), possede = id => !empile(id) && (Q.inv[id] || 0) > 0;
  const P = () => Q.pass?.saison ? Q.pass : null;
  const palier = p => Math.min(p.paliers.length, Math.floor(p.xp / p.pas));
  const recu = (p, n, l) => p.recus.includes(`${n}:${l}`);
  const pret = (p, x, l) => x[l] && x.n <= palier(p) && !recu(p, x.n, l) && (l === "libre" || p.paye);
  const prets = () => { const p = P(); return p ? p.paliers.reduce((n, x) => n + !!pret(p, x, "libre") + !!pret(p, x, "prime"), 0) : 0; };
  const attente = () => claimable().length + prets();
  const ouPass = id => { const x = P()?.paliers.find(t => t.prime === id || t.libre === id); return x && { n: x.n, l: x.prime === id ? "prime" : "libre" }; };
  const jours = f => { const j = Math.ceil((Date.parse(f) - Date.now()) / 864e5); return j > 1 ? `Encore ${j} jours` : "Dernier jour"; };
  const nomQ = (id, n) => `${ITEMS[id].name}${n > 1 ? ` ×${n}` : ""}`;

  /* un objet en grand, comme il sera sur le profil, en mouvement */
  function scene(id, u) {
    const it = ITEMS[id];
    if (it.type === "banner") return bannerArt(id);
    if (it.type === "frame") return avatar({ ...u, cos: { frame: id } }, 104);
    if (it.type === "color") return `<b class="ps-nom" data-nc="${id}">${esc(u.name)}</b>`;
    if (it.type === "title") return cosTitle({ cos: { title: id } });
    if (it.type === "boost") return boostIc(it.r);
    if (it.type === "super") return `<span class="sh-ic">${icon("bolt")}<b>×3</b></span>`;
    return cosPreview(id, u);
  }

  /* ---------- Pass ---------- */
  function choisi(p) { // la récompense montrée en grand : celle qu'on a touchée, sinon la prochaine belle pièce
    const k = Q.psel && p.paliers.find(x => x.n === Q.psel.n && x[Q.psel.l]); if (k) return Q.psel;
    const c = palier(p), beau = x => ["libre", "prime"].find(l => x[l] && !empile(x[l]) && !recu(p, x.n, l) && (l === "prime" || !p.paye));
    const x = p.paliers.find(t => t.n > c && beau(t)) || p.paliers[p.paliers.length - 1]; return { n: x.n, l: beau(x) || (x.prime ? "prime" : "libre") };
  }
  /* aperçu réservé aux trois comptes de l'équipe : voir la page comme un joueur sans le pass, ou avec. Rien n'est changé dans la base. */
  const EQUIPE = ["val", "dugg", "klutchy"];
  function vu() {
    const p = P(); if (!p || !Q.apercu || !EQUIPE.includes(me()?.handle)) return p;
    const avec = Q.apercu === "avec", n = avec ? 15 : 12;
    return { ...p, paye: avec, xp: n * p.pas + 140, recus: p.paliers.filter(x => x.n < n).flatMap(x => [`${x.n}:libre`, ...(avec ? [`${x.n}:prime`] : [])]) };
  }
  const apercuHTML = () => EQUIPE.includes(me()?.handle) ? `<div class="pa"><span>Aperçu, visible seulement par l'équipe</span><div>${[["", "Mon pass"], ["sans", "Sans le payant"], ["avec", "Avec le payant"]].map(([k, l]) => `<button data-apercu="${k}" aria-pressed="${(Q.apercu || "") === k}">${l}</button>`).join("")}</div></div>` : "";
  function vitrine(p) {
    const s = choisi(p), x = p.paliers.find(t => t.n === s.n), id = x[s.l], it = ITEMS[id], qty = s.l === "prime" ? x.pq : x.lq, c = palier(p), u = me();
    const etat = recu(p, s.n, s.l) ? "Déjà récupéré" : s.n > c ? `Encore ${fmt(s.n * p.pas - p.xp)} XP` : s.l === "prime" && !p.paye ? "Palier atteint, il te manque le pass" : "Prêt à récupérer";
    return `<div class="ps-scene t-${it.type}" style="--rc:${RAR[it.r][1]}"><div class="ps-obj">${scene(id, u)}</div>
      <div class="ps-info"><span class="ps-ou${s.l === "prime" ? " prime" : ""}">${s.l === "prime" ? "Pass payant" : "Pass gratuit"}</span><h3>${esc(nomQ(id, qty))}</h3><small>Palier ${s.n} · ${etat}</small></div></div>`;
  }
  function case_(p, x, l, s) {
    const id = x[l]; if (!id) return `<span class="pt-vide" aria-hidden="true"></span>`;
    const it = ITEMS[id], qty = l === "prime" ? x.pq : x.lq, r = recu(p, x.n, l), ok = pret(p, x, l), ferme = l === "prime" && !p.paye;
    return `<button class="pt-c${r ? " recu" : ok ? " pret" : ""}${ferme ? " ferme" : ""}${s.n === x.n && s.l === l ? " on" : ""}" data-pcase="${x.n}:${l}" style="--rc:${RAR[it.r][1]}" aria-label="Palier ${x.n}, ${l === "prime" ? "pass payant" : "pass gratuit"} : ${esc(nomQ(id, qty))}${r ? ", récupéré" : ok ? ", à récupérer" : ""}">
      <span class="rtile" style="--ts:62px">${tileInner(id)}</span>${qty > 1 ? `<i class="pt-q">×${qty}</i>` : ""}${r ? `<i class="pt-ok">✓</i>` : ferme ? `<i class="pt-cad">${icon("lock")}</i>` : ""}</button>`;
  }
  function passHTML() {
    const p = vu(), c = palier(p), fini = c >= p.paliers.length, dans = fini ? p.pas : p.xp - c * p.pas, s = choisi(p);
    const bonus = p.paliers.filter(x => x.prime && !empile(x.prime)).length;
    return `<div class="ps-tete"><div><h2>${esc(p.nom)}</h2><small>${jours(p.fin)}</small></div>
        <div class="ps-niv"><b>Palier ${c}<i>/${p.paliers.length}</i></b><span class="q-xpbar"><i style="width:${Math.round(dans / p.pas * 100)}%"></i></span><small>${fini ? "Pass terminé" : `${fmt(dans)} / ${p.pas} XP`}</small></div></div>
      <div id="psVitrine">${vitrine(p)}</div>
      <div class="pt-cadre${p.paye ? " paye" : ""}"><div class="pt-titre g"><b>Pass gratuit</b><small>Pour tout le monde</small></div><div class="pt-titre p"><b>Pass payant</b><small>${p.paye ? "Débloqué" : PRIX.pass}</small></div>
      <div class="pt" id="ptrack" tabindex="0" role="group" aria-label="Paliers du pass"><div class="pt-l">${p.paliers.map(x => `<div class="pt-p${x.n <= c ? " fait" : x.n === c + 1 ? " cour" : ""}"${x.n === c + 1 ? ` style="--p:${dans / p.pas}"` : ""}>
        ${case_(p, x, "libre", s)}<span class="pt-n"><b>${x.n}</b></span>${case_(p, x, "prime", s)}</div>`).join("")}</div></div></div>
      ${p.paye ? "" : `<div class="ps-achat"><div><b>${bonus} cadres et bannières en plus</b><small>Avec des boosts et des Super Hypes. Un seul paiement pour toute la saison.</small></div>
        ${VENTE ? `<button class="btn primary" data-achat="pass">${PRIX.pass}</button>` : `<span class="ps-bientot"><b>${PRIX.pass}</b>Bientôt</span>`}</div>`}
      ${apercuHTML()}
      <p class="note">Chaque mission récupérée fait avancer le pass : ${p.pas} XP par palier.</p>
      ${packs()}`;
  }
  const packs = () => `<div class="q-sec"><h4>Packs de boosts<small>${VENTE ? "3 boosts par pack" : "Bientôt en vente"}</small></h4><div class="pk">${["rare", "epique", "legendaire"].map(t => `<div class="pk-c" style="--rc:${RAR[t][1]}">${boostIc(t)}<b>3 ${RAR[t][0].toLowerCase()}s</b><small>${BOOST_H[t]} h chacun</small>${VENTE ? `<button class="btn sec sm" data-achat="pack_${t}">${PRIX["pack_" + t]}</button>` : `<span class="pk-prix">${PRIX["pack_" + t]}</span>`}</div>`).join("")}</div>
      <p class="note">Les boosts se gagnent aussi gratuitement, dans les missions et le pass.</p></div>`;

  /* ---------- Missions ---------- */
  const ordre = l => l.slice().sort((a, b) => ((b.progress >= b.goal) - (a.progress >= a.goal)) || a.sort - b.sort);
  function groupe(per, titre) {
    const l = Q.list.filter(q => q.period === per), reste = l.filter(q => !q.claimed), fait = l.length - reste.length; if (!l.length) return "";
    return `<div class="q-sec"><h4>${titre}<small>${fait}/${l.length} · ${per === "month" ? "fin" : "nouvelles"} dans ${resetIn(per)}</small></h4>${reste.length ? ordre(reste).map(questHTML).join("") : `<p class="ms-fini">Tout est fait. Reviens dans ${resetIn(per)}.</p>`}</div>`;
  }
  function missionsHTML() {
    const mois = Q.list.filter(q => q.period === "month"), r = mois.filter(q => !q.claimed && q.progress >= q.goal).length, inv = Q.list.find(q => /^c_ref/.test(q.id) && !q.claimed);
    return groupe("day", "Aujourd'hui") + groupe("week", "Cette semaine")
      + (mois.length ? `<details class="ms-mois"${Q.moisO ? " open" : ""}><summary>Ce mois-ci<small>${r ? `${r} à récupérer` : `${mois.filter(q => q.claimed).length}/${mois.length}`}</small></summary>${groupe("month", "Missions du mois")}</details>` : "")
      + (inv ? `<div class="q-sec"><h4>Avec tes amis</h4>${questHTML(inv)}</div>` : "");
  }

  /* ---------- Collection ---------- */
  function comment(id) { // comment obtenir un objet : phrase, avancement de 0 à 1
    const o = ouPass(id), q = Q.list.find(x => x.item === id && !x.claimed) || Q.list.find(x => x.item === id);
    if (q) { const niv = q.cat === "Niveau"; return { t: niv ? `Atteins le niveau ${q.goal}` : q.label, p: Math.min(1, (q.progress || 0) / q.goal), n: `${fmt(Math.min(q.progress || 0, q.goal))} / ${fmt(q.goal)}`, q, o }; }
    if (o) { const p = P(); return { t: `Palier ${o.n} du pass ${o.l === "prime" ? "payant" : "gratuit"}`, p: Math.min(1, p.xp / (o.n * p.pas)), n: `Palier ${palier(p)} / ${o.n}`, o }; }
    return { t: "Bientôt", p: 0, n: "" };
  }
  const visibles = t => Object.entries(ITEMS).filter(([id, it]) => (t === "boost" ? empile(id) : it.type === t) && (it.r !== "unique" || possede(id)));
  function collectionHTML() {
    const u = me(), L = levelOf(u.xp), t = TYPES.some(([k]) => k === Q.colT) ? Q.colT : "banner", grand = t === "banner" || t === "frame";
    const filtres = `<p class="cl-niv"><b>Niveau ${L.lv}</b><span class="q-xpbar"><i style="width:${Math.round(L.cur / L.need * 100)}%"></i></span><small>${fmt(L.cur)} / ${fmt(L.need)} XP</small></p><div class="inv-cats cl-cats" role="tablist">${TYPES.map(([k, n]) => { const l = visibles(k); return `<button role="tab" data-colt="${k}" aria-selected="${k === t}" class="${k === t ? "on" : ""}">${n}${k === "boost" ? "" : `<small>${l.filter(([id]) => possede(id)).length}/${l.length}</small>`}</button>`; }).join("")}</div>`;
    if (t === "boost") return filtres + visibles("boost").map(([id, it]) => { const l = Q.list.filter(q => q.item === id && !q.claimed).sort((a, b) => b.progress / b.goal - a.progress / a.goal).slice(0, 4);
      return `<div class="q-sec"><h4>${esc(it.name)}<small>Tu en as ${Q.inv[id] || 0}</small></h4>${l.map(questHTML).join("") || `<p class="ms-fini">Tout est récupéré pour l'instant.</p>`}</div>`; }).join("");
    const l = visibles(t).map(([id, it]) => ({ id, it, a: possede(id), c: comment(id) }));
    const tri = (a, b) => (a.a - b.a) || ((a.c.o?.l === "prime" && !a.c.q) - (b.c.o?.l === "prime" && !b.c.q)) || (b.c.p - a.c.p) || RARS.indexOf(a.it.r) - RARS.indexOf(b.it.r);
    return `${filtres}
      <div class="cl cl-${grand ? t : "petit"}">${l.sort(tri).map(({ id, it, a, c }) => `<button class="cl-c${a ? " a" : ""}" data-preview="${id}" style="--rc:${RAR[it.r][1]}">
        <span class="cl-v">${grand ? (t === "banner" ? bannerArt(id) : avatar({ ...u, cos: { frame: id } }, 76)) : cosPreview(id, u)}${!a && c.o?.l === "prime" && !c.q ? `<i class="cl-pass">Pass payant</i>` : ""}</span>
        <span class="cl-t"><b>${esc(it.name)}</b><small>${a ? u.cos?.[it.type] === id ? "Équipé" : "Obtenu" : esc(c.t)}</small></span>${a ? "" : `<span class="cl-p"><i style="transform:scaleX(${c.p.toFixed(3)})"></i></span>`}</button>`).join("")}</div>`;
  }

  /* fiche d'un objet : en grand, puis « Comment l'avoir » */
  window.openPreview = id => {
    const it = ITEMS[id]; if (!it) return;
    const a = possede(id), c = comment(id), u = me(), eq = window.canEquip?.(it.type) !== false, on = u.cos?.[it.type] === id, q = c.q;
    const invite = q && /^c_ref/.test(q.id), pt = q && !q.claimed && q.progress >= q.goal;
    const action = a ? (eq && !empile(id) ? `<button class="btn ${on ? "sec" : "primary"} block" data-pequip="${it.type}:${id}">${on ? "Retirer" : "Équiper"}</button>` : "")
      : pt ? `<button class="btn primary block" data-pclaim="${q.id}">Récupérer</button>` : invite ? `<button class="btn primary block" data-qinvite>Inviter un ami</button>`
      : c.o && !q ? `<button class="btn primary block" data-voirpass="${c.o.n}:${c.o.l}">Voir le pass</button>` : "";
    $("#lootBody").innerHTML = `<div class="loot-card" style="--rc:${RAR[it.r][1]}">
        <span class="loot-rar">${TYPE_NAME[it.type]} · ${RAR[it.r][0]}</span>
        ${it.type === "boost" ? `<span class="loot-ic">${boostIc(it.r)}</span>` : profPreview(id)}
        <h2>${esc(it.name)}</h2>${it.desc ? `<p class="sub">${esc(it.desc)}</p>` : ""}
        ${empile(id) ? `<p class="sub">Tu en as ${Q.inv[id] || 0}.</p>` : a ? "" : `<div class="cm"><span>Comment l'avoir</span><b>${esc(c.t)}</b><div class="q-prog"><div class="q-bar"><i style="width:${Math.round(c.p * 100)}%"></i></div><small>${c.n}</small></div>${q && c.o ? `<small class="cm-aussi">Aussi au palier ${c.o.n} du pass ${c.o.l === "prime" ? "payant" : "gratuit"}</small>` : ""}</div>`}
      </div>${action}<button class="btn sec block" data-close="loot">Fermer</button>`;
    open("loot"); window.afterPreview?.(id);
  };

  /* ---------- la page ---------- */
  window.renderQuests = () => {
    const el = $("#p-quests"), u = me(); if (!el || !u) return;
    if (!cloud || Q.missing) { el.innerHTML = `<div class="empty">${icon("target")}<h2>Objectifs indisponibles</h2><p>Le serveur ne répond pas. Réessaie dans un instant.</p><button class="btn sec" data-view="feed">Voir le fil</button></div>`; return; }
    if (!Q.loaded) { el.innerHTML = `<div class="q-load"><span class="loader"></span></div>`; return; }
    const onglets = [P() && ["pass", "Pass", prets()], ["missions", "Missions", Q.list.filter(q => q.period !== "once" && !q.claimed && q.progress >= q.goal).length], ["collection", "Collection", Q.list.filter(q => q.period === "once" && !q.claimed && q.progress >= q.goal).length]].filter(Boolean);
    if (!onglets.some(([k]) => k === Q.per)) Q.per = onglets[0][0];
    const n = attente(), x = $("#ptrack")?.scrollLeft, m = el.querySelector(".ms-mois"), clx = $(".cl-cats")?.scrollLeft; if (m) Q.moisO = m.open;
    el.innerHTML = `<div class="q-per" role="tablist">${onglets.map(([k, l, r]) => `<button role="tab" aria-selected="${Q.per === k}" data-qper="${k}" class="${Q.per === k ? "on" : ""}">${l}${r ? `<i aria-label="${r} à récupérer"></i>` : ""}</button>`).join("")}</div>
      ${n ? `<button class="btn primary block q-all" data-toutprendre>${n > 1 ? "Tout récupérer" : "Récupérer"}<small>${n}</small></button>` : ""}
      ${Q.per === "pass" ? passHTML() : Q.per === "missions" ? missionsHTML() : collectionHTML()}`;
    if (clx) $(".cl-cats") && ($(".cl-cats").scrollLeft = clx);
    const t = $("#ptrack"); if (t) { const c = t.querySelector(".cour") || t.querySelector(".pt-p:last-child"); t.scrollLeft = x ?? Math.max(0, c.offsetLeft - t.clientWidth / 2 + 40); }
  };

  /* ---------- récupérer ---------- */
  async function toutPrendre(b) {
    if (Q.busy) return; Q.busy = true; b.disabled = true; b.textContent = "Récupération…";
    const u = me(), avant = u.xp || 0, objets = []; let rate = 0;
    const range = (id, n = 1) => { if (!id) return; Q.inv[id] = empile(id) ? (Q.inv[id] || 0) + n : 1; const d = empile(id) && objets.find(o => o[0] === id); d ? d[1] += n : objets.push([id, n]); };
    try {
      for (const q of claimable()) try { const r = await cloud.claimQuest(q.id); u.xp = (u.xp || 0) + (r.xp || 0); if (Q.pass?.saison) Q.pass.xp += r.xp || 0; q.claimed = true; range(r.item, r.qty || 1); } catch (e) { if (String(e?.message || e).includes("already_claimed")) q.claimed = true; else rate++; }
      if (prets()) try { (await cloud.passPrendre()).forEach(r => range(r.item, r.qty)); } catch (e) { rate++; }
    } finally { Q.busy = false; }
    await loadQuests(true); renderQuests();
    const xp = (u.xp || 0) - avant; if (!xp && !objets.length) return toast(rate ? "Rien n'a pu être récupéré, réessaie" : "Rien à récupérer");
    const beaux = objets.filter(([id]) => !empile(id)), L0 = levelOf(avant).lv, L1 = levelOf(u.xp).lv;
    $("#lootBody").innerHTML = `<div class="loot-card loot-many" style="--rc:#ffd23f">${beaux.length === 1 ? `<span class="loot-rar">${RAR[ITEMS[beaux[0][0]].r][0]}</span>${profPreview(beaux[0][0])}` : ""}
        <h2>${beaux.length === 1 ? esc(ITEMS[beaux[0][0]].name) : xp ? `+${fmt(xp)} XP` : "Récupéré"}</h2>${beaux.length === 1 && xp ? `<span class="q-xp">+${fmt(xp)} XP</span>` : ""}
        ${objets.length > (beaux.length === 1 ? 1 : 0) ? `<ul class="lm">${objets.filter(o => beaux.length !== 1 || o !== beaux[0]).map(([id, n]) => { const it = ITEMS[id]; return it ? `<li style="--rc:${RAR[it.r][1]}">${it.type === "boost" ? boostIc(it.r) : `<span class="lm-dot"></span>`}<b>${esc(nomQ(id, n))}</b><small>${RAR[it.r][0]}</small></li>` : ""; }).join("")}</ul>` : ""}
        ${L1 > L0 ? `<span class="loot-lvl">Niveau ${L1} atteint !</span>` : ""}${objets.length ? `<p class="sub">Tout est rangé dans l'inventaire de ton profil.</p>` : ""}
      </div><button class="btn primary block" data-close="loot">Super</button>`;
    open("loot"); if (beaux.length === 1) window.afterPreview?.(beaux[0][0]); try { navigator.vibrate?.([12, 50, 20]); } catch (e) {}
  }

  document.addEventListener("click", e => {
    let t; const c = s => (t = e.target.closest(s));
    if (c("[data-toutprendre]")) return toutPrendre(t);
    if (c("[data-pcase]")) { // montre la récompense en grand, sans refaire la piste
      const [n, l] = t.dataset.pcase.split(":"); Q.psel = { n: +n, l }; $$("#ptrack .pt-c.on").forEach(b => b.classList.remove("on")); t.classList.add("on");
      const v = $("#psVitrine"); v.innerHTML = vitrine(vu()); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) v.firstElementChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); return;
    }
    if (c("[data-apercu]")) { Q.apercu = t.dataset.apercu; Q.psel = null; $("#ptrack")?.remove(); return renderQuests(); }
    if (c("[data-colt]")) { Q.colT = t.dataset.colt; renderQuests(); const b = $(".cl-cats .on"), bar = b?.parentElement; bar?.scrollTo({ left: b.offsetLeft - bar.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2, behavior: "smooth" }); return; }
    if (c("[data-voirpass]")) { const [n, l] = t.dataset.voirpass.split(":"); close("loot"); Q.per = "pass"; Q.psel = { n: +n, l }; S.view === "quests" ? renderQuests() : setView("quests"); const x = $("#ptrack"), k = x?.querySelector(".pt-c.on"); if (k) x.scrollLeft = k.parentElement.offsetLeft - x.clientWidth / 2 + 40; $("#p-quests").scrollTop = 0; return; }
    if (c("[data-pequip]")) { const [ty, id] = t.dataset.pequip.split(":"); close("loot"); return equip(ty, id); }
    if (c("[data-pclaim]")) { close("loot"); return claim(t.dataset.pclaim, t); }
    if (c("[data-vercol]")) { Q.per = "collection"; Q.colT = t.dataset.vercol; return setView("quests"); }
  });
  window.Pass0 = attente; // nombre affiché sur l'écusson des objectifs
  return { prets, attente };
})();
