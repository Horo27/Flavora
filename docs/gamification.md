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

- **Sfat util:** același autor poate acorda puncte aceluiași utilizator de cel mult **3 ori pe lună**. La a patra marcare, sfatul apare tot fixat sus pe rețetă, dar nu mai aduce puncte (Scenariul 2).
- **Aprecieri:** cel mult **20 de puncte pe zi** din aprecieri primite.
- **„Am gătit-o”:** cel mult **5 marcări punctate pe zi**. Nu primești puncte pentru propria rețetă și nici de două ori pentru aceeași rețetă.
- **Retragere:** când un conținut este ascuns sau șters de moderare, punctele legate de el se retrag automat (Scenariul 3, M5).

## Ranguri

| Rang | Puncte minime | Ce deblochează |
|---|---|---|
| Începător | 0 | publici rețete, gătești, ceri ajutor |
| Ajutor de bucătar | 100 | răspunzi la cereri de ajutor cu fotografii |
| Bucătar | 300 | raportările tale au prioritate mai mare (M1) |
| Sous-chef | 800 | propui rețeta săptămânii (U17) |
| Bucătar-șef | 2000 | poți fi numit Influencer de administrator (A1) |

## Insigne pe tehnici

Fiecare tehnică (Prăjire, Coacere, Frământare etc.) are trei niveluri de insignă, acordate după numărul de „Am gătit-o” reușite la rețete care folosesc tehnica respectivă:

| Nivel | „Am gătit-o” necesare |
|---|---|
| Bronz | 1 |
| Argint | 5 |
| Aur | 15 |

Insignele sunt deja create în baza de date de seed (tabela `Badge`, `kind = TECHNIQUE`).

## Cum se implementează (Sprint 3)

- Fiecare acordare de puncte e un rând în **`PointTransaction`** (registru). `User.points` e doar un cache.
- Retragerea punctelor setează `revokedAt` pe tranzacții și recalculează `User.points` și `User.rank`.
- Câmpurile `sourceType` și `sourceId` leagă tranzacția de obiectul care a generat-o (`CookLog`, `HelpAnswer`, `Challenge`), ca retragerea să le poată găsi.
- `grantedById` reține cine a acordat punctele, pentru limita de 3 sfaturi utile pe lună pentru aceeași pereche autor–utilizator.
- Serviciul propus: `server/src/modules/gamification/service.ts`, cu `award(...)`, `revokeBySource(...)`, `recomputeUser(...)` și `checkTechniqueBadges(...)`, toate apelate în aceeași tranzacție cu acțiunea care le declanșează.
