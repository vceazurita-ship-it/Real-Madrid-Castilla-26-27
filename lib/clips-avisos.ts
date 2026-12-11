/**
 * LOS AVISOS DEL «VOLVER A MONTAR» (04/12/2026).
 *
 * El analista: «no sé cuándo y cómo me avisa en los cambios del clip rivales
 * cuando tiene que volver a montar; sería bueno que me mandara un mail de
 * aviso según estuvieran y a mi usuario le saltara un alert».
 *
 * Hasta hoy sólo había el toast de AvisoEncargos, y sólo si la app estaba
 * abierta y había visto el encargo en marcha. Ahora:
 *   - Al pulsar «Volver a montar» (/api/opta/clips-edicion): queda apuntado
 *     como PENDIENTE en el documento pequeño `opta:clips-avisos` y sale un
 *     correo «pendiente de montar».
 *   - Al acabar el ordenador del club (scripts/clips-montaje.mjs, lanzado por
 *     el vigía): cada vídeo pasa a MONTADO, FALLO o sigue PENDIENTE (sin el
 *     Chrome de Opta), y sale un correo con cómo ha quedado cada uno.
 *   - En la app, al administrador (components/ui/AvisoEncargos.tsx): al entrar
 *     o mientras está dentro, un aviso con lo pendiente y lo recién montado,
 *     una vez por estado (lo visto queda en localStorage).
 *
 * Sólo funciones puras: las usan la ruta, el script y el navegador.
 */

import { montajePendiente, type EdicionClips, type MontajeHecho, type SeccionClips } from "@/lib/clips-edicion";

export const CLAVE_CLIPS_AVISOS = "opta:clips-avisos";

/** A quién avisa el correo (se puede cambiar con AVISO_CLIPS_PARA). */
export const PARA_CLIPS_POR_DEFECTO = "v.ceazurita@gmail.com";

export const PANTALLA_CLIPS: Record<SeccionClips, string> = {
  rival: "/laboratorio/jugadores-rival",
  castilla: "/laboratorio/clips-propios",
  hudl: "/laboratorio/jugadores-rival?vista=hudl",
};

const NOMBRE_SECCION: Record<SeccionClips, string> = {
  rival: "Jugadores rivales en vídeo",
  castilla: "Clips de los nuestros",
  hudl: "Clips rival · listas de Hudl",
};

export type EstadoClip = "pendiente" | "montado" | "fallo";

export type AvisoClip = {
  seccion: SeccionClips;
  /** La entrada en el documento de edición (rival: playerId; nuestros: `partido|playerId`). */
  clave: string;
  nombre: string;
  /** Equipo, rival o partido: lo que acompaña al nombre. */
  detalle?: string;
  estado: EstadoClip;
  /** El «Volver a montar» al que responde. */
  pedidoEn: string;
  /** Cuándo cambió por última vez (pedido o montado). */
  en: string;
  /** Lo que dijo el montaje (o por qué sigue pendiente). */
  texto?: string;
  /** Sigue pendiente tras un intento del ordenador del club: cuándo lo intentó (vuelve a avisar). */
  intentoEn?: string;
};

export type DocClipsAvisos = {
  entradas: Record<string, AvisoClip>;
  /** El último correo: si no salió, aquí queda por qué. */
  correo?: { en: string; ok: boolean; texto: string };
};

/** Las entradas que se guardan (las más recientes). */
export const TOPE_ENTRADAS = 40;

/** Lo «recién montado» que se enseña en la app. */
export const RECIENTE_MS = 7 * 86_400_000;

export const idAviso = (seccion: SeccionClips, clave: string) => `${seccion}:${clave}`;

const texto = (v: unknown, tope: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, tope) : "");

export function normalizaDocAvisos(crudo: unknown): DocClipsAvisos {
  const d = (crudo && typeof crudo === "object" ? crudo : {}) as Partial<DocClipsAvisos>;
  const entradas: Record<string, AvisoClip> = {};
  for (const [id, e] of Object.entries(d.entradas && typeof d.entradas === "object" ? d.entradas : {})) {
    if (!e || typeof e !== "object") continue;
    if (e.seccion !== "rival" && e.seccion !== "castilla" && e.seccion !== "hudl") continue;
    if (e.estado !== "pendiente" && e.estado !== "montado" && e.estado !== "fallo") continue;
    if (!e.clave || !e.pedidoEn) continue;
    entradas[id] = { ...e, nombre: texto(e.nombre, 80) || e.clave };
  }
  return { entradas, ...(d.correo && typeof d.correo === "object" ? { correo: d.correo } : {}) };
}

/** Pone (o cambia) entradas y deja sólo las TOPE_ENTRADAS más recientes. */
export function ponAvisos(doc: DocClipsAvisos, nuevas: AvisoClip[]): DocClipsAvisos {
  const entradas = { ...doc.entradas };
  for (const n of nuevas) {
    const id = idAviso(n.seccion, n.clave);
    const previa = entradas[id];
    /* De la entrada anterior sólo se hereda quién es: el estado y su texto son los nuevos. */
    entradas[id] = { ...n, nombre: texto(n.nombre, 80) || previa?.nombre || n.clave, detalle: texto(n.detalle, 120) || previa?.detalle || undefined };
  }
  const quedan = Object.entries(entradas)
    .sort(([, a], [, b]) => Date.parse(b.en) - Date.parse(a.en))
    .slice(0, TOPE_ENTRADAS);
  return { ...doc, entradas: Object.fromEntries(quedan) };
}

/** La entrada de un «Volver a montar» recién pedido. */
export function avisoPedido(seccion: SeccionClips, clave: string, pedidoEn: string, nombre?: unknown, detalle?: unknown): AvisoClip {
  return { seccion, clave, nombre: texto(nombre, 80) || clave, detalle: texto(detalle, 120) || undefined, estado: "pendiente", pedidoEn, en: pedidoEn };
}

/** Una entrada a ver por el montaje: su edición y cómo fue su último montaje. */
export type VideoEditado = { seccion: SeccionClips; clave: string; nombre: string; detalle?: string; edicion: EdicionClips; montaje?: MontajeHecho | null };

/**
 * Cómo ha quedado cada vídeo que estaba pendiente antes de montar: montado o
 * con fallo si el montaje contestó a su pedido; pendiente si no llegó (sin el
 * Chrome de Opta, la sesión caducada…), con el motivo que dio el script.
 */
export function resultadoMontaje(antes: VideoEditado[], despues: VideoEditado[], motivo: string, ahora: string): AvisoClip[] {
  const tras = new Map(despues.map((v) => [idAviso(v.seccion, v.clave), v]));
  return antes
    .filter((v) => montajePendiente(v.edicion, v.montaje))
    .map((v) => {
      const d = tras.get(idAviso(v.seccion, v.clave)) ?? v;
      const pedidoEn = d.edicion.pedidoEn ?? v.edicion.pedidoEn ?? ahora;
      const base = { seccion: v.seccion, clave: v.clave, nombre: d.nombre || v.nombre, detalle: d.detalle ?? v.detalle, pedidoEn };
      /* El montaje contestó al pedido que había antes (o a uno posterior). */
      const contestado = d.montaje?.pedidoEn && Date.parse(d.montaje.pedidoEn) >= Date.parse(v.edicion.pedidoEn ?? "");
      if (contestado && d.montaje) {
        return { ...base, pedidoEn: d.montaje.pedidoEn ?? pedidoEn, estado: d.montaje.ok ? "montado" : "fallo", en: d.montaje.en || ahora, texto: d.montaje.texto } as AvisoClip;
      }
      return { ...base, estado: "pendiente", en: ahora, intentoEn: ahora, texto: motivo || "no se ha llegado a montar" } as AvisoClip;
    });
}

const PALABRA: Record<EstadoClip, string> = { pendiente: "PENDIENTE de montar", montado: "MONTADO", fallo: "NO HA SALIDO" };

const linea = (a: AvisoClip) => `· ${a.nombre}${a.detalle ? ` (${a.detalle})` : ""} [${NOMBRE_SECCION[a.seccion]}]: ${PALABRA[a.estado]}${a.texto ? ` · ${a.texto}` : ""}`;

const enlaces = (avisos: AvisoClip[], sitio: string) => [...new Set(avisos.map((a) => a.seccion))].map((s) => `${NOMBRE_SECCION[s]}: ${sitio.replace(/\/$/, "")}${PANTALLA_CLIPS[s]}`);

/** El correo de «Volver a montar» pulsado. */
export function correoPedido(a: AvisoClip, sitio: string) {
  return {
    asunto: `Clips: ${a.nombre} pendiente de montar`,
    texto: [
      `Has pedido volver a montar el vídeo de ${a.nombre}${a.detalle ? ` (${a.detalle})` : ""} en ${NOMBRE_SECCION[a.seccion]}.`,
      "Lo monta el ordenador del club (el vigía): suele tardar unos minutos y hace falta el Chrome de Opta abierto. Te llega otro correo cuando acabe, bien o mal.",
      linea(a),
      ...enlaces([a], sitio),
    ].join("\n\n"),
  };
}

/** El correo de cuando acaba el montaje; null si no había nada de lo pedido. */
export function correoMontaje(avisos: AvisoClip[], sitio: string, resumen?: string) {
  if (!avisos.length) return null;
  const n = (e: EstadoClip) => avisos.filter((a) => a.estado === e).length;
  const [montados, fallos, pendientes] = [n("montado"), n("fallo"), n("pendiente")];
  const partes = [montados && `${montados} montado${montados > 1 ? "s" : ""}`, fallos && `${fallos} sin salir`, pendientes && `${pendientes} pendiente${pendientes > 1 ? "s" : ""}`].filter(Boolean);
  const quien = avisos.length === 1 ? avisos[0].nombre : `${avisos.length} vídeos`;
  return {
    asunto: `Clips: ${quien} · ${partes.join(", ")}`,
    texto: [
      fallos || pendientes
        ? "El ordenador del club ha acabado, pero no todo ha salido. Lo pendiente se vuelve a montar pulsando otra vez «Volver a montar» cuando esté el Chrome de Opta del club abierto."
        : "El ordenador del club ha acabado de montar lo que pediste.",
      avisos.map(linea).join("\n"),
      ...(resumen ? [`Resumen del montaje: ${resumen}`] : []),
      ...enlaces(avisos, sitio),
    ].join("\n\n"),
  };
}

/** Lo que dice si un aviso ya se ha visto en este aparato: uno por vídeo, estado y pedido. */
export const claveVisto = (a: Pick<AvisoClip, "seccion" | "clave" | "estado" | "pedidoEn" | "intentoEn">) =>
  `clips:${idAviso(a.seccion, a.clave)}:${a.estado}:${a.pedidoEn}${a.intentoEn ? `:${a.intentoEn}` : ""}`;

/**
 * Lo que la app enseña al administrador: lo pendiente y lo recién acabado,
 * cada cosa con la clave que dice si ya se ha visto (`estado:pedidoEn`).
 */
export function avisosParaVer(doc: DocClipsAvisos, ahora: number) {
  const todas = Object.values(doc.entradas);
  const pendientes = todas.filter((a) => a.estado === "pendiente");
  const acabados = todas.filter((a) => a.estado !== "pendiente" && ahora - Date.parse(a.en) < RECIENTE_MS);
  return { pendientes: pendientes.map((a) => ({ ...a, visto: claveVisto(a) })), acabados: acabados.map((a) => ({ ...a, visto: claveVisto(a) })) };
}

/** El cuerpo HTML del correo (un párrafo por bloque, como scripts/aviso-correo.mjs). */
export function htmlCorreo(t: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const parrafos = t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">${parrafos.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`;
}

/** El texto corto del aviso en la app. */
export function textoAviso(avisos: AvisoClip[], tope = 4) {
  /* Un pedido de antes del 04/12 no trae el nombre, sólo el id de Opta: se dice «un vídeo de clips» en vez del id. */
  const visible = (n: string) => (!n || /^[a-z0-9]{18,}$/i.test(n) ? "un vídeo de clips" : n);
  const nombres = avisos.slice(0, tope).map((a) => `${visible(a.nombre)}${a.estado === "fallo" ? " (no ha salido)" : ""}`);
  return `${nombres.join(", ")}${avisos.length > tope ? ` y ${avisos.length - tope} más` : ""}`;
}

/** A qué pantalla lleva «Ver»: la de la sección, si todos son de la misma. */
export function pantallaDe(avisos: AvisoClip[]) {
  const secciones = new Set(avisos.map((a) => a.seccion));
  return secciones.size === 1 ? PANTALLA_CLIPS[avisos[0].seccion] : PANTALLA_CLIPS.rival;
}
