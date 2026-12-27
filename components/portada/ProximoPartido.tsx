"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, History, Trophy, Users } from "lucide-react";

import { EscudoDeTira, EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { useEscudoDe } from "@/components/data/visual/EtiquetaEquipo";
import { CuentaAtras } from "@/components/portada/CuentaAtras";
import { DiaRapido } from "@/components/portada/DiaRapido";
import { VideosDelRival } from "@/components/portada/VideosDelRival";
import { Desplegable, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { useCalendario } from "@/hooks/useCalendario";
import { pantallaCompletaAlNavegar } from "@/hooks/usePantallaCompleta";
import { aJornada, buscaJornada, type FilaRival, type JornadaRival } from "@/lib/abp/jornada";
import {
  alrededorDe,
  formaSemana,
  type PartidoNuestro,
} from "@/lib/castilla/calendario";
import { traeJson } from "@/lib/hojaCsv";
import { trackModuleVisit } from "@/lib/module-usage";
import { useAdmin } from "@/hooks/useAdmin";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import { CASTILLA_OPTA, num as numOpta } from "@/lib/opta";
import { ponEquipoElegido } from "@/lib/data-analisis/eleccion-compartida";
import { nombreCorto } from "@/lib/partido-frases";
import {
  contenidosDelDia,
  diaEnMadrid,
  diaLargo,
  equipoDelInforme,
  fechasConTarea,
  horaCorta,
  libresDeLaSemana,
  signoResultado,
  type RespuestaPortada,
} from "@/lib/portada/proximo-partido";

/**
 * LA SEMANA, EN LA PORTADA.
 *
 * Antes la portada abría con el nombre de la plataforma en letras de sesenta
 * píxeles, que ya está escrito en la cabecera de todas las pantallas, y no
 * decía contra quién se juega el domingo. Esto es lo que se pregunta el cuerpo
 * técnico al abrir la aplicación: **qué partido viene, cuándo, dónde y en qué
 * día de la semana de trabajo estamos**. Y desde aquí, a un clic, lo que se
 * prepara para ese partido: su plantilla, el plan, el balón parado y el viaje.
 *
 * El calendario es un documento de Supabase (`useCalendario`, una descarga
 * por pestaña) y los escudos y la tabla los sirve el servidor ya recortados.
 * Todo entra por `traeJson`: la portada pinta al momento con la copia del
 * aparato y lo nuevo llega por detrás.
 *
 * **Los accesos llevan el rival puesto (11/10/2026).** Sólo «Plantilla del
 * rival» sabía contra quién se juega; el plan, el scouting y el balón parado
 * abrían en blanco y había que volver a elegirlo. La hoja RIVALES es la que
 * da el `ID` con el que abren el plan, el informe colectivo y la pizarra, y se
 * busca su fila por la fecha del partido y por el nombre (`buscaJornada`).
 */

const URL_PORTADA = "/api/data-analisis?portada=1";

/* Una sola relectura forzada por pestaña, aunque la pidan la tarjeta y la portada a la vez. */
let forzada: Promise<Partial<RespuestaPortada>> | null = null;

/**
 * LA RESPUESTA DE LA PORTADA, AL DÍA CON EL CALENDARIO (20/11/2026, ronda 5).
 *
 * Primero la copia del aparato (`traeJson`); si su tabla tiene menos partidos
 * jugados que el calendario de BeSoccer, se pide otra vez al servidor antes de
 * devolverla, para que el escritorio y el móvil no enseñen dos tablas. Si aun
 * así la tabla va por detrás (BeSoccer no la ha subido), sale con su aviso.
 * `alRenovar` recibe lo nuevo si llega después por detrás.
 */
export async function portadaAlDia(
  jugados: number,
  alRenovar?: (r: Partial<RespuestaPortada>) => void,
): Promise<Partial<RespuestaPortada>> {
  const r = await traeJson<Partial<RespuestaPortada>>(URL_PORTADA, { alRenovar });
  const f = r?.clasificacion;
  const pj = f ? f.ganados + f.empatados + f.perdidos : 0;

  if (!f || jugados <= pj) return r;

  /* Se pinta ya lo que hay (la relectura del Apps Script puede tardar 30-70 s en frío) y se repinta al llegar. */
  alRenovar?.(r);

  forzada ??= traeJson<Partial<RespuestaPortada>>(URL_PORTADA, { forzar: true }).finally(() => {
    forzada = null;
  });

  try {
    return await forzada;
  } catch {
    return r;
  }
}

const ORO = "#D8B45A";

/**
 * `videosEnPanel`: el rival en vídeo va en su tarjeta oscura (la de la
 * derecha), así que aquí no se repite. `junto`: una tarjeta más al lado de
 * la racha y la liga (20/11/2026, ronda 7: el «goles frente a lo esperado»
 * del Castilla, que en el panel oscuro del rival parecía suyo).
 */
export function ProximoPartido({ videosEnPanel = false, junto = null }: { videosEnPanel?: boolean; junto?: ReactNode } = {}) {
  const { partidos, cargando: sinCalendario, fallo: calendarioTarda, reintentar: reintentaCalendario } = useCalendario();
  /* Los marcadores de Opta, de respaldo del calendario (25/12/2026): ver `todosAlDia`. */
  const { opta } = useOptaLigero();
  const [informe, setInforme] = useState<RespuestaPortada | null>(null);

  /* Las jornadas de la hoja RIVALES, sólo para dar con el `ID` del rival. */
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);

  /* El reloj se apunta una vez, fuera del render: ver AlertasPortada. */
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  /*
  | Los días con tareas en la hoja de registro: con ellos la tira enseña los
  | libres que el microciclo tiene de verdad y no la propuesta de siempre.
  | `null` mientras no ha contestado; si la hoja falla, un conjunto vacío,
  | que vuelve a la propuesta.
  */
  const [conTarea, setConTarea] = useState<Set<string> | null>(null);
  /* El día que se ha pinchado en la tira: abre su sesión o un seguimiento (13/10/2026). */
  const [diaAbierto, setDiaAbierto] = useState<{ fecha: string; nombre: string; rotulo: string } | null>(null);

  useEffect(() => {
    let vivo = true;

    fechasConTarea()
      .then((fechas) => {
        if (vivo) setConTarea(fechas);
      })
      .catch(() => {
        if (vivo) setConTarea(new Set());
      });

    return () => {
      vivo = false;
    };
  }, []);

  /*
  | 20/11/2026 (ronda 5, fútbol): el mismo día el escritorio daba «9.º, 16 pts,
  | 11 partidos» (la copia del aparato) y el móvil «6.º, 19 pts, 12 partidos».
  | Ahora la tabla espera al calendario y, si la copia tiene menos partidos
  | jugados que él, se pide de nuevo antes de pintar (`portadaAlDia`); y si
  | llega algo más nuevo por detrás, se repinta.
  */
  const alrededor = useMemo(
    () => (!sinCalendario && ahora ? alrededorDe(partidos, ahora) : null),
    [partidos, sinCalendario, ahora],
  );

  /*
  | EL ÚLTIMO JUGADO, SIEMPRE (25/12/2026, jueces de fútbol y análisis). El
  | escritorio daba «últimos 5» hasta la J16 mientras «El último partido»
  | (Opta) enseñaba el 3-1 en Huesca de la J17: el calendario de la copia aún
  | no tenía su marcador. Un partido ya empezado sin marcador en BeSoccer toma
  | el de Opta de ese día (el mismo cruce por fecha que abre su análisis).
  */
  const marcadorOpta = useMemo(() => {
    const m = new Map<string, { favor: number; contra: number }>();
    const filas = opta?.partidos ?? [];
    for (const f of filas) {
      if (String(f.teamId) !== CASTILLA_OPTA) continue;
      const dia = String(f.fecha ?? "").slice(0, 10);
      const otro = filas.find((o) => String(o.partido) === String(f.partido) && String(o.teamId) !== CASTILLA_OPTA);
      const favor = numOpta(f.Goal);
      const contra = otro ? numOpta(otro.Goal) : null;
      if (dia && favor != null && contra != null) m.set(dia, { favor, contra });
    }
    return m;
  }, [opta]);

  const todosAlDia = useMemo<PartidoNuestro[]>(
    () =>
      (alrededor?.todos ?? []).map((uno) => {
        if (uno.jugado || !ahora || Date.parse(uno.cuando) > ahora - 2.5 * 3_600_000) return uno;
        const m = marcadorOpta.get(uno.cuando.slice(0, 10));
        return m ? { ...uno, golesFavor: m.favor, golesContra: m.contra, jugado: true } : uno;
      }),
    [alrededor, marcadorOpta, ahora],
  );

  const jugadosCalendario = useMemo(() => todosAlDia.filter((uno) => uno.jugado).length, [todosAlDia]);

  useEffect(() => {
    if (sinCalendario || !ahora) return;

    let vivo = true;

    const pon = (r: Partial<RespuestaPortada> | null | undefined) => {
      if (!vivo) return;

      setInforme({
        equipos: Array.isArray(r?.equipos) ? r.equipos : [],
        clasificacion: r?.clasificacion ?? null,
      });
    };

    portadaAlDia(jugadosCalendario, pon)
      .then(pon)
      .catch(() => {
        /* Sin escudo ni tabla el partido se pinta igual: sigue valiendo. */
        if (vivo) setInforme({ equipos: [], clasificacion: null });
      });

    return () => {
      vivo = false;
    };
  }, [sinCalendario, ahora, jugadosCalendario]);

  useEffect(() => {
    let vivo = true;

    traeJson<unknown>("/api/rivals?action=rivales")
      .then((data) => {
        if (!vivo || !Array.isArray(data)) return;

        setJornadas(
          (data as FilaRival[]).filter((fila) => fila && typeof fila === "object").map(aJornada),
        );
      })
      .catch(() => {
        /* Sin la hoja, los accesos abren sin rival puesto: como hasta ahora. */
      });

    return () => {
      vivo = false;
    };
  }, []);

  const proximo = alrededor?.proximo ?? null;
  const anterior = useMemo(() => {
    const a = alrededor?.anterior ?? null;
    return a ? todosAlDia.find((uno) => uno.cuando === a.cuando && uno.jornada === a.jornada) ?? a : null;
  }, [alrededor, todosAlDia]);

  const semana = useMemo(
    () => (proximo ? formaSemana(proximo.cuando, anterior?.cuando ?? null) : []),
    [proximo, anterior],
  );

  const hoy = ahora ? diaEnMadrid(ahora) : "";

  /* 27/12/2026 (los tres jueces): con un micro de ocho o más días, a 390 px la
     tira se abría por los días ya pasados y hoy salía cortado en el borde. Al
     montar se desliza el contenedor (scrollLeft, sin mover la página) hasta
     dejar hoy como primera casilla; si hay pasado a la izquierda, el fundido
     también va a ese lado. */
  const tiraRef = useRef<HTMLDivElement | null>(null);
  const [tiraDesplazada, setTiraDesplazada] = useState(false);
  useEffect(() => {
    const caja = tiraRef.current;
    if (!caja || !hoy || semana.length <= 7) return;
    const casilla = caja.querySelector<HTMLElement>(`[data-dia="${hoy}"]`);
    if (!casilla) return;
    /* La caja es `relative`: offsetLeft ya cuenta desde su borde. Se deja hoy
       justo después del fundido izquierdo (10 % del ancho). */
    caja.scrollLeft = Math.max(0, casilla.offsetLeft - Math.round(caja.clientWidth * 0.1));
  }, [hoy, semana]);

  /* El coding de rival es de quien prepara el análisis: sólo el administrador lo ve. */
  const { admin } = useAdmin();

  /* Lo que hay escrito para hoy en la hoja de registro, para el botón «Hoy». */
  const [contenidosHoy, setContenidosHoy] = useState<{ fecha: string; lista: string[] } | null>(null);

  useEffect(() => {
    if (!hoy) return;

    let vivo = true;

    contenidosDelDia(hoy)
      .then((lista) => {
        if (vivo) setContenidosHoy({ fecha: hoy, lista });
      })
      .catch(() => {
        if (vivo) setContenidosHoy({ fecha: hoy, lista: [] });
      });

    return () => {
      vivo = false;
    };
  }, [hoy]);

  /* 20/11/2026 (ronda 4, fútbol): «ABP» siempre en mayúsculas («Abp · Plan de partido…» venía así de la hoja). */
  const sesionDeHoy = contenidosHoy?.fecha === hoy ? contenidosHoy.lista.map((s) => s.replace(/\babp\b/gi, "ABP")) : [];

  const diaDeHoy = semana.find((dia) => dia.fecha === hoy) ?? null;

  const { libres, delMicro } = useMemo(
    () => libresDeLaSemana(semana, conTarea),
    [semana, conTarea],
  );

  /* «sáb 10 y dom 11», para el pie de la tira. */
  const libresEnTexto = (() => {
    const nombres = semana
      .filter((dia) => libres.has(dia.fecha) && (!hoy || dia.fecha >= hoy))
      .map((dia) => `${dia.nombre.slice(0, 3)} ${Number(dia.fecha.slice(8, 10))}`);

    if (nombres.length <= 1) return nombres.join("");

    /* «sáb 10, dom 11 y jue 15», como se dice. */
    return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
  })();

  const rival = proximo ? equipoDelInforme(informe?.equipos ?? [], proximo.rival) : null;

  /* Los cinco últimos, del más antiguo al más reciente (la lista los da al revés: el más reciente arriba). */
  const ultimos = useMemo(() => todosAlDia.filter((uno) => uno.jugado).slice(-5), [todosAlDia]);

  /* 25/12/2026: con la copia contradiciéndose (`revisando`) se pinta lo que hay; `alRenovar` repinta con lo bueno al llegar. */
  const cargando = sinCalendario || ahora === 0;

  /*
  | El rival, de las dos maneras en que lo piden las pantallas:
  | - por nombre (`?equipo=`), como lo escribe la hoja de plantillas: la
  |   plantilla y el ABP del rival lo buscan así;
  | - por `ID` de la hoja RIVALES (`?rival=`): el plan de partido, el informe
  |   colectivo y la pizarra de balón parado abren por esa llave. La fila se
  |   busca por la fecha antes que por el nombre: contra un mismo equipo se
  |   juega dos veces.
  | Sin rival (o sin la hoja todavía) los enlaces van pelados y la pantalla
  | de destino abre en su próximo partido, que es lo que hacía siempre.
  */
  const nombreRival = proximo ? rival?.nombre || proximo.rival : "";

  const idRival = useMemo(() => {
    if (!proximo) return "";

    return (
      buscaJornada(jornadas, { rival: proximo.rival, fecha: proximo.cuando.slice(0, 10) })?.id ?? ""
    );
  }, [jornadas, proximo]);

  const conEquipo = (ruta: string) =>
    nombreRival ? `${ruta}?equipo=${encodeURIComponent(nombreRival)}` : ruta;

  const conRival = (ruta: string) =>
    idRival ? `${ruta}?rival=${encodeURIComponent(idRival)}` : ruta;

  /*
  | 17/11/2026 (ronda 21, marketing): «Duelos» y «Sus jugadores» con las dos
  | llaves, `?rival=ID` (la de la app) y `?equipo=NOMBRE` (la que leen hoy
  | esas pantallas): abren con el rival elegido lean la que lean.
  */
  const conAmbos = (ruta: string) => {
    const q = new URLSearchParams();

    if (idRival) q.set("rival", idRival);
    if (nombreRival) q.set("equipo", nombreRival);

    const s = q.toString();

    return s ? `${ruta}?${s}` : ruta;
  };

  const enlacePlantilla = conEquipo("/rivals");

  /*
  | Lo que toca hoy según el día de la semana (MD-n): la víspera, la pizarra
  | para mandar a los jugadores; el día después, el post. Días naturales en
  | Madrid, como `cuantoFalta`.
  */
  const diasEntre = (desde: string, hasta: string) =>
    Math.round((Date.parse(`${hasta.slice(0, 10)}T12:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T12:00:00Z`)) / 86_400_000);

  const faltan = proximo && hoy ? diasEntre(hoy, proximo.cuando) : null;

  /* De MD-4 a MD-1: la tarjeta oscura de la portada es la del rival (misma regla que `rivalSemana` en app/page.tsx). */
  const semanaDelRival = faltan !== null && faltan >= 1 && faltan <= 4;
  const pasados = anterior && hoy ? diasEntre(anterior.cuando, hoy) : null;

  /*
  | UN SOLO NOMBRE PARA CADA DÍA (27/11/2026, los tres jueces). El sábado
  | después del J13 salía «Hoy MD-8» en la chapa y en la tira y «lo de hoy
  | (MD+1)» en los accesos. Ahora, como en «lo de hoy»: los dos días siguientes
  | a un partido son MD+1 y MD+2 (si el próximo queda a más de dos días) y,
  | de ahí en adelante, la cuenta atrás MD-n. Lo usan la chapa, la tira y el día.
  */
  const rotuloDe = (dia: { fecha: string; rotulo: string }) => {
    if (!anterior || !anterior.jugado) return dia.rotulo;
    const despues = diasEntre(anterior.cuando, dia.fecha);
    const antes = proximo ? diasEntre(dia.fecha, proximo.cuando) : null;

    return despues >= 1 && despues <= 2 && (antes === null || antes > 2) ? `MD+${despues}` : dia.rotulo;
  };

  const hoyToca: { rotulo: string; atajos: { href: string; texto: string; title: string }[] } | null =
    faltan !== null && faltan <= 1
      ? {
          rotulo: faltan <= 0 ? "MD" : "MD-1",
          atajos: [
            /* 10/11/2026 (fase 4): el día de partido, las cifras en directo, lo primero. */
            ...(faltan <= 0
              ? [
                  /* 29/11/2026: la sala de partido, lo primero el día de partido (pantalla grande, en directo y repetición). */
                  { href: "/directo", texto: "Sala de partido", title: "El partido en directo: campo, pases, duelos y tendencia frente al plan" },
                  { href: "/data-analisis?area=directo", texto: "En directo", title: "Las cifras del partido mientras se juega" },
                ]
              : []),
            { href: conRival("/abp-pizarra"), texto: "PDF y vídeo ABP por jugador", title: "La pizarra de balón parado: «PDF por jugador» para mandarlo por WhatsApp" },
            { href: conRival("/match-preparation"), texto: "Plan de partido", title: `El plan contra ${nombreRival}` },
            { href: conAmbos("/duelos"), texto: "Duelos", title: `Nuestro once contra el de ${nombreRival}` },
          ],
        }
      : pasados !== null && pasados >= 1 && pasados <= 2 && anterior
        ? {
            rotulo: `MD+${pasados}`,
            atajos: [
              /* 01/12/2026 (3.ª ronda, fútbol): abre ya el diálogo del informe post; nombres del menú. */
              { href: "/microcycles?informe=post", texto: "Informe post", title: `El informe del partido contra ${anterior.rival}` },
              { href: "/data-analisis?area=post", texto: "Análisis de datos", title: "El post del último partido" },
              { href: "/collective_history", texto: "Clasificación", title: "La clasificación y todos los partidos de la temporada" },
            ],
          }
        : faltan !== null && faltan <= 4
          ? {
              rotulo: `MD-${faltan}`,
              atajos: [
                /* 01/12/2026 (3.ª ronda, fútbol): también se entrena; la sesión, la primera. */
                { href: "/jugadores-sesion", texto: "Sesión de hoy", title: "Los equipos de cada tarea del día" },
                { href: conRival("/scout-rival-collective"), texto: "Cómo juega", title: `Cómo juega ${nombreRival}` },
                { href: conEquipo("/scout-rival-abp"), texto: "Su balón parado", title: `El balón parado de ${nombreRival}` },
                { href: conRival("/match-preparation"), texto: "Plan de partido", title: `El plan contra ${nombreRival}` },
              ],
            }
          : null;

  return (
    /* `min-w-0`: es un hijo de un grid, y sin esto la tira de días —que es
       más ancha que un teléfono— empuja la columna fuera de la pantalla en vez
       de desplazarse dentro de su caja. */
    /* 25/12/2026 (análisis): por debajo de xl la caja se deshace (`contents`) y sus dos partes entran en la rejilla del héroe con su orden: el partido, después la tarjeta oscura del rival (order-2, en app/page.tsx) y al final lo nuestro (racha, liga, xG). En el móvil el rival quedaba detrás de las tres tarjetas del Castilla. */
    /* 27/12/2026 (los tres jueces: «hueco entre Preparar el partido y Últimos 5»): arriba del todo (justify-start); con justify-between la columna se estiraba a la altura de la del rival y abría el hueco en medio. */
    <div className="contents min-w-0 xl:flex xl:flex-col xl:justify-start xl:gap-7">
      <div className="order-1 min-w-0 xl:order-none">
        {/* ---------- Rótulos: temporada, jornada y día de la semana ---------- */}

        {/* 16/11/2026 (rediseño): una sola línea de contexto en vez de tres chapas; la única chapa es «Hoy MD-n», que es lo que cambia cada día. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {diaDeHoy && !cargando && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold uppercase tracking-[0.16em]"
              style={{ background: ORO, color: "#0B0F14" }}
            >
              <span className="relative flex h-1.5 w-1.5" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" style={{ background: "#0B0F14" }} />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full" style={{ background: "#0B0F14" }} />
              </span>
              Hoy {rotuloDe(diaDeHoy)}
              {rotuloDe(diaDeHoy) !== diaDeHoy.rotulo && anterior ? (
                <span className="font-medium normal-case tracking-normal opacity-80">· post del {nombreCorto(anterior.rival)}</span>
              ) : null}
              {libres.has(diaDeHoy.fecha) && rotuloDe(diaDeHoy) === diaDeHoy.rotulo && (
                <span className="font-medium normal-case tracking-normal opacity-80">
                  · libre
                </span>
              )}
            </span>
          )}

          <span className="portada-rotulo">
            {proximo ? `Jornada ${proximo.jornada} · ` : ""}Temporada 26/27
          </span>
        </div>

        {/* ---------- El partido ---------- */}

        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          <Escudos proximo={proximo} escudoRival={rival?.escudo} cargando={cargando} />

          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.24em] text-white/55">
              Próximo partido
            </p>

            {cargando ? (
              <>
                {/* Del alto del nombre y de la línea de debajo (que en el
                    móvil ocupa dos renglones): si no, todo lo de abajo
                    saltaba al llegar el calendario (14/10/2026). */}
                <span className="mt-1.5 block h-[38px] w-64 max-w-full animate-pulse rounded-lg bg-white/10 sm:h-[53px] xl:h-[61px]" />
                <span className="mt-3 block h-[46px] w-80 max-w-full animate-pulse rounded bg-white/10 sm:h-[30px]" />
                <span className="mt-4 block h-[60px] w-[220px] max-w-full animate-pulse rounded-2xl bg-white/[0.04]" />
              </>
            ) : proximo ? (
              <>
                {/* Letra del club (02/11/2026): Barlow Condensed, como las láminas y los PDF. */}
                <h1 className="fuente-club mt-1.5 text-[40px] font-bold uppercase leading-[0.95] tracking-[0.005em] text-white sm:text-[56px] xl:text-[64px]">
                  {proximo.rival}
                </h1>

                {/* 07/11/2026 (marketing): en el móvil el día va en su renglón y la hora
                    con el campo en el siguiente; antes quedaba un «·» huérfano al final. */}
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-white/70 sm:text-[15px]">
                  <span className="basis-full xl:basis-auto">{diaLargo(proximo.cuando)}</span>
                  <span className="hidden text-white/30 xl:inline">·</span>
                  {/* 09/11/2026: hora y campo en un solo trozo: en el móvil el campo largo bajaba de renglón y dejaba «21:15 ·» colgando. */}
                  {/* 25/12/2026 (los tres jueces): sin hora confirmada (BeSoccer la deja a las 00:00), sólo el día; nunca «00:00». */}
                  <span>
                    {!/T00:00/.test(proximo.cuando) && horaCorta(proximo.cuando) && horaCorta(proximo.cuando) !== "00:00" ? (
                      <>
                        <span className="tabular-nums">{horaCorta(proximo.cuando)}</span>
                        <span className="mx-2 text-white/30">·</span>
                      </>
                    ) : null}
                    {proximo.lado === "casa"
                      ? "En casa"
                      : rival?.estadio
                        ? `Fuera · ${rival.estadio}${rival.ciudad ? `, ${rival.ciudad}` : ""}`
                        : "Fuera"}
                  </span>

                </p>

                {/* La chapa «en 5 días» pasa a cuenta atrás viva (02/11/2026):
                    el día de partido lo que se pregunta son las horas. */}
                <div className="mt-4">
                  <CuentaAtras cuando={proximo.cuando} />
                </div>
              </>
            ) : calendarioTarda && partidos.length === 0 ? (
              <>
                <h1 className="mt-1.5 text-[30px] font-bold leading-[1] tracking-[-0.03em] text-white sm:text-[38px]">
                  El calendario tarda en llegar
                </h1>

                <p className="mt-3 text-[14px] text-white/60">
                  No hemos podido leer el calendario de BeSoccer a tiempo.
                  Vuelve a pedirlo para ver el próximo partido.
                </p>

                <button
                  type="button"
                  onClick={reintentaCalendario}
                  className="mt-3 rounded-lg border border-[#D8B45A]/50 px-3 py-1.5 text-xs font-semibold text-[#F7D98B] transition hover:bg-[#D8B45A]/10"
                >
                  Reintentar
                </button>
              </>
            ) : (
              <>
                <h1 className="mt-1.5 text-[30px] font-bold leading-[1] tracking-[-0.03em] text-white sm:text-[38px]">
                  Sin partido a la vista
                </h1>

                <p className="mt-3 text-[14px] text-white/60">
                  El calendario de BeSoccer no tiene ninguno pendiente. Se
                  renueva cada noche desde el ordenador del club.
                </p>
              </>
            )}
          </div>
        </div>

        {/* ---------- La semana de trabajo ---------- */}

        {/* Mientras llega el calendario, el hueco de la semana ya está: sin él,
            los botones de abajo bajaban de golpe al cargar (Lighthouse medía
            un salto de 0,2 en la portada, 14/10/2026). */}
        {cargando && (
          <div aria-hidden className="mt-6">
            <div className="grid grid-cols-7 gap-1 pb-1 sm:gap-1.5">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i} className="h-[69px] min-w-0 animate-pulse rounded-xl border border-white/[0.08] bg-white/[0.03]" />
              ))}
            </div>
            <div className="mt-1.5 h-4" />
            <div className="mt-3 h-[33px]" />
          </div>
        )}

        {!cargando && semana.length > 0 && (
          <div className="mt-6">
            {/* Una sola fila aunque el micro tenga más de siete días (02/11/2026). Desde el 09/11/2026 cada día tiene un ancho mínimo legible: con 8-9 días en el móvil quedaban palillos; si no caben, la tira se desliza. */}
            {/* 27/11/2026 (jueces): con ocho o más días la tira se desliza en el móvil; el borde derecho se difumina para que se vea que sigue. */}
            <div
              ref={tiraRef}
              onScroll={(e) => setTiraDesplazada(e.currentTarget.scrollLeft > 4)}
              className={`relative -mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                semana.length > 7
                  ? tiraDesplazada
                    ? "[mask-image:linear-gradient(90deg,transparent,#000_10%,#000_86%,transparent)] sm:[mask-image:none]"
                    : "[mask-image:linear-gradient(90deg,#000_82%,transparent)] sm:[mask-image:none]"
                  : ""
              }`}
            >
            <div
              className="grid gap-1 pb-1 sm:gap-1.5"
              /* 16/11/2026 (fútbol): siete días caben siempre a 390 px, con el MD a la vista; sólo un micro de ocho o más se desliza. */
              style={{ gridTemplateColumns: `repeat(${semana.length}, minmax(${semana.length > 7 ? 40 : 0}px, 1fr))` }}
            >
              {semana.map((dia) => {
                const esHoy = dia.fecha === hoy;
                const esPartido = dia.md === 0;
                const pasado = dia.fecha < hoy;
                const libre = libres.has(dia.fecha);

                return (
                  <button
                    type="button"
                    onClick={() => setDiaAbierto({ fecha: dia.fecha, nombre: dia.nombre, rotulo: rotuloDe(dia) })}
                    key={dia.fecha}
                    data-dia={dia.fecha}
                    title={`${dia.nombre} ${Number(dia.fecha.slice(8, 10))} · ${rotuloDe(dia)}${
                      libre
                        ? delMicro
                          ? " · libre (del microciclo)"
                          : " · libre (propuesto)"
                        : esPartido
                          ? " · partido"
                          : ""
                    } · pincha para la sesión o un seguimiento`}
                    className={`portada-viva flex min-w-0 flex-col items-center rounded-xl border px-0 py-2 sm:px-1 ${
                      esHoy
                        ? "border-transparent shadow-[0_10px_24px_-12px_rgba(216,180,90,.9)]"
                        : esPartido
                          ? "border-[#D8B45A]/50 bg-[#D8B45A]/10"
                          : "portada-celda"
                    } ${pasado && !esHoy ? "opacity-45" : ""}`}
                    style={esHoy ? { background: ORO, color: "#0B0F14", borderRadius: 12 } : esPartido ? undefined : { borderRadius: 12 }}
                  >
                    <span
                      className={`whitespace-nowrap text-[12px] font-bold uppercase tracking-[-0.02em] sm:tracking-[0.1em] ${
                        esHoy ? "" : esPartido ? "text-[#F7D98B]" : "text-white/45"
                      }`}
                    >
                      {rotuloDe(dia)}
                    </span>

                    <span
                      className={`fuente-club mt-1 text-[20px] font-bold leading-none tabular-nums ${
                        esHoy ? "" : "text-white/85"
                      }`}
                    >
                      {Number(dia.fecha.slice(8, 10))}
                    </span>

                    {/* 18/11/2026 (ronda 23, fútbol): el día de la semana siempre,
                        también en los libres («SÁB · libre», no sólo «LIBRE»); el
                        «libre» va en su renglón para que quepan las siete casillas
                        a 390 px. Letra de 12 px como mínimo. */}
                    <span
                      className={`mt-1 whitespace-nowrap text-[12px] uppercase tracking-tight sm:tracking-normal ${esHoy ? "opacity-80" : "text-white/55"}`}
                    >
                      {dia.nombre.slice(0, 3)}
                      {libre ? <span className="sr-only"> · libre</span> : null}
                    </span>
                    {libre ? (
                      <span aria-hidden className={`whitespace-nowrap text-[12px] font-semibold lowercase ${esHoy ? "opacity-80" : "text-white/60"}`}>
                        libre
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            </div>

            {/* 05/12/2026 (análisis): la leyenda de la tira, en una línea. 17/12/2026 (estilo visual común): al ⓘ del microciclo, debajo. */}

            {/* 30/10/2026 (fútbol): el botón dice qué toca —«Hoy MD-1 ·
                Activación + ABP ofensivo»— con lo escrito en la hoja de
                registro. Sin sesión escrita no sale: el día se sigue
                abriendo pinchando su casilla. */}
            {/* 20/11/2026 (ronda 7, fútbol): el día de partido la hoja sólo dice «Competición»; ese chip no llevaba a ningún sitio nuevo y ya lo dicen la chapa «Hoy MD» y la casilla del MD. */}
            {diaDeHoy && sesionDeHoy.length > 0 && !sesionDeHoy.every((s) => /^s*competici[oó]ns*$/i.test(s)) && (
              <button
                type="button"
                onClick={() =>
                  setDiaAbierto({ fecha: diaDeHoy.fecha, nombre: diaDeHoy.nombre, rotulo: rotuloDe(diaDeHoy) })
                }
                title={`${/^MD-(\d+)$/.test(diaDeHoy.rotulo) ? `${diaDeHoy.rotulo}: ${diaDeHoy.rotulo.slice(3)} ${diaDeHoy.rotulo === "MD-1" ? "día" : "días"} antes del partido. ` : ""}${sesionDeHoy.join(" · ")}`}
                className="group mt-3 flex w-full max-w-full items-center justify-between gap-2 rounded-xl border border-[#D8B45A]/50 bg-[#D8B45A]/10 px-4 py-2.5 text-left text-[13px] font-semibold text-[#F7D98B] transition hover:-translate-y-0.5 hover:bg-[#D8B45A]/20 sm:inline-flex sm:w-auto"
              >
                {/* 07/11/2026 (fútbol): en escritorio, todos los contenidos del día (sin
                    «y 2 más»); en el móvil, el primero y cuántos quedan, en un renglón. */}
                {/* 11/11/2026 (fútbol): el contenido entero también en el móvil, sin «+2»; si no cabe, baja de renglón. */}
                <span className="min-w-0 break-words leading-snug">
                  {/* El día (MD-n) ya está en la etiqueta de la cabecera: aquí sólo la sesión. */}
                  {sesionDeHoy.join(" · ")}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            )}

            {diaAbierto &&
              createPortal(
                <DiaRapido
                  fecha={diaAbierto.fecha}
                  titulo={`${diaAbierto.nombre.charAt(0).toUpperCase()}${diaAbierto.nombre.slice(1)} ${Number(diaAbierto.fecha.slice(8, 10))}`}
                  rotulo={diaAbierto.rotulo}
                  onClose={() => setDiaAbierto(null)}
                />,
                document.body,
              )}

            {/* «Libre: sáb 10 y dom 11 · Último: Antequera CF 3-2 (V)». Los
                libres salen del microciclo escrito en la hoja; mientras no se
                escriba, se avisa de que son una propuesta. */}
            {/* El último resultado va junto a la racha (29/10/2026, experto de fútbol). */}
            {/* El estado del microciclo de un vistazo (02/11/2026): cuánto se
                ha recorrido de la semana, cuántas sesiones quedan y los libres. */}
            {(() => {
              const total = semana.length;
              const recorridos = hoy ? semana.filter((dia) => dia.fecha < hoy).length : 0;
              const posicion = Math.min(recorridos + 1, total);
              const quedan = semana.filter((dia) => dia.md > 0 && (!hoy || dia.fecha >= hoy) && !libres.has(dia.fecha)).length;
              const pct = total ? Math.round((posicion / total) * 100) : 0;

              return (
                <div className="mt-3">
                  {/* 17/12/2026 (estilo visual común): el rótulo con su cifra y, al ⓘ, la leyenda MD y lo que queda de semana. */}
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px]">
                    <span className="font-mono font-semibold uppercase tracking-[0.18em] text-white/65">
                      Microciclo · día {posicion} de {total}
                    </span>
                    <InfoTip etiqueta="Cómo se lee la semana">
                      <span className="block">MD = día de partido (MD-2, dos días antes; MD+1, el día después). Toca un día de la tira para abrir su sesión o un seguimiento.</span>
                      <span className="mt-1.5 block">
                        {quedan > 0 ? `${quedan} ${quedan === 1 ? "sesión" : "sesiones"} por delante` : "Semana de partido"}
                        {conTarea !== null && libresEnTexto ? ` · libre ${libresEnTexto}` : ""}.
                      </span>
                    </InfoTip>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={posicion} aria-label="Avance del microciclo">
                    <div
                      className="portada-llena h-full rounded-full"
                      style={{ width: `${pct}%`, background: "linear-gradient(90deg, #C8A96B, #F7D98B)" }}
                    />
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ---------- Lo que se prepara para ese partido ---------- */}

        {/* Móvil: el azul ocupa la fila y debajo los otros tres en una sola fila (29/10/2026, fútbol). El hueco para el botón flotante lo da ya la portada entera (30/10/2026). Igual en tableta y portátil (02/11/2026): en fila suelta la «Pizarra táctica» se quedaba sola en otra línea. */}
        {/* 09/11/2026: fuera son cuatro accesos; en el móvil, dos por fila («Desplazamiento» no cabía en un cuarto de pantalla). */}
        {/* 18/11/2026 (ronda 22, análisis): el azul solo; el resto de accesos del partido van en UNA botonera con los del rival (debajo), sin destinos repetidos. */}
        {/* 17/12/2026 (estilo visual común): el único botón en oro de la portada, a su ancho (no a todo el ancho). */}
        <div className="mt-6 flex">
          <Link
            href={enlacePlantilla}
            title={nombreRival ? `La plantilla de ${nombreRival}` : undefined}
            onClick={() => trackModuleVisit("/rivals")}
            /* 20/11/2026 (ronda 7, fútbol): en oro, la paleta del club (el azul rompía el oro y blanco). */
            className="group inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-5 py-3 text-[15px] font-semibold sm:w-auto shadow-[0_14px_30px_-16px_rgba(216,180,90,.9)] transition-all duration-300 hover:-translate-y-0.5 hover:brightness-105"
            style={{ background: "linear-gradient(90deg, #D8B45A, #C8A96B)", color: "#0B0F14", borderRadius: 16 }}
          >
            <Users className="h-[17px] w-[17px]" />
            Ficha del rival
            <ChevronRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        {/*
          Lo que ya se sabe del rival, en una línea. Sólo van las pantallas
          que saben abrirse con el rival puesto: el área no lee nada de la URL
          y aquí sería un enlace más del menú. Duelos e individual se abren
          por `?equipo=` desde el 26/10/2026.
        */}
        {/*
          Una sola línea de accesos (29/10/2026, experto de fútbol): lo de hoy
          primero y después lo del rival, sin repetir nada de los botones de
          arriba ni de lo de hoy.
        */}
        {(() => {
          /*
          | Un solo enlace por destino (30/10/2026): se compara la pantalla, no el
          | rótulo. «PDF y vídeo ABP por jugador» (Hoy) y «Pizarra ABP» (Del
          | rival) llevaban los dos a /abp-pizarra.
          */
          /* 18/11/2026 (ronda 22): sólo la plantilla queda fuera (es el botón azul); el plan, el microciclo ABP, la pizarra y el viaje entran en la misma botonera. */
          const enBotones = new Set(["/rivals"]);

          const deHoy = (hoyToca?.atajos ?? []).filter((atajo) => !enBotones.has(modulo(atajo.href)));

          const yaHoy = new Set(deHoy.map((atajo) => modulo(atajo.href)));

          const delRival: { href: string; texto: string; title?: string; alPulsar?: () => void }[] = proximo
            ? [
                { href: conRival("/match-preparation"), texto: "Plan de partido", title: `El plan de partido contra ${nombreRival}` },
                /* El microciclo ABP no se abre por rival: es la semana entera y él sabe qué partido viene. */
                { href: "/abp-microciclo", texto: "Microciclo ABP", title: "Qué se trabaja cada día a balón parado" },
                /* La pizarra, a pantalla completa desde el primer clic (el navegador sólo la concede con el gesto). */
                {
                  href: "/pizarra-tactica?once=1",
                  texto: "Pizarra táctica",
                  title: "Abre la pizarra táctica a pantalla completa, con los dos onces puestos en 4-2-3-1",
                  alPulsar: pantallaCompletaAlNavegar,
                },
                ...(proximo.lado === "fuera" ? [{ href: "/desplazamiento", texto: "Desplazamiento", title: "El viaje y el horario del desplazamiento" }] : []),
                { href: conRival("/scout-rival-collective"), texto: "Cómo juega", title: `El informe colectivo de ${nombreRival}` },
                { href: conEquipo("/scout-rival-abp"), texto: "Su balón parado", title: `El balón parado de ${nombreRival}, a favor y en contra` },
                { href: conRival("/abp-pizarra"), texto: "Pizarra ABP", title: `Las diapositivas de balón parado del partido contra ${nombreRival}` },
                { href: conAmbos("/duelos"), texto: "Duelos", title: `Nuestro once contra el de ${nombreRival}, puesto a puesto` },
                /* 20/11/2026 (ronda 4, fútbol): fuera «Sus jugadores»; repetía la plantilla del rival (el botón azul). */
                /* Antes, un botón suelto al pie de la portada sin contexto (30/10/2026). */
                ...(admin ? [{ href: "/coding?ambito=rival", texto: "Coding", title: `Marcar y cortar los clips de ${nombreRival}` }] : []),
              ]
                .filter((atajo) => !yaHoy.has(modulo(atajo.href)) && !enBotones.has(modulo(atajo.href)))
                /* 20/11/2026 (ronda 4, fútbol): con el ABP del día ya arriba, el microciclo de ABP no compite con él. */
                .filter((atajo) => !(yaHoy.has("/abp-pizarra") && modulo(atajo.href) === "/abp-microciclo"))
                /* 14/12/2026 (fútbol): con los vídeos del rival en su tarjeta, «Su balón parado» ya está allí (dos botones con el mismo nombre). */
                .filter((atajo) => !(videosEnPanel && modulo(atajo.href) === "/scout-rival-abp"))
                /* Y en el orden de la semana (MD-4 → MD): lo que se prepara antes, antes. */
                .sort((a, b) => (ORDEN_MD[modulo(a.href)] ?? 9) - (ORDEN_MD[modulo(b.href)] ?? 9))
            : [];

          if (!deHoy.length && !delRival.length && !nombreRival) return null;

          /*
          | Dos filas con rótulo y en chips (30/10/2026, marketing y análisis):
          | «Hoy» y «Del rival». Con puntos medios, en el móvil el «·» quedaba
          | huérfano al principio de línea y los enlaces se apiñaban.
          */
          /* En el móvil, una fila que se desliza (02/11/2026): la rejilla de dos por fila alargaba la portada y se veía tosca. */
          /* 16/11/2026 (rediseño): cada grupo con su rótulo encima y sus accesos en rejilla (dos por fila en el móvil, tres o cuatro en ancho). */
          /*
          | 17/12/2026 (estilo visual común, los tres jueces: «6 atajos en la
          | misma tarjeta»): dos a la vista (lo de hoy, primero) y el resto en un
          | menú «Más ▾»; ninguno se pierde.
          */
          const fila = (rotulo: ReactNode, atajos: { href: string; texto: string; title?: string; hoy?: boolean; alPulsar?: () => void }[]) => {
            const vista = atajos.slice(0, 2);
            const resto = atajos.slice(2);
            return (
              <div className="min-w-0">
                <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/65">{rotulo}</p>
                <div className="grid grid-cols-1 items-stretch gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                  {vista.map((atajo) => (
                    <Atajo key={atajo.texto} href={atajo.href} texto={atajo.texto} title={atajo.title} hoy={atajo.hoy} alPulsar={atajo.alPulsar} />
                  ))}
                  {resto.length ? (
                    <Desplegable etiqueta={`${resto.length} accesos más para preparar el partido`} boton={<span className="px-1"><span className="sm:hidden">{resto.length} accesos más </span><span className="hidden sm:inline">Más </span>▾</span>} className="h-full min-h-[44px] w-full sm:w-auto" ancho={260}>
                      {(cierra) => (
                        <ul className="grid gap-0.5">
                          {resto.map((atajo) => (
                            <li key={atajo.texto}>
                              <Link
                                href={atajo.href}
                                title={atajo.title}
                                role="menuitem"
                                onClick={() => {
                                  trackModuleVisit(modulo(atajo.href));
                                  atajo.alPulsar?.();
                                  cierra();
                                }}
                                className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] font-medium text-white/85 hover:bg-white/[0.06] hover:text-white"
                              >
                                {atajo.texto}
                                <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </Desplegable>
                  ) : null}
                </div>
              </div>
            );
          };

          /*
          | 10/11/2026 (marketing): en el móvil, «Hoy» y «Del rival» en UNA fila
          | que se desliza, con los rótulos dentro y un fundido (máscara, sin color: vale en modo día) a la derecha que
          | dice que sigue (el corte sin aviso de «Individual» del 05/11 era por
          | no tenerlo). Ahorra dos o tres renglones del héroe. En tableta y
          | escritorio, las dos filas de siempre.
          */
          /*
          | 11/11/2026 (fútbol y marketing): fuera la fila que se deslizaba en
          | el móvil —a 390 px cortaba «Del rival» en el borde—. Dos filas que
          | bajan de renglón en todos los tamaños, cada una con un rótulo que
          | dice para qué es.
          */
          return (
            <div className="mt-5 space-y-4">
              {/* 16/11/2026 (los tres jueces): el rival en vídeo, lo primero de la fila del rival y con su propio rótulo; lo que el cuerpo técnico busca el lunes. */}
              {/* 17/11/2026: de MD-4 a MD-1 el vídeo del rival va en su tarjeta oscura, junto a sus cifras (una sola vez). */}
              {nombreRival && !semanaDelRival && !videosEnPanel ? <VideosDelRival key={nombreRival} rival={nombreRival} /> : null}

              {/*
                17/11/2026 (fútbol): «Hoy toca» y «Más del rival» eran dos
                rejillas; ahora una sola, con lo de hoy primero y marcado en oro.
              */}
              {deHoy.length + delRival.length > 0 &&
                fila(
                  hoyToca && deHoy.length > 0 ? (
                    /* 14/12/2026 (fútbol): en MD+1 y MD+2 lo de hoy es corregir la semana con el post, no preparar. */
                    hoyToca.rotulo.startsWith("MD+") && anterior ? (
                      <>
                        Corregir la semana · <span style={{ color: "var(--rmcf-gold-ink)" }}>post del {anterior.rival} ({hoyToca.rotulo})</span>
                      </>
                    ) : (
                      <>
                        Preparar el partido · <span style={{ color: "var(--rmcf-gold-ink)" }}>lo de hoy ({hoyToca.rotulo}), primero</span>
                      </>
                    )
                  ) : (
                    "Preparar el partido"
                  ),
                  /* 20/11/2026 (ronda 4, fútbol): seis accesos como mucho; lo de hoy, primero. */
                  /* 17/12/2026: dos a la vista y el resto en «Más ▾» (ya no se corta en seis). */
                  [...deHoy.map((a) => ({ ...a, hoy: true })), ...delRival],
                )}
            </div>
          );
        })()}
      </div>

      {/* ---------- Cómo vamos: racha y clasificación ---------- */}

      {/* 16/11/2026 (rediseño): racha y tabla en dos tarjetas iguales, cada cifra grande con su base debajo. */}
      <div className="order-3 grid min-w-0 gap-2 sm:grid-cols-2 xl:order-none">
        <Racha ultimos={ultimos} cargando={cargando} />

        <Clasificacion informe={informe} jugados={jugadosCalendario} />

        {junto ? <div className="min-w-0 sm:col-span-2">{junto}</div> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

/** Los dos escudos, con el «vs» entre medias: nosotros siempre a la izquierda. */
function Escudos({
  proximo,
  escudoRival,
  cargando,
}: {
  proximo: PartidoNuestro | null;
  escudoRival?: string;
  cargando: boolean;
}) {
  /*
  | 05/12/2026 (análisis y fútbol): sin escudo en la jornada salía una «R»
  | suelta (la de «Real Jaén»). Ahora se busca en la tabla de escudos de la
  | categoría y, si tampoco está, van las iniciales del club («RJ»).
  */
  const escudoDe = useEscudoDe();
  const rival = proximo?.rival ?? "";
  const escudo = escudoRival || (rival ? escudoDe(rival) ?? undefined : undefined);
  const iniciales = rival
    .split(/\s+/)
    .filter((p) => p && !/^(de|del|la|el|y|c\.?f\.?|c\.?d\.?|u\.?d\.?|s\.?d\.?|f\.?c\.?|club)$/i.test(p))
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");

  return (
    <div className="flex shrink-0 items-center gap-3">
      <span className="flex h-[72px] w-[72px] items-center justify-center rounded-2xl border border-[#D8B45A]/30 bg-white/[0.04] shadow-[0_0_56px_rgba(216,180,90,0.22)] sm:h-[96px] sm:w-[96px]">
        <Image src="/logo.png" alt="Real Madrid Castilla" width={48} height={48} priority />
      </span>

      <span className="text-[12px] font-bold uppercase tracking-[0.3em] text-white/45">
        vs
      </span>

      <span className="flex h-[72px] w-[72px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] sm:h-[96px] sm:w-[96px]">
        {cargando ? (
          <span className="h-12 w-12 animate-pulse rounded-full bg-white/10" />
        ) : escudo ? (
          <EscudoEquipo
            nombre={rival || "?"}
            escudo={escudo}
            lado={52}
            className="!border-0 !bg-transparent text-[22px]"
          />
        ) : (
          <span aria-hidden className="fuente-club text-[26px] font-bold tracking-wide text-white/70">
            {iniciales || "?"}
          </span>
        )}
      </span>
    </div>
  );
}

/** El módulo que se cuenta en el acceso rápido es la ruta, sin el rival. */
const modulo = (href: string) => href.split("?")[0];

/* En qué día de la semana se usa cada pantalla (20/11/2026, ronda 4): ordena la botonera. */
const ORDEN_MD: Record<string, number> = {
  "/scout-rival-collective": 1,
  "/scout-rival-abp": 2,
  "/abp-microciclo": 3,
  "/duelos": 4,
  "/match-preparation": 5,
  "/abp-pizarra": 6,
  "/pizarra-tactica": 7,
  "/desplazamiento": 8,
};

/**
 * Un acceso de la lista «Hoy toca» / «Más del rival» (16/11/2026, rediseño):
 * una fila con su flecha en vez de una píldora suelta; en el móvil, dos por
 * fila, y se lee como una lista, no como una nube de chapas.
 */
function Atajo({ href, texto, title, hoy = false, alPulsar }: { href: string; texto: string; title?: string; hoy?: boolean; alPulsar?: () => void }) {
  return (
    <Link
      href={href}
      title={title}
      onClick={() => {
        trackModuleVisit(modulo(href));
        alPulsar?.();
      }}
      className={`portada-celda portada-viva group flex min-h-[44px] min-w-0 items-center justify-between gap-2 px-3 py-2 text-[13.5px] leading-tight text-white/85 ${hoy ? "font-semibold" : "font-medium"}`}
      style={hoy ? { borderRadius: 12, boxShadow: "inset 3px 0 0 #D8B45A" } : { borderRadius: 12 }}
    >
      <span className="min-w-0 break-words">{texto}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/40 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/**
 * Los últimos resultados, como se leen en cualquier clasificación: una ficha
 * por partido con el marcador debajo. Desde el 16/11/2026, en su tarjeta
 * (rediseño), con el último partido como base debajo.
 *
 * 17/11/2026 (ronda 20, los tres jueces): cada ficha abre el análisis de ESE
 * partido (Análisis de datos → El partido, con el partido de Opta ya elegido
 * por la fecha). Si Opta no lo tiene, la ficha no es enlace. El histórico
 * sigue a un toque en el icono de la cabecera.
 */
function Racha({ ultimos, cargando }: { ultimos: PartidoNuestro[]; cargando: boolean }) {
  const { opta } = useOptaLigero();

  /* El id de Opta de cada partido nuestro, por el día. */
  const idPorDia = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of opta?.partidos ?? []) {
      if (f.teamId !== CASTILLA_OPTA) continue;
      const dia = String(f.fecha ?? "").slice(0, 10);
      const id = String(f.partido ?? "");
      if (dia && id) m.set(dia, id);
    }
    return m;
  }, [opta]);

  /* Sin partidos jugados no hay racha que enseñar. */
  if (!cargando && ultimos.length === 0) return null;

  /*
  | 17/12/2026 (estilo visual común, los tres jueces: «letra diminuta, 1-0 F,
  | 0-2 C…»): la cifra protagonista (puntos de los 15 posibles), un micrográfico
  | con la diferencia de goles de cada partido (verde ganó, naranja perdió) y
  | cada resultado en una pastilla legible que abre su análisis. La leyenda
  | (C/F, del antiguo al reciente), al ⓘ.
  */
  const conMarcador = ultimos.filter((p) => p.golesFavor !== null && p.golesContra !== null);
  const puntos = conMarcador.reduce((s, p) => {
    const signo = signoResultado(p.golesFavor, p.golesContra);
    return s + (signo === "V" ? 3 : signo === "E" ? 1 : 0);
  }, 0);

  /*
  | 24/12/2026 (analista: «o se pinta mal o no se entiende»): la tira de
  | letras V/E/D pegadas a C/F, sin rival y del antiguo al reciente, con un
  | micrográfico de diferencia de goles, no se leía. Ahora es una lista como la
  | de cualquier web de resultados: el más reciente arriba, una fila por
  | partido con Ganó/Empató/Perdió en color, jornada, rival, casa o fuera y el
  | marcador. Cada fila abre su análisis si Opta lo tiene.
  */
  const recientes = [...ultimos].reverse();
  const cuenta = { V: 0, E: 0, D: 0 } as Record<string, number>;
  for (const p of conMarcador) {
    const sg = signoResultado(p.golesFavor, p.golesContra);
    if (sg) cuenta[sg] += 1;
  }
  const resumen = [cuenta.V ? `${cuenta.V} ${cuenta.V === 1 ? "victoria" : "victorias"}` : "", cuenta.E ? `${cuenta.E} ${cuenta.E === 1 ? "empate" : "empates"}` : "", cuenta.D ? `${cuenta.D} ${cuenta.D === 1 ? "derrota" : "derrotas"}` : ""].filter(Boolean).join(" · ");

  return (
    <div id="castilla-ultimos" className="portada-celda flex min-w-0 flex-col gap-2 p-4">
      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1">
          {/* 25/12/2026 (análisis y marketing): a 390 px se cortaba en «ÚLTIMOS 5 P…»; ahora baja de renglón si no cabe. */}
          <span className="min-w-0 font-mono text-[10px] font-bold uppercase leading-snug tracking-[0.2em] text-white/55">
            Castilla · últimos {ultimos.length || 5} partidos
          </span>
          <InfoTip etiqueta="Cómo se lee">
            El más reciente arriba. Puntos sacados de los posibles (3 por victoria, 1 por empate). Bajo cada rival, la jornada, dónde se jugó y el día. Calendario de BeSoccer; si aún no tiene el marcador de un partido ya jugado, va el de Opta. Toca un partido para abrir su análisis; el reloj, el histórico de competición.
          </InfoTip>
        </span>
        <Link
          href="/collective_history"
          onClick={() => trackModuleVisit("/collective_history")}
          title="Histórico de competición"
          aria-label="Histórico de competición"
          className="-m-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/40 transition-colors hover:text-[#D8B45A]"
        >
          <History className="h-4 w-4" />
        </Link>
      </span>

      {cargando ? (
        <span className="h-10 w-40 animate-pulse rounded bg-white/10" />
      ) : (
        <span className="flex flex-col gap-0.5">
          <span className="flex items-baseline gap-1.5">
            <span className="font-mono text-4xl font-bold leading-none tabular-nums tracking-tight text-white">{puntos}</span>
            <span className="text-sm text-white/60">{`de ${conMarcador.length * 3} puntos`}</span>
          </span>
          {resumen && <span className="text-[12px] text-white/60">{resumen}</span>}
          {/* 25/12/2026: los goles de esos partidos, que dicen si la racha es de aguantar o de marcar. */}
          {conMarcador.length > 0 && (
            <span className="text-[12px] tabular-nums text-white/60">
              {(() => {
                const favor = conMarcador.reduce((n, p) => n + (p.golesFavor ?? 0), 0);
                const contra = conMarcador.reduce((n, p) => n + (p.golesContra ?? 0), 0);
                return `${favor} ${favor === 1 ? "gol" : "goles"} a favor y ${contra} en contra`;
              })()}
            </span>
          )}
        </span>
      )}

      <ul className="flex flex-col gap-1">
        {cargando
          ? Array.from({ length: 5 }, (_, i) => <li key={i} className="h-11 animate-pulse rounded-lg bg-white/10" />)
          : recientes.map((partido) => {
              const signo = signoResultado(partido.golesFavor, partido.golesContra);
              const color = signo === "V" ? ESTADO.bien : signo === "D" ? ESTADO.alto : ESTADO.neutro;
              const palabra = signo === "V" ? "Ganó" : signo === "D" ? "Perdió" : signo === "E" ? "Empató" : "—";
              const id = idPorDia.get(partido.cuando.slice(0, 10));
              const marcador = partido.golesFavor !== null && partido.golesContra !== null ? `${partido.golesFavor}-${partido.golesContra}` : "–";
              const titulo = `J${partido.jornada} · ${partido.lado === "casa" ? "en casa con " : "en "}${partido.rival} · ${marcador}`;
              const dia = diaDeLaFila(partido.cuando);

              const fila = (
                <>
                  <span className="w-[54px] shrink-0 rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold" style={{ color, background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
                    {palabra}
                  </span>
                  <EscudoDeTira nombre={partido.rival} lado={18} />
                  {/* 25/12/2026 (análisis y marketing): a 390 px el rival salía «Hues…», «Maja…». El nombre tiene ya su renglón entero y debajo, pequeño, la jornada, casa o fuera y el día. */}
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-[13px] font-semibold text-white/90">{nombreCorto(partido.rival)}</span>
                    <span className="truncate text-[11px] text-white/55">
                      J{partido.jornada} · {partido.lado === "casa" ? "en casa" : "fuera"}
                      {/* 25/12/2026 (ronda 2, marketing: «dom 20 …» cortado a 390 px): el día de la semana sólo desde 640 px. */}
                      {dia ? (
                        <>
                          {" · "}
                          <span className="hidden sm:inline">{dia.semana} </span>
                          {dia.fecha}
                        </>
                      ) : null}
                    </span>
                  </span>
                  <span className="w-10 shrink-0 text-right font-mono text-[15px] font-bold tabular-nums text-white">{marcador}</span>
                </>
              );
              const clase = "flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-1.5 py-1";

              return (
                <li key={`${partido.jornada}-${partido.cuando}`}>
                  {id ? (
                    <Link
                      href={`/data-analisis?area=directo&partido=${encodeURIComponent(id)}`}
                      onClick={() => trackModuleVisit("/data-analisis")}
                      title={`${titulo} · su análisis`}
                      aria-label={`${titulo}: abrir su análisis`}
                      className={`${clase} transition-colors hover:bg-white/5`}
                    >
                      {fila}
                    </Link>
                  ) : (
                    <span title={titulo} className={clase}>
                      {fila}
                    </span>
                  )}
                </li>
              );
            })}
      </ul>
    </div>
  );
}

/** «dom» + «20 dic», el día de cada fila de la racha (la fecha de BeSoccer ya es la de Madrid). */
function diaDeLaFila(cuando: string): { semana: string; fecha: string } | null {
  const f = cuando.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return null;
  const d = new Date(`${f}T12:00:00Z`);
  const semana = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getUTCDay()];
  const mes = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][d.getUTCMonth()];
  return { semana, fecha: `${d.getUTCDate()} ${mes}` };
}

/** Nuestra fila de la tabla, en su tarjeta: el puesto en grande y la base debajo. Lleva al equipo de un vistazo. */
function Clasificacion({ informe, jugados = 0 }: { informe: RespuestaPortada | null; jugados?: number }) {
  const fila = informe?.clasificacion ?? null;

  /* Con la lectura hecha y sin fila nuestra no hay nada que decir. */
  if (informe !== null && !fila) return null;

  const pj = fila ? fila.ganados + fila.empatados + fila.perdidos : 0;

  /* 27/12/2026 (fútbol): la tarjeta quedaba medio vacía; los puestos vecinos con
     sus puntos salen de la misma tabla de BeSoccer que ya trae la portada (la
     fila `liga` de cada equipo del informe). Sólo si hay al menos dos vecinos. */
  const vecinos = (() => {
    if (!fila || !informe) return [];
    const porPuesto = new Map<number, { nombre: string; puntos: number; nuestro: boolean }>();
    for (const eq of informe.equipos) {
      if (!eq.liga || /castilla/i.test(`${eq.nombre} ${eq.nombreLargo}`)) continue;
      if (Math.abs(eq.liga.puesto - fila.puesto) <= 2 && !porPuesto.has(eq.liga.puesto)) {
        porPuesto.set(eq.liga.puesto, { nombre: eq.nombre || eq.nombreLargo, puntos: eq.liga.puntos, nuestro: false });
      }
    }
    if (porPuesto.size < 2) return [];
    porPuesto.set(fila.puesto, { nombre: "Castilla", puntos: fila.puntos, nuestro: true });
    return [...porPuesto.entries()].sort((a, b) => a[0] - b[0]).map(([puesto, v]) => ({ puesto, ...v }));
  })();

  return (
    <Link
      href={`/data-analisis?area=equipo&equipo=${encodeURIComponent("Real Madrid Castilla")}`}
      onClick={() => {
        /* 17/11/2026 (ronda 21): abría con el próximo rival aunque el título promete el Castilla. */
        ponEquipoElegido("Real Madrid Castilla");
        trackModuleVisit("/data-analisis");
      }}
      className="portada-celda portada-viva group flex min-w-0 flex-col gap-2 p-4"
      title="El Castilla de un vistazo, en Data Análisis"
    >
      <span className="flex items-center justify-between gap-2">
        {/* 17/12/2026 (estilo visual común): como un Heroe del kit; la fuente, al pasar el ratón. */}
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55" title="Clasificación de BeSoccer y Opta">
          Liga
        </span>
        <Trophy className="h-4 w-4 shrink-0 text-white/40 transition-colors group-hover:text-[#D8B45A]" />
      </span>

      {informe === null ? (
        <span className="h-10 w-40 animate-pulse rounded bg-white/10" />
      ) : fila ? (
        <>
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-4xl font-bold leading-none tabular-nums tracking-tight text-white">{fila.puesto}.º</span>
            <span className="font-mono text-sm text-white/55">de {fila.deCuantos}</span>
            <span className="ml-auto font-mono text-sm tabular-nums text-white/60">
              <span className="text-2xl font-bold text-white">{fila.puntos}</span> pts
            </span>
          </span>

          {/* La base pegada a la cifra: partidos, balance y goles. */}
          <span className="flex flex-wrap items-center gap-1">
            <Pastilla color={ESTADO.bien}>{`${fila.ganados} V`}</Pastilla>
            <Pastilla color={ESTADO.neutro}>{`${fila.empatados} E`}</Pastilla>
            <Pastilla color={ESTADO.alto}>{`${fila.perdidos} D`}</Pastilla>
          </span>
          <span className="text-[12px] leading-snug tabular-nums text-white/60">
            {pj} partidos · goles {fila.favor} a favor y {fila.contra} en contra
          </span>

          {vecinos.length > 0 && (
            <ul className="mt-1 space-y-0.5 border-t border-white/10 pt-2" aria-label="Puestos vecinos">
              {vecinos.map((v) => (
                <li
                  key={v.puesto}
                  className={`flex items-baseline gap-2 text-[12px] tabular-nums ${v.nuestro ? "font-bold text-white" : "text-white/60"}`}
                >
                  <span className="w-7 shrink-0 font-mono">{v.puesto}.º</span>
                  <span className="min-w-0 flex-1 truncate">{v.nombre}</span>
                  <span className="shrink-0 font-mono">{v.puntos} pts</span>
                  <span className="w-9 shrink-0 text-right font-mono text-white/45">
                    {v.nuestro ? "" : `${v.puntos - fila.puntos > 0 ? "+" : ""}${v.puntos - fila.puntos}`}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Si el calendario ya tiene más partidos jugados que la tabla, se dice (expertos: 11 frente a 12 confundía). */}
          {jugados > pj && (
            <span className="text-[12px] font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
              La tabla aún no está al día: cuenta {pj} de nuestros {jugados} partidos
            </span>
          )}
        </>
      ) : null}
    </Link>
  );
}

export default ProximoPartido;
