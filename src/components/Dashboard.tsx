"use client";

import { useState, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  Search,
  Mail,
  MapPin,
  Globe,
  Phone,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { AuditedLead, ScanResponsePayload } from "@/types/lead";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
      Loading interactive map...
    </div>
  ),
});

const CATEGORY_PRESETS = [
  "coffee shop",
  "bakery",
  "local restaurant",
  "hvac contractor",
  "electrician",
  "landscaper",
  "auto detailing",
];

export default function Dashboard() {
  const [location, setLocation] = useState("Cincinnati, OH");
  const [category, setCategory] = useState("coffee shop");
  const [radiusMeters, setRadiusMeters] = useState(8000);
  const [minBadScore, setMinBadScore] = useState(35);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [autoEmail, setAutoEmail] = useState(true);
  const [includePageSpeed, setIncludePageSpeed] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendingAll, setSendingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [scanResult, setScanResult] = useState<ScanResponsePayload | null>(null);
  const [selectedLead, setSelectedLead] = useState<AuditedLead | null>(null);
  const [onlyBadLeads, setOnlyBadLeads] = useState(false);

  const visibleLeads = useMemo(() => {
    if (!scanResult) return [];
    return onlyBadLeads
      ? scanResult.leads.filter((l) => l.badScore >= minBadScore)
      : scanResult.leads;
  }, [scanResult, onlyBadLeads, minBadScore]);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setScanning(true);
    setError(null);
    setStatusBanner(null);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          location,
          category,
          radiusMeters,
          minBadScore,
          includePageSpeed,
          autoEmail,
          recipientEmail: recipientEmail || undefined,
          demoMode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Scan failed.");
      }

      const typed = data as ScanResponsePayload;
      setScanResult(typed);
      setSelectedLead(typed.leads[0] ?? null);
      if (typed.emailMessage) {
        setStatusBanner(typed.emailMessage);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setScanning(false);
    }
  }

  async function emailLeads(leadsToSend: AuditedLead[], singlePlaceId?: string) {
    setError(null);
    setStatusBanner(null);
    if (singlePlaceId) setSendingId(singlePlaceId);
    else setSendingAll(true);

    try {
      const res = await fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: recipientEmail || undefined,
          locationLabel: scanResult?.center.label || location,
          category,
          leads: leadsToSend,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send email.");
      }
      setStatusBanner(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setSendingId(null);
      setSendingAll(false);
    }
  }

  const badLeads = useMemo(
    () => (scanResult ? scanResult.leads.filter((l) => l.badScore >= minBadScore) : []),
    [scanResult, minBadScore]
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white font-bold">
              SL
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">SiteLift</h1>
              <p className="text-xs text-slate-500">
                Map weak local business websites &amp; email yourself ready-to-pitch leads
              </p>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            Demo Mode
          </label>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Search & Filter Form */}
        <form
          onSubmit={handleScan}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Area / City / ZIP
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Cincinnati, OH"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Business Type
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="coffee shop"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Radius
              </label>
              <select
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value={3000}>3 km (~2 mi)</option>
                <option value={8000}>8 km (~5 mi)</option>
                <option value={16000}>16 km (~10 mi)</option>
                <option value={32000}>32 km (~20 mi)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Alert Email (You)
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="Uses ALERT_TO_EMAIL"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex items-end md:col-span-2">
              <button
                type="submit"
                disabled={scanning}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Scanning...
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    Scan Area
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Preset pills & options */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1">Quick niches:</span>
              {CATEGORY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCategory(preset)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    category === preset
                      ? "bg-blue-100 text-blue-700"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <label className="flex items-center gap-1.5">
                Min Bad Score:
                <input
                  type="number"
                  min={10}
                  max={95}
                  value={minBadScore}
                  onChange={(e) => setMinBadScore(Number(e.target.value))}
                  className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-xs"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoEmail}
                  onChange={(e) => setAutoEmail(e.target.checked)}
                />
                Auto-email me bad sites
              </label>

              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includePageSpeed}
                  onChange={(e) => setIncludePageSpeed(e.target.checked)}
                />
                Include PageSpeed (slower)
              </label>
            </div>
          </div>
        </form>

        {/* Alerts */}
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {statusBanner && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
        )}

        {/* Map + Results Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Map Column */}
          <div className="lg:col-span-7">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
                  High Priority (50+)
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Needs Work (25-49)
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" />
                  Healthy (&lt;25)
                </span>
              </div>

              {scanResult && (
                <span className="text-xs font-medium text-slate-500">
                  {scanResult.badLeadsCount} bad site{scanResult.badLeadsCount === 1 ? "" : "s"} out
                  of {scanResult.totalScanned} scanned
                </span>
              )}
            </div>

            <MapView
              center={scanResult?.center ?? { lat: 39.1031, lng: -84.512 }}
              leads={visibleLeads}
              selectedPlaceId={selectedLead?.placeId ?? null}
              onSelectLead={(lead) => setSelectedLead(lead)}
            />
          </div>

          {/* Lead List Column */}
          <div className="lg:col-span-5">
            <div className="mb-2 flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={onlyBadLeads}
                  onChange={(e) => setOnlyBadLeads(e.target.checked)}
                />
                Show bad sites only (&ge; {minBadScore})
              </label>

              {badLeads.length > 0 && (
                <button
                  type="button"
                  disabled={sendingAll}
                  onClick={() => emailLeads(badLeads)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {sendingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  Email All {badLeads.length} Bad Leads
                </button>
              )}
            </div>

            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {!scanResult && (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                  Enter your area and a business category, then click <strong>Scan Area</strong> to
                  find businesses with weak or missing websites.
                </div>
              )}

              {visibleLeads.map((lead) => {
                const isSelected = selectedLead?.placeId === lead.placeId;
                const badgeClass =
                  lead.severity === "critical"
                    ? "bg-red-100 text-red-700"
                    : lead.severity === "warning"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-green-100 text-green-700";

                return (
                  <div
                    key={lead.placeId}
                    onClick={() => setSelectedLead(lead)}
                    className={`cursor-pointer rounded-xl border bg-white p-4 transition ${
                      isSelected
                        ? "border-blue-500 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-slate-900">{lead.name}</h3>
                        <p className="text-xs text-slate-500">
                          {lead.category}
                          {lead.rating !== null &&
                            ` · ${lead.rating.toFixed(1)} ★ (${lead.reviewCount ?? 0})`}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClass}`}
                      >
                        Score {lead.badScore}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                      <div className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{lead.address}</span>
                      </div>
                      {lead.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <a
                            href={`tel:${lead.phone}`}
                            className="text-blue-600 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {lead.phone}
                          </a>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {lead.website ? (
                          <a
                            href={lead.website}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate text-blue-600 hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {lead.website}
                          </a>
                        ) : (
                          <span className="font-semibold text-red-600">No Website Listed</span>
                        )}
                      </div>
                      {lead.scrapedEmails.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{lead.scrapedEmails.join(", ")}</span>
                        </div>
                      )}
                    </div>

                    {lead.issues.length > 0 && (
                      <ul className="mt-2.5 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-700">
                        {lead.issues.map((issue) => (
                          <li key={issue.code} className="flex items-center justify-between gap-2">
                            <span>• {issue.label}</span>
                            <span className="font-mono text-[11px] text-slate-400">
                              +{issue.points}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <a
                        href={lead.googleMapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-600"
                      >
                        Google Maps
                        <ExternalLink className="h-3 w-3" />
                      </a>

                      <button
                        type="button"
                        disabled={sendingId === lead.placeId}
                        onClick={(e) => {
                          e.stopPropagation();
                          emailLeads([lead], lead.placeId);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-60"
                      >
                        {sendingId === lead.placeId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Mail className="h-3 w-3" />
                        )}
                        Email Me This Lead
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
