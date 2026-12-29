/* Autorisations : notifications push et micro.
   On explique toujours pourquoi avant que le téléphone pose sa question (recommandé par Apple et Google).
   Script classique : partage la portée globale avec app.js (S, cloud, CFG, $, open, close, toast…). */
(() => {
  /* ---------- notifications push ---------- */
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const pref = v => { try { if (v === undefined) return localStorage.getItem("rsp.push"); localStorage.setItem("rsp.push", v); } catch (e) {} };
  let key = null, ready = false; // ready : la fonction d'envoi répond (sinon on ne propose rien)
  async function vapidKey() {
    if (key) return key;
    const j = await fetch(`${CFG.supabaseUrl}/functions/v1/push`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    if (!j.key) throw new Error("push_off");
    return (key = j.key);
  }
  const b64 = s => { const raw = atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
  async function subscription(create) {
    const reg = await navigator.serviceWorker.ready;
    return (await reg.pushManager.getSubscription()) || (create ? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(await vapidKey()) }) : null);
  }
  // on : activées ; ask : on peut proposer ; install : iPhone, il faut d'abord installer l'appli ; denied : refusées dans les réglages
  function pushState() {
    if (!cloud || !S.session || !ready) return "off";
    if (isIOS && !standalone()) return "install";
    if (!supported()) return "unsupported";
    if (Notification.permission === "denied") return "denied";
    return Notification.permission === "granted" && pref() === "on" ? "on" : "ask";
  }
  function renderPush() {
    const st = pushState(), b = $("#acPush");
    b.classList.toggle("hidden", st === "off" || st === "unsupported");
    $("#acPushL").textContent = { on: "Notifications : activées", ask: "Activer les notifications", install: "Notifications : installe d'abord l'appli", denied: "Notifications bloquées dans les réglages" }[st] || "";
  }
  async function pushOn() {
    const st = pushState();
    if (st === "install") return toast("Sur iPhone, ajoute d'abord Klutchy à l'écran d'accueil : Partager › Sur l'écran d'accueil");
    if (st === "unsupported") return toast("Ce navigateur ne permet pas les notifications");
    if (st === "denied") return toast("Les notifications sont bloquées : réactive-les pour Klutchy dans les réglages du téléphone");
    try {
      if ((await Notification.requestPermission()) !== "granted") { renderPush(); return toast("Notifications non autorisées"); }
      await cloud.pushRegister(await subscription(true));
      pref("on"); renderPush(); refreshCard(); toast("Notifications activées");
    } catch (e) {
      console.warn(e);
      toast(String(e?.message).includes("push_off") ? "Les notifications ne sont pas encore prêtes côté serveur" : "Impossible d'activer les notifications");
    }
  }
  async function pushOff() {
    try { const sub = await subscription(false); if (sub) { await cloud.pushUnregister(sub.endpoint).catch(() => {}); await sub.unsubscribe(); } } catch (e) {}
    pref("off"); renderPush(); toast("Notifications désactivées");
  }
  // à la connexion (et après un changement de compte) : cet appareil suit le compte actif
  async function pushSync() { if (pushState() !== "on") return; try { await cloud.pushRegister(await subscription(true)); } catch (e) { console.warn(e); } }
  // à la déconnexion : cet appareil ne reçoit plus rien pour ce compte
  async function pushForget() {
    try { const reg = await navigator.serviceWorker.getRegistration(), sub = await reg?.pushManager.getSubscription(); if (sub) await cloud.pushUnregister(sub.endpoint); } catch (e) {}
  }
  // petite carte en haut de l'Activité, tant que les notifications ne sont pas activées
  function pushCard() {
    if (pushState() !== "ask" || pref() === "later") return "";
    return `<div class="perm-card"><span class="perm-ic sm">${icon("bell")}</span><div><b>Ne rate rien</b><small>Sois prévenu quand on aime, commente ou hype tes clips, et quand on t'écrit.</small></div>
      <button class="btn primary sm" data-push-on>Activer</button><button class="perm-x" data-push-later aria-label="Plus tard">${icon("x")}</button></div>`;
  }
  // juste après la première publication : le meilleur moment pour proposer les notifications (une seule fois par appareil)
  function afterPublish() {
    if (pushState() !== "ask") return;
    try { if (localStorage.getItem("rsp.pushAsk") === "1") return; localStorage.setItem("rsp.pushAsk", "1"); } catch (e) { return; }
    setTimeout(() => { if (!document.querySelector(".scrim.open")) open("pushask"); }, 1200);
  }
  $("#pushOk").onclick = () => { close("pushask"); pushOn(); };
  $("#pushNo").onclick = () => close("pushask");
  const refreshCard = () => { const c = $("#activity .perm-card"); if (c && !pushCard()) c.remove(); };
  $("#acPush").onclick = () => { close("account"); pushState() === "on" ? pushOff() : pushOn(); };
  document.addEventListener("click", e => {
    if (e.target.closest("[data-push-on]")) return pushOn();
    if (e.target.closest("[data-push-later]")) { pref("later"); refreshCard(); }
  });

  /* ---------- ouvrir le bon écran depuis une notification ---------- */
  function go(g) {
    if (!g || !S.session || !me()) return;
    const [k, id] = String(g).split(":");
    if (k === "clip" && id) return openClip(id);
    if (k === "user" && id) return openProfile(id);
    if (k === "conv" && id) return openConv(id);
    if (k === "defi") return Defi.ouvre();
    if (k === "lobbies") return setView("lobbies");
    return setView("activity");
  }
  navigator.serviceWorker?.addEventListener("message", e => { if (e.data?.type === "go") go(e.data.go); });
  const clearBadge = () => { try { navigator.clearAppBadge?.(); } catch (e) {} };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) clearBadge(); });

  function afterLogin() {
    renderPush(); clearBadge();
    vapidKey().then(() => { ready = true; renderPush(); pushSync(); if (S.view === "activity" && !$("#activity .perm-card") && pushCard()) renderActivity(); }).catch(() => {});
    const p = new URLSearchParams(location.search), g = p.get("go");
    if (g) { p.delete("go"); history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash); setTimeout(() => go(g), 300); }
  }

  /* ---------- micro : on explique avant que le téléphone demande ---------- */
  async function micAsk() {
    try {
      const st = await navigator.permissions?.query({ name: "microphone" });
      if (st?.state === "granted") return true;
    } catch (e) {}
    try { if (localStorage.getItem("rsp.micok") === "1") return true; } catch (e) {}
    return new Promise(res => {
      const done = ok => { $("#micOk").onclick = $("#micNo").onclick = null; close("micask"); if (ok) { try { localStorage.setItem("rsp.micok", "1"); } catch (e) {} } res(ok); };
      $("#micOk").onclick = () => done(true); $("#micNo").onclick = () => done(false);
      open("micask");
    });
  }

  window.Perm = { afterLogin, afterPublish, pushCard, pushForget, pushOn, micAsk, go };
})();
