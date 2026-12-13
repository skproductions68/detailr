-- "Your Studio": the neutral white-label demo.
-- Replaces ALL catalogue and booking data in the target project with
-- generic sample data. Copy this file to make a skin for a new prospect
-- (keep prospect-specific skins in .private/, which is gitignored).
-- Run after both migrations.

begin;

delete from public.booking_photos;
delete from public.bookings;
delete from public.packages;
delete from public.addons;
delete from public.stages;
delete from public.panels;
delete from public.vehicles;

update public.shop_settings set
  shop_name         = 'Your Studio',
  tagline           = 'Paint protection, ceramic and detailing',
  city              = 'Your City',
  address_label     = 'Your address',
  contact_phone     = '',
  contact_email     = '',
  whatsapp          = '',
  google_review_url = '',
  currency          = 'USD',
  locale            = 'en-US',
  timezone          = 'UTC',
  bay_limit         = 2,
  size_multipliers  = '{"Sedan": 1, "SUV": 1.2, "Large SUV": 1.4}',
  size_labels       = '["Sedan", "SUV", "Large SUV"]',
  logo_url          = '',
  theme             = '{}',
  promo             = null,
  demo_notice       = 'Demo studio · sample data',
  updated_at        = now()
where id = 1;

insert into public.stages (name, sort_order, is_final, description) values
  ('Booked',                  1, false, 'Your slot is reserved.'),
  ('Car received',            2, false, 'Your car is checked in.'),
  ('Inspection',              3, false, 'Every panel is inspected under studio lights.'),
  ('Wash and decontamination',4, false, 'Paint is cleaned so protection bonds properly.'),
  ('Installation',            5, false, 'Film or coating is applied panel by panel.'),
  ('Quality check',           6, false, 'A final inspection before handover.'),
  ('Ready for collection',    7, true,  'Your car is ready to collect.');

insert into public.panels (id, label, mesh_id, svg_path, sort_order) values
  ('hood',          'Hood',                    'Bonnet',        'M 370 100 L 530 100 L 515 210 L 385 210 Z', 1),
  ('front_bumper',  'Front bumper',            null,            'M 312 48 L 588 48 L 588 66 L 312 66 Z', 2),
  ('front_fenders', 'Front fenders',           'Front Fenders', 'M 310 100 L 370 100 L 385 210 L 310 210 Z M 530 100 L 590 100 L 590 210 L 515 210 Z', 3),
  ('side_mirrors',  'Side mirrors',            'Side Mirrors',  'M 278 210 L 310 210 L 310 238 L 278 238 Z M 590 210 L 622 210 L 622 238 L 590 238 Z', 4),
  ('a_pillars',     'A-pillars',               'Pillar',        'M 379 218 L 385 218 L 385 368 L 379 368 Z M 515 218 L 521 218 L 521 368 L 515 368 Z', 5),
  ('roof',          'Roof',                    'Roof',          'M 385 215 L 515 215 L 515 370 L 385 370 Z', 6),
  ('doors',         'Doors',                   'All Doors',     'M 310 215 L 378 215 L 378 370 L 310 370 Z M 522 215 L 590 215 L 590 370 L 522 370 Z', 7),
  ('rear_quarters', 'Rear quarters',           'Rear Fenders',  'M 310 375 L 378 375 L 370 455 L 310 455 Z M 522 375 L 590 375 L 590 455 L 530 455 Z', 8),
  ('rear_bumper',   'Rear bumper',             null,            'M 312 480 L 588 480 L 588 496 L 312 496 Z', 9),
  ('boot',          'Boot / tailgate',         'Trunk',         'M 380 375 L 520 375 L 528 455 L 372 455 Z', 10),
  ('headlights',    'Headlights',              'Headlights',    'M 312 68 L 370 68 L 370 100 L 312 100 Z M 530 68 L 588 68 L 588 100 L 530 100 Z', 11),
  ('taillights',    'Taillights',              'Taillights',    'M 312 455 L 368 455 L 368 478 L 312 478 Z M 532 455 L 588 455 L 588 478 L 532 478 Z', 12);

insert into public.packages
  (id, category, brand, name, base_price, price_on_request, size_prices, duration, warranty,
   panel_select, description, features, ratings, credits, sort_order, microns, material, durability)
values
  ('ppf_full_gloss', 'PPF', 'Studio Film', 'Gloss · Full Body', 5500, false, '{}', '4 days', '10 years', true,
   'Self-healing gloss film over every painted panel.',
   '["Self-healing top coat", "Full body coverage"]',
   '{"selfHealing": 3, "scratchResistance": 3, "hydrophobic": 2}', '{}', 1, 190, 'TPU', '10 years'),
  ('ppf_front', 'PPF', 'Studio Film', 'Front End', 1800, false, '{}', '1 day', '10 years', true,
   'Hood, bumper, fenders and mirrors: the stone-chip zone.',
   '["High-impact areas", "Choose your panels"]',
   '{"selfHealing": 3, "scratchResistance": 3, "hydrophobic": 2}', '{}', 2, 190, 'TPU', '10 years'),
  ('ppf_matte', 'PPF', 'Studio Film', 'Matte · Full Body', 6200, false, '{}', '4 days', '10 years', true,
   'Satin-matte finish with full protection.',
   '["Gloss-to-matte", "Self-healing"]',
   '{"selfHealing": 3, "scratchResistance": 2, "hydrophobic": 2}', '{}', 3, 200, 'TPU', '10 years'),
  ('cer_exterior', 'Ceramic', null, 'Exterior Ceramic Coating', 900, false, '{}', '1–2 days', '3 years', false,
   'Gloss and water beading that lasts.', '["9H coating", "Easier washing"]', '{}', '{}', 10, null, null, null),
  ('tint_ceramic', 'Tint', null, 'Ceramic Window Tint', 350, false, '{}', '2 hours', 'Lifetime', false,
   'Heat rejection without signal interference.', '[]', '{}', '{}', 20, null, null, null),
  ('det_full', 'Detailing', null, 'Full Detail', 0, false, '{"Sedan": 250, "SUV": 320, "Large SUV": 400}', '1 day', null, false,
   'Inside and out, priced by vehicle size.', '[]', '{}', '{}', 30, null, null, null),
  ('det_exterior', 'Detailing', null, 'Exterior Polish', 0, false, '{"Sedan": 150, "SUV": 190, "Large SUV": 240}', '1 day', null, false,
   null, '[]', '{}', '{}', 31, null, null, null);

insert into public.addons (id, name, price, sort_order) values
  ('interior_ceramic', 'Interior ceramic',  250, 1),
  ('rims_ceramic',     'Rims ceramic',      150, 2),
  ('windshield_film',  'Windshield film',   300, 3);

insert into public.vehicles (make, model, size, body_type, sort_order) values
  ('Toyota',  'Corolla',  'Sedan',     'sedan',     1),
  ('Honda',   'Civic',    'Sedan',     'sedan',     2),
  ('BMW',     '3 Series', 'Sedan',     'sedan',     3),
  ('VW',      'Golf',     'Sedan',     'hatchback', 4),
  ('Toyota',  'RAV4',     'SUV',       'suv',       5),
  ('Ford',    'Mustang',  'Sedan',     'coupe',     6),
  ('Ford',    'F-150',    'Large SUV', 'pickup',    7),
  ('Toyota',  'Land Cruiser', 'Large SUV', 'suv',   8);

-- Demo tracking: plate "DEMO 1" + last 4 digits "0001"
insert into public.bookings
  (customer_name, customer_phone, vehicle_make, vehicle_model, vehicle_year, vehicle_reg, vehicle_color,
   vehicle_size, package_id, panels, addons, booking_date, status, credits, total_price, completed_at)
values
  ('Alex Morgan', '+1 555 000 0001', 'BMW',    '3 Series', '2025', 'DEMO 1', 'Alpine White',
   'Sedan', 'ppf_full_gloss', '["hood","front_bumper","front_fenders","side_mirrors","roof","doors","rear_quarters","rear_bumper","boot"]',
   '[]', current_date - 1, 'Installation', '{}', 5500, null),
  ('Sam Lee',     '+1 555 000 0002', 'Toyota', 'RAV4',     '2024', 'DEMO 2', 'Blue',
   'SUV', 'cer_exterior', '[]', '["rims_ceramic"]', current_date - 3, 'Ready for collection', '{}', 1230, now() - interval '2 hours'),
  ('Jordan Diaz', '+1 555 000 0003', 'Ford',   'F-150',    '2026', 'DEMO 3', 'Black',
   'Large SUV', 'det_full', '[]', '[]', current_date + 3, 'Booked', '{}', 400, null);

commit;
