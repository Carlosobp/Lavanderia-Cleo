# Lavandería Cleo — Self-Service Laundry & Franchise Dashboard

> **Status:** Active development (WIP) — Built as a portfolio project for a fictional self-service laundromat and franchise brand (**Lavandería Cleo**).

A web application and backend worker built on **Cloudflare Workers**, **Cloudflare D1** (SQLite), and **Tailwind CSS** to monitor real-time sales from connected machines, manage active and decommissioned washers/dryers/vending units, track vending machine inventory, and export reports.

## Current & Planned Capabilities

- **Sales & Machine Overview:** Daily and historical sales tracking across washers, dryers, and vending machines, plus active vs. retired machine status.
- **Fleet & Inventory Management:** Add or decommission machines, track machine lifecycle states, and monitor vending machine stock.
- **Reporting & Exports:** Generate monthly/annual summaries and export data (CSV/JSON/PDF workflows).
- **Connected Telemetry:** Designed to ingest sales and status updates from internet-connected laundry equipment.

## Project Structure

- `src/` — Worker backend logic and request handlers
- `public/` — Frontend assets, UI views, and icons
- `schema.sql` — Cloudflare D1 database schema definitions
- `wrangler.jsonc` — Cloudflare Workers & D1 binding configuration

## Tech Stack

- **Runtime / Hosting:** Cloudflare Workers
- **Database:** Cloudflare D1 (SQLite)
- **Configuration:** Wrangler (`wrangler.jsonc`)
- **Frontend:** HTML, JavaScript, Tailwind CSS

## Local Development & Deployment

1. Install dependencies and ensure you have [Wrangler](https://developers.cloudflare.com/workers/wrangler/) configured with your Cloudflare account.
2. Review `schema.sql` and apply migrations/schema to your D1 database.
3. Verify your D1 database binding ID in `wrangler.jsonc`.
4. Run locally with Wrangler or deploy updates to Cloudflare Workers.

> **Note on D1 Free Tier Limits:** On Cloudflare's free tier, D1 enforces a daily row read limit; if exceeded, read endpoints may return `500` (`D1_ERROR`) until the daily quota resets at `00:00 UTC`.
