-- Ofertas de otros clubes por los jugadores del mánager: aceptar, rechazar o una contraoferta única.
create table ofertas_mercado (
  id bigserial primary key,
  club_id uuid not null references clubes (id) on delete cascade,
  comprador_id uuid not null references clubes (id) on delete cascade,
  jugador_id uuid not null references jugadores (id) on delete cascade,
  temporada_id int references temporadas (id),
  importe bigint not null,
  techo bigint not null,                         -- oculto: hasta dónde sube el comprador
  motivo text not null check (motivo in ('en_venta', 'interes')),
  jornada smallint not null,
  caduca_jornada smallint not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'rechazada', 'caducada')),
  resultado text,
  creada_en timestamptz not null default now()
);
create index ofertas_mercado_por_club on ofertas_mercado (club_id, estado);
