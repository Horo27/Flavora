-- Căutare după titlu fără diacritice (U3): „zacusca” găsește „Zacuscă”.
-- searchTitle = slugify(title), calculat în aplicație (src/lib/slug.ts) la creare și editare.
CREATE EXTENSION IF NOT EXISTS unaccent;

-- AlterTable
ALTER TABLE "Recipe" ADD COLUMN "searchTitle" TEXT;

-- Completează rețetele existente cu același rezultat ca slugify()
UPDATE "Recipe"
SET "searchTitle" = trim(BOTH '-' FROM regexp_replace(lower(unaccent("title")), '[^a-z0-9]+', '-', 'g'));

ALTER TABLE "Recipe" ALTER COLUMN "searchTitle" SET NOT NULL;
