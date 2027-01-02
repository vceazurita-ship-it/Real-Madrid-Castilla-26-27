"use client";

/**
 * SIN BALÓN · ¿PASES QUE AVANZAN O PASES ESTÉRILES? (Cómo juega, 02/01/2027,
 * idea de X). Un plano de su liga: pases que concede cada equipo por partido (X)
 * y cuántos de cada 100 son progresivos (Y). El rival, en azul; el Castilla, en
 * oro y con sus propios pases. Debajo, por qué carril le progresan y cuántas de
 * esas posesiones pisan el área, frente a la mediana de la liga.
 *
 * Datos: `opta:equipos`, `opta:directo:archivo` y `opta:directo:<partido>` de
 * los últimos 8 partidos de cada equipo, los mismos documentos que «Cómo
 * progresa» (misma caché). Cuentas en `lib/rivals/pases-que-concede.ts`.
 */

import { useCallback, useMemo, useState } from "react";

import { COMPARADO, ORO, tinta } from "@/components/data/graficas";
import { nombreCorto, useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, useEscudosVisibles, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos } from "@/lib/opta-directo-mapas";
import { casaEquipo } from "@/lib/opta-eventos";
import { CARRILES, cuentaPases, leeConcede, MIN_PARTIDOS, MIN_POSESIONES, PARTIDOS_FIRME, type Carril, type LecturaConcede, type PuntoConcede } from "@/lib/rivals/pases-que-concede";
import { MAX_PARTIDOS, ultimosDe, Y_DENTRO } from "@/lib/rivals/progresion-rival";

const ID = "x-idea-2139071450673770570-1";
const TITULO = "¿Pases que avanzan o pases estériles?";

type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };
type DocDirecto = { eventos?: TablaOpta };
type Equipo = { teamId: string; nombre: string };
type Punto = PuntoConcede & { nombre: string };

const pct = (v: number) => `${Math.round(v * 100)} %`;
const dec = (v: number) => v.toFixed(1).replace(".", ",");

export function PasesQueConcede({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

/** Sin nada que pintar: una línea con el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ children }: { children: string }) {
  if (!anclaPedida(ID)) return null;
  return (
    <p id={ID} className="mb-6 scroll-mt-28 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-[13px] text-white/60">
      {TITULO} {children}
    </p>
  );
}

/** Qué equipos son su liga (los que se cruzan con él en el archivo) y qué partidos hay que leer. */
function Indice({ equipo }: { equipo: string }) {
  const { docs: [tEquipos, archivo], cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const partidos = archivo.partidos.filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p));

    const liga = new Set(equipos.filter((e) => e.teamId === rivalId).map((e) => e.equipo));
    for (let vuelta = 0; vuelta < 3; vuelta++)
      for (const p of partidos) {
        const [a, b] = p.equipos ?? [];
        if (liga.has(a) || liga.has(b)) liga.add(a).add(b);
      }

    const ids = new Set<string>();
    const miembros: Equipo[] = [];
    for (const e of equipos) {
      const nuestro = e.teamId === CASTILLA_OPTA;
      if (!e.teamId || (!nuestro && !liga.has(e.equipo))) continue;
      miembros.push({ teamId: e.teamId, nombre: nuestro ? NOMBRE_CASTILLA : e.equipo });
      partidos
        .filter((p) => (p.equipos ?? []).includes(e.equipo))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
        .slice(0, MAX_PARTIDOS)
        .forEach((p) => ids.add(String(p.partido)));
    }
    if (miembros.length < 5 || !ids.size) return null;
    return { rivalId, miembros, ids: [...ids], fechas: new Map(partidos.map((p) => [String(p.partido), String(p.fecha ?? "")])) };
  }, [tEquipos, archivo, equipo]);

  if (cargando) return <SinDato>Leyendo los partidos de su liga en Opta…</SinDato>;
  if (!plan) return <SinDato>Este rival no tiene partidos de liga en los datos de Opta.</SinDato>;
  return <Contenido {...plan} />;
}

function Contenido({ rivalId, miembros, ids, fechas }: { rivalId: string; miembros: Equipo[]; ids: string[]; fechas: Map<string, string> }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));

  const datos = useMemo(() => {
    if (cargando) return null;
    const partidos = docs
      .map((d, i) => ({ partido: ids[i], fecha: fechas.get(ids[i]) ?? "", eventos: leeEventos(d?.eventos) }))
      .filter((p) => p.eventos.length > 0);
    const puntos: Punto[] = [];
    let castilla: Punto | null = null;
    for (const m of miembros) {
      const nuestro = m.teamId === CASTILLA_OPTA;
      const p = cuentaPases(ultimosDe(partidos, m.teamId, MAX_PARTIDOS), m.teamId, nuestro ? "hace" : "concede");
      if (!p || (p.partidos < MIN_PARTIDOS && m.teamId !== rivalId)) continue;
      if (nuestro) castilla = { ...p, nombre: m.nombre };
      else puntos.push({ ...p, nombre: m.nombre });
    }
    const rival = puntos.find((p) => p.teamId === rivalId);
    return rival && puntos.length >= 4 ? { puntos, castilla, rival, lectura: leeConcede(rival, puntos) } : null;
    // `docs` es nuevo en cada pintada: bastan los ids y si siguen llegando (misma caché de useDocsOpta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, fechas, miembros, rivalId, cargando]);

  if (cargando)
    return (
      <Bloque id={ID} className="mb-6" titulo={TITULO}>
        <p className="text-sm text-white/60">Leyendo el evento a evento de {ids.length} partidos de la liga…</p>
      </Bloque>
    );
  if (!datos) return <SinDato>Opta no tiene el evento a evento suficiente de este rival o de su liga.</SinDato>;

  const { puntos, castilla, rival, lectura } = datos;
  const puesto = (k: "x" | "y") => puntos.filter((p) => p[k] > rival[k]).length + 1;
  const mejor = lectura.mejor;

  return (
    <Bloque
      id={ID}
      className="mb-6"
      titulo={`${TITULO} · lo que deja progresar`}
      frase={`${lectura.titular}: ${dec(rival.y)} de cada 100 pases progresan (liga ${dec(lectura.medY)})`}
      info={
        <>
          Opta, últimos {MAX_PARTIDOS} partidos de cada equipo. Pases completados que le dan sus contrarios, sin saques de banda, de puerta ni córners. Progresivo: acerca el balón a la
          portería al menos un 25 % y no se queda en campo propio. Se cuenta el avance del balón, no los rivales superados: Opta no da dónde están los defensores. Carril: donde acaba el
          pase, visto por quien ataca (centro, y {Y_DENTRO.y0}-{Y_DENTRO.y1} de Opta). «Pisan el área»: de las posesiones con un pase progresivo en ese carril, las que entran en el área con
          ese pase o después. Liga: la mediana de los equipos del plano, sin el Castilla, que sale con los pases que da y no con los que concede.
        </>
      }
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Pastilla color={COMPARADO}>{`${Math.round(rival.x)} pases por partido · ${puesto("x")}.º de ${puntos.length} que más cede`}</Pastilla>
        <Pastilla color={COMPARADO}>{`progresan ${dec(rival.y)} de 100 · ${puesto("y")}.º que más`}</Pastilla>
        {rival.partidos < PARTIDOS_FIRME && <Pastilla color={ESTADO.neutro}>{`tendencia: ${rival.partidos} ${rival.partidos === 1 ? "partido" : "partidos"}`}</Pastilla>}
      </div>

      <Plano puntos={puntos} castilla={castilla} rival={rival} lectura={lectura} />

      <p className="mt-5 text-sm font-semibold leading-6 text-white/85">
        {mejor
          ? `${mejor === "centro" ? "Por el centro" : `Por nuestra ${mejor}`}, el ${pct(rival.carril[mejor].area!)} de las posesiones que le progresan pisa el área (liga ${pct(lectura.liga[mejor].area!)}): ahí conviene hacerlo.`
          : "Por carriles, ninguno acaba en el área claramente más que en la liga."}
      </p>
      <Carriles rival={rival} lectura={lectura} />
    </Bloque>
  );
}

/* ------------------------------ el plano ------------------------------ */

const M = { izq: 38, der: 12, arriba: 24, abajo: 42 };
const LADO = 18;

/** El ancho real de la caja: el texto del gráfico no encoge en el móvil. */
function useAncho() {
  const [ancho, setAncho] = useState(0);
  const caja = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setAncho(Math.round(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { caja, ancho: ancho > 0 ? Math.max(260, ancho) : 680 };
}

function rango(v: number[]): [number, number] {
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const aire = (hi - lo || 1) * 0.12;
  return [Math.max(0, lo - aire), hi + aire];
}

function Plano({ puntos, castilla, rival, lectura }: { puntos: Punto[]; castilla: Punto | null; rival: Punto; lectura: LecturaConcede }) {
  const { caja, ancho: W } = useAncho();
  const H = W < 480 ? 320 : 360;
  const [modo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();

  const todos = castilla ? [...puntos, castilla] : puntos;
  const [xLo, xHi] = rango(todos.map((p) => p.x));
  const [yLo, yHi] = rango(todos.map((p) => p.y));
  const xDe = (v: number) => M.izq + ((v - xLo) / (xHi - xLo)) * (W - M.izq - M.der);
  const yDe = (v: number) => M.arriba + (1 - (v - yLo) / (yHi - yLo)) * (H - M.arriba - M.abajo);

  const color = (p: Punto) => (p === rival ? COMPARADO : p === castilla ? ORO : null);
  /* Los dos implicados llevan escudo aunque los demás no. */
  const escudo = (p: Punto) => (modo !== "nombre" && (conEscudos || color(p)) ? escudoDe(p.nombre) : null);
  const radio = (p: Punto) => (color(p) ? (escudo(p) ? 14 : 7) : escudo(p) ? LADO / 2 + 1 : 5);
  const rotulo = (p: Punto) => (p === castilla ? "Castilla, con balón" : nombreCorto(p.nombre));
  const titulo = (p: Punto) =>
    `${p === castilla ? "Castilla, los pases que da" : `Lo que concede ${p.nombre}`}: ${Math.round(p.x)} pases por partido, ${dec(p.y)} de cada 100 progresivos (${p.partidos} partidos)`;

  /* El rival y el Castilla, lo último: encima de los demás y los primeros en coger sitio. */
  const orden = [...puntos.filter((p) => p !== rival), ...(castilla ? [castilla] : []), rival];
  const sitios = colocaRotulos(
    [...orden]
      .reverse()
      .filter((p) => color(p) || modo !== "escudo" || !escudo(p))
      .map((p) => ({ id: p.teamId, x: xDe(p.x), y: yDe(p.y), r: radio(p), texto: rotulo(p), destacado: !!color(p), letra: color(p) ? 12 : 11 })),
    rotulos,
    { ancho: W, alto: H - M.abajo },
  );

  const eje = { fill: tinta(0.7), fontSize: 11, fontWeight: 600 } as const;
  const cifra = { fill: tinta(0.6), fontSize: 11 } as const;
  const esquina = { fill: tinta(0.5), fontSize: 11, fontWeight: 600, fontStyle: "italic" } as const;
  const hayEscudos = modo !== "nombre" && puntos.some((p) => escudoDe(p.nombre));

  return (
    <figure
      className="m-0 mt-3 min-w-0"
      data-grafico-datos={declara({
        titulo: TITULO,
        columnas: ["Pases que concede por partido", "Progresivos de cada 100"],
        filas: todos.map((p) => ({ nombre: rotulo(p), valores: [Math.round(p.x), Math.round(p.y * 10) / 10] })),
      })}
    >
      <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={todos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
      <div ref={caja} className="mt-1 min-w-0">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Pases que concede cada equipo por partido y cuántos de cada 100 son progresivos">
          <text x={M.izq} y={12} style={eje}>↑ progresivos de cada 100</text>
          <text x={M.izq} y={H - 6} style={eje}>← deja tocar menos</text>
          <text x={W - M.der} y={H - 6} textAnchor="end" style={eje}>pases por partido →</text>

          <line x1={xDe(lectura.medX)} x2={xDe(lectura.medX)} y1={M.arriba} y2={H - M.abajo} strokeDasharray="4 4" style={{ stroke: tinta(0.35), strokeWidth: 1 }} />
          <line x1={M.izq} x2={W - M.der} y1={yDe(lectura.medY)} y2={yDe(lectura.medY)} strokeDasharray="4 4" style={{ stroke: tinta(0.35), strokeWidth: 1 }} />
          <text x={M.izq + 4} y={M.arriba + 10} style={esquina}>Poco toque, avanza</text>
          <text x={W - M.der - 4} y={M.arriba + 10} textAnchor="end" style={esquina}>Toca y avanza</text>
          <text x={M.izq + 4} y={H - M.abajo - 5} style={esquina}>Ni toca ni avanza</text>
          <text x={W - M.der - 4} y={H - M.abajo - 5} textAnchor="end" style={esquina}>Toca, no avanza</text>

          {[yLo, lectura.medY, yHi].map((v, i) => (
            <text key={`y${i}`} x={M.izq - 5} y={yDe(v) + 4} textAnchor="end" className="font-mono" style={cifra}>{dec(v)}</text>
          ))}
          {[xLo, lectura.medX, xHi].map((v, i) => (
            <text key={`x${i}`} x={xDe(v)} y={H - M.abajo + 15} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} className="font-mono" style={cifra}>{Math.round(v)}</text>
          ))}

          {orden.map((p) => {
            const [x, y, c, url] = [xDe(p.x), yDe(p.y), color(p), escudo(p)];
            const st = sitios.get(p.teamId);
            return (
              <g key={p.teamId}>
                <title>{titulo(p)}</title>
                {url ? (
                  <>
                    {c && <circle cx={x} cy={y} r={13} style={{ fill: "var(--background)", stroke: c, strokeWidth: 2.5 }} />}
                    <image href={url} x={x - LADO / 2} y={y - LADO / 2} width={LADO} height={LADO} preserveAspectRatio="xMidYMid meet" opacity={c ? 1 : 0.9} />
                  </>
                ) : (
                  <circle cx={x} cy={y} r={c ? 7 : 4.5} style={{ fill: c ?? tinta(0.4), stroke: "var(--background)", strokeWidth: 1.25 }} />
                )}
                {st && (
                  <text x={st.x} y={st.y} textAnchor={st.ancla} style={{ ...FONDO_ROTULO, fill: tinta(c ? 0.95 : 0.72), fontSize: c ? 12 : 11, fontWeight: c ? 700 : 400 }}>{rotulo(p)}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
        <Clave color={COMPARADO} texto={`Lo que concede ${rival.nombre}`} />
        {castilla && <Clave color={ORO} texto={`Castilla, sus propios pases: ${Math.round(castilla.x)} por partido, progresan ${dec(castilla.y)} de 100`} />}
        <Clave color={tinta(0.4)} texto="Lo que conceden los demás" />
        <span>Raya discontinua: mediana de la liga</span>
      </figcaption>
    </figure>
  );
}

function Clave({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
      {texto}
    </span>
  );
}

/* ------------------------------ por carril ------------------------------ */

/** Nuestra izquierda es su derecha. */
const SU_ZONA: Record<Carril, string> = { izquierda: "su costado derecho", centro: "por dentro", derecha: "su costado izquierdo" };
const NOMBRE: Record<Carril, string> = { izquierda: "Izquierda", centro: "Centro", derecha: "Derecha" };

function Carriles({ rival, lectura }: { rival: Punto; lectura: LecturaConcede }) {
  return (
    <div
      className="mt-2 grid min-w-0 grid-cols-3 gap-1.5 sm:gap-3"
      data-grafico-datos={declara({
        titulo: "Por qué carril le progresan",
        columnas: ["% de los pases progresivos", "% de posesiones que pisa el área"],
        filas: CARRILES.filter((c) => rival.carril[c].area != null).map((c) => ({ nombre: NOMBRE[c], valores: [Math.round(rival.carril[c].parte * 100), Math.round(rival.carril[c].area! * 100)] })),
      })}
    >
      {CARRILES.map((c) => {
        const suyo = rival.carril[c];
        const liga = lectura.liga[c];
        const destaca = lectura.mejor === c;
        return (
          <div key={c} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2 sm:p-3" style={destaca ? { borderColor: COMPARADO, borderWidth: 2 } : undefined}>
            <p className="text-sm font-bold text-white">{NOMBRE[c]}</p>
            <p className="text-[11px] leading-tight text-white/55">{SU_ZONA[c]}</p>
            <Barra valor={suyo.parte} liga={liga.parte} texto="de sus progresivos" titulo={`${suyo.pases} de ${rival.progresivos} pases progresivos`} color={tinta(0.45)} />
            <Barra valor={suyo.area} liga={liga.area} texto="pisan el área" titulo={`De ${suyo.posesiones} posesiones con un pase progresivo en este carril`} color={COMPARADO} />
          </div>
        );
      })}
    </div>
  );
}

/** Una proporción (0-100 %) con la raya de la liga. */
function Barra({ valor, liga, texto, titulo, color }: { valor: number | null; liga: number | null; texto: string; titulo: string; color: string }) {
  return (
    <div className="mt-2.5 min-w-0" title={titulo}>
      <p className="font-mono text-xl font-bold leading-none tabular-nums text-white sm:text-2xl">{valor == null ? "—" : pct(valor)}</p>
      <p className="mt-1 text-[11px] leading-tight text-white/65">{valor == null ? `menos de ${MIN_POSESIONES} posesiones` : texto}</p>
      <div className="relative mt-1.5 h-2 rounded-full bg-white/[0.08]" aria-hidden>
        {valor != null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${valor * 100}%`, background: color }} />}
        {liga != null && <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full" style={{ left: `${liga * 100}%`, background: tinta(0.85) }} />}
      </div>
      {liga != null && <p className="mt-1.5 font-mono text-[11px] tabular-nums text-white/55">liga {pct(liga)}</p>}
    </div>
  );
}
