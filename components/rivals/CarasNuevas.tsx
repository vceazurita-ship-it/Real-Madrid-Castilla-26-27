"use client";

/**
 * CARAS NUEVAS EN EL ONCE RIVAL (/rivals, encima del once probable,
 * 07/12/2026, idea de X): quién ha sido titular por primera vez, o vuelve tras
 * 3 o más partidos sin jugar, en sus 2 últimos partidos; lo que aportó en
 * ellos y su media por 90 frente a la de su puesto en la liga. En el
 * campograma su ficha lleva «NUEVO» (`useCarasNuevas` → `nuevoDe`).
 *
 * Cuentas en `lib/rivals/caras-nuevas.ts`; datos de Opta.
 */

import { useMemo } from "react";
import { Sparkles } from "lucide-react";

import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { normalizePlayerName } from "@/lib/playerImages";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import {
  AUSENCIA_MINIMA,
  carasNuevas,
  fijosRecientes,
  minutosTemporada,
  MINUTOS_MEDIA_PUESTO,
  PARTIDOS_RECIENTES,
  textoMotivo,
  type CaraNueva,
  type LecturaCaras,
  type Por90,
} from "@/lib/rivals/caras-nuevas";

export const ID_CARAS_NUEVAS = "x-idea-2129317787289952362-1";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");
const diaMes = (f: string) => (/^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

export type CarasNuevasDatos = {
  lectura: LecturaCaras | null;
  cargando: boolean;
  /** Clave de la ficha → su cara nueva (sólo los que casan con la plantilla). */
  porFicha: Map<string, CaraNueva>;
  /** playerId de Opta → clave de su ficha. */
  fichaDe: Map<string, string>;
  /** Los fijos de sus últimos partidos de Opta, con la clave de su ficha si casa (14/12/2026). */
  fijos: { clave: string; jugador: string; minutos: number; jugados: number; de: number; /** Veces titular en esos partidos (16/12/2026). */ titular: number }[];
};

/** La cuenta, para la franja y para la etiqueta «NUEVO» del campograma. */
export function useCarasNuevas<T extends FichaHoja>(equipo: string, plantilla: T[], claveDe: (ficha: T) => string): CarasNuevasDatos {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    DOCS_OPTA.equipos,
    DOCS_OPTA.jugadores,
    DOCS_OPTA.jugadoresPartidos,
    DOCS_OPTA.partidos,
  );
  const [tEquipos, tJugadores, tJugPartidos, tPartidos] = docs;

  return useMemo(() => {
    const vacio: CarasNuevasDatos = { lectura: null, cargando, porFicha: new Map(), fichaDe: new Map(), fijos: [] };
    if (!equipo || !tEquipos || !tJugadores || !tJugPartidos || !tPartidos) return vacio;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId || teamId === CASTILLA_OPTA) return vacio;
    const jugadores = aObjetos(tJugadores);
    const lectura = carasNuevas(teamId, aObjetos(tPartidos), aObjetos(tJugPartidos), jugadores);

    /* Cada cara nueva con su ficha de la plantilla (nombre de Opta → ficha). */
    const opta = lectura.lista.map((c) => ({ jugador: c.jugador, cara: c }));
    const asignados = asignaPerfiles(plantilla, opta, claveDe);
    const porFicha = new Map<string, CaraNueva>();
    const fichaDe = new Map<string, string>();
    for (const [clave, p] of asignados) {
      porFicha.set(clave, p.cara);
      fichaDe.set(p.cara.playerId, clave);
    }
    /* Los fijos de sus últimos partidos, con su ficha (para decir quién se queda fuera del once probable). */
    const listaFijos = fijosRecientes(teamId, aObjetos(tPartidos), aObjetos(tJugPartidos));
    const fichaFijo = asignaPerfiles(plantilla, listaFijos.map((f) => ({ jugador: f.jugador, f })), claveDe);
    const fijos = [...fichaFijo].map(([clave, p]) => ({ clave, jugador: p.f.jugador, minutos: p.f.minutos, jugados: p.f.jugados, de: p.f.de, titular: p.f.titular }));
    return { lectura, cargando: false, porFicha, fichaDe, fijos };
  }, [equipo, tEquipos, tJugadores, tJugPartidos, tPartidos, plantilla, claveDe, cargando]);
}

/**
 * Los minutos y partidos de la temporada de cada jugador de su plantilla, de
 * Opta (07/12/2026: BeSoccer está bloqueado desde el 02/12). Clave de la ficha
 * → { minutos, partidos }, y la fecha del último partido contado.
 */
export function useMinutosOpta<T extends FichaHoja>(equipo: string, plantilla: T[], claveDe: (ficha: T) => string) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.jugadoresPartidos, DOCS_OPTA.partidos);
  const [tEquipos, tJugPartidos, tPartidos] = docs;
  return useMemo(() => {
    /* `jugador`: su nombre en Opta, para casar Wyscout con él como alias («Khalid Noureddine» → «Khalid», 27/12/2026). */
    const porFicha = new Map<string, { minutos: number; partidos: number; titular: number; jugador: string }>();
    /* 07/12/2026: por el nombre de Opta (normalizado), para quien no casa con su ficha por nombre pero sí por el de Wyscout. */
    const porNombre = new Map<string, { minutos: number; partidos: number; titular: number }>();
    if (!equipo || !tEquipos || !tJugPartidos || !tPartidos) return { porFicha, porNombre, ultimo: "", hay: false };
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId || teamId === CASTILLA_OPTA) return { porFicha, porNombre, ultimo: "", hay: false };
    const { lista, ultimo } = minutosTemporada(teamId, aObjetos(tPartidos), aObjetos(tJugPartidos));
    for (const [clave, m] of asignaPerfiles(plantilla, lista, claveDe)) porFicha.set(clave, { minutos: m.minutos, partidos: m.partidos, titular: m.titular, jugador: m.jugador });
    for (const m of lista) porNombre.set(normalizePlayerName(m.jugador).toLowerCase(), { minutos: m.minutos, partidos: m.partidos, titular: m.titular });
    return { porFicha, porNombre, ultimo, hay: lista.length > 0 };
  }, [equipo, tEquipos, tJugPartidos, tPartidos, plantilla, claveDe]);
}

export function CarasNuevas({
  datos,
  equipo,
  nombreDe,
  abrir,
  titulares,
}: {
  datos: CarasNuevasDatos;
  equipo: string;
  /** Las claves de ficha de su once probable (el de la Ficha). Sin él, no se dice quién queda fuera. */
  titulares?: Set<string>;
  /** El nombre de su ficha, si casa (Opta escribe el completo). */
  nombreDe: (clave: string) => string;
  /** Abre su ficha, si la tiene. */
  abrir: (clave: string) => void;
}) {
  const { lectura, cargando, fichaDe } = datos;
  /*
  | 14/12/2026 (3.ª vuelta, fútbol): el fijo de sus últimos partidos que se
  | queda fuera del once probable marcado, con su base de Opta.
  */
  const fuera = titulares && titulares.size >= 7 ? datos.fijos.filter((f) => !titulares.has(f.clave)) : [];
  const lineaFuera =
    fuera.length > 0 ? (
      <p className="mt-2 text-[13px] leading-snug text-white/75">
        <b className="text-white">Fuera de su once probable:</b>{" "}
        {fuera.map((f, i) => (
          <span key={f.clave}>
            {i > 0 ? "; " : ""}
            <button type="button" onClick={() => abrir(f.clave)} className="font-semibold underline decoration-white/25 underline-offset-2 hover:decoration-[#C8A96B]">
              {nombreDe(f.clave) || f.jugador}
            </button>
            , {f.minutos}′ en {f.jugados} de sus {f.de} últimos partidos
          </span>
        ))}{" "}
        (Opta).
      </p>
    ) : null;

  if (!lectura || !lectura.lista.length) {
    if (lineaFuera && !cargando) {
      return (
        <section aria-label="Fijos fuera del once probable" className="portada-tarjeta portada-entra mt-6 min-w-0 px-4 py-3 sm:px-5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Su once probable · quién juega siempre</p>
          {lineaFuera}
        </section>
      );
    }
    /* Sólo si se llega desde el enlace de la idea: una línea que diga por qué no hay nada. */
    if (cargando || !anclaPedida(ID_CARAS_NUEVAS)) return null;
    return (
      <p id={ID_CARAS_NUEVAS} className="mt-6 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-[13px] text-white/60">
        Caras nuevas en el once de {equipo}: {lectura?.motivo || "sin sus partidos en Opta."}
      </p>
    );
  }

  const tramo = lectura.recientes.map((p) => `${p.rival ? `ante ${p.rival}` : ""} ${diaMes(p.fecha)}`.trim()).join(" y ");

  return (
    <section
      id={ID_CARAS_NUEVAS}
      aria-label="Caras nuevas en su once"
      className="portada-tarjeta portada-entra mt-6 min-w-0 scroll-mt-24 px-4 py-4 sm:px-5"
    >
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        <Sparkles size={12} className="self-center" />
        Caras nuevas en su once
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[12px] font-semibold normal-case tracking-normal text-white/60">
          dato · Opta, sus {PARTIDOS_RECIENTES} últimos{tramo ? ` (${tramo})` : ""}
        </span>
        {/* 14/12/2026 (3.ª vuelta, análisis): con 5 partidos o menos, «tendencia». */}
        <span className="rounded-full border border-white/20 px-1.5 py-px text-[12px] font-semibold normal-case tracking-normal text-white/65" title="Dos partidos: se lee como tendencia">
          tendencia
        </span>
      </p>
      <h3 className="fuente-club mt-1.5 text-[18px] font-bold leading-[1.15] text-white sm:text-[22px]">
        {lectura.lista.length === 1
          ? `${nombreVisible(lectura.lista[0], fichaDe, nombreDe)} ha entrado en el once: no lo prepares con el de hace un mes.`
          : `${lectura.lista.length} titulares nuevos o que vuelven: no lo prepares con el once de hace un mes.`}
      </h3>
      <p className="mt-1 text-[12px] text-white/55">
        Titular por primera vez o tras {AUSENCIA_MINIMA} o más partidos sin jugar. En el campograma llevan «NUEVO».
      </p>
      {lineaFuera}

      {/*
        UNA FRANJA, NO UNA PANTALLA (10/12/2026, marketing): las fichas ocupaban la
        primera pantalla antes que el once y el campograma. El titular queda a la
        vista; las fichas, al tocar (abiertas si se llega desde su enlace).
      */}
      <details className="group mt-2" open={anclaPedida(ID_CARAS_NUEVAS) || undefined}>
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[13px] font-semibold hover:underline [&::-webkit-details-marker]:hidden" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>
          <span className="group-open:hidden">Ver {lectura.lista.length === 1 ? "su ficha" : `las ${lectura.lista.length} fichas`} ›</span>
          <span className="hidden group-open:inline">Plegar</span>
        </summary>
        <ul className="mt-3 grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lectura.lista.map((c) => {
            const clave = fichaDe.get(c.playerId);
            return <Ficha key={c.playerId} c={c} nombre={nombreVisible(c, fichaDe, nombreDe)} abrir={clave ? () => abrir(clave) : null} />;
          })}
        </ul>
      </details>
    </section>
  );
}

function nombreVisible(c: CaraNueva, fichaDe: Map<string, string>, nombreDe: (clave: string) => string) {
  const clave = fichaDe.get(c.playerId);
  return (clave && nombreDe(clave)) || c.jugador;
}

function Ficha({ c, nombre, abrir }: { c: CaraNueva; nombre: string; abrir: (() => void) | null }) {
  const a = c.aporte;
  const cifras: { k: string; v: string }[] = [
    { k: "Goles", v: String(a.goles) },
    { k: "Asist.", v: String(a.asist) },
    { k: "xG", v: coma(a.xg) },
    { k: "xA", v: coma(a.xa) },
    { k: "Toques área", v: String(Math.round(a.area)) },
  ];
  /* 07/12/2026 (jueces): con menos de 270′ en la temporada, «muestra corta» y nada resaltado como fortaleza. */
  const corta = c.minutosTemporada < MINUTOS_MEDIA_PUESTO;
  const filas: { k: string; campo: keyof Por90; d: number }[] = [
    { k: "xG/90", campo: "xg", d: 2 },
    { k: "xA/90", campo: "xa", d: 2 },
    { k: "Toques área/90", campo: "area", d: 1 },
  ];
  const cabecera = (
    <>
      <span className="rounded-full bg-[#F87171] px-1.5 py-px text-[11px] font-bold tracking-wide text-black">NUEVO</span>
      <span className="min-w-0 truncate font-semibold text-white">{nombre}</span>
    </>
  );

  return (
    <li className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      {abrir ? (
        <button type="button" onClick={abrir} className="flex w-full min-w-0 items-center gap-2 text-left hover:underline" title={`Abrir la ficha de ${nombre}`}>
          {cabecera}
        </button>
      ) : (
        <div className="flex min-w-0 items-center gap-2">{cabecera}</div>
      )}
      <p className="mt-1 text-[12px] text-white/60">
        {textoMotivo(c)}
        {c.desde.rival ? ` ante ${c.desde.rival}` : ""}
        {c.desde.fecha ? ` (${diaMes(c.desde.fecha)})` : ""}
        {c.puesto ? ` · ${c.puesto}` : ""}
      </p>

      <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-white/50">
        En sus {PARTIDOS_RECIENTES} últimos: {Math.round(a.min)}′ en {c.partidos === 1 ? "1 partido" : `${c.partidos} partidos`} · Opta
      </p>
      <dl className="mt-1 grid grid-cols-5 gap-1 text-center tabular-nums">
        {cifras.map((x) => (
          <div key={x.k} className="min-w-0 rounded-lg bg-white/[0.04] px-1 py-1.5">
            <dt className="truncate text-[11px] text-white/55">{x.k}</dt>
            <dd className="text-[15px] font-bold text-white">{x.v}</dd>
          </div>
        ))}
      </dl>

      {(c.suyo90 || c.puesto90) && (
        <table className="mt-2 w-full border-collapse text-[12px] tabular-nums">
          <caption className="pb-0.5 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-white/50">
            Por 90′ en la temporada · Opta
            {corta && <span className="ml-1.5 rounded-full border border-[#D95F02]/60 px-1.5 py-px normal-case tracking-normal text-[color:var(--rmcf-gold-ink,#C8A96B)]" title="Menos de 270′ en la temporada: su «por 90′» es tendencia">muestra corta</span>}
          </caption>
          <thead>
            <tr className="text-white/50">
              <th className="py-0.5 text-left font-semibold">Por 90</th>
              <th className="py-0.5 text-right font-semibold" title={`Su temporada con este equipo: ${Math.round(c.minutosTemporada)}′`}>
                Suyo ({Math.round(c.minutosTemporada)}′)
              </th>
              <th className="py-0.5 text-right font-semibold" title="Media de su puesto en la categoría (270′ o más)">
                {c.puesto ? `Media ${c.puesto.toLowerCase()}` : "Media puesto"} (270′+)
              </th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const s = c.suyo90?.[f.campo];
              const m = c.puesto90?.[f.campo];
              const mas = !corta && s != null && m != null && s > m * 1.15;
              return (
                <tr key={f.k} className="border-t border-white/5">
                  <td className="py-0.5 text-white/65">{f.k}</td>
                  <td className={`py-0.5 text-right ${mas ? "font-bold text-[#C8A96B]" : "text-white"}`}>{s != null ? coma(s, f.d) : ""}</td>
                  <td className="py-0.5 text-right text-white/60">{m != null ? coma(m, f.d) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {corta && c.suyo90 && (
        <p className="mt-1 text-[11px] text-white/45">
          Muestra corta: {nombre} lleva {Math.round(c.minutosTemporada)}′ esta temporada; su «por 90′» es tendencia, no una fortaleza.
        </p>
      )}
    </li>
  );
}
