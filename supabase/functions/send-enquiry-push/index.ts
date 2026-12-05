import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

// Called by a database trigger when a new website enquiry arrives. Pings every owner's subscribed phone.
Deno.serve(async (req: Request) => {
  try {
    const pushSecret = Deno.env.get("PUSH_SECRET");
    if (!pushSecret || req.headers.get("x-push-secret") !== pushSecret) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
    }

    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "https://tradeflow-seven-nu.vercel.app";
    if (!vapidPublicKey || !vapidPrivateKey) {
      return new Response(JSON.stringify({ skipped: "not_configured" }), { status: 200 });
    }
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const body = await req.json().catch(() => ({}));
    const enquiryId = body?.enquiry_id;
    if (!enquiryId) return new Response(JSON.stringify({ error: "missing params" }), { status: 400 });

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: enquiry } = await admin
      .from("enquiries")
      .select("business_id, name, service, suburb")
      .eq("id", enquiryId)
      .maybeSingle();
    if (!enquiry) return new Response(JSON.stringify({ sent: 0 }), { status: 200 });

    const { data: owners } = await admin
      .from("business_memberships")
      .select("person_id")
      .eq("business_id", enquiry.business_id)
      .eq("role", "owner");
    const ownerIds = (owners ?? []).map((o: { person_id: string }) => o.person_id);
    if (ownerIds.length === 0) return new Response(JSON.stringify({ sent: 0 }), { status: 200 });

    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("employee_id", ownerIds);
    if (!subs || subs.length === 0) return new Response(JSON.stringify({ sent: 0 }), { status: 200 });

    const details = [enquiry.service, enquiry.suburb].filter(Boolean).join(" · ");
    const payload = JSON.stringify({
      title: "New quote request",
      body: details ? `${enquiry.name} — ${details}` : enquiry.name,
      url: "/enquiries",
    });

    let sent = 0;
    for (const sub of subs) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
        sent++;
      } catch (e) {
        console.error("push send failed", sub.id, e);
        const statusCode = (e as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
    }
    return new Response(JSON.stringify({ sent }), { status: 200 });
  } catch (e) {
    console.error("send-enquiry-push error", e);
    return new Response(JSON.stringify({ error: "unexpected_error" }), { status: 500 });
  }
});
