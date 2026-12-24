"use client";

/**
 * UN EQUIPO, DE UN VISTAZO (06/10/2026).
 *
 * Cualquier equipo de la categoría resumido en una pantalla, de arriba abajo:
 * quién es (resultados, forma, sistema), la síntesis en frases, cómo juega
 * (fases, estilo, en qué destaca y en qué sufre, contra su competición) y
 * quién lo hace (once tipo por minutos y la plantilla con lo que destaca cada
 * uno contra los de su puesto). Abre con el próximo rival.
 *
 * El modelo vive en `lib/data-analisis/equipo.ts`; aquí sólo se pinta.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ponEquipoElegido, useEquipoElegido } from "@/lib/data-analisis/eleccion-compartida";
import { ChevronDown, ChevronUp } from "lucide-react";

import { colorPercentil, MEJOR, ORO, PEOR, useEscudos } from "@/components/data/graficas";
import { cargaCalendario } from "@/hooks/useCalendario";
import { proximoPartido } from "@/lib/castilla/calendario";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { GRUPOS, formatea } from "@/lib/data-analisis/metricas";
import { PUESTOS } from "@/lib/data-analisis/individual";
import {
  lecturaDeMetrica,
  onceTipoDe,
  perfilDe,
  plantillaDe,
  resumenDe,
  sintesisDe,
  type JugadorEquipo,
  type MetricaEquipo,
} from "@/lib/data-analisis/equipo";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { nombreEquipo } from "@/lib/rivals/nombre-equipo";
import { nombreDePlantilla } from "@/lib/rivals/nombre-jugador";
import { comparaPorCalendario } from "@/lib/rivals/orden-calendario";
import { useOrdenRivales } from "@/hooks/useOrdenRivales";
import { MapaDosEjes, type PuntoMapa } from "@/components/data/visual/MapaDosEjes";
import { MarcoGrafico, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { chipInk } from "@/lib/theme";
import { Explicativo, useTextosEntrenar } from "@/components/ui/textos-analisis";
import { ProfundidadAereo } from "@/components/data/ProfundidadAereo";
import { Relacionista } from "@/components/data/Relacionista";

const NOSOTROS = "Real Madrid Castilla";

/* La escala común de DATA (graficas.tsx): P60 o más, verde; P40 o menos, naranja; en medio, oro. */
const colorP = colorPercentil;
const ordinal = (n: number) => `${n}º`;
const apellido = (n: string) => {
  const t = n.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : n;
};

const COLOR_RES = { G: MEJOR, E: "#C8A96B", P: PEOR } as const;

/** Dos medias por partido con menos de un 10 % (o de 1) de diferencia: parecidos. */
const parecidos = (a: number, b: number) => Math.abs(a - b) < Math.max(1, 0.1 * Math.max(Math.abs(a), Math.abs(b)));

/** El «mejor índice» exige los mismos minutos que la ficha individual. */
const MINUTOS_INDICE = 450;

/** Qué es el índice, dicho en la cabecera de la tabla y en la tarjeta. */
const QUE_ES_INDICE = "Índice: percentil medio en las métricas de su puesto (0-100; 50 = un jugador medio de su puesto en la categoría).";

/** Líneas del campo: blancas en los dos temas (el césped no cambia con el modo día). */
const LINEA = "rgba(255,255,255,.3)";

/** Sitio de cada hueco en un campo vertical (atacando hacia arriba), en %. */
const SITIO: Record<string, { x: number; y: number }> = {
  por: { x: 50, y: 90 },
  "lat-d": { x: 86, y: 68 },
  "cen-d": { x: 63, y: 75 },
  "cen-i": { x: 37, y: 75 },
  "lat-i": { x: 14, y: 68 },
  "piv-d": { x: 63, y: 53 },
  "piv-i": { x: 37, y: 53 },
  "ban-d": { x: 84, y: 31 },
  media: { x: 50, y: 35 },
  "ban-i": { x: 16, y: 31 },
  del: { x: 50, y: 12 },
};

function Barra({ valor, color }: { valor: number | null; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, valor ?? 0))}%`, background: color }} />
    </div>
  );
}

function Tarjeta({ titulo, children, extra }: { titulo: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">{titulo}</p>
        {extra}
      </div>
      {children}
    </div>
  );
}

/*
| CÓMO PROGRESA LA COMPETICIÓN (05/11/2026)
|
| Pases progresivos precisos frente a entradas al área, por partido, de cada
| equipo de su competición, en percentil dentro de ella. Idea de
| @fernandosb9: progresar bien y pisar área no siempre van juntos.
*/
const COL_PROGRESIVOS = "Pases progresivos · precisos";
const COL_ENTRADAS = "Entradas al área de penalti";
const COL_CARRERAS = "Entradas al área de penalti · carreras";
const COL_CENTROS = "Entradas al área de penalti · pases cruzados";

type PuntoProgresion = PuntoMapa & { prog: number; ent: number; partidos: number; carreras: number; centros: number; pCarreras: number; pCentros: number };

function mapaDeProgresion(liga: FilaPartido[], competicion: string, equipo: string): PuntoProgresion[] {
  const porEquipo = new Map<string, { prog: number[]; ent: number[]; car: number[]; cen: number[] }>();
  for (const fila of liga) {
    if (fila.competicion !== competicion) continue;
    const prog = fila.datos[COL_PROGRESIVOS];
    const ent = fila.datos[COL_ENTRADAS];
    if (typeof prog !== "number" || typeof ent !== "number") continue;
    const e = porEquipo.get(fila.equipo) ?? { prog: [], ent: [], car: [], cen: [] };
    e.prog.push(prog);
    e.ent.push(ent);
    e.car.push(fila.datos[COL_CARRERAS] ?? 0);
    e.cen.push(fila.datos[COL_CENTROS] ?? 0);
    porEquipo.set(fila.equipo, e);
  }
  const filas = [...porEquipo].filter(([, v]) => v.prog.length >= 2).map(([nombre, v]) => ({
    nombre,
    prog: v.prog.reduce((a, b) => a + b, 0) / v.prog.length,
    ent: v.ent.reduce((a, b) => a + b, 0) / v.ent.length,
    car: v.car.reduce((a, b) => a + b, 0) / v.car.length,
    cen: v.cen.reduce((a, b) => a + b, 0) / v.cen.length,
    n: v.prog.length,
  }));
  const rc = (() => { const v = filas.map((x) => x.car); const o = [...v].sort((a, b) => a - b); return v.map((x) => (100 * o.indexOf(x)) / Math.max(1, v.length - 1)); })();
  const rn = (() => { const v = filas.map((x) => x.cen); const o = [...v].sort((a, b) => a - b); return v.map((x) => (100 * o.indexOf(x)) / Math.max(1, v.length - 1)); })();
  const rango = (vals: number[]) => {
    const o = [...vals].sort((a, b) => a - b);
    return vals.map((v) => (vals.length < 2 ? 50 : (100 * o.indexOf(v)) / (vals.length - 1)));
  };
  const rx = rango(filas.map((x) => x.prog));
  const ry = rango(filas.map((x) => x.ent));
  return filas.map((x, i) => ({
    id: x.nombre,
    /* El nombre de pantalla del club (16/11/2026): «Atlético Madrileño», no «Atlético Madrid B». */
    nombre: nombreEquipo(x.nombre),
    x: rx[i],
    y: ry[i],
    propio: x.nombre === NOSOTROS || x.nombre === equipo,
    color: x.nombre === NOSOTROS ? "#D8B45A" : x.nombre === equipo ? "#4F8FE8" : undefined,
    detalle: `${x.prog.toFixed(1).replace(".", ",")} progresivos precisos y ${x.ent.toFixed(1).replace(".", ",")} entradas al área por partido · ${x.n} partidos`,
    prog: x.prog,
    ent: x.ent,
    partidos: x.n,
    carreras: x.car,
    centros: x.cen,
    pCarreras: rc[i],
    pCentros: rn[i],
  }));
}

/** «Spain. Primera Division RFEF» → «Primera Federación». */
const nombreCompeticion = (c: string) => c.replace(/^[A-Z][a-z]+\.\s*/, "").replace(/Primera Division RFEF/i, "Primera Federación");

/** La jerga, en palabras, la primera vez que sale (05/11/2026). */
/** xG y xA, en palabras, en los chips de la plantilla. */
const chip = (n: string) =>
  n
    .replace(/^xG\b/, "Goles esperados")
    .replace(/\bxG\b/g, "goles esperados")
    .replace(/^xA\b/, "Asistencias esperadas")
    .replace(/\bxA\b/g, "asistencias esperadas")
    .replace(/Asistencias de la asistencia/i, "Pase previo a la asistencia");

function nombreLlano(nombre: string) {
  if (/^xG en contra/i.test(nombre)) return nombre.replace(/^xG/i, "Goles esperados (xG)");
  if (/^goles\s*[−-]\s*xG/i.test(nombre)) return "Goles por encima de los esperados (goles − goles esperados, xG)";
  if (/^PPDA/.test(nombre)) return "PPDA · presiona antes cuanto menor es";
  return nombre;
}

/** Nivel de un percentil, en palabras. */
const nivel = (p: number) => (p >= 80 ? "de los que más" : p >= 60 ? "por encima de la media" : p >= 40 ? "en la media" : p >= 20 ? "por debajo de la media" : "de los que menos");

/**
 * `fijo` (10/11/2026, Scout colectivo → «Datos del rival»): el equipo de
 * Wyscout ya elegido fuera; sin desplegable ni atajos. `segundaLectura`: las
 * claves de métrica que en esa pantalla manda otra fuente (Opta para xG,
 * remates, PPDA, ABP…): se enseñan más discretas y con su rótulo. Sin estas
 * dos, Data análisis se queda como estaba.
 */
export function PanelEquipo({
  liga,
  jugadores,
  fijo,
  segundaLectura,
  nombresPlantilla,
}: {
  liga: FilaPartido[];
  jugadores: FilaJugador[];
  fijo?: string;
  segundaLectura?: ReadonlySet<string>;
  /** Los nombres de su plantilla (hoja RIVALES): con ellos, «Flakus» y no «D. Flakus Bosilj» (16/11/2026). */
  nombresPlantilla?: string[];
}) {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const entrenar = useTextosEntrenar();
  const [tipoProgresion, setTipoProgresion] = useTipoGrafico("progresion-equipos", "mapa", ["mapa", "ranking"] as const);
  const escudoDe = useEscudos();
  /* Nuestra competición por calendario y cada rival con su jornada (11/10/2026). */
  const { orden, jornadaDe } = useOrdenRivales();
  const [elegido, setElegido] = useState("");
  const [proximo, setProximo] = useState("");
  const [todas, setTodas] = useState(false);

  /* El próximo rival, del calendario de BeSoccer: con él se abre. */
  useEffect(() => {
    let vivo = true;
    void cargaCalendario().then((partidos) => {
      /* 21/11/2026: la regla de la portada (`proximoPartido`: hora de Madrid y 2,5 h
         de gracia), no «el primero con fecha de hoy», que tras el partido de esta
         tarde seguía abriendo el rival ya jugado hasta medianoche. */
      const sig = proximoPartido(partidos, Date.now());
      if (vivo && sig) setProximo(sig.rival);
    });
    return () => {
      vivo = false;
    };
  }, []);

  /* Los equipos, por competición (la del Castilla primero). */
  const porCompeticion = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const f of liga) {
      if (!m.has(f.competicion)) m.set(f.competicion, new Set());
      m.get(f.competicion)!.add(f.equipo);
    }
    const nuestra = liga.find((f) => f.equipo === NOSOTROS)?.competicion ?? "";
    return [...m.entries()]
      .map(([c, s]) => ({
        competicion: c,
        /* La nuestra, por calendario: el próximo rival el primero. */
        equipos: [...s].sort(
          c === nuestra ? comparaPorCalendario(orden) : (a, b) => a.localeCompare(b, "es"),
        ),
      }))
      .sort((a, b) => Number(b.competicion === nuestra) - Number(a.competicion === nuestra) || a.competicion.localeCompare(b.competicion));
  }, [liga, orden]);

  const todos = useMemo(() => [...new Set(porCompeticion.flatMap((c) => c.equipos))], [porCompeticion]);
  /* La competición del Castilla (01/12/2026): un equipo de ella es un rival de liga. */
  const competicionNuestra = useMemo(() => liga.find((f) => f.equipo === NOSOTROS)?.competicion ?? "", [liga]);
  const delProximo = proximo ? todos.find((e) => mismoClub(e, proximo)) ?? "" : "";
  /* 10/11/2026: el equipo elegido en «Jornada a jornada» o «Sus remates» (Opta) abre aquí. */
  const compartido = useEquipoElegido();
  const delCompartido = compartido && !fijo ? todos.find((e) => e === compartido || mismoClub(e, compartido)) ?? "" : "";
  const equipo = fijo && todos.includes(fijo) ? fijo : (elegido && todos.includes(elegido) ? elegido : "") || delCompartido || delProximo || (todos.includes(NOSOTROS) ? NOSOTROS : todos[0] ?? "");
  const esSegunda = (x: MetricaEquipo) => !!segundaLectura?.has(x.metrica.key);
  const rotuloSegunda = <span className="ml-1 rounded border border-white/15 px-1 text-[11px] uppercase tracking-wider text-white/40">2.ª lectura</span>;

  const resumen = useMemo(() => resumenDe(equipo, liga, liga), [equipo, liga]);
  const perfil = useMemo(() => perfilDe(equipo, liga), [equipo, liga]);
  const plantilla = useMemo(() => plantillaDe(equipo, jugadores), [equipo, jugadores]);
  const once = useMemo(() => onceTipoDe(plantilla), [plantilla]);
  /* 07/11/2026: «el que más rinde» con 450′, el mismo mínimo que la ficha individual. */
  const frases = useMemo(() => {
    const crudas = sintesisDe(equipo, resumen, perfil, plantilla, MINUTOS_INDICE);
    if (!nombresPlantilla?.length) return crudas;
    /* Cada nombre de Wyscout, el de su plantilla (lib/rivals/nombre-jugador.ts). */
    return crudas.map((f) =>
      plantilla.reduce((texto, j) => {
        const bueno = nombreDePlantilla(j.fila.jugador, nombresPlantilla);
        return bueno !== j.fila.jugador ? texto.split(j.fila.jugador).join(bueno) : texto;
      }, f),
    );
  }, [equipo, resumen, perfil, plantilla, nombresPlantilla]);
  const nombreVisto = (jugador: string) => (nombresPlantilla?.length ? nombreDePlantilla(jugador, nombresPlantilla) : jugador);
  const [escudoRoto, setEscudoRoto] = useState("");

  const escudo = escudoDe(equipo);
  const lideres = useMemo(() => {
    const max = (f: (j: JugadorEquipo) => number) => [...plantilla].sort((a, b) => f(b) - f(a))[0];
    const conMinutos = plantilla.filter((j) => j.fila.minutos >= 270);
    return [
      { t: "Goles", j: max((j) => j.goles), v: (j: JugadorEquipo) => String(j.goles) },
      { t: "Asistencias", j: max((j) => j.asistencias), v: (j: JugadorEquipo) => String(j.asistencias) },
      { t: "Minutos", j: max((j) => j.fila.minutos), v: (j: JugadorEquipo) => `${j.fila.minutos}′` },
      {
        t: `Mejor índice (${MINUTOS_INDICE}′ o más)`,
        j: [...conMinutos].filter((j) => j.indice !== null && j.fila.minutos >= MINUTOS_INDICE).sort((a, b) => (b.indice ?? 0) - (a.indice ?? 0))[0],
        v: (j: JugadorEquipo) => `${j.indice} · ${j.fila.minutos}′`,
      },
    ].filter((x) => x.j);
  }, [plantilla]);

  if (!equipo) return <p className="mt-6 text-sm text-white/50">No hay partidos de Wyscout con estos filtros.</p>;

  const filaMetrica = (x: MetricaEquipo) => (
    <div key={x.metrica.key} title={x.metrica.comoLeer} className={esSegunda(x) ? "opacity-60" : undefined}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate text-white/80">{nombreLlano(x.metrica.nombre)}{x.metrica.mejorAlto === false ? " ↓" : ""}{esSegunda(x) && rotuloSegunda}</span>
        <span className="shrink-0 tabular-nums text-white/45">
          {x.metrica.key === "rojas" && resumen.partidos ? `${Math.round(x.valor * resumen.partidos)} en ${resumen.partidos} partidos` : formatea(x.valor, x.metrica.unidad)} · {ordinal(x.puesto)} de {x.de}
        </span>
      </div>
      <div className="mt-1">
        <Barra valor={x.percentil} color={colorP(x.percentil)} />
      </div>
    </div>
  );

  return (
    <div className="mt-4 space-y-4">
      {/* ---------------- quién es ---------------- */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-4">
          {/* Sin escudo (o si no carga), las iniciales: nunca un círculo vacío (07/11/2026). */}
          {escudo && escudoRoto !== escudo ? (
            // eslint-disable-next-line @next/next/no-img-element -- escudo por el proxy propio
            <img src={escudo} alt="" className="h-14 w-14 object-contain" onError={() => setEscudoRoto(escudo)} />
          ) : (
            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 text-base font-bold text-[#C8A96B]">
              {equipo.replace(/\b(CF|CD|UD|SD|FC|RCD|Real|Club|de|del|la|B)\b\.?/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("") || equipo.charAt(0)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {fijo ? (
              <p className="truncate text-base font-semibold text-white sm:text-lg">{equipo}</p>
            ) : (
            <select
              value={equipo}
              onChange={(e) => {
                setElegido(e.target.value);
                ponEquipoElegido(e.target.value);
              }}
              className="w-full max-w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-base font-semibold text-white sm:w-auto sm:text-lg"
              aria-label="Equipo"
            >
              {porCompeticion.map((c) => (
                <optgroup key={c.competicion} label={nombreCompeticion(c.competicion)} className="bg-[#11161C]">
                  {c.equipos.map((e) => (
                    <option key={e} value={e} className="bg-[#11161C]">
                      {jornadaDe(e)?.etiqueta ? `${jornadaDe(e)?.etiqueta} · ` : ""}
                      {e}
                      {e === delProximo ? " (próximo)" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            )}
            <p className="mt-1 text-xs text-white/45">
              {perfil?.competicion ? nombreCompeticion(perfil.competicion) : ""}
              {resumen.tabla ? ` · ${ordinal(resumen.tabla.puesto)} de ${resumen.tabla.de} por puntos por partido` : ""}
            </p>
            {/* 01/12/2026 (navegación, 2.ª ronda): un rival de liga, a un toque de su ficha, cómo juega, su balón parado y sus goles. */}
            {!fijo && equipo !== NOSOTROS && competicionNuestra && liga.some((f) => f.equipo === equipo && f.competicion === competicionNuestra) && (
              <nav aria-label={`Más de ${equipo}`} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                {[
                  { ruta: "/rivals", texto: "Ficha del rival" },
                  { ruta: "/scout-rival-collective", texto: "Cómo juega" },
                  { ruta: "/scout-rival-abp", texto: "Su balón parado" },
                  { ruta: "/analisis-goles", texto: "Sus goles" },
                ].map((x, i) => (
                  <span key={x.ruta} className="inline-flex items-center gap-2">
                    {i > 0 && <span aria-hidden className="text-white/30">·</span>}
                    <Link href={conRivalEnUrl(x.ruta, { equipo })} className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                      {x.texto}
                    </Link>
                  </span>
                ))}
              </nav>
            )}
            <div className={`mt-2 flex-wrap gap-1.5 ${fijo ? "hidden" : "flex"}`}>
              {delProximo && equipo !== delProximo && (
                <button type="button" onClick={() => {
                  setElegido(delProximo);
                  ponEquipoElegido(delProximo);
                }} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-white/60 hover:text-white">
                  Próximo rival: {delProximo}
                </button>
              )}
              {equipo !== NOSOTROS && todos.includes(NOSOTROS) && (
                <button type="button" onClick={() => {
                  setElegido(NOSOTROS);
                  ponEquipoElegido(NOSOTROS);
                }} className="rounded-full border border-[#C8A96B]/40 px-2.5 py-1 text-[11px] text-[#C8A96B]">
                  Ver el Castilla
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {[
              { t: "PJ", d: "Partidos jugados con informe de Wyscout", v: resumen.partidos },
              { t: "V-E-D", d: "Victorias, empates y derrotas", v: `${resumen.g}-${resumen.e}-${resumen.p}` },
              { t: "Goles favor · contra", d: "A favor y en contra", v: `${resumen.gf} · ${resumen.gc}` },
              ...(resumen.partidos ? [{ t: "Pts/partido", d: "Puntos por partido", v: (resumen.puntos / resumen.partidos).toFixed(2).replace(".", ",") }] : []),
            ].map((k) => (
              <div key={k.t} className="text-center" title={k.d}>
                <p className="text-xl font-semibold tabular-nums">{k.v}</p>
                <p className="text-[11px] uppercase tracking-wider text-white/40">{k.t}</p>
              </div>
            ))}
            <div>
              {/* V/E/D y el más reciente a la derecha, como en Plantillas (16/11/2026, jueces de fútbol). */}
              <p className="mb-1 text-[11px] uppercase tracking-wider text-white/40">Últimos {resumen.forma.length} · el más reciente, a la derecha</p>
              <div className="flex gap-1">
                {[...resumen.forma].reverse().map((f) => (
                  <span
                    key={f.fecha + f.rival}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-[11px] font-bold text-[#0B0F14]"
                    style={{ background: COLOR_RES[f.resultado] }}
                    title={`${f.fecha.split("-").reverse().join("/")} · ${f.casa ? "vs" : "en"} ${nombreEquipo(f.rival)} ${f.marcador}`}
                  >
                    {f.resultado === "G" ? "V" : f.resultado === "P" ? "D" : "E"}
                  </span>
                ))}
              </div>
            </div>
            <div>
              {/* Con la fuente y la base (16/11/2026): el dibujo de Plantillas es de BeSoccer y puede no coincidir. */}
              <p className="mb-1 text-[11px] uppercase tracking-wider text-white/50">Sistemas · Wyscout, {resumen.partidos} partidos</p>
              <div className="flex flex-wrap gap-1">
                {resumen.sistemas.slice(0, 3).map((s, i) => (
                  <span key={s.sistema} className={`rounded-md px-2 py-1 text-xs ${i === 0 ? "bg-white/10 text-white" : "text-white/50"}`}>
                    {s.sistema} <span className="text-white/40">×{s.partidos}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- cómo progresa la competición ---------------- */}
      {(() => {
        const comp = liga.find((fila) => fila.equipo === equipo)?.competicion ?? "";
        const puntos = comp ? mapaDeProgresion(liga, comp, equipo) : [];
        if (puntos.length < 6) return null;
        return (
          <Tarjeta titulo={`Progresar y pisar área · ${puntos.length} equipos · ${(() => { const mn = Math.min(...puntos.map((p) => p.partidos)); const mx = Math.max(...puntos.map((p) => p.partidos)); return mn === mx ? `${mx} partidos cada uno` : `de ${mn} a ${mx} partidos`; })()}, tendencia`}>
            {(() => {
              const suyo = puntos.find((p) => p.id === equipo);
              const nuestro = puntos.find((p) => p.id === NOSOTROS);
              if (!suyo || !nuestro || equipo === NOSOTROS) return null;
              const c = (n: number) => n.toFixed(1).replace(".", ",");
              return (
                <p className="mb-1 text-[15px] font-semibold text-white">
                  {parecidos(suyo.ent, nuestro.ent) ? `${equipo} y el Castilla, parecidos en llegada al área` : suyo.ent > nuestro.ent ? `${equipo} llega más al área que nosotros` : `Llegamos más al área que ${equipo}`}: {c(suyo.ent)} entradas por partido (P{Math.round(suyo.y)}) frente a {c(nuestro.ent)} (P{Math.round(nuestro.y)}).
                  {/* 27/11/2026 (marketing, ronda 9): con el percentil de los dos, para que «parecidos» no choque con lo que se ve en el mapa. */}
                </p>
              );
            })()}
            <p className="mb-2 text-[12px] text-white/55">
              Pases progresivos precisos y entradas al área por partido de esta temporada (Wyscout), en percentil dentro de la competición; más es mejor en los dos. <span style={{ color: "#D8B45A" }}>●</span> {NOSOTROS}
              {equipo !== NOSOTROS && <> · <span style={{ color: "#4F8FE8" }}>●</span> {equipo}</>}
              {puntos.some((p) => p.partidos < Math.max(...puntos.map((q) => q.partidos))) && <> · ○ hueco = con menos partidos</>}.
            </p>
            <MarcoGrafico equipos tipos={[{ clave: "mapa", nombre: "Mapa" }, { clave: "ranking", nombre: "Ranking" }]} tipo={tipoProgresion} onTipo={(t) => setTipoProgresion(t as "mapa" | "ranking")}>
            {tipoProgresion === "ranking" ? (
              <ol className="space-y-1 text-[13px]">
                {[...puntos].sort((a, b) => b.ent - a.ent).map((p, i) => (
                  <li key={p.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${p.propio ? "bg-[#D8B45A]/15 font-semibold" : ""}`}>
                    <span className="w-7 tabular-nums text-white/50">{i + 1}º</span>
                    <span className="flex min-w-0 flex-1">
                      <EtiquetaEquipo nombre={p.nombre} escudo={escudoDe(p.id) ?? escudoDe(p.nombre)} color={p.color ? chipInk(p.color) : undefined} textoClassName={p.color ? "font-semibold" : "text-white/85"} />
                    </span>
                    <span className="shrink-0 tabular-nums text-white/70">{p.ent.toFixed(1).replace(".", ",")} entradas · {p.prog.toFixed(1).replace(".", ",")} progresivos</span>
                  </li>
                ))}
              </ol>
            ) : (
            <MapaDosEjes
              detallePropios={false}
              mandoEquipos={false}
              puntos={puntos.map((p) => ({ ...p, hueco: p.partidos < Math.max(...puntos.map((q) => q.partidos)) }))}
              ejeX="Pases progresivos precisos"
              ejeY="Entradas al área"
              rotulos={{ ambos: "Progresan y llegan", soloX: "Progresan sin llegar", soloY: "Llegan sin construir", nada: "Ni una cosa ni otra", nadaCorto: "Ninguna" }}
            />
            )}
            </MarcoGrafico>
            {(() => {
              const suyo = puntos.find((p) => p.id === equipo);
              const nuestro = puntos.find((p) => p.id === NOSOTROS);
              if (!suyo) return null;
              const c = (n: number) => n.toFixed(1).replace(".", ",");
              const deEl = `${equipo}: ${c(suyo.prog)} pases progresivos precisos por partido (P${Math.round(suyo.x)}, ${nivel(suyo.x)}) y ${c(suyo.ent)} entradas al área (P${Math.round(suyo.y)}, ${nivel(suyo.y)}).`;
              let frente = "";
              if (nuestro && equipo !== NOSOTROS) {
                const masArea = nuestro.ent - suyo.ent;
                const masProg = nuestro.prog - suyo.prog;
                /* 07/11/2026: por debajo de un 10 % de diferencia, «parecidos», no un titular. */
                const ordinalDe = (clave: "x" | "y") => [...puntos].sort((a, b) => b[clave] - a[clave]).findIndex((p) => p.id === NOSOTROS) + 1;
                frente = `Con la misma medida (percentil y puesto de ${puntos.length}): ${c(nuestro.prog)} progresivos, P${Math.round(nuestro.x)} · ${ordinalDe("x")}º, y ${c(nuestro.ent)} entradas, P${Math.round(nuestro.y)} · ${ordinalDe("y")}º. En llegada al área, ${parecidos(suyo.ent, nuestro.ent) ? `diferencia de sólo ${c(Math.abs(masArea))} por partido (menos de un 10 %: parecidos)` : masArea > 0 ? `pisamos más área (+${c(masArea)} por partido)` : `pisa más área que nosotros (+${c(-masArea)} por partido)`}${parecidos(suyo.prog, nuestro.prog) ? `; en progresión, diferencia de sólo ${c(Math.abs(masProg))} (parecidos)` : masProg > 0 ? `; y progresamos más (+${c(masProg)})` : `; y progresa más (+${c(-masProg)})`}.`;
              }
              /* La orden, según su vía de llegada medida (carreras o centros), no una frase fija.
                 Con la base (07/11/2026): las dos vías no suman el total, el resto llega por otras. */
              const via = `De sus ${c(suyo.ent)} entradas al área por partido, ${c(suyo.centros)} llegan con pase (P${Math.round(suyo.pCentros)}) y ${c(suyo.carreras)} conduciendo (P${Math.round(suyo.pCarreras)})${suyo.ent - suyo.centros - suyo.carreras >= 1 ? `; el resto (${c(suyo.ent - suyo.centros - suyo.carreras)}), por otras vías` : ""}.`;
              /*
              | 16/11/2026 (jueces de fútbol): el párrafo de diez líneas, en tres
              | frases con su rótulo —qué hace, qué hacemos, qué entrenamos— y la
              | comparación con el Castilla aparte, más pequeña.
              */
              const porCentro = suyo.pCentros >= suyo.pCarreras;
              const lineas: { rotulo: string; texto: string }[] =
                equipo === NOSOTROS
                  ? [{ rotulo: "Qué hace", texto: deEl }]
                  : suyo.y >= 60
                    ? [
                        { rotulo: "Qué hace", texto: `${deEl} ${via}` },
                        { rotulo: "Qué hacemos", texto: porCentro ? "Defender el área con gente y ganar el primer balón." : "Cerrar por dentro y no dejarle encarar de cara." },
                        {
                          rotulo: "Qué entrenamos",
                          texto: `${porCentro ? "Defensa del área ante centro y pase al hueco, con tres atacantes entrando al área contra cuatro defensas" : "1c1 defensivo orientando hacia fuera y cierre del carril interior ante conducción"}; se cuentan las entradas al área que concede el equipo, con su ${c(suyo.ent)} por partido como techo.`,
                        },
                      ]
                    : [
                        { rotulo: "Qué hace", texto: deEl },
                        { rotulo: "Qué hacemos", texto: `Llega poco (${c(suyo.ent)} entradas por partido): se le puede dejar progresar por fuera y esperar en el área.` },
                      ];
              return (
                <div className="mt-2 space-y-1 rounded-lg border border-[#D8B45A]/30 bg-[#D8B45A]/[0.06] px-3 py-2 text-[13px] leading-relaxed text-white/85">
                  {lineas.filter((l) => entrenar || l.rotulo !== "Qué entrenamos").map((l) => (
                    <p key={l.rotulo}>
                      <b>{l.rotulo}:</b> {l.texto}
                    </p>
                  ))}
                  {frente && <p className="text-[12px] text-white/65"><b>Frente al Castilla:</b> {frente}</p>}
                </div>
              );
            })()}
            <p className="mt-1 text-[11px] text-white/45">Medias por partido de esta temporada ({Math.max(...puntos.map((p) => p.partidos))} partidos como mucho por equipo): es una tendencia, no un veredicto. «Parecidos» = menos de un 10 % de diferencia en la media por partido.</p>
          </Tarjeta>
        );
      })()}

      {/* ---------------- la espalda o el balón aéreo (30/11/2026, idea de X) ---------------- */}
      <ProfundidadAereo id={fijo ? undefined : "x-idea-2127162374033666301-1"} liga={liga} equipo={equipo} />

      {/* ---------------- ¿equipo relacionista? tres filtros de pase (24/12/2026, idea de X) ---------------- */}
      <Relacionista foco={equipo} id={fijo ? undefined : "x-idea-relacionista"} compacto={Boolean(fijo)} />

      {/* ---------------- la síntesis y las fases ---------------- */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Tarjeta titulo="En pocas palabras">
          <ul className="space-y-2 text-sm leading-relaxed text-white/80">
            {frases.map((f) => (
              <li key={f} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#C8A96B]" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta titulo={`Por fases · contra ${perfil?.equipos ?? "—"} equipos`}>
          {perfil ? (
            <div className="space-y-3">
              {/*
                16/11/2026 (jueces de fútbol): «P52 · P52 · P52» no decía nada. La
                media de muchos percentiles tiende a 50; lo que separa una fase de
                otra es cuántas de sus cifras están en los extremos (6 primeros o
                6 últimos de la liga, la regla común de lib/rivals/puesto-liga.ts).
              */}
              {/* Si las fases salen en el mismo percentil, sin la frase del rango ni las P repetidas: sólo sus extremos (16/11/2026, jueces de fútbol). */}
              {perfil.fases.filter((f) => f.percentil !== null).map((f) => {
                const deLaFase = perfil.metricas.filter((x) => x.metrica.fase === f.fase && x.percentil !== null);
                const arriba = deLaFase.filter((x) => lecturaDeMetrica(x) === "fuerte").length;
                const abajo = deLaFase.filter((x) => lecturaDeMetrica(x) === "flojo").length;
                const conP = perfil.fases.filter((x) => x.percentil !== null && x.fase !== "general").map((x) => x.percentil as number);
                const parejas = f.fase !== "general" && conP.length >= 2 && Math.max(...conP) - Math.min(...conP) < 5;
                return (
                <div key={f.fase}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-white/80">{f.label}</span>
                    {!parejas && (
                      <b className="tabular-nums" style={{ color: colorP(f.percentil) }}>
                        {`P${f.percentil}`}
                      </b>
                    )}
                  </div>
                  {deLaFase.length > 0 && (
                    <p className="text-[12px] tabular-nums text-white/60">
                      De sus {deLaFase.length} cifras, {arriba} entre los 6 primeros y {abajo} entre los 6 últimos
                    </p>
                  )}
                  {!parejas && (
                    <div className="mt-1">
                      <Barra valor={f.percentil} color={colorP(f.percentil)} />
                    </div>
                  )}
                </div>
                );
              })}
              <Explicativo><p className="text-[11px] text-white/35">Media de sus percentiles en cada fase (P50 = la media de su competición).</p></Explicativo>
              {/* 19/10/2026: los tres colores no se explicaban en ningún sitio. */}
              <p className="text-[11px] leading-relaxed text-white/45">
                P80 es estar mejor que el 80 % de los equipos de su competición.{" "}
                <span style={{ color: MEJOR }}>Verde</span>, P60 o más;{" "}
                <span style={{ color: ORO }}>oro</span>, entre P40 y P60;{" "}
                <span style={{ color: PEOR }}>naranja</span>, P40 o menos.
              </p>
            </div>
          ) : (
            <p className="text-sm text-white/45">No hay bastantes equipos de su competición para compararle.</p>
          )}
        </Tarjeta>
      </div>

      {/* ---------------- cómo juega ---------------- */}
      {perfil && (
        <div className="grid gap-4 md:grid-cols-3">
          <Tarjeta titulo="Donde destaca">
            <div className="space-y-2.5">{perfil.fuertes.length ? perfil.fuertes.map(filaMetrica) : <p className="text-sm text-white/45">Nada por encima del P60.</p>}</div>
          </Tarjeta>
          <Tarjeta titulo="Donde sufre">
            <div className="space-y-2.5">{perfil.flojos.length ? perfil.flojos.map(filaMetrica) : <p className="text-sm text-white/45">Nada por debajo del P40.</p>}</div>
          </Tarjeta>
          <Tarjeta titulo="Su estilo">
            <div className="space-y-1.5">
              {perfil.estilo.map((x) => (
                <div key={x.metrica.key} className={`flex flex-wrap items-baseline justify-between gap-x-2 text-xs ${esSegunda(x) ? "opacity-60" : ""}`} title={x.metrica.comoLeer}>
                  <span className="min-w-0 truncate text-white/75">{nombreLlano(x.metrica.nombre)}{esSegunda(x) && rotuloSegunda}</span>
                  <span className="shrink-0 tabular-nums">
                    <b className="text-white/90">{formatea(x.valor, x.metrica.unidad)}</b>
                    <span className="text-white/40">
                      {" "}
                      · mediana {formatea(x.mediana, x.metrica.unidad)} · {ordinal(x.metrica.mejorAlto === null ? x.puestoDeMas : x.puesto)} de {x.de}
                    </span>
                  </span>
                </div>
              ))}
              <Explicativo><p className="pt-1 text-[11px] text-white/35">Cómo juega. El puesto es el mismo que en «Donde destaca» y en Plantillas: en las cifras con sentido, 1º = el mejor (en PPDA, el que más aprieta); en las de estilo puro (centros, juego largo…), 1º = el que más.</p></Explicativo>
            </div>
          </Tarjeta>
        </div>
      )}

      {/* ---------------- quién lo hace ---------------- */}
      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Tarjeta titulo="Once tipo por minutos">
          {/* El césped se queda oscuro en los dos temas: la tinta va en `style`, que la tabla de equivalencias del modo día no toca. */}
          <div className="relative mx-auto aspect-[3/4] w-full max-w-[340px] overflow-hidden rounded-xl" style={{ background: "#12301f" }}>
            <div className="absolute inset-2 rounded-lg border" style={{ borderColor: LINEA }} />
            <div className="absolute left-2 right-2 top-1/2 border-t" style={{ borderColor: LINEA }} />
            <div className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border" style={{ borderColor: LINEA }} />
            {Object.entries(SITIO).map(([h, p]) => {
              const j = once[h];
              return (
                <div key={h} className="absolute flex w-[88px] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-bold"
                    style={{ background: j ? colorP(j.indice) : "rgba(255,255,255,.25)", color: "#0B0F14" }}
                    title={j ? `${j.fila.jugador} · ${j.fila.posicion} · ${j.fila.minutos}′ · índice ${j.indice ?? "—"}` : "Sin jugador"}
                  >
                    {j?.indice ?? "–"}
                  </span>
                  <span
                    className="mt-1 max-w-full truncate rounded px-1.5 py-px text-[11px] font-semibold leading-tight"
                    style={{ color: "#fff", background: "rgba(0,0,0,.55)", textShadow: "0 1px 2px rgba(0,0,0,.6)" }}
                    title={j?.fila.jugador}
                  >
                    {j ? apellido(j.fila.jugador) : "—"}
                  </span>
                </div>
              );
            })}
          </div>
          <Explicativo><p className="mt-2 text-[11px] text-white/35">
            Los de más minutos en 4-2-3-1. El número es su índice contra los de su puesto en la categoría.
          </p></Explicativo>
        </Tarjeta>

        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {lideres.map((l) => (
              <div key={l.t} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[11px] uppercase tracking-wider text-white/40">{l.t}</p>
                <p className="mt-1 truncate text-sm font-medium text-white/90">{nombreVisto(l.j.fila.jugador)}</p>
                <p className="text-lg font-semibold tabular-nums text-[#C8A96B]">{l.v(l.j)}</p>
              </div>
            ))}
          </div>
          {lideres.some((l) => l.t.startsWith("Mejor índice")) && <p className="-mt-2 text-[11px] text-white/45">{QUE_ES_INDICE}</p>}

          <Tarjeta titulo={`La plantilla · ${plantilla.length} con minutos`}>
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[720px] text-xs">
                {/* 19/10/2026: `bg-[#10151b]` no está en la tabla del modo día y la
                    cabecera fija salía oscura con la tinta ya oscurecida encima. */}
                <thead className="sticky top-0 bg-[#11161C]">
                  <tr className="text-left text-[11px] uppercase tracking-wider text-white/40">
                    <th className="py-2 pr-2 font-medium">Jugador</th>
                    {/* La edad va en la línea del puesto, sólo cuando existe: sin celdas vacías (07/11/2026). */}
                    <th className="px-1 font-medium" title="Puesto y edad">Pos. · edad</th>
                    <th className="px-1 text-right font-medium" title="Minutos jugados">Min.</th>
                    <th className="px-1 text-right font-medium" title="Goles">G</th>
                    <th className="px-1 text-right font-medium" title="Asistencias">A</th>
                    <th className="w-28 px-2 font-medium" title={QUE_ES_INDICE}>
                      Índice <span className="normal-case tracking-normal text-white/35">(0-100)</span>
                    </th>
                    <th className="px-1 font-medium">Destaca / flojea (percentil en su puesto)</th>
                  </tr>
                </thead>
                <tbody>
                  {plantilla.filter((j) => j.fila.minutos >= 90).map((j) => (
                    <tr key={j.fila.jugador} className="border-t border-white/[0.05] align-top">
                      <td className="py-1.5 pr-2 font-medium text-white/85">{nombreVisto(j.fila.jugador)}</td>
                      <td className="px-1 text-white/55" title={j.fila.posicion}>
                        {PUESTOS.find((p) => p.key === j.puesto)?.corto} <span className="text-white/30">{j.fila.posicion.split(",")[0]}</span>
                        {j.fila.edad > 0 && <span className="text-white/45"> · {j.fila.edad} años</span>}
                      </td>
                      <td className="px-1 text-right tabular-nums text-white/60">{j.fila.minutos}′</td>
                      <td className="px-1 text-right tabular-nums text-white/75">{j.goles || ""}</td>
                      <td className="px-1 text-right tabular-nums text-white/75">{j.asistencias || ""}</td>
                      <td className="px-2 pt-2">
                        <div className="flex items-center gap-1.5">
                          <span className="w-6 text-right font-semibold tabular-nums" style={{ color: colorP(j.indice) }}>
                            {j.indice ?? "—"}
                          </span>
                          <Barra valor={j.indice} color={colorP(j.indice)} />
                        </div>
                      </td>
                      <td className="px-1 py-1">
                        <div className="flex flex-wrap gap-1">
                          {j.fila.minutos < 300 && <span className="rounded px-1.5 py-0.5 text-[11px] text-white/50 ring-1 ring-white/15">muestra corta ({j.fila.minutos}′)</span>}
                          {j.destaca.slice(0, 3).map((p) => (
                            <span key={p.metrica.columna} className="rounded px-1.5 py-0.5 text-[11px]" style={{ background: `${MEJOR}22`, color: MEJOR, opacity: j.fila.minutos < 300 ? 0.55 : 1 }}>
                              {chip(p.metrica.nombre)} P{p.percentil}
                            </span>
                          ))}
                          {j.flojea.slice(0, 2).map((p) => (
                            <span key={p.metrica.columna} className="rounded px-1.5 py-0.5 text-[11px]" style={{ background: `${PEOR}22`, color: PEOR, opacity: j.fila.minutos < 300 ? 0.55 : 1 }}>
                              {chip(p.metrica.nombre)} P{p.percentil}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
        </div>
      </div>

      {/* ---------------- todo el detalle ---------------- */}
      {perfil && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03]">
          <button type="button" onClick={() => setTodas((t) => !t)} className="flex w-full items-center justify-between px-4 py-3 text-sm text-white/75">
            <span>Todas sus métricas de equipo ({perfil.metricas.length}), por grupos</span>
            {todas ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {todas && (
            <div className="grid gap-x-6 gap-y-5 border-t border-white/[0.06] p-4 md:grid-cols-2 xl:grid-cols-3">
              {GRUPOS.map((g) => {
                const del = perfil.metricas.filter((x) => x.metrica.grupo === g);
                if (!del.length) return null;
                return (
                  <div key={g}>
                    <p className="mb-2 text-[11px] uppercase tracking-wider text-white/40">{g}</p>
                    <div className="space-y-2">{del.map(filaMetrica)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Explicativo><p className="text-[11px] leading-relaxed text-white/35">
        Equipo: media por partido de sus informes de Wyscout con los filtros de arriba, en percentil contra los equipos de su
        competición (P100 = el mejor; en las de estilo, el puesto va de más a menos). Jugadores: descarga de jugadores de Wyscout
        de esta temporada, cada uno contra los de su puesto en toda la categoría con al menos 90′; los porcentajes de muy pocas
        acciones no cuentan.
      </p></Explicativo>
    </div>
  );
}
