# Paragon — Broker Operating Platform

## Overview

Paragon is a multi-broker SaaS platform designed to empower insurance brokers with tools to efficiently manage their employer group clients. It centralizes functionalities for auditing member rosters, comparing plan quotes, tracking commissions, and streamlining RFP submissions. The platform aims to be a comprehensive operating system for insurance brokers, enhancing productivity and providing competitive intelligence.

## User Preferences

I prefer concise and direct communication. When making changes, prioritize iterative development and clear, step-by-step explanations. Please ask for confirmation before implementing major architectural changes or introducing new external dependencies. Focus on delivering robust and testable code.

## System Architecture

The Paragon platform is built as a monorepo using pnpm workspaces, targeting Node.js 24 and TypeScript 5.9.

**Core Technologies:**
- **Backend**: Express 5 for API services, PostgreSQL with Drizzle ORM for data persistence. Zod is used for validation.
- **Frontend**: React with Vite, utilizing Tailwind CSS for styling, shadcn/ui for UI components, TanStack Query for data fetching, and Wouter for routing.
- **Build**: esbuild is used for CJS bundling.
- **API Codegen**: Orval generates API clients from an OpenAPI specification.

**UI/UX Design System — Paragon OS (one operating layer, not a collection of pages):**

Paragon OS is a unified operating layer for broker support, renewals, RFPs, commissions, carrier workflows, and service execution. Every page is part of one system — workflow-first, calm hierarchy, controlled density, restrained decoration. Never style pages independently. Never copy other products' visuals; borrow their product discipline (consistent rhythm, metadata hierarchy, workflow structure, operational density).

**Shared Primitive Components** (`artifacts/paragon/src/components/ui/`):
- `page-header.tsx` → `<PageHeader eyebrow title description action />` — every page top
- `metric-strip.tsx` → `<MetricStrip metrics loading />` — KPI row with card wrapper
- `list-card.tsx` → `<ListCard>` (a.k.a. `<OperationalList>`), `<ListRow>` (a.k.a. `<OperationalRow>`), `<RowIcon>`, `<RowMeta>`, `<ListEmpty>`, `<ListRowSkeleton>` — ALL list/workflow pages
- `toolbar.tsx` → `<Toolbar search filters actions />`, `<ToolbarSelect>` — ALL search/filter bars
- `status-badge.tsx` → `<StatusBadge status label />` — ALL status pills

**Typography Scale (LOCKED — do not deviate):**
- Page title: `text-[19px] font-semibold text-slate-900 tracking-tight` (via PageHeader)
- Section eyebrow: `text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400/90`
- Row primary: `text-[13.5px] font-medium text-slate-900`
- Row meta: `text-[12px] text-slate-500`
- Metric value: `text-[20px] font-semibold tabular-nums text-slate-900 leading-none`

**Spacing (LOCKED):**
- Content padding: `px-5 py-5 md:px-8 md:py-6` (set by AppLayout — do not re-pad pages)
- Page wrapper: `space-y-4`
- List rows: `divide-y divide-slate-100/80` inside `ListCard` (single border container)
- Row height: `min-h-[44px]` via `py-2 px-3.5 gap-3` in ListRow
- Toolbar elements: `h-9`

**Radii:** `rounded-xl` for cards/strips/list containers; `rounded-lg` for toolbar inputs/selects and row icons (`rounded-md`). Never `rounded-2xl`.

**Colors:**
- Brand violet: `#5333FC`
- Page background: `bg-slate-50`
- Surfaces: `bg-white`
- Muted borders: `border-slate-200/50` everywhere
- Sidebar surface: `bg-slate-50/40` (calm, blends with content area)
- Active nav: white surface with subtle ring + 2px violet left bar (NOT a violet pill)

**Sidebar:** `w-[248px]`, `bg-slate-900` (dark). Brand bar: `h-12`, no border. Logo: `brightness-0 invert opacity-90` to render white on dark. Nav items: `text-[13px] py-[7px] px-2.5 rounded-md`. Inactive: `text-slate-400 hover:text-slate-100 hover:bg-slate-800/60`. Active: `bg-slate-800 text-white` + 2px `bg-[#7B61FF]` left bar. Icons: `h-[15px]`, inactive `text-slate-500`, active `text-[#7B61FF]`. Section labels: `text-[10px] text-slate-500 tracking-[0.1em]`. Footer/profile borders: `border-slate-800`. Profile avatar: `bg-slate-700 border-slate-600 text-slate-300`.

**Brand:** `public/paragon-logo.svg` at `h-[18px] opacity-90`.

**System Design:**
- **Multi-Tenant Architecture**: Data isolation is achieved using `broker_user_id` (Clerk user ID or Org ID) for each tenant. An `orgId` column is present in all tenant tables for individual user attribution within an organization.
- **Role System**: Four roles (broker, account_manager, rep, admin) with role-based dashboard rendering and server-side data scoping.
    - **broker (default)**: Full access to their own book. Dashboard shows: Total Book Premium, Active Groups, Active RFPs, Open Exceptions. No pipeline flow or commission data served from API.
    - **account_manager (CSR)**: Assigned groups only, no financial data. Dashboard shows: Assigned Groups, Pending Tasks, Renewals to Coordinate. No pipeline, no carrier performance, no premium figures. API redacts all financial fields.
    - **rep**: Territory view with assigned brokers. Dashboard shows: Territory Premium, Pipeline Value, Commission YTD, Active Groups, Open Exceptions, Pipeline Cases. Full pipeline flow and carrier performance visible.
    - **admin**: Everything — all brokers, all reps, all territories. Full data access across all dashboard sections.
    - **Server-side enforcement**: Control tower API endpoints look up user role and redact/omit financial data (pipelineValue, commissionYTD, totalPremium) for restricted roles. Pipeline funnel returns empty for broker/AM. Carrier leaderboard returns empty for AM. Renewal premium redacted for AM. Seed endpoint restricted to admin/broker only.
- **API Server Architecture**: Follows a three-layer pattern:
    - **Repositories**: Pure database access, no business logic.
    - **Services**: Encapsulate business logic, utilize repositories, handle serialization and derived computations.
    - **Routes**: Thin HTTP layer responsible for request validation (Zod), calling services, and returning responses.
- **Quote Benchmarking**: An automated competitive intelligence system that scores parsed quotes against historical data. It uses matching logic based on plan type, carrier, geography, and group size, providing a percentile rank, median rate, and sample size disclosure.
- **Multi-Factor Plan Comparison**: AI-powered comparison with side-by-side columns, supporting PDF/XLSX uploads for AI extraction of plan details.
- **Benefit Guide Generation**: In-app editor for creating white-labeled employee benefit booklets from quote analysis plans, with PDF export functionality.
- **Plan Analysis PDF Export**: HTML-based print-to-PDF output featuring a "Navy Anchor" design system for financial summaries and coverage line details.
- **AI Recommendation**: Claude-powered plan recommendations across all coverage lines, providing recommended plans, carriers, savings, rationale, and considerations.
- **RFP Management**: A wizard-based system for sending and tracking carrier Request for Proposal submissions, including carrier selection, document attachment, and email templating.
- **Agencies Directory**: Admin-only (`role === "admin"`) directory of agencies using Paragon. Stores name, structured address, logo (base64), and dual brand palette (primary/secondary hex). `agencies` table in PostgreSQL; CRUD via `/api/agencies`; frontend at `/agencies` with card grid + slide-over form + color pickers. Accessible via "Admin" section in sidebar.

## External Dependencies

- **Authentication**: Clerk (for multi-broker, per-user data isolation).
- **AI/NLP**: Anthropic (specifically Claude) for AI document parsing and plan recommendations.
- **Document Generation**: ExcelJS for styled XLSX exports, and internal HTML-to-PDF generation for benefit guides and plan analysis.
- **Fonts**: Google Fonts (Red Hat Display, DM Sans, DM Serif Display).

## UI Design System — "Executive Brief" Aesthetic

All pages follow a consistent calm, restrained visual language:

- **Page wrapper**: `<div className="space-y-8">` with `text-2xl font-semibold text-slate-900` headings
- **Cards**: `border-slate-200/60 shadow-sm`; headers use `bg-white pb-4 border-b border-slate-100` with `text-lg font-medium text-slate-800` title + `CardDescription` subtitle
- **KPI flat strip**: Single `Card` with `CardContent p-0`, inner `div` with `grid grid-cols-N divide-x divide-y divide-slate-100`; each cell uses `px-6 py-5`, `text-[11px] font-semibold text-slate-400 uppercase tracking-wider` label, `text-2xl font-light text-slate-900 tracking-tight` value. No icon circles.
- **Tables**: Plain `<table>` preferred; `thead` with `text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100`; `tbody` with `divide-y divide-slate-100`; rows with `bg-white hover:bg-slate-50/70 transition-colors`; cells `px-6 py-4`
- **Badges**: `Badge variant="secondary"` with soft-tone overrides (`bg-{color}-50 text-{color}-700 border-{color}-100 hover:bg-{color}-50 font-normal`)
- **Empty states**: `py-12 text-center text-sm text-slate-500`
- Reference: `Dashboard.tsx` is the canonical example of the implemented style