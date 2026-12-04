-- WinExam – migration initiale (v0.1)
-- Ce schéma reste côté serveur : rien de ces tables n'est envoyé au modèle IA.
-- Le bot se connecte avec la clé serveur (secret), jamais avec une clé publique.

-- Élèves
create table public.students (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,               -- identifiant Telegram interne, jamais envoyé au modèle
  class_level text not null default 'terminale_d',
  consent_at timestamptz,                           -- accord d'utilisation (autorisation des mineurs à définir)
  created_at timestamptz not null default now()
);

-- Quota quotidien (une ligne par élève et par jour)
create table public.daily_usage (
  student_id uuid not null references public.students(id) on delete cascade,
  day date not null,
  questions_used integer not null default 0 check (questions_used >= 0),
  primary key (student_id, day)
);

-- État pédagogique synthétique
create table public.student_state (
  student_id uuid primary key references public.students(id) on delete cascade,
  chapter text,
  notion text,
  step text,
  diagnostic_done boolean not null default false,
  mastery jsonb not null default '{}'::jsonb,       -- niveau de maîtrise par notion
  updated_at timestamptz not null default now()
);

-- Résultats d'exercices (sert au bulletin : points, nombre d'exercices, moyenne sur 20)
create table public.exercise_results (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  exercise_id text not null,
  notion text,
  points numeric(4,1) not null,
  max_points numeric(4,1) not null check (max_points > 0),
  created_at timestamptz not null default now(),
  check (points >= 0 and points <= max_points)
);

create index exercise_results_student_idx
  on public.exercise_results (student_id, created_at desc);

-- Signalements « erreur »
create table public.error_reports (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  student_message text,
  bot_message text,
  status text not null default 'nouveau'
    check (status in ('nouveau', 'analyse', 'corrige')),
  created_at timestamptz not null default now()
);

-- Coût estimé par jour (sert au plafond de dépense quotidien)
create table public.daily_costs (
  day date primary key,
  calls integer not null default 0,
  estimated_cost_fcfa numeric(10,2) not null default 0
);

-- Sécurité : accès réservé au serveur (clé secrète). Aucune politique publique.
alter table public.students enable row level security;
alter table public.daily_usage enable row level security;
alter table public.student_state enable row level security;
alter table public.exercise_results enable row level security;
alter table public.error_reports enable row level security;
alter table public.daily_costs enable row level security;
