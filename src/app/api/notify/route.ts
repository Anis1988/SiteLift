import { NextRequest, NextResponse } from "next/server";
import { sendLeadDigestEmail } from "@/lib/mailer";
import { saveLeadsToSupabase } from "@/lib/supabase";
import type { AuditedLead } from "@/types/lead";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      to?: string;
      locationLabel?: string;
      category?: string;
      leads?: AuditedLead[];
    };

    const leads = body.leads ?? [];
    if (!Array.isArray(leads) || leads.length === 0) {
      return NextResponse.json(
        { error: "Provide at least one lead to email." },
        { status: 400 }
      );
    }

    const result = await sendLeadDigestEmail({
      to: body.to,
      locationLabel: body.locationLabel || "Selected Area",
      category: body.category || "Local Businesses",
      leads,
    });

    if (!result.sent) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    const emailedIds = new Set(leads.map((l) => l.placeId));
    await saveLeadsToSupabase(leads, emailedIds);

    return NextResponse.json({ sent: true, message: result.message });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
