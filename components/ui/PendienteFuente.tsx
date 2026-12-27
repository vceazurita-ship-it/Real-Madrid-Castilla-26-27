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

import { NOMBRE_FUENTE_DATOS, nombrePartido, textoPendiente, type FuenteDatos, type FuentesAlDia } from "@/lib/fuentes-al-dia";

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
export function PendienteFuente({
  fuente,
  className = "",
  comoSello = false,
  enPositivo = false,
  prefijo = "",
}: {
  fuente?: FuenteDatos;
  className?: string;
  comoSello?: boolean;
  /** De quién son las fechas, delante del sello: «Nuestros partidos: » (27/12/2026, Plan de partido: chocaba con el «hasta» de las pantallas del rival). */
  prefijo?: string;
  /**
   * 14/12/2026 (jueces de Plantilla): una línea gris que dice hasta dónde
   * llega la fuente que se está viendo, en positivo y sin nombrar la otra:
   * «Datos de Wyscout hasta J16 · Real Zaragoza (12/12)» o, si esa fuente aún
   * no tiene el último partido, «Datos de Opta hasta el 7/12». Necesita `fuente`.
   */
  enPositivo?: boolean;
}) {
  const f = useFuentesAlDia();
  if (enPositivo && fuente) {
    if (!f?.ultimo) return null;
    const alDia = !f.pendientes.includes(fuente);
    const hasta = alDia ? nombrePartido(f.ultimo) : f.hasta[fuente] ? `el ${fechaDia(f.hasta[fuente])}` : "";
    if (!hasta) return null;
    return (
      <p className={`min-w-0 text-[12px] leading-snug text-white/55 ${className}`} role="note" data-export-hide>
        Datos de {NOMBRE_FUENTE_DATOS[fuente]} hasta {hasta}
      </p>
    );
  }
  const texto = textoPendiente(f, fuente);
  if (!texto) return null;
  /*
  | 14/12/2026 (jueces, visual): en las áreas de Opta de Análisis de datos la
  | franja ámbar era lo primero que se leía. `comoSello`: una línea gris que
  | dice hasta dónde llega cada fuente («Opta, hasta el 7/12 · la J16 · Real
  | Zaragoza (12/12), ya con Wyscout»), sin la palabra «pendiente».
  */
  if (comoSello && f?.ultimo) {
    const tienen = (["opta", "wyscout"] as FuenteDatos[]).filter((x) => !f.pendientes.includes(x));
    const partes = f.pendientes
      .filter((x) => !fuente || x === fuente)
      .map((x) => `${NOMBRE_FUENTE_DATOS[x]}, ${f.hasta[x] ? `hasta el ${fechaDia(f.hasta[x])}` : "sin este partido"}`);
    return (
      <p className={`min-w-0 text-[11px] leading-snug text-white/50 ${className}`} role="note" data-export-hide>
        {prefijo}
        {partes.join(" · ")}
        {tienen.length ? ` · ${nombrePartido(f.ultimo)}, ya con ${tienen.map((x) => NOMBRE_FUENTE_DATOS[x]).join(" y ")}` : ""}
      </p>
    );
  }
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

/** «7/12». */
function fechaDia(f: string | null) {
  if (!f) return "";
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${Number(d)}/${Number(m)}` : f;
}
