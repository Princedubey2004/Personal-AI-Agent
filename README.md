# AI Job Agent

Production-grade AI-powered job management platform. Phase 1: Foundation.

## Quick Start

### Prerequisites
- Node.js 20+
- Docker (for PostgreSQL)
- npm

### 1. Start Database

```bash
docker-compose up postgres -d
```

### 2. Configure Environment

```bash
cp .env.example .env.local
# Edit .env.local if needed (defaults work with Docker)
```

### 3. Run DB Migrations

```bash
npm run db:push
```

### 4. Seed Demo Data (optional)

```bash
npm run db:seed
# Login: demo@neuradocs.ai / password123
```

### 5. Start Dev Server

```bash
npm run dev
```

Visit → http://localhost:3000

---

## Project Structure

```
├── app/                        # Next.js App Router
│   ├── api/                    # REST API routes
│   │   ├── auth/               # NextAuth + register
│   │   ├── dashboard/stats/    # Dashboard aggregates
│   │   ├── resumes/            # Resume CRUD + versions
│   │   ├── jobs/               # Job CRUD
│   │   └── applications/       # Application CRUD
│   ├── dashboard/              # Dashboard pages
│   │   ├── page.tsx            # Overview
│   │   ├── resumes/            # Resume manager
│   │   ├── jobs/               # Job tracker
│   │   └── applications/       # Application tracker
│   ├── login/                  # Auth pages
│   └── register/
├── components/
│   ├── ui/                     # Button, Card, Badge, Input, Select, Modal, Spinner
│   ├── layout/                 # Sidebar, Topbar, PageHeader
│   ├── dashboard/              # StatCard, RecentActivity
│   ├── resumes/                # ResumeCard, ResumeUploadForm, CategoryBadge
│   ├── jobs/                   # JobForm, JobStatusBadge
│   └── applications/           # ApplicationForm, StatusBadge
├── hooks/                      # SWR data hooks
├── lib/                        # prisma.ts, auth.ts, constants.ts
├── prisma/                     # schema.prisma, seed.ts
├── services/                   # Business logic layer
├── types/                      # TypeScript interfaces
└── utils/                      # cn, formatters, validators, fileUpload
```

## API Routes

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/auth/register` | Create account |
| GET/PATCH | `/api/users/me` | User profile |
| GET/POST | `/api/resumes` | List / upload resume |
| GET/PATCH/DELETE | `/api/resumes/[id]` | Resume CRUD |
| GET/POST | `/api/resumes/[id]/versions` | Version management |
| GET/POST | `/api/jobs` | List / create job |
| GET/PATCH/DELETE | `/api/jobs/[id]` | Job CRUD |
| GET/POST | `/api/applications` | List / create application |
| GET/PATCH/DELETE | `/api/applications/[id]` | Application CRUD |
| GET | `/api/dashboard/stats` | Aggregated stats |

## Database Models

- **User** — profile, auth credentials
- **Resume** — resume metadata with category
- **ResumeVersion** — file versions (PDF + LaTeX), AI extension points
- **Job** — job opportunities with JD analysis extension points
- **Application** — links user → job → resume with status tracking
- **Notification** — foundation for future notification system

## Future Extension Points

| Module | Hook |
|--------|------|
| JD Analyzer | `Job.jdAnalysis` JSON + `/api/jobs/[id]/analyze` |
| Resume Optimizer | `ResumeVersion.optimizedFor` + optimization service |
| Resume Matcher | `ResumeVersion.matchScore` + matching service |
| Telegram Agent | `Notification.type = TELEGRAM` + webhook |
| LinkedIn Automation | New sessions table + Playwright service |
| Resume Scoring | `ResumeVersion.score` + scoring service |

## Docker (Full Stack)

```bash
docker-compose up -d
```

Runs PostgreSQL + Next.js app on port 3000.

## Scripts

```bash
npm run dev          # Development server
npm run build        # Production build
npm run db:push      # Sync schema to DB
npm run db:migrate   # Create migration
npm run db:seed      # Seed demo data
npm run db:studio    # Prisma Studio GUI
npm run lint         # ESLint
```

## Tech Stack

- **Next.js 16** (App Router, Turbopack)
- **TypeScript** (strict)
- **Tailwind CSS v4**
- **PostgreSQL** (via Docker)
- **Prisma v7** (with pg adapter)
- **NextAuth v5** (JWT sessions)
- **SWR** (client data fetching)
- **Zod** (validation)
- **react-dropzone** (file uploads)
- **react-hot-toast** (notifications)
- **lucide-react** (icons)
