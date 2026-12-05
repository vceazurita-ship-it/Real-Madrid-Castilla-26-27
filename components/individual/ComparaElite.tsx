"use client";

/*
| CARA A CARA CON LA ÉLITE (07/11/2026)
|
| Petición del analista: «poder comparar al o a los jugadores de la Premier y
| de LaLiga con un visualizador como el que tenemos de nuestro jugador». Se
| eligen hasta tres de la élite de su puesto (por defecto, los que más se le
| parecen) y salen encima de su misma radiografía.
|
| La vara es la misma para todos: los de élite de su puesto y su edad (±3
| años, 450′ o más). Así un 60 de nuestro jugador y un 85 del de la Premier se
| leen en la misma escala. Si de su edad hay pocos, se amplía a todas las
| edades del puesto y se dice.
|
| Debajo, «Dónde está la diferencia»: las métricas en las que más le saca el
| primero elegido, con lo que le falta por 90′, y en las que ya está por
| delante. Lo que no tiene dato no se nombra.
|
| 29/11/2026 (el analista: «añade la Serie A y la Champions»): la Champions NO
| entra en la vara: sus jugadores ya están en sus ligas y contarlos dos veces
| torcería la escala; se pueden elegir igual, con sus cifras de Champions, y
| se miden contra la misma vara. Por eso el id lleva la liga.
|
| 01/12/2026 (el analista: «una pestaña que me deje combinar los datos de Opta
| y los de Wyscout, sólo los de Opta o sólo los de Wyscout… y que aparezcan los
| equipos de la liga francesa y de la Serie A»): pestaña «Datos».
| - Sólo Wyscout: lo de siempre (la élite de /api/data-elite).
| - Sólo Opta: sus cifras de Primera RFEF (opta:jugadores) contra la élite de
|   Opta de su puesto (opta:elite-jugadores:<laliga|premier|serie-a|ligue-1>;
|   la Champions se elige pero no es vara, igual que en Wyscout). Las métricas
|   son las de la ficha de Opta (lib/opta-ficha.ts), con su regla de volumen.
| - Opta + Wyscout: una sola radiografía con cuñas de las dos fuentes (cada
|   una contra la élite de SU fuente; el rótulo lleva «· W» o «· O») y cada
|   elegido casado en las dos con lib/elite-cruce.ts. Si un elegido sólo está
|   en una, sus arcos de la otra salen vacíos y se dice.
| La Ligue 1 de Opta está desde el 30/11; la de Wyscout entra con la descarga
| mensual (wyscout-semanal.cmd) y aparece sola en cuanto hay carpeta.
*/

import type { PartidoElegido } from "@/components/individual/DatosDePartido";
import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";

import type { FilaJugador } from "@/lib/data-analisis/leer";
import { puestoDe, volumenDelPorcentaje, type Puesto } from "@/lib/data-analisis/individual";
import { indiceDe, percentilesDe, type Percentil } from "@/lib/comparativa-u21";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, num, percentil, traeOpta, type TablaOpta } from "@/lib/opta";
import { GRUPOS_FICHA, casaOpta, metricasDelPuesto, puestoOpta, textoFicha, valorFicha, type FilaOpta, type MetricaFicha } from "@/lib/opta-ficha";
import { LIGA_OPTA_A_W, cruza } from "@/lib/elite-cruce";
import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { Pastillas } from "@/components/individual/CompararCon";

const ROSA = "#EC4899";
const COLORES = ["#22D3EE", "#A78BFA", "#F59E0B"];
const MAX = 3;
const ORDEN_LIGAS = ["Primera", "Premier", "Serie A", "Ligue 1", "Champions"];

const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",");
/** Con la liga delante: el mismo jugador puede venir de su liga y de la Champions. */
export const idElite = (j: JugadorElite) => `${j.liga}|${j.jugador}|${j.equipo}`;
/** «Champions» → «Champions League», «Primera» → «LaLiga»; las demás, tal cual. */
const nombreLiga = (liga: string) => (liga === "Champions" ? "Champions League" : liga === "Primera" ? "LaLiga" : liga);
const listaDe = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : (xs[0] ?? ""));
const ordenLiga = (a: string, b: string) => ORDEN_LIGAS.indexOf(a) - ORDEN_LIGAS.indexOf(b);
/** «xG» → «Goles esperados (xG)»: la jerga, explicada la primera vez. */
const nombreMetrica = (n: string) =>
  n
    .replace(/ %$/, "")
    .replace(/^xG$/i, "Goles esperados (xG)")
    .replace(/^xA$/i, "Asistencias esperadas (xA)")
    .replace(/\bxG\b(?! \()/g, "goles esperados")
    .replace(/\bxA\b(?! \()/g, "asistencias esperadas");

/* ---------------- Wyscout ---------------- */

/** Cuántas acciones hay detrás de una cifra en sus minutos (por 90′ → total; % → intentos). */
function accionesDe(j: FilaJugador, p: Percentil) {
  if (p.metrica.unidad === "porcentaje") {
    const v = volumenDelPorcentaje(j, p.metrica.columna);
    return v.cuantas === null ? null : (v.cuantas * j.minutos) / 90;
  }
  return (p.valor * j.minutos) / 90;
}

const valorEscrito = (p: Percentil) => (p.metrica.unidad === "porcentaje" ? `${coma(p.valor, 1)} %` : coma(p.valor, Math.abs(p.valor) >= 10 ? 1 : 2));

/** El valor con su base: «72,0 % (≈ 18 de 25)» o «1,25 (≈ 8 en 646′)». */
function conBase(j: FilaJugador, p: Percentil) {
  const n = accionesDe(j, p);
  if (n === null) return valorEscrito(p);
  if (p.metrica.unidad === "porcentaje") return `${valorEscrito(p)} (≈ ${Math.round((p.valor / 100) * n)} de ${Math.round(n)})`;
  return `${valorEscrito(p)} (≈ ${Math.round(n)} en ${j.minutos}′)`;
}

/** De cada fase, hasta `porLado` métricas repartidas entre sus grupos (la misma regla de la radiografía de la ficha). */
export function cunasDe(ps: Percentil[], porLado = 6): CunaPercentil[] {
  const sale: CunaPercentil[] = [];
  for (const lado of ["con", "sin"] as const) {
    const suyas = ps.filter((p) => p.metrica.fase === lado && !/penalti/i.test(p.metrica.nombre) && p.valor !== 0);
    const porGrupo = new Map<string, Percentil[]>();
    for (const p of suyas) porGrupo.set(p.metrica.grupo, [...(porGrupo.get(p.metrica.grupo) ?? []), p]);
    const elegidas: Percentil[] = [];
    for (let vuelta = 0; elegidas.length < porLado && vuelta < 6; vuelta++) {
      for (const lista of porGrupo.values()) if (lista[vuelta] && elegidas.length < porLado) elegidas.push(lista[vuelta]);
    }
    for (const p of elegidas) {
      sale.push({
        nombre: `${p.metrica.nombre.replace(/ %$/, "")}${p.metrica.mejorAlto === false ? " ↓" : ""}`,
        valor: valorEscrito(p),
        percentil: p.percentil,
        lado,
        ayuda: p.metrica.comoLeer,
        clave: p.metrica.columna,
      });
    }
  }
  return sale;
}

export type JugadorElite = FilaJugador & { liga: string };

/* ---------------- Opta ---------------- */

type FilaO = FilaOpta & { _liga: string };
const LIGAS_OPTA = ["laliga", "premier", "serie-a", "ligue-1", "champions"] as const;
const MIN_OPTA_YO = 270;
const MIN_OPTA_VARA = 450;
const MIN_OPTA_CHAMPIONS = 270;
const MIN_LIBRE = 180;
/* En la pizza de Opta: con balón a la derecha, sin balón a la izquierda (como en OptaPuesto). */
const CON_BALON_O = new Set(["Gol", "Creación", "Circulación", "Centros y regate", "Portería"]);
const minO = (f: FilaOpta) => num(f.Min) ?? 0;
const intentosO = (m: MetricaFicha, f: FilaOpta) => (m.base ? num(f[m.base]) : m.intentos ? m.intentos(f) : null);
const idO = (f: FilaO) => `${f._liga}|${String(f.playerId ?? f.jugador)}`;

type OptaCargada = { yo: FilaOpta | null; elite: FilaO[] } | "falta";

/* ---------------- lo común ---------------- */

type Fuente = "ambas" | "wyscout" | "opta";
type Dato = { p: number; base: string; acciones: number | null };
type Medida = { clave: string; fuente: "W" | "O"; nombre: string; pct: boolean; mejorAlto: boolean; ayuda?: string };

/** Un jugador elegible, con su fila en cada fuente donde está. */
type Persona = { id: string; nombre: string; equipo: string; liga: string; edad: number; minutos: number; posicion: string; w?: JugadorElite; o?: FilaO };

const deW = (j: JugadorElite, o?: FilaO): Persona => ({ id: `W:${idElite(j)}`, nombre: j.jugador, equipo: j.equipo, liga: j.liga, edad: j.edad, minutos: j.minutos, posicion: j.posicion ? j.posicion.split(",")[0].trim() : "", w: j, o });
const deO = (f: FilaO): Persona => ({
  id: `O:${idO(f)}`,
  nombre: String(f.jugador ?? ""),
  equipo: String(f.equipo ?? ""),
  liga: LIGA_OPTA_A_W[f._liga] ?? f._liga,
  edad: num(f.Age) ?? 0,
  minutos: minO(f),
  posicion: String(f.puesto ?? ""),
  o: f,
});

/** Una fila del desplegable: el nombre, entero y en grande; debajo, equipo, liga, puesto, edad y minutos (18/11/2026). */
function ResultadoElite({ j, conPuesto = false, fuente }: { j: Persona; conPuesto?: boolean; fuente: Fuente }) {
  return (
    <>
      <span className="block break-words text-[13px] font-semibold leading-snug text-white">{j.nombre}</span>
      <span className="mt-0.5 block text-[11px] leading-snug text-white/50">
        {j.equipo} · {nombreLiga(j.liga)}
        {conPuesto && j.posicion ? ` · ${j.posicion}` : ""} · {j.edad} años · {j.minutos}′
        {fuente === "ambas" && !(j.w && j.o) ? ` · sólo ${j.w ? "Wyscout" : "Opta"}` : ""}
      </span>
    </>
  );
}

export function ComparaElite({
  fila,
  puesto,
  nombre,
  apodo,
  nombreCorto,
  elite,
  todos = [],
  sugeridos,
  actualizado,
  partido = null,
}: {
  partido?: PartidoElegido | null;
  fila: FilaJugador;
  puesto: Puesto;
  /** Para buscarle en Opta. */
  nombre: string;
  apodo?: string;
  nombreCorto: string;
  elite: JugadorElite[];
  /** Todos los de las ligas de Wyscout, de cualquier edad y puesto (el buscador libre). */
  todos?: JugadorElite[];
  /** Los que más se le parecen (ids de `idElite`: «liga|jugador|equipo»), para empezar con algo. */
  sugeridos: string[];
  actualizado?: string | null;
}) {
  const [fuente, setFuente] = useState<Fuente>("ambas");
  const [elegidos, setElegidos] = useState<string[] | null>(null);
  const [busca, setBusca] = useState("");
  const [buscaLibre, setBuscaLibre] = useState("");
  const [opta, setOpta] = useState<OptaCargada | null>(null);

  /* Opta: su fila de Primera RFEF y las cinco de élite (~100-160 KB cada una), una vez. */
  useEffect(() => {
    let vivo = true;
    void Promise.all([traeOpta(DOCS_OPTA.jugadores), ...LIGAS_OPTA.map((l) => traeOpta(`opta:elite-jugadores:${l}`))]).then(([rfef, ...ligas]) => {
      if (!vivo) return;
      const nuestros = (aObjetos(rfef) as FilaOpta[]).filter((f) => f.teamId === CASTILLA_OPTA);
      const yo = casaOpta(nombre, apodo, nuestros);
      const eliteO = ligas.flatMap((t, i) => (aObjetos(t as TablaOpta | null) as FilaOpta[]).map((f) => ({ ...f, _liga: LIGAS_OPTA[i] }) as FilaO));
      setOpta(eliteO.length ? { yo, elite: eliteO } : "falta");
    });
    return () => {
      vivo = false;
    };
  }, [nombre, apodo]);

  /* ---- La vara de Wyscout: élite de su puesto y edad en las ligas (sin la Champions); si son pocos, todas las edades. ---- */
  const varaW = useMemo(() => {
    const filtra = (lista: JugadorElite[]) => {
      const delPuesto = lista.filter((j) => puestoDe(j.posicion) === puesto);
      const deSuEdad = delPuesto.filter((j) => j.edad > 0 && Math.abs(j.edad - fila.edad) <= 3);
      return deSuEdad.length >= 12 ? { lista: deSuEdad, deSuEdad: true } : { lista: delPuesto, deSuEdad: false };
    };
    const enLigas = filtra(elite.filter((j) => j.liga !== "Champions"));
    const champions = filtra(elite.filter((j) => j.liga === "Champions"));
    const elegibles = [...enLigas.lista, ...(enLigas.deSuEdad ? champions.lista.filter((j) => j.edad > 0 && Math.abs(j.edad - fila.edad) <= 3) : champions.lista)];
    const ligas = [...new Set(enLigas.lista.map((j) => j.liga))].sort(ordenLiga).map(nombreLiga);
    return { ...enLigas, elegibles, ligas: listaDe(ligas) };
  }, [elite, puesto, fila.edad]);

  /* ---- La vara de Opta: los de su puesto de Opta en LaLiga, Premier, Serie A y Ligue 1, con 450′ y su edad (±3). ---- */
  const varaO = useMemo(() => {
    if (!opta || opta === "falta" || !opta.yo) return null;
    /* 05/12/2026: con un partido elegido arriba («Datos de»), sus cifras de ese partido contra la misma vara. */
    const base = opta.yo;
    const yo: FilaOpta = partido ? ({ ...partido.fila, jugador: base.jugador, playerId: base.playerId, equipo: base.equipo, Age: base.Age, puesto: base.puesto, teamId: base.teamId } as FilaOpta) : base;
    const puestoO = puestoOpta(yo.puesto);
    if (!puestoO || (!partido && minO(yo) < MIN_OPTA_YO)) return { yo, puestoO, corto: true as const };
    const edadYo = num(yo.Age) ?? fila.edad;
    const filtra = (lista: FilaO[], minimo: number) => {
      const delPuesto = lista.filter((f) => minO(f) >= minimo && puestoOpta(f.puesto) === puestoO);
      const deSuEdad = delPuesto.filter((f) => (num(f.Age) ?? 0) > 0 && Math.abs((num(f.Age) ?? 0) - edadYo) <= 3);
      return deSuEdad.length >= 12 ? { lista: deSuEdad, deSuEdad: true } : { lista: delPuesto, deSuEdad: false };
    };
    const enLigas = filtra(opta.elite.filter((f) => f._liga !== "champions"), MIN_OPTA_VARA);
    const champions = filtra(opta.elite.filter((f) => f._liga === "champions"), MIN_OPTA_CHAMPIONS);
    const elegibles = [...enLigas.lista, ...(enLigas.deSuEdad ? champions.lista.filter((f) => Math.abs((num(f.Age) ?? 0) - edadYo) <= 3) : champions.lista)];
    const metricas = metricasDelPuesto(puestoO).filter((m) => valorFicha(m, yo) != null);
    const muestras = new Map(metricas.map((m) => [m.a, enLigas.lista.map((f) => valorFicha(m, f)).filter((v): v is number => v != null)]));
    const ligas = [...new Set(enLigas.lista.map((f) => LIGA_OPTA_A_W[f._liga] ?? f._liga))].sort(ordenLiga).map(nombreLiga);
    return { yo, puestoO, corto: false as const, ...enLigas, elegibles, metricas: metricas.filter((m) => (muestras.get(m.a)?.length ?? 0) >= 10), muestras, ligas: listaDe(ligas) };
  }, [opta, fila.edad, partido]);

  const hayW = varaW.lista.length >= 5;
  const hayO = Boolean(varaO && !varaO.corto && varaO.lista.length >= 5);
  const optaCargando = opta === null;
  /* La fuente que de verdad se pinta: si a una le faltan datos, la otra. */
  /* Con un partido sólo vale Opta: Wyscout no da partidos sueltos. */
  const pedida: Fuente = partido ? "opta" : fuente;
  const efectiva: Fuente = pedida === "ambas" ? (hayW && hayO ? "ambas" : hayW ? "wyscout" : "opta") : pedida === "opta" && !hayO ? "wyscout" : pedida === "wyscout" && !hayW ? "opta" : pedida;
  const usaW = efectiva !== "opta" && hayW;
  const usaO = efectiva !== "wyscout" && hayO;

  /* ---- Todos los elegibles, casados entre Wyscout y Opta (sólo cuando Opta está). ---- */
  const personas = useMemo(() => {
    const porId = new Map<string, Persona>();
    const wTodos = [...new Map([...varaW.elegibles, ...todos].map((j) => [idElite(j), j])).values()];
    const oTodos = opta && opta !== "falta" ? opta.elite.filter((f) => minO(f) >= MIN_LIBRE) : [];
    const pareja = oTodos.length
      ? cruza(wTodos, oTodos, {
          ligaA: (j) => j.liga,
          equipoA: (j) => j.equipo,
          nombreA: (j) => j.jugador,
          ligaB: (f) => LIGA_OPTA_A_W[f._liga] ?? f._liga,
          equipoB: (f) => String(f.equipo ?? ""),
          nombreB: (f) => String(f.jugador ?? ""),
        })
      : new Map<JugadorElite, FilaO>();
    const conPareja = new Set<FilaO>();
    for (const j of wTodos) {
      const o = pareja.get(j);
      if (o) conPareja.add(o);
      porId.set(`W:${idElite(j)}`, deW(j, o));
    }
    /* Cada fila de Opta también por su id, apuntando a la misma persona si tiene pareja. */
    const porO = new Map<FilaO, Persona>();
    for (const p of porId.values()) if (p.o) porO.set(p.o, p);
    for (const f of oTodos) porId.set(`O:${idO(f)}`, porO.get(f) ?? deO(f));
    return porId;
  }, [varaW.elegibles, todos, opta]);

  const vale = (p: Persona) => (efectiva === "wyscout" ? Boolean(p.w) : efectiva === "opta" ? Boolean(p.o) : Boolean(p.w || p.o));

  const sugeridosAqui = sugeridos
    .map((id) => personas.get(`W:${id}`))
    .filter((p): p is Persona => Boolean(p && vale(p)))
    .map((p) => p.id);
  const ids = [...new Set((elegidos ?? sugeridosAqui).map((id) => personas.get(id)?.id ?? id))].slice(0, MAX);
  const comparados = ids.map((id) => personas.get(id)).filter((p): p is Persona => Boolean(p && vale(p)));

  /* ---- El cálculo: las cuñas de cada fuente y el dato de cada uno en cada medida. ---- */
  const calculo = (() => {
    const medidas: Medida[] = [];
    const cunas: CunaPercentil[] = [];
    const mio = new Map<string, Dato>();
    const suyos = comparados.map(() => new Map<string, Dato>());
    let indiceW: number | null = null;
    let indiceO: number | null = null;
    const indicesW: (number | null)[] = comparados.map(() => null);
    const indicesO: (number | null)[] = comparados.map(() => null);
    const marca = efectiva === "ambas";

    if (usaW) {
      const mios = percentilesDe(fila, varaW.lista, puesto);
      indiceW = indiceDe(mios);
      for (const p of mios) {
        if (/penalti/i.test(p.metrica.nombre)) continue;
        const clave = `W:${p.metrica.columna}`;
        medidas.push({ clave, fuente: "W", nombre: nombreMetrica(p.metrica.nombre), pct: p.metrica.unidad === "porcentaje", mejorAlto: p.metrica.mejorAlto !== false, ayuda: p.metrica.comoLeer });
        mio.set(clave, { p: p.percentil, base: conBase(fila, p), acciones: accionesDe(fila, p) });
      }
      for (const c of cunasDe(mios, marca ? 3 : 6)) cunas.push({ ...c, clave: `W:${c.clave}`, valor: marca ? `${c.valor} · W` : c.valor });
      comparados.forEach((per, k) => {
        if (!per.w) return;
        const ps = percentilesDe(per.w, varaW.lista, puesto);
        indicesW[k] = indiceDe(ps);
        for (const p of ps) suyos[k].set(`W:${p.metrica.columna}`, { p: p.percentil, base: conBase(per.w, p), acciones: accionesDe(per.w, p) });
      });
    }

    if (usaO && varaO && !varaO.corto) {
      const yo = varaO.yo;
      const minYo = minO(yo);
      const datoO = (m: MetricaFicha, f: FilaOpta): Dato | null => {
        const v = valorFicha(m, f);
        if (v == null) return null;
        const p = percentil(v, varaO.muestras.get(m.a) ?? [], !m.mejorAlto);
        if (p == null) return null;
        const min = minO(f);
        if (m.modo === "pct") {
          const n = intentosO(m, f);
          return { p, base: n != null ? `${textoFicha(m, v)} (≈ ${Math.round(v * n)} de ${Math.round(n)})` : textoFicha(m, v), acciones: n };
        }
        const total = (v * min) / 90;
        return { p, base: m.modo === "p90" ? `${textoFicha(m, v)} (≈ ${Math.round(total)} en ${min}′)` : textoFicha(m, v), acciones: m.modo === "p90" ? total : null };
      };
      /* ¿Se puede juzgar en SUS minutos? La regla de la ficha de Opta: 10 acciones (con la mediana) o 15 intentos. */
      /* Con un partido elegido (05/12/2026): la regla de «Partido a partido», 5 intentos o 3 acciones; un partido no llega a 15. */
      const juzgable = (m: MetricaFicha, v: number) => {
        if (m.modo === "pct") return (intentosO(m, yo) ?? 0) >= (partido ? 5 : 15);
        if (m.modo === "p90") {
          const mu = [...(varaO.muestras.get(m.a) ?? [])].sort((a, b) => a - b);
          const med = mu.length ? mu[Math.floor(mu.length / 2)] : 0;
          return (Math.max(med, v) * minYo) / 90 >= (partido ? 3 : 10);
        }
        return true;
      };
      const juzgables: MetricaFicha[] = [];
      for (const m of varaO.metricas) {
        const d = datoO(m, yo);
        if (!d) continue;
        const clave = `O:${m.a}`;
        medidas.push({ clave, fuente: "O", nombre: m.nombre, pct: m.modo === "pct", mejorAlto: m.mejorAlto });
        mio.set(clave, d);
        if (juzgable(m, valorFicha(m, yo) ?? 0)) juzgables.push(m);
      }
      const media = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
      indiceO = media(juzgables.map((m) => mio.get(`O:${m.a}`)!.p));
      for (const g of GRUPOS_FICHA) {
        if (g === "Portería" && varaO.puestoO !== "POR") continue;
        for (const m of juzgables.filter((x) => x.grupo === g).slice(0, partido ? 6 : marca ? 1 : 2)) {
          const d = mio.get(`O:${m.a}`)!;
          cunas.push({ nombre: `${m.nombre}${m.mejorAlto ? "" : " ↓"}`, valor: `${textoFicha(m, valorFicha(m, yo))}${marca ? " · O" : ""}`, percentil: d.p, lado: CON_BALON_O.has(g) ? "con" : "sin", clave: `O:${m.a}`, ayuda: `Opta · ${g}` });
        }
      }
      comparados.forEach((per, k) => {
        if (!per.o) return;
        for (const m of varaO.metricas) {
          const d = datoO(m, per.o);
          if (d) suyos[k].set(`O:${m.a}`, d);
        }
        indicesO[k] = media(juzgables.map((m) => suyos[k].get(`O:${m.a}`)?.p).filter((x): x is number => x != null));
      });
    }

    /* Un partido trae pocas métricas de Opta: con 3 ya se ve; la temporada, 6. */
    if (cunas.length < (partido ? 3 : 6)) return null;
    return { medidas, cunas, mio, suyos, indiceW, indiceO, indicesW, indicesO };
  })();

  const pon = (lista: string[]) => setElegidos(lista.slice(0, MAX));

  const pastillas = (
    <Pastillas
      rotulo="Datos"
      acento={ROSA}
      opciones={[
        { clave: "ambas" as const, nombre: "Opta + Wyscout", titulo: "Una sola radiografía con métricas de las dos fuentes, cada una contra la élite de su fuente", apagada: !optaCargando && !(hayW && hayO) },
        { clave: "wyscout" as const, nombre: "Sólo Wyscout", titulo: "Sus cifras de Wyscout contra la élite de Wyscout", apagada: !hayW },
        { clave: "opta" as const, nombre: "Sólo Opta", titulo: "Sus cifras de Opta (Primera RFEF) contra la élite de Opta", apagada: !optaCargando && !hayO },
      ]}
      valor={efectiva}
      onCambio={(f) => setFuente(f)}
    />
  );

  /* Por qué no hay Opta, si no lo hay. */
  const motivoSinOpta = optaCargando
    ? "Leyendo Opta…"
    : opta === "falta"
      ? "Aún no están bajados los jugadores de élite de Opta."
      : !varaO
        ? "Opta no le tiene en Primera RFEF."
        : varaO.corto
          ? `En Opta lleva ${minO(varaO.yo)}′; entra en cuanto sume ${MIN_OPTA_YO}′.`
          : null;

  if (!calculo) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:p-5">
        <h4 className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: ROSA }}>Cara a cara con la élite</h4>
        <div className="mt-2">{pastillas}</div>
        <p className="mt-2 text-[12px] text-white/60" role="status">{partido ? `De ${partido.corto}, Opta no da métricas suficientes de su puesto para la radiografía (hacen falta 3 con volumen). Con «Toda la temporada», arriba, sale completa.` : (motivoSinOpta ?? "Con estos datos no salen métricas suficientes para la radiografía.")}</p>
      </div>
    );
  }

  const superpuestos = comparados.map((j, k) => ({
    nombre: j.nombre,
    color: COLORES[k],
    percentiles: calculo.cunas.map((c) => calculo.suyos[k].get(c.clave ?? "")?.p ?? null),
  }));

  /* Dónde está la diferencia, con el primero elegido: en todas las métricas de su puesto, no sólo las de la radiografía. */
  const primero = comparados[0];
  const diferencias = primero
    ? calculo.medidas
        .map((m) => ({ m, mio: calculo.mio.get(m.clave)!, suyo: calculo.suyos[0].get(m.clave) }))
        .filter((d): d is { m: Medida; mio: Dato; suyo: Dato } => Boolean(d.suyo))
        /* La diferencia sólo con base: en porcentajes, 15 intentos o más en los DOS; en por 90′, 15 acciones en alguno (07/11/2026, jueces). */
        .filter((d) => (d.m.pct ? Math.min(d.mio.acciones ?? 0, d.suyo.acciones ?? 0) >= 15 : Math.max(d.mio.acciones ?? 0, d.suyo.acciones ?? 0) >= 15))
        .map((d) => ({ ...d, brecha: d.suyo.p - d.mio.p }))
    : [];
  const cuantas = efectiva === "ambas" ? 4 : 3;
  const leSaca = [...diferencias].sort((a, b) => b.brecha - a.brecha).filter((d) => d.brecha >= 15).slice(0, cuantas);
  const leGana = [...diferencias]
    .sort((a, b) => a.brecha - b.brecha)
    .filter((d) => d.brecha <= -10 && !/acciones defensivas|defensivas realizadas/i.test(d.m.nombre)) /* tener más o menos acciones defensivas no es mejor por sí solo */
    .slice(0, cuantas - 1);
  const etiquetaFuente = (m: Medida) => (efectiva === "ambas" ? <span className="ml-1 text-[10px] font-semibold text-white/40">{m.fuente === "W" ? "Wyscout" : "Opta"}</span> : null);

  /* Los buscadores. */
  const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const elegiblesIds = new Set<string>();
  if (usaW) for (const j of varaW.elegibles) elegiblesIds.add(personas.get(`W:${idElite(j)}`)?.id ?? "");
  if (usaO && varaO && !varaO.corto) for (const f of varaO.elegibles) elegiblesIds.add(personas.get(`O:${idO(f)}`)?.id ?? "");
  const elegiblesLista = [...elegiblesIds].map((id) => personas.get(id)).filter((p): p is Persona => Boolean(p && vale(p)));
  const candidatos = elegiblesLista
    .filter((j) => !ids.includes(j.id))
    .filter((j) => !busca.trim() || sinTildes(`${j.nombre} ${j.equipo}`).includes(sinTildes(busca.trim())))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, busca.trim() ? 12 : 0);
  const todasPersonas = [...new Set(personas.values())].filter(vale);
  const libres = (() => {
    const q = sinTildes(buscaLibre.trim());
    if (q.length < 2) return [];
    return todasPersonas
      .filter((j) => !ids.includes(j.id) && sinTildes(`${j.nombre} ${j.equipo}`).includes(q))
      .sort((a, b) => b.minutos - a.minutos)
      .slice(0, 15);
  })();
  const ligasLibre = listaDe([...new Set(todasPersonas.map((p) => p.liga))].sort(ordenLiga).map(nombreLiga));

  /* La vara, en una frase. */
  const varaTxtW = `${varaW.lista.length} de ${varaW.ligas} de su puesto${varaW.deSuEdad ? " y edad (±3 años)" : " (de su edad hay pocos: todas las edades)"} en Wyscout`;
  const varaTxtO = varaO && !varaO.corto ? `${varaO.lista.length} de ${varaO.ligas} de su puesto${varaO.deSuEdad ? " y edad (±3 años)" : " (de su edad hay pocos: todas las edades)"} en Opta` : "";
  const varaTxt = efectiva === "ambas" ? `${varaTxtW}; ${varaTxtO}` : efectiva === "opta" ? varaTxtO : varaTxtW;
  const nVara = efectiva === "opta" ? (varaO && !varaO.corto ? varaO.lista.length : 0) : varaW.lista.length;
  const deLaVara = efectiva === "ambas" ? "de élite de cada fuente" : `${nVara} de élite`;
  const nota = (w: number | null, o: number | null) =>
    efectiva === "ambas" ? [w != null ? `W ${w}` : "", o != null ? `O ${o}` : ""].filter(Boolean).join(" · ") : efectiva === "opta" ? (o != null ? String(o) : "") : w != null ? String(w) : "";
  const notaMia = nota(calculo.indiceW, calculo.indiceO);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:p-5">
      <h4 className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: ROSA }}>
        Cara a cara con la élite{" "}
        {/* 05/12/2026 (expertos): la población en el título con el mismo formato que el resto; la vara entera, en «Cómo se lee». */}
        <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">
          · frente a {efectiva === "ambas" ? `${varaW.lista.length} de élite (Wyscout) y ${varaO && !varaO.corto ? varaO.lista.length : 0} de élite (Opta)` : `${nVara} de élite (${efectiva === "opta" ? "Opta" : "Wyscout"})`}
        </span>
      </h4>
      <div className="mt-2">{pastillas}</div>
      <details className="mt-2 text-[12px] text-white/60">
        <summary className="cursor-pointer text-white/65">Cómo se lee</summary>
      <p className="mt-1.5">
        La misma vara para todos: {varaTxt}.{" "}
        Su radiografía (cuñas rosas) con hasta {MAX} jugadores encima, cada uno con su color: el arco marca su percentil en esa métrica.{" "}
        {efectiva === "ambas"
          ? "La cifra de cada cuña lleva «· W» si es de Wyscout y «· O» si es de Opta: cada una mide contra la élite de su propia fuente (sus cifras de Primera RFEF colocadas entre las de ellos). Si un jugador sólo está en una fuente, sus arcos de la otra salen vacíos."
          : efectiva === "opta"
            ? `Sus cifras de Opta ${partido ? `en ${partido.corto}` : "en Primera RFEF"} (${varaO && !varaO.corto ? `${minO(varaO.yo)}′` : ""}${partido?.corta ? ", muestra corta" : ""}) colocadas entre las de los ${nVara}, con ${MIN_OPTA_VARA}′ o más esta temporada en su liga · Opta.`
            : `Todos medidos contra los mismos ${nVara}, con 450′ o más esta temporada en su liga · Wyscout${actualizado ? ` · descarga del ${actualizado.split("-").reverse().join("/")}` : ""}.`}{" "}
        Los de la Champions League se pueden elegir (con 270′ o más, sólo sus partidos de Champions) y se miden contra esa misma vara; no entran en ella para no contar dos veces a quien ya está en su liga.
        {partido ? " Con un partido elegido arriba sólo va Opta: Wyscout no da partidos sueltos." : fuente !== efectiva && motivoSinOpta ? ` ${motivoSinOpta}` : ""}
      </p>
      </details>

      {/* Quién sale: los elegidos y el buscador */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold" style={{ borderColor: `${ROSA}66`, color: ROSA }}>
          ● {nombreCorto}
          {notaMia && <span className="font-normal text-white/60" title="Nota de perfil: su percentil medio en las métricas del puesto, contra la misma vara">· nota {notaMia} frente a la élite · {efectiva === "opta" && varaO && !varaO.corto ? minO(varaO.yo) : fila.minutos}′</span>}
        </span>
        {comparados.map((j, k) => {
          const notaSuya = nota(calculo.indicesW[k], calculo.indicesO[k]);
          const otroPuesto = j.w ? puestoDe(j.w.posicion) !== puesto : Boolean(varaO && !varaO.corto && j.o && puestoOpta(j.o.puesto) !== varaO.puestoO);
          return (
            <span key={j.id} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-[12px]">
              <span style={{ color: COLORES[k] }}>●</span>
              <span className="font-semibold text-white/90">{j.nombre}</span>
              <span className="text-white/50">
                · {j.equipo} · {nombreLiga(j.liga)} · {j.edad} años · {j.minutos}′{otroPuesto && j.posicion ? ` · ${j.posicion} (otro puesto)` : ""}
                {efectiva === "ambas" && !(j.w && j.o) ? ` · sólo ${j.w ? "Wyscout" : "Opta"}` : ""}
              </span>
              {notaSuya && <span className="text-white/70" title="Nota de perfil contra la misma vara">· nota {notaSuya}</span>}
              <button type="button" aria-label={`Quitar a ${j.nombre}`} onClick={() => pon(ids.filter((x) => x !== j.id))} className="ml-0.5 rounded-full p-0.5 text-white/50 hover:bg-white/10 hover:text-white">
                <X size={12} />
              </button>
            </span>
          );
        })}
        {comparados.length < MAX && (
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" aria-hidden />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Añadir de su puesto: nombre o equipo"
              aria-label="Buscar un jugador de la élite de su puesto para comparar"
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pl-7 pr-2 text-[12px] text-white placeholder:text-white/35"
            />
            {busca.trim().length >= 3 && candidatos.length === 0 && (
              <p className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-white/10 bg-[#11161C] px-3 py-2 text-[12px] text-white/70 shadow-xl">
                No está entre los {elegiblesLista.length} de su puesto con 450′ (270′ en la Champions). Para otro puesto o edad, usa el buscador de al lado.
              </p>
            )}
            {candidatos.length > 0 && (
              <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-lg border border-white/10 bg-[#11161C] py-1 shadow-xl">
                {candidatos.map((j) => (
                  <li key={j.id}>
                    <button
                      type="button"
                      onClick={() => {
                        pon([...ids, j.id]);
                        setBusca("");
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-white/[0.06]"
                    >
                      <ResultadoElite j={j} fuente={efectiva} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {comparados.length < MAX && todasPersonas.length > 0 && (
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" aria-hidden />
            <input
              value={buscaLibre}
              onChange={(e) => setBuscaLibre(e.target.value)}
              placeholder={`Cualquier jugador de ${ligasLibre}`}
              aria-label={`Buscar por nombre a cualquier jugador de ${ligasLibre}, sea cual sea su puesto`}
              title="Cualquier puesto y edad con 180′ o más. Se mide con las métricas del puesto de este jugador y contra la misma vara"
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-1.5 pl-7 pr-2 text-[12px] text-white placeholder:text-white/35"
            />
            {buscaLibre.trim().length >= 3 && libres.length === 0 && (
              <p className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-white/10 bg-[#11161C] px-3 py-2 text-[12px] text-white/70 shadow-xl">
                Nadie con ese nombre entre los {todasPersonas.length} de {ligasLibre} con 180′ o más.
              </p>
            )}
            {libres.length > 0 && (
              <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-lg border border-white/10 bg-[#11161C] py-1 shadow-xl">
                {libres.map((j) => (
                  <li key={j.id}>
                    <button
                      type="button"
                      onClick={() => {
                        pon([...ids, j.id]);
                        setBuscaLibre("");
                      }}
                      className="block w-full px-3 py-2 text-left hover:bg-white/[0.06]"
                    >
                      <ResultadoElite j={j} conPuesto fuente={efectiva} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {elegidos !== null && sugeridosAqui.length > 0 && (
          <button type="button" onClick={() => setElegidos(null)} className="text-[12px] text-white/50 underline-offset-2 hover:text-white/80 hover:underline">
            Volver a los que más se le parecen
          </button>
        )}
      </div>

      <p className="mt-2 text-[11px] text-white/50">
        «Nota»: percentil medio en las métricas de su puesto frente a la élite{efectiva === "ambas" ? " (W = Wyscout, O = Opta, cada una contra la suya)" : ""}. No coincide con la de arriba, que le compara con los de su categoría y su edad.
      </p>

      {/* La radiografía con los superpuestos en todos los aparatos (18/11/2026): en el móvil sale la compacta, con leyenda. */}
      <div className="mt-2">
        <RadiografiaPercentiles cunas={calculo.cunas} superpuestos={superpuestos} />
      </div>

      {/* Dónde está la diferencia con el primero elegido */}
      {primero && (leSaca.length > 0 || leGana.length > 0) && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {leSaca.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">
                Dónde le saca <span style={{ color: COLORES[0] }}>{primero.nombre}</span>
              </p>
              {/* 05/12/2026 («textos cortados»): la explicación, una vez aquí y no en cada fila; el nombre de la métrica, entero. */}
              <p className="mt-0.5 text-[11px] text-white/45">Percentil de él → el de {primero.nombre.split(" ").slice(-1)[0]}, cada uno frente a {deLaVara === "de élite de cada fuente" ? "la élite de su fuente" : `los ${deLaVara}`}.</p>
              <ul className="mt-1.5 space-y-1.5">
                {leSaca.map(({ m, mio, suyo }) => (
                  <li key={m.clave} className="text-[13px]" title={m.ayuda}>
                    <div className="flex items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="min-w-0 text-white/85">
                        {m.nombre}
                        {etiquetaFuente(m)}
                      </span>
                      <span className="shrink-0 tabular-nums text-[12px] font-semibold">
                        <span style={{ color: ROSA }}>p{Math.round(mio.p)}</span> <span className="text-white/40">→</span> <span style={{ color: COLORES[0] }}>p{Math.round(suyo.p)}</span>
                      </span>
                    </div>
                    <p className="text-[12px] text-white/60">
                      <b style={{ color: ROSA }}>{mio.base}</b> frente a <b style={{ color: COLORES[0] }}>{suyo.base}</b>
                      {m.pct ? "" : " · por 90′"}
                      {m.mejorAlto ? "" : " (menos es mejor)"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {leGana.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/20 p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/55">
                Donde <span style={{ color: ROSA }}>{nombreCorto}</span> ya está por delante
              </p>
              <p className="mt-0.5 text-[11px] text-white/45">Percentil de él frente al de {primero.nombre.split(" ").slice(-1)[0]}, cada uno frente a {deLaVara === "de élite de cada fuente" ? "la élite de su fuente" : `los ${deLaVara}`}.</p>
              <ul className="mt-1.5 space-y-1.5">
                {leGana.map(({ m, mio, suyo }) => (
                  <li key={m.clave} className="text-[13px]" title={m.ayuda}>
                    <div className="flex items-baseline justify-between gap-x-3 gap-y-0.5">
                      <span className="min-w-0 text-white/85">
                        {m.nombre}
                        {etiquetaFuente(m)}
                      </span>
                      <span className="shrink-0 tabular-nums text-[12px] font-semibold">
                        <span style={{ color: ROSA }}>p{Math.round(mio.p)}</span> <span className="text-white/40">frente a</span> <span style={{ color: COLORES[0] }}>p{Math.round(suyo.p)}</span>
                      </span>
                    </div>
                    <p className="text-[12px] text-white/60">
                      <b style={{ color: ROSA }}>{mio.base}</b> frente a <b style={{ color: COLORES[0] }}>{suyo.base}</b>
                      {m.pct ? "" : " · por 90′"}
                      {m.mejorAlto ? "" : " (menos es mejor)"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
