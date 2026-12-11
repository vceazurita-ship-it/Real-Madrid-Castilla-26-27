/**
 * EL VÍDEO DE CADA LISTA DE HUDL DE UN JUGADOR RIVAL (11/12/2026).
 *
 * El analista: «deben aparecer en Clips rival y que tengan la misma
 * funcionalidad de los clips rival que me das tú; crea una subsección». Cada
 * lista «RIVAL - JUGADOR» de Hudl (lib/hudl-clips.ts) se monta en UN vídeo como
 * los de Opta: carátula del club, cada clip con su rótulo (jugador, etiqueta de
 * Wyscout y partido) y, si el analista lo marca, la pausa con lupa y el haz.
 * Se edita con el mismo editor (components/laboratorio/EditorClips.tsx,
 * sección «hudl» de lib/clips-edicion.ts), se vuelve a montar con el mismo
 * encargo (`clips-video`) y se sube a YouTube igual.
 *
 * Lo monta scripts/hudl-montaje.mjs (tras cada pasada de hudl-clips-rival.mjs
 * y con «Volver a montar»). Documento `hudl:clips-montaje`, sólo del
 * administrador (/api/opta/clips-jugador?hudl=1); vídeo y fotogramas en
 * `privado/hudl-lista/` de B2.
 *
 * CADA CLIP COMO CORTE: `partido` = id del clip en Hudl, `parte` 0, `segundo`
 * 0. El «momento» es la mitad del clip de Hudl; `antes` y `despues` cuentan
 * desde ahí. Para poder alargar, el script baja además un «bruto» con margen
 * (`ClipHudl.bruto`); sin bruto, el montaje recorta a lo que dio Hudl.
 *
 * Módulo puro (lo usan la pantalla y los scripts por cargador-ts.cjs).
 */

import type { CorteEditado, MontajeHecho } from "@/lib/clips-edicion";
import type { ListaHudl } from "@/lib/hudl-clips";
import { mismoEquipo } from "@/lib/rivals/resumen-de-partido";
import { desnuda } from "@/lib/rivals/youtube-listas";

export const CLAVE_HUDL_MONTAJE = "hudl:clips-montaje";

/** Un clip ya montado, como los de Opta (lib/opta-clips-jugador.ts), con lo que dura en el vídeo. */
export type CorteHudlMontado = {
  partido: string;
  parte: number;
  segundo: number;
  tipo: string;
  fortaleza: string;
  titulo?: string;
  que: string;
  antes: number;
  despues: number;
  dura: number;
  fecha?: string;
  rival?: string;
  marcado?: string;
  tMarca?: number;
};

export type MontajeLista = {
  /** «ZARAGOZA - J. JARDI», como en Hudl. */
  titulo: string;
  rival: string;
  nombre?: string;
  dorsal?: string;
  /** Cómo se llama en la ficha de Plantillas rivales («Jardí»); si no casa, el de la lista. */
  jugador?: string;
  url?: string;
  ruta?: string;
  bytes?: number;
  /** Si no cambia (clips, edición y versión del montaje), no se vuelve a montar. */
  firma?: string;
  en?: string;
  /** Segundos de carátula delante del primer clip. */
  portada: number;
  segundos?: number;
  cortes: CorteHudlMontado[];
  /** clave del corte → fotograma en B2 (para marcar al jugador). */
  fotos: Record<string, string>;
  /** Cómo fue el último «Volver a montar». */
  montaje?: MontajeHecho;
};

export type DocHudlMontaje = { listas: Record<string, MontajeLista>; actualizado?: string };

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function normalizaDocHudlMontaje(crudo: unknown): DocHudlMontaje {
  const d = (crudo && typeof crudo === "object" ? crudo : {}) as Partial<DocHudlMontaje>;
  const listas: Record<string, MontajeLista> = {};
  for (const [id, l] of Object.entries(d.listas && typeof d.listas === "object" ? d.listas : {})) {
    if (!l || typeof l !== "object") continue;
    listas[id] = {
      ...l,
      titulo: String(l.titulo ?? ""),
      rival: String(l.rival ?? ""),
      portada: num(l.portada, 0),
      cortes: Array.isArray(l.cortes) ? l.cortes : [],
      fotos: l.fotos && typeof l.fotos === "object" ? l.fotos : {},
    };
  }
  return { listas, ...(typeof d.actualizado === "string" ? { actualizado: d.actualizado } : {}) };
}

/** «J. Jardi - 1 contra 1 y dribling, Centro» → jugador y etiquetas de Wyscout. */
export function etiquetasDe(tituloClip: string) {
  const t = String(tituloClip ?? "").replace(/\s+/g, " ").trim();
  const m = t.match(/^(.+?)\s+-\s+(.+)$/);
  if (!m) return { jugador: "", etiquetas: t ? [t] : [] };
  return {
    jugador: m[1].trim(),
    etiquetas: m[2]
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean),
  };
}

/** «07/12/2026 Real Zaragoza-Águilas 1-0» → fecha ISO, el otro equipo y el marcador. */
export function partidoDeDescripcion(descripcion: string | undefined, equipo: string) {
  const m = String(descripcion ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(.+?)\s+(\d+\s*-\s*\d+)\s*$/);
  if (!m) return { fecha: "", rival: "", marcador: "" };
  const equipos = m[4].split("-").map((e) => e.trim());
  const otro = equipos.find((e) => !mismoEquipo(e, equipo)) ?? "";
  return { fecha: `${m[3]}-${m[2]}-${m[1]}`, rival: otro, marcador: m[5].replace(/\s+/g, "") };
}

/** La mitad del clip, a medio segundo: el «momento» desde el que cuentan antes y después. */
export const mitad = (segundos: number) => Math.max(0.5, Math.round((segundos / 2) * 2) / 2);

/**
 * Los clips de una lista como cortes del editor, en el orden de Hudl: el clip
 * entero (antes = después = la mitad), capítulo = la primera etiqueta de
 * Wyscout y rótulo = todas.
 */
export function cortesBaseLista(lista: Pick<ListaHudl, "clips" | "rival">): CorteEditado[] {
  return lista.clips
    .filter((c) => c.url)
    .map((c) => {
      const { etiquetas } = etiquetasDe(c.titulo);
      const p = partidoDeDescripcion(c.descripcion, lista.rival);
      const seg = num(c.segundos, 10);
      const m = mitad(seg);
      return {
        clave: `${c.id}|0|0`,
        partido: c.id,
        parte: 0,
        segundo: 0,
        tipo: "Hudl",
        fortaleza: desnuda(etiquetas[0] ?? "clip").replace(/\s+/g, "-") || "clip",
        titulo: etiquetas[0] ?? "",
        que: etiquetas.join(", ").slice(0, 120),
        antes: m,
        despues: Math.max(0.5, Math.round((seg - m) * 2) / 2),
        ...(p.fecha ? { fecha: p.fecha } : {}),
        ...(p.rival ? { rival: p.rival } : {}),
      };
    });
}

/** Los cortes del montaje, en la forma del editor (con sus segundos de entonces). */
export function cortesDelMontaje(m: MontajeLista | null | undefined): CorteEditado[] {
  return (m?.cortes ?? []).map((c) => ({
    clave: `${c.partido}|${c.parte}|${c.segundo}`,
    partido: c.partido,
    parte: c.parte,
    segundo: c.segundo,
    tipo: c.tipo || "Hudl",
    fortaleza: c.fortaleza,
    ...(c.titulo ? { titulo: c.titulo } : {}),
    que: c.que,
    antes: c.antes,
    despues: c.despues,
    ...(c.fecha ? { fecha: c.fecha } : {}),
    ...(c.rival ? { rival: c.rival } : {}),
  }));
}

/** «J. JARDI» → «J. Jardi»; sin nombre, el dorsal. */
export function nombreDeLista(l: Pick<MontajeLista, "nombre" | "dorsal">) {
  const n = String(l.nombre ?? "")
    .toLowerCase()
    .replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  return n ? `${n}${l.dorsal ? ` (${l.dorsal})` : ""}` : l.dorsal ? `Dorsal ${l.dorsal}` : "";
}
