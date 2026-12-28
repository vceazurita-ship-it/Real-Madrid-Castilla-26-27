/*
| DORSAL QUE SE PINTA EN UNA FILA (28/12/2026, sacado de Scout individual para
| que /coding use la misma regla).
|
| La hoja RIVALES a veces da el mismo dorsal a dos jugadores del mismo rival.
| El cuerpo técnico nunca debe ver dos números iguales:
|   - dorsal único en la lista → se pinta;
|   - repetido y la fila es suplente → no se pinta;
|   - repetido y sólo un titular de la lista lo lleva → se queda en ese titular;
|   - repetido entre dos o más titulares → no se pinta en ninguno (error de la
|     hoja, que corrige el analista).
| Los que la hoja marca «NO EN PLANTILLA» no cuentan para repetir.
|
| Datos planos: la fila y la lista (su once o su plantilla). `titular` sin dar
| cuenta como titular, así que pasar sólo el once funciona sin marcarlo.
*/

export interface FilaConDorsal {
  nombre: string;
  dorsal?: unknown;
  /** ¿Está en su once? Sin dar, cuenta como titular (lista = el once). */
  titular?: boolean;
  /** ESTADO de la hoja RIVALES; «NO EN PLANTILLA» no cuenta para repetir. */
  estado?: unknown;
}

const limpio = (d: FilaConDorsal["dorsal"]) => String(d ?? "").trim();
const fuera = (f: FilaConDorsal) => String(f.estado ?? "").trim().toUpperCase() === "NO EN PLANTILLA";
const esTitular = (f: FilaConDorsal) => f.titular !== false;

/** Dorsales repetidos en la lista: dorsal → nombres que lo llevan. */
export function dorsalesRepetidos(lista: readonly FilaConDorsal[]): Map<string, string[]> {
  const cuenta = new Map<string, string[]>();
  for (const f of lista) {
    const d = limpio(f.dorsal);
    if (!d || fuera(f)) continue;
    cuenta.set(d, [...(cuenta.get(d) ?? []), f.nombre]);
  }
  return new Map([...cuenta].filter(([, nombres]) => nombres.length > 1));
}

/** El dorsal que se pinta en `fila` dentro de `lista` ("" si no se pinta). */
export function dorsalDeLaFila(fila: FilaConDorsal, lista: readonly FilaConDorsal[]): string {
  const d = limpio(fila.dorsal);
  if (!d) return "";
  const conEl = lista.filter((f) => !fuera(f) && limpio(f.dorsal) === d);
  if (conEl.length <= 1) return d;
  if (!esTitular(fila)) return "";
  return conEl.filter(esTitular).length === 1 ? d : "";
}
