-- GROW UP SKILL: package catalogue + student package assignments
-- Run this AFTER the original student database SQL has succeeded.
-- Prices are NULL until finalized. No student can self-assign a package.

create table if not exists public.gus_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name in ('GUS Explore','GUS Starter','GUS Creator','GUS Pro','GUS Master','GUS Ultimate')),
  display_name text not null,
  price numeric(10,2) null check (price is null or price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.gus_packages (name, display_name, price) values
('GUS Explore','GUS Explore',null),
('GUS Starter','GUS Starter',null),
('GUS Creator','GUS Creator',null),
('GUS Pro','GUS Pro',null),
('GUS Master','GUS Master',null),
('GUS Ultimate','GUS Ultimate',null)
on conflict (name) do nothing;

create table if not exists public.student_packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid not null references public.gus_packages(id),
  status text not null default 'pending' check (status in ('pending','active','expired','cancelled')),
  starts_at timestamptz,
  ends_at timestamptz,
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id),
  payment_reference text,
  created_at timestamptz not null default now()
);
create index if not exists student_packages_user_status_idx on public.student_packages(user_id,status);

alter table public.gus_packages enable row level security;
alter table public.student_packages enable row level security;

drop policy if exists "Anyone can view active packages" on public.gus_packages;
create policy "Anyone can view active packages" on public.gus_packages
for select using (is_active = true);

drop policy if exists "Students can view own package assignments" on public.student_packages;
create policy "Students can view own package assignments" on public.student_packages
for select to authenticated using (auth.uid() = user_id);

-- Intentionally no INSERT/UPDATE policy for students. Package assignment and payment
-- confirmation must be performed by a trusted admin/server process after verification.
