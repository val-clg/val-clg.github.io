/* Modération : signaler, bloquer, « Nous contacter », âge et conditions, file des modérateurs.
   Exigé par l'App Store (règle 1.2) et Google Play pour une appli où les gens publient.
   Script classique : partage la portée globale avec app.js (S, cloud, $, open, close, toast…). */
(() => {
  const TERMS_V = 1; // à augmenter si les conditions changent : tout le monde devra les accepter à nouveau
  const REASONS = [["spam", "Spam ou arnaque"], ["haine", "Haine ou discrimination"], ["harcelement", "Harcèlement ou intimidation"], ["sexuel", "Contenu sexuel ou nudité"],
    ["violence", "Violence ou contenu choquant"], ["mineur", "Mise en danger d'un mineur"], ["dangereux", "Activité dangereuse ou illégale"], ["autre", "Autre chose"]];
  const REASON_NAME = Object.fromEntries(REASONS);
  const KIND = { clip: "Clip", comment: "Commentaire", user: "Profil", message: "Message privé", hub_message: "Message de QG", lobby_message: "Message de lobby" };
  const SUBJECT = { question: "Question", bug: "Bug", signalement: "Problème grave", compte: "Compte", donnees: "Données personnelles", autre: "Autre" };

  /* ---------- liste d'actions ---------- */
  function actions(title, items) {
    $("#actsTitle").textContent = title;
    $("#actsList").innerHTML = items.map(([label, ic, , danger], i) => `<button data-ai="${i}"${danger ? ' class="danger-row"' : ""}>${icon(ic)}${esc(label)}</button>`).join("");
    $("#actsList").onclick = e => { const b = e.target.closest("[data-ai]"); if (!b) return; close("acts"); items[+b.dataset.ai][2](); };
    open("acts");
  }

  /* ---------- signaler ---------- */
  let rep = null;
  function report(kind, target, what, uid) {
    if (!cloud || !S.session) return;
    rep = { kind, target, uid, reason: null };
    $("#repWhat").textContent = `Pourquoi signales-tu ${what} ?`;
    $("#repReasons").innerHTML = REASONS.map(([k, l]) => `<button type="button" role="radio" aria-checked="false" data-reason="${k}">${l}</button>`).join("");
    $("#repNote").value = ""; $("#repSend").disabled = true; open("report");
  }
  $("#repReasons").onclick = e => {
    const b = e.target.closest("[data-reason]"); if (!b || !rep) return;
    rep.reason = b.dataset.reason; $$("#repReasons [data-reason]").forEach(x => x.setAttribute("aria-checked", String(x === b))); $("#repSend").disabled = false;
  };
  $("#repSend").onclick = async () => {
    const b = $("#repSend"); if (!rep?.reason) return; b.disabled = true;
    try {
      await cloud.report(rep.kind, rep.target, rep.reason, $("#repNote").value.trim());
      close("report"); toast("Merci. On vérifie sous 24 h");
      const uid = rep.uid; // on propose de bloquer l'auteur dans la foulée
      if (uid && uid !== S.session && !S.blocks?.has(uid)) setTimeout(() => actions(`Ne plus voir @${userById(uid).handle} ?`, [
        [`Bloquer @${userById(uid).handle}`, "flag", () => block(uid, true, true), true], ["Non merci", "x", () => {}]]), 450);
    } catch (e) { toast(errMsg(e)); if (/reports_once|introuvable/.test(String(e?.message))) close("report"); }
    finally { b.disabled = false; }
  };

  /* ---------- bloquer ---------- */
  async function block(uid, on, asked) {
    const u = userById(uid);
    if (on && !asked && !await ask(`Bloquer @${u.handle} ?`, "Vous ne verrez plus vos clips, commentaires et messages, et vous ne pourrez plus vous écrire.", "Bloquer")) return;
    try {
      await cloud.block(uid, on);
      on ? S.blocks.add(uid) : S.blocks.delete(uid);
      toast(on ? `@${u.handle} est bloqué` : `@${u.handle} est débloqué`);
      await sync(); window.afterSyncApp?.();
    } catch (e) { toast(errMsg(e)); }
  }
  function userMenu(uid) {
    const u = userById(uid), b = S.blocks?.has(uid);
    actions(`@${u.handle}`, [
      ["Signaler ce profil", "flag", () => report("user", uid, `le profil de @${u.handle}`)],
      [b ? `Débloquer @${u.handle}` : `Bloquer @${u.handle}`, "x", () => block(uid, !b), !b],
      ...(me()?.mod && uid !== S.session ? [[u.banned ? "Rétablir le compte (modération)" : "Suspendre le compte (modération)", "shield", () => u.banned ? unban(uid) : banUser(uid), !u.banned]] : []),
    ]);
  }
  async function blockedList() {
    const list = [...(S.blocks || [])];
    if (!list.length) return toast("Tu n'as bloqué personne");
    await needUser(...list);
    actions("Comptes bloqués", list.map(uid => [`Débloquer @${userById(uid).handle}`, "x", () => block(uid, false)]));
  }

  /* ---------- appui long (ou clic droit) sur un message ---------- */
  let lp = null, lp0 = null;
  const stopLp = () => { clearTimeout(lp); lp = null; };
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest("[data-mid]"); if (!el || e.button > 0 || e.target.closest("a,button:not(.av)")) return;
    stopLp(); lp0 = [e.clientX, e.clientY];
    lp = setTimeout(() => { lp = null; msgMenu(el); try { navigator.vibrate?.(10); } catch (x) {} }, 520);
  });
  document.addEventListener("pointermove", e => { if (lp && lp0 && Math.hypot(e.clientX - lp0[0], e.clientY - lp0[1]) > 10) stopLp(); });
  ["pointerup", "pointercancel"].forEach(ev => document.addEventListener(ev, stopLp));
  document.addEventListener("scroll", stopLp, true);
  document.addEventListener("contextmenu", e => { const el = e.target.closest("[data-mid]"); if (!el) return; e.preventDefault(); stopLp(); msgMenu(el); });
  function msgMenu(el) {
    const uid = el.dataset.mu, u = userById(uid);
    actions("Message", [
      ["Signaler ce message", "flag", () => report(el.dataset.mk, el.dataset.mid, `ce message de @${u.handle}`, uid)],
      [S.blocks?.has(uid) ? `Débloquer @${u.handle}` : `Bloquer @${u.handle}`, "x", () => block(uid, !S.blocks?.has(uid)), !S.blocks?.has(uid)],
    ]);
  }

  /* ---------- nous contacter (aussi sans compte) ---------- */
  const logged = () => !!(S.session && me());
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  function contactCheck() {
    const t = $("#ctText").value.trim(), em = $("#ctEmail").value.trim();
    $("#ctN").textContent = `${$("#ctText").value.length}/2000`;
    $("#ctSend").disabled = t.length < 5 || (em ? !emailOk(em) : !logged());
  }
  function contact() {
    if (!cloud) return toast("Impossible de joindre le serveur. Réessaie plus tard");
    close("account");
    $("#ctText").value = ""; $("#ctEmail").value = "";
    $("#ctEmailHint").textContent = logged() ? "facultatif, pour te répondre par email" : "pour te répondre";
    contactCheck(); open("contact");
  }
  $("#ctText").addEventListener("input", contactCheck); $("#ctEmail").addEventListener("input", contactCheck);
  $("#ctSend").onclick = async () => {
    const b = $("#ctSend"); b.disabled = true;
    try { await cloud.contact({ subject: $("#ctSubject").value, email: $("#ctEmail").value.trim(), t: $("#ctText").value.trim() }); close("contact"); toast("Message envoyé, merci !"); }
    catch (e) { toast(errMsg(e)); b.disabled = false; }
  };
  document.addEventListener("click", e => {
    if (e.target.closest("[data-contact]")) { e.preventDefault(); return contact(); }
    if (e.target.closest("[data-blocked]")) { close("account"); return blockedList(); }
  });
  // lien direct : klutchy…/?contact=1 (depuis la page de suppression de compte, par exemple)
  if (new URLSearchParams(location.search).has("contact")) { let n = 0; const t = setInterval(() => { if (cloud || ++n > 40) { clearInterval(t); if (cloud) contact(); } }, 250); }

  /* ---------- âge et conditions ---------- */
  const pad = n => String(n).padStart(2, "0"), d = new Date(), today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function ageFields(p) {
    return `<div class="field"><label for="${p}Born">Date de naissance <span>reste privée</span></label><input id="${p}Born" type="date" min="1900-01-01" max="${today}" required></div>
      <label class="chk hidden" data-parent><input type="checkbox" data-parentok><span>J'ai moins de 15 ans et un parent (ou responsable légal) est d'accord pour que j'utilise Klutchy.</span></label>
      <label class="chk"><input type="checkbox" data-terms><span>J'accepte les <a href="cgu.html" target="_blank" rel="noopener">Conditions d'utilisation</a> et la <a href="confidentialite.html" target="_blank" rel="noopener">Politique de confidentialité</a>. Le harcèlement, la haine et le contenu choquant n'ont pas leur place ici.</span></label>
      <p class="hint age-msg" data-agemsg></p>`;
  }
  function ageRead(box) {
    const born = box?.querySelector("input[type=date]")?.value, msg = box?.querySelector("[data-agemsg]"), pw = box?.querySelector("[data-parent]");
    const say = t => { if (msg) msg.textContent = t; };
    if (!born) { pw?.classList.add("hidden"); say(""); return { ok: false }; }
    const [y, m, dd] = born.split("-").map(Number), now = new Date();
    const age = now.getFullYear() - y - ((now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < dd)) ? 1 : 0);
    if (!(age >= 0 && age < 120)) { say("Date de naissance invalide"); return { ok: false }; }
    if (age < 13) { pw?.classList.add("hidden"); say("Il faut avoir au moins 13 ans pour utiliser Klutchy."); return { ok: false }; }
    pw?.classList.toggle("hidden", age >= 15);
    const parent = age >= 15 || !!box.querySelector("[data-parentok]")?.checked, terms = !!box.querySelector("[data-terms]")?.checked;
    say(age < 15 && !parent ? "Avant 15 ans, il faut l'accord d'un parent." : "");
    return { ok: parent && terms, birth_year: y, parent_ok: age < 15 ? parent : false, age };
  }
  function termsCheck() {
    if (!cloud || !me() || S.priv === undefined || S.priv?.missing) return; // pas encore chargé, ou base pas à jour : on ne bloque pas
    if ((S.priv?.terms_version || 0) >= TERMS_V || $("#terms").classList.contains("open")) return;
    const box = $("#tmAge"); box.innerHTML = ageFields("tm");
    box.oninput = box.onchange = () => { $("#tmOk").disabled = !ageRead(box).ok; };
    $("#tmOk").disabled = true; open("terms");
  }
  $("#tmOk").onclick = async () => {
    const a = ageRead($("#tmAge")); if (!a.ok) return;
    const p = { birth_year: a.birth_year, parent_ok: a.parent_ok, terms_version: TERMS_V, terms_at: new Date().toISOString() }, b = $("#tmOk"); b.disabled = true;
    try { await cloud.savePrivate(S.session, p); S.priv = { id: S.session, ...p }; close("terms"); toast("C'est noté, bon jeu !"); }
    catch (e) { toast(errMsg(e)); b.disabled = false; }
  };
  $("#tmOut").onclick = () => { close("terms"); $("#acLogout").click(); };

  /* ---------- file des modérateurs ---------- */
  const MQ = { tab: "rep", rep: [], ct: [], ban: [] };
  async function openMod() {
    close("account"); open("modq"); MQ.tab = "rep";
    $("#mqTabs").innerHTML = ""; $("#mqBody").innerHTML = `<div class="q-load"><span class="loader"></span></div>`;
    try { [MQ.rep, MQ.ct, MQ.ban] = await Promise.all([cloud.modQueue(), cloud.contacts(), cloud.banned()]); await needUser(...MQ.rep.map(r => r.target_uid), ...MQ.ct.map(m => m.uid), ...MQ.ban.map(u => u.id)); }
    catch (e) { $("#mqBody").innerHTML = `<p class="none">${esc(errMsg(e))}</p>`; return; }
    drawMod();
  }
  function drawMod() {
    const tabs = [["rep", "Signalements", MQ.rep.length], ["ct", "Messages", MQ.ct.length], ["ban", "Suspendus", MQ.ban.length]];
    $("#mqTabs").innerHTML = tabs.map(([k, l, n]) => `<button data-mqtab="${k}" class="${MQ.tab === k ? "on" : ""}">${l}${n ? ` · ${n}` : ""}</button>`).join("");
    $("#acModN").textContent = MQ.rep.length || "";
    const who = uid => { const u = uid && userById(uid); return u && u.id !== "gone" ? `<button class="link" data-user="${u.id}">@${esc(u.handle)}</button>` : "un compte supprimé"; };
    let h = "";
    if (MQ.tab === "rep") h = MQ.rep.length ? MQ.rep.map(r => `<div class="mq-item" data-k="${r.kind}" data-t="${r.target}">
        <div class="mq-top"><b>${KIND[r.kind] || r.kind}</b> de ${who(r.target_uid)}<span>${r.n} signalement${r.n > 1 ? "s" : ""} · ${ago(new Date(r.first_at).getTime())}</span></div>
        ${safeUrl(r.video_url) ? `<a class="mq-clip" href="${safeUrl(r.video_url)}" target="_blank" rel="noopener">${r.poster_url ? `<img src="${esc(r.poster_url)}" alt="">` : ""}<span>Voir la vidéo</span></a>` : ""}
        ${r.excerpt ? `<p class="mq-ex">${esc(r.excerpt)}</p>` : ""}
        <div class="mq-tags">${(r.reasons || []).map(x => `<span>${esc(REASON_NAME[x] || x)}</span>`).join("")}${r.hidden ? `<span class="hid">Masqué en attendant</span>` : ""}</div>
        ${r.notes?.length ? `<ul class="mq-notes">${r.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        <div class="mq-acts"><button class="btn sec sm" data-mq="classer">Rien à redire</button>${r.kind !== "user" ? `<button class="btn sec sm" data-mq="supprimer">Supprimer</button>` : ""}<button class="btn danger sm" data-mq="bannir">Suspendre l'auteur</button></div>
      </div>`).join("") : `<p class="none">Aucun signalement en attente. Pense à passer ici chaque jour : les stores demandent une réponse sous 24 h.</p>`;
    else if (MQ.tab === "ct") h = MQ.ct.length ? MQ.ct.map(m => `<div class="mq-item" data-ct="${m.id}">
        <div class="mq-top"><b>${SUBJECT[m.subject] || m.subject}</b>${m.uid ? ` · ${who(m.uid)}` : ""}<span>${ago(new Date(m.created_at).getTime())}</span></div>
        ${m.email ? `<p class="mq-mail"><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></p>` : ""}
        <p class="mq-ex">${esc(m.t)}</p>
        <div class="mq-acts"><button class="btn sec sm" data-ctdone>Traité</button></div>
      </div>`).join("") : `<p class="none">Aucun message.</p>`;
    else h = MQ.ban.length ? MQ.ban.map(u => `<div class="mq-item mq-row" data-ban="${u.id}"><span>${who(u.id)} · ${esc(u.name)}</span><button class="btn sec sm" data-unban>Rétablir</button></div>`).join("")
      : `<p class="none">Aucun compte suspendu.</p>`;
    $("#mqBody").innerHTML = h;
  }
  $("#mqTabs").onclick = e => { const b = e.target.closest("[data-mqtab]"); if (b) { MQ.tab = b.dataset.mqtab; drawMod(); } };
  $("#mqBody").addEventListener("click", async e => {
    let b;
    if (e.target.closest("[data-user]")) return close("modq"); // le profil s'ouvre par le gestionnaire général
    if ((b = e.target.closest("[data-mq]"))) {
      const it = b.closest(".mq-item"), a = b.dataset.mq;
      if (a === "supprimer" && !await ask("Supprimer ce contenu ?", "Il disparaîtra pour tout le monde.", "Supprimer")) return;
      if (a === "bannir" && !await ask("Suspendre ce compte ?", "Il ne pourra plus rien publier et tous ses clips et commentaires seront masqués.", "Suspendre")) return;
      b.disabled = true;
      try {
        await cloud.modAct(it.dataset.k, it.dataset.t, a);
        MQ.rep = MQ.rep.filter(r => !(r.kind === it.dataset.k && r.target === it.dataset.t));
        if (a === "bannir") { MQ.ban = await cloud.banned(); await needUser(...MQ.ban.map(u => u.id)); }
        drawMod(); toast(a === "classer" ? "Classé" : a === "supprimer" ? "Contenu supprimé" : "Compte suspendu"); resync();
      } catch (er) { toast(errMsg(er)); b.disabled = false; }
      return;
    }
    if ((b = e.target.closest("[data-ctdone]"))) {
      const id = b.closest("[data-ct]").dataset.ct; b.disabled = true;
      try { await cloud.contactDone(id); MQ.ct = MQ.ct.filter(m => m.id !== id); drawMod(); } catch (er) { toast(errMsg(er)); b.disabled = false; }
      return;
    }
    if ((b = e.target.closest("[data-unban]"))) { const id = b.closest("[data-ban]").dataset.ban; await unban(id); MQ.ban = MQ.ban.filter(u => u.id !== id); drawMod(); }
  });
  async function banUser(uid) {
    if (!await ask(`Suspendre @${userById(uid).handle} ?`, "Il ne pourra plus rien publier et tous ses clips et commentaires seront masqués.", "Suspendre")) return;
    try { await cloud.modAct("user", uid, "bannir"); toast("Compte suspendu"); resync(); } catch (e) { toast(errMsg(e)); }
  }
  async function unban(uid) {
    try { await cloud.modUnban(uid); toast("Compte rétabli"); resync(); } catch (e) { toast(errMsg(e)); }
  }
  $("#acMod").onclick = openMod;

  /* ---------- après chaque synchro ---------- */
  let warned = false;
  function modAfterSync() {
    if (!cloud || !me()) return;
    termsCheck();
    const mod = !!me().mod; $("#acMod").classList.toggle("hidden", !mod);
    if (mod) cloud.modQueue().then(q => { $("#acModN").textContent = q.length || ""; }).catch(() => {});
    if (me().banned && !warned) { warned = true; toast("Ton compte est suspendu pour non-respect des règles. Écris-nous depuis Paramètres › Nous contacter"); }
  }

  window.Mod = { report, block, userMenu, ageFields, ageRead, TERMS_V, afterSync: modAfterSync, contact };
})();
