import { NextRequest, NextResponse } from "next/server";
import { geocodeLocation, searchLocalPlaces } from "@/lib/places";
import { auditPlaceWebsite } from "@/lib/auditor";
import { sendLeadDigestEmail } from "@/lib/mailer";
import { getAlreadyEmailedPlaceIds, saveLeadsToSupabase } from "@/lib/supabase";
import type { AuditedLead } from "@/types/lead";

export const maxDuration = 60;

/**
 * Scheduled Vercel Cron handler (configured in vercel.json).
 * Scans your configured area/categories, filters out already-emailed leads (if Supabase is configured),
 * and emails you a fresh digest of bad websites to rebuild.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const location = process.env.DEFAULT_SCAN_LOCATION || "Cincinnati, OH";
    const categories = (process.env.DEFAULT_SCAN_CATEGORIES || "coffee shop,local restaurant")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const radiusMeters = Number(process.env.DEFAULT_SCAN_RADIUS_M || 8000);
    const minBadScore = Number(process.env.MIN_BAD_SCORE || 35);

    const center = await geocodeLocation(location);
    const allAudited: AuditedLead[] = [];
    const seenPlaceIds = new Set<string>();

    for (const category of categories) {
      const places = await searchLocalPlaces({
        category,
        center,
        radiusMeters,
        maxResults: 10,
      });

      const uniquePlaces = places.filter((p) => {
        if (seenPlaceIds.has(p.placeId)) return false;
        seenPlaceIds.add(p.placeId);
        return true;
      });

      const audited = await Promise.all(
        uniquePlaces.map((place) => auditPlaceWebsite(place, { includePageSpeed: false }))
      );
      allAudited.push(...audited);
    }

    const badLeads = allAudited
      .filter((l) => l.badScore >= minBadScore)
      .sort((a, b) => b.badScore - a.badScore);

    // Deduplicate against previously emailed leads in Supabase (if configured)
    const alreadyEmailed = await getAlreadyEmailedPlaceIds(badLeads.map((l) => l.placeId));
    const freshBadLeads = badLeads.filter((l) => !alreadyEmailed.has(l.placeId));

    const emailResult = await sendLeadDigestEmail({
      locationLabel: center.label,
      category: categories.join(", "),
      leads: freshBadLeads,
    });

    const emailedIds = new Set(
      emailResult.sent ? freshBadLeads.map((l) => l.placeId) : []
    );
    await saveLeadsToSupabase(allAudited, emailedIds);

    return NextResponse.json({
      ok: true,
      location: center.label,
      categories,
      totalScanned: allAudited.length,
      freshBadLeads: freshBadLeads.length,
      emailResult,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cron scan failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
