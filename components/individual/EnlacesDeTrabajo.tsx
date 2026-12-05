"use client";

/*
| DE «QUÉ TRABAJAR» AL SEGUIMIENTO Y A SUS CLIPS (05/12/2026, expertos, ficha r0)
|
| «Cada "Qué trabajar" debe llevar un enlace a la tarea o sesión que lo
| entrena y a 2 o 3 clips del jugador haciendo esa acción bien y mal.»
|
| - Seguimiento: la ficha ya sabe abrir «Nuevo seguimiento» con el jugador
|   elegido (?nuevo=seguimiento) y su pestaña de Seguimiento (?pestana=). Se
|   va con <a> y no con <Link>: la ficha lee esos parámetros al cargar, y
|   una navegación suave a la misma página no los volvería a leer.
| - Clips: los eventos de Opta del jugador con su vídeo (nuestro corte de B2
|   o ProVision en ese segundo), los mismos que abre «En el campo» y «Sus
|   remates» en la pestaña Opta. Sólo para las métricas que tienen un evento
|   de Opta que las cuente (remates, regates, pases al área o al último
|   tercio, pases progresivos, pérdidas, intercepciones y entradas, pases);
|   las demás no llevan el enlace. Los ~3 MB de eventos se piden SÓLO al
|   pulsar.
*/

import { useMemo, useState } from "react";
import { ClipboardList, Film, PlusCircle } from "lucide-react";

import { useAcciones, useRemates } from "@/app/opta/_piezas/eventos";
import type { DatosOpta } from "@/app/opta/_piezas/useOpta";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { useEnlaceClipOpta } from "@/hooks/useCortesOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, type MetaOpta, type TablaOpta } from "@/lib/opta";
import { catalogoDe, fechaCorta } from "@/lib/opta-analisis";
import { esPerdida, esProgresivo, esRecuperacion, type AccionCastilla } from "@/lib/opta-eventos";
import { casaOpta } from "@/lib/opta-ficha";
import type { TipoEventoOpta } from "@/lib/opta-video";

type Clase = "remates" | "regates" | "pasesArea" | "pasesTercio" | "progresivos" | "perdidas" | "defensivas" | "pases";

/* El orden importa: «Pases al área» antes que «pases»; «Pases progresivos» antes que «pases». */
const CLASES: { patron: RegExp; clase: Clase; nombre: string }[] = [
  { patron: /remate|tiro|goles|xg/i, clase: "remates", nombre: "remates" },
  { patron: /regate|duelos? ofensiv/i, clase: "regates", nombre: "regates" },
  { patron: /pases? al área|área pequeña|centro/i, clase: "pasesArea", nombre: "pases y centros al área" },
  { patron: /último tercio/i, clase: "pasesTercio", nombre: "pases al último tercio" },
  { patron: /pases? progresiv/i, clase: "progresivos", nombre: "pases progresivos" },
  { patron: /pérdida|presi|transici/i, clase: "perdidas", nombre: "pérdidas" },
  { patron: /intercep|entrada|duelos? defensiv|acciones defensiv/i, clase: "defensivas", nombre: "intercepciones y entradas" },
  { patron: /acierto de pase|circula/i, clase: "pases", nombre: "pases" },
];

/** La clase de clips de Opta que enseña esa métrica de Wyscout (o null: sin enlace). */
export const claseDeClips = (metrica: string) => CLASES.find((c) => c.patron.test(metrica)) ?? null;

/* Área rival en las coordenadas de Opta (0-100, atacando hacia 100). */
const enArea = (x: number | null, y: number | null) => x != null && y != null && x >= 83 && y >= 21 && y <= 79;
const esPase = (a: AccionCastilla) => a.tipo === "Pass";

type Clip = { clave: string; href: string; texto: string; bien: boolean };

function ClipsCargados({ nombre, apodo, clase }: { nombre: string; apodo?: string; clase: Clase }) {
  const { docs, cargando } = useDocsOpta<[MetaOpta, TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.meta, DOCS_OPTA.jugadores, DOCS_OPTA.castilla, DOCS_OPTA.castillaPartidos);
  const [meta, tJugadores, tCastilla, tCastillaPartidos] = docs;
  const datos = useMemo<DatosOpta>(
    () => ({
      meta,
      catalogo: catalogoDe(meta),
      equipos: [],
      partidos: [],
      jugadores: aObjetos(tJugadores),
      castilla: aObjetos(tCastilla),
      castillaPartidos: aObjetos(tCastillaPartidos),
      grupos: new Map(),
    }),
    [meta, tJugadores, tCastilla, tCastillaPartidos],
  );
  const yo = useMemo(() => casaOpta(nombre, apodo, datos.jugadores.filter((f) => f.teamId === CASTILLA_OPTA)), [nombre, apodo, datos.jugadores]);
  const id = String(yo?.playerId ?? "");
  const { remates, cargando: cargaRemates } = useRemates(datos);
  const { acciones, cargando: cargaAcciones } = useAcciones(datos);
  const clip = useEnlaceClipOpta();

  const clips = useMemo<Clip[]>(() => {
    if (!id) return [];
    const recientes = <T extends { fecha: string; minuto: number }>(xs: T[]) => [...xs].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.minuto - a.minuto);
    const lista: Clip[] = [];
    if (clase === "remates") {
      for (const r of recientes(remates.filter((r) => r.tiradorId === id))) {
        const href = clip(r, "shots");
        if (!href) continue;
        const bien = r.gol || r.aPuerta;
        lista.push({ clave: `${r.partido}-${r.parte}-${r.segundo}`, href, bien, texto: `${fechaCorta(r.fecha)} · ${r.rival} · ${r.minuto}′ · ${r.gol ? "gol" : r.aPuerta ? "a puerta" : "fuera o bloqueado"} · xG ${r.xG.toFixed(2).replace(".", ",")}` });
      }
    } else {
      const suyas = acciones.filter((a) => a.nuestra && a.jugadorId === id);
      const filtro: (a: AccionCastilla) => boolean =
        clase === "regates"
          ? (a) => a.tipo === "TakeOn"
          : clase === "pasesArea"
            ? (a) => esPase(a) && !enArea(a.x, a.y) && enArea(a.finX, a.finY)
            : clase === "pasesTercio"
              ? (a) => esPase(a) && a.x < 66.7 && (a.finX ?? 0) >= 66.7
              : clase === "progresivos"
                ? esProgresivo
                : clase === "perdidas"
                  ? esPerdida
                  : clase === "defensivas"
                    ? (a) => esRecuperacion(a) && a.tipo !== "BallRecovery"
                    : esPase;
      const tipo: TipoEventoOpta = clase === "regates" || clase === "perdidas" || clase === "defensivas" ? "touches" : "passes";
      for (const a of recientes(suyas.filter(filtro))) {
        const href = clip(a, tipo);
        if (!href) continue;
        const bien = clase === "perdidas" ? false : clase === "progresivos" || clase === "defensivas" ? true : a.ok;
        lista.push({ clave: `${a.partido}-${a.parte}-${a.segundo}`, href, bien, texto: `${fechaCorta(a.fecha)} · ${a.rival} · ${a.minuto}′` });
      }
    }
    /* Dos bien y uno mal (o tres de lo que haya), los más recientes. */
    const bien = lista.filter((c) => c.bien);
    const mal = lista.filter((c) => !c.bien);
    const nb = Math.min(bien.length, mal.length ? 2 : 3);
    return [...bien.slice(0, nb), ...mal.slice(0, 3 - nb)];
  }, [id, clase, remates, acciones, clip]);

  if (cargando || cargaRemates || cargaAcciones) {
    return (
      <span className="mt-1 block text-[11.5px] text-white/50" role="status">
        Buscando sus clips en Opta…
      </span>
    );
  }
  if (!clips.length) return <span className="mt-1 block text-[11.5px] text-white/50">Opta no tiene vídeo de esa acción suya.</span>;
  return (
    <ul className="mt-1 space-y-0.5">
      {clips.map((c) => (
        <li key={c.clave} className="min-w-0 text-[11.5px]">
          <a href={c.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-baseline gap-1 text-white/75 underline-offset-2 hover:text-white hover:underline">
            <span aria-hidden>▶</span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {c.texto} <b className={c.bien ? "text-[#1B9E77]" : "text-[#E5484D]"}>{c.bien ? "bien" : "mal"}</b>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Bajo cada «Qué trabajar»: registrar el seguimiento, ver su seguimiento y (si Opta lo cuenta) 2 o 3 clips suyos. */
export function EnlacesDeTrabajo({ nombre, apodo, idJugador, metrica }: { nombre: string; apodo?: string; idJugador?: string; metrica: string }) {
  const [verClips, setVerClips] = useState(false);
  const clase = claseDeClips(metrica);
  const jugador = { id: idJugador || null, nombre };
  const boton = "inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-semibold transition";
  return (
    <div className="mt-1.5" data-export-hide>
      <div className="flex flex-wrap gap-1.5">
        <a href={hrefJugador("registrar", jugador)} className={`${boton} border-[#C8A96B]/50 bg-[#C8A96B]/10 text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:bg-[#C8A96B]/20`}>
          <PlusCircle size={12} aria-hidden /> Registrar seguimiento
        </a>
        <a href={hrefJugador("seguimiento", jugador)} className={`${boton} border-white/15 text-white/70 hover:border-white/30 hover:text-white`}>
          <ClipboardList size={12} aria-hidden /> Su seguimiento
        </a>
        {clase && (
          <button type="button" aria-expanded={verClips} onClick={() => setVerClips((v) => !v)} className={`${boton} border-white/15 text-white/70 hover:border-white/30 hover:text-white`}>
            <Film size={12} aria-hidden /> {verClips ? "Ocultar clips" : `Sus ${clase.nombre} en vídeo (Opta)`}
          </button>
        )}
      </div>
      {clase && verClips && <ClipsCargados nombre={nombre} apodo={apodo} clase={clase.clase} />}
    </div>
  );
}
