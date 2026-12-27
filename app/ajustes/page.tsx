"use client";

/**
 * AJUSTES (sólo el administrador).
 *
 * 25/12/2026, el analista: «reordena y mejora toda la zona de ajustes y sus
 * subsecciones, que se quede top». Era una columna larga; ahora son cinco
 * pestañas (`?pestana=`), cada una con bloques del kit (titular de una línea
 * con la cifra, explicaciones al ⓘ, estados con Pastilla):
 *
 *   resumen      Lo que pide atención y las tres cifras (procesos, datos, límites).
 *   datos        Pedir a mano (Opta, quiniela, BeSoccer, Wyscout, partido) y el
 *                catálogo de actualizaciones.
 *   automatico   Lo que se hace solo (PC / nube), correos automáticos y «este
 *                es el ordenador principal».
 *   plataformas  Límites gratis, almacén de ficheros y sesión de YouTube.
 *   acceso       Acceso a la plataforma, textos de los análisis, reabrir la
 *                quiniela e ideas de X.
 *
 * Los enlaces viejos siguen valiendo: `?pestana=encargos` y
 * `?pestana=actualizaciones` llevan a «datos» (el segundo, al catálogo), y un
 * `#ancla` de un bloque abre su pestaña y baja hasta él.
 *
 * Casi todo se actualiza solo —la tarea nocturna del ordenador del club,
 * Wyscout una vez por semana, Opta en la nube—, pero a veces no se quiere
 * esperar. Los botones dejan un encargo que el vigía del ordenador del club
 * (`scripts/vigia.cjs`) recoge en segundos; la pantalla va contando: pedido,
 * en marcha, hecho y cómo fue. La quiniela tiene un atajo: si el vigía no
 * contesta, el servidor lo intenta él mismo. El estado se lee aquí (cada 5 s
 * con algo en marcha, cada 30 s si no) y baja a cada pestaña.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";

import { AbpHeader, Button } from "@/components/abp/ui";
import { Bloque, Segmentos } from "@/components/ui/kit";
import { Actualizaciones } from "@/components/ajustes/Actualizaciones";
import { AccesoPlataforma } from "@/components/ajustes/AccesoPlataforma";
import { CorreosAutomaticos } from "@/components/ajustes/CorreosAutomaticos";
import { IdeasDeX } from "@/components/ajustes/IdeasDeX";
import { TextosAnalisis } from "@/components/ajustes/Interruptores";
import { LoQueVaSolo } from "@/components/ajustes/LoQueVaSolo";
import { OcupacionAlmacen } from "@/components/ajustes/OcupacionAlmacen";
import { PanelEncargos, type MandosEncargos } from "@/components/ajustes/PanelEncargos";
import type { Tono } from "@/components/ajustes/Plegable";
import { ReabrirQuiniela } from "@/components/ajustes/ReabrirQuiniela";
import { Resumen, puntosDeAtencion, type DatosResumen, type PestanaAjustes } from "@/components/ajustes/Resumen";
import { SesionYoutube } from "@/components/ajustes/SesionYoutube";
import { useFechasActualizaciones } from "@/components/ajustes/useFechasActualizaciones";
import { NOMBRE, NOMBRE_EN_FRASE, TARDA, TAREAS_NUBE, hace, resultadoLlano, type ParteJornada } from "@/components/ajustes/encargos";
import { PanelPlataformas, useSaludPlataformas } from "@/components/ui/AvisoBaseDatos";
import { InterruptorOrdenadorPrincipal } from "@/components/video-partido/InterruptorOrdenadorPrincipal";
import { PuertaAdmin } from "@/components/admin/PuertaAdmin";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useAdmin } from "@/hooks/useAdmin";
import { cargaCalendario } from "@/hooks/useCalendario";
import { comoNuestro, type PartidoNuestro } from "@/lib/castilla/calendario";
import {
  estadoEncargo,
  vigiaVivo,
  type EstadoEncargo,
  type Mantenimiento,
  type OrdenEncargo,
  type SesionYoutube as EstadoYoutube,
  type Tarea,
  type Vigia,
} from "@/lib/mantenimiento";

/* ------------------------------------------------------------------ */
/*  Las pestañas y los enlaces                                         */
/* ------------------------------------------------------------------ */

const PESTANAS: { k: PestanaAjustes; t: string; titulo: string; lead: string }[] = [
  { k: "resumen", t: "Resumen", titulo: "Ajustes", lead: "Lo que pide atención, de un vistazo, y el camino a cada parte." },
  { k: "datos", t: "Datos y actualizaciones", titulo: "Datos y actualizaciones", lead: "Pedir a mano lo que se actualiza solo y de cuándo es cada dato." },
  { k: "automatico", t: "Automático y correos", titulo: "Automático y correos", lead: "Lo que corre sin pulsar, dónde corre y qué correos salen solos." },
  { k: "plataformas", t: "Plataformas y almacén", titulo: "Plataformas y almacén", lead: "Los límites gratis, el almacén de ficheros y la sesión de YouTube." },
  { k: "acceso", t: "Acceso y preferencias", titulo: "Acceso y preferencias", lead: "Quién entra, qué se ve en los análisis, la quiniela y las ideas de X." },
];

const VALIDAS = new Set<string>(PESTANAS.map((p) => p.k));

/* Los valores de antes del 25/12/2026 (encargos · actualizaciones · acceso). */
const LEGADO: Record<string, { pestana: PestanaAjustes; ancla?: string }> = {
  encargos: { pestana: "datos" },
  actualizaciones: { pestana: "datos", ancla: "catalogo" },
};

/* Cada ancla, en qué pestaña vive (y las cortas de cada proceso, por si alguien las escribe). */
const ANCLA_PESTANA: Record<string, PestanaAjustes> = {
  resumen: "resumen",
  atencion: "resumen",
  pedir: "datos",
  catalogo: "datos",
  "encargo-opta": "datos",
  "encargo-quiniela": "datos",
  "encargo-rivales": "datos",
  "encargo-wyscout": "datos",
  "encargo-partido": "datos",
  solo: "automatico",
  correos: "automatico",
  aparato: "automatico",
  limites: "plataformas",
  almacen: "plataformas",
  youtube: "plataformas",
  "acceso-plataforma": "acceso",
  textos: "acceso",
  "reabrir-quiniela": "acceso",
  "ideas-x": "acceso",
};
const ANCLA_CORTA: Record<string, string> = { opta: "encargo-opta", quiniela: "encargo-quiniela", rivales: "encargo-rivales", wyscout: "encargo-wyscout", partido: "encargo-partido" };

function leeInicio(): { pestana: PestanaAjustes; ancla: string | null } {
  if (typeof window === "undefined") return { pestana: "resumen", ancla: null };
  const q = new URLSearchParams(window.location.search).get("pestana") ?? "";
  const crudo = decodeURIComponent(window.location.hash.slice(1));
  const h = ANCLA_CORTA[crudo] ?? crudo;
  const deAncla = h ? ANCLA_PESTANA[h] : undefined;
  if (VALIDAS.has(q)) return { pestana: q as PestanaAjustes, ancla: h || null };
  if (LEGADO[q]) return { pestana: LEGADO[q].pestana, ancla: h || LEGADO[q].ancla || null };
  if (deAncla) return { pestana: deAncla, ancla: h };
  return { pestana: "resumen", ancla: null };
}

export default function AjustesPage() {
  /* Sólo el administrador (02/10/2026): usuario y contraseña propios. */
  const { admin: yo, entra, sale } = useAdmin();
  const vuelta = useVuelta();
  const vaAlLaboratorio = vuelta.startsWith("/laboratorio");

  /* Pestañas (25/12/2026): ?pestana= y, si se llega con #ancla, se baja hasta ella. */
  const [inicio] = useState(leeInicio);
  const [pestana, setPestana] = useState<PestanaAjustes>(inicio.pestana);
  const pendiente = useRef<string | null>(inicio.ancla);

  const cambiaPestana = useCallback((p: PestanaAjustes, ancla?: string) => {
    setPestana(p);
    pendiente.current = ancla ?? null;

    const url = new URL(window.location.href);

    if (p === "resumen") url.searchParams.delete("pestana");
    else url.searchParams.set("pestana", p);
    url.hash = ancla ? `#${ancla}` : "";

    window.history.replaceState(null, "", url);

    if (!ancla) window.scrollTo({ top: 0 });
  }, []);

  /* Baja hasta el ancla pedida en cuanto esté pintada (tras entrar o cambiar de pestaña). */
  useEffect(() => {
    if (!yo || !pendiente.current) return;
    const el = document.getElementById(pendiente.current);
    if (!el) return;
    pendiente.current = null;
    requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  });

  const [pidiendo, setPidiendo] = useState<Tarea | null>(null);

  /* El partido del análisis y de su vídeo (12/10/2026): el último jugado o el que se elija. */
  const [jugados, setJugados] = useState<PartidoNuestro[]>([]);
  const [jornadaElegida, setJornadaElegida] = useState<number>(0);

  useEffect(() => {
    let vivo = true;

    cargaCalendario()
      .then((lista) => {
        if (vivo) setJugados(lista.map(comoNuestro).filter((x) => x.jugado).sort((a, b) => b.jornada - a.jornada));
      })
      .catch(() => {});

    return () => {
      vivo = false;
    };
  }, []);

  const [parte, setParte] = useState<ParteJornada[] | null>(null);

  const [estado, setEstado] = useState<Mantenimiento>({});

  const [vigia, setVigia] = useState<Vigia | null>(null);

  const [youtube, setYoutube] = useState<EstadoYoutube | null>(null);

  /* El reloj de la pantalla: se pone al día con cada lectura. Así los «hace
     X min» se mueven sin llamar a Date.now() en el render. */
  const [ahora, setAhora] = useState(0);

  const [testigo, setTestigo] = useState(0);

  /* Lo que esta pantalla ha pedido y todavía no ha visto terminar, para
     avisar con un toast cuando acabe. */
  const esperando = useRef<Partial<Record<Tarea, string>>>({});

  const activo = (["quiniela", "rivales", "wyscout", "partido", "opta", "x", "x-idea"] as Tarea[]).some((tarea) => {
    const suyo = estadoEncargo(tarea, estado[tarea], ahora);

    return suyo === "pedido" || suyo === "en-marcha";
  });

  /* Lee el estado; mientras haya algo en marcha, cada cinco segundos. */
  useEffect(() => {
    let cancelado = false;

    const lee = () =>
      fetch("/api/mantenimiento", { cache: "no-store" })
        .then((r) => r.json() as Promise<{ ok?: boolean; estado?: Mantenimiento; vigia?: Vigia | null; youtube?: EstadoYoutube | null }>)
        .then((datos) => {
          if (cancelado) return;

          /*
          | El reloj se pone al día aunque la lectura falle.
          |
          | Estaba dentro del «si ha ido bien», así que un 503 —la tabla, la
          | red— dejaba `ahora` en cero para siempre: el banner se quedaba en
          | «Mirando si el ordenador del club está escuchando…» girando, los
          | «hace X min» salían vacíos y un encargo cortado no se detectaba
          | nunca, con su botón deshabilitado.
          */
          setAhora(Date.now());

          if (!datos.ok) return;

          const nuevo = datos.estado ?? {};

          setEstado(nuevo);
          setVigia(datos.vigia ?? null);
          setYoutube(datos.youtube ?? null);

          for (const [tarea, pedidoEn] of Object.entries(esperando.current) as [Tarea, string][]) {
            const suyo = nuevo[tarea];

            /* Que la pasada que acaba sea la de ESTE pedido (empezó después),
               no una que ya estaba en marcha cuando se pulsó. */
            if (
              suyo?.hechoEn &&
              Date.parse(suyo.hechoEn) > Date.parse(pedidoEn) &&
              Date.parse(suyo.empezadoEn ?? "") >= Date.parse(pedidoEn)
            ) {
              delete esperando.current[tarea];

              const decir = suyo.ok === false ? toast.warning : toast.success;

              decir(`${NOMBRE[tarea]}: ${suyo.ok === false ? "no ha salido" : "hecho"}`, {
                description: suyo.resultado,
              });
            }
          }
        })
        .catch(() => {
          /* Sin red tampoco se congela el reloj: el aviso del vigía pasa a
             «no da señal» en vez de quedarse en «hace 20 s» (09/10/2026). */
          if (!cancelado) setAhora(Date.now());
        });

    void lee();

    const reloj = setInterval(() => void lee(), activo ? 5_000 : 30_000);

    return () => {
      cancelado = true;

      clearInterval(reloj);
    };
  }, [testigo, activo]);

  /* Las fechas del catálogo (cada minuto sólo donde se enseñan) y el parte de las plataformas, una lectura para todas las pestañas. */
  const fechas = useFechasActualizaciones(yo === true, pestana === "resumen" || pestana === "datos");
  const salud = useSaludPlataformas(yo === true);

  const recarga = useCallback(() => setTestigo((n) => n + 1), []);

  /* `completo` (04/11/2026): Wyscout entero, desde cero; sin él, sólo lo nuevo. */
  const pide = async (tarea: Tarea, plan?: number[], jornada?: number, completo = false) => {
    setPidiendo(tarea);

    /* En la nube (10/11/2026): Opta ya no necesita el ordenador del club; se
       lanza en GitHub y el propio proceso apunta aquí cómo va. */
    if (TAREAS_NUBE.has(tarea)) {
      try {
        const respuesta = await fetch("/api/nube/lanzar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tarea }),
        });
        const datos = (await respuesta.json()) as { success?: boolean; error?: string; estado?: Mantenimiento | null };
        if (!respuesta.ok || !datos.success) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);
        esperando.current[tarea] = datos.estado?.[tarea]?.pedidoEn ?? new Date().toISOString();
        toast.success("Lanzado en la nube", { description: "Lo hace GitHub, sin el ordenador del club: unos minutos." });
        recarga();
      } catch (error) {
        toast.error("No se ha podido lanzar", { description: error instanceof Error ? error.message : "Inténtalo otra vez" });
      } finally {
        setPidiendo(null);
      }
      return;
    }

    try {
      const respuesta = await fetch("/api/mantenimiento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tarea,
          ...(plan?.length ? { plan } : {}),
          ...(tarea === "partido" && jornada ? { jornada } : {}),
          ...(tarea === "wyscout" && completo ? { completo: true } : {}),
        }),
      });

      const datos = (await respuesta.json()) as {
        ok?: boolean;
        error?: string;
        estado?: Mantenimiento;
      };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      esperando.current[tarea] = datos.estado?.[tarea]?.pedidoEn ?? new Date().toISOString();

      toast.success(plan?.length ? "Pedido: sólo lo marcado" : completo ? "Pedido: todo desde cero" : "Pedido", {
        description: vigiaVivo(vigia, Date.now())
          ? "El ordenador del club lo empieza en unos segundos."
          : "El ordenador del club está apagado: lo hará en cuanto se encienda.",
      });

      recarga();
    } catch (error) {
      toast.error("No se ha podido pedir", {
        description: error instanceof Error ? error.message : "Inténtalo otra vez",
      });
    } finally {
      setPidiendo(null);
    }
  };

  /* Pausar, cancelar o reiniciar lo que está en marcha (09/11/2026). */
  const ordena = async (tarea: Tarea, que: OrdenEncargo) => {
    try {
      const respuesta = await fetch("/api/mantenimiento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarea, orden: que }),
      });

      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      toast.success(que === "cancelar" ? "Cancelando" : que === "pausar" ? "Pausando" : "Reiniciando", {
        description: "El ordenador del club lo corta en unos segundos.",
      });

      recarga();
    } catch (error) {
      toast.error("No se ha podido mandar la orden", {
        description: error instanceof Error ? error.message : "Inténtalo otra vez",
      });
    }
  };

  const actualizaQuiniela = async () => {
    setPidiendo("quiniela");
    setParte(null);

    const aviso = toast.loading("Pidiendo los resultados…");

    try {
      const respuesta = await fetch("/api/quiniela/actualizar", { method: "POST" });

      const datos = (await respuesta.json()) as {
        ok?: boolean;
        cambios?: number;
        bloqueado?: boolean;
        encargado?: boolean;
        jornadas?: ParteJornada[];
        error?: string;
      };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      if (datos.encargado) {
        esperando.current.quiniela = new Date().toISOString();

        toast.success("Pedido al ordenador del club", {
          id: aviso,
          description: datos.bloqueado
            ? "BeSoccer no deja mirar desde el servidor y el ordenador del club no contesta: lo hará en cuanto se encienda."
            : "Lo está mirando en BeSoccer; en unos segundos lo verás aquí.",
        });
      } else {
        setParte(datos.jornadas ?? []);

        toast.success(
          (datos.cambios ?? 0) > 0 ? `${datos.cambios} resultado(s) puestos` : "Nada nuevo",
          { id: aviso, description: "El ranking y la parrilla ya lo tienen." },
        );
      }

      recarga();
    } catch (error) {
      toast.error("No se ha podido actualizar", {
        id: aviso,
        description: error instanceof Error ? error.message : "Inténtalo otra vez",
      });
    } finally {
      setPidiendo(null);
    }
  };

  /* Un pedido que el vigía dice tener entre manos ya está en marcha: pasa con
     la jornada de BeSoccer, que se apunta al empezar la tarea programada. */
  const deTarea = (tarea: Tarea): EstadoEncargo => {
    const suyo = estadoEncargo(tarea, estado[tarea], ahora);

    /* Y uno «cortado» por el reloj que el vigía sigue haciendo, también: si
       se soltaba el botón, el segundo pedido lo contestaba la pasada vieja. */
    return (suyo === "pedido" || suyo === "cortado") && vigiaVivo(vigia, ahora) && vigia?.ocupado?.includes(tarea)
      ? "en-marcha"
      : suyo;
  };

  const estados = {
    quiniela: deTarea("quiniela"),
    rivales: deTarea("rivales"),
    wyscout: deTarea("wyscout"),
    carpeta: deTarea("carpeta"),
    partido: deTarea("partido"),
    entreno: deTarea("entreno"),
    opta: deTarea("opta"),
    x: deTarea("x"),
    "x-idea": deTarea("x-idea"),
    "hudl-clips": deTarea("hudl-clips"),
    "clips-video": deTarea("clips-video"),
  } satisfies Record<Tarea, EstadoEncargo>;

  const ocupada = (tarea: Tarea) =>
    estados[tarea] === "pedido" || estados[tarea] === "en-marcha";

  const vivo = vigiaVivo(vigia, ahora);

  const rotulo = (tarea: Tarea, libre: string) =>
    pidiendo === tarea
      ? "Pidiendo…"
      : estados[tarea] === "en-marcha"
        ? "En marcha…"
        : estados[tarea] === "pedido"
          ? "Pedido"
          : libre;

  /* Plegado (15/11/2026): el color y la línea de cada proceso. */
  const tonoDe = (tarea: Tarea): Tono => {
    const suyo = estados[tarea];
    if (suyo === "pedido" || suyo === "en-marcha") return "marcha";
    const e = estado[tarea];
    if (suyo === "cortado" || e?.pausado) return "aviso";
    if (!e?.hechoEn) return "neutro";
    return e.ok === false ? "aviso" : "ok";
  };

  const resumenDe = (tarea: Tarea) => {
    const suyo = estados[tarea];
    const e = estado[tarea];
    if (suyo === "pedido") return vivo ? "Pedido: empieza en unos segundos" : "Pedido: se hará cuando el ordenador del club se encienda";
    if (suyo === "en-marcha") return e?.paso ? `En marcha · ${e.paso}` : `En marcha · ${TARDA[tarea]}`;
    if (e?.pausado) return "En pausa: pulsa «Reanudar» para seguir";
    if (suyo === "cortado") return "Se cortó sin terminar: vuelve a pedirlo";
    if (!e?.hechoEn) return "Todavía no se ha hecho desde aquí";
    const cuando = hace(e.hechoEn, ahora);
    /* 25/12/2026 (repaso de los expertos): el resultado en lenguaje llano y
       entero, sin rutas ni texto cortado; el crudo va en avisoDe → detalle. */
    const { frase } = resultadoLlano(e.resultado ?? "", cuando);
    return `${e.ok === false ? "Falló" : "Hecho"} ${cuando}${frase ? ` · ${frase}` : ""}`;
  };

  /* La fila del Resumen de un proceso con aviso: «qué pasa · qué hacer» y el texto crudo aparte. */
  /* 27/12/2026 (marketing y fútbol): además, el titular con verbo para «Cómo va todo» («la jornada de BeSoccer falló hace 12 días»). */
  const avisoDe = (tarea: Tarea): { texto: string; detalle?: string; titular: string } => {
    const suyo = estados[tarea];
    const e = estado[tarea];
    const { t: quien, plural } = NOMBRE_EN_FRASE[tarea];
    if (e?.pausado) return { texto: `${NOMBRE[tarea]} está en pausa · pulsar «Reanudar» para seguir`, titular: `${quien} ${plural ? "están" : "está"} en pausa` };
    if (suyo === "cortado") return { texto: `${NOMBRE[tarea]} se cortó sin terminar · volver a pedirlo`, titular: `${quien} se ${plural ? "cortaron" : "cortó"} sin terminar` };
    const cuando = e?.hechoEn ? hace(e.hechoEn, ahora) : "";
    const { frase, crudo } = resultadoLlano(e?.resultado ?? "", cuando);
    const titular = `${quien} ${plural ? "fallaron" : "falló"}${cuando ? ` ${cuando}` : ""}`;
    if (frase.includes(" · ")) return { texto: frase, detalle: crudo, titular };
    return {
      texto: `${NOMBRE[tarea]} falló ${cuando}${frase ? `: ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : ""} · volver a pedirlo`,
      detalle: crudo,
      titular,
    };
  };

  const pideDesdeLista = (tarea: Tarea) => void (tarea === "quiniela" ? actualizaQuiniela() : pide(tarea));

  const mandos: MandosEncargos = {
    yo: yo === true,
    estado,
    estados,
    vigia,
    ahora,
    pidiendo,
    ocupada,
    rotulo,
    tonoDe,
    resumenDe,
    pide,
    ordena,
    actualizaQuiniela,
    parte,
    jugados,
    jornadaElegida,
    setJornadaElegida,
  };

  const datosResumen: DatosResumen = { ahora, vigia, tonoDe, resumenDe, avisoDe, f: fechas, salud, youtube };
  const atencion = puntosDeAtencion(datosResumen).length;
  const actual = PESTANAS.find((p) => p.k === pestana) ?? PESTANAS[0];

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              /* Quien llega desde el laboratorio sin sesión ve dónde va a entrar (07/11/2026). */
              area={vaAlLaboratorio && !yo ? "RMCF Castilla · Balón parado" : "RMCF Castilla · Ajustes"}
              title={vaAlLaboratorio && !yo ? "Laboratorio de ABP" : yo ? actual.titulo : "Ajustes"}
              lead={vaAlLaboratorio && !yo ? undefined : yo ? actual.lead : "Lo que normalmente se actualiza solo, pedido a mano, y los ajustes de la plataforma."}
              aside={
                yo ? (
                  <Button icon={LogOut} onClick={() => void sale()} title="Cerrar la sesión de administrador">
                    Salir
                  </Button>
                ) : undefined
              }
            />

            {yo === null && (
              <p className="mt-10 flex items-center gap-2 text-sm text-white/55">
                <Loader2 size={14} className="animate-spin" /> Comprobando el acceso…
              </p>
            )}

            {yo === false && <PuertaAjustes vuelta={vuelta} onEntra={entra} />}

            {yo && (
              <>
                {/* 27/12/2026 (análisis: «a 390 px "Automático y correos" sale cortada y no se ve que hay más»): en el móvil, las pestañas en dos filas. */}
                <nav className="mt-6 min-w-0 max-sm:[&>[role=radiogroup]]:flex-wrap" aria-label="Secciones de Ajustes">
                  <Segmentos
                    etiqueta="Secciones de Ajustes"
                    valor={pestana}
                    onCambia={(p) => cambiaPestana(p)}
                    opciones={PESTANAS.map((p) => ({ k: p.k, t: p.t, n: p.k === "resumen" && atencion > 0 ? atencion : undefined }))}
                  />
                </nav>

                <div className="mt-5 flex min-w-0 flex-col gap-4">
                  {pestana === "resumen" && <Resumen d={datosResumen} ir={cambiaPestana} pide={pideDesdeLista} ocupada={ocupada} />}

                  {pestana === "datos" && (
                    <>
                      <PanelEncargos m={mandos} />
                      <Actualizaciones estado={estado} ahora={ahora} pide={pideDesdeLista} f={fechas} />
                    </>
                  )}

                  {pestana === "automatico" && (
                    <>
                      <LoQueVaSolo vigia={vigia} ahora={ahora} />
                      {/* 25/12/2026: qué correos salen solos; por defecto, ninguno. */}
                      <CorreosAutomaticos deshabilitado={!yo} />
                      <Bloque
                        id="aparato"
                        titulo="Este aparato"
                        frase="Lo que se recuerda sólo en este navegador"
                        info="Se marca en el ordenador del club, donde corre el vigía y están las grabaciones tácticas. En los demás aparatos sigue apagado."
                      >
                        <InterruptorOrdenadorPrincipal />
                      </Bloque>
                    </>
                  )}

                  {pestana === "plataformas" && (
                    <>
                      {/* Límites gratis de hoy (18/11/2026): Render, la base y Backblaze, a la vista sin esperar al aviso del día. */}
                      <PanelPlataformas estado={salud} />
                      <OcupacionAlmacen />
                      <SesionYoutube sesion={youtube} />
                    </>
                  )}

                  {pestana === "acceso" && (
                    <>
                      <AccesoPlataforma />
                      <TextosAnalisis />
                      <ReabrirQuiniela />
                      {/* Las ideas para la app sacadas de X (12/11/2026): lo único de Ajustes que pide decidir algo. */}
                      <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
                        <IdeasDeX estado={estado} vigia={vigia} ahora={ahora} pide={pideDesdeLista} />
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/*  LA PUERTA                                                          */
/* ------------------------------------------------------------------ */

/*
| DE DÓNDE VENÍA (30/10/2026). Un enlace viejo puede traer ?vuelta=/laboratorio/abp
| (desde el 07/11 el laboratorio pinta su propia puerta): se dice y, al entrar,
| se vuelve allí. Sólo direcciones de la casa: empieza por «/» y no por «//» ni
| «/\», que el navegador lee como otra web. useSyncExternalStore: el servidor
| pinta «» y el navegador lee la dirección sin descuadre de hidratación.
*/
const leeVuelta = () => {
  const pedida = new URLSearchParams(window.location.search).get("vuelta") ?? "";

  return /^\/(?![/\\])/.test(pedida) ? pedida : "";
};

const sinSuscripcion = () => () => {};

function useVuelta() {
  return useSyncExternalStore(sinSuscripcion, leeVuelta, () => "");
}

/** Usuario y contraseña del administrador: sin ellos no se ve nada de Ajustes. */
function PuertaAjustes({ vuelta, onEntra }: { vuelta: string; onEntra: (email: string, contrasena: string) => Promise<void> }) {
  const deLaboratorio = vuelta.startsWith("/laboratorio");

  return (
    <div className="mt-10">
      <PuertaAdmin
        titulo={deLaboratorio ? "Entrar en el laboratorio" : "Acceso de administrador"}
        texto={
          deLaboratorio
            ? "Sólo entra el administrador. Al entrar vuelves al laboratorio."
            : "Ajustes lanza trabajos en el ordenador del club que escriben en las hojas y publican la plataforma. Sólo entra el administrador."
        }
        onEntra={onEntra}
        /* Navegación entera, para que el candado del servidor vea la sesión. */
        onDentro={vuelta ? () => window.location.replace(vuelta) : undefined}
      />
    </div>
  );
}
