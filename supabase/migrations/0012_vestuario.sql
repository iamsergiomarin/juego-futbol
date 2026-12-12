-- Decisiones del vestuario: el mánager responde a lo que pasa en el grupo (quejas, subidas, broncas, charlas).
create table decisiones_club (
  id bigserial primary key,
  club_id uuid not null references clubes (id) on delete cascade,
  temporada_id int references temporadas (id),
  jornada smallint,
  tipo text not null,
  jugador_id uuid references jugadores (id) on delete set null,
  otro_id uuid references jugadores (id) on delete set null,
  titulo text not null,
  texto text not null,
  opciones jsonb not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'resuelta')),
  elegida text,
  resultado text,
  creada_en timestamptz not null default now()
);
create index decisiones_por_club on decisiones_club (club_id, id desc);
