ALTER TABLE "city_profiles" ADD COLUMN "photo_url" text;--> statement-breakpoint
ALTER TABLE "discovery_sessions" ADD COLUMN "summaries" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
-- Photos des villes (voir CITY_PROFILES dans src/catalogue/cityProfiles.ts)
UPDATE "city_profiles" p SET "photo_url" = v.url
FROM "cities" c, (VALUES
  ('Ajaccio', 'France', 'https://images.unsplash.com/photo-1590222808034-39725859323c'),
  ('Annecy', 'France', 'https://images.unsplash.com/photo-1590274853934-90bff4d9ba9e'),
  ('Athènes', 'Grèce', 'https://images.unsplash.com/photo-1603565816030-6b389eeb23cb'),
  ('Barcelone', 'Espagne', 'https://images.unsplash.com/photo-1583422409516-2895a77efded'),
  ('Bayonne', 'France', 'https://images.unsplash.com/photo-1663843194169-2104ab058b5b'),
  ('Berlin', 'Allemagne', 'https://images.unsplash.com/photo-1599946347371-68eb71b16afc'),
  ('Biarritz', 'France', 'https://images.unsplash.com/photo-1603061624410-810aa248dd19'),
  ('Bordeaux', 'France', 'https://images.unsplash.com/photo-1698608216843-67ae1151b2b8'),
  ('Dubrovnik', 'Croatie', 'https://images.unsplash.com/photo-1555990793-da11153b2473'),
  ('Florence', 'Italie', 'https://images.unsplash.com/photo-1476362174823-3a23f4aa6d76'),
  ('Ibiza', 'Espagne', 'https://images.unsplash.com/photo-1631444195070-225ba8898160'),
  ('Lille', 'France', 'https://images.unsplash.com/photo-1709486815648-e34d369d7c6b'),
  ('Lisbonne', 'Portugal', 'https://images.unsplash.com/photo-1585208798174-6cedd86e019a'),
  ('Londres', 'Royaume-Uni', 'https://images.unsplash.com/photo-1533929736458-ca588d08c8be'),
  ('Lyon', 'France', 'https://images.unsplash.com/photo-1602087594298-706ccc894bfd'),
  ('Madrid', 'Espagne', 'https://images.unsplash.com/photo-1539037116277-4db20889f2d4'),
  ('Malaga', 'Espagne', 'https://images.unsplash.com/photo-1738680980399-9f369130b359'),
  ('Marbella', 'Espagne', 'https://images.unsplash.com/photo-1589642073293-d0d511afb66e'),
  ('Marseille', 'France', 'https://images.unsplash.com/photo-1566838217578-1903568a76d9'),
  ('Milan', 'Italie', 'https://images.unsplash.com/photo-1610016302534-6f67f1c968d8'),
  ('Munich', 'Allemagne', 'https://images.unsplash.com/photo-1595867818082-083862f3d630'),
  ('Mykonos', 'Grèce', 'https://images.unsplash.com/photo-1601581875309-fafbf2d3ed3a'),
  ('Naples', 'Italie', 'https://images.unsplash.com/photo-1768322264436-9b766658d037'),
  ('Nice', 'France', 'https://images.unsplash.com/photo-1643914729809-4aa59fdc4c17'),
  ('Palerme', 'Italie', 'https://images.unsplash.com/photo-1728822953022-cb255a2d7c79'),
  ('Palma', 'Espagne', 'https://images.unsplash.com/photo-1791539251171-04c27686df9e'),
  ('Paris', 'France', 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34'),
  ('Porto', 'Portugal', 'https://images.unsplash.com/photo-1555881400-74d7acaacd8b'),
  ('Rome', 'Italie', 'https://images.unsplash.com/photo-1552832230-c0197dd311b5'),
  ('Santorin', 'Grèce', 'https://images.unsplash.com/photo-1570077188670-e3a8d69ac5ff'),
  ('Split', 'Croatie', 'https://images.unsplash.com/photo-1575540291670-8d3b26f7d327'),
  ('Séville', 'Espagne', 'https://images.unsplash.com/photo-1688404808661-92f72f2ea258'),
  ('Valence', 'Espagne', 'https://images.unsplash.com/photo-1761145190274-4558a9a2f74e'),
  ('Venise', 'Italie', 'https://images.unsplash.com/photo-1514890547357-a9ee288728e0')
) AS v(name, country, url)
WHERE c."id" = p."city_id" AND c."name" = v.name AND c."country" = v.country;
