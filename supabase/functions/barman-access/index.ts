import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Session manquante." }, 401);

  const authClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Session invalide." }, 401);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Requête invalide." }, 400); }

  const last_name = String(body.last_name || "").trim();
  const first_name = String(body.first_name || "").trim();
  const matricule = String(body.matricule || "").trim();
  if (!last_name || !first_name || !matricule || last_name.length > 100 || first_name.length > 100 || matricule.length > 80) {
    return json({ error: "Nom, prénom et matricule obligatoires." }, 400);
  }

  if (body.action === "login") {
    // Limitation simple par IP : 10 essais par fenêtre de 15 minutes.
    const forwarded = req.headers.get("x-forwarded-for") || "unknown";
    const ipHash = await sha256(forwarded.split(",")[0].trim());
    const { data: attempt } = await admin.from("barman_login_attempts").select("*").eq("ip_hash", ipHash).maybeSingle();
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    if (attempt && (now - new Date(attempt.window_started_at).getTime()) < windowMs && attempt.attempts >= 10) {
      return json({ error: "Trop de tentatives. Réessaie dans 15 minutes." }, 429);
    }
    const matricule_hash = await sha256(matricule);
    const { data: matches, error } = await admin.from("profiles").select("id,full_name,first_name,last_name,role,approved")
      .eq("first_name", first_name).eq("last_name", last_name).eq("matricule_hash", matricule_hash)
      .eq("role", "bartender").eq("approved", true).limit(2);
    if (error || !matches || matches.length !== 1) {
      const freshWindow = !attempt || (now - new Date(attempt.window_started_at).getTime()) >= windowMs;
      await admin.from("barman_login_attempts").upsert({
        ip_hash: ipHash,
        window_started_at: freshWindow ? new Date().toISOString() : attempt.window_started_at,
        attempts: freshWindow ? 1 : attempt.attempts + 1,
      }, { onConflict: "ip_hash" });
      return json({ error: "Identifiants non reconnus ou compte inactif." }, 401);
    }
    await admin.from("barman_login_attempts").delete().eq("ip_hash", ipHash);
    const profile = matches[0];
    const { error: mapError } = await admin.from("bartender_sessions").upsert({
      auth_user_id: authData.user.id, profile_id: profile.id,
    }, { onConflict: "auth_user_id" });
    if (mapError) return json({ error: "Impossible d'ouvrir la session barman." }, 500);
    return json({ profile });
  }

  if (body.action === "create_bartender") {
    const { data: adminProfile, error: adminError } = await admin.from("profiles")
      .select("id,role,approved").eq("id", authData.user.id).maybeSingle();
    if (adminError || !adminProfile || adminProfile.role !== "admin" || !adminProfile.approved) {
      return json({ error: "Action réservée à l'administrateur." }, 403);
    }
    const full_name = `${first_name} ${last_name}`;
    const { data: created, error: createError } = await admin.from("profiles").insert({
      id: crypto.randomUUID(), full_name, first_name, last_name,
      matricule_hash: await sha256(matricule), role: "bartender", approved: true,
    }).select("id,full_name,first_name,last_name,role,approved").single();
    if (createError) {
      if (createError.code === "23505") return json({ error: "Ce matricule est déjà utilisé." }, 409);
      return json({ error: createError.message }, 400);
    }
    return json({ profile: created });
  }

  return json({ error: "Action inconnue." }, 400);
});
