# SiteLift

**SiteLift** is a focused Next.js (App Router) + Vercel app with one job: scan local businesses on a map, score their websites for obvious quality issues (missing site, no HTTPS, not mobile-friendly, slow/broken, free subdomain, outdated copyright), scrape public contact info, and email **you** a clean lead dossier so you can build an upgraded version and pitch the owner.

---

## Features

- **Interactive Map Radar (Leaflet + OpenStreetMap):** Color-coded pins (`Red` = 50+ high-priority lead, `Amber` = 25–49 needs work, `Green` = <25 healthy).
- **Automated Website Quality Auditor:** Flags missing websites, social-only links (Facebook/Instagram instead of a real site), HTTP-only, missing mobile viewport, slow response times, legacy HTML, outdated copyright years, parked pages, and optional Google Mobile PageSpeed scores.
- **Contact Extraction:** Pulls phone, street address, Google Maps link, rating/reviews, plus scrapes public email addresses and social profiles from the business homepage and `/contact` page.
- **Self-Notification Emails (Resend):** Sends a clean HTML digest directly to your inbox (either automatically on scan, on-demand per lead, or on a schedule via Vercel Cron).
- **Optional Supabase Deduplication:** Run `supabase/schema.sql` and add your Supabase env vars so scheduled scans never email you the same business twice. Without Supabase, SiteLift still works cleanly in stateless mode.
- **Built-in Demo Mode:** Preview the map, audit scoring, and dashboard immediately before adding API keys.

---

## Quick Start (Local)

```bash
unzip sitelift.zip
cd sitelift
npm install
cp .env.example .env.local
```

Fill in your keys in `.env.local`:
1. `GOOGLE_PLACES_API_KEY` — Create a key in Google Cloud Console and enable **Places API (New)**.
2. `RESEND_API_KEY` — Create a free key at [resend.com](https://resend.com).
3. `ALERT_TO_EMAIL` — Your own email address where SiteLift should send leads.

Run locally:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Moving to GitHub & Deploying to Vercel Later

Once your GitHub account is ready:

```bash
cd sitelift
git init
git add .
git commit -m "Initial commit: SiteLift MVP"
git branch -M main
git remote add origin https://github.com/<your-username>/sitelift.git
git push -u origin main
```

Then in **Vercel**:
1. Click **Add New Project** → Import your `sitelift` repository.
2. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. Click **Deploy**.
4. *(Optional)* To enable automatic twice-weekly email digests (Mondays & Thursdays at 13:00 UTC via `vercel.json`), set `CRON_SECRET`, `DEFAULT_SCAN_LOCATION`, and `DEFAULT_SCAN_CATEGORIES` in Vercel—and connect Supabase (`supabase/schema.sql`) so you only get fresh, un-emailed leads.

> Note: You can also deploy directly from your laptop right now without GitHub using the Vercel CLI: `npx vercel`.
