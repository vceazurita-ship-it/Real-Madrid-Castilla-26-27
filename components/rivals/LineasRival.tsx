"use client";

/**
 * SUS LÍNEAS (Scout colectivo, 30/11/2026, el analista: «¿tenemos en la app
 * las distancias de líneas?»). La altura de su defensa, medio y delantera y
 * los metros entre ellas, de media en sus últimos 5 partidos de Opta, frente
 * al Castilla y a la mediana de su liga. Con balón o sin él.
 *
 * APROXIMADO: sale del evento a evento (dónde tocan el balón o defienden los
 * jugadores de cada línea), no de tracking. Las cuentas son las de la sala de
 * partido (lib/sala/lineas.ts).
 *
 * Datos: los `opta:directo:<partido>` de los equipos de su liga (los mismos que
 * «Primera parte contra segunda», con la misma caché de la pestaña). Cada
 * partido se resume una vez (unos cientos de bytes) y se guarda en el aparato:
 * la segunda visita no baja nada. Nada se pide hasta que el bloque asoma.
 */

import { useEffect, useMemo, useState } from "react";

import { COMPARADO, ORO, tinta } from "@/components/data/graficas";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { useAsoma } from "@/hooks/useAsoma";
import { traeDocOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { casaEquipo } from "@/lib/opta-eventos";
import { LARGO, mediaResumenes, resumenLineas, type CifrasLineas, type Modo, type ResumenLineas } from "@/lib/sala/lineas";
import { partidoDe, type DocPartido } from "@/lib/sala/modelo";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
/** Lo que se guarda de cada partido: quién era local y visitante y sus líneas. */
type Resumen = { L: string; V: string; rL: ResumenLineas; rV: ResumenLineas };

const PARTIDOS = 5;
const COPIA = "lineas:rival:v1:";
const dec = (v: number) => `${Math.round(v)} m`;
const signo = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.round(Math.abs(d))} m`;

function lee(id: string): Resumen | null {
  try {
    const v = window.localStorage.getItem(COPIA + id);
    return v ? (JSON.parse(v) as Resumen) : null;
  } catch {
    return null;
  }
}
function guarda(id: string, r: Resumen) {
  try {
    window.localStorage.setItem(COPIA + id, JSON.stringify(r));
  } catch {
    /* sin sitio: se recalcula la próxima vez */
  }
}

export function LineasRival({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

/** Su liga y los últimos partidos de cada equipo (como «Primera parte contra segunda»). */
function Indice({ equipo }: { equipo: string }) {
  const { docs } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;
  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const nombreRival = equipos.find((e) => e.teamId === rivalId)?.equipo || equipo;
    const partidos = archivo.partidos.filter((p) => p?.partido && (p.equipos ?? []).length >= 2);
    const liga = new Set([nombreRival]);
    for (let vuelta = 0; vuelta < 3; vuelta++)
      for (const p of partidos) {
        const [a, b] = p.equipos ?? [];
        if (liga.has(a) || liga.has(b)) {
          liga.add(a);
          liga.add(b);
        }
      }
    const idDe = new Map(equipos.map((e) => [e.equipo, e.teamId]));
    const suyos = new Map<string, string[]>();
    const ids = new Set<string>();
    for (const nombre of liga) {
      const teamId = idDe.get(nombre);
      if (!teamId) continue;
      const ultimos = partidos
        .filter((p) => (p.equipos ?? []).includes(nombre))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
        .slice(0, PARTIDOS)
        .map((p) => String(p.partido));
      suyos.set(teamId, ultimos);
      ultimos.forEach((id) => ids.add(id));
    }
    if (!suyos.get(rivalId)?.length) return null;
    return { rivalId, nombreRival, suyos, ids: [...ids].sort() };
  }, [tEquipos, archivo, equipo]);
  if (!plan) return null;
  return <Bloque {...plan} />;
}

/** Los resúmenes de los partidos: los del aparato y, los que falten, bajados una vez. */
function useResumenes(ids: string[]) {
  const firma = ids.join(",");
  const [estado, setEstado] = useState<{ firma: string; porId: Map<string, Resumen>; hechos: number } | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      /* Nada de setState síncrono dentro del efecto. */
      await Promise.resolve();
      const lista = firma ? firma.split(",") : [];
      const porId = new Map<string, Resumen>();
      const faltan: string[] = [];
      for (const id of lista) {
        const r = lee(id);
        if (r) porId.set(id, r);
        else faltan.push(id);
      }
      let hechos = porId.size;
      if (vivo) setEstado({ firma, porId: new Map(porId), hechos });
      /* De cuatro en cuatro: no se pide todo de golpe. */
      for (let i = 0; i < faltan.length && vivo; i += 4) {
        const lote = await Promise.all(faltan.slice(i, i + 4).map((id) => traeDocOpta<DocPartido>(DOCS_OPTA.directo(id)).catch(() => null)));
        lote.forEach((d, k) => {
          const p = d ? partidoDe(d) : null;
          if (!p || !p.eventos.length) return;
          const r: Resumen = { L: p.local.teamId, V: p.visitante.teamId, rL: resumenLineas(p, "L"), rV: resumenLineas(p, "V") };
          porId.set(faltan[i + k], r);
          if (p.acabado) guarda(faltan[i + k], r);
        });
        hechos += lote.length;
        if (vivo) setEstado({ firma, porId: new Map(porId), hechos });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [firma]);
  const listo = estado?.firma === firma && estado.hechos >= ids.length;
  return { porId: estado?.firma === firma ? estado.porId : null, listo };
}

/** La media de un equipo en sus partidos. */
function deEquipo(teamId: string, ids: string[], porId: Map<string, Resumen>) {
  const suyos: ResumenLineas[] = [];
  for (const id of ids) {
    const r = porId.get(id);
    if (!r) continue;
    if (r.L === teamId) suyos.push(r.rL);
    else if (r.V === teamId) suyos.push(r.rV);
  }
  return mediaResumenes(suyos);
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const CLAVES: (keyof CifrasLineas)[] = ["def", "med", "del", "defMed", "medDel", "bloque", "anchoDef", "anchoMed"];

function Bloque({ rivalId, nombreRival, suyos, ids }: { rivalId: string; nombreRival: string; suyos: Map<string, string[]>; ids: string[] }) {
  const [modo, setModo] = useState<Modo>("con");
  const { porId, listo } = useResumenes(ids);

  const datos = useMemo(() => {
    if (!porId) return null;
    const rival = deEquipo(rivalId, suyos.get(rivalId) ?? [], porId);
    if (!rival) return null;
    const castilla = suyos.has(CASTILLA_OPTA) ? deEquipo(CASTILLA_OPTA, suyos.get(CASTILLA_OPTA) ?? [], porId) : null;
    /* La liga: la mediana de las medias de cada equipo (con 3 partidos o más), sin él. */
    const otros = [...suyos.keys()].filter((t) => t !== rivalId).map((t) => deEquipo(t, suyos.get(t) ?? [], porId)).filter((x): x is NonNullable<typeof x> => !!x && x.n >= 3);
    const liga = {} as Record<Modo, Partial<Record<keyof CifrasLineas, number | null>>>;
    for (const m of ["con", "sin", "todas"] as Modo[]) {
      liga[m] = {};
      for (const k of CLAVES) {
        const xs = otros.map((o) => o.c[m][k]).filter((v): v is number => typeof v === "number");
        liga[m][k] = xs.length >= 4 ? mediana(xs) : null;
      }
    }
    return { rival, castilla, liga, equiposLiga: otros.length };
  }, [porId, rivalId, suyos]);

  if (!datos) {
    if (listo) return null;
    return (
      <section aria-label="Sus líneas" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Sus líneas · altura y metros entre líneas</p>
        <p className="mt-1 text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </section>
    );
  }

  const r = datos.rival.c[modo];
  const c = datos.castilla?.c[modo] ?? null;
  const lg = datos.liga[modo];
  const conLiga = listo && datos.equiposLiga >= 4;
  const filas: { k: keyof CifrasLineas; t: string }[] = [
    { k: "def", t: "Altura de la defensa" },
    { k: "defMed", t: "Defensa – medio" },
    { k: "medDel", t: "Medio – delantera" },
    { k: "bloque", t: "Largo del bloque" },
    { k: "anchoDef", t: "Ancho de la defensa" },
  ];
  const visibles = filas.filter((f) => r[f.k] != null);

  /* El titular: lo que más se separa de la liga (o, sin liga, del Castilla). */
  const ref = conLiga ? lg : c;
  const nombreRef = conLiga ? "la mediana de su liga" : "el Castilla";
  let titular = r.def != null ? `${modo === "sin" ? "Defiende" : "Juega"} con la defensa a ${dec(r.def)} de su portería` : "Sus líneas";
  if (ref && r.def != null && ref.def != null && Math.abs(r.def - ref.def) >= 2) titular += `: ${dec(Math.abs(r.def - ref.def))} más ${r.def > ref.def ? "arriba" : "abajo"} que ${nombreRef}`;
  const extra: string[] = [];
  if (r.defMed != null) extra.push(`${dec(r.defMed)} entre defensa y medio`);
  if (r.medDel != null) extra.push(`${dec(r.medDel)} entre medio y delantera`);
  if (r.bloque != null) extra.push(`bloque de ${dec(r.bloque)}${ref?.bloque != null && Math.abs(r.bloque - ref.bloque) >= 3 ? ` (${r.bloque > ref.bloque ? "más largo" : "más corto"} que ${nombreRef}: ${dec(ref.bloque)})` : ""}`);

  return (
    <section aria-label="Sus líneas" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        Sus líneas · altura y metros entre líneas
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          aproximado · Opta, sus últimos {datos.rival.n} partidos{conLiga ? ` y ${datos.equiposLiga} equipos de su liga` : ""}
        </span>
        {datos.rival.n < 5 && <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">tendencia</span>}
      </p>
      <h3 className="fuente-club mt-1.5 text-[24px] font-bold uppercase leading-[1.05] text-white sm:text-[30px]">{titular}</h3>
      {extra.length > 0 && <p className="mt-1 text-sm leading-6 text-white/70">{extra.join(" · ")}.</p>}

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Con o sin balón">
        {(
          [
            ["con", "Con balón"],
            ["sin", "Sin balón"],
          ] as [Modo, string][]
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            aria-pressed={modo === k}
            onClick={() => setModo(k)}
            className={`min-h-[36px] rounded-full border px-3.5 text-[13px] font-semibold ${modo === k ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/15 text-white/70 hover:text-white"}`}
          >
            {t}
          </button>
        ))}
      </div>

      <figure className="portada-celda m-0 mt-3 min-w-0 p-3">
        <Campo
          filas={[
            { nombre: nombreRival, c: r, color: ORO },
            ...(c ? [{ nombre: NOMBRE_CASTILLA, c, color: COMPARADO }] : []),
            ...(conLiga ? [{ nombre: "Mediana de su liga", c: lg as CifrasLineas, color: tinta(0.55), liga: true }] : []),
          ]}
        />
        <figcaption className="mt-2 text-[12px] text-white/60">Cada fila, su portería a la izquierda: los tres puntos son defensa, medio y delantera; el número de abajo, metros desde su portería.</figcaption>
      </figure>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[320px] text-left text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.12em] text-white/55">
              <th className="py-1 pr-2 font-semibold" />
              <th className="py-1 pr-2 font-semibold">
                <EtiquetaEquipo nombre={nombreRival} corto lado={16} />
              </th>
              {c && (
                <th className="py-1 pr-2 font-semibold">
                  <EtiquetaEquipo nombre={NOMBRE_CASTILLA} corto lado={16} />
                </th>
              )}
              {conLiga && <th className="py-1 font-semibold">Liga (mediana)</th>}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => {
              const v = r[f.k] as number;
              const vc = c?.[f.k] as number | null | undefined;
              const vl = lg[f.k];
              return (
                <tr key={f.k} className="border-t border-white/10">
                  <th scope="row" className="py-1.5 pr-2 font-semibold text-white/70">{f.t}</th>
                  <td className="py-1.5 pr-2 font-bold tabular-nums text-white">{dec(v)}</td>
                  {c && <td className="py-1.5 pr-2 tabular-nums text-white/80">{vc != null ? `${dec(vc)} (${signo(v - vc)})` : ""}</td>}
                  {conLiga && <td className="py-1.5 tabular-nums text-white/80">{vl != null ? `${dec(vl)} (${signo(v - vl)})` : ""}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Aproximado, no es tracking: la posición de cada jugador es la mediana de sus acciones del evento a evento de Opta ({modo === "con" ? "pases, conducciones, regates, remates y toques" : "entradas, intercepciones, recuperaciones, despejes, duelos defensivos y protecciones"}), con 5
        acciones o más ({modo === "sin" ? "4 sin balón; " : ""}fuera saques y los 12 s tras cada córner). Línea por el puesto de Opta, sin el portero; su altura, la media de sus jugadores, en metros desde su portería (campo de 105 × 68).
        Las distancias sólo cuando las líneas salen en orden. Media de sus partidos; la liga, la mediana de las medias de los equipos de su grupo con 3 partidos o más, sin él.
        {modo === "sin" && " Sin balón hay pocas acciones por jugador: orientativo."}
      </p>
    </section>
  );
}

/* Una fila por equipo en un campo de 105 m: los tres puntos (defensa, medio, delantera) unidos por el bloque. */
function Campo({ filas }: { filas: { nombre: string; c: CifrasLineas; color: string; liga?: boolean }[] }) {
  const alto = 14;
  const A = filas.length * alto + 6;
  const linea = { stroke: tinta(0.3), fill: "none", strokeWidth: 0.35 } as const;
  return (
    <svg viewBox={`-2 -6 ${LARGO + 4} ${A + 8}`} className="grafico-cabe block h-auto w-full" role="img" aria-label={filas.map((f) => `${f.nombre}: defensa ${f.c.def != null ? dec(f.c.def) : "—"}, bloque ${f.c.bloque != null ? dec(f.c.bloque) : "—"}`).join("; ")}>
      <rect x={0} y={0} width={LARGO} height={A} style={{ fill: tinta(0.04) }} />
      <rect x={0} y={0} width={LARGO} height={A} style={linea} />
      <line x1={LARGO / 2} y1={0} x2={LARGO / 2} y2={A} style={linea} />
      <text x={1} y={-1.8} style={{ fill: tinta(0.5), fontSize: 2.6, fontWeight: 700 }}>SU PORTERÍA</text>
      <text x={LARGO - 1} y={-1.8} textAnchor="end" style={{ fill: tinta(0.5), fontSize: 2.6, fontWeight: 700 }}>ATACA →</text>
      {filas.map((f, i) => {
        const y = 4 + i * alto + 4;
        const pts = [f.c.def, f.c.med, f.c.del];
        const hay = pts.filter((v): v is number => v != null);
        return (
          <g key={f.nombre}>
            <text x={1.2} y={y - 3.2} style={{ fill: tinta(0.75), fontSize: 2.8, fontWeight: 700 }}>
              {f.nombre}
            </text>
            {hay.length >= 2 && <line x1={Math.min(...hay)} y1={y} x2={Math.max(...hay)} y2={y} style={{ stroke: f.color, strokeWidth: 2.2, opacity: 0.45, strokeLinecap: "round" }} />}
            {pts.map((v, k) =>
              v == null ? null : (
                <g key={k}>
                  <circle cx={v} cy={y} r={1.8} style={{ fill: f.color, stroke: f.liga ? "none" : tinta(0.9), strokeWidth: 0.3 }} />
                  <text x={v} y={y + 5} textAnchor="middle" style={{ fill: tinta(0.7), fontSize: 2.5, fontWeight: 700 }}>
                    {Math.round(v)}
                  </text>
                </g>
              ),
            )}
          </g>
        );
      })}
    </svg>
  );
}
