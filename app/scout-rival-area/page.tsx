"use client";

/**
 * Área del rival: cómo atacan y cómo defienden los centros laterales.
 *
 * Es la hermana de «ABP del Rival» para el juego que acaba en el área sin
 * balón parado. La jornada se prepara igual: se recoge la carpeta con los
 * clips de centros, se dibujan las láminas —de qué perfil centran, con qué
 * trayectoria y dónde rematan— y sale a PDF y a PPT. La parte de cómo
 * defienden los centros ya tiene su sección aunque todavía no haya material.
 */

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { DesdeQueBanda } from "@/components/rivals/DesdeQueBanda";
import { PorDondeAtaca } from "@/components/rivals/PorDondeAtaca";
import { SuNueve } from "@/components/rivals/SuNueve";
import { mismoClub } from "@/lib/rivals/mismoClub";

const suscribeNada = () => () => {};
const leeEquipoEnlazado = () => new URLSearchParams(window.location.search).get("equipo") ?? "";

import { AbpWyscoutRival } from "@/components/abp/AbpWyscoutRival";
import { AbpHeader, EmptyState, TeamPicker } from "@/components/abp/ui";
import { AnalisisRival } from "@/components/rivals/analisis/AnalisisRival";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { EsqueletoPantalla, EstadoError } from "@/components/ui/estados";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AvisoLento } from "@/components/rivals/AvisoLento";
import { useEscudos } from "@/hooks/useEscudos";
import { useLento } from "@/hooks/useLento";
import { useOrdenRivales } from "@/hooks/useOrdenRivales";
import { useRivalRapido } from "@/hooks/useRivalRapido";
import { traeJson } from "@/lib/hojaCsv";
import { ChevronDown } from "lucide-react";
import { BarraSecciones, type Seccion } from "@/components/ui/BarraSecciones";

/* Los bloques de Sus centros, en el orden de la página (barra fija de secciones, 31/12/2026). */
const SECCIONES_AREA: Seccion[] = [
  { id: "area-por-donde", t: "Por dónde ataca" },
  { id: "area-centros", t: "Sus centros" },
  { id: "area-banda", t: "Desde qué banda" },
  { id: "area-nueve", t: "Su 9" },
  { id: "area-analisis", t: "Láminas y clips" },
];

export default function AreaRivalPage() {
  const [plantilla, setPlantilla] = useState<unknown>([]);
  const [cargando, setCargando] = useState(true);
  /* Si la hoja falla se dice y se puede reintentar (11/10/2026): antes el
     fallo se tragaba como «[]» y parecía que no había rivales. Cambiar
     `intento` relanza la descarga saltándose la copia del aparato. */
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  /*
  | El rival elegido a mano, sólo para esta visita. Antes se recordaba en
  | `localStorage` y el lunes la pantalla abría con el rival del partido ya
  | jugado; ahora abre con el del próximo (10/10/2026).
  */
  const [elegidoAMano, setElegido] = useState<string | null>(null);

  /*
  | El rival que trae la dirección (`?equipo=`, 16/11/2026, ronda 18): desde la
  | tira de accesos de las demás pantallas del rival se llega con él puesto.
  | Leído sin `useSearchParams` (pediría Suspense), como en /duelos.
  */
  const enlazado = useSyncExternalStore(suscribeNada, leeEquipoEnlazado, () => "");
  const elegido = elegidoAMano ?? (enlazado || null);

  const escudoDe = useEscudos();

  /* El orden del calendario y el rival de la semana: la regla de `/rivals`. */
  const { ordena, proximoDe, jornadaDe, listo } = useOrdenRivales();

  useEffect(() => {
    let cancelado = false;

    traeJson("/api/rivals?action=rivalesPlantillas", { forzar: intento > 0 })
      .then((filas) => {
        if (cancelado) return;

        /* Si Google falla, la ruta contesta `{ success: false }`. */
        if (!Array.isArray(filas)) throw new Error("La hoja de plantillas no ha contestado");

        setPlantilla(filas);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelado) setError(e);
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });

    return () => {
      cancelado = true;
    };
  }, [intento]);

  const reintenta = useCallback(() => {
    setCargando(true);
    setError(null);
    setIntento((n) => n + 1);
  }, []);

  const equipos = useMemo(() => {
    const filas = Array.isArray(plantilla) ? (plantilla as Record<string, unknown>[]) : [];

    /* Por calendario: el rival de la semana el primero. */
    return ordena(
      [...new Set(filas.map((fila) => String(fila.NOMBRE_EQUIPO ?? "").trim()).filter(Boolean))],
      (nombre) => nombre,
    );
  }, [plantilla, ordena]);

  /* Sin elegir a mano, nada hasta saber el calendario: antes caía en el primero
     por alfabeto (Alcorcón) y luego saltaba al rival de la semana (24/10/2026). */
  /* El de la dirección puede venir escrito de otra manera («Real Murcia» / «REAL MURCIA CF»): se casa con `mismoClub`. */
  const delElegido = elegido ? (equipos.includes(elegido) ? elegido : equipos.find((e) => mismoClub(e, elegido)) ?? "") : "";
  /*
  | 14/12/2026 (jueces, ronda del área rival): en escritorio se abría la lista
  | de 19 equipos sin ninguno elegido mientras el orden del calendario (la hoja
  | RIVALES) no llegaba. Ahora, sin esperarla, el próximo rival del calendario
  | de BeSoccer (o el de `?equipo=`): con él salen ya sus centros de Wyscout.
  */
  const rapido = useRivalRapido();
  const delRapido = rapido.equipo ? (equipos.find((e) => mismoClub(e, rapido.equipo)) ?? (equipos.length ? "" : rapido.equipo)) : "";
  const equipo = delElegido ? delElegido : listo ? proximoDe(equipos) || delRapido || (equipos[0] ?? "") : delRapido;

  const plantillaDelEquipo = useMemo(
    () => (Array.isArray(plantilla) ? (plantilla as Record<string, unknown>[]) : []).filter((fila) => String(fila.NOMBRE_EQUIPO ?? "").trim() === equipo),
    [plantilla, equipo],
  );

  const lento = useLento(cargando);

  /* La fila de equipos va plegada tras «Cambiar equipo», como en ABP del Rival (30/10/2026). */
  const [cambiando, setCambiando] = useState(false);

  const elige = useCallback((nombre: string) => {
    setElegido(nombre);
    setCambiando(false);
  }, []);

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        <div className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 md:px-8 md:py-8">
          <AbpHeader
            area="RMCF Castilla · Rival"
            title={equipo ? `Área · ${equipo}` : "Sus centros"}
            crest={equipo ? <EscudoEquipo nombre={equipo} escudo={escudoDe(equipo)} lado={40} segunModo /> : undefined}
            /* 07/11/2026 (jueces): la entrada prometía perfil, trayectoria y caída de los remates, que no siempre hay; dice lo que se ve. */
            lead="Cuánto centran y con qué acierto, cuántos centros reciben y qué hacemos en cada caso, según Wyscout."
          />

          {/* La tira de accesos del rival (16/11/2026, ronda 18): sus goles en vídeo, Plan, ABP, Individual… con este rival puesto. */}
          {equipo && <AccesosDelRival equipo={equipo} aqui="/scout-rival-area" className="mt-4" principales={[]} todoEnMas />}

          {/*
            14/12/2026: con el rival ya sabido, lo de Wyscout se pinta aunque la
            plantilla de la hoja no haya llegado; el aviso es una línea que no tapa.
          */}
          {cargando && !equipo ? (
            <div className="mt-8 space-y-4">
              {lento && <AvisoLento onReintentar={reintenta} />}
              <EsqueletoPantalla titulo="los rivales" cifras={0} />
            </div>
          ) : error && !equipo ? (
            <div className="mt-8">
              <EstadoError titulo="No se han podido cargar los rivales" error={error} onReintentar={reintenta} />
            </div>
          ) : !equipo && equipos.length === 0 ? (
            <div className="mt-8">
              <EmptyState
                title="No hay rivales cargados"
                description="Todavía no hay equipos para elegir."
              />
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {cargando && lento && <AvisoLento texto="La plantilla del rival está llegando; sus centros de Wyscout ya se ven debajo." onReintentar={reintenta} />}
              {equipo && !cambiando ? (
                <button
                  type="button"
                  disabled={equipos.length === 0}
                  onClick={() => setCambiando(true)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3.5 py-2.5 text-left sm:max-w-md"
                >
                  <span className="flex min-w-0 items-center gap-2 truncate text-sm font-semibold text-white">
                    <EscudoEquipo nombre={equipo} escudo={escudoDe(equipo)} lado={18} segunModo />
                    <span className="truncate">{equipo}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[12px] text-[#C8A96B]">
                    Cambiar equipo <ChevronDown size={14} />
                  </span>
                </button>
              ) : (
                <TeamPicker
                  teams={equipos}
                  value={equipo}
                  onChange={elige}
                  escudoDe={escudoDe}
                  jornadaDe={jornadaDe}
                  proximo={proximoDe(equipos)}
                />
              )}

              {/*
                Quién centra (16/11/2026, ronda 18, fútbol): el mismo «Por dónde ataca»
                de Cómo juega, con quién carga cada banda y su ficha y su vídeo a un toque.
                27/12/2026 (marketing): arriba, antes de las barras de Wyscout.
              */}
              {/* 31/12/2026 (el analista): la barra fija de secciones de Cómo juega, también aquí. */}
              {equipo && (
                <div data-export-hide className="sticky top-[var(--alto-cabecera,0px)] z-20 -mx-4 border-b border-white/10 bg-[#0B0F14] px-4 py-2 md:-mx-8 md:px-8">
                  <BarraSecciones etiqueta="Secciones de sus centros" secciones={SECCIONES_AREA} />
                </div>
              )}
              <div id="area-por-donde" className="min-w-0 scroll-mt-52">{equipo && <PorDondeAtaca equipo={equipo} plantilla={plantillaDelEquipo} />}</div>

              {/* Lo que Wyscout dice de sus centros, con la mediana de la liga. Si no hay dato, no sale. */}
              <div id="area-centros" className="min-w-0 scroll-mt-52">{equipo && <AbpWyscoutRival ambito="area" equipo={equipo} plantilla={[]} />}</div>

              {/* Desde qué banda centrar (02/01/2027, idea de X): sus duelos aéreos en el área por zona y lado del envío. */}
              <div id="area-banda" className="min-w-0 scroll-mt-52">{equipo && <DesdeQueBanda equipo={equipo} plantilla={plantillaDelEquipo} />}</div>

              {/* Su 9 (03/12/2026, idea de X): rematador de área o referencia aérea, de dónde le llegan los balones y quién le marca. */}
              <div id="area-nueve" className="min-w-0 scroll-mt-52">{equipo && <SuNueve equipo={equipo} plantilla={plantillaDelEquipo} />}</div>

              {equipo && (
                <div id="area-analisis" className="min-w-0 scroll-mt-52">
                <AnalisisRival
                  ambito="area"
                  equipo={equipo}
                  plantilla={plantilla}
                  escudo={escudoDe(equipo) ?? undefined}
                />
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
