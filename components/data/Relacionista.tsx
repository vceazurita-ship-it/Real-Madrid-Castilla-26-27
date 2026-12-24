"use client";

/**
 * ¿EQUIPO RELACIONISTA? TRES FILTROS (24/12/2026, idea de X: lámina de
 * @AlexDeLlano a raíz del vídeo de @migquintana). Seis métricas de pase con
 * umbral, en tres filtros; cuántos pasa cada equipo → relacionista,
 * posicional, directo o mixto. Cuentas en lib/relacionista.ts; dato en
 * `opta:relacionista` (scripts/opta-relacionista.mjs). Sin el documento,
 * «pendiente de datos».
 *
 * Va en Equipos de la liga (/scout-liga-equipos), en «Un equipo de un vistazo»
 * (DATA, ?area=equipo; también dentro de Scout colectivo) y en /rivals para el
 * rival elegido (`compacto`: el ranking, plegado).
 */

import { useMemo, useState } from "react";

import { COMPARADO, tinta } from "@/components/data/graficas";
import { EtiquetaEquipo, nombreCorto } from "@/components/data/visual/EtiquetaEquipo";
import { Bloque, ESTADO, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { declara } from "@/lib/export/vista-sencilla";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { casaEquipo } from "@/lib/opta-eventos";
import {
  DOC_RELACIONISTA,
  FILTROS,
  METRICAS,
  MINIMO_PARTIDOS,
  NOMBRE_ESTILO,
  lecturaRelacionista,
  type DocRelacionista,
  type Estilo,
  type FilaRelacionista,
  type LecturaRelacionista,
  type MetricaRelacionista,
  type Periodo,
  type Vara,
} from "@/lib/relacionista";

type Grupo = "nuestro" | "otro" | "ambos";

const COLOR_ESTILO: Record<Estilo, string> = { relacionista: ESTADO.bien, posicional: ESTADO.bajo, directo: ESTADO.alto, mixto: ESTADO.neutro };
const TITULO = "¿Equipo relacionista? Tres filtros";

const nombreDe = (f: { nombre: string; castilla: boolean }) => (f.castilla ? NOMBRE_CASTILLA : f.nombre);
const cifra = (v: number | null, unidad: "m" | "%") => (v == null ? "—" : `${v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: unidad === "%" && v < 5 ? 2 : 1 })} ${unidad}`);
const fecha = (iso: string) => (iso ? iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "");

export function Relacionista({ foco, id, compacto = false }: { foco?: string; id?: string; compacto?: boolean }) {
  const { docs, cargando } = useDocsOpta<[DocRelacionista]>(DOC_RELACIONISTA);
  const [doc] = docs;
  if (cargando)
    return (
      <div id={id} className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/55" aria-busy="true">
        {TITULO}: leyendo…
      </div>
    );
  if (!doc?.equipos?.length)
    return (
      <Bloque
        id={id}
        className="mt-6 min-w-0"
        titulo={TITULO}
        frase="Pendiente de datos: falta el resumen de pases de la liga."
        info={
          <>
            Seis métricas de pase en tres filtros (lámina de @AlexDeLlano). Salen del evento a evento de Opta de cada partido de la liga, resumido en el documento «opta:relacionista» que deja <code>scripts/opta-relacionista.mjs</code>.
          </>
        }
      >
        <Pastilla color={ESTADO.neutro}>Pendiente de datos</Pastilla>
      </Bloque>
    );
  return <Contenido doc={doc} foco={foco} id={id} compacto={compacto} />;
}

function Contenido({ doc, foco, id, compacto }: { doc: DocRelacionista; foco?: string; id?: string; compacto: boolean }) {
  const [vara, setVara] = useState<Vara>("liga");
  const [periodo, setPeriodo] = useState<Periodo>("temporada");
  const [grupo, setGrupo] = useState<Grupo>("nuestro");
  const [elegido, setElegido] = useState<string | null>(null);

  const idFoco = useMemo(() => (foco ? casaEquipo(foco, doc.equipos.map((e) => ({ teamId: e.teamId, equipo: e.nombre }))) : null), [foco, doc]);
  const grupoFoco = doc.equipos.find((e) => e.teamId === idFoco)?.grupo ?? 1;
  /* El grupo de los comparados: el del equipo enfocado si es del otro, si no el elegido. */
  const grupos = grupo === "ambos" ? [1, 2] : grupo === "otro" ? [2] : [1];
  const gruposVistos = idFoco && !grupos.includes(grupoFoco) ? [...grupos, grupoFoco] : grupos;
  const claveGrupos = gruposVistos.join(",");
  const lectura = useMemo(() => lecturaRelacionista(doc, { grupos: claveGrupos.split(",").map(Number), vara, periodo }), [doc, claveGrupos, vara, periodo]);

  const castilla = lectura.filas.find((f) => f.castilla) ?? null;
  const enFoco = lectura.filas.find((f) => f.teamId === (elegido ?? idFoco)) ?? null;
  const principal = enFoco ?? castilla;
  const pasanTres = lectura.filas.filter((f) => !f.corta && f.n === 3).length;

  const frase = principal
    ? `${nombreDe(principal)}: ${principal.n} de 3 filtros · ${NOMBRE_ESTILO[principal.estilo].toLowerCase()}${principal.corta ? " (tendencia)" : ""}`
    : `${pasanTres} de ${lectura.comparados} equipos pasan los tres filtros`;

  const info = (
    <div className="space-y-2">
      <p>
        La lámina de @AlexDeLlano (a raíz del vídeo de @migquintana sobre la corriente relacionista) caza a un equipo relacionista con seis métricas de pase en tres filtros, medidas con Opta en las 5 grandes ligas. Aquí, las mismas seis para Primera RFEF desde el evento a evento de Opta de cada partido.
      </p>
      <p>
        <b>Vara «Nuestra liga»</b> (por defecto): pasa una métrica quien está en el tercio más relacionista de los equipos comparados (percentil 33 o 67), porque aquí se juega más largo que en Europa y con las cifras de la lámina casi nadie pasa. <b>«Lámina»</b>: sus umbrales tal cual.
      </p>
      <p>
        Un filtro se pasa con sus dos métricas. <b>Relacionista</b>: los tres. <b>Posicional</b>: el 01 y el 03 pero no el 02 (asocia y no rifa, pero abre el campo). <b>Directo</b>: ni el 01 ni el 03, con pase medio y % de largos por encima del tercio alto (con la lámina, por encima de la media europea). <b>Mixto</b>: el resto.
      </p>
      <p>
        Pase en jugada: sin saques de banda, de puerta, córners ni faltas. Con menos de {MINIMO_PARTIDOS} partidos, tendencia: no cuenta para umbrales ni medias. Datos hasta el {fecha(doc.hasta)} · {doc.partidos} partidos.
      </p>
    </div>
  );

  const mandos = (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Segmentos<Vara> etiqueta="Umbrales" pequeño valor={vara} onCambia={setVara} opciones={[{ k: "liga", t: "Nuestra liga" }, { k: "lamina", t: "Lámina (5 grandes)" }]} />
      <Segmentos<Periodo> etiqueta="Partidos" pequeño valor={periodo} onCambia={setPeriodo} opciones={[{ k: "temporada", t: "Temporada" }, { k: "ultimos5", t: "Últimos 5" }]} />
      {!compacto && (
        <Segmentos<Grupo>
          etiqueta="Grupo"
          pequeño
          valor={grupo}
          onCambia={setGrupo}
          opciones={[
            { k: "nuestro", t: "Nuestro grupo" },
            { k: "otro", t: "Otro grupo" },
            { k: "ambos", t: "Los dos" },
          ]}
        />
      )}
    </div>
  );

  return (
    <Bloque id={id} className="mt-6 min-w-0 overflow-x-clip" titulo={TITULO} frase={frase} info={info}>
      {mandos}
      <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-3">
        {FILTROS.map((f, i) => (
          <TarjetaFiltro key={f.n} indice={i} lectura={lectura} castilla={castilla} foco={enFoco && !enFoco.castilla ? enFoco : null} vara={vara} />
        ))}
      </div>
      {compacto ? (
        <details className="group mt-4 min-w-0 rounded-xl border border-white/10 px-3 py-2">
          <summary className="cursor-pointer list-none text-sm font-semibold text-white/80 hover:text-white">
            ▶ Ranking de la liga: {pasanTres} de {lectura.comparados} pasan los tres
          </summary>
          <Ranking lectura={lectura} enFoco={enFoco} onElige={setElegido} />
        </details>
      ) : (
        <Ranking lectura={lectura} enFoco={enFoco} onElige={setElegido} />
      )}
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  Un filtro: dos barras con umbral, como la lámina                   */
/* ------------------------------------------------------------------ */

function TarjetaFiltro({ indice, lectura, castilla, foco, vara }: { indice: number; lectura: LecturaRelacionista; castilla: FilaRelacionista | null; foco: FilaRelacionista | null; vara: Vara }) {
  const f = FILTROS[indice];
  const quien = foco ?? castilla;
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-[11px] font-bold tracking-[0.18em] text-white/50">{f.n}</span>
        <span className="min-w-0 text-sm font-semibold text-white">{f.titulo}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
        <span>{f.descarta}</span>
        {castilla && (
          <Pastilla color={castilla.pasa[indice] ? ESTADO.bien : ESTADO.neutro} titulo="Real Madrid Castilla">
            Castilla {castilla.pasa[indice] ? "lo pasa" : "no"}
          </Pastilla>
        )}
        {foco && (
          <Pastilla color={foco.pasa[indice] ? ESTADO.bien : ESTADO.neutro} titulo={foco.nombre}>
            {nombreCorto(foco.nombre)} {foco.pasa[indice] ? "lo pasa" : "no"}
          </Pastilla>
        )}
      </div>
      <div className="mt-3 space-y-4">
        {f.claves.map((k) => (
          <BarraUmbral key={k} m={METRICAS.find((x) => x.clave === k)!} lectura={lectura} castilla={castilla} foco={foco} vara={vara} quien={quien} />
        ))}
      </div>
    </div>
  );
}

function BarraUmbral({ m, lectura, castilla, foco, vara, quien }: { m: MetricaRelacionista; lectura: LecturaRelacionista; castilla: FilaRelacionista | null; foco: FilaRelacionista | null; vara: Vara; quien: FilaRelacionista | null }) {
  const u = lectura.umbral[m.clave];
  const media = lectura.media[m.clave];
  const todos = lectura.filas.filter((x) => !x.corta).map((x) => x.v[m.clave]).filter((v): v is number => v != null);
  const refs = [u, media, m.europa.media, ...(m.europa.rango ?? []), castilla?.v[m.clave], foco?.v[m.clave]].filter((v): v is number => v != null);
  const xs = [...todos, ...refs];
  if (!xs.length) return null;
  const lo = Math.min(...xs);
  const hi = Math.max(...xs);
  const pad = (hi - lo) * 0.08 || 1;
  const a = Math.max(0, lo - pad);
  const b = hi + pad;
  const pos = (v: number) => `${((v - a) / (b - a)) * 100}%`;
  const valor = quien?.v[m.clave] ?? null;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 text-white/80" title={m.define}>
          {m.nombre}
        </span>
        <span className="shrink-0 font-mono tabular-nums text-white/55">
          {m.menos ? "<" : ">"} {cifra(u, m.unidad)}
        </span>
      </div>
      <div className="relative mt-2 h-4 w-full" role="img" aria-label={`${m.nombre}: ${quien ? `${nombreDe(quien)} ${cifra(valor, m.unidad)}, ` : ""}umbral ${cifra(u, m.unidad)}, media de la liga ${cifra(media, m.unidad)}`}>
        <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-white/[0.06]" />
        {/* La zona del filtro, sombreada. */}
        {u != null && <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full" style={m.menos ? { left: 0, width: pos(u), background: `${ESTADO.bien}33` } : { left: pos(u), right: 0, background: `${ESTADO.bien}33` }} />}
        {/* El rango de los posicionalistas de la lámina. */}
        {m.europa.rango && <div className="absolute top-1/2 h-1 -translate-y-1/2" style={{ left: pos(m.europa.rango[0]), width: `calc(${pos(m.europa.rango[1])} - ${pos(m.europa.rango[0])})`, background: tinta(0.3) }} title={m.europa.texto} />}
        {/* Los demás equipos, como puntos. */}
        {lectura.filas
          .filter((x) => !x.corta && x !== castilla && x !== foco && x.v[m.clave] != null)
          .map((x) => (
            <span key={x.teamId} className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: pos(x.v[m.clave]!), background: tinta(0.35) }} title={`${nombreDe(x)} ${cifra(x.v[m.clave], m.unidad)}`} />
          ))}
        {media != null && <span className="absolute inset-y-0 w-0 border-l border-dashed" style={{ left: pos(media), borderColor: tinta(0.6) }} title={`Media de la liga ${cifra(media, m.unidad)}`} />}
        {m.europa.media != null && <span className="absolute -top-1 h-0 w-0 -translate-x-1/2 border-x-[4px] border-t-[5px] border-x-transparent" style={{ left: pos(m.europa.media), borderTopColor: tinta(0.7) }} title={m.europa.texto} />}
        {u != null && <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded" style={{ left: pos(u), background: tinta(0.9) }} title={`Umbral ${cifra(u, m.unidad)}`} />}
        {foco?.v[m.clave] != null && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: pos(foco.v[m.clave]!), background: COMPARADO, borderColor: "#ffffff" }} title={`${foco.nombre} ${cifra(foco.v[m.clave], m.unidad)}`} />}
        {castilla?.v[m.clave] != null && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: pos(castilla.v[m.clave]!), background: ORO_CP, borderColor: "#ffffff" }} title={`${NOMBRE_CASTILLA} ${cifra(castilla.v[m.clave], m.unidad)}`} />}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10.5px] tabular-nums text-white/60">
        {castilla && (
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: ORO_CP }} aria-hidden />
            Castilla <b className="text-white/85">{cifra(castilla.v[m.clave], m.unidad)}</b>
          </span>
        )}
        {foco && (
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: COMPARADO }} aria-hidden />
            {nombreCorto(foco.nombre)} <b className="text-white/85">{cifra(foco.v[m.clave], m.unidad)}</b>
          </span>
        )}
        <span>liga {cifra(media, m.unidad)}</span>
        <span title={vara === "liga" ? `Umbral de la lámina: ${m.menos ? "<" : ">"} ${cifra(m.umbral, m.unidad)}` : undefined}>{m.europa.texto.replace("media europea", "5 grandes")}</span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Ranking: filtros que pasa cada equipo                              */
/* ------------------------------------------------------------------ */

function Ranking({ lectura, enFoco, onElige }: { lectura: LecturaRelacionista; enFoco: FilaRelacionista | null; onElige: (id: string | null) => void }) {
  const datos = declara({
    titulo: "Filtros relacionistas que pasa cada equipo",
    columnas: ["Filtros (de 3)", "Índice relacionista"],
    filas: lectura.filas.filter((f) => !f.corta).map((f) => ({ nombre: nombreDe(f), valores: [f.n, f.indice ?? 0] })),
  });
  return (
    <div className="mt-4 min-w-0" data-grafico-datos={datos}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55">
        <span>Ranking · filtros que pasa (01 · 02 · 03)</span>
        <span className="font-mono">índice 0-100 = media de sus seis percentiles hacia lo relacionista</span>
      </div>
      <ol className="min-w-0 divide-y divide-white/[0.06] rounded-xl border border-white/10">
        {lectura.filas.map((f, i) => {
          const marcado = f.castilla || f.teamId === enFoco?.teamId;
          return (
            <li key={f.teamId}>
              <button
                type="button"
                onClick={() => onElige(f.castilla ? null : f.teamId)}
                aria-pressed={f.teamId === enFoco?.teamId}
                className={`flex w-full min-w-0 items-center gap-2 px-2.5 py-1.5 text-left text-xs transition hover:bg-white/[0.05] ${f.corta ? "opacity-60" : ""}`}
                style={marcado ? { boxShadow: `inset 3px 0 0 ${f.castilla ? ORO_CP : COMPARADO}`, background: f.castilla ? `${ORO_CP}14` : `${COMPARADO}14` } : undefined}
                title={`${nombreDe(f)} · ${f.pj} partidos${f.corta ? " (tendencia)" : ""}`}
              >
                <span className="w-5 shrink-0 text-right font-mono tabular-nums text-white/45">{f.corta ? "·" : i + 1}</span>
                <EtiquetaEquipo nombre={nombreDe(f)} lado={16} corto className="min-w-0 flex-1" textoClassName={marcado ? "font-semibold text-white" : "text-white/80"} />
                <span className="flex shrink-0 gap-1" aria-label={`Pasa ${f.n} de 3 filtros`}>
                  {f.pasa.map((p, k) => (
                    <span key={k} className="h-2.5 w-2.5 rounded-sm border" style={{ background: p ? ESTADO.bien : "transparent", borderColor: p ? ESTADO.bien : tinta(0.3) }} title={`${FILTROS[k].n} ${FILTROS[k].titulo}: ${p ? "lo pasa" : "no"}`} />
                  ))}
                </span>
                <span className="w-7 shrink-0 text-right font-mono tabular-nums text-white/60">{f.indice ?? "—"}</span>
                <span className="inline-flex w-[92px] shrink-0 justify-end">
                  <Pastilla color={f.corta ? ESTADO.neutro : COLOR_ESTILO[f.estilo]}>{f.corta ? "tendencia" : NOMBRE_ESTILO[f.estilo]}</Pastilla>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
