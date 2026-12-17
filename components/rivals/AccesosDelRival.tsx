"use client";

/*
|--------------------------------------------------------------------------
| ACCESOS DEL RIVAL: LA MISMA TIRA BAJO EL TÍTULO DE CADA PANTALLA (16/11/2026)
|--------------------------------------------------------------------------
|
| Ronda 18 (jueces de fútbol, análisis y marketing): «los enlaces entre
| pantallas del rival no están en un sitio fijo; Sus goles en vídeo, ABP, Plan
| y Duelos aparecen según la pantalla y casi nunca en la cabecera». Aquí está
| ese sitio fijo, igual en las ocho pantallas del rival y del partido:
|
|   ▶ Sus goles en vídeo · ▶ Cómo le marcan · ▶ Su último partido
|   Plan de partido J13 · Plantilla · Colectivo · Individual · ABP · Área ·
|   Duelos · Pizarra táctica · Pizarra ABP
|
| Cada enlace lleva el rival puesto con las dos llaves (`?equipo=` y
| `?rival=`, ver `lib/rivals/rival-en-curso.ts`): la pantalla sabe una y la
| otra se busca en la hoja RIVALES (la caché de `/api/rivals`, la que ya baja
| cualquier pantalla del área). La de la pantalla en la que se está no sale.
| Los vídeos se abren en un modal sin salir de la pantalla.
|
| Además deja apuntado el rival para la tira de pestañas de la sección.
|
| 01/12/2026 (experto de usabilidad): cada enlace dice el nombre de su entrada
| del menú (`SECCIONES`), el mismo que en el menú, en las migas y en el título
| de la pantalla. Y no se repite lo que ya está a la vista: fuera las
| pantallas de la sección en la que se está (ya van en la tira de la sección)
| y la propia. El Plan va como un chip más, sin el oro de «estás aquí».
*/

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { ModalGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { AccesoClipsHudl } from "@/components/rivals/ClipsDeHudl";
import type { LadoGoles, Tipo } from "@/components/rivals/GolesDelRivalEnVideo";
import { cargaResumenesRfef, mismoEquipo as esElMismo, urlResumen } from "@/lib/rivals/resumen-de-partido";
import type { ResumenRfef } from "@/lib/rivals/resumenes-rfef";
import { aJornada, mismoEquipo, type FilaRival, type JornadaRival } from "@/lib/abp/jornada";
import { traeJson } from "@/lib/hojaCsv";
import { cargaCalendario } from "@/hooks/useCalendario";
import { alrededorDe } from "@/lib/castilla/calendario";
import { rutasDe } from "@/components/ui/sidebar";
import { dondeEsta, nombreEnMenu } from "@/components/ui/Migas";
import { trackModuleVisit } from "@/lib/module-usage";
import { conRivalEnUrl, fijaRivalEnCurso } from "@/lib/rivals/rival-en-curso";

type Destino = { ruta: string; texto: string; title: (equipo: string) => string };

const BASE: Destino[] = [
  { ruta: "/match-preparation", texto: "Plan de partido", title: (e) => `El plan contra ${e}` },
  { ruta: "/rivals", texto: "Ficha del rival", title: (e) => `La plantilla de ${e}, con el once probable` },
  { ruta: "/scout-rival-collective", texto: "Cómo juega", title: (e) => `Cómo juega ${e}, fase a fase` },
  { ruta: "/scout-rival-individual", texto: "Sus jugadores en vídeo", title: (e) => `Los vídeos de los jugadores de ${e}` },
  { ruta: "/scout-rival-abp", texto: "Su balón parado", title: (e) => `El balón parado de ${e}, a favor y en contra` },
  { ruta: "/scout-rival-area", texto: "Sus centros", title: (e) => `Cómo centra ${e} y cómo defiende los centros` },
  /* 01/12/2026 (navegación, fase 3): sus goles también, que estaban en otra sección. */
  { ruta: "/analisis-goles", texto: "Sus goles", title: (e) => `Cómo marca ${e} y cómo le marcan` },
  { ruta: "/duelos", texto: "Duelos", title: (e) => `Nuestro once contra el de ${e}, puesto a puesto` },
  { ruta: "/pizarra-tactica", texto: "Pizarra táctica", title: () => "Los onces de la semana en la pizarra" },
  { ruta: "/abp-pizarra", texto: "Pizarra ABP", title: (e) => `Las diapositivas de balón parado contra ${e}` },
];

const DESTINOS: Destino[] = BASE.map((d) => ({ ...d, texto: nombreEnMenu(d.ruta, d.texto) }));

const CHIP =
  "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-white/15 bg-white/[0.03] px-3 py-1 text-[13px] font-medium text-white/75 transition hover:border-[#C8A96B] hover:text-white sm:min-h-0";

/**
 * La fila de la hoja que le toca a este equipo: el próximo partido contra él y, si ya se jugaron los dos, el último.
 *
 * `jugadaHasta` (21/11/2026): la última jornada jugada según BeSoccer (`alrededorDe`, la regla de la portada).
 * Con ella manda la jornada y no la fecha de la hoja, que es la del calendario de principio de temporada: la J13
 * se jugó el viernes 20/11 y la hoja la tenía el domingo 22, así que el sábado seguía «por venir».
 */
export function filaDelEquipo(jornadas: JornadaRival[], equipo: string, hoy: string, jugadaHasta = 0) {
  const suyas = jornadas.filter((j) => mismoEquipo(j.equipo, equipo));
  const porVenir = suyas
    .filter((j) => (jugadaHasta > 0 && Number(j.jornada) > 0 ? Number(j.jornada) > jugadaHasta : !j.fecha || j.fecha >= hoy)).sort((a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999"));

  return porVenir[0] ?? [...suyas].sort((a, b) => b.fecha.localeCompare(a.fecha))[0] ?? null;
}

/* Una línea del desplegable «Más». */
const MENU_MAS =
  "flex min-h-10 items-center rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white sm:min-h-0";

/* Chip de oro de los vídeos (el mismo que el de la tira de VideosDelRival). */
const CHIP_VIDEO =
  "inline-flex min-h-9 min-w-0 shrink-0 items-center whitespace-nowrap justify-center rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1 text-center text-[13px] font-semibold leading-tight text-[#C8A96B] transition-colors hover:border-[#C8A96B]/70 hover:bg-[#C8A96B]/20 sm:min-h-0";

/* ¿Pantalla de escritorio (sm, 640 px)? En el servidor se da por escritorio; el móvil se corrige al hidratar. */
const ANCHO = "(min-width: 640px)";
const suscribeAncho = (avisa: () => void) => {
  const mq = window.matchMedia(ANCHO);

  mq.addEventListener("change", avisa);

  return () => mq.removeEventListener("change", avisa);
};
const useEsAncho = () =>
  useSyncExternalStore(
    suscribeAncho,
    () => window.matchMedia(ANCHO).matches,
    () => true,
  );

/*
| LOS TRES VÍDEOS DEL RIVAL (01/12/2026, 3.ª ronda de expertos): «▶ Sus goles en
| vídeo», «▶ Cómo le marcan» y «▶ Su último partido», sin el «Sus goles ›» de al
| lado, que repetía la pantalla Sus goles (ya está en la tira de la sección).
| Es el mismo pop-up que el de la portada (`ModalGolesEnVideo`).
*/
function VideosEnLaTira({ rival, tipo }: { rival: string; tipo: Tipo }) {
  const [abierto, setAbierto] = useState<LadoGoles | null>(null);
  const [sinGolesDe, setSinGolesDe] = useState<string | null>(null);
  const [resumenes, setResumenes] = useState<ResumenRfef[]>([]);
  const sinGoles = sinGolesDe === rival;

  useEffect(() => {
    let cancelado = false;

    cargaResumenesRfef().then((lista) => {
      if (!cancelado) setResumenes(lista);
    });

    return () => {
      cancelado = true;
    };
  }, []);

  const ultimo = useMemo(
    () => resumenes.filter((r) => esElMismo(r.local, rival) || esElMismo(r.visitante, rival)).sort((a, b) => b.temporada - a.temporada || b.jornada - a.jornada)[0] ?? null,
    [resumenes, rival],
  );

  const cierra = useCallback(() => setAbierto(null), []);
  const alVacio = useCallback(() => {
    setSinGolesDe(rival);
    setAbierto(null);
  }, [rival]);

  const abre = (lado: LadoGoles) => {
    trackModuleVisit("/analisis-goles");
    setAbierto(lado);
  };

  return (
    <>
      {!sinGoles && (
        <>
          <button type="button" className={CHIP_VIDEO} onClick={() => abre("favor")} title={`Los goles de ${rival}, de seguido o uno a uno`}>
            {tipo === "abp" ? "▶ Sus goles a balón parado" : "▶ Sus goles en vídeo"}
          </button>
          <button type="button" className={CHIP_VIDEO} onClick={() => abre("contra")} title={`Los goles que le han marcado a ${rival}: por dónde hacerle daño`}>
            {tipo === "abp" ? "▶ Cómo le marcan a balón parado" : "▶ Cómo le marcan"}
          </button>
        </>
      )}
      {ultimo && (
        <a
          href={urlResumen(ultimo)}
          target="_blank"
          rel="noreferrer"
          className={CHIP_VIDEO}
          title={`Resumen de la RFEF · J${ultimo.jornada}: ${ultimo.local} ${ultimo.golesLocal}-${ultimo.golesVisitante} ${ultimo.visitante}`}
        >
          ▶ Su último partido
        </a>
      )}
      {abierto && <ModalGolesEnVideo equipo={rival} lado={abierto} tipo={tipo} etiqueta={`${rival} · vídeo`} alCerrar={cierra} alVacio={alVacio} />}
    </>
  );
}

/** Los que se ven siempre (17/11/2026, ronda 20, marketing): el resto, en «Más». */
const PRINCIPALES = ["/match-preparation", "/duelos", "/scout-rival-abp"];

export function AccesosDelRival({
  equipo = "",
  rivalId = "",
  aqui,
  tipoVideo = "todos",
  className = "",
  principales = PRINCIPALES,
  videosEnMas = false,
  accion,
  todoEnMas = false,
}: {
  /** El nombre del equipo, si la pantalla lo sabe. */
  equipo?: string;
  /** El `ID` de la fila RIVALES, si la pantalla lo sabe. */
  rivalId?: string;
  /** La ruta de la pantalla en la que se está: su enlace no sale. */
  aqui: string;
  /** «abp» en ABP del rival: los goles en vídeo, a balón parado. */
  tipoVideo?: Tipo;
  className?: string;
  /** Las rutas que van a la vista; las demás, en «Más». */
  principales?: string[];
  /** En la pizarra (charla), los vídeos también van en «Más»: el campo manda. */
  videosEnMas?: boolean;
  /** 15/12/2026 (jueces, Ficha del rival): la acción principal de la pantalla («Informe»), la primera de la tira. */
  accion?: ReactNode;
  /**
   * 15/12/2026 (jueces, Ficha del rival): a la vista sólo `accion` y las `principales`; los vídeos,
   * los clips de Hudl y el resto, en «Más» (que se sigue llamando «Más»), también en el escritorio.
   */
  todoEnMas?: boolean;
}) {
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);
  const [hoy, setHoy] = useState("");
  const [jugadaHasta, setJugadaHasta] = useState(0);
  const esAncho = useEsAncho();

  useEffect(() => {
    let vivo = true;

    Promise.all([traeJson<unknown>("/api/rivals?action=rivales"), cargaCalendario()])
      .then(([data, partidos]) => {
        if (!vivo || !Array.isArray(data)) return;

        setHoy(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date()));
        setJugadaHasta(alrededorDe(partidos, Date.now()).anterior?.jornada ?? 0);
        setJornadas((data as FilaRival[]).filter((fila) => fila && typeof fila === "object").map(aJornada));
      })
      .catch(() => {
        /* Sin la hoja, los enlaces llevan la llave que se sepa. */
      });

    return () => {
      vivo = false;
    };
  }, []);

  /* Las dos llaves: la que trae la pantalla y la que se busca en la hoja. */
  const fila = useMemo(() => {
    if (rivalId) {
      const atada = jornadas.find((j) => j.id === rivalId);

      if (atada) return atada;
    }

    return equipo && hoy ? filaDelEquipo(jornadas, equipo, hoy, jugadaHasta) : null;
  }, [jornadas, rivalId, equipo, hoy, jugadaHasta]);

  const nombre = equipo || fila?.equipo || "";
  const id = rivalId || fila?.id || "";
  const jornada = fila?.jornada ? `J${fila.jornada}` : "";

  useEffect(() => {
    if (nombre || id) fijaRivalEnCurso({ equipo: nombre, id });
  }, [nombre, id]);

  if (!nombre && !id) return null;

  const llaves = { equipo: nombre, id };
  /* Fuera la propia pantalla y las de su sección: ésas ya están en la tira de la sección (NavSeccion). */
  const deLaSeccion = new Set(dondeEsta(aqui)?.seccion.entradas.flatMap(rutasDe) ?? []);
  const destinos = DESTINOS.filter((d) => d.ruta !== aqui && !deLaSeccion.has(d.ruta));
  /*
  | En el móvil (01/12/2026, 3.ª ronda de expertos) a la vista sólo van los tres
  | vídeos; las pantallas y los clips de Hudl, en «Más», para que antes del rival
  | no haya tres capas de botones.
  */
  /* 07/12/2026 (juez de fútbol, móvil): el Plan de partido también a la vista, que es lo que se busca el miércoles; el resto, en «Más». */
  const enMovil = (d: Destino) => d.ruta === "/match-preparation" && principales.includes(d.ruta);
  const aLaVista = esAncho ? destinos.filter((d) => principales.includes(d.ruta)) : destinos.filter(enMovil);
  const enMas = esAncho ? destinos.filter((d) => !principales.includes(d.ruta)) : destinos.filter((d) => !enMovil(d));

  const enlace = (d: Destino, enMenu = false) => {
    const href = d.ruta === "/pizarra-tactica" ? "/pizarra-tactica?once=1" : conRivalEnUrl(d.ruta, llaves);

    return (
      <Link
        key={d.ruta}
        href={href}
        title={d.title(nombre || "este rival")}
        onClick={() => trackModuleVisit(d.ruta)}
        className={
          enMenu
            ? MENU_MAS
            : CHIP
        }
      >
        {d.ruta === "/match-preparation" && jornada ? `${d.texto} ${jornada}` : d.texto}
      </Link>
    );
  };

  const videosAlMenu = videosEnMas || todoEnMas;
  const videos = nombre ? <VideosEnLaTira key={`${nombre}-${tipoVideo}`} rival={nombre} tipo={tipoVideo} /> : null;

  return (
    <nav
      aria-label={nombre ? `Más de ${nombre}` : "Más de este rival"}
      data-export-hide
      className={`relative min-w-0 ${className}`}
    >
      {/*
        En varias filas también en el móvil (17/11/2026, jueces de marketing): la
        fila que se deslizaba cortaba «Sus goles en vídeo / Cómo le marcan / Plan»
        a la derecha y el resto no se veía.
        Ronda 20 (17/11/2026, marketing y análisis): doce chips en cada cabecera
        eran mucho. A la vista, el vídeo, el Plan y dos más; el resto en «Más».
      */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 pb-1">
        {accion}
        {!videosAlMenu && videos}
        {/* Los clips de Hudl de sus jugadores, para bajar al portátil (17/11/2026). Sin listas en Hudl no sale. */}
        {nombre && esAncho && !todoEnMas && <AccesoClipsHudl equipo={nombre} className={CHIP} />}
        {aLaVista.map((d) => enlace(d))}
        {(enMas.length > 0 || videosAlMenu || (!esAncho && Boolean(nombre))) && (
          <details className="group relative open:basis-full sm:open:basis-auto">
            <summary
              className={`${CHIP} cursor-pointer list-none gap-1 [&::-webkit-details-marker]:hidden`}
              title={nombre ? `Más pantallas de ${nombre}, con el rival ya puesto` : "Más pantallas de este rival"}
            >
              {/* 17/12/2026 (2.ª vuelta del estilo común, marketing): con todo dentro, el menú se llama «Ir a ▾», como en el kit. */}
              {videosEnMas ? "Ir a…" : todoEnMas ? "Ir a" : "Más"}
              <span aria-hidden className="text-[11px] transition group-open:rotate-180">▾</span>
            </summary>
            <div className="mt-1.5 grid grid-cols-2 gap-0.5 rounded-xl border border-white/10 bg-[#11161C] p-1.5 shadow-xl sm:absolute sm:right-0 lg:right-auto lg:left-0 sm:z-40 sm:w-64 sm:grid-cols-1">
              {videosAlMenu && videos && <div className="col-span-2 flex flex-wrap gap-1.5 border-b sm:col-span-1 border-white/[0.08] px-1 pb-2 pt-1">{videos}</div>}
              {nombre && (!esAncho || todoEnMas) && <AccesoClipsHudl equipo={nombre} className={MENU_MAS} />}
              {enMas.map((d) => enlace(d, true))}
            </div>
          </details>
        )}
      </div>
    </nav>
  );
}

export default AccesosDelRival;
