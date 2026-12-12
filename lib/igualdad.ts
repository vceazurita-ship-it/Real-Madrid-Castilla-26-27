/**
 * ¿Dos documentos dicen lo mismo? (06/10/2026)
 *
 * Comparación profunda que NO depende del orden de las claves: Supabase guarda
 * los documentos como `jsonb`, que reordena las claves de cada objeto, así que
 * el JSON que vuelve del servidor no es texto-igual al que se mandó aunque sea
 * el mismo documento. Las listas sí respetan el orden (el orden de una lista
 * es dato).
 */
export function mismoDocumento(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    /* `undefined` dentro de un objeto no viaja en JSON: se trata como ausente. */
    return a === b;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((x, i) => mismoDocumento(x, b[i]));
  }
  const oa = a as Record<string, unknown>;
  const ob = b as Record<string, unknown>;
  const claves = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined);
  const ka = claves(oa);
  const kb = claves(ob);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(ob, k) && mismoDocumento(oa[k], ob[k]));
}

const esObjeto = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/**
 * Junta dos versiones de un documento editadas a la vez sobre la misma base
 * (12/12/2026, el analista en la Pizarra ABP: «este pop-up que no salga todo
 * el rato»). Clave a clave, a cualquier profundidad de objetos: lo que sólo
 * cambió un lado se queda; si los dos cambiaron lo mismo de forma distinta
 * (la misma lista, el mismo texto), no se junta y devuelve `null`, y entonces
 * sí se pregunta. Las listas se tratan enteras: su orden es dato.
 */
export function juntaVersiones(base: unknown, mio: unknown, suyo: unknown): { valor: unknown } | null {
  if (mismoDocumento(mio, suyo)) return { valor: mio };
  if (mismoDocumento(mio, base)) return { valor: suyo };
  if (mismoDocumento(suyo, base)) return { valor: mio };
  if (!esObjeto(mio) || !esObjeto(suyo)) return null;
  const b = esObjeto(base) ? base : {};
  const salida: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(mio), ...Object.keys(suyo)])) {
    const r = juntaVersiones(b[k], mio[k], suyo[k]);
    if (!r) return null;
    if (r.valor !== undefined) salida[k] = r.valor;
  }
  return { valor: salida };
}
