import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditedLead } from "@/types/lead";

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
}

/**
 * Returns place_ids that have already been emailed so cron scans never spam you twice.
 */
export async function getAlreadyEmailedPlaceIds(placeIds: string[]): Promise<Set<string>> {
  const supabase = getSupabaseAdmin();
  if (!supabase || placeIds.length === 0) return new Set();

  const { data, error } = await supabase
    .from("sitelift_leads")
    .select("place_id")
    .in("place_id", placeIds)
    .not("emailed_at", "is", null);

  if (error || !data) return new Set();
  return new Set(data.map((row) => row.place_id as string));
}

/**
 * Upserts scanned leads into Supabase if configured.
 */
export async function saveLeadsToSupabase(
  leads: AuditedLead[],
  markAsEmailedIds: Set<string>
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase || leads.length === 0) return false;

  const now = new Date().toISOString();
  const rows = leads.map((lead) => ({
    place_id: lead.placeId,
    name: lead.name,
    category: lead.category,
    address: lead.address,
    lat: lead.lat,
    lng: lead.lng,
    phone: lead.phone,
    website: lead.website,
    google_maps_url: lead.googleMapsUrl,
    rating: lead.rating,
    review_count: lead.reviewCount,
    bad_score: lead.badScore,
    severity: lead.severity,
    issues: lead.issues,
    scraped_emails: lead.scrapedEmails,
    social_links: lead.socialLinks,
    mobile_speed_score: lead.mobileSpeedScore,
    ...(markAsEmailedIds.has(lead.placeId) ? { emailed_at: now } : {}),
    updated_at: now,
  }));

  const { error } = await supabase
    .from("sitelift_leads")
    .upsert(rows, { onConflict: "place_id" });

  return !error;
}
