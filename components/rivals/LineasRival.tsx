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

import { EstructuraEquipo } from "@/components/campo/EstructuraEquipo";
import { estructuraDe, sumaEstructuras, type Estructura } from "@/lib/sala/estructura";
import { terminado } from "@/lib/opta-archivo";
import { useEffect, useMemo, useRef, useState } from "react";
import { anclaPedida } from "@/lib/ancla-pedida";

import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { useAsoma } from "@/hooks/useAsoma";
import { traeDocOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { casaEquipo } from "@/lib/opta-eventos";
import { mediaResumenes, resumenLineas, type CifrasLineas, type Modo, type ResumenLineas } from "@/lib/sala/lineas";
import { partidoDe, type DocPartido } from "@/lib/sala/modelo";
import { LaminaLineasSala, TramosRival, type PartidoRival } from "@/components/rivals/LineasRivalSala";
import { BalonesProblema } from "@/components/rivals/BalonesProblema";
import { HastaDondeLlega } from "@/components/rivals/HastaDondeLlega";
import { PacienciaRitmo } from "@/components/rivals/PacienciaRitmo";
import { BandaFuerte } from "@/components/rivals/BandaFuerte";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
/** Lo que se guarda de cada partido: quién era local y visitante y sus líneas. */
type Resumen = { L: string; V: string; rL: ResumenLineas; rV: ResumenLineas; /** 04/12/2026: la estructura (base, entre líneas, bloques) de cada uno. */ eL?: Estructura; eV?: Estructura };

const PARTIDOS = 5;
/* v2 (30/11): centrales en vez de toda la defensa y las medidas del equipo sin balón. */
/* v3 (04/12): líneas por ubicación y la estructura de cada partido. */
/* v5 (revisión 04/12): tiempo por bloque y zona entre líneas por SUS líneas (las copias de antes la traían por percentiles). */
/* 07/12/2026: sin subir de versión a propósito (re-bajaría los partidos de toda la liga): las copias de antes traen el ancho con 2 jugadores, y esta tabla no compara anchos por número de jugadores. */
const COPIA = "lineas:rival:v6:";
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
    const partidos = archivo.partidos.filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p));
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
    /* 30/12/2026: sus partidos con fecha y rival, para la lámina de la sala (partido a partido). */
    const porId = new Map(partidos.map((p) => [String(p.partido), p]));
    const partidosRival: PartidoRival[] = (suyos.get(rivalId) ?? []).map((id) => {
      const p = porId.get(id);
      return { id, fecha: String(p?.fecha ?? ""), contra: (p?.equipos ?? []).find((e) => e !== nombreRival) ?? "" };
    });
    return { rivalId, nombreRival, suyos, ids: [...ids].sort(), partidosRival };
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
          const r: Resumen = { L: p.local.teamId, V: p.visitante.teamId, rL: resumenLineas(p, "L"), rV: resumenLineas(p, "V"), eL: estructuraDe(p, "L"), eV: estructuraDe(p, "V") };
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

/** La estructura de un equipo en sus partidos (el más reciente, primero). */
function estructuraEquipo(teamId: string, ids: string[], porId: Map<string, Resumen>) {
  const suyas: Estructura[] = [];
  for (const id of ids) {
    const r = porId.get(id);
    if (!r) continue;
    if (r.L === teamId && r.eL) suyas.push(r.eL);
    else if (r.V === teamId && r.eV) suyas.push(r.eV);
  }
  return sumaEstructuras(suyas);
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
const CLAVES: (keyof CifrasLineas)[] = ["def", "med", "del", "defMed", "medDel", "bloque", "anchoDef", "anchoMed", "altura", "presion", "largo"];

function Bloque({ rivalId, nombreRival, suyos, ids, partidosRival }: { rivalId: string; nombreRival: string; suyos: Map<string, string[]>; ids: string[]; partidosRival: PartidoRival[] }) {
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
    const eRival = estructuraEquipo(rivalId, suyos.get(rivalId) ?? [], porId);
    const eCastilla = suyos.has(CASTILLA_OPTA) ? estructuraEquipo(CASTILLA_OPTA, suyos.get(CASTILLA_OPTA) ?? [], porId) : null;
    return { rival, castilla, liga, equiposLiga: otros.length, eRival, eCastilla };
  }, [porId, rivalId, suyos]);

  /* 07/12/2026 (jueces): desde la ficha del rival («Cómo sale con balón ›», #estructura-rival) se llega a su estructura cuando ya está pintada. */
  const hayEstructura = !!datos?.eRival;
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (!hayEstructura || yaLlegue.current || !anclaPedida("estructura-rival")) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById("estructura-rival")?.scrollIntoView({ block: "start" }));
  }, [hayEstructura]);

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
  /* Cada fase con su medida: con balón, las líneas; sin balón, el equipo entero (ver lib/sala/lineas.ts). */
  const filas: { k: keyof CifrasLineas; t: string }[] =
    modo === "con"
      ? [
          { k: "def", t: "Centrales" },
          { k: "defMed", t: "Centrales – medio" },
          { k: "medDel", t: "Medio – delantera" },
          { k: "bloque", t: "Largo del equipo" },
          { k: "anchoDef", t: "Ancho de la defensa" },
        ]
      : [
          { k: "altura", t: "Altura del bloque" },
          { k: "presion", t: "Hasta dónde presiona" },
          { k: "largo", t: "Largo del bloque" },
          { k: "def", t: "Centrales" },
        ];
  const visibles = filas.filter((f) => r[f.k] != null);

  /* El titular: lo que más se separa de la liga (o, sin liga, del Castilla). */
  const ref = conLiga ? lg : c;
  const nombreRef = conLiga ? "la mediana de su liga" : "el Castilla";
  const dif = (k: keyof CifrasLineas, umbral: number) => {
    const v = r[k] as number | null;
    const w = ref?.[k] as number | null | undefined;
    return v != null && w != null && Math.abs(v - w) >= umbral ? v - w : null;
  };
  const masMenos = (d: number) => `${dec(Math.abs(d))} más ${d > 0 ? "arriba" : "abajo"} que ${nombreRef}`;
  let titular = "Sus líneas";
  const extra: string[] = [];
  if (modo === "con" && r.def != null) {
    titular = `Con balón, sus centrales a ${dec(r.def)} de su portería`;
    const d = dif("def", 2);
    if (d != null) titular += `: ${masMenos(d)}`;
    if (r.defMed != null) extra.push(`${dec(r.defMed)} de los centrales al medio`);
    if (r.medDel != null) extra.push(`${dec(r.medDel)} del medio a la delantera`);
    const db = dif("bloque", 3);
    if (r.bloque != null) extra.push(`equipo de ${dec(r.bloque)} de largo${db != null ? ` (${db > 0 ? "más largo" : "más corto"} que ${nombreRef}: ${dec(r.bloque - db)})` : ""}`);
  } else if (modo === "sin" && r.altura != null) {
    titular = `Defiende con el bloque a ${dec(r.altura)} de su portería`;
    const d = dif("altura", 2);
    if (d != null) titular += `: ${masMenos(d)}`;
    const dp = dif("presion", 3);
    if (r.presion != null) extra.push(`presiona hasta los ${dec(r.presion)}${dp != null ? ` (${masMenos(dp)})` : ""}`);
    const dl = dif("largo", 3);
    if (r.largo != null) extra.push(`bloque de ${dec(r.largo)} de largo${dl != null ? ` (${dl > 0 ? "más largo" : "más corto"} que ${nombreRef}: ${dec(r.largo - dl)})` : ""}`);
    if (r.def != null) extra.push(`centrales a ${dec(r.def)}`);
  }

  return (
    <>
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

      {/* 30/12/2026 (el analista: «las distancias de bloque me gustan más como en la sala»): la lámina de la sala, partido a partido. */}
      <LaminaLineasSala partidos={partidosRival} rivalId={rivalId} fase={modo === "sin" ? "sin" : "con"} suele={datos.rival.c[modo]} nSuele={datos.rival.n} />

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
                  {c && <td className="py-1.5 pr-2 tabular-nums text-white/80">{vc != null ? `${dec(vc)} (${signo(Math.round(v) - Math.round(vc))})` : ""}</td>}
                  {conLiga && <td className="py-1.5 tabular-nums text-white/80">{vl != null ? `${dec(vl)} (${signo(Math.round(v) - Math.round(vl))})` : ""}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <details className="mt-2 text-[12px] leading-5 text-white/60">
        <summary className="cursor-pointer font-semibold text-white/75">Cómo se calcula</summary>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>Aproximado, no es tracking: sale del evento a evento de Opta, es decir, de dónde toca el balón o defiende cada jugador. El portero no entra.</li>
          <li>Las líneas salen de dónde juega cada uno en cada partido, no de su puesto: de atrás adelante por el centro de todas sus acciones, en tres líneas lo más juntas posible (atrás de 3 a 6). Los centrales son los de la línea de atrás por el carril central; los laterales no cuentan para la altura de la defensa.</li>
          <li>
            {modo === "con"
              ? "Con balón: cada jugador se sitúa en el punto central (la mediana) de sus pases, conducciones, regates, remates y toques; cuenta con 5 acciones o más. Cada línea es la media de sus jugadores. El largo del equipo va de los centrales a la delantera."
              : "Sin balón: por jugador hay pocas acciones, así que se mide el equipo entero con sus entradas, intercepciones, recuperaciones, despejes y duelos defensivos. La altura del bloque deja la mitad de esas acciones por detrás y la otra mitad por delante. «Hasta dónde presiona» deja sólo 2 de cada 10 por delante. El largo es la franja donde pasan 6 de cada 10."}
          </li>
          <li>No cuentan los saques de banda y de puerta, ni los 12 s que siguen a cada córner. Las distancias son metros desde su portería, en un campo de 105 × 68.</li>
          <li>Las cifras son la media de sus últimos partidos de Opta. La liga es la mediana de los equipos de su grupo con 3 partidos o más, sin contarle a él.</li>
        </ul>
      </details>
      {datos.eRival && (
        <div id="estructura-rival" className="mt-5 scroll-mt-20 border-t border-white/10 pt-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Su estructura · alturas con balón y bloques ({datos.eRival.partidos} partidos)</p>
          <EstructuraEquipo e={datos.eRival} nombre={nombreRival} contra={datos.eCastilla ? { nombre: "Castilla", e: datos.eCastilla } : null} centrales={datos.rival.c.con.def} />
        </div>
      )}
    </section>
    {/* 30/12/2026: dónde roba y cuándo llega por tramos de 15′, como en la sala. */}
    <TramosRival partidos={partidosRival} rivalId={rivalId} nombre={nombreRival} />
    {/* 30/12/2026, ideas de X aprobadas: a quién apretar en su salida, hasta dónde deja llegar, con cuántos pases se le hace daño y qué pasa si se le tapa su banda fuerte. */}
    <BalonesProblema partidos={partidosRival} rivalId={rivalId} nombre={nombreRival} />
    <HastaDondeLlega partidos={partidosRival} rivalId={rivalId} nombre={nombreRival} />
    <PacienciaRitmo partidos={partidosRival} rivalId={rivalId} nombre={nombreRival} />
    <BandaFuerte partidos={partidosRival} rivalId={rivalId} nombre={nombreRival} />
    </>
  );
}
