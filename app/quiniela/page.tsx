"use client";

/**
 * LA QUINIELA DE LA SEMANA.
 *
 * Lo único de la plataforma que no es trabajo: cada uno pone su 1-X-2 a los
 * nueve partidos de la jornada —los de la liga sin el Castilla—, se meten los
 * resultados el lunes y el acierto se cuenta solo. El cuerpo técnico compite
 * entre sí toda la temporada.
 *
 * **Cada uno entra con su correo** (`/api/quiniela/cuenta`) y sólo puede tocar
 * lo suyo. La apuesta es un borrador hasta que se pulsa «Guardar mi apuesta»,
 * se puede cambiar las veces que haga falta y **se cierra el viernes a las
 * 12:00**, hora de Madrid (`lib/quiniela/cierre.ts`). Todo eso lo comprueba el
 * servidor (`/api/quiniela/guardar`), no esta pantalla: aquí sólo se enseña.
 *
 * **El calendario es dato del repositorio** (`lib/quiniela/calendario.ts`), no
 * de la hoja: son treinta y ocho jornadas que no cambian, y en el proyecto no
 * había ninguna fuente con la jornada completa —sólo el partido del Castilla—,
 * así que se volcó una vez del Excel que trajo el cuerpo técnico.
 *
 * **Lo que se rellena vive en Supabase**, en un documento por temporada
 * (`quiniela`), con los pronósticos de cada uno y los resultados. Las reglas
 * de acierto están aparte, en `lib/quiniela/modelo.ts`, para poder
 * comprobarlas sin abrir el navegador: el ranking es lo único que la gente va
 * a discutir.
 */

import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { enlacesDelRival, useJornadasRivales } from "@/components/rivals/EnlacesDelRival";
import { filaDelEquipo } from "@/components/rivals/AccesosDelRival";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { hoyMadrid } from "@/lib/apuestas/modelo";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ImagePlus,
  ListOrdered,
  Lock,
  Megaphone,
  Music,
  Quote,
  Save,
  Smile,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import {
  AbpHeader,
  Button,
  Dialog,
  EmptyState,
  Field,
  Notice,
  Panel,
  SaveState,
  TextArea,
  sePuedeDescartar,
} from "@/components/abp/ui";
/* 17/12/2026 (estilo visual común): Bloque, Heroe, Delta, ⓘ, Pastilla, Segmentos y «Ir a ▾» del kit. */
import { Bloque, Delta, Desplegable, Heroe, InfoTip, Segmentos, type PuntoMini } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { EnviarMiQuiniela } from "@/components/quiniela/EnviarMiQuiniela";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useAhora, useQuinielaDoc } from "@/hooks/useQuinielaDoc";
import { useQuinielaSesion } from "@/hooks/useQuinielaSesion";
import { nombreOficial } from "@/lib/equipos/nombres";
import { SelectorModoEquipo, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { cuandoCierra, estadoDe, estadoPara, instanteDeCierre } from "@/lib/quiniela/cierre";
import {
  JORNADAS,
  NOMBRE_DEL_SIGNO,
  SIGNOS,
  bloqueCerrado,
  bloqueDe,
  cuentaLaJornada,
  jornadaDeHoy,
  jornadaVacia,
  marcadorDe,
  partidosDe,
  primeraJornadaDe,
  noCuentaEnBlanco,
  ranking,
  rankingDeBloque,
  rarezasDe,
  type ExtrasJugador,
  type JornadaQuiniela,
  type Signo,
} from "@/lib/quiniela/modelo";
import { Acceso } from "@/components/quiniela/Acceso";
import { Avatar } from "@/components/quiniela/Avatar";
import { EstadoJornada } from "@/components/quiniela/EstadoJornada";
import { ChipVivo, useMarcadoresOpta, useVivoOpta } from "@/components/quiniela/VivoOpta";
import { Historico } from "@/components/quiniela/Historico";
import { CLAVE_HORARIOS, conHorasRfef, type DocHorarios } from "@/lib/quiniela/horarios";
import { traeOpta } from "@/lib/opta";
import { Parrilla } from "@/components/quiniela/Parrilla";
import {
  INICIALES_SIN_DUENO,
  JUEGAN_POR_DEFECTO,
  PERSONA_POR_SLUG,
  STAFF,
  nombreCorto,
} from "@/lib/quiniela/staff";

/**
 * El día de hoy en "2026-09-16", que es como se guardan las fechas.
 * 20/11/2026: en hora de Madrid, como el cierre; con la del aparato, un
 * portátil en otro huso abría la jornada equivocada cerca de medianoche.
 */
/** «A. Isla, M. Chena y V. Cea» (07/12/2026, juez de fútbol: salía «A. Isla y M. Chena y V. Cea»). */
function juntaNombres(n: string[]) {
  return n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`;
}

type FilaDistancia = { jugados: number; porcentaje: number; aciertos: number };

/*
| La distancia al líder, comparable (07/12/2026, jueces). Con los mismos
| partidos jugados, en aciertos; si no (entró más tarde), en puntos de
| porcentaje con las cifras redondeadas que se ven («45 %» frente a «52 %»: −7).
*/
function distanciaEntre(lider: FilaDistancia | null, fila: FilaDistancia) {
  if (!lider) return { d: 0, enPuntos: false, corto: "", largo: "" };
  if (fila.jugados !== lider.jugados) {
    const d = Math.round(lider.porcentaje) - Math.round(fila.porcentaje);
    /* 14/12/2026 (guionista): «−7 puntos» se confundía con los puntos de la liga. */
    return { d, enPuntos: true, corto: `${d} ${d === 1 ? "pt" : "pts"} de acierto`, largo: `a ${d} ${d === 1 ? "punto" : "puntos"} de porcentaje del líder (${fila.jugados} partidos frente a sus ${lider.jugados})` };
  }
  const d = lider.aciertos - fila.aciertos;
  return { d, enPuntos: false, corto: `${d} ${d === 1 ? "acierto" : "aciertos"}`, largo: `a ${d} ${d === 1 ? "acierto" : "aciertos"} del líder` };
}

/** «2026-12-11T19:00» → «vie 11 · 19:00»; «2026-12-13» → «dom 13» (sin hora, no se inventa). */
function diaHora(cuando: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(cuando ?? "");
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const dia = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getUTCDay()];
  const hora = m[4] && !(m[4] === "00" && m[5] === "00") ? ` · ${m[4]}:${m[5]}` : "";
  return `${dia} ${Number(m[3])}${hora}`;
}

function hoyTexto() {
  return hoyMadrid(new Date());
}

/** "2026-08-30" → "30 ago". */
function fechaCorta(fecha: string) {
  if (!fecha) return "";

  const [, mes, dia] = fecha.split("-");

  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

  return `${Number(dia)} ${meses[Number(mes) - 1] ?? ""}`;
}

/** Dos listas de signos iguales, contando un hueco que falta como vacío. */
function mismosSignos(a: (Signo | null)[], b: (Signo | null)[], largo: number) {
  for (let i = 0; i < largo; i += 1) {
    if ((a[i] ?? null) !== (b[i] ?? null)) return false;
  }

  return true;
}

/*
| 17/11/2026 (marketing): los escudos de BeSoccer —los mismos de /laboratorio/
| escudos— junto a cada equipo de la jornada. Si no llegan, el nombre solo.
*/
/* 17/11/2026 (marketing): con el escudo, su puesto y su balance en la liga (BeSoccer). */
type EquipoLiga = { escudo?: string; puesto?: number; puntos?: number; balance?: string };

const EscudosLiga = createContext<Map<string, EquipoLiga>>(new Map());

function useEscudosLiga() {
  const [mapa, setMapa] = useState<Map<string, EquipoLiga>>(() => new Map());

  useEffect(() => {
    let cancelado = false;

    (async () => {
      try {
        const respuesta = await fetch("/api/data-analisis?escudos=1");

        if (!respuesta.ok) return;

        const datos = await respuesta.json();
        const lista: { equipo?: string; escudo?: string; puesto?: number; puntos?: number; balance?: string }[] =
          Array.isArray(datos?.escudos) ? datos.escudos : [];

        if (cancelado) return;

        setMapa(
          new Map(
            lista
              .filter((uno) => uno.equipo && uno.escudo)
              .map(
                (uno) =>
                  [
                    nombreOficial(uno.equipo as string),
                    {
                      escudo: (uno.escudo as string).startsWith("/")
                        ? (uno.escudo as string)
                        : `/api/rivals/foto?url=${encodeURIComponent(uno.escudo as string)}`,
                      puesto: typeof uno.puesto === "number" ? uno.puesto : undefined,
                      puntos: typeof uno.puntos === "number" ? uno.puntos : undefined,
                      balance: uno.balance,
                    },
                  ] as const,
              ),
          ),
        );
      } catch {
        /* Sin escudos, los nombres solos. */
      }
    })();

    return () => {
      cancelado = true;
    };
  }, []);

  return mapa;
}

/*
| 19/11/2026: la quiniela depende de la hora (cuenta atrás, jornada de hoy,
| cierre del viernes) y el servidor no está en la hora de Madrid ni en el
| mismo segundo: React avisaba de hidratación (#418). Se pinta en el aparato;
| el servidor deja el marco con la carga.
*/
const nadaQueOir = () => () => {};

export default function QuinielaPage() {
  const montado = useSyncExternalStore(nadaQueOir, () => true, () => false);

  if (!montado) {
    return (
      <main className="min-h-screen bg-[#0B0F14] text-white">
        <div className="flex">
          <Sidebar />
          <section className="flex min-w-0 flex-1 flex-col">
            <Topbar />
            <div className="mx-auto w-full max-w-[1400px] space-y-3 px-4 py-6 md:px-8" aria-label="Cargando la quiniela" aria-busy="true">
              <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
              <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
            </div>
          </section>
        </div>
      </main>
    );
  }

  return <Quiniela />;
}

function Quiniela() {
  const ahora = useAhora();

  const escudosLiga = useEscudosLiga();

  /* El día de Madrid, para buscar la fila RIVALES de cada equipo (su próximo partido). */
  const hoy = useMemo(() => hoyMadrid(ahora), [ahora]);

  const [jornada, setJornada] = useState(() => jornadaDeHoy(hoyTexto()));

  /* Si la jornada que se mira ya no se puede tocar. */
  const plazoGeneral = useMemo(() => estadoDe(jornada, ahora), [jornada, ahora]);

  /*
  | EL FIN DE SEMANA DE LA JORNADA.
  |
  | Desde que se cierra —el viernes a las 12:00— hasta tres días después, que
  | es cuando se juega y cuando el trabajo nocturno va escribiendo los
  | resultados que baja de BeSoccer. Fuera de esa ventana no hay nada que
  | esperar, y no se pide nada.
  */
  const enJuego = useMemo(() => {
    if (!plazoGeneral.cerrada || !plazoGeneral.viernes) return false;

    /* Las 12:00 de Madrid, no de UTC: con «T12:00:00Z» la ventana empezaba a
       las 14:00 en verano y durante dos horas no se releía nada. */
    const desde = instanteDeCierre(plazoGeneral.viernes).getTime();

    const dias = (ahora.getTime() - desde) / 86_400_000;

    return dias >= 0 && dias <= 3.5;
  }, [plazoGeneral, ahora]);

  /*
  | La pantalla se relee sola mientras la jornada está en juego.
  |
  | 07/12/2026: los resultados salen de Opta y la pantalla va a la vez que el
  | directo (el analista: «que la quiniela se actualice a la vez»). Cada
  | partido enseña su marcador de Opta cada minuto (useVivoOpta) y, con algún
  | partido en juego o recién acabado, el documento se relee cada minuto para
  | que el 1-X-2 que escribe el ordenador del club entre en cuanto acaba.
  */
  const vivos = useVivoOpta(jornada, enJuego);

  const hayVivo = vivos.some((v) => v && v.estado !== "por empezar");

  const { doc, estado, guardadoEn, guarda, recarga, leidoPara } = useQuinielaDoc(
    hayVivo ? 60_000 : enJuego ? 120_000 : 0,
  );

  const sesion = useQuinielaSesion();

  /* Quién ha entrado. Lo dice la cookie, que sólo lee el servidor. */
  const yo = sesion.yo?.slug ?? null;

  /*
  | 20/11/2026 (ronda 5, marketing): un solo «Entrar». La franja «Entra con
  | tu correo… · Entrar» repetía el «Entrar para apostar» de la tarjeta de
  | cierre; ahora no se pinta hasta que se pulsa ése (lleva a
  | #acceso-quiniela), y entonces sale con el formulario ya abierto.
  */
  const [quiereEntrar, setQuiereEntrar] = useState(false);

  useEffect(() => {
    const mira = () => {
      if (window.location.hash === "#acceso-quiniela") {
        setQuiereEntrar(true);
        requestAnimationFrame(() => document.getElementById("acceso-quiniela")?.scrollIntoView({ behavior: "smooth", block: "center" }));
      }
    };
    const id = setTimeout(mira, 0);
    window.addEventListener("hashchange", mira);

    return () => {
      clearTimeout(id);
      window.removeEventListener("hashchange", mira);
    };
  }, []);

  /*
  | AL ENTRAR O SALIR, SE RELEE (19/10/2026).
  |
  | El documento viene cribado para quien lo pidió (`leidoPara`). Si quien
  | está ahora no es ése —acaba de entrar desde el panel de abajo, o de
  | salir—, se pide otra vez, una sola por cambio: si el servidor y la sesión
  | no se pusieran de acuerdo, no se queda releyendo en bucle. Mientras no
  | llegue, no se deja marcar (`docAlDia`): el borrador partiría de una
  | apuesta vacía y «Guardar» le borraba lo que ya tenía guardado.
  |
  | Los borradores son de quien los marcó: si entra otra persona en el mismo
  | navegador, no hereda los signos a medio guardar del anterior.
  */
  const docAlDia = !sesion.cargando && leidoPara !== undefined && leidoPara === yo;

  const [releidoPara, setReleidoPara] = useState<string | null | undefined>(undefined);

  if (!sesion.cargando && leidoPara !== undefined && leidoPara !== yo && releidoPara !== yo) {
    setReleidoPara(yo);
    recarga();
  }

  const [borradoresDe, setBorradoresDe] = useState<string | null>(yo);

  /* Para mí: cerrada salvo que el administrador me haya abierto una prórroga. */
  const plazo = useMemo(
    () => estadoPara(doc.jornadas[String(jornada)], jornada, yo, ahora),
    [doc, jornada, yo, ahora],
  );

  /* El instante del cierre, para que la franja diga «faltan 2 días» (11/11/2026). */
  const cierreEn = useMemo(
    () => (plazo.viernes ? instanteDeCierre(plazo.viernes) : null),
    [plazo.viernes],
  );

  /* «las 18:30 del viernes 3», para la prórroga. */
  const hastaProrroga = plazo.prorrogaHasta
    ? new Date(plazo.prorrogaHasta).toLocaleString("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

  /*
  | Quién juega.
  |
  | Si nadie lo ha decidido todavía, juegan los diez que venían con columna en
  | el Excel del cuerpo técnico. No se guarda esa lista sola al entrar: hasta
  | que alguien toque algo, el documento sigue vacío y no se escribe nada.
  */
  const jugadores = doc.jugadores.length > 0 ? doc.jugadores : JUEGAN_POR_DEFECTO;

  /*
  | LA APUESTA EN BORRADOR, por jornada.
  |
  | Marcar un signo no guarda nada: se guarda con el botón. Así se puede
  | rellenar a medias, pensarlo y cambiarlo sin que cada clic sea una apuesta
  | ya hecha. El borrador es de la pestaña; lo guardado, del servidor.
  */
  const [borradores, setBorradores] = useState<Record<string, (Signo | null)[]>>({});

  if (borradoresDe !== yo) {
    setBorradoresDe(yo);

    /* De «cargando» (nadie) a quien ya estaba dentro no se tira nada. */
    if (borradoresDe !== null) setBorradores({});
  }

  const [guardandoApuesta, setGuardandoApuesta] = useState(false);

  const [eligiendoJugadores, setEligiendoJugadores] = useState(false);
  /* Las caritas de «Quién juega», plegadas por defecto (29/10/2026). */
  const [verCaritas, setVerCaritas] = useState(false);

  /* De quién se está viendo la canción, la frase y la foto de broma. */
  const [viendoExtras, setViendoExtras] = useState<string | null>(null);

  const [subiendoFoto, setSubiendoFoto] = useState(false);

  /*
  | Dos vistas: la semana y el histórico.
  |
  | La de la semana es la de siempre —apostar, meter resultados, la parrilla—.
  | El histórico contesta lo que se pregunta el lunes: cómo fue cada uno en
  | todas las jornadas jugadas, sin tener que ir una por una con las flechas.
  */
  const [vista, setVista] = useState<"jornada" | "historico">("jornada");

  const extras = doc.extras ?? {};

  /* En qué bloque de diez jornadas estamos y cómo va la comida. */
  const bloque = useMemo(() => bloqueDe(jornada), [jornada]);

  const tablaBloque = useMemo(
    () => rankingDeBloque(doc, jugadores, bloque),
    [doc, jugadores, bloque],
  );

  const cerrado = useMemo(() => bloqueCerrado(doc, bloque), [doc, bloque]);

  /* Horas de @Primera_RFEF (02/01/2027): las del grupo entero, un documento pequeño que se lee una vez. */
  const [horasRfef, setHorasRfef] = useState<DocHorarios | null>(null);
  useEffect(() => {
    let vivo = true;
    void traeOpta<DocHorarios>(CLAVE_HORARIOS).then((d) => {
      if (vivo) setHorasRfef(d);
    });
    return () => {
      vivo = false;
    };
  }, []);

  const partidos = useMemo(() => conHorasRfef(partidosDe(jornada), horasRfef), [jornada, horasRfef]);

  const laJornada: JornadaQuiniela =
    doc.jornadas[String(jornada)] ?? jornadaVacia(jornada);

  const tablaBase = useMemo(
    () => ranking(doc, jugadores, jornada),
    [doc, jugadores, jornada],
  );

  const maxJugados = tablaBase.reduce((max, fila) => Math.max(max, fila.total.jugados), 0);

  /*
  | Quien ha apostado poco sale al final, fuera de la ordenación por
  | porcentaje (29/10/2026): un 9 % sobre 5 apuestas no es un último puesto,
  | es poca muestra. 30/10/2026: se mira lo que de verdad apostó y no sólo los
  | partidos que le cuentan. A Miguel Barrio le cuentan los 53 desde su
  | primera apuesta, pero sólo puso signo en 5, y seguía en el puesto 11.
  */
  const pocasApuestas = (fila: (typeof tablaBase)[number]) =>
    maxJugados > 0 && (fila.total.jugados * 2 < maxJugados || fila.apostados * 2 < fila.total.jugados);

  const tabla = useMemo(() => {
    const pocas = (f: (typeof tablaBase)[number]) =>
      maxJugados > 0 && (f.total.jugados * 2 < maxJugados || f.apostados * 2 < f.total.jugados);

    return [...tablaBase.filter((f) => !pocas(f)), ...tablaBase.filter(pocas)];
  }, [tablaBase, maxJugados]);

  /* «A. Galisteo manda: 61 % · 38 de 62. M. Chena, a dos aciertos.» */
  const gancho = useMemo(() => {
    const validos = tabla.filter(
      (f) => f.total.jugados > 0 && !(maxJugados > 0 && (f.total.jugados * 2 < maxJugados || f.apostados * 2 < f.total.jugados)),
    );
    const [primero, segundo] = validos;
    const uno = primero ? PERSONA_POR_SLUG.get(primero.slug) : undefined;

    if (!primero || !uno) return "";

    /* 05/12/2026 (marketing): con su base a la vista, la media del grupo (las bases de cada uno son distintas). */
    const media = validos.reduce((t, f) => t + f.total.porcentaje, 0) / validos.length;
    const base = `${nombreCorto(uno)} manda: ${primero.total.porcentaje.toFixed(0)} % · ${primero.total.aciertos} de ${primero.total.jugados} partidos (media del grupo, ${media.toFixed(0)} %).`;
    const dos = segundo ? PERSONA_POR_SLUG.get(segundo.slug) : undefined;

    if (!segundo || !dos) return base;

    /* 10/12/2026 (marketing): con segundo, la tarjeta «Líder» del ranking ya da
       los aciertos y la media del grupo; aquí sólo la carrera, sin repetirlos. */
    const corta = `${nombreCorto(uno)} manda con el ${primero.total.porcentaje.toFixed(0)} %;`;

    const distancia = primero.total.aciertos - segundo.total.aciertos;
    const NUMEROS = ["", "un", "dos", "tres", "cuatro", "cinco"];

    /* 16/11/2026: si el segundo puesto está compartido, se nombra a todos. */
    const empatados = validos
      .slice(1)
      .filter(
        (f) =>
          f.total.aciertos === segundo.total.aciertos &&
          Math.round(f.total.porcentaje) === Math.round(segundo.total.porcentaje),
      )
      .flatMap((f) => {
        const p = PERSONA_POR_SLUG.get(f.slug);
        return p ? [nombreCorto(p)] : [];
      });
    const nombres =
      empatados.length > 1
        ? `${empatados.slice(0, -1).join(", ")} y ${empatados[empatados.length - 1]}`
        : nombreCorto(dos);

    if (distancia <= 0) return `${corta} ${nombres}, con los mismos aciertos.`;

    return `${corta} ${nombres}, a ${NUMEROS[distancia] ?? distancia} ${distancia === 1 ? "acierto" : "aciertos"}.`;
  }, [tabla, maxJugados]);

  /*
  | 16/11/2026: la media del grupo (de los que entran en el orden por
  | porcentaje) para la barra de cada uno, y la última jornada con resultados
  | anterior a la que se ve, para que el ranking diga cómo fue «la de ayer».
  */
  const mediaGrupo = useMemo(() => {
    const validos = tabla.filter(
      (f) => f.total.jugados > 0 && !(maxJugados > 0 && (f.total.jugados * 2 < maxJugados || f.apostados * 2 < f.total.jugados)),
    );
    return validos.length ? validos.reduce((t, f) => t + f.total.porcentaje, 0) / validos.length : null;
  }, [tabla, maxJugados]);

  /*
  | 17/11/2026 (marketing): la escala de la barra va del suelo al techo del
  | grupo (en decenas) y no de 0 a 80 %: con 54, 53 y 50 % las barras eran
  | iguales. El eje se dice en el subtítulo. Y el líder, para la diferencia.
  */
  const escala = useMemo(() => {
    const pcts = tabla.filter((f) => f.total.jugados > 0).map((f) => f.total.porcentaje);

    if (!pcts.length) return { suelo: 0, techo: 100 };

    /* 20/11/2026 (ronda 4, marketing): la barra empieza en 0; de 30 a 60 % exageraba diferencias pequeñas. */
    const suelo = 0;
    /* 17/12/2026 (estilo visual común; guionista): la misma escala que «La comida», de 0 a 100 %. */
    const techo = 100;

    return { suelo, techo };
  }, [tabla]);
  const anchoBarra = (pct: number) => Math.max(2, Math.min(100, ((pct - escala.suelo) / (escala.techo - escala.suelo)) * 100));
  const liderTabla = tabla.find((f) => f.total.jugados > 0 && !pocasApuestas(f)) ?? null;
  /* 07/12/2026: las cifras del líder sueltas, para la distancia comparable (distanciaEntre). */
  const cifrasLider = useMemo(() => {
    /* El mismo líder que `liderTabla` (la regla de `pocasApuestas`, aquí dentro por el compilador de React). */
    const l = tabla.find((f) => f.total.jugados > 0 && !(maxJugados > 0 && (f.total.jugados * 2 < maxJugados || f.apostados * 2 < f.total.jugados)));
    return l ? { jugados: l.total.jugados, porcentaje: l.total.porcentaje, aciertos: l.total.aciertos } : null;
  }, [tabla, maxJugados]);

  /* 20/11/2026 (ronda 4, marketing): las tres cifras de cabecera del ranking. */
  const cifrasRanking = (() => {
    if (!liderTabla) return [];
    const nombre = (slug: string) => {
      const p = PERSONA_POR_SLUG.get(slug);
      return p ? nombreCorto(p) : slug;
    };
    const segundo = tabla.find((f) => f !== liderTabla && f.total.jugados > 0 && !pocasApuestas(f));
    /* 01/12/2026 (móvil): la cifra va sola y grande; el nombre debajo, en dos renglones si hace falta. */
    const salida: { rotulo: string; valor: string; nombre?: string; base: string; slug?: string; pct?: number }[] = [
      {
        slug: liderTabla.slug,
        pct: liderTabla.total.porcentaje,
        rotulo: "Líder",
        valor: `${liderTabla.total.porcentaje.toFixed(0)} %`,
        nombre: nombre(liderTabla.slug),
        base: `${liderTabla.total.aciertos} de ${liderTabla.total.jugados} partidos acertados${mediaGrupo != null ? `; media del grupo, ${mediaGrupo.toFixed(0)} %` : ""}`,
      },
    ];
    if (segundo) {
      const dif = distanciaEntre(cifrasLider, { jugados: segundo.total.jugados, porcentaje: segundo.total.porcentaje, aciertos: segundo.total.aciertos });
      /* 27/12/2026 (marketing): sin slug ni pct, la tarjeta no pinta la serie ni el «+5 pt vs media» del segundo, que no son de la cifra grande. */
      salida.push({
        rotulo: "Al segundo",
        valor: dif.d > 0 ? dif.corto : "Empatados",
        nombre: `${nombre(segundo.slug)} · ${segundo.total.porcentaje.toFixed(0)} %`,
        base: dif.enPuntos ? `de diferencia con el líder, en puntos de porcentaje (${segundo.total.jugados} partidos frente a ${liderTabla.total.jugados})` : "de diferencia con el líder",
      });
    }
    const comen = tablaBloque.filter((f) => f.invitado);
    if (comen.length && tablaBloque.some((f) => f.jugados > 0)) {
      salida.push({
        rotulo: `${cerrado ? "Comen gratis" : "Comen gratis, por ahora"} · J${bloque.desde} a J${bloque.hasta}`,
        valor: String(comen.length),
        /* 07/12/2026 (juez de fútbol): «A. Isla, M. Chena y V. Cea», no «A. Isla y M. Chena y V. Cea». */
        nombre: juntaNombres(comen.map((f) => nombre(f.slug))),
        base: `sólo los ${tablaBloque.reduce((m, f) => Math.max(m, f.jugados), 0)} partidos de este bloque (jornada ${bloque.desde} a la ${bloque.hasta}), no la temporada`,
      });
    }
    return salida;
  })();

  /*
  | DE DÓNDE SALEN LOS RESULTADOS (07/12/2026, jueces: «la migración a Opta no
  | se ve en pantalla»): la fuente y la hora de la última actualización, de la
  | jornada con resultados más reciente.
  */
  const lineaFuente = useMemo(() => {
    const conDato = Object.values(doc.jornadas).filter((j) => j.resultadosEn && j.resultados.some(Boolean));
    const ultima = conDato.reduce<(typeof conDato)[number] | null>((m, j) => (!m || String(j.resultadosEn) > String(m.resultadosEn) ? j : m), null);
    if (!ultima?.resultadosEn) return "";
    const en = new Date(ultima.resultadosEn);
    if (!Number.isFinite(en.getTime())) return "";
    const dia = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", timeZone: "Europe/Madrid" }).format(en).replace(",", "").replace(".", "");
    const hora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(en);
    const origen = ultima.origenResultados === "opta" ? "de Opta" : ultima.origenResultados === "besoccer" ? "de BeSoccer" : ultima.origenResultados === "mano" ? "puestos a mano" : "";
    return `Resultados ${origen ? `${origen} ` : ""}· actualizado el ${dia} a las ${hora}`;
  }, [doc]);

  const ultimaCerrada = useMemo(() => {
    const k = Object.values(doc.jornadas)
      .filter((j) => j.jornada < jornada && j.resultados.some(Boolean))
      .reduce((m, j) => Math.max(m, j.jornada), 0);
    const j = k ? doc.jornadas[String(k)] : undefined;
    if (!j) return null;
    return {
      numero: k,
      de: new Map(jugadores.map((slug) => [slug, marcadorDe(j, slug)] as const)),
      /* 07/12/2026 (jueces: «J15: 3 de 7» sin decir por qué 7 de 9): los que tienen resultado y los que no (aplazados). */
      conResultado: j.resultados.filter(Boolean).length,
      total: j.resultados.length,
    };
  }, [doc, jugadores, jornada]);

  /*
  | 20/11/2026 (ronda 7, marketing): la tendencia del líder en sus últimas
  | cinco jornadas con resultado (hasta la que se mira), para que el ranking
  | no sea sólo una tabla. Las que no le cuentan (antes de entrar) no salen.
  */
  const liderSlug = liderTabla?.slug ?? "";
  const tendenciaLider = useMemo(() => {
    if (!liderSlug) return [];
    const desde = primeraJornadaDe(doc, liderSlug);

    return Object.values(doc.jornadas)
      .filter((j) => j.jornada <= jornada && j.resultados.some(Boolean) && cuentaLaJornada(j, liderSlug, desde))
      .sort((a, b) => a.jornada - b.jornada)
      .slice(-5)
      .map((j) => ({ numero: j.jornada, ...marcadorDe(j, liderSlug) }));
  }, [doc, jornada, liderSlug]);

  /*
  | 07/12/2026 (marketing, 2.ª ronda): el acierto por jornada de los tres
  | primeros, en un gráfico de líneas encima de la tabla. Mismas jornadas que el
  | ranking (con resultado, hasta la que se mira) y sólo las que a cada uno le
  | cuentan (desde su primera apuesta).
  */
  const lineasTop3 = useMemo(() => {
    const top = tabla
      .filter((f) => f.total.jugados > 0 && !(maxJugados > 0 && (f.total.jugados * 2 < maxJugados || f.apostados * 2 < f.total.jugados)))
      .slice(0, 3)
      .map((f) => f.slug);
    const jornadas = Object.values(doc.jornadas)
      .filter((j) => j.jornada <= jornada && j.resultados.some(Boolean))
      .sort((a, b) => a.jornada - b.jornada);
    return {
      jornadas: jornadas.map((j) => j.jornada),
      series: top.map((slug) => {
        const desde = primeraJornadaDe(doc, slug);
        return {
          slug,
          puntos: jornadas
            .filter((j) => cuentaLaJornada(j, slug, desde))
            .map((j) => {
              const m = marcadorDe(j, slug);
              return { jornada: j.jornada, pct: m.jugados ? (100 * m.aciertos) / m.jugados : 0, aciertos: m.aciertos, jugados: m.jugados };
            }),
        };
      }),
    };
  }, [tabla, maxJugados, doc, jornada]);

  /* La jornada desde la que cuenta cada uno: «entró en la jornada 4». */
  const primeraDe = useMemo(
    () => new Map(jugadores.map((slug) => [slug, primeraJornadaDe(doc, slug)])),
    [doc, jugadores],
  );

  /* 07/12/2026 (jueces): el marcador de Opta de lo ya jugado, en cada fila (sólo con la jornada empezada). */
  const marcadoresOpta = useMarcadoresOpta(jornada, laJornada.resultados.some(Boolean) || enJuego);

  const rarezas = useMemo(
    () => rarezasDe(laJornada, jugadores),
    [laJornada, jugadores],
  );

  const guardados = yo ? (laJornada.pronosticos[yo] ?? []) : [];

  const borrador = borradores[String(jornada)];

  /*
  | Con la jornada cerrada mandan los guardados, aunque haya borrador.
  |
  | Si alguien marcaba los nueve signos a las 11:59 y no pulsaba «Guardar», a
  | las 12:00 la pantalla le seguía enseñando SUS signos —el borrador— debajo
  | del cartel de «jornada cerrada», mientras la parrilla de al lado mostraba
  | su fila vacía. Se iba convencido de haber apostado.
  */
  const mios = plazo.cerrada ? guardados : (borrador ?? guardados);

  /* Y si se quedó a medias, se dice en vez de dejarlo a su interpretación. */
  const borradorPerdido =
    Boolean(yo) &&
    plazo.cerrada &&
    borrador !== undefined &&
    !mismosSignos(borrador, guardados, partidos.length);

  const sinGuardar =
    Boolean(yo) &&
    !plazo.cerrada &&
    borrador !== undefined &&
    !mismosSignos(borrador, guardados, partidos.length);

  /* Alguna jornada con cambios sin guardar —y que aún se puedan guardar—,
     para avisar antes de irse. */
  const hayBorradores = Object.entries(borradores).some(([clave, signos]) => {
    if (!yo || estadoPara(doc.jornadas[clave], Number(clave), yo, ahora).cerrada) return false;

    const guardada = doc.jornadas[clave]?.pronosticos[yo] ?? [];

    return !mismosSignos(signos, guardada, partidosDe(Number(clave)).length);
  });

  useEffect(() => {
    if (!hayBorradores) return;

    const avisa = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };

    window.addEventListener("beforeunload", avisa);

    return () => window.removeEventListener("beforeunload", avisa);
  }, [hayBorradores]);

  /** Un error del servidor, contado como se entiende. */
  const avisaError = (titulo: string, error: unknown) => {
    console.error(`[quiniela] ${titulo}`, error);

    toast.error(titulo, {
      description: error instanceof Error ? error.message : "Inténtalo otra vez",
    });
  };

  const ponPronostico = (indice: number, signo: Signo) => {
    if (!yo || plazo.cerrada || !docAlDia) return;

    setBorradores((actuales) => {
      const base = actuales[String(jornada)] ?? guardados;

      const suyos = partidos.map((_, i) => base[i] ?? null);

      /* Volver a pulsar el mismo signo lo quita: rectificar no puede exigir
         recargar la página. */
      suyos[indice] = suyos[indice] === signo ? null : signo;

      return { ...actuales, [String(jornada)]: suyos };
    });
  };

  const guardaApuesta = async () => {
    if (!yo || !borrador || !docAlDia) return;

    setGuardandoApuesta(true);

    try {
      await guarda({
        accion: "apuesta",
        jornada,
        signos: partidos.map((_, i) => borrador[i] ?? null),
      });

      setBorradores((actuales) => {
        const resto = { ...actuales };

        delete resto[String(jornada)];

        return resto;
      });

      const faltan = partidos.filter((_, i) => !borrador[i]).length;

      toast.success(`Apuesta de la jornada ${jornada} guardada`, {
        description:
          faltan > 0
            ? `Te faltan ${faltan}. Puedes cambiarla hasta ${plazo.prorrogaHasta ? hastaProrroga : `el ${cuandoCierra(plazo.viernes)}`}.`
            : `Puedes cambiarla hasta ${plazo.prorrogaHasta ? hastaProrroga : `el ${cuandoCierra(plazo.viernes)}`}.`,
      });
    } catch (error) {
      avisaError("No se ha guardado la apuesta", error);

      /* Si es que se cerró mientras tanto, que la pantalla lo sepa ya. */
      recarga();
    } finally {
      setGuardandoApuesta(false);
    }
  };

  const descartaBorrador = () =>
    setBorradores((actuales) => {
      const resto = { ...actuales };

      delete resto[String(jornada)];

      return resto;
    });

  const ponResultado = async (indice: number, signo: Signo) => {
    if (!yo) return;

    const actual = laJornada.resultados[indice] ?? null;

    try {
      await guarda({
        accion: "resultado",
        jornada,
        indice,
        signo: actual === signo ? null : signo,
      });
    } catch (error) {
      avisaError("No se ha guardado el resultado", error);
    }
  };

  const cambiaJugadores = async (lista: string[]) => {
    try {
      await guarda({ accion: "jugadores", jugadores: lista });
    } catch (error) {
      avisaError("No se ha cambiado quién juega", error);
    }
  };

  /** Guarda la canción, la frase y la foto de quien ha entrado. */
  const guardaExtras = async (nuevos: ExtrasJugador) => {
    try {
      await guarda({ accion: "extras", extras: nuevos });

      toast.success("Guardado");

      return true;
    } catch (error) {
      avisaError("No se ha guardado", error);

      return false;
    }
  };

  /**
   * Sube la foto de broma y devuelve su dirección.
   *
   * Por la misma puerta que los recursos del rival (`/api/rivals/media`), que
   * ya deja los ficheros en el almacén del club: una foto de guasa no merece
   * una ruta nueva ni un bucket aparte. La carpeta es `2026/quiniela`, y tiene
   * que estar en la lista de esa ruta: mandando `quiniela` a secas —como se
   * hizo hasta el 20/09/2026— contestaba «Carpeta no válida» y no subía nada.
   */
  const subeFoto = async (archivo: File): Promise<string | null> => {
    if (archivo.size > 4 * 1024 * 1024) {
      toast.error("La foto pesa demasiado", {
        description: "Máximo 4 MB. Con una del móvil reducida sobra.",
      });

      return null;
    }

    /*
    | El iPhone guarda en HEIC y el navegador no lo pinta.
    |
    | Subirlo funcionaría —el almacén se traga cualquier cosa— pero la foto
    | saldría como un hueco roto en la ficha de todo el mundo. Mejor decirlo
    | aquí, que tiene arreglo en dos toques desde el propio móvil.
    */
    if (!/^image\/(jpe?g|png|webp|gif|avif)$/i.test(archivo.type)) {
      toast.error("Ese formato de foto no se ve en el navegador", {
        description:
          archivo.type.includes("hei")
            ? "Es una foto HEIC del iPhone: ábrela y compártela como JPG, o haz una captura de pantalla."
            : "Vale JPG, PNG, WEBP o GIF.",
      });

      return null;
    }

    setSubiendoFoto(true);

    const aviso = toast.loading("Subiendo la foto…");

    try {
      const formulario = new FormData();

      formulario.append("file", archivo);
      formulario.append("folder", "2026/quiniela");

      const respuesta = await fetch("/api/rivals/media", {
        method: "POST",
        body: formulario,
      });

      const datos = (await respuesta.json()) as {
        success?: boolean;
        url?: string;
        error?: string;
      };

      if (!respuesta.ok || !datos.success || !datos.url) {
        throw new Error(datos.error || `HTTP ${respuesta.status}`);
      }

      toast.success("Foto subida", {
        id: aviso,
        description: "Pulsa «Guardar» para que se quede.",
      });

      return datos.url;
    } catch (error) {
      console.error("[quiniela] foto de broma", error);

      toast.error("No se ha podido subir la foto", {
        id: aviso,
        description: error instanceof Error ? error.message : "Inténtalo otra vez",
      });

      return null;
    } finally {
      setSubiendoFoto(false);
    }
  };

  const sinRellenar = yo
    ? partidos.filter((_, indice) => !mios[indice]).length
    : 0;

  /* Si los nueve se juegan el mismo día, la fecha va una vez arriba y no en cada fila (11/11/2026, marketing). */
  const mismaFecha =
    partidos.length > 1 && partidos.every((p) => p.fecha && p.fecha === partidos[0].fecha) ? partidos[0].fecha : "";

  const jugados = laJornada.resultados.filter(Boolean).length;

  /* Con la jornada cerrada el acceso baja al final. 20/11/2026 (jueces,
     ronda 8): ya sin el botón «Entrar» de arriba que llevaba hasta él; salía
     dos veces, arriba y en el formulario. Abierta, la franja va arriba. */

  /* El estado de guardado, en el idioma de `SaveState`. */
  const estadoGuardado =
    estado === "cargando"
      ? "loading"
      : estado === "guardando"
        ? "saving"
        : estado === "error"
          ? "error"
          : "saved";

  /*
  | LAS REGLAS, UNA SOLA VEZ (11/11/2026, marketing). La regla del acierto
  | salía tres veces: en el subtítulo del ranking, en «Cómo se cuenta» y en
  | «La comida». Ahora es un único texto al pie del ranking (o suelto, si aún
  | no hay ranking que enseñar), con el detalle plegado en «Reglas».
  */
  const hayRanking = tabla.some((fila) => fila.total.jugados > 0);

  const reglas = (
    <div className="text-[13px] leading-relaxed text-white/70">
      {/* 17/12/2026 (estilo visual común): «Cómo se cuenta» también plegado; a la vista, sólo el rótulo. */}
      <details id="reglas-quiniela" className="scroll-mt-24 text-white/70">
        {/* 21/11/2026 (jueces): «Reglas completas» salía dos veces seguidas; el
            botón de la cabecera de «La comida» es el que se queda y abre esto. */}
        <summary className="cursor-pointer select-none text-[12px] font-semibold text-white/60 hover:text-white">
          Cómo se cuenta y reglas ▾
        </summary>
        <p className="mt-1">
          Acierto = acertados / jugados desde tu primera apuesta (el que no pones es fallo).
          «=» es puesto compartido.
        </p>
        <p className="mt-1">
          A igual porcentaje, manda quien más acierta; con los dos
          iguales, el puesto se comparte y lleva «=» (=8: empatados
          en el octavo). Jornadas ganadas: las que cada uno cerró con
          más aciertos que nadie; si empatan dos en una jornada, la
          ganan los dos.
        </p>
        <p className="mt-1">
          Un partido sin resultado no cuenta para nadie, ni a favor
          ni en contra. No pronosticar sólo es fallo cuando el
          partido se ha jugado.
        </p>
        <p className="mt-1">
          La comida: lo que no jugó antes de entrar no suma como
          fallo. Si hay empate en el segundo puesto no paga ninguno
          de los empatados, salvo que así no pagase nadie: entonces
          sólo se invita a quien va por delante. Con cero aciertos
          no se invita a nadie.
        </p>
      </details>
    </div>
  );

  /* El ranking es el mismo cerrada o abierta la jornada; cerrada sube justo
     detrás de «Quién juega» (21/10/2026). */
  const panelRanking = (
    <>
            {/* ---------------------- EL RANKING ---------------------- */}

            {/* Sin un solo resultado en la temporada no hay ranking que
                enseñar: el panel no sale. 20/11/2026 (jueces, ronda 8):
                mientras llega el documento, su hueco en gris; antes no salía
                nada y parecía que no había ranking. */}
            {!hayRanking && estado === "cargando" && (
              <div
                className="mt-5 h-48 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
                aria-busy="true"
                aria-label="Cargando el ranking de acierto"
              />
            )}
            {hayRanking && (
            <div className="mt-5">
              {/*
              | 17/12/2026 (estilo visual común; marketing y guionista): Bloque del kit. La
              | leyenda (media, oro, «Ganadas», fuente) y el «=» van al ⓘ; las tres cifras,
              | en Heroe con su serie por jornada y su diferencia con la media del grupo.
              */}
              <Bloque
                /* 14/12/2026 (marketing, 2.ª vuelta): la base de la temporada en el título. */
                titulo={`Ranking de acierto · temporada${maxJugados > 0 ? ` · ${maxJugados} ${maxJugados === 1 ? "partido" : "partidos"}` : ""}`}
                info={
                  <>
                    {/* 07/12/2026 (jueces): la fuente de los resultados y su hora. */}
                    {mediaGrupo !== null
                      ? `Media del grupo ${mediaGrupo.toFixed(0)} % (raya vertical en cada barra) · ${
                          tabla.filter((f) => f.total.jugados > 0 && !pocasApuestas(f) && f.total.porcentaje > mediaGrupo).length
                        } por encima, en oro. Barra de ${escala.suelo} a ${escala.techo} %. «Ganadas»: jornadas en que acertó más que nadie.`
                      : "Ordenado por porcentaje de acierto. «Ganadas»: jornadas en que acertó más que nadie."}
                    {lineaFuente ? ` ${lineaFuente}.` : ""}
                    {/* 20/11/2026 (ronda 5, marketing): qué es «=2». */}
                    {" «=» delante del puesto: compartido, mismo porcentaje y mismos aciertos."}
                  </>
                }
              >
                {/*
                  20/11/2026 (ronda 4, marketing): lo que se busca al abrir el
                  ranking, en cifra grande antes de la tabla: quién manda, a
                  cuánto está el segundo y quién come gratis en este bloque.
                */}
                {cifrasRanking.length > 0 ? (
                  <div className="mb-4 grid w-full grid-cols-1 items-stretch gap-2 sm:grid-cols-3">
                    {cifrasRanking.map((c) => {
                      /* Su acierto jornada a jornada (la última, en oro), con la raya en la media del grupo. */
                      const serie: PuntoMini[] | undefined = c.slug
                        ? lineasTop3.series
                            .find((s) => s.slug === c.slug)
                            ?.puntos.map((p, i, xs) => ({ v: p.pct, actual: i === xs.length - 1, titulo: `J${p.jornada}: ${p.aciertos} de ${p.jugados}` }))
                        : undefined;
                      return (
                        <Heroe
                          key={c.rotulo}
                          etiqueta={c.rotulo}
                          valor={c.valor}
                          serie={serie}
                          media={c.slug ? mediaGrupo : undefined}
                          delta={c.slug && c.pct != null && mediaGrupo != null ? <Delta puntos={c.pct - mediaGrupo} sentido="mas" sufijo=" vs media" /> : undefined}
                          pie={c.nombre}
                          info={c.base}
                        />
                      );
                    })}
                  </div>
                ) : null}
                {lineasTop3.jornadas.length >= 2 && lineasTop3.series.length > 0 && <AciertoTop3 datos={lineasTop3} />}
                {/* «=» delante del puesto: al ⓘ del bloque (17/12/2026). */}
                {(
                  <div className="min-w-0 overflow-x-auto overscroll-x-contain">
                    {/* 13-14 px (11/11/2026, marketing): a 12 px no se leía en escritorio. */}
                    <table className="w-full text-[13px] sm:min-w-[520px] sm:text-[14px]">
                      <thead>
                        <tr className="text-[12px] uppercase tracking-[0.12em] text-white/55">
                          <th className="w-7 pb-2 pt-1.5 text-right font-medium">#</th>
                          <th className="pb-2 pl-2 pt-1.5 text-left font-medium">Quién</th>
                          {/* 20/11/2026 (ronda 4): la escala de la barra, a la vista junto a su columna. */}
                          {/* 07/12/2026 (jueces a 390 px: la columna se cortaba): en el móvil el % y la distancia van bajo el nombre. */}
                          <th className="hidden w-52 pb-2 pt-1.5 text-left font-medium sm:table-cell">
                            Acierto <span className="normal-case tracking-normal text-white/45">· barra de {escala.suelo} a {escala.techo} %</span>
                          </th>
                          {/* 20/11/2026 (jueces, ronda 8): qué es la cifra, dicho en la cabecera. */}
                          <th className="hidden w-32 pb-2 pt-1.5 text-right font-medium md:table-cell">Acertados / jugados</th>
                          {tabla.some((fila) => fila.semana.jugados > 0) && (
                            <th className="hidden w-24 pb-2 pt-1.5 text-right font-medium lg:table-cell">Esta jornada</th>
                          )}
                          {ultimaCerrada && (
                            <th className="hidden w-32 pb-2 pt-1.5 text-right font-medium lg:table-cell">
                              {/* 20/11/2026 (ronda 7, marketing): dice qué jornada es y lleva a sus resultados. */}
                              <button
                                type="button"
                                onClick={() => {
                                  setJornada(ultimaCerrada.numero);
                                  setVista("jornada");
                                }}
                                title={`Ver la jornada ${ultimaCerrada.numero}: resultados y lo que puso cada uno`}
                                className="uppercase tracking-[0.12em] underline decoration-white/25 underline-offset-2 hover:text-white"
                              >
                                Última jugada · J{ultimaCerrada.numero}
                              </button>
                              {/* 10/12/2026 (marketing): el sentido de la columna, a la vista. */}
                              <span className="block text-[11px] normal-case tracking-normal text-white/45">aciertos de cada uno</span>
                              {ultimaCerrada.conResultado < ultimaCerrada.total && (
                                <span className="block text-[11px] normal-case tracking-normal text-white/45">
                                  {ultimaCerrada.conResultado} de {ultimaCerrada.total} jugados · {ultimaCerrada.total - ultimaCerrada.conResultado} {ultimaCerrada.total - ultimaCerrada.conResultado === 1 ? "aplazado" : "aplazados"}
                                </span>
                              )}
                            </th>
                          )}
                          <th className="hidden w-20 pb-2 pt-1.5 text-right font-medium sm:table-cell" title="Jornadas en que acertó más que nadie">
                            Ganadas
                            <span className="block text-[11px] normal-case tracking-normal text-white/45">jornadas</span>
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {tabla.map((fila, indice) => {
                          const persona = PERSONA_POR_SLUG.get(fila.slug);

                          if (!persona) return null;

                          /* El rótulo de la parte de abajo, una vez, encima del primero. */
                          const empiezanPocas = pocasApuestas(fila) && (indice === 0 || !pocasApuestas(tabla[indice - 1]));

                          const lider = indice === 0 && fila.total.jugados > 0;
                          /* Puesto compartido (30/10/2026): mismo porcentaje a la vista y mismos aciertos. */
                          const igual = (a: typeof fila, b: typeof fila) =>
                            Math.round(a.total.porcentaje) === Math.round(b.total.porcentaje) && a.total.aciertos === b.total.aciertos;
                          let puesto = indice;

                          while (puesto > 0 && igual(tabla[puesto - 1], fila)) puesto -= 1;
                          const compartido = (puesto < indice) || (indice + 1 < tabla.length && igual(tabla[indice + 1], fila));

                          return (
                            <Fragment key={fila.slug}>
                            {empiezanPocas && (
                              <tr className="border-t border-white/[0.12]">
                                <td colSpan={6} className="pb-1 pt-3 text-[12px] font-semibold uppercase leading-snug tracking-[0.1em] text-white/55">
                                  <span className="whitespace-nowrap">Con pocas apuestas</span>{" "}
                                  <span className="normal-case tracking-normal text-white/45">· fuera del orden por porcentaje</span>
                                </td>
                              </tr>
                            )}
                            <tr
                              id={`ranking-${fila.slug}`}
                              className={`scroll-mt-24 border-t border-white/[0.06] ${
                                lider ? "bg-[#C8A96B]/[0.07]" : ""
                              }`}
                            >
                              {/* El «=» a 12 px y sin cifras tabulares (10/11/2026): a 11 px en el móvil se leía «≈». */}
                              <td className="py-2 text-right text-[13px] font-semibold text-white/60">
                                {pocasApuestas(fila) ? "" : compartido ? `=${puesto + 1}` : indice + 1}
                              </td>

                              <td className="py-1.5 pl-2">
                                <span className="flex items-center gap-2">
                                  <Avatar slug={fila.slug} lado={24} />

                                  {/* Sólo el nombre: el puesto de cada uno no
                                      pinta nada en una apuesta entre
                                      compañeros (17/09/2026). */}
                                  <span className="min-w-0">
                                    {/*
                                      16/11/2026: sus apuestas del staff, a un toque.
                                      20/11/2026 (ronda 7, marketing): el nombre ya no parece un
                                      enlace (es del staff, no hay ficha de jugador); el acceso a
                                      sus apuestas va aparte y dicho.
                                    */}
                                    <span className="flex min-w-0 items-center gap-1">
                                      <span className="truncate text-white/85">{persona.nombre}</span>
                                      <Link
                                        href={`/laboratorio/apuestas?quien=${encodeURIComponent(fila.slug)}`}
                                        title={`Las apuestas del staff de ${persona.nombre}`}
                                        aria-label={`Las apuestas del staff de ${persona.nombre}`}
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/[0.06] hover:text-[#C8A96B]"
                                      >
                                        <Megaphone size={13} aria-hidden />
                                      </Link>
                                    </span>
                                    {lider && tendenciaLider.length >= 2 ? <TendenciaLider puntos={tendenciaLider} /> : null}

                                    {/* Quien apostó poco sale abajo con un
                                        porcentaje engañoso: se dice por qué. */}
                                    {/* Con los partidos que de verdad puso (30/10/2026): «apostó 5 de 53». */}
                                    {/*
                                      30/10/2026 (fútbol): dos casos distintos.
                                      Quien dejó partidos en blanco: «apostó 5 de
                                      53 · el resto cuenta como fallo». Quien
                                      llegó tarde: «entró en la jornada 4 ·
                                      cuenta desde ahí (36 partidos)».
                                    */}
                                    {fila.total.jugados < maxJugados && Number.isFinite(primeraDe.get(fila.slug) ?? Infinity) && (
                                      <span className="block text-[13px] text-white/65">
                                        {noCuentaEnBlanco(fila.slug)
                                          ? `cuentan sólo las jornadas que jugó (${fila.total.jugados} ${fila.total.jugados === 1 ? "partido" : "partidos"})`
                                          : `entró en la jornada ${primeraDe.get(fila.slug)} · cuenta desde ahí (${fila.total.jugados} ${fila.total.jugados === 1 ? "partido" : "partidos"})`}
                                      </span>
                                    )}
                                    {fila.apostados < fila.total.jugados && (
                                      <span className="block text-[13px] text-white/65">
                                        {`apostó ${fila.apostados} de ${fila.total.jugados} · el resto cuenta como fallo`}
                                      </span>
                                    )}

                                    {/* En el móvil no caben las columnas de
                                        acierto, aciertos y jornadas: van aquí (07/12/2026: también el % y la distancia al líder). */}
                                    {fila.total.jugados > 0 && (
                                      <span className="mt-0.5 block text-[13px] tabular-nums sm:hidden">
                                        <span className={lider ? "font-mono font-bold text-white" : "font-mono font-semibold text-white/85"}>{`${fila.total.porcentaje.toFixed(0)} %`}</span>
                                        {!pocasApuestas(fila) && liderTabla && (
                                          <span className="text-white/60">
                                            {" · "}
                                            {lider ? "líder" : (() => {
                                              const dif = distanciaEntre(cifrasLider, { jugados: fila.total.jugados, porcentaje: fila.total.porcentaje, aciertos: fila.total.aciertos });
                                              return dif.d > 0 ? `−${dif.corto}` : "como el líder";
                                            })()}
                                          </span>
                                        )}
                                        {mediaGrupo !== null && (
                                          <span aria-hidden className="relative mt-1 block h-1.5 w-full max-w-[180px] rounded-full bg-white/[0.08]">
                                            <span
                                              className={`absolute inset-y-0 left-0 rounded-full ${pocasApuestas(fila) ? "bg-white/20" : fila.total.porcentaje > mediaGrupo ? "bg-[#C8A96B]" : "bg-slate-400/60"}`}
                                              style={{ width: `${anchoBarra(fila.total.porcentaje)}%` }}
                                            />
                                            <span className="absolute -inset-y-0.5 w-0.5 bg-white/70" style={{ left: `${anchoBarra(mediaGrupo)}%` }} />
                                          </span>
                                        )}
                                      </span>
                                    )}
                                    <span className="block text-[13px] tabular-nums text-white/60 sm:hidden">
                                      {`${fila.total.aciertos} de ${fila.total.jugados} acertados`}
                                      {fila.jornadasGanadas > 0
                                        ? ` · ${fila.jornadasGanadas} ${
                                            fila.jornadasGanadas === 1 ? "jornada ganada" : "jornadas ganadas"
                                          }`
                                        : ""}
                                    </span>
                                  </span>
                                </span>
                              </td>

                              {/* 17/11/2026 (marketing): la barra es lo primero que se lee, con la
                                  cifra encima, oro sobre la media y la distancia al líder. */}
                              <td className="hidden py-1.5 pl-2 tabular-nums sm:table-cell">
                                {/* 17/11/2026 (guionista): sin partir «53 %» ni «−1 acierto»; en el
                                    móvil la distancia va debajo y corta («−1»), con el texto largo para el lector. */}
                                <span className="flex flex-col text-[13px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                                  <span className={`whitespace-nowrap font-mono ${lider ? "font-bold text-white" : "font-semibold text-white/85"}`}>
                                    {`${fila.total.porcentaje.toFixed(0)} %`}
                                  </span>
                                  {!pocasApuestas(fila) && liderTabla && fila.total.jugados > 0 ? (
                                    (() => {
                                      const dif = distanciaEntre(cifrasLider, { jugados: fila.total.jugados, porcentaje: fila.total.porcentaje, aciertos: fila.total.aciertos });
                                      const largo = lider ? "líder" : dif.d > 0 ? dif.largo : "como el líder";

                                      return (
                                        <span className="whitespace-nowrap text-[12px] text-white/60" title={largo} aria-label={largo}>
                                          {lider ? "líder" : dif.d > 0 ? `−${dif.corto}` : "="}
                                        </span>
                                      );
                                    })()
                                  ) : null}
                                </span>
                                {mediaGrupo !== null && fila.total.jugados > 0 && (
                                  <span aria-hidden className="relative mt-1 block h-2.5 w-full rounded-full bg-white/[0.08]">
                                    <span
                                      className={`absolute inset-y-0 left-0 rounded-full ${
                                        pocasApuestas(fila) ? "bg-white/20" : fila.total.porcentaje > mediaGrupo ? "bg-[#C8A96B]" : "bg-slate-400/60"
                                      }`}
                                      style={{ width: `${anchoBarra(fila.total.porcentaje)}%` }}
                                    />
                                    <span
                                      className="absolute -inset-y-1 w-0.5 bg-white/70"
                                      style={{ left: `${anchoBarra(mediaGrupo)}%` }}
                                    />
                                  </span>
                                )}
                              </td>

                              <td className="hidden py-1.5 text-right font-mono tabular-nums text-white/70 md:table-cell">
                                {fila.total.aciertos}
                                <span className="text-white/40">
                                  /{fila.total.jugados}
                                </span>
                              </td>

                              {tabla.some((otra) => otra.semana.jugados > 0) && (
                                <td className="hidden py-1.5 text-right font-mono tabular-nums text-white/70 lg:table-cell">
                                  {`${fila.semana.aciertos}/${fila.semana.jugados}`}
                                </td>
                              )}

                              {ultimaCerrada && (
                                <td className="hidden py-1.5 text-right font-mono tabular-nums text-white/70 lg:table-cell">
                                  {(() => {
                                    const m = ultimaCerrada.de.get(fila.slug);
                                    const desde = primeraDe.get(fila.slug) ?? Infinity;
                                    return m && m.jugados > 0 && desde <= ultimaCerrada.numero ? `${m.aciertos} de ${m.jugados}` : "";
                                  })()}
                                </td>
                              )}

                              <td className="hidden py-1.5 text-right font-mono tabular-nums text-white/70 sm:table-cell">
                                {fila.jornadasGanadas}
                              </td>
                            </tr>
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* «Cómo se cuenta» y el pie del ranking, en un solo texto (11/11/2026, marketing). */}
                <div className="mt-4 border-t border-white/10 pt-3">{reglas}</div>
              </Bloque>
            </div>
            )}
    </>
  );

  /* «Quién juega» abierta la jornada va detrás de los partidos (29/10/2026,
     marketing): quien no ha entrado veía cuatro secciones antes de la lista.
     Cerrada sigue arriba, con el resumen. */
  /*
  | «QUIÉN JUEGA», DENTRO DE LA FRANJA DE ESTADO (30/10/2026, expertos). Era
  | una tarjeta aparte que repetía la cuenta de la franja: ahora la franja
  | dice «10/11 apostaron · falta M. Barrio · Ver las caritas» y aquí sólo
  | queda lo que se despliega (las caritas y la lista de quién juega).
  */
  const cuentaQuiniela = (slug: string) => laJornada.puestos?.[slug] ?? (laJornada.pronosticos[slug] ?? []).filter(Boolean).length;
  const faltanQuiniela = jugadores
    .filter((slug) => cuentaQuiniela(slug) < partidos.length)
    .map((slug) => {
      const persona = PERSONA_POR_SLUG.get(slug);

      return persona ? nombreCorto(persona) : slug;
    });

  const panelQuienJuega = !verCaritas && !eligiendoJugadores ? null : (
            <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                {verCaritas && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {jugadores.map((slug) => {
                    const persona = PERSONA_POR_SLUG.get(slug);

                    if (!persona) return null;

                    /* Con la jornada abierta, de los demás sólo llega el
                       recuento: los signos no viajan hasta que se cierra. */
                    const suyos = laJornada.pronosticos[slug] ?? [];

                    const puestos =
                      laJornada.puestos?.[slug] ?? suyos.filter(Boolean).length;
                    const soyYo = yo === slug;
                    const conExtras =
                      extras[slug] && Object.keys(extras[slug]).length > 0;

                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setViendoExtras(slug)}
                        title={`${persona.nombre} — su canción, su frase y su foto de broma`}
                        className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 transition ${
                          soyYo
                            ? "border-[#C8A96B] bg-[#C8A96B]/[0.12]"
                            : "border-white/10 bg-white/[0.02] hover:border-white/25"
                        }`}
                      >
                        <Avatar slug={slug} lado={28} />

                        <span className="text-left">
                          <span className="block text-[12px] font-medium text-white">
                            {nombreCorto(persona)}
                            {soyYo && (
                              <span className="ml-1 text-[10px] font-normal text-[#C8A96B]">
                                (tú)
                              </span>
                            )}
                          </span>

                          <span
                            className={`block text-[10px] ${
                              puestos === partidos.length
                                ? "text-emerald-300/70"
                                : "text-white/40"
                            }`}
                          >
                            {puestos === partidos.length
                              ? "Completa"
                              : puestos === 0
                                ? "Sin apostar"
                                : `${puestos}/${partidos.length}`}
                          </span>
                        </span>

                        <Smile
                          size={13}
                          aria-hidden
                          className={`shrink-0 ${
                            conExtras ? "text-[#C8A96B]" : "text-white/20"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                )}

                {verCaritas && (
                  <p className="mt-2 text-[11px] text-white/40">
                    Pulsa una carita para ver su canción, su frase y su foto.
                  </p>
                )}

                {eligiendoJugadores && (
                  <div className="mt-4 border-t border-white/10 pt-4">
                    <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-white/40">
                      Quién juega esta temporada
                    </p>

                    {!yo && (
                      <p className="mb-2 text-[11px] text-white/35">
                        Entra con tu correo para poder cambiar la lista.
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {STAFF.map((persona) => {
                        const dentro = jugadores.includes(persona.slug);

                        return (
                          <button
                            key={persona.slug}
                            type="button"
                            disabled={!yo || estado === "guardando"}
                            onClick={() =>
                              void cambiaJugadores(
                                dentro
                                  ? jugadores.filter((uno) => uno !== persona.slug)
                                  : [...jugadores, persona.slug],
                              )
                            }
                            className={`rounded-lg border px-2 py-1 text-[11px] transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              dentro
                                ? "border-[#C8A96B]/50 bg-[#C8A96B]/10 text-[#C8A96B]"
                                : "border-white/10 text-white/45 hover:border-white/25"
                            }`}
                          >
                            {dentro && <Check size={10} className="mr-1 inline" />}
                            {persona.nombre}
                          </button>
                        );
                      })}
                    </div>

                    {INICIALES_SIN_DUENO.length > 0 && (
                      <p className="mt-3 text-[11px] leading-relaxed text-white/35">
                        Del Excel del cuerpo técnico queda sin dueño{" "}
                        <strong className="text-white/55">
                          {INICIALES_SIN_DUENO.join(", ")}
                        </strong>
                        : dinos quién es y entra con su foto.
                      </p>
                    )}
                  </div>
                )}
            </div>
  );

  /* 20/11/2026 (ronda 4): con la jornada abierta, en la vista de la jornada y en las últimas horas, el plazo sube arriba. */
  const cierreArriba = vista === "jornada" && !plazo.cerrada && plazo.ultimasHoras;

  return (
    <EscudosLiga.Provider value={escudosLiga}>
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 pb-24 pt-6 sm:px-6 sm:pb-24 lg:px-10">
            <AbpHeader
              area="RMCF Castilla · Entre nosotros"
              title="La Quiniela de la Semana"
              aside={
                /* El «error» de aquí es siempre de LEER: un guardado fallido
                   se cuenta en su aviso y deja el estado en «listo». El
                   rótulo de siempre de `SaveState` —«No se pudo guardar ·
                   reintentando»— decía lo contrario y no reintentaba nada
                   solo; por eso `errorDe="lectura"` (19/10/2026). */
                /* Sin sesión es una página de lectura: «Guardado 09:31» no
                   dice nada; sólo se enseña si hay algo que contar. */
                yo || estadoGuardado !== "saved" ? (
                  <SaveState
                    status={estadoGuardado}
                    savedAt={guardadoEn}
                    errorDe="lectura"
                    onReleer={recarga}
                  />
                ) : undefined
              }
            />

            {/*
              20/11/2026 (ronda 4, marketing): con menos de 24 horas para el
              cierre, el plazo es lo primero de la pantalla, más grande y con el
              botón de apostar al lado.
            */}
            {cierreArriba && (
              <div className="mt-4">
                <EstadoJornada
                  jornada={laJornada}
                  numero={jornada}
                  jugadores={jugadores}
                  partidos={partidos.length}
                  cerrada={plazo.cerrada}
                  ultimasHoras={plazo.ultimasHoras}
                  cuandoCierra={cuandoCierra(plazo.viernes)}
                  cierreEn={plazo.prorrogaHasta ? null : cierreEn}
                  ahora={ahora}
                  primerPartido={[...partidos]
                    .filter((uno) => uno.fecha)
                    .map((uno) => ({ ...uno, fecha: (uno.cuando ?? uno.fecha).slice(0, 10), hora: uno.cuando?.slice(11, 16) }))
                    .sort((a, b) => `${a.fecha}${a.hora ?? ""}`.localeCompare(`${b.fecha}${b.hora ?? ""}`))[0]}
                  faltan={faltanQuiniela}
                  verCaritas={verCaritas}
                  onVerCaritas={() => setVerCaritas((v) => !v)}
                  apostar={yo ? { href: "#los-partidos", texto: "Apostar" } : { href: "#acceso-quiniela", texto: "Entrar para apostar" }}
                >
                  {panelQuienJuega}
                </EstadoJornada>
              </div>
            )}

            {/* Quién va ganando, lo primero (08/11/2026, guionista y
                marketing): sale del ranking ya calculado, y el botón «Entrar»
                sube a esta franja para no buscarlo tres pantallas abajo. */}
            {/* 17/12/2026 (estilo visual común; guionista): sin entradilla; el titular, una línea con la cifra, y lo que es la quiniela al ⓘ. */}
            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">
                {gancho || "La quiniela del staff: el 1-X-2 de la jornada y el ranking de la temporada"}
                {gancho && liderTabla ? (
                  <span className="ml-2 whitespace-nowrap font-mono text-[13px] font-normal tabular-nums text-white/60">
                    {liderTabla.total.aciertos} de {liderTabla.total.jugados}
                  </span>
                ) : null}
              </p>
              <InfoTip etiqueta="Qué es la quiniela">
                Los nueve partidos de la jornada (la liga sin el Castilla), el 1-X-2 de cada uno y el ranking de acierto de la temporada.
                {lineaFuente ? ` ${lineaFuente}.` : ""}
              </InfoTip>
            </div>

            {/* ---------------------- LA JORNADA ---------------------- */}

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
                <button
                  type="button"
                  onClick={() => setJornada((n) => Math.max(JORNADAS[0], n - 1))}
                  disabled={jornada <= JORNADAS[0]}
                  aria-label="Jornada anterior"
                  className="rounded-lg px-2 py-2 text-white/50 transition hover:text-white disabled:opacity-25"
                >
                  <ChevronLeft size={15} />
                </button>

                <span className="min-w-[92px] text-center font-mono text-sm font-semibold tabular-nums text-white">
                  Jornada {jornada}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setJornada((n) =>
                      Math.min(JORNADAS[JORNADAS.length - 1], n + 1),
                    )
                  }
                  disabled={jornada >= JORNADAS[JORNADAS.length - 1]}
                  aria-label="Jornada siguiente"
                  className="rounded-lg px-2 py-2 text-white/50 transition hover:text-white disabled:opacity-25"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-white/60">
                <CalendarDays size={12} />
                {fechaCorta(partidos[0]?.fecha ?? "")} · {partidos.length} partidos
                {jugados > 0 && ` · ${jugados} con resultado`}
              </span>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Segmentos
                  etiqueta="Qué ver"
                  opciones={[
                    { k: "jornada" as const, t: "La jornada" },
                    { k: "historico" as const, t: "Jornadas anteriores" },
                  ]}
                  valor={vista}
                  onCambia={setVista}
                />

                <Button
                  icon={Users}
                  onClick={() => setEligiendoJugadores((v) => !v)}
                  title="Quién juega a la quiniela esta temporada"
                >
                  Quién juega
                </Button>
              </div>
            </div>

            {/* --------------- CÓMO VA LA JORNADA --------------------- */}

            {!cierreArriba && (
            <div className="mt-6">
              <EstadoJornada
                jornada={laJornada}
                numero={jornada}
                jugadores={jugadores}
                partidos={partidos.length}
                cerrada={plazo.cerrada}
                ultimasHoras={plazo.ultimasHoras}
                cuandoCierra={cuandoCierra(plazo.viernes)}
                cierreEn={plazo.prorrogaHasta ? null : cierreEn}
                ahora={ahora}
                primerPartido={[...partidos]
                  .filter((uno) => uno.fecha)
                  .map((uno) => ({ ...uno, fecha: (uno.cuando ?? uno.fecha).slice(0, 10), hora: uno.cuando?.slice(11, 16) }))
                  .sort((a, b) => `${a.fecha}${a.hora ?? ""}`.localeCompare(`${b.fecha}${b.hora ?? ""}`))[0]}
                faltan={faltanQuiniela}
                verCaritas={verCaritas}
                onVerCaritas={() => setVerCaritas((v) => !v)}
                /* 14/12/2026 (marketing, 2.ª vuelta): sin sesión, un solo «Entrar», junto al plazo. */
                apostar={!yo && !plazo.cerrada ? { href: "#acceso-quiniela", texto: "Entrar" } : undefined}
              >
                {panelQuienJuega}
              </EstadoJornada>
            </div>
            )}

            {/* 29/10/2026 (marketing): lo primero son los partidos y el ranking;
                «entrar» es una franja baja encima, no un formulario que los
                empuje hacia abajo. Con la jornada cerrada el acceso baja al
                final (lo que se quiere ver es el resumen y el reparto). */}
            {vista === "jornada" && !plazo.cerrada && (
              <div id={yo ? undefined : "acceso-quiniela"} className={yo || quiereEntrar ? "mt-5 scroll-mt-24" : "scroll-mt-24"}>
                {/* 14/12/2026: el «Entrar» va en la franja del plazo; la de acceso sólo sale al pulsarlo (o con sesión). */}
                {yo || quiereEntrar ? (
                  <Acceso
                    compacto
                    abierto={quiereEntrar && !yo}
                    yo={sesion.yo}
                    cargando={sesion.cargando}
                    manda={sesion.manda}
                  />
                ) : null}
              </div>
            )}

            {/* --------------------- LA PARRILLA ---------------------- */}

            {/* Abierta no sale (29/10/2026, marketing y análisis): era una
                tarjeta con un título y un hueco. Lo dice la franja de arriba. */}
            {plazo.cerrada && (
            <div className="mt-5">
              <Parrilla
                jornada={laJornada}
                jugadores={jugadores}
                cerrada={plazo.cerrada}
                cuandoSeAbre={cuandoCierra(plazo.viernes)}
              />
            </div>
            )}

            {!plazo.cerrada && panelRanking}

            {/* 20/11/2026 (jueces, ronda 8): cerrada la jornada, el ranking también en «Jornadas anteriores». */}
            {plazo.cerrada && vista === "historico" && panelRanking}

            {vista === "historico" && (
              <div className="mt-5">
                <Historico
                  doc={doc}
                  jugadores={jugadores}
                  jornadaAbierta={jornada}
                  onVerJornada={(numero) => {
                    setJornada(numero);
                    setVista("jornada");
                  }}
                />
              </div>
            )}

            {vista === "jornada" && (
              <>
            {/* ------------------------ QUIÉN JUEGA -------------------- */}


            {plazo.cerrada && panelRanking}

            {/* Cerrada y sin haber entrado, los 1-X-2 son casillas muertas: la tabla
                de «Lo que ha puesto cada uno» ya lo cuenta todo. */}
            {!(plazo.cerrada && !yo) && (
            <>
            {/* --------------------- LOS PARTIDOS --------------------- */}

            <div id="los-partidos" className="mt-5 scroll-mt-24">
              <Panel
                title="Los partidos"
                subtitle={
                  /* Sin sesión, el subtítulo no repite «Entra con tu correo»: ya lo dice el aviso de arriba (10/11/2026). */
                  !yo
                    ? lineaFuente || undefined
                    : plazo.cerrada
                      ? "Jornada cerrada: tu apuesta ya no se puede cambiar"
                      : !docAlDia
                        ? estado === "error"
                          ? "No se ha podido leer tu apuesta: pulsa «Reintentar» arriba antes de marcar"
                          : "Trayendo tu apuesta guardada…"
                      : sinRellenar > 0
                        ? `Te faltan ${sinRellenar} por marcar`
                        : "Los tienes todos puestos"
                }
                icon={ListOrdered}
              >
                {/* Se quedó a medias: lo que se ve abajo es lo guardado, no lo
                    que marcó y no llegó a guardar. */}
                {borradorPerdido && (
                  <div className="mb-3">
                    <Notice tone="warn" title="Marcaste signos que no llegaste a guardar">
                      La jornada se cerró antes de pulsar «Guardar mi apuesta», así que lo que se
                      ve aquí es lo que había guardado, no lo que dejaste marcado. Ya no se puede
                      cambiar.
                    </Notice>
                  </div>
                )}

                {/* El plazo, cuando hay algo que añadir a la franja de estado: cerrada,
                    reabierta o últimas horas. El «se puede apostar hasta…» de siempre
                    ya lo dice la franja (17/11/2026, marketing). */}
                {plazo.viernes && (plazo.cerrada || plazo.prorrogaHasta || plazo.ultimasHoras) && (
                  <div
                    className={`mb-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[13px] leading-snug ${
                      plazo.cerrada
                        ? "border-white/10 bg-white/[0.02] text-white/50"
                        : plazo.ultimasHoras
                          ? "border-amber-400/40 bg-amber-400/[0.08] text-amber-200"
                          : "border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] text-white/70"
                    }`}
                  >
                    {plazo.cerrada ? (
                      <Lock size={13} aria-hidden className="mt-0.5 shrink-0" />
                    ) : (
                      <Clock size={13} aria-hidden className="mt-0.5 shrink-0" />
                    )}

                    <span>
                      {plazo.cerrada
                        ? `Cerrada desde el ${cuandoCierra(plazo.viernes)}.`
                        : plazo.prorrogaHasta
                          ? `Te la han reabierto hasta ${hastaProrroga}. Lo que no guardes para entonces cuenta como fallo.`
                          : plazo.ultimasHoras
                          ? `Hoy a las 12:00 se cierra. Lo que no esté guardado para entonces cuenta como fallo.`
                          : `Se puede apostar y cambiar hasta el ${cuandoCierra(plazo.viernes)}.`}
                    </span>
                  </div>
                )}

                {/* En el móvil cada partido es una tarjeta: equipos arriba y
                    los dos 1-X-2 debajo. La tabla de 720 px dejaba el 1-X-2
                    fuera de la pantalla, tras un desplazamiento que no se ve. */}
                {/* El calendario no trae la hora: la fecha va una vez arriba, entera, y no en cada fila (11/11/2026, marketing). */}
                {/* La fecha ya la dice la franja de estado («Se juega desde el…»): aquí no se repite. */}

                {/* 30/11/2026: los equipos con escudo, nombre o los dos (la misma preferencia que los gráficos). */}
                {/* 10/12/2026 (marketing): una sola línea en vez de nueve «se verá
                    al cerrar» (una por partido, en el móvil y en la tabla). */}
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  {!yo && !plazo.cerrada ? (
                    <p className="min-w-0 text-[13px] text-white/60">
                      <Lock size={12} aria-hidden className="mr-1 inline" />
                      El 1-X-2 de cada uno se verá al cerrar la jornada.
                    </p>
                  ) : (
                    <span />
                  )}
                  <SelectorModoEquipo />
                </div>

                <ul className="space-y-2.5 sm:hidden">
                  {partidos.map((partido, indice) => {
                    const resultado = laJornada.resultados[indice] ?? null;
                    const mio = mios[indice] ?? null;

                    const sinJugar =
                      Boolean(partido.fecha) &&
                      ahora.getTime() < Date.parse(`${partido.fecha}T12:00:00Z`);

                    return (
                      <li
                        key={`${partido.local}-${partido.visitante}`}
                        className={`rounded-xl border border-white/[0.08] p-3 ${
                          resultado && mio === resultado
                            ? "bg-emerald-400/[0.05]"
                            : resultado && mio && mio !== resultado
                              ? "bg-rose-400/[0.04]"
                              : ""
                        }`}
                      >
                        {/* Local y visitante en una línea (10/11/2026, marketing): los nueve partidos caben en una pantalla. */}
                        {/* 20/11/2026 (ronda 7, marketing): una ficha por equipo, con sus accesos debajo. */}
                        <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] tabular-nums text-white/50">
                          Partido {indice + 1}
                          {partido.fecha && !mismaFecha ? <span className="normal-case tracking-normal">{` · ${fechaCorta(partido.fecha)}`}</span> : null}
                        </p>
                        <div className="space-y-2.5 pr-8">
                          <Equipo nombre={partido.local} hoy={hoy} />
                          <Equipo nombre={partido.visitante} hoy={hoy} />
                        </div>
                        <ChipVivo vivo={vivos[indice]} resultado={resultado} />

                        {/* Sin sesión no hay casillas: los 1-X-2 apagados no se leían y
                            no servían (experto de fútbol, 29/10/2026). */}
                        {(yo || resultado) && (
                        <div className={`mt-2.5 grid gap-2 ${yo ? "grid-cols-2" : "grid-cols-1"}`}>
                          {yo && (
                          <div className="min-w-0 text-center">
                            <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-white/40">
                              Tu pronóstico
                            </p>

                            <Tripleta
                              valor={mio}
                              onElige={(signo) => ponPronostico(indice, signo)}
                              apagado={!yo || plazo.cerrada || guardandoApuesta || !docAlDia}
                              resultado={resultado}
                            />
                          </div>
                          )}

                          <div className="min-w-0 text-center">
                            <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-white/40">
                              Resultado
                            </p>

                            <Tripleta
                              valor={resultado}
                              onElige={(signo) => void ponResultado(indice, signo)}
                              apagado={
                                !yo || estado === "guardando" || (!resultado && sinJugar)
                              }
                              tono="neutro"
                              motivo={
                                yo && !resultado && sinJugar
                                  ? `Se juega el ${fechaCorta(partido.fecha)}: el resultado se pone cuando se haya jugado`
                                  : undefined
                              }
                            />
                          </div>
                        </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="hidden min-w-0 overflow-x-auto sm:block">
                  {/* 13-14 px (11/11/2026, marketing), como el ranking. */}
                  <table className="w-full min-w-[560px] text-[13px] lg:text-[14px]">
                    <thead>
                      <tr className="text-[12px] uppercase tracking-[0.12em] text-white/55">
                        <th className="w-7 pb-2 pt-1.5 text-right font-medium">#</th>
                        <th className="pb-2 pl-2 pt-1.5 text-left font-medium">Partido</th>
                        {yo && (
                          <th className="w-[132px] pb-2 pt-1.5 text-center font-medium">
                            Tu pronóstico
                          </th>
                        )}
                        {/* Sin sesión es una lista simple (29/10/2026, análisis):
                            partido y fecha; las casillas no se podían usar. El
                            resultado sale como texto sólo si ya lo hay. */}
                        {yo ? (
                          <>
                        <th className="w-[132px] pb-2 pt-1.5 text-center font-medium">
                          Resultado
                        </th>
                        <th className="w-16 pb-2 pt-1.5 text-center font-medium">Aciertos</th>
                          </>
                        ) : (
                          <>
                            {!mismaFecha && <th className="w-24 pb-2 pt-1.5 text-right font-medium">Fecha</th>}
                            {/* 17/11/2026 (marketing): sin sesión, la tabla dice dónde irá el 1-X-2.
                                10/12/2026: lo dice una sola línea encima de la tabla. */}
                            {laJornada.resultados.some(Boolean) && (
                              <th className="w-20 pb-2 pt-1.5 text-center font-medium">Resultado</th>
                            )}
                          </>
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {partidos.map((partido, indice) => {
                        const resultado = laJornada.resultados[indice] ?? null;
                        const mio = mios[indice] ?? null;

                        const acertado = resultado && mio === resultado;
                        const fallado = resultado && mio && mio !== resultado;

                        /*
                        | Cuántos de los que juegan lo han acertado: es lo que
                        | se comenta el lunes.
                        |
                        | Sólo se puede contar con la jornada cerrada: antes,
                        | el servidor no manda los pronósticos de los demás
                        | —y hace bien—, así que el recuento salía «1 de 10»
                        | aunque lo hubieran acertado todos.
                        */
                        const aciertan =
                          resultado && plazo.cerrada
                            ? jugadores.filter(
                                (slug) =>
                                  laJornada.pronosticos[slug]?.[indice] === resultado,
                              ).length
                            : null;

                        return (
                          <tr
                            key={`${partido.local}-${partido.visitante}`}
                            className={`border-t border-white/[0.06] ${
                              acertado
                                ? "bg-emerald-400/[0.05]"
                                : fallado
                                  ? "bg-rose-400/[0.04]"
                                  : ""
                            }`}
                          >
                            <td className="py-2 text-right text-[12px] tabular-nums text-white/45">
                              {indice + 1}
                            </td>

                            <td className="py-2 pl-2">
                              {/* 20/11/2026 (ronda 4, marketing): el visitante, al mismo tamaño que el local.
                                  20/11/2026 (ronda 7): una ficha por equipo, con y sin sesión. */}
                              {/* 10/12/2026 (marketing): en escritorio ancho, local y visitante en una sola línea. */}
                              <div className="space-y-2.5 py-1 xl:grid xl:grid-cols-2 xl:gap-x-6 xl:space-y-0">
                                <Equipo nombre={partido.local} hoy={hoy} />
                                <Equipo nombre={partido.visitante} hoy={hoy} />
                              </div>
                              <ChipVivo vivo={vivos[indice]} resultado={resultado} />
                              {/* 07/12/2026 (jueces): día y hora de inicio y, ya jugado, el marcador de Opta. */}
                              {(() => {
                                const opta = marcadoresOpta[indice];
                                const cuando = (opta?.cuando && opta.cuando.length > 10 ? opta.cuando.replace(" ", "T") : "") || partido.cuando || partido.fecha;
                                const texto = diaHora(cuando);
                                if (!texto && !opta?.marcador) return null;
                                return (
                                  <p className="mt-1 text-[12px] tabular-nums text-white/60">
                                    {texto}
                                    {opta?.marcador ? (
                                      <>
                                        {texto ? " · " : ""}
                                        <b className="font-semibold text-white/85">{opta.marcador}</b> (Opta)
                                      </>
                                    ) : null}
                                  </p>
                                );
                              })()}
                            </td>

                            {!yo && (
                              <>
                                {!mismaFecha && (
                                  <td className="py-2 text-right text-[13px] tabular-nums text-white/60">
                                    {fechaCorta(partido.fecha)}
                                  </td>
                                )}
                                {laJornada.resultados.some(Boolean) && (
                                  <td className="py-2 text-center text-[13px] font-semibold tabular-nums text-white/80">
                                    {resultado ?? ""}
                                  </td>
                                )}
                              </>
                            )}

                            {yo && (
                            <td className="py-2 text-center">
                              <Tripleta
                                valor={mio}
                                onElige={(signo) => ponPronostico(indice, signo)}
                                apagado={!yo || plazo.cerrada || guardandoApuesta || !docAlDia}
                                resultado={resultado}
                              />
                            </td>
                            )}

                            {yo && (
                            <>
                            <td className="py-2 text-center">
                              {/* Con la misma regla que el servidor: un
                                  partido sin jugar no admite resultado. Antes
                                  el botón estaba vivo y sólo al pulsarlo
                                  saltaba el error (19/10/2026). Quitar uno ya
                                  puesto se puede siempre. */}
                              <Tripleta
                                valor={resultado}
                                onElige={(signo) => void ponResultado(indice, signo)}
                                apagado={
                                  !yo ||
                                  estado === "guardando" ||
                                  (!resultado &&
                                    Boolean(partido.fecha) &&
                                    ahora.getTime() < Date.parse(`${partido.fecha}T12:00:00Z`))
                                }
                                tono="neutro"
                                motivo={
                                  yo && !resultado && partido.fecha &&
                                  ahora.getTime() < Date.parse(`${partido.fecha}T12:00:00Z`)
                                    ? `Se juega el ${fechaCorta(partido.fecha)}: el resultado se pone cuando se haya jugado`
                                    : undefined
                                }
                              />
                            </td>

                            <td className="py-2 text-center text-[13px] tabular-nums text-white/55">
                              {aciertan === null ? "" : `${aciertan}/${jugadores.length}`}
                            </td>
                            </>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Guardar la apuesta: sólo si hay algo que guardar. */}
                {yo && !plazo.cerrada && (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3">
                    <span
                      className={`mr-auto text-[11px] ${
                        sinGuardar ? "text-amber-200/90" : "text-white/35"
                      }`}
                    >
                      {sinGuardar
                        ? "Tienes cambios sin guardar."
                        : guardados.some(Boolean)
                          ? "Tu apuesta está guardada. Puedes cambiarla hasta el cierre."
                          : "Marca tus signos y guarda la apuesta."}
                    </span>

                    {sinGuardar && (
                      <Button onClick={descartaBorrador} disabled={guardandoApuesta}>
                        Descartar
                      </Button>
                    )}

                    <Button
                      tone="primary"
                      icon={Save}
                      onClick={() => void guardaApuesta()}
                      disabled={!sinGuardar || guardandoApuesta}
                    >
                      {guardandoApuesta ? "Guardando…" : "Guardar mi apuesta"}
                    </Button>
                  </div>
                )}

                {yo && guardados.some(Boolean) && !sinGuardar && (
                  <EnviarMiQuiniela
                    jornada={jornada}
                    nombre={sesion.yo?.nombre ?? yo}
                    slug={yo}
                    cierre={cuandoCierra(plazo.viernes)}
                    cerrada={plazo.cerrada}
                    guardados={guardados}
                    telefono={sesion.yo?.telefono}
                  />
                )}

                {yo && (
                  <p className="mt-3 text-[11px] text-white/35">
                    Los resultados se guardan al marcarlos y los puede meter
                    cualquiera que haya entrado; los pronósticos, sólo cada uno
                    el suyo.
                  </p>
                )}

                {(rarezas.todos.length > 0 || rarezas.nadie.length > 0) && (
                  <div className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-white/45">
                    {rarezas.todos.length > 0 && (
                      <p>
                        <span className="text-emerald-300/80">Lo vio todo el mundo:</span>{" "}
                        {rarezas.todos
                          .map((i) => `${partidos[i]?.local} – ${partidos[i]?.visitante}`)
                          .join(" · ")}
                      </p>
                    )}

                    {rarezas.nadie.length > 0 && (
                      <p className="mt-1">
                        <span className="text-rose-300/80">No lo vio nadie:</span>{" "}
                        {rarezas.nadie
                          .map((i) => `${partidos[i]?.local} – ${partidos[i]?.visitante}`)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                )}
              </Panel>
            </div>
            </>
            )}


            {plazo.cerrada && yo && (
              <div className="mt-5">
                <Acceso
                  yo={sesion.yo}
                  cargando={sesion.cargando}
                  manda={sesion.manda}
                />
              </div>
            )}

            {/* ---------------------- LA COMIDA ----------------------- */}

            <div className="mt-5">
              {/*
              | 17/11/2026 (marketing y guionista): el premio en el título, una
              | frase titular con quién come gratis y un gráfico de barras
              | ordenado en lugar de once tarjetas planas.
              */}
              {(() => {
                const base = tablaBloque.some((fila) => fila.jugados > 0) ? Math.max(...tablaBloque.map((fila) => fila.jugados)) : 0;
                const invitados = tablaBloque.filter((fila) => fila.invitado);
                /*
                | 21/11/2026 (jueces): «Arranca el bloque» sólo si ninguna jornada
                | del bloque tiene un resultado; con la J11 y la J12 jugadas, en la
                | J13 se enseña quién come y a cuánto está el tercero.
                */
                let conResultados = false;
                for (let j = bloque.desde; j <= bloque.hasta; j += 1) {
                  if ((doc.jornadas[String(j)]?.resultados ?? []).some(Boolean)) conResultados = true;
                }
                const arranca = !cerrado && (!conResultados || base === 0);
                const tercero = tablaBloque.find((fila) => !fila.invitado && fila.jugados > 0);
                const ultimoQueCome = invitados[invitados.length - 1];
                const aTercero = ultimoQueCome && tercero ? ultimoQueCome.aciertos - tercero.aciertos : null;
                const corto = (slug: string) => {
                  const persona = PERSONA_POR_SLUG.get(slug);

                  return persona ? nombreCorto(persona) : slug;
                };
                const lider = tabla.find((fila) => fila.total.jugados > 0 && !pocasApuestas(fila));
                const puestoLider = lider ? tablaBloque.findIndex((fila) => fila.slug === lider.slug) : -1;

                return (
              <Panel
                title={`La comida · jornadas ${bloque.desde} a ${bloque.hasta}${base ? ` · ${base} ${base === 1 ? "partido" : "partidos"}` : ""}`}
                /* 14/12/2026 (marketing): la base del bloque, en la cabecera y no sólo al pie.
                   17/12/2026 (guionista): con la regla del empate en la misma frase («comen tres» no la contradice). */
                subtitle={`Comen invitados los dos primeros (con los empatados en el segundo, si alguien paga) · sólo este bloque${cerrado ? " · cerrado" : ""}`}
                icon={UtensilsCrossed}
                action={
                  <button
                    type="button"
                    onClick={() => {
                      const reglasQ = document.getElementById("reglas-quiniela");

                      if (reglasQ instanceof HTMLDetailsElement) reglasQ.open = true;
                      reglasQ?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="text-[13px] font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline"
                  >
                    Reglas completas
                  </button>
                }
              >
                {/* 17/11/2026 (marketing): de dónde sale el bloque. 17/12/2026: al ⓘ. */}
                <p className="mb-1 flex items-center gap-1 text-[12px] text-white/55">
                  Bloque de la J{bloque.desde} a la J{bloque.hasta}
                  <InfoTip etiqueta="Cómo funciona la comida">
                    La temporada se juega en bloques de diez jornadas y cada bloque acaba en una comida; este cuenta sólo lo acertado de la jornada {bloque.desde} a la{" "}
                    {bloque.hasta}. Si hay empate en el segundo puesto no paga ninguno de los empatados, salvo que así no pagase nadie. Barra de acierto del bloque, de 0 a 100 %
                    (raya en el 50 %); la raya de puntos marca el corte entre los que comen y los que pagan.
                  </InfoTip>
                </p>
                {base > 0 && invitados.length > 0 ? (
                  <p className="mb-3 text-[15px] font-semibold leading-snug text-white">
                    {/*
                      27/11/2026 (guionista): «X y Y y Z y W comen gratis: 8 de 20» le daba
                      un 8 al primero, que llevaba 9, y contradecía «los dos primeros».
                      Ahora cada grupo con su cifra y los nombres con comas y un solo «y»:
                      «Comen invitados D. Crespo (9 de 20) y, empatados en el segundo
                      puesto a 8, M. Barrio, M. Zárraga y V. Cea».
                    */}
                    {(() => {
                      const lista = (n: string[]) => (n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`);
                      const grupos: { aciertos: number; nombres: string[] }[] = [];
                      for (const fila of invitados) {
                        const ultimo = grupos[grupos.length - 1];
                        if (ultimo && ultimo.aciertos === fila.aciertos) ultimo.nombres.push(corto(fila.slug));
                        else grupos.push({ aciertos: fila.aciertos, nombres: [corto(fila.slug)] });
                      }
                      const verbo = `${invitados.length === 1 ? "Come invitado" : "Comen invitados"}${cerrado ? "" : ", por ahora,"}`;
                      const pieza = (g: { aciertos: number; nombres: string[] }, i: number) =>
                        g.nombres.length === 1
                          ? `${g.nombres[0]} (${g.aciertos} de ${base})`
                          : i === 0
                            ? `${lista(g.nombres)}, empatados a ${g.aciertos} de ${base}`
                            : `empatados en el ${i === 1 && grupos[0].nombres.length === 1 ? "segundo" : "siguiente"} puesto a ${g.aciertos}, ${lista(g.nombres)}`;

                      return grupos.length === 1
                        ? `${verbo} ${pieza(grupos[0], 0)}`
                        : `${verbo} ${pieza(grupos[0], 0)}${grupos
                            .slice(1)
                            .map((g, k) => (g.nombres.length > 1 ? ` y, ${pieza(g, k + 1)}` : ` y ${pieza(g, k + 1)}`))
                            .join("")}`;
                    })()}
                    {tercero && aTercero !== null ? (
                      <span className="block text-[13px] font-normal text-white/70">
                        {aTercero > 0
                          ? `${corto(tercero.slug)}, el primero que paga, a ${aTercero} ${aTercero === 1 ? "acierto" : "aciertos"}${cerrado ? "." : " del último que come."}`
                          : `${corto(tercero.slug)}, el primero que paga, con los mismos aciertos.`}
                      </span>
                    ) : null}
                  </p>
                ) : null}

                {/* Sin ningún partido jugado del bloque, el orden no significa nada
                    (07/11/2026, guionista y marketing). */}
                {arranca ? (
                  <p className="text-[13px] leading-relaxed text-white/75">
                    Arranca el bloque {bloque.desde}-{bloque.hasta}: los dos primeros comen invitados por el resto.
                  </p>
                ) : null}

                {/*
                  14/12/2026 (petición del analista): el bloque entero, desplegado.
                  Antes (20/11, marketing) sólo los que comen y los dos siguientes y
                  el resto en «Ver los otros». La raya dorada sigue marcando el corte.
                */}
                {arranca ? null : (() => {
                  const pintaFila = (filaB: (typeof tablaBloque)[number], indice: number) => {
                      const fila = filaB;
                      const persona = PERSONA_POR_SLUG.get(fila.slug);

                      if (!persona) return null;

                      const corte = fila.invitado && !tablaBloque[indice + 1]?.invitado;

                      return (
                        <li
                          key={fila.slug}
                          className={`grid grid-cols-[1.25rem_1.5rem_minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2 pb-1.5 ${
                            corte ? "border-b border-dashed border-[#C8A96B]/50" : ""
                          }`}
                        >
                          <span className="text-right text-[12px] font-semibold tabular-nums text-white/55">
                            {(() => {
                              /* 27/12/2026 (guionista): empatados en % y aciertos comparten puesto, como en el ranking de arriba. */
                              const mismo = (o: (typeof tablaBloque)[number]) => o.jugados > 0 && o.porcentaje === fila.porcentaje && o.aciertos === fila.aciertos;
                              const primero = tablaBloque.findIndex(mismo);
                              const empate = fila.jugados > 0 && tablaBloque.filter(mismo).length > 1;
                              return empate ? `=${primero + 1}` : indice + 1;
                            })()}
                          </span>
                          <Avatar slug={fila.slug} lado={22} />
                          {/* 14/12/2026 (marketing, 2.ª vuelta): el nombre lleva a su fila del ranking. */}
                          <a
                            href={`#ranking-${fila.slug}`}
                            title={`${persona.nombre} en el ranking de la temporada`}
                            className={`truncate text-[13px] underline decoration-white/20 underline-offset-2 hover:decoration-current ${fila.invitado ? "font-semibold text-white" : "text-white/80"}`}
                          >
                            {nombreCorto(persona)}
                          </a>
                          {/* Barra de 0 a 100 %, como el acierto del ranking; la raya marca el 50 %. */}
                          <span aria-hidden className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                            <span
                              className={`block h-full rounded-full ${fila.invitado ? "bg-[#C8A96B]" : "bg-white/25"}`}
                              style={{ width: `${Math.max(0, Math.min(100, fila.porcentaje))}%` }}
                            />
                            <span className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                          </span>
                          <span className="whitespace-nowrap text-right font-mono text-[13px] tabular-nums text-white/75">
                            {fila.jugados > 0 ? `${fila.aciertos}/${fila.jugados} · ${fila.porcentaje.toFixed(0)} %` : ""}
                            {fila.invitado ? <UtensilsCrossed size={12} className="ml-1 inline text-[#C8A96B]" aria-label="No paga" /> : null}
                          </span>
                        </li>
                      );
                  };

                  return (
                    <>
                      <ol className="space-y-1.5">{tablaBloque.map((f, i) => pintaFila(f, i))}</ol>
                    </>
                  );
                })()}

                {base > 0 ? (
                  <p className="mt-3 text-[13px] leading-relaxed text-white/70">
                    Cuenta sólo este bloque, no la temporada
                    {lider && puestoLider > 1
                      ? `: por eso ${corto(lider.slug)}, primero del ranking, va ${puestoLider + 1}.º aquí.`
                      : "."}
                    {cerrado ? " Las diez jornadas están jugadas, así que ya no cambia." : ""}
                  </p>
                ) : null}
              </Panel>
                );
              })()}
            </div>

            {/* Sin ranking todavía, las reglas salen sueltas; con ranking van a su pie (11/11/2026). */}
            {!hayRanking && (
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                {reglas}
              </div>
            )}

            {plazo.cerrada && !yo && (
              <div id="acceso-quiniela" className="mt-5 scroll-mt-24">
                <Acceso
                  yo={sesion.yo}
                  cargando={sesion.cargando}
                  manda={sesion.manda}
                  titulo="Entra para ver lo tuyo"
                  subtitulo="Para ver el ranking no hace falta entrar."
                />
              </div>
            )}
              </>
            )}
          </div>
        </section>
      </div>

      {viendoExtras && (
        <FichaExtras
          key={viendoExtras}
          slug={viendoExtras}
          extras={extras[viendoExtras] ?? {}}
          editable={viendoExtras === yo}
          subiendo={subiendoFoto}
          onGuardar={guardaExtras}
          onFoto={subeFoto}
          onCerrar={() => setViendoExtras(null)}
        />
      )}
    </main>
    </EscudosLiga.Provider>
  );
}

/** Las últimas jornadas del líder en barras: aciertos sobre jugados de cada una. */
/** El acierto por jornada de los tres primeros (07/12/2026): una línea por persona, de 0 a 100 %. */
function AciertoTop3({ datos }: { datos: { jornadas: number[]; series: { slug: string; puntos: { jornada: number; pct: number; aciertos: number; jugados: number }[] }[] } }) {
  /*
  | 17/12/2026 (estilo visual común; guionista): el oro es «lo nuestro»; los tres
  | primeros van en tres tintas neutras con trazo distinto (lleno, rayas, puntos).
  | En el móvil, su propio dibujo de 180 px con ejes a 11 px (antes se encogía a ~100 px).
  */
  const TRAZOS = [
    { color: tinta(0.92), raya: undefined },
    { color: tinta(0.6), raya: "6 4" },
    { color: tinta(0.38), raya: "2 3" },
  ];
  const { jornadas, series } = datos;
  const nombre = (slug: string) => {
    const p = PERSONA_POR_SLUG.get(slug);
    return p ? nombreCorto(p) : slug;
  };
  const dibujo = (W: number, H: number, cada: number) => {
    const M = { l: 34, r: 12, t: 10, b: 24 };
    const x = (j: number) => M.l + ((jornadas.indexOf(j) || 0) / Math.max(1, jornadas.length - 1)) * (W - M.l - M.r);
    const y = (pct: number) => M.t + (1 - pct / 100) * (H - M.t - M.b);
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block h-auto w-full" role="img" aria-label={series.map((s) => `${nombre(s.slug)}: ${s.puntos.map((p) => `J${p.jornada} ${p.aciertos} de ${p.jugados}`).join(", ")}`).join(". ")}>
        <title>Acierto por jornada de los tres primeros, de 0 a 100 %; raya discontinua: 50 %</title>
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.15} strokeDasharray={v === 50 ? "4 4" : undefined} />
            <text x={M.l - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>{v} %</text>
          </g>
        ))}
        {jornadas.map((j, i) =>
          i % cada === 0 || i === jornadas.length - 1 ? (
            <text key={j} x={x(j)} y={H - 6} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.6}>J{j}</text>
          ) : null,
        )}
        {series.map((s, k) => (
          <g key={s.slug}>
            <polyline points={s.puntos.map((p) => `${x(p.jornada)},${y(p.pct)}`).join(" ")} fill="none" stroke={TRAZOS[k].color} strokeDasharray={TRAZOS[k].raya} strokeWidth={2.2} strokeLinejoin="round" />
            {s.puntos.map((p) => (
              <circle key={p.jornada} cx={x(p.jornada)} cy={y(p.pct)} r={2.8} fill={TRAZOS[k].color}>
                <title>{`${nombre(s.slug)} · J${p.jornada}: ${p.aciertos} de ${p.jugados}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
    );
  };
  return (
    <figure className="mb-4 min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
      <figcaption className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">Acierto por jornada · los tres primeros</figcaption>
      <div className="sm:hidden">{dibujo(360, 180, Math.max(1, Math.ceil(jornadas.length / 5)))}</div>
      <div className="hidden sm:block">{dibujo(640, 170, jornadas.length <= 12 ? 1 : 2)}</div>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-white/75">
        {series.map((s, k) => {
          const ultimo = s.puntos[s.puntos.length - 1];
          return (
            <span key={s.slug} className="inline-flex items-center gap-1.5">
              <svg aria-hidden width={18} height={4} className="shrink-0">
                <line x1={0} x2={18} y1={2} y2={2} stroke={TRAZOS[k].color} strokeWidth={2.2} strokeDasharray={TRAZOS[k].raya} />
              </svg>
              {nombre(s.slug)}
              {ultimo ? <span className="font-mono tabular-nums text-white/55">{`· J${ultimo.jornada}: ${ultimo.aciertos} de ${ultimo.jugados}`}</span> : null}
            </span>
          );
        })}
      </p>
    </figure>
  );
}

function TendenciaLider({ puntos }: { puntos: { numero: number; aciertos: number; jugados: number; porcentaje: number }[] }) {
  const texto = puntos.map((p) => `J${p.numero}: ${p.aciertos} de ${p.jugados}`).join(" · ");

  return (
    <span className="mt-1 flex items-end gap-1.5" title={texto}>
      <span className="sr-only">{`Sus últimas ${puntos.length} jornadas: ${texto}`}</span>
      <span aria-hidden className="flex h-6 items-end gap-[3px]">
        {puntos.map((p) => (
          <span key={p.numero} className="flex w-3 flex-col items-center justify-end">
            <span className="w-full rounded-t-sm bg-[#C8A96B]" style={{ height: `${Math.max(2, (p.porcentaje / 100) * 24)}px` }} />
          </span>
        ))}
      </span>
      <span aria-hidden className="text-[12px] tabular-nums text-white/60">
        últimas {puntos.length}: {puntos.map((p) => p.aciertos).join(" · ")}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  LA COSECHA                                                         */
/* ------------------------------------------------------------------ */

/**
 * La cosecha de cada uno: su canción, su frase y su foto de broma.
 *
 * Cada uno edita **la suya** y ve la de los demás. Se escribe en un borrador y
 * se guarda con el botón: guardar a cada tecla serían decenas de escrituras por
 * una frase. La canción es un enlace y no un fichero: subir audio al almacén
 * del club para una broma sería pagar espacio y derechos por algo que ya está
 * en YouTube o en Spotify. La foto sí se sube, porque la gracia está en que sea
 * suya.
 */
function FichaExtras({
  slug,
  extras,
  editable,
  subiendo,
  onGuardar,
  onFoto,
  onCerrar,
}: {
  slug: string;
  extras: ExtrasJugador;
  editable: boolean;
  subiendo: boolean;
  onGuardar: (extras: ExtrasJugador) => Promise<boolean>;
  onFoto: (archivo: File) => Promise<string | null>;
  onCerrar: () => void;
}) {
  const persona = PERSONA_POR_SLUG.get(slug);

  const entrada = useRef<HTMLInputElement | null>(null);

  const [borrador, setBorrador] = useState<ExtrasJugador>(extras);
  const [guardando, setGuardando] = useState(false);

  if (!persona) return null;

  const cambia = (cambio: Partial<ExtrasJugador>) =>
    setBorrador((actual) => ({ ...actual, ...cambio }));

  const iguales = (["cancion", "cancionNombre", "frase", "foto"] as const).every(
    (clave) => (borrador[clave] ?? "").trim() === (extras[clave] ?? "").trim(),
  );

  const guarda = async () => {
    setGuardando(true);

    const bien = await onGuardar(borrador);

    setGuardando(false);

    if (bien) onCerrar();
  };

  /* Lo de otro: sólo se mira. */
  if (!editable) {
    const vacio =
      !extras.cancion && !extras.cancionNombre && !extras.frase && !extras.foto;

    return (
      <Dialog
        title={`La cosecha de ${persona.nombre}`}
        subtitle="Cada uno pone la suya cuando quiere"
        onClose={onCerrar}
        footer={<Button onClick={onCerrar}>Cerrar</Button>}
      >
        {vacio ? (
          <EmptyState
            title="Todavía no ha puesto nada"
            description="Ni canción, ni frase, ni foto de broma. Ya caerá."
          />
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {extras.foto && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={extras.foto}
                alt={`La foto de broma de ${persona.nombre}`}
                className="h-40 w-40 shrink-0 rounded-xl object-cover"
              />
            )}

            <div className="min-w-0 space-y-3">
              {extras.frase && (
                <p className="text-[15px] italic leading-relaxed text-white/85">
                  «{extras.frase}»
                </p>
              )}

              {extras.cancion ? (
                <a
                  href={extras.cancion}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[12px] text-[#C8A96B] underline underline-offset-2"
                >
                  <Music size={12} aria-hidden />
                  {extras.cancionNombre || "Su canción"}
                </a>
              ) : (
                /* Sin enlace pero con nombre: se dice igual, que para eso lo
                   ha escrito. */
                extras.cancionNombre && (
                  <p className="inline-flex items-center gap-1.5 text-[12px] text-white/55">
                    <Music size={12} aria-hidden />
                    {extras.cancionNombre}
                  </p>
                )
              )}
            </div>
          </div>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      title="Tu cosecha"
      subtitle="Se puede rellenar cuando quieras, y cambiar las veces que haga falta"
      onClose={onCerrar}
      sinGuardar={!iguales}
      footer={
        <>
          <Button onClick={() => void sePuedeDescartar(!iguales).then((si) => si && onCerrar())}>
            Cancelar
          </Button>

          <Button
            tone="primary"
            icon={Save}
            disabled={guardando || subiendo || iguales}
            onClick={() => void guarda()}
          >
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
            <Music size={11} aria-hidden />
            Tu canción
          </span>

          <Field
            label="Cómo se llama"
            value={borrador.cancionNombre ?? ""}
            onChange={(valor) => cambia({ cancionNombre: valor })}
            placeholder="Ej.: Paquito el Chocolatero"
          />

          <div className="mt-2">
            <Field
              label="Enlace"
              value={borrador.cancion ?? ""}
              onChange={(valor) => cambia({ cancion: valor })}
              placeholder="open.spotify.com/track/… o youtu.be/…"
              hint="No se sube el audio: va el enlace. Se puede pegar tal cual, sin https://"
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
            <Quote size={11} aria-hidden />
            Tu frase
          </span>

          <TextArea
            label=""
            value={borrador.frase ?? ""}
            onChange={(valor) => cambia({ frase: valor })}
            placeholder="La que quieras que te saquen cuando aciertes… o cuando falles"
            rows={2}
          />
        </div>

        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-white/40">
            <ImagePlus size={11} aria-hidden />
            Tu foto de broma
          </span>

          <div className="flex items-center gap-3">
            {borrador.foto ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={borrador.foto}
                alt=""
                className="h-16 w-16 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-white/15 text-white/20">
                <Smile size={20} aria-hidden />
              </span>
            )}

            <div className="min-w-0">
              <input
                ref={entrada}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(evento) => {
                  const archivo = evento.target.files?.[0];

                  if (archivo) {
                    void onFoto(archivo).then((url) => {
                      if (url) cambia({ foto: url });
                    });
                  }

                  /* Se limpia para que elegir la misma foto otra vez vuelva a
                     disparar el cambio. */
                  evento.target.value = "";
                }}
              />

              <Button
                icon={ImagePlus}
                disabled={subiendo}
                onClick={() => entrada.current?.click()}
              >
                {subiendo ? "Subiendo…" : borrador.foto ? "Cambiarla" : "Subir una"}
              </Button>

              {borrador.foto && (
                <button
                  type="button"
                  onClick={() => cambia({ foto: "" })}
                  className="ml-2 text-[11px] text-white/35 underline underline-offset-2 transition hover:text-white/70"
                >
                  Quitarla
                </button>
              )}

              <p className="mt-1.5 text-[11px] text-white/35">
                Hasta 4 MB. La ven todos al pulsar tu nombre.
              </p>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/**
 * Los tres botones del 1-X-2.
 *
 * Se usa para el pronóstico y para el resultado, que es la misma elección con
 * distinto peso: el pronóstico se pinta en verde o rojo cuando ya se sabe si
 * acertó, y el resultado siempre en dorado, porque es el dato.
 */
function Tripleta({
  valor,
  onElige,
  apagado,
  tono = "propio",
  resultado,
  motivo,
}: {
  valor: Signo | null;
  onElige: (signo: Signo) => void;
  apagado?: boolean;
  tono?: "propio" | "neutro";
  /** El resultado del partido, para saber si lo elegido acertó. */
  resultado?: Signo | null;
  /** Por qué no se puede pulsar, para el cursor encima. */
  motivo?: string;
}) {
  return (
    <span
      title={motivo}
      className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.02] p-0.5"
    >
      {SIGNOS.map((signo) => {
        const puesto = valor === signo;

        const acierta = puesto && resultado && resultado === signo;
        const falla = puesto && resultado && resultado !== signo;

        const estilo = !puesto
          ? "text-white/30 hover:text-white/70"
          : acierta
            ? "bg-emerald-400/20 text-emerald-200"
            : falla
              ? "bg-rose-400/20 text-rose-200"
              : tono === "neutro"
                ? "bg-[#C8A96B]/20 text-[#C8A96B]"
                : "bg-white/15 text-white";

        return (
          <button
            key={signo}
            type="button"
            disabled={apagado}
            onClick={() => onElige(signo)}
            aria-pressed={puesto}
            title={motivo ? undefined : NOMBRE_DEL_SIGNO[signo]}
            /* Apagado, lo elegido sigue leyéndose entero: con la jornada
               cerrada es justo lo que se viene a mirar —tu signo en verde o
               en rojo— y al 30 % no se distinguía (19/10/2026). */
            className={`h-11 w-12 rounded-md text-[13px] font-semibold transition disabled:cursor-not-allowed sm:h-7 sm:w-9 sm:text-[12px] ${
              puesto ? "" : "disabled:opacity-30"
            } ${estilo}`}
          >
            {signo}
          </button>
        );
      })}
    </span>
  );
}

/*
| 16/11/2026: cada equipo de la jornada lleva a su ficha de rival (/rivals con
| el equipo ya elegido): forma, plantilla y goles en vídeo para decidir el
| 1-X-2.
|
| 20/11/2026 (ronda 7, marketing): ficha por equipo y no una línea de 11 px.
| Escudo grande, el nombre, su puesto y su balance como mini barra V-E-D
| (BeSoccer), y debajo una sola fila de accesos de 36 px: sus goles, su ABP,
| su análisis y el plan, con el rival ya elegido (?rival=ID de la hoja
| RIVALES cuando lo hay; si no, por el nombre).
*/
/** Una fila del menú «Ir a ▾» de cada equipo (17/12/2026). */
const ITEM_MENU_EQUIPO = "flex min-h-9 w-full items-center rounded-lg px-2.5 text-left text-[13px] text-white/85 transition hover:bg-white/[0.07] hover:text-white";

/** «5V 6E 1D» → { v: 5, e: 6, d: 1 }; null si no se entiende. */
function balanceVed(texto?: string) {
  const m = /(\d+)\s*V\D+(\d+)\s*E\D+(\d+)\s*D/i.exec(texto ?? "");

  return m ? { v: Number(m[1]), e: Number(m[2]), d: Number(m[3]) } : null;
}

function BarraVed({ texto }: { texto?: string }) {
  const ved = balanceVed(texto);

  if (!ved) return texto ? <span className="text-[12px] tabular-nums text-white/60">{texto}</span> : null;

  const total = ved.v + ved.e + ved.d;

  return (
    <span className="inline-flex items-center gap-1.5" title={`${ved.v} ganados, ${ved.e} empatados y ${ved.d} perdidos (BeSoccer y Opta)`}>
      {total > 0 ? (
        <span aria-hidden className="flex h-2 w-14 overflow-hidden rounded-full bg-white/[0.08]">
          <span className="h-full bg-emerald-400" style={{ width: `${(ved.v / total) * 100}%` }} />
          <span className="h-full bg-slate-400" style={{ width: `${(ved.e / total) * 100}%` }} />
          <span className="h-full bg-rose-400" style={{ width: `${(ved.d / total) * 100}%` }} />
        </span>
      ) : null}
      <span className="whitespace-nowrap text-[12px] tabular-nums text-white/65">
        {ved.v}V {ved.e}E {ved.d}D
      </span>
    </span>
  );
}

function Equipo({ nombre, hoy }: { nombre: string; hoy: string }) {
  const liga = useContext(EscudosLiga).get(nombreOficial(nombre));
  /* 30/11/2026 (Escudo · Nombre · Ambos): en «Nombre», sin escudo; en «Escudo», el escudo es el enlace y el nombre queda para el lector y al pasar. */
  const [modo] = useModoEquipo();
  const escudo = modo === "nombre" ? undefined : liga?.escudo;
  const soloEscudo = modo === "escudo" && Boolean(escudo);
  /* 20/11/2026 (ronda 5, marketing): su plan de partido, con el rival ya elegido (?rival=ID de la hoja RIVALES). */
  const jornadasRivales = useJornadasRivales();
  const fila = filaDelEquipo(jornadasRivales, nombre, hoy);
  const llaves = { equipo: nombre, id: fila?.id ?? "" };

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {escudo && !soloEscudo ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={escudo} alt="" width={28} height={28} loading="lazy" className="h-7 w-7 shrink-0 object-contain" />
        ) : null}
        <Link
          href={conRivalEnUrl("/rivals", llaves)}
          title={`Ficha de ${nombre}: forma, plantilla y goles en vídeo`}
          className={
            soloEscudo
              ? "inline-flex shrink-0 rounded-md p-0.5 transition hover:bg-white/[0.06]"
              : "min-w-0 break-words text-[14px] font-semibold text-white/90 underline decoration-white/20 underline-offset-2 hover:text-white hover:decoration-[#C8A96B]"
          }
        >
          {soloEscudo ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={escudo} alt="" width={28} height={28} loading="lazy" className="h-7 w-7 object-contain" />
              <span className="sr-only">{nombre}</span>
            </>
          ) : (
            nombre
          )}
        </Link>
        {liga?.puesto ? (
          <span
            className="whitespace-nowrap text-[12px] font-semibold tabular-nums text-white/70"
            title={`${liga.puesto}.º de la liga con ${liga.puntos ?? 0} puntos (BeSoccer y Opta)`}
          >
            {liga.puesto}.º{liga.puntos != null ? ` · ${liga.puntos} pts` : ""}
          </span>
        ) : null}
        <BarraVed texto={liga?.balance} />
      </div>
      {/*
        07/12/2026 (jueces): 4 enlaces por equipo × 18 equipos eran ruido en la quiniela.
        Uno solo, «Rival ›», a su ficha con el rival ya elegido (?rival=ID); goles, ABP,
        análisis y plan están dentro, en su tira de accesos.
      */}
      {/*
        17/12/2026 (estilo visual común; marketing y guionista): los dos enlaces de cada
        equipo («Ficha, goles y ABP ›» y «Plan ›», 36 botones con texto en la jornada)
        van en un menú «Ir a ▾» por equipo.
      */}
      <div className={`mt-1.5 ${escudo ? "sm:pl-9" : ""}`}>
        <Desplegable
          etiqueta={`Ir a: ficha, goles, ABP y plan de ${nombre}`}
          lado="izquierda"
          ancho={240}
          boton={
            <>
              Ir a <ChevronDown size={13} aria-hidden />
            </>
          }
        >
          {(cierra) => {
            const plan = enlacesDelRival(jornadasRivales, nombre, hoy).find((e) => e.texto === "Plan de partido")?.href ?? "";
            return (
              <div role="none" className="flex flex-col gap-0.5">
                <Link role="menuitem" href={conRivalEnUrl("/rivals", llaves)} onClick={cierra} title={`La ficha de ${nombre}: forma, plantilla, goles en vídeo, balón parado y plan`} className={ITEM_MENU_EQUIPO}>
                  {/* 10/12/2026 (marketing): que diga a qué lleva. */}
                  Ficha, goles y ABP
                </Link>
                {/* 14/12/2026 (marketing): su plan de partido; sólo los de nuestro grupo (con fila en RIVALES y su ?rival=ID). */}
                {plan.includes("?rival=") ? (
                  <Link role="menuitem" href={plan} onClick={cierra} title={`Plan de partido contra ${nombre}`} className={ITEM_MENU_EQUIPO}>
                    Plan de partido
                  </Link>
                ) : null}
              </div>
            );
          }}
        </Desplegable>
      </div>
    </div>
  );
}
