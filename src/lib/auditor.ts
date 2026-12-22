import type { AuditedLead, AuditIssue, LeadSeverity } from "@/types/lead";
import type { PlaceCandidate } from "@/lib/places";

const IGNORED_EMAIL_DOMAINS = [
  "example.com",
  "sentry.io",
  "wixpress.com",
  "squarespace.com",
  "wordpress.org",
  "w3.org",
  "googleapis.com",
  "schema.org",
  "cloudflare.com",
];

const SOCIAL_ONLY_HOSTS = [
  "facebook.com",
  "m.facebook.com",
  "instagram.com",
  "yelp.com",
  "linktr.ee",
  "business.site",
];

const FREE_SUBDOMAIN_HOSTS = [
  ".wixsite.com",
  ".weebly.com",
  ".wordpress.com",
  ".blogspot.com",
  ".godaddysites.com",
  ".square.site",
  ".carrd.co",
];

function classifySeverity(score: number): LeadSeverity {
  if (score >= 50) return "critical";
  if (score >= 25) return "warning";
  return "healthy";
}

function extractEmails(html: string): string[] {
  const found = new Set<string>();

  // 1. Check mailto: links first
  const mailtoRegex = /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi;
  for (const match of html.matchAll(mailtoRegex)) {
    found.add(match[1].toLowerCase());
  }

  // 2. Scan visible/general text for emails
  const emailRegex = /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g;
  for (const match of html.matchAll(emailRegex)) {
    const email = match[1].toLowerCase();
    if (
      email.endsWith(".png") ||
      email.endsWith(".jpg") ||
      email.endsWith(".jpeg") ||
      email.endsWith(".webp") ||
      email.endsWith(".svg") ||
      email.endsWith(".gif") ||
      email.endsWith(".css") ||
      email.endsWith(".js")
    ) {
      continue;
    }
    const domain = email.split("@")[1] ?? "";
    if (IGNORED_EMAIL_DOMAINS.some((blocked) => domain.includes(blocked))) {
      continue;
    }
    found.add(email);
  }

  return Array.from(found).slice(0, 5);
}

function extractSocialLinks(html: string): string[] {
  const links = new Set<string>();
  const regex =
    /https?:\/\/(?:www\.)?(?:instagram\.com|facebook\.com|tiktok\.com)\/[a-zA-Z0-9._\-\/]+/gi;
  for (const match of html.matchAll(regex)) {
    const cleaned = match[0].replace(/[)"'<>]+$/, "");
    if (!cleaned.includes("/sharer") && !cleaned.includes("/share.php")) {
      links.add(cleaned);
    }
  }
  return Array.from(links).slice(0, 4);
}

function findContactUrl(html: string, baseUrl: string): string | null {
  const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(linkRegex)) {
    const href = match[1];
    const text = match[2].toLowerCase();
    if (
      href &&
      !href.startsWith("mailto:") &&
      !href.startsWith("tel:") &&
      !href.startsWith("#") &&
      (href.toLowerCase().includes("contact") ||
        text.includes("contact") ||
        href.toLowerCase().includes("about"))
    ) {
      try {
        return new URL(href, baseUrl).toString();
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SiteLiftAuditBot/1.0; +https://sitelift.local)",
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMobilePageSpeed(url: string): Promise<number | null> {
  try {
    const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY;
    const keyParam = apiKey ? `&key=${encodeURIComponent(apiKey)}` : "";
    const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      url
    )}&strategy=mobile&category=performance${keyParam}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = (await res.json()) as {
      lighthouseResult?: { categories?: { performance?: { score?: number } } };
    };
    const score = data.lighthouseResult?.categories?.performance?.score;
    return typeof score === "number" ? Math.round(score * 100) : null;
  } catch {
    return null;
  }
}

export async function auditPlaceWebsite(
  place: PlaceCandidate,
  options: { includePageSpeed?: boolean } = {}
): Promise<AuditedLead> {
  const scannedAt = new Date().toISOString();
  const issues: AuditIssue[] = [];

  // Case 1: No website listed on Google Maps -> top-tier lead
  if (!place.website) {
    issues.push({
      code: "NO_WEBSITE",
      label: "No website listed on Google Maps",
      points: 95,
    });
    return {
      ...place,
      badScore: 95,
      severity: "critical",
      issues,
      scrapedEmails: [],
      socialLinks: [],
      responseTimeMs: null,
      mobileSpeedScore: null,
      httpStatus: null,
      scannedAt,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(
      place.website.startsWith("http") ? place.website : `https://${place.website}`
    );
  } catch {
    issues.push({
      code: "INVALID_URL",
      label: "Malformed website URL on Google listing",
      points: 85,
    });
    return {
      ...place,
      badScore: 85,
      severity: "critical",
      issues,
      scrapedEmails: [],
      socialLinks: [],
      responseTimeMs: null,
      mobileSpeedScore: null,
      httpStatus: null,
      scannedAt,
    };
  }

  const host = parsedUrl.hostname.toLowerCase();

  // Case 2: Using a social profile or Yelp as their "website"
  if (SOCIAL_ONLY_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    issues.push({
      code: "SOCIAL_ONLY",
      label: `Uses ${host} instead of an owned business website`,
      points: 75,
    });
    return {
      ...place,
      badScore: 75,
      severity: "critical",
      issues,
      scrapedEmails: [],
      socialLinks: [parsedUrl.toString()],
      responseTimeMs: null,
      mobileSpeedScore: null,
      httpStatus: null,
      scannedAt,
    };
  }

  // Case 3: Free subdomain site builder
  if (FREE_SUBDOMAIN_HOSTS.some((suffix) => host.endsWith(suffix))) {
    issues.push({
      code: "FREE_SUBDOMAIN",
      label: "Hosted on a free builder subdomain (no custom domain)",
      points: 35,
    });
  }

  // Protocol check before fetch
  if (parsedUrl.protocol === "http:") {
    issues.push({
      code: "NO_HTTPS",
      label: "Listing links to insecure HTTP (missing HTTPS)",
      points: 25,
    });
  }

  let html = "";
  let httpStatus: number | null = null;
  let responseTimeMs: number | null = null;
  let finalUrl = parsedUrl.toString();

  const startedAt = Date.now();
  try {
    const res = await fetchWithTimeout(parsedUrl.toString(), 6500);
    responseTimeMs = Date.now() - startedAt;
    httpStatus = res.status;
    finalUrl = res.url || parsedUrl.toString();

    if (finalUrl.startsWith("http://") && !issues.some((i) => i.code === "NO_HTTPS")) {
      issues.push({
        code: "NO_HTTPS",
        label: "Website does not redirect to HTTPS",
        points: 25,
      });
    }

    if (res.status >= 400) {
      issues.push({
        code: "HTTP_ERROR",
        label: `Website returned HTTP error ${res.status}`,
        points: 75,
      });
    } else {
      html = await res.text();
    }
  } catch {
    responseTimeMs = Date.now() - startedAt;
    issues.push({
      code: "UNREACHABLE",
      label: "Website timed out, SSL failed, or could not be reached",
      points: 80,
    });
  }

  let scrapedEmails: string[] = [];
  let socialLinks: string[] = [];

  if (html) {
    const lowerHtml = html.toLowerCase();

    // Slow response time check
    if (responseTimeMs !== null && responseTimeMs > 2500) {
      issues.push({
        code: "SLOW_TTFB",
        label: `Slow initial load (${(responseTimeMs / 1000).toFixed(1)}s response)`,
        points: 15,
      });
    }

    // Mobile viewport check
    if (!/<meta[^>]+name=["']viewport["']/i.test(html)) {
      issues.push({
        code: "NO_VIEWPORT",
        label: "Missing mobile viewport meta tag (not mobile-responsive)",
        points: 30,
      });
    }

    // Missing or generic <title>
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const titleText = titleMatch ? titleMatch[1].trim() : "";
    if (!titleText || titleText.length < 4 || /home|untitled|index/i.test(titleText)) {
      issues.push({
        code: "WEAK_TITLE",
        label: "Missing or generic page title (poor local SEO)",
        points: 10,
      });
    }

    // Missing meta description
    if (!/<meta[^>]+name=["']description["']/i.test(html)) {
      issues.push({
        code: "NO_META_DESC",
        label: "Missing meta description for Google search previews",
        points: 10,
      });
    }

    // Legacy table-based layout or deprecated tags
    if (
      /<marquee|<center|<font\s|<frameset/i.test(html) ||
      (lowerHtml.match(/<table/g)?.length ?? 0) >= 5
    ) {
      issues.push({
        code: "LEGACY_HTML",
        label: "Outdated HTML layout / deprecated tags detected",
        points: 25,
      });
    }

    // Outdated copyright year check
    const currentYear = new Date().getFullYear();
    const copyrightMatches = Array.from(
      html.matchAll(/(?:©|&copy;|copyright)[^\d]{0,12}(20\d{2})/gi)
    ).map((m) => parseInt(m[1], 10));
    if (copyrightMatches.length > 0) {
      const latestYear = Math.max(...copyrightMatches);
      if (latestYear <= currentYear - 3) {
        issues.push({
          code: "STALE_COPYRIGHT",
          label: `Outdated copyright notice (${latestYear})`,
          points: 15,
        });
      }
    }

    // Thin content / parked page check
    const textOnly = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (
      textOnly.length < 250 ||
      /coming soon|under construction|domain for sale|parked free/i.test(textOnly)
    ) {
      issues.push({
        code: "THIN_OR_PARKED",
        label: "Very little content or under-construction / parked page",
        points: 45,
      });
    }

    // Scrape emails & social links from homepage
    scrapedEmails = extractEmails(html);
    socialLinks = extractSocialLinks(html);

    // If no email found on homepage, quickly check /contact page
    if (scrapedEmails.length === 0) {
      const contactUrl = findContactUrl(html, finalUrl);
      if (contactUrl) {
        try {
          const contactRes = await fetchWithTimeout(contactUrl, 4000);
          if (contactRes.ok) {
            const contactHtml = await contactRes.text();
            scrapedEmails = extractEmails(contactHtml);
            if (socialLinks.length === 0) {
              socialLinks = extractSocialLinks(contactHtml);
            }
          }
        } catch {
          // Ignore contact page errors
        }
      }
    }
  }

  // Optional Google PageSpeed Insights check
  let mobileSpeedScore: number | null = null;
  if (options.includePageSpeed && httpStatus && httpStatus < 400) {
    mobileSpeedScore = await fetchMobilePageSpeed(finalUrl);
    if (mobileSpeedScore !== null && mobileSpeedScore < 50) {
      issues.push({
        code: "LOW_PAGESPEED",
        label: `Poor Google Mobile PageSpeed score (${mobileSpeedScore}/100)`,
        points: 25,
      });
    } else if (mobileSpeedScore !== null && mobileSpeedScore < 70) {
      issues.push({
        code: "MED_PAGESPEED",
        label: `Below-average Mobile PageSpeed score (${mobileSpeedScore}/100)`,
        points: 10,
      });
    }
  }

  const totalPoints = Math.min(
    100,
    issues.reduce((sum, issue) => sum + issue.points, 0)
  );

  return {
    ...place,
    badScore: totalPoints,
    severity: classifySeverity(totalPoints),
    issues,
    scrapedEmails,
    socialLinks,
    responseTimeMs,
    mobileSpeedScore,
    httpStatus,
    scannedAt,
  };
}
