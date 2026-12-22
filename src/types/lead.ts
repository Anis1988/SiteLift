export type LeadSeverity = "critical" | "warning" | "healthy";

export interface AuditIssue {
  code: string;
  label: string;
  points: number;
}

export interface AuditedLead {
  placeId: string;
  name: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  website: string | null;
  googleMapsUrl: string;
  rating: number | null;
  reviewCount: number | null;
  badScore: number; // 0 (great) to 100 (terrible / no website)
  severity: LeadSeverity;
  issues: AuditIssue[];
  scrapedEmails: string[];
  socialLinks: string[];
  responseTimeMs: number | null;
  mobileSpeedScore: number | null;
  httpStatus: number | null;
  scannedAt: string;
}

export interface ScanRequestPayload {
  location: string;
  category: string;
  radiusMeters?: number;
  maxResults?: number;
  minBadScore?: number;
  includePageSpeed?: boolean;
  autoEmail?: boolean;
  recipientEmail?: string;
  demoMode?: boolean;
}

export interface ScanResponsePayload {
  center: { lat: number; lng: number; label: string };
  totalScanned: number;
  badLeadsCount: number;
  leads: AuditedLead[];
  emailSent: boolean;
  emailMessage?: string;
  savedToDatabase?: boolean;
  usedDemoMode?: boolean;
}
