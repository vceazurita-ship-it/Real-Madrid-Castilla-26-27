"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";

import type { Alerta } from "@/lib/data-analisis/alertas";
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock";
import { traeJson } from "@/lib/hojaCsv";
import { chipInk } from "@/lib/theme";
import { CabeceraBloque } from "@/components/portada/CabeceraBloque";
import {
  alertasDeSeguimiento,
  type FilaSeguimiento,
  type JugadorPlantilla,
} from "@/lib/portada/alertas-otras";

/**
 * LO QUE HAY QUE MIRAR HOY, EN LA PORTADA.
 *
 * La plataforma tiene cuarenta pantallas y ninguna avisa: hay que acordarse de
 * entrar. Esta tira le da la vuelta —el dato sale a buscar a quien lo
 * necesita— y por eso va arriba del todo, debajo de la portada y antes que los
 * accesos: lo primero que se ve al abrir la aplicación es lo que se ha salido
 * de lo normal esta semana, para bien y para mal.
 *
 * **Las buenas cuentan tanto como las malas.** Un panel que sólo avisa de
 * problemas se lee como una bronca y en dos semanas nadie lo mira. Lo que el
 * equipo hace mejor que nadie es igual de accionable: se sostiene, se explota
 * y se enseña el lunes.
 *
 * Cada alerta lleva **su destino**: qué pantalla abre y qué mirar al llegar. Un
 * aviso sin destino es una preocupación, no una herramienta.
 *
 * De dónde salen: las de Data las calcula el servidor con el dataset que ya
 * tiene abierto (`/api/data-analisis?alertas=1`); las del seguimiento se
 * arman aquí con lo que la portada ya ha cargado para su tarjeta de cobertura.
 * Ninguna abre una hoja ni pide nada de más: esta pantalla es la que más se
 * abre de todas y no puede pagar por avisar.
 */

const VERDE = "#1B9E77";
/** Avisos de mantenimiento de datos (BeSoccer): no son jugadores ni equipo. */
const MANTENIMIENTO = new Set(["cotejo-parado", "cotejo-pendiente"]);
const NARANJA = "#D95F02";

export function AlertasPortada({
  plantilla,
  seguimiento,
  eficaciaArriba = false,
}: {
  plantilla: JugadorPlantilla[];
  seguimiento: FilaSeguimiento[];
  /** 27/12/2026 (los tres jueces): la tarjeta «Goles frente a lo esperado» (Opta) ya está en pantalla. */
  eficaciaArriba?: boolean;
}) {
  const [deData, setDeData] = useState<Alerta[] | null>(null);
  const [abierto, setAbierto] = useState(false);
  /* Cuál se ve en el carrusel del móvil (07/11/2026, fútbol): «1 de 4» y puntos. */
  const [enVista, setEnVista] = useState(0);

  /* La hora a la que se abrió la pantalla: ver el efecto de abajo. */
  const [ahora, setAhora] = useState(0);

  /* Por `traeJson`: la tira sale al momento con la copia del aparato y las
     alertas nuevas llegan por detrás. Es la pantalla que más se abre. */
  /*
  | 29/10/2026 (fútbol): `v=2` en la llamada para que no se usen las copias
  | viejas del aparato, que enseñaban «Faltas directas a portería 100,0 %» sin
  | la muestra. Y, sin pedir «Recargar», se vuelve a pedir detrás: si llegan
  | alertas distintas y el bloque no se ha abierto, se cambian solas.
  */
  const tocado = useRef(false);

  useEffect(() => {
    if (abierto) tocado.current = true;
  }, [abierto]);

  useEffect(() => {
    let vivo = true;
    /* v=3 (30/10/2026): las alertas traen ya la cifra aparte (`valor`) y su base. */
    const URL_ALERTAS = "/api/data-analisis?alertas=1&v=4";
    const lista = (r: { alertas?: Alerta[] } | null) => (Array.isArray(r?.alertas) ? r.alertas : []);
    let pintadas = "";
    const relojes: ReturnType<typeof setTimeout>[] = [];

    /* `traeJson` renueva por detrás una copia vieja y deja la nueva en
       memoria: volver a preguntar al rato es gratis y trae la renovada, sin
       borrar la copia (sin red seguiría valiendo). */
    const relee = () =>
      traeJson<{ alertas?: Alerta[] }>(URL_ALERTAS)
        .then((nuevo) => {
          const frescas = lista(nuevo);
          const firma = JSON.stringify(frescas);

          if (vivo && !tocado.current && firma !== pintadas) {
            pintadas = firma;
            setDeData(frescas);
          }
        })
        .catch(() => {});

    traeJson<{ alertas?: Alerta[] }>(URL_ALERTAS)
      .then((r) => {
        if (!vivo) return;

        const primeras = lista(r);

        pintadas = JSON.stringify(primeras);
        setDeData(primeras);
        relojes.push(setTimeout(relee, 6000), setTimeout(relee, 25000));
      })
      .catch(() => {
        /* Sin las de Data se pintan las del seguimiento, que se arman aquí. */
        if (vivo) setDeData([]);
      });

    return () => {
      vivo = false;
      relojes.forEach(clearTimeout);
    };
  }, []);

  /*
  | El reloj, fuera del render y fuera del cuerpo del efecto.
  |
  | «Cuántos días lleva sin seguimiento» necesita saber qué día es hoy, y
  | mirarlo mientras se pinta es impuro: dos renders seguidos darían cosas
  | distintas. Se apunta la hora **una vez**, en un tiempo muerto —un
  | `setState` síncrono dentro del efecto encadena renders y lo para el
  | linter—, y a partir de ahí el cálculo vuelve a ser una función pura de
  | sus datos.
  */
  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  const otras = useMemo(
    () => (ahora === 0 ? [] : alertasDeSeguimiento(plantilla, seguimiento, ahora)),
    [ahora, plantilla, seguimiento],
  );

  /* «Goles menos xG» ya lo enseña la tarjeta de Data Análisis que está justo
     encima: repetirlo aquí era contar dos veces lo mismo.
     27/12/2026 (los tres jueces): tampoco el aspecto «Eficacia» (goles − xG de
     Wyscout, −0,6 en 16 partidos) cuando arriba está la cifra de Opta (−0,3 en
     17): una cifra, una fuente, y Opta es la que manda en xG. Su hueco lo
     ocupa el siguiente destacado. */
  const alertas = useMemo(
    () =>
      [
        ...(deData ?? []).filter(
          (a) => a.clave !== "goles-menos-xg" && !(eficaciaArriba && a.clave === "aspecto-eficacia") && !MANTENIMIENTO.has(a.clave),
        ),
        ...otras,
      ].sort((a, b) => b.fuerza - a.fuerza),
    [deData, otras, eficaciaArriba],
  );
  /*
  | 11/12/2026 (fútbol: «Datos destacados mezcla tareas del analista con cifras
  | de jugadores»): el cotejo de plantillas rivales sale del bloque y va en una
  | línea aparte, al pie, con su enlace. En el bloque, sólo jugadores y equipo.
  */
  const tareas = useMemo(() => (deData ?? []).filter((a) => MANTENIMIENTO.has(a.clave)), [deData]);

  const buenas = alertas.filter((a) => a.tono === "buena");
  const malas = alertas.filter((a) => a.tono === "mala");

  /* Mientras no haya llegado nada, la tira no ocupa sitio: la portada no se
     mueve al cargar, que es lo que hace que se sienta lenta. */
  if (deData === null || (alertas.length === 0 && tareas.length === 0)) return null;

  /* En la tira caben tres; el resto está a un clic. Y que se vea una de cada
     signo aunque las tres más fuertes sean del mismo. */
  const enLaTira = (() => {
    /* Con cuatro o menos se ven todas: así las cifras de los chips («2 a
       vigilar») cuadran con lo que hay a la vista. */
    if (alertas.length <= 4) return alertas;

    /* Cuatro: las dos más fuertes de cada signo, y se rellena con las demás
       hasta cuatro. Con «3 a vigilar» en el chip, que no se vea sólo una. */
    const elegidas = [...buenas.slice(0, 2), ...malas.slice(0, 2)];

    for (const a of alertas) {
      if (elegidas.length >= 4) break;
      if (!elegidas.includes(a)) elegidas.push(a);
    }

    return elegidas.sort((a, b) => b.fuerza - a.fuerza);
  })();

  return (
    <>
      {/*
        Los tres tonos del degradado son los mismos que usan las tarjetas de la
        portada, y no es una casualidad estética: la tabla de equivalencias del
        modo día (`globals.css`) traduce **esos** y no otros. Con un azul
        inventado, la tira salía negra sobre fondo claro y el rótulo no se leía.
      */}
      <section className="portada-tarjeta relative overflow-hidden p-4 sm:p-6" aria-label="Datos destacados">
        {/* El halo: el mismo recurso de la portada, en verde o ámbar según
            de qué haya más. No decide nada, pero se ve desde lejos. */}

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CabeceraBloque icono={Bell} titulo="Datos destacados" sub="Wyscout · el equipo contra los de su grupo y cada jugador contra los de su puesto en la categoría (por eso las bases no son las de Opta)" />

            <div className="flex flex-wrap items-center gap-2">
              {/* Las cuentas son los botones (05/11/2026): «+6 más» repetía lo que ya contaban. */}
              <Cuenta color={VERDE} icono={TrendingUp} cuantas={buenas.length} rotulo="a favor" alPulsar={() => setAbierto(true)} />

              <Cuenta color={NARANJA} icono={TrendingDown} cuantas={malas.length} rotulo="a vigilar" alPulsar={() => setAbierto(true)} />
            </div>
          </div>

          <div
            onScroll={(e) => {
              const tira = e.currentTarget;
              const primera = tira.firstElementChild as HTMLElement | null;

              if (!primera) return;

              setEnVista(Math.min(enLaTira.length - 1, Math.round(tira.scrollLeft / (primera.offsetWidth + 8))));
            }}
            /* En el móvil, en carrusel (02/11/2026): apiladas, las cuatro ocupaban dos pantallas. */
            className={`-mx-1 mt-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-1 sin-barra [&>*]:w-[85%] [&>*]:shrink-0 [&>*]:snap-start sm:mx-0 sm:grid sm:overflow-visible sm:px-0 sm:pb-0 sm:[&>*]:w-auto ${
              enLaTira.length === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            {enLaTira.map((alerta) => (
              /* Cada dato dice qué hacemos y lleva a la pantalla donde se
                 trabaja (29/10/2026): antes sólo describía. El cuerpo abre el
                 detalle y la línea de abajo es un enlace aparte (un enlace no
                 puede ir dentro de un botón). */
              <div
                key={alerta.clave}
                className="portada-celda portada-viva group flex min-w-0 flex-col"
              >
                <button
                  type="button"
                  onClick={() => setAbierto(true)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 px-3.5 pb-2 pt-3 text-left"
                >
                  <span
                    aria-hidden
                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: alerta.tono === "buena" ? VERDE : NARANJA }}
                  />

                  {/* La cifra en grande y la base debajo, en su línea (30/10/2026). */}
                  <span className="min-w-0">
                    {/* 20/11/2026 (ronda 5, análisis): contra quién se compara, arriba y no en la letra pequeña. */}
                    {poblacionDe(alerta.cifra) ? (
                      <span className="mb-0.5 block text-[12px] font-semibold uppercase tracking-[0.1em] text-white/65">
                        {poblacionDe(alerta.cifra)}
                      </span>
                    ) : null}
                    <span className="line-clamp-2 block text-[13.5px] font-medium leading-snug text-white/85">
                      {sinSiglas(alerta.valor ? alerta.rotulo ?? alerta.titulo : alerta.titulo)}
                    </span>

                    {alerta.valor && (
                      <span className="fuente-club mt-1.5 block text-[32px] font-bold leading-none tabular-nums text-white">
                        {alerta.valor}
                      </span>
                    )}

                    <span className="mt-1.5 line-clamp-3 block text-[12.5px] leading-snug tabular-nums text-white/65">
                      {alerta.cifra}
                    </span>
                  </span>
                </button>

                {/* 17/11/2026 (ronda 20): el jugador, también a su ficha de Individual. */}
                {alerta.mira && alerta.enlace && (
                  <span className="mx-3.5 mb-3 mt-auto flex min-w-0 flex-wrap items-start gap-x-4 gap-y-1 border-t border-white/[0.06] pt-2">
                    <Link
                      href={alerta.enlace}
                      className="inline-flex min-w-0 items-start gap-1 text-[12.5px] font-semibold leading-snug text-[#C8A96B] hover:underline"
                    >
                      <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="line-clamp-2">{alerta.mira}</span>
                    </Link>
                    {alerta.otro && (
                      <Link
                        href={alerta.otro.href}
                        className="inline-flex min-w-0 items-start gap-1 text-[12.5px] font-semibold leading-snug text-[#C8A96B] hover:underline"
                      >
                        <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="line-clamp-2">{alerta.otro.texto}</span>
                      </Link>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Que se vea que se desliza (sólo en el móvil, donde va en carrusel). */}
          {enLaTira.length > 1 && (
            <div className="mt-2.5 flex items-center justify-center gap-2 sm:hidden" aria-hidden>
              {enLaTira.map((alerta, i) => (
                <span
                  key={alerta.clave}
                  className={`h-1.5 rounded-full transition-all ${i === enVista ? "w-4 bg-[#C8A96B]" : "w-1.5 bg-white/25"}`}
                />
              ))}
              <span className="ml-1 text-[12px] tabular-nums text-white/65">
                {enVista + 1} de {enLaTira.length} · desliza
              </span>
            </div>
          )}

          {tareas.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1.5 border-t border-white/[0.07] pt-2.5 text-[12.5px] leading-snug text-white/70" aria-label="Tareas de datos del analista">
              {tareas.map((t) => (
                <li key={t.clave} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Tarea de datos</span>
                  <span className="min-w-0">{t.titulo}</span>
                  {t.enlace && (
                    <Link href={t.enlace} className="inline-flex items-center gap-1 font-semibold text-[#C8A96B] hover:underline">
                      <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden /> {t.mira || "Abrir"}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {abierto && (
        <Cajon alertas={alertas} alCerrar={() => setAbierto(false)} />
      )}
    </>
  );
}

/** Cuántas hay de cada signo, con su color y su icono: nunca sólo el color. */
function Cuenta({
  color,
  icono: Icono,
  cuantas,
  rotulo,
  alPulsar,
}: {
  color: string;
  icono: typeof TrendingUp;
  cuantas: number;
  rotulo: string;
  alPulsar: () => void;
}) {
  if (!cuantas) return null;

  return (
    <button
      type="button"
      onClick={alPulsar}
      className="group inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium tabular-nums transition hover:brightness-125"
      style={{
        borderColor: `${color}55`,
        background: `${color}14`,
        /* La tinta con `chipInk`: en modo día el verde y el naranja puros
           se quedaban en 3:1 sobre el panel claro (19/10/2026). */
        color: chipInk(color),
      }}
    >
      <Icono className="h-3.5 w-3.5" />
      Ver {cuantas} {rotulo}
      <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/* Las siglas, en palabras en el titular (05/11/2026): «Roberto Martín · xA». */
const SIGLAS: Record<string, string> = {
  xG: "goles esperados (xG)",
  xA: "asistencias esperadas (xA)",
  xGA: "goles esperados en contra (xGA)",
  npxG: "goles esperados sin penaltis (npxG)",
  PPDA: "pases por acción defensiva (PPDA)",
};

const sinSiglas = (texto: string) => texto.replace(/\b(npxG|xGA|xG|xA|PPDA)\b(?!\))/g, (s) => SIGLAS[s] ?? s);

/**
 * La población de cada dato, leída de su base (20/11/2026, ronda 5): «125
 * jugadores de su puesto», «20 equipos del grupo», «18 de la plantilla».
 */
function poblacionDe(cifra: string): string {
  const jug = /entre (\d+) jugadores de su puesto/.exec(cifra);
  if (jug) return `Contra ${jug[1]} jugadores de su puesto`;
  const eq = /de los (\d+) equipos del grupo/.exec(cifra);
  if (eq) return `Contra los ${eq[1]} equipos del grupo`;
  const pl = /de (\d+) (?:con registro|jugadores)/.exec(cifra);
  if (pl) return `Plantilla · ${pl[1]} jugadores de campo`;
  return "";
}

/**
 * El pop-up.
 *
 * Va en dos columnas —lo que va a favor y lo que hay que vigilar— porque son
 * dos conversaciones distintas: una se lleva a la charla del equipo y la otra
 * a la reunión del cuerpo técnico.
 */
function Cajon({ alertas, alCerrar }: { alertas: Alerta[]; alCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCerrar();
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);

  const buenas = alertas.filter((a) => a.tono === "buena");
  const malas = alertas.filter((a) => a.tono === "mala");

  /* Con el cajón abierto, la portada de detrás no se desplaza (en el móvil
     arrastraba la página en vez de la lista). */
  useBodyScrollLock(true);

  return (
    <div
      /*
        El fondo del velo lo pone `.modal-veil` y **no** una clase de Tailwind.
        Con `bg-black/70` el modo día daba por hecho que dentro iba texto
        blanco —es lo que hacen los visores de foto— y pintaba en blanco todo
        lo de dentro: el panel salía en blanco sobre blanco y no se leía nada.
      */
      className="modal-veil fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto p-3 backdrop-blur-sm sm:p-6"
      data-export-hide
      role="dialog"
      aria-modal="true"
      aria-label="Alertas"
      onClick={alCerrar}
    >
      <div
        className="my-auto w-full max-w-5xl overflow-hidden rounded-[26px] border border-white/12 bg-[#11161D] shadow-[0_24px_80px_rgba(0,0,0,.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.32em] text-[#C8A96B]">
              Real Madrid Castilla
            </p>

            <h2 className="mt-1 text-xl font-semibold text-white">
              Lo que hay que mirar
            </h2>

            <p className="mt-1 text-[12px] leading-relaxed text-white/45">
              Sale de los informes de la categoría y de lo que el cuerpo técnico
              tiene registrado. Sólo aparece lo que se separa de lo normal: si un
              día no hay nada, es que no lo hay.
            </p>
          </div>

          <button
            type="button"
            onClick={alCerrar}
            aria-label="Cerrar"
            className="shrink-0 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/60 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid max-h-[70vh] gap-5 overflow-y-auto p-5 sm:p-6 lg:grid-cols-2">
          <Columna titulo="Lo que va a favor" color={VERDE} icono={TrendingUp} alertas={buenas} />

          <Columna titulo="Lo que hay que vigilar" color={NARANJA} icono={TrendingDown} alertas={malas} />
        </div>
      </div>
    </div>
  );
}

function Columna({
  titulo,
  color,
  icono: Icono,
  alertas,
}: {
  titulo: string;
  color: string;
  icono: typeof TrendingUp;
  alertas: Alerta[];
}) {
  return (
    <section className="min-w-0">
      <p
        className="mb-2.5 flex items-center gap-2 text-[11px] uppercase tracking-[0.2em]"
        style={{ color: chipInk(color) }}
      >
        <Icono className="h-3.5 w-3.5" />
        {titulo} · {alertas.length}
      </p>

      {alertas.length === 0 ? (
        <p className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-6 text-center text-[12px] text-white/35">
          Nada que destacar por aquí.
        </p>
      ) : (
        <div className="space-y-2.5">
          {alertas.map((alerta) => (
            <Link
              key={alerta.clave}
              href={alerta.enlace}
              className="group block rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/20 hover:bg-white/[0.06]"
              style={{ borderLeft: `3px solid ${color}` }}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-[13.5px] font-medium leading-snug text-white/90">
                  {alerta.titulo}
                </p>

                <ArrowUpRight className="h-4 w-4 shrink-0 text-white/25 transition group-hover:text-[#C8A96B]" />
              </div>

              <p className="mt-1.5 text-[12px] leading-relaxed text-white/50">
                {alerta.detalle}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
                <span
                  className="rounded-lg px-2 py-1 font-medium tabular-nums"
                  style={{ background: `${color}14`, color: chipInk(color) }}
                >
                  {alerta.cifra}
                </span>

                <span className="text-white/45">{alerta.area}</span>
              </div>

              <p className="mt-2 text-[12px] text-white/60">
                <span className="text-white/45">Al abrir:</span> {alerta.mira}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
