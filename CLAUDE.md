# Guía para trabajar en este repositorio

## Proyecto

Juego online de mánager de fútbol (proyecto personal de Sergio). El diseño se decide en conversación y se recoge en el documento de diseño; aquí se implementa.

## Convenciones

- **Todo en español**: código de dominio (variables, funciones, tablas), comentarios, textos de interfaz y mensajes de commit.
- Números en la interfaz con formato español: coma decimal y "%" separado por espacio (`2,75`, `44,5 %`).
- Importes en euros del juego como enteros (`bigint` en base de datos).
- Atributos de jugador en escala 1-100; media global 1-10 con un decimal.

## Estructura

- `src/motor/`: motor de partidos puro (sin base de datos ni red). Determinista con semilla.
- `src/dominio/reglas.ts`: reglas acordadas en el diseño. Cualquier cifra económica nueva va aquí, no repartida por el código.
- `supabase/migrations/`: esquema SQL. Nunca editar una migración ya aplicada; crear una nueva.
- `scripts/calibrar.ts`: batería de calibración del motor.
- `src/servidor/bd.ts`: acceso a datos. Modo local (PGlite, si existe `DATOS_LOCALES`) y, más adelante, Supabase. Las migraciones se empaquetan en `src/servidor/migraciones.generadas.ts` (`npm run migraciones`); no editarlo a mano.
- `src/servidor/liga.ts`: calendario (doble vuelta, lunes y sábado a las 21:00), simulación de jornadas con las plantillas reales, clasificación y economía de jornada (provisional, en `ECONOMIA_JORNADA`).
- `src/app/(juego)/`: pantallas del juego con la barra de navegación común (Inicio, Club, Equipo, Competición) y pestañas por sección.
- `src/servidor/mundo.ts`: creación de la partida (club del jugador, grupo de Quinta con bots, plantillas, instalaciones). `src/servidor/consultas.ts`: lecturas para las pantallas.
- `src/dominio/tactica.ts` (sistemas, puestos, planteamiento y alineación automática), `entrenamiento.ts` (semana lunes-domingo con sesiones de martes a viernes y domingo; progreso por edad, cansancio y lesiones; solo se configuran ayer, hoy y mañana; los días entre partidos pasan de uno en uno con `pasarDia`, y los que queden se hacen al jugar la jornada; columna `temporadas.dias_entrenados`), `mercado.ts` (valor, salarios, ventana y margen del ojeador), `atributos.ts` (nombres en pantalla).
- `src/servidor/plantilla.ts` (estado de los jugadores, planteamiento y equipo que salta al campo), `mercado.ts` (fichajes, ventas, renovaciones y actividad de los bots), `temporada.ts` (playoff, ascenso y nueva temporada), `noticias.ts` (novedades del cuerpo técnico), `jugador.ts` (ficha con lo que ve el ojeador).
- `src/dominio/grada.ts` y `gradaTextos.ts` (La Grada: voces, reacciones a partidos y acontecimientos, ánimo; puro y determinista), `src/servidor/grada.ts` (publicaciones, previas y lectura del timeline). Las jornadas se juegan de una en una: no hay botones para simular varias. El mánager puede publicar comunicados como club (máximo dos por jornada); no mueven el ánimo.
- `src/dominio/patrocinio.ts` y `src/servidor/patrocinio.ts` (ofertas de pretemporada, contratos de frontal y marca deportiva, contraoferta única, pagos semanales y liquidación de temporada), `src/dominio/cantera.ts`, `src/servidor/cantera.ts` (hornadas, desarrollo semanal, contrato profesional; tabla `juveniles`, fuera de `jugadores` hasta que suben) y `src/servidor/instalaciones.ts` (obras de edificios: se pagan al iniciar y se inauguran al jugarse la jornada siguiente).
- `src/dominio/filial.ts` y `src/servidor/filial.ts` (liga de filiales: una vuelta, 19 jornadas en domingo, tabla `partidos_filial`; el filial del mánager son los `juveniles` en estado `filial`, completados con jóvenes de relleno; los de menos de 22 años suben al primer equipo con `ficha = 'filial'`, sin ocupar ficha, y al acabar la temporada reciben ficha si hay hueco o se marchan). Se juega al cierre de semana, en `jugarSiguienteJornada`.
- `src/dominio/directiva.ts` y `src/servidor/directiva.ts` (La directiva: objetivo de posición por temporada según la fuerza de la plantilla dentro del grupo, guardado en `clubes.objetivo_posicion`; confianza 0-100 en `clubes.confianza_directiva`; al cerrar temporada, `evaluarDirectiva` aplica premio/castigo, popularidad y noticia; cifras en `DIRECTIVA` de `reglas.ts`). En el Inicio, tarjeta "La directiva" y botón "Pasar al siguiente día" (`PasarDia`) junto a jugar la jornada.
- `src/dominio/vestuario.ts` y `src/servidor/vestuario.ts` (vestuario: ambiente 0-100 a partir de la moral de los mejores; decisiones que plantean los jugadores —suplente descontento, petición de subida, roce, cena de equipo, charla del líder—, tabla `decisiones_club`, máximo dos pendientes; si no se responden antes del partido caducan como «ignorar»; se generan al pasar un día y al jugar una jornada; cifras en `VESTUARIO` de `reglas.ts`). Pantalla `/equipo/vestuario`. La moral ya influye en el rendimiento (`factorEstado` en `plantilla.ts`).
- `src/dominio/rivalidad.ts` y `src/servidor/rivalidad.ts` (rival de siempre de cada club dentro de su grupo, emparejando por identificador; el derbi da moral extra y mueve la popularidad en `jugarPartido`, cifras en `RIVALIDAD`). La prensa son decisiones más del vestuario (`prensa_previa`, `derbi_previa`) que también tocan popularidad y confianza de la directiva. En el Inicio, etiqueta «Derbi» junto al próximo partido.
- `src/servidor/ofertas.ts` y tabla `ofertas_mercado` (mercado vivo: con la ventana abierta los bots ofertan por tus jugadores en venta y, a veces, por los mejores sin estar en venta; máximo tres pendientes, caducan a las dos jornadas; se acepta, se rechaza o hay una contraoferta única de +10/20/30 % que el comprador acepta si cabe en su techo oculto; los bots también se compran transferibles entre ellos y el mánager recibe la noticia). `rechazoFichaje` (`dominio/mercado.ts`): jugadores ambiciosos, profesionales y líderes que no quieren venir según nivel del equipo, ambiente y confianza de la directiva; la pantalla del mercado lo muestra y bloquea el botón. Cifras en `OFERTAS` de `reglas.ts`.
- `src/dominio/directo.ts`, `src/servidor/directo.ts` y tabla `partidos_directo` (partido en directo del mánager: se guarda la foto de ambos equipos, la semilla y las órdenes con su minuto; el motor es determinista, así que `reproducirDirecto` reconstruye el partido desde el minuto 0 en cada paso, sin guardar el estado del simulador; `SimuladorPartido.instantanea` da el once, el banquillo y el cansancio). Pantalla `/partido/directo`: seguir minuto a minuto (para en cada gol), saltar al descanso o al final, táctica y cambios; las órdenes se aplican en la siguiente interrupción del juego. `jugarSiguienteJornada` usa el resultado del directo si existe (y lo completa con las órdenes dadas); sin directo, simula como siempre. Botón «Verlo en directo» en el Inicio (solo modo local). `equipoParaPartido` completa siempre el once con jugadores de relleno (UUID válido que no existe en la tabla) si el club tiene menos de 11 disponibles; `ejecutarVenta` no deja vender por debajo de `PLANTILLA.minimoDisponibles` jugadores en el primer equipo.
- `src/dominio/nombres.ts`: nombres ficticios. Las localidades son inventadas para no coincidir con clubes reales.
- Estilo visual: césped segado en franjas (`.franjas`, `.hero`, `.titulo` en `globals.css`; tokens `noche`, `tiza`, `albero`), Barlow y Barlow Condensed empaquetadas con `@fontsource`. `src/componentes/juego/Ciudad.tsx` (ruta `/club/ciudad`) muestra los cinco edificios del club según su nivel y sus obras: en 3D con three.js (`Escena3D.tsx`, edificios procedurales con cajas sobre una cuadrícula de calles, manzanas, aparcamiento y árboles; cámara ortográfica sin giro lateral, para que la ciudad se vea como un rectángulo) y, si el navegador no tiene WebGL, en la escena SVG de reserva.
- `desktop/`: aplicación de escritorio (Electron) que arranca el servidor autónomo de Next en local. Instalador de Windows en `.github/workflows/escritorio-windows.yml`.

## Reglas de trabajo

- Tras tocar el motor: `npm test` y `npm run calibrar`. Referencias entre iguales: ~2,7-2,8 goles por partido, ~45 % victorias locales, ~6 % de 0-0. Si cambian, documentarlo en `docs/motor.md`.
- Antes de subir: `npm run typecheck`, `npm run lint`, `npm test` y `npm run build`.
- Nada que influya en el resultado deportivo puede depender de pagos reales.
