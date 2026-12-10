# Flavora – stadiul proiectului

> **Citește asta înainte să începi o sesiune de lucru.** Actualizează documentul la finalul fiecărei sesiuni: tabelul de cerințe, jurnalul și secțiunea „Următorii pași”.

Ultima actualizare: **2026-12-10**. Sprint 0 (fundație), Sprint 1 (conturi și rețete), Sprint 2 (descoperire: căutare, „Ce am în frigider”, porții și unități), Sprint 3 (gamification de bază: „Am gătit-o”, ajutor, sfat util, puncte și progres) și Sprint 4 (social și moderare: aprecieri, comentarii, colecții, raportare, coada de moderare, panoul administratorului) sunt terminate. **Sprint 5 – Comunitate și provocări** e în lucru: Părțile 1 (U15, notificări) și 2 (U8, urmărire și flux) sunt gata; urmează Partea 3 (U5, modul pas cu pas).

> **Ramuri:** Sprinturile 0–4 sunt în `main` (Sprinturile 2 și 3 prin PR #1, Sprintul 4 prin PR #2). Sprintul 5 se face pe ramura `feature/sprint5-comunitate`, cu un commit pe parte. Orice lucru nou pornește dintr-o ramură creată din `main`.

---

## Ești nou în proiect? Începe aici

**1. Pornește aplicația.** Îți trebuie Node 22, Docker Desktop și Git.

```bash
git clone https://github.com/Horo27/Flavora.git && cd Flavora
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
4. Parcurge Scenariile 1 și 2 în aplicație, cu conturile demo (`andrei`, `ana`, `ioana`), apoi moderarea din Scenariul 3 (`admin` o numește pe `cristina` Influencer, iar ea decide în `/moderare`).

**3. Cum lucrăm** (a mers bine la Sprinturile 2–4):

1. O ramură nouă pe sprint sau pe cerință, din `main` actualizat: `git checkout main && git pull`, apoi ex. `git checkout -b feature/U6-U7-social`.
2. Un plan scurt în `docs/plan-sprint5.md`: ce intră, deciziile și împărțirea pe părți. Planurile din secțiunea 8 sunt punctul de plecare. La final, planul se șterge, iar ce contează trece aici.
3. O parte = un commit, cu teste. Înainte de commit: `npm test` în `server`, iar în `client` `npx ng test --watch=false` și `npx ng build`.
4. Verifică fiecare parte în browser, cu conturile demo, și la lățime de telefon (DevTools → Toggle device toolbar).
5. La final: actualizezi acest fișier (tabelul din secțiunea 3, jurnalul, deciziile, pașii următori), faci push și deschizi un PR spre `main`. CI-ul trebuie să fie verde.

**Dacă lucrezi cu Claude Code:**

- Începe cu „Citește PROGRESS.md și docs/plan-sprint5.md, apoi implementează partea 1”. Cere-i să lucreze o parte pe rând și să se oprească înainte de commit, ca să verifici în browser.
- Din Sprintul 4 a mers și varianta fără opriri între părți: Claude verifică singur fiecare parte cu un script Playwright local, necomis (desktop și 390 px), face commitul și trece mai departe, iar la final dă un singur rezumat și se oprește înainte de push și PR. Regulile de oprire trebuie scrise în plan.
- `prisma migrate dev` e interactiv, deci Claude nu-l poate rula. Claude scrie migrația de mână în `server/prisma/migrations/<timestamp>_<nume>/migration.sql`, rulează `npm run db:deploy` și `npm run prisma:generate`, apoi verifică cu `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, care trebuie să răspundă că migrația e goală.
- `npm run db:reset` șterge baza de dezvoltare. Prisma îi cere lui Claude acordul tău explicit.

**4. Capcane** (fiecare a costat deja timp):

- Orice cod care scrie `Recipe.title` trebuie să scrie și `searchTitle` (secțiunea 5).
- Punctele se dau și se retrag **doar** prin `award` și `revokeBySource` din `gamification/service.ts`, în aceeași tranzacție cu acțiunea, cu `lockUsers` înainte de verificarea unei limite. Nu modifica direct `User.points`.
- Pe orice `<form>` cu formular reactiv pune `[formGroup]`, altfel pagina se reîncarcă la trimitere (secțiunea 7).
- Listele publice filtrează `status: 'VISIBLE'`. Conținutul ascuns de moderare (`HIDDEN`) nu trebuie să apară nicăieri (liste, contoare, colecții, sfaturi utile); doar moderatorii îl mai văd.
- Acțiunile de moderare și de administrare scriu în jurnal cu `audit(tx, …)` (`server/src/lib/audit.ts`), în aceeași tranzacție. Un cont șters (`deletedAt`) nu mai primește puncte (`award`) și nici notificări (`notify`).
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

Verificare rapidă: `cd server && npm test` (125 de teste; dacă portul 5432 e ocupat la tine, pune `DATABASE_URL` cu portul tău în `server/.env.test.local`, ignorat de git) și `cd client && npx ng test --watch=false` (61 de teste).

## 3. Stare pe cerințe

Legendă: ✅ gata (cu teste) · 🟡 parțial · ⬜ neînceput. „Etapa” vine din prioritizarea din raport (secțiunea 6).

### Utilizator

| ID | Cerință | Etapă | Sprint | Stare | Note / fișiere |
|---|---|---|---|---|---|
| U1 | Cont, profil, ștergerea contului | 1 | 1 | ✅ | `server/src/modules/auth`, `users`; `client/.../features/auth`, `profile/settings-page.ts`. Vârsta ≥ 16 și consimțământ GDPR la înregistrare; la ștergere, contul este anonimizat și datele șterse. Din Sprintul 4 (Varianta B), rețetele publice și „doar cu link” rămân, cu autorul „Cont șters”; cele private se șterg (testat în `users.test.ts`) |
| U2 | Publicarea, editarea și ștergerea rețetelor | 1 | 1 | ✅ | `server/src/modules/recipes`; `client/.../features/recipes/recipe-form-page.*`. Până la 6 fotografii, ștergerea este logică (`status = DELETED`) |
| U3 | Căutare, filtrare, sortare | 1 | 2 | ✅ | Tabul „După nume”: căutare după titlu, cu sau fără diacritice (`Recipe.searchTitle`), filtre după categorie, dificultate, timp și tehnică, sortare noi/populare/gătite (`GET /recipes`). Tabul „Ce am în frigider”: `GET /recipes/by-ingredients?ids=…` (`listByIngredients` în `recipes/service.ts`, SQL brut), ingredientele de bază (`isStaple`) sunt considerate existente, sortare după ingredientele lipsă, apoi `cookedCount`; răspunsul are `missingCount` și `missing[]`. Client: `features/search/search-page.ts` + `fridge-search.ts`; selecția stă în URL (`/search?tab=frigider&ing=1,2,3`), rezolvată prin `GET /ingredients?ids=…` |
| U4 | Porții și unități de măsură uzuale | 1 | 2 | ✅ | Doar în client. `shared/units.ts` (cu `units.spec.ts`): `scaleQuantity`, `formatAmount` (½ buc., „2 linguri” cu plural corect, g/ml rotunjite, kg/l de la 1000) și `equivalent` (CS5: „240 ml ≈ 125 g”, „≈ 2 căni”, „≈ 330 g”), pe baza `Ingredient.gramsPerMl` / `gramsPerPiece`. Pe pagina rețetei: selector − / + (1–50) deasupra listei de ingrediente și „Revino la N porții” |
| U5 | Mod pas cu pas pe telefon | 2 | 5 | ⬜ | |
| U6 | Aprecieri, comentarii, distribuire | 1 | 4 | ✅ | `server/src/modules/social`: `PUT`/`DELETE /recipes/:id/like` (idempotente, `{ liked, likesCount }`), `GET`/`POST /recipes/:id/comments`, `DELETE /comments/:id` (doar autorul). +1 pentru autor o singură dată pe pereche, cel mult 20 în 24 de ore; detaliul rețetei are `likedByMe` și `commentsCount`. Client: inima pe pagina rețetei (optimist), aprecierile pe card, tabul `features/recipes/comments-tab.ts`, „Distribuie” (`shared/share.ts`: `navigator.share` pe telefon, altfel „Copiază linkul”) |
| U7 | Colecții personale | 1 | 4 | ✅ | `server/src/modules/collections` (`/collections`, `PUT`/`DELETE /collections/:id/items/:recipeId`). Private; numele unic fără majuscule; se salvează doar rețetele publice și vizibile sau ale tale. Client: `features/collections/` (dialogul „Salvează”, tabul „Colecții” din profil, pagina `/colectii/:id`) |
| U8 | Urmărire și flux personalizat | 2 | 5 | ✅ | `server/src/modules/follows`: `PUT`/`DELETE /users/:id/follow` (idempotente, `{ following, followersCount }`), `GET /feed?cursor=&limit=` (rețetele publice și vizibile și „Am gătit-o”-urile reușite ale celor urmăriți, pe rețete publice; cursor opac, cu `nextCursor` și `followingCount`). Profilul are `followedByMe`. Notificări `FOLLOW` (o singură dată pe pereche) și `NEW_RECIPE` (când rețeta devine publică, o singură dată). Client: butonul „Urmărește” / „Urmărești” pe profil (`features/profile/profile-page.ts`), secțiunea „Din fluxul tău” pe Acasă (`features/home/home-page.ts`, `feed-item.ts`), cu „Arată mai multe” |
| U9 | „Am gătit-o” cu fotografie | 1 | 3 | ✅ | `server/src/modules/cooking`: `POST /recipes/:id/cooked` (multipart; poza obligatorie la `SUCCESS`, nota obligatorie la `FAILED`), `GET /recipes/:id/cooked`, `DELETE /cooked/:id` (retrage punctele, scade `cookedCount`). `FAILED` creează automat un `HelpRequest`. Client: butonul și `features/recipes/cooked-dialog.ts`, tabul `cooked-tab.ts`, `shared/photo-picker.ts`. Seed: „Am gătit-o” de la `ioana` și `mihai` pe Shakshuka |
| U10 | Cerere de ajutor pe rețetă | 1 | 3 | ✅ | `server/src/modules/help`: `POST`/`GET /recipes/:id/help` (cerere directă, poză opțională), `POST /help/:id/answers`. Client: tabul `help-tab.ts` + `help-request-card.ts`. După „Nu a ieșit”, pagina deschide tabul Ajutor cu cererea evidențiată |
| U11 | „Sfat util” marcat de autor | 1 | 3 | ✅ | `POST /answers/:id/useful`: doar autorul rețetei, nu propriul răspuns, definitiv; +15, cel mult 3 pe lună pentru aceeași pereche (peste limită: fixat, fără puncte). Detaliul rețetei are `usefulTips` (ultimele 3) și `helpRequestsCount`; client: caseta `useful-tips.ts` deasupra ingredientelor |
| U12 | Puncte, ranguri, insigne, progres | 1 | 3 | ✅ | `server/src/modules/gamification`: `service.ts` (`award`, `revokeBySource`, `recomputeUser`, `checkTechniqueBadges`, `lockUsers`), `progress.ts` (`GET /users/me/progress`), `GET /gamification/rules`. Client: tabul „Progres” din profil (`features/profile/progress-tab.ts`, `?tab=progres`), pagina `/puncte` (Q3, `features/gamification/points-page.ts`), calculele în `shared/gamification.ts`. Regulile: [docs/gamification.md](docs/gamification.md) |
| U13 | Provocarea săptămânală | 2 | 5 | ⬜ | `Challenge`, `ChallengePrize`, `ChallengeWinner`, `Sponsor` |
| U14 | Recomandări mai dificile | rezervă | – | ⬜ | |
| U15 | Notificări | 2 | 5 | 🟡 | `server/src/modules/notifications`: `notify(tx, [...], actorId?)` în aceeași tranzacție cu acțiunea, textele și linkurile în `messages.ts`. Tipuri gata: `COMMENT`, `HELP_REQUEST` (inclusiv din „Nu a ieșit”), `HELP_ANSWER`, `USEFUL_TIP`, `BADGE`, `RANK_UP` (în `award`), `REPORT_DECISION`. API: `GET /notifications` (paginat, `?unread=true`, cu `unreadCount`), `GET /notifications/unread-count`, `POST /notifications/read` (`{ ids? }`). Client: clopoțelul din bara de sus (`features/notifications/notification-bell.ts`), pagina `/notificari`, starea în `core/notifications/notification-center.ts` (interogare la 60 s). `FOLLOW` și `NEW_RECIPE` din Partea 2 (U8). **Lipsește:** `CHALLENGE` (Partea 5) |
| U16 | Raportarea conținutului | 1 | 4 | ✅ | `server/src/modules/reports`: `POST /reports` pentru rețete, „Am gătit-o”, comentarii, cereri de ajutor, răspunsuri și profiluri; `targets.ts` (`resolveTarget`) găsește autorul, rețeta și previzualizarea. Raportare dublă (cât e deschisă) 409, propriul conținut 400. Client: `shared/report-menu.ts` („⋮ → Raportează”, ascuns pe conținutul propriu și fără cont) și `shared/report-dialog.ts` |
| U17 | Privilegii de rang | rezervă | – | ⬜ | |
| U18 | Vizibilitate publică / privată / doar cu link | 2 | 1 | ✅ | Implementată devreme, pentru că venea aproape gratis odată cu U2: `visibility` + `shareToken`, link `/recipes/:id?share=<token>` |

### Influencer (= moderator)

| ID | Cerință | Etapă | Sprint | Stare | Note |
|---|---|---|---|---|---|
| M1 | Raportări ordonate după prioritate | 1 | 4 | ✅ | `REPORT_PRIORITY` / `reportPriority` în `rules.ts`, calculată la creare și documentată în [docs/gamification.md](docs/gamification.md). Coada ordonează după prioritate, apoi după vechime |
| M2 | Decizie motivată, comunicată ambelor părți | 1 | 4 | ✅ | `server/src/modules/moderation`: `GET /moderation/reports` (grupate pe țintă, cu previzualizare) și `POST /moderation/reports/:id/decision` (`KEEP`, `HIDE`, `DELETE`, `WARN_AUTHOR`, `SUSPEND_USER`, justificare ≥ 10 caractere). O tranzacție: închide toate raportările deschise pe țintă, retrage punctele, scrie `ModerationDecision`, `AuditLog` și notificările (`messages.ts`). Client: `/moderare` (`features/moderation/`), linkul doar pentru Influenceri și admini |
| M3 | Validarea propunerilor pentru rețeta săptămânii | rezervă | – | ⬜ | |
| M4 | Suspendarea temporară | 1 | 4 | ✅ | Din coada de moderare (`SUSPEND_USER`, 1–30 de zile) și din `/admin` → Conturi. `requireAuth` blochează scrierile (în afară de ștergerea contului, GDPR) și spune până când: „Contul tău este suspendat până la 11 decembrie 2026 la 14:11…” (`formatDateTime`, ora României) |
| M5 | Anularea punctelor obținute prin abuz | 2 | 5 | 🟡 | **Gata (Sprint 4):** ascunderea sau ștergerea din moderare retrage automat punctele unui „Am gătit-o” (și +5 ale autorului) sau ale unui sfat util. **Lipsă:** anularea manuală a punctelor unui utilizator |

### Administrator

| ID | Cerință | Etapă | Sprint | Stare | Note |
|---|---|---|---|---|---|
| A1 | Conturi, numirea influencerilor | 1 | 4 | ✅ | `server/src/modules/admin/users.ts`: `GET /admin/users?q=` (cu e-mailul), `PATCH /admin/users/:id/role` (`USER` ↔ `INFLUENCER`, doar de la Bucătar-șef; conturile ADMIN nu se schimbă), `POST`/`DELETE /admin/users/:id/suspension`. Client: `/admin` → Conturi (`features/admin/users-tab.ts`) |
| A2 | Categorii și tehnici | 1 | 4 | ✅ | `server/src/modules/admin/catalog.ts`: CRUD pentru categorii, tehnici (o tehnică nouă primește cele 3 insigne) și ingrediente (`isStaple`, `gramsPerMl`, `gramsPerPiece`), sub `/admin`. Nume duplicat 409, element folosit 409 „Categoria este folosită în N rețete”. Client: tabul comun `features/admin/catalog-tab.ts` |
| A3 | Reguli de punctare configurabile | rezervă | – | ⬜ | Deocamdată se editează în `rules.ts` |
| A4 | Provocări și rețeta săptămânii | 2 | 5 | ⬜ | `WeeklyRecipe` |
| A5 | Statistici | rezervă | – | ⬜ | |

### Calitate și constrângeri (stare transversală)

| ID | Stare | Ce există |
|---|---|---|
| Q2 (mobil) | 🟡 | Layout responsiv cu navigare jos pe telefon, text mare la pași, ținte de atingere de cel puțin 44 px. Verificat pe telefon: manual în Sprint 1 (secțiunea 7), apoi Scenariile 1 și 2 cu un script Playwright la lățime de telefon (Sprint 3), iar în Sprintul 4 părțile 3–5 și fluxul de moderare din Scenariul 3, la 390 px. Modul pas cu pas (U5) lipsește |
| Q6 (imagini mici) | 🟡 | `CloudinaryStorage` redimensionează la 1600 px, cu `quality: auto`. Nu a fost testat cu chei reale |
| Q7 (securitate) | 🟡 | Parole hash-uite cu argon2, JWT de 15 minute, refresh token rotit în cookie httpOnly, cu detectarea refolosirii, rate limit pe login/înregistrare, validare Zod, verificarea semnăturii binare a imaginilor, Helmet |
| Q8 (audit) | ✅ | `server/src/lib/audit.ts` (`audit(tx, …)`), apelat la deciziile de moderare, schimbarea rolului, suspendare și ridicarea ei, catalog și ștergerea unui cont. `GET /admin/audit`, afișat în `/admin` → Jurnal (`features/admin/audit-tab.ts`, textele în `shared/admin.ts`) |
| CG9 (GDPR) | 🟡 | Consimțământ, vârstă ≥ 16 și ștergerea contului sunt gata (inclusiv pozele din „Am gătit-o” și din cererile de ajutor). **De făcut:** pagina de politică de confidențialitate și găzduirea locală a fonturilor Google (acum `index.html` le încarcă de pe fonts.googleapis.com) |

## 4. Jurnal de sesiuni

| Data | Cine | Ce s-a făcut |
|---|---|---|
| 2026-12-08 | Alexandru (+ Claude Code) | Planul de implementare pe sprinturi. **Sprint 0:** monorepo, Docker Compose (db + server + client), schema Prisma completă (toate entitățile din raport), CI GitHub Actions. **Sprint 1:** autentificare (register/login/refresh/logout/me), profil, avatar, schimbarea parolei, ștergerea contului (GDPR), taxonomie, CRUD rețete cu fotografii și vizibilitate, seed cu 10 categorii, 12 tehnici, 36 de insigne, ~100 de ingrediente, 6 conturi demo și 6 rețete; client Angular cu Acasă, Caută, pagina rețetei, formularul de publicare/editare, profil, setări, login și înregistrare. 21 de teste pe server și 4 pe client |
| 2026-12-08 | Năstase Ștefan (+ Claude Code) | Verificare vizuală pe desktop (cont, rețetă, editare, ștergere, parolă, ștergerea contului, plus vizualizarea pe telefon: OK). **U3:** căutare după titlu fără diacritice și fără majuscule (`searchTitle`), cu teste. Testele citesc acum și `server/.env.test.local`, pentru cine are portul 5432 ocupat |
| 2026-12-08 | Năstase Ștefan (+ Claude Code) | **U3 „Ce am în frigider”:** endpoint `GET /recipes/by-ingredients` cu 6 teste noi, filtrul `ids` pe `GET /ingredients`, tabul nou în Caută (chips cu autocomplete, filtre, „Ai toate ingredientele” / „Îți lipsesc 2: …” pe card, stare în URL). Seed: Shakshuka fără ardei gras, usturoiul devine ingredient de bază (vezi Decizii). **U4:** selectorul de porții și unitățile uzuale pe pagina rețetei (`shared/units.ts`, 14 teste noi); s-a reparat „2 lingură” |
| 2026-12-09 | Năstase Ștefan (+ Claude Code) | **Sprint 3 (U9–U12)**, pe ramura `feature/U9-U12-gamification`, un commit pe parte. **U12:** serviciul de puncte și insigne, `GET /gamification/rules`, `GET /users/me/progress`; seed-ul trece punctele de start în registru. **U9:** „Am gătit-o” cu poză, puncte după dificultate, limite, ștergere cu retragerea punctelor; un test de concurență a găsit un deadlock, reparat (vezi Decizii). **U10, U11:** cereri de ajutor, răspunsuri, sfat util cu limita lunară; migrația `HelpRequest.photoStorageId`. **Client:** dialogul „Am gătit-o”, taburile „Am gătit-o” și „Ajutor”, sfaturile fixate, tabul „Progres”, pagina `/puncte`. Seed: pasul 5 al Shakshukăi spune „8 minute”, iar `ioana` a observat că 5 sunt de ajuns (Scenariul 1). Verificare finală cu un script Playwright (Scenariile 1 și 2, limita lunară, lățime de telefon): a găsit formularele de răspuns fără `[formGroup]`, reparate. 45 de teste noi pe server (72 în total) și 19 în client (39) |
| 2026-12-09 | davidutzuu (+ Claude Code) | **Sprint 4 (U6, U7, U16, M1, M2, M4, A1, A2, Q8)**, pe ramura `feature/sprint4-social-moderare`, un commit pe parte. **U6:** aprecieri cu puncte (o dată pe pereche, cel mult 20 în 24 h), comentarii, „Distribuie”. **U7:** colecții private. **U16 + M1:** raportarea, cu prioritate. **M2 + M4:** coada de moderare grupată pe țintă, deciziile cu retragerea punctelor, notificări, suspendare; un test de concurență arată că două decizii simultane dau 200 și 409. **A1 + A2 + Q8:** panoul `/admin` (conturi, rolul de Influencer, suspendări, catalog, jurnal), ștergerea contului în Varianta B, `cristina` devine `USER` în seed. Părțile 1 și 2 verificate în browser de davidutzuu; părțile 3–5 verificate de Claude cu scripturi Playwright locale, pe desktop și la 390 px (au găsit un spațiu lipsă în coadă, un comentariu care descria greșit formatul datei din mesajul de suspendare și textul din Setări, care spunea încă că rețetele se șterg). Final: fluxul de moderare din Scenariul 3 cap-coadă. 53 de teste noi pe server (125) și 22 în client (61). Înainte de PR, la cererea lui davidutzuu: un cont suspendat își poate șterge contul (`requireAuthAllowSuspended`, doar pe `DELETE /users/me`) |
| 2026-12-10 | Alexandru (+ Claude Code) | **Sprint 5, Partea 1 (U15)**, pe ramura `feature/sprint5-comunitate`. **Server:** notificări la comentariu, cerere de ajutor (directă sau din „Nu a ieșit”), răspuns, sfat util (cu punctele sau fără, peste limită), insignă nouă și rang nou; citirea și marcarea ca citite. **Client:** clopoțelul cu numărul de necitite și meniul cu ultimele 5, pagina `/notificari` (Toate / Necitite, „Marchează toate ca citite”, „Arată mai multe”), ruta `/profil` (redirecționează la profilul propriu) și `?cerere=<id>` pe pagina rețetei, care evidențiază cererea de ajutor. Verificat cu un script Playwright local, pe desktop și la 390 px: a găsit insigna `small` din Material 3, care e doar un punct, fără cifră (reparat). 8 teste noi pe server (133) și 3 în client (64). Clientul Prisma generat local era vechi (fără migrațiile din Sprinturile 2–4): după un `git pull`, rulați `npm run prisma:generate` |
| 2026-12-10 | Alexandru (+ Claude Code) | **Sprint 5, Partea 2 (U8)**, pe aceeași ramură. **Server:** modulul `follows` (urmărire, flux cu paginare după cursor peste două tabele, notificările `FOLLOW` și `NEW_RECIPE`), `followedByMe` pe profil; crearea și editarea rețetei rulează acum într-o tranzacție, ca notificarea urmăritorilor să fie atomică. **Client:** butonul „Urmărește” (optimist; vizitatorul e trimis la login și adus înapoi), „Din fluxul tău” pe Acasă (rețetă nouă cu cardul obișnuit, „Am gătit-o” cu poza și nota), un îndemn pentru cine nu urmărește pe nimeni. Verificat cu Playwright pe desktop și la 390 px: urmărire, notificarea lui `ioana`, rețeta nouă primă în flux și în clopoțel, „Arată mai multe”, butonul pentru vizitator. 6 teste noi pe server (139), clientul neschimbat la 64 |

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
| Ștergerea unei rețete e logică (`status = DELETED`); ștergerea contului anonimizează rândul `User` și șterge conținutul (din Sprintul 4, cu excepția rețetelor publice și „doar cu link”, vezi Varianta B mai jos) | Punctele și deciziile de moderare trebuie să rămână consecvente |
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
| **Aprecieri (U6):** +1 pentru autor (`LIKE_RECEIVED`, `sourceType 'Like'`, `sourceId` = `<userId>:<recipeId>`) o singură dată pe pereche; la retragerea aprecierii punctul se retrage, iar o nouă apreciere nu mai dă puncte dacă există deja o tranzacție pentru aceeași sursă, chiar retrasă. Cel mult 20 de puncte din aprecieri în 24 de ore (fereastră glisantă) pe autor; peste limită aprecierea se înregistrează fără punct. Propria rețetă nu dă puncte. **Comentariile nu dau puncte** | Altfel apreciere–retragere–apreciere ar aduna puncte. Punctele răsplătesc gătitul, nu popularitatea |
| Aprecierile și comentariile unei rețete „doar cu link” le poate citi oricine are linkul, dar aprecierea și comentariul cer `assertCanAct` (rețetă publică sau proprie) | Aceeași regulă ca la gătit și ajutor (secțiunea 5, mai sus) |
| **Colecțiile (U7) sunt private.** Numele e unic per utilizator **fără să conteze majusculele** (verificat în service; indexul din DB prinde doar potrivirea exactă). Se pot salva doar rețetele **publice și vizibile, sau ale tale**; aceeași regulă decide ce se afișează și ce se numără. Rețetele ascunse rămân în colecție și reapar dacă redevin vizibile | Aprobat după Partea 2. Rețetele „doar cu link” ale altora nu s-ar putea deschide din colecție |
| **Prioritatea raportării (M1):** `FOOD_SAFETY` 100, `COPYRIGHT` și `ABUSE` 50, `SPAM` 20, `OTHER` 10, plus 20 dacă raportorul are cel puțin rangul Bucătar. În `rules.ts` (`REPORT_PRIORITY`, `reportPriority`) și în [docs/gamification.md](docs/gamification.md) | Siguranța alimentară e cea mai urgentă; rangul promite că raportările tale contează mai mult |
| **Raportarea (U16):** la `OTHER` detaliile sunt obligatorii. O nouă raportare a aceluiași conținut de același utilizator e refuzată (409) doar cât timp cea veche e deschisă. Propriul conținut sau propriul cont: 400. Conținutul „doar cu link” se raportează cu `share`. Un cont șters nu se poate raporta | Un moderator are nevoie de context la „Altceva”; după o decizie, conținutul poate fi raportat din nou |
| **Decizia de moderare (M2):** justificare de cel puțin 10 caractere; `suspendDays` 1–30, doar la `SUSPEND_USER`. Pentru un profil (`USER`) doar `KEEP`, `WARN_AUTHOR` și `SUSPEND_USER`; dacă ținta nu mai există, doar `KEEP`. Moderatorul nu decide pe propriul conținut sau cont (403). Decizia se ia pe raportarea cu prioritatea cea mai mare din grup (la egalitate, cea mai veche) și le închide pe toate cele deschise pe aceeași țintă. Un admin nu poate fi suspendat (403), dar poate fi avertizat. O suspendare mai lungă deja în vigoare nu se scurtează. `HIDE` pe un conținut deja `DELETED` îl lasă `DELETED` | `User` nu are `status`. O singură decizie per țintă evită decizii contradictorii; un test de concurență arată că două decizii simultane dau 200 și 409 |
| **Ascunderea retrage punctele (M5, parțial):** `HIDE`/`DELETE` pe un „Am gătit-o” retrage punctele celui care a gătit și +5 ale autorului și scade `cookedCount`; pe un răspuns, cele +15 ale sfatului util. Insignele rămân. După retragere, rețeta poate fi punctată din nou printr-un „Am gătit-o” nou (`ALREADY_REWARDED` numără doar tranzacțiile neretrase) | Ca în Scenariul 3; insignele nu se retrag (decizie din Sprintul 3) |
| **Notificări la decizie:** câte o `REPORT_DECISION` pentru fiecare raportor și pentru autor, cu acțiunea și justificarea (`moderation/messages.ts`). Raportorii nu sunt numiți în notificarea autorului; moderatorul care a raportat și el nu primește notificare pentru propria decizie; la o rețetă ascunsă sau ștearsă notificarea nu are link. Fără interfață până în Sprintul 5 | Confidențialitatea raportorilor. Un link spre o rețetă ascunsă ar da 404 |
| **Un cont suspendat își poate șterge contul** (`DELETE /users/me` folosește `requireAuthAllowSuspended` din `middleware/auth.ts`), cu parola, ca oricine. Toate celelalte scrieri rămân blocate | Dreptul la ștergerea datelor (GDPR, U1) nu se suspendă. Decis de davidutzuu înainte de PR |
| **Mesajul pentru contul suspendat:** „Contul tău este suspendat până la 11 decembrie 2026 la 14:11. Poți citi, dar nu poți publica sau modifica nimic.” (ora României, `formatDateTime`), fără `details` | Clientul ar afișa primul detaliu în locul mesajului |
| **Navigare:** „Moderare” (Influencer și admin) stă între „Publică” și „Profil”, „Admin” după el. Linkurile din bara de jos se împart egal pe lățime | Să încapă și 6 linkuri la 390 px |
| **Rolul de Influencer (A1):** doar `USER` ↔ `INFLUENCER`, și numirea doar de la rangul Bucătar-șef (altfel 400: „Rolul de Influencer se dă doar de la rangul Bucătar-șef (2000 de puncte). Ana are rangul Bucătar, cu 425 de puncte.”). Conturile ADMIN: 403. Același rol încă o dată nu schimbă nimic și nu intră în jurnal. În interfață, sub Bucătar-șef apare doar o explicație, fără buton | Rangul promite moderarea; rolul ADMIN nu se gestionează din aplicație |
| **Suspendarea din panou (M4):** 1–30 de zile și un motiv de cel puțin 10 caractere. Durata se pune exact cum o alege adminul, deci poate și scurta o suspendare. Ridicarea e idempotentă și intră în jurnal doar dacă era suspendat. Adminul nu se suspendă pe sine și nici alt admin (403). Contul suspendat nu primește notificare; vede data când încearcă să scrie | Adminul trebuie să poată corecta o suspendare greșită; nu există încă un tip de notificare potrivit |
| **Catalogul (A2):** nume de 2–60 de caractere, unic fără majuscule și fără diacritice (același slug); descrierea tehnicii cel mult 500; `gramsPerMl` în (0, 10], `gramsPerPiece` în (0, 5000]. Redenumirea schimbă și slug-ul. O tehnică nouă primește cele 3 insigne (`techniqueBadges` în `rules.ts`, folosit și de seed), iar redenumirea le actualizează numele. Nu se șterge nimic folosit: o categorie cu rețete (inclusiv șterse logic), o tehnică folosită în rețete sau provocări ori cu insigne câștigate, un ingredient din rețete (409 cu numărul) | Căutarea și „Ce am în frigider” merg pe slug. Cheile străine ar bloca oricum ștergerea, dar cu un mesaj neclar |
| **Jurnalul (Q8):** `audit(tx, …)` în aceeași tranzacție cu acțiunea. Afișează numele de acum al țintei (un cont șters apare „Cont șters”), iar la catalog numele de la momentul acțiunii. La ștergerea unui cont se scriu doar cifre (rețete păstrate, rețete private șterse) | Jurnalul nu trebuie să păstreze date personale după ștergere |
| **Ștergerea contului: Varianta B.** Rețetele `PUBLIC` și `LINK` rămân, cu autorul „Cont șters”. Cele `PRIVATE` se șterg fizic dacă nimeni altcineva nu are pe ele „Am gătit-o”, cereri de ajutor sau comentarii; altfel logic (`DELETED`), fără poze. Un cont șters nu mai primește puncte (`award`) și nici notificări (`notify`). Textul din Setări explică ce rămâne | „Am gătit-o”-urile, cererile de ajutor și punctele altora pe acele rețete nu mai dispar prin cascadă (problema din secțiunea 7) |
| **Notificări (U15): cine primește ce.** Comentariu → autorul rețetei. Cerere de ajutor (directă sau din „Nu a ieșit”) → autorul rețetei. Răspuns → cel care a cerut ajutorul (nu și autorul rețetei). Sfat util → cel care a răspuns, cu punctele doar dacă le-a primit. Insignă nouă → cel care a gătit. Rang nou → doar la creștere, din `award` (deci pentru orice sursă de puncte), dar nu pentru punctele de start din seed. Nimeni nu e notificat pentru propriile acțiuni (`notify(tx, [...], actorId)`) și nici un cont șters | Textele sunt în `notifications/messages.ts`, cu un fragment de cel mult 80 de caractere din comentariu, cerere sau răspuns |
| **Notificări: linkuri.** Linkurile sunt rute din client: `/recipes/<id>?tab=comentarii`, `/recipes/<id>?tab=ajutor&cerere=<id>` (cererea apare evidențiată) și `/profil?tab=progres` pentru insigne și ranguri. `/profil` redirecționează la `/u/<username>`, păstrând parametrii | Numele de utilizator se poate schimba din Setări, deci un link `/u/<username>` salvat ar putea muri |
| **Fluxul (U8): ce intră.** Rețetele `PUBLIC` și `VISIBLE` ale celor urmăriți și „Am gătit-o”-urile lor reușite și vizibile, doar pe rețete publice și vizibile (oricine ar fi autorul). Nu intră eșecurile (ele sunt cereri de ajutor), conținutul ascuns, rețetele private sau „doar cu link”. Rețetele populare și cele noi rămân pe Acasă pentru toți, sub flux | Fluxul arată ce gătesc oamenii, nu doar ce publică. Un „Am gătit-o” pe o rețetă devenită privată ar duce la o pagină inaccesibilă |
| **Fluxul: paginare după cursor, nu după pagină.** Ordinea e (`createdAt`, tip, `id`) descrescător, cu rețetele înaintea „Am gătit-o”-urilor la același moment. Se cer `limit + 1` rânduri din fiecare tabel, se combină în JS, iar cursorul (base64url, opac pentru client) e ultimul element trimis | Cu paginile numerotate, un element nou ar împinge restul și „Arată mai multe” ar repeta elemente. Testul din `follows.test.ts` parcurge tot fluxul cu `limit=3`, inclusiv elemente la aceeași secundă |
| **Notificările U8 nu se repetă.** `FOLLOW`: o singură dată pe pereche (urmărire–renunțare–urmărire nu mai notifică; se verifică după link). `NEW_RECIPE`: când rețeta devine publică (la creare sau la editare din privată / „doar cu link”), o singură dată pe rețetă. Urmăritorii o primesc doar dacă urmăresc autorul în acel moment | Altfel butonul „Urmărește” sau comutarea vizibilității ar putea trimite notificări la nesfârșit |
| **Notificări: interogare la 60 de secunde, fără WebSocket.** `NotificationCenter` cere `GET /notifications/unread-count` cât timp ești logat și tabul e vizibil, plus imediat când revii în tab. Clopoțelul stă în bara de sus, care e vizibilă și pe telefon, nu în navigarea de jos | Destul pentru o rețea de rețete și fără infrastructură în plus la deploy. Navigarea de jos are deja până la 6 linkuri pentru admin |
| **Notificările se marchează ca citite doar explicit:** la click pe notificare sau cu „Marchează toate ca citite”, nu la deschiderea meniului. `POST /notifications/read` merge și pentru un cont suspendat (`requireAuthAllowSuspended`) | Altfel deschiderea din greșeală a meniului ar ascunde tot ce e nou. Contul suspendat tocmai a primit notificarea despre suspendare |
| **Seed (Scenariul 3):** `cristina` e `USER` (2400 de puncte, Bucătar-șef), ca adminul s-o numească Influencer în demo. Descrierea insignei de bronz spune „1 rețetă gătită” | Demo-ul arată numirea. Upsert-ul nu schimbă conturile existente, deci într-o bază mai veche ea rămâne Influencer până la `db:reset` |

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
- Mesajele de commit sunt scurte și simple, cu ID-ul cerinței în față, ex. `U6 aprecieri si comentarii`.
- La final de sesiune, actualizează `PROGRESS.md`.

## 7. Probleme cunoscute și note

- **Verificarea vizuală, începută pe 2026-12-08:** pe desktop au mers contul nou, publicarea, editarea și ștergerea unei rețete, schimbarea parolei și ștergerea contului (anonimizat, rețete șterse, sesiuni închise). Probleme găsite: căutarea fără diacritice (rezolvată) și formularul de schimbare a parolei, care cere parola nouă o singură dată, fără confirmare (o greșeală de tastare te poate lăsa fără acces). Verificarea pe telefon a ieșit bine. Verificarea vizuală e încheiată.
- În testele serverului apare un `DeprecationWarning` de la `pg` („client.query() when the client is already executing a query”). Vine din interiorul Prisma 7 (create-uri imbricate) și este inofensiv.
- `prisma migrate reset` cere confirmare explicită când e rulat de un agent AI. Pentru oameni funcționează normal (`npm run db:reset`).
- Imaginea Docker `prod` a serverului nu conține Prisma CLI, deci migrațiile în producție necesită un pas separat (de rezolvat în Sprint 6).
- ESLint nu este configurat încă; există doar Prettier (`.prettierrc` în rădăcină).
- Ingredientele se aleg doar din catalog. Dacă lipsește unul, administratorul îl adaugă din `/admin` → Ingrediente (A2). Clientul ține categoriile și tehnicile în cache până la reîncărcarea paginii, deci o categorie nouă apare în formularul de rețetă abia după reîncărcare.
- **Ștergerea contului unui autor: rezolvată în Sprintul 4 (Varianta B, secțiunea 5).** Rețetele publice și „doar cu link” rămân, iar „Am gătit-o”-urile și punctele altora pe ele rămân (testat în `users.test.ts`). Rămâne un lucru mai mic, observat din cod: cererile de ajutor ale contului șters se șterg fizic, cu răspunsurile altora pe ele, iar punctele de sfat util pentru acele răspunsuri nu se retrag. De rezolvat în Sprintul 5, Partea 4 (secțiunea 8).
- Formularele reactive au nevoie de `[formGroup]` pe `<form>`: fără `FormsModule`, un `<form>` simplu nu emite `(ngSubmit)`, iar browserul trimite formularul și reîncarcă pagina (găsit la verificarea Sprintului 3).
- **„Am gătit-o”-urile din seed nu au puncte în registru** (așa e gândit; `cooking.test.ts` verifică). Ca demo-ul moderării să arate retragerea punctelor, cineva (ex. `mihai`) postează întâi un „Am gătit-o” nou, care se raportează și se ascunde.
- În dezvoltare, autentificarea are o limită de 20 de cereri de login/înregistrare la 15 minute, ținută în memorie. Repornirea serverului o resetează (scripturile Playwright pot da 429 dacă se loghează des).
- **Windows cu Smart App Control** blochează binding-ul nativ al lui `rolldown` (folosit de `ng build` și de testele clientului). Soluția locală: binding-ul WASM, instalat doar în `client/node_modules`, necomis.
- O notificare `NEW_RECIPE` pentru o rețetă ștearsă ulterior duce la „Rețeta nu există”. Notificările nu se șterg odată cu ținta (la fel și celelalte tipuri).
- Verificarea „deja notificat” de la `NEW_RECIPE` caută după `type` și `link` în tot tabelul `Notification` (indexul e pe `userId, readAt`). La volumul unui proiect de facultate nu contează; la nevoie, un index pe `(type, link)`.
- **Notificările păstrează numele celui care a acționat** („Mihai a comentat…”), pentru că mesajul se salvează ca text. Dacă Mihai își șterge contul, numele lui rămâne în notificările altora. De discutat la CG9 (GDPR): fie le lăsăm (le-au primit alții, ca un e-mail), fie la ștergerea contului înlocuim numele în `Notification.message` (ar trebui ținut și un `actorId`, deci o migrație).
- Datele din baza de dezvoltare includ comentariile și cererile de ajutor de test ale lui `mihai` pe Shakshuka (verificarea U15), plus notificări `FOLLOW` și `NEW_RECIPE` și rețete de test șterse logic ale lui `ioana` (verificarea U8). Înainte de demo: `npm run db:reset` (secțiunea 8).
- Testele (Vitest, în server și în client) dau rar o eroare trecătoare („Cannot find native binding” sau „Cannot read properties of undefined (reading 'config')”); la rerulare trec.

## 8. Următorii pași

Mai sunt două sprinturi. Sprintul 5 face Etapa 2, iar Sprintul 6 e lansarea și demo-ul. Scenariul 3 (provocarea cu premii) are nevoie de raportarea și moderarea din Sprintul 4 (gata) și de provocările din Sprintul 5.

Tabelele pentru tot ce urmează **există deja în schemă** (schema e completă din Sprintul 0), deci migrațiile ar trebui să fie mici sau să lipsească. Ce e marcat „propunere” e o sugestie: decideți în echipă și treceți decizia în secțiunea 5.

### Sprint 4 – Social și moderare (Etapa 1): gata

U6, U7, U16, M1, M2, M4, A1, A2 și Q8, pe ramura `feature/sprint4-social-moderare` (detalii în secțiunile 3–5). Fluxul raportare → coadă de moderare → ascundere → puncte retrase merge cap-coadă, verificat cu Playwright pe desktop și la 390 px.

### Sprint 5 – Etapa 2: comunitate și provocări

U15, U8, U5, M5, U13 și A4, în cinci părți. Partea 5 e cea mai mare și e nucleul Scenariului 3.

**Partea 1 – U15: notificări: gata** (secțiunile 3–5). Ce rămâne pentru celelalte părți: `FOLLOW` și `NEW_RECIPE` în Partea 2, `CHALLENGE` (provocare aprobată sau respinsă, câștigători) în Partea 5. Se apelează `notify(tx, [...], actorId)` în tranzacția acțiunii, cu textul și linkul adăugate în `notifications/messages.ts`; iconițele tipurilor sunt deja în `client/src/app/shared/notifications.ts`.

**Partea 2 – U8: urmărire și flux personalizat: gata** (secțiunile 3–5). Nu există încă liste de urmăritori și urmăriți (doar numerele pe profil); dacă le vreți, `GET /users/:username/followers` și `/following`, paginate.

**Partea 3 – U5: modul pas cu pas pe telefon**

- Ruta `/recipes/:id/gateste`: un pas pe ecran, text mare, butoane mari Înapoi și Înainte (și swipe), o bară de progres. Porțiile alese pe pagina rețetei (U4) se păstrează.
- Ecranul rămâne aprins cu Wake Lock API (`navigator.wakeLock.request('screen')`), doar unde browserul îl suportă.
- Opțional: un cronometru când pasul conține un timp („8 minute”).
- La final, butonul „Am gătit-o” deschide `cooked-dialog.ts`.

**Partea 4 – M5: anularea punctelor obținute prin abuz**

- Ascunderea din Sprintul 4 retrage deja punctele (`revokeBySource` retrage toate tranzacțiile cu aceeași sursă, oricare ar fi motivul). Rămâne anularea manuală, de către un moderator sau administrator, a punctelor unui utilizator (ex. o serie de „Am gătit-o” cu poze luate de pe internet), vizibilă în tabul Progres ca „anulat de moderare” și în `AuditLog` (`audit(tx, …)`). Un loc bun: un buton nou în `/admin` → Conturi.
- **Ștergerea contului și cererile de ajutor** (rămas din Sprintul 4, secțiunea 7): `deleteAccount` șterge fizic cererile de ajutor ale contului șters, iar odată cu ele și răspunsurile altora; punctele de sfat util (+15) primite pentru acele răspunsuri rămân, deși răspunsul nu mai există. De decis: fie păstrăm cererile (ca rețetele publice, cu autorul „Cont șters”, fără poză), fie retragem explicit punctele cu `revokeBySource('HelpAnswer', id)` înainte de ștergere. Cu test în `users.test.ts`.

**Partea 5 – U13 + A4: provocări cu sponsori (Scenariul 3)**

- Administrator (tab-uri noi în `/admin`, `features/admin/admin-page.ts`): sponsorii (`Sponsor`), aprobarea sau respingerea provocărilor (`PENDING_APPROVAL` → `APPROVED` sau `REJECTED`, cu motiv) și rețeta săptămânii (`WeeklyRecipe`, A4), afișată pe Acasă.
- Influencer, pe o pagină ex. `/provocari/noua`: titlu, descriere, tehnică, început și sfârșit (implicit 7 zile), sponsor și premii pe locuri (`ChallengePrize` cu `placeFrom`–`placeTo`; în Scenariul 3, locul 1 primește un set de tăvi, locurile 2–3 o carte de bucate). Provocarea se salvează ca `DRAFT`, apoi „Trimite spre aprobare”.
- Ciclul de viață. Propunere, fără job programat: o provocare `APPROVED` e activă cât timp `startsAt ≤ acum < endsAt`, calculat la citire. Închiderea e manuală, cu un buton pentru creator și administrator (`CLOSED`, `closedAt`), cum cere demo-ul. La aprobare se creează insigna (`Badge` cu `challengeId`): „Câștigător – <titlu>”.
- Participarea: în `cooked-dialog.ts` apare bifa „Particip la provocarea <titlu>” când există o provocare activă (propunere: doar dacă rețeta folosește tehnica provocării). Se completează `CookLog.challengeId` și se acordă `POINTS.challengeParticipation` (+20), o singură dată per utilizator și provocare. O participare ascunsă de moderare pierde și cele 20 de puncte, ca în Scenariul 3. Propunere: legați punctele de participare de „Am gătit-o” (`sourceType 'CookLog'`, `sourceId` = id-ul lui, alt `reason`), ca `HIDE` din coada de moderare să le retragă automat. Verificarea „deja răsplătit” a gătitului se uită doar la `COOKED_RECIPE`, deci nu se încurcă.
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
  - Înainte de demo, `npm run db:reset` în `server`: baza de dezvoltare conține acum datele de test din verificări. După reset, `cristina` e `USER` (o bază mai veche o are încă `INFLUENCER`, pentru că seed-ul nu schimbă conturile existente).
  - **Moderarea din Scenariul 3:** „Am gătit-o”-urile din seed nu au puncte, deci participarea care se ascunde trebuie postată în timpul demo-ului (sau înainte, pe baza proaspătă), ca retragerea punctelor să se vadă în Progres.
  - **Limita lunară a sfaturilor utile:** ca a patra marcare să arate mesajul de limită, cele 3 sfaturi anterioare de la `ana` pentru `ioana` trebuie marcate în **aceeași lună calendaristică** (ora României) în care are loc demo-ul.
  - **Textul Scenariului 1** spune „cât îi mai trebuie până la rangul Bucătar”. Andrei are 10 puncte după primul „Am gătit-o”, deci aplicația arată corect „Mai ai 90 de puncte până la **Ajutor de bucătar**” (Bucătar e abia la 300). Prezentarea trebuie să spună rangul corect.
  - Conturi de test pentru toate cele 3 roluri și aplicația publicată pe server, nu pe localhost (cerințe din documentul de scenarii).

### Rezervă (doar dacă rămâne timp)

U14 (recomandări mai dificile), U17 (privilegii de rang), M3 (validarea rețetei săptămânii), A3 (reguli de punctare configurabile) și A5 (statistici).
