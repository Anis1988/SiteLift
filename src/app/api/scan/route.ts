import { NextRequest, NextResponse } from "next/server";
import { geocodeLocation, searchLocalPlaces } from "@/lib/places";
import { auditPlaceWebsite } from "@/lib/auditor";
import { sendLeadDigestEmail } from "@/lib/mailer";
import { saveLeadsToSupabase } from "@/lib/supabase";
import { DEMO_CENTER, getDemoLeads } from "@/lib/demo-data";
import type { ScanRequestPayload, ScanResponsePayload } from "@/types/lead";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ScanRequestPayload;
    const location = (body.location || "").trim();
    const category = (body.category || "coffee shop").trim();
    const radiusMeters = Number(body.radiusMeters) || 8000;
    const maxResults = Math.min(Math.max(Number(body.maxResults) || 12, 1), 20);
    const minBadScore = Number(body.minBadScore ?? 35);
    const includePageSpeed = Boolean(body.includePageSpeed);
    const autoEmail = Boolean(body.autoEmail);
    const recipientEmail = body.recipientEmail?.trim();
    const useDemo = Boolean(body.demoMode) || !process.env.GOOGLE_PLACES_API_KEY;

    if (!location && !useDemo) {
      return NextResponse.json(
        { error: "Please enter a city, ZIP code, or lat,lng coordinates." },
        { status: 400 }
      );
    }

    if (useDemo) {
      const demoLeads = getDemoLeads(category).sort((a, b) => b.badScore - a.badScore);
      const badLeads = demoLeads.filter((l) => l.badScore >= minBadScore);

      let emailSent = false;
      let emailMessage =
        "Running in Demo Mode (no GOOGLE_PLACES_API_KEY found). Add your key in .env.local for live Google Maps scans.";

      if (autoEmail && badLeads.length > 0 && process.env.RESEND_API_KEY) {
        const emailResult = await sendLeadDigestEmail({
          to: recipientEmail,
          locationLabel: location || DEMO_CENTER.label,
          category,
          leads: badLeads,
        });
        emailSent = emailResult.sent;
        emailMessage = emailResult.message;
      }

      const payload: ScanResponsePayload = {
        center: DEMO_CENTER,
        totalScanned: demoLeads.length,
        badLeadsCount: badLeads.length,
        leads: demoLeads,
        emailSent,
        emailMessage,
        usedDemoMode: true,
      };
      return NextResponse.json(payload);
    }

    const center = await geocodeLocation(location);
    const candidates = await searchLocalPlaces({
      category,
      center,
      radiusMeters,
      maxResults,
    });

    // Audit websites concurrently (bounded cleanly by maxResults <= 20)
    const auditedLeads = await Promise.all(
      candidates.map((place) => auditPlaceWebsite(place, { includePageSpeed }))
    );

    auditedLeads.sort((a, b) => b.badScore - a.badScore);
    const badLeads = auditedLeads.filter((l) => l.badScore >= minBadScore);

    let emailSent = false;
    let emailMessage: string | undefined;
    const emailedIds = new Set<string>();

    if (autoEmail) {
      const emailResult = await sendLeadDigestEmail({
        to: recipientEmail,
        locationLabel: center.label,
        category,
        leads: badLeads,
      });
      emailSent = emailResult.sent;
      emailMessage = emailResult.message;
      if (emailSent) {
        badLeads.forEach((l) => emailedIds.add(l.placeId));
      }
    }

    const savedToDatabase = await saveLeadsToSupabase(auditedLeads, emailedIds);

    const response: ScanResponsePayload = {
      center,
      totalScanned: auditedLeads.length,
      badLeadsCount: badLeads.length,
      leads: auditedLeads,
      emailSent,
      emailMessage,
      savedToDatabase,
      usedDemoMode: false,
    };

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected scan error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
