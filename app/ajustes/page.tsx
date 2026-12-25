"use client";

/**
 * AJUSTES: LO QUE SE PUEDE PONER AL DÍA A MANO.
 *
 * Casi todo en esta plataforma se actualiza solo —la tarea nocturna del
 * ordenador del club baja lo de BeSoccer cada noche y Wyscout se baja una vez
 * por semana— pero a veces no se quiere esperar: se acaba un partido un
 * sábado por la tarde y se quiere ver ya.
 *
 * Los tres botones hacen su trabajo **en el ordenador del club**, porque es el
 * único sitio desde donde se puede: BeSoccer contesta con páginas vacías a los
 * servidores y Wyscout sólo se baja manejando un Chrome con la sesión puesta.
 * El botón deja un encargo, el vigía de ese ordenador (`scripts/vigia.cjs`) lo
 * recoge en segundos y la pantalla va contando: pedido, en marcha, hecho y
 * cómo fue. Si el ordenador está apagado se dice, y el encargo espera a que se
 * encienda.
 *
 * La quiniela tiene un atajo: si el vigía no contesta, el servidor lo intenta
 * él mismo por si BeSoccer le deja algún día.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpenText,
  Check,
  Clapperboard,
  Download,
  Loader2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Square,
  LogOut,
  Monitor,
  RefreshCw,
  Trophy,
  Unlock,
  UploadCloud,
} from "lucide-react";
import { Actualizaciones } from "@/components/ajustes/Actualizaciones";
import { toast } from "sonner";
import { confirmar } from "@/lib/avisos";

import { AbpHeader, Button, Notice, Panel } from "@/components/abp/ui";
import { ProgresoEncargo, RecorridoEncargo, RepetirEncargo } from "@/components/ajustes/ProgresoEncargo";
import { DatosWyscout } from "@/components/ajustes/DatosWyscout";
import { SesionYoutube } from "@/components/ajustes/SesionYoutube";
import { planRecomendado, progresoDePaso } from "@/lib/progreso";
import { cargaCalendario } from "@/hooks/useCalendario";
import { comoNuestro, type PartidoNuestro } from "@/lib/castilla/calendario";
import { PanelPlataformas } from "@/components/ui/AvisoBaseDatos";
import { AccesoPlataforma } from "@/components/ajustes/AccesoPlataforma";
import { CorreosAutomaticos } from "@/components/ajustes/CorreosAutomaticos";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useAdmin } from "@/hooks/useAdmin";
import { PuertaAdmin } from "@/components/admin/PuertaAdmin";
import { avisaCambioTextos, useTextosEntrenar, useTextosExplicativos } from "@/components/ui/textos-analisis";
import { InterruptorOrdenadorPrincipal } from "@/components/video-partido/InterruptorOrdenadorPrincipal";
import { OcupacionAlmacen } from "@/components/ajustes/OcupacionAlmacen";
import { OptaDirecto } from "@/components/ajustes/OptaDirecto";
import { Plegable, PUNTO, type Tono } from "@/components/ajustes/Plegable";
import {
  LIMITE_MIN,
  estadoEncargo,
  vigiaVivo,
  type EstadoEncargo,
  type Mantenimiento,
  type OrdenEncargo,
  type SesionYoutube as EstadoYoutube,
  type Tarea,
  type Vigia,
} from "@/lib/mantenimiento";

type ParteJornada = {
  jornada: number;
  escritos: number;
  detalle: string[];
  saltada?: string;
};

/**
 * 01/12/2026 (móvil): un fallo que trae una página de error en HTML
 * («504 <html><head><title>504 Gateway Time-out…») se dice en una frase;
 * el texto crudo queda tras «Ver detalle».
 */
const FRASE_HTTP: Record<string, string> = {
  "500": "El servidor falló",
  "502": "El servidor no respondió bien",
  "503": "El servidor no estaba disponible",
  "504": "El servidor tardó demasiado",
  "429": "Demasiadas peticiones seguidas",
  "404": "No se encontró lo que se pedía",
  "403": "El servidor no dio permiso",
  "401": "Hacía falta volver a entrar",
};

function textoLegible(texto: string): { frase: string; detalle?: string } {
  if (!/<\s*(html|head|body|title|!doctype)/i.test(texto)) return { frase: texto };
  const codigo = texto.match(/(4\d\d|5\d\d)/)?.[1];
  const titulo = texto.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim();
  const antes = texto.split(/<\s*(html|!doctype)/i)[0].replace(/(4\d\d|5\d\d)\s*$/, "").trim().replace(/[·:\-\s]+$/, "");
  const base = codigo ? `${FRASE_HTTP[codigo] ?? "El servidor devolvió un error"} (${codigo})` : titulo || "El servidor devolvió una página de error";
  return { frase: antes ? `${antes} · ${base}` : base, detalle: texto };
}

function TextoLegible({ texto }: { texto: string }) {
  const { frase, detalle } = textoLegible(texto);
  if (!detalle) return <>{texto}</>;
  return (
    <>
      {frase}{" "}
      <details className="inline">
        <summary className="inline-flex min-h-8 items-center cursor-pointer text-white/55 underline decoration-white/25 underline-offset-2 hover:text-white">Ver detalle</summary>
        <span className="mt-1 block max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-black/20 p-2 font-mono text-[11px] text-white/55 [overflow-wrap:anywhere]">
          {detalle}
        </span>
      </details>
    </>
  );
}

/** "hace 12 min", "hace 3 h", "ayer". */
function hace(iso: string | undefined, ahora: number) {
  if (!iso || !ahora) return "";

  const segundos = Math.round((ahora - new Date(iso).getTime()) / 1000);

  if (!Number.isFinite(segundos) || segundos < 0) return "ahora mismo";

  if (segundos < 60) return segundos < 10 ? "ahora mismo" : `hace ${segundos} s`;

  const minutos = Math.round(segundos / 60);

  if (minutos < 60) return `hace ${minutos} min`;

  const horas = Math.round(minutos / 60);

  if (horas < 24) return `hace ${horas} h`;

  const dias = Math.round(horas / 24);

  return dias === 1 ? "ayer" : `hace ${dias} días`;
}

/** Las tareas que se lanzan en GitHub y no en el ordenador del club (POST /api/nube/lanzar). */
const TAREAS_NUBE = new Set<Tarea>(["opta"]);

const NOMBRE: Record<Tarea, string> = {
  quiniela: "Resultados de la quiniela",
  rivales: "Jornada de BeSoccer",
  wyscout: "Datos de Wyscout",
  carpeta: "Carpeta de análisis del rival",
  partido: "Análisis del partido",
  entreno: "Análisis de entrenamiento",
  opta: "Datos de Opta",
  x: "Ideas desde X",
  "x-idea": "Idea de X en la app",
  "hudl-clips": "Clips de Hudl de los rivales",
  "clips-video": "Vídeos editados del Laboratorio",
};

const TARDA: Record<Tarea, string> = {
  quiniela: "suele tardar menos de un minuto",
  rivales: "suele tardar unos cuarenta minutos",
  wyscout: "sólo lo nuevo son unos minutos; desde cero, unos veinte",
  carpeta: "unos cuatro segundos por vídeo",
  partido: "unas horas: mira en vídeo cada jugada a balón parado",
  entreno: "entre veinte minutos y una hora",
  opta: "unos cinco minutos",
  x: "unos minutos",
  "x-idea": "entre diez minutos y una hora: programar, comprobar y publicar",
  "hudl-clips": "unos diez segundos por clip nuevo",
  "clips-video": "unos minutos por vídeo",
};

/** Lo que dice el pie de cada panel. */
/**
 * Pausar, cancelar o reiniciar (09/11/2026). Lo pidió el analista para no
 * tener que ir al ordenador del club cuando un proceso largo se tuerce. Sólo
 * deja la orden: el vigía la ve en ~10 s, corta y apunta cómo quedó.
 */
function MandosEncargo({
  estado,
  encargo,
  ocupado,
  onOrden,
}: {
  estado: EstadoEncargo;
  encargo: Mantenimiento[Tarea];
  ocupado: boolean;
  onOrden: (que: OrdenEncargo) => void;
}) {
  /* Una orden posterior al arranque (o al pedido) que el vigía aún no ha atendido. */
  const desde = Date.parse((estado === "en-marcha" ? encargo?.empezadoEn : encargo?.pedidoEn) ?? "") || 0;
  const pendiente = encargo?.orden && Date.parse(encargo.orden.en) > desde ? encargo.orden.que : null;

  if (pendiente) {
    return (
      <p className="flex items-center gap-1.5 text-amber-300">
        <Loader2 size={12} className="shrink-0 animate-spin" aria-hidden />
        {pendiente === "cancelar" ? "Cancelando" : pendiente === "pausar" ? "Pausando" : "Reiniciando"}: el ordenador del club lo corta en unos segundos…
      </p>
    );
  }

  const boton =
    "inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-white/70 transition hover:border-white/30 hover:text-white disabled:opacity-40";

  const pregunta = async (que: OrdenEncargo) => {
    const textos: Record<OrdenEncargo, { titulo: string; texto: string; aceptar: string }> = {
      pausar: {
        titulo: "¿Pausar el proceso?",
        texto: "Se para ahora. Con «Reanudar» sigue desde la etapa en que iba, sin repetir lo ya hecho cuando se pueda.",
        aceptar: "Pausar",
      },
      cancelar: {
        titulo: "¿Cancelar el proceso?",
        texto: "Se corta ahora y no sigue. Lo ya publicado se queda como está; para hacerlo otra vez, vuelve a pedirlo.",
        aceptar: "Cancelar el proceso",
      },
      reiniciar: {
        titulo: "¿Reiniciar el proceso?",
        texto: "Se corta ahora y vuelve a empezar desde el principio, igual que se pidió.",
        aceptar: "Reiniciar",
      },
    };

    const t = textos[que];

    if (await confirmar({ titulo: t.titulo, texto: t.texto, aceptar: t.aceptar, cancelar: "Seguir como está", peligro: que === "cancelar" })) onOrden(que);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {estado === "en-marcha" && (
        <button type="button" disabled={ocupado} onClick={() => void pregunta("pausar")} className={boton}>
          <Pause size={12} aria-hidden /> Pausar
        </button>
      )}
      <button type="button" disabled={ocupado} onClick={() => void pregunta("cancelar")} className={boton}>
        <Square size={11} aria-hidden /> Cancelar
      </button>
      {estado === "en-marcha" && (
        <button type="button" disabled={ocupado} onClick={() => void pregunta("reiniciar")} className={boton}>
          <RotateCcw size={12} aria-hidden /> Reiniciar
        </button>
      )}
    </div>
  );
}

function EstadoLinea({
  tarea,
  estado,
  vigia,
  ahora,
  encargo,
  onPide,
  onOrden,
  ocupado = false,
}: {
  tarea: Tarea;
  estado: EstadoEncargo;
  vigia: Vigia | null;
  ahora: number;
  encargo: Mantenimiento[Tarea];
  /** Pedirlo otra vez: con plan, sólo esas etapas; sin él, entero. */
  onPide?: (plan?: number[]) => void;
  /** Pausar, cancelar o reiniciar la pasada en marcha o en cola (09/11/2026). */
  onOrden?: (que: OrdenEncargo) => void;
  ocupado?: boolean;
}) {
  const vivo = vigiaVivo(vigia, ahora);

  /* Wyscout y el análisis del partido comparten el Chrome: el pedido de uno
     espera, sin decir nada, a que acabe el otro (puede ser horas). */
  const esperaA =
    tarea === "wyscout" && vigia?.ocupado?.includes("partido")
      ? "el análisis del partido"
      : tarea === "partido" && vigia?.ocupado?.includes("wyscout")
        ? "la descarga de Wyscout"
        : null;

  /* Si la última pasada no acabó bien, lo que se puede aprovechar de ella. */
  const recomendado = onPide && estado !== "en-marcha" && estado !== "pedido" ? planRecomendado(tarea, encargo) : null;

  return (
    <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed">
      {estado === "pedido" && (
        <>
          <p className="flex items-start gap-1.5 text-amber-300">
            <Loader2 size={12} className="mt-0.5 shrink-0 animate-spin" aria-hidden />
            <span>
              Pedido {hace(encargo?.pedidoEn, ahora)}.{" "}
              {!vivo
                ? "El ordenador del club está apagado: lo hará en cuanto se encienda."
                : esperaA
                  ? `Espera a que acabe ${esperaA} (comparten el Chrome de Wyscout); luego empieza solo.`
                  : "El ordenador del club lo coge en unos segundos…"}
            </span>
          </p>
          <ProgresoEncargo tarea={tarea} vivo={null} enCola />
        </>
      )}

      {estado === "en-marcha" && (
        <>
          {vivo ? (
            <p className="text-white/45">
              En marcha{encargo?.empezadoEn ? ` desde ${hace(encargo.empezadoEn, ahora)}` : ""} · {TARDA[tarea]}. Puedes cerrar esta
              página: sigue igual.
            </p>
          ) : (
            /* Sin latido, la barra de abajo es una estimación por el reloj y
               no avanza de verdad: se dice (09/10/2026). */
            <p className="flex items-start gap-1.5 text-amber-300">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                En marcha{encargo?.empezadoEn ? ` desde ${hace(encargo.empezadoEn, ahora)}` : ""}, pero el ordenador del club no da
                señal {vigia?.vistoEn ? hace(vigia.vistoEn, ahora) : "desde hace rato"}: sin red o apagado. Lo de abajo es una estimación;
                al volver, sigue o apunta dónde se cortó.
              </span>
            </p>
          )}
          {/* Lo que cuenta el vigía; uno anterior a esto sólo da el paso del
              partido, y si no hay nada se estima con el reloj. */}
          <ProgresoEncargo
            tarea={tarea}
            vivo={vigia?.progreso?.[tarea] ?? (tarea === "partido" ? progresoDePaso("partido", vigia?.paso || encargo?.paso, encargo?.empezadoEn) : null)}
            empezadoEn={encargo?.empezadoEn}
          />
        </>
      )}

      {onOrden && (estado === "en-marcha" || estado === "pedido") && (
        /* NO con `ocupado`: ese viene de `ocupada(tarea)`, que es justo
           «pedido o en marcha», y dejaba los tres botones siempre apagados. */
        <MandosEncargo estado={estado} encargo={encargo} ocupado={false} onOrden={onOrden} />
      )}

      {/* En pausa: se reanuda desde la etapa en que iba (o entero, si no se puede a trozos). */}
      {encargo?.pausado && estado !== "en-marcha" && estado !== "pedido" && onPide && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-3 py-2">
          <Pause size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
          <span className="text-[#C8A96B]">En pausa {hace(encargo.hechoEn, ahora)}.</span>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onPide(recomendado ?? undefined)}
            className="ml-auto inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/50 px-3 font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/20 disabled:opacity-40"
          >
            <Play size={12} aria-hidden /> {recomendado ? "Reanudar desde donde iba" : "Reanudar"}
          </button>
        </div>
      )}

      {estado === "cortado" && (
        <p className="flex items-start gap-1.5 text-amber-300">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            Empezó {hace(encargo?.empezadoEn, ahora)} y no terminó (más de{" "}
            {LIMITE_MIN[tarea]} min): se cortó. Se puede volver a pedir.
          </span>
        </p>
      )}

      {encargo?.hechoEn && (
        /* div y no p: el «Ver detalle» de un fallo es un <details>, que no puede ir dentro de un <p>. */
        <div className="flex items-start gap-1.5 text-white/45">
          {encargo.ok === false ? (
            <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
          ) : (
            <Check size={12} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
          )}
          <span className="min-w-0">
            Última vez: <span className="text-white/65">{hace(encargo.hechoEn, ahora)}</span>
            {encargo.resultado ? (
              <>
                {" · "}
                <TextoLegible texto={encargo.resultado} />
              </>
            ) : null}
            {/* Tras un fallo, de cuándo es lo que hay publicado. */}
            {encargo.ok === false && encargo.bienEn ? (
              <span className="text-white/65"> · Última que salió bien: {hace(encargo.bienEn, ahora)}</span>
            ) : null}
          </span>
        </div>
      )}

      {encargo?.hechoEn && estado !== "en-marcha" && encargo.recorrido && encargo.recorrido.length > 0 && <RecorridoEncargo recorrido={encargo.recorrido} />}

      {recomendado && encargo?.recorrido && onPide && (
        <RepetirEncargo
          key={encargo.hechoEn}
          tarea={tarea}
          recorrido={encargo.recorrido}
          recomendado={recomendado}
          ocupado={ocupado}
          onRepetir={(plan) => onPide(plan)}
          onTodo={() => onPide()}
        />
      )}

      {encargo?.hechoEn && estado !== "en-marcha" && encargo.secciones && encargo.secciones.length > 0 && (
        <ul className="grid gap-x-4 gap-y-1 pl-[18px] sm:grid-cols-2">
          {encargo.secciones.map((seccion) => (
            <li key={seccion.nombre} className="flex items-start gap-1.5">
              {seccion.ok ? (
                <Check size={11} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
              ) : (
                <AlertTriangle size={11} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
              )}
              <span className="text-white/45">
                <span className={seccion.ok ? "text-white/65" : "text-amber-200"}>{seccion.nombre}</span>
                {seccion.detalle ? (
                  <>
                    {" · "}
                    <TextoLegible texto={seccion.detalle} />
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}

      {!encargo?.hechoEn && estado === "libre" && (
        <p className="text-white/35">Todavía no se ha pedido desde aquí.</p>
      )}
    </div>
  );
}

export default function AjustesPage() {
  /* Sólo el administrador (02/10/2026): usuario y contraseña propios. */
  const { admin: yo, entra, sale } = useAdmin();
  const vuelta = useVuelta();
  const vaAlLaboratorio = vuelta.startsWith("/laboratorio");

  /* Pestañas (09/11/2026): los encargos de siempre y «Actualizaciones», la lista de lo que se pone al día solo. */
  const [pestana, setPestana] = useState<"encargos" | "actualizaciones" | "acceso">(() => {
    const p = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("pestana") : null;
    return p === "actualizaciones" || p === "acceso" ? p : "encargos";
  },
  );
  const cambiaPestana = (p: "encargos" | "actualizaciones" | "acceso") => {
    setPestana(p);

    const url = new URL(window.location.href);

    if (p === "actualizaciones" || p === "acceso") url.searchParams.set("pestana", p);
    else url.searchParams.delete("pestana");

    window.history.replaceState({}, "", url);
  };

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
    const que = (e.resultado ?? "").replace(/\s+/g, " ").trim();
    const corto = que.length > 110 ? `${que.slice(0, 107)}…` : que;
    return `${e.ok === false ? "Falló" : "Hecho"} ${cuando}${corto ? ` · ${corto}` : ""}`;
  };

  /* Lo que pide atención, arriba: con aviso y en marcha antes que lo hecho. */
  const PESO: Record<Tono, number> = { aviso: 0, marcha: 1, neutro: 2, ok: 3 };
  const orden = (tarea: Tarea) => ({ order: PESO[tonoDe(tarea)] });

  const TAREAS_PANEL: Tarea[] = ["opta", "quiniela", "rivales", "wyscout", "partido"];
  const cuentaTonos = TAREAS_PANEL.reduce(
    (c, t) => {
      c[tonoDe(t)] += 1;
      return c;
    },
    { ok: 0, marcha: 0, aviso: 0, neutro: 0 } as Record<Tono, number>,
  );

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
              title={vaAlLaboratorio && !yo ? "Laboratorio de ABP" : yo && pestana === "actualizaciones" ? "Actualizaciones" : yo && pestana === "acceso" ? "Acceso" : "Poner al día"}
              lead={
                vaAlLaboratorio && !yo
                  ? undefined
                  : yo && pestana === "actualizaciones"
                    ? "Todo lo que se pone al día solo: cuándo se hace y de cuándo es el último dato."
                    : yo && pestana === "acceso"
                    ? "Los códigos para entrar en la plataforma: el de los jugadores y el que pide darse de alta al cuerpo técnico."
                    : "Lo que normalmente se actualiza solo, pedido a mano cuando no se quiere esperar."
              }
              aside={
                yo ? (
                  <Button icon={LogOut} onClick={() => void sale()} title="Cerrar la sesión de administrador">
                    Salir
                  </Button>
                ) : undefined
              }
            />

            {yo === null && (
              <p className="mt-10 flex items-center gap-2 text-sm text-white/40">
                <Loader2 size={14} className="animate-spin" /> Comprobando el acceso…
              </p>
            )}

            {yo === false && <PuertaAjustes vuelta={vuelta} onEntra={entra} />}

            {yo && (
              <div role="tablist" aria-label="Ajustes" className="mt-6 flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03] p-1 [scrollbar-width:none] sm:inline-flex">
                {(
                  [
                    ["encargos", "Poner al día"],
                    ["actualizaciones", "Actualizaciones"],
                    ["acceso", "Acceso"],
                  ] as const
                ).map(([clave, rotulo]) => (
                  <button
                    key={clave}
                    type="button"
                    role="tab"
                    aria-selected={pestana === clave}
                    onClick={() => cambiaPestana(clave)}
                    className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition sm:px-4 ${
                      pestana === clave ? "bg-[#C8A96B] text-black" : "text-white/65 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            )}

            {yo && pestana === "acceso" && <AccesoPlataforma />}

            {yo && pestana === "actualizaciones" && (
              <Actualizaciones
                estado={estado}
                vigia={vigia}
                ahora={ahora}
                pide={(tarea) => void (tarea === "quiniela" ? actualizaQuiniela() : pide(tarea))}
              />
            )}

            {yo && pestana === "encargos" && (
            <>

            {/* ---------------- EL ORDENADOR DEL CLUB ---------------- */}

            <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-white/[0.07] px-4 py-3 text-[12px] leading-relaxed">
              <Monitor
                size={15}
                className={`mt-0.5 shrink-0 ${vivo ? "text-emerald-300" : "text-amber-300"}`}
                aria-hidden
              />

              {!ahora ? (
                <p className="text-white/40">Mirando si el ordenador del club está escuchando…</p>
              ) : vivo ? (
                <p className="text-white/55">
                  <strong className="text-white/80">El ordenador del club está escuchando</strong>{" "}
                  (último aviso {hace(vigia?.vistoEn, ahora)}
                  {vigia?.equipo ? `, ${vigia.equipo}` : ""}). Lo que pidas aquí empieza en
                  unos segundos.
                </p>
              ) : (
                <p className="text-white/55">
                  <strong className="text-amber-300">El ordenador del club no contesta</strong>
                  {vigia?.vistoEn ? ` desde ${hace(vigia.vistoEn, ahora)}` : ""}.
                  Estará apagado o sin red: lo que pidas queda apuntado y se hace en
                  cuanto se encienda.
                </p>
              )}
            </div>

            {/* Resumen de un vistazo (15/11/2026). */}
            {ahora > 0 && (
              <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/65" aria-live="polite">
                {(["ok", "marcha", "aviso"] as Tono[]).map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${PUNTO[t].clase}`} aria-hidden />
                    {cuentaTonos[t]} {t === "ok" ? "al día" : t === "marcha" ? "en marcha" : "con aviso"}
                  </span>
                ))}
                <span className="text-white/45">· Lo que está al día va plegado: púlsalo para verlo entero.</span>
              </p>
            )}

            <div className="mt-3 flex min-w-0 flex-col gap-3">
              {/* ------------------- OPTA (09/11/2026) ------------------- */}

              <div style={orden("opta")} className="min-w-0">
              <Plegable
                id="opta"
                titulo="Datos de Opta"
                subtitulo="Primera RFEF entera, de Opta ProVision · cada lunes"
                icono={BarChart3}
                tono={tonoDe("opta")}
                resumen={resumenDe("opta")}
                accion={
                  <Button
                    tone="primary"
                    icon={RefreshCw}
                    disabled={!yo || pidiendo !== null || ocupada("opta")}
                    onClick={() => void pide("opta")}
                  >
                    {rotulo("opta", "Traer y publicar")}
                  </Button>
                }
              >
                <p className="text-[12px] leading-relaxed text-white/45">
                  Los 40 equipos con todas sus métricas, cada partido, los jugadores de la categoría y los
                  nuestros con todo. Alimenta el área Opta, el Laboratorio de ABP y la ficha individual. Corre
                  en la nube (GitHub), sin el ordenador del club: cada lunes a primera hora y al pulsar.
                </p>

                <EstadoLinea
                  tarea="opta"
                  estado={estados.opta}
                  encargo={estado.opta}
                  vigia={vigia}
                  ahora={ahora}
                  ocupado={!yo || pidiendo !== null || ocupada("opta")}
                  /* Sin esto, tras «Pausar» no salía el botón «Reanudar». */
                  onPide={() => void pide("opta")}
                  /* En la nube no hay vigía que corte: sin pausar ni cancelar. */
                  onOrden={estado.opta?.pedidoPor === "nube" || estado.opta?.enLaNube ? undefined : (que) => void ordena("opta", que)}
                />

                <OptaDirecto deshabilitado={!yo} />
              </Plegable>
              </div>

              {/* ------------------- LA QUINIELA ------------------- */}

              <div style={orden("quiniela")} className="min-w-0">
              <Plegable
                id="quiniela"
                titulo="Resultados de la quiniela"
                subtitulo="El 1-X-2 de la jornada, de Opta"
                icono={Trophy}
                tono={tonoDe("quiniela")}
                resumen={resumenDe("quiniela")}
                accion={
                  <Button
                    tone="primary"
                    icon={RefreshCw}
                    disabled={!yo || pidiendo !== null || ocupada("quiniela")}
                    onClick={() => void actualizaQuiniela()}
                  >
                    {rotulo("quiniela", "Actualizar ahora")}
                  </Button>
                }
              >
                <p className="text-[12px] leading-relaxed text-white/45">
                  Mira la jornada en curso y la anterior, y pone el 1-X-2 de los
                  partidos que ya se hayan jugado: de Opta (los que el directo o
                  el repaso de la mañana ya guardaron) y, si falta alguno, de
                  BeSoccer. Con Opta se pone solo, a la vez que el directo, sin pulsar. No toca una jornada que no
                  apostó nadie: sin apuestas, poner resultados sólo repartiría
                  fallos.
                </p>

                <EstadoLinea
                  tarea="quiniela"
                  estado={estados.quiniela}
                  encargo={estado.quiniela}
                  vigia={vigia}
                  ahora={ahora}
                  ocupado={!yo || pidiendo !== null || ocupada("quiniela")}
                  onPide={() => void actualizaQuiniela()}
                  onOrden={(que) => void ordena("quiniela", que)}
                />

                {parte && parte.length > 0 && (
                  <ul className="mt-3 space-y-2 text-[11px] leading-relaxed">
                    {parte.map((jornada) => (
                      <li key={jornada.jornada} className="rounded-xl border border-white/[0.07] px-3 py-2">
                        <p className="flex items-center gap-1.5 text-white/70">
                          {jornada.escritos > 0 ? (
                            <Check size={12} className="text-emerald-300" aria-hidden />
                          ) : (
                            <AlertTriangle size={12} className="text-white/25" aria-hidden />
                          )}
                          Jornada {jornada.jornada}:{" "}
                          {jornada.saltada
                            ? jornada.saltada
                            : jornada.escritos > 0
                              ? `${jornada.escritos} resultado(s) puestos`
                              : "sin novedades"}
                        </p>

                        {jornada.detalle.length > 0 && (
                          <ul className="mt-1 space-y-0.5 pl-5 text-white/35">
                            {jornada.detalle.map((linea) => (
                              <li key={linea}>{linea}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Plegable>
              </div>

              {/* -------------------- BESOCCER ------------------- */}

              <div style={orden("rivales")} className="min-w-0">
              <Plegable
                id="rivales"
                titulo="Jornada de BeSoccer"
                subtitulo="Equipos y jugadores: rivales y los nuestros"
                icono={Download}
                tono={tonoDe("rivales")}
                resumen={resumenDe("rivales")}
                accion={
                  <Button
                    tone="primary"
                    icon={RefreshCw}
                    disabled={!yo || pidiendo !== null || ocupada("rivales")}
                    onClick={() => void pide("rivales")}
                  >
                    {rotulo("rivales", "Actualizar ahora")}
                  </Button>
                }
              >
                <p className="text-[12px] leading-relaxed text-white/45">
                  Resultados, goleadores y alineaciones de los rivales,
                  clasificación, las fichas de sus jugadores y de los nuestros,
                  altas, bajas, dorsales y las caras que falten. Es la misma
                  pasada que se hace cada noche, lanzada ahora.
                </p>

                <EstadoLinea
                  tarea="rivales"
                  estado={estados.rivales}
                  encargo={estado.rivales}
                  vigia={vigia}
                  ahora={ahora}
                  ocupado={!yo || pidiendo !== null || ocupada("rivales")}
                  onPide={(plan) => void pide("rivales", plan)}
                  onOrden={(que) => void ordena("rivales", que)}
                />
              </Plegable>
              </div>

              {/* -------------------- WYSCOUT ------------------- */}

              <div style={orden("wyscout")} className="min-w-0">
              <Plegable
                id="wyscout"
                titulo="Datos de Wyscout"
                subtitulo="Los informes nuevos de toda la liga, y publicados"
                icono={BarChart3}
                tono={tonoDe("wyscout")}
                resumen={resumenDe("wyscout")}
                accion={
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      icon={RefreshCw}
                      disabled={!yo || pidiendo !== null || ocupada("wyscout")}
                      onClick={() => void pide("wyscout", undefined, undefined, true)}
                      title="Baja los veinte equipos y todos los lotes de jugadores, aunque no se haya jugado nada nuevo"
                    >
                      Desde cero
                    </Button>
                    <Button
                      tone="primary"
                      icon={UploadCloud}
                      disabled={!yo || pidiendo !== null || ocupada("wyscout")}
                      onClick={() => void pide("wyscout")}
                    >
                      {rotulo("wyscout", "Traer y publicar")}
                    </Button>
                  </div>
                }
              >
                <p className="text-[12px] leading-relaxed text-white/45">
                  Baja de Wyscout sólo lo que ha cambiado desde la última vez:
                  los equipos a los que les falta un partido ya jugado (también
                  los aplazados, hasta que Wyscout los carga) y los jugadores de
                  los equipos que han jugado desde entonces. Después relee la
                  carpeta, guarda la foto de la jornada y lo publica: en un par
                  de minutos más lo tiene Data Análisis. Si una pasada se corta,
                  la siguiente sigue desde ahí. «Desde cero» lo vuelve a bajar
                  todo.
                </p>

                <p className="mt-2 text-[11px] leading-relaxed text-white/30">
                  En el ordenador del club se abre un Chrome que se mueve solo:
                  que nadie lo toque mientras trabaja. Entra solo con la cuenta
                  guardada; si cambia la contraseña, se vuelve a guardar con{" "}
                  <code className="text-white/50">scripts\guardar-clave-wys.cmd</code>.
                  Después de cada partido del Castilla, el ordenador del club lo
                  pide solo hasta que Wyscout publica el partido.
                </p>

                {estado.wyscout?.datosWyscout && estados.wyscout !== "en-marcha" && (
                  <DatosWyscout datos={estado.wyscout.datosWyscout} ahora={ahora} />
                )}

                {youtube && <SesionYoutube sesion={youtube} />}

                <EstadoLinea
                  tarea="wyscout"
                  estado={estados.wyscout}
                  encargo={estado.wyscout}
                  vigia={vigia}
                  ahora={ahora}
                  ocupado={!yo || pidiendo !== null || ocupada("wyscout")}
                  onPide={(plan) => void pide("wyscout", plan)}
                  onOrden={(que) => void ordena("wyscout", que)}
                />
              </Plegable>
              </div>

              {/* ---------------- EL ANÁLISIS DEL PARTIDO ---------------- */}

              <div style={orden("partido")} className="min-w-0">
              <Plegable
                id="partido"
                titulo="Análisis del partido"
                subtitulo="El partido que elijas (por defecto, el último jugado), en todas las secciones que lo leen, y su vídeo"
                icono={Clapperboard}
                tono={tonoDe("partido")}
                resumen={resumenDe("partido")}
                accion={
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Partido"
                      className="rounded-lg border border-white/10 bg-[#11161C] px-2 py-1.5 text-[12px] text-white/80"
                      value={jornadaElegida}
                      disabled={!yo || pidiendo !== null || ocupada("partido")}
                      onChange={(e) => setJornadaElegida(Number(e.target.value))}
                    >
                      <option value={0}>El último jugado</option>
                      {jugados.map((x) => (
                        <option key={x.jornada} value={x.jornada}>
                          J{x.jornada} · {x.rival} ({x.golesFavor}-{x.golesContra})
                        </option>
                      ))}
                    </select>
                    <Button
                      icon={Clapperboard}
                      disabled={!yo || pidiendo !== null || ocupada("partido")}
                      title="Sólo el vídeo del partido (cortes de Hudl, lectura y música); el partido tiene que estar analizado"
                      onClick={() => void pide("partido", [6], jornadaElegida || undefined)}
                    >
                      Sólo el vídeo
                    </Button>
                    <Button
                      tone="primary"
                      icon={RefreshCw}
                      disabled={!yo || pidiendo !== null || ocupada("partido")}
                      onClick={() => void pide("partido", undefined, jornadaElegida || undefined)}
                    >
                      {rotulo("partido", "Actualizar análisis")}
                    </Button>
                  </div>
                }
              >
                <div className="grid gap-4 text-[12px] leading-relaxed text-white/45 lg:grid-cols-2">
                  <div>
                    <p className="text-white/70">De dónde sale, sin decirle nada</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>
                        <strong className="text-white/65">El partido</strong>: el último que ha
                        jugado el Castilla según el calendario.
                      </li>
                      <li>
                        <strong className="text-white/65">Cámara táctica</strong>: el vídeo
                        «J 06 - …» de{" "}
                        <code className="text-white/50">Downloads\RMCF CASTILLA\PARTIDOS</code>.
                      </li>
                      <li>
                        <strong className="text-white/65">Hudl</strong>: la retransmisión de TV con
                        todo el etiquetado (el vídeo «AAAA-MM-DD Local - Visitante x - y»).
                      </li>
                      <li>
                        <strong className="text-white/65">Wyscout</strong>: los datos del partido y
                        de cada jugador.
                      </li>
                    </ul>
                  </div>

                  <div>
                    <p className="text-white/70">Lo que deja al día</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>
                        <strong className="text-white/65">Data Análisis</strong>: el partido, la
                        liga y la foto de la jornada de los jugadores.
                      </li>
                      <li>
                        <strong className="text-white/65">ABP</strong>: córners, faltas a balón
                        parado y penaltis, a favor y en contra, y los saques de banda ofensivos y
                        defensivos, con el análisis de cada jugada mirado en vídeo.
                      </li>
                      <li>
                        <strong className="text-white/65">Faltas</strong> y{" "}
                        <strong className="text-white/65">Robos</strong>.
                      </li>
                    </ul>
                  </div>
                </div>

                <p className="mt-3 text-[11px] leading-relaxed text-white/30">
                  Al acabar comprueba cada sección leyendo lo que ve la plataforma y dice cuál
                  falta, si falta alguna. Mientras trabaja, en el ordenador del club se abre un
                  Chrome que se mueve solo: que nadie lo toque. Si el partido aún no está en
                  Hudl, lo dice y se puede volver a pedir más tarde.
                </p>

                <EstadoLinea
                  tarea="partido"
                  estado={estados.partido}
                  encargo={estado.partido}
                  vigia={vigia}
                  ahora={ahora}
                  ocupado={!yo || pidiendo !== null || ocupada("partido")}
                  onPide={(plan) => void pide("partido", plan, jornadaElegida || undefined)}
                  onOrden={(que) => void ordena("partido", que)}
                />
              </Plegable>
              </div>
            </div>

            {/* Límites gratis de hoy (18/11/2026): Render, la base y Backblaze, a la vista sin esperar al aviso del día. */}
            <div className="mt-6">
              <PanelPlataformas />
            </div>

            <h2 className="mt-8 text-[12px] font-semibold uppercase tracking-[0.22em] text-[#C8A96B]">Otros ajustes</h2>

            {/* ---------------- TEXTOS EXPLICATIVOS ---------------- */}

            <ReabrirQuiniela />

            <InterruptorTextos />
            <InterruptorEntrenar />

            {/* 25/12/2026: qué correos salen solos; por defecto, ninguno. */}
            <CorreosAutomaticos deshabilitado={!yo} />

            <InterruptorOrdenadorPrincipal />
            <OcupacionAlmacen />


            <div className="mt-5">
              <Notice tone="info" title="Lo que sigue haciéndose solo">
                <ul className="space-y-1">
                  <li>
                    El <strong className="text-white/75">correo de la quiniela</strong>,
                    los viernes a las 9:00, con los partidos y una frase, si está activo
                    en Correos automáticos.
                  </li>
                  <li>
                    La <strong className="text-white/75">jornada de BeSoccer</strong> y
                    los <strong className="text-white/75">resultados</strong>, cada
                    noche desde el ordenador del club, con reintentos cada dos horas.
                  </li>
                  <li>
                    La <strong className="text-white/75">foto semanal de Wyscout</strong>,
                    al bajar los datos, que es lo que permite ver después lo que
                    hizo cada uno en una jornada suelta.
                  </li>
                </ul>
              </Notice>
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
/*  REABRIR LA QUINIELA                                                */
/* ------------------------------------------------------------------ */

type JornadaProrroga = {
  jornada: number;
  viernes: string | null;
  cerrada: boolean;
  partidos: number;
  jugadores: { slug: string; nombre: string; puestos: number; conProrroga: boolean }[];
  prorroga: { para: string[]; hasta: string } | null;
};

const HORAS_PRORROGA = [1, 2, 4, 8, 24, 48];

const horaMadrid = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * Deja apostar, pasado el cierre del viernes, a quien no lo hizo. Sólo salen
 * los que no tienen la apuesta completa; mientras tienen la prórroga ven la
 * jornada como abierta (sin las apuestas de los demás).
 */
function ReabrirQuiniela() {
  const [jornadas, setJornadas] = useState<JornadaProrroga[] | null>(null);
  const [elegida, setElegida] = useState<number | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [horas, setHoras] = useState(2);
  const [guardando, setGuardando] = useState(false);
  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/quiniela/prorroga", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ ok?: boolean; jornadas?: JornadaProrroga[] }>)
      .then((datos) => {
        if (cancelado) return;

        const lista = datos.jornadas ?? [];

        setJornadas(lista);

        /* Por defecto, la última que ya se ha cerrado: es la que se reabre. */
        setElegida((actual) => actual ?? [...lista].reverse().find((j) => j.cerrada)?.jornada ?? lista[0]?.jornada ?? null);
      })
      .catch(() => {
        if (!cancelado) setJornadas([]);
      });

    return () => {
      cancelado = true;
    };
  }, [testigo]);

  const jornada = jornadas?.find((j) => j.jornada === elegida) ?? null;

  const sinApostar = jornada?.jugadores.filter((p) => p.puestos < jornada.partidos) ?? [];

  const manda = async (cuerpo: Record<string, unknown>, bien: string) => {
    setGuardando(true);

    try {
      const respuesta = await fetch("/api/quiniela/prorroga", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });

      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      toast.success(bien);

      setMarcados([]);
      setTestigo((n) => n + 1);
    } catch (error) {
      toast.error("No se ha podido", { description: error instanceof Error ? error.message : "" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mt-5">
      <Panel
        title="Reabrir la quiniela"
        subtitle="Para quien no apostó antes del cierre del viernes a las 12:00"
        icon={Unlock}
      >
        {!jornadas ? (
          <p className="flex items-center gap-2 text-[12px] text-white/40">
            <Loader2 size={12} className="animate-spin" /> Mirando la quiniela…
          </p>
        ) : !jornada ? (
          <p className="text-[12px] text-white/40">No hay ninguna jornada reciente.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.16em] text-white/40">Jornada</span>
              {jornadas.map((j) => (
                <button
                  key={j.jornada}
                  type="button"
                  onClick={() => {
                    setElegida(j.jornada);
                    setMarcados([]);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold transition ${
                    j.jornada === elegida
                      ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white"
                      : "border-white/10 text-white/55 hover:border-white/25 hover:text-white"
                  }`}
                >
                  J{j.jornada}
                  <span className="ml-1 text-[10px] font-normal text-white/40">{j.cerrada ? "cerrada" : "abierta"}</span>
                </button>
              ))}
            </div>

            {jornada.prorroga && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2 text-[12px] text-emerald-100">
                <span>
                  Reabierta para{" "}
                  <strong>
                    {jornada.jugadores
                      .filter((p) => jornada.prorroga?.para.includes(p.slug))
                      .map((p) => p.nombre)
                      .join(", ")}
                  </strong>{" "}
                  hasta el {horaMadrid(jornada.prorroga.hasta)}.
                </span>
                <Button
                  tone="danger"
                  icon={Lock}
                  disabled={guardando}
                  onClick={() => void manda({ jornada: jornada.jornada, cerrar: true }, `J${jornada.jornada} cerrada otra vez`)}
                >
                  Cerrar ya
                </Button>
              </div>
            )}

            {!jornada.cerrada ? (
              <p className="text-[12px] text-white/45">
                La J{jornada.jornada} todavía está abierta para todos: no hace falta reabrirla.
              </p>
            ) : sinApostar.length === 0 ? (
              <p className="flex items-center gap-1.5 text-[12px] text-white/55">
                <Check size={12} className="text-emerald-300" /> En la J{jornada.jornada} han apostado todos.
              </p>
            ) : (
              <>
                <div>
                  <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-white/40">
                    Sin la apuesta completa · elige a quién dejar
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sinApostar.map((p) => {
                      const si = marcados.includes(p.slug);

                      return (
                        <button
                          key={p.slug}
                          type="button"
                          aria-pressed={si}
                          onClick={() => setMarcados((m) => (si ? m.filter((x) => x !== p.slug) : [...m, p.slug]))}
                          className={`rounded-lg border px-2.5 py-1.5 text-[12px] transition ${
                            si
                              ? "border-[#C8A96B] bg-[#C8A96B]/20 text-white"
                              : "border-white/10 text-white/65 hover:border-white/25"
                          }`}
                        >
                          {p.nombre}
                          <span className="ml-1.5 text-[10px] text-white/40">
                            {p.puestos ? `${p.puestos}/${jornada.partidos}` : "nada"}
                            {p.conProrroga ? " · ya reabierta" : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] uppercase tracking-[0.16em] text-white/40">Durante</span>
                  {HORAS_PRORROGA.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHoras(h)}
                      className={`rounded-lg border px-2.5 py-1 text-[12px] transition ${
                        horas === h
                          ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white"
                          : "border-white/10 text-white/55 hover:border-white/25"
                      }`}
                    >
                      {h} h
                    </button>
                  ))}

                  <span className="flex-1" />

                  <Button
                    tone="primary"
                    icon={Unlock}
                    disabled={guardando || marcados.length === 0}
                    onClick={() =>
                      void manda(
                        { jornada: jornada.jornada, para: marcados, horas },
                        `J${jornada.jornada} reabierta ${horas} h para ${marcados.length} persona(s)`,
                      )
                    }
                  >
                    {marcados.length ? `Reabrir para ${marcados.length}` : "Reabrir"}
                  </Button>
                </div>

                <p className="text-[11px] leading-relaxed text-white/35">
                  Mientras la tienen reabierta ven la jornada como abierta, sin las apuestas de los demás.
                  Volver a reabrir sustituye a la anterior.
                </p>
              </>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TEXTOS EXPLICATIVOS                                                */
/* ------------------------------------------------------------------ */

/**
 * QUÉ ENTRENAR (13/12/2026): los consejos de qué entrenar, las tareas MD, «Qué
 * hacemos esta semana» y el botón «Llevar al microciclo», en toda la app.
 * Apagados por defecto; aquí se encienden para todos.
 */
function InterruptorEntrenar() {
  const encendidos = useTextosEntrenar();
  const [guardando, setGuardando] = useState(false);
  const cambia = async () => {
    setGuardando(true);
    try {
      const respuesta = await fetch("/api/textos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entrenar: !encendidos }),
      });
      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);
      avisaCambioTextos();
      toast.success(!encendidos ? "Consejos de entrenamiento visibles para todos" : "Consejos de entrenamiento escondidos");
    } catch (error) {
      toast.error("No se ha podido cambiar", { description: error instanceof Error ? error.message : "" });
    } finally {
      setGuardando(false);
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <BookOpenText size={15} className="text-[#C8A96B]" aria-hidden />
          Qué entrenar y microciclo
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">
          «Qué entrenamos», las tareas MD de cada jugador, «Qué hacemos esta semana» y «Llevar al microciclo», en
          todos los análisis. Apagados (por defecto), se ven sólo los datos y sus conclusiones.
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={encendidos}
        disabled={guardando}
        onClick={() => void cambia()}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${
          encendidos ? "border-[#C8A96B] bg-[#C8A96B]" : "border-white/15 bg-white/10"
        }`}
      >
        <span className="sr-only">Qué entrenar y microciclo</span>
        <span
          className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${
            encendidos ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
  );
}

/**
 * Los textos que explican cómo se ha hecho cada análisis (ABP, saques de
 * banda, faltas, transiciones): escondidos para todos salvo que se enciendan
 * aquí. Las conclusiones se ven siempre.
 */
function InterruptorTextos() {
  const encendidos = useTextosExplicativos();

  const [guardando, setGuardando] = useState(false);

  const cambia = async () => {
    setGuardando(true);

    try {
      const respuesta = await fetch("/api/textos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ explicativos: !encendidos }),
      });

      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      avisaCambioTextos();

      toast.success(!encendidos ? "Textos explicativos visibles para todos" : "Textos explicativos escondidos");
    } catch (error) {
      toast.error("No se ha podido cambiar", { description: error instanceof Error ? error.message : "" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <BookOpenText size={15} className="text-[#C8A96B]" aria-hidden />
          Textos explicativos en los análisis
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-white/45">
          ABP, saques de banda, faltas y transiciones. Apagados, se ven sólo las conclusiones; encendidos,
          también cómo se ha hecho cada análisis y la lectura de cada panel.
        </p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={encendidos}
        disabled={guardando}
        onClick={() => void cambia()}
        className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${
          encendidos ? "border-[#C8A96B] bg-[#C8A96B]" : "border-white/15 bg-white/10"
        }`}
      >
        <span className="sr-only">Textos explicativos</span>
        <span
          className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${
            encendidos ? "left-[22px]" : "left-0.5"
          }`}
        />
      </button>
    </div>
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
