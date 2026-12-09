# Flavora – stadiul proiectului

> **Citește asta înainte să începi o sesiune de lucru.** Actualizează documentul la finalul fiecărei sesiuni: tabelul de cerințe, jurnalul și secțiunea „Următorii pași”.

Ultima actualizare: **2026-12-09**. Sprint 0 (fundație), Sprint 1 (conturi și rețete), Sprint 2 (descoperire: căutare, „Ce am în frigider”, porții și unități) și Sprint 3 (gamification de bază: „Am gătit-o”, ajutor, sfat util, puncte și progres) sunt terminate. Urmează **Sprint 4 – Social și moderare**.

> **Ramuri:** Sprinturile 2 și 3 sunt pe GitHub în ramura `feature/U9-U12-gamification` (conține și Sprintul 2), cu un PR deschis spre `main`. **Până se face merge, pornește Sprintul 4 din această ramură, nu din `main`**, pentru că `main` are doar Sprinturile 0–1.

---

## Ești nou în proiect? Începe aici

**1. Pornește aplicația.** Îți trebuie Node 22, Docker Desktop și Git.

```bash
git clone https://github.com/Horo27/Flavora.git && cd Flavora
git checkout feature/U9-U12-gamification   # până se face merge PR-ul Sprinturilor 2–3
```

Apoi urmează pașii din secțiunea 2 (sau din [README](README.md)), deschide http://localhost:4200 și intră cu `andrei` / `Flavora2026`.

Dacă portul 5432 e ocupat (ai deja un PostgreSQL instalat), mută baza din Docker pe alt port cu un `docker-compose.override.yml` în rădăcină, pe care **nu-l comiți** (adaugă-l în `.git/info/exclude`):

```yaml
services:
  db:
    ports: !override
      - "55432:5432"
```

Apoi pune portul 55432 în `DATABASE_URL` din `server/.env`, iar în `server/.env.test.local` aceeași adresă, cu baza `flavora_test` (vezi `server/.env.test`).

**2. Citește, în ordinea asta (cam 30 de minute):**

1. [Scenariile de utilizare](docs/IP2026_Scenarii_de_utilizare_Echipa_26.docx): ce trebuie să meargă la demo. Totul se leagă de ele.
2. Secțiunea 3 de aici (ce e gata), secțiunea 5 (de ce e făcut așa) și secțiunea 6 (convenții).
3. [docs/gamification.md](docs/gamification.md): punctele, limitele și rangurile.
4. Parcurge Scenariile 1 și 2 în aplicație, cu conturile demo (`andrei`, `ana`, `ioana`).

**3. Cum lucrăm** (a mers bine la Sprinturile 2 și 3):

1. O ramură nouă pe sprint sau pe cerință, din cea mai recentă ramură, ex. `git checkout -b feature/U6-U7-social`.
2. Un plan scurt în `docs/plan-sprint4.md`: ce intră, deciziile și împărțirea pe părți. Planurile din secțiunea 8 sunt punctul de plecare. La final, planul se șterge, iar ce contează trece aici.
3. O parte = un commit, cu teste. Înainte de commit: `npm test` în `server`, iar în `client` `npx ng test --watch=false` și `npx ng build`.
4. Verifică fiecare parte în browser, cu conturile demo, și la lățime de telefon (DevTools → Toggle device toolbar).
5. La final: actualizezi acest fișier (tabelul din secțiunea 3, jurnalul, deciziile, pașii următori), faci push și deschizi un PR spre `main`. CI-ul trebuie să fie verde.

**Dacă lucrezi cu Claude Code:**

- Începe cu „Citește PROGRESS.md și docs/plan-sprint4.md, apoi implementează partea 1”. Cere-i să lucreze o parte pe rând și să se oprească înainte de commit, ca să verifici în browser.
- `prisma migrate dev` e interactiv, deci Claude nu-l poate rula. Claude scrie migrația de mână în `server/prisma/migrations/<timestamp>_<nume>/migration.sql`, rulează `npm run db:deploy` și `npm run prisma:generate`, apoi verifică cu `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, care trebuie să răspundă că migrația e goală.
- `npm run db:reset` șterge baza de dezvoltare. Prisma îi cere lui Claude acordul tău explicit.

**4. Capcane** (fiecare a costat deja timp):

- Orice cod care scrie `Recipe.title` trebuie să scrie și `searchTitle` (secțiunea 5).
- Punctele se dau și se retrag **doar** prin `award` și `revokeBySource` din `gamification/service.ts`, în aceeași tranzacție cu acțiunea, cu `lockUsers` înainte de verificarea unei limite. Nu modifica direct `User.points`.
- Pe orice `<form>` cu formular reactiv pune `[formGroup]`, altfel pagina se reîncarcă la trimitere (secțiunea 7).
- Listele publice filtrează `status: 'VISIBLE'`. Conținutul ascuns de moderare (`HIDDEN`) nu trebuie să apară nicăieri.
- Tipurile din `client/src/app/core/api/models.ts` trebuie să corespundă serializatorilor din server.

---

## 1. Rezumat

Flavora este o rețea socială web pentru rețete, cu gamification legat de gătitul efectiv („Am gătit-o”, „sfat util”). Documente de referință:

- [Raportul de analiză](docs/IP2026_Raport_de_analiza_Echipa_26.pdf): cerințele U1–U18, M1–M5, A1–A5, Q1–Q9, C1–C6 și prioritizarea pe etape
- [Scenariile de utilizare](docs/IP2026_Scenarii_de_utilizare_Echipa_26.docx): cele 3 scenarii pentru demo
- [Regulile de gamification](docs/gamification.md)
- [README](README.md): instalare, rulare, conturi demo

## 2. Cum rulezi proiectul

Pe scurt (detalii în [README](README.md)):

```bash
docker compose up -d db
cd server && cp .env.example .env && npm i && npm run prisma:generate && npm run db:deploy && npm run db:seed && npm run dev
cd client && npm i && npm start
```

Conturile demo: `admin`, `cristina`, `ana`, `ioana`, `andrei`, `mihai`, toate cu parola `Flavora2026`.

Verificare rapidă: `cd server && npm test` (72 de teste; dacă portul 5432 e ocupat la tine, pune `DATABASE_URL` cu portul tău în `server/.env.test.local`, ignorat de git) și `cd client && npx ng test --watch=false` (39 de teste).

## 3. Stare pe cerințe

Legendă: ✅ gata (cu teste) · 🟡 parțial · ⬜ neînceput. „Etapa” vine din prioritizarea din raport (secțiunea 6).

### Utilizator

| ID | Cerință | Etapă | Sprint | Stare | Note / fișiere |
|---|---|---|---|---|---|
| U1 | Cont, profil, ștergerea contului | 1 | 1 | ✅ | `server/src/modules/auth`, `users`; `client/.../features/auth`, `profile/settings-page.ts`. Vârsta ≥ 16 și consimțământ GDPR la înregistrare; la ștergere, contul este anonimizat și datele șterse |
| U2 | Publicarea, editarea și ștergerea rețetelor | 1 | 1 | ✅ | `server/src/modules/recipes`; `client/.../features/recipes/recipe-form-page.*`. Până la 6 fotografii, ștergerea este logică (`status = DELETED`) |
| U3 | Căutare, filtrare, sortare | 1 | 2 | ✅ | Tabul „După nume”: căutare după titlu, cu sau fără diacritice (`Recipe.searchTitle`), filtre după categorie, dificultate, timp și tehnică, sortare noi/populare/gătite (`GET /recipes`). Tabul „Ce am în frigider”: `GET /recipes/by-ingredients?ids=…` (`listByIngredients` în `recipes/service.ts`, SQL brut), ingredientele de bază (`isStaple`) sunt considerate existente, sortare după ingredientele lipsă, apoi `cookedCount`; răspunsul are `missingCount` și `missing[]`. Client: `features/search/search-page.ts` + `fridge-search.ts`; selecția stă în URL (`/search?tab=frigider&ing=1,2,3`), rezolvată prin `GET /ingredients?ids=…` |
| U4 | Porții și unități de măsură uzuale | 1 | 2 | ✅ | Doar în client. `shared/units.ts` (cu `units.spec.ts`): `scaleQuantity`, `formatAmount` (½ buc., „2 linguri” cu plural corect, g/ml rotunjite, kg/l de la 1000) și `equivalent` (CS5: „240 ml ≈ 125 g”, „≈ 2 căni”, „≈ 330 g”), pe baza `Ingredient.gramsPerMl` / `gramsPerPiece`. Pe pagina rețetei: selector − / + (1–50) deasupra listei de ingrediente și „Revino la N porții” |
| U5 | Mod pas cu pas pe telefon | 2 | 5 | ⬜ | |
| U6 | Aprecieri, comentarii, distribuire | 1 | 4 | ⬜ | Tabelele `Like` și `Comment` și contorul `Recipe.likesCount` există. Distribuirea are deja butonul „Copiază linkul” |
| U7 | Colecții personale | 1 | 4 | ⬜ | Tabelele `Collection` și `CollectionItem` există |
| U8 | Urmărire și flux personalizat | 2 | 5 | ⬜ | Tabela `Follow` există. Acasă afișează deocamdată rețetele populare și pe cele noi |
| U9 | „Am gătit-o” cu fotografie | 1 | 3 | ✅ | `server/src/modules/cooking`: `POST /recipes/:id/cooked` (multipart; poza obligatorie la `SUCCESS`, nota obligatorie la `FAILED`), `GET /recipes/:id/cooked`, `DELETE /cooked/:id` (retrage punctele, scade `cookedCount`). `FAILED` creează automat un `HelpRequest`. Client: butonul și `features/recipes/cooked-dialog.ts`, tabul `cooked-tab.ts`, `shared/photo-picker.ts`. Seed: „Am gătit-o” de la `ioana` și `mihai` pe Shakshuka |
| U10 | Cerere de ajutor pe rețetă | 1 | 3 | ✅ | `server/src/modules/help`: `POST`/`GET /recipes/:id/help` (cerere directă, poză opțională), `POST /help/:id/answers`. Client: tabul `help-tab.ts` + `help-request-card.ts`. După „Nu a ieșit”, pagina deschide tabul Ajutor cu cererea evidențiată |
| U11 | „Sfat util” marcat de autor | 1 | 3 | ✅ | `POST /answers/:id/useful`: doar autorul rețetei, nu propriul răspuns, definitiv; +15, cel mult 3 pe lună pentru aceeași pereche (peste limită: fixat, fără puncte). Detaliul rețetei are `usefulTips` (ultimele 3) și `helpRequestsCount`; client: caseta `useful-tips.ts` deasupra ingredientelor |
| U12 | Puncte, ranguri, insigne, progres | 1 | 3 | ✅ | `server/src/modules/gamification`: `service.ts` (`award`, `revokeBySource`, `recomputeUser`, `checkTechniqueBadges`, `lockUsers`), `progress.ts` (`GET /users/me/progress`), `GET /gamification/rules`. Client: tabul „Progres” din profil (`features/profile/progress-tab.ts`, `?tab=progres`), pagina `/puncte` (Q3, `features/gamification/points-page.ts`), calculele în `shared/gamification.ts`. Regulile: [docs/gamification.md](docs/gamification.md) |
| U13 | Provocarea săptămânală | 2 | 5 | ⬜ | `Challenge`, `ChallengePrize`, `ChallengeWinner`, `Sponsor` |
| U14 | Recomandări mai dificile | rezervă | – | ⬜ | |
| U15 | Notificări | 2 | 5 | ⬜ | `Notification` |
| U16 | Raportarea conținutului | 1 | 4 | ⬜ | `Report` |
| U17 | Privilegii de rang | rezervă | – | ⬜ | |
| U18 | Vizibilitate publică / privată / doar cu link | 2 | 1 | ✅ | Implementată devreme, pentru că venea aproape gratis odată cu U2: `visibility` + `shareToken`, link `/recipes/:id?share=<token>` |

### Influencer (= moderator)

| ID | Cerință | Etapă | Sprint | Stare | Note |
|---|---|---|---|---|---|
| M1 | Raportări ordonate după prioritate | 1 | 4 | ⬜ | `Report.priority` (se calculează la creare) |
| M2 | Decizie motivată, comunicată ambelor părți | 1 | 4 | ⬜ | `ModerationDecision` + `Notification` |
| M3 | Validarea propunerilor pentru rețeta săptămânii | rezervă | – | ⬜ | |
| M4 | Suspendarea temporară | 1 | 4 | 🟡 | **Gata:** `requireAuth` blochează scrierile utilizatorilor cu `suspendedUntil` în viitor (testat). **Lipsă:** endpoint-ul și interfața de suspendare |
| M5 | Anularea punctelor obținute prin abuz | 2 | 5 | ⬜ | `PointTransaction.revokedAt` |

### Administrator

| ID | Cerință | Etapă | Sprint | Stare | Note |
|---|---|---|---|---|---|
| A1 | Conturi, numirea influencerilor | 1 | 4 | ⬜ | `roleGuard('ADMIN')` în client și `requireRole('ADMIN')` în server există deja |
| A2 | Categorii și tehnici | 1 | 4 | ⬜ | Citirea e gata (`GET /categories`, `/techniques`, `/ingredients`); lipsește administrarea |
| A3 | Reguli de punctare configurabile | rezervă | – | ⬜ | Deocamdată se editează în `rules.ts` |
| A4 | Provocări și rețeta săptămânii | 2 | 5 | ⬜ | `WeeklyRecipe` |
| A5 | Statistici | rezervă | – | ⬜ | |

### Calitate și constrângeri (stare transversală)

| ID | Stare | Ce există |
|---|---|---|
| Q2 (mobil) | 🟡 | Layout responsiv cu navigare jos pe telefon, text mare la pași, ținte de atingere de cel puțin 44 px. Verificat pe telefon: manual în Sprint 1 (secțiunea 7), apoi Scenariile 1 și 2 cu un script Playwright la lățime de telefon (Sprint 3). Modul pas cu pas (U5) lipsește |
| Q6 (imagini mici) | 🟡 | `CloudinaryStorage` redimensionează la 1600 px, cu `quality: auto`. Nu a fost testat cu chei reale |
| Q7 (securitate) | 🟡 | Parole hash-uite cu argon2, JWT de 15 minute, refresh token rotit în cookie httpOnly, cu detectarea refolosirii, rate limit pe login/înregistrare, validare Zod, verificarea semnăturii binare a imaginilor, Helmet |
| Q8 (audit) | ⬜ | Tabela `AuditLog` există |
| CG9 (GDPR) | 🟡 | Consimțământ, vârstă ≥ 16 și ștergerea contului sunt gata (inclusiv pozele din „Am gătit-o” și din cererile de ajutor). **De făcut:** pagina de politică de confidențialitate și găzduirea locală a fonturilor Google (acum `index.html` le încarcă de pe fonts.googleapis.com) |

## 4. Jurnal de sesiuni

| Data | Cine | Ce s-a făcut |
|---|---|---|
| 2026-12-08 | Alexandru (+ Claude Code) | Planul de implementare pe sprinturi. **Sprint 0:** monorepo, Docker Compose (db + server + client), schema Prisma completă (toate entitățile din raport), CI GitHub Actions. **Sprint 1:** autentificare (register/login/refresh/logout/me), profil, avatar, schimbarea parolei, ștergerea contului (GDPR), taxonomie, CRUD rețete cu fotografii și vizibilitate, seed cu 10 categorii, 12 tehnici, 36 de insigne, ~100 de ingrediente, 6 conturi demo și 6 rețete; client Angular cu Acasă, Caută, pagina rețetei, formularul de publicare/editare, profil, setări, login și înregistrare. 21 de teste pe server și 4 pe client |
| 2026-12-08 | Năstase Ștefan (+ Claude Code) | Verificare vizuală pe desktop (cont, rețetă, editare, ștergere, parolă, ștergerea contului, plus vizualizarea pe telefon: OK). **U3:** căutare după titlu fără diacritice și fără majuscule (`searchTitle`), cu teste. Testele citesc acum și `server/.env.test.local`, pentru cine are portul 5432 ocupat |
| 2026-12-08 | Năstase Ștefan (+ Claude Code) | **U3 „Ce am în frigider”:** endpoint `GET /recipes/by-ingredients` cu 6 teste noi, filtrul `ids` pe `GET /ingredients`, tabul nou în Caută (chips cu autocomplete, filtre, „Ai toate ingredientele” / „Îți lipsesc 2: …” pe card, stare în URL). Seed: Shakshuka fără ardei gras, usturoiul devine ingredient de bază (vezi Decizii). **U4:** selectorul de porții și unitățile uzuale pe pagina rețetei (`shared/units.ts`, 14 teste noi); s-a reparat „2 lingură” |
| 2026-12-09 | Năstase Ștefan (+ Claude Code) | **Sprint 3 (U9–U12)**, pe ramura `feature/U9-U12-gamification`, un commit pe parte. **U12:** serviciul de puncte și insigne, `GET /gamification/rules`, `GET /users/me/progress`; seed-ul trece punctele de start în registru. **U9:** „Am gătit-o” cu poză, puncte după dificultate, limite, ștergere cu retragerea punctelor; un test de concurență a găsit un deadlock, reparat (vezi Decizii). **U10, U11:** cereri de ajutor, răspunsuri, sfat util cu limita lunară; migrația `HelpRequest.photoStorageId`. **Client:** dialogul „Am gătit-o”, taburile „Am gătit-o” și „Ajutor”, sfaturile fixate, tabul „Progres”, pagina `/puncte`. Seed: pasul 5 al Shakshukăi spune „8 minute”, iar `ioana` a observat că 5 sunt de ajuns (Scenariul 1). Verificare finală cu un script Playwright (Scenariile 1 și 2, limita lunară, lățime de telefon): a găsit formularele de răspuns fără `[formGroup]`, reparate. 45 de teste noi pe server (72 în total) și 19 în client (39) |

## 5. Decizii de arhitectură

| Decizie | Motiv |
|---|---|
| Numele produsului este **Flavora** (repo-ul se numește Flavoria) | Ca în raportul de analiză |
| **3 roluri: USER, INFLUENCER, ADMIN.** Influencerul are drepturile moderatorului din raport și creează provocări | CG1 cere trei roluri, iar Scenariul 3 dă moderarea Influencerului |
| Express 5 + Prisma 7 + PostgreSQL 16, totul în TypeScript ESM | CD2. Prisma 7 folosește driver adapter (`@prisma/adapter-pg`) și `prisma.config.ts`, iar clientul se generează în `server/src/generated/prisma` (ignorat de git) |
| Schema DB **completă din Sprint 0** | Ca să nu apară conflicte de migrații când lucrăm în paralel; tabelele încă nefolosite sunt goale |
| Access token în memorie, refresh token în cookie httpOnly cu calea `/api/v1/auth` | Nu păstrăm token-uri în `localStorage`. Clientul folosește proxy-ul `ng serve` (`client/proxy.conf.mjs`), deci totul e same-origin |
| Validare cu Zod direct în handler (`Schema.parse(req.body)`) | În Express 5 `req.query` e read-only; `errorHandler` transformă `ZodError` în 400 |
| Răspuns de eroare uniform: `{ error: { code, message, details? } }` | Clientul îl citește cu `apiErrorMessage()` (`client/src/app/shared/errors.ts`) |
| Ștergerea unei rețete e logică (`status = DELETED`); ștergerea contului anonimizează rândul `User` și șterge conținutul | Punctele și deciziile de moderare trebuie să rămână consecvente |
| `StorageProvider`: `local` (dev) sau `cloudinary` (prod), ales prin `STORAGE_DRIVER` | Un coleg fără chei Cloudinary poate rula aplicația |
| Punctele se țin ca registru (`PointTransaction`); `User.points` e cache | Permite retragerea punctelor (M5) și limitele lunare/zilnice |
| `U18` (vizibilitate) implementat în Sprint 1, deși e în Etapa 2 | Costul a fost minim odată cu U2 |
| Căutarea după titlu folosește coloana `Recipe.searchTitle` = `slugify(title)`, scrisă la creare/editare; căutarea face `contains: slugify(q)` | Merge prin Prisma, fără SQL brut, și e același mecanism ca la ingrediente (`slug`). Extensia `unaccent` e folosită doar în migrație, pentru rețetele existente. **Orice cod care scrie `title` trebuie să scrie și `searchTitle`** |
| „Ce am în frigider” e un `$queryRaw` (un `GROUP BY` pe rețetă, cu `COUNT(*) FILTER`), apoi rândurile se încarcă prin Prisma și se reordonează în JS | Prisma nu poate ordona după un agregat condiționat. Apar doar rețetele care folosesc cel puțin un ingredient ales, altfel ar apărea orice rețetă cu sare. La comparația cu un enum trebuie cast explicit (`${d}::"Difficulty"`) |
| Porțiile și conversiile se calculează doar în client (`shared/units.ts`). Bucățile se rotunjesc la ½, cănile și lingurile la ¼, g/ml după mărime (sub 10 cu o zecimală, sub 100 întregi, apoi din 5 în 5). Echivalentul în căni apare doar până la 1 l | Serverul rămâne sursa cantităților originale; rotunjirile sunt cele dintr-o bucătărie reală (nimeni nu măsoară 0,33 ouă). Echivalentul în grame se rotunjește ca restul („240 ml ≈ 125 g”), pentru că densitatea e oricum aproximativă |
| **Scenariul 1:** Shakshuka din seed nu mai are ardei gras, iar `usturoi` e ingredient de bază (`isStaple`) | Ca Andrei, cu ouă, roșii, ceapă și brânză, să vadă „Ai toate ingredientele”, cum scrie în documentul de scenarii predat. Usturoiul e oricum în cămara oricui |
| **Scenariul 1:** pasul 5 al Shakshukăi spune „8 minute”, iar seed-ul are un „Am gătit-o” de la `ioana` cu nota „Ouăle ies mai bine la 5 minute, nu la 8” | Pasul spunea deja 5 minute, deci observația din scenariu nu avea sens. Așa, demo-ul arată exact textul predat |
| **Poza e obligatorie la „Mi-a ieșit”**; la „Nu a ieșit” e opțională, dar nota e obligatorie și devine cererea de ajutor | Poza e dovada că ai gătit, iar de ea depind punctele. Nota descrie problema |
| Limita de 5 „Am gătit-o” punctate e o **fereastră glisantă de 24 de ore**, nu ziua calendaristică | Nu poți strânge 10 la miezul nopții (5 la 23:59 și 5 la 00:01) |
| Limita sfaturilor utile (3 pe pereche) e pe **luna calendaristică, după ora României** (`Europe/Bucharest`, `server/src/lib/dates.ts`) | Serverul din Docker rulează în UTC; altfel, un sfat marcat pe 1 decembrie la 00:30 ar fi intrat în noiembrie |
| **Insignele pe tehnici numără rețete distincte, care nu sunt ale tale**, și **nu se retrag** la ștergerea unui „Am gătit-o” (punctele se retrag) | Altfel ai obține argintul gătind aceeași rețetă de 5 ori sau propriile rețete. O insignă retrasă ar fi o experiență proastă; punctele sunt cele care contează pentru rang |
| Autorul primește +5 doar când și cel care a gătit primește puncte | Gătitul repetat al aceleiași rețete nu trebuie să adune puncte pentru nimeni |
| Punctele de start ale conturilor demo sunt în registru, ca `ADMIN_ADJUSTMENT` cu **`sourceType 'Seed'`** | Fără ele, primul `recomputeUser` i-ar aduce pe toți la 0 și Ioana ar pierde rangul Sous-chef. `sourceType` e un tip literal: `'CookLog' \| 'HelpAnswer' \| 'Seed'` |
| Funcțiile din `gamification/service.ts` primesc clientul tranzacției; acțiunea și punctele ei sunt în aceeași tranzacție | O eroare anulează și acțiunea, și punctele |
| **Concurență:** `lockUsers` blochează utilizatorii afectați la începutul tranzacției, cu **`FOR NO KEY UPDATE`**, în ordinea id-urilor | Fără blocare, două cereri simultane ar trece amândouă de limită. Cu `FOR UPDATE` apărea deadlock, pentru că inserarea unui `CookLog` pune `FOR KEY SHARE` pe rândul `User` (cheia străină). Testat în `cooking.test.ts` |
| Listele „Am gătit-o” și „Ajutor” respectă vizibilitatea rețetei (`assertCanView`, cu `?share=`); scrierea (gătit, cerere, răspuns) cere o rețetă vizibilă și publică sau a ta (`assertCanAct`) | Jurnalele unei rețete private nu trebuie să fie publice. O singură regulă pentru toate scrierile, în `recipes/service.ts` |
| Migrația `HelpRequest.photoStorageId`: ștergerea contului șterge și pozele cererilor de ajutor directe | GDPR (U1). La cererile din „Nu a ieșit”, poza e a `CookLog`-ului și se șterge prin el |
| Marcarea ca sfat util e definitivă și cere confirmare în client; răspunsul serverului are `alreadyMarked` | Fără „demarcare” în Sprint 3; `alreadyMarked` evită ca clientul să ghicească de ce `pointsAwarded` e 0 |

## 6. Convenții

**Server: un modul pe funcționalitate**, în `server/src/modules/<nume>/`:

- `routes.ts`: rutele Express. Handlerele sunt subțiri: validează cu Zod, apelează service-ul și răspund.
- `service.ts`: logica și accesul la DB (Prisma).
- `schemas.ts`: schemele Zod pentru body și query.
- `serializers.ts`: transformă rândurile DB în JSON-ul public (nu expune niciodată `passwordHash`, e-mailul altora etc.).
- `<nume>.test.ts`: teste de integrare cu Supertest (helperele sunt în `src/test/helpers.ts`: `registerUser()`, `bearer()`, `TINY_PNG`).
- Erorile se aruncă cu `badRequest()`, `forbidden()`, `notFound()` etc. din `src/lib/errors.ts`. Express 5 prinde automat erorile din handlerele async.
- Autorizarea: `requireAuth`, `optionalAuth`, `requireRole('ADMIN', 'INFLUENCER')` din `src/middleware/auth.ts`.
- Rutele noi se înregistrează în `src/app.ts`, sub `/api/v1`.

**Client:**

- `core/api/*.api.ts`: un serviciu HTTP pe resursă. Tipurile sunt în `core/api/models.ts` și trebuie ținute în sincron cu serializatorii din server.
- `features/<zonă>/<pagină>.ts`: componente standalone, încărcate lazy din `app.routes.ts`.
- Pentru date folosește `rxResource`, pentru stare semnale, iar pentru formulare reactive forms.
- Textele din interfață sunt în română, cu diacritice. Etichetele enum-urilor sunt în `shared/labels.ts`.

**Bază de date:**

- Modifici `server/prisma/schema.prisma`, apoi rulezi `npm run db:migrate -- --name descriere_scurta` și `npm run prisma:generate` (în Prisma 7, `migrate dev` **nu** mai generează clientul).
- Nu edita migrațiile deja comise; adaugă una nouă.
- Seed-ul (`prisma/seed.ts`) trebuie să rămână idempotent (folosește `upsert`).

**Git:**

- Ramuri `feature/<ID>-<descriere>`, ex. `feature/U3-cautare-ingrediente`. PR-urile merg în `main`, iar CI-ul trebuie să fie verde.
- Mesajele de commit sunt la imperativ și menționează ID-ul cerinței, ex. `U9: endpoint „Am gătit-o” cu fotografie`.
- La final de sesiune, actualizează `PROGRESS.md`.

## 7. Probleme cunoscute și note

- **Verificarea vizuală, începută pe 2026-12-08:** pe desktop au mers contul nou, publicarea, editarea și ștergerea unei rețete, schimbarea parolei și ștergerea contului (anonimizat, rețete șterse, sesiuni închise). Probleme găsite: căutarea fără diacritice (rezolvată) și formularul de schimbare a parolei, care cere parola nouă o singură dată, fără confirmare (o greșeală de tastare te poate lăsa fără acces). Verificarea pe telefon a ieșit bine. Verificarea vizuală e încheiată.
- În testele serverului apare un `DeprecationWarning` de la `pg` („client.query() when the client is already executing a query”). Vine din interiorul Prisma 7 (create-uri imbricate) și este inofensiv.
- `prisma migrate reset` cere confirmare explicită când e rulat de un agent AI. Pentru oameni funcționează normal (`npm run db:reset`).
- Imaginea Docker `prod` a serverului nu conține Prisma CLI, deci migrațiile în producție necesită un pas separat (de rezolvat în Sprint 6).
- ESLint nu este configurat încă; există doar Prettier (`.prettierrc` în rădăcină).
- Ingredientele se aleg doar din catalog. Dacă lipsește un ingredient, se adaugă în `prisma/seed.ts`; administrarea catalogului din interfață vine cu A2.
- **Ștergerea contului unui autor** (`users/service.ts`, `deleteAccount`) îi șterge fizic rețetele. În cascadă dispar și „Am gătit-o”-urile și cererile de ajutor ale **altora** pe acele rețete, dar pozele lor rămân în stocare, iar punctele primite pentru ele nu se retrag (tranzacțiile n-au cheie străină spre `CookLog`). Observat din cod, netestat. De decis în Sprint 4–5, odată cu M5: fie retragem punctele și ștergem pozele, fie păstrăm rețetele anonimizate.
- Formularele reactive au nevoie de `[formGroup]` pe `<form>`: fără `FormsModule`, un `<form>` simplu nu emite `(ngSubmit)`, iar browserul trimite formularul și reîncarcă pagina (găsit la verificarea Sprintului 3).

## 8. Următorii pași

Mai sunt trei sprinturi. Sprintul 4 termină Etapa 1 din raport, Sprintul 5 face Etapa 2, iar Sprintul 6 e lansarea și demo-ul. Scenariul 3 (provocarea cu premii) are nevoie de ambele: raportarea și moderarea din Sprintul 4, provocările din Sprintul 5.

Tabelele pentru tot ce urmează **există deja în schemă** (schema e completă din Sprintul 0), deci migrațiile ar trebui să fie mici sau să lipsească. Ce e marcat „propunere” e o sugestie: decideți în echipă și treceți decizia în secțiunea 5.

### Sprint 4 – Social și moderare (Etapa 1)

U6, U7, U16, M1, M2, M4, A1, A2 și Q8 (AuditLog), în cinci părți.

**Partea 1 – U6: aprecieri, comentarii, distribuire**

- Server, modul nou `server/src/modules/social`:
  - `PUT` și `DELETE /recipes/:id/like`, idempotente. Actualizează `Recipe.likesCount` în aceeași tranzacție; detaliul rețetei primește `likedByMe`.
  - Puncte: +1 pentru autor (`POINTS.likeReceived`), nu pentru propria rețetă, cel mult `LIMITS.likePointsPerDay` (20) pe zi pentru autor, cu fereastră glisantă de 24 de ore ca la „Am gătit-o”. Extinde `PointSourceType` cu `'Like'`; `Like` are cheie compusă, deci `sourceId` = `<userId>:<recipeId>`.
  - Propunere: punctul se dă o singură dată pe pereche (utilizator, rețetă). La retragerea aprecierii se retrage și punctul (`revokeBySource`), iar o nouă apreciere nu mai dă puncte dacă există deja o tranzacție pentru aceeași sursă, chiar retrasă. Altfel, apreciere–retragere–apreciere ar aduna puncte.
  - Comentarii: `GET /recipes/:id/comments` (paginat, doar `VISIBLE`), `POST /recipes/:id/comments` (1–1000 de caractere, cu `assertCanAct`) și `DELETE /comments/:id` (doar autorul comentariului; moderatorii folosesc coada de moderare). Comentariile nu dau puncte: punctele răsplătesc gătitul, nu popularitatea.
- Client: butonul inimă cu numărul de aprecieri pe pagina rețetei (numărul apare și pe card) și un tab „Comentarii” lângă „Am gătit-o” și „Ajutor”. Pe telefon, „Distribuie” folosește `navigator.share`, cu „Copiază linkul” ca rezervă.
- Teste: apreciere dublă, propria rețetă, plafonul de 20, retragerea, rețetă privată, comentariu gol.

**Partea 2 – U7: colecții personale**

- `GET` și `POST /collections`, `PATCH` și `DELETE /collections/:id`, `PUT` și `DELETE /collections/:id/items/:recipeId`. Numele e unic per utilizator (`@@unique([userId, name])`), deci un nume repetat primește 409 cu mesaj clar.
- Propunere: colecțiile sunt private (le vede doar proprietarul). Rețetele altora care au fost șterse sau au devenit private nu se mai afișează în colecție.
- Client: butonul „Salvează” de pe pagina rețetei deschide un dialog cu colecțiile tale (le bifezi) și „Colecție nouă”; în profilul propriu apare un tab „Colecții”.

**Partea 3 – U16 + M1: raportarea**

- `POST /reports` cu `{ targetType, targetId, reason, details? }`. Ținta trebuie să existe și să fie vizibilă pentru cel care raportează. Nu poți raporta propriul conținut. O singură raportare deschisă pe pereche (raportor, țintă), altfel 409.
- `Report.priority` se calculează la creare (M1). Propunere: valoarea motivului (`FOOD_SAFETY` 100, `COPYRIGHT` și `ABUSE` 50, `SPAM` 20, `OTHER` 10), plus 20 dacă raportorul are cel puțin rangul Bucătar (`RANKS` din `rules.ts` promite asta). Formula merge în `rules.ts` și în `docs/gamification.md`.
- Client: „⋮ → Raportează” pe rețetă, în `cooked-tab.ts`, în `help-request-card.ts` (pentru cerere și pentru răspunsuri), pe comentarii și pe profil. Un singur dialog comun, ex. `shared/report-dialog.ts`, cu motivele traduse în `shared/labels.ts`.

**Partea 4 – M2 + M4: coada de moderare**

- `GET /moderation/reports?status=OPEN` cu `requireRole('INFLUENCER', 'ADMIN')`, ordonat după `priority` descrescător, apoi după vechime (cele mai vechi primele). Fiecare raportare vine cu o previzualizare a țintei (text, poză, autor, link). Raportările pe aceeași țintă se grupează.
- `POST /moderation/reports/:id/decision` cu `{ action, justification, suspendDays? }`. Justificarea e obligatorie (propunere: cel puțin 10 caractere). Totul se face într-o singură tranzacție:
  - `KEEP`: raportarea devine `DISMISSED`.
  - `HIDE` sau `DELETE`: ținta devine `HIDDEN` sau `DELETED`. Pentru `CookLog` și `HelpAnswer` se apelează `revokeBySource` (M5). La un `CookLog` reușit și încă vizibil se scade și `Recipe.cookedCount`, ca în `deleteCookLog` din `cooking/service.ts`.
  - `WARN_AUTHOR`: doar notificarea.
  - `SUSPEND_USER`: `suspendedUntil` = acum + `suspendDays` (propunere: 1–30 de zile). `requireAuth` blochează deja scrierile unui cont suspendat (M4).
  - În toate cazurile: toate raportările deschise pe aceeași țintă se închid cu aceeași decizie și se scrie `ModerationDecision`, un rând în `AuditLog` și câte o `Notification` de tip `REPORT_DECISION` pentru raportor și pentru autor, cu justificarea (M2). Interfața notificărilor vine în Sprintul 5, dar rândurile se scriu de acum.
  - Un moderator nu poate decide asupra propriului conținut.
- Client: pagina `/moderare` cu `roleGuard('INFLUENCER', 'ADMIN')`, link în navigare doar pentru aceste roluri, și un dialog de decizie.
- Teste: ordinea după prioritate, 403 pentru `USER`, ascunderea retrage punctele și scade `cookedCount`, contul suspendat nu mai poate scrie, conținutul ascuns dispare din liste.

**Partea 5 – A1 + A2 + Q8: panoul administratorului**

- Q8: un helper `server/src/lib/audit.ts`, ex. `audit(tx, { actorId, action, targetType, targetId, metadata })`, apelat la schimbarea rolului, la suspendare și la ridicarea ei, la deciziile de moderare, la modificările din catalog și la ștergerea unui cont.
- A1: `GET /admin/users?q=`, `PATCH /admin/users/:id/role` (`USER` ↔ `INFLUENCER`; serverul refuză numirea unui Influencer sub rangul Bucătar-șef), plus `POST` și `DELETE /admin/users/:id/suspension`.
- A2: administrarea categoriilor, tehnicilor și ingredientelor (inclusiv `isStaple`, `gramsPerMl` și `gramsPerPiece`). Un element folosit deja în rețete nu se poate șterge: 409 cu mesaj clar.
- Client: pagina `/admin` cu `roleGuard('ADMIN')` și taburile Conturi, Categorii, Tehnici, Ingrediente și Jurnal (ultimele intrări din `AuditLog`).
- **Pentru Scenariul 3:** în demo, administratorul o numește pe Cristina Influencer, dar în seed ea e deja `INFLUENCER`. Propunere: în seed devine `USER` (are 2400 de puncte, deci e Bucătar-șef) și e numită în timpul demo-ului.

**De decis în Sprintul 4:** ce se întâmplă cu rețetele unui autor care își șterge contul (secțiunea 7). Varianta A: rețetele se șterg, iar punctele și pozele legate de ele se retrag și se șterg explicit, nu prin cascadă. Varianta B: rețetele publice rămân, cu autorul anonimizat („Cont șters”). Cele private se șterg în ambele variante.

**Gata când:** toate testele trec, `ng build` merge, iar în browser merge fluxul raportare → coadă de moderare → ascundere → puncte retrase. Apoi PROGRESS.md actualizat și PR spre `main`.

### Sprint 5 – Etapa 2: comunitate și provocări

U15, U8, U5, M5, U13 și A4, în cinci părți. Partea 5 e cea mai mare și e nucleul Scenariului 3.

**Partea 1 – U15: notificări**

- Un serviciu `notify(tx, userId, type, message, link)` în `server/src/modules/notifications`. Nimeni nu primește notificări pentru propriile acțiuni.
- Unde se apelează: comentariu nou (pentru autorul rețetei), cerere de ajutor pe rețeta ta, răspuns la cererea ta, sfat util, insignă nouă, rang nou (în `recomputeUser`, când rangul crește), decizie de moderare (deja din Sprintul 4), provocare aprobată sau respinsă, câștigători, urmăritor nou, rețetă nouă de la cineva pe care îl urmărești.
- `GET /notifications` (paginat, cu `unreadCount`) și `POST /notifications/read` (toate sau o listă de id-uri).
- Client: un clopoțel cu numărul de necitite în bara de sus (și în navigarea de jos pe telefon), un meniu cu ultimele notificări și pagina `/notificari`. Propunere: interogare la 60 de secunde, fără WebSocket.

**Partea 2 – U8: urmărire și flux personalizat**

- `PUT` și `DELETE /users/:id/follow`; profilul primește numărul de urmăritori și de urmăriți și `followedByMe`.
- `GET /feed?cursor=`: rețetele noi și „Am gătit-o”-urile celor pe care îi urmărești, cele mai noi primele, cu paginare după cursor; doar conținut public și `VISIBLE`.
- Acasă: secțiunea „Din fluxul tău” pentru cine urmărește pe cineva; ceilalți văd în continuare rețetele populare și pe cele noi.

**Partea 3 – U5: modul pas cu pas pe telefon**

- Ruta `/recipes/:id/gateste`: un pas pe ecran, text mare, butoane mari Înapoi și Înainte (și swipe), o bară de progres. Porțiile alese pe pagina rețetei (U4) se păstrează.
- Ecranul rămâne aprins cu Wake Lock API (`navigator.wakeLock.request('screen')`), doar unde browserul îl suportă.
- Opțional: un cronometru când pasul conține un timp („8 minute”).
- La final, butonul „Am gătit-o” deschide `cooked-dialog.ts`.

**Partea 4 – M5: anularea punctelor obținute prin abuz**

- Ascunderea din Sprintul 4 retrage deja punctele. Rămâne anularea manuală, de către un moderator sau administrator, a punctelor unui utilizator (ex. o serie de „Am gătit-o” cu poze luate de pe internet), vizibilă în tabul Progres ca „anulat de moderare” și în `AuditLog`.
- Dacă nu s-a făcut în Sprintul 4, implementați decizia despre ștergerea contului unui autor.

**Partea 5 – U13 + A4: provocări cu sponsori (Scenariul 3)**

- Administrator (tab-uri noi în `/admin`): sponsorii (`Sponsor`), aprobarea sau respingerea provocărilor (`PENDING_APPROVAL` → `APPROVED` sau `REJECTED`, cu motiv) și rețeta săptămânii (`WeeklyRecipe`, A4), afișată pe Acasă.
- Influencer, pe o pagină ex. `/provocari/noua`: titlu, descriere, tehnică, început și sfârșit (implicit 7 zile), sponsor și premii pe locuri (`ChallengePrize` cu `placeFrom`–`placeTo`; în Scenariul 3, locul 1 primește un set de tăvi, locurile 2–3 o carte de bucate). Provocarea se salvează ca `DRAFT`, apoi „Trimite spre aprobare”.
- Ciclul de viață. Propunere, fără job programat: o provocare `APPROVED` e activă cât timp `startsAt ≤ acum < endsAt`, calculat la citire. Închiderea e manuală, cu un buton pentru creator și administrator (`CLOSED`, `closedAt`), cum cere demo-ul. La aprobare se creează insigna (`Badge` cu `challengeId`): „Câștigător – <titlu>”.
- Participarea: în `cooked-dialog.ts` apare bifa „Particip la provocarea <titlu>” când există o provocare activă (propunere: doar dacă rețeta folosește tehnica provocării). Se completează `CookLog.challengeId` și se acordă `POINTS.challengeParticipation` (+20), o singură dată per utilizator și provocare. O participare ascunsă de moderare pierde și cele 20 de puncte, ca în Scenariul 3.
- Acasă: bannerul provocării active, cu link spre pagina ei (descriere, premii, sponsor, participări).
- Câștigătorii: după închidere, creatorul alege câte un câștigător pe loc dintre primele 10 participări vizibile, în ordinea `createdAt`. Fiecare primește +100 (`POINTS.challengeWin`), insigna și o notificare, apoi bifează acordul ca sponsorul să-l contacteze (`ChallengeWinner.contactConsent`). Datele de contact ale câștigătorului le vede doar administratorul, și doar cu acord (GDPR).
- Teste: tot fluxul Scenariului 3 ca test de integrare.

### Sprint 6 – Lansare și demo

- **Deploy:** HTTPS pe domeniu propriu; platforma se alege în echipă. Imaginea Docker `prod` a serverului nu are Prisma CLI (secțiunea 7), deci e nevoie de un pas de migrare înainte de pornire (ex. un container separat care rulează `prisma migrate deploy`). Variabile de producție: secrete JWT noi, `STORAGE_DRIVER=cloudinary` cu cheile reale (testați și Q6), `CLIENT_ORIGIN` și cookie `secure`.
- **Conținut:** aproximativ 30 de rețete cu poze (proprii sau cu licență liberă, cu sursa notată), catalogul de ingrediente completat, poze reale pentru „Am gătit-o”-urile din seed (Shakshuka: `ioana`, `mihai`).
- **Teste e2e Playwright în repo** (ex. un folder `e2e/`) pentru cele 3 scenarii, pe o bază proaspăt populată din seed, ideal și în CI. La verificarea Sprintului 3, Scenariile 1 și 2 au fost parcurse cu un script Playwright local, care poate fi punctul de plecare.
- **Backup:** `pg_dump` zilnic, păstrat câteva zile, și o restaurare încercată măcar o dată.
- **CG9 (GDPR):** pagina „Politica de confidențialitate”, legată din formularul de înregistrare și din subsol, și fonturile găzduite local (acum `client/src/index.html` le încarcă de pe fonts.googleapis.com).
- **Calitate:** ESLint (angular-eslint și typescript-eslint), rulat și în CI, și câmpul „Confirmă parola nouă” în setări (secțiunea 7).
- **Pregătirea demo-ului:**
  - Înainte de demo, `npm run db:reset` în `server`: baza de dezvoltare conține acum datele de test din verificări.
  - **Limita lunară a sfaturilor utile:** ca a patra marcare să arate mesajul de limită, cele 3 sfaturi anterioare de la `ana` pentru `ioana` trebuie marcate în **aceeași lună calendaristică** (ora României) în care are loc demo-ul.
  - **Textul Scenariului 1** spune „cât îi mai trebuie până la rangul Bucătar”. Andrei are 10 puncte după primul „Am gătit-o”, deci aplicația arată corect „Mai ai 90 de puncte până la **Ajutor de bucătar**” (Bucătar e abia la 300). Prezentarea trebuie să spună rangul corect.
  - Conturi de test pentru toate cele 3 roluri și aplicația publicată pe server, nu pe localhost (cerințe din documentul de scenarii).

### Rezervă (doar dacă rămâne timp)

U14 (recomandări mai dificile), U17 (privilegii de rang), M3 (validarea rețetei săptămânii), A3 (reguli de punctare configurabile) și A5 (statistici).
