"use client";

/**
 * LAS PIEZAS DE CADA ENCARGO DE AJUSTES (sacadas de app/ajustes/page.tsx el
 * 25/12/2026, al reordenar Ajustes en pestañas). Sin cambios de lógica: la
 * línea de estado de cada proceso, sus mandos (pausar, cancelar, reiniciar),
 * los textos de error legibles y el estado del ordenador del club.
 *
 * Los botones hacen su trabajo **en el ordenador del club**: BeSoccer contesta
 * con páginas vacías a los servidores y Wyscout sólo se baja manejando un
 * Chrome con la sesión puesta. El botón deja un encargo, el vigía de ese
 * ordenador (`scripts/vigia.cjs`) lo recoge en segundos y la pantalla va
 * contando: pedido, en marcha, hecho y cómo fue. Opta corre en la nube.
 */

import { AlertTriangle, Check, Loader2, Pause, Play, RotateCcw, Square } from "lucide-react";

import { confirmar } from "@/lib/avisos";
import { ESTADO, Pastilla } from "@/components/ui/kit";
import { ProgresoEncargo, RecorridoEncargo, RepetirEncargo } from "@/components/ajustes/ProgresoEncargo";
import { planRecomendado, progresoDePaso } from "@/lib/progreso";
import { LIMITE_MIN, vigiaVivo, type EstadoEncargo, type Mantenimiento, type OrdenEncargo, type Tarea, type Vigia } from "@/lib/mantenimiento";

export type ParteJornada = {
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
  const codigo = texto.match(/(4\d\d|5\d\d)/)?.[1];
  const titulo = texto.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim();
  const antes = texto.split(/<\s*(html|!doctype)/i)[0].replace(/(4\d\d|5\d\d)\s*$/, "").trim().replace(/[·:\-\s]+$/, "");
  const base = codigo ? `${FRASE_HTTP[codigo] ?? "El servidor devolvió un error"} (${codigo})` : titulo || "El servidor devolvió una página de error";
  return { frase: antes ? `${antes} · ${base}` : base, detalle: texto };
}

/** La frase corta de un resultado (sin la página de error en HTML), para resúmenes de una línea. */
export const fraseLegible = (texto: string) => textoLegible(texto).frase;

/**
 * Resultados en lenguaje llano (25/12/2026, repaso de los expertos): las
 * filas de Ajustes decían el texto del registro tal cual («hecha con algun
 * fallo; el registro esta en .cache\jornada-nocturna», «no publica traba…»).
 * Ahora cada fallo conocido se cuenta como «qué pasa · qué hacer»; el resto
 * se limpia (sin rutas, con tildes, entero hasta su primera frase) y el texto
 * crudo queda para el detalle.
 */
/*
| 27/12/2026 (fútbol: «no dice qué ha fallado ni qué dato queda viejo»): la jornada nocturna
| (scripts/jornada-nocturna.cmd) apunta desde hoy los pasos que fallan («hecha con algun fallo en:
| rivals-informe, rivals-fotos; …»); aquí, cada paso en palabras y la acción.
*/
const PASO_NOCTURNO: Record<string, string> = {
  "rivals-informe": "el informe de rivales",
  "rivals-stats": "las estadísticas de los rivales",
  "castilla-besoccer": "los partidos del Castilla",
  "valoraciones-besoccer": "las valoraciones",
  "valoraciones-opta": "las valoraciones de Opta",
  "rivals-cotejo-opta": "el cotejo de plantillas con Opta",
  "rivals-cotejo": "el cotejo de plantillas",
  "rivals-dorsales": "los dorsales de los rivales",
  "rivals-fotos": "las fotos de los rivales",
  "quiniela-resultados": "los resultados de la quiniela",
};
const enLista = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : xs[0] ?? "");
const pasosFallidos = (texto: string) =>
  [...new Set((/fallo en:\s*([^;]+)/i.exec(texto)?.[1] ?? "").split(",").map((x) => x.trim()).filter(Boolean))].map((x) => PASO_NOCTURNO[x] ?? x);

const LLANOS: { si: RegExp; frase: (cuando: string, texto: string) => string }[] = [
  {
    si: /hecha con alg[uú]n fallo/i,
    frase: (cuando, texto) => {
      const cuandoTxt = !cuando ? "" : /ahora|min| h$/.test(cuando) ? " anoche" : ` hace ${cuando.replace(/^hace\s+/, "")}`;
      const pasos = pasosFallidos(texto);
      return pasos.length
        ? `BeSoccer: la jornada falló${cuandoTxt} en ${enLista(pasos)} · volver a pedir la jornada`
        : `BeSoccer: la jornada falló${cuandoTxt} en algún paso (el registro está en el ordenador del club) · volver a pedir la jornada`;
    },
  },
  {
    si: /cambios de c[oó]digo sin subir/i,
    frase: () => "Wyscout no se publicó porque había cambios de código sin subir · ya se arregla solo con la nueva subida de datos",
  },
  {
    si: /subida a GitHub no ha salido/i,
    frase: () => "Los datos se bajaron pero no se subieron · volver a pedirlo cuando el ordenador del club tenga internet",
  },
  {
    si: /Excel.*no se deja leer|descarga a medias/i,
    frase: () => "Un Excel se bajó a medias y no se publicó nada · pulsar «Repetir sólo lo que falló»",
  },
];

/** Tildes que el registro pierde (se escribe desde .cmd sin acentos). */
const TILDES: [RegExp, string][] = [
  [/\balgun\b/g, "algún"],
  [/\bningun\b/g, "ningún"],
  [/\bel registro esta\b/g, "el registro está"],
  [/\besta en\b/g, "está en"],
  [/\bsesion\b/g, "sesión"],
  [/\bconexion\b/g, "conexión"],
  [/\bcodigo\b/g, "código"],
  [/\bfallo la\b/g, "falló la"],
  [/\bfallo el\b/g, "falló el"],
  [/\bdias\b/g, "días"],
  [/\bpagina\b/g, "página"],
];

/** Quita rutas de disco, ids de máquina y lo que va tras la primera frase. */
function limpia(texto: string) {
  let t = texto
    .replace(/\s+/g, " ")
    .replace(/(?:[A-Za-z]:[\\/]|\.cache[\\/]|scripts[\\/]|public[\\/])[^\s;,)»]*/g, "")
    .replace(/\b\d{8}[A-Z]\b/g, "")
    .replace(/[;,]?\s*(el registro est[aá] en|en)\s*$/i, "")
    .replace(/\s+([;,.:])/g, "$1")
    .replace(/[;,:\s]+$/, "")
    .trim();
  for (const [re, bien] of TILDES) t = t.replace(re, bien);
  /* Entera, nunca cortada a media palabra: la primera frase basta. */
  const primera = t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ«])/)[0];
  return primera.replace(/\.$/, "");
}

/** Un resultado en una frase llana; `crudo` sólo si se ha cambiado algo. */
export function resultadoLlano(texto: string, cuando: string): { frase: string; crudo?: string } {
  const legible = fraseLegible(texto).replace(/\s+/g, " ").trim();
  if (!legible) return { frase: "" };
  const conocido = LLANOS.find((l) => l.si.test(legible));
  if (conocido) return { frase: conocido.frase(cuando, legible), crudo: texto };
  const frase = limpia(legible);
  const mayus = frase ? frase[0].toUpperCase() + frase.slice(1) : frase;
  return { frase: mayus, crudo: mayus !== texto.trim() ? texto : undefined };
}

export function TextoLegible({ texto }: { texto: string }) {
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
export function hace(iso: string | undefined, ahora: number) {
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
export const TAREAS_NUBE = new Set<Tarea>(["opta"]);

export const NOMBRE: Record<Tarea, string> = {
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

/** Para los titulares del Resumen (27/12/2026, marketing: «titular con verbo»): «la jornada de BeSoccer falló…». */
export const NOMBRE_EN_FRASE: Record<Tarea, { t: string; plural?: boolean }> = {
  quiniela: { t: "los resultados de la quiniela", plural: true },
  rivales: { t: "la jornada de BeSoccer" },
  wyscout: { t: "los datos de Wyscout", plural: true },
  carpeta: { t: "la carpeta de análisis del rival" },
  partido: { t: "el análisis del partido" },
  entreno: { t: "el análisis de entrenamiento" },
  opta: { t: "los datos de Opta", plural: true },
  x: { t: "las ideas desde X", plural: true },
  "x-idea": { t: "la idea de X en la app" },
  "hudl-clips": { t: "los clips de Hudl de los rivales", plural: true },
  "clips-video": { t: "los vídeos editados del Laboratorio", plural: true },
};

export const TARDA: Record<Tarea, string> = {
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

/* ------------------------------------------------------------------ */
/*  El ordenador del club                                              */
/* ------------------------------------------------------------------ */

/** Si el vigía del ordenador del club escucha: una pastilla y una línea. */
export function EstadoVigia({ vigia, ahora }: { vigia: Vigia | null; ahora: number }) {
  if (!ahora) {
    return (
      <p className="flex items-center gap-2 text-[12px] text-white/55">
        <Loader2 size={13} className="animate-spin" aria-hidden /> Mirando si el ordenador del club está escuchando…
      </p>
    );
  }

  const vivo = vigiaVivo(vigia, ahora);

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] leading-relaxed text-white/60" aria-live="polite">
      <Pastilla color={vivo ? ESTADO.bien : ESTADO.alto} fuerte>
        {vivo ? "Ordenador del club escuchando" : "Ordenador del club sin señal"}
      </Pastilla>
      <span className="min-w-0">
        {vivo
          ? /* Sin el nombre de máquina («53495234V»): no le dice nada a nadie (25/12/2026). */
            `Último aviso ${hace(vigia?.vistoEn, ahora)}: lo que pidas empieza en unos segundos.`
          : `${vigia?.vistoEn ? `Desde ${hace(vigia.vistoEn, ahora)}. ` : ""}Apagado o sin red: lo que pidas queda apuntado y se hace al encenderse.`}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Pausar, cancelar o reiniciar                                       */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/*  La línea de estado de un encargo                                   */
/* ------------------------------------------------------------------ */

export function EstadoLinea({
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
