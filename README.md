# ONS Business Hub

A private-workflow, multi-marketplace operations dashboard for ONS.

## Stack
- Next.js App Router + React + TypeScript
- Tailwind CSS
- Supabase (planned backend: Auth, Postgres, Storage, Row Level Security)
- Vercel deployment

## Current status
The first implementation is a responsive frontend shell with dashboard, orders, returns, inventory, settlements, expenses, advertising, GST, products, and imports navigation. Data shown in the starter dashboard is explicitly demo data; no marketplace or financial data is connected yet.

## Local development
```bash
npm install
npm run dev
```

## Environment
Copy `.env.example` to `.env.local` and add Supabase project URL and publishable/anon key after the Supabase project is created. Never expose a service-role key in browser code.

## Data principles
- Store INR amounts as integer paise.
- Preserve original marketplace import files and source rows.
- Make imports idempotent using marketplace identifiers and import fingerprints.
- Distinguish gross sales, marketplace deductions, settlements, expenses, and calculated profit.
- Never label profit as final when settlement or cost inputs are incomplete.
- Enforce user ownership with Supabase Row Level Security before enabling real data.
