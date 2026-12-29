// Envoie les notifications push (téléphone verrouillé compris).
// Appelée par la base (pg_net) à chaque nouvelle notification ou message privé : { notif: id } ou { message: id }.
// Pas de secret à transmettre : la fonction relit la ligne elle-même et ne l'envoie qu'une fois (colonne `pushed`),
// donc l'appeler à la main ne peut rien faire de plus que ce qui était déjà prévu.
// Secrets (dans Supabase, jamais dans le dépôt) : VAPID_PUBLIC, VAPID_PRIVATE. SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
webpush.setVapidDetails("https://val-clg.github.io", Deno.env.get("VAPID_PUBLIC")!, Deno.env.get("VAPID_PRIVATE")!);

const TEXT: Record<string, (t: string) => string> = {
  like: () => "a aimé ton clip",
  hype: t => (t === "super" ? "a mis une Super Hype sur ton clip : elle compte pour 3" : "a hypé ton clip, il remonte dans Pour toi"),
  comment: t => (t ? `a commenté : « ${t} »` : "a commenté ton clip"),
  follow: () => "s'est abonné à toi",
  referral: () => "a rejoint Klutchy grâce à toi",
  cmlike: () => "a aimé ton commentaire",
  lobby: t => (t ? `a rejoint ton lobby « ${t} »` : "a rejoint ton lobby"),
};
// un rang n'a pas d'expéditeur : c'est Klutchy qui l'annonce
const RANG: Record<string, string> = { rare: "Rare", epique: "Épique", legendaire: "Légendaire" };
const ANNONCE: Record<string, (r: string) => { title: string; body: string }> = {
  rank: r => ({ title: `Ton clip est passé ${r}`, body: "Touche pour voir ce qui change." }),
  find: r => ({ title: `Bien repéré : le clip est ${r}`, body: "Tu étais parmi les 3 premiers à le hyper." }),
};
const ICON = "https://val-clg.github.io/assets/icons/klutchy-192.png?v=3";
const done = (n = 0) => new Response(JSON.stringify({ sent: n }), { headers: { "Content-Type": "application/json" } });

async function sendTo(uids: string[], payload: Record<string, unknown>) {
  if (!uids.length) return 0;
  const { data: subs } = await sb.from("push_subscriptions").select("endpoint,p256dh,auth").in("uid", uids);
  let n = 0;
  await Promise.all((subs || []).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 86400, urgency: "normal" });
      n++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint); // abonnement expiré
      else console.warn("push", code, String(e));
    }
  }));
  return n;
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization, apikey" };

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  // l'appli vient chercher la clé publique ici (elle va avec la clé privée rangée dans les secrets)
  if (req.method === "GET") return new Response(JSON.stringify({ key: Deno.env.get("VAPID_PUBLIC") || "" }), { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "max-age=3600" } });
  if (req.method !== "POST") return new Response("ok");
  const body = await req.json().catch(() => ({}));

  if (body.notif) {
    // on marque la notification comme envoyée : si elle l'était déjà, on s'arrête
    const { data: n } = await sb.from("notifs").update({ pushed: true }).eq("id", body.notif).eq("pushed", false).select("*").maybeSingle();
    if (!n) return done();
    const { data: from } = await sb.from("profiles").select("name,handle,avatar_url").eq("id", n.from_id).maybeSingle();
    if (!from) return done();
    const go = n.type === "follow" ? `user:${n.from_id}` : n.type === "lobby" ? "lobbies" : n.clip_id ? `clip:${n.clip_id}` : "activity";
    if (n.type === "podium") { // « place:total:thème », place 0 pour qui a seulement voté
      const [p, tot, ...t] = String(n.text).split(":"), place = Number(p), titre = t.join(":");
      return done(await sendTo([n.to_id], {
        title: place === 1 ? "Tu gagnes le défi du jour" : place ? `Tu finis ${place}e sur ${tot} au défi` : "Le podium du défi est sorti",
        body: `« ${titre} ». Le nouveau thème est là aussi.`, icon: ICON, tag: "defi", go: "defi",
      }));
    }
    const an = ANNONCE[n.type]?.(RANG[n.text] || "Rare");
    if (an) return done(await sendTo([n.to_id], { ...an, icon: ICON, tag: `rang-${n.clip_id}`, go }));
    return done(await sendTo([n.to_id], {
      title: from.name || `@${from.handle}`,
      body: (TEXT[n.type] || (() => "a réagi"))(n.text || ""),
      icon: from.avatar_url || ICON,
      tag: n.type === "like" && n.clip_id ? `like-${n.clip_id}` : `n-${n.id}`,
      go,
    }));
  }

  if (body.message) {
    const { data: m } = await sb.from("messages").update({ pushed: true }).eq("id", body.message).eq("pushed", false).eq("sys", false).select("*").maybeSingle();
    if (!m || !m.uid) return done();
    const [{ data: from }, { data: convo }, { data: members }, { data: blocks }] = await Promise.all([
      sb.from("profiles").select("name,handle,avatar_url").eq("id", m.uid).maybeSingle(),
      sb.from("convos").select("is_group,name").eq("id", m.convo_id).maybeSingle(),
      sb.from("convo_members").select("uid").eq("convo_id", m.convo_id).neq("uid", m.uid),
      sb.from("blocks").select("uid,blocked").or(`uid.eq.${m.uid},blocked.eq.${m.uid}`),
    ]);
    if (!from || !convo) return done();
    const cut = new Set((blocks || []).map(b => (b.uid === m.uid ? b.blocked : b.uid))); // pas de notification entre comptes bloqués
    const to = (members || []).map(x => x.uid).filter(u => !cut.has(u));
    const who = from.name || `@${from.handle}`, txt = m.t ? m.t.slice(0, 140) : m.clip_id ? "a partagé un clip" : "t'a écrit";
    return done(await sendTo(to, {
      title: convo.is_group ? convo.name || "Groupe" : who,
      body: convo.is_group ? `${who} : ${txt}` : txt,
      icon: from.avatar_url || ICON,
      tag: `conv-${m.convo_id}`,
      go: `conv:${m.convo_id}`,
    }));
  }
  return done();
});
