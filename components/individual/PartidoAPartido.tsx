"use client";

/*
| PARTIDO A PARTIDO: ÉL CONTRA ÉL Y CONTRA OTROS (05/12/2026)
|
| El analista: «en área de mejora del jugador, tanto en él como en la
| comparativa contra otros jugadores que tenemos, quiero poder compararle a él
| mismo contra él en otro partido y a nuestro jugador contra otros jugadores en
| partidos concretos».
|
| Dos modos, con las mismas métricas de su puesto que el bloque de Opta
| (lib/opta-ficha.ts) y la misma vara:
| - «Él contra él»: un partido suyo (A) frente a otro partido suyo o frente a
|   su temporada (B). Las dos capas en la misma radiografía y, debajo, qué
|   subió y qué bajó.
| - «Contra otro jugador»: él (un partido o la temporada) frente a otro
|   jugador en un partido concreto o en su temporada. Compañeros del Castilla
|   y cualquiera de Primera RFEF con su partido a partido; los de élite
|   (LaLiga, Premier, Serie A, Ligue 1, Champions) sólo con su temporada,
|   porque Opta no nos baja su partido a partido.
|
| De dónde sale el partido:
| - Los del Castilla: `opta:castilla-partidos` (≈ 33 cifras por partido).
| - Los demás de Primera RFEF: `opta:jugadores-partidos`, que es ligero
|   (minutos, titular y 8 cifras: goles, remates, a puerta, xG, asistencias,
|   xA, ocasiones y toques en el área). Con uno de esos partidos la
|   comparación se queda en esas métricas, y se dice.
| - La jornada no viene en Opta: «J k» es el k-ésimo partido de su equipo por
|   fecha (`opta:partidos`, la misma regla de lib/opta-evolucion.ts).
| - Wyscout NO entra: nos llega como temporada acumulada (y una foto por
|   semana), no partido a partido.
|
| Cómo se calcula: todo por 90′ (sus acciones del partido ÷ sus minutos × 90)
| salvo los porcentajes, y el percentil de cada lado contra la misma
| población del bloque de Opta: los de su puesto en Primera RFEF con 270′ o más,
| con su cifra de TEMPORADA. Un partido corto cae en los extremos (un gol en
| 30′ son 3 por 90′): por debajo de 45′ se marca «muestra corta» y se pinta
| igual. En una temporada, por debajo de 270′.
|
| El estado va en la dirección (?ppj, ppm, ppa, ppb, ppo, ppob) para poder
| compartir el enlace; la ficha conserva esos parámetros al abrir
| (app/individual/page.tsx).
*/

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarRange, Search, X } from "lucide-react";

import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { ComoComparamos, Pastillas } from "@/components/individual/CompararCon";
import { traeDocOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, num, percentil, type TablaOpta } from "@/lib/opta";
import { fechaCorta, partidosDe } from "@/lib/opta-analisis";
import { partidosJugador } from "@/lib/opta-jugador";
import { GRUPOS_FICHA, NOMBRE_PUESTO, casaOpta, metricasDelPuesto, puestoOpta, textoFicha, valorFicha, type FilaOpta, type MetricaFicha } from "@/lib/opta-ficha";
import { normalizePlayerName } from "@/lib/playerImages";
import { urlPostDelPartido } from "@/lib/post-partido";

/** La vara: los de su puesto en Primera RFEF con estos minutos (la misma del bloque de Opta). */
const MIN_VARA = 270;
/** Por debajo, un partido es «muestra corta». */
const CORTA_PARTIDO = 45;
/** Por debajo, una temporada es «muestra corta». */
const CORTA_TEMPORADA = 270;
/** Un porcentaje con menos intentos que esto (en un partido; en una temporada, 15) no entra en «qué subió». */
const POCOS_PARTIDO = 5;
const POCOS_TEMPORADA = 15;
/** Diferencia de percentil para contarla como subida o bajada. */
const SALTO = 15;

const ROSA = "#EC4899";
const CIAN = "#22D3EE";
/* Texto (05/12/2026, revisión): con su versión oscura en modo día (globals.css, --pap-rosa / --pap-cian); el cian y el rosa sobre blanco no se leían. */
const TXT_ROSA = "var(--pap-rosa)";
const TXT_CIAN = "var(--pap-cian)";
const VERDE = "#1B9E77";
const ROJO = "#E5484D";

/* Con balón a la derecha, sin balón a la izquierda (como en OptaPuesto). */
const CON_BALON = new Set(["Gol", "Creación", "Circulación", "Centros y regate", "Portería"]);

const LIGAS_ELITE = [
  { clave: "laliga", nombre: "LaLiga" },
  { clave: "premier", nombre: "Premier" },
  { clave: "serie-a", nombre: "Serie A" },
  { clave: "ligue-1", nombre: "Ligue 1" },
  { clave: "champions", nombre: "Champions" },
] as const;
const docElite = (liga: string) => `opta:elite-jugadores:${liga}`;

type Modo = "el" | "otros";
type Alcance = "castilla" | "rfef" | (typeof LIGAS_ELITE)[number]["clave"];

/** Lo que va en la dirección. `a`/`b`/`ob`: «t» (temporada) o el id del partido. `o`: «c:<playerId>» (Primera RFEF) o «e:<liga>:<playerId>». */
type Estado = { modo: Modo; a: string | null; b: string | null; o: string | null; ob: string | null; alcance: Alcance };

type Partido = { partido: string; fecha: string; rival: string; jornada: number | null; min: number; titular: boolean | null; fila: FilaOpta; ligera: boolean };

/** Un lado de la comparación: una fila de Opta (un partido o la temporada) con su etiqueta. */
type Lado = { quien: string; que: string; min: number; corta: boolean; fila: FilaOpta; ligera: boolean; partido: boolean };

type Linea = { m: MetricaFicha; va: number; vb: number; pa: number; pb: number; dif: number; baseA: string; baseB: string; pocos: boolean };

const coma = (n: number, d = 0) => n.toFixed(d).replace(".", ",");

function leeUrl(nombre: string): Partial<Estado> | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const j = q.get("ppj");
  if (!j || normalizePlayerName(j) !== normalizePlayerName(nombre)) return null;
  const o = q.get("ppo");
  const ligaO = o?.startsWith("e:") ? o.split(":")[1] : null;
  return {
    modo: q.get("ppm") === "otros" ? "otros" : "el",
    a: q.get("ppa"),
    b: q.get("ppb"),
    o,
    ob: q.get("ppob"),
    alcance: (LIGAS_ELITE.find((l) => l.clave === ligaO)?.clave ?? (o?.startsWith("c:") ? "rfef" : "castilla")) as Alcance,
  };
}

function escribeUrl(nombre: string, e: Estado) {
  if (typeof window === "undefined") return;
  const q = new URLSearchParams({ nombre, pestana: "mejora", ppj: nombre, ppm: e.modo });
  if (e.a) q.set("ppa", e.a);
  if (e.modo === "el" && e.b) q.set("ppb", e.b);
  if (e.modo === "otros" && e.o) q.set("ppo", e.o);
  if (e.modo === "otros" && e.o && e.ob) q.set("ppob", e.ob);
  window.history.replaceState(null, "", `/individual?${q.toString()}`);
}

/** Intentos detrás de un porcentaje (null si no se sabe). */
const intentosDe = (m: MetricaFicha, f: FilaOpta) => (m.base ? num(f[m.base]) : m.intentos ? m.intentos(f) : null);

/** El valor de una métrica en un lado; un porcentaje sin intentos (o un 0 % que no se sabe de cuántos) no tiene dato. */
function valorDe(m: MetricaFicha, f: FilaOpta): number | null {
  const v = valorFicha(m, f);
  if (v == null || !Number.isFinite(v)) return null;
  if (m.modo === "pct") {
    const n = intentosDe(m, f);
    if (n != null && n <= 0) return null;
    if (n == null && v === 0) return null;
  }
  return v;
}

/** «2 en 78′» (lo hecho de verdad) o «≈ 31 de 36» (un porcentaje). */
function baseDe(m: MetricaFicha, lado: Lado, v: number) {
  if (m.modo === "pct") {
    const n = intentosDe(m, lado.fila);
    return n != null ? `${textoFicha(m, v)} (≈ ${Math.round(v * n)} de ${Math.round(n)})` : textoFicha(m, v);
  }
  if (m.modo === "p90") {
    const total = (v * lado.min) / 90;
    return `${textoFicha(m, v)} por 90′ (${lado.partido ? "" : "≈ "}${coma(total, Math.abs(total - Math.round(total)) < 0.01 || Math.abs(total) >= 10 ? 0 : 2)} en ${lado.min}′)`;
  }
  return textoFicha(m, v);
}

const etiquetaPartido = (p: Partido) =>
  `${p.jornada ? `J${p.jornada} · ` : ""}${fechaCorta(p.fecha)} · ${p.rival || "rival"} · ${p.min}′${p.titular == null ? "" : p.titular ? " · titular" : " · suplente"}${p.min < CORTA_PARTIDO ? " · muestra corta" : ""}`;

const ladoTemporada = (f: FilaOpta, quien: string): Lado => {
  const min = num(f.Min) ?? 0;
  return { quien, que: "Temporada", min, corta: min < CORTA_TEMPORADA, fila: f, ligera: false, partido: false };
};
const ladoPartido = (p: Partido, quien: string): Lado => ({
  quien,
  que: `${p.jornada ? `J${p.jornada} · ` : ""}${p.rival || fechaCorta(p.fecha)}`,
  min: p.min,
  corta: p.min < CORTA_PARTIDO,
  fila: p.fila,
  ligera: p.ligera,
  partido: true,
});

/** El selector de partido de un lado: temporada o uno de sus partidos (el más reciente arriba). */
function SelectorPartido({ rotulo, valor, onCambio, partidos, temporada, color, soloTemporada }: { rotulo: string; valor: string; onCambio: (v: string) => void; partidos: Partido[]; temporada: FilaOpta | null; color: string; soloTemporada?: string }) {
  const minT = temporada ? num(temporada.Min) ?? 0 : 0;
  return (
    <label className="block min-w-0 text-[12px]">
      <span className="mb-1 flex items-center gap-1.5 font-semibold text-white/75">
        <span aria-hidden style={{ color }}>●</span> {rotulo}
      </span>
      <select
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        className="w-full min-w-0 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-[12.5px] text-white"
      >
        {temporada && <option value="t">Temporada · {minT}′ · media por 90′{minT < CORTA_TEMPORADA ? " · muestra corta" : ""}</option>}
        {[...partidos].reverse().map((p) => (
          <option key={p.partido} value={p.partido}>
            {etiquetaPartido(p)}
          </option>
        ))}
      </select>
      {soloTemporada && <span className="mt-1 block text-[11px] text-white/50">{soloTemporada}</span>}
    </label>
  );
}

export function PartidoAPartido({ nombre, apodo }: { nombre: string; apodo?: string }) {
  const [estado, setEstado] = useState<Estado>(() => ({ modo: "el", a: null, b: null, o: null, ob: null, alcance: "castilla", ...(leeUrl(nombre) ?? {}) }));
  const [busca, setBusca] = useState("");
  const [extra, setExtra] = useState<Record<string, TablaOpta | "falta">>({});

  const cambia = (parcial: Partial<Estado>) => {
    const nuevo = { ...estado, ...parcial };
    setEstado(nuevo);
    escribeUrl(nombre, nuevo);
  };

  const {
    docs: [tJug, tCas, tPar],
    cargando,
  } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.jugadores, DOCS_OPTA.castillaPartidos, DOCS_OPTA.partidos);

  const filasJug = useMemo(() => aObjetos(tJug) as FilaOpta[], [tJug]);
  const filasCas = useMemo(() => aObjetos(tCas) as FilaOpta[], [tCas]);
  const filasPar = useMemo(() => aObjetos(tPar) as FilaOpta[], [tPar]);
  const tJP = extra[DOCS_OPTA.jugadoresPartidos];
  const filasJP = useMemo(() => (tJP && tJP !== "falta" ? (aObjetos(tJP) as FilaOpta[]) : null), [tJP]);

  /* La jornada de cada partido de cada equipo: su k-ésimo partido por fecha, con el rival. */
  const jornadas = useMemo(() => {
    const porEquipo = new Map<string, Map<string, { jornada: number; rival: string; fecha: string }>>();
    for (const t of new Set(filasPar.map((f) => String(f.teamId ?? "")))) {
      const m = new Map<string, { jornada: number; rival: string; fecha: string }>();
      partidosDe(filasPar, t).forEach((p, i) => m.set(String(p.fila.partido ?? ""), { jornada: i + 1, rival: p.rival, fecha: p.fecha }));
      porEquipo.set(t, m);
    }
    return porEquipo;
  }, [filasPar]);

  const yo = useMemo(() => casaOpta(nombre, apodo, filasJug.filter((f) => f.teamId === CASTILLA_OPTA)), [nombre, apodo, filasJug]);
  const puesto = yo ? puestoOpta(yo.puesto) : null;

  /* La vara y las métricas de su puesto. */
  const vara = useMemo(() => (puesto ? filasJug.filter((f) => (num(f.Min) ?? 0) >= MIN_VARA && puestoOpta(f.puesto) === puesto) : []), [filasJug, puesto]);
  const metricas = useMemo(() => (puesto ? metricasDelPuesto(puesto) : []), [puesto]);
  const muestras = useMemo(() => new Map(metricas.map((m) => [m.a, vara.map((f) => valorFicha(m, f)).filter((v): v is number => v != null && Number.isFinite(v))])), [metricas, vara]);

  /** Los partidos de un jugador: del Castilla, completos; de otro equipo, los ligeros de toda la categoría. */
  const partidosDeJugador = useCallback(
    (f: FilaOpta | null): Partido[] => {
      if (!f) return [];
      const id = String(f.playerId ?? "");
      if (f.teamId === CASTILLA_OPTA) {
        const js = jornadas.get(CASTILLA_OPTA);
        return partidosJugador(filasCas, id, filasJP).map((p) => ({ ...p, jornada: js?.get(p.partido)?.jornada ?? null, ligera: false }));
      }
      if (!filasJP) return [];
      return filasJP
        .filter((x) => String(x.playerId ?? "") === id && (num(x.Min) ?? 0) > 0)
        .map((x) => {
          const partido = String(x.partido ?? "");
          const info = jornadas.get(String(x.teamId ?? ""))?.get(partido);
          const gs = num(x.GS);
          return { partido, fecha: info?.fecha ?? "", rival: info?.rival ?? "", jornada: info?.jornada ?? null, min: num(x.Min) ?? 0, titular: gs == null ? null : gs === 1, fila: x, ligera: true };
        })
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
    },
    [jornadas, filasCas, filasJP],
  );

  /* ---- El otro jugador ---- */
  const otroRef = estado.modo === "otros" ? estado.o : null;
  const ligaOtro = otroRef?.startsWith("e:") ? otroRef.split(":")[1] : null;
  const idOtro = otroRef ? (otroRef.startsWith("e:") ? otroRef.split(":").slice(2).join(":") : otroRef.slice(2)) : null;
  const filaOtroRfef = useMemo(() => (otroRef?.startsWith("c:") ? (filasJug.find((f) => String(f.playerId ?? "") === idOtro) ?? null) : null), [otroRef, idOtro, filasJug]);

  /* Lo que hay que bajar aparte, sólo cuando se pide: el partido a partido de toda la categoría (1,8 MB) y la élite de una liga. */
  const alcanceElite = LIGAS_ELITE.some((l) => l.clave === estado.alcance) ? estado.alcance : null;
  const necesarios = [
    ...(estado.modo === "otros" && alcanceElite ? [docElite(alcanceElite)] : []),
    ...(ligaOtro ? [docElite(ligaOtro)] : []),
    ...(filaOtroRfef && filaOtroRfef.teamId !== CASTILLA_OPTA ? [DOCS_OPTA.jugadoresPartidos] : []),
  ];
  const firmaNecesarios = [...new Set(necesarios)].join("\n");
  useEffect(() => {
    if (!firmaNecesarios) return;
    for (const k of firmaNecesarios.split("\n")) {
      void traeDocOpta<TablaOpta>(k).then((d) => setExtra((e) => (k in e ? e : { ...e, [k]: d?.filas?.length ? d : "falta" })));
    }
  }, [firmaNecesarios]);

  const tablaElite = (liga: string): FilaOpta[] | "falta" | undefined => {
    const t = extra[docElite(liga)];
    return t === undefined ? undefined : t === "falta" ? "falta" : (aObjetos(t) as FilaOpta[]);
  };
  const filasEliteOtro = ligaOtro ? tablaElite(ligaOtro) : null;
  const filaOtro = otroRef?.startsWith("c:") ? filaOtroRfef : Array.isArray(filasEliteOtro) ? (filasEliteOtro.find((f) => String(f.playerId ?? "") === idOtro) ?? null) : null;
  const otroCargando = Boolean(otroRef && !filaOtro && (cargando || (ligaOtro && filasEliteOtro === undefined)));
  const partidosOtro = useMemo(() => (filaOtro && !ligaOtro ? partidosDeJugador(filaOtro) : []), [filaOtro, ligaOtro, partidosDeJugador]);
  const otroPartidosCargando = Boolean(filaOtro && !ligaOtro && filaOtro.teamId !== CASTILLA_OPTA && !filasJP && tJP !== "falta");

  /* ---- Sus partidos y la selección ---- */
  const misPartidos = useMemo(() => partidosDeJugador(yo), [yo, partidosDeJugador]);
  const existe = (v: string | null, lista: Partido[], conTemporada = true) => v != null && ((conTemporada && v === "t") || lista.some((p) => p.partido === v));
  /* Por defecto, su último partido con 30′ o más (05/12/2026: con 9′ la radiografía salía de p0 y p100). */
  const ultimo = [...misPartidos].reverse().find((p) => p.min >= 30)?.partido ?? misPartidos.at(-1)?.partido ?? "t";
  const selA = existe(estado.a, misPartidos) ? estado.a! : ultimo;
  const selB = existe(estado.b, misPartidos) ? estado.b! : selA === "t" ? (misPartidos.at(-2)?.partido ?? misPartidos.at(-1)?.partido ?? "t") : "t";
  const selOB = ligaOtro ? "t" : existe(estado.ob, partidosOtro) ? estado.ob! : "t";

  const nombreCorto = apodo || nombre;
  const otroNombre = filaOtro ? String(filaOtro.jugador ?? "") : "";
  const ladoDe = (sel: string, lista: Partido[], temporada: FilaOpta, quien: string): Lado => {
    const p = sel === "t" ? null : lista.find((x) => x.partido === sel);
    return p ? ladoPartido(p, quien) : ladoTemporada(temporada, quien);
  };
  const ladoA = yo ? ladoDe(selA, misPartidos, yo, nombreCorto) : null;
  const ladoB = !yo ? null : estado.modo === "el" ? ladoDe(selB, misPartidos, yo, nombreCorto) : filaOtro ? ladoDe(selOB, partidosOtro, filaOtro, otroNombre) : null;
  const mismo = estado.modo === "el" && selA === selB;

  /* ---- La cuenta ---- */
  const lineas: Linea[] = [];
  if (ladoA && ladoB && !mismo) {
    for (const m of metricas) {
      const va = valorDe(m, ladoA.fila);
      const vb = valorDe(m, ladoB.fila);
      if (va == null || vb == null) continue;
      const mu = muestras.get(m.a) ?? [];
      if (mu.length < 10) continue;
      const pa = percentil(va, mu, !m.mejorAlto);
      const pb = percentil(vb, mu, !m.mejorAlto);
      if (pa == null || pb == null) continue;
      let pocos = false;
      if (m.modo === "pct") {
        for (const l of [ladoA, ladoB]) {
          const n = intentosDe(m, l.fila);
          if (n == null || n < (l.partido ? POCOS_PARTIDO : POCOS_TEMPORADA)) pocos = true;
        }
      }
      lineas.push({ m, va, vb, pa, pb, dif: pb - pa, baseA: baseDe(m, ladoA, va), baseB: baseDe(m, ladoB, vb), pocos });
    }
  }
  const firmes = lineas.filter((l) => !l.pocos);
  const subio = [...firmes].sort((x, y) => y.dif - x.dif).filter((l) => l.dif >= SALTO).slice(0, 4);
  const bajo = [...firmes].sort((x, y) => x.dif - y.dif).filter((l) => l.dif <= -SALTO).slice(0, 4);
  const mediaDe = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
  const indiceA = mediaDe(firmes.map((l) => l.pa));
  const indiceB = mediaDe(firmes.map((l) => l.pb));
  const ligera = Boolean(ladoA?.ligera || ladoB?.ligera);

  /* La radiografía: dos por grupo (todas si el partido es ligero), primero las que tienen algo en alguno de los dos lados. */
  const cunas: CunaPercentil[] = [];
  const perB: (number | null)[] = [];
  for (const g of GRUPOS_FICHA) {
    if (g === "Portería" && puesto !== "POR") continue;
    const delGrupo = lineas
      .filter((l) => l.m.grupo === g)
      .sort((x, y) => Number(y.va !== 0 || y.vb !== 0) - Number(x.va !== 0 || x.vb !== 0))
      .slice(0, ligera ? 8 : 2);
    for (const l of delGrupo) {
      cunas.push({ nombre: `${l.m.nombre}${l.m.mejorAlto ? "" : " ↓"}`, valor: textoFicha(l.m, l.va), percentil: l.pa, lado: CON_BALON.has(g) ? "con" : "sin", clave: l.m.a, ayuda: `${ladoB?.quien} · ${ladoB?.que}: ${textoFicha(l.m, l.vb)} (p${l.pb})` });
      perB.push(l.pb);
    }
  }

  /* ---- Quién se puede elegir como «otro» ---- */
  const sinTildes = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filasAlcance: FilaOpta[] | "cargando" | "falta" = (() => {
    if (estado.alcance === "castilla") return filasJug.filter((f) => f.teamId === CASTILLA_OPTA && (num(f.Min) ?? 0) > 0);
    if (estado.alcance === "rfef") return filasJug.filter((f) => (num(f.Min) ?? 0) > 0);
    const t = tablaElite(estado.alcance);
    return t === undefined ? "cargando" : t;
  })();
  const candidatos = (() => {
    if (!Array.isArray(filasAlcance) || !yo) return [];
    const q = sinTildes(busca.trim());
    const lista = filasAlcance.filter((f) => f !== yo && String(f.playerId ?? "") !== String(yo.playerId ?? "") && (!q || sinTildes(`${f.jugador ?? ""} ${f.equipo ?? ""}`).includes(q)));
    /* Primero los de su puesto, luego por minutos. */
    lista.sort((x, y) => Number(puestoOpta(y.puesto) === puesto) - Number(puestoOpta(x.puesto) === puesto) || (num(y.Min) ?? 0) - (num(x.Min) ?? 0));
    if (estado.alcance === "castilla") return lista.slice(0, q ? 12 : 30);
    return q.length >= 2 ? lista.slice(0, 12) : [];
  })();
  const refDe = (f: FilaOpta) => (estado.alcance === "castilla" || estado.alcance === "rfef" ? `c:${String(f.playerId ?? "")}` : `e:${estado.alcance}:${String(f.playerId ?? "")}`);

  /* ---- Pintar ---- */
  if (cargando && !yo) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" role="status">
        <h4 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em]" style={{ color: TXT_ROSA }}>
          <CalendarRange size={15} /> Partido a partido
        </h4>
        <p className="mt-2 text-[12px] text-white/60">Leyendo sus partidos en Opta…</p>
      </section>
    );
  }
  if (!yo || !puesto) return null;

  const pz = NOMBRE_PUESTO[puesto];
  const quienes = `${pz.varios} de Primera RFEF`;
  const nombreLiga = (liga: string | null) => LIGAS_ELITE.find((l) => l.clave === liga)?.nombre ?? "";

  const selectores =
    estado.modo === "el" ? (
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <SelectorPartido rotulo="Partido A" valor={selA} onCambio={(v) => cambia({ a: v })} partidos={misPartidos} temporada={yo} color={TXT_ROSA} />
        <SelectorPartido rotulo="Frente a (B)" valor={selB} onCambio={(v) => cambia({ b: v })} partidos={misPartidos} temporada={yo} color={TXT_CIAN} />
      </div>
    ) : (
      <div className="space-y-3">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <SelectorPartido rotulo={nombreCorto} valor={selA} onCambio={(v) => cambia({ a: v })} partidos={misPartidos} temporada={yo} color={TXT_ROSA} />
          {filaOtro ? (
            <div className="min-w-0">
              <SelectorPartido
                rotulo={`${otroNombre} · ${String(filaOtro.equipo ?? "")}${ligaOtro ? ` · ${nombreLiga(ligaOtro)}` : ""}`}
                valor={selOB}
                onCambio={(v) => cambia({ ob: v })}
                partidos={partidosOtro}
                temporada={filaOtro}
                color={TXT_CIAN}
                soloTemporada={
                  ligaOtro
                    ? "Sólo su temporada: Opta no nos baja el partido a partido de la élite."
                    : otroPartidosCargando
                      ? "Leyendo sus partidos…"
                      : filaOtro.teamId !== CASTILLA_OPTA && tJP === "falta"
                        ? "Su partido a partido aún no está en Opta: sólo la temporada."
                        : undefined
                }
              />
              <button type="button" onClick={() => cambia({ o: null, ob: null })} className="mt-1 inline-flex items-center gap-1 text-[12px] text-white/55 hover:text-white">
                <X size={12} aria-hidden /> Cambiar de jugador
              </button>
            </div>
          ) : (
            <div className="min-w-0 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[12px] text-white/60">
              {otroCargando ? "Leyendo al jugador elegido…" : "Elige abajo con quién compararle."}
            </div>
          )}
        </div>

        {!filaOtro && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-3">
            <Pastillas
              rotulo="Buscar en"
              acento={CIAN}
              valor={estado.alcance}
              onCambio={(k) => {
                setBusca("");
                cambia({ alcance: k });
              }}
              opciones={[
                { clave: "castilla" as Alcance, nombre: "Castilla", titulo: "Sus compañeros, con su partido a partido completo" },
                { clave: "rfef" as Alcance, nombre: "Primera RFEF", titulo: "Cualquiera de los dos grupos; de fuera del Castilla, Opta baja 8 cifras por partido" },
                ...LIGAS_ELITE.map((l) => ({ clave: l.clave as Alcance, nombre: `${l.nombre} · temporada`, titulo: `Los de ${l.nombre}: sólo su temporada (Opta no nos baja su partido a partido)` })),
              ]}
            />
            <div className="relative min-w-0">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" aria-hidden />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder={estado.alcance === "castilla" ? "Filtrar compañeros por nombre" : "Nombre o equipo (2 letras o más)"}
                aria-label="Buscar el jugador con quien compararle"
                className="w-full min-w-0 rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-7 pr-2 text-[12.5px] text-white placeholder:text-white/35"
              />
            </div>
            {filasAlcance === "cargando" && <p className="text-[12px] text-white/55" role="status">Leyendo los jugadores de esa liga…</p>}
            {filasAlcance === "falta" && <p className="text-[12px] text-white/55">Aún no están bajados los jugadores de esa liga en Opta.</p>}
            {candidatos.length > 0 && (
              <ul className="max-h-72 overflow-auto rounded-lg border border-white/10">
                {candidatos.map((f) => (
                  <li key={String(f.playerId ?? f.jugador)}>
                    <button
                      type="button"
                      onClick={() => {
                        setBusca("");
                        cambia({ o: refDe(f), ob: null });
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-white/[0.06]"
                    >
                      <span className="block break-words text-[13px] font-semibold leading-snug text-white">{String(f.jugador ?? "")}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-white/50">
                        {String(f.equipo ?? "")}
                        {f.puesto ? ` · ${String(f.puesto)}${puestoOpta(f.puesto) === puesto ? "" : " (otro puesto)"}` : ""} · {num(f.Min) ?? 0}′
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {Array.isArray(filasAlcance) && estado.alcance !== "castilla" && busca.trim().length >= 2 && candidatos.length === 0 && (
              <p className="text-[12px] text-white/55">Nadie con ese nombre.</p>
            )}
          </div>
        )}
      </div>
    );

  const leyenda = ladoA && ladoB && (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
      {[
        { l: ladoA, color: ROSA, indice: indiceA },
        { l: ladoB, color: CIAN, indice: indiceB },
      ].map(({ l, color, indice }, k) => (
        <span key={k} className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
          <b style={{ color }}>●</b>
          <span className="font-semibold text-white/90">{estado.modo === "otros" ? l.quien : k === 0 ? "A" : "B"}</span>
          <span className="text-white/60">
            · {l.que} · {l.min}′
          </span>
          {l.corta && (
            <span className="rounded-full border px-1.5 py-px text-[10.5px] font-bold uppercase tracking-wide" style={{ borderColor: `${ROJO}88`, color: ROJO }} title={l.partido ? `Menos de ${CORTA_PARTIDO}′: un partido corto cae en los extremos` : `Menos de ${CORTA_TEMPORADA}′ en la temporada`}>
              muestra corta
            </span>
          )}
          {indice != null && <span className="text-white/60">· percentil medio {indice}</span>}
        </span>
      ))}
    </div>
  );

  /* Una fila de «qué subió / qué bajó». Con otro jugador no hay bueno ni malo: el color es el de cada uno. */
  const itemDif = (l: Linea, sube: boolean) => (
    <li key={l.m.a} className="text-[13px]" title={`${l.m.nombre}: p${l.pa} → p${l.pb}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 [overflow-wrap:anywhere] text-white/85">
          {l.m.nombre}
          {!l.m.mejorAlto && <span className="ml-1 text-[10px] text-white/45">(menos es mejor)</span>}
        </span>
        <span className="shrink-0 tabular-nums text-[12px] font-semibold" style={{ color: estado.modo === "otros" ? (sube ? TXT_CIAN : TXT_ROSA) : sube ? VERDE : ROJO }}>
          p{l.pa} → p{l.pb}
        </span>
      </div>
      <p className="text-[12px] text-white/60">
        <b style={{ color: TXT_ROSA }}>{l.baseA}</b> → <b style={{ color: TXT_CIAN }}>{l.baseB}</b>
      </p>
    </li>
  );

  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:p-5">
      <h4 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em]" style={{ color: TXT_ROSA }}>
        <CalendarRange size={15} className="shrink-0" />{" "}
        <span>
          Partido a partido <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a {vara.length} de Primera RFEF (Opta)</span>
        </span>
      </h4>
      <div className="mt-2">
        <Pastillas
          rotulo="Comparar"
          acento={ROSA}
          valor={estado.modo}
          onCambio={(k) => cambia({ modo: k })}
          opciones={[
            { clave: "el" as Modo, nombre: "Él contra él", titulo: "Un partido suyo frente a otro partido suyo o frente a su temporada" },
            { clave: "otros" as Modo, nombre: "Contra otro jugador", titulo: "Él (un partido o su temporada) frente a otro jugador en un partido concreto o en su temporada" },
          ]}
        />
      </div>

      <div className="mt-3">{selectores}</div>

      {misPartidos.length === 0 && <p className="mt-3 text-[12px] text-white/60">Opta aún no tiene ningún partido suyo con minutos: sólo se puede usar su temporada.</p>}

      {/* 05/12/2026 (expertos): el análisis de cada partido elegido, en el «Post del partido» de Análisis de datos (sólo los del Castilla). */}
      {(() => {
        const enlaces = [
          { sel: selA, color: TXT_ROSA, quien: "A" },
          ...(estado.modo === "el" ? [{ sel: selB, color: TXT_CIAN, quien: "B" }] : []),
        ]
          .map((x) => ({ ...x, p: x.sel === "t" ? null : misPartidos.find((p) => p.partido === x.sel) }))
          .filter((x): x is typeof x & { p: Partido } => Boolean(x.p && x.p.fecha && x.p.rival));
        if (!enlaces.length || mismo) return null;
        return (
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]" data-export-hide>
            {enlaces.map((x) => (
              <a key={x.quien} href={urlPostDelPartido(x.p.fecha, x.p.rival)} className="inline-flex items-center gap-1 font-semibold underline underline-offset-2" style={{ color: x.color }}>
                Análisis del partido {x.p.jornada ? `J${x.p.jornada} · ` : ""}{x.p.rival} <ArrowUpRight size={12} aria-hidden />
              </a>
            ))}
          </p>
        );
      })()}

      {ladoA && ladoB && !mismo && (
        <details className="mt-3 text-[12px]">
          <summary className="cursor-pointer text-white/65">
            Cómo se lee · {ladoA.que} ({ladoA.min}′) frente a {ladoB.quien !== ladoA.quien ? `${ladoB.quien} · ` : ""}{ladoB.que} ({ladoB.min}′), por 90′
          </summary>
        <div className="mt-1.5">
          <ComoComparamos
            ahora={
              <>
                <b style={{ color: TXT_ROSA }}>{ladoA.quien} · {ladoA.que}</b> ({ladoA.min}′) frente a <b style={{ color: TXT_CIAN }}>{ladoB.quien} · {ladoB.que}</b> ({ladoB.min}′), en las {lineas.length} métricas de {pz.varios} con dato en los dos. Todo por 90′ (lo que hizo ÷ sus minutos × 90) salvo los porcentajes.
              </>
            }
            ejemplo={
              <>
                cada cifra se coloca entre las de los <b className="text-white">{vara.length} {quienes}</b> con {MIN_VARA}′ o más (su temporada por 90′, la misma población del bloque de Opta de arriba): p70 = mejor que 70 de cada 100. Un partido suelto contra temporadas enteras: un partido corto cae en los extremos (un gol en 30′ son 3 por 90′), por eso por debajo de {CORTA_PARTIDO}′ lleva «muestra corta». En la radiografía, la cuña rosa es A y el arco cian, B.
              </>
            }
            nota={
              <>
                {ligera ? "De los partidos de fuera del Castilla, Opta sólo baja 8 cifras por jugador (goles, remates, a puerta, xG, asistencias, xA, ocasiones y toques en el área): la comparación se queda en esas. " : ""}
                Wyscout no entra aquí: nos llega como temporada acumulada, no partido a partido. La jornada es el número de partido de su equipo por fecha.
              </>
            }
          />
        </div>
        </details>
      )}

      {mismo && <p className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[12.5px] text-white/65">A y B son lo mismo: elige otro partido o su temporada en uno de los dos.</p>}

      {ladoA && ladoB && !mismo && (
        <>
          <div className="mt-3">{leyenda}</div>

          {lineas.length === 0 ? (
            <p className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-[12.5px] text-white/65">No hay métricas de su puesto con dato en los dos lados.</p>
          ) : (
            <>
              {(subio.length > 0 || bajo.length > 0) && (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {/* 05/12/2026 (revisión): en «él contra él» se lee desde A, el partido que se analiza: dónde estuvo por encima y por debajo de B. Antes «Qué subió de A a B» listaba lo que hizo peor en A. */}
                  {(estado.modo === "el"
                    ? [
                        { t: "En A, por encima de B", lista: bajo, sube: true },
                        { t: "En A, por debajo de B", lista: subio, sube: false },
                      ]
                    : [
                        { t: `Donde ${ladoB.quien} está por encima`, lista: subio, sube: true },
                        { t: `Donde ${ladoA.quien} está por encima`, lista: bajo, sube: false },
                      ]
                  ).map((b) => (
                    <div key={b.t} className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3">
                      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em]" style={{ color: estado.modo === "otros" ? (b.sube ? TXT_CIAN : TXT_ROSA) : b.sube ? VERDE : ROJO }}>
                        {b.sube ? <ArrowUpRight size={13} aria-hidden /> : <ArrowDownRight size={13} aria-hidden />} {b.t}
                      </p>
                      {b.lista.length === 0 ? (
                        <p className="text-[12px] text-white/55">Ninguna con {SALTO} puntos de percentil o más.</p>
                      ) : (
                        <ul className="space-y-1.5">{b.lista.map((l) => itemDif(l, b.sube))}</ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {subio.length === 0 && bajo.length === 0 && <p className="mt-3 text-[12px] text-white/60">Ninguna métrica cambia {SALTO} puntos de percentil o más: los dos lados se parecen.</p>}

              {cunas.length >= 4 ? (
                <div className="mt-3 min-w-0">
                  <RadiografiaPercentiles cunas={cunas} superpuestos={[{ nombre: `${estado.modo === "otros" ? ladoB.quien : "B"} · ${ladoB.que}`, color: CIAN, percentiles: perB }]} />
                </div>
              ) : (
                <p className="mt-3 text-[12px] text-white/55">Con {cunas.length} métricas no sale la radiografía: van en la lista de abajo.</p>
              )}

              <details className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2" open={cunas.length < 4}>
                <summary className="cursor-pointer text-[12.5px] font-semibold text-white/80">Todas las métricas ({lineas.length})</summary>
                <ul className="mt-2 space-y-2">
                  {lineas.map((l) => (
                    <li key={l.m.a} className="min-w-0 text-[12.5px]">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="min-w-0 text-white/85">
                          {l.m.nombre}
                          {!l.m.mejorAlto && <span className="ml-1 text-[10px] text-white/45">(menos es mejor)</span>}
                          {l.pocos && <span className="ml-1 text-[10px] text-white/45">(pocos intentos)</span>}
                        </span>
                        <span className="shrink-0 tabular-nums text-[12px]" style={{ color: l.pocos || Math.abs(l.dif) < SALTO ? undefined : l.dif > 0 ? VERDE : ROJO }}>
                          {l.dif > 0 ? "+" : l.dif < 0 ? "−" : ""}
                          {Math.abs(l.dif)}
                        </span>
                      </div>
                      <p className="text-[12px] text-white/60">
                        <b style={{ color: TXT_ROSA }}>p{l.pa}</b> {l.baseA} · <b style={{ color: TXT_CIAN }}>p{l.pb}</b> {l.baseB}
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-white/45">
                  A la derecha, la diferencia de percentil de B sobre A. «Pocos intentos»: un porcentaje con menos de {POCOS_PARTIDO} intentos en un partido (o {POCOS_TEMPORADA} en una temporada), o sin saber de cuántos; se enseña, pero no entra en las listas de arriba ni en el percentil medio.
                </p>
              </details>
            </>
          )}
        </>
      )}
    </section>
  );
}
