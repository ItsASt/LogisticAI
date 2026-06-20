# Message Triage 🚚❄️

Message Triage is an internal logistics operations dashboard custom designed for **Riya**, an operations coordinator managing seventy to eighty unread regional driver messages, customer complaints, and vendor requests daily. Using this tool, Riya can paste in unstructured conversation dumps from WhatsApp, emails, or spreadsheets and immediately categorize, cluster, and prioritize them to see what needs immediate action and copy auto-generated draft replies in corresponding regional dialects (like Hinglish or English).

---

## Technical Architecture & Setup

This application is built with a **Full-Stack React + Express + Vite** stack and complies with all Google AI Studio guidelines. It runs server-side Gemini analysis with strict api-key encapsulation to secure operations.

### Data Layer Resilience (Dual-Mode Engine)
To make trial run and preview immediate and frictionless, the system uses a **Dual-Mode Data Store**:
- **Offline Fallback (Default)**: If Supabase credentials are not found, the app automatically persists all batches, classified messages, edits, and correction feedback inside a local, structured server-side database file (`/data/db.json`). This works instantly on start with **zero configuration** required!
- **Durable Production Storage**: Once you define your Supabase credentials, the store connects seamlessly to your database, running standard tables defined below.

---

## 🛠️ Required Environment Variables

Configure these variables inside your server environment or create a `.env` file at the root. Do NOT prefix the Gemini key with `VITE_` to ensure absolute server-side security.

```env
# Google Gemini API key (Server-side exclusive, never sent to browser)
GEMINI_API_KEY="AIzaSy..."

# Supabase Credentials (Optional: App falls back cleanly to local data/db.json if omitted)
NEXT_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="eyJhbGciOi..."
```

---

## 💾 SQL Schema (Supabase)

Copy and execute this script inside your Supabase SQL Editor to bootstrap tables. Make sure to define indexes to optimize high volume lookup:

```sql
-- Enable UUID extension if not already enabled
create extension if not exists "uuid-ossp";

-- Table: batches
create table if not exists batches (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz default now() not null,
    raw_text text not null
);

-- Table: messages
create table if not exists messages (
    id uuid primary key default gen_random_uuid(),
    batch_id uuid references batches(id) on delete cascade not null,
    sender text not null,
    raw_timestamp text,
    text text not null,
    created_at timestamptz default now() not null
);

-- Table: classifications
create table if not exists classifications (
    id uuid primary key default gen_random_uuid(),
    message_id uuid references messages(id) on delete cascade not null,
    urgency text not null check (urgency in ('urgent', 'review', 'routine')),
    category text not null check (category in ('vehicle_issue', 'cold_chain', 'delivery', 'finance_ops', 'general')),
    incident_group text not null,
    reasoning text not null,
    model_version text not null,
    created_at timestamptz default now() not null
);

-- Table: corrections
create table if not exists corrections (
    id uuid primary key default gen_random_uuid(),
    message_id uuid references messages(id) on delete cascade not null,
    corrected_urgency text check (corrected_urgency in ('urgent', 'review', 'routine')),
    corrected_category text check (corrected_category in ('vehicle_issue', 'cold_chain', 'delivery', 'finance_ops', 'general')),
    corrected_by text default 'riya' not null,
    created_at timestamptz default now() not null
);

-- Table: drafts
create table if not exists drafts (
    id uuid primary key default gen_random_uuid(),
    message_id uuid references messages(id) on delete cascade not null,
    draft_text text not null,
    edited_text text,
    copied boolean default false not null,
    created_at timestamptz default now() not null
);

-- Recommended indexes for query optimization
create index if not exists idx_messages_batch_id on messages(batch_id);
create index if not exists idx_classifications_message_id on classifications(message_id);
create index if not exists idx_corrections_message_id on corrections(message_id);
create index if not exists idx_drafts_message_id on drafts(message_id);
```

---

## ⚡ Key Features

1. **Intelligent Hinglish / English Parsing**: Gemini extracts clean message blocks, sender tags, and timestamps from messy sources.
2. **Cluster Incident Grouping**: Identifies multiple communications referencing the same issue (e.g. coolant leak, cooling power off) and groups them together, sorting by the highest urgency level first.
3. **Safe Classification Bias**: Automatically elevates borderline decisions to "review" and secures critical keywords (breakdown, stuck, spoil) to never let critical alerts slip through.
4. **Draft Matching Dialect**: Generates custom, short operations replies addressing drivers or vendors by first name, written directly in their language style (Hinglish or English).
5. **Real-time Override Feedback**: Allows Riya to edit generated drafts (on save/save on blur) and override urgency/category fields in real-time, instantly syncing corrections back to the data layer.
6. **Load Sample Batch Widget**: Loads realistic simulated Indian logistics emergency scenarios inside a click so Riya can demo the pipeline immediately.

---

## 🚀 How to Deploy on Vercel Successfully

Since Vercel is a global **serverless runtime environment**, running a long-lived Express server listening synchronously on port `3000` via `npm run start` is not supported.

To solve this, we have pre-configured **Serverless compatibility handlers** inside this project:
1. **`/api/index.ts`**: This handles and wraps all the Express backend endpoints inside a single Vercel Serverless Function.
2. **`vercel.json`**: This informs the Vercel Router to map all `/api/*` frontend calls directly to the serverless wrapper, and map all other paths safely to index.html for React SPA routing.

### Step-by-Step Vercel Deployment Instructions

1. **Connect your Git Repository**: Import your cloned or exported workspace repository within Vercel.
2. **Set Build Settings**:
   - **Framework Preset**: Choose **Vite** (Vercel automatic detection).
   - **Build Command**: `vite build`
   - **Output Directory**: `dist`
3. **Add Environment Secrets**:
   Inside your Vercel Dashboard project settings under **Environment Variables**, configure the same keys:
   - `GEMINI_API_KEY`: Your full Gemini API security secret.
   - `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase connection endpoint URL.
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase primary anonymous key.
4. **Deploy**: Click **Deploy**! Under the hood, Vercel will bundle the Vite React frontend into static assets and provision your automated Express backend endpoints in serverless seconds. Riya's Message Triage portal is fully online!

