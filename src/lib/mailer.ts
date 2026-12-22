import { Resend } from "resend";
import type { AuditedLead } from "@/types/lead";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildLeadDigestHtml(params: {
  locationLabel: string;
  category: string;
  leads: AuditedLead[];
}): string {
  const { locationLabel, category, leads } = params;
  const rows = leads
    .map((lead) => {
      const badgeColor =
        lead.severity === "critical"
          ? "#dc2626"
          : lead.severity === "warning"
          ? "#d97706"
          : "#16a34a";

      const issuesHtml = lead.issues
        .map((i) => `<li style="margin:2px 0;">${escapeHtml(i.label)} (+${i.points})</li>`)
        .join("");

      const websiteHtml = lead.website
        ? `<a href="${escapeHtml(lead.website)}" style="color:#2563eb;">${escapeHtml(
            lead.website
          )}</a>`
        : `<strong style="color:#dc2626;">No Website Listed</strong>`;

      const emailsHtml =
        lead.scrapedEmails.length > 0
          ? lead.scrapedEmails
              .map((e) => `<a href="mailto:${escapeHtml(e)}" style="color:#2563eb;">${escapeHtml(e)}</a>`)
              .join(", ")
          : `<span style="color:#6b7280;">Not found on site</span>`;

      const socialsHtml =
        lead.socialLinks.length > 0
          ? `<div style="margin-top:4px;"><strong>Socials:</strong> ${lead.socialLinks
              .map(
                (s) =>
                  `<a href="${escapeHtml(s)}" style="color:#2563eb;margin-right:8px;">${escapeHtml(
                    s.replace(/^https?:\/\/(www\.)?/, "")
                  )}</a>`
              )
              .join("")}</div>`
          : "";

      const ratingText =
        lead.rating !== null
          ? `${lead.rating.toFixed(1)} ★ (${lead.reviewCount ?? 0} reviews)`
          : "No rating";

      return `
        <div style="border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin-bottom:14px;background:#ffffff;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <h3 style="margin:0;font-size:16px;color:#111827;">${escapeHtml(lead.name)}</h3>
            <span style="background:${badgeColor};color:#ffffff;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;">
              Bad Score: ${lead.badScore}/100
            </span>
          </div>
          <div style="font-size:13px;color:#4b5563;margin-bottom:10px;">
            ${escapeHtml(lead.category)} &middot; ${escapeHtml(ratingText)}
          </div>
          <div style="font-size:13px;color:#1f2937;line-height:1.6;">
            <div><strong>Address:</strong> ${escapeHtml(lead.address)} (<a href="${escapeHtml(
        lead.googleMapsUrl
      )}" style="color:#2563eb;">Open in Google Maps</a>)</div>
            <div><strong>Phone:</strong> ${
              lead.phone
                ? `<a href="tel:${escapeHtml(lead.phone)}" style="color:#2563eb;">${escapeHtml(
                    lead.phone
                  )}</a>`
                : "Not listed"
            }</div>
            <div><strong>Scraped Email(s):</strong> ${emailsHtml}</div>
            <div><strong>Current Website:</strong> ${websiteHtml}</div>
            ${socialsHtml}
          </div>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid #f3f4f6;font-size:13px;">
            <strong style="color:#111827;">Issues Detected:</strong>
            <ul style="margin:6px 0 0 18px;padding:0;color:#374151;">
              ${issuesHtml || "<li>Minor optimization opportunities</li>"}
            </ul>
          </div>
        </div>
      `;
    })
    .join("");

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:680px;margin:0 auto;padding:24px;background:#f9fafb;color:#111827;">
      <div style="margin-bottom:20px;">
        <h2 style="margin:0 0 4px 0;font-size:22px;color:#0f172a;">SiteLift Lead Alert</h2>
        <p style="margin:0;font-size:14px;color:#475569;">
          Found <strong>${leads.length}</strong> local business${
    leads.length === 1 ? "" : "es"
  } needing a website upgrade for <strong>${escapeHtml(category)}</strong> near <strong>${escapeHtml(
    locationLabel
  )}</strong>.
        </p>
      </div>
      ${rows}
      <p style="font-size:12px;color:#94a3b8;text-align:center;margin-top:24px;">
        Sent automatically by SiteLift &middot; Ready for you to redesign &amp; pitch.
      </p>
    </div>
  `;
}

export async function sendLeadDigestEmail(params: {
  to?: string;
  locationLabel: string;
  category: string;
  leads: AuditedLead[];
}): Promise<{ sent: boolean; message: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = params.to?.trim() || process.env.ALERT_TO_EMAIL?.trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || "SiteLift Alerts <onboarding@resend.dev>";

  if (!apiKey) {
    return {
      sent: false,
      message: "RESEND_API_KEY is not set. Skipped sending email.",
    };
  }
  if (!toEmail) {
    return {
      sent: false,
      message: "ALERT_TO_EMAIL is not set. Enter your email in the UI or .env.local.",
    };
  }
  if (params.leads.length === 0) {
    return {
      sent: false,
      message: "No bad-site leads matched your threshold, so no email was sent.",
    };
  }

  const resend = new Resend(apiKey);
  const subject = `[SiteLift] ${params.leads.length} Bad Website Lead${
    params.leads.length === 1 ? "" : "s"
  } — ${params.category} (${params.locationLabel})`;

  const html = buildLeadDigestHtml({
    locationLabel: params.locationLabel,
    category: params.category,
    leads: params.leads,
  });

  const { error } = await resend.emails.send({
    from: fromEmail,
    to: [toEmail],
    subject,
    html,
  });

  if (error) {
    return {
      sent: false,
      message: `Resend failed: ${error.message}`,
    };
  }

  return {
    sent: true,
    message: `Emailed ${params.leads.length} lead(s) to ${toEmail}.`,
  };
}
