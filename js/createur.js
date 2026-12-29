/* Klutchy — trois fonctions à débloquer pour ceux qui publient (24 décembre 2026, supabase/17-cosmetiques-3d-et-fonctions.sql) :
   · Statistiques (u_stats) : menu « ⋯ » d'un de ses clips ;
   · Publier plus tard (u_plustard) : dans Publier, un clip programmé attend dans S.prog et n'est jamais dans S.clips ;
   · Clip en fond de profil (u_fond) : menu « ⋯ », clé « fond » des cosmétiques.
   Script classique chargé après cosmetiques3d.js. */
"use strict";
Object.assign(ITEMS, {
  u_stats: { type: "unlock", r: "rare", name: "Statistiques", ic: "chart", desc: "Vois jour par jour qui regarde tes clips : « ⋯ » sur un clip, puis Statistiques." },
  u_plustard: { type: "unlock", r: "rare", name: "Plus tard", ic: "clock", desc: "Choisis le jour et l'heure de sortie d'un clip, en bas de Publier." },
  u_fond: { type: "unlock", r: "epique", name: "Clip en fond", ic: "film", desc: "Un de tes clips tourne en haut de ton profil : « ⋯ » sur ce clip, puis Mettre en fond de profil." },
});
const Createur = (() => {
  const J = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const quand = t => J.format(t).replace(",", " à").replace(":", " h ");
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const poseFeuille = (id, html) => {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement("div"); el.className = "scrim"; el.id = id; el.innerHTML = `<div class="sheet"></div>`; ($("#upload")?.parentElement || document.body).append(el); el.addEventListener("click", e => { if (e.target === el) close(id); }); }
    el.firstElementChild.innerHTML = html; return el;
  };

  /* ---- statistiques d'un clip ---- */
  async function stats(c) {
    poseFeuille("stats", `<h2>Statistiques</h2><div class="sk-stats" aria-label="Chargement"></div>`); open("stats");
    let d; try { d = await cloud.clipStats(c.id); } catch (e) { close("stats"); return toast(errMsg(e)); }
    const jours = d.jours || [], max = Math.max(4, ...jours.map(j => j.v)), tot = jours.reduce((s, j) => s + j.v, 0), top = jours.reduce((m, j) => j.v > (m?.v || 0) ? j : m, null);
    const ecart = d.moyenne > 0 ? Math.round((d.vues / d.moyenne - 1) * 100) : 0, jour = j => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date(j.j + "T12:00"));
    const kpi = (n, l) => `<span><b>${fmt(n)}</b><small>${l}</small></span>`;
    poseFeuille("stats", `<div class="st-tete">${thumbMedia(c)}<div><h2>Statistiques</h2><p class="sub">${esc(c.cap || gameById(c.game).name || "")}</p></div></div>
      <div class="st-vues"><b>${fmt(d.vues)}</b><span>vue${d.vues > 1 ? "s" : ""}${Math.abs(ecart) >= 5 ? `<small class="${ecart > 0 ? "haut" : "bas"}">${ecart > 0 ? "+" : "−"}${Math.abs(ecart)} % par rapport à tes autres clips</small>` : ""}</span></div>
      <div class="st-graf" style="--n:${jours.length}" role="img" aria-label="Vues par jour : ${jours.map(j => `${jour(j)}, ${j.v}`).join(" ; ")}">${jours.map((j, i) => `<button type="button" data-sj="${i}" aria-label="${jour(j)} : ${j.v} vues"><i style="--v:${j.v / max};--i:${i}"></i></button>`).join("")}</div>
      <p class="st-jour" id="stJour" aria-live="polite">${top ? `Meilleur jour : ${jour(top)}, ${fmt(top.v)} vue${top.v > 1 ? "s" : ""}` : "Aucune vue comptée ces derniers jours"}</p>
      <div class="st-kpi">${kpi(d.jaime, "j'aime")}${kpi(d.hypes, "Hypes")}${kpi(d.commentaires, "commentaires")}${kpi(d.gardes, "gardés")}${kpi(d.abonnes, "abonnés gagnés")}${kpi(d.vues ? Math.round(d.jaime / d.vues * 100) : 0, "j'aime pour 100 vues")}</div>
      ${tot < d.vues ? `<p class="st-note">Le détail par jour commence le jour où cette fonction est arrivée.</p>` : ""}
      <button class="btn sec block" data-close="stats">Fermer</button>`);
    $("#stats .st-graf").onclick = e => { const b = e.target.closest("[data-sj]"); if (!b) return; const j = jours[b.dataset.sj]; $$("#stats .st-graf button").forEach(x => x.classList.toggle("on", x === b)); $("#stJour").textContent = `${jour(j)} : ${fmt(j.v)} vue${j.v > 1 ? "s" : ""}, ${j.l} j'aime, ${j.h} Hype${j.h > 1 ? "s" : ""}`; };
  }

  /* ---- publier plus tard ---- */
  const local = t => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  let choix = 0; // l'heure choisie dans Publier, 0 = maintenant
  function champ() {
    const el = $("#uPlan"); if (!el) return; choix = 0;
    if (!cloud || !owns("u_plustard")) { el.innerHTML = ""; return bouton(); }
    const soir = new Date(); soir.setHours(20, 0, 0, 0); if (soir < Date.now() + 36e5) soir.setDate(soir.getDate() + 1);
    const we = new Date(soir); we.setDate(we.getDate() + ((6 - we.getDay() + 7) % 7 || 7)); we.setHours(15, 0, 0, 0);
    const S_ = soir.getDate() === new Date().getDate() ? "Ce soir, 20 h" : "Demain soir, 20 h";
    el.innerHTML = `<h4>Sortie</h4><div class="chips" role="radiogroup" aria-label="Moment de la sortie"><button type="button" class="chip on" data-plan="0">Maintenant</button><button type="button" class="chip" data-plan="${+soir}">${S_}</button><button type="button" class="chip" data-plan="${+we}">Samedi, 15 h</button><label class="chip plan-d">Choisir<input type="datetime-local" id="uPlanD" min="${local(Date.now() + 6e5)}" max="${local(Date.now() + 29 * 864e5)}" aria-label="Date et heure de sortie"></label></div>`;
    el.onclick = e => { const b = e.target.closest("[data-plan]"); if (b) regle(+b.dataset.plan, b); };
    $("#uPlanD").onchange = e => { const t = +new Date(e.target.value); if (!t || t < Date.now() + 6e4) return toast("Choisis une heure à venir"); regle(t, e.target.closest(".chip")); };
    bouton();
  }
  function regle(t, b) { choix = t; $$("#uPlan .chip").forEach(x => x.classList.toggle("on", x === b)); const d = $("#uPlan .plan-d"); d.firstChild.textContent = b === d ? quand(t) : "Choisir"; bouton(); window.Defi?.plan(t); }
  const bouton = () => { const b = $("#uPost"); if (b) b.textContent = choix ? "Programmer" : "Publier"; };

  // un clip programmé sort tout seul quand son heure arrive, même appli ouverte
  setInterval(() => {
    const t = Date.now(), prets = (S.prog || []).filter(c => c.created <= t); if (!prets.length) return;
    S.prog = S.prog.filter(c => c.created > t); prets.forEach(c => { if (!clipById(c.id)) S.clips.unshift(c); });
    toast(prets.length > 1 ? `${prets.length} clips viennent de sortir` : "Ton clip vient de sortir"); if (S.view === "profile") renderProfile();
  }, 20000);
  const programmes = () => (S.prog || []).length ? `<section class="progs"><h3>Programmés</h3><div class="progs-l">${S.prog.slice().sort((a, b) => a.created - b.created).map(c => `<button data-prog="${esc(c.id)}">${thumbMedia(c)}<span>${quand(c.created)}</span></button>`).join("")}</div></section>` : "";
  function gere(c) {
    poseFeuille("prog", `<div class="st-tete">${thumbMedia(c)}<div><h2>Sort ${quand(c.created)}</h2><p class="sub">${esc(c.cap || "")}</p></div></div>
      <div class="field"><label for="progD">Changer la date</label><input type="datetime-local" id="progD" value="${local(c.created)}" min="${local(Date.now() + 6e5)}" max="${local(Date.now() + 29 * 864e5)}"></div>
      <button class="btn primary block" id="progNow">Publier maintenant</button><button class="btn sec block" id="progSave" disabled>Enregistrer la nouvelle date</button><button class="btn ghost block danger" id="progDel">Supprimer</button>`);
    const change = async (t, dit) => { try { const r = await cloud.moveClip(c.id, t); c.created = r; if (r <= Date.now() + 5000) { S.prog = S.prog.filter(x => x !== c); S.clips.unshift(c); } close("prog"); renderProfile(); toast(dit()); } catch (e) { toast(errMsg(e)); } };
    $("#progD").oninput = () => $("#progSave").disabled = !(+new Date($("#progD").value) > Date.now() + 6e4);
    $("#progSave").onclick = () => change(+new Date($("#progD").value), () => `Sortie ${quand(c.created)}`);
    $("#progNow").onclick = () => change(Date.now() - 1000, () => "Clip publié");
    $("#progDel").onclick = async () => { if (!await ask("Supprimer ce clip ?", "Il ne sortira pas et la vidéo sera effacée.", "Supprimer")) return; try { await cloud.deleteClip(c); S.prog = S.prog.filter(x => x !== c); close("prog"); renderProfile(); toast("Clip supprimé"); } catch (e) { toast(errMsg(e)); } };
    open("prog");
  }

  /* ---- clip en fond de profil : les 8 premières secondes, muettes, en boucle ; la couverture seule en économie de données ---- */
  const banniere = window.cosBannerVid;
  window.cosBannerVid = u => {
    const c = u?.cos?.fond && clipById(u.cos.fond); if (!c || c.uid !== u.id || c.hidden) return banniere(u);
    const fixe = calme() || navigator.connection?.saveData;
    return `<i class="bnr b3 fondc" aria-hidden="true">${c.poster ? `<b style="background-image:url('${esc(c.poster)}')"></b>` : ""}${fixe || !c.src ? "" : `<video src="${esc(c.src)}" muted loop playsinline preload="metadata" disablepictureinpicture></video>`}</i>`;
  };
  const VU = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()));
  const branche = () => $$(".fondc video:not([data-b])").forEach(v => {
    v.dataset.b = 1; v.muted = true; v.addEventListener("playing", () => v.classList.add("on"), { once: true });
    v.addEventListener("timeupdate", () => { if (v.currentTime > 8) v.currentTime = 0; }); VU.observe(v);
  });
  const rp = window.renderProfile; // l'en-tête est refait à chaque passage : on rebranche la vidéo
  window.renderProfile = function () { rp.apply(this, arguments); branche(); };
  async function fond(c) {
    const u = me(), cos = { ...(u.cos || {}) }, ote = cos.fond === c.id; if (ote) delete cos.fond; else cos.fond = c.id;
    try { const r = await cloud.equip(u.id, cos); u.cos = r.cosmetics || cos; toast(ote ? "Retiré de ton profil" : "En fond de ton profil"); refreshClip(c); if (S.view === "profile") renderProfile(); } catch (e) { toast(errMsg(e)); }
  }

  document.addEventListener("click", e => {
    let b;
    if ((b = e.target.closest("[data-prog]"))) { const c = S.prog.find(x => x.id === b.dataset.prog); return c && gere(c); }
    if (!(b = e.target.closest("[data-cstats],[data-cfond]"))) return;
    const c = clipById(b.closest(".clip")?.dataset.id); if (!c) return; closeMore(); b.hasAttribute("data-cstats") ? stats(c) : fond(c);
  });
  // les deux lignes du menu « ⋯ » de ses propres clips
  const menu = c => (owns("u_stats") ? `<button class="mi" data-cstats role="menuitem"><span class="ic">${icon("chart")}</span><span class="ml">Statistiques</span></button>` : "")
    + (owns("u_fond") ? `<button class="mi" data-cfond role="menuitem"><span class="ic">${icon("film")}</span><span class="ml">${me()?.cos?.fond === c.id ? "Retirer du fond de profil" : "Mettre en fond de profil"}</span></button>` : "");
  return { menu, champ, programmes, quand, plan: () => choix };
})();
window.Createur = Createur;
