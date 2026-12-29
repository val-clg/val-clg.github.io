/* Klutchy — vraie version ordinateur (écran d'au moins 1024 px de large).
   - Mise en page plein écran : menu à gauche, contenu au centre, suggestions à droite sur le fil.
   - QG façon Discord : barre des QG, salons à gauche, discussion au centre.
   - Raccourcis clavier sur le fil, glisser-déposer d'une vidéo n'importe où pour la publier.
   Script classique chargé après app.js, social.js et quests.js. */
"use strict";

const PCQ = matchMedia("(min-width: 1024px) and (min-height: 560px)");
window.isPC = () => PCQ.matches;
const RAIL_VIEWS = ["hubs", "hub", "chan", "voice", "messages"];

function pcLayout(v = S.view) {
  const app = $("#app"); if (!app) return;
  app.dataset.screen = v;
  const pc = PCQ.matches;
  document.documentElement.classList.toggle("is-pc", pc);
  app.classList.toggle("has-aside", pc && (FEEDS.includes(v) || v === "explore"));
  cote();
  const rail = $("#qgRail"), hub = $("#p-hub");
  if (!pc) { rail.classList.add("hidden"); hub.classList.remove("dock"); return; }
  const showRail = RAIL_VIEWS.includes(v) && !!cloud;
  rail.classList.toggle("hidden", !showRail);
  if (showRail) drawRail(v);
  // salon ouvert : la liste des salons du QG reste affichée à gauche, comme sur Discord
  const dock = ["chan", "voice"].includes(v) && !!SOC.hub;
  hub.classList.toggle("dock", dock);
  if (dock) { hub.classList.remove("hidden"); if (hub.dataset.shownHub !== SOC.hub.id) renderHub(); else markChan(); }
}
/* colonne de droite : le défi du jour, les trois premiers de la semaine, puis les joueurs ; un encart sans rien à dire est caché */
function cote() {
  if (!$("#app").classList.contains("has-aside") || !(S.session || S.guest)) return;
  const pose = (id, h) => { const el = $(id); if (el.innerHTML !== h) el.innerHTML = h; el.classList.toggle("hidden", !h); };
  pose("#ctDefi", window.Defi?.cote?.() || "");
  fetchRanking("semaine");
  const top = rankingList("semaine").filter(x => x.hs > 0).slice(0, 3);
  pose("#ctTop", top.length ? `<h3>En tête cette semaine</h3>${top.map((x, i) => `<button class="ct-l" data-cttop="${x.c.id}"><b>${i + 1}</b><span class="rk-th">${thumbMedia(x.c)}</span><span class="ct-t">${esc(x.c.cap || gameById(x.c.game).name)}<small>@${esc(userById(x.c.uid).handle)}</small></span><span class="rk-hy">${icon("bolt")}${x.hs}</span></button>`).join("")}` : "");
  $("#suggestWrap").classList.toggle("hidden", !$("#suggest .urow"));
  $("#tasteWrap").classList.toggle("hidden", !$("#taste i"));
}
$("#ctTop").addEventListener("click", e => { const b = e.target.closest("[data-cttop]"); if (b) openClip(b.dataset.cttop, [...$$("#ctTop [data-cttop]")].map(x => x.dataset.cttop), "En tête cette semaine"); });
function markChan() { $$("#p-hub [data-chan]").forEach(b => b.classList.toggle("on", ["chan", "voice"].includes(S.view) && b.dataset.chan === SOC.chan?.id)); }
function drawRail(v = S.view) {
  const rail = $("#qgRail"); if (!rail || rail.classList.contains("hidden")) return;
  const mine = typeof myHubs === "function" ? myHubs() : [];
  const unread = myConvos().filter(convUnread).length;
  rail.innerHTML = `
    <button class="rail-btn${v === "messages" ? " on" : ""}" data-view="messages" title="Messages privés">${icon("msg")}${unread ? `<span class="badge">${unread}</span>` : ""}</button>
    <button class="rail-btn${v === "hubs" ? " on" : ""}" data-view="hubs" title="Découvrir des QG">${icon("compass")}</button>
    <i class="rail-sep"></i>
    ${mine.map(h => `<button class="rail-hub${SOC.hub?.id === h.id && v !== "hubs" && v !== "messages" ? " on" : ""}" data-hub="${h.id}" title="${esc(h.name)}">${hubIcon(h, 46)}</button>`).join("")}
    <button class="rail-btn add" data-soc="newhub" title="Créer un QG">${icon("plus")}</button>`;
}
window.Desktop = { cote, layout: pcLayout, rail: drawRail, markChan };
PCQ.addEventListener?.("change", () => { pcLayout(); if (S.view === "messages") { renderConvs(); renderThread(); } });

/* ---- clavier sur le fil : ↑/↓ (ou J/K) changer de clip, espace pause, L j'aime, H hype, M son, C commentaires ---- */
document.addEventListener("keydown", e => {
  if (!FEEDS.includes(S.view) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest("input,textarea,[contenteditable]") || $$(".scrim.open").length) return;
  const feed = $("#feed"), cur = (active && feed.contains(active) ? active : null) || [...$$("#feed .clip")].find(el => Math.abs(el.getBoundingClientRect().top - feed.getBoundingClientRect().top) < 40);
  const k = e.key.toLowerCase();
  if (k === "arrowdown" || k === "j" || k === "arrowup" || k === "k") {
    e.preventDefault(); const next = (k === "arrowdown" || k === "j") ? cur?.nextElementSibling : cur?.previousElementSibling;
    if (next) next.scrollIntoView({ behavior: "smooth", block: "start" }); return;
  }
  if (!cur) return;
  const click = sel => cur.querySelector(sel)?.click();
  if (k === " ") { e.preventDefault(); const v = cur.querySelector("video"), pl = cur.querySelector(".player"); if (v.paused) { v.play().catch(() => {}); pl.classList.remove("is-paused"); } else { v.pause(); pl.classList.add("is-paused"); } }
  else if (k === "l") click("[data-like]");
  else if (k === "h") click("[data-hype]");
  else if (k === "m") click("[data-sound]");
  else if (k === "c") click("[data-comments]");
});

/* ---- glisser une vidéo n'importe où dans la fenêtre pour la publier ---- */
(function dropAnywhere() {
  const zone = document.createElement("div"); zone.className = "drop-all"; zone.innerHTML = `<div>${icon("film")}<b>Dépose ta vidéo</b><span>Elle s'ouvre directement dans Publier, prête à monter.</span></div>`;
  document.body.appendChild(zone);
  let depth = 0;
  const hasFile = e => [...(e.dataTransfer?.types || [])].includes("Files");
  const signed = () => me() && $("#auth").classList.contains("hidden");
  const upOpen = () => $("#upload").classList.contains("open");
  const busy = () => $("#editor").classList.contains("open");
  addEventListener("dragenter", e => { if (!hasFile(e) || !signed() || upOpen() || busy()) return; e.preventDefault(); depth++; zone.classList.add("show"); });
  // une vidéo lâchée à côté de la zone ne doit jamais ouvrir le fichier à la place de Klutchy
  addEventListener("dragover", e => { if (hasFile(e) && signed()) e.preventDefault(); });
  addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; zone.classList.remove("show"); } });
  addEventListener("drop", e => {
    if (!hasFile(e) || !signed()) return;
    depth = 0; zone.classList.remove("show");
    if (e.target.closest?.("#drop")) return; // déjà pris par la zone de Publier
    e.preventDefault();
    if (busy()) return;
    const f = [...(e.dataTransfer?.files || [])].find(isVideo);
    if (!f) return toast("Dépose un fichier vidéo");
    if (!upOpen()) openUpload();
    setFile(f);
  });
})();

pcLayout();
