# Flavora

Rețea socială web pentru rețete, în care rețetele sunt **gătite, comentate și îmbunătățite** de comunitate. Gamification-ul recompensează progresul real în bucătărie, nu popularitatea.

Proiect la disciplina Ingineria Programării (FMI, UniBuc), Echipa 26: Năstase Radu Ștefan, Nedelcu David Ștefan, Hororoi Alexandru Valentin.

- Analiza: [docs/IP2026_Raport_de_analiza_Echipa_26.pdf](docs/IP2026_Raport_de_analiza_Echipa_26.pdf)
- Scenariile de utilizare: [docs/IP2026_Scenarii_de_utilizare_Echipa_26.docx](docs/IP2026_Scenarii_de_utilizare_Echipa_26.docx)
- Regulile de punctare: [docs/gamification.md](docs/gamification.md)
- **Stadiul proiectului și pașii următori: [PROGRESS.md](PROGRESS.md)**

> **Ești nou în proiect?** Începe cu secțiunea „Ești nou în proiect? Începe aici” din [PROGRESS.md](PROGRESS.md): instalarea, ce să citești, cum lucrăm și capcanele cunoscute. Planurile pentru Sprinturile 4–6 sunt în secțiunea 8 a aceluiași fișier.

## Stack

| Componentă | Tehnologie |
|---|---|
| Client | Angular 22 (standalone, signals), Angular Material 3 |
| Server | Node.js 22, Express 5, TypeScript, Zod |
| Bază de date | PostgreSQL 16, Prisma 7 |
| Imagini | Cloudinary în producție, disc local în dezvoltare |
| Teste | Vitest + Supertest (server), Vitest (client) |
| Rulare | Docker Compose, GitHub Actions (CI) |

## Pornire rapidă

Ai nevoie de Docker Desktop și Node.js 22.

### Varianta 1: totul în Docker

```bash
docker compose up --build
```

- Client: http://localhost:4200
- API: http://localhost:3000/api/v1/health

La pornire, containerul serverului aplică migrațiile și rulează seed-ul.

### Varianta 2: baza de date în Docker, server și client local (recomandat pentru dezvoltare)

```bash
docker compose up -d db

cd server
cp .env.example .env
npm install
npm run prisma:generate
npm run db:deploy      # aplică migrațiile
npm run db:seed        # date inițiale + conturi demo
npm run dev            # http://localhost:3000

cd ../client
npm install
npm start              # http://localhost:4200 (cu proxy pentru /api către :3000)
```

### Conturi demo

Parola pentru toate conturile este `Flavora2026`.

Seed-ul nu schimbă conturile care există deja: dacă în baza ta `cristina` e încă INFLUENCER (dintr-un seed mai vechi), adminul îi poate retrage rolul din `/admin` → Conturi.

| Utilizator | Rol | Din scenariul |
|---|---|---|
| `admin` | ADMIN (panoul `/admin`) | 3 |
| `cristina` | USER, rang Bucătar-șef: adminul o numește Influencer în demo, apoi moderează în `/moderare` | 3 |
| `ana` | USER (autoarea ciorbei rădăuțene) | 2 |
| `ioana` | USER, rang Sous-chef | 2 |
| `andrei` | USER nou | 1 |
| `mihai` | USER | 2 |

## Comenzi utile

| Unde | Comandă | Ce face |
|---|---|---|
| server | `npm test` | teste de integrare pe baza `flavora_test` (o golește la fiecare rulare) |
| server | `npm run typecheck` | verificarea tipurilor TypeScript |
| server | `npm run db:migrate -- --name <nume>` | creează o migrație după ce modifici `prisma/schema.prisma` |
| server | `npm run db:studio` | interfață web pentru baza de date |
| client | `npx ng test --watch=false` | teste unitare |
| client | `npx ng build` | build de producție |

## Structură

```
docs/        documentele de analiză și regulile de gamification
server/      API Express: src/modules/<funcționalitate>/{routes,service,schemas,serializers,*.test}.ts
  prisma/    schema bazei de date, migrațiile și seed-ul
client/      aplicația Angular: src/app/{core,shared,features}
infra/       scripturi pentru Docker (ex. crearea bazei de test)
```
