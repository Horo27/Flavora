/**
 * Date inițiale pentru Flavora (CD5). Seed-ul este idempotent: îl poți rula de mai multe ori.
 *   npm run db:seed
 * Conturile demo (parola pentru toate: Flavora2026) sunt personajele din scenariile de utilizare.
 * Rețetele sunt scrise de echipă (nu sunt preluate de pe alte site-uri – CG11).
 */
import argon2 from 'argon2';
import { prisma } from '../src/lib/prisma.js';
import { slugify } from '../src/lib/slug.js';
import { rankForPoints, TECHNIQUE_BADGE_THRESHOLDS } from '../src/modules/gamification/rules.js';
import { award, checkTechniqueBadges } from '../src/modules/gamification/service.js';
import type { Difficulty, Role, Unit } from '../src/generated/prisma/enums.js';

export const DEMO_PASSWORD = 'Flavora2026';

const CATEGORIES = [
  'Mic dejun', 'Supe și ciorbe', 'Fel principal', 'Paste și orez', 'Salate',
  'Garnituri', 'Deserturi', 'Pâine și patiserie', 'Gustări', 'Sosuri',
];

const TECHNIQUES: [string, string][] = [
  ['Prăjire', 'Gătirea în grăsime încinsă, la tigaie.'],
  ['Fierbere', 'Gătirea în lichid la punctul de fierbere.'],
  ['Coacere', 'Gătirea la cuptor, cu aer cald.'],
  ['Înăbușire', 'Gătirea lentă, acoperit, în puțin lichid.'],
  ['Frământare', 'Dezvoltarea glutenului într-un aluat prin lucru manual.'],
  ['Gratinare', 'Rumenirea la suprafață, la cuptor, de obicei cu brânză.'],
  ['Sotare', 'Gătirea rapidă, la foc mare, în puțină grăsime.'],
  ['Gătire la abur', 'Gătirea cu vapori, fără contact cu apa.'],
  ['Marinare', 'Ținerea alimentelor într-un amestec aromat înainte de gătire.'],
  ['Emulsionare', 'Combinarea a două lichide care nu se amestecă (ex. maioneză).'],
  ['Caramelizare', 'Rumenirea zahărului sau a legumelor la foc controlat.'],
  ['Grill', 'Gătirea la temperatură mare, pe grătar.'],
];

// [nume, ingredient de bază (considerat existent), g/ml, g/bucată]
const INGREDIENTS: [string, boolean, number | null, number | null][] = [
  ['sare', true, 1.2, null], ['piper', true, 0.5, null], ['apă', true, 1, null], ['ulei', true, 0.92, null],
  ['ulei de măsline', true, 0.91, null], ['zahăr', true, 0.85, null], ['oțet', true, 1, null], ['boia dulce', true, 0.45, null],
  ['făină', false, 0.53, null], ['ouă', false, null, 55], ['lapte', false, 1.03, null], ['unt', false, 0.91, null],
  ['smântână', false, 1, null], ['iaurt', false, 1.03, null], ['brânză telemea', false, null, null], ['cașcaval', false, null, null],
  ['mozzarella', false, null, 125], ['parmezan', false, null, null], ['brânză de vaci', false, null, null], ['frișcă', false, 1, null],
  ['roșii', false, null, 120], ['roșii din conservă', false, 1.05, null], ['pastă de roșii', false, 1.1, null], ['ceapă', false, null, 110],
  ['ceapă verde', false, null, 15], ['usturoi', true, null, 5], ['cartofi', false, null, 170], ['morcovi', false, null, 70],
  ['ardei gras', false, null, 150], ['ardei iute', false, null, 10], ['castraveți', false, null, 200], ['dovlecel', false, null, 250],
  ['vinete', false, null, 300], ['varză', false, null, null], ['conopidă', false, null, null], ['broccoli', false, null, null],
  ['spanac', false, null, null], ['ciuperci', false, null, 20], ['mazăre', false, 0.6, null], ['fasole boabe', false, 0.8, null],
  ['năut', false, 0.75, null], ['linte', false, 0.8, null], ['porumb', false, 0.7, null], ['țelină', false, null, null],
  ['păstârnac', false, null, 100], ['pătrunjel', false, null, null], ['mărar', false, null, null], ['leuștean', false, null, null],
  ['busuioc', false, null, null], ['cimbru', false, null, null], ['oregano', false, 0.3, null], ['rozmarin', false, null, null],
  ['dafin', false, null, 0.2], ['chimion', false, 0.45, null], ['scorțișoară', false, 0.55, null], ['vanilie', false, null, null],
  ['piept de pui', false, null, 250], ['pulpe de pui', false, null, 200], ['carne tocată', false, null, null], ['carne de porc', false, null, null],
  ['carne de vită', false, null, null], ['bacon', false, null, null], ['cârnați', false, null, 100], ['șuncă', false, null, null],
  ['pește alb', false, null, null], ['somon', false, null, null], ['ton din conservă', false, null, 160], ['creveți', false, null, null],
  ['orez', false, 0.85, null], ['paste', false, null, null], ['spaghete', false, null, null], ['tăiței', false, null, null],
  ['pâine', false, null, null], ['pesmet', false, 0.45, null], ['fulgi de ovăz', false, 0.4, null], ['mălai', false, 0.6, null],
  ['griș', false, 0.7, null], ['drojdie', false, null, 25], ['praf de copt', false, 0.9, null], ['bicarbonat', false, 1.1, null],
  ['cacao', false, 0.45, null], ['ciocolată', false, null, null], ['miere', false, 1.42, null], ['zahăr pudră', false, 0.55, null],
  ['mere', false, null, 180], ['banane', false, null, 120], ['lămâi', false, null, 100], ['portocale', false, null, 150],
  ['căpșuni', false, null, 15], ['afine', false, 0.6, null], ['nuci', false, 0.45, null], ['migdale', false, 0.6, null],
  ['stafide', false, 0.65, null], ['muștar', false, 1.05, null], ['maioneză', false, 0.95, null], ['sos de soia', false, 1.1, null],
  ['bulion de legume', false, 1, null], ['vin alb', false, 0.99, null], ['avocado', false, null, 170], ['tofu', false, null, null],
];

const USERS: { username: string; displayName: string; role: Role; points: number; bio: string }[] = [
  { username: 'admin', displayName: 'Administrator Flavora', role: 'ADMIN', points: 0, bio: 'Contul echipei Flavora.' },
  { username: 'cristina', displayName: 'Cristina', role: 'INFLUENCER', points: 2400, bio: 'Pâine de casă și patiserie.' },
  { username: 'ana', displayName: 'Ana', role: 'USER', points: 420, bio: 'Rețete tradiționale din Bucovina.' },
  { username: 'ioana', displayName: 'Ioana', role: 'USER', points: 950, bio: 'Gătesc de 10 ani, ajut cu drag.' },
  { username: 'andrei', displayName: 'Andrei', role: 'USER', points: 0, bio: 'Student, abia am început să gătesc.' },
  { username: 'mihai', displayName: 'Mihai', role: 'USER', points: 30, bio: '' },
];

type SeedRecipe = {
  author: string;
  title: string;
  description: string;
  category: string;
  servings: number;
  prepMinutes: number;
  difficulty: Difficulty;
  techniques: string[];
  ingredients: [string, number | null, Unit, string?][];
  steps: string[];
};

const RECIPES: SeedRecipe[] = [
  {
    author: 'ana',
    title: 'Shakshuka',
    description: 'Ouă înăbușite în sos de roșii. Gata în 25 de minute, dintr-o singură tigaie.',
    category: 'Mic dejun', servings: 4, prepMinutes: 25, difficulty: 'EASY', techniques: ['Înăbușire', 'Sotare'],
    ingredients: [
      ['ouă', 6, 'PIECE'], ['roșii', 4, 'PIECE', 'tăiate cubulețe'], ['ceapă', 1, 'PIECE', 'tocată'],
      ['usturoi', 2, 'PIECE'], ['brânză telemea', 100, 'G', 'sfărâmată'],
      ['boia dulce', 1, 'TSP'], ['ulei de măsline', 2, 'TBSP'], ['sare', null, 'TO_TASTE'], ['piper', null, 'TO_TASTE'],
    ],
    steps: [
      'Încinge uleiul într-o tigaie largă și călește ceapa 5 minute, până se înmoaie.',
      'Adaugă usturoiul și boiaua și amestecă 30 de secunde.',
      'Pune roșiile, sare și piper, apoi lasă sosul să scadă 8–10 minute.',
      'Fă 6 adâncituri în sos și sparge câte un ou în fiecare.',
      'Acoperă tigaia și gătește 8 minute, până se încheagă albușul.',
      'Presară telemeaua și servește imediat, cu pâine.',
    ],
  },
  {
    author: 'ana',
    title: 'Ciorbă rădăuțeană',
    description: 'Ciorbă de pui acrită cu smântână și gălbenușuri, cu usturoi și oțet.',
    category: 'Supe și ciorbe', servings: 6, prepMinutes: 90, difficulty: 'MEDIUM', techniques: ['Fierbere'],
    ingredients: [
      ['pulpe de pui', 4, 'PIECE'], ['morcovi', 2, 'PIECE'], ['ceapă', 1, 'PIECE'], ['țelină', 100, 'G'],
      ['smântână', 300, 'G'], ['ouă', 3, 'PIECE', 'doar gălbenușurile'], ['usturoi', 5, 'PIECE'],
      ['oțet', 3, 'TBSP'], ['apă', 3, 'L'], ['sare', null, 'TO_TASTE'],
    ],
    steps: [
      'Fierbe puiul în apă rece cu sare, la foc mic, luând spuma, aproximativ 45 de minute.',
      'Adaugă legumele tăiate mărunt și fierbe încă 20 de minute.',
      'Scoate carnea, dezosează-o și pune-o înapoi în oală.',
      'Amestecă smântâna cu gălbenușurile și usturoiul pisat.',
      'Adaugă treptat un polonic de supă fierbinte în smântână, amestecând continuu, ca să nu se brânzească.',
      'Toarnă amestecul în oală, acrește cu oțet și nu mai lăsa ciorba să dea în clocot.',
    ],
  },
  {
    author: 'cristina',
    title: 'Pâine de casă cu maia rapidă',
    description: 'O pâine cu coajă crocantă, cu drojdie, pentru cine frământă prima dată.',
    category: 'Pâine și patiserie', servings: 8, prepMinutes: 180, difficulty: 'HARD', techniques: ['Frământare', 'Coacere'],
    ingredients: [
      ['făină', 500, 'G'], ['apă', 330, 'ML', 'călduță'], ['drojdie', 7, 'G', 'uscată'], ['sare', 10, 'G'],
      ['zahăr', 1, 'TSP'], ['ulei de măsline', 1, 'TBSP'],
    ],
    steps: [
      'Dizolvă drojdia și zahărul în jumătate din apă și lasă 10 minute, până face spumă.',
      'Amestecă făina cu sarea, adaugă drojdia, restul apei și uleiul.',
      'Frământă 10 minute, până când aluatul devine elastic și nu se mai lipește.',
      'Lasă aluatul acoperit la loc cald o oră, până își dublează volumul.',
      'Modelează o pâine rotundă, pune-o în tavă și lasă-o încă 40 de minute.',
      'Coace la 230 °C, 35 de minute, cu un vas cu apă în cuptor în primele 10 minute.',
      'Las-o să se răcească pe un grătar cel puțin 30 de minute înainte de a o tăia.',
    ],
  },
  {
    author: 'ioana',
    title: 'Paste cu roșii și busuioc',
    description: 'Rețeta de bază pentru zilele aglomerate: 20 de minute și câteva ingrediente.',
    category: 'Paste și orez', servings: 2, prepMinutes: 20, difficulty: 'EASY', techniques: ['Fierbere', 'Sotare'],
    ingredients: [
      ['spaghete', 200, 'G'], ['roșii din conservă', 400, 'G'], ['usturoi', 2, 'PIECE'],
      ['busuioc', 10, 'G'], ['parmezan', 30, 'G'], ['ulei de măsline', 2, 'TBSP'], ['sare', null, 'TO_TASTE'],
    ],
    steps: [
      'Pune la fiert apă cu sare pentru paste.',
      'Călește usturoiul feliat în ulei la foc mic, 1 minut, fără să se rumenească.',
      'Adaugă roșiile, sare, și lasă sosul să scadă 10 minute.',
      'Fierbe pastele cu 1 minut mai puțin decât scrie pe pachet și păstrează o cană din apa lor.',
      'Amestecă pastele cu sosul și puțină apă de la paste, apoi adaugă busuiocul și parmezanul.',
    ],
  },
  {
    author: 'ioana',
    title: 'Omletă pufoasă cu brânză',
    description: 'Mic dejun de 10 minute.',
    category: 'Mic dejun', servings: 1, prepMinutes: 10, difficulty: 'EASY', techniques: ['Prăjire'],
    ingredients: [
      ['ouă', 3, 'PIECE'], ['lapte', 2, 'TBSP'], ['cașcaval', 40, 'G', 'ras'], ['unt', 10, 'G'],
      ['ceapă verde', 1, 'PIECE'], ['sare', null, 'PINCH'],
    ],
    steps: [
      'Bate ouăle cu laptele și sarea până se omogenizează.',
      'Topește untul într-o tigaie antiaderentă, la foc mediu-mic.',
      'Toarnă ouăle și trage ușor marginile spre centru cu o spatulă.',
      'Când omleta e aproape închegată, presară cașcavalul și ceapa verde, apoi pliaz-o în două.',
    ],
  },
  {
    author: 'andrei',
    title: 'Cartofi la cuptor cu rozmarin',
    description: 'Garnitură crocantă, aproape fără efort.',
    category: 'Garnituri', servings: 4, prepMinutes: 50, difficulty: 'EASY', techniques: ['Coacere'],
    ingredients: [
      ['cartofi', 1, 'KG'], ['ulei de măsline', 3, 'TBSP'], ['rozmarin', 2, 'G'], ['usturoi', 3, 'PIECE'],
      ['sare', 1, 'TSP'], ['piper', null, 'TO_TASTE'],
    ],
    steps: [
      'Preîncălzește cuptorul la 220 °C.',
      'Taie cartofii în bucăți egale și fierbe-i 5 minute în apă cu sare.',
      'Scurge-i, scutură-i ușor în strecurătoare și amestecă-i cu uleiul, usturoiul, rozmarinul, sarea și piperul.',
      'Coace-i 35–40 de minute într-un singur strat, întorcându-i o dată.',
    ],
  },
];

// „Am gătit-o” pentru Scenariul 1: Andrei vede în tabul Shakshukăi ce au observat alții
// (pasul 5 spune 8 minute, iar Ioana a observat că 5 sunt de ajuns). Fără poze: vin în Sprint 6.
// Seed-ul nu acordă puncte pentru ele (punctele demo vin din ajustarea „Seed”), doar insignele.
const COOK_LOGS: { recipe: string; user: string; note: string; daysAgo: number }[] = [
  { recipe: 'Shakshuka', user: 'mihai', note: 'Prima mea shakshuka! Am pus și un ardei iute în sos și a mers perfect cu pâine prăjită.', daysAgo: 5 },
  { recipe: 'Shakshuka', user: 'ioana', note: 'Ouăle ies mai bine la 5 minute, nu la 8: gălbenușul rămâne moale.', daysAgo: 2 },
];

async function main() {
  console.log('Seed Flavora...');

  for (const name of CATEGORIES) {
    await prisma.category.upsert({ where: { slug: slugify(name) }, update: { name }, create: { name, slug: slugify(name) } });
  }

  for (const [name, description] of TECHNIQUES) {
    const technique = await prisma.technique.upsert({
      where: { slug: slugify(name) },
      update: { name, description },
      create: { name, slug: slugify(name), description },
    });
    const tiers = [['BRONZE', 'bronz'], ['SILVER', 'argint'], ['GOLD', 'aur']] as const;
    for (const [tier, label] of tiers) {
      const data = {
        kind: 'TECHNIQUE' as const,
        name: `${name} – ${label}`,
        description: `${TECHNIQUE_BADGE_THRESHOLDS[tier]} rețete gătite cu tehnica „${name}”`,
        threshold: TECHNIQUE_BADGE_THRESHOLDS[tier],
      };
      await prisma.badge.upsert({
        where: { techniqueId_tier: { techniqueId: technique.id, tier } },
        update: data,
        create: { ...data, techniqueId: technique.id, tier },
      });
    }
  }

  for (const [name, isStaple, gramsPerMl, gramsPerPiece] of INGREDIENTS) {
    const data = { name, isStaple, gramsPerMl, gramsPerPiece };
    await prisma.ingredient.upsert({ where: { slug: slugify(name) }, update: data, create: { ...data, slug: slugify(name) } });
  }

  const passwordHash = await argon2.hash(DEMO_PASSWORD);
  const userIds: Record<string, string> = {};
  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { email: `${u.username}@demo.flavora.ro` },
      update: {},
      create: {
        email: `${u.username}@demo.flavora.ro`,
        username: u.username,
        displayName: u.displayName,
        bio: u.bio || null,
        role: u.role,
        points: u.points,
        rank: rankForPoints(u.points),
        passwordHash,
        birthDate: new Date('2000-01-01T00:00:00Z'),
        gdprConsentAt: new Date(),
      },
    });
    userIds[u.username] = user.id;

    // Punctele de start ale personajelor intră în registru ca ajustare, ca User.points (cache)
    // să fie egal cu suma tranzacțiilor. Fără ea, primul recalcul i-ar aduce la 0.
    const seeded = await prisma.pointTransaction.findFirst({ where: { userId: user.id, sourceType: 'Seed' } });
    if (u.points > 0 && !seeded) {
      await prisma.$transaction((tx) =>
        award(tx, { userId: user.id, amount: u.points, reason: 'ADMIN_ADJUSTMENT', sourceType: 'Seed', sourceId: user.id }),
      );
    }
  }

  const categories = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.name, c.id]));
  const techniques = Object.fromEntries((await prisma.technique.findMany()).map((t) => [t.name, t.id]));
  const ingredients = Object.fromEntries((await prisma.ingredient.findMany()).map((i) => [i.name, i.id]));

  for (const r of RECIPES) {
    const authorId = userIds[r.author];
    const exists = await prisma.recipe.findFirst({ where: { authorId, title: r.title } });
    if (exists) continue;
    for (const [name] of r.ingredients) if (!ingredients[name]) throw new Error(`Ingredient lipsă în seed: ${name}`);
    await prisma.recipe.create({
      data: {
        authorId,
        title: r.title,
        searchTitle: slugify(r.title),
        description: r.description,
        categoryId: categories[r.category],
        servings: r.servings,
        prepMinutes: r.prepMinutes,
        difficulty: r.difficulty,
        ingredients: {
          create: r.ingredients.map(([name, quantity, unit, note], position) => ({
            ingredientId: ingredients[name], quantity, unit, note: note ?? null, position,
          })),
        },
        steps: { create: r.steps.map((text, i) => ({ position: i + 1, text })) },
        techniques: { create: r.techniques.map((t) => ({ techniqueId: techniques[t] })) },
      },
    });
  }

  for (const c of COOK_LOGS) {
    const author = RECIPES.find((r) => r.title === c.recipe)!.author;
    const recipe = await prisma.recipe.findFirstOrThrow({
      where: { title: c.recipe, authorId: userIds[author] },
      select: { id: true, techniques: { select: { techniqueId: true } } },
    });
    const userId = userIds[c.user];
    if (await prisma.cookLog.findFirst({ where: { recipeId: recipe.id, userId, note: c.note } })) continue;
    await prisma.$transaction(async (tx) => {
      await tx.cookLog.create({
        data: { recipeId: recipe.id, userId, outcome: 'SUCCESS', note: c.note, createdAt: new Date(Date.now() - c.daysAgo * 86_400_000) },
      });
      await checkTechniqueBadges(tx, userId, recipe.techniques.map((t) => t.techniqueId));
    });
  }

  // cookedCount după numărul real de „Am gătit-o” reușite și vizibile
  const cooked = await prisma.cookLog.groupBy({ by: ['recipeId'], where: { outcome: 'SUCCESS', status: 'VISIBLE' }, _count: true });
  const cookedByRecipe = new Map(cooked.map((c) => [c.recipeId, c._count]));
  for (const r of await prisma.recipe.findMany({ select: { id: true, cookedCount: true } })) {
    const cookedCount = cookedByRecipe.get(r.id) ?? 0;
    if (r.cookedCount !== cookedCount) await prisma.recipe.update({ where: { id: r.id }, data: { cookedCount } });
  }

  const counts = {
    categories: await prisma.category.count(),
    techniques: await prisma.technique.count(),
    ingredients: await prisma.ingredient.count(),
    badges: await prisma.badge.count(),
    users: await prisma.user.count(),
    recipes: await prisma.recipe.count(),
    cookLogs: await prisma.cookLog.count(),
  };
  console.log('Gata:', counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
