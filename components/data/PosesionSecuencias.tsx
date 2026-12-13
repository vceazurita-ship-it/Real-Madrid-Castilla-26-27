"use client";

/**
 * POSESIÓN Y SECUENCIAS DE PASE POR ZONA (07/12/2026).
 *
 * El analista: «poder ver la posesión y las secuencias de pase de un equipo
 * según el lugar donde estén jugando, y poder seleccionar de qué partidos:
 * todos o algunos concretos». Análisis de datos → Nuestro equipo → Partido en
 * el campo → «Posesión por zonas» (`?area=posesion`). Cualquier equipo de
 * Primera RFEF (los dos grupos); abre en el Castilla.
 *
 * - Posesión por zona: % del tiempo con balón del equipo frente al del rival
 *   en cada una de las 18 zonas (6 franjas × 3 carriles), y su diferencia con
 *   la media de la categoría (`opta:posesion-liga`, la deja
 *   scripts/opta-huella.mjs en la misma pasada que la huella).
 * - Secuencias: cuántas posesiones, pases, duración, longitudes, de dónde
 *   salen y cómo acaban, y los flujos de zona de inicio a zona de fin.
 *
 * Datos: `opta:directo:archivo` y `opta:directo:<partido>` SÓLO de los
 * partidos elegidos (con la caché de la pestaña de `useDocsOpta`). Cada
 * partido se resume una vez (unos KB) y se guarda en el aparato: la segunda
 * visita no baja nada. Cuentas en lib/data-analisis/posesion-secuencias.ts.
 * Lo que no tiene muestra no se pinta ni se nombra.
 */

import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";

import { Botonera, Panel } from "@/app/opta/_piezas/comun";
import { CampoOpta, type Proyecta } from "@/components/campo/CampoOpta";
import { EsqueletoPantalla } from "@/components/ui/estados";
import { SelloFuente } from "@/components/ui/SelloFuente";
import { traeDocOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { DOCS_OPTA } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import {
  agrega,
  CARRILES,
  cifrasSecuencias,
  DESENLACES,
  DOC_POSESION_LIGA,
  FRANJAS,
  LONGITUDES,
  MIN_POSESIONES,
  NOMBRE_CARRIL,
  NOMBRE_DESENLACE,
  NOMBRE_FRANJA,
  NOMBRE_INICIO,
  NOMBRE_LONGITUD,
  NOMBRE_TERCIO,
  nombreZona,
  zonaEnTexto,
  posesionesDe,
  type Agregado,
  type Desenlace,
  type DocPosesionLiga,
  type Inicio,
  type Posesion,
  type ResumenEquipo,
} from "@/lib/data-analisis/posesion-secuencias";
import { CASTILLA_EN_OPTA, estructuraLiga, nombreLista, type EntradaLiga } from "@/lib/sala/liga";
import { partidoDe, type DocPartido } from "@/lib/sala/modelo";
import { urlPostDelPartido } from "@/lib/post-partido";
import { casaEquipo } from "@/lib/opta-eventos";
import { useEquipoElegido } from "@/lib/data-analisis/eleccion-compartida";
import { chipInk } from "@/lib/theme";

import { Entrenar } from "@/components/ui/textos-analisis";
type Archivo = { partidos?: EntradaLiga[] };

/* ------------------------------------------------------------------ */
/*  LO QUE SE GUARDA DE CADA PARTIDO (compacto, en el aparato)         */
/* ------------------------------------------------------------------ */

const INICIOS = Object.keys(NOMBRE_INICIO) as Inicio[];
/** Una posesión: [zona inicio, zona fin, pases, segundos, banderas (1 tercio, 2 área, 4 remate), xG × 1000, inicio, desenlace]. */
type PosesionC = [number, number, number, number, number, number, number, number];
type ResumenC = { t: number[]; tr: number[]; q: PosesionC[] };
/** L y V: el nombre de Opta de cada equipo («Real Madrid II»). */
type Guardado = { L: string; V: string; rL: ResumenC; rV: ResumenC };

const COPIA = "posesion-zonas:v1:";
const resumidos = new Map<string, Guardado>();

const comprime = (r: ResumenEquipo): ResumenC => ({
  t: r.tiempo.map((v) => Math.round(v * 10) / 10),
  tr: r.tiempoRival.map((v) => Math.round(v * 10) / 10),
  q: r.posesiones.map((p) => [p.zi, p.zf, p.pases, p.seg, (p.tercio ? 1 : 0) | (p.area ? 2 : 0) | (p.remate ? 4 : 0), Math.round(p.xg * 1000), INICIOS.indexOf(p.inicio), DESENLACES.indexOf(p.fin)]),
});
const descomprime = (id: string, c: ResumenC): ResumenEquipo => ({
  partido: id,
  tiempo: c.t,
  tiempoRival: c.tr,
  posesiones: c.q.map(
    (q): Posesion => ({
      zi: q[0],
      zf: q[1],
      pases: q[2],
      seg: q[3],
      tercio: (q[4] & 1) > 0,
      area: (q[4] & 2) > 0,
      remate: (q[4] & 4) > 0,
      xg: q[5] / 1000,
      inicio: INICIOS[q[6]] ?? "juego",
      fin: DESENLACES[q[7]] ?? "perdida",
    }),
  ),
});

function leeCopia(id: string): Guardado | null {
  try {
    const v = window.localStorage.getItem(COPIA + id);
    return v ? (JSON.parse(v) as Guardado) : null;
  } catch {
    return null;
  }
}
function guardaCopia(id: string, g: Guardado) {
  try {
    window.localStorage.setItem(COPIA + id, JSON.stringify(g));
  } catch {
    /* sin sitio: se recalcula la próxima vez */
  }
}

/** Nombre de Opta: la sala llama «Real Madrid Castilla» al «Real Madrid II». */
const nombreOpta = (n: string) => (n === "Real Madrid Castilla" ? CASTILLA_EN_OPTA : n);

/** Los resúmenes de los partidos elegidos: los ya hechos (pestaña o aparato) y, los que falten, bajados de cuatro en cuatro. */
function useResumenes(ids: string[]) {
  const [, setVersion] = useState(0);
  const faltan = ids.filter((id) => !resumidos.has(id));
  const firma = faltan.join(",");
  const [leyendo, setLeyendo] = useState<{ firma: string; hechos: number } | null>(null);

  useEffect(() => {
    if (!firma) return;
    let vivo = true;
    void (async () => {
      await Promise.resolve();
      const lista = firma.split(",");
      const porBajar: string[] = [];
      for (const id of lista) {
        const g = leeCopia(id);
        if (g) resumidos.set(id, g);
        else porBajar.push(id);
      }
      let hechos = lista.length - porBajar.length;
      if (vivo) setLeyendo({ firma, hechos });
      for (let i = 0; i < porBajar.length && vivo; i += 4) {
        const lote = await Promise.all(porBajar.slice(i, i + 4).map((id) => traeDocOpta<DocPartido>(DOCS_OPTA.directo(id)).catch(() => null)));
        lote.forEach((d, k) => {
          const p = d ? partidoDe(d) : null;
          if (!p || !p.eventos.length) return;
          const r = posesionesDe(p);
          const g: Guardado = { L: nombreOpta(p.local.nombre), V: nombreOpta(p.visitante.nombre), rL: comprime(r.L), rV: comprime(r.V) };
          resumidos.set(porBajar[i + k], g);
          if (p.acabado) guardaCopia(porBajar[i + k], g);
        });
        hechos += lote.length;
        if (vivo) setLeyendo({ firma, hechos });
      }
      if (vivo) setVersion((v) => v + 1);
    })();
    return () => {
      vivo = false;
    };
  }, [firma]);

  const listos = ids.filter((id) => resumidos.has(id));
  const enCurso = firma !== "" && (leyendo?.firma !== firma || leyendo.hechos < faltan.length);
  return { listos, enCurso, hechos: leyendo?.firma === firma ? leyendo.hechos : 0, faltan: faltan.length };
}

/* ------------------------------------------------------------------ */
/*  FORMATOS Y COLORES                                                 */
/* ------------------------------------------------------------------ */

const pct = (v: number) => `${Math.round(v * 100)} %`;
const dec = (v: number, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
/* 07/12/2026 (jueces): lo que redondea a 0 sale «=», no «−0 pts» ni «+0 pts». */
const puntos = (d: number) => {
  const r = Math.round(Math.abs(d * 100));
  return r === 0 ? "=" : `${d > 0 ? "+" : "−"}${r}`;
};
const conPts = (d: number) => (puntos(d) === "=" ? "=" : `${puntos(d)} pts`);
/** «a», «a y b», «a, b y c». */
const enumera = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
/** Con menos de 10 minutos de balón entre los dos en una zona (todos los partidos marcados), su cifra es «tendencia». */
const SEG_TENDENCIA = 600;
/** Zona de 3 × 3 (tercio × carril) en texto: «tercio propio por la izquierda». */
const zona9EnTexto = (k: number) => {
  const c = k % 3;
  return `${NOMBRE_TERCIO[Math.floor(k / 3)].toLowerCase()} ${c === 1 ? "por dentro" : `por la ${NOMBRE_CARRIL[c]}`}`;
};
const fechaCorta = (f: string) => {
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : f;
};

/** Sobre el césped (oscuro en los dos temas): colores fijos en `style`. */
const ORO_CESPED = [242, 201, 76];
const AZUL_CESPED = [93, 169, 255];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;

const COLOR_DESENLACE: Record<Desenlace, string> = {
  remate: "#E0B33A",
  falta: "#2FBF85",
  aFavor: "#4F8FE8",
  rechace: "#9B7BEA",
  fuera: "#8A97AB",
  perdida: "#E5605F",
  fin: "#5B6678",
};

type ModoColor = "media" | "posesion";
type MedidaInicio = "salen" | "tercio" | "remate";

/* ------------------------------------------------------------------ */
/*  LA PANTALLA                                                        */
/* ------------------------------------------------------------------ */

export function PosesionSecuencias() {
  const { docs: [archivo], cargando } = useDocsOpta<[Archivo]>("opta:directo:archivo");
  const { docs: [liga] } = useDocsOpta<[DocPosesionLiga]>(DOC_POSESION_LIGA);
  /* 08/12/2026 (buscador del menú): `?equipo=` —o el último elegido en otra lectura— abre con ese equipo; elegir uno a mano manda. */
  const [elegido, setEquipo] = useState<string | null>(null);
  const pedido = useEquipoElegido();
  const [sel, setSel] = useState<{ equipo: string; ids: string[] } | null>(null);

  const estructura = useMemo(() => {
    const entradas = (archivo?.partidos ?? []).filter((p) => p?.partido && (p.equipos ?? []).length === 2 && terminado(p));
    return { entradas, liga: estructuraLiga(entradas) };
  }, [archivo]);

  const opcionesEquipo = useMemo(() => {
    const { liga: l } = estructura;
    /* 07/12/2026 (jueces): los dos grupos de Primera RFEF, con su rótulo en el desplegable (y el Castilla una sola vez). */
    return l.equipos.map((n) => ({ nombre: n, grupo: l.grupoDe.get(n) === 0 ? "Primera RFEF · grupo del Castilla" : "Primera RFEF · el otro grupo" }));
  }, [estructura]);

  /* El nombre de otra fuente («Real Zaragoza» de Wyscout) casado con el de Opta, como en el resto de áreas de Opta. */
  const delPedido = useMemo(() => (pedido ? casaEquipo(pedido, opcionesEquipo.map((o) => ({ teamId: o.nombre, equipo: o.nombre }))) : null), [pedido, opcionesEquipo]);
  const equipo = elegido ?? delPedido ?? CASTILLA_EN_OPTA;

  const partidos = useMemo(
    () =>
      estructura.entradas
        .filter((p) => (p.equipos ?? []).includes(equipo))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
        .map((p) => {
          const local = p.equipos![0] === equipo;
          const [gl, gv] = p.goles ?? [];
          const gf = local ? gl : gv, gc = local ? gv : gl;
          return {
            id: p.partido,
            fecha: String(p.fecha ?? ""),
            jornada: estructura.liga.jornadaDe.get(p.partido) ?? null,
            rival: (local ? p.equipos![1] : p.equipos![0]) ?? "",
            local,
            gf: typeof gf === "number" ? gf : null,
            gc: typeof gc === "number" ? gc : null,
          };
        }),
    [estructura, equipo],
  );

  const todos = useMemo(() => partidos.map((p) => p.id), [partidos]);
  const elegidos = useMemo(() => (sel && sel.equipo === equipo ? todos.filter((id) => sel.ids.includes(id)) : todos), [sel, equipo, todos]);
  const { listos, enCurso, hechos, faltan } = useResumenes(elegidos);
  const firmaListos = listos.join(",");

  const agregado = useMemo(() => {
    const rs: ResumenEquipo[] = [];
    for (const id of firmaListos ? firmaListos.split(",") : []) {
      const g = resumidos.get(id);
      if (!g) continue;
      if (g.L === equipo) rs.push(descomprime(id, g.rL));
      else if (g.V === equipo) rs.push(descomprime(id, g.rV));
    }
    return rs.length ? agrega(rs) : null;
  }, [firmaListos, equipo]);

  if (cargando && !archivo) return <div className="mt-5"><EsqueletoPantalla titulo="los partidos de la categoría" /></div>;
  if (!archivo || !opcionesEquipo.length) return null;

  const nombre = nombreLista(equipo);
  const media = liga?.media ?? null;
  const conMedia = media != null && media.equipos >= 8;

  return (
    <div className="mt-4 min-w-0 space-y-5">
      <Panel
        titulo="Equipo y partidos"
        subtitulo="Todo lo de abajo se cuenta sólo con los partidos marcados."
        derecha={<SelloFuente fuente="opta" poblacion={conMedia ? `media de la categoría (${media.equipos} equipos)` : "evento a evento"} partidos={agregado?.partidos} />}
      >
        <SelectorPartidos
          equipo={equipo}
          opcionesEquipo={opcionesEquipo}
          alElegirEquipo={(n) => {
            setEquipo(n);
            setSel(null);
          }}
          partidos={partidos}
          elegidos={elegidos}
          alElegir={(ids) => setSel(ids.length === todos.length ? null : { equipo, ids })}
        />
        <EnlacesEquipo equipo={equipo} partidos={partidos} />
        {enCurso && (
          <p className="mt-3 text-sm text-white/60" role="status">
            Leyendo el evento a evento… {Math.min(hechos, faltan)} de {faltan} partidos.
          </p>
        )}
      </Panel>

      {!elegidos.length && <p className="text-sm text-white/60">Marca al menos un partido.</p>}

      {agregado && (
        <>
          <PosesionPorZona a={agregado} nombre={nombre} equipo={equipo} media={conMedia ? media : null} liga={liga ?? null} parcial={elegidos.length < todos.length} />
          <Secuencias a={agregado} nombre={nombre} media={conMedia ? media : null} nuestro={equipo === CASTILLA_EN_OPTA} />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EL SELECTOR                                                        */
/* ------------------------------------------------------------------ */

type FilaPartido = { id: string; fecha: string; jornada: number | null; rival: string; local: boolean; gf: number | null; gc: number | null };

function SelectorPartidos({
  equipo,
  opcionesEquipo,
  alElegirEquipo,
  partidos,
  elegidos,
  alElegir,
}: {
  equipo: string;
  opcionesEquipo: { nombre: string; grupo: string }[];
  alElegirEquipo: (n: string) => void;
  partidos: FilaPartido[];
  elegidos: string[];
  alElegir: (ids: string[]) => void;
}) {
  const marcados = new Set(elegidos);
  const grupos = [...new Set(opcionesEquipo.map((o) => o.grupo))];
  const resumen =
    elegidos.length === partidos.length ? `Todos (${partidos.length})` : elegidos.length === 0 ? "Ninguno" : `${elegidos.length} de ${partidos.length}`;
  const boton = "rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-semibold text-white/80 hover:text-white";

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-white/70">
          <span className="shrink-0">Equipo</span>
          <select
            value={equipo}
            onChange={(e) => alElegirEquipo(e.target.value)}
            className="min-w-0 max-w-[15rem] rounded-xl border border-white/15 bg-[var(--rmcf-surface,#0b0f17)] px-3 py-2 text-sm text-white"
          >
            {grupos.map((g) => (
              <optgroup key={g} label={g}>
                {opcionesEquipo
                  .filter((o) => o.grupo === g)
                  .map((o) => (
                    <option key={o.nombre} value={o.nombre}>
                      {nombreLista(o.nombre)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="text-sm text-white/70">Partidos: <b className="text-white">{resumen}</b></span>
        <button type="button" className={boton} onClick={() => alElegir(partidos.map((p) => p.id))}>
          Todos
        </button>
        <button type="button" className={boton} onClick={() => alElegir([])}>
          Ninguno
        </button>
        <button type="button" className={boton} onClick={() => alElegir(partidos.slice(0, 5).map((p) => p.id))}>
          Últimos 5
        </button>
      </div>

      <details className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02]">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-white/80">Elegir partido a partido</summary>
        <ul className="grid min-w-0 gap-1 px-2 pb-2 sm:grid-cols-2 lg:grid-cols-3">
          {partidos.map((p) => {
            const res = p.gf == null || p.gc == null ? null : p.gf > p.gc ? "G" : p.gf < p.gc ? "P" : "E";
            const color = res === "G" ? "#2FBF85" : res === "P" ? "#E5605F" : "#8A97AB";
            return (
              <li key={p.id} className="min-w-0">
                <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-white/80 hover:bg-white/[0.04]">
                  <input
                    type="checkbox"
                    checked={marcados.has(p.id)}
                    onChange={() => alElegir(marcados.has(p.id) ? elegidos.filter((x) => x !== p.id) : partidos.filter((q) => marcados.has(q.id) || q.id === p.id).map((q) => q.id))}
                    className="h-4 w-4 shrink-0 accent-[#C8A96B]"
                  />
                  {p.jornada != null && <span className="w-9 shrink-0 text-xs font-semibold tabular-nums text-white/55">J{p.jornada}</span>}
                  <span className="min-w-0 flex-1 truncate">
                    {p.local ? "" : "en "}
                    {nombreLista(p.rival)}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-white/50">{fechaCorta(p.fecha)}</span>
                  {res && (
                    <span className="w-10 shrink-0 rounded-md px-1 text-center text-xs font-semibold tabular-nums" style={{ color: chipInk(color), backgroundColor: `${color}22` }}>
                      {p.gf}-{p.gc}
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}

/*
| SALIDAS CON EL EQUIPO YA ELEGIDO (07/12/2026, jueces): su ficha de rival y su
| balón parado (`?equipo=`, como el resto de la app) y, si nos jugó, el post de
| ese partido; con el Castilla, el post del último. Lo que no existe no sale.
*/
function EnlacesEquipo({ equipo, partidos }: { equipo: string; partidos: FilaPartido[] }) {
  const nuestro = equipo === CASTILLA_EN_OPTA;
  const conNosotros = nuestro ? partidos[0] : partidos.find((p) => p.rival === CASTILLA_EN_OPTA);
  const nombre = nombreLista(equipo);
  const enlaces = [
    !nuestro ? { href: `/rivals?equipo=${encodeURIComponent(equipo)}`, texto: `Ficha de ${nombre}` } : null,
    !nuestro ? { href: `/scout-rival-abp?equipo=${encodeURIComponent(equipo)}`, texto: `ABP de ${nombre}` } : null,
    /* 07/12/2026 (2.ª ronda, fútbol): el plan de partido contra ese rival. */
    !nuestro ? { href: `/match-preparation?equipo=${encodeURIComponent(equipo)}`, texto: `Plan de partido contra ${nombre}` } : null,
    conNosotros
      ? {
          href: urlPostDelPartido(conNosotros.fecha, nuestro ? conNosotros.rival : equipo),
          texto: nuestro ? `Post del último partido (${nombreLista(conNosotros.rival)})` : "Post de su partido contra nosotros",
        }
      : null,
  ].filter((e): e is { href: string; texto: string } => e != null);
  if (!enlaces.length) return null;
  return (
    <nav aria-label={`Más de ${nombre}`} className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
      {enlaces.map((e) => (
        <Link
          key={e.texto}
          href={e.href}
          className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white"
        >
          <span className="truncate">{e.texto}</span>
          <ArrowRight size={13} aria-hidden className="shrink-0" />
        </Link>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  EL CAMPO EN 18 ZONAS                                               */
/* ------------------------------------------------------------------ */

/** La caja de una zona en el lienzo vertical (ataca hacia arriba). */
function cajaZona(proyecta: Proyecta, z: number) {
  const f = Math.floor(z / CARRILES), c = z % CARRILES;
  const [ax, ay] = proyecta((f * 100) / FRANJAS, (c * 100) / CARRILES);
  const [bx, by] = proyecta(((f + 1) * 100) / FRANJAS, ((c + 1) * 100) / CARRILES);
  return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
}

type Celda = { fondo: string; grande?: string; chico?: string; tenue?: boolean; nota?: string };

function CampoZonas({ celdas, ariaLabel }: { celdas: Celda[]; ariaLabel: string }) {
  /* 07/12/2026 (2.ª ronda): la zona y su base al pasar el ratón o tocar la celda. */
  const [vista, setVista] = useState<number | null>(null);
  const hayNotas = celdas.some((c) => c.nota);
  return (
    <>
    <CampoOpta vertical ariaLabel={ariaLabel} maxAlto={560}>
      {(proyecta) => (
        <g>
          {celdas.map((c, z) => {
            const k = cajaZona(proyecta, z);
            return (
              <g key={z} onMouseEnter={() => setVista(z)} onClick={() => setVista(z)} style={{ cursor: c.nota ? "pointer" : undefined }}>
                {c.nota ? <title>{c.nota}</title> : null}
                <rect x={k.x + 3} y={k.y + 3} width={k.w - 6} height={k.h - 6} rx={10} style={{ fill: c.fondo, stroke: "rgba(255,255,255,0.10)", strokeWidth: 2 }} />
                {c.tenue && c.grande && (
                  <text x={k.x + k.w / 2} y={k.y + 34} textAnchor="middle" style={{ fill: "rgba(255,255,255,0.75)", fontSize: 24, fontWeight: 600 }}>
                    tendencia
                  </text>
                )}
                {c.grande && (
                  <text x={k.x + k.w / 2} y={k.y + k.h / 2 + (c.chico ? 4 : 22)} textAnchor="middle" style={{ fill: c.tenue ? "rgba(255,255,255,0.6)" : "#fff", fontSize: 62, fontWeight: 700 }}>
                    {c.grande}
                  </text>
                )}
                {c.chico && (
                  <text x={k.x + k.w / 2} y={k.y + k.h / 2 + 46} textAnchor="middle" style={{ fill: "rgba(255,255,255,0.85)", fontSize: 30, fontWeight: 600 }}>
                    {c.chico}
                  </text>
                )}
                {vista === z && <rect x={k.x + 3} y={k.y + 3} width={k.w - 6} height={k.h - 6} rx={10} style={{ fill: "none", stroke: "rgba(255,255,255,0.85)", strokeWidth: 4 }} />}
              </g>
            );
          })}
        </g>
      )}
    </CampoOpta>
    {hayNotas && (
      <p className="mt-1 min-h-[20px] text-[12px] leading-snug text-white/75" aria-live="polite">
        {vista != null && celdas[vista]?.nota ? celdas[vista].nota : "Pasa el ratón por una zona (o tócala) para ver cuál es y su base."}
      </p>
    )}
    </>
  );
}

function PieCampo() {
  return (
    <div className="mt-1 flex justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">
      <span>← su izquierda</span>
      <span>su derecha →</span>
    </div>
  );
}

function Escala({ izquierda, derecha, colores }: { izquierda: string; derecha: string; colores: [number[], number[]] }) {
  return (
    <div className="mt-2" aria-hidden>
      <span className="block h-2 rounded-full" style={{ background: `linear-gradient(to right, ${rgba(colores[0], 0.75)}, rgba(255,255,255,0.08), ${rgba(colores[1], 0.75)})` }} />
      <span className="mt-0.5 flex justify-between gap-2 text-[10px] text-white/55">
        <span>{izquierda}</span>
        <span className="text-right">{derecha}</span>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  POSESIÓN POR ZONA                                                  */
/* ------------------------------------------------------------------ */

function PosesionPorZona({
  a,
  nombre,
  equipo,
  media,
  liga,
  parcial,
}: {
  a: Agregado;
  nombre: string;
  equipo: string;
  media: DocPosesionLiga["media"] | null;
  /** Los equipos de la categoría, para el puesto en posesión. */
  liga: DocPosesionLiga | null;
  /** No están marcados todos sus partidos. */
  parcial: boolean;
}) {
  const [modo, setModo] = useState<ModoColor>("media");
  const conMedia = media != null && modo === "media";

  const dif = a.cuota.map((v, z) => (v != null && media?.cuota[z] != null ? v - media.cuota[z]! : null));
  /*
  | 07/12/2026 (jueces): el titular no mira las dos áreas (en la propia pesa el
  | balón de nuestro portero y en la rival el del suyo: saques y blocajes), y
  | con un empate en la diferencia nombra las zonas empatadas (hasta tres) o
  | dice el criterio (la más adelantada).
  */
  const validas = dif
    .map((d, z) => ({ d, z }))
    .filter((x): x is { d: number; z: number } => x.d != null && Math.floor(x.z / CARRILES) > 0 && Math.floor(x.z / CARRILES) < FRANJAS - 1);
  const rd = (d: number) => Math.round(d * 100);
  const extremo = (signo: 1 | -1) => {
    if (!validas.length) return null;
    const tope = signo > 0 ? Math.max(...validas.map((x) => rd(x.d))) : Math.min(...validas.map((x) => rd(x.d)));
    /* Las empatadas, de la más adelantada a la más atrasada. */
    const iguales = validas.filter((x) => rd(x.d) === tope).sort((x, y) => y.z - x.z);
    const d = iguales[0].d;
    /* 07/12/2026 (2.ª ronda): todas las empatadas, con su nombre (hasta cinco; más, las cuatro más adelantadas y cuántas más). */
    const nombres = iguales.map((x) => zonaEnTexto(x.z));
    const zonas = nombres.length <= 5 ? enumera(nombres) : `${nombres.slice(0, 4).join(", ")} y ${nombres.length - 4} más`;
    return { d, zonas, empate: iguales.length };
  };
  const mas = extremo(1);
  const menos = extremo(-1);

  /*
  | 07/12/2026 (jueces, fútbol): «(la categoría, 50 %)» no decía nada (la media
  | de una liga es siempre el 50 %). En su lugar, el puesto entre los equipos de
  | la categoría («6.º de 40 en posesión»).
  */
  const puesto = (() => {
    if (a.cuotaTotal == null || !liga?.equipos?.length) return "";
    const otros = liga.equipos.filter((e) => e.nombre !== equipo && e.cuotaTotal != null);
    if (otros.length < 7) return "";
    const n = otros.filter((e) => (e.cuotaTotal as number) > (a.cuotaTotal as number)).length + 1;
    return `: ${n}.º de ${otros.length + 1} en posesión${parcial ? " (con los partidos marcados, frente a la temporada de los demás)" : ""}`;
  })();

  /* La línea de arriba. */
  let titular: string;
  let texto: string;
  const total = a.cuotaTotal != null ? `Tiene el balón el ${pct(a.cuotaTotal)} del tiempo${puesto}.` : "";
  if (media && mas && menos && (mas.d >= 0.04 || menos.d <= -0.04)) {
    titular =
      mas.d >= 0.04
        ? `Donde más se adueña del balón: ${mas.zonas} (${puntos(mas.d)} sobre la media${mas.empate > 1 && mas.empate <= 3 ? ", empatadas" : ""})`
        : `Por debajo de la media en ${menos.zonas} (${puntos(menos.d)})`;
    texto = `${total} ${menos.d <= -0.04 && mas.d >= 0.04 ? `Donde menos, frente a la media: ${menos.zonas} (${puntos(menos.d)}).` : ""}`;
  } else {
    const fuera = a.cuota.map((v, z) => ({ v, z })).filter((x): x is { v: number; z: number } => x.v != null && Math.floor(x.z / CARRILES) >= 2);
    const top = fuera.sort((x, y) => y.v - x.v)[0];
    titular = top ? `Donde más balón tiene fuera de su campo de salida: ${zonaEnTexto(top.z)} (${pct(top.v)})` : "Posesión por zonas";
    texto = total;
  }

  const celdas: Celda[] = a.cuota.map((v, z) => {
    const minutos = (a.tiempo[z] + a.tiempoRival[z]) / 60;
    if (v == null) return { fondo: "rgba(255,255,255,0.03)", nota: `${nombreZona(z)}: menos de minuto y medio de balón entre los dos, sin cifra.` };
    const d = dif[z];
    /* 07/12/2026 (jueces): con pocos minutos de balón en la zona, «tendencia» y el color atenuado. */
    const tenue = a.tiempo[z] + a.tiempoRival[z] < SEG_TENDENCIA;
    const apaga = tenue ? 0.5 : 1;
    /* 07/12/2026 (2.ª ronda, análisis): al pasar o tocar, la zona y su base. */
    const nota = `${nombreZona(z)}: ${pct(v)} de la posesión, con ${dec(minutos)} min de balón entre los dos en ${a.partidos} ${a.partidos === 1 ? "partido" : "partidos"}${d != null && media ? ` · ${conPts(d)} frente a la media de la categoría` : ""}${tenue ? " · tendencia (menos de 10 min)" : ""}.`;
    if (conMedia && d != null) {
      const fuerza = Math.min(1, Math.abs(d) / 0.15);
      return { fondo: rgba(d >= 0 ? ORO_CESPED : AZUL_CESPED, (0.08 + fuerza * 0.55) * apaga), grande: pct(v), chico: conPts(d), tenue, nota };
    }
    const fuerza = Math.min(1, Math.abs(v - 0.5) / 0.35);
    return { fondo: rgba(v >= 0.5 ? ORO_CESPED : AZUL_CESPED, (0.08 + fuerza * 0.55) * apaga), grande: pct(v), tenue, nota };
  });
  const hayTenues = celdas.some((c) => c.tenue);

  return (
    <Panel
      titulo="Posesión por zona"
      subtitulo={`${nombre}: de cada minuto con el balón en esa zona, qué parte es suya (el resto, del rival).`}
      derecha={
        media ? (
          <Botonera
            etiqueta="Color de las zonas"
            valor={modo}
            alCambiar={setModo}
            opciones={[
              { clave: "media", nombre: "Frente a la media" },
              { clave: "posesion", nombre: "Posesión" },
            ]}
          />
        ) : undefined
      }
    >
      <h3 className="fuente-club text-[20px] font-bold uppercase leading-[1.1] text-white sm:text-[26px]">{titular}</h3>
      {texto.trim() && <p className="mt-1 text-sm leading-6 text-white/70">{texto.trim()}</p>}

      <div className="mt-3 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-white/50">↑ ataca hacia arriba · portería rival</p>
          <CampoZonas celdas={celdas} ariaLabel={`Posesión de ${nombre} por zona`} />
          <PieCampo />
          {conMedia ? (
            <Escala izquierda="menos balón que la media" derecha="más balón que la media" colores={[AZUL_CESPED, ORO_CESPED]} />
          ) : (
            <Escala izquierda="manda el rival" derecha="manda el equipo" colores={[AZUL_CESPED, ORO_CESPED]} />
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <RepartoFranjas a={a} />
          <p className="text-[11px] leading-5 text-white/55">
            Cifra grande: % de posesión del equipo en la zona (su tiempo con el balón allí frente al del rival en la misma zona). {conMedia && "Debajo, puntos por encima (+) o por debajo (−) de la media de los equipos de la categoría; el color lo marca. "}
            Tiempo con balón estimado del evento a evento de Opta: dentro de cada posesión, el rato entre una acción y la siguiente (hasta 12 s) se reparte entre las dos zonas. Zonas sin minuto y medio de balón entre los dos, en blanco
            {hayTenues ? "; con menos de 10 minutos, «tendencia» y el color atenuado" : ""}.{conMedia ? " «=»: igual que la media." : ""}
            {equipo === CASTILLA_EN_OPTA ? "" : ` Equipo: ${nombre}.`}
          </p>
          <p className="text-[11px] leading-5 text-white/55">
            Las dos áreas cuentan el balón de los porteros (saques y blocajes): en el área propia pesa el del portero del equipo, que la sube, y en la rival el del portero contrario, que la baja. Por eso el titular no las mira.
          </p>
        </div>
      </div>
    </Panel>
  );
}

/** Dónde pasa su tiempo con balón, por franja (de su área a la rival). */
function RepartoFranjas({ a }: { a: Agregado }) {
  const porFranja = Array.from({ length: FRANJAS }, (_, f) => a.reparto.slice(f * CARRILES, f * CARRILES + CARRILES).reduce((x, y) => x + y, 0));
  const max = Math.max(...porFranja, 0.01);
  const porCarril = Array.from({ length: CARRILES }, (_, c) => a.reparto.filter((_, z) => z % CARRILES === c).reduce((x, y) => x + y, 0));
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Dónde tiene el balón</p>
      <ul className="mt-2 space-y-1.5">
        {[...porFranja.keys()].reverse().map((f) => (
          <li key={f} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-xs text-white/75">
            <span className="truncate">{NOMBRE_FRANJA[f]}</span>
            <span className="h-3 min-w-0 rounded-full bg-white/[0.05]">
              <span className="block h-3 rounded-full" style={{ width: `${(porFranja[f] / max) * 100}%`, backgroundColor: "#C8A96B" }} />
            </span>
            <span className="text-right font-semibold tabular-nums text-white">{pct(porFranja[f])}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-white/65">
        Por carriles: izquierda <b className="tabular-nums text-white">{pct(porCarril[2])}</b> · centro <b className="tabular-nums text-white">{pct(porCarril[1])}</b> · derecha{" "}
        <b className="tabular-nums text-white">{pct(porCarril[0])}</b> de su tiempo con balón.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  SECUENCIAS                                                         */
/* ------------------------------------------------------------------ */

function Secuencias({ a, nombre, media, nuestro }: { a: Agregado; nombre: string; media: DocPosesionLiga["media"] | null; nuestro: boolean }) {
  const s = cifrasSecuencias(a);
  const [medida, setMedida] = useState<MedidaInicio>("tercio");
  if (!s || a.todas.n < MIN_POSESIONES) return null;
  const m = media?.secuencias ?? null;

  /* La línea de arriba: la longitud que más llega y la zona de salida que menos. */
  const largas = a.longitudes["10+"];
  const salidas = a.porInicio
    .map((g, z) => ({ g, z }))
    .filter(({ g, z }) => Math.floor(z / CARRILES) <= 3 && g.n >= MIN_POSESIONES)
    .map(({ g, z }) => ({ z, v: g.tercio / g.n, n: g.n }));
  const mejor = [...salidas].sort((x, y) => y.v - x.v)[0];
  const peor = [...salidas].sort((x, y) => x.v - y.v)[0];
  const titular = m
    ? s.pases >= m.pases * 1.1
      ? `Posesiones más largas que la media: ${dec(s.pases)} pases (categoría ${dec(m.pases)})`
      : s.pases <= m.pases * 0.9
        ? `Posesiones más cortas que la media: ${dec(s.pases)} pases (categoría ${dec(m.pases)})`
        : `Posesiones de ${dec(s.pases)} pases de media, como la categoría`
    : `${dec(s.porPartido)} posesiones por partido, de ${dec(s.pases)} pases de media`;
  const frases: string[] = [];
  frases.push(`Llega al último tercio el ${pct(s.tercio)} de las veces${m ? ` (media ${pct(m.tercio)})` : ""} y acaba en remate el ${pct(s.remate)}${m ? ` (media ${pct(m.remate)})` : ""}.`);
  if (largas.n >= MIN_POSESIONES) frases.push(`Las de 10 pases o más llegan al último tercio el ${pct(largas.tercio / largas.n)}.`);
  if (mejor && peor && mejor.z !== peor.z && mejor.v - peor.v >= 0.1)
    frases.push(`Las que salen de ${zonaEnTexto(mejor.z)} llegan más (${pct(mejor.v)}); las de ${zonaEnTexto(peor.z)}, menos (${pct(peor.v)}).`);

  /* 07/12/2026 (2.ª ronda, análisis): la media de la categoría zona a zona (opta:posesion-liga), si el documento ya la trae. */
  const porZona = media?.porZona ?? null;
  const celdas: Celda[] = a.porInicio.map((g, z) => {
    const franja = Math.floor(z / CARRILES);
    if (medida === "salen") {
      if (!g.n) return { fondo: "rgba(255,255,255,0.03)" };
      const max = Math.max(...a.porInicio.map((x) => x.n));
      return {
        fondo: rgba(ORO_CESPED, 0.06 + (g.n / max) * 0.6),
        grande: dec(g.n / a.partidos),
        chico: pct(g.n / a.todas.n),
        nota: `${nombreZona(z)}: empiezan aquí ${dec(g.n / a.partidos)} posesiones por partido (${g.n} en ${a.partidos}), el ${pct(g.n / a.todas.n)} del total.`,
      };
    }
    if (g.n < MIN_POSESIONES || (medida === "tercio" && franja >= 4)) return { fondo: "rgba(255,255,255,0.03)" };
    const v = medida === "tercio" ? g.tercio / g.n : g.remate / g.n;
    const tope = medida === "tercio" ? 0.8 : 0.3;
    const ref = porZona ? porZona[medida][z] : null;
    return {
      fondo: rgba(ORO_CESPED, 0.06 + Math.min(1, v / tope) * 0.6),
      grande: pct(v),
      chico: ref != null ? `${puntos(v - ref)} · de ${g.n}` : `de ${g.n}`,
      nota: `${nombreZona(z)}: de las ${g.n} posesiones que empiezan aquí, ${medida === "tercio" ? "llega al último tercio" : "acaba en remate"} el ${pct(v)}${ref != null ? `; la categoría, el ${pct(ref)} (${conPts(v - ref)})` : ""}.`,
    };
  });

  return (
    <Panel titulo="Secuencias de pase" subtitulo={`${nombre}: cada posesión, de que coge el balón hasta que lo pierde, remata, sale o se para el juego.`}>
      <h3 className="fuente-club text-[20px] font-bold uppercase leading-[1.1] text-white sm:text-[26px]">{titular}</h3>
      <p className="mt-1 text-sm leading-6 text-white/70">{frases.join(" ")}</p>

      <ul className="mt-3 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-5">
        <Cifra rotulo="Posesiones por partido" valor={dec(s.porPartido)} media={m ? dec(m.porPartido) : null} />
        <Cifra rotulo="Pases por posesión" valor={dec(s.pases)} media={m ? dec(m.pases) : null} />
        <Cifra rotulo="Duración media" valor={`${dec(s.seg)} s`} media={m ? `${dec(m.seg)} s` : null} />
        <Cifra rotulo="Llegan al último tercio" valor={pct(s.tercio)} media={m ? pct(m.tercio) : null} />
        <Cifra rotulo="Acaban en remate" valor={pct(s.remate)} media={m ? pct(m.remate) : null} className="col-span-2 sm:col-span-1" />
      </ul>

      <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
        <Longitudes a={a} media={m} />
        <DesenlacesPorTercio a={a} />
      </div>

      <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Según dónde empiezan</p>
            <Botonera
              etiqueta="Qué se ve en cada zona"
              valor={medida}
              alCambiar={setMedida}
              opciones={[
                { clave: "tercio", nombre: "Llegan al último tercio" },
                { clave: "remate", nombre: "Acaban en remate" },
                { clave: "salen", nombre: "Empiezan aquí" },
              ]}
            />
          </div>
          <CampoZonas celdas={celdas} ariaLabel={`Posesiones de ${nombre} según la zona donde empiezan`} />
          <PieCampo />
          <p className="mt-2 text-[11px] leading-5 text-white/55">
            {medida === "salen"
              ? "Cifra grande: posesiones por partido que empiezan en la zona; debajo, su parte del total."
              : medida === "tercio"
                ? `De las posesiones que empiezan en la zona, qué parte llega al último tercio (alguna acción o un pase bueno que acaba a partir del 66,7 % del largo). En el último tercio no se cuenta (ya están). Debajo, ${porZona ? "los puntos frente a la media de la categoría en esa zona y " : ""}cuántas son; con menos de ${MIN_POSESIONES}, en blanco.`
                : `De las posesiones que empiezan en la zona, qué parte acaba en remate. Debajo, ${porZona ? "los puntos frente a la media de la categoría en esa zona y " : ""}cuántas son; con menos de ${MIN_POSESIONES}, en blanco.`}
          </p>
        </div>
        <Flujos a={a} nombre={nombre} media={porZona?.flujos ?? null} />
      </div>

      <Inicios a={a} />
      {nuestro ? (
        <Entrenar>
          <QueEntrenamos a={a} media={media} />
        </Entrenar>
      ) : null}
    </Panel>
  );
}

/*
| QUÉ ENTRENAMOS (07/12/2026, jueces, 2.ª ronda, marketing). Con el Castilla,
| al pie de las secuencias: la salida (tercio propio) que menos llega al
| último tercio, con su base, frente a la que más llega y a la media de la
| categoría (de esa zona si el documento la trae; si no, de todas sus
| posesiones). La tarea mide esa cifra y el objetivo es la media. Sin media o
| si ya está en ella, no sale.
*/
function QueEntrenamos({ a, media }: { a: Agregado; media: DocPosesionLiga["media"] | null }) {
  const salidas = a.porInicio
    .map((g, z) => ({ g, z }))
    .filter(({ g, z }) => Math.floor(z / CARRILES) <= 1 && g.n >= MIN_POSESIONES)
    .map(({ g, z }) => ({ z, v: g.tercio / g.n, n: g.n }));
  const peor = [...salidas].sort((x, y) => x.v - y.v)[0];
  if (!peor || !media) return null;
  const deZona = media.porZona?.tercio[peor.z] ?? null;
  const ref = deZona ?? media.secuencias?.tercio ?? null;
  if (ref == null || peor.v >= ref) return null;
  const mejores = a.porInicio
    .map((g, z) => ({ z, v: g.n >= MIN_POSESIONES && Math.floor(z / CARRILES) <= 3 ? g.tercio / g.n : -1, n: g.n }))
    .sort((x, y) => y.v - x.v);
  const mejor = mejores[0] && mejores[0].v > peor.v ? mejores[0] : null;
  return (
    <div className="mt-5 min-w-0 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-3.5 py-3">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#C8A96B]">Qué entrenamos</p>
      <p className="mt-1 text-[13.5px] leading-snug text-white">
        La salida desde {zonaEnTexto(peor.z)} llega al último tercio el <b>{pct(peor.v)}</b> (de {peor.n} posesiones)
        {mejor ? `, frente al ${pct(mejor.v)} (de ${mejor.n}) de las que empiezan en ${zonaEnTexto(mejor.z)}` : ""}; la media de la categoría
        {deZona != null ? " en esa zona" : ", con todas sus posesiones,"} es el <b>{pct(ref)}</b>.
      </p>
      <p className="mt-1 text-[13px] leading-snug text-white/75">
        Tarea de salida de balón desde {zonaEnTexto(peor.z)} (contra presión, con apoyo interior y cambio de orientación), contando en cada serie cuántas posesiones llegan al último tercio; objetivo, la media de la categoría ({pct(ref)}).
      </p>
    </div>
  );
}

function Cifra({ rotulo, valor, media, className = "" }: { rotulo: string; valor: string; media: string | null; className?: string }) {
  return (
    <li className={`min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 ${className}`}>
      <p className="text-[11px] font-semibold uppercase leading-4 tracking-[0.1em] text-white/50">{rotulo}</p>
      <p className="fuente-club mt-1 text-[28px] font-bold leading-none tabular-nums text-white">{valor}</p>
      {media && <p className="mt-1 text-[11px] tabular-nums text-white/55">categoría {media}</p>}
    </li>
  );
}

function Longitudes({ a, media }: { a: Agregado; media: NonNullable<DocPosesionLiga["media"]["secuencias"]> | null }) {
  const n = a.todas.n;
  const max = Math.max(...LONGITUDES.map((l) => a.longitudes[l].n / n), ...(media ? LONGITUDES.map((l) => media.longitudes[l]) : []), 0.01);
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Cuántos pases encadena</p>
      <ul className="mt-2 space-y-2.5">
        {LONGITUDES.map((l) => {
          const g = a.longitudes[l];
          const parte = g.n / n;
          return (
            <li key={l} className="min-w-0">
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 text-xs text-white/75">
                <span className="truncate">{NOMBRE_LONGITUD[l]}</span>
                <span className="relative h-4 min-w-0 rounded-md bg-white/[0.05]">
                  <span className="block h-4 rounded-md" style={{ width: `${(parte / max) * 100}%`, backgroundColor: "#C8A96B" }} />
                  {media && (
                    <span
                      className="absolute -top-0.5 h-5 w-0.5 rounded"
                      style={{ left: `${(media.longitudes[l] / max) * 100}%`, backgroundColor: chipInk("#4F8FE8") }}
                      title={`Categoría: ${pct(media.longitudes[l])}`}
                    />
                  )}
                </span>
                <span className="text-right font-semibold tabular-nums text-white">{pct(parte)}</span>
              </div>
              {g.n >= MIN_POSESIONES && (
                <p className="mt-0.5 pl-[6rem] text-[11px] leading-4 text-white/55">
                  {dec(g.n / a.partidos)} por partido · último tercio {pct(g.tercio / g.n)} · remate {pct(g.remate / g.n)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Pases = pases buenos de la posesión. «Sin pase»: robos que se pierden o se despejan sin dar uno bueno.{media && " La raya azul es la media de la categoría."}
      </p>
    </div>
  );
}

function DesenlacesPorTercio({ a }: { a: Agregado }) {
  const filas = [
    ...[2, 1, 0].map((t) => ({ rotulo: `Empiezan en el ${NOMBRE_TERCIO[t].toLowerCase()}`, d: a.desenlaces[t] })),
    { rotulo: "Todas", d: a.desenlacesTotal },
  ].map((f) => ({ ...f, n: DESENLACES.reduce((x, k) => x + f.d[k], 0) }));
  const presentes = DESENLACES.filter((k) => a.desenlacesTotal[k] > 0);
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Cómo acaban, según dónde empiezan</p>
      <ul className="mt-2 space-y-2.5">
        {filas
          .filter((f) => f.n >= MIN_POSESIONES)
          .map((f) => (
            <li key={f.rotulo} className="min-w-0">
              <p className="text-xs text-white/75">
                {f.rotulo} <span className="tabular-nums text-white/50">· {f.n}</span>
              </p>
              <div className="mt-1 flex h-6 min-w-0 overflow-hidden rounded-md">
                {DESENLACES.filter((k) => f.d[k] > 0).map((k) => {
                  const parte = f.d[k] / f.n;
                  return (
                    <span
                      key={k}
                      className="flex min-w-0 items-center justify-center text-[10px] font-bold tabular-nums"
                      style={{ width: `${parte * 100}%`, backgroundColor: COLOR_DESENLACE[k], color: "#0B0F14" }}
                      title={`${NOMBRE_DESENLACE[k]}: ${f.d[k]} (${pct(parte)})`}
                    >
                      {/* 07/12/2026 (jueces): cifra en todos los trozos del 5 % o más; en los estrechos, sólo el número. */}
                      {parte >= 0.09 ? pct(parte) : parte >= 0.05 ? Math.round(parte * 100) : ""}
                    </span>
                  );
                })}
              </div>
            </li>
          ))}
      </ul>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/65">
        {presentes.map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COLOR_DESENLACE[k] }} />
            {NOMBRE_DESENLACE[k]}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Cifras en %; en los trozos estrechos (del 5 al 8 %), sólo el número. Remate: acaba en un tiro. Falta a favor: le hacen falta. Córner o banda a favor: el rival la echa fuera. Despeje o rechace: el rival la toca sin quedársela y la recupera el equipo. Fuera: la echa fuera el equipo y saca el rival. Pérdida: el rival se la queda en juego.
      </p>
      {/* 07/12/2026 (jueces, 2.ª ronda): todas las cifras, también las de los trozos pequeños, en una tabla plegable (y sin depender del color). */}
      <details className="group mt-2 min-w-0">
        <summary className="inline-flex min-h-9 cursor-pointer list-none items-center text-[12px] font-medium text-[#C8A96B] [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver en tabla ▾</span>
          <span className="hidden group-open:inline">Plegar la tabla ▴</span>
        </summary>
        <div className="mt-1 overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-[11.5px] tabular-nums">
            <thead>
              <tr className="text-[10.5px] uppercase tracking-[0.08em] text-white/50">
                <th className="py-1 pr-2 font-semibold">Empiezan en</th>
                {presentes.map((k) => (
                  <th key={k} className="py-1 pr-2 text-right font-semibold">
                    {NOMBRE_DESENLACE[k]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-white/80">
              {filas
                .filter((x) => x.n >= MIN_POSESIONES)
                .map((x) => (
                  <tr key={x.rotulo}>
                    <th scope="row" className="py-1 pr-2 font-medium text-white">
                      {x.rotulo.replace(/^Empiezan en el /, "")} <span className="font-normal text-white/50">· {x.n}</span>
                    </th>
                    {presentes.map((k) => (
                      <td key={k} className="py-1 pr-2 text-right">
                        {pct(x.d[k] / x.n)}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** De zona (3 × 3) de inicio a zona de fin: las flechas más repetidas. */
function Flujos({ a, nombre, media }: { a: Agregado; nombre: string; media: number[][] | null }) {
  const id = useId().replace(/:/g, "");
  const lista: { de: number; a: number; n: number }[] = [];
  let quietas = 0;
  a.flujos.forEach((fila, i) =>
    fila.forEach((n, j) => {
      if (i === j) quietas += n;
      else if (n > 0) lista.push({ de: i, a: j, n });
    }),
  );
  const top = lista.sort((x, y) => y.n - x.n).filter((f) => f.n >= MIN_POSESIONES).slice(0, 8);
  if (!top.length) return null;
  const max = top[0].n;
  /* Centro de cada zona 3 × 3 en coordenadas de Opta. */
  const centro = (k: number): [number, number] => [((Math.floor(k / 3) + 0.5) * 100) / 3, (((k % 3) + 0.5) * 100) / 3];

  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/55">De dónde a dónde van</p>
      <CampoOpta vertical ariaLabel={`Flujos de las posesiones de ${nombre}: de la zona donde empiezan a la zona donde acaban`} maxAlto={560}>
        {(proyecta) => (
          <g>
            <defs>
              <marker id={`punta-${id}`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: "#F2C94C" }} />
              </marker>
            </defs>
            {[1, 2].map((k) => {
              const [x0, y0] = proyecta((k * 100) / 3, 0);
              const [x1, y1] = proyecta((k * 100) / 3, 100);
              const [u0, v0] = proyecta(0, (k * 100) / 3);
              const [u1, v1] = proyecta(100, (k * 100) / 3);
              return (
                <g key={k} style={{ stroke: "rgba(255,255,255,0.14)", strokeWidth: 2, strokeDasharray: "10 10" }}>
                  <line x1={x0} y1={y0} x2={x1} y2={y1} />
                  <line x1={u0} y1={v0} x2={u1} y2={v1} />
                </g>
              );
            })}
            {top.map((f) => {
              const [ax, ay] = proyecta(...centro(f.de));
              const [bx, by] = proyecta(...centro(f.a));
              /* Un poco de lado, para que ida y vuelta no se pisen. */
              const dx = bx - ax, dy = by - ay;
              const largo = Math.hypot(dx, dy) || 1;
              const nx = (-dy / largo) * 22, ny = (dx / largo) * 22;
              const recorte = 46;
              const sx = ax + (dx / largo) * recorte + nx, sy = ay + (dy / largo) * recorte + ny;
              const ex = bx - (dx / largo) * recorte + nx, ey = by - (dy / largo) * recorte + ny;
              const ancho = 6 + (f.n / max) * 24;
              return (
                <g key={`${f.de}-${f.a}`}>
                  <line x1={sx} y1={sy} x2={ex} y2={ey} markerEnd={`url(#punta-${id})`} style={{ stroke: "rgba(242,201,76,0.85)", strokeWidth: ancho, strokeLinecap: "round" }} />
                  <text x={(sx + ex) / 2 + nx * 1.6} y={(sy + ey) / 2 + ny * 1.6 + 10} textAnchor="middle" style={{ fill: "#fff", fontSize: 30, fontWeight: 700, paintOrder: "stroke", stroke: "rgba(0,0,0,0.6)", strokeWidth: 6 }}>
                    {dec(f.n / a.partidos)}
                    {/* 07/12/2026 (2.ª ronda): la diferencia con la categoría, en posesiones por partido. */}
                    {media ? ` (${f.n / a.partidos - media[f.de][f.a] >= 0 ? "+" : "−"}${dec(Math.abs(f.n / a.partidos - media[f.de][f.a]))})` : ""}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </CampoOpta>
      {/* 07/12/2026 (jueces, marketing, 2.ª ronda): la flecha más gruesa, pegada al propio gráfico. */}
      <p className="mt-1 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[12.5px] font-semibold leading-snug text-white">
        Flecha más gruesa: {zona9EnTexto(top[0].de)} → {zona9EnTexto(top[0].a)} · {dec(top[0].n / a.partidos)} por partido
        {media ? ` (categoría ${dec(media[top[0].de][top[0].a])})` : ""}
      </p>
      <PieCampo />
      <p className="mt-1 text-[11px] leading-5 text-white/55">
        Campo en 9 zonas (tercios × carriles). Cada flecha va de la zona donde empieza la posesión a la zona donde acaba; el grosor y la cifra, cuántas por partido{media ? " (entre paréntesis, la diferencia con la media de la categoría)" : ""} (sólo las {top.length} más repetidas, con {MIN_POSESIONES} o más).
        {quietas > 0 && ` Empiezan y acaban en la misma zona ${pct(quietas / a.todas.n)} de las posesiones (no llevan flecha).`}
      </p>
    </div>
  );
}

function Inicios({ a }: { a: Agregado }) {
  const n = a.todas.n;
  const lista = (Object.keys(a.inicios) as Inicio[])
    .map((k) => ({ k, g: a.inicios[k] }))
    .filter(({ g }) => g.n >= MIN_POSESIONES)
    .sort((x, y) => y.g.n - x.g.n);
  if (!lista.length) return null;
  return (
    <div className="mt-5 min-w-0">
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Cómo empiezan</p>
      <ul className="mt-2 grid min-w-0 gap-2 sm:grid-cols-3">
        {lista.map(({ k, g }) => (
          <li key={k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white/70">
            <p className="font-semibold text-white">
              {NOMBRE_INICIO[k]} <span className="tabular-nums text-white/60">· {pct(g.n / n)}</span>
            </p>
            <p className="mt-0.5 tabular-nums">
              {dec(g.pases / g.n)} pases · último tercio {pct(g.tercio / g.n)} · remate {pct(g.remate / g.n)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

