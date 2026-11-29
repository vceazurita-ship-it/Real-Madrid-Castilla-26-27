/**
 * TAREAS QUE SE MARCAN SOLAS (29/11/2026).
 *
 * El analista: «mis tareas, si las hago, me gustaría que aparecieran ya
 * reflejadas como hechas de manera automática». Para cada tarea automática
 * de la plantilla (`agenda-semana.ts`) se mira si la plataforma ya tiene la
 * prueba de que está hecha; si la tiene, la tarea sale hecha («hecha ·
 * automático») con de dónde se sabe. Lo marcado a mano manda siempre, también
 * desmarcar una que la regla dio por hecha (`Hechas[clave] === false`).
 *
 * Todo es puro: la regla se calcula con lo que llega (`RastrosTareas`) y no se
 * guarda nunca. Los rastros los reúne `rastros-tareas.ts` (servidor y correo
 * de las 7:00) más lo que la portada ya tiene (hoja de registro, hoja RIVALES).
 *
 * Cada regla mira la semana del microciclo de la tarea: del día del partido
 * anterior (lo del post puede hacerse esa misma noche) al del próximo.
 */

import type { PartidoNuestro } from "@/lib/castilla/calendario";
import type { RegistroTarea } from "@/lib/abp/registro";
import type { EnvioInforme, ModoEnvio, TipoInforme } from "@/lib/informes/envios";
import { JORNADAS } from "@/lib/quiniela/modelo";
import { jornadaQueCierraEl } from "@/lib/quiniela/cierre";

/** Lo que reúne el servidor (`reuneRastros`). Todo pequeño: resúmenes, no documentos. */
export type RastrosServidor = {
  /** Cuándo se miró. */
  mirado: string;
  /** Desde qué día se miraron los sellos (AAAA-MM-DD). */
  desde: string;
  /** `clave → updated_at` de los documentos con rastro (`PREFIJOS_SELLO`) escritos desde `desde`. */
  sellos: Record<string, string>;
  /** Los informes que salieron (`informes:enviados`). */
  envios: EnvioInforme[];
  /** Fecha del partido → jugadores con minutos y cuántos tienen nota o «sin valorar». */
  valoraciones: Record<string, { conMinutos: number; resueltos: number }>;
  /** Jornada de la quiniela → signos puestos por el analista y partidos de la jornada. */
  quiniela: Record<string, { puestos: number; partidos: number }>;
  /** Los microciclos de ABP con cuántos trabajos llevan. */
  microsAbp: { temporada: string; micro: number; rival: string; trabajos: number }[];
  /** Día → objetivos del análisis de entrenamiento, acciones propuestas y validadas. */
  entreno: Record<string, { objetivos: number; acciones: number; validadas: number }>;
  /** Jornadas de liga que ya tienen filas en las hojas de ABP (córners, faltas y banda). */
  abpJornadas: number[];
};

/** Una fila de la hoja RIVALES (sólo lo que mira el plan). */
export type FilaPlan = Record<string, unknown>;

/** Lo anterior y lo que la portada ya tiene cargado. */
export type RastrosTareas = Partial<RastrosServidor> & {
  registro?: RegistroTarea[] | null;
  rivales?: FilaPlan[] | null;
};

/** Los prefijos de los documentos cuyo `updated_at` es prueba (se pide sólo la fecha). */
export const PREFIJOS_SELLO = ["informe-clips:", "abp-coding-rival:", "rival-once:", "coding:partido:", "entreno:", "entreno-analisis:"];

/** Cuántos días hacia atrás se miran los rastros: la semana de aviso y el micro entero. */
export const DIAS_DE_RASTRO = 21;

/** El analista en la quiniela (`lib/quiniela/staff.ts`). */
export const ANALISTA_QUINIELA = "victor-cea";

export type ContextoTarea = {
  /** Id de la plantilla. */
  id: string;
  /** El día de la tarea. */
  fecha: string;
  proximo: PartidoNuestro;
  anterior: PartidoNuestro | null;
};

/* ------------------------------------------------------------------ */
/*  AYUDAS                                                             */
/* ------------------------------------------------------------------ */

const DIA = 86_400_000;

const isoMas = (fecha: string, dias: number) => new Date(Date.parse(`${fecha}T12:00:00Z`) + dias * DIA).toISOString().slice(0, 10);

/** El día de Madrid de un instante («2026-11-24T23:30:00Z» → «2026-11-25»). */
export function diaMadrid(instante: string) {
  const t = Date.parse(instante);

  return Number.isFinite(t) ? new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" }) : "";
}

/** «24/11 a las 10:31». */
function cuandoTexto(instante: string) {
  const t = Date.parse(instante);

  if (!Number.isFinite(t)) return "";

  const d = new Date(t);
  const dia = d.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit" });
  const hora = d.toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" });

  return `${dia} a las ${hora}`;
}

const dm = (fecha: string) => `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;

/** «2026-10-31» de lo que escriba la hoja: «31/10/2026», «2026-10-31…». */
export function fechaDeHoja(texto: string) {
  const t = String(texto ?? "").trim();

  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const barras = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);

  return barras ? `${barras[3]}-${barras[2].padStart(2, "0")}-${barras[1].padStart(2, "0")}` : "";
}

/** La fila de la hoja de registro que es el partido, no una tarea de sesión. */
export function esDePartido(t: RegistroTarea) {
  return /COMP/i.test(t.tarea) || /^MD$/i.test(t.md.trim()) || /COMPETICI/i.test(t.tipoTarea);
}

/* Palabras que no distinguen a un equipo de otro (ni a nosotros). */
const GENERICAS = new Set(["real", "club", "cf", "fc", "cd", "ud", "ad", "sd", "ce", "ue", "sad", "de", "del", "la", "el", "los", "atl", "union", "sociedad", "deportiva", "deportivo", "futbol", "balompie", "castilla", "madrid", "abp", "jornada"]);

const palabras = (texto: string) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 4 && !GENERICAS.has(p) && !/^\d+$/.test(p) && !/^j\d+$/.test(p));

/**
 * ¿Hablan del mismo equipo? Basta una palabra que lo distinga con las cinco
 * primeras letras iguales: «Gimnàstic de Tarragona» = «gimnastic-de-tarragona»,
 * «Atlético Madrileño» = «ATL MADRID B» no (eso queda a mano).
 */
export function mismoRival(a: string, b: string) {
  const pa = palabras(a);
  const pb = palabras(b);

  return pa.some((x) => pb.some((y) => x.slice(0, 5) === y.slice(0, 5)));
}

/** La semana de la tarea: del día del partido anterior al del próximo, ambos dentro. */
function semana(c: ContextoTarea) {
  const hasta = c.proximo.cuando.slice(0, 10);

  return { desde: c.anterior ? c.anterior.cuando.slice(0, 10) : isoMas(hasta, -6), hasta };
}

const dentro = (dia: string, s: { desde: string; hasta: string }) => Boolean(dia) && dia >= s.desde && dia <= s.hasta;

const texto = (v: unknown) => String(v ?? "").trim();

const NOMBRE_INFORME: Record<TipoInforme, Record<ModoEnvio, string>> = {
  abp: { previa: "El informe de ABP de la previa", post: "El informe de ABP del post" },
  partido: { previa: "El informe del partido (previa)", post: "El informe del partido (post)" },
};

function envioEn(r: RastrosTareas, tipo: TipoInforme, modo: ModoEnvio, s: { desde: string; hasta: string }) {
  const e = [...(r.envios ?? [])].reverse().find((x) => x.tipo === tipo && x.modo === modo && dentro(diaMadrid(x.cuando), s));

  if (!e) return null;

  return `${NOMBRE_INFORME[tipo][modo]} salió el ${cuandoTexto(e.cuando)}${e.canal === "whatsapp" ? " (preparado para WhatsApp)" : " por correo"}`;
}

/** El sello más reciente de los que cumplen `cumple`, dentro de la semana (o desde `desde`). */
function selloEn(r: RastrosTareas, cumple: (resto: string, clave: string) => boolean, prefijo: string, s: { desde: string; hasta?: string }) {
  let mejor: [string, string] | null = null;

  for (const [clave, cuando] of Object.entries(r.sellos ?? {})) {
    if (!clave.startsWith(prefijo) || !cumple(clave.slice(prefijo.length), clave)) continue;

    const dia = diaMadrid(cuando);

    if (dia < s.desde || (s.hasta && dia > s.hasta)) continue;

    if (!mejor || cuando > mejor[1]) mejor = [clave, cuando];
  }

  return mejor;
}

function filasDelDia(r: RastrosTareas, fecha: string) {
  return (r.registro ?? []).filter((t) => fechaDeHoja(t.fecha) === fecha && !esDePartido(t));
}

/* ------------------------------------------------------------------ */
/*  LAS REGLAS                                                         */
/* ------------------------------------------------------------------ */

type Regla = (r: RastrosTareas, c: ContextoTarea) => string | null;

const REGLAS: Record<string, Regla> = {
  /* Post colectivo: el informe del partido (post) enviado, o el análisis del partido ya cortado para ese partido. */
  colectivo: (r, c) => {
    const s = semana(c);
    const enviado = envioEn(r, "partido", "post", s);

    if (enviado) return enviado;

    if (!c.anterior) return null;

    const clave = `informe-clips:j${String(c.anterior.jornada).padStart(2, "0")}`;
    const cuando = r.sellos?.[clave];

    return cuando && diaMadrid(cuando) >= s.desde ? `El análisis del partido de la J${c.anterior.jornada} está hecho (vídeo del informe, ${cuandoTexto(cuando)})` : null;
  },

  /* ABP del último partido: su jornada ya tiene filas en las hojas de ABP. */
  "abp-ultimo": (r, c) => (c.anterior && (r.abpJornadas ?? []).includes(c.anterior.jornada) ? `Las hojas de ABP ya tienen acciones de la J${c.anterior.jornada}` : null),

  /* Valoración: todos los que jugaron el último partido tienen nota o «sin valorar». */
  rendimiento: (r, c) => {
    const v = c.anterior ? r.valoraciones?.[c.anterior.cuando.slice(0, 10)] : null;

    return v && v.conMinutos > 0 && v.resueltos >= v.conMinutos ? `Valoraciones: los ${v.conMinutos} que jugaron el ${dm(c.anterior!.cuando.slice(0, 10))} tienen nota` : null;
  },

  "informe-post": (r, c) => envioEn(r, "abp", "post", semana(c)),

  /* La previa de este partido no se manda el día del anterior (revisión 29/11). */
  "informe-previa": (r, c) => {
    const s = semana(c);
    return envioEn(r, "abp", "previa", c.anterior ? { ...s, desde: isoMas(s.desde, 1) } : s);
  },

  /* ABP del rival: su coding de ABP (la carpeta del rival) tocado esta semana. */
  "abp-rival": (r, c) => {
    const s = semana(c);
    const sello = selloEn(r, (resto) => mismoRival(resto, c.proximo.rival), "abp-coding-rival:", s);

    return sello ? `Coding de ABP de ${c.proximo.rival} trabajado el ${cuandoTexto(sello[1])}` : null;
  },

  /* Posible once: el once probable del rival guardado esta semana. */
  "once-rival": (r, c) => {
    const s = semana(c);
    const sello = selloEn(r, (resto) => mismoRival(resto, c.proximo.rival), "rival-once:", s);

    return sello ? `Once probable de ${c.proximo.rival} guardado el ${cuandoTexto(sello[1])}` : null;
  },

  /* Plan de partido: la fila de la jornada en la hoja RIVALES con las claves, el ataque y la defensa escritos. */
  plan: (r, c) => {
    const fila = (r.rivales ?? []).find((f) => Number(texto(f.JORNADA)) === c.proximo.jornada);

    if (!fila) return null;

    const llenos = ["CLAVES_PARTIDO", "ATAQUE", "DEFENSA"].every((campo) => texto(fila[campo]));

    return llenos ? `El plan de la J${c.proximo.jornada} en la hoja RIVALES tiene claves, ataque y defensa` : null;
  },

  /* Microciclo de entrenamientos: la hoja de registro tiene sesiones escritas en la semana. */
  "micro-entreno": (r, c) => {
    if (!r.registro) return null;

    const s = semana(c);
    const dias = new Set(r.registro.filter((t) => !esDePartido(t)).map((t) => fechaDeHoja(t.fecha)).filter((f) => f > s.desde && f < s.hasta));
    const huecos = Math.round((Date.parse(`${s.hasta}T12:00:00Z`) - Date.parse(`${s.desde}T12:00:00Z`)) / DIA) - 1;
    const minimo = Math.min(3, Math.max(1, huecos - 1));

    return dias.size >= minimo ? `La hoja de registro tiene ${dias.size} ${dias.size === 1 ? "sesión escrita" : "sesiones escritas"} esta semana` : null;
  },

  /* Microciclo de ABP: el plan de ABP del micro de esta semana con trabajos. */
  "micro-abp": (r, c) => {
    const s = semana(c);
    const micros = r.microsAbp ?? [];

    /* El micro de esta semana es el que la hoja escribe en sus sesiones, sin el día del partido anterior (ése es del micro de antes). */
    const numeros = (r.registro ?? []).filter((t) => !esDePartido(t) && t.micro > 0 && fechaDeHoja(t.fecha) > s.desde && fechaDeHoja(t.fecha) <= s.hasta).map((t) => t.micro);
    const delMicro = numeros.length ? Math.max(...numeros) : null;

    const plan =
      delMicro != null
        ? micros.find((m) => m.micro === delMicro)
        : micros.filter((m) => mismoRival(m.rival, c.proximo.rival)).sort((a, b) => b.micro - a.micro)[0];

    return plan && plan.trabajos > 0 ? `Microciclo de ABP nº ${plan.micro} (${plan.rival}) con ${plan.trabajos} ${plan.trabajos === 1 ? "trabajo" : "trabajos"}` : null;
  },

  /* Grabar y marcar el partido: el coding de ese partido abierto y tocado desde el día del partido. */
  "coding-directo": (r, c) => {
    const dia = c.proximo.cuando.slice(0, 10);
    const sello = selloEn(r, () => true, `coding:partido:${dia}`, { desde: dia });

    return sello ? `Coding del partido del ${dm(dia)} guardado el ${cuandoTexto(sello[1])}` : null;
  },

  /* Análisis del entrenamiento: todas las acciones que propuso el análisis del día, validadas. */
  entreno: (r, c) => {
    const e = r.entreno?.[c.fecha];

    return e && e.acciones > 0 && e.validadas >= e.acciones ? `Análisis del entrenamiento del ${dm(c.fecha)}: las ${e.acciones} acciones validadas` : null;
  },

  /* Evaluación: todas las tareas del día en la hoja con su evaluación o su análisis post. */
  evaluacion: (r, c) => {
    const filas = filasDelDia(r, c.fecha);

    return filas.length && filas.every((t) => t.evaluacion > 0 || t.analisisPost.trim()) ? `Las ${filas.length} tareas del ${dm(c.fecha)} tienen su evaluación en la hoja de registro` : null;
  },

  /* Detallar la sesión de mañana: sus tareas en la hoja y sus objetivos en el análisis de entrenamiento. */
  detallar: (r, c) => {
    const manana = isoMas(c.fecha, 1);
    const filas = filasDelDia(r, manana);
    const objetivos = r.entreno?.[manana]?.objetivos ?? 0;

    return filas.length && objetivos > 0 ? `La sesión del ${dm(manana)} tiene ${filas.length} ${filas.length === 1 ? "tarea" : "tareas"} en la hoja y ${objetivos} ${objetivos === 1 ? "objetivo" : "objetivos"}` : null;
  },

  /* Quiniela: los signos del analista puestos en la jornada que cierra el viernes. */
  quiniela: (r, c) => {
    const viernes = isoMas(c.fecha, 1);
    const jornada = jornadaQueCierraEl(viernes, JORNADAS);
    const q = jornada != null ? r.quiniela?.[String(jornada)] : null;

    return q && q.partidos > 0 && q.puestos >= q.partidos ? `Quiniela de la jornada ${jornada}: los ${q.partidos} signos puestos` : null;
  },
};

/** Las tareas que pueden marcarse solas (para la ayuda y las pruebas). */
export const TAREAS_CON_REGLA = Object.keys(REGLAS);

/** La prueba de que la tarea está hecha, en una frase; `null` si no la hay. */
export function pruebaDeTarea(r: RastrosTareas | null | undefined, c: ContextoTarea): string | null {
  const regla = REGLAS[c.id];

  if (!r || !regla) return null;

  try {
    return regla(r, c);
  } catch {
    return null;
  }
}
