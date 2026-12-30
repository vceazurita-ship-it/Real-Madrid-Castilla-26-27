"use client";

/**
 * CON QUIÉN DELANTE (ficha del lateral rival en /rivals, 30/12/2026, idea de X
 * aprobada por el analista). Sus partidos repartidos por el extremo titular de
 * su banda (Opta, evento a evento) y, con cada pareja, altura de sus toques,
 * carril, centros, entradas al último tercio y pases entre los dos. Si el once
 * probable trae otro extremo que el de costumbre, el bloque se pone en esa
 * pareja y marca lo que cambia frente a su media. Cuentas en
 * `lib/rivals/con-quien-delante.ts`.
 */

import { useMemo, useState } from "react";

import { Bloque, Delta, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import { nombrePropio } from "@/lib/rivals/dano";
import { conTildes } from "@/lib/rivals/tildes";
import {
  ABIERTO_MIN,
  CARRIL_FUERA,
  conQuienDelante,
  MINUTOS_PARTIDO,
  parejaEnFoco,
  UMBRALES_VARIACION,
  variaciones,
  type CifrasPareja,
  type PartidoLateral,
} from "@/lib/rivals/con-quien-delante";
import { ULTIMOS_PARTIDOS_OPTA } from "@/lib/rivals/ultimos-partidos-opta";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };
type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };
type DocDirecto = { partido?: string; fecha?: string; eventos?: TablaOpta; jugadores?: TablaOpta };

type Props<T extends FichaHoja> = {
  equipo: string;
  clave: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
  /** Claves de ficha de su once probable. */
  titulares: Set<string>;
};

export function ConQuienDelante<T extends FichaHoja>(props: Props<T>) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} className="min-w-0">
      {abierto && props.equipo && <Indice {...props} />}
    </div>
  );
}

function Indice<T extends FichaHoja>(props: Props<T>) {
  const { docs } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;
  const rival = useMemo(() => {
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(props.equipo, equipos);
    return id ? { id, nombre: equipos.find((e) => e.teamId === id)?.equipo ?? "" } : null;
  }, [tEquipos, props.equipo]);
  const ids = useMemo(
    () =>
      rival && Array.isArray(archivo?.partidos)
        ? archivo.partidos
            .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre))
            .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
            .slice(0, ULTIMOS_PARTIDOS_OPTA)
            .map((p) => String(p.partido))
        : [],
    [rival, archivo],
  );
  if (!rival || !ids.length) return null;
  return <Lectura {...props} teamId={rival.id} ids={ids} />;
}

const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const FILAS: { k: keyof Pick<CifrasPareja, "altura" | "fuera" | "centros90" | "entradas90" | "pases90">; nombre: string; fmt: (v: number) => string }[] = [
  { k: "altura", nombre: "Altura de sus toques", fmt: (v) => `${Math.round(v)} m` },
  { k: "fuera", nombre: "Toques por fuera", fmt: (v) => `${Math.round(v)} %` },
  { k: "centros90", nombre: "Centros /90", fmt: (v) => coma(v) },
  { k: "entradas90", nombre: "Entradas al último tercio /90", fmt: (v) => coma(v) },
  { k: "pases90", nombre: "Pases entre los dos /90", fmt: (v) => coma(v) },
];

function Lectura<T extends FichaHoja>({ clave, plantilla, claveDe, titulares, teamId, ids }: Props<T> & { teamId: string; ids: string[] }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const [elegida, setElegida] = useState<string | null>(null);

  const partidos = useMemo<PartidoLateral[] | null>(
    () =>
      cargando
        ? null
        : (docs as (DocDirecto | null)[])
            .map((d, i) => (d ? { partido: ids[i], fecha: String(d.fecha ?? "").slice(0, 10), eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
            .filter((p): p is PartidoLateral => p !== null),
    // `docs` es nuevo en cada pintada: la firma de los ids y `cargando` bastan (misma caché de useDocsOpta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cargando, ids.join(",")],
  );

  /* Cada ficha de su plantilla con su id de Opta (el mismo cruce que el resto de la ficha). */
  const optaDe = useMemo(() => {
    if (!partidos) return new Map<string, { jugador: string; id: string }>();
    const vistos = new Map<string, { jugador: string; id: string }>();
    for (const p of partidos) for (const j of p.jugadores) if (j.teamId === teamId && !vistos.has(j.id)) vistos.set(j.id, { jugador: j.nombre, id: j.id });
    return asignaPerfiles(plantilla, [...vistos.values()], claveDe);
  }, [partidos, plantilla, claveDe, teamId]);

  const lectura = useMemo(() => {
    const yo = optaDe.get(clave);
    return partidos && yo ? conQuienDelante(partidos, teamId, yo.id) : null;
  }, [partidos, optaDe, clave, teamId]);

  if (!lectura || !lectura.parejas.length) return null;
  const probables = new Set([...titulares].map((t) => optaDe.get(t)?.id).filter((x): x is string => Boolean(x)));
  const { pareja: foco, cambia } = parejaEnFoco(lectura, probables);
  const pareja = lectura.parejas.find((p) => p.extremoId === elegida) ?? foco;
  if (!pareja) return null;
  const nombre = (n: string) => conTildes(nombrePropio(n));
  const cambios = variaciones(pareja, lectura.media);
  const cambiaEn = new Set(cambios.map((c) => c.clave));

  return (
    <div className="mt-5">
      <Bloque
        id="x-idea-2137584526708584624-2"
        titulo="Con quién delante"
        frase={
          <>
            Con {nombre(pareja.extremo)} delante ({pareja.partidos} de {lectura.media.partidos}): {pareja.altura != null ? `toca a ${Math.round(pareja.altura)} m` : ""}
            {pareja.altura != null && lectura.media.altura != null ? ` (su media ${Math.round(lectura.media.altura)})` : ""}
          </>
        }
        accion={cambia && pareja === foco ? <Pastilla color={ESTADO.alto}>Cambia el extremo en el once probable</Pastilla> : undefined}
        info={
          <>
            <p>
              Sus partidos en Opta (los {ids.length} últimos con evento a evento, {MINUTOS_PARTIDO}′ o más y jugando abierto) repartidos según el extremo titular de su banda (banda {lectura.lado}): el titular de su equipo, ni portero ni
              defensa, que más abierto toca por su mismo costado (a {ABIERTO_MIN} o más del centro en la y de Opta).
            </p>
            <p className="mt-2">
              Altura: media de la x de sus toques en metros desde su portería. Por fuera: toques a {CARRIL_FUERA} o más del centro (≈ 13,6 m de la cal). Centros: los de Opta. Entradas al último tercio: pases suyos acertados que entran
              más los que recibe ya dentro. Pases entre los dos: acertados y en juego, en los dos sentidos. Todo por 90 de sus minutos.
            </p>
            <p className="mt-2">
              Se marca lo que cambia frente a su media: {UMBRALES_VARIACION.altura} m de altura, {UMBRALES_VARIACION.fuera} puntos por fuera o un {Math.round(UMBRALES_VARIACION.relativo * 100)} % en los por 90. Si el once probable trae
              un extremo que ya jugó con él y no es el de costumbre, el bloque se pone en esa pareja.
            </p>
          </>
        }
      >
        {lectura.parejas.length > 1 && (
          <Segmentos
            pequeño
            etiqueta="Pareja"
            valor={pareja.extremoId}
            onCambia={setElegida}
            opciones={lectura.parejas.map((p) => ({ k: p.extremoId, t: nombre(p.extremo), n: p.partidos }))}
          />
        )}
        <div className="mt-3 grid min-w-0 gap-1.5">
          {FILAS.map((f) => {
            const v = pareja[f.k];
            const m = lectura.media[f.k];
            if (v == null || m == null) return null;
            const pct = m > 0 ? ((v - m) / m) * 100 : null;
            return (
              <div key={f.k} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 text-[12px]">
                <span className="min-w-0 truncate text-white/70">{f.nombre}</span>
                <span className="font-mono font-semibold tabular-nums text-white">{f.fmt(v)}</span>
                <span className="flex min-w-[7.5rem] items-center justify-end gap-1.5 font-mono tabular-nums text-white/50">
                  media {f.fmt(m)}
                  {cambiaEn.has(f.k) && pct !== null && <Delta pct={pct} />}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-white/50">
          {pareja.minutos.toLocaleString("es-ES")}′ con él · {lectura.parejas.length} {lectura.parejas.length === 1 ? "pareja" : "parejas"} en {lectura.media.partidos} partidos
          {lectura.sinExtremo ? ` · ${lectura.sinExtremo} sin extremo fijo por su banda` : ""}
          {pareja.minutos < 270 ? " · tendencia" : ""}
        </p>
      </Bloque>
    </div>
  );
}
