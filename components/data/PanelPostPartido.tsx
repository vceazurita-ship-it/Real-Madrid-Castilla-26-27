"use client";

/**
 * POST DEL PARTIDO (10/11/2026): la puerta con la que se abre Data análisis.
 *
 * Contesta «¿qué pasó y por qué?» del último partido del Castilla —o del que
 * se elija— con UN SOLO selector que manda sobre todo lo de abajo:
 *
 *   1. El cara a cara de las cifras, el momentum por tramos y los remates de
 *      los dos (Opta: `CaraACara`, `Momentum`, `MapaRemates` del área Opta).
 *   2. «Partido en el campo» de Wyscout (`PanelCampograma`, con el partido
 *      fijado): cada momento sobre el campo y lo que solemos hacer.
 *   3. Las fases acción a acción de Opta (`Fases`, sólo ese partido).
 *   4. Los laboratorios de robos, pérdidas y faltas abiertos en ese partido,
 *      y al pie, el microciclo.
 *
 * Las piezas se importan, no se copian. El partido se ata entre las dos
 * fuentes en `lib/post-partido.ts` (rival + fecha más cercana, ≤ 4 días). Si
 * una fuente aún no lo tiene, su bloque no se pinta y arriba lo dice.
 *
 * Los documentos pesados de Opta (remates ≈ 3 MB, acciones del Castilla
 * ≈ 3 MB, momento ≈ 1 MB) se piden sólo al montar esta puerta y se
 * comparten entre las piezas (`hooks/useDocsOpta.ts`).
 */

import { useVideoPartes } from "@/components/data/VideoTramo";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChevronDown, ClipboardList, Film, Footprints, Goal, Hourglass, LayoutGrid, Loader2, Mountain, ShieldAlert, Swords, Timer, Trophy, Users, Video } from "lucide-react";
import { leeEventos } from "@/lib/opta-directo-mapas";
import { minutoEje } from "@/lib/opta-relieve";
import { NO_ES_ACCION, retrato, territorioRetrato } from "@/lib/opta-retrato";
import { fraseCampoPisado, nombreCorto, territorioEntre } from "@/lib/partido-frases";
import { Desplegable, InfoTip } from "@/components/ui/kit";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { AccesosVideo } from "@/components/video-partido/AccesosVideo";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { ClavesDelPartido, fichaJugador, pc, useLaboratorioDelPartido, type CifrasLaboratorio } from "@/components/data/ClavesDelPartido";
import { ORO, PEOR } from "@/components/data/graficas";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { GolesDeSeguido } from "@/app/opta/_piezas/GolesDeSeguido";
import { useAsoma } from "@/hooks/useAsoma";

import { CaraACara } from "@/app/opta/_piezas/FichaPartido";
import { Fases } from "@/app/opta/_piezas/Fases";
import { Momentum } from "@/app/opta/_piezas/Momentum";
import { MapaRemates, type RefRemates } from "@/app/opta/_piezas/Remates";
import { Botonera, Elegir } from "@/app/opta/_piezas/comun";
import { dec, nombreDe, useAcciones, useRemates } from "@/app/opta/_piezas/eventos";
import { enArea, esProgresivo, SITUACION, type Remate } from "@/lib/opta-eventos";
import { recargaOpta, useOpta, type DatosOpta } from "@/app/opta/_piezas/useOpta";
import { PanelCampograma } from "@/components/data/PanelCampograma";
import { CampoOpta } from "@/components/data/CampoOpta";
import { RelievePartido } from "@/components/data/RelievePartido";
import { useAdmin } from "@/hooks/useAdmin";
import { aObjetos } from "@/lib/opta";
import { useCalendarioCastilla } from "@/components/data/SelloJornada";
import { EstadoError, Hueso } from "@/components/ui/estados";
import { SelloFuente } from "@/components/ui/SelloFuente";
import { alcanceDeFechas, partidoDeFecha } from "@/lib/data-analisis/alcance";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { temporadaDe } from "@/lib/data-analisis/metricas";
import { CASTILLA_OPTA } from "@/lib/opta";
import { fechaCorta, NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { CASTILLA_WYSCOUT, castillaWyscout, emparejaPartidos, enlaceConPartido, temporadaVigente, type PartidoPost } from "@/lib/post-partido";
import { partidoEnlazado, usePartidoDeLaUrl } from "@/lib/partido-enlazado";
import { useEtiquetadoEnVideo } from "@/hooks/useEtiquetadoEnVideo";
import { ZonasRemateRival } from "@/components/data/ZonasRemateRival";
import { MinutoPartido, nombreTramo, tramoEnFrase, type Tramo } from "@/components/data/MinutoPartido";
import {
  AvisoWyscoutTramo,
  escribeTramoEnUrl,
  lecturaDelTramo,
  marcadorDelCampo,
  nombresDelMinutaje,
  SelloPartidoEntero,
  SelloTramo,
  urlsTramoEnOpta,
  segmentosTramo,
  useConDirecto,
  useDatosDelTramo,
  useDocDirecto,
  useTramo,
  type DocDirecto,
} from "@/components/data/TramoOpta";
import { BASE_TRAMO, minutajeDe, type Minutaje } from "@/lib/data-analisis/minuto-a-minuto";
import { relojDeT, type DocPartido } from "@/lib/sala/modelo";

import { Entrenar } from "@/components/ui/textos-analisis";
/**
 * QUÉ TOCA EN EL MICROCICLO (16/11/2026, expertos, ronda 17): una o dos
 * órdenes atadas a una cifra del cara a cara, sólo cuando la diferencia es
 * clara. Sin ninguna clara, no se escribe nada y quedan los enlaces.
 */
type OrdenMicro = {
  id: "aereo" | "centros" | "ocasiones" | "finalizacion" | "area" | "presion" | "pase";
  texto: string;
  /** 18/11/2026 (ronda 22): la cifra del partido contra su referencia, dibujada en la propia tarea. */
  grafico: { rotulo: string; valor: number; media: number | null; partidos: number; porcentaje: boolean; menosEsMejor: boolean } | null;
};

function ordenesMicro(datos: DatosOpta | null, partido: string, rival: string): OrdenMicro[] {
  if (!datos) return [];
  const filas = datos.partidos.filter((f) => String(f.partido ?? "") === partido);
  const nos = filas.find((f) => f.teamId === CASTILLA_OPTA);
  const ellos = filas.find((f) => f.teamId !== CASTILLA_OPTA);
  if (!nos || !ellos) return [];
  const num = (f: (typeof filas)[number], k: string) => {
    const v = f[k];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const pct = (v: number | null) => (v == null ? null : v <= 1 ? v * 100 : v);
  const coma = (v: number) => v.toFixed(1).replace(".", ",");
  const ordenes: OrdenMicro[] = [];
  /* La misma media para el texto y para el dibujo: la de los otros partidos del Castilla en Opta. */
  const mediaDe = (vs: (number | null)[]) => {
    const ok = vs.filter((v): v is number => v != null);
    return { media: ok.length >= 3 ? ok.reduce((a, b) => a + b, 0) / ok.length : null, n: ok.length };
  };
  const delRival = (k: string) =>
    datos.partidos
      .filter((f) => f.teamId !== CASTILLA_OPTA && String(f.partido ?? "") !== partido && datos.partidos.some((g) => g.teamId === CASTILLA_OPTA && g.partido === f.partido))
      .map((f) => num(f, k));

  /*
  | 07/12/2026 (jueces, fútbol): la tarea se ata a la cifra que MÁS se aleja de
  | su media (en el sentido malo). Una cifra a menos de un 5 % de la media no
  | propone tarea: se proponía defensa del área con el xG concedido (1,0) igual
  | a la media (1,0). `desvio` ordena las candidatas; sin media, va detrás.
  */
  const lejos = (valor: number, media: number | null, peorSiAlto: boolean) =>
    media == null || media <= 0 ? 0 : (peorSiAlto ? valor - media : media - valor) / media;
  const candidatas: (OrdenMicro & { desvio: number })[] = [];
  const aereoNos = pct(num(nos, "Aerial%"));
  if (aereoNos != null && aereoNos < 45) {
    /* 16/11/2026 (expertos, ronda 18): el objetivo sale de un dato, nuestra
       media de la temporada en Opta sin este partido, no de un 50 % suelto. */
    const { media, n } = mediaDe(datos.partidos.filter((f) => f.teamId === CASTILLA_OPTA && String(f.partido ?? "") !== partido).map((f) => pct(num(f, "Aerial%"))));
    const objetivo =
      media != null && media > aereoNos
        ? `objetivo, volver a nuestra media de la temporada, el ${coma(media)} % (Opta, ${n} partidos)`
        : "objetivo, ganar más de la mitad";
    const desvio = lejos(aereoNos, media, false);
    if (media == null || desvio > 0.05)
      candidatas.push({
        id: "aereo",
        desvio,
        texto: `Duelo aéreo: ganamos el ${coma(aereoNos)} % (${rival}, el ${coma(100 - aereoNos)} %). Tarea de duelo aéreo y segunda jugada, contando los ganados en cada serie; ${objetivo}.`,
        grafico: { rotulo: "Duelos aéreos ganados", valor: aereoNos, media, partidos: n, porcentaje: true, menosEsMejor: false },
      });
  }
  const centrosNos = num(nos, "Crosses");
  const centrosEllos = num(ellos, "Crosses");
  if (centrosNos != null && centrosEllos != null && centrosEllos >= 15 && centrosEllos >= centrosNos * 1.5) {
    /* 17/11/2026 (ronda 20, fútbol): el criterio de éxito sale de un dato: los centros que nos hacen de media en los otros partidos (Opta). */
    const { media, n } = mediaDe(delRival("Crosses"));
    const desvio = lejos(centrosEllos, media, true);
    if (media == null || desvio > 0.05)
      candidatas.push({
        id: "centros",
        desvio,
        texto: `Centros: ${rival} ${centrosEllos === 1 ? "centró una vez" : `centró ${centrosEllos} veces`} y nosotros ${centrosNos}. Tarea de defensa del centro lateral (cerrar al centrador y las marcas en el área), contando los centros que nos llegan al área${
          media != null ? `; objetivo, que el rival no pase de nuestra media de centros recibidos, ${coma(media)} (Opta, ${n} partidos)` : ""
        }.`,
        grafico: { rotulo: "Centros del rival", valor: centrosEllos, media, partidos: n, porcentaje: false, menosEsMejor: true },
      });
  }
  const xgNos = num(nos, "ExpG");
  const xgEllos = num(ellos, "ExpG");
  if (xgNos != null && xgEllos != null && xgEllos - xgNos >= 0.5) {
    const { media, n } = mediaDe(delRival("ExpG"));
    const desvio = lejos(xgEllos, media, true);
    if (media == null || desvio > 0.05)
      candidatas.push({
        id: "ocasiones",
        desvio,
        texto: `Ocasiones: concedimos ${coma(xgEllos)} de xG y creamos ${coma(xgNos)}. Tarea de defensa del área y de vigilancias, contando los remates que concedemos por serie.`,
        grafico: { rotulo: "xG concedido", valor: xgEllos, media, partidos: n, porcentaje: false, menosEsMejor: true },
      });
  }
  /*
  | 07/12/2026 (jueces, 2.ª ronda, fútbol): si ninguna de las de arriba sale (o
  | para compararlas), las otras cifras del cara a cara con su tarea, contra
  | nuestra media en Opta sin este partido. Gana la que más se aleja en el
  | sentido malo (p. ej. «xG a favor 0,44 frente a 1,4, un 69 % menos →
  | finalización»), siempre con más de un 5 %.
  */
  const nuestra = (k: string, porcentaje: boolean) =>
    mediaDe(datos.partidos.filter((f) => f.teamId === CASTILLA_OPTA && String(f.partido ?? "") !== partido).map((f) => (porcentaje ? pct(num(f, k)) : num(f, k))));
  const coma2 = (v: number) => v.toFixed(2).replace(".", ",");
  const cuanto = (v: number, m: number) => `un ${Math.abs(Math.round(((v - m) / m) * 100))} % ${v >= m ? "más" : "menos"}`;
  const catalogo: { id: OrdenMicro["id"]; k: string; rotulo: string; porcentaje: boolean; peorSiAlto: boolean; texto: (v: number, m: number, n: number) => string }[] = [
    {
      id: "finalizacion",
      k: "ExpG",
      rotulo: "xG a favor",
      porcentaje: false,
      peorSiAlto: false,
      texto: (v, m, n) => `Finalización: creamos ${coma2(v)} de xG frente a nuestra media de ${coma2(m)} (${cuanto(v, m)}). Tarea de llegada y finalización en el área (tras centro y tras pase atrás), contando los remates dentro del área por serie; objetivo, volver a nuestra media (Opta, ${n} partidos).`,
    },
    {
      id: "area",
      k: "TouchOpBox",
      rotulo: "Toques en el área rival",
      porcentaje: false,
      peorSiAlto: false,
      texto: (v, m, n) => `Ataque al área: ${v} toques en el área rival frente a nuestra media de ${coma(m)} (${cuanto(v, m)}). Tarea de ocupación del área (primer palo, punto de penalti y segundo palo), contando los toques en el área por serie; objetivo, nuestra media (Opta, ${n} partidos).`,
    },
    {
      id: "presion",
      k: "PPDA",
      rotulo: "PPDA",
      porcentaje: false,
      peorSiAlto: true,
      texto: (v, m, n) => `Presión: dejamos dar ${coma(v)} pases por acción defensiva (PPDA) frente a nuestra media de ${coma(m)} (${cuanto(v, m)}; más alto, menos presión). Tarea de presión tras pérdida en campo rival, contando los robos antes de 6 s; objetivo, nuestra media (Opta, ${n} partidos).`,
    },
    {
      id: "pase",
      k: "Pass%",
      rotulo: "Acierto de pase",
      porcentaje: true,
      peorSiAlto: false,
      texto: (v, m, n) => `Circulación: acertamos el ${coma(v)} % de los pases frente a nuestra media del ${coma(m)} % (${cuanto(v, m)}). Tarea de circulación bajo presión (rondo de posición con transición), contando los pases buenos por serie; objetivo, nuestra media (Opta, ${n} partidos).`,
    },
  ];
  for (const c of catalogo) {
    const v = c.porcentaje ? pct(num(nos, c.k)) : num(nos, c.k);
    if (v == null) continue;
    const { media, n } = nuestra(c.k, c.porcentaje);
    if (media == null) continue;
    const desvio = lejos(v, media, c.peorSiAlto);
    if (desvio <= 0.05) continue;
    candidatas.push({
      id: c.id,
      desvio,
      texto: c.texto(v, media, n),
      grafico: { rotulo: c.rotulo, valor: v, media, partidos: n, porcentaje: c.porcentaje, menosEsMejor: c.peorSiAlto },
    });
  }
  /* Primero, la que más se aleja de su media. */
  for (const { desvio: _d, ...o } of candidatas.sort((a, b) => b.desvio - a.desvio)) {
    void _d;
    ordenes.push(o);
  }
  return ordenes.slice(0, 2);
}

/**
 * Las filas del cara a cara que se ven de entrada. 18/11/2026 (ronda 22,
 * análisis): cinco, las que deciden la lectura (xG, remates, a puerta,
 * toques en el área y PPDA), con la media de la temporada marcada en la
 * barra; el resultado ya lo dice la frase de arriba y el resto va plegado.
 */
const PRINCIPALES_CARA = ["ExpG", "ShtIncBl", "SOG", "TouchOpBox", "PPDA"];

/**
 * Un bloque de la puerta: `section > header h2`, que es lo que lee el índice
 * fijo de la pantalla (`IndiceBloques`) para ponerle su chip.
 */
function Bloque({ titulo, pregunta, sello, icono: Icono, children }: { titulo: string; pregunta: string; sello: ReactNode; icono: typeof Swords; children: ReactNode }) {
  return (
    <section className="mt-5 min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icono size={15} className="mt-0.5 shrink-0 text-[#C8A96B]" />
          {/* 17/12/2026 (estilo visual común): el título en versalitas oro y la pregunta al ⓘ (el h2 se queda: lo lee el índice). */}
          <div className="flex min-w-0 items-center gap-1">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{titulo}</h2>
            <InfoTip etiqueta={`Qué contesta: ${titulo}`}>{pregunta}</InfoTip>
          </div>
        </div>
        {sello}
      </header>
      {children}
    </section>
  );
}

/** Cuándo empezó a esperar el post a Opta (para toda la pestaña del navegador). */
let esperaDesde: number | null = null;

/**
 * `wyscoutCaido`: el informe de Wyscout no se ha podido leer. Entonces sólo se
 * quita lo de Wyscout, con un aviso corto, y lo de Opta sigue entero.
 */
export function PanelPostPartido({
  wyscout,
  wyscoutCaido = false,
  onIr,
}: {
  wyscout: FilaPartido[];
  wyscoutCaido?: boolean;
  /** 17/11/2026 (ronda 21): las tres claves llevan a su área de Análisis de datos. */
  onIr?: (area: string) => void;
}) {
  const { datos: datosTemporada, cargando } = useOpta();
  /* 07/12/2026: el último partido sale ya con el directo, aunque la descarga de la temporada no lo traiga. */
  const datos = useConDirecto(datosTemporada);
  const calendario = useCalendarioCastilla();
  /*
  | 28/11/2026 (estilo, fútbol): tope de 8 s al esqueleto. En el móvil se
  | quedaba en dos bloques grises para siempre si Opta no contestaba; pasado
  | el tope se pinta con lo que haya (Wyscout, el laboratorio) y lo de Opta
  | entra solo cuando llega.
  */
  /* 14/12/2026: el tope cuenta desde la primera vez que se abre (la página vuelve a montar el panel al llegar
     la carpeta de Wyscout y antes el reloj volvía a empezar), y baja a 6 s. */
  const [esperaAgotada, setEsperaAgotada] = useState(false);
  useEffect(() => {
    if (!cargando) {
      esperaDesde = null;
      return;
    }
    if (esperaDesde == null) esperaDesde = Date.now();
    const falta = Math.max(0, 6_000 - (Date.now() - esperaDesde));
    const reloj = window.setTimeout(() => setEsperaAgotada(true), falta);
    return () => window.clearTimeout(reloj);
  }, [cargando]);

  const optaPartidos = useMemo(() => datos?.partidos ?? [], [datos]);
  const optaEquipos = useMemo(() => datos?.equipos ?? [], [datos]);
  const temporada = useMemo(() => temporadaVigente(optaPartidos, wyscout), [optaPartidos, wyscout]);
  const lista = useMemo(() => emparejaPartidos(optaPartidos, optaEquipos, wyscout, temporada), [optaPartidos, optaEquipos, wyscout, temporada]);

  /* Por defecto, el último jugado; lo elegido se guarda por su clave. */
  const [elegido, setElegido] = useState("");
  /* 16/11/2026 (ronda 18): con `?fecha=&rival=` (Plan de partido, histórico,
     laboratorios) se abre en ese partido; lo que se elija después manda. */
  const enlace = usePartidoDeLaUrl();
  const desdeUrl = useMemo(
    () => partidoEnlazado(lista.map((p) => ({ id: p.clave, fecha: p.fecha, rival: p.rival })), enlace.fecha, enlace.rival)?.id ?? "",
    [lista, enlace.fecha, enlace.rival],
  );
  const visto = lista.find((p) => p.clave === (elegido || desdeUrl)) ?? lista[0] ?? null;
  const delVideo = useEtiquetadoEnVideo();
  /* 17/11/2026 (ronda 21): robos y pérdidas con la cuenta de los laboratorios. */
  const lab = useLaboratorioDelPartido(visto);
  /* 27/12/2026 (jueces): el aviso «pendiente del análisis de Wyscout» sólo para el administrador; lo que no tiene dato no se nombra al resto. */
  const { admin } = useAdmin();

  /*
  | 07/12/2026 (el analista): «scroll de minutaje… y que se vean los datos hasta
  | ese minuto; por defecto, los del partido completo». El evento a evento del
  | directo (el mismo documento que el relieve, bajado una vez) y el minuto, que
  | va en la dirección (?min=, minuto de juego) para compartir. Sin ?min= o al
  | final, el partido completo con las cifras oficiales.
  | Y después: «que se tenga en cuenta también desde dónde inicio». Un tramo
  | DESDE → HASTA (?desde= y ?min=, o ?hasta=); por defecto 0′ → final.
  */
  const directo = useDocDirecto(visto?.opta ? visto.clave : null);
  const minutaje = useMemo(() => minutajeDe(directo.doc as DocPartido | null | undefined), [directo.doc]);
  const { tramo, alTramo } = useTramo(visto?.opta ? visto.clave : null, minutaje);

  /* Lo de Wyscout para el campograma: la temporada de liga y la de la categoría. */
  const nuestrosW = useMemo(() => castillaWyscout(wyscout, temporada), [wyscout, temporada]);
  const contrariosW = useMemo(() => {
    const claves = new Set(nuestrosW.map((p) => `${p.fecha}|${p.partido}`));
    return wyscout.filter((p) => p.rival === CASTILLA_WYSCOUT && claves.has(`${p.fecha}|${p.partido}`));
  }, [wyscout, nuestrosW]);
  const ligaW = useMemo(() => wyscout.filter((p) => temporadaDe(p.fecha) === temporada && /primera/i.test(p.competicion)), [wyscout, temporada]);
  const equiposW = useMemo(() => new Set(ligaW.map((p) => p.equipo)).size, [ligaW]);

  const jornadaDe = (p: PartidoPost) => (calendario ? (partidoDeFecha(calendario.partidos, p.fecha)?.jornada ?? null) : null);
  /* En casa o fuera: el calendario de BeSoccer manda; si no, el nombre del partido en Wyscout. */
  const enCasaDe = (p: PartidoPost): boolean | null => {
    const c = calendario ? partidoDeFecha(calendario.partidos, p.fecha) : null;
    if (c) return /castilla|real madrid/i.test(c.local);
    return p.wyscout ? p.wyscout.partido.startsWith(CASTILLA_WYSCOUT) : null;
  };
  /*
  | 16/11/2026 (expertos, ronda 17): el marcador, siempre el local primero,
  | como en el resto de la app («Gimnàstic Tarragona 0-1 Castilla»). Antes la
  | cabecera ponía el nuestro primero y el desplegable «Gimnàstic 1-0»: el
  | mismo partido se leía como derrota en un sitio y victoria en otro.
  */
  const marcadorLocal = (p: PartidoPost, nuestro: string) => {
    const casa = enCasaDe(p);
    const marcador = p.gf != null && p.gc != null ? (casa === false ? `${p.gc}-${p.gf}` : `${p.gf}-${p.gc}`) : "";
    const [l, v] = casa === false ? [p.rival, nuestro] : [nuestro, p.rival];
    return { local: l, visitante: v, marcador };
  };
  /*
  | 20/11/2026 (jueces, ronda 8): a 390 px el desplegable se cortaba en
  | «0-1 Ca». Etiqueta corta, sólo el rival en su nombre corto y el marcador
  | (local primero, como la cabecera): «J12 · Nàstic 0-1».
  */
  const etiqueta = (p: PartidoPost) => {
    const j = jornadaDe(p);
    /* 05/12/2026 (jueces, análisis): a 390 px «J14 · Majadahonda 0-0 · E» se cortaba; el desplegable
       dice sólo jornada y rival, y el marcador y el resultado van en la cabecera de al lado. */
    return `${j ? `J${j} · ` : ""}${cortoRival(p.rival)}`;
  };
  /*
  | 27/11/2026 (ronda 9, análisis): si ya se jugó una jornada posterior al
  | último partido con datos, se dice cuál y por qué no está, para que la J12
  | no parezca un error al lado de pantallas que ya van por la J13.
  */
  const pendiente = (() => {
    if (!calendario || !lista.length) return "";
    const ultima = [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    const alc = alcanceDeFechas("Opta", [ultima.fecha], calendario.partidos, calendario.hoy, "partidos");
    if (!alc.pendientes.length) return "";
    const j = jornadaDe(ultima);
    return `Datos hasta la ${j ? `J${j}` : fechaCorta(ultima.fecha)}: la ${alc.pendientes[alc.pendientes.length - 1]} ya se jugó y entra en cuanto Opta o Wyscout la publiquen (lo que llegue antes sale ya).`;
  })();

  /*
  | 14/12/2026 (jueces, visual: 5,3): la captura se quedaba en dos bloques
  | grises sin nada que leer. Mientras llega Opta, el partido ya se nombra
  | (jornada, rival y marcador del calendario de BeSoccer, que llega antes) y
  | el esqueleto dice qué se está cargando; pasado el tope, si no hay partido
  | que pintar, un estado con «Reintentar» y la salida a «Partidos ya jugados».
  */
  const ultimoCalendario = (() => {
    if (!calendario) return null;
    const hechos = calendario.partidos
      .filter((p) => typeof p.jornada === "number" && p.jornada > 0 && p.golesLocal != null && p.golesVisitante != null)
      .sort((a, b) => b.cuando.localeCompare(a.cuando));
    return hechos[0] ?? null;
  })();
  const corto = (n: string) => (/castilla|real madrid/i.test(n) ? "Castilla" : cortoRival(n));

  if (cargando && !esperaAgotada) {
    return (
      <div className="mt-4 space-y-3" role="status" aria-live="polite" aria-busy="true">
        {ultimoCalendario ? (
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2 sm:px-4">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/55">
                {`Jornada ${ultimoCalendario.jornada} · ${fechaCorta(ultimoCalendario.cuando.slice(0, 10))}`}
              </p>
              <p className="break-words text-base font-semibold leading-snug text-white sm:text-lg">
                {corto(ultimoCalendario.local)}{" "}
                <span className="tabular-nums text-[#C8A96B]">
                  {ultimoCalendario.golesLocal}-{ultimoCalendario.golesVisitante}
                </span>{" "}
                {corto(ultimoCalendario.visitante)}
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-[12px] text-white/60">
              <Loader2 size={13} className="animate-spin" aria-hidden />
              Abriendo el post de la J{ultimoCalendario.jornada}…
            </p>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-[12px] text-white/60">
            <Loader2 size={13} className="animate-spin" aria-hidden />
            Abriendo el post del último partido…
          </p>
        )}
        <Hueso className="h-40" />
      </div>
    );
  }

  /* 28/11/2026 (estilo, los tres jueces): sin la caja «Wyscout no ha cargado» en la zona de lectura; lo que no
     tiene dato no se nombra, y el reintento (solo, en segundo plano) y su estado van en la cabecera de la página. */
  void wyscoutCaido;

  if (!visto) {
    /* Agotado el tope y sin ningún partido que pintar: nunca un hueco en blanco. */
    return (
      <EstadoError
        className="mt-4"
        titulo={ultimoCalendario ? `El post de la J${ultimoCalendario.jornada} tarda más de lo normal en abrir` : "El post del partido tarda más de lo normal en abrir"}
        onReintentar={() => recargaOpta()}
      />
    );
  }

  const enCasa = enCasaDe(visto);
  const jornada = jornadaDe(visto);
  const cabecera = marcadorLocal(visto, NOMBRE_CASTILLA);
  const nombreRival = visto.opta?.rival ? nombreDe(visto.opta.rivalId, visto.opta.rival) : visto.rival;
  const ordenes = visto.opta ? ordenesMicro(datos, visto.clave, nombreRival) : [];
  const resultado =
    visto.gf == null || visto.gc == null ? "" : visto.gf > visto.gc ? "victoria" : visto.gf < visto.gc ? "derrota" : "empate";
  /* La jornada sólo si es la de verdad (la del calendario de BeSoccer). */
  const hasta = jornada ? `J${jornada}` : undefined;

  return (
    <>

      {/* EL PARTIDO: el único selector, y lo que manda sobre todo lo de abajo. */}
      {/* 20/11/2026 (ronda 7, análisis): el selector ocupaba mucho antes del
          contenido; ahora una franja baja (marcador y desplegable en una
          línea) y las tres claves justo debajo. */}
      <div className="mt-4 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3 sm:px-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
            {[jornada ? `Jornada ${jornada}` : "", fechaCorta(visto.fecha), enCasa === null ? "" : enCasa ? "en casa" : "fuera", resultado].filter(Boolean).join(" · ")}
          </p>
          {/* 17/12/2026 (estilo visual común): el marcador, cifra protagonista en Geist Mono. */}
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 break-words text-base font-semibold leading-snug text-white sm:text-lg">
            <span>{cabecera.local}</span>
            {cabecera.marcador && <span className="font-mono text-3xl font-bold leading-none tabular-nums tracking-tight text-white sm:text-4xl">{cabecera.marcador}</span>}
            <span>{cabecera.visitante}</span>
          </p>
        </div>
      {/* 17/12/2026 (estilo visual común, los tres jueces): antes, cinco filas de
          chips entre el marcador y el primer gráfico (índice, el rival a un
          toque, vídeo del partido, «De este partido» con 8 enlaces). Ahora una
          franja con el marcador: el partido, los goles en vídeo (un solo
          acceso: antes salía dos veces) y todo lo demás en «Ir a ▾», con el
          partido y el rival ya elegidos (y los saltos de la página). No se quita ningún enlace. */}
      <div className="flex min-w-0 items-center gap-2 max-sm:w-full">
        {lista.length > 1 && (
          <Elegir
            etiqueta="Partido"
            valor={visto.clave}
            alCambiar={(clave) => {
              setElegido(clave);
              /* Otro partido abre en su final (useTramo vuelve al partido completo): el tramo de la dirección era del anterior. */
              escribeTramoEnUrl(null, null);
            }}
            className="min-w-0 max-w-full max-sm:flex-1"
            opciones={lista.map((p) => ({ clave: p.clave, nombre: etiqueta(p) }))}
          />
        )}
        {visto.opta && nombreRival && (
          <BotonGolesEnVideo
            equipo={nombreRival}
            partido={visto.clave}
            title="Los goles de este partido, de los dos equipos, de seguido o uno a uno"
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white"
          >
            <Video size={14} aria-hidden className="text-[#C8A96B]" />
            <span className="max-sm:sr-only">Goles en vídeo</span>
          </BotonGolesEnVideo>
        )}
        <Desplegable
          etiqueta="Ir a: el rival, el vídeo y lo que completa este partido"
          ancho={320}
          boton={
            <>
              Ir a <ChevronDown size={14} aria-hidden />
            </>
          }
        >
          {(cierra) => (
            <div className="space-y-2">
              {/* El índice de la página (antes una fila de chips; el índice fijo de arriba ya lleva los bloques con título). */}
              <div className="flex flex-wrap gap-1 px-1 pb-1">
                {[
                  { id: "pp-claves", texto: "↓ Claves", hay: true },
                  { id: "pp-opta", texto: "↓ Cara a cara", hay: Boolean(visto.opta && datos) },
                  { id: "pp-campo", texto: "↓ Campo", hay: Boolean(visto.wyscout || (admin && visto.opta)) },
                  { id: "pp-fases", texto: "↓ Acción a acción", hay: Boolean(visto.opta && datos) },
                  { id: "pp-micro", texto: "↓ Microciclo", hay: true },
                ]
                  .filter((x) => x.hay)
                  .map((x) => (
                    <a key={x.id} href={`#${x.id}`} onClick={cierra} className="inline-flex min-h-[30px] items-center rounded-[10px] border border-white/10 px-2.5 text-[12px] text-white/75 hover:border-[#C8A96B]/50 hover:text-white">
                      {x.texto}
                    </a>
                  ))}
              </div>
              <MenuIrA
                titulo={cortoRival(nombreRival)}
                cierra={cierra}
                enlaces={[
                  { href: visto.rival ? `/rivals?equipo=${encodeURIComponent(visto.rival)}` : null, texto: "Ficha del rival", icono: Users },
                  { href: visto.rival ? `/match-preparation?equipo=${encodeURIComponent(visto.rival)}` : null, texto: "Su plan de partido", icono: ClipboardList },
                  { href: visto.rival ? `/scout-rival-abp?equipo=${encodeURIComponent(visto.rival)}` : null, texto: "Su balón parado", icono: Trophy },
                ]}
              />
              <div className="border-t border-white/10 px-2 pt-2">
                <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Vídeo del partido</p>
                <AccesosVideo dia={visto.fecha.slice(0, 10)} jugado coding="/coding?ambito=partido" completos className="min-w-0 max-w-full" />
              </div>
              <MenuIrA
                titulo="De este partido"
                cierra={cierra}
                enlaces={[
                  /* 18/11/2026 (ronda 23, fútbol): robos y pérdidas, aquí sólo si su clave no está (cada tarjeta ya lleva a su pantalla). */
                  { href: !(lab.robos && lab.robos.total > 0) && delVideo?.robos(visto) ? enlaceConPartido("/laboratorio/transiciones", visto) : null, texto: "Robos y transiciones", icono: Swords, title: "Los robos de este partido, jugada a jugada" },
                  { href: !(lab.perdidas && lab.perdidas.total > 0) && delVideo?.perdidas(visto) ? enlaceConPartido("/laboratorio/perdidas", visto) : null, texto: "Pérdidas y transiciones", icono: ShieldAlert, title: "Las pérdidas de este partido y lo que hizo el rival con ellas" },
                  { href: delVideo?.faltas(visto) ? enlaceConPartido("/laboratorio/faltas", visto) : null, texto: "Análisis de faltas", icono: Timer, title: "Las faltas de este partido, con cuánta gente detrás" },
                  { href: urlGolesDelEquipo(NOMBRE_CASTILLA), texto: "Cómo son nuestros goles", icono: Goal, title: "Todos nuestros goles de la temporada, en el campo (Análisis de goles)" },
                  { href: "/match-plans", texto: "Vídeos de partidos", icono: Film },
                  { href: "/match-preparation", texto: "Plan de Partido", icono: ClipboardList },
                ]}
              />
            </div>
          )}
        </Desplegable>
      </div>
        {pendiente ? (
          <p className="basis-full text-[11px] leading-snug text-white/55">
            {pendiente}
          </p>
        ) : null}
      </div>

      <div id="pp-claves" className="scroll-mt-24">
        <ClavesDelPartido datos={datos} visto={visto} rival={cortoRival(nombreRival)} lab={lab} onIr={onIr} jornada={jornada} enCasa={enCasa} sello={tramo ? <SelloPartidoEntero /> : null} />
      </div>

      {/* 16/11/2026 (expertos, ronda 17): fuera el aviso «Wyscout aún no tiene
          este partido». 07/12/2026 (el analista, que manda sobre aquello): «si no
          está aún Wyscout, que eso no salga e indique pendiente del análisis de
          Wyscout»; lo de Opta sale ya. Y al revés si el que falta es Opta. */}
      {!visto.opta && visto.wyscout && (
        <p className="mt-4 flex min-w-0 items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[13px] leading-snug text-amber-200/90" role="note">
          <Hourglass size={14} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
          <span className="min-w-0">
            <b>Pendiente del análisis de Opta</b> de este partido: el cara a cara, los remates y el acción a acción entran en cuanto Opta lo publique. Lo de Wyscout ya está abajo.
          </span>
        </p>
      )}

      {/* 1 · OPTA: EL CARA A CARA, EL MOMENTUM Y LOS REMATES. Lo primero que
          lee el cuerpo técnico (16/11/2026: antes iba detrás del 3D). */}
      {visto.opta && datos && (
        <div id="pp-opta" className="scroll-mt-24">
          <BloqueOpta datos={datos} partido={visto} hasta={hasta} minutaje={minutaje} tramo={tramo} alTramo={alTramo} enCasa={enCasa} />
        </div>
      )}

      {/* 2 · EL PARTIDO EN RELIEVE (14/11/2026): parado en el final, con el resumen. */}
      {visto.opta && <RelieveDelPartido partido={visto.clave} doc={directo.doc} recargar={directo.recargar} xgFinal={xgDelPartido(datos, visto.clave)} minutaje={minutaje} tramo={tramo} />}

      {/* 2 · WYSCOUT: EL PARTIDO EN EL CAMPO */}
      {admin && !visto.wyscout && visto.opta && (
        <div id="pp-campo" className="scroll-mt-24">
          <p className="mt-4 flex min-w-0 items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-3 py-2 text-[13px] leading-snug text-amber-200/90" role="note">
            <Hourglass size={14} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
            <span className="min-w-0">
              <b>Partido en el campo: pendiente del análisis de Wyscout.</b> Wyscout aún no tiene este partido (se baja los martes); entra solo en cuanto llegue. Todo lo de Opta de este partido ya está en esta página.
            </span>
          </p>
        </div>
      )}
      {visto.wyscout && (
        <div id="pp-campo" className="scroll-mt-24">
        <Bloque
          titulo="Partido en el campo"
          pregunta={visto.opta ? "¿Qué pasó en cada momento, y es lo que solemos hacer? Cifras de Wyscout: cuenta distinto que Opta (el cara a cara de arriba), así que xG, posesión o pases no coinciden. Aquí se comparan sólo con nuestra media de Wyscout." : "¿Qué pasó en cada momento, y es lo que solemos hacer?"}
          icono={LayoutGrid}
          sello={<SelloFuente fuente="wyscout" poblacion={equiposW ? `liga (${equiposW} equipos)` : "informe del partido"} hasta={hasta} className="shrink-0" />}
        >
          {/* 10/11/2026: dos proveedores en la misma pantalla; sin esta línea,
              2,0 de xG aquí y 1,6 arriba parecían una contradicción. */}
          {/* 20/11/2026 (ronda 7, marketing): la pantalla pasaba de tres alturas;
              a la vista quedan las claves y el cara a cara, y el campo de
              Wyscout se abre aquí. */}
          {/* 26/11/2026 (el analista): a la vista y como el de Opta, las cifras de Wyscout a la izquierda y el campo a la derecha. */}
          <div className="min-w-0">
              {/* 07/12/2026: Wyscout sólo da el partido entero; con el deslizador de Opta movido, se dice en una línea. */}
              {tramo && minutaje && <AvisoWyscoutTramo m={minutaje} tramo={tramo} className="mb-3" />}
              {/* 17/12/2026 (estilo visual común): la nota de Wyscout frente a Opta pasa al ⓘ del bloque (pregunta). */}
              <PanelCampograma
                /* Con la clave del partido: cambiarlo arriba empieza el bloque de cero. */
                key={visto.clave}
                nuestros={nuestrosW}
                contrarios={contrariosW}
                liga={ligaW}
                equipos={equiposW}
                temporada={temporada}
                fijo={`${visto.wyscout.fecha}|${visto.wyscout.rival}`}
                cara
              />
          </div>
        </Bloque>
        </div>
      )}

      {/* 3 · OPTA: LAS FASES ACCIÓN A ACCIÓN */}
      {visto.opta && datos && (
        <div id="pp-fases" className="scroll-mt-24">
          <BloqueFases datos={datos} partido={visto.clave} hasta={hasta} lab={lab} />
        </div>
      )}

      {/* 4 · Robos, pérdidas y faltas de este partido: arriba, en «De este partido» (17/11/2026). */}

      {/* AL PIE: QUÉ SE LLEVA A LA SEMANA */}
      <div id="pp-micro" className="mt-5 flex min-w-0 scroll-mt-24 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.06] px-4 py-3 sm:px-5">
        <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
          <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-white">
            <CalendarDays size={16} className="shrink-0 text-[#C8A96B]" />
            ¿Qué toca en el microciclo?
          </p>
          {ordenes.length > 0 && datos && <TareasMicro ordenes={ordenes} datos={datos} partido={visto.clave} />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/microcycles" className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-2 text-sm text-white/85 hover:border-[#C8A96B]/50">
            Microciclo <ArrowRight size={14} />
          </Link>
          <Link href="/abp-microciclo" className="inline-flex items-center gap-1 rounded-xl border border-white/10 px-3 py-2 text-sm text-white/85 hover:border-[#C8A96B]/50">
            Microciclo de ABP <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </>
  );
}

/** La cifra del partido y, con una raya, su media de la temporada (18/11/2026, ronda 22: la referencia, en el dibujo). */
/** Un grupo de enlaces del menú «Ir a ▾» (17/12/2026): sólo los que traen `href`; lo que no existe no se nombra. */
function MenuIrA({ titulo, enlaces, cierra }: { titulo: string; enlaces: { href: string | null | undefined; texto: string; icono: typeof Swords; title?: string }[]; cierra: () => void }) {
  const hay = enlaces.filter((e): e is typeof e & { href: string } => Boolean(e.href));
  if (!hay.length) return null;
  return (
    <div className="border-t border-white/10 pt-2 first:border-t-0 first:pt-0">
      <p className="mb-1 px-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">{titulo}</p>
      {hay.map((e) => {
        const Icono = e.icono;
        return (
          <Link key={`${e.href}|${e.texto}`} role="menuitem" href={e.href} title={e.title} onClick={cierra} className="flex min-h-[36px] items-center gap-2 rounded-lg px-2 text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white">
            <Icono size={14} aria-hidden className="shrink-0 text-[#C8A96B]" />
            <span className="min-w-0 truncate">{e.texto}</span>
          </Link>
        );
      })}
    </div>
  );
}

function BarraReferencia({ g }: { g: NonNullable<OrdenMicro["grafico"]> }) {
  const coma = (v: number) => v.toFixed(1).replace(".", ",");
  const texto = (v: number) => (g.porcentaje ? `${coma(v)} %` : Number.isInteger(v) ? String(v) : coma(v));
  const tope = g.porcentaje ? 100 : Math.max(g.valor, g.media ?? 0) * 1.15 || 1;
  const peor = g.media != null && (g.menosEsMejor ? g.valor > g.media : g.valor < g.media);
  return (
    <div className="mt-1.5 max-w-md" role="img" aria-label={`${g.rotulo}: ${texto(g.valor)} en este partido${g.media != null ? `; media de la temporada, ${texto(g.media)}` : ""}`}>
      <div className="flex items-baseline justify-between gap-2 text-[12px]">
        <span className="text-white/65">{g.rotulo}</span>
        <span className="tabular-nums text-white/85">
          <b className="font-semibold">{texto(g.valor)}</b>
          {g.media != null && (
            <span className="text-white/55">
              {" "}
              · media {texto(g.media)} ({g.partidos} partidos{g.partidos < 15 ? ", tendencia" : ""})
            </span>
          )}
        </span>
      </div>
      <div className="relative mt-1 h-2.5">
        <div className="h-full overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (g.valor / tope) * 100)}%`, background: peor ? PEOR : ORO }} />
        </div>
        {g.media != null && (
          <span aria-hidden className="absolute -inset-y-1 w-0.5 rounded-full" style={{ left: `calc(${Math.min(100, (g.media / tope) * 100)}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb) / .85)" }} />
        )}
      </div>
    </div>
  );
}

/*
| LAS TAREAS DEL MICROCICLO (18/11/2026, ronda 22, fútbol): cada una con su
| cifra contra la media dibujada, el botón que copia la tarea y abre el editor
| del microciclo (precargarla exigiría tocar el editor: se pega en la sesión)
| y, si Opta los tiene, los vídeos de esas acciones del partido.
*/
function TareasMicro(props: { ordenes: OrdenMicro[]; datos: DatosOpta; partido: string }) {
  /* 13/12/2026: las tareas al microciclo, sólo con «Qué entrenar» encendido en Ajustes. */
  return (
    <Entrenar>
      <TareasMicroDentro {...props} />
    </Entrenar>
  );
}

function TareasMicroDentro({ ordenes, datos, partido }: { ordenes: OrdenMicro[]; datos: DatosOpta; partido: string }) {
  const { acciones } = useAcciones(datos);
  const [copiada, setCopiada] = useState("");
  const clips = useMemo(() => {
    const del = acciones.filter((a) => a.partido === partido);
    return {
      /* Centros del rival: pase desde la banda, en nuestro último tercio, que cae en el área. */
      centros: del.filter((a) => !a.nuestra && a.tipo === "Pass" && a.x >= 66.7 && (a.y < 21.1 || a.y > 78.9) && a.finX != null && a.finY != null && enArea(a.finX, a.finY)),
      aereo: del.filter((a) => a.nuestra && a.tipo === "Aerial"),
      ocasiones: [] as typeof del,
      finalizacion: [] as typeof del,
      area: [] as typeof del,
      presion: [] as typeof del,
      pase: [] as typeof del,
    };
  }, [acciones, partido]);

  return (
    <ul className="mt-1.5 space-y-3 text-[13px] leading-snug text-white/80">
      {ordenes.map((o) => {
        const suyos = clips[o.id];
        return (
          <li key={o.id} className="min-w-0">
            <p>{o.texto}</p>
            {o.grafico && <BarraReferencia g={o.grafico} />}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Link
                href="/laboratorio/microciclo"
                onClick={() => {
                  void navigator.clipboard?.writeText(o.texto).then(
                    () => setCopiada(o.id),
                    () => setCopiada(""),
                  );
                }}
                title="Copia la tarea (qué, cómo se cuenta y el objetivo) y abre el editor del microciclo para pegarla en la sesión"
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12px] font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20"
              >
                Llevar al microciclo <ArrowRight size={13} />
              </Link>
              {copiada === o.id && <span className="text-[12px] text-white/60">Tarea copiada: pégala en la sesión.</span>}
            </div>
            {suyos.length > 0 && (
              <details className="group mt-2">
                <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-lg text-[12px] font-medium text-[#C8A96B] [&::-webkit-details-marker]:hidden">
                  {/* 30/11/2026: el texto decía 25 centros y el botón «Los 20»: el vídeo
                      sólo tiene los que salen de la banda y caen en el área. */}
                  {o.id === "centros"
                    ? o.grafico && o.grafico.valor > suyos.length
                      ? `▶ En vídeo, ${suyos.length} de sus ${o.grafico.valor} centros: los que salen de la banda y caen en el área (Opta)`
                      : `▶ ${suyos.length === 1 ? "El centro" : `Los ${suyos.length} centros`} del rival en vídeo (Opta)`
                    : `▶ ${suyos.length === 1 ? "El duelo aéreo" : `Los ${suyos.length} duelos aéreos`} en vídeo (Opta)`}
                </summary>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {suyos.map((a, i) => (
                    <VideoOpta
                      key={`${a.parte}-${a.segundo}-${i}`}
                      evento={a}
                      tipo={o.id === "centros" ? "passes" : "touches"}
                      etiqueta={`▶ ${a.minuto}′`}
                      descripcion={`${o.id === "centros" ? "Centro" : "Duelo aéreo"} de ${a.jugador || "un jugador"}, ${a.minuto}′`}
                    />
                  ))}
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Las fases de Opta del partido; si su documento aún no trae el partido, el bloque no sale. */
function BloqueFases({
  datos,
  partido,
  hasta,
  lab,
}: {
  datos: DatosOpta;
  partido: string;
  hasta?: string;
  lab: { robos: CifrasLaboratorio | null; perdidas: CifrasLaboratorio | null };
}) {
  const { acciones, cargando } = useAcciones(datos);
  const delPartido = useMemo(() => acciones.filter((a) => a.nuestra && a.partido === partido), [acciones, partido]);
  const hay = delPartido.length > 0;
  /* 10/11/2026: tres ideas a la vista y el detalle plegado; la pantalla era muy larga. */
  /*
  | 17/11/2026 (ronda 21, análisis): robos y pérdidas con la MISMA cuenta,
  | nombre y cifra que /laboratorio/transiciones y /laboratorio/perdidas
  | (lib/transiciones/partidos-laboratorio.ts): el vídeo etiquetado y, si aún
  | no lo está, el evento a evento de Opta en juego. Antes se daban las
  | «recuperaciones» y «pérdidas» agregadas de Opta (28 y 99 en la J12 frente
  | a los 40 robos y 65 pérdidas de los laboratorios): dos cifras para lo
  | mismo. Si el laboratorio no tiene el partido, no se dice nada.
  */
  const ideas = useMemo(() => {
    const pases = delPartido.filter((a) => a.tipo === "Pass").length;
    const prog = delPartido.filter(esProgresivo).length;
    /*
    | 18/11/2026 (ronda 22): el mismo porcentaje, con un decimal, que las tres
    | claves; y los robos en campo rival y las pérdidas en campo propio ya no se
    | repiten aquí (17,5 % arriba y 18 % abajo): están en las tres claves.
    | Sólo si las claves no los tienen, salen aquí.
    */
    const enClaves = !!lab.robos?.total && !!lab.perdidas?.total;
    const robos = lab.robos && !enClaves ? `${lab.robos.clave} de ${lab.robos.total} robos en campo rival (${pc(lab.robos.clave, lab.robos.total)})` : "";
    const perdidas = lab.perdidas && !enClaves ? `${lab.perdidas.clave} de ${lab.perdidas.total} pérdidas en campo propio (${pc(lab.perdidas.clave, lab.perdidas.total)})` : "";
    /* 30/11/2026: «de 582» chocaba con los 549 pases de «Con balón»: aquí van todos
       los pases del evento a evento, saques de banda incluidos; allí, el recuento de Opta. */
    return [
      pases ? `${prog} pases progresivos de nuestros ${pases} pases (${pc(prog, pases)}) · todos los del evento a evento, saques de banda incluidos` : "",
      robos,
      perdidas,
    ].filter(Boolean);
  }, [delPartido, lab]);
  if (!cargando && !hay) return null;
  return (
    <Bloque
      titulo="Acción a acción"
      pregunta="¿Cómo nos asociamos, cuánto progresamos y dónde robamos y perdimos?"
      icono={Footprints}
      sello={<SelloFuente fuente="opta" poblacion="evento a evento" hasta={hasta} partidos={1} className="shrink-0" />}
    >
      {ideas.length > 0 && (
        <ul className="mb-3 grid gap-2 sm:grid-cols-3">
          {ideas.map((t) => (
            <li key={t} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] font-medium leading-snug text-white/85">
              {t}
            </li>
          ))}
        </ul>
      )}
      <details className="group">
        <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/10 px-3 text-[13px] font-medium text-[#C8A96B] hover:border-[#C8A96B]/50 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver la red de pases, la progresión y dónde robamos y perdimos</span>
          <span className="hidden group-open:inline">Ocultar el detalle</span>
        </summary>
        <div className="mt-3">
          <Fases datos={datos} partidoFijo={partido} />
        </div>
      </details>
    </Bloque>
  );
}

/**
 * La lectura del cara a cara (10/11/2026): qué se creó, qué se marcó y qué
 * nos deja. Sale de las mismas filas de `opta:partidos`; si falta un dato,
 * no se escribe la frase.
 */
function LecturaCara({ datos, partido, rival, sello }: { datos: DatosOpta; partido: string; rival: string; sello?: ReactNode }) {
  const filas = datos.partidos.filter((f) => String(f.partido ?? "") === partido);
  const nos = filas.find((f) => f.teamId === CASTILLA_OPTA);
  const ellos = filas.find((f) => f.teamId !== CASTILLA_OPTA);
  const num = (f: (typeof filas)[number] | undefined, k: string) => {
    const v = f?.[k];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const g1 = num(nos, "Goal");
  const x1 = num(nos, "ExpG");
  const r1 = num(nos, "ShtIncBl");
  const g2 = num(ellos, "Goal");
  const x2 = num(ellos, "ExpG");
  const r2 = num(ellos, "ShtIncBl");
  if (g1 == null || x1 == null || g2 == null || x2 == null) return null;

  const d1 = (v: number) => v.toFixed(1).replace(".", ",");
  const remates = (n: number | null) => (n == null ? "" : ` en ${n} ${n === 1 ? "remate" : "remates"}`);
  const goles = (n: number) => `${n} ${n === 1 ? "gol" : "goles"}`;
  /* 27/12/2026 (jueces, fútbol; pedido en la ronda anterior): «goles esperados», no «de xG». */
  const frase = `Creamos ${d1(x1)} goles esperados${remates(r1)} ${g1 === 0 ? "y no marcamos" : `y marcamos ${g1}`}; ${rival}, ${d1(x2)}${remates(r2)}, y marcó ${goles(g2)}.`;

  /*
  | Qué nos deja: sólo cuando la distancia entre lo creado y lo marcado es clara (≥ 0,8).
  | 27/12/2026 (jueces, fútbol; pendiente de la ronda anterior): «nos sobró
  | ocasión» exige además haber creado al menos lo de costumbre (nuestra media de
  | goles esperados en los otros partidos de Opta). Si no llegamos, la lectura es
  | la contraria: faltó llegada.
  */
  const otrosXg = datos.partidos
    .filter((f) => f.teamId === CASTILLA_OPTA && String(f.partido ?? "") !== partido)
    .map((f) => f.ExpG)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const mediaXg = otrosXg.length ? otrosXg.reduce((a, v) => a + v, 0) / otrosXg.length : null;
  const distancia = x1 - g1 >= 0.8;
  const nosFalta = distancia && (mediaXg == null || x1 >= mediaXg);
  const faltaLlegada = distancia && mediaXg != null && x1 < mediaXg;
  const nosSobra = g1 - x1 >= 0.8;
  const aEllosSobra = g2 - x2 >= 0.8;
  const aEllosFalta = x2 - g2 >= 0.8;
  const deja = [
    nosFalta ? "Nos sobró ocasión y faltó gol: la tarea es la finalización, no generar más." : "",
    faltaLlegada && mediaXg != null ? `Generamos menos que de costumbre (${d1(x1)} frente a nuestra media de ${d1(mediaXg)}) y ${g1 === 0 ? "no marcamos" : `marcamos ${goles(g1)}`}: falta llegada.` : "",
    nosSobra ? "Marcamos por encima de lo que creamos: no contar con repetirlo sin más ocasiones." : "",
    aEllosSobra ? `${rival} marcó muy por encima de lo que generó: revisar en el vídeo cómo llegaron sus goles, más que su volumen.` : "",
    aEllosFalta ? `${rival} falló más de lo esperable: lo que concedimos pudo costar más.` : "",
  ].filter(Boolean);

  return (
    /* 17/12/2026 (estilo visual común, jueces): la caja de tres líneas pasa a un titular de una línea; «qué nos deja», al ⓘ. */
    <div className="mb-4 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {sello}
      <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">{frase}</p>
      {deja.length > 0 && (
        <InfoTip etiqueta="Qué nos deja">
          {/* 07/12/2026 (2.ª ronda, marketing): «falló más de lo esperable» es del partido entero. */}
          {deja.join(" ")}
        </InfoTip>
      )}
    </div>
  );
}

/** El cara a cara, el momentum y los remates de los dos, del partido de Opta. */

function BloqueOpta({
  datos,
  partido,
  hasta,
  minutaje,
  tramo,
  alTramo,
  enCasa = null,
}: {
  datos: DatosOpta;
  partido: PartidoPost;
  hasta?: string;
  /** 27/12/2026: el orden del acta (local primero) en el campo. */
  enCasa?: boolean | null;
  /** 07/12/2026: el evento a evento del partido (null si el directo aún no lo tiene: sin deslizador). */
  minutaje: Minutaje | null;
  /** El tramo del deslizador; null, el partido completo. */
  tramo: Tramo | null;
  alTramo: (t: Tramo) => void;
}) {
  const p = partido.opta!;
  const id = partido.clave;
  const videoPartes = useVideoPartes();
  const { remates, cargando } = useRemates(datos);
  const delPartido = useMemo(() => remates.filter((r) => r.partido === id), [remates, id]);
  const lados = [
    { id: CASTILLA_OPTA, n: NOMBRE_CASTILLA },
    { id: p.rivalId, n: nombreDe(p.rivalId, p.rival) },
  ];
  /*
  | 07/12/2026: el cara a cara y el campo, hasta el minuto del deslizador. Las
  | filas del partido llevan las cifras hasta ese minuto y las de los otros
  | partidos (la media) sus cuentas a la misma altura; al final, tal cual.
  | Diferido para que arrastrar no se trabe.
  */
  const { datosTramo: datosAlMinuto, tramoDiferido } = useDatosDelTramo(datos, id, minutaje, tramo);
  const marcadorCampo = marcadorDelCampo(minutaje, tramo, partido.gf, partido.gc);
  /* El partido sólo está con las cifras del directo (aún sin la descarga de la temporada). */
  const deDirecto = datos.partidos.some((f) => String(f.partido ?? "") === id && (f as { deDirecto?: boolean }).deDirecto);
  const [verCara, setVerCara] = useState(false);

  return (
    <Bloque
      titulo="El partido, cara a cara"
      pregunta="¿Quién hizo más, cuándo mandó cada uno y desde dónde se remató?"
      icono={Swords}
      sello={<SelloFuente fuente="opta" poblacion={deDirecto ? "directo del partido" : "cifras del partido"} hasta={hasta} partidos={1} className="shrink-0" />}
    >
      <LecturaCara datos={datos} partido={id} rival={lados[1].n} sello={tramo ? <SelloPartidoEntero /> : null} />
      {/* 14/12/2026 (jueces, partido): fuera la nota ámbar «Pendiente de la descarga de Opta…»: lo que no tiene
          dato no se nombra. Con el directo, el sello lo dice y los tramos y la lista de remates no salen. */}
      {/* 16/11/2026 (expertos, ronda 17): 24 filas sin jerarquía; las 8 clave
          a la vista y el resto bajo «Ver todas las cifras». */}
      {/*
      | 26/11/2026, el analista: «el cara a cara de Opta a la izquierda y a la
      | derecha el visualizador de partido en el campo, como con Wyscout».
      | Lado a lado desde 1280 px; en tablet y móvil, el campo debajo.
      */}
      {/* 07/12/2026 (el analista): el deslizador de minuto, encima del cara a cara y del campo. */}
      {minutaje && (
        <MinutoPartido
          m={minutaje}
          desde={tramo?.desde ?? 0}
          hasta={tramo?.hasta ?? minutaje.fin}
          alCambiar={alTramo}
          nombres={nombresDelMinutaje(minutaje)}
          lectura={lecturaDelTramo(datosAlMinuto, id, minutaje, tramoDiferido)}
          videos={urlsTramoEnOpta(minutaje, tramo, id, partido.fecha)}
          seguido={segmentosTramo(minutaje, tramo, id, videoPartes)}
        />
      )}
      {/* 27/12/2026 (jueces, análisis; pedido en la ronda anterior): en el móvil el cara a cara y el campo van plegados tras el titular; desde 640 px, a la vista. */}
      <button
        type="button"
        onClick={() => setVerCara((v) => !v)}
        aria-expanded={verCara}
        className="mt-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 px-3 text-[13px] font-medium text-[#C8A96B] hover:border-[#C8A96B]/50 sm:hidden"
      >
        {verCara ? "Plegar el cara a cara ▴" : "Ver el cara a cara y el campo ▾"}
      </button>
      <div className={`mt-3 grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start ${verCara ? "" : "max-sm:hidden"}`}>
        <div className="min-w-0">
          <CaraACara datos={datosAlMinuto ?? datos} partido={id} teamId={CASTILLA_OPTA} principales={PRINCIPALES_CARA} conMedia xgDosDecimales={Boolean(tramo)} />
        </div>
        <CampoOpta
          datos={datosAlMinuto ?? datos}
          partido={id}
          rival={lados[1].n}
          marcador={marcadorCampo}
          fecha={partido.fecha}
          enCasa={enCasa}
          tramo={minutaje && tramoDiferido ? tramoEnFrase(minutaje, tramoDiferido.desde, tramoDiferido.hasta) : undefined}
        />
      </div>
      {!cargando && <GolesDelPartidoEnVideo goles={delPartido.filter((r) => r.gol)} />}
      {/* 27/11/2026 (idea de X): los remates del rival por zona, por partes y contra lo que concedemos. */}
      {!cargando && delPartido.length > 0 && <ZonasRemateRival delPartido={delPartido} remates={remates} partido={id} rival={lados[1].n} sello={tramo ? <SelloPartidoEntero /> : null} />}

      {/*
      | 20/11/2026 (ronda 4, marketing): «El partido» pasaba de tres pantallas.
      | A la vista, las claves, el cara a cara y los goles en vídeo; los tramos
      | y la lista de remates, tras «Ver más» (el 3D ya iba plegado).
      */}
      {!(deDirecto && !delPartido.length) && (
      <details className="group mt-5 min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
        <summary className="cursor-pointer list-none text-[12px] font-semibold uppercase tracking-[0.14em] text-white/70 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver más: quién mandó en cada tramo y todos los remates ▾</span>
          <span className="hidden group-open:inline">Plegar los tramos y los remates ▴</span>
        </summary>
        {/* Los goleadores ya van en la lista de remates de abajo (con su ficha y su vídeo): aquí, sólo en el dibujo. */}
        <Momentum datos={datos} partido={id} teamId={CASTILLA_OPTA} conGoleadores={false} />
        {cargando ? (
          <div className="mt-5 h-64 animate-pulse rounded-2xl bg-white/[0.05]" role="status" aria-label="Cargando los remates" />
        ) : (
          delPartido.length > 0 && <RematesDelPartido delPartido={delPartido} remates={remates} lados={lados} partido={id} rivalApp={partido.rival} />
        )}
      </details>
      )}
    </Bloque>
  );
}

/*
| LOS REMATES DE LOS DOS, EN UNA TARJETA (18/11/2026, ronda 22, marketing):
| antes, dos columnas que doblaban la altura. Ahora una pestaña Castilla /
| rival con el mapa, sus cifras contra la temporada y, debajo, cada remate con
| su tirador (a su ficha: la nuestra en Individual, la del rival en Scout
| individual) y su vídeo en Opta. Los goles, siempre a la vista; el resto,
| plegado.
*/
type Lado = { id: string; n: string };

function RematesDelPartido({ delPartido, remates, lados, partido, rivalApp }: { delPartido: Remate[]; remates: Remate[]; lados: Lado[]; partido: string; rivalApp: string }) {
  const [elegido, setElegido] = useState(lados[0].id);
  const lado = lados.find((l) => l.id === elegido) ?? lados[0];
  const nuestro = lado.id === CASTILLA_OPTA;
  const rs = useMemo(() => delPartido.filter((r) => r.teamId === lado.id).sort((a, b) => a.parte - b.parte || a.segundo - b.segundo), [delPartido, lado.id]);
  /* La temporada del equipo sin este partido: xG por remate y, por partido, xG y remates. */
  const referencia = useMemo<RefRemates | null>(() => {
    const resto = remates.filter((r) => r.teamId === lado.id && r.partido !== partido);
    const n = new Set(resto.map((r) => r.partido)).size;
    if (!resto.length || n < 3) return null;
    const xg = resto.reduce((a, r) => a + r.xG, 0);
    return { valor: xg / resto.length, partidos: n, xgPartido: xg / n, rematesPartido: resto.length / n };
  }, [remates, lado.id, partido]);
  const fichaDe = (tirador: string) =>
    nuestro ? fichaJugador(tirador) : `/scout-rival-individual?equipo=${encodeURIComponent(rivalApp)}&jugador=${encodeURIComponent(tirador)}`;
  const goles = rs.filter((r) => r.gol);
  const otros = rs.filter((r) => !r.gol);
  const fila = (r: Remate, i: number) => (
    <li key={`${r.parte}-${r.segundo}-${i}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-[12.5px]">
      <span className="w-9 shrink-0 font-semibold tabular-nums text-white/75">{r.minuto}′</span>
      {r.tirador ? (
        <Link href={fichaDe(r.tirador)} className="min-w-0 font-semibold text-[#C8A96B] underline-offset-2 hover:underline" title={nuestro ? "Su ficha en Individual" : "Su ficha en Scout rival individual"}>
          {r.tirador}
        </Link>
      ) : null}
      <span className={r.gol ? "font-semibold text-white" : "text-white/60"}>
        {r.gol ? (nuestro ? "Gol" : "Gol en contra") : r.tipo === "Post" ? "Al palo" : r.aPuerta ? "A puerta" : "Fuera o bloqueado"}
      </span>
      <span className="tabular-nums text-white/55">xG {dec(r.xG)}</span>
      <VideoOpta evento={r} tipo="shots" etiqueta="▶ Vídeo en Opta" descripcion={`Remate de ${r.tirador}, ${r.minuto}′`} />
    </li>
  );

  return (
    <div className="mt-5 min-w-0 border-t border-white/10 pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white">Remates del partido</h3>
        <Botonera etiqueta="De qué equipo" valor={lado.id} alCambiar={setElegido} opciones={lados.map((l) => ({ clave: l.id, nombre: l.n }))} />
      </div>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          {rs.length ? (
            <MapaRemates
              key={lado.id}
              remates={rs}
              ariaLabel={`Remates de ${lado.n} en el partido`}
              enContra={!nuestro}
              referenciaXgRemate={referencia}
              rotuloGoles={!nuestro ? "Nos marcaron" : undefined}
              maxAlto={360}
              lectura
            />
          ) : (
            <p className="text-sm text-white/55">No remató.</p>
          )}
        </div>
        {rs.length > 0 && (
          <div className="min-w-0">
            {goles.length > 0 && (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">{goles.length === 1 ? "El gol" : `Los ${goles.length} goles`}</p>
                <ol className="mt-1 divide-y divide-white/[0.06]">{goles.map(fila)}</ol>
              </>
            )}
            {otros.length > 0 && (
              <details className="group mt-2">
                <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-lg text-[12px] font-medium text-[#C8A96B] [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">
                    {goles.length
                      ? otros.length === 1
                        ? "Ver el otro remate, con su vídeo"
                        : `Ver los otros ${otros.length} remates, con su vídeo`
                      : otros.length === 1
                        ? "Ver el remate, con su vídeo"
                        : `Ver los ${otros.length} remates, uno a uno, con su vídeo`}
                  </span>
                  <span className="hidden group-open:inline">Ocultar los remates</span>
                </summary>
                <ol className="mt-1 divide-y divide-white/[0.06]">{otros.map(fila)}</ol>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/*
| LOS GOLES DEL PARTIDO EN VÍDEO (17/11/2026, ronda 21, análisis): antes el
| botón llevaba a todos nuestros goles de la temporada en Análisis de goles;
| ahora se ven aquí, los de este partido y de los dos equipos, con el mismo
| reproductor (`GolesDeSeguido`: corte de Opta o resumen de la RFEF). Se pide
| al asomar. Sin goles, no sale.
*/
function GolesDelPartidoEnVideo({ goles }: { goles: Remate[] }) {
  /* 27/11/2026 (ronda 9, fútbol): la petición sale al montar el panel (100 ms), sin esperar a que el bloque asome. */
  const { caja, abierto } = useAsoma<HTMLDivElement>(100);
  const lista = useMemo(() => [...goles].sort((a, b) => a.minuto - b.minuto), [goles]);
  if (!lista.length) return null;
  /*
  | 20/11/2026 (ronda 7, marketing): en escritorio quedaba un hueco en blanco
  | de ~120 px (el título y nada debajo mientras llegaban los vídeos, o para
  | siempre si ningún gol tenía vídeo). Ahora, mientras carga, una línea con
  | «Cargando…»; si ningún gol tiene vídeo, el bloque entero no sale.
  */
  const titulo = <h3 className="mb-2 text-sm font-semibold text-white">Los goles del partido en vídeo</h3>;
  const cargandoVideo = (
    <>
      {titulo}
      {/* 27/11/2026 (ronda 9, fútbol): mientras llega el vídeo, el hueco ya
          guardado con el póster de cada gol (minuto y goleador) y su ▶, en
          lugar de una línea de «Cargando…». */}
      <ul className="grid min-w-0 gap-2 sm:grid-cols-2" role="status" aria-label="Preparando el vídeo de los goles">
        {lista.map((g, i) => (
          <li key={`${g.partido}-${g.minuto}-${i}`} className="flex min-h-[56px] min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8A96B]/40 text-[#C8A96B]" aria-hidden>
              <Loader2 size={14} className="animate-spin" />
            </span>
            <span className="min-w-0 text-[13px] leading-snug text-white/80">
              <b className="tabular-nums">{g.minuto}′</b> · {g.tirador || nombreDe(g.teamId, g.equipo)}
              {/* 28/11/2026 (estilo, análisis y marketing): mientras llega el vídeo, desde dónde fue el tiro y cómo, no «preparando el vídeo». */}
              <span className="block text-[11px] text-white/55">{dondeFue(g)}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
  /* 28/11/2026 (estilo, fútbol): si el vídeo no llega en 12 s, cada gol con su minuto y su tiro, y a un toque «Análisis de goles», donde se ve en el campo. */
  const sinVideo = (reintentar: () => void) => (
    <>
      {titulo}
      <ul className="grid min-w-0 gap-2 sm:grid-cols-2" aria-label="Los goles del partido">
        {lista.map((g, i) => (
          <li key={`${g.partido}-${g.minuto}-${i}`} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] leading-snug text-white/80">
            <b className="tabular-nums">{g.minuto}′</b> · {g.tirador || nombreDe(g.teamId, g.equipo)}
            <span className="block text-[11px] text-white/55">{dondeFue(g)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex min-h-[36px] flex-wrap items-center gap-2 text-[12px] text-white/60" role="status">
        <Link
          href="/analisis-goles"
          className="inline-flex min-h-[32px] items-center rounded-xl border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50"
        >
          Verlos en Análisis de goles
        </Link>
        <button
          type="button"
          onClick={reintentar}
          className="inline-flex min-h-[32px] items-center rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/20"
        >
          Volver a pedir el vídeo
        </button>
      </p>
    </>
  );
  return (
    <div ref={caja} id="goles-del-partido" className="min-w-0 scroll-mt-44 [&:has(>*)]:mt-5 [&:has(>*)]:border-t [&:has(>*)]:border-white/10 [&:has(>*)]:pt-4">
      {abierto ? (
        <GolesDeSeguido
          goles={lista}
          titulo={lista.length === 1 ? "El gol del partido" : `Los ${lista.length} goles del partido`}
          conLista
          cabecera={titulo}
          mientras={cargandoVideo}
          ocultarSinVideo
          /* 20/11/2026 (jueces, ronda 8): a los 12 s sin vídeo, «Reintentar» en vez de «Cargando…» para siempre. */
          alAgotar={sinVideo}
        />
      ) : (
        cargandoVideo
      )}
    </div>
  );
}

/** Desde dónde fue el tiro de un gol («dentro del área, a 11 m · de cabeza · córner»), con las coordenadas de Opta (campo de 105 × 68). */
function dondeFue(g: Remate): string {
  const metros = Math.round(Math.hypot((100 - g.x) * 1.05, (g.y - 50) * 0.68));
  const cuerpo = /head/i.test(g.cuerpo) ? "de cabeza" : "";
  const como = SITUACION[g.situacion] ?? "";
  return [`${enArea(g.x, g.y) ? "dentro" : "fuera"} del área, a ${metros} m`, cuerpo, como].filter(Boolean).join(" · ");
}

/* El relieve del partido: lo deja scripts/opta-directo.mjs en opta:directo:<partido>. Si aún no está, el
   administrador lo pide (1-2 minutos, desde GitHub). */
/** El nombre corto del rival («Gimnàstic», «Murcia», «Andreu»): el mismo que la portada (lib/partido-frases). */
const cortoRival = nombreCorto;

/** Los goles esperados del partido por equipo, de la fila de Opta del cara a cara (para el panel del 3D). */
function xgDelPartido(datos: DatosOpta | null, partido: string): Record<string, number> | undefined {
  const filas = datos?.partidos.filter((f) => String(f.partido ?? "") === partido) ?? [];
  const m: Record<string, number> = {};
  for (const f of filas) if (typeof f.ExpG === "number" && Number.isFinite(f.ExpG)) m[String(f.teamId ?? "")] = f.ExpG;
  return Object.keys(m).length ? m : undefined;
}

/*
| EL PARTIDO EN 3D (18/11/2026, ronda 23, fútbol y guionista): plegado tras
| «Ver en 3D», como en la portada, con la conclusión a la vista: la MISMA
| frase del campo pisado que la portada (`fraseCampoPisado`). Dentro, el
| Castilla a la izquierda y primero en el marcador (`nuestroALaIzquierda`),
| en el mismo orden que el cara a cara. Se monta al pulsar.
*/

/** El minuto del eje del 3D (`minutoEje`: el reloj, con la 1.ª parte topada en el 45 y la 2.ª desde el 46) de un minuto del deslizador (tiempo de juego). */
function minutoDelEje(m: Minutaje, t: number, alFinal: boolean): number {
  const r = relojDeT(m.p, t);
  const v = alFinal ? Math.ceil(r.reloj - 1e-6) : Math.floor(r.reloj) + 1;
  return r.parte === 1 ? Math.min(45, Math.max(1, v)) : Math.max(46, v);
}

function RelieveDelPartido({
  partido,
  doc,
  recargar,
  xgFinal,
  minutaje,
  tramo,
}: {
  partido: string;
  doc: DocDirecto | null | undefined;
  recargar: () => void;
  xgFinal?: Record<string, number>;
  /** 07/12/2026 (jueces): con un tramo elegido arriba, la frase cuenta ese tramo; el dibujo 3D sigue siendo del partido entero. */
  minutaje?: Minutaje | null;
  tramo?: Tramo | null;
}) {
  const [pedido, setPedido] = useState(false);
  const [ver3d, setVer3d] = useState(false);
  const { admin } = useAdmin();
  useEffect(() => {
    if (!pedido || doc?.eventos?.filas?.length) return;
    const t = window.setInterval(recargar, 20_000);
    return () => window.clearInterval(t);
  }, [pedido, doc, recargar]);
  /* El Castilla primero. */
  const [x, y] = aObjetos(doc?.equipos ?? null).sort((p, q) => (p.teamId === CASTILLA_OPTA ? -1 : q.teamId === CASTILLA_OPTA ? 1 : 0));
  /* 17/11/2026 (ronda 19, fútbol): «manda el Castilla / manda el Gimnàstic»: el 3D toma una palabra del nombre. */
  const nom = (f: Record<string, unknown>) => (f.teamId === CASTILLA_OPTA ? "Castilla" : cortoRival(String(f.equipo ?? "")));
  const idX = x ? String(x.teamId ?? "") : "";
  const idY = y ? String(y.teamId ?? "") : "";
  const nomX = x ? nom(x) : "";
  const nomY = y ? nom(y) : "";
  /*
  | 20/11/2026 (jueces, ronda 8): «Pisamos campo rival el 62 %» no decía de qué
  | sale. Es por ACCIONES, no por tiempo: del evento a evento de Opta, las
  | acciones con balón (sin faltas ni saques de esquina o de falta) de los dos
  | equipos que caen en campo rival, y qué parte son nuestras (`retrato` →
  | `territorioRetrato`, con un suavizado de ~4 m en el campo). La base es el
  | recuento de esas acciones, sin suavizar.
  */
  /*
  | 07/12/2026 (jueces, los tres): con el tramo 60′-75′ elegido, la frase decía
  | «en el tramo final (desde el 75′)». Ahora, con un tramo, cuenta ese tramo
  | («Del 60′ al 75′, el Jaén pisó campo rival el 64 %; en el partido entero,
  | nosotros el 55 %») con su base, y el dibujo 3D, que es del partido entero,
  | lo dice con la etiqueta. Sin tramo, la frase de siempre.
  */
  const { frase, base, enTramo } = useMemo(() => {
    if (!doc?.eventos?.filas?.length || !idX || !idY) return { frase: null, base: null, enTramo: false };
    const ev = leeEventos(doc.eventos);
    const r = retrato(ev, idX, idY);
    const ventana = minutaje && tramo ? { d: minutoDelEje(minutaje, tramo.desde, false), h: tramo.hasta >= minutaje.fin ? r.minutos - 1 : minutoDelEje(minutaje, tramo.hasta, true) } : null;
    const enCampoRival = (id: string) =>
      ev.filter((e) => {
        if (e.teamId !== id || NO_ES_ACCION.has(e.tipo) || (e.x === 0 && e.y === 0) || e.x < 50) return false;
        if (!ventana) return true;
        const m = minutoEje(e);
        return m >= ventana.d && m <= ventana.h;
      }).length;
    const nX = enCampoRival(idX);
    const nY = enCampoRival(idY);
    const pct = (v: number) => `${Math.round(v * 100)} %`;
    let texto: string | null = null;
    if (ventana && minutaje && tramo) {
      const t = territorioEntre(r, ventana.d, ventana.h);
      const total = territorioRetrato(r, null);
      if (t != null) {
        const n = tramoEnFrase(minutaje, tramo.desde, tramo.hasta);
        const cuando = n.startsWith("la ") ? `En ${n}` : `${n.charAt(0).toUpperCase()}${n.slice(1)}`;
        const nuestro = idX === CASTILLA_OPTA;
        const quien = t >= 0.5 ? (nuestro ? `pisamos campo rival el ${pct(t)}` : `el ${nomX} pisó campo rival el ${pct(t)}`) : `el ${nomY} pisó campo rival el ${pct(1 - t)}`;
        const entero = total == null ? "" : `; en el partido entero, ${nuestro ? "nosotros" : `el ${nomX}`} el ${pct(total)}`;
        texto = `${cuando}, ${quien}${entero}.`;
      }
    }
    return {
      frase: texto ?? fraseCampoPisado(r, nomX, nomY, idX === CASTILLA_OPTA),
      base: nX + nY > 0 ? { nX, nY } : null,
      enTramo: texto != null,
    };
  }, [doc, idX, idY, nomX, nomY, minutaje, tramo]);
  if (doc === undefined) return null;
  const hay = !!(doc?.eventos?.filas?.length && x && y);
  return (
    <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="El partido en 3D">
      <h3 className="text-[12px] font-semibold uppercase tracking-[0.18em] text-white/60">El partido en 3D</h3>
      <div className="mt-1 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 flex-1 basis-[260px] text-[15px] font-semibold leading-snug text-white">
          {/* 07/12/2026 (2.ª ronda): la frase del tramo lleva su sello; el de «Partido entero» va con el dibujo. */}
          {enTramo && minutaje && tramo ? <SelloTramo texto={nombreTramo(minutaje, tramo.desde, tramo.hasta)} className="mb-1 mr-1.5" /> : null}
          {frase ?? "Quién mandó en cada tramo y dónde llegaron los remates, minuto a minuto."}
          {frase && base ? (
            <span className="mt-1 block text-[12px] font-normal leading-snug text-white/60">
              Por acciones, no por tiempo: {enTramo ? "en el tramo, " : ""}de las {base.nX + base.nY} acciones con balón en campo rival de los dos equipos (sin faltas ni córners), {base.nX} son de {nomX} y {base.nY} de {nomY}
              {enTramo && base.nX + base.nY < BASE_TRAMO ? " (tendencia: pocas acciones)" : ""}. Opta, evento a evento.
            </span>
          ) : null}
        </p>
        {/* Con un tramo, el dibujo 3D no lo sigue: recorre el partido entero. */}
        {hay && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
          {tramo ? <SelloPartidoEntero /> : null}
          <button
            type="button"
            onClick={() => setVer3d((v) => !v)}
            aria-expanded={ver3d}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-[13px] font-semibold text-[#C8A96B] hover:border-[#C8A96B]/50"
          >
            <Mountain className="h-4 w-4" aria-hidden />
            {ver3d ? "Plegar el 3D" : "Ver en 3D"}
            <ChevronDown className={`h-4 w-4 transition-transform ${ver3d ? "rotate-180" : ""}`} aria-hidden />
          </button>
          </div>
        )}
      </div>
      {hay && ver3d ? (
        <>
          <p className="mb-2 mt-2 text-[12px] text-white/60">
            Minuto a minuto: la altura es la presión de ataque y cada pico, un remate (más alto, más xG). {nomX}, a la izquierda y primero en el marcador del 3D; {nomY}, a la derecha.
            {tramo ? " El 3D recorre el partido entero, no sólo el tramo elegido." : ""}
          </p>
          <RelievePartido
            quietoAlFinal
            nuestroALaIzquierda
            xgFinal={xgFinal}
            eventos={doc!.eventos}
            a={{ teamId: idX, nombre: nomX, color: String(x.color ?? ""), campo: String(x.campo ?? "") }}
            b={{ teamId: idY, nombre: nomY, color: String(y.color ?? ""), campo: String(y.campo ?? "") }}
            partido={partido}
          />
        </>
      ) : !hay && admin ? (
        <button
          type="button"
          disabled={pedido}
          onClick={() => {
            setPedido(true);
            void fetch("/api/opta/directo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partido, duracion: 15 }) });
          }}
          className="mt-2 rounded-xl bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
        >
          {pedido ? "Pedido a Opta: sale aquí en 1-2 minutos…" : "Cargar el relieve y los mapas de este partido"}
        </button>
      ) : null}
    </section>
  );
}
