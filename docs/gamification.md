# Sistemul de gamification Flavora

Principiul de bază vine din raportul de analiză (DOC4, AS9): **punctele recompensează progresul real în bucătărie** (rețete gătite efectiv, sfaturi care au rezolvat problema cuiva), nu popularitatea.

Valorile de mai jos sunt definite în cod, în [`server/src/modules/gamification/rules.ts`](../server/src/modules/gamification/rules.ts). Dacă modifici o valoare acolo, actualizează și acest document. Editarea regulilor din interfața de admin (A3) e în lista de rezervă.

## Puncte

| Acțiune | Cine primește | Puncte | Sursă |
|---|---|---|---|
| „Am gătit-o” reușit, rețetă ușoară / medie / grea | cel care a gătit | +10 / +15 / +20 | Scenariile 1 și 2 |
| Cineva ți-a gătit rețeta cu succes | autorul rețetei | +5 | Scenariul 1 |
| Răspunsul tău a fost marcat „sfat util” de autor | cel care a dat sfatul | +15 | Scenariul 2, DOC5 |
| Participare la o provocare (prin „Am gătit-o”) | participantul | +20 | Scenariul 3 |
| Câștigător al unei provocări | câștigătorul | +100 și insigna „Câștigător – <provocare>” | Scenariul 3 |
| Apreciere primită | autorul | +1 | AS2, cu plafon |

## Limite anti-abuz (DOC5, Q7)

- **Sfat util:**
  - Același autor poate acorda puncte aceluiași utilizator de cel mult **3 ori pe lună calendaristică**, socotită după ora României (`Europe/Bucharest`): pe 1 decembrie la 00:30 e deja decembrie, deși serverul, în UTC, e încă în 30 noiembrie. La a patra marcare, sfatul apare tot fixat sus pe rețetă, dar nu mai aduce puncte (Scenariul 2). Perechile diferite (alt autor de rețetă) au limita lor.
  - Doar **autorul rețetei** marchează, și nu propriul răspuns. Marcarea e definitivă: nu există „demarcare”, iar a doua marcare a aceluiași răspuns nu mai dă puncte.
  - Pe rețetă apar fixate cele mai recente **3** sfaturi marcate.
- **Aprecieri:**
  - Autorul primește cel mult **20 de puncte din aprecieri în ultimele 24 de ore**, cu fereastră glisantă, ca la „Am gătit-o”. Peste plafon, aprecierea se înregistrează și se numără pe rețetă, dar nu aduce punct.
  - Punctul se dă **o singură dată pe pereche (utilizator, rețetă)**. Dacă aprecierea e retrasă, punctul se retrage, iar o nouă apreciere a aceleiași rețete nu mai aduce punct, ca apreciere–retragere–apreciere să nu adune puncte.
  - Propria rețetă se poate aprecia, dar nu aduce puncte.
  - Comentariile nu aduc puncte.
- **„Am gătit-o”:**
  - Cel mult **5 marcări punctate în ultimele 24 de ore**. Fereastra e glisantă, nu ziua calendaristică: a șasea marcare punctată devine posibilă abia la 24 de ore după prima dintre cele cinci.
  - Nu primești puncte pentru propria rețetă și nici de două ori pentru aceeași rețetă. Dacă ștergi un „Am gătit-o” punctat, punctele se retrag și rețeta poate fi punctată din nou.
  - **Poza e obligatorie la „Mi-a ieșit”**: e dovada că ai gătit, iar de ea depind punctele. La „Nu a ieșit” poza e opțională, dar nota e obligatorie, pentru că descrie problema și devine cererea de ajutor.
  - Autorul primește +5 **doar când cel care a gătit primește și el puncte**, ca gătitul repetat să nu adune puncte.
  - Ștergerea unui „Am gătit-o” retrage atât punctele celui care a gătit, cât și cele +5 ale autorului.
- **Retragere:** când un conținut este ascuns sau șters de moderare, punctele legate de el se retrag automat, în aceeași tranzacție cu decizia (Scenariul 3, M5; `server/src/modules/moderation/service.ts`):
  - un „Am gătit-o”: punctele celui care a gătit și cele +5 ale autorului; dacă era reușit și vizibil, scade și `cookedCount`;
  - un răspuns marcat sfat util: cele +15.
  - Ca la ștergere, rețeta poate fi punctată din nou printr-un „Am gătit-o” nou: limita „o singură dată pe rețetă” numără doar punctele nerevocate. Insignele rămân (vezi mai jos).
- **Conturile șterse** nu mai primesc puncte: rețetele lor publice rămân (autor „Cont șters”), dar `award` nu mai dă nimic unui cont cu `deletedAt`, nici la aprecieri, nici la „Am gătit-o”.

## Ranguri

| Rang | Puncte minime | Ce deblochează |
|---|---|---|
| Începător | 0 | publici rețete, gătești, ceri ajutor |
| Ajutor de bucătar | 100 | răspunzi la cereri de ajutor cu fotografii |
| Bucătar | 300 | raportările tale au prioritate mai mare (M1) |
| Sous-chef | 800 | propui rețeta săptămânii (U17) |
| Bucătar-șef | 2000 | poți fi numit Influencer de administrator (A1) |

## Prioritatea raportărilor (M1)

Fiecare raportare primește la creare o prioritate, după care coada de moderare o ordonează (descrescător, apoi cele mai vechi primele). Formula e `REPORT_PRIORITY` / `reportPriority` din `rules.ts`:

| Motiv | Prioritate |
|---|---|
| Pericol pentru sănătate (`FOOD_SAFETY`) | 100 |
| Drepturi de autor (`COPYRIGHT`) | 50 |
| Limbaj jignitor sau hărțuire (`ABUSE`) | 50 |
| Spam sau reclamă (`SPAM`) | 20 |
| Altceva (`OTHER`, cu detalii obligatorii) | 10 |

Dacă raportorul are cel puțin rangul **Bucătar**, se adaugă **+20**. Prioritatea se calculează o singură dată, la creare: dacă raportorul urcă ulterior în rang, raportările lui vechi nu se schimbă.

## Insigne pe tehnici

Fiecare tehnică (Prăjire, Coacere, Frământare etc.) are trei niveluri de insignă, acordate după numărul de „Am gătit-o” reușite la rețete care folosesc tehnica respectivă:

| Nivel | „Am gătit-o” necesare |
|---|---|
| Bronz | 1 |
| Argint | 5 |
| Aur | 15 |

Insignele sunt deja create în baza de date de seed (tabela `Badge`, `kind = TECHNIQUE`).

Cum se numără:

- Se numără **rețete distincte**: aceeași rețetă gătită de mai multe ori contează o singură dată.
- **Rețetele tale nu se numără**, la fel ca la puncte.
- Contează doar „Am gătit-o” reușite (`SUCCESS`) și vizibile.
- **Insignele nu se retrag.** Dacă ștergi ulterior un „Am gătit-o”, punctele lui se retrag, dar insigna obținută rămâne. Tabul Progres arată numărul curent de rețete, deci poți avea, de exemplu, argintul cu doar 4 rețete numărate.

## Cum se implementează

Codul e în `server/src/modules/gamification/`: `service.ts` (registrul și insignele), `progress.ts` (tabul Progres), `routes.ts` (`GET /gamification/rules`). „Am gătit-o” e în `server/src/modules/cooking/`.

- Fiecare acordare de puncte e un rând în **`PointTransaction`** (registru). `User.points` și `User.rank` sunt doar un cache, recalculat din registru (`recomputeUser`) după fiecare acordare sau retragere.
- Retragerea punctelor (`revokeBySource`) setează `revokedAt` pe tranzacții și recalculează fiecare utilizator afectat.
- Câmpurile `sourceType` și `sourceId` leagă tranzacția de obiectul care a generat-o, ca retragerea să le poată găsi. Valori: `'CookLog'`, `'HelpAnswer'`, `'Like'` și `'Seed'` (punctele de start ale conturilor demo, ca ajustare `ADMIN_ADJUSTMENT`, ca registrul să fie egal cu punctele din seed). `Like` are cheie compusă, deci `sourceId` e `<userId>:<recipeId>` (`likeSourceId` din `service.ts`); aprecierile sunt în `server/src/modules/social/`.
- `grantedById` reține cine a acordat punctele: autorul rețetei la sfatul util (pentru limita de 3 pe lună pe aceeași pereche), cel care a gătit la „Am gătit-o”, cel care a apreciat la aprecieri.
- Toate funcțiile din `service.ts` (`award`, `revokeBySource`, `recomputeUser`, `checkTechniqueBadges`) primesc clientul tranzacției și se apelează în aceeași tranzacție cu acțiunea care le declanșează.
- **Concurență:** `lockUsers` blochează rândurile utilizatorilor (`SELECT … FOR NO KEY UPDATE`, în ordinea id-urilor) la începutul tranzacției, înainte de verificarea unei limite. Altfel, două „Am gătit-o” trimise simultan ar putea trece amândouă de limită, iar două recalculări simultane și-ar suprascrie suma. `recomputeUser` îl apelează și el. Nu folosim `FOR UPDATE`, pentru că intră în conflict cu lock-ul pe care Postgres îl pune la inserarea unui rând care referă utilizatorul (cheia străină), iar două „Am gătit-o” simultane ajungeau în deadlock (testat în `cooking.test.ts`).
