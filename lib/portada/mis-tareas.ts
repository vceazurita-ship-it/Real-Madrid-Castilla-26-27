/**
 * MIS TAREAS: LA SEMANA DEL MICRO CON LO QUE EL ANALISTA CAMBIA (31/10/2026).
 *
 * Las tareas de cada día salen solas de `agendaSemana` (el calendario de
 * BeSoccer dice cuándo se compite; la hoja de registro de tareas, cuándo se
 * entrena). Encima, el analista puede añadir, editar, mover, quitar y marcar.
 *
 * Se guarda en dos documentos de `app_documents` (`useRemoteDoc`):
 * - `agenda:responsabilidades`: lo marcado de las tareas automáticas, con su
 *   clave `<partido>|<fecha>|<id>` (el formato de siempre, para no perder lo
 *   marcado desde el 28/10).
 * - `agenda:mis-tareas`: las tareas propias y las automáticas que se quitaron.
 *   Editar o mover una automática la «materializa»: se quita la automática y
 *   nace una propia con su texto, su enlace y la fecha nueva. Así una tarea
 *   pasada a hoy aparece en hoy aunque hoy sea ya de otro microciclo.
 *
 * Todo es puro: lo usan la portada, el aviso al entrar y el correo de las
 * 7:00 (`scripts/tareas-pendientes-correo.mjs`), y los tres cuentan igual.
 *
 * Desde el 29/11/2026 una automática también sale hecha sola si la plataforma
 * tiene la prueba (`tareas-auto.ts`, con los `rastros` que se le pasen). Lo
 * marcado a mano manda: `true` es hecha, `false` es «no está hecha aunque la
 * regla diga que sí» (desmarcar una que salió sola).
 */

import { alrededorDe, type PartidoCastilla, type PartidoNuestro } from "@/lib/castilla/calendario";
import type { RegistroTarea } from "@/lib/abp/registro";

import { agendaSemana, cierreQuinielaAntesDe, type DiaAgenda, type Prioridad, type TareaAgenda, type TipoDia } from "./agenda-semana";
import { esDePartido, fechaDeHoja, pruebaDeTarea, type RastrosTareas } from "./tareas-auto";

export const CLAVE_HECHAS = "agenda:responsabilidades";
export const CLAVE_PROPIAS = "agenda:mis-tareas";
export const KIND_AGENDA = "agenda";

/** Lo cambiado en un aparato avisa a las otras piezas de la misma pestaña. */
export const EVENTO_CAMBIO = "rmcf:mis-tareas-cambio";
/** «Ir a mis tareas» estando ya en la portada. */
export const EVENTO_ABRIR = "rmcf:mis-tareas-abrir";

/** El aviso y el correo no miran antes de aquí: es el día en que se estrenan. */
export const INICIO_AVISOS = "2026-10-31";
/** Ni más de una semana hacia atrás: lo de hace un mes ya no se va a hacer. */
export const DIAS_DE_AVISO = 7;

/** Lo marcado a mano: `true` hecha; `false` desmarcada aunque la regla la diera por hecha. */
export type Hechas = Record<string, boolean>;

export type TareaPropia = {
  id: string;
  fecha: string;
  texto: string;
  prioridad: Prioridad;
  hecha?: boolean;
  hecho?: string;
  href?: string;
  /** La automática de la que sale, si salió de editar o mover una. */
  origen?: string;
};

/**
 * El orden a mano de cada día (03/11/2026): fecha → claves tal como las dejó el
 * analista al arrastrar. Lo que no esté en la lista va detrás, en su orden de
 * siempre. Opcional: los documentos de antes no lo traen.
 */
export type OrdenDias = Record<string, string[]>;

export type DocPropias = { propias: TareaPropia[]; quitadas: Record<string, true>; orden?: OrdenDias };

export const HECHAS_VACIAS: Hechas = {};
export const PROPIAS_VACIAS: DocPropias = { propias: [], quitadas: {} };

export const PRIORIDADES: Prioridad[] = ["alta", "media", "baja"];

export const NOMBRE_PRIORIDAD: Record<Prioridad, string> = { alta: "Alta", media: "Media", baja: "Baja" };

export const NOMBRE_TIPO: Record<TipoDia, string> = { entreno: "Entreno", libre: "Libre", partido: "Partido" };

const PESO: Record<Prioridad, number> = { alta: 0, media: 1, baja: 2 };

const DIA = 86_400_000;

const isoMas = (fecha: string, dias: number) => new Date(Date.parse(`${fecha}T12:00:00Z`) + dias * DIA).toISOString().slice(0, 10);

/** El documento tal cual llegue (vacío, de otra versión), con su forma. */
export function normalizaPropias(valor: unknown): DocPropias {
  const v = (valor && typeof valor === "object" ? valor : {}) as Partial<DocPropias>;

  const doc: DocPropias = {
    propias: Array.isArray(v.propias) ? v.propias.filter((t) => t && typeof t.id === "string" && typeof t.fecha === "string") : [],
    quitadas: v.quitadas && typeof v.quitadas === "object" ? v.quitadas : {},
  };

  if (v.orden && typeof v.orden === "object") {
    const orden: OrdenDias = {};

    for (const [fecha, claves] of Object.entries(v.orden)) if (Array.isArray(claves)) orden[fecha] = claves.filter((c) => typeof c === "string");

    doc.orden = orden;
  }

  return doc;
}

export const claveAuto = (partido: string, fecha: string, id: string) => `${partido.slice(0, 10)}|${fecha}|${id}`;

/** Los días con sesión en la hoja de registro de tareas (el partido no cuenta). */
export function sesionesDeRegistro(tareas: RegistroTarea[]): Set<string> {
  const dias = new Set<string>();

  for (const t of tareas) {
    const fecha = fechaDeHoja(t.fecha);

    if (!fecha) continue;

    if (esDePartido(t)) continue;

    dias.add(fecha);
  }

  return dias;
}

/* ------------------------------------------------------------------ */
/*  LA SEMANA, CON LO DEL ANALISTA ENCIMA                              */
/* ------------------------------------------------------------------ */

export type TareaDelDia = {
  /** Auto: `<partido>|<fecha>|<id>`; propia: su id. */
  clave: string;
  tipo: "auto" | "propia";
  /** El id de la plantilla (auto) o el de la propia. */
  id: string;
  fecha: string;
  texto: string;
  hecho?: string;
  href?: string;
  prioridad: Prioridad;
  hecha: boolean;
  requiere?: string;
  recortable?: boolean;
  /** De dónde sabe la plataforma que está hecha (29/11/2026), si lo sabe. */
  prueba?: string;
  /** Hecha por la regla, sin que nadie la marcara: «hecha · automático». */
  automatica?: boolean;
};

export type DiaVista = { fecha: string; md: string; tipo: TipoDia; tareas: TareaDelDia[] };

/** El microciclo de una tarea: el partido al que lleva y el anterior. */
type Micro = { proximo: PartidoNuestro; anterior: PartidoNuestro | null };

const deLaPlantilla = (micro: Micro, dia: DiaAgenda, t: TareaAgenda, hechas: Hechas, rastros?: RastrosTareas | null): TareaDelDia => {
  const clave = claveAuto(micro.proximo.cuando, dia.fecha, t.id);

  const prueba = pruebaDeTarea(rastros, { id: t.id, fecha: dia.fecha, proximo: micro.proximo, anterior: micro.anterior }) ?? undefined;

  /* Lo marcado a mano manda; si no hay nada marcado, la prueba. */
  const aMano = hechas[clave];

  return {
    clave,
    tipo: "auto",
    id: t.id,
    fecha: dia.fecha,
    texto: t.texto,
    hecho: t.hecho,
    href: t.href,
    prioridad: t.prioridad ?? "media",
    hecha: typeof aMano === "boolean" ? aMano : Boolean(prueba),
    requiere: t.requiere,
    recortable: t.recortable,
    ...(prueba ? { prueba } : {}),
    ...(prueba && typeof aMano !== "boolean" ? { automatica: true } : {}),
  };
};

const dePropia = (t: TareaPropia): TareaDelDia => ({
  clave: t.id,
  tipo: "propia",
  id: t.id,
  fecha: t.fecha,
  texto: t.texto,
  hecho: t.hecho,
  href: t.href,
  prioridad: PRIORIDADES.includes(t.prioridad) ? t.prioridad : "media",
  hecha: Boolean(t.hecha),
});

/** Las automáticas de un microciclo (el que acaba en `partido`), con el día del partido. */
function agendaDelMicro(partido: string, anterior: string | null, sesiones: Set<string> | null) {
  return agendaSemana(anterior, partido, cierreQuinielaAntesDe(partido), { sesiones, conPartido: true });
}

type Entrada = {
  partidos: PartidoCastilla[];
  /** «2026-10-31», en Madrid. */
  hoy: string;
  hechas: Hechas;
  doc: DocPropias;
  /** Días con sesión según la hoja; `null` mientras no llega (se supone la semana de siempre). */
  sesiones: Set<string> | null;
  /** Las pruebas de lo hecho (29/11/2026); sin ellas, sólo cuenta lo marcado a mano. */
  rastros?: RastrosTareas | null;
};

/**
 * El microciclo en el que cae hoy (del día siguiente al último partido hasta
 * el próximo, éste incluido), día a día, con lo quitado fuera y lo propio
 * dentro.
 */
export function semanaDelMicro({ partidos, hoy, hechas, doc, sesiones, rastros }: Entrada) {
  const alrededor = alrededorDe(partidos, Date.parse(`${hoy}T12:00:00`));

  const proximo = alrededor.proximo;

  if (!proximo) return null;

  const dias: DiaVista[] = agendaDelMicro(proximo.cuando, alrededor.anterior?.cuando ?? null, sesiones).map((d) => ({
    fecha: d.fecha,
    md: d.md,
    tipo: d.tipo,
    tareas: d.tareas.map((t) => deLaPlantilla({ proximo, anterior: alrededor.anterior }, d, t, hechas, rastros)).filter((t) => !doc.quitadas[t.clave]),
  }));

  for (const t of doc.propias) dias.find((d) => d.fecha === t.fecha)?.tareas.push(dePropia(t));

  for (const d of dias) d.tareas = aMano(ordena(d.tareas), doc.orden?.[d.fecha]);

  return { proximo, anterior: alrededor.anterior, dias };
}

/** Las de alta primero; dentro de la misma prioridad, el orden de la plantilla. */
function ordena(tareas: TareaDelDia[]) {
  return tareas.map((t, i) => ({ t, i })).sort((a, b) => PESO[a.t.prioridad] - PESO[b.t.prioridad] || a.i - b.i).map((x) => x.t);
}

/** El orden que dejó el analista; lo que no está en su lista, detrás y como venía. */
function aMano(tareas: TareaDelDia[], orden: string[] | undefined) {
  if (!orden?.length) return tareas;

  const sitio = new Map(orden.map((c, i) => [c, i]));

  return tareas
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (sitio.get(a.t.clave) ?? Infinity) - (sitio.get(b.t.clave) ?? Infinity) || a.i - b.i)
    .map((x) => x.t);
}

/**
 * Lo que quedó sin hacer de días anteriores a hoy: lo de los microciclos que
 * tocan la última semana (sin pasar de `INICIO_AVISOS`) y cualquier tarea
 * propia vencida. Es lo que enseña el aviso al entrar y lo que manda el correo.
 */
export function pendientesAnteriores({ partidos, hoy, hechas, doc, sesiones, rastros }: Entrada): TareaDelDia[] {
  const ayer = isoMas(hoy, -1);

  const desde = [INICIO_AVISOS, isoMas(hoy, -DIAS_DE_AVISO)].sort()[1];

  const todos = alrededorDe(partidos, Date.parse(`${hoy}T12:00:00`)).todos;

  const fuera: TareaDelDia[] = [];
  /* 19/11/2026: la misma tarea del mismo día (dos micros que se solapan) sale
     una vez, y si una copia está hecha o quitada, ninguna cuenta. Así la
     ventana, «Tu día» y «Mis tareas» dan la misma cifra. */
  const resueltas = new Set<string>();
  const huella = (t: TareaDelDia) => `${t.texto.trim().toLowerCase()}|${t.fecha}`;

  todos.forEach((p, i) => {
    const previo = todos[i - 1] ?? null;
    const anterior = previo?.cuando ?? null;

    const fin = p.cuando.slice(0, 10);

    const inicio = anterior ? isoMas(anterior.slice(0, 10), 1) : isoMas(fin, -6);

    if (fin < desde || inicio > ayer) return;

    for (const d of agendaDelMicro(p.cuando, anterior, sesiones)) {
      if (d.fecha < desde || d.fecha > ayer) continue;

      for (const t of d.tareas) {
        const una = deLaPlantilla({ proximo: p, anterior: previo }, d, t, hechas, rastros);

        if (una.hecha || doc.quitadas[una.clave]) resueltas.add(huella(una));
        else fuera.push(una);
      }
    }
  });

  for (const t of doc.propias) if (!t.hecha && t.fecha < hoy && t.fecha >= INICIO_AVISOS) fuera.push(dePropia(t));

  const vistas = new Set<string>();
  const unicas = fuera.filter((t) => {
    const h = huella(t);

    if (t.tipo === "auto" && resueltas.has(h)) return false;
    if (vistas.has(h)) return false;

    vistas.add(h);

    return true;
  });

  return unicas.sort((a, b) => a.fecha.localeCompare(b.fecha) || PESO[a.prioridad] - PESO[b.prioridad]);
}

/* ------------------------------------------------------------------ */
/*  LO QUE HACE EL ANALISTA                                            */
/* ------------------------------------------------------------------ */

/** Un id que no choca entre aparatos. Se llama desde un manejador, nunca en el render. */
export function nuevoId() {
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Marcar o desmarcar una automática (va al documento de lo marcado). Con
 * `conPrueba` (la regla la da por hecha), desmarcar se apunta como `false`
 * para que lo de la mano mande; sin prueba, se borra como siempre.
 */
export function alternaHechaAuto(hechas: Hechas, clave: string, hecha: boolean, conPrueba = false): Hechas {
  const nuevo = { ...hechas };

  if (hecha) nuevo[clave] = true;
  else if (conPrueba) nuevo[clave] = false;
  else delete nuevo[clave];

  return nuevo;
}

/** Marcar o desmarcar una propia. */
export function alternaHechaPropia(doc: DocPropias, id: string, hecha: boolean): DocPropias {
  return { ...doc, propias: doc.propias.map((t) => (t.id === id ? { ...t, hecha } : t)) };
}

export function quita(doc: DocPropias, t: TareaDelDia): DocPropias {
  return t.tipo === "auto"
    ? { ...doc, quitadas: { ...doc.quitadas, [t.clave]: true } }
    : { ...doc, propias: doc.propias.filter((p) => p.id !== t.id) };
}

export type Cambios = { texto?: string; fecha?: string; prioridad?: Prioridad };

/**
 * Editar (texto, día, prioridad). Una automática se quita y nace propia con
 * lo cambiado: `id` es el de la nueva, y lo da quien llama.
 */
export function edita(doc: DocPropias, t: TareaDelDia, cambios: Cambios, id: string): DocPropias {
  const texto = cambios.texto?.trim() || t.texto;

  const fecha = cambios.fecha || t.fecha;

  const prioridad = cambios.prioridad ?? t.prioridad;

  if (t.tipo === "propia") {
    return { ...doc, propias: doc.propias.map((p) => (p.id === t.id ? { ...p, texto, fecha, prioridad } : p)) };
  }

  const nueva: TareaPropia = { id, fecha, texto, prioridad, hecha: t.hecha, origen: t.clave };

  if (t.hecho) nueva.hecho = t.hecho;
  if (t.href) nueva.href = t.href;

  return { ...doc, quitadas: { ...doc.quitadas, [t.clave]: true }, propias: [...doc.propias, nueva] };
}

export function anade(doc: DocPropias, nueva: { fecha: string; texto: string; prioridad: Prioridad }, id: string): DocPropias {
  return { ...doc, propias: [...doc.propias, { id, fecha: nueva.fecha, texto: nueva.texto.trim(), prioridad: nueva.prioridad }] };
}

/* ------------------------------------------------------------------ */
/*  ARRASTRAR, MOVER, DUPLICAR Y DESHACER (03/11/2026)                 */
/* ------------------------------------------------------------------ */

/**
 * Lo necesario para deshacer un movimiento o un duplicado sin pisar lo que se
 * haya cambiado después: no es una foto del documento, es el paso al revés.
 */
export type Rastro = {
  /** La propia que nació (al mover una automática o al duplicar): se quita. */
  nueva?: string;
  /** La automática que se quitó al moverla de día: vuelve. */
  restaura?: string;
  /** La propia que cambió de día: vuelve al suyo. */
  original?: { id: string; fecha: string };
  /** Cómo estaba el orden a mano de los días tocados (`null`: no tenía). */
  orden: Record<string, string[] | null>;
};

/** El orden a mano no guarda días de más de tres semanas antes del tocado. */
function recorta(orden: OrdenDias, referencia: string): OrdenDias {
  const desde = isoMas(referencia, -21);

  return Object.fromEntries(Object.entries(orden).filter(([f]) => f >= desde));
}

/**
 * Mover una tarea a `fecha` en la posición `indice`, o reordenarla dentro de
 * su día. `destino` son las claves del día de llegada tal como se ven;
 * `origen`, las del día de salida (sólo si ese día está en la semana). Una
 * automática que cambia de día se vuelve propia (`edita`) con el `id` que da
 * quien llama; si sólo se reordena, sigue siendo automática. Es determinista:
 * con el mismo `id`, la misma salida (se llama fuera y dentro del `setValue`).
 */
export function mueve(
  doc: DocPropias,
  t: TareaDelDia,
  fecha: string,
  destino: string[],
  indice: number,
  id: string,
  origen?: string[],
): { doc: DocPropias; rastro: Rastro; clave: string } {
  const cambiaDia = t.fecha !== fecha;

  const rastro: Rastro = { orden: { [fecha]: doc.orden?.[fecha] ?? null } };

  let nuevo = doc;
  let clave = t.clave;

  if (cambiaDia) {
    if (origen) rastro.orden[t.fecha] = doc.orden?.[t.fecha] ?? null;

    nuevo = edita(doc, t, { fecha }, id);

    if (t.tipo === "auto") {
      clave = id;
      rastro.nueva = id;
      rastro.restaura = t.clave;
    } else {
      rastro.original = { id: t.id, fecha: t.fecha };
    }
  }

  const lista = destino.filter((c) => c !== t.clave);

  lista.splice(Math.max(0, Math.min(indice, lista.length)), 0, clave);

  const orden: OrdenDias = { ...(nuevo.orden ?? {}), [fecha]: lista };

  if (cambiaDia && origen) orden[t.fecha] = origen.filter((c) => c !== t.clave);

  return { doc: { ...nuevo, orden: recorta(orden, fecha) }, rastro, clave };
}

/** Una copia de la tarea en otro día, sin marcar. */
export function duplica(doc: DocPropias, t: TareaDelDia, fecha: string, id: string): { doc: DocPropias; rastro: Rastro } {
  const copia: TareaPropia = { id, fecha, texto: t.texto, prioridad: t.prioridad };

  if (t.hecho) copia.hecho = t.hecho;
  if (t.href) copia.href = t.href;

  return { doc: { ...doc, propias: [...doc.propias, copia] }, rastro: { nueva: id, orden: {} } };
}

/** El paso al revés de `mueve` o `duplica`. */
export function deshaz(doc: DocPropias, rastro: Rastro): DocPropias {
  let propias = doc.propias;

  if (rastro.nueva) propias = propias.filter((p) => p.id !== rastro.nueva);

  const original = rastro.original;

  if (original) propias = propias.map((p) => (p.id === original.id ? { ...p, fecha: original.fecha } : p));

  const quitadas = { ...doc.quitadas };

  if (rastro.restaura) delete quitadas[rastro.restaura];

  const orden: OrdenDias = { ...(doc.orden ?? {}) };

  for (const [fecha, claves] of Object.entries(rastro.orden)) {
    if (claves) orden[fecha] = claves;
    else delete orden[fecha];
  }

  return { ...doc, propias, quitadas, orden };
}

/** «Sáb 31/10», para los botones de «Mover a…». */
export function rotuloCorto(fecha: string) {
  const d = new Date(`${fecha}T12:00:00Z`);

  return `${["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d.getUTCDay()]} ${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
}

/** «Sábado 31/10». */
export function rotuloDia(fecha: string) {
  const d = new Date(`${fecha}T12:00:00Z`);

  return `${["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][d.getUTCDay()]} ${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
}

/** Hoy en Madrid, «2026-10-31». Para manejadores y efectos, no para el render. */
export function hoyEnMadrid() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
}

/**
 * Posponer una tarea a otro día (modo foco, 22/11/2026), con su paso al revés
 * para el «Deshacer» del aviso. La propia cambia de fecha; la automática se
 * quita de su día y nace como propia en el nuevo (igual que `edita`).
 */
export function pospone(doc: DocPropias, t: TareaDelDia, fecha: string, id: string): { doc: DocPropias; rastro: Rastro } {
  const rastro: Rastro = t.tipo === "propia" ? { original: { id: t.id, fecha: t.fecha }, orden: {} } : { nueva: id, restaura: t.clave, orden: {} };

  return { doc: edita(doc, t, { fecha }, id), rastro };
}

/** El día siguiente a `fecha` («2026-11-23» tras «2026-11-22»). */
export function diaSiguiente(fecha: string) {
  const d = new Date(`${fecha}T12:00:00Z`);

  d.setUTCDate(d.getUTCDate() + 1);

  return d.toISOString().slice(0, 10);
}
