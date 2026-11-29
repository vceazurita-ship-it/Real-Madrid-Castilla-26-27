/**
 * EL REGISTRO DE LOS INFORMES QUE SALEN (29/11/2026).
 *
 * Hasta ahora un informe enviado no dejaba rastro en la plataforma: el correo
 * salía por Gmail y la agenda (`informes:agenda`) sólo apunta a quién, no qué.
 * Para que «Mis tareas» marque sola «Enviar el informe de ABP…» hace falta
 * saberlo, así que cada envío que el analista lanza (correo, o el mensaje de
 * WhatsApp ya preparado) apunta aquí qué informe era y cuándo. Sólo lo que el
 * analista hace a mano: nada se escribe por calcular la regla.
 *
 * Documento `informes:enviados`, pequeño: los últimos `MAX_ENVIOS`.
 */

export const CLAVE_ENVIOS = "informes:enviados";
export const KIND_ENVIOS = "informe-envios";

/** Los que se guardan: de sobra para tres semanas de avisos. */
export const MAX_ENVIOS = 80;

export type TipoInforme = "abp" | "partido";
export type ModoEnvio = "previa" | "post";
export type CanalEnvio = "correo" | "whatsapp";

/** Lo que manda el navegador. */
export type RastroEnvio = { tipo: TipoInforme; modo: ModoEnvio; titulo?: string };

/** Lo que se guarda: lo anterior, el canal y la hora del servidor. */
export type EnvioInforme = RastroEnvio & { canal: CanalEnvio; cuando: string };

export type DocEnvios = { envios: EnvioInforme[] };

/** Un rastro bien formado, o `null`. */
export function leeRastro(valor: unknown): (RastroEnvio & { canal: CanalEnvio }) | null {
  const v = (valor && typeof valor === "object" ? valor : {}) as Record<string, unknown>;

  const tipo = v.tipo === "abp" || v.tipo === "partido" ? v.tipo : null;
  const modo = v.modo === "previa" || v.modo === "post" ? v.modo : null;

  if (!tipo || !modo) return null;

  const titulo = typeof v.titulo === "string" ? v.titulo.trim().slice(0, 160) : "";

  return { tipo, modo, canal: v.canal === "whatsapp" ? "whatsapp" : "correo", ...(titulo ? { titulo } : {}) };
}

/** Los envíos del documento tal cual llegue. */
export function enviosDe(doc: unknown): EnvioInforme[] {
  const lista = (doc && typeof doc === "object" ? (doc as Partial<DocEnvios>).envios : null) ?? [];

  return Array.isArray(lista) ? lista.filter((e) => e && typeof e.cuando === "string" && leeRastro(e)) : [];
}

/** Añade uno al final y recorta lo viejo. */
export function anadeEnvio(doc: unknown, envio: EnvioInforme): DocEnvios {
  return { envios: [...enviosDe(doc), envio].slice(-MAX_ENVIOS) };
}
