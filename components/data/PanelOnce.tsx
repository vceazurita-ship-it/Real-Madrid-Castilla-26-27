"use client";

/**
 * EL ONCE, MIRADO POR TRES SITIOS.
 *
 * Se elige un once —un jugador por puesto— y se mira contado por Wyscout, por
 * Opta o por el cuerpo técnico. Las tres vistas tienen la misma forma: una
 * rejilla de ítems por bloques y unas columnas, así que cambiar de fuente no
 * obliga a reaprender a leerla.
 *
 * **Las columnas se eligen**: por líneas —el once y sus tres líneas— o jugador
 * a jugador. Lo segundo es lo que faltaba: la descarga de Wyscout es
 * individual, y enseñar sólo la media de la línea escondía justo el dato que
 * hay.
 *
 * **Cada barra se pinta con su propia regla.** En Wyscout es el percentil
 * contra los de su puesto; en nuestra valoración, la nota sobre diez; en Opta,
 * el recuento contra la columna que más tiene. Por eso el número que se escribe
 * es siempre el valor de verdad y la barra sólo ordena la vista: mezclarlas en
 * una escala común habría dado una cifra que no significa nada.
 *
 * El cálculo vive en `lib/data-analisis/once.ts`; aquí sólo se pinta.
 */

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Users } from "lucide-react";

import { Notice, Panel } from "@/components/abp/ui";
import { NombreJugador } from "@/components/individual/EnlacesJugador";
import { PanelSinergias } from "@/components/data/PanelSinergias";
import { MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { useInstantaneas } from "@/hooks/useInstantaneas";
import { usePlayers } from "@/hooks/usePlayers";
import { useRatingsSeason } from "@/hooks/useRatings";
import { summarizeAll } from "@/lib/ratings/compute";
import {
  FUENTES,
  HUECOS,
  VISTAS,
  armaOnce,
  casaNombre,
  ladoDeLaHoja,
  proponeOnce,
  puestoDeLaHoja,
  rejillaDe,
  sitioDe,
  vaAlLado,
  type CeldaOnce,
  type ColumnaOnce,
  type FilaOnce,
  type FuenteOnce,
  type LineaOnce,
  type VistaOnce,
} from "@/lib/data-analisis/once";
import {
  AMBITOS,
  PUESTOS,
  VOLUMEN_DEL_PORCENTAJE,
  esNuestro,
  type Ambito,
} from "@/lib/data-analisis/individual";
import { tramoEntre, tramosDe } from "@/lib/data-analisis/instantaneas";
import { sinergiasDe } from "@/lib/data-analisis/sinergias";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import type { PartidoEventos } from "@/lib/data-analisis/eventos";
import { idVigente } from "@/lib/fichajes";
import { huecosDeLaPizarra } from "@/lib/tactics/huecosDeLaPizarra";
import { leeTableroDeOnces, type TableroDeOnces } from "@/lib/tactics/onceDeLaPizarra";
import { Explicativo } from "@/components/ui/textos-analisis";

/**
 * Los atajos de la selección de partidos.
 *
 * `cuantos: null` es «todos los que deja pasar la barra de arriba». Los tres
 * tramos son los que se piden de verdad al mirar un once: el partido de la
 * semana, la racha corta y la temporada.
 */
const ATAJOS: { label: string; cuantos: number | null }[] = [
  { label: "Último", cuantos: 1 },
  { label: "Últimos 3", cuantos: 3 },
  { label: "Últimos 5", cuantos: 5 },
  { label: "Toda la temporada", cuantos: null },
];

/** "2026-09-12" → "12 sep". */
function fechaCorta(fecha: string) {
  const [, mes, dia] = fecha.split("-");

  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  return `${Number(dia)} ${meses[Number(mes) - 1] ?? ""}`;
}

export function PanelOnce({
  jugadores,
  eventos,
  nuestros,
  sistema,
  competicion,
}: {
  /** Las filas de Wyscout, de todos los equipos: hacen falta para el percentil. */
  jugadores: FilaJugador[];
  eventos: PartidoEventos[];
  /**
   * Los partidos del Castilla que ha dejado pasar la barra de arriba, ya
   * recortados por temporada, competición y sistema.
   *
   * Es lo que ata esta pantalla a esos selectores: hasta ahora se enseñaban
   * encima del once y no hacían nada, que es peor que no tenerlos —se cambia
   * el sistema, no se mueve un número, y no hay forma de saber si es que no
   * hay dato o es que está roto—. Y son también el denominador del bloque
   * «Peso en el equipo».
   */
  nuestros: FilaPartido[];
  /** Lo elegido arriba, sólo para poder decir en qué se está mirando. */
  sistema: string;
  competicion: string;
}) {
  const { players, loading } = usePlayers();
  const { season } = useRatingsSeason();

  /*
  | Las tres fuentes, más las sinergias.
  |
  | Va en el mismo conmutador porque contesta a la misma pregunta —«¿cómo se ve
  | este once?»— sólo que mirando parejas en vez de jugadores sueltos. Lo que
  | cambia es la pantalla entera, no una columna, así que no es una vista.
  */
  const [fuente, setFuente] = useState<FuenteOnce | "sinergias">("wyscout");

  const enSinergias = fuente === "sinergias";
  const [vista, setVista] = useState<VistaOnce>("lineas");
  const [ambito, setAmbito] = useState<Ambito>("liga");

  /*
  | QUÉ PARTIDOS ENTRAN.
  |
  | `null` es «todos los que deja pasar la barra de arriba». En cuanto se toca
  | un partido concreto, pasa a ser la lista de fechas elegidas.
  |
  | Se guarda por **fecha** y no por índice para que elegir «los tres últimos»
  | y luego cambiar de sistema arriba no deje seleccionados otros partidos: si
  | una fecha ya no está disponible, simplemente se cae.
  */
  const [partidosElegidos, setPartidosElegidos] = useState<string[] | null>(null);

  /* Los del equipo que deja pasar la barra, del más reciente al más antiguo. */
  const disponibles = useMemo(
    () => [...nuestros].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [nuestros],
  );

  /*
  | Los que se están mirando.
  |
  | La selección se cruza con lo disponible en vez de corregirse en un efecto:
  | un `setState` dentro de un efecto lo tumba el linter de pureza, y además
  | así cambiar el sistema de arriba nunca deja la pantalla en blanco —si no
  | queda ninguno de los elegidos, se vuelve solo a «todos»—.
  */
  const elegidosValidos = useMemo(() => {
    if (!partidosElegidos) return null;

    const quedan = partidosElegidos.filter((fecha) =>
      disponibles.some((uno) => uno.fecha === fecha),
    );

    return quedan.length > 0 ? quedan : null;
  }, [partidosElegidos, disponibles]);

  const losPartidos = useMemo(
    () =>
      elegidosValidos
        ? disponibles.filter((uno) => elegidosValidos.includes(uno.fecha))
        : disponibles,
    [disponibles, elegidosValidos],
  );

  /*
  | LAS FECHAS QUE ENTRAN.
  |
  | Se cruza **sólo por fecha**, y a propósito: Wyscout escribe «Real Madrid
  | Castilla» y el log de Opta «Real Madrid II», así que atar por nombre
  | obligaría a mantener una tabla de equivalencias que se rompe sola. Como el
  | conjunto de partida ya son NUESTROS partidos, una fecha identifica uno sin
  | ambigüedad: un equipo no juega dos veces el mismo día.
  */
  const fechas = useMemo(
    () => new Set(losPartidos.map((uno) => uno.fecha)),
    [losPartidos],
  );

  /* El log de Opta es por partido, así que se recorta de verdad. */
  const susEventos = useMemo(
    () => eventos.filter((uno) => fechas.has(uno.fecha)),
    [eventos, fechas],
  );

  /*
  | Y nuestras valoraciones también: son por partido (Individual →
  | Valoraciones), así que se recorta la temporada a los partidos elegidos y se
  | vuelve a resumir. Las medias, la forma y la tendencia salen ya sólo de
  | esos, en vez de ser las del curso entero con otro rótulo encima.
  */
  const suTemporada = useMemo(
    () => ({
      ...season,
      matches: Object.fromEntries(
        Object.entries(season.matches).filter(([, uno]) =>
          fechas.has(uno.match.date),
        ),
      ),
    }),
    [fechas, season],
  );

  /*
  | LO QUE HIZO EN UNA JORNADA SUELTA.
  |
  | La descarga individual de Wyscout es acumulada, así que el selector de
  | partidos de aquí al lado no puede recortarla. Lo que sí se puede es
  | **restar dos fotos semanales** de esa descarga: la diferencia es lo que
  | pasó entre medias. Las fotos las guarda el script semanal; aquí sólo se
  | leen y se restan.
  |
  | `null` es el acumulado de siempre.
  */
  const { historial } = useInstantaneas();

  const [tramo, setTramo] = useState<number | null>(null);

  const tramosDisponibles = useMemo(
    () => tramosDe(historial, VOLUMEN_DEL_PORCENTAJE),
    [historial],
  );

  const elTramo = tramo === null ? null : (tramosDisponibles[tramo] ?? null);

  /*
  | Las filas de Wyscout que se van a usar.
  |
  | Con un tramo elegido, a los nuestros se les cambia su fila acumulada por la
  | del tramo —misma forma, así que todo lo de abajo sigue igual— y quien no
  | jugó ese tramo se cae. Los demás equipos se quedan como están: son el
  | término de comparación del percentil.
  */
  const filasDelTramo = useMemo(() => {
    if (!elTramo) return null;

    return tramoEntre(
      historial.fotos[elTramo.desde],
      historial.fotos[elTramo.hasta],
      VOLUMEN_DEL_PORCENTAJE,
    );
  }, [elTramo, historial]);

  const filasWyscout = useMemo(() => {
    if (!filasDelTramo) return jugadores;

    const mios = new Map(filasDelTramo.map((uno) => [uno.fila.jugador, uno.fila]));

    return jugadores.flatMap((una) => {
      if (!esNuestro(una) || una.temporada !== "actual") return [una];

      const suya = mios.get(una.jugador);

      return suya ? [suya] : [];
    });
  }, [jugadores, filasDelTramo]);

  /*
  | Quién ocupa cada hueco. Vacío = se propone solo.
  |
  | Lo cambiado a mano se guarda **por selección de partidos**: al pinchar en
  | otro partido se parte de sus titulares, no de lo que se tocó en el anterior.
  */
  const claveSeleccion = elegidosValidos ? [...elegidosValidos].sort().join("|") : "temporada";
  const [elegidosPor, setElegidosPor] = useState<Record<string, Record<string, string>>>({});
  const elegidos = useMemo(() => elegidosPor[claveSeleccion] ?? {}, [elegidosPor, claveSeleccion]);
  const setElegidos = (cambia: (antes: Record<string, string>) => Record<string, string>) =>
    setElegidosPor((todo) => ({ ...todo, [claveSeleccion]: cambia(todo[claveSeleccion] ?? {}) }));

  /*
  | LOS TITULARES DEL PARTIDO.
  |
  | Con un solo partido elegido, el once de partida son los que salieron de
  | titulares ese día, sacados de nuestras valoraciones (Individual →
  | Valoraciones marca «titular» a cada uno). Se colocan por su puesto con la
  | misma regla de siempre. Sin valoraciones de ese partido, se propone como
  | antes, por minutos de la temporada.
  */
  const titulares = useMemo(() => {
    if (losPartidos.length !== 1) return null;

    const fecha = losPartidos[0].fecha;
    const suyo = Object.values(season.matches).find((uno) => uno.match.date === fecha);

    if (!suyo) return null;

    const ids = Object.values(suyo.players)
      .filter((uno) => uno.starter)
      .map((uno) => idVigente(uno.playerId));

    return ids.length >= 7 ? new Set(ids) : null;
  }, [losPartidos, season]);

  /*
  | EL ONCE PREVISTO, DE LA PIZARRA TÁCTICA (02/11/2026).
  |
  | Sin un único partido elegido, el once de partida es el del tablero de los
  | onces de la pizarra táctica (si casan siete por nombre), el mismo que
  | leen Duelos, Emotion y la pizarra de ABP. Lo cambiado a mano aquí manda
  | sobre él; con un solo partido, siguen mandando sus titulares.
  */
  const [tableroOnces, setTableroOnces] = useState<TableroDeOnces | null>(null);

  useEffect(() => {
    let vivo = true;

    void leeTableroDeOnces().then((t) => {
      if (vivo) setTableroOnces(t);
    });

    return () => {
      vivo = false;
    };
  }, []);

  const dePizarra = useMemo(
    () => (titulares ? null : huecosDeLaPizarra(tableroOnces, players)),
    [titulares, tableroOnces, players],
  );

  const deCasa = useMemo(() => {
    const enPizarra = new Set(Object.values(dePizarra?.huecos ?? {}));

    /* Uno de la pizarra con ficha del RMC o del Juvenil A también entra. */
    return players.filter((uno) => uno.esCastilla || enPizarra.has(uno.id));
  }, [players, dePizarra]);

  /* Las filas de Wyscout de los nuestros, que son las que dicen puesto y lado. */
  const nuestrosWys = useMemo(
    () => jugadores.filter((j) => esNuestro(j) && j.temporada === "actual"),
    [jugadores],
  );

  /**
   * Dónde juega cada uno de la plantilla, y cuántos minutos lleva.
   *
   * Se resuelve una vez y se reparte: lo usan el once que se propone solo, los
   * desplegables y el aviso de «la hoja y Wyscout no dicen lo mismo».
   */
  const ficha = useMemo(() => {
    const mapa = new Map<
      string,
      { sitio: ReturnType<typeof sitioDe>; minutos: number }
    >();

    for (const uno of deCasa) {
      const suya = casaNombre(uno.nombre, nuestrosWys, (j) => j.jugador);

      mapa.set(uno.id, {
        sitio: sitioDe(uno.posicion ?? "", suya?.posicion ?? null),
        minutos: suya?.minutos ?? 0,
      });
    }

    return mapa;
  }, [deCasa, nuestrosWys]);

  /* El once que se propone solo: la regla vive en el modelo, con su prueba. */
  const once = useMemo(() => {
    const candidatos = deCasa
      .map((uno) => {
        const suya = ficha.get(uno.id);

        return suya ? { id: uno.id, sitio: suya.sitio, minutos: suya.minutos } : null;
      })
      .filter((uno) => uno !== null);

    /*
    | Primero los titulares (y quien se haya puesto a mano); los huecos que
    | queden —en las valoraciones no siempre están marcados los once— se
    | rellenan con la regla de siempre.
    */
    const deSalida = titulares
      ? candidatos.filter((uno) => titulares.has(uno.id) || Object.values(elegidos).includes(uno.id))
      : candidatos;

    /* El de la pizarra, sin quien se haya puesto a mano en otro hueco. */
    const aMano = new Set(Object.values(elegidos));
    const dePartida = Object.fromEntries(
      Object.entries(dePizarra?.huecos ?? {}).filter(([hueco, id]) => !(hueco in elegidos) && !aMano.has(id)),
    );

    const primero = proponeOnce(deSalida, { ...dePartida, ...elegidos });
    const puestos = titulares ? proponeOnce(candidatos, primero) : primero;

    return HUECOS.map((hueco) => ({
      hueco,
      jugador: deCasa.find((uno) => uno.id === puestos[hueco.clave]),
    }));
  }, [deCasa, elegidos, ficha, titulares, dePizarra]);

  const resumenes = useMemo(
    () => [...summarizeAll(suTemporada).values()],
    [suTemporada],
  );

  const resuelto = useMemo(
    () =>
      armaOnce(
        once
          .filter((uno) => uno.jugador)
          .map((uno) => ({
            id: uno.jugador!.id,
            nombre: uno.jugador!.nombre,
            posicion: uno.jugador!.posicion ?? "",
            hueco: uno.hueco.clave,
          })),
        filasWyscout,
        resumenes,
        susEventos,
      ),
    [once, filasWyscout, resumenes, susEventos],
  );

  const rejilla = useMemo(
    () =>
      rejillaDe(
        enSinergias ? "wyscout" : fuente,
        resuelto,
        filasWyscout,
        susEventos,
        ambito,
        vista,
        losPartidos,
      ),
    [enSinergias, fuente, resuelto, filasWyscout, susEventos, ambito, vista, losPartidos],
  );

  /* Las parejas del once, con su veredicto y lo que llevan jugado juntos. */
  const parejas = useMemo(
    () => (enSinergias ? sinergiasDe(resuelto, filasWyscout, ambito, suTemporada) : []),
    [enSinergias, resuelto, filasWyscout, ambito, suTemporada],
  );

  const pregunta = FUENTES.find((una) => una.key === fuente)?.pregunta ?? "";

  /*
  | QUÉ ALCANCE TIENE LO QUE SE ESTÁ MIRANDO.
  |
  | Las tres fuentes no obedecen igual al recorte de arriba, y callarlo sería
  | el peor de los fallos: enseñar la cifra de la temporada entera con un
  | «4-4-2» puesto en la barra la convierte en una mentira. Así que cada vista
  | dice qué está contando y, si no puede recortarse, lo dice también.
  */
  const recorte = sistema || competicion.replace(/^Spain\.\s*/, "");

  const alcance = useMemo(() => {
    const cuantos = losPartidos.length;

    const partidos = `${cuantos} partido${cuantos === 1 ? "" : "s"} del Castilla`;

    if (fuente === "wyscout") {
      /*
      | Con un tramo elegido, esta vista SÍ es de unos partidos concretos: sale
      | de restar dos descargas semanales. Hay que decir de dónde sale y con qué
      | se está comparando, porque el percentil sigue siendo contra la
      | temporada de los demás.
      */
      if (elTramo) {
        return [
          `Lo que hizo cada uno entre el ${elTramo.rotulo}: sale de restar las dos descargas semanales de Wyscout, que son acumuladas. El que más jugó, ${elTramo.minutos} minutos.`,
          "El percentil compara ese tramo con la temporada entera de los de su puesto, así que es un indicio de cómo fue el partido, no su nota.",
          "La longitud media de pase no aparece: es una media que no se puede restar sin el número de pases de cada tramo.",
        ];
      }

      const conFoto =
        tramosDisponibles.length > 0
          ? "En «Qué se cuenta» puedes ver una jornada suelta, restando dos fotos semanales."
          : "Desde el 18/09/2026 se guarda una foto de esa descarga cada semana: a partir de la próxima jornada podrá verse el partido suelto aquí mismo.";

      return recorte
        ? [
            `Wyscout da una fila por jugador y temporada, no por partido: los percentiles son los del curso entero y NO están recortados a ${recorte}.`,
            `Para ver el once por ${sistema ? "sistema" : "competición"}, cambia a Opta o a Nuestra valoración, que sí son por partido.`,
            conFoto,
          ]
        : [conFoto];
    }

    if (cuantos === 0) {
      return [
        `No queda ningún partido del Castilla${recorte ? ` con ${recorte}` : ""} en lo elegido arriba.`,
      ];
    }

    const valorados = Object.keys(suTemporada.matches).length;

    return fuente === "nuestra"
      ? [
          `${partidos}${recorte ? ` con ${recorte}` : ""}, de los que ${valorados} ${
            valorados === 1 ? "está valorado" : "están valorados"
          }: las notas, la forma y la tendencia salen sólo de ésos.`,
        ]
      : [`${partidos}${recorte ? ` con ${recorte}` : ""} en lo elegido arriba.`];
  }, [
    fuente,
    losPartidos.length,
    recorte,
    sistema,
    suTemporada.matches,
    elTramo,
    tramosDisponibles.length,
  ]);

  /*
  | CUANDO LA HOJA Y WYSCOUT NO DICEN LO MISMO.
  |
  | Manda Wyscout, porque es dónde ha jugado de verdad, pero cambiarle el
  | puesto a alguien sin decirlo sería peor que el fallo que se arregla: el
  | cuerpo técnico tiene que poder ver que la hoja se ha quedado atrás —o que
  | Wyscout se equivoca— y corregir a mano.
  */
  const discrepan = useMemo(
    () =>
      resuelto.filter((uno) => {
        if (uno.sitio.segun !== "wyscout" || !uno.sitio.hoja) return false;

        const puestoHoja = puestoDeLaHoja(uno.sitio.hoja);

        const ladoHoja = ladoDeLaHoja(uno.sitio.hoja);

        /* Que la hoja no diga el lado —«CENTRAL», «6»— no es discrepar: es que
           esa columna no lo escribe. Sólo se avisa cuando las dos lo dicen y
           dicen cosas distintas. */
        return (
          puestoHoja !== uno.puesto ||
          (ladoHoja !== "C" && uno.lado !== "C" && ladoHoja !== uno.lado)
        );
      }),
    [resuelto],
  );

  const avisos = useMemo(
    () => [
      ...(titulares
        ? [
            `El once de partida son los titulares de ese partido, según Valoraciones (${titulares.size} marcados); si falta alguno, el hueco se rellena por puesto y minutos. Se puede cambiar a mano.`,
          ]
        : []),
      ...(dePizarra
        ? [
            "El once de partida es el previsto en la pizarra táctica para el próximo partido. Se puede cambiar a mano; con un solo partido elegido, salen sus titulares.",
          ]
        : []),
      ...alcance,
      ...rejilla.avisos,
    ],
    [alcance, rejilla.avisos, titulares, dePizarra],
  );

  if (loading) {
    return (
      <p className="mt-5 px-1 py-8 text-center text-xs text-white/35">
        Cargando la plantilla…
      </p>
    );
  }

  return (
    <>
      {/* ---------------------- LOS CONMUTADORES -------------------- */}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
          {[
            ...FUENTES,
            {
              key: "sinergias" as const,
              label: "Sinergias",
              pregunta: "Qué parejas se potencian y cuáles se pisan",
            },
          ].map((una) => (
            <button
              key={una.key}
              type="button"
              onClick={() => setFuente(una.key)}
              aria-pressed={fuente === una.key}
              title={una.pregunta}
              className={`rounded-lg px-3 py-2 text-xs transition ${
                fuente === una.key
                  ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                  : "text-white/50 hover:text-white"
              }`}
            >
              {una.label}
            </button>
          ))}
        </div>

        {!enSinergias && (
          <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
            {VISTAS.map((una) => (
              <button
                key={una.key}
                type="button"
                onClick={() => setVista(una.key)}
                aria-pressed={vista === una.key}
                title={una.explica}
                className={`rounded-lg px-3 py-2 text-xs transition ${
                  vista === una.key
                    ? "bg-white/10 text-white"
                    : "text-white/50 hover:text-white"
                }`}
              >
                {una.label}
              </button>
            ))}
          </div>
        )}

        {/* Contra quién se compara: en sinergias también manda el percentil. */}
        {(fuente === "wyscout" || enSinergias) && (
          <label className="flex items-center gap-2 text-[11px] text-white/35">
            Comparado con
            <select
              value={ambito}
              onChange={(evento) => setAmbito(evento.target.value as Ambito)}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white outline-none transition focus:border-[#C8A96B]/50"
            >
              {AMBITOS.map((uno) => (
                <option key={uno.key} value={uno.key} className="bg-[#11161C]">
                  {uno.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Acumulado o una jornada suelta, restando dos fotos semanales. */}
        {fuente === "wyscout" && tramosDisponibles.length > 0 && (
          <label className="flex items-center gap-2 text-[11px] text-white/35">
            Qué se cuenta
            <select
              value={tramo === null ? "" : String(tramo)}
              onChange={(evento) =>
                setTramo(evento.target.value === "" ? null : Number(evento.target.value))
              }
              className="rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white outline-none transition focus:border-[#C8A96B]/50"
            >
              <option value="" className="bg-[#11161C]">
                Todo lo jugado
              </option>

              {tramosDisponibles.map((uno, indice) => (
                <option key={uno.rotulo} value={indice} className="bg-[#11161C]">
                  {uno.rotulo} · {uno.minutos}′
                </option>
              ))}
            </select>
          </label>
        )}

        <span className="text-[11px] text-white/35">{pregunta}</span>
      </div>

      <div className="mt-5 grid min-w-0 gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* ------------------------ EL ONCE ------------------------ */}

        <div className="min-w-0 space-y-5">
        <Panel
          title="Los partidos"
          subtitle={
            disponibles.length === 0
              ? "No hay ninguno con lo elegido arriba"
              : elegidosValidos
                ? `${losPartidos.length} de ${disponibles.length} elegidos`
                : `Los ${disponibles.length} de la barra de arriba`
          }
          icon={CalendarDays}
        >
          {disponibles.length === 0 ? (
            <p className="text-[11px] text-white/35">
              Cambia la temporada, la competición o el sistema para que entre
              algún partido del Castilla.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {ATAJOS.map((atajo) => {
                  /* «Toda la temporada» es no tener nada elegido. */
                  const puesto =
                    atajo.cuantos === null
                      ? elegidosValidos === null
                      : elegidosValidos !== null &&
                        elegidosValidos.length === Math.min(atajo.cuantos, disponibles.length) &&
                        disponibles
                          .slice(0, atajo.cuantos)
                          .every((uno) => elegidosValidos.includes(uno.fecha));

                  return (
                    <button
                      key={atajo.label}
                      type="button"
                      disabled={
                        atajo.cuantos !== null && disponibles.length <= atajo.cuantos
                      }
                      /* Un atajo apagado tiene que decir por qué: con tres
                         partidos, «Últimos 3» y «Toda la temporada» son lo
                         mismo y el botón no se puede pulsar. */
                      title={
                        atajo.cuantos === null
                          ? "Todos los que deja pasar la barra de arriba"
                          : disponibles.length <= atajo.cuantos
                            ? `Sólo hay ${disponibles.length} partido${
                                disponibles.length === 1 ? "" : "s"
                              }: sería lo mismo que toda la temporada`
                            : `Los ${atajo.cuantos} últimos`
                      }
                      onClick={() =>
                        setPartidosElegidos(
                          atajo.cuantos === null
                            ? null
                            : disponibles.slice(0, atajo.cuantos).map((uno) => uno.fecha),
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-[11px] transition disabled:cursor-not-allowed disabled:opacity-30 ${
                        puesto
                          ? "border-[#C8A96B]/50 bg-[#C8A96B]/10 text-[#C8A96B]"
                          : "border-white/10 text-white/50 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      {atajo.label}
                    </button>
                  );
                })}
              </div>

              {/* Uno a uno. Con una temporada cerrada son treinta y ocho, así
                  que la lista scrollea en vez de empujar la rejilla. */}
              <div className="mt-3 max-h-[240px] space-y-1 overflow-y-auto pr-1">
                {disponibles.map((partido) => {
                  const dentro = !elegidosValidos || elegidosValidos.includes(partido.fecha);

                  const marcador = `${partido.golesFavor}-${partido.golesContra}`;

                  return (
                    <button
                      key={partido.fecha}
                      type="button"
                      onClick={() =>
                        setPartidosElegidos((antes) => {
                          /* Del «todos» se sale eligiendo sólo ése: es lo que
                             espera quien pulsa un partido concreto. */
                          if (!antes || elegidosValidos === null) return [partido.fecha];

                          return antes.includes(partido.fecha)
                            ? antes.filter((una) => una !== partido.fecha)
                            : [...antes, partido.fecha];
                        })
                      }
                      aria-pressed={dentro}
                      className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                        dentro
                          ? "border-white/15 bg-white/[0.05] text-white/80"
                          : "border-white/[0.06] text-white/30 hover:border-white/20"
                      }`}
                    >
                      <span className="w-[52px] shrink-0 tabular-nums text-white/40">
                        {fechaCorta(partido.fecha)}
                      </span>

                      <span className="min-w-0 flex-1 truncate">{partido.rival}</span>

                      <span
                        className={`shrink-0 tabular-nums ${
                          partido.golesFavor > partido.golesContra
                            ? "text-emerald-300/80"
                            : partido.golesFavor < partido.golesContra
                              ? "text-rose-300/80"
                              : "text-white/45"
                        }`}
                      >
                        {marcador}
                      </span>
                    </button>
                  );
                })}
              </div>

              <Explicativo><p className="mt-2 text-[11px] leading-relaxed text-white/35">
                Recorta Opta, nuestra valoración y el peso en el equipo. Wyscout
                da una fila por jugador y temporada, así que sus percentiles no
                se pueden recortar por partido.
              </p></Explicativo>
            </>
          )}
        </Panel>

        <Panel
          title="El once"
          subtitle="Cambia a quien quieras: la rejilla se rehace"
          icon={Users}
        >
          <div className="space-y-2">
            {once.map(({ hueco, jugador }) => {
              /* Del puesto y del lado, del puesto, y el resto. */
              const suyo = (id: string) => ficha.get(id)?.sitio;

              const delLado = deCasa.filter((uno) => {
                const sitio = suyo(uno.id);

                return sitio?.puesto === hueco.puesto && vaAlLado(hueco, sitio.lado);
              });

              const delPuesto = deCasa.filter(
                (uno) =>
                  suyo(uno.id)?.puesto === hueco.puesto && !delLado.includes(uno),
              );

              /* Quien no sea del puesto también se puede poner: un central
                 puede jugar de lateral y el cuerpo técnico lo sabe mejor. */
              const resto = deCasa.filter(
                (uno) => !delLado.includes(uno) && !delPuesto.includes(uno),
              );

              const rotulo = (uno: (typeof deCasa)[number]) => {
                const sitio = suyo(uno.id);

                const etiqueta = sitio?.wyscout || sitio?.hoja || "";

                return `${uno.dorsal ? `${uno.dorsal} · ` : ""}${uno.nombre}${
                  etiqueta ? ` · ${etiqueta}` : ""
                }`;
              };

              const porNombre = (
                a: (typeof deCasa)[number],
                b: (typeof deCasa)[number],
              ) => a.nombre.localeCompare(b.nombre, "es");

              return (
                <div key={hueco.clave}>
                {/* 01/12/2026 (navegación, 2.ª ronda): el elegido, a un toque de su ficha (el desplegable sigue cambiándolo). */}
                {jugador && (
                  <NombreJugador jugador={{ id: jugador.id, nombre: jugador.nombre }} className="float-right text-[11px] font-semibold text-[#C8A96B]">
                    Ficha →
                  </NombreJugador>
                )}
                <label className="block">
                  <span className="mb-1 block text-[11px] uppercase tracking-[0.16em] text-white/35">
                    {hueco.rotulo}
                  </span>

                  <select
                    value={jugador?.id ?? ""}
                    onChange={(evento) =>
                      setElegidos((antes) => ({
                        ...antes,
                        [hueco.clave]: evento.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                  >
                    <option value="" className="bg-[#11161C]">
                      — sin elegir —
                    </option>

                    {[...delLado].sort(porNombre).map((uno) => (
                      <option key={uno.id} value={uno.id} className="bg-[#11161C]">
                        {rotulo(uno)}
                      </option>
                    ))}

                    {delPuesto.length > 0 && (
                      <optgroup label="Del puesto, otro lado">
                        {[...delPuesto].sort(porNombre).map((uno) => (
                          <option key={uno.id} value={uno.id} className="bg-[#11161C]">
                            {rotulo(uno)}
                          </option>
                        ))}
                      </optgroup>
                    )}

                    {resto.length > 0 && (
                      <optgroup label="De otro puesto">
                        {[...resto].sort(porNombre).map((uno) => (
                          <option key={uno.id} value={uno.id} className="bg-[#11161C]">
                            {rotulo(uno)}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </label>
                </div>
              );
            })}
          </div>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/35">
            El puesto y el lado salen de Wyscout —«LB» es lateral izquierdo,
            «RCB» central derecho— y de la hoja de plantilla cuando no hay fila
            suya. Es lo que ordena los desplegables.
          </p></Explicativo>
        </Panel>
        </div>

        {/* ----------------------- LA REJILLA ----------------------- */}

        <div className="min-w-0">
          {discrepan.length > 0 && (
            <div className="mb-4">
              <Explicativo><Notice tone="info" title="Wyscout y la hoja no dicen lo mismo">
                <ul className="space-y-1">
                  {discrepan.map((uno) => (
                    <li key={uno.id}>
                      <strong className="text-white/75">{uno.nombre}</strong>:
                      Wyscout lo tiene de{" "}
                      <strong className="text-white/75">{uno.sitio.wyscout}</strong>{" "}
                      y la hoja dice «{uno.sitio.hoja}». Manda Wyscout, que es
                      dónde ha jugado esta temporada.
                    </li>
                  ))}
                </ul>
              </Notice></Explicativo>
            </div>
          )}

          {!enSinergias && avisos.length > 0 && (
            <div className="mb-4">
              <Explicativo><Notice
                tone={
                  fuente === "opta" || (fuente === "wyscout" && recorte)
                    ? "warn"
                    : "info"
                }
                title={
                  fuente === "wyscout" && recorte
                    ? `Esta vista no se puede recortar a ${recorte}`
                    : fuente === "opta"
                      ? "Antes de leer esto"
                      : "Qué se está contando"
                }
              >
                <ul className="space-y-1">
                  {avisos.map((aviso) => (
                    <li key={aviso}>{aviso}</li>
                  ))}
                </ul>
              </Notice></Explicativo>
            </div>
          )}

          {enSinergias ? (
            <PanelSinergias
              parejas={parejas}
              ambito={
                AMBITOS.find((uno) => uno.key === ambito)?.label ?? "su puesto"
              }
            />
          ) : rejilla.bloques.length === 0 ? (
            /* 19/10/2026: el vacío dice qué hacer, no sólo que está vacío. */
            <p className="px-1 py-10 text-center text-xs leading-relaxed text-white/35">
              No hay datos de {FUENTES.find((una) => una.key === fuente)?.label ?? "esta fuente"} para
              el once elegido.{" "}
              {fuente === "opta"
                ? "Opta sólo trae los partidos que tienen log de eventos: elige uno de ésos o cambia a Wyscout."
                : fuente === "nuestra"
                  ? "Ningún partido elegido está valorado todavía (Competición → Valoraciones de Partido): elige otro o cambia a Wyscout."
                  : "Elige jugadores en «El once» o cambia de fuente."}
            </p>
          ) : (
            <>
            {/*
              CÓMO SE LEE LA REJILLA (19/10/2026). El color y la barra no
              querían decir lo mismo en las tres fuentes y no se decía en
              ningún sitio fuera de los textos explicativos.
            */}
            <p className="mb-3 text-[11px] leading-relaxed text-white/50">
              {fuente === "wyscout"
                ? `La barra es el percentil contra ${(AMBITOS.find((uno) => uno.key === ambito)?.label ?? "su puesto").toLowerCase()}, cada uno contra los de su puesto: llena, el mejor. En el peso en el equipo, la barra es su parte del total contra la columna que más se lleva.`
                : fuente === "nuestra"
                  ? "La barra es la nota del cuerpo técnico sobre 10."
                  : "La barra compara con la columna que más tiene en esa fila: no es una nota, es quién carga con más."}{" "}
              <span style={{ color: MEJOR }}>Verde</span>, tercio alto;{" "}
              <span style={{ color: PEOR }}>naranja</span>, tercio bajo;{" "}
              <span style={{ color: ORO }}>oro</span>, en medio o métricas sin mejor ni peor.
              Pasa el ratón por una fila para ver qué mide y por una casilla para su detalle.
            </p>
            <div className="min-w-0 overflow-x-auto">
              <table
                className="w-full text-[12px]"
                style={{ minWidth: `${260 + rejilla.columnas.length * 116}px` }}
              >
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.12em] text-white/40">
                    <th className="pb-2 pt-1.5 text-left font-medium">&nbsp;</th>

                    {rejilla.columnas.map((columna) => (
                      <th
                        key={columna.key}
                        className={`pb-2 pt-1.5 text-center font-medium ${
                          columna.destacada ? "text-[#C8A96B]" : ""
                        }`}
                      >
                        <span className="block truncate">{columna.label}</span>

                        {columna.sub && (
                          <span className="block text-[11px] font-normal normal-case tracking-normal text-white/25">
                            {columna.sub}
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {rejilla.bloques.map((bloque) => (
                    <BloqueFilas
                      key={bloque.grupo}
                      bloque={bloque}
                      columnas={rejilla.columnas}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/** Un grupo de la rejilla: su rótulo y sus filas. */
function BloqueFilas({
  bloque,
  columnas,
}: {
  bloque: { grupo: string; filas: FilaOnce[] };
  columnas: ColumnaOnce[];
}) {
  return (
    <>
      <tr>
        <td
          colSpan={columnas.length + 1}
          className="pb-1 pt-4 text-[11px] uppercase tracking-[0.16em] text-[#C8A96B]"
        >
          {bloque.grupo}
        </td>
      </tr>

      {bloque.filas.map((fila) => (
        <tr key={fila.clave} className="border-t border-white/[0.06]">
          <td
            className="max-w-[260px] truncate py-1.5 pr-3 text-white/70"
            title={fila.comoLeer}
          >
            {fila.etiqueta}
          </td>

          {columnas.map((columna) => (
            <Celda key={columna.key} celda={fila.celdas[columna.key]} />
          ))}
        </tr>
      ))}
    </>
  );
}

/**
 * Una casilla: la cifra y su barra.
 *
 * El color sale del **sentido** de la métrica, no del valor: en pérdidas o en
 * PPDA, mucho no es bueno, y pintarlo verde sería mentir con un color. Las que
 * no tienen «bueno» —la posesión, los rechaces, el reparto del peso— van en
 * dorado neutro.
 */
function Celda({ celda }: { celda?: CeldaOnce }) {
  if (!celda || celda.texto === null) {
    return <td className="py-1.5 text-center text-white/20">—</td>;
  }

  const fuerza = celda.fuerza ?? 0;

  const color =
    celda.sentido === null
      ? ORO
      : fuerza >= 0.66
        ? MEJOR
        : fuerza <= 0.33
          ? PEOR
          : ORO;

  return (
    <td className="px-2 py-1.5" title={celda.detalle}>
      <span className="flex items-center gap-2">
        <span
          className="relative h-[18px] min-w-0 flex-1 overflow-hidden rounded"
          style={{ background: tinta(0.06) }}
        >
          <span
            className="absolute inset-y-0 left-0 rounded"
            style={{
              width: `${Math.max(3, Math.min(100, fuerza * 100))}%`,
              background: color,
              opacity: 0.85,
            }}
          />
        </span>

        <span className="w-[54px] shrink-0 text-right tabular-nums text-white/80">
          {celda.texto}
        </span>
      </span>
    </td>
  );
}

export { PUESTOS };
export type { LineaOnce };
