"use client";

/**
 * El sello de «hasta qué jornada» de cada área de DATA (06/10/2026).
 *
 * Una línea: la fuente, la última jornada que tiene, el rival y la fecha, y
 * si está completa. Si no lo está, dice qué falta; y si ya se ha jugado una
 * jornada que todavía no ha entrado, también. El cálculo vive en
 * `lib/data-analisis/alcance.ts`.
 *
 * (14/10/2026) A la vista sólo queda «Datos hasta la J7 · rival · fecha» y si
 * la jornada está completa. La fuente, el detalle de lo que falta y la nota
 * cuentan cómo se ha montado el dato: van con los textos explicativos de
 * Ajustes (`useTextosExplicativos`).
 */

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDashed } from "lucide-react";

import { cargaCalendario } from "@/hooks/useCalendario";
import { alcanceDeFechas, type Alcance, type PartidoCalendario } from "@/lib/data-analisis/alcance";
import { useTextosExplicativos } from "@/components/ui/textos-analisis";
import { chipInk } from "@/lib/theme";

/** El calendario del Castilla (BeSoccer) y el día de hoy, leídos una vez. */
export function useCalendarioCastilla() {
  const [estado, setEstado] = useState<{ partidos: PartidoCalendario[]; hoy: string } | null>(null);

  useEffect(() => {
    let vivo = true;
    /* Por `cargaCalendario`: la misma descarga que el resto de paneles y la
       copia del aparato; antes cada sello volvía a bajar el documento. */
    void cargaCalendario().then((partidos) => {
      /* El día de aquí (19/10/2026): `toISOString` es UTC y entre las 00:00
         y las 02:00 daba todavía el de ayer, así que la jornada recién
         jugada no salía como «ya jugada y sin datos». */
      const ahora = new Date();
      const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;

      if (vivo) setEstado({ partidos, hoy });
    });
    return () => {
      vivo = false;
    };
  }, []);

  return estado;
}

const fecha = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

export function SelloJornada({
  alcances,
  nota,
  sinCompleta = false,
  plegado = false,
}: {
  alcances: Alcance[];
  nota?: string;
  /** 16/11/2026: sin la etiqueta «Jornada completa» cuando la línea ya lo dice (Vídeo Análisis). */
  sinCompleta?: boolean;
  /**
   * 07/12/2026 (jueces, Análisis de datos): «JORNADA INCOMPLETA · faltan…» era
   * lo primero que se leía y no es del partido elegido. Plegado: una línea
   * neutra con una pastilla discreta que, al tocarla, dice qué falta.
   */
  plegado?: boolean;
}) {
  const explicativos = useTextosExplicativos();

  if (!alcances.length) return null;

  return (
    <div className="mt-3 flex flex-col gap-1.5">
      {alcances.map((a) => {
        const completa = a.estado === "completa";
        const sin = a.estado === "sin-datos";
        /* 19/10/2026: el gris de «sin datos» era un blanco al 45 % —invisible
           en modo día— y además `${color}55` sobre un `rgba()` daba un color
           inválido. Ahora es un gris en hex, que se lee en los dos temas. */
        const color = completa ? "#1B9E77" : sin ? "#7C8794" : "#E3A008";
        const Icono = completa ? CheckCircle2 : sin ? CircleDashed : CircleAlert;
        if (plegado && a.estado === "incompleta") {
          const corte = a.detalle ? a.detalle.indexOf(" De jornadas anteriores") : -1;
          return (
            <div key={a.fuente} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs" role="status">
              <Icono size={13} style={{ color: chipInk(color) }} className="shrink-0" />
              <span className="font-medium text-white/75">
                {explicativos ? `${a.fuente}: datos` : "Datos"} hasta la J{a.jornada}
                {a.rival ? ` · ${a.rival}` : ""}
                {a.fecha ? ` · ${fecha(a.fecha)}` : ""}
              </span>
              {a.detalle ? (
                <details className="group min-w-0">
                  <summary
                    className="tactil-libre inline-flex cursor-pointer list-none items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium [&::-webkit-details-marker]:hidden"
                    style={{ color: chipInk(color), background: `${color}1A` }}
                  >
                    jornada incompleta <span aria-hidden className="transition-transform group-open:rotate-180">▾</span>
                  </summary>
                  <p className="mt-1 max-w-prose text-[11px] leading-snug text-white/60">{corte > 0 ? `${a.detalle.slice(0, corte)} ${a.detalle.slice(corte + 1)}` : a.detalle}</p>
                </details>
              ) : (
                <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ color: chipInk(color), background: `${color}1A` }}>
                  jornada incompleta
                </span>
              )}
            </div>
          );
        }
        return (
          <div
            key={a.fuente}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 text-xs"
            style={{ borderColor: `${color}55`, background: `${color}10` }}
            role="status"
          >
            <Icono size={14} style={{ color: chipInk(color) }} className="shrink-0" />
            <span className="font-medium text-white/85">
              {explicativos ? `${a.fuente}: ` : ""}
              {a.jornada ? `${explicativos ? "datos" : "Datos"} hasta la J${a.jornada}` : "Sin jornada de liga"}
              {a.rival ? ` · ${a.rival}` : ""}
              {a.fecha ? ` · ${fecha(a.fecha)}` : ""}
            </span>
            {!sin && !(sinCompleta && completa) && (
              <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: chipInk(color), background: `${color}22` }}>
                {completa ? "Jornada completa" : "Jornada incompleta"}
              </span>
            )}
            {/* Si falta algo se dice qué, sin pedir los textos explicativos. */}
            {(explicativos || a.estado === "incompleta") && a.detalle ? (
              (() => {
                /* Lo de esta jornada a la vista; los aplazados de otras, plegados. */
                const corte = a.detalle.indexOf(" De jornadas anteriores");
                const hoy = corte > 0 ? a.detalle.slice(0, corte) : a.detalle;
                const aplazados = corte > 0 ? a.detalle.slice(corte + 1) : "";

                return (
                  <>
                    <span className="text-white/55">{hoy}</span>
                    {aplazados ? (
                      <details className="basis-full text-white/55">
                        <summary className="tactil-libre cursor-pointer select-none text-[11px] underline">ver aplazados</summary>
                        <p className="mt-1">{aplazados}</p>
                      </details>
                    ) : null}
                  </>
                );
              })()
            ) : null}
            {explicativos && a.pendientes.length > 0 && (
              <span className="basis-full text-[11px]" style={{ color: chipInk("#E3A008") }}>
                Ya jugada{a.pendientes.length > 1 ? "s" : ""} y sin datos todavía: {a.pendientes.join(" · ")}.
              </span>
            )}
          </div>
        );
      })}
      {explicativos && nota && <p className="text-[11px] text-white/35">{nota}</p>}
    </div>
  );
}

/**
 * El mismo sello para las pantallas que sólo tienen partidos nuestros
 * (30/10/2026): faltas, robos, pérdidas y plan de partido. Se le dan las
 * fechas de los partidos que tienen dato y dice hasta qué jornada llega,
 * como en Data análisis. Hasta que llega el calendario no pinta nada.
 */
export function SelloDeFechas({
  fuente,
  fechas,
  queEs,
  className = "",
  sinCompleta = false,
  cuantos,
  compacto = false,
  pendiente,
}: {
  fuente: string;
  fechas: string[];
  queEs: string;
  className?: string;
  sinCompleta?: boolean;
  /** El recuento que da la propia pantalla («10 partidos etiquetados»), para que el sello diga lo mismo. */
  cuantos?: number;
  /**
   * 16/11/2026 (expertos, ronda 17): una sola línea en la cabecera, sin la
   * franja «JORNADA INCOMPLETA»: hasta dónde llega, cuántos partidos y, si
   * ya se jugó otra, que entra al etiquetarla. Lo usan robos, pérdidas y faltas.
   * 16/11/2026 (ronda 18): sin el «la J· entra en cuanto se etiquete», que es
   * un pendiente para el analista y no se nombra en pantalla.
   */
  compacto?: boolean;
  /**
   * 27/11/2026 (ronda 9, expertos): en el sello compacto, si ya se jugó una
   * jornada que la fuente aún no tiene, se dice cuál y por qué no está, para
   * que «hasta la J12» no parezca un error al lado de una pantalla que ya
   * va por la J13. El texto es la causa («llega al etiquetar el vídeo o
   * cuando Opta lo publique»). Sin la prop, el sello sigue como estaba.
   */
  pendiente?: string;
}) {
  const calendario = useCalendarioCastilla();
  const alcance = useMemo(
    () => (calendario ? alcanceDeFechas(fuente, fechas, calendario.partidos, calendario.hoy, queEs, cuantos) : null),
    [calendario, fechas, fuente, queEs, cuantos],
  );

  if (!alcance || alcance.estado === "sin-datos") return null;

  if (compacto) {
    const n = cuantos ?? fechas.length;
    // 16/11/2026 (ronda 18): sin «la J· entra en cuanto se etiquete»: es un
    // pendiente del analista y lo que no tiene dato no se nombra.
    return (
      <p className={`mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${className}`} role="status">
        <CheckCircle2 size={14} style={{ color: chipInk("#1B9E77") }} className="shrink-0" />
        <span className="font-medium text-white/85">
          Datos hasta la J{alcance.jornada}
          {alcance.rival ? ` · ${alcance.rival}` : ""}
          {alcance.fecha ? ` · ${fecha(alcance.fecha)}` : ""} · {n} {n === 1 ? "partido" : "partidos"}
        </span>
        {pendiente && alcance.pendientes.length ? (
          <span className="text-white/60">
            · la {alcance.pendientes[alcance.pendientes.length - 1]} ya se jugó: {pendiente}
          </span>
        ) : null}
      </p>
    );
  }

  return (
    <div className={className}>
      <SelloJornada alcances={[alcance]} sinCompleta={sinCompleta} />
    </div>
  );
}
