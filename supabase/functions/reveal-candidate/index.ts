import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { ALLOW_ORIGIN } from "../_shared/cors.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOW_ORIGIN,
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1. Verify the caller via the Bearer token.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ error: "Unauthorized" }, 401);
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const anonClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await anonClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return json({ error: "Unauthorized" }, 401);
    }

    const callerUserId = claimsData.claims.sub;

    // 2. Caller must be an active client_users row.
    const { data: clientUser, error: clientUserError } = await supabaseAdmin
      .from("client_users")
      .select("id, client_organization_id, is_active")
      .eq("user_id", callerUserId)
      .maybeSingle();

    if (clientUserError || !clientUser || !clientUser.is_active) {
      return json({ error: "Not an active client user" }, 403);
    }

    const clientOrganizationId = clientUser.client_organization_id;

    // 3. The org's subscription must be active and not expired.
    const { data: org, error: orgError } = await supabaseAdmin
      .from("client_organizations")
      .select("id, subscription_status, expires_at, credits_remaining")
      .eq("id", clientOrganizationId)
      .maybeSingle();

    if (orgError || !org) {
      return json(
        { error: "Subscription inactive or expired", error_code: "subscription_expired" },
        403
      );
    }

    const now = new Date();
    const isExpired = !!org.expires_at && new Date(org.expires_at) <= now;
    if (org.subscription_status !== "active" || isExpired) {
      return json(
        { error: "Subscription inactive or expired", error_code: "subscription_expired" },
        403
      );
    }

    // 4. Parse + validate the request body.
    let body: { applicant_id?: unknown } = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const applicantId = body.applicant_id;
    if (typeof applicantId !== "string" || applicantId.trim().length === 0) {
      return json({ error: "applicant_id is required" }, 400);
    }

    // Make sure the applicant actually exists before doing anything else --
    // avoids inserting a candidate_reveals row / burning a credit for a
    // bogus id, and gives us the row we need to return in step 7.
    const { data: applicant, error: applicantError } = await supabaseAdmin
      .from("applicants")
      .select("id, full_name, phone, email, desired_position, resume_url")
      .eq("id", applicantId)
      .maybeSingle();

    if (applicantError || !applicant) {
      return json({ error: "Applicant not found" }, 404);
    }

    // 5. Has this org already revealed this applicant? If so, it's a free
    // re-fetch -- no credit is charged twice for the same applicant.
    const { data: existingReveal, error: existingRevealError } = await supabaseAdmin
      .from("candidate_reveals")
      .select("id")
      .eq("client_organization_id", clientOrganizationId)
      .eq("applicant_id", applicantId)
      .maybeSingle();

    if (existingRevealError) {
      console.error("reveal-candidate:", existingRevealError);
      return json({ error: "Request failed" }, 500);
    }

    let creditsRemaining = org.credits_remaining ?? 0;

    if (!existingReveal) {
      // 6. Not revealed yet -- this reveal must consume one credit.
      if (creditsRemaining <= 0) {
        return json({ error: "No credits remaining", error_code: "no_credits_remaining" }, 402);
      }

      // Insert the reveal row first (unique on (client_organization_id,
      // applicant_id) protects against double-inserts from a concurrent
      // request for the same applicant).
      const { error: insertError } = await supabaseAdmin
        .from("candidate_reveals")
        .insert({
          client_organization_id: clientOrganizationId,
          applicant_id: applicantId,
          revealed_by: callerUserId,
        });

      if (insertError) {
        // Unique violation means a concurrent request already revealed this
        // applicant for this org -- treat it as the free-re-fetch path.
        if (insertError.code === "23505") {
          const { data: orgAfterRace } = await supabaseAdmin
            .from("client_organizations")
            .select("credits_remaining")
            .eq("id", clientOrganizationId)
            .maybeSingle();
          creditsRemaining = orgAfterRace?.credits_remaining ?? creditsRemaining;
        } else {
          console.error("reveal-candidate:", insertError);
          return json({ error: "Request failed" }, 500);
        }
      } else {
        // consume_client_credit subtracts inside the database
        // (credits_remaining = credits_remaining - 1), so concurrent reveals
        // each pay their own credit instead of all writing the same
        // "balance read earlier minus one".
        const { data: newBalance, error: decrementError } = await supabaseAdmin.rpc("consume_client_credit", {
          _org_id: clientOrganizationId,
        });
        const decremented = typeof newBalance === "number" ? { credits_remaining: newBalance } : null;

        if (decrementError) {
          // Roll back the reveal we just inserted -- we couldn't charge for it.
          await supabaseAdmin
            .from("candidate_reveals")
            .delete()
            .eq("client_organization_id", clientOrganizationId)
            .eq("applicant_id", applicantId);
          console.error("reveal-candidate:", decrementError);
          return json({ error: "Request failed" }, 500);
        }

        if (!decremented) {
          // Lost the race: credits hit 0 between our read and this UPDATE.
          // Roll back the reveal insert so the applicant isn't unlocked for
          // free, and report no credits remaining.
          await supabaseAdmin
            .from("candidate_reveals")
            .delete()
            .eq("client_organization_id", clientOrganizationId)
            .eq("applicant_id", applicantId);
          return json({ error: "No credits remaining", error_code: "no_credits_remaining" }, 402);
        }

        creditsRemaining = decremented.credits_remaining;
      }
    }

    // 7. Résumé access is bundled into the same credit as phone/email --
    // there's no separate charge for it. resume_url is a private path in
    // the "resumes" storage bucket (except legacy/imported rows that are
    // already a full http(s)/data URL), so mint a short-lived signed URL
    // here rather than ever handing the client org the raw path.
    let resumeUrl: string | null = null;
    const rawResumePath = applicant.resume_url as string | null;
    if (rawResumePath) {
      if (rawResumePath.startsWith("http") || rawResumePath.startsWith("data:")) {
        resumeUrl = rawResumePath;
      } else {
        const { data: signed } = await supabaseAdmin.storage
          .from("resumes")
          .createSignedUrl(rawResumePath, 3600);
        resumeUrl = signed?.signedUrl ?? null;
      }
    }

    // 8. Return the applicant's real contact details.
    return json({
      phone: applicant.phone,
      email: applicant.email,
      full_name: applicant.full_name,
      desired_position: applicant.desired_position,
      resume_url: resumeUrl,
      credits_remaining: creditsRemaining,
    });
  } catch (e) {
    console.error("reveal-candidate:", e);
    return json({ error: "Request failed" }, 500);
  }
});
