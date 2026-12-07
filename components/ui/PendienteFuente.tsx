"use client";

/*
| «PENDIENTE DE WYSCOUT» (07/12/2026), la misma frase en toda la app.
|
| El analista: «si tengo un proveedor de datos tiro con él e indico que
| pendiente del otro». Lo que hay se pinta con la fuente que lo tiene; donde
| falte el último partido de una fuente, esta línea lo dice: «Pendiente del
| análisis de Wyscout: J15 · Real Jaén (6/12). Lo de Opta ya lo incluye.»
| Sin nada pendiente, no pinta nada. Una sola lectura por visita
| (/api/fuentes-al-dia, cinco minutos de caché en el servidor).
*/

import { useEffect, useState } from "react";
import { Hourglass } from "lucide-react";

import { textoPendiente, type FuenteDatos, type FuentesAlDia } from "@/lib/fuentes-al-dia";

let enVuelo: Promise<FuentesAlDia | null> | null = null;
let leido: { en: number; valor: FuentesAlDia | null } | null = null;

function trae(): Promise<FuentesAlDia | null> {
  if (leido && Date.now() - leido.en < 5 * 60_000) return Promise.resolve(leido.valor);
  enVuelo ??= fetch("/api/fuentes-al-dia", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && j.ok !== false ? (j as FuentesAlDia) : null))
    .catch(() => null)
    .then((valor) => {
      leido = { en: Date.now(), valor };
      enVuelo = null;
      return valor;
    });
  return enVuelo;
}

/** Qué fuente tiene ya el último partido del Castilla (null mientras carga). */
export function useFuentesAlDia() {
  const [valor, setValor] = useState<FuentesAlDia | null>(leido?.valor ?? null);
  useEffect(() => {
    let vivo = true;
    void trae().then((v) => {
      if (vivo) setValor(v);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return valor;
}

/**
 * La línea. `fuente`: sólo lo que falta de esa fuente (en un bloque de
 * Wyscout, «wyscout»); sin ella, cualquiera de las dos.
 */
export function PendienteFuente({ fuente, className = "" }: { fuente?: FuenteDatos; className?: string }) {
  const f = useFuentesAlDia();
  const texto = textoPendiente(f, fuente);
  if (!texto) return null;
  return (
    <p
      className={`flex min-w-0 items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-1.5 text-[12px] leading-snug text-amber-200/90 ${className}`}
      role="note"
      data-export-hide
    >
      <Hourglass size={13} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
      <span className="min-w-0">{texto}</span>
    </p>
  );
}
