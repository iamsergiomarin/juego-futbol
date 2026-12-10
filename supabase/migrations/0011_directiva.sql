-- La directiva fija un objetivo de posición cada temporada y mide su confianza en el mánager.
alter table clubes add column objetivo_posicion smallint;
alter table clubes add column confianza_directiva smallint not null default 60 check (confianza_directiva between 0 and 100);
