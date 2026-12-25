"use client";

/**
 * EL CALENDARIO DEL CASTILLA, UNA SOLA VEZ.
 *
 * El documento `castilla:calendario` (BeSoccer en Supabase) lo pedían por su
 * cuenta una decena de pantallas y componentes —la portada, el sello de la
 * jornada, el microciclo, los duelos, el informe del partido…— cada uno con
 * su `fetch` y `cache: "no-store"`, así que abrir la portada lo bajaba dos o
 * tres veces y cada pantalla volvía a esperar. Desde el 11/10/2026 pasa por
 * `traeJson`: una descarga por pestaña, copia en el aparato y renovación por
 * detrás. Lo que cambia por la noche (el cron de BeSoccer) llega a la vuelta.
 */

import { useEffect, useState } from "react";

import { traeJson } from "@/lib/hojaCsv";
import { CLAVE_CALENDARIO, type PartidoCastilla } from "@/lib/castilla/calendario";

type RespuestaDoc = { data?: { partidos?: PartidoCastilla[] } };

export const URL_CALENDARIO = `/api/docs?key=${encodeURIComponent(CLAVE_CALENDARIO)}`;

/** Los partidos del calendario, o `[]` si el documento no está o falla. */
export async function cargaCalendario(opciones: { forzar?: boolean } = {}): Promise<PartidoCastilla[]> {
  return (await cargaCalendarioONulo(opciones)) ?? [];
}

/*
| LO NUEVO LLEGA A TODOS (25/12/2026, jueces de la portada). `traeJson` enseña
| la copia del aparato y renueva por detrás, pero nadie pasaba `alRenovar`: el
| escritorio se quedó con un calendario de antes de la J17 (Huesca 1-3 sin
| marcador, el Europa el domingo a las 00:00) aunque lo bueno ya había llegado,
| y la portada daba «últimos 5» sin el último partido. Ahora lo renovado se
| reparte a todos los `useCalendario` montados.
*/
type OyeCalendario = (partidos: PartidoCastilla[]) => void;
const oyentes = new Set<OyeCalendario>();
const reparte = (partidos: PartidoCastilla[]) => {
  for (const oye of oyentes) oye(partidos);
};
const partidosDe = (r: RespuestaDoc | null | undefined) => (Array.isArray(r?.data?.partidos) ? r.data.partidos : []);

/** Como `cargaCalendario`, pero `null` si no se pudo leer: distingue el fallo del calendario vacío. */
export async function cargaCalendarioONulo(opciones: { forzar?: boolean } = {}): Promise<PartidoCastilla[] | null> {
  try {
    const r = await traeJson<RespuestaDoc>(URL_CALENDARIO, { ...opciones, alRenovar: (nuevo) => reparte(partidosDe(nuevo)) });

    return partidosDe(r);
  } catch {
    return null;
  }
}

/**
 * UNA COPIA QUE SE CONTRADICE (25/12/2026). Un partido que empezó hace más de
 * tres horas (y menos de tres días) sin marcador: la copia es de antes de
 * jugarse. Más viejo que eso y sin marcador es un aplazado, no una copia
 * atrasada. Se pide al servidor sin copia hasta que una petición salga bien
 * (una por pestaña); mientras tanto `revisando` es `true`, pero la pantalla
 * pinta lo que hay y lo bueno repinta al llegar.
 */
export function calendarioDudoso(partidos: PartidoCastilla[], ahora: number): boolean {
  if (!ahora) return false;

  return partidos.some((p) => {
    const t = Date.parse(p.cuando);

    return Number.isFinite(t) && t < ahora - 3 * 3_600_000 && t > ahora - 3 * 86_400_000 && (p.golesLocal === null || p.golesVisitante === null);
  });
}

let revision: Promise<void> | null = null;
let revisado = false;

/**
 * El calendario en un componente: `partidos` (vacío mientras llega o si
 * falla) y `cargando`. Con la copia del aparato suele estar al primer
 * render útil. `revisando`: la copia se contradecía y se está pidiendo la
 * buena (ver `calendarioDudoso`).
 */
export function useCalendario() {
  const [partidos, setPartidos] = useState<PartidoCastilla[]>([]);
  const [cargando, setCargando] = useState(true);
  /* No llegó a tiempo: la pantalla puede ofrecer «Reintentar» en vez de
     quedarse en el esqueleto para siempre. */
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const [revisando, setRevisando] = useState(false);

  useEffect(() => {
    let vivo = true;

    const oye: OyeCalendario = (lista) => {
      if (vivo && lista.length) setPartidos(lista);
    };
    oyentes.add(oye);

    /* Como mucho 6 s de espera: si el servidor tarda, se enseña lo que hay y lo bueno repinta al llegar. */
    const espera = (promesa: Promise<void>) => {
      setRevisando(true);
      const tope = setTimeout(() => {
        if (vivo) setRevisando(false);
      }, 6_000);
      void promesa.finally(() => {
        clearTimeout(tope);
        if (vivo) setRevisando(false);
      });
    };

    const reloj = setTimeout(() => {
      if (!vivo) return;

      setFallo(true);
      setCargando(false);
    }, 12_000);

    void cargaCalendario({ forzar: intento > 0 }).then((lista) => {
      clearTimeout(reloj);

      if (!vivo) return;

      setPartidos(lista);
      setFallo(false);
      setCargando(false);

      /* Fuera del render: aquí sí se puede mirar el reloj. */
      if (revision) {
        espera(revision);
      } else if (!revisado && calendarioDudoso(lista, Date.now())) {
        revision = cargaCalendarioONulo({ forzar: true })
          .then((buena) => {
            /* Sólo una petición que salió bien da la revisión por hecha: si falla, la próxima visita lo reintenta. */
            if (buena === null) return;
            revisado = true;
            if (buena.length) reparte(buena);
          })
          .finally(() => {
            revision = null;
          });
        espera(revision);
      }
    });

    return () => {
      vivo = false;
      oyentes.delete(oye);
      clearTimeout(reloj);
    };
  }, [intento]);

  const reintentar = () => {
    setFallo(false);
    setCargando(true);
    setIntento((n) => n + 1);
  };

  return { partidos, cargando, fallo, reintentar, revisando };
}



/**
 * El reloj, apuntado una vez y fuera del render (21/11/2026): 0 en el primer
 * render y `Date.now()` justo después, el mismo patrón que la portada
 * (components/portada/ProximoPartido.tsx). Para `proximoPartido(partidos, ahora)`.
 */
export function useAhora() {
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  return ahora;
}
