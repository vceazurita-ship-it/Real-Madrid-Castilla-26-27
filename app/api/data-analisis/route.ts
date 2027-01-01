import { NextResponse } from "next/server";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { competicionPrincipal } from "@/lib/data-analisis/equipo";
import { esNuestro } from "@/lib/data-analisis/individual";
import { enLaMediana, lecturaDePuesto } from "@/lib/rivals/puesto-liga";

import { expandeIndice, leeDatos, type Dataset } from "@/lib/data-analisis/leer";
import {
  METRICA_POR_KEY,
  cocienteEnGrupo,
  percentil,
  recuentoEnPartido,
  temporadaDe,
  valorEnGrupo,
} from "@/lib/data-analisis/metricas";
import { alertasDeData, seleccionaAlertas, soloDelGrupo } from "@/lib/data-analisis/alertas";
import { equiposConMuestra, golesAbpDeEquipo } from "@/lib/data-analisis/goles-abp";
import { proponeTipologia } from "@/lib/rivals/tipologia-wyscout";
import { perfilesDeEquipo } from "@/lib/rivals/perfil-wyscout";
import { pistasDeUrl, relevoDelFichaje } from "@/lib/rivals/relevo-fichaje";
import { planoLaterales } from "@/lib/rivals/laterales-plano";
import { porDondeAtaca } from "@/lib/rivals/por-donde-ataca";
import { puestoEnPalabras } from "@/lib/informe-partido/rival-datos";
import { readDoc } from "@/lib/docStore";
import { alertasDeFichajes, type CotejoRival } from "@/lib/portada/alertas-fichajes";
import { INFORME_KEY, type FilaClasificacion, type InformeDoc } from "@/lib/rivals/informe";
import type { ClasificacionPortada, EquipoPortada } from "@/lib/portada/proximo-partido";
import {
  ASPECTOS,
  ASPECTO_POR_KEY,
  MAXIMO_DESTACADOS,
  UMBRAL_EQUIPO,
  destacadosDeEquipo,
  destacadosDeJugadores,
  nubeDeAspecto,
} from "@/lib/data-analisis/destacados";
import { partidosDeLaTemporada } from "@/lib/scout-liga/equipos";

/*
| SCOUT DE LA LIGA (29/11/2026): sólo lo que usan /scout-liga y
| /scout-liga-equipos —los jugadores de esta temporada de los dos grupos y
| los Team Stats de esta temporada en la competición principal—, no el
| dataset entero con seis temporadas de partidos.
*/
function scoutDe(datos: Dataset) {
  return {
    jugadores: datos.jugadores.filter((j) => j.temporada === "actual"),
    partidos: partidosDeLaTemporada(datos.partidos),
    leidoEn: datos.fuentes?.leidoEn ?? "",
  };
}

/**
 * La carpeta `public/data`, servida ya en limpio.
 *
 * El trabajo pesado —abrir treinta hojas de cálculo, descomprimirlas y armar
 * los nombres de columna— se hace **aquí y no en el navegador**: son unos
 * megas de ficheros y la pantalla tiene que abrirse al momento en la sala de
 * vídeo. Lo que sale es JSON plano.
 *
 * **Se relee cada pocos minutos a propósito.** El cuerpo técnico deja ficheros
 * nuevos en la carpeta cada semana y espera verlos al recargar; una caché de
 * una hora convertiría eso en «no funciona». Diez minutos es bastante para que
 * abrir la pantalla veinte veces seguidas no vuelva a abrir treinta ficheros, y
 * poco para que nadie se quede mirando datos viejos.
 *
 * **Y hay un segundo camino, que es el que salva el despliegue.** Next sube
 * `public/` al CDN pero **no se la deja a la función en el disco**: allí el
 * `readdir` no encuentra nada y la pantalla salía vacía. Por eso, cuando la
 * carpeta no da partidos, se pide `public/data/analisis.json` —el índice que
 * deja `scripts/data-analisis-indice.cjs` antes de compilar— al propio origen,
 * que sí lo sirve. En local manda siempre la carpeta de verdad: es lo que
 * permite soltar un informe el jueves y verlo sin recompilar.
 */

export const dynamic = "force-dynamic";

export const maxDuration = 60;

/*
| En Render (05/11/2026) la carpeta sí está en el disco, y releer los .xlsx
| cada diez minutos costaba decenas de segundos en su CPU gratis y doblaba la
| memoria (la copia vieja y la nueva a la vez: 512 MB y reinicio). Allí los
| datos sólo cambian con un push, y cada push redespliega: se lee el índice
| ya hecho en el build, del disco, una vez por arranque.
*/
const EN_RENDER = Boolean(process.env.RENDER);

const VIDA = EN_RENDER ? Number.POSITIVE_INFINITY : 10 * 60 * 1000;

let guardado: { datos: Dataset; en: number } | null = null;

/** El índice del build leído del disco (sólo Render); null si no está. */
async function leeIndiceDelDisco(): Promise<Dataset | null> {
  try {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const crudo = JSON.parse(await readFile(join(process.cwd(), "public", "data", "analisis.json"), "utf8"));

    return Array.isArray(crudo?.partidos) && crudo.partidos.length > 0 ? expandeIndice(crudo) : null;
  } catch (error) {
    console.error("[data-analisis] índice en disco", error);

    return null;
  }
}

/**
 * El índice estático, pedido al propio origen.
 *
 * Es un fichero de `public/`, así que en el despliegue lo sirve el CDN y la
 * función sólo tiene que hacerle una petición. Se construye la dirección a
 * partir de la de la petición para que valga en local, en la máquina de la sala
 * y en Vercel sin configurar nada.
 */
async function leeElIndice(desde: string): Promise<Dataset | null> {
  try {
    const url = new URL("/data/analisis.json", desde);

    const respuesta = await fetch(url, { cache: "no-store" });

    if (!respuesta.ok) return null;

    const crudo = await respuesta.json();

    if (!Array.isArray(crudo?.partidos)) return null;

    /* El índice va compactado para pesar menos por la red. */
    return expandeIndice(crudo);
  } catch (error) {
    console.error("[data-analisis] índice", error);

    return null;
  }
}

/** Cómo se llama el Castilla en los informes de Wyscout. */
const NOSOTROS = "Real Madrid Castilla";

/* ------------------------------------------------------------------ */
/*  LOS ESCUDOS                                                        */
/* ------------------------------------------------------------------ */

/**
 * El escudo de cada equipo, para los gráficos.
 *
 * En una nube de veinte puntos grises no se reconoce a nadie: el escudo es lo
 * que convierte un punto en un equipo sin tener que pasar el ratón por encima.
 *
 * Los escudos viven en el documento `rivals:informe` de Supabase —los baja
 * `scripts/rivals-informe.mjs` de BeSoccer—, que **pesa lo suyo**: diecinueve
 * clasificaciones y cientos de partidos. Por eso no se pide entero desde el
 * navegador: aquí se abre en el servidor y sólo salen los pares nombre-escudo,
 * que son cuatro kilobytes.
 */
/*
| 17/11/2026 (marketing, /quiniela): con el escudo, el puesto, los puntos y el
| balance de la clasificación más reciente del grupo (la de más partidos
| jugados entre los informes). Sólo los equipos de nuestro grupo lo llevan.
*/
type EscudoConTabla = { equipo: string; escudo: string; puesto?: number; puntos?: number; balance?: string };

let escudosGuardados: { lista: EscudoConTabla[]; en: number; alDia: string | null } | null =
  null;

/** Cuándo se bajó por última vez el documento de los escudos (30/10/2026: la pantalla de escudos lo dice). */
function escudosAlDia() {
  return escudosGuardados?.alDia ?? null;
}

async function leeEscudos() {
  const ahora = Date.now();

  if (escudosGuardados && ahora - escudosGuardados.en < VIDA) {
    return escudosGuardados.lista;
  }

  const leido = await readDoc(INFORME_KEY);
  const doc = leido.data as InformeDoc | null;

  const porNombre = new Map<string, string>();

  for (const informe of Object.values(doc?.porId ?? {})) {
    /* El del propio equipo y los de su clasificación: entre todos salen los
       veinte del grupo aunque falte el informe de alguno. */
    if (informe.nombre && informe.escudo) {
      porNombre.set(informe.nombre, informe.escudo);
    }

    for (const fila of informe.clasificacion?.total ?? []) {
      if (fila.equipo && fila.escudo && !porNombre.has(fila.equipo)) {
        porNombre.set(fila.equipo, fila.escudo);
      }
    }
  }

  /*
  | Y los de toda la categoría (los dos grupos), que deja
  | `scripts/escudos-categoria.mjs`: la Comparativa compara con los cuarenta
  | y los del grupo 1 salían sin escudo (13/10/2026). Los de nuestro grupo
  | mandan si ya estaban.
  */
  const categoria = (await readDoc("escudos:categoria").catch(() => ({ data: null }))).data as { equipos?: { equipo: string; escudo: string }[] } | null;

  for (const e of categoria?.equipos ?? []) {
    if (e.equipo && e.escudo && !porNombre.has(e.equipo)) porNombre.set(e.equipo, e.escudo);
  }

  const reciente = Object.values(doc?.porId ?? {})
    .map((informe) => informe.clasificacion?.total ?? [])
    .reduce<{ equipo: string; puesto: number; puntos: number; ganados: number; empatados: number; perdidos: number; jugados: number }[]>(
      (mejor, tabla) =>
        tabla.reduce((t, f) => t + (f.jugados ?? 0), 0) > mejor.reduce((t, f) => t + (f.jugados ?? 0), 0) ? tabla : mejor,
      [],
    );
  const tablaDe = new Map(reciente.map((f) => [f.equipo, f]));

  const lista: EscudoConTabla[] = [...porNombre].map(([equipo, escudo]) => {
    /* Con el nombre exacto o, si no, el mismo equipo escrito de otra forma («Real Murcia CF» = «Real Murcia»). */
    const f = tablaDe.get(equipo) ?? reciente.find((r) => mismoEquipo(r.equipo, equipo));

    return f
      ? { equipo, escudo, puesto: f.puesto, puntos: f.puntos, balance: `${f.ganados}V ${f.empatados}E ${f.perdidos}D` }
      : { equipo, escudo };
  });

  escudosGuardados = { lista, en: ahora, alDia: leido.updatedAt ?? null };

  return lista;
}

/**
 * Lo que la portada necesita del informe de rivales, en un paquete pequeño.
 *
 * La portada enseña el próximo partido —con el escudo del rival y, si se juega
 * fuera, su campo— y cómo va el Castilla en la liga. Las dos cosas están en
 * `rivals:informe`, que pesa demasiado para bajarlo al navegador en la pantalla
 * que más se abre. Aquí se abre una vez en el servidor y salen:
 *
 * - `equipos`: cada rival con su escudo y su estadio (unos pocos kilobytes).
 * - `clasificacion`: la fila del Castilla en la tabla del grupo. Cada informe
 *   lleva la tabla entera tal y como estaba cuando se bajó, así que se toma
 *   **la que más partidos nuestros cuenta**: es la más reciente.
 */
type Portada = { equipos: EquipoPortada[]; clasificacion: ClasificacionPortada | null };

let portadaGuardada: { datos: Portada; en: number } | null = null;

async function leePortada(): Promise<Portada> {
  const ahora = Date.now();

  if (portadaGuardada && ahora - portadaGuardada.en < VIDA) {
    return portadaGuardada.datos;
  }

  const doc = (await readDoc(INFORME_KEY)).data as InformeDoc | null;

  const equipos: EquipoPortada[] = [];

  let clasificacion: ClasificacionPortada | null = null;

  /* La tabla más reciente entera, para la fila de cada rival (11/11/2026). */
  let tablaNueva: FilaClasificacion[] = [];

  /* Por slug, para colocar a cada equipo en esa tabla al acabar. */
  const slugDe = new Map<EquipoPortada, string>();

  for (const informe of Object.values(doc?.porId ?? {})) {
    if (informe.nombre || informe.nombreLargo) {
      /* Sus cinco últimos de liga (sin amistosos), del más antiguo al más reciente. */
      const jugados = (informe.partidos ?? []).filter(
        (p) => p.jugado && (p.resultado === "G" || p.resultado === "E" || p.resultado === "P"),
      );

      /* La liga es la competición en la que más ha jugado (los nombres de BeSoccer no casan siempre con el del documento). */
      /* BeSoccer escribe la jornada en la competición («Primera Federación. Jornada 11»): sin quitarla, cada partido era su propia liga y sólo salía uno (12/11/2026). */
      const competicionDe = (c?: string | null) => (c ?? "").replace(/[.,\s-]*jornada\s*\d+.*$/i, "").trim();
      const cuantas = new Map<string, number>();

      for (const p of jugados) {
        if (!/amistos/i.test(p.competicion ?? "")) cuantas.set(competicionDe(p.competicion), (cuantas.get(competicionDe(p.competicion)) ?? 0) + 1);
      }

      const liga = [...cuantas.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

      const ultimos = jugados
        .filter((p) => liga !== undefined && competicionDe(p.competicion) === liga)
        .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
        .slice(-5)
        .map((p) => {
          const suyo = p.enCasa ? p.local : p.visitante;
          const otro = p.enCasa ? p.visitante : p.local;

          return {
            signo: (p.resultado === "G" ? "V" : p.resultado === "E" ? "E" : "D") as "V" | "E" | "D",
            marcador: suyo.goles != null && otro.goles != null ? `${suyo.goles}-${otro.goles}` : "",
            rival: otro.nombre ?? "",
            enCasa: Boolean(p.enCasa),
          };
        });

      const equipo: EquipoPortada = {
        nombre: informe.nombre ?? "",
        nombreLargo: informe.nombreLargo ?? "",
        escudo: informe.escudo ?? "",
        estadio: informe.estadio?.nombre ?? "",
        ciudad: informe.estadio?.ciudad ?? "",
        /* Para el desplazamiento (11/11/2026): lo que BeSoccer dice del campo. */
        ...(informe.estadio?.direccion ? { direccion: informe.estadio.direccion } : {}),
        ...(informe.estadio?.capacidad ? { capacidad: informe.estadio.capacidad } : {}),
        ...(informe.estadio?.tamano ? { tamano: informe.estadio.tamano } : {}),
        ...(informe.estadio?.foto ? { fotoEstadio: informe.estadio.foto } : {}),
        ...(ultimos.length ? { ultimos } : {}),
      };

      equipos.push(equipo);

      if (informe.slug) slugDe.set(equipo, informe.slug);
    }

    const filas = informe.clasificacion?.total ?? [];

    const nuestra = filas.find((fila) => /castilla/i.test(fila.equipo ?? ""));

    if (!nuestra) continue;

    const masNueva =
      !clasificacion ||
      nuestra.jugados > clasificacion.jugados ||
      (nuestra.jugados === clasificacion.jugados && nuestra.puntos > clasificacion.puntos);

    if (masNueva) {
      tablaNueva = filas;

      clasificacion = {
        puesto: nuestra.puesto,
        deCuantos: filas.length,
        puntos: nuestra.puntos,
        jugados: nuestra.jugados,
        ganados: nuestra.ganados,
        empatados: nuestra.empatados,
        perdidos: nuestra.perdidos,
        favor: nuestra.favor,
        contra: nuestra.contra,
      };
    }
  }

  /* Cada rival en la tabla más reciente, por su slug de BeSoccer. */
  for (const [equipo, slug] of slugDe) {
    const fila = tablaNueva.find((f) => f.slug === slug);

    if (fila) {
      equipo.liga = { puesto: fila.puesto, deCuantos: tablaNueva.length, puntos: fila.puntos, jugados: fila.jugados };
    }
  }

  const datos = { equipos, clasificacion };

  portadaGuardada = { datos, en: ahora };

  return datos;
}

/**
 * Cuatro números para la portada.
 *
 * La portada no puede pedir el dataset entero: es un mega y medio de JSON para
 * enseñar dos cifras. Esto devuelve sólo lo que cabe en la tarjeta —el xG por
 * partido, el puesto en la categoría y lo que se marca por encima de lo que
 * valen las ocasiones— calculado con las **mismas funciones** que la pantalla
 * de Data Análisis, para que no puedan discrepar.
 */
function resumenDePortada(datos: Dataset) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  /* 25/12/2026: sólo los del grupo (sin los rivales de amistosos y Copa de la descarga): ver `soloDelGrupo`. */
  const deLaLiga = soloDelGrupo(datos.partidos.filter((p) => temporadaDe(p.fecha) === actual));

  const equipos = [...new Set(deLaLiga.map((p) => p.equipo))];

  const nuestros = deLaLiga.filter((p) => p.equipo === NOSOTROS);

  const metXg = METRICA_POR_KEY.get("xg");
  const metDif = METRICA_POR_KEY.get("golesMenosXg");

  const xg = metXg ? valorEnGrupo(metXg, nuestros) : null;

  const todos = metXg
    ? equipos
        .map((e) => valorEnGrupo(metXg, deLaLiga.filter((p) => p.equipo === e)))
        .filter((v): v is number => v !== null)
        .sort((a, b) => b - a)
    : [];

  return {
    temporada: actual,
    partidos: nuestros.length,
    equipos: equipos.length,
    informes: datos.fuentes.wyscout.length,
    /* xG por partido y dónde queda eso en la categoría. */
    xg,
    puesto: xg === null ? null : todos.indexOf(xg) + 1 || null,
    deCuantos: todos.length,
    tope: todos[0] ?? null,
    /* La referencia de la liga: sin ella, 2,23 no dice si es mucho o poco. */
    mediana:
      todos.length === 0
        ? null
        : todos.length % 2 === 1
          ? todos[(todos.length - 1) / 2]
          : (todos[todos.length / 2 - 1] + todos[todos.length / 2]) / 2,
    golesMenosXg: metDif ? valorEnGrupo(metDif, nuestros) : null,
    liga: lineasDeLaLiga(deLaLiga, equipos),
  };
}

/*
| EL RIVAL DE LA SEMANA EN LA TARJETA DE LA PORTADA (30/10/2026, fútbol)
|
| De MD-4 a MD-1 la tarjeta oscura enseña al rival y no a nosotros: tres
| cifras de Wyscout por equipo —goles esperados a favor y en contra y la
| posesión— con su puesto entre los del grupo. Son veinte filas de números:
| la portada busca la suya por el nombre, como hace con el escudo.
*/
function lineasDeLaLiga(deLaLiga: Dataset["partidos"], equipos: string[]) {
  const metXg = METRICA_POR_KEY.get("xg");
  const metXgContra = METRICA_POR_KEY.get("xgContra");
  const metPosesion = METRICA_POR_KEY.get("posesion");

  const filas = equipos.map((equipo) => {
    const suyos = deLaLiga.filter((p) => p.equipo === equipo);

    return {
      equipo,
      partidos: suyos.length,
      xg: metXg ? valorEnGrupo(metXg, suyos) : null,
      xgContra: metXgContra ? valorEnGrupo(metXgContra, suyos) : null,
      posesion: metPosesion ? valorEnGrupo(metPosesion, suyos) : null,
    };
  });

  /* El puesto: 1 = el que más (o el que menos, si menos es mejor). */
  const puestoDe = (valor: number | null, todos: (number | null)[], masEsMejor: boolean) => {
    if (valor === null) return null;

    return todos.filter((v) => v !== null && (masEsMejor ? v > valor : v < valor)).length + 1;
  };

  return filas.map((fila) => ({
    ...fila,
    puestoXg: puestoDe(fila.xg, filas.map((f) => f.xg), true),
    puestoXgContra: puestoDe(fila.xgContra, filas.map((f) => f.xgContra), false),
    puestoPosesion: puestoDe(fila.posesion, filas.map((f) => f.posesion), true),
  }));
}

/**
 * La plantilla rival en Wyscout, para /rivals (21/10/2026).
 *
 * Una entrada por cada jugador suyo con minutos, contra los de su puesto en la
 * categoría (`perfilesDeEquipo`), y lo que hace distinto al equipo, que es lo
 * mismo que lleva el informe. Pesa unos kilobytes: la ficha se abre a veces
 * desde el móvil y no puede bajarse la categoría entera.
 */
function perfilesDe(datos: Dataset, equipo: string) {
  const destacados = destacadosDe(datos, equipo, []);

  return {
    ...perfilesDeEquipo(datos.jugadores, equipo, puestoEnPalabras),
    temporada: destacados.temporada,
    equipos: destacados.equipos,
    aspectos: destacados.equipo,
    /* La base de las cifras de /rivals: «7,1 por partido · 10 partidos de Wyscout» (11/11/2026). */
    partidos: destacados.partidos,
    /* Con qué sistema sale, partido a partido (17/11/2026): el once probable de /rivals se dibuja con el más usado. */
    sistemas: sistemasDeLaTemporada(datos, equipo),
    /* Sus laterales en el plano ataque-defensa de su grupo (04/12/2026, idea de X). */
    laterales: planoLaterales(datos.jugadores, equipo, partidosDeLaTemporada(datos.partidos)),
  };
}

/** El fichaje contra el que sustituye, para la ficha de /rivals (01/01/2027, idea de X). */
function relevoDe(datos: Dataset, equipo: string, parametros: URLSearchParams) {
  const ultima = datos.partidos.reduce((m, p) => (p.fecha > m ? p.fecha : m), "");

  return relevoDelFichaje(datos.jugadores, equipo, pistasDeUrl(parametros), temporadaDe(ultima));
}

/**
 * El sistema principal de cada partido suyo de esta temporada y su liga, según
 * Wyscout («4-3-3 (70.4%)»; si trae dos, el de más tiempo), contados de más a
 * menos: «4-3-3 en 7 de 12».
 */
function sistemasDeLaTemporada(datos: Dataset, equipo: string) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))].filter(Boolean).sort();
  const actual = temporadas[temporadas.length - 1] ?? "";
  const suyos = ligaDeSuCompeticion(
    datos.partidos.filter((p) => temporadaDe(p.fecha) === actual),
    equipo,
  ).filter((p) => mismoEquipo(p.equipo, equipo));

  const cuenta = new Map<string, number>();
  /* El de cada partido, del más reciente al más antiguo (29/12/2026): si ha cambiado de sistema, el once sugerido sigue al de ahora. */
  const porFecha: { fecha: string; sistema: string }[] = [];

  for (const p of suyos) {
    const trozos = [...(p.esquema || "").matchAll(/(\d(?:-\d)+)\s*\(([\d.,]+)\s*%?\)/g)].map((m) => ({
      sistema: m[1],
      tiempo: Number(m[2].replace(",", ".")) || 0,
    }));
    const principal = trozos.sort((a, b) => b.tiempo - a.tiempo)[0]?.sistema || /\d(?:-\d)+/.exec(p.esquema || "")?.[0] || "";

    if (principal) {
      cuenta.set(principal, (cuenta.get(principal) ?? 0) + 1);
      porFecha.push({ fecha: String(p.fecha ?? ""), sistema: principal });
    }
  }

  return {
    partidos: suyos.length,
    ultimos: porFecha.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5).map((u) => u.sistema),
    lista: [...cuenta.entries()].map(([sistema, veces]) => ({ sistema, veces })).sort((a, b) => b.veces - a.veces),
  };
}

/**
 * Su balón parado según Wyscout, para /scout-rival-abp (23/10/2026).
 *
 * Cuando el rival no tiene acciones registradas a mano, la pantalla enseña
 * esto en vez de un hueco: córners, córners con remate y cuota de remates a
 * balón parado frente a los veinte equipos, y sus goles a balón parado. Sin el
 * umbral de los destacados: aquí interesa el dato aunque esté en el montón.
 */
/** Sus centros laterales (Área del rival, 23/10/2026): no está en el catálogo común, sólo se pide desde aquí. */
const ASPECTO_CENTROS = {
  key: "centrosOf",
  label: "Sus centros laterales",
  momento: "con",
  metricas: ["centros", "centrosPrecisos"],
  explica: "Cuánto centra y cuántos de esos centros encuentran a alguien",
} as const;

/** Los centros que recibe (24/10/2026): lo que centran sus rivales contra él, con el mismo sentido que el balón parado en contra. */
const ASPECTO_CENTROS_DEF = {
  key: "centrosDef",
  label: "Los centros que recibe",
  momento: "sin",
  metricas: ["centros", "centrosPrecisos"],
  explica: "Cuánto le centran y cuántos de esos centros encuentran a alguien",
} as const;

/** Posesión y presión (24/10/2026): la cifra de contexto que va junto a «Lo esencial» del Scout Colectivo. */
const ASPECTO_ESTILO = {
  key: "estilo",
  label: "Cómo juega",
  momento: "con",
  metricas: ["posesion", "ppda"],
  explica: "Cuánto balón tiene y cuánto aprieta sin él",
} as const;

const NOMBRE_EN_CONTRA: Record<string, string> = {
  centros: "Centros que recibe",
  centrosPrecisos: "Acierto de los centros que recibe %",
};

/**
 * Quién saca los córners y las faltas del equipo, según la descarga de Wyscout.
 *
 * La descarga da «Córneres/90» y «Tiros libres/90» por jugador: multiplicados
 * por los minutos y divididos entre 90 salen los lanzamientos de la temporada.
 * Se quedan los dos que más sacan de cada tipo y se quitan los que no sacan.
 */
function lanzadoresDe(datos: Dataset, equipo: string) {
  const suyos = datos.jugadores.filter(
    (j) => j.temporada === "actual" && j.minutos > 0 && mismoEquipo(j.equipo, equipo),
  );

  const saca = (columna: string, tipo: "corner" | "falta") =>
    suyos
      .map((j) => ({
        nombre: j.jugador,
        tipo,
        total: Math.round(((j.datos[columna] ?? 0) * j.minutos) / 90),
        partidos: j.partidos,
        pie: j.pie,
      }))
      .filter((uno) => uno.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 2);

  return [...saca("Córneres/90", "corner"), ...saca("Tiros libres/90", "falta")];
}

/**
 * La población con la que se compara a un equipo (16/11/2026): los partidos de
 * esta temporada de SU competición, la misma que usa «Datos del rival» del
 * Scout colectivo (`perfilDe`). Antes Plantillas y Área contaban también la
 * copa, y el mismo dato salía con otra mediana y otro puesto.
 */
function ligaDeSuCompeticion(partidos: Dataset["partidos"], equipo: string) {
  const suyos = partidos.filter((p) => mismoEquipo(p.equipo, equipo));
  const competicion = competicionPrincipal(suyos);

  if (!competicion) return partidos;

  const deLaComp = partidos.filter((p) => p.competicion === competicion);

  /* Con menos de 4 equipos no hay liga: se queda como estaba. */
  return new Set(deLaComp.map((p) => p.equipo)).size >= 4 ? deLaComp : partidos;
}

function abpRivalDe(datos: Dataset, equipo: string, ambito: "abp" | "area" | "estilo" = "abp") {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  const liga = ligaDeSuCompeticion(
    datos.partidos.filter((p) => temporadaDe(p.fecha) === actual),
    equipo,
  );

  const equipos = [...new Set(liga.map((p) => p.equipo))];

  const suyosDe = liga.filter((p) => mismoEquipo(p.equipo, equipo));
  const contraDe = liga.filter((p) => mismoEquipo(p.rival, equipo));

  const aspectos = destacadosDeEquipo(
    equipo,
    liga,
    equipos,
    ambito === "estilo"
      ? [{ ...ASPECTO_ESTILO, metricas: [...ASPECTO_ESTILO.metricas] }]
      : ambito === "area"
      ? [
          { ...ASPECTO_CENTROS, metricas: [...ASPECTO_CENTROS.metricas] },
          { ...ASPECTO_CENTROS_DEF, metricas: [...ASPECTO_CENTROS_DEF.metricas] },
        ]
      : ["abpOf", "abpDef"].flatMap((k) => {
          const uno = ASPECTO_POR_KEY.get(k);

          /*
          | Cuánto balón parado hay (16/11/2026, jueces de ABP del Rival):
          | además de los córners, las faltas lanzadas y los penaltis, a favor
          | y en contra, contra la mediana de los 20. Sólo para esta pantalla:
          | el catálogo común no cambia.
          */
          return uno ? [{ ...uno, metricas: [...uno.metricas.slice(0, 1), "faltasTiro", "penaltis", ...uno.metricas.slice(1)] }] : [];
        }),
  ).map((d) => ({
    clave: d.aspecto.key,
    aspecto: d.aspecto.label,
    filas: d.filas.map((f) => {
      /*
      | Las faltas lanzadas llegan «de más a menos» (estilo): aquí tienen
      | sentido, así que el puesto y la lectura se rehacen con él. En contra,
      | el 1.º pasa a ser el que menos concede (si no, «el mejor de los 20»
      | era el que más faltas encaja).
      */
      const faltas = f.metrica.key === "faltasTiro";
      const enContraFaltas = faltas && d.aspecto.key === "abpDef";
      const puesto = enContraFaltas && f.puesto != null && f.de != null ? f.de + 1 - f.puesto : (f.puesto ?? null);
      const lectura =
        faltas && puesto != null && f.de != null
          ? lecturaDePuesto(puesto, f.de, !enContraFaltas, enLaMediana(f.valor, f.mediana))
          : (f.lectura ?? null);

      return {
      nombre: d.aspecto.key === "centrosDef" ? (NOMBRE_EN_CONTRA[f.metrica.key] ?? f.metrica.nombre) : f.metrica.nombre,
      valor: f.valor,
      mediana: f.mediana,
      unidad: f.metrica.unidad,
      /* Sin percentil no se gira (17/11/2026): «100 - null» daba un 100, el mejor de la liga. */
      percentil: enContraFaltas && f.percentil != null ? 100 - f.percentil : f.percentil,
      /* Los extremos de la liga, para la barra (11/11/2026, análisis). */
      minimo: f.minimo ?? null,
      maximo: f.maximo ?? null,
      /* El puesto de la cuenta común (`lib/rivals/puesto-liga.ts`): el mismo en todas las pantallas. */
      puesto,
      de: f.de ?? null,
      lectura,
      /* En lo que RECIBE el sentido se gira: más córners concedidos no es mejor. */
      /*
      | Las faltas lanzadas son «estilo» en el catálogo; aquí, como los córners,
      | más a favor es mejor y más en contra es peor (16/11/2026). El
      | percentil ya va «de más a menos», así que en contra se gira.
      */
      mejorAlto: faltas
        ? !enContraFaltas
        : (d.aspecto.key === "abpDef" || d.aspecto.key === "centrosDef") && f.metrica.mejorAlto != null
          ? !f.metrica.mejorAlto
          : f.metrica.mejorAlto,
      /* «x de y»: la base del porcentaje y los partidos que lo respaldan. */
      base: cocienteEnGrupo(f.metrica, d.aspecto.key === "abpDef" || d.aspecto.key === "centrosDef" ? contraDe : suyosDe),
      partidos: (d.aspecto.key === "abpDef" || d.aspecto.key === "centrosDef" ? contraDe : suyosDe).length,
      };
    }),
  }));

  /*
  | Los 20 equipos en cantidad de centros y acierto (16/11/2026, jueces de
  | análisis y marketing): el mapa de dos ejes de Área del rival. Sólo sus
  | centros (los que hace), con la misma población que las tarjetas.
  */
  const nubeCentros = (() => {
    if (ambito !== "area") return null;
    const propios = destacadosDeEquipo(equipo, liga, equipos, [{ ...ASPECTO_CENTROS, metricas: [...ASPECTO_CENTROS.metricas] }])[0];
    const nube = propios ? nubeDeAspecto(propios, liga, equipos) : null;
    return nube && nube.y ? { puntos: nube.puntos, medianaX: nube.medianaX, medianaY: nube.medianaY } : null;
  })();

  const goles = ambito !== "abp" ? null : golesAbpDeEquipo(equipo, liga);

  return {
    temporada: actual,
    equipos: equipos.length,
    aspectos,
    lanzadores: ambito !== "abp" ? [] : lanzadoresDe(datos, equipo),
    /* Hasta qué partido llega (16/11/2026): la fecha de su último partido en la descarga. */
    hasta: suyosDe.map((p) => p.fecha).filter(Boolean).sort().at(-1) ?? null,
    ...(nubeCentros ? { nubeCentros } : {}),
    golesAbp: goles && (goles.aFavor.partidos > 0 || goles.enContra.partidos > 0) ? goles : null,
  };
}

/**
 * Lo que destaca de un equipo, ya calculado.
 *
 * Lo pide el informe del rival, que se monta en el navegador: bajarse los dos
 * megas del dataset entero para sacar cuatro frases y cinco jugadores sería
 * absurdo, y encima se hace desde el móvil de la banda. Se calcula aquí con la
 * **misma librería** que usa la pantalla de Data Análisis, así que la
 * diapositiva y la pantalla no pueden discrepar.
 */
function destacadosDe(datos: Dataset, equipo: string, aspectos: string[]) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  const liga = ligaDeSuCompeticion(
    datos.partidos.filter((p) => temporadaDe(p.fecha) === actual),
    equipo,
  );

  const equipos = [...new Set(liga.map((p) => p.equipo))];

  const elegidos = aspectos.length
    ? aspectos.flatMap((k) => {
        const uno = ASPECTO_POR_KEY.get(k);

        return uno ? [uno] : [];
      })
    : ASPECTOS;

  const deEquipo = destacadosDeEquipo(equipo, liga, equipos, elegidos);

  const deJugadores = destacadosDeJugadores(
    datos.jugadores,
    equipo,
    datos.jugadores,
  );

  return {
    temporada: actual,
    equipos: equipos.length,
    /* Sus partidos de esta temporada en Wyscout: la base de cada cifra «por partido». */
    partidos: liga.filter((p) => mismoEquipo(p.equipo, equipo)).length,
    /* Sólo lo que cabe en una diapositiva, ya ordenado y sin el ruido. */
    equipo: deEquipo
      .filter((d) => Math.abs(d.desviacion) >= UMBRAL_EQUIPO)
      /*
      | Cada aspecto, sólo con las cifras que lo sostienen (16/11/2026, jueces
      | de fútbol): un «fuerte» lleva las que están entre los 6 primeros de 20 y
      | un «flojo» las de los 6 últimos. Lo de en medio —el 10.º, lo que vale la
      | mediana— no se presenta ni como fortaleza ni como carencia, y un aspecto
      | sin ninguna cifra en el extremo no sale.
      */
      .map((d) => ({
        d,
        sostienen: d.filas.filter((f) => f.lectura === (d.desviacion >= 0 ? "fuerte" : "flojo")),
      }))
      .filter(({ sostienen }) => sostienen.length > 0)
      .slice(0, MAXIMO_DESTACADOS)
      .map(({ d, sostienen }) => {
        /*
        | Y la categoría entera en las dos métricas del aspecto.
        |
        | Va en la respuesta y no se calcula en el navegador por lo mismo que
        | todo lo demás: son veinte equipos por dos métricas sobre cuarenta
        | informes, y el informe se monta a veces desde el móvil.
        */
        const nube = nubeDeAspecto(d, liga, equipos);

        return {
          aspecto: d.aspecto.label,
          explica: d.aspecto.explica,
          percentil: Math.round(d.percentil),
          desviacion: Math.round(d.desviacion),
          filas: sostienen.map((f) => {
            /* La base de cada cifra (16/11/2026, jueces de fútbol): «25 de 56 córners», en cuántos partidos. */
            const filasBase = d.aspecto.key === "abpDef" ? liga.filter((p) => mismoEquipo(p.rival, equipo)) : liga.filter((p) => mismoEquipo(p.equipo, equipo));
            const base = cocienteEnGrupo(f.metrica, filasBase);
            return {
              nombre: f.metrica.nombre,
              valor: f.valor,
              mediana: f.mediana,
              unidad: f.metrica.unidad,
              percentil: f.percentil,
              puesto: f.puesto,
              de: f.de,
              ...(base ? { base } : {}),
              partidos: filasBase.length,
            };
          }),
          nube: nube
            ? {
                x: {
                  nombre: nube.x.nombre,
                  unidad: nube.x.unidad,
                  mejorAlto: nube.x.mejorAlto,
                },
                y: nube.y
                  ? {
                      nombre: nube.y.nombre,
                      unidad: nube.y.unidad,
                      mejorAlto: nube.y.mejorAlto,
                    }
                  : null,
                medianaX: nube.medianaX,
                medianaY: nube.medianaY,
                puntos: nube.puntos,
              }
            : null,
        };
      }),
    jugadores: deJugadores.slice(0, 6).map((j) => ({
      jugador: j.jugador.jugador,
      posicion: j.jugador.posicion,
      puesto: j.puesto,
      minutos: j.jugador.minutos,
      partidos: j.jugador.partidos,
      cuotaMinutos: Math.round(j.cuotaMinutos * 100),
      fuertes: j.fuertes.map((f) => ({
        nombre: f.metrica.nombre,
        valor: f.valor,
        unidad: f.metrica.unidad,
        percentil: f.percentil,
      })),
      /* Y por dónde se le puede atacar, que es la otra mitad del scouting. */
      flojos: j.flojos.map((f) => ({
        nombre: f.metrica.nombre,
        valor: f.valor,
        unidad: f.metrica.unidad,
        percentil: f.percentil,
      })),
    })),
  };
}

/**
 * Las alertas de la portada.
 *
 * Se calculan aquí por lo mismo que el resumen: la portada no puede bajarse el
 * dataset entero para decir tres frases, y encima es la pantalla que más se
 * abre. Al servidor le sale de lo que ya tiene en memoria.
 */
/**
 * El reparto de goles propuesto para un equipo.
 *
 * Lo pide el pop-up de antes del informe y el propio informe, y los dos se
 * montan en el navegador: el dataset entero son dos megas para sacar diez
 * casillas. Se calcula aquí con la temporada en curso, que es la que describe
 * a un rival al que se le juega esta semana.
 */
function tipologiaDe(datos: Dataset, equipo: string, goles: string) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  const liga = datos.partidos.filter((p) => temporadaDe(p.fecha) === actual);

  /*
  | «goles=7,4» son los goles de jugada que cuenta BeSoccer a favor y en
  | contra: lo que la diapositiva enseña arriba. Se reparten ésos para que la
  | tabla sume lo que dice la cabecera; sin el parámetro se reparten los de los
  | informes de Wyscout, que son menos partidos.
  */
  const [aFavor, enContra] = goles.split(",").map((n) => Number(n));

  const objetivo =
    Number.isFinite(aFavor) && Number.isFinite(enContra)
      ? { aFavor: Math.max(0, aFavor), enContra: Math.max(0, enContra) }
      : undefined;

  return { temporada: actual, ...proponeTipologia(equipo, liga, objetivo) };
}

/**
 * Los fichajes rivales sin escribir, guardados como los escudos.
 *
 * Viaja con las alertas de Data y no por su propia petición **a propósito**:
 * ésta es la pantalla que más se abre de la app y una llamada más se nota.
 * El documento es de cuatro líneas, así que no encarece la respuesta.
 */
let cotejoGuardado: { doc: CotejoRival | null; en: number } | null = null;

async function leeCotejo(): Promise<CotejoRival | null> {
  const ahora = Date.now();

  if (cotejoGuardado && ahora - cotejoGuardado.en < VIDA) return cotejoGuardado.doc;

  try {
    const doc = (await readDoc("rivals:cotejo")).data as CotejoRival | null;

    cotejoGuardado = { doc, en: ahora };

    return doc;
  } catch (error) {
    console.error("[data-analisis] cotejo", error);

    /* Sin cotejo la portada pinta el resto de alertas: no es un error. */
    return null;
  }
}

function alertasDe(datos: Dataset) {
  return seleccionaAlertas(alertasDeData(datos.partidos, datos.jugadores));
}

/**
 * Las de Data más las de fichajes, que no se ordenan aquí.
 *
 * `seleccionaAlertas` recorta las de Data de ~35 a 12 con su cupo por familia;
 * las de fichajes no entran en ese reparto —son dos como mucho y hablan de otra
 * cosa— y la portada las ordena todas por fuerza al juntarlas.
 */
async function alertasConFichajes(datos: Dataset) {
  const fichajes = alertasDeFichajes(await leeCotejo(), Date.now());

  return [...alertasDe(datos), ...fichajes];
}

/* ------------------------------------------------------------------ */
/*  EL BALÓN PARADO, PARA EL INFORME DEL MICROCICLO                    */
/* ------------------------------------------------------------------ */

/*
|--------------------------------------------------------------------------
| AQUÍ NO SE ESTIMAN GOLES. NUNCA.
|--------------------------------------------------------------------------
|
| La primera versión de esto (16/09/2026) comparaba «goles de balón parado»
| por equipo. **Nadie publica ese dato**: Wyscout da remates por vía y
| «Penaltis · marcados», y de goles sólo el total. Lo que se pintaba era un
| reparto de los goles totales proporcional a los remates de cada vía, y con
| tres jornadas eso inventa: al Zaragoza le asignaba 0,81 goles de córner y al
| Villarreal B 0,00 clavado; a nosotros, 0,00 a favor habiendo metido dos. Un
| eje que dice «goles» con un número que nadie ha registrado no es un gráfico,
| es una estimación disfrazada de dato.
|
| Así que el informe compara **lo que las fuentes miden de verdad**: córners,
| faltas lanzadas, jugadas de balón parado, cuántas acaban en remate, qué parte
| de todos los remates nace de estrategia, saques laterales y penaltis. La
| estimación de goles sigue viva en `/data-analisis?area=golesAbp`, que es una
| pantalla de temporada entera y lo rotula con «≈» ([[goles-abp-liga]]).
|
| Los goles de balón parado **del Castilla** sí son dato, pero de otra fuente:
| nuestras cuatro hojas de ABP, donde el analista marca el resultado de cada
| acción. Eso entra en el informe por su lado (`lib/data-analisis/abp-propio.ts`),
| y por eso aquí no hace falta inventarlos.
*/

/** Las métricas de ABP que Wyscout mide de verdad, en el orden del informe. */
const ABP_MEDIDAS = [
  { key: "corners", rotulo: "Córners", sentido: "alto" },
  { key: "cornersRemate", rotulo: "Córners con remate %", sentido: "alto" },
  { key: "faltasTiro", rotulo: "Faltas lanzadas", sentido: "neutro" },
  { key: "faltasRemate", rotulo: "Faltas con remate %", sentido: "alto" },
  { key: "abp", rotulo: "Jugadas de ABP", sentido: "neutro" },
  { key: "abpRemate", rotulo: "ABP con remate %", sentido: "alto" },
  { key: "cuotaRematesAbp", rotulo: "Remates que nacen de ABP %", sentido: "neutro" },
  { key: "penaltis", rotulo: "Penaltis a favor", sentido: "alto" },
] as const;

/**
 * Con quién nos comparamos en balón parado: la liga de este año y nosotros
 * mismos en las temporadas anteriores, **a estas alturas**.
 *
 * Lo pide el informe de ABP del microciclo, que se arma en el navegador: el
 * dataset entero son más de dos megas y esto son cuatro kilobytes. Se calcula
 * con las mismas métricas que la pantalla de Data Análisis para que no puedan
 * discrepar.
 *
 * **«A estas alturas» no es un adorno**: comparar los 3 partidos de este año
 * con los 38 del pasado no compara nada. Cada temporada se recorta a los mismos
 * partidos que lleva la actual, en orden de calendario, y lo «en contra» se
 * saca de las filas de los rivales **de esos mismos partidos**.
 */
/* ------------------------------------------------------------------ */
/*  EL DUELO: NOSOTROS Y EL RIVAL DE LA SEMANA                         */
/* ------------------------------------------------------------------ */

/**
 * Las métricas que cuentan un partido de un vistazo (03/10/2026, informe del
 * partido). Cada una dice quién la lleva mejor en la liga con su puesto.
 */
/*
| Las métricas del duelo, por bloque de juego. El orden es el de lectura: lo
| que decide el resultado, cómo se ataca, qué pasa al perder o robar, cómo se
| defiende y el balón parado. Las dos primeras de cada bloque son las que
| entran en el resumen de dos diapositivas; el resto, en el informe extenso.
*/
const METRICAS_DUELO: [string, string][] = [
  ["goles", "Resultado"],
  ["xg", "Resultado"],
  ["golesContra", "Resultado"],
  ["xgContra", "Resultado"],
  ["posesion", "Con balón"],
  ["entradasArea", "Con balón"],
  ["pasesProgresivos", "Con balón"],
  ["pasesUltimoTercio", "Con balón"],
  ["ataquesPosRemate", "Con balón"],
  ["xgPorTiro", "Con balón"],
  ["tiros", "Con balón"],
  ["centros", "Con balón"],
  ["recuperacionesAltas", "Transiciones"],
  ["contrasRemate", "Transiciones"],
  ["contras", "Transiciones"],
  ["perdidasBajas", "Transiciones"],
  ["ppda", "Sin balón"],
  ["tirosContra", "Sin balón"],
  ["xgContraPorTiro", "Sin balón"],
  ["duelosDefensivos", "Sin balón"],
  ["duelosAereos", "Sin balón"],
  ["duelosGanados", "Sin balón"],
  ["corners", "Balón parado"],
  ["abpRemate", "Balón parado"],
  ["cornersRemate", "Balón parado"],
  ["faltasTiro", "Balón parado"],
];

/* Los que no comparten palabras entre BeSoccer y Wyscout. */
const ALIAS_EQUIPO: [RegExp, RegExp][] = [[/atl(etico)?\.? ?madrile|atl(etico)?\.? ?madrid b/i, /atl[eé]tico madrid b/i]];

function duelo(datos: Dataset, rivalPedido: string, fecha: string | null, corte: string | null) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))].filter(Boolean).sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  /* Sólo competición: un amistoso de julio no dice cómo juega nadie en octubre. */
  const deLaLiga = datos.partidos.filter(
    (p) => temporadaDe(p.fecha) === actual && !/amistos|friendl/i.test(p.competicion ?? ""),
  );

  const equipos = [...new Set(deLaLiga.map((p) => p.equipo))];

  const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

  const rival =
    equipos.find((e) => e !== NOSOTROS && mismoEquipo(e, rivalPedido)) ??
    equipos.find((e) => ALIAS_EQUIPO.some(([de, a]) => de.test(sinTildes(rivalPedido)) && a.test(e))) ??
    null;

  /*
  | Las medias, hasta el día ANTES del partido (`corte`). Sin el corte, el
  | post de un martes —cuando Wyscout ya tiene el partido— mezclaba el propio
  | partido en «cómo llegábamos», y el pronóstico se hacía con el resultado
  | dentro. El partido en sí se sigue buscando en la temporada entera.
  */
  const previos = corte ? deLaLiga.filter((p) => p.fecha.slice(0, 10) < corte) : deLaLiga;

  const filasDe = (equipo: string) => previos.filter((p) => p.equipo === equipo);

  const metricas = METRICAS_DUELO.flatMap(([key, bloque]) => {
    const m = METRICA_POR_KEY.get(key);

    return m ? [{ ...m, bloque }] : [];
  });

  const filas = metricas.map((m) => {
    const porEquipo = equipos
      .map((e) => ({ e, v: valorEnGrupo(m, filasDe(e)) }))
      .filter((x): x is { e: string; v: number } => x.v !== null && Number.isFinite(x.v));

    const todos = porEquipo.map((x) => x.v);

    /* El puesto, con el mejor primero; si la métrica no tiene «mejor», de más a menos. */
    const ordenados = [...porEquipo].sort((a, b) => (m.mejorAlto === false ? a.v - b.v : b.v - a.v));

    const de = (equipo: string | null) => {
      if (!equipo) return null;

      const valor = porEquipo.find((x) => x.e === equipo)?.v ?? null;

      if (valor === null) return null;

      return {
        valor,
        puesto: ordenados.findIndex((x) => x.e === equipo) + 1,
        percentil: percentil(valor, todos, m.mejorAlto),
      };
    };

    const ordenMediana = [...todos].sort((a, b) => a - b);

    return {
      key: m.key,
      nombre: m.nombre,
      unidad: m.unidad,
      mejorAlto: m.mejorAlto,
      fase: m.fase,
      bloque: m.bloque,
      comoLeer: m.comoLeer ?? "",
      mediana: ordenMediana.length ? ordenMediana[Math.floor(ordenMediana.length / 2)] : null,
      /* La media de la liga: es la base del pronóstico (goles y xG por equipo y partido). */
      media: todos.length ? todos.reduce((a, b) => a + b, 0) / todos.length : null,
      nosotros: de(NOSOTROS),
      rival: de(rival),
    };
  });

  /** Los últimos cinco, del más reciente al más antiguo. */
  const forma = (equipo: string | null) =>
    equipo
      ? filasDe(equipo)
          .sort((a, b) => b.fecha.localeCompare(a.fecha))
          .slice(0, 5)
          .map((p) => ({
            fecha: p.fecha,
            rival: p.rival,
            gf: p.golesFavor,
            gc: p.golesContra,
            xg: Number((p.datos?.["xG"] as number | undefined) ?? NaN),
          }))
      : [];

  /** El esquema que más repite. */
  const esquemaDe = (equipo: string | null) => {
    if (!equipo) return "";

    const cuenta = new Map<string, number>();

    for (const p of filasDe(equipo)) {
      const e = (p.esquema || "").replace(/\s*\(.*$/, "").trim();

      if (e) cuenta.set(e, (cuenta.get(e) ?? 0) + 1);
    }

    return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  };

  /*
  | El post: el partido de esa fecha, lo nuestro y lo suyo, contra nuestra
  | media de la temporada. Con un día de margen: Wyscout fecha en UTC.
  */
  let partido = null as null | {
    fecha: string;
    marcador: string;
    metricas: { key: string; nombre: string; unidad: string; mejorAlto: boolean | null; nuestro: number | null; suyo: number | null; media: number | null; desviacion: number | null; recuento: { de: number; total: number } | null }[];
  };

  if (fecha && rival) {
    const cerca = (f: string) => Math.abs(Date.parse(f) - Date.parse(fecha)) <= 86_400_000;

    const nuestra = deLaLiga.find((p) => p.equipo === NOSOTROS && p.rival === rival && cerca(p.fecha));

    /* La media de comparación, sin el propio partido y sin lo jugado después. */
    const antesDelPartido = (q: (typeof deLaLiga)[number]) => q !== nuestra && q.fecha.slice(0, 10) <= (corte ?? "9999");

    const suya = deLaLiga.find((p) => p.equipo === rival && p.rival === NOSOTROS && cerca(p.fecha));

    if (nuestra) {
      const anteriores = deLaLiga.filter((q) => q.equipo === NOSOTROS && antesDelPartido(q));

      /*
      | La desviación típica de nuestros partidos de antes (21/10/2026): el
      | informe la usa para decir «dentro de lo habitual» en vez de marcar ✗
      | por un 16,4 % frente a 17,7 %. Con menos de cuatro partidos, no se da.
      */
      const desviacion = (m: (typeof metricas)[number]) => {
        const valores = anteriores.map((q) => valorEnGrupo(m, [q])).filter((v): v is number => v !== null && Number.isFinite(v));

        if (valores.length < 4) return null;

        const media = valores.reduce((a, b) => a + b, 0) / valores.length;

        return Math.sqrt(valores.reduce((a, v) => a + (v - media) ** 2, 0) / (valores.length - 1));
      };

      partido = {
        fecha: nuestra.fecha,
        marcador: `${nuestra.golesFavor}-${nuestra.golesContra}`,
        metricas: metricas.map((m) => ({
          key: m.key,
          nombre: m.nombre,
          unidad: m.unidad,
          mejorAlto: m.mejorAlto,
          nuestro: valorEnGrupo(m, [nuestra]),
          suyo: suya ? valorEnGrupo(m, [suya]) : null,
          media: valorEnGrupo(m, anteriores),
          desviacion: desviacion(m),
          recuento: recuentoEnPartido(m, nuestra),
        })),
      };
    }
  }

  return {
    temporada: actual,
    equipos: equipos.length,
    rival,
    jugados: { nosotros: filasDe(NOSOTROS).length, rival: rival ? filasDe(rival).length : 0 },
    corte: corte ?? null,
    esquema: { nosotros: esquemaDe(NOSOTROS), rival: esquemaDe(rival) },
    metricas: filas,
    forma: { nosotros: forma(NOSOTROS), rival: forma(rival) },
    partido,
  };
}

function abpParaInforme(datos: Dataset) {
  const temporadas = [...new Set(datos.partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  const deLaLiga = datos.partidos.filter((p) => temporadaDe(p.fecha) === actual);

  /** Los partidos del Castilla de una temporada, en orden y recortados. */
  const nuestrosDe = (temporada: string, cuantos: number | null) => {
    const suyos = datos.partidos
      .filter((p) => temporadaDe(p.fecha) === temporada && p.equipo === NOSOTROS)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    return cuantos === null ? suyos : suyos.slice(0, cuantos);
  };

  /** Las filas del rival de esos mismos partidos: es el «en contra». */
  const rivalesDe = (nuestros: typeof datos.partidos) => {
    const cuales = new Set(nuestros.map((p) => `${p.fecha}|${p.partido}`));

    return datos.partidos.filter(
      (p) => p.rival === NOSOTROS && cuales.has(`${p.fecha}|${p.partido}`),
    );
  };

  const jugados = nuestrosDe(actual, null).length;

  /**
   * Una fila: las ocho métricas medidas, a favor y en contra.
   *
   * «En contra» sale de las filas del rival de esos mismos partidos, que es lo
   * que permite contestar «¿cuántos córners concedemos?» sin pedir nada más:
   * cada partido está dos veces en el informe, una por equipo.
   */
  const filaDe = (
    equipo: string,
    aFavorFilas: typeof datos.partidos,
    enContraFilas: typeof datos.partidos,
  ) => {
    const valores: Record<string, { favor: number | null; contra: number | null }> =
      {};

    for (const medida of ABP_MEDIDAS) {
      const metrica = METRICA_POR_KEY.get(medida.key);

      valores[medida.key] = {
        favor:
          metrica && aFavorFilas.length
            ? valorEnGrupo(metrica, aFavorFilas)
            : null,
        contra:
          metrica && enContraFilas.length
            ? valorEnGrupo(metrica, enContraFilas)
            : null,
      };
    }

    return { equipo, partidos: aFavorFilas.length, valores };
  };

  /* ---- La liga de este año ---- */

  /* `equiposConMuestra` devuelve también cuántos se quedan fuera y con qué
     suelo: aquí sólo hace falta la lista. */
  const liga = equiposConMuestra(deLaLiga)
    .equipos.map((equipo) =>
      filaDe(
        equipo,
        deLaLiga.filter((p) => p.equipo === equipo),
        deLaLiga.filter((p) => p.rival === equipo),
      ),
    )
    /* Por volumen de córners: es la métrica que todo el mundo mira primero y
       la que ordena la tabla en pantalla. Los puestos de cada métrica los
       calcula quien pinta, que para eso le va la liga entera. */
    .sort(
      (a, b) => (b.valores.corners?.favor ?? 0) - (a.valores.corners?.favor ?? 0),
    );

  /* ---- Nosotros, temporada a temporada, a estas alturas ---- */

  const historico = temporadas
    .map((temporada) => {
      const nuestros = nuestrosDe(temporada, jugados || null);

      if (nuestros.length === 0) return null;

      return {
        ...filaDe(temporada, nuestros, rivalesDe(nuestros)),
        temporada,
        esActual: temporada === actual,
      };
    })
    .filter((una): una is NonNullable<typeof una> => una !== null);

  const nosotros = liga.find((fila) => fila.equipo === NOSOTROS) ?? null;

  return {
    temporada: actual,
    jugados,
    equipos: liga.length,
    /* El catálogo viaja con los datos: quien pinta necesita el rótulo y el
       sentido de cada métrica, y no puede tener su propia copia o el día que
       se añada una, el informe la enseñaría sin nombre. */
    medidas: ABP_MEDIDAS,
    liga,
    nosotros,
    historico,
    /*
    | Los goles de balón parado de cada equipo, estimados.
    |
    | No es una métrica de Wyscout: es el reparto de los goles por su origen
    | con los factores calibrados contra Opta (`lib/data-analisis/goles-abp.ts`,
    | córner ×0,49 y falta ×1,35). Va aquí porque calcularlo en el navegador
    | obligaría a bajarse el dataset entero —dos megas— y esto son unas líneas
    | más en un paquete de cuatro kilobytes. Lo usa el boceto del microciclo
    | para decir de qué vive el rival al que se juega.
    */
    golesAbp: liga.map((fila) => golesAbpDeEquipo(fila.equipo, deLaLiga)),
    /*
    | Nuestros de campo con minutos y altura: la propuesta de marcas del informe
    | de ABP (ronda 10). Todos, no sólo los seis más altos (31/10/2026): el
    | informe se queda con los del once y con los de las marcas de la pizarra,
    | y con seis se quedaba sin la altura de casi todos ellos.
    */
    aereosNuestros: datos.jugadores
      .filter((j) => esNuestro(j) && j.temporada === "actual" && j.minutos >= 90 && j.altura > 0 && !/^GK/.test(j.posicion))
      .sort((a, b) => b.altura - a.altura || b.minutos - a.minutos)
      .map((j) => ({ nombre: j.jugador, altura: j.altura, minutos: j.minutos, posicion: j.posicion.split(",")[0].trim() })),
  };
}

/*
| En la caché de Vercel (14/10/2026): la respuesta no depende de quién la pide
| y sólo cambia cuando se suben ficheros, que es un despliegue nuevo (y un
| despliegue vacía la caché). Diez minutos frescos, como la memoria de arriba,
| y hasta un día sirviendo la anterior mientras se rehace por detrás: DATA
| tardaba ~10 s en abrir porque cada visita rehacía 640 kB de JSON.
| Los errores no se guardan.
*/
const CACHE_VERCEL = "public, s-maxage=600, stale-while-revalidate=86400";

export async function GET(peticion: Request) {
  const respuesta = await contesta(peticion);

  /* «Volver a intentarlo» pide `?refrescar=1`: ése va siempre al servidor. */
  const refresca = new URL(peticion.url).searchParams.has("refrescar");

  if (respuesta.status === 200 && !refresca) respuesta.headers.set("Cache-Control", CACHE_VERCEL);

  return respuesta;
}

async function contesta(peticion: Request) {
  const parametros = new URL(peticion.url).searchParams;

  /*
  | Los escudos son otra pregunta y salen de otro sitio —Supabase, no la
  | carpeta—, así que se contestan antes de tocar nada de los informes.
  */
  if (parametros.has("escudos")) {
    try {
      const escudos = await leeEscudos();

      return NextResponse.json({ ok: true, escudos, alDia: escudosAlDia() });
    } catch (error) {
      console.error("[data-analisis] escudos", error);

      /* Sin escudos los gráficos pintan discos: no es motivo para un error. */
      return NextResponse.json({ ok: true, escudos: [] });
    }
  }

  /* Lo mismo para la portada: escudos, campos y nuestra fila de la tabla. */
  if (parametros.has("portada")) {
    try {
      return NextResponse.json({ ok: true, ...(await leePortada()) });
    } catch (error) {
      console.error("[data-analisis] portada", error);

      /* La portada pinta el partido sin escudo y sin tabla: sigue valiendo. */
      return NextResponse.json({ ok: true, equipos: [], clasificacion: null });
    }
  }

  const fresco = parametros.has("refrescar");

  const soloResumen = parametros.has("resumen");

  const soloAlertas = parametros.has("alertas");

  const equipoTipologia = parametros.get("tipologia");

  const equipoDestacado = parametros.get("destacados");

  /* La plantilla rival (21/10/2026): cada suyo contra su puesto, y el equipo. */
  const equipoPerfiles = parametros.get("perfiles");

  /* El que llega contra el que sustituye (01/01/2027): un fichaje, con las pistas de su fila de la hoja. */
  const equipoRelevo = parametros.get("relevo");

  /* Por dónde ataca (13/11/2026): sus acciones por banda, para el Scout Colectivo. */
  const equipoBandas = parametros.get("bandas");

  /* Su balón parado en Wyscout (23/10/2026), para el ABP del rival. */
  const equipoAbp = parametros.get("abpRival");
  const ambitoAbp = parametros.get("ambito") === "area" ? "area" : parametros.get("ambito") === "estilo" ? "estilo" : "abp";

  const aspectosPedidos = (parametros.get("aspectos") ?? "")
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);

  const ahora = Date.now();

  if (!fresco && guardado && ahora - guardado.en < VIDA) {
    if (parametros.has("scout")) {
      return NextResponse.json({ ok: true, ...scoutDe(guardado.datos) });
    }

    if (equipoAbp) {
      return NextResponse.json({ ok: true, ...abpRivalDe(guardado.datos, equipoAbp, ambitoAbp) });
    }

    if (equipoBandas) {
      return NextResponse.json({ ok: true, ...porDondeAtaca(guardado.datos.jugadores, equipoBandas) });
    }

    if (equipoRelevo) {
      return NextResponse.json({ ok: true, ...relevoDe(guardado.datos, equipoRelevo, parametros) });
    }

    if (equipoPerfiles) {
      return NextResponse.json({ ok: true, ...perfilesDe(guardado.datos, equipoPerfiles) });
    }

    if (equipoDestacado) {
      return NextResponse.json({
        ok: true,
        destacados: destacadosDe(guardado.datos, equipoDestacado, aspectosPedidos),
      });
    }

    if (soloAlertas) {
      return NextResponse.json({ ok: true, alertas: await alertasConFichajes(guardado.datos) });
    }

    /* El informe de ABP del microciclo: la liga y nuestras otras temporadas. */
    if (parametros.has("abpInforme")) {
      return NextResponse.json({ ok: true, abp: abpParaInforme(guardado.datos) });
    }

    /* El informe del partido: nosotros contra el rival de la semana. */
    if (parametros.get("duelo")) {
      return NextResponse.json({ ok: true, duelo: duelo(guardado.datos, parametros.get("duelo") ?? "", parametros.get("fecha"), parametros.get("corte")) });
    }

    if (equipoTipologia) {
      return NextResponse.json({
        ok: true,
        ...tipologiaDe(guardado.datos, equipoTipologia, parametros.get("goles") ?? ""),
      });
    }

    return soloResumen
      ? NextResponse.json({ ok: true, resumen: resumenDePortada(guardado.datos) })
      : NextResponse.json({ ok: true, ...guardado.datos, deCache: true });
  }

  try {
    const delDisco = EN_RENDER ? await leeIndiceDelDisco() : null;

    let datos = delDisco ?? (await leeDatos());

    let origen: "carpeta" | "indice" = delDisco ? "indice" : "carpeta";

    /*
    | Sin partidos casi nunca significa «la carpeta está vacía»: significa que
    | esta función no puede verla, que es lo que pasa desplegado. Se prueba el
    | índice antes de rendirse.
    */
    if (datos.partidos.length === 0) {
      const delIndice = await leeElIndice(peticion.url);

      if (delIndice && delIndice.partidos.length > 0) {
        datos = delIndice;
        origen = "indice";
      }
    }

    guardado = { datos, en: ahora };

    if (parametros.has("scout")) {
      return NextResponse.json({ ok: true, origen, ...scoutDe(datos) });
    }

    if (equipoAbp) {
      return NextResponse.json({ ok: true, origen, ...abpRivalDe(datos, equipoAbp, ambitoAbp) });
    }

    if (equipoBandas) {
      return NextResponse.json({ ok: true, origen, ...porDondeAtaca(datos.jugadores, equipoBandas) });
    }

    if (equipoRelevo) {
      return NextResponse.json({ ok: true, origen, ...relevoDe(datos, equipoRelevo, parametros) });
    }

    if (equipoPerfiles) {
      return NextResponse.json({ ok: true, origen, ...perfilesDe(datos, equipoPerfiles) });
    }

    if (equipoDestacado) {
      return NextResponse.json({
        ok: true,
        origen,
        destacados: destacadosDe(datos, equipoDestacado, aspectosPedidos),
      });
    }

    if (soloAlertas) {
      return NextResponse.json({ ok: true, origen, alertas: await alertasConFichajes(datos) });
    }

    if (parametros.has("abpInforme")) {
      return NextResponse.json({ ok: true, origen, abp: abpParaInforme(datos) });
    }

    if (parametros.get("duelo")) {
      return NextResponse.json({ ok: true, origen, duelo: duelo(datos, parametros.get("duelo") ?? "", parametros.get("fecha"), parametros.get("corte")) });
    }

    if (equipoTipologia) {
      return NextResponse.json({
        ok: true,
        origen,
        ...tipologiaDe(datos, equipoTipologia, parametros.get("goles") ?? ""),
      });
    }

    return soloResumen
      ? NextResponse.json({ ok: true, resumen: resumenDePortada(datos), origen })
      : NextResponse.json({ ok: true, ...datos, deCache: false, origen });
  } catch (error) {
    console.error("[data-analisis]", error);

    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "No se ha podido leer la carpeta de datos.",
      },
      { status: 500 },
    );
  }
}
