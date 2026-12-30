"use client";

/**
 * CORRECCIONES EN JUEGO: ¿CAMBIA DE DIBUJO DURANTE EL PARTIDO Y QUÉ CAMBIA?
 * (Scout colectivo, 13/12/2026, idea de X). De cada uno de sus últimos
 * partidos con dos dibujos: el minuto, el de antes y el de después, el
 * marcador, si coincidió con una sustitución y, en los 20′ antes y los 20′
 * después, xG a favor y en contra, % de toques en campo contrario y pases por
 * posesión. Arriba, cuántas veces corrige antes del descanso, el minuto medio
 * y si le mejora.
 *
 * Datos: Wyscout (`/api/data-analisis`, el esquema con su % de tiempo) dice
 * qué dibujos usó; el evento a evento de Opta (`opta:directo:<partido>`, sus
 * últimos 8) dice cuándo y en qué orden. Cuentas en `lib/rivals/correcciones-juego.ts`.
 */

import { recortaFilas, useRecorte } from "@/lib/rivals/recorte-partidos";
import { useEffect, useMemo, useRef, useState } from "react";

import { MEJOR, PEOR } from "@/components/data/graficas";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { temporadaDe } from "@/lib/data-analisis/metricas";
import { traeJson } from "@/lib/hojaCsv";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { casaEquipo } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { mismoClub } from "@/lib/rivals/mismoClub";
import {
  correccionDe,
  enEje,
  MAX_PARTIDOS,
  dibujosDe,
  MIN_TIEMPO,
  AJUSTE_CAMBIO_MIN,
  resumeCorrecciones,
  UMBRAL_XG,
  VENTANA_MIN,
  xgNeto,
  type Cifras,
  type Correccion,
} from "@/lib/rivals/correcciones-juego";

const ID = "x-idea-2129541140806574410-1";
const TITULO = "Correcciones en juego · ¿cambia de dibujo y qué cambia?";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta; marcas?: TablaOpta };

const dec = (v: number, n = 2) => v.toFixed(n).replace(".", ",");
const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)} %`);
const fechaCorta = (f: string) => {
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : f;
};
const diaDe = (f: string) => Date.parse(`${f.slice(0, 10)}T12:00:00Z`);

export function CorreccionesEnJuego({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <section id={ID} aria-label="Correcciones en juego" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">{TITULO}</p>
      <p className="mt-1 text-sm text-white/60">{children}</p>
    </section>
  );
}

/** Sin nada que pintar: una línea con el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ motivo }: { motivo: string }) {
  if (!anclaPedida(ID)) return null;
  return <Marco>{motivo}</Marco>;
}

/** Sus partidos de esta temporada en Wyscout (el esquema con su % de tiempo). */
function useWyscout(equipo: string) {
  const [filas, setFilas] = useState<FilaPartido[] | null>(null);
  useEffect(() => {
    let vivo = true;
    traeJson<{ ok?: boolean; partidos?: FilaPartido[] }>("/api/data-analisis")
      .then((r) => {
        if (!vivo) return;
        const partidos = r?.ok ? r.partidos ?? [] : [];
        const actual = [...new Set(partidos.map((p) => temporadaDe(p.fecha)))].filter(Boolean).sort().reverse()[0] ?? "";
        const delAnio = partidos.filter((p) => temporadaDe(p.fecha) === actual);
        const nombres = [...new Set(delAnio.map((f) => f.equipo))];
        const wys = nombres.find((e) => e === equipo) ?? nombres.find((e) => mismoClub(e, equipo));
        setFilas(wys ? delAnio.filter((f) => f.equipo === wys) : []);
      })
      .catch(() => {
        if (vivo) setFilas([]);
      });
    return () => {
      vivo = false;
    };
  }, [equipo]);
  /* Cómo juega «desde el cambio de entrenador» (30/12/2026). */
  const recorte = useRecorte();
  return useMemo(() => (filas ? recortaFilas(recorte, filas) : filas), [recorte, filas]);
}

function Indice({ equipo }: { equipo: string }) {
  const wyscout = useWyscout(equipo);
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const nombre = equipos.find((e) => e.teamId === rivalId)?.equipo || "";
    const partidos = archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(nombre) && terminado(p))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
      .slice(0, MAX_PARTIDOS)
      .map((p) => ({ partido: String(p.partido), fecha: String(p.fecha ?? ""), rival: (p.equipos ?? []).find((e) => e !== nombre) ?? "" }));
    return partidos.length ? { rivalId, nombre, partidos } : null;
  }, [tEquipos, archivo, equipo]);

  if (wyscout === null || (cargando && !plan)) return <Marco>Leyendo sus partidos en Wyscout y Opta…</Marco>;
  if (!plan) return <SinDato motivo={`Sin evento a evento de Opta de ${equipo}: no se pueden situar sus cambios de dibujo.`} />;
  if (!wyscout.length) return <SinDato motivo={`${equipo} no sale en la descarga de Wyscout de esta temporada: sin su esquema no se sabe qué dibujos usó.`} />;
  return <Bloque {...plan} wyscout={wyscout} />;
}

function Bloque({
  rivalId,
  nombre,
  partidos,
  wyscout,
}: {
  rivalId: string;
  nombre: string;
  partidos: { partido: string; fecha: string; rival: string }[];
  wyscout: FilaPartido[];
}) {
  /*
  | Su fila de Wyscout de cada partido (mismo día, ±1) y si en ella usó dos
  | dibujos: sólo de esos se baja el evento a evento (revisión 12/12/2026:
  | cada uno son ~3 MB y con un solo dibujo no hay corrección que situar).
  */
  const filas = useMemo(
    () =>
      partidos.map((p) => {
        const dia = diaDe(p.fecha);
        const fila = wyscout.find((f) => Math.abs(diaDe(f.fecha) - dia) <= 36 * 3600 * 1000) ?? null;
        const dos = Boolean(fila?.esquema && dibujosDe(fila.esquema).filter((d) => d.tiempo >= MIN_TIEMPO).length >= 2);
        return { fila, dos };
      }),
    [partidos, wyscout],
  );
  const aBajar = partidos.filter((_, i) => filas[i].dos);
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...aBajar.map((p) => DOCS_OPTA.directo(p.partido)));

  const datos = useMemo(() => {
    let leidos = 0;
    const lista: Correccion[] = [];
    let k = 0;
    partidos.forEach((p, i) => {
      const { fila, dos } = filas[i];
      if (!fila?.esquema) return;
      /* Un solo dibujo: cuenta como leído, sin bajar sus eventos. */
      if (!dos) {
        leidos++;
        return;
      }
      const d = docs[k++];
      const eventos = d ? leeEventos(d.eventos) : [];
      if (!eventos.length) return;
      leidos++;
      const cambios = aObjetos(d?.marcas ?? null)
        .filter((m) => String(m.tipo) === "cambio" && String(m.teamId) === rivalId)
        .map((m) => enEje({ parte: num(m.parte) ?? 1, segundo: num(m.segundo) ?? 0 }) / 60);
      const c = correccionDe({ ...p, eventos, jugadores: leeJugadores(d?.jugadores), cambios }, rivalId, fila.esquema);
      if (c) lista.push(c);
    });
    return { leidos, lista, resumen: resumeCorrecciones(leidos, lista) };
  }, [docs, partidos, filas, rivalId]);

  const yaLlegue = useRef(false);
  useEffect(() => {
    if (cargando || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [cargando]);

  if (cargando && !datos.leidos) return <Marco>Leyendo el evento a evento de sus últimos {partidos.length} partidos…</Marco>;
  if (!datos.leidos) return <SinDato motivo={`Ninguno de los últimos partidos de ${nombre} en Opta casa con su fila de Wyscout (por fecha): no se puede leer su dibujo.`} />;

  const { lista, resumen } = datos;
  const titular = !lista.length
    ? "No corrige el dibujo: lo mantiene los 90′"
    : resumen.antesDescanso > 0
      ? `Corrige pronto: ${resumen.antesDescanso} de ${resumen.partidos} partidos antes del descanso`
      : resumen.enDescanso > 0
        ? `Corrige en el descanso o después (minuto medio, ${resumen.minutoMedio}′)`
        : `Corrige en la 2.ª parte, hacia el ${resumen.minutoMedio}′`;
  const veredicto =
    resumen.veredicto === "mejora"
      ? `le mejora (xG neto +${dec(resumen.mejoraXg!)} por 20′)`
      : resumen.veredicto === "empeora"
        ? `le empeora (xG neto ${dec(resumen.mejoraXg!)} por 20′)`
        : resumen.veredicto === "igual"
          ? "apenas le cambia el xG neto"
          : "";
  const resumenTexto = lista.length
    ? `En ${resumen.conCorreccion} de sus últimos ${resumen.partidos} partidos cambió de dibujo: ${resumen.antesDescanso} antes del descanso, ${resumen.enDescanso} en el descanso; minuto medio, ${resumen.minutoMedio}′. Tras el cambio ${veredicto}.`
    : `En sus últimos ${resumen.partidos} partidos jugó cada uno con un solo dibujo (Wyscout no da un segundo con ${MIN_TIEMPO} % del tiempo o más).`;

  return (
    <section id={ID} aria-label="Correcciones en juego" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        {TITULO}
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          dato · Wyscout y Opta, sus últimos {resumen.partidos} partidos
        </span>
        {lista.length > 0 && lista.length < 3 && (
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">tendencia</span>
        )}
      </p>
      <h3 className="fuente-club mt-1.5 text-[26px] font-bold uppercase leading-[1.05] text-white sm:text-[32px]">{titular}</h3>
      <p className="mt-1 text-sm leading-6 text-white/70">{resumenTexto}</p>
      {resumen.minutoMedio != null && (
        <p className="mt-1 text-sm font-semibold leading-6 text-white/85">
          Plan B listo hacia el {resumen.minutoMedio}′: ver con qué dibujo acaba y preparar el ajuste antes de que llegue.
        </p>
      )}

      {lista.length > 0 && (
        <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((c) => (
            <Tarjeta key={c.partido} c={c} />
          ))}
        </div>
      )}

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Qué dibujos usó: el esquema de Wyscout con su % de tiempo (dos de {MIN_TIEMPO} % o más = corrección; con tres, los dos de más tiempo). Cuándo: ese reparto de
        tiempo sobre la duración del partido en Opta; si cae a {AJUSTE_CAMBIO_MIN}′ o menos de un cambio suyo, el minuto del cambio («con sustitución»), y entre el 43′ y el
        48′ sin cambio, el descanso. El orden, el dibujo que mejor encaja con la altura media de sus 10 de campo en los primeros y en los últimos {VENTANA_MIN}′ («orden
        supuesto» si no se puede leer: primero el de más tiempo). Antes y después: {VENTANA_MIN}′ a cada lado (recortados al partido; el xG, llevado a {VENTANA_MIN}′).
        Campo contrario, % de sus toques pasado el medio campo; pases por posesión, sus pases en juego entre las veces que toma el balón (aproximado). Mejora o empeora:
        la media del xG neto (a favor menos en contra) después menos antes, desde ±{dec(UMBRAL_XG, 1)}. Opta no da aquí su evento de cambio de formación: es una
        reconstrucción.
      </p>
    </section>
  );
}

function Tarjeta({ c }: { c: Correccion }) {
  type Fila = { rotulo: string; v: (x: Cifras) => number | null; t: (v: number | null) => string; altoEsBueno: boolean; umbral: number };
  const filas: Fila[] = [
    { rotulo: "xG a favor", v: (x) => x.xgFavor, t: (v) => (v == null ? "—" : dec(v)), altoEsBueno: true, umbral: 0.1 },
    { rotulo: "xG en contra", v: (x) => x.xgContra, t: (v) => (v == null ? "—" : dec(v)), altoEsBueno: false, umbral: 0.1 },
    { rotulo: "Toques en campo contrario", v: (x) => x.campoContrario, t: pct, altoEsBueno: true, umbral: 0.05 },
    { rotulo: "Pases por posesión", v: (x) => x.pasesPosesion, t: (v) => (v == null ? "—" : dec(v, 1)), altoEsBueno: true, umbral: 0.5 },
  ];
  const neto = xgNeto(c.posterior) - xgNeto(c.previo);

  return (
    <article className="portada-celda min-w-0 px-3 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
        {fechaCorta(c.fecha)} · contra {c.rival}
      </p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="fuente-club text-[22px] font-bold tabular-nums text-white">{c.descanso ? "Descanso" : `${c.minuto}′`}</span>
        <span className="text-base font-bold tabular-nums text-white">
          {c.antes} <span aria-hidden>→</span>
          <span className="sr-only">pasa a</span> {c.despues}
        </span>
      </p>
      <p className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-full border border-white/15 px-2 py-0.5 font-semibold text-white/75">
          {c.marcador} · {c.estado}
        </span>
        {c.conCambio && <span className="rounded-full border border-white/15 px-2 py-0.5 font-semibold text-white/75">con sustitución</span>}
        {!c.ordenLeido && <span className="rounded-full border border-amber-400/40 px-2 py-0.5 font-semibold text-amber-300">orden supuesto</span>}
      </p>
      <table className="mt-2 w-full border-collapse text-[12px]">
        <thead>
          <tr className="text-white/55">
            <th scope="col" className="py-1 pr-2 text-left font-semibold">
              <span className="sr-only">Cifra</span>
            </th>
            <th scope="col" className="px-1 py-1 text-right font-semibold">{VENTANA_MIN}′ antes</th>
            <th scope="col" className="py-1 pl-1 text-right font-semibold">{VENTANA_MIN}′ después</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const a = f.v(c.previo);
            const d = f.v(c.posterior);
            const dif = a != null && d != null ? d - a : 0;
            const mejor = f.altoEsBueno ? dif > 0 : dif < 0;
            return (
              <tr key={f.rotulo} className="border-t border-white/10">
                <th scope="row" className="py-1 pr-2 text-left font-normal text-white/70">{f.rotulo}</th>
                <td className="px-1 py-1 text-right tabular-nums text-white/70">{f.t(a)}</td>
                <td className="py-1 pl-1 text-right font-bold tabular-nums text-white">
                  {f.t(d)}
                  {Math.abs(dif) >= f.umbral && (
                    <span className="ml-1 text-[10px]" style={{ color: mejor ? MEJOR : PEOR }} aria-label={mejor ? "le va mejor" : "le va peor"}>
                      {dif > 0 ? "▲" : "▼"}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1.5 text-[11px] leading-4 text-white/55">
        xG neto {neto >= 0 ? "+" : ""}
        {dec(neto)} tras el cambio{c.posterior.minutos < VENTANA_MIN - 1 ? ` (después: ${Math.round(c.posterior.minutos)}′ de juego)` : ""}.
      </p>
    </article>
  );
}
