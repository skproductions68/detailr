# Detailr v2 build plan

**Stack:** React 19, Vite, Tailwind, Three.js, Supabase, GitHub → Vercel (project "detailr").
**Supabase projects:** detailr-rma (active), performansion (paused), skproductions68's Project (to identify).

## Rules
- Work on a branch, one commit per phase.
- No prod DB changes or prod deploys without asking.
- No secrets in the repo.
- Mobile-first.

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
