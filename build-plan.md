# Detailr v2 build plan

**Stack:** React 19, Vite, Tailwind, Three.js, Supabase, GitHub → Vercel (project "detailr").
**Supabase projects:** detailr-rma (active), performansion (paused), skproductions68's Project (to identify).

## Rules
- Work on a branch, one commit per phase.
- No prod DB changes or prod deploys without asking.
- No secrets in the repo.
- Mobile-first.

## Status
- Phase 0: done. The app uses Supabase project skproductions68's Project (gxarqolizftthhaxekka), the Apex demo. detailr-rma is a separate "RMA PPF" instance and is left untouched.
- Security lockdown: committed (migration 20261213000000), not applied yet.
- Phase 1: done. Lockdown, white-label and search-path migrations applied to the database; v2 is on the Vercel preview. Prospect seeds live in .private/ (gitignored), never in the repo.
- Design pass ("Cut sheet"): new UI, procedural 3D car per body type (src/carModel.js), demo generator (Admin > Demo studios, api/studio-scan.js, studio_skins table, ?studio=<slug>). Production waits for the owner's OK.

## Phase 0: Discovery
Map the repo and key components (Car3D, BookingFlow, TrackingView, AdminPanel), theming, git remote, which Supabase project and env vars the app uses, and the DB schema. Report back before changing code.

## Phase 1: Neutral white-label demo
- All shop identity (name, logo, accent, currency, contact, WhatsApp) in one settings row.
- A "Your Studio" demo with sample data.
- Quick re-skin per prospect.

## Phase 2: 3D per vehicle type
- Add `body_type` (sedan, hatchback, suv, pickup, coupe, van) and optional dimensions to vehicles.
- One base model per type with named panel meshes.
- `body_type_panels` table so PPF panel picking adapts (a pickup shows a bed).
- Admin add-vehicle form picks the body type with a live preview.
- Sedan fallback.
- Better paint, glass, lighting and shadows.

## Phase 3: Automatic WhatsApp
- Meta Cloud API per shop (phone number ID; token stored as a secret).
- Approved templates: booking confirmed, car received, stage update, ready for collection (with tracking link), review request.
- A stage change triggers a Supabase Edge Function.
- Message log table, test mode, and the manual buttons stay.

## Phase 4: UI upgrade
- Booking, tracking and admin.
- Mobile admin pipeline.
- New-studio onboarding.

## Phase 5: Preview and test
- Vercel preview deploy and a full phone test.
- Production only after explicit approval.
