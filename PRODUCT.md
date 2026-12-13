# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Studio owners being pitched (primary today).** Owners of paint protection film (PPF), ceramic and detailing studios. They open a personalised demo link (`?studio=<slug>`) on their phone, often from a WhatsApp message, and judge within seconds whether this looks like *their* premium studio and is worth paying for.
- **The studio's own customers.** Car owners who book a PPF, ceramic or tint job, then track their car through each workshop stage with photos. Every screen must work as the real booking site the studio would run.
- **Studio staff.** Use `/admin` (staff login) to run the calendar, move cars through stages, upload stage photos, edit the catalogue, and generate demo skins for prospects.

## Product Purpose
Detailr is a white-label booking and live job-tracking app for car detailing and PPF studios. One build serves any studio: identity (name, logo, colours, fonts, currency, contact) comes from the database. Success means a prospect sees their own brand on a premium booking experience and signs up, and their customers book and track without calling the studio.

## Positioning
Built specifically for paint protection workflows: customers choose the exact panels to protect on a 3D car, and follow their car stage by stage (inspection, decontamination, correction, film install, curing, QC) with real photos from the bay. Generic booking tools have neither.

## Operating Context
- Mostly phones, often opened from WhatsApp; desktop for staff and some prospects.
- Gulf (UAE) market first, also UK, Pakistan and US leads. Currencies AED, GBP, PKR, USD.
- Demo links are generated per prospect from their public website.

## Capabilities and Constraints
- React 19 + Vite + Tailwind + three.js + GSAP, Supabase (project `gxarqolizftthhaxekka`), deployed on Vercel.
- Single-tenant database per shop: one `shop_settings` row holds identity; demo skins overlay it per `?studio=` slug.
- Body types for 3D: sedan, SUV, large SUV, pickup, coupe, hatchback (van as fallback). Panels map to 3D zones.
- Customer data (bookings) is never readable by anonymous visitors; tracking needs plate plus last 4 phone digits.
- Prospect profiles, private seeds and the owner's phone number never go in the public repo (`.private/` is gitignored).

## Brand Commitments
- The product chrome is neutral; the studio's brand (logo, accent colour, fonts) leads. Any studio palette must still read well on the dark base.
- Package prices in demos are illustrative, not quotes. No fabricated stats or testimonials.

## Evidence on Hand
- Real catalogue data per demo (packages, add-ons, stages, panels) in the database.
- No testimonials, reviews or customer counts: do not invent them.

## Product Principles
1. The studio's brand is the hero; Detailr stays in the background.
2. Phone first: one-handed, fast, readable in daylight.
3. Show the work: panels on the car, photos from the bay, real stages.
4. Trust at the moment of commitment: clear price, date and what happens next.
5. Honest demos: label demo content as demo.

## Accessibility & Inclusion
WCAG 2.2 AA contrast on any studio accent (derive text-safe variants), reduced-motion support, 44px touch targets.
