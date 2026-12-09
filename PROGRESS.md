# Flavora – stadiul proiectului

> **Citește asta înainte să începi o sesiune de lucru.** Actualizează documentul la finalul fiecărei sesiuni: tabelul de cerințe, jurnalul și secțiunea „Următorii pași”.

Ultima actualizare: **2026-12-09**. Sprint 0 (fundație), Sprint 1 (conturi și rețete), Sprint 2 (descoperire: căutare, „Ce am în frigider”, porții și unități) și Sprint 3 (gamification de bază: „Am gătit-o”, ajutor, sfat util, puncte și progres) sunt terminate. Urmează **Sprint 4 – Social și moderare**.

> **Ramuri:** Sprint 2 (`feature/U4-portii-unitati`) și Sprint 3 (`feature/U9-U12-gamification`, construită peste ea) nu sunt încă în `main` și nici împinse pe GitHub. PR-ul Sprintului 3 depinde de cel al Sprintului 2.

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

### Sprint 4 – Social și moderare

U6, U7, U16, M1, M2, M4, A1, A2 și AuditLog. Legăturile cu gamification-ul din Sprint 3:

- **U6 (aprecieri):** +1 pentru autor (`POINTS.likeReceived`), cel mult `LIMITS.likePointsPerDay` (20) pe zi. Folosește `award` din `gamification/service.ts`, cu `lockUsers` înainte de verificarea limitei. `PointSourceType` trebuie extins (ex. `'Like'`; `Like` are cheie compusă, deci `sourceId` = `<userId>:<recipeId>`).
- **U16 (raportare):** `Report.targetType` acoperă deja `COOK_LOG`, `HELP_REQUEST` și `HELP_ANSWER`. Pe pagina rețetei, butonul de raportare intră în `cooked-tab.ts` și `help-request-card.ts`.
- **M1:** prioritatea raportării ține de rangul celui care raportează (de la Bucătar, vezi `RANKS` în `rules.ts`).
- **M2 (decizia „ascunde”):** ascunderea unui `CookLog` sau `HelpAnswer` trebuie să apeleze `revokeBySource` (M5) și, pentru un `CookLog` reușit, să scadă `cookedCount`, ca `deleteCookLog` din `cooking/service.ts`.
- **A1:** numirea Influencerilor e deblocată de la rangul Bucătar-șef.
- De decis: ștergerea contului unui autor și „Am gătit-o”-urile altora pe rețetele lui (vezi secțiunea 7).

### Pregătirea demo-ului (Sprint 6)

- **Limita lunară a sfaturilor utile:** ca a patra marcare să arate mesajul de limită, cele 3 sfaturi anterioare de la `ana` pentru `ioana` trebuie marcate în **aceeași lună calendaristică** (ora României) în care are loc demo-ul.
- **Textul Scenariului 1** spune „cât îi mai trebuie până la rangul Bucătar”. Andrei are 10 puncte după primul „Am gătit-o”, deci aplicația arată corect „Mai ai 90 de puncte până la **Ajutor de bucătar**” (Bucătar e abia la 300). Prezentarea trebuie să spună rangul corect.
- Pozele reale pentru „Am gătit-o”-urile din seed (Shakshuka: `ioana`, `mihai`).
- Testele e2e Playwright pentru cele 3 scenarii: Scenariile 1 și 2 au fost deja parcurse cu un script Playwright la verificarea Sprintului 3.

### Mai departe

Sprinturile 5–6, din planul de implementare: Etapa 2 și lansarea.

- **Sprint 5:** U8, U15, U5, M5, U13 + A4 (provocări cu sponsori, ca în Scenariul 3).
- **Sprint 6:** deploy HTTPS pe domeniu propriu, ~30 de rețete cu poze, teste e2e Playwright pentru cele 3 scenarii, backup-uri.
