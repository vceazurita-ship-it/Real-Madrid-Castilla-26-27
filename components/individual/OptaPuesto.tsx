"use client";

/*
| OPTA · FRENTE A SU PUESTO (09/11/2026)
|
| Bloque de «Área de mejora». Lo de Wyscout sigue arriba; esto se suma con su
| fuente escrita: los percentiles del jugador contra los de su puesto, por 90′
| salvo los porcentajes.
|
| Puntos fuertes y a mejorar: uno por grupo de métricas, y sólo lo que tiene
| volumen para juzgarse (la misma regla que con Wyscout: una acción que ni la
| mediana del puesto haría 10 veces en sus minutos no cuenta; un porcentaje
| de menos de 15 intentos tampoco).
|
| Si Opta no le tiene, el bloque no se pinta.
|
| 27/11/2026: su RADIOGRAFÍA de Opta (la misma pizza que la de Wyscout) y el
| MAPA de su puesto (dos ejes por puesto, cada uno la media de percentiles de
| sus grupos).
|
| 30/11/2026 (el analista: «comparativas con jugadores de Premier, Liga
| española, Serie A, liga francesa y Champions como hacemos con Wyscout… que
| esté más claro cómo comparamos… una comparativa general y otras más
| específicas por fases del juego que con un clic se puedan cambiar»):
| - «Comparar con»: Primera RFEF (los dos grupos, 270′) o una de las cinco de
|   élite de Opta (`opta:elite-jugadores:<liga>`, scripts/opta-elite-jugadores.mjs:
|   450′ en las ligas, 270′ en la Champions). SUS cifras son siempre las de
|   Primera RFEF: se colocan entre las de los de su puesto de esa liga.
| - «Fase del juego»: general (todo) o finalizar, crear, construir, defender
|   (y portería para el portero). Cambia los puntos fuertes y a mejorar, la
|   radiografía (en una fase, todas las métricas con volumen de esa fase) y
|   las barras. El mapa de dos ejes sólo en la general.
| - «Ahora: …» dice con el número delante contra quién y con qué minutos, y
|   un ejemplo con su propio dato.
*/

import type { PartidoElegido } from "@/components/individual/DatosDePartido";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3 } from "lucide-react";

import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { MapaDosEjes, type PuntoMapa } from "@/components/data/visual/MapaDosEjes";
import { ComoComparamos, Pastillas, percentilEnPalabras } from "@/components/individual/CompararCon";

import { corrigeNombre } from "@/lib/opta-directo-mapas";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, num, percentil, traeOpta, type TablaOpta } from "@/lib/opta";
import {
  GRUPOS_FICHA,
  NOMBRE_PUESTO,
  casaOpta,
  metricasDelPuesto,
  puestoOpta,
  textoFicha,
  valorFicha,
  type FilaOpta,
  type MetricaFicha,
  type PuestoOpta,
} from "@/lib/opta-ficha";

const MINUTOS_OPTA = 270;
const VOLUMEN_MIN = 10;
const INTENTOS_MIN = 15;

const VERDE = "#1B9E77";
const ORO = "#D8B45A";
const ROJO = "#E5484D";

const colorDe = (p: number) => (p >= 66 ? VERDE : p >= 40 ? ORO : ROJO);

/* ---------------- con quién ---------------- */

type Vara = "rfef" | "laliga" | "premier" | "serie-a" | "ligue-1" | "champions";
const VARAS: { clave: Vara; nombre: string; de: string; doc: string; minimo: number }[] = [
  { clave: "rfef", nombre: "Primera RFEF", de: "de los dos grupos de Primera RFEF", doc: DOCS_OPTA.jugadores, minimo: MINUTOS_OPTA },
  { clave: "laliga", nombre: "LaLiga", de: "de LaLiga", doc: "opta:elite-jugadores:laliga", minimo: 450 },
  { clave: "premier", nombre: "Premier", de: "de la Premier League", doc: "opta:elite-jugadores:premier", minimo: 450 },
  { clave: "serie-a", nombre: "Serie A", de: "de la Serie A", doc: "opta:elite-jugadores:serie-a", minimo: 450 },
  { clave: "ligue-1", nombre: "Ligue 1", de: "de la Ligue 1", doc: "opta:elite-jugadores:ligue-1", minimo: 450 },
  { clave: "champions", nombre: "Champions", de: "de la Champions League", doc: "opta:elite-jugadores:champions", minimo: 270 },
];

/* ---------------- qué se mira ---------------- */

type Fase = "general" | "finalizar" | "crear" | "construir" | "defender" | "porteria";
const FASES: { clave: Fase; nombre: string; grupos: readonly string[]; titulo: string }[] = [
  { clave: "general", nombre: "General", grupos: GRUPOS_FICHA, titulo: "Todas las métricas de su puesto" },
  { clave: "finalizar", nombre: "Finalizar", grupos: ["Gol"], titulo: "Goles, xG, remates y toques en el área rival" },
  { clave: "crear", nombre: "Crear y desequilibrar", grupos: ["Creación", "Centros y regate"], titulo: "Ocasiones, pases clave, asistencias, centros y regates" },
  { clave: "construir", nombre: "Construir y cuidar el balón", grupos: ["Circulación", "Pérdidas y faltas"], titulo: "Pases, toques, balones largos, pérdidas y faltas" },
  { clave: "defender", nombre: "Defender y duelos", grupos: ["Defensa", "Duelos"], titulo: "Recuperaciones, entradas, intercepciones, despejes y duelos" },
  { clave: "porteria", nombre: "Portería", grupos: ["Portería"], titulo: "Paradas, goles recibidos y salidas" },
];

/* Los dos ejes del mapa de cada puesto: grupos de métricas de Opta (media de sus percentiles). */
const EJES_OPTA: Partial<Record<PuestoOpta, { x: string; y: string; gx: string[]; gy: string[]; rotulos: { ambos: string; soloX: string; soloY: string; nada: string; nadaCorto: string } }>> = {
  CEN: { x: "Defender", y: "Sacar el balón", gx: ["Defensa", "Duelos"], gy: ["Circulación"], rotulos: { ambos: "COMPLETOS", soloX: "DEFENSORES", soloY: "CONSTRUCTORES", nada: "POR DEBAJO EN LAS DOS", nadaCorto: "POR DEBAJO" } },
  LAT: { x: "Defender", y: "Aportar arriba", gx: ["Defensa", "Duelos"], gy: ["Centros y regate", "Creación"], rotulos: { ambos: "COMPLETOS", soloX: "DEFENSIVOS", soloY: "OFENSIVOS", nada: "POR DEBAJO EN LAS DOS", nadaCorto: "POR DEBAJO" } },
  MED: { x: "Recuperar", y: "Crear y circular", gx: ["Defensa", "Duelos"], gy: ["Circulación", "Creación"], rotulos: { ambos: "COMPLETOS", soloX: "DESTRUCTORES", soloY: "CREADORES", nada: "POR DEBAJO EN LAS DOS", nadaCorto: "POR DEBAJO" } },
  BAN: { x: "Creación", y: "Gol", gx: ["Creación", "Centros y regate"], gy: ["Gol"], rotulos: { ambos: "COMPLETOS", soloX: "CREADORES", soloY: "FINALIZADORES", nada: "POR DEBAJO EN LAS DOS", nadaCorto: "POR DEBAJO" } },
  DEL: { x: "Juego", y: "Gol", gx: ["Creación", "Circulación", "Duelos"], gy: ["Gol"], rotulos: { ambos: "COMPLETOS", soloX: "ASOCIATIVOS", soloY: "REMATADORES", nada: "POR DEBAJO EN LAS DOS", nadaCorto: "POR DEBAJO" } },
};
/* En la pizza: con balón a la derecha, sin balón a la izquierda. */
const CON_BALON = new Set(["Gol", "Creación", "Circulación", "Centros y regate", "Portería"]);

type Linea = { m: MetricaFicha; valor: number; mediana: number | null; p: number; juzgable: boolean; puesto: number; de: number };

function medianaDe(xs: number[]) {
  if (!xs.length) return null;
  const o = [...xs].sort((a, b) => a - b);
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2;
}

function Tarjeta({ l, bien, quienes }: { l: Linea; bien: boolean; quienes: string }) {
  return (
    <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-white/90">
        {bien ? <ArrowUpRight size={14} style={{ color: VERDE }} /> : <ArrowDownRight size={14} style={{ color: ROJO }} />}
        {l.m.nombre}
        {!l.m.mejorAlto && <span className="text-[10px] font-normal text-white/45">(menos es mejor)</span>}
      </p>
      <p className="mt-1 text-[12px] text-white/60">
        <b className="tabular-nums" style={{ color: colorDe(l.p) }}>p{l.p}</b> · {l.puesto}º de {l.de} · él: {textoFicha(l.m, l.valor)}
        {l.m.modo !== "pct" ? " por 90′" : ""}
        {l.mediana != null ? ` · la mediana de los ${quienes}: ${textoFicha(l.m, l.mediana)}` : ""}
      </p>
    </li>
  );
}

export function OptaPuesto({ nombre, apodo, partido = null }: { nombre: string; apodo?: string; partido?: PartidoElegido | null }) {
  const [tabla, setTabla] = useState<TablaOpta | null>(null);
  const [todas, setTodas] = useState(false);
  const [vara, setVara] = useState<Vara>("rfef");
  const [fase, setFase] = useState<Fase>("general");
  /* Las tablas de élite, según se piden (cada una ~100-160 KB): sin entrada = cargando, «falta» = aún no bajada. */
  const [elite, setElite] = useState<Partial<Record<Vara, TablaOpta | "falta">>>({});

  useEffect(() => {
    let vivo = true;
    void traeOpta(DOCS_OPTA.jugadores).then((t) => {
      if (vivo && t?.filas?.length) setTabla(t);
    });
    return () => {
      vivo = false;
    };
  }, []);

  /* Cada liga se pide una vez, al elegirla (sin dato = cargando). */
  const pedidas = useRef(new Set<Vara>());
  useEffect(() => {
    if (vara === "rfef" || pedidas.current.has(vara)) return;
    pedidas.current.add(vara);
    const doc = VARAS.find((v) => v.clave === vara)!.doc;
    void traeOpta(doc).then((t) => setElite((e) => ({ ...e, [vara]: t?.filas?.length ? t : "falta" })));
  }, [vara]);

  const tablaVara = vara === "rfef" ? tabla : elite[vara];
  const datosVara = VARAS.find((v) => v.clave === vara)!;
  const datosFase = FASES.find((f) => f.clave === fase)!;

  const analisis = useMemo(() => {
    const filas = aObjetos(tabla) as FilaOpta[];
    if (!filas.length) return null;

    const nuestros = filas.filter((f) => f.teamId === CASTILLA_OPTA);
    const yo = casaOpta(nombre, apodo, nuestros);
    if (!yo) return null;

    const puesto = puestoOpta(yo.puesto);
    /* 05/12/2026: con un partido elegido arriba («Datos de»), sus cifras de ese partido; la población, la de siempre. */
    const fuente: FilaOpta = partido ? ({ ...partido.fila, jugador: yo.jugador, playerId: yo.playerId, equipo: yo.equipo, Age: yo.Age, puesto: yo.puesto, teamId: yo.teamId } as FilaOpta) : yo;
    const minutos = partido ? partido.min : (num(yo.Min) ?? 0);
    if (!puesto) return null;
    if (!partido && minutos < MINUTOS_OPTA) return { corto: true as const, minutos, jugador: String(yo.jugador ?? "") };

    /* Con quién: los de su puesto en la vara elegida, con sus minutos mínimos. */
    if (!tablaVara || tablaVara === "falta") return { corto: false as const, cargando: true as const, falta: tablaVara === "falta", jugador: String(yo.jugador ?? ""), puesto, minutos };
    const filasVara = vara === "rfef" ? filas : (aObjetos(tablaVara) as FilaOpta[]);
    const pares = filasVara.filter((f) => (num(f.Min) ?? 0) >= datosVara.minimo && puestoOpta(f.puesto) === puesto);

    /* Las métricas de su puesto; en una fase, sólo las de sus grupos. */
    const enFase = (m: MetricaFicha) => datosFase.grupos.includes(m.grupo);
    const lineas: Linea[] = [];
    for (const m of metricasDelPuesto(puesto)) {
      const valor = valorFicha(m, fuente);
      if (valor == null) continue;
      const muestra = pares.map((f) => valorFicha(m, f)).filter((v): v is number => v != null);
      if (muestra.length < 10) continue;
      const p = percentil(valor, muestra, !m.mejorAlto);
      if (p == null) continue;
      const mediana = medianaDe(muestra);

      /* ¿Se puede juzgar? Volumen en SUS minutos. */
      let juzgable = true;
      if (m.modo === "p90") juzgable = (Math.max(mediana ?? 0, valor) * minutos) / 90 >= VOLUMEN_MIN;
      if (m.modo === "pct" && m.base) juzgable = (num(fuente[m.base]) ?? 0) >= INTENTOS_MIN;
      else if (m.modo === "pct" && m.intentos) juzgable = (m.intentos(fuente) ?? 0) >= INTENTOS_MIN;
      /* Con un partido (05/12/2026): un porcentaje necesita saber de cuántos intentos sale y que sean 5 o más; si no, «100 %» puede ser 1 de 1. */
      if (partido && m.modo === "pct") {
        const n = m.base ? num(fuente[m.base]) : m.intentos ? m.intentos(fuente) : null;
        juzgable = n != null && n >= 5;
      }

      const mejores = muestra.filter((v) => (m.mejorAlto ? v > valor : v < valor)).length;
      lineas.push({ m, valor, mediana, p, juzgable, puesto: mejores + 1, de: muestra.length });
    }
    /* Las fases que tienen algo que enseñar (para apagar las pastillas vacías). */
    const fasesConDatos = new Set(FASES.filter((f) => lineas.some((l) => l.juzgable && f.grupos.includes(l.m.grupo))).map((f) => f.clave));
    const deFase = lineas.filter((l) => enFase(l.m));
    const juzgables = deFase.filter((l) => l.juzgable).sort((a, b) => b.p - a.p);

    /* La radiografía: en la general, dos por grupo como mucho; en una fase, todas las de la fase con volumen (hasta 12). */
    const cunas: CunaPercentil[] = [];
    for (const g of GRUPOS_FICHA) {
      if (!datosFase.grupos.includes(g)) continue;
      const delGrupo = deFase.filter((l) => l.juzgable && l.m.grupo === g).slice(0, fase === "general" ? 2 : 8);
      for (const l of delGrupo) cunas.push({ nombre: l.m.nombre + (l.m.mejorAlto ? "" : " ↓"), valor: textoFicha(l.m, l.valor), percentil: l.p, lado: CON_BALON.has(g) ? "con" : "sin", ayuda: `${l.puesto}º de ${l.de}` });
    }

    /* El mapa de su puesto (sólo en la general): cada uno, la media de sus percentiles por grupo en cada eje, contra los mismos. */
    const ejes = EJES_OPTA[puesto];
    let mapa: { puntos: PuntoMapa[]; ejes: NonNullable<typeof ejes> } | null = null;
    if (fase === "general" && ejes && pares.length >= 10) {
      const metricas = metricasDelPuesto(puesto).filter((m) => ejes.gx.includes(m.grupo) || ejes.gy.includes(m.grupo));
      const muestras = new Map(metricas.map((m) => [m.a, pares.map((f) => valorFicha(m, f)).filter((v): v is number => v != null)]));
      const ejeDe = (f: FilaOpta, gs: string[]) => {
        const ps: number[] = [];
        for (const m of metricas) {
          if (!gs.includes(m.grupo)) continue;
          const v = valorFicha(m, f);
          const mu = muestras.get(m.a) ?? [];
          if (v == null || mu.length < 10) continue;
          const p = percentil(v, mu, !m.mejorAlto);
          if (p != null) ps.push(p);
        }
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null;
      };
      const conEl = [...pares.filter((f) => f !== yo), fuente];
      const crudos = conEl
        .map((f) => ({ f, x: ejeDe(f, ejes.gx), y: ejeDe(f, ejes.gy) }))
        .filter((c): c is { f: FilaOpta; x: number; y: number } => c.x != null && c.y != null);
      /* Re-escalado a percentil dentro del mapa (como el de Wyscout). */
      const rango = (xs: number[]) => (v: number) => (xs.filter((o) => o < v).length / Math.max(1, xs.length - 1)) * 100;
      const rx = rango(crudos.map((c) => c.x)), ry = rango(crudos.map((c) => c.y));
      mapa = {
        ejes,
        puntos: crudos.map((c) => ({
          id: String(c.f.playerId ?? c.f.jugador),
          /* 06/12/2026 (expertos r2): «Ávaro Leiva» es errata de Opta. */
          nombre: corrigeNombre(String(c.f.jugador ?? "")),
          x: rx(c.x),
          y: ry(c.y),
          propio: c.f === fuente || (vara === "rfef" && c.f.teamId === CASTILLA_OPTA),
          detalle: `${String(c.f.equipo ?? "").replace(/^Real Madrid II$/i, "Real Madrid Castilla")} · ${num(c.f.Age) ?? "?"} años · ${num(c.f.Min) ?? 0}′`,
        })),
      };
    }
    const unoPorGrupo = (xs: Linea[]) => (fase === "general" ? xs.filter((l, i) => xs.findIndex((o) => o.m.grupo === l.m.grupo) === i) : xs);

    return {
      corto: false as const,
      cargando: false as const,
      jugador: String(yo.jugador ?? ""),
      puesto,
      minutos,
      n: pares.length,
      lineas: deFase,
      fasesConDatos,
      cunas,
      mapa,
      fuertes: unoPorGrupo(juzgables).filter((l) => l.p >= 60).slice(0, 3),
      mejora: unoPorGrupo([...juzgables].reverse()).filter((l) => l.p < 40).slice(0, 3),
      indice: juzgables.length ? Math.round(juzgables.reduce((s, l) => s + l.p, 0) / juzgables.length) : null,
    };
  }, [tabla, tablaVara, vara, datosVara, datosFase, fase, nombre, apodo, partido]);

  if (!analisis) return null;

  if (analisis.corto) {
    return (
      <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/60">
        <b className="text-white/80">Opta · Primera RFEF:</b> lleva {analisis.minutos}′; se compara con su puesto en cuanto sume {MINUTOS_OPTA}′.
      </p>
    );
  }

  const pz = NOMBRE_PUESTO[analisis.puesto];
  const quienes = `${pz.varios} ${datosVara.de}`;
  const esElite = vara !== "rfef";

  const selectores = (
    <div className="mb-3 space-y-2">
      <Pastillas
        rotulo="Comparar con"
        opciones={VARAS.map((v) => ({ clave: v.clave, nombre: v.nombre, titulo: `Los ${pz.varios} ${v.de} con ${v.minimo}′ o más esta temporada` }))}
        valor={vara}
        onCambio={setVara}
      />
      <Pastillas
        rotulo="Fase del juego"
        acento="#22D3EE"
        opciones={FASES.filter((f) => f.clave !== "porteria" || analisis.puesto === "POR").map((f) => ({
          clave: f.clave,
          nombre: f.nombre,
          titulo: f.titulo,
          apagada: !analisis.cargando && !analisis.fasesConDatos.has(f.clave),
        }))}
        valor={fase}
        onCambio={setFase}
      />
    </div>
  );

  /* 05/12/2026 (expertos): la población en el título, con el mismo formato que los bloques de Wyscout. */
  const nPob = "n" in analisis && typeof analisis.n === "number" ? analisis.n : null;
  const cabecera = (
    <h4 className="flex items-start gap-2 text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">
      <BarChart3 size={15} className="mt-0.5 shrink-0" />
      <span>
        Opta · frente a su puesto{" "}
        {nPob != null && (
          <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">
            · frente a {nPob} {esElite ? `de ${datosVara.nombre === "Champions" ? "la Champions" : datosVara.nombre}` : "de Primera RFEF"} (Opta)
          </span>
        )}
      </span>
    </h4>
  );

  if (analisis.cargando) {
    return (
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        {cabecera}
        <div className="mt-2">{selectores}</div>
        <p className="rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-[13px] text-white/65" role="status">
          {analisis.falta
            ? `Aún no están bajados los jugadores ${datosVara.de} de Opta (los baja el ordenador del club con scripts/opta-elite-jugadores.mjs).`
            : `Leyendo los ${pz.varios} ${datosVara.de}…`}
        </p>
      </section>
    );
  }

  const grupos = GRUPOS_FICHA.filter((g) => datosFase.grupos.includes(g))
    .map((g) => ({ g, ls: analisis.lineas.filter((l) => l.m.grupo === g && (todas || l.juzgable)) }))
    .filter((x) => x.ls.length);
  const ejemplo = analisis.fuertes[0] ?? analisis.mejora[0] ?? analisis.lineas.find((l) => l.juzgable);

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      {cabecera}
      <div className="mt-2">{selectores}</div>

      {/* 05/12/2026 (expertos): «Cómo se lee», plegado; a la vista, sus puntos fuertes y lo que tiene que mejorar. */}
      <details className="text-[12px]">
        <summary className="cursor-pointer text-white/65">
          Cómo se lee · {partido ? `${partido.corto}, ` : ""}{analisis.minutos}′ en Opta, por 90′
        </summary>
        <div className="mt-1.5">
      <ComoComparamos
        ahora={
          <>
            {partido ? (
              <>
                sus cifras de <b className="text-white">{partido.corto}</b> ({analisis.jugador}, {analisis.minutos}′{partido.corta ? ", muestra corta" : ""}) colocadas
              </>
            ) : (
              <>sus cifras de Primera RFEF esta temporada ({analisis.jugador}, {analisis.minutos}′) colocadas</>
            )} entre las de los <b className="text-white">{analisis.n} {quienes}</b> con {datosVara.minimo}′ o más
            {fase !== "general" ? <>, sólo en <b className="text-white">{datosFase.nombre.toLowerCase()}</b> ({datosFase.titulo.toLowerCase()})</> : partido ? `, en las ${analisis.lineas.length} métricas de su puesto que Opta da de cada partido (el resto sólo existe por temporada)` : ", en todas las métricas de su puesto"}. Todo por 90′ salvo los porcentajes. Percentil medio:{" "}
            <b className="tabular-nums" style={{ color: analisis.indice != null ? colorDe(analisis.indice) : undefined }}>{analisis.indice ?? "—"}</b> (50 = justo en la mitad).
            {partido ? " Un partido suelto contra temporadas enteras cae a los extremos: un buen partido sale cerca de 100 y uno flojo cerca de 0. Sirve para ver en qué destacó ese día, no para su nivel." : ""}
          </>
        }
        ejemplo={
          ejemplo ? (
            <>
              «{ejemplo.m.nombre}» <b style={{ color: colorDe(ejemplo.p) }}>p{ejemplo.p}</b> quiere decir que {percentilEnPalabras(ejemplo.p, quienes, !ejemplo.m.mejorAlto)}; es el {ejemplo.puesto}º de {ejemplo.de}.
            </>
          ) : undefined
        }
        nota={
          esElite
            ? `Ojo: sus números son de Primera RFEF y los de ellos, de su liga. Esto dice dónde caerían sus cifras allí, no que fuera a hacer lo mismo contra rivales de ese nivel.${vara === "champions" ? " En la Champions cuentan sólo sus partidos de Champions (con las previas)." : ""}`
            : "Por 90′: sus acciones entre sus minutos, por 90, para que quien juega mucho y quien juega poco se comparen igual. Una métrica con muy pocas acciones en sus minutos sale como «poco volumen» y no cuenta."
        }
      />
        </div>
      </details>

      {(analisis.fuertes.length > 0 || analisis.mejora.length > 0) && (
        <div className="mb-4 mt-4 grid gap-3 md:grid-cols-2">
          {analisis.fuertes.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: VERDE }}>Puntos fuertes{fase !== "general" ? ` · ${datosFase.nombre.toLowerCase()}` : ""}</p>
              <ul className="space-y-2">{analisis.fuertes.map((l) => <Tarjeta key={l.m.a} l={l} bien quienes={quienes} />)}</ul>
            </div>
          )}
          {analisis.mejora.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: ROJO }}>A mejorar{fase !== "general" ? ` · ${datosFase.nombre.toLowerCase()}` : ""}</p>
              <ul className="space-y-2">{analisis.mejora.map((l) => <Tarjeta key={l.m.a} l={l} bien={false} quienes={quienes} />)}</ul>
            </div>
          )}
        </div>
      )}
      {analisis.fuertes.length === 0 && analisis.mejora.length === 0 && (
        <p className="mb-4 mt-4 text-[12px] text-white/60">Nada por encima del percentil 60 ni por debajo del 40 en esta fase: está en la zona media de los {quienes}.</p>
      )}

      {analisis.cunas.length >= 5 && (
        <div className="mb-4">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
            Su radiografía en Opta{fase !== "general" ? ` · ${datosFase.nombre.toLowerCase()}` : ""} · percentil frente a los {analisis.n} {quienes}
          </p>
          <RadiografiaPercentiles cunas={analisis.cunas} acento={ORO} />
        </div>
      )}

      {analisis.mapa && (
        <div className="mb-4">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
            {analisis.mapa.ejes.x} frente a {analisis.mapa.ejes.y.toLowerCase()} · él y los {analisis.mapa.puntos.length - 1} {quienes}
          </p>
          <MapaDosEjes puntos={analisis.mapa.puntos} ejeX={analisis.mapa.ejes.x} ejeY={analisis.mapa.ejes.y} rotulos={analisis.mapa.ejes.rotulos} />
          <p className="mt-1 text-[11px] text-white/45">
            Cada eje es la media de sus percentiles en {analisis.mapa.ejes.gx.join(", ").toLowerCase()} (horizontal) y {analisis.mapa.ejes.gy.join(", ").toLowerCase()} (vertical), re-escalada dentro del mapa. En dorado, {esElite ? "él" : "los del Castilla"}.
          </p>
        </div>
      )}

      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
        {grupos.map(({ g, ls }) => (
          <div key={g} className="min-w-0">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">{g}</p>
            <ul className="space-y-1.5">
              {ls.map((l) => (
                <li key={l.m.a} className="text-[12px]" title={`${l.puesto}º de ${l.de}${l.mediana != null ? ` · mediana de los ${quienes}: ${textoFicha(l.m, l.mediana)}` : ""}${l.juzgable ? "" : " · poco volumen: tendencia"}`}>
                  <div className="mb-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 text-white/80">
                      {l.m.nombre}
                      {!l.m.mejorAlto && <span className="ml-1 text-[10px] text-white/40">(menos es mejor)</span>}
                      {!l.juzgable && <span className="ml-1 text-[10px] text-white/40">(poco volumen)</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-white/60">
                      {textoFicha(l.m, l.valor)}
                      {l.mediana != null && <span className="text-white/40"> · med. {textoFicha(l.m, l.mediana)}</span>} · <b style={{ color: l.juzgable ? colorDe(l.p) : undefined }}>p{l.p}</b>
                    </span>
                  </div>
                  <span className="relative block h-2 rounded-full bg-white/10">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-white/40" />
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${l.p}%`, background: l.juzgable ? colorDe(l.p) : "rgb(var(--rmcf-ink-rgb) / 0.3)" }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/45">En cada barra: su cifra, «med.» la mediana de los {quienes} y su percentil; la raya del medio es el 50.</p>

      {analisis.lineas.some((l) => !l.juzgable) && (
        <button type="button" onClick={() => setTodas(!todas)} className="mt-3 text-[12px] font-semibold text-[#D8B45A] underline underline-offset-2">
          {todas ? "Sólo las métricas con volumen" : `Ver también las ${analisis.lineas.filter((l) => !l.juzgable).length} de poco volumen`}
        </button>
      )}
    </section>
  );
}
