-- Partido en directo del mánager: se guarda la foto de los dos equipos, la semilla y las órdenes dadas.
-- El motor es determinista, así que con eso se reconstruye el partido minuto a minuto.
create table partidos_directo (
  partido_id uuid primary key references partidos (id) on delete cascade,
  club_id uuid not null references clubes (id) on delete cascade,
  lado text not null check (lado in ('local', 'visitante')),
  semilla double precision not null,
  local jsonb not null,
  visitante jsonb not null,
  ordenes jsonb not null default '[]',
  minuto smallint not null default 0,
  creado_en timestamptz not null default now()
);
