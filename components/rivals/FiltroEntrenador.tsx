"use client";

/**
 * «TEMPORADA ENTERA» O «DESDE EL CAMBIO DE ENTRENADOR» EN CÓMO JUEGA (30/12/2026).
 *
 * `RecorteProveedor` envuelve la pantalla entera y `FiltroEntrenador` decide el
 * recorte: con «desde el cambio», todos los bloques que cargan Opta o Wyscout
 * dejan fuera los partidos del rival anteriores a la llegada de su entrenador
 * (lib/rivals/recorte-partidos.ts). El entrenador y la fecha salen de
 * `rivals:entrenadores` (scripts/rivals-entrenadores.mjs, revisión semanal).
 *
 * La elección se recuerda por rival en este aparato.
 */
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { idsFuera, RecorteContexto, type Recorte } from "@/lib/rivals/recorte-partidos";
import { terminado } from "@/lib/opta-archivo";

type Etapa = { nombre: string; desde: string; hasta?: string | null; partidos?: number | null; ppp?: number | null; interinoAntes?: boolean };
export type FichaEntrenador = {
  equipo: string;
  actual: Etapa;
  anterior: Etapa | null;
  cambioEnTemporada: boolean;
  fuente: string;
  revisado: string;
};
export type DocEntrenadores = { actualizado: string; equipos: Record<string, FichaEntrenador>; cambios?: { riv: string; de: string; a: string; desde: string; visto: string }[] };
type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[]; estado?: string }[] };

const PonRecorte = createContext<(r: Recorte) => void>(() => {});

export function RecorteProveedor({ children }: { children: ReactNode }) {
  const [recorte, setRecorte] = useState<Recorte>(null);
  return (
    <PonRecorte.Provider value={setRecorte}>
      <RecorteContexto.Provider value={recorte}>{children}</RecorteContexto.Provider>
    </PonRecorte.Provider>
  );
}

/* La elección, recordada por rival (sin leer localStorage en el render). */
const EVENTO = "rmcf:recorte-entrenador";
const clave = (riv: string) => `comojuega-recorte:${riv}`;
function useEleccion(riv: string) {
  const valor = useSyncExternalStore(
    (avisa) => {
      window.addEventListener(EVENTO, avisa);
      window.addEventListener("storage", avisa);
      return () => {
        window.removeEventListener(EVENTO, avisa);
        window.removeEventListener("storage", avisa);
      };
    },
    () => (localStorage.getItem(clave(riv)) === "cambio" ? "cambio" : "temporada"),
    () => "temporada",
  ) as "temporada" | "cambio";
  const pon = (v: "temporada" | "cambio") => {
    localStorage.setItem(clave(riv), v);
    window.dispatchEvent(new Event(EVENTO));
  };
  return [valor, pon] as const;
}

const fecha = (iso: string) => iso.split("-").reverse().join("/");

export function FiltroEntrenador({ rivalId, equipo }: { rivalId: string; equipo: string }) {
  /* Lo que lee el filtro va SIN recorte: necesita todos los partidos para contar. */
  return (
    <RecorteContexto.Provider value={null}>
      <Filtro rivalId={rivalId} equipo={equipo} />
    </RecorteContexto.Provider>
  );
}

function Filtro({ rivalId, equipo }: { rivalId: string; equipo: string }) {
  const pon = useContext(PonRecorte);
  const { docs } = useDocsOpta<[DocEntrenadores, Archivo]>("rivals:entrenadores", "opta:directo:archivo");
  const [doc, archivo] = docs;
  const ficha = doc?.equipos?.[rivalId] ?? null;
  const [eleccion, setEleccion] = useEleccion(rivalId);

  const cuentas = useMemo(() => {
    if (!ficha || !archivo) return null;
    const suyos = (archivo.partidos ?? []).filter((p) => terminado(p) && (p.equipos ?? []).some((n) => mismoClub(n, equipo)));
    const conEl = suyos.filter((p) => String(p.fecha ?? "").slice(0, 10) >= ficha.actual.desde).length;
    return { total: suyos.length, conEl, fuera: idsFuera(archivo, equipo, ficha.actual.desde) };
  }, [ficha, archivo, equipo]);

  const puede = !!ficha?.cambioEnTemporada && !!cuentas && cuentas.conEl > 0;
  const activo = puede && eleccion === "cambio";
  const recorte = useMemo<Recorte>(() => (activo && ficha && cuentas ? { equipo, desde: ficha.actual.desde, fuera: cuentas.fuera } : null), [activo, ficha, cuentas, equipo]);
  useEffect(() => {
    pon(recorte);
  }, [recorte, pon]);
  /* Al salir de la pantalla o cambiar de rival, sin recorte. */
  useEffect(() => () => pon(null), [pon, rivalId]);

  if (!ficha) return null;
  const a = ficha.actual;
  /* «Nuevo»: llegó en las tres semanas anteriores a la última revisión. */
  const nuevo = ficha.cambioEnTemporada && Date.parse(ficha.revisado) - Date.parse(a.desde) < 21 * 86_400_000;

  if (!ficha.cambioEnTemporada) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/60">
        <Pastilla color="#22c55e">Mismo entrenador toda la temporada · {a.nombre}</Pastilla>
        <span>desde {fecha(a.desde)}</span>
      </div>
    );
  }

  return (
    <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2" data-filtro-entrenador>
      <Segmentos
        etiqueta="Qué partidos cuentan"
        valor={activo ? "cambio" : "temporada"}
        onCambia={setEleccion}
        opciones={[
          { k: "temporada", t: "Temporada entera", n: cuentas?.total },
          { k: "cambio", t: <>Desde {a.nombre} · {fecha(a.desde)}</>, n: cuentas?.conEl, off: !puede },
        ]}
      />
      {nuevo && <Pastilla color="#F59E0B" fuerte>nuevo entrenador</Pastilla>}
      {cuentas && cuentas.conEl === 0 && <span className="text-xs text-white/60">aún no ha jugado con él</span>}
      {activo && cuentas && cuentas.conEl < 3 && <Pastilla color="#F59E0B">{cuentas.conEl === 1 ? "1 partido" : `${cuentas.conEl} partidos`}: tendencia</Pastilla>}
      <InfoTip etiqueta="Qué partidos cuentan">
        {a.nombre} llegó el {fecha(a.desde)}
        {a.interinoAntes ? " (primero como interino)" : ""}
        {ficha.anterior ? `; antes estaba ${ficha.anterior.nombre}` : ""}. Con «Desde {a.nombre}», todos los bloques de Opta y de Wyscout de esta pantalla dejan fuera
        sus partidos anteriores; la liga con la que se compara sigue entera. No cambian lo que no va partido a partido (totales de temporada de los jugadores, plantilla,
        once probable). Fuente: historial de entrenadores de Transfermarkt, revisado cada lunes (último: {fecha(ficha.revisado)}).
      </InfoTip>
    </div>
  );
}
