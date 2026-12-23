// Deploy with: supabase functions deploy admin-users
// Set secret: supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...
// Never expose the service-role key in Vite/frontend environment variables.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Authentication required." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await callerClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Invalid session." }, 401);

    const { data: callerProfile, error: profileError } = await adminClient
      .from("profiles").select("role").eq("id", authData.user.id).single();
    if (profileError || !["admin", "super admin"].includes(String(callerProfile?.role || "").toLowerCase())) {
      return reply({ error: "Administrator access required." }, 403);
    }

    const body = await req.json();
    const action = body?.action;
    if (action === "create") {
      const u = body.user || {};
      const email = String(u.email || "").trim().toLowerCase();
      const password = String(u.password || "");
      const name = String(u.name || "").trim();
      if (!email || password.length < 8 || !name) {
        return reply({ error: "Name, valid email, and password of at least 8 characters are required." }, 400);
      }
      const roleText = String(u.role || "Dispatcher").toLowerCase();
      const role = roleText.includes("admin") ? "admin" : roleText.includes("sales") ? "sales" : "dispatcher";
      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: name },
      });
      if (createError) return reply({ error: createError.message }, 400);
      const { error: insertError } = await adminClient.from("profiles").upsert({
        id: created.user.id, full_name: name, role, is_active: true,
        commission_pct: Number(u.commissionPct || 0),
      });
      if (insertError) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return reply({ error: insertError.message }, 400);
      }
      return reply({ ok: true, userId: created.user.id });
    }

    if (action === "update") {
      const userId = String(body.userId || "");
      const updates = body.updates || {};
      if (!userId) return reply({ error: "User ID is required." }, 400);
      const profilePatch: Record<string, unknown> = {};
      if (updates.role !== undefined) {
        const v = String(updates.role).toLowerCase();
        profilePatch.role = v.includes("admin") ? "admin" : v.includes("sales") ? "sales" : "dispatcher";
      }
      if (updates.commissionPct !== undefined) profilePatch.commission_pct = Number(updates.commissionPct || 0);
      if (updates.isActive !== undefined) profilePatch.is_active = Boolean(updates.isActive);
      if (Object.keys(profilePatch).length) {
        const { error } = await adminClient.from("profiles").update(profilePatch).eq("id", userId);
        if (error) return reply({ error: error.message }, 400);
        if (updates.isActive !== undefined) {
          const { error: banError } = await adminClient.auth.admin.updateUserById(userId, {
            ban_duration: updates.isActive ? "none" : "876000h",
          });
          if (banError) return reply({ error: banError.message }, 400);
        }
      }
      if (updates.resetPassword) {
        if (String(updates.resetPassword).length < 8) return reply({ error: "Password must be at least 8 characters." }, 400);
        const { error } = await adminClient.auth.admin.updateUserById(userId, { password: String(updates.resetPassword) });
        if (error) return reply({ error: error.message }, 400);
      }
      return reply({ ok: true });
    }

    return reply({ error: "Unsupported action." }, 400);
  } catch (err) {
    return reply({ error: err instanceof Error ? err.message : "Unexpected server error." }, 500);
  }
});
