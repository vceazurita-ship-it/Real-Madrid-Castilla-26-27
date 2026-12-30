"use client";

/**
 * Las dos capas de ayuda de la lámina (30/12/2026, radar semanal aprobado por
 * el analista), encima del tablero de /abp-pizarra:
 *
 * - **Segunda jugada** (sólo córners): enciende las tres zonas de caída del
 *   rechace y elige quién va a cada una entre los que tienen cara en la
 *   lámina. Una zona sin nadie se avisa con una pastilla.
 * - **Zona del portero**: la enciende (elipse o rectángulo, que se arrastra y
 *   se estira en el campo) y avisa cuando el destino del balón cae dentro.
 *
 * El modelo y las cuentas, en `lib/abp/capas-lamina.ts`; se guarda en la
 * diapositiva del tablero (por rival y jornada), como todo lo demás.
 */

import { Layers, RotateCcw, Shield } from "lucide-react";

import { Button } from "@/components/abp/ui";
import { ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import {
  ZONAS_SEGUNDA,
  admiteSegunda,
  asignadosSegunda,
  balonesEnZonaPortero,
  candidatosSegunda,
  conAsignado,
  zonaPorteroPorDefecto,
  zonasSinNadie,
  type FormaZonaPortero,
  type ZonaSegunda,
} from "@/lib/abp/capas-lamina";
import type { SlidePizarra } from "@/lib/abp/pizarra";
import type { Player } from "@/types/player";

export function CapasLamina({
  slide,
  slides,
  players,
  onCambiar,
  className = "",
}: {
  slide: SlidePizarra;
  /** Las demás diapositivas del tablero: la zona del portero se trae de una con la misma vista. */
  slides: SlidePizarra[];
  players: Map<string, Player>;
  onCambiar: (fn: (actual: SlidePizarra) => SlidePizarra, clave: string) => void;
  className?: string;
}) {
  const esCorner = admiteSegunda(slide.plantilla);
  const segundaActiva = Boolean(slide.segunda?.activa);
  const zona = slide.zonaPortero;
  const porteroActiva = Boolean(zona?.activa);
  const sinNadie = zonasSinNadie(slide);
  const tocadas = balonesEnZonaPortero(slide).length;
  const candidatos = candidatosSegunda(slide);
  const nombre = (id: string) => {
    const p = players.get(id);

    return p ? p.apodo || p.nombre : id;
  };

  const enciendePortero = () =>
    onCambiar((actual) => {
      if (actual.zonaPortero) return { ...actual, zonaPortero: { ...actual.zonaPortero, activa: !actual.zonaPortero.activa } };

      /* La primera vez: la de otra lámina de este tablero con la misma vista, o la de por defecto. */
      const hermana = slides.find((otra) => otra.id !== actual.id && otra.vista === actual.vista && otra.zonaPortero)?.zonaPortero;

      return { ...actual, zonaPortero: hermana ? { ...hermana, activa: true } : zonaPorteroPorDefecto(actual.vista) };
    }, "capa:portero");

  return (
    <div id="x-idea-radar-2026-53-h1" className={`flex scroll-mt-28 flex-col gap-2 border-b border-white/10 px-3 py-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">
          <Layers size={13} aria-hidden /> Capas
        </span>

        {esCorner && (
          <Button
            icon={Layers}
            aria-pressed={segundaActiva}
            tone={segundaActiva ? "primary" : "ghost"}
            onClick={() =>
              onCambiar(
                (actual) => ({ ...actual, segunda: { zonas: actual.segunda?.zonas, activa: !actual.segunda?.activa } }),
                "capa:segunda",
              )
            }
            title="Zonas donde cae el rechace (frontal, segundo palo y lado del saque) con quién va a cada una"
          >
            Segunda jugada
          </Button>
        )}

        <span id="x-idea-radar-2026-53-h3" className="scroll-mt-28" aria-hidden />
        <Button
          icon={Shield}
          aria-pressed={porteroActiva}
          tone={porteroActiva ? "primary" : "ghost"}
          onClick={enciendePortero}
          title="Dibuja la zona donde sale el portero y avisa si el balón cae dentro"
        >
          Zona del portero
        </Button>

        {segundaActiva &&
          esCorner &&
          (sinNadie.length ? (
            <Pastilla color={ESTADO.mal} fuerte titulo="Asigna a alguien de la lámina en cada zona de caída">
              Sin nadie: {sinNadie.map((z) => z.corto).join(", ")}
            </Pastilla>
          ) : (
            <Pastilla color={ESTADO.bien}>Segunda jugada cubierta</Pastilla>
          ))}

        {porteroActiva &&
          (tocadas ? (
            <Pastilla color={ESTADO.alto} fuerte titulo="El destino de la flecha del balón cae dentro de la zona del portero">
              {tocadas === 1 ? "El balón cae en la zona del portero" : `${tocadas} balones caen en la zona del portero`}
            </Pastilla>
          ) : (slide.trazos ?? []).some((t) => t.tipo === "balon") ? (
            <Pastilla color={ESTADO.bien}>El balón cae fuera de su zona</Pastilla>
          ) : (
            <Pastilla color={ESTADO.neutro}>Sin flecha del balón</Pastilla>
          ))}

        <InfoTip etiqueta="Qué son las capas">
          Segunda jugada (sólo córners): tres zonas de caída del rechace con el jugador que va a cada una, elegido entre los que tienen cara en la lámina; sale en la lámina y en el PDF de ese jugador («Segunda jugada: frontal»). Zona del portero: ayuda visual, no un modelo; se arrastra en el campo con «Mover» y la esquina la estira; avisa si el destino de la flecha del balón cae dentro. Las dos se guardan en esta diapositiva del tablero del rival.
        </InfoTip>
      </div>

      {segundaActiva && esCorner && (
        <div className="flex flex-wrap items-center gap-2">
          {asignadosSegunda(slide).map((z) => (
            <label key={z.key} className="flex min-w-0 items-center gap-1.5 text-[12px] text-white/70">
              <span className="shrink-0 font-semibold text-white/85">{z.label}</span>
              <select
                value={z.playerId ?? ""}
                onChange={(event) =>
                  onCambiar(
                    (actual) => ({ ...actual, segunda: conAsignado(actual.segunda, z.key as ZonaSegunda, event.target.value || undefined) }),
                    `capa:segunda:${z.key}`,
                  )
                }
                className="min-h-[34px] max-w-[160px] rounded-lg border border-white/15 bg-white/[0.04] px-2 text-[12px] text-white"
                aria-label={`Quién va a ${z.label.toLowerCase()}`}
              >
                <option value="">Sin nadie</option>
                {candidatos.map((id) => (
                  <option key={id} value={id}>
                    {nombre(id)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {ZONAS_SEGUNDA.some((z) => slide.segunda?.zonas?.[z.key]?.x != null) && (
            <Button
              icon={RotateCcw}
              onClick={() =>
                onCambiar(
                  (actual) => ({
                    ...actual,
                    segunda: {
                      activa: true,
                      zonas: Object.fromEntries(
                        ZONAS_SEGUNDA.map((z) => [z.key, { playerId: actual.segunda?.zonas?.[z.key]?.playerId }]),
                      ),
                    },
                  }),
                  "capa:segunda:sitio",
                )
              }
              title="Devuelve las zonas a su sitio de partida (según de qué lado sale el córner)"
            >
              Zonas a su sitio
            </Button>
          )}
          {!candidatos.length && <span className="text-[12px] text-white/50">Pon caras en la lámina para poder elegir.</span>}
        </div>
      )}

      {porteroActiva && zona && (
        <div className="flex flex-wrap items-center gap-2">
          <Segmentos<FormaZonaPortero>
            pequeño
            etiqueta="Forma de la zona del portero"
            valor={zona.forma ?? "elipse"}
            onCambia={(forma) =>
              onCambiar((actual) => (actual.zonaPortero ? { ...actual, zonaPortero: { ...actual.zonaPortero, forma } } : actual), "capa:portero:forma")
            }
            opciones={[
              { k: "elipse", t: "Elipse" },
              { k: "rect", t: "Rectángulo" },
            ]}
          />
          <Button
            icon={RotateCcw}
            onClick={() => onCambiar((actual) => ({ ...actual, zonaPortero: zonaPorteroPorDefecto(actual.vista) }), "capa:portero:sitio")}
            title="Vuelve a la zona de partida: el área pequeña y algo más"
          >
            Restablecer zona
          </Button>
          <span className="text-[12px] text-white/50">Con «Mover», arrástrala en el campo; la esquina la estira.</span>
        </div>
      )}
    </div>
  );
}
