-- SQL Schema for Supabase - Message Triage App
-- Copy and execute this in your Supabase SQL Editor.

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
