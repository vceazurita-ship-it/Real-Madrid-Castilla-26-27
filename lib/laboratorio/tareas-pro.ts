/**
 * CREADOR DE TAREAS «PRO» (24/12/2026, segunda vuelta).
 *
 * El analista vio la primera versión (Gemini + campo plano) y la llamó
 * «cutre»: quería el nivel del creador de ejercicios del AC Football Center
 * (@ibonlanda) y que lo hiciera Claude Opus en el PC del club, con su
 * suscripción. Aquí vive todo lo que no es pantalla y lo usan a la vez la
 * web (página y API), el script del PC (`scripts/tareas-ia-opus.mjs`, por el
 * cargador de TS) y las pruebas:
 *
 * - **El modelo** de una tarea de cuerpo técnico (`TareaPro`): objetivo y
 *   justificación, espacio en el campo de verdad con m²/jugador, series ×
 *   minutos y pausa, reglas que provocan, puntuación, progresión/regresión,
 *   claves por rol con jugadores reales, carga estimada con su nota, material
 *   y FASES hechas de ACCIONES (pase, desmarque, conducción, presión…).
 * - **La validación** (`validaTareaPro`): ninguna salida de un modelo se
 *   pinta sin pasar por aquí (forma, rangos, ids, tiempos).
 * - **El motor de movimiento** (`preparaFases` / `estadoEn`): de las acciones
 *   sale dónde está cada uno y el balón en cada instante. El pase va a donde
 *   ESTÁ el receptor al llegar, el balón vuela en curva y el que conduce lo
 *   lleva pegado: por construcción, los pases llegan.
 * - **El contexto de la casa** (`construyeContexto`): tareas reales del
 *   registro, carga media por MD, modelo de juego, plantilla y rival.
 * - **Los encargos** para Opus y Gemini, y la lectura de su JSON.
 * - **La pizarra**: `aDocPizarra` la convierte en un documento de la
 *   pizarra táctica (escenas = fases, flechas = acciones).
 *
 * Convención del campo: METROS sobre 105 × 68. x = 0 nuestra portería, x =
 * 105 la contraria; y = 0 banda de arriba, y = 68 banda de abajo. El equipo
 * A (blancos) trabaja el objetivo y ataca hacia x creciente.
 */

import {
  minutosTexto,
  type Objetivos,
  type Tarea as TareaVieja,
} from "./tareas-ia";
import type { TacticScene, TacticShape, TacticToken, TacticsDoc } from "@/lib/tactics/types";

export { minutosTexto };

/* ------------------------------------------------------------------ */
/*  MODELO                                                             */
/* ------------------------------------------------------------------ */

export const CAMPO = { largo: 105, ancho: 68 } as const;
/** El SVG de la pizarra mide 100 de largo para 105 m: x de pantalla = x real × 100/105. */
export const KX = 100 / 105;

export type EquipoPro = "A" | "B" | "C";
export type PuntoM = { x: number; y: number };
export type MotorPro = "opus" | "gemini" | "reglas";
export type Nivel = "baja" | "media" | "alta";

export type JugadorPro = {
  id: string;
  /** A = blancos (trabajan el objetivo), B = petos, C = comodín. */
  equipo: EquipoPro;
  portero?: boolean;
  dorsal: string;
  /** Jugador real de la plantilla, si se le pone nombre. */
  nombre?: string;
  /** «Pivote», «Extremo izq.», «Comodín exterior»… */
  rol?: string;
};

/** Hacia dónde va el balón para marcar en esa portería. */
export type Sentido = "+x" | "-x" | "+y" | "-y";

export type ElementoPro =
  | { tipo: "cono"; x: number; y: number; color?: string }
  | { tipo: "miniporteria"; x: number; y: number; sentido: Sentido }
  | { tipo: "porteria"; x: number; y: number; sentido: Sentido }
  | { tipo: "zona"; x: number; y: number; largo: number; ancho: number; texto?: string; color?: ColorZona }
  | { tipo: "linea"; x1: number; y1: number; x2: number; y2: number; texto?: string }
  | { tipo: "texto"; x: number; y: number; texto: string };

export type ColorZona = "oro" | "azul" | "rojo" | "blanco" | "verde";

export type TipoAccion = "pase" | "pase-aereo" | "centro" | "tiro" | "conduccion" | "regate" | "carrera" | "presion";

export type AccionPro = {
  tipo: TipoAccion;
  /** Quien la hace. */
  jugador: string;
  /** Receptor del pase (si lo hay). */
  a?: string;
  /** Adónde va (carrera, conducción, presión, o pase/tiro sin receptor). */
  hasta?: PuntoM;
  /** Cuándo empieza y acaba, en fracción de la fase (0-1). */
  inicio: number;
  fin: number;
  /** Curvatura del trazo: -1 a 1 (0 = recto). */
  curva?: number;
};

export type FasePro = {
  nombre: string;
  texto: string;
  /** Segundos que dura la fase al reproducir (3-9). */
  duracion: number;
  /** Dónde está cada uno al empezar. Obligatorio en la primera fase; en las siguientes, sólo quien se recoloca. */
  posiciones: (PuntoM & { id: string })[];
  /** Con quién (o dónde) está el balón al empezar. Sin nada, donde acabó la fase anterior. */
  balon?: { jugador?: string; x?: number; y?: number };
  acciones: AccionPro[];
};

export type ClavesRol = { rol: string; puntos: string[] };

export type VariantePro = { jugadores: string; cambio: string };

export type CargaPro = {
  /** RPE estimado de la tarea (1-10). */
  rpe: number;
  densidad: Nivel;
  /** Metros por jugador en toda la tarea, en rango. */
  distanciaMin: number;
  distanciaMax: number;
  hsr: Nivel;
  accDec: Nivel;
  /** En qué se apoya la estimación (honesta: sin GPS de esta tarea, es orientativa). */
  nota: string;
};

export type TareaPro = {
  version: 2;
  id: string;
  motor: MotorPro;
  titulo: string;
  /** Vocabulario de la hoja de registro. */
  tipo: string;
  fase: string;
  md: string;
  objetivoPrincipal: string;
  objetivosSecundarios: string[];
  justificacion: string;
  /** 25/12/2026: una línea para la tarjeta — formato, espacio y la regla que la define. */
  resumen?: string;
  /** 25/12/2026: una frase — el problema (del rival o del objetivo) que resuelve. */
  porque?: string;
  /** Principios del modelo de juego del club que trabaja, citados. */
  principios: string[];
  espacio: { x: number; y: number; largo: number; ancho: number };
  series: number;
  /** Minutos de cada serie. */
  minutos: number;
  /** Minutos de pausa entre series. */
  pausa: number;
  pausaTipo: "activa" | "pasiva";
  /** 1-10, como la columna de intensidad de la hoja (su cabecera dice 1-5, pero se escribe hasta 10). */
  intensidad: number;
  carga: CargaPro;
  organizacion: string;
  reglas: string[];
  puntuacion: string[];
  progresiones: string[];
  regresiones: string[];
  claves: ClavesRol[];
  errores: string[];
  /** 26/12/2026: tres consignas concretas para el campo («si pasa X → di Y»). */
  corregir: string[];
  /** 26/12/2026: cómo se monta con otro número de jugadores (el día que hay menos o más). */
  variantes: VariantePro[];
  /** 26/12/2026: qué hace el portero (o, sin porteros en la tarea, dónde trabajan). */
  portero: string[];
  material: string[];
  jugadores: JugadorPro[];
  elementos: ElementoPro[];
  fases: FasePro[];
};

/**
 * Los tipos de tarea con el nombre EXACTO del registro de la casa (26/12/2026,
 * tras importar el Excel de contenidos semanales): «Juego de Posición» y
 * «Finalización» son los de la hoja; «Juego Posicional» y «Finalizaciones»,
 * los de antes, se leen como alias (`ALIAS_TIPO`).
 */
export const TIPOS_PRO = [
  "Rondo",
  "Rondo Complejo",
  "Rueda de pase",
  "Juego de Posesión",
  "Juego de Posición",
  "Juego de Progresión",
  "Oleadas",
  "Ataque - Defensa",
  "Partido Reducido",
  "Partido Condicionado",
  "Contexto Situacional",
  "Situación de Juego",
  "Finalización",
  "Tarea Integrada",
  "Analítica",
  "Específico",
];

/** Nombres viejos o sueltos → el de la hoja. */
export const ALIAS_TIPO: Record<string, string> = {
  "juego posicional": "Juego de Posición",
  "j. de posicion": "Juego de Posición",
  "finalizaciones": "Finalización",
  "j. de posesion": "Juego de Posesión",
  "j de posesion": "Juego de Posesión",
  "j de progresion": "Juego de Progresión",
  "j. de progresion": "Juego de Progresión",
  "p. reducido": "Partido Reducido",
  "rueda de pases": "Rueda de pase",
  "contexto situacional": "Contexto Situacional",
};

const llanoTipo = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** El tipo con el nombre de la hoja (o tal cual si no se conoce). */
export function tipoDeLaCasa(tipo: string) {
  const l = llanoTipo(tipo);
  if (!l) return "";
  return TIPOS_PRO.find((x) => llanoTipo(x) === l) ?? ALIAS_TIPO[l] ?? tipo.trim();
}

export const FASES_PRO = ["Ofensiva", "Defensiva", "Tr Ofensiva", "Tr Defensiva", "Global", "ABP Ofensivo", "ABP Defensivo"];

/** Los días del microciclo con lo que pide cada uno (periodización táctica de referencia). */
export const MDS: { k: string; t: string; foco: string }[] = [
  { k: "MD+1", t: "MD+1", foco: "Recuperación de los titulares y compensatorio de los que no jugaron: volumen medio en espacios amplios" },
  { k: "MD-5", t: "MD-5", foco: "Reentrada: carga moderada, contenidos globales, densidad media" },
  { k: "MD-4", t: "MD-4", foco: "Tensión (fuerza): espacios reducidos (40-90 m²/jugador), duelos, muchas aceleraciones y frenadas, series cortas-medias" },
  { k: "MD-3", t: "MD-3", foco: "Duración (resistencia): espacios amplios (120-250 m²/jugador), situaciones cercanas a la competición (9v9-11v11), más volumen y distancia" },
  { k: "MD-2", t: "MD-2", foco: "Velocidad: espacios grandes y poca gente por espacio, esfuerzos máximos cortos con pausa completa, volumen bajo" },
  { k: "MD-1", t: "MD-1", foco: "Activación: carga baja, velocidad de reacción, ABP y recordatorio del plan, sin fatiga" },
];

export const LIM = {
  jugadores: 30,
  elementos: 40,
  fases: [1, 6] as const,
  acciones: 24,
  series: [1, 12] as const,
  minutos: [0.5, 40] as const,
  pausa: [0, 10] as const,
  intensidad: [1, 10] as const,
  duracion: [3, 9] as const,
};

/* ------------------------------------------------------------------ */
/*  CUENTAS DE LA FICHA                                                */
/* ------------------------------------------------------------------ */

const r1 = (n: number) => Math.round(n * 10) / 10;
const limita = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const deCampo = (t: Pick<TareaPro, "jugadores">) => t.jugadores.filter((j) => !j.portero);

/** m² por jugador de campo (porteros fuera; comodines dentro, como se cuenta en la casa). */
export const m2PorJugadorPro = (t: Pick<TareaPro, "jugadores" | "espacio">) =>
  Math.round((t.espacio.largo * t.espacio.ancho) / Math.max(1, deCampo(t).length));

/** «8v8+3 +2P». */
export function formatoPro(t: Pick<TareaPro, "jugadores">) {
  const a = t.jugadores.filter((j) => j.equipo === "A" && !j.portero).length;
  const b = t.jugadores.filter((j) => j.equipo === "B" && !j.portero).length;
  const c = t.jugadores.filter((j) => j.equipo === "C" && !j.portero).length;
  const p = t.jugadores.filter((j) => j.portero).length;
  return `${a}v${b}${c ? `+${c}` : ""}${p ? ` +${p === 1 ? "P" : `${p}P`}` : ""}`;
}

export const minutosDeTrabajo = (t: Pick<TareaPro, "series" | "minutos">) => r1(t.series * t.minutos);
export const tiempoTotalPro = (t: Pick<TareaPro, "series" | "minutos" | "pausa">) => r1(t.series * t.minutos + Math.max(0, t.series - 1) * t.pausa);
/** «Carga ponderada» de la hoja: minutos × intensidad. */
export const cargaPonderada = (t: Pick<TareaPro, "series" | "minutos" | "intensidad">) => Math.round(minutosDeTrabajo(t) * t.intensidad);

/** La fila para la hoja de registro (cabecera + valores, con tabuladores). */
export function filaRegistroPro(t: TareaPro) {
  const cabecera = ["MD", "Tipo Tarea", "Fase", "Formato", "Nº Jugadores", "Espacio", "Contenido Principal", "Contenido Secundario", "Tiempo", "Intensidad (1-5)", "NºComodines", "Observaciones"];
  const valores = [
    t.md,
    t.tipo,
    t.fase,
    formatoPro(t),
    String(t.jugadores.length),
    `${t.espacio.largo}x${t.espacio.ancho}`,
    t.objetivoPrincipal,
    t.objetivosSecundarios[0] ?? "",
    String(Math.round(minutosDeTrabajo(t))),
    String(t.intensidad),
    String(t.jugadores.filter((j) => j.equipo === "C").length),
    `${t.titulo}. ${t.series}x${minutosTexto(t.minutos)}, pausa ${minutosTexto(t.pausa)}. ${t.reglas.join(" · ")}`.replace(/[\t\n]+/g, " "),
  ];
  return `${cabecera.join("\t")}\n${valores.join("\t")}`;
}

/**
 * 25/12/2026: la tarea en texto para pegar en WhatsApp o en un correo (con
 * *negritas* de WhatsApp): lo que hace falta para montarla y dirigirla.
 */
export function textoParaCompartir(t: TareaPro) {
  const m2 = m2PorJugadorPro(t);
  const l = (titulo: string, items: string[]) => (items.length ? `\n*${titulo}*\n${items.map((x) => `• ${x}`).join("\n")}` : "");
  return [
    `*${t.titulo}*${t.md ? ` · ${t.md}` : ""}`,
    `${t.tipo} · ${formatoPro(t)} · ${t.espacio.largo}×${t.espacio.ancho} m (${m2} m²/j) · ${t.series}×${minutosTexto(t.minutos)}, pausa ${minutosTexto(t.pausa)} · int. ${t.intensidad}/10`,
    t.porque ? `\n*Por qué:* ${t.porque}` : t.justificacion ? `\n*Por qué:* ${t.justificacion}` : "",
    t.organizacion ? `\n*Organización*\n${t.organizacion}` : "",
    l("Reglas", t.reglas),
    l("Puntuación", t.puntuacion),
    l("Fases", t.fases.map((f, i) => `${i + 1}. ${f.nombre}: ${f.texto}`)),
    l("Puntos clave", t.claves.map((c) => `${c.rol}: ${c.puntos.join("; ")}`)),
    l("Progresión", t.progresiones),
    l("Regresión", t.regresiones),
    l("Qué corregir", t.corregir),
    l("Errores a vigilar", t.errores),
    l("Portero", t.portero),
    l("Con otro número", t.variantes.map((v) => `${v.jugadores}: ${v.cambio}`)),
    t.material.length ? `\n*Material:* ${t.material.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/* ------------------------------------------------------------------ */
/*  VALIDACIÓN                                                         */
/* ------------------------------------------------------------------ */

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown, tope = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, tope) : typeof v === "number" ? String(v) : "");
const numero = (v: unknown, def: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : def;
};
const lista = (v: unknown, tope = 8, largo = 260) =>
  (Array.isArray(v) ? v : [])
    .map((x) => texto(x, largo))
    .filter(Boolean)
    .slice(0, tope);
const nivel = (v: unknown, def: Nivel): Nivel => (v === "baja" || v === "media" || v === "alta" ? v : def);
const sentido = (v: unknown, def: Sentido): Sentido => (v === "+x" || v === "-x" || v === "+y" || v === "-y" ? v : def);
const COLORES_ZONA: ColorZona[] = ["oro", "azul", "rojo", "blanco", "verde"];

const enCampo = (p: PuntoM): PuntoM => ({ x: r1(limita(p.x, -3, CAMPO.largo + 3)), y: r1(limita(p.y, -3, CAMPO.ancho + 3)) });

function puntoDe(v: unknown, def: PuntoM): PuntoM {
  if (!esObjeto(v)) return def;
  return enCampo({ x: numero(v.x, def.x), y: numero(v.y, def.y) });
}

/** Coloca por defecto a quien no trae posición: A en la mitad izquierda del espacio, B en la derecha, comodines en el centro. */
function colocaPorDefectoPro(jugadores: JugadorPro[], e: TareaPro["espacio"]): Record<string, PuntoM> {
  const pos: Record<string, PuntoM> = {};
  const reparte = (ids: string[], x0: number, x1: number) => {
    const columnas = Math.max(1, Math.ceil(ids.length / 4));
    const porColumna = Math.ceil(ids.length / columnas);
    ids.forEach((id, i) => {
      const c = Math.floor(i / porColumna);
      const enEsta = Math.min(porColumna, ids.length - c * porColumna);
      const j = i - c * porColumna;
      pos[id] = { x: r1(e.x + (x0 + ((c + 0.5) * (x1 - x0)) / columnas) * e.largo), y: r1(e.y + ((j + 0.5) / enEsta) * e.ancho) };
    });
  };
  const de = (eq: EquipoPro) => jugadores.filter((j) => j.equipo === eq && !j.portero).map((j) => j.id);
  reparte(de("A"), 0.1, 0.48);
  reparte(de("B"), 0.52, 0.9);
  reparte(de("C"), 0.45, 0.55);
  for (const j of jugadores.filter((x) => x.portero)) pos[j.id] = { x: j.equipo === "B" ? e.x + e.largo - 1 : e.x + 1, y: e.y + e.ancho / 2 };
  return pos;
}

const TIPOS_ACCION: TipoAccion[] = ["pase", "pase-aereo", "centro", "tiro", "conduccion", "regate", "carrera", "presion"];
export const ES_MOVIMIENTO = (t: TipoAccion) => t === "carrera" || t === "presion" || t === "conduccion" || t === "regate";
export const ES_ENVIO = (t: TipoAccion) => t === "pase" || t === "pase-aereo" || t === "centro" || t === "tiro";

/**
 * La salida de un modelo (o lo guardado) convertida en una tarea que se puede
 * pintar. Recorta textos, encaja cada número en su rango, quita acciones de
 * jugadores que no existen y rellena posiciones. `null` si no es una tarea.
 */
export function validaTareaPro(crudo: unknown, motor: MotorPro, idPorDefecto = "tarea"): TareaPro | null {
  if (!esObjeto(crudo)) return null;
  const titulo = texto(crudo.titulo, 120);
  if (!titulo) return null;

  /* Espacio: dentro del campo. */
  const ee = esObjeto(crudo.espacio) ? crudo.espacio : {};
  const largo = Math.round(limita(numero(ee.largo, 40), 6, CAMPO.largo));
  const ancho = Math.round(limita(numero(ee.ancho, 30), 6, CAMPO.ancho));
  const espacio = {
    largo,
    ancho,
    x: r1(limita(numero(ee.x, (CAMPO.largo - largo) / 2), 0, CAMPO.largo - largo)),
    y: r1(limita(numero(ee.y, (CAMPO.ancho - ancho) / 2), 0, CAMPO.ancho - ancho)),
  };

  /* Jugadores: ids únicos, equipo válido. */
  const vistos = new Set<string>();
  const jugadores: JugadorPro[] = [];
  for (const j of Array.isArray(crudo.jugadores) ? crudo.jugadores : []) {
    if (!esObjeto(j)) continue;
    const id = texto(j.id, 12);
    const equipo = j.equipo === "A" || j.equipo === "B" || j.equipo === "C" ? j.equipo : null;
    if (!id || !equipo || vistos.has(id)) continue;
    vistos.add(id);
    const nombre = texto(j.nombre, 40);
    const rol = texto(j.rol, 40);
    jugadores.push({
      id,
      equipo,
      ...(j.portero === true ? { portero: true } : {}),
      dorsal: texto(j.dorsal, 3) || (j.portero === true ? "1" : equipo === "C" ? "C" : id.replace(/^[A-Z]+/, "").slice(0, 3) || equipo),
      ...(nombre ? { nombre } : {}),
      ...(rol ? { rol } : {}),
    });
    if (jugadores.length >= LIM.jugadores) break;
  }
  if (!jugadores.some((j) => j.equipo === "A")) return null;

  /* Elementos del montaje. */
  const elementos: ElementoPro[] = [];
  for (const el of Array.isArray(crudo.elementos) ? crudo.elementos : []) {
    if (!esObjeto(el) || elementos.length >= LIM.elementos) continue;
    const p = puntoDe(el, { x: espacio.x, y: espacio.y });
    switch (el.tipo) {
      case "cono":
        elementos.push({ tipo: "cono", ...p, ...(texto(el.color, 12) ? { color: texto(el.color, 12) } : {}) });
        break;
      case "miniporteria":
      case "porteria":
        elementos.push({ tipo: el.tipo, ...p, sentido: sentido(el.sentido, p.x > CAMPO.largo / 2 ? "+x" : "-x") });
        break;
      case "zona": {
        const zl = limita(numero(el.largo, 10), 1, CAMPO.largo);
        const za = limita(numero(el.ancho, 10), 1, CAMPO.ancho);
        const color = COLORES_ZONA.includes(el.color as ColorZona) ? (el.color as ColorZona) : "blanco";
        elementos.push({ tipo: "zona", ...p, largo: r1(zl), ancho: r1(za), color, ...(texto(el.texto, 60) ? { texto: texto(el.texto, 60) } : {}) });
        break;
      }
      case "linea": {
        const a = puntoDe({ x: el.x1, y: el.y1 }, p);
        const b = puntoDe({ x: el.x2, y: el.y2 }, p);
        elementos.push({ tipo: "linea", x1: a.x, y1: a.y, x2: b.x, y2: b.y, ...(texto(el.texto, 60) ? { texto: texto(el.texto, 60) } : {}) });
        break;
      }
      case "texto":
        if (texto(el.texto, 40)) elementos.push({ tipo: "texto", ...p, texto: texto(el.texto, 40) });
        break;
    }
  }

  /* Fases. */
  const defecto = colocaPorDefectoPro(jugadores, espacio);
  const fases: FasePro[] = [];
  const crudas = (Array.isArray(crudo.fases) ? crudo.fases : []).filter(esObjeto).slice(0, LIM.fases[1]);
  for (const [i, f] of crudas.entries()) {
    const posiciones: FasePro["posiciones"] = [];
    const vistasPos = new Set<string>();
    for (const p of Array.isArray(f.posiciones) ? f.posiciones : []) {
      if (!esObjeto(p)) continue;
      const id = texto(p.id, 12);
      if (!vistos.has(id) || vistasPos.has(id)) continue;
      vistasPos.add(id);
      posiciones.push({ id, ...puntoDe(p, defecto[id]) });
    }
    /* La primera fase pone a todo el mundo; lo que falte, por defecto. */
    if (i === 0) for (const j of jugadores) if (!vistasPos.has(j.id)) posiciones.push({ id: j.id, ...defecto[j.id] });

    const acciones: AccionPro[] = [];
    for (const a of Array.isArray(f.acciones) ? f.acciones : []) {
      if (!esObjeto(a) || acciones.length >= LIM.acciones) continue;
      const tipo = TIPOS_ACCION.includes(a.tipo as TipoAccion) ? (a.tipo as TipoAccion) : null;
      const jugador = texto(a.jugador, 12);
      if (!tipo || !vistos.has(jugador)) continue;
      const receptor = texto(a.a, 12);
      const hasta = esObjeto(a.hasta) ? puntoDe(a.hasta, { x: 0, y: 0 }) : undefined;
      if (ES_MOVIMIENTO(tipo) && !hasta) continue;
      if ((tipo === "pase" || tipo === "pase-aereo" || tipo === "centro") && !vistos.has(receptor) && !hasta) continue;
      let inicio = limita(numero(a.inicio, 0), 0, 0.95);
      let fin = limita(numero(a.fin, inicio + 0.3), 0.05, 1);
      if (fin < inicio + 0.05) fin = Math.min(1, inicio + 0.12);
      if (fin <= inicio) inicio = Math.max(0, fin - 0.12);
      const curva = limita(numero(a.curva, 0), -1, 1);
      acciones.push({
        tipo,
        jugador,
        ...(vistos.has(receptor) && receptor !== jugador ? { a: receptor } : {}),
        ...(hasta ? { hasta } : {}),
        inicio: Math.round(inicio * 100) / 100,
        fin: Math.round(fin * 100) / 100,
        ...(curva ? { curva: Math.round(curva * 100) / 100 } : {}),
      });
    }

    let balon: FasePro["balon"];
    if (esObjeto(f.balon)) {
      const quien = texto(f.balon.jugador, 12);
      if (vistos.has(quien)) balon = { jugador: quien };
      else if (Number.isFinite(numero(f.balon.x, NaN))) balon = puntoDe(f.balon, { x: espacio.x, y: espacio.y });
    }
    fases.push({
      nombre: texto(f.nombre, 60) || `Fase ${i + 1}`,
      texto: texto(f.texto, 360),
      duracion: r1(limita(numero(f.duracion, 5), LIM.duracion[0], LIM.duracion[1])),
      posiciones,
      ...(balon ? { balon } : {}),
      acciones,
    });
  }
  if (!fases.length) {
    fases.push({ nombre: "Montaje", texto: "", duracion: 4, posiciones: jugadores.map((j) => ({ id: j.id, ...defecto[j.id] })), acciones: [] });
  }

  const cc = esObjeto(crudo.carga) ? crudo.carga : {};
  const dMin = Math.round(limita(numero(cc.distanciaMin, 0), 0, 15000));
  const dMax = Math.round(limita(numero(cc.distanciaMax, dMin), dMin, 15000));

  const claves: ClavesRol[] = [];
  for (const c of Array.isArray(crudo.claves) ? crudo.claves : []) {
    if (!esObjeto(c)) continue;
    const rol = texto(c.rol, 60);
    const puntos = lista(c.puntos, 5, 200);
    if (rol && puntos.length) claves.push({ rol, puntos });
    if (claves.length >= 8) break;
  }

  const tipo = texto(crudo.tipo, 40);
  const fase = texto(crudo.fase, 30);
  const md = texto(crudo.md, 8).toUpperCase().replace(/\s+/g, "");

  return {
    version: 2,
    id: texto(crudo.id, 60) || idPorDefecto,
    motor,
    titulo,
    tipo: tipoDeLaCasa(tipo) || "Situación de Juego",
    fase: FASES_PRO.find((x) => x.toLowerCase() === fase.toLowerCase()) ?? "Global",
    md: /^MD([+-]\d)?$/.test(md) ? md : "",
    objetivoPrincipal: texto(crudo.objetivoPrincipal, 160) || titulo,
    objetivosSecundarios: lista(crudo.objetivosSecundarios, 4, 140),
    justificacion: texto(crudo.justificacion, 700),
    ...(texto(crudo.resumen, 260) ? { resumen: texto(crudo.resumen, 260) } : {}),
    ...(texto(crudo.porque, 260) ? { porque: texto(crudo.porque, 260) } : {}),
    principios: lista(crudo.principios, 5, 200),
    espacio,
    series: Math.round(limita(numero(crudo.series, 4), LIM.series[0], LIM.series[1])),
    minutos: Math.round(limita(numero(crudo.minutos, 4), LIM.minutos[0], LIM.minutos[1]) * 2) / 2,
    pausa: Math.round(limita(numero(crudo.pausa, 1.5), LIM.pausa[0], LIM.pausa[1]) * 2) / 2,
    pausaTipo: crudo.pausaTipo === "activa" ? "activa" : "pasiva",
    intensidad: Math.round(limita(numero(crudo.intensidad, 6), LIM.intensidad[0], LIM.intensidad[1])),
    carga: {
      rpe: Math.round(limita(numero(cc.rpe, 6), 1, 10)),
      densidad: nivel(cc.densidad, "media"),
      distanciaMin: dMin,
      distanciaMax: dMax,
      hsr: nivel(cc.hsr, "media"),
      accDec: nivel(cc.accDec, "media"),
      nota: texto(cc.nota, 300),
    },
    organizacion: texto(crudo.organizacion, 700),
    reglas: lista(crudo.reglas, 8),
    puntuacion: lista(crudo.puntuacion, 6),
    progresiones: lista(crudo.progresiones, 5),
    regresiones: lista(crudo.regresiones, 5),
    claves,
    errores: lista(crudo.errores, 6),
    corregir: lista(crudo.corregir, 4, 220),
    variantes: (Array.isArray(crudo.variantes) ? crudo.variantes : [])
      .filter(esObjeto)
      .map((v) => ({ jugadores: texto(v.jugadores, 40), cambio: texto(v.cambio, 240) }))
      .filter((v) => v.jugadores && v.cambio)
      .slice(0, 3),
    portero: lista(crudo.portero, 4, 220),
    material: lista(crudo.material, 8, 120),
    jugadores,
    elementos,
    fases,
  };
}

/* ------------------------------------------------------------------ */
/*  MOTOR DE MOVIMIENTO                                                */
/* ------------------------------------------------------------------ */

/** Avance suave (acelera y frena como un jugador). */
const suave = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
/** El balón sale fuerte y frena un poco al llegar. */
const balonSuave = (u: number) => 1 - Math.pow(1 - u, 1.6);

export type Geometria = { desde: PuntoM; hasta: PuntoM; ctrl: PuntoM };

/** Punto de control de la curva: perpendicular al trazo, proporcional a su largo. */
function control(a: PuntoM, b: PuntoM, curva = 0): PuntoM {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: mx - dy * curva * 0.35, y: my + dx * curva * 0.35 };
}

export function enCurva(g: Geometria, u: number): PuntoM {
  const v = 1 - u;
  return { x: v * v * g.desde.x + 2 * v * u * g.ctrl.x + u * u * g.hasta.x, y: v * v * g.desde.y + 2 * v * u * g.ctrl.y + u * u * g.hasta.y };
}

/** Trazo SVG (en metros) de una curva hasta `u`. */
export function trazo(g: Geometria, u = 1, pasos = 18): PuntoM[] {
  const n = Math.max(2, Math.ceil(pasos * u));
  return Array.from({ length: n + 1 }, (_, i) => enCurva(g, (i / n) * u));
}

export type AccionCalc = AccionPro & { g: Geometria; indice: number };

export type FaseCalc = {
  indice: number;
  fase: FasePro;
  /** Dónde está cada uno al acabar la fase anterior (para recolocar). */
  previo: Record<string, PuntoM>;
  /** Dónde está cada uno al empezar la fase (tras recolocar). */
  inicio: Record<string, PuntoM>;
  /** Y al acabarla. */
  fin: Record<string, PuntoM>;
  /** Hay que recolocar a alguien antes de jugar: el primer 15 % de la fase. */
  recoloca: boolean;
  acciones: AccionCalc[];
  /** El balón: quién lo tiene o dónde está al empezar. */
  balonInicio: { jugador?: string; p: PuntoM };
  balonFin: { jugador?: string; p: PuntoM };
};

const RECOLOCA = 0.15;

/** Hacia dónde ataca cada equipo (para el tiro sin destino y la ventaja del balón en el pie). */
const ataca = (j: JugadorPro | undefined) => (j?.equipo === "B" ? -1 : 1);

function porteriaObjetivo(t: TareaPro, j: JugadorPro | undefined, desde: PuntoM): PuntoM {
  const s = ataca(j);
  const candidatas = t.elementos.filter((e): e is Extract<ElementoPro, { tipo: "porteria" | "miniporteria" }> => (e.tipo === "porteria" || e.tipo === "miniporteria") && (s > 0 ? e.sentido === "+x" : e.sentido === "-x"));
  if (candidatas.length) {
    const cerca = [...candidatas].sort((a, b) => Math.hypot(a.x - desde.x, a.y - desde.y) - Math.hypot(b.x - desde.x, b.y - desde.y))[0];
    return { x: cerca.x, y: cerca.y };
  }
  return { x: s > 0 ? t.espacio.x + t.espacio.largo : t.espacio.x, y: t.espacio.y + t.espacio.ancho / 2 };
}

/**
 * Prepara las fases: posiciones de inicio y fin de cada una y la geometría
 * de cada acción (de dónde sale y adónde llega), para que pintar un
 * instante sea sólo evaluar curvas.
 */
export function preparaFases(t: TareaPro): FaseCalc[] {
  const porId = new Map(t.jugadores.map((j) => [j.id, j]));
  const defecto = colocaPorDefectoPro(t.jugadores, t.espacio);
  let previo: Record<string, PuntoM> = Object.fromEntries(t.jugadores.map((j) => [j.id, defecto[j.id]]));
  let balonPrevio: { jugador?: string; p: PuntoM } = { p: { x: t.espacio.x + t.espacio.largo * 0.3, y: t.espacio.y + t.espacio.ancho / 2 } };
  const salida: FaseCalc[] = [];

  t.fases.forEach((fase, indice) => {
    const inicio: Record<string, PuntoM> = { ...previo };
    let recoloca = false;
    for (const p of fase.posiciones) {
      const antes = previo[p.id];
      inicio[p.id] = { x: p.x, y: p.y };
      if (indice > 0 && antes && Math.hypot(antes.x - p.x, antes.y - p.y) > 0.6) recoloca = true;
    }

    /* Movimientos de cada jugador, en orden. */
    const pos = { ...inicio };
    const acciones: AccionCalc[] = [];
    const ordenadas = fase.acciones.map((a, i) => ({ a, i })).sort((x, y) => x.a.inicio - y.a.inicio || x.i - y.i);
    for (const { a, i } of ordenadas) {
      if (!ES_MOVIMIENTO(a.tipo) || !a.hasta) continue;
      const desde = { ...pos[a.jugador] };
      acciones.push({ ...a, indice: i, g: { desde, hasta: a.hasta, ctrl: control(desde, a.hasta, a.curva) } });
      pos[a.jugador] = { ...a.hasta };
    }
    const fin = pos;

    const calc: FaseCalc = {
      indice,
      fase,
      previo,
      inicio,
      fin,
      recoloca,
      acciones,
      balonInicio: { p: balonPrevio.p },
      balonFin: { p: balonPrevio.p },
    };

    /* El balón al empezar. */
    if (fase.balon?.jugador && inicio[fase.balon.jugador]) calc.balonInicio = { jugador: fase.balon.jugador, p: inicio[fase.balon.jugador] };
    else if (fase.balon && Number.isFinite(fase.balon.x)) calc.balonInicio = { p: { x: fase.balon.x ?? 0, y: fase.balon.y ?? 0 } };
    else if (balonPrevio.jugador && inicio[balonPrevio.jugador]) calc.balonInicio = { jugador: balonPrevio.jugador, p: inicio[balonPrevio.jugador] };
    else calc.balonInicio = { p: balonPrevio.p };

    /* Los envíos, en orden: salen de donde está el balón y llegan a donde está el receptor al acabar. */
    let poseedor = calc.balonInicio.jugador;
    let suelto = calc.balonInicio.p;
    for (const { a, i } of ordenadas) {
      if (a.tipo === "conduccion" || a.tipo === "regate") {
        poseedor = a.jugador;
        continue;
      }
      if (!ES_ENVIO(a.tipo)) continue;
      const desde = poseedor ? posicionEn(calc, poseedor, a.inicio) : suelto;
      const receptor = a.a ? porId.get(a.a) : undefined;
      const hasta = receptor ? posicionEn(calc, receptor.id, a.fin) : a.hasta ?? porteriaObjetivo(t, porId.get(a.jugador), desde);
      acciones.push({ ...a, indice: i, g: { desde, hasta, ctrl: control(desde, hasta, a.curva ?? (a.tipo === "centro" ? 0.25 : 0)) } });
      poseedor = receptor?.id;
      suelto = hasta;
    }
    acciones.sort((x, y) => x.inicio - y.inicio || x.indice - y.indice);
    calc.balonFin = poseedor ? { jugador: poseedor, p: fin[poseedor] } : { p: suelto };

    salida.push(calc);
    previo = fin;
    balonPrevio = calc.balonFin;
  });

  return salida;
}

/** Tiempo de juego dentro de la fase (descontado el rato de recolocar). */
const tiempoDeJuego = (calc: FaseCalc, t: number) => (calc.recoloca ? Math.max(0, (t - RECOLOCA) / (1 - RECOLOCA)) : t);

/** Dónde está un jugador en el instante `t` (0-1 del tiempo de juego de la fase). */
export function posicionEn(calc: FaseCalc, id: string, t: number): PuntoM {
  let p = calc.inicio[id] ?? { x: 0, y: 0 };
  for (const a of calc.acciones) {
    if (a.jugador !== id || !ES_MOVIMIENTO(a.tipo)) continue;
    if (t >= a.fin) p = a.g.hasta;
    else if (t > a.inicio) return enCurva(a.g, suave((t - a.inicio) / (a.fin - a.inicio)));
    else return p;
  }
  return p;
}

export type Instante = {
  pos: Record<string, PuntoM>;
  balon: PuntoM & { h: number };
  poseedor?: string;
  /** Índices de las acciones que están ocurriendo ahora. */
  activo: Set<number>;
};

/**
 * El instante `t` (0-1) de una fase: posición de todos y del balón (con su
 * altura si va por el aire).
 */
export function estadoEn(t: TareaPro, calc: FaseCalc, tFase: number): Instante {
  const pos: Record<string, PuntoM> = {};
  const enRecoloca = calc.recoloca && tFase < RECOLOCA;
  const tj = tiempoDeJuego(calc, tFase);
  const u = enRecoloca ? suave(tFase / RECOLOCA) : 1;
  for (const j of t.jugadores) {
    if (enRecoloca) {
      const a = calc.previo[j.id] ?? calc.inicio[j.id];
      const b = calc.inicio[j.id] ?? a;
      pos[j.id] = a && b ? { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u } : { x: 0, y: 0 };
    } else pos[j.id] = posicionEn(calc, j.id, tj);
  }

  /* El balón: con quién va o por dónde vuela. */
  const porId = new Map(t.jugadores.map((j) => [j.id, j]));
  let poseedor = calc.balonInicio.jugador;
  let suelto = calc.balonInicio.p;
  let vuelo: (PuntoM & { h: number }) | null = null;
  const activo = new Set<number>();
  for (const a of calc.acciones) {
    if (tj < a.inicio && !enRecoloca) {
      /* Lo que no ha empezado no cambia nada. */
      continue;
    }
    if (enRecoloca) break;
    if (tj < a.fin) activo.add(a.indice);
    if (a.tipo === "conduccion" || a.tipo === "regate") {
      poseedor = a.jugador;
      continue;
    }
    if (!ES_ENVIO(a.tipo)) continue;
    if (tj >= a.fin) {
      poseedor = a.a;
      suelto = a.g.hasta;
      continue;
    }
    const k = balonSuave((tj - a.inicio) / (a.fin - a.inicio));
    const p = enCurva(a.g, k);
    const largo = Math.hypot(a.g.hasta.x - a.g.desde.x, a.g.hasta.y - a.g.desde.y);
    const alto = a.tipo === "pase-aereo" || a.tipo === "centro" ? Math.min(6, 1.2 + largo * 0.12) : a.tipo === "tiro" ? 0.6 : 0;
    vuelo = { ...p, h: alto * Math.sin(Math.PI * k) };
    poseedor = undefined;
  }

  let balon: PuntoM & { h: number };
  if (vuelo) balon = vuelo;
  else if (poseedor && pos[poseedor]) {
    const s = ataca(porId.get(poseedor));
    balon = { x: pos[poseedor].x + 0.75 * s, y: pos[poseedor].y + 0.35, h: 0 };
  } else balon = { ...suelto, h: 0 };

  return { pos, balon, poseedor, activo };
}

/** La duración total de la tarea al reproducirla, en segundos. */
export const duracionTotal = (t: TareaPro) => t.fases.reduce((s, f) => s + f.duracion, 0);

/* ------------------------------------------------------------------ */
/*  EL CONTEXTO DE LA CASA                                             */
/* ------------------------------------------------------------------ */

export type EjemploCasa = {
  md: string;
  tipo: string;
  formato: string;
  espacio?: string;
  principal?: string;
  secundario?: string;
  fase?: string;
  tiempo?: number;
  intensidad?: number;
  valoracion?: number;
  analisis?: string;
  rival?: string;
};

export type ContextoCasa = {
  md: string;
  campo: number;
  porteros: number;
  proximo?: { rival: string; fecha: string; dias: number; lado?: string } | null;
  usarRival?: boolean;
  plantilla: { nombre: string; puesto: string; dorsal?: number; conBalon?: string; sinBalon?: string; estado?: string }[];
  /** 25/12/2026: los que hoy no pueden entrenar con el grupo (lesión, primer equipo, selección, sanción). */
  ausentes?: { nombre: string; estado: string }[];
  /** 25/12/2026: lo que dice el scouting del próximo rival (hoja RIVALES), campo a campo. */
  rivalScouting?: { equipo: string; jornada?: string; campos: { campo: string; texto: string }[] } | null;
  ejemplos: EjemploCasa[];
  referenciaMd: { md: string; sesiones: number; tareas: number; minutos: number; intensidad: number }[];
  modelo: { fase: string; bloque: string; apartado: string; principio: string }[];
  /** 26/12/2026: los tipos de tarea como los escribe la hoja, por uso. */
  tiposCasa?: string[];
  /** 26/12/2026: cómo trabaja la casa ESE día (duración típica por tipo, formatos y contenidos). */
  perfilMd?: PerfilMdCasa | null;
  /** 26/12/2026: lo que ya está planeado hoy en el microciclo (si el día pedido es el de hoy). */
  hoy?: HoyCasa | null;
};

/** Cómo trabaja la casa en un MD, sacado del registro (`lib/laboratorio/tareas-casa.ts`). */
export type PerfilMdCasa = {
  md: string;
  /** Sesiones y tareas de entreno con tiempo escrito. */
  sesiones: number;
  tareas: number;
  tareasSesion: number;
  minutosSesion: number;
  /** Duración de UNA tarea: mediana y cuartiles, en minutos. */
  minutosTarea: number;
  rango: [number, number];
  tipos: { tipo: string; n: number; minutos: number }[];
  formatos: string[];
  contenidos: string[];
};

export type TareaHoy = { tipo: string; contenido: string; formato?: string; tiempo?: number; fase?: string; deCreador?: boolean };
export type HoyCasa = { fecha: string; md: string; fuente: "microciclo" | "hoja"; micro?: number; rival?: string; tareas: TareaHoy[] };

export type ObjetivosPro = Objetivos & {
  md?: string;
  campo?: number;
  porteros?: number;
  rival?: boolean;
  /** 25/12/2026, como en el asistente del Athletic: comodines y medidas fijadas por el entrenador (vacío = lo decide la IA). */
  comodinesInt?: number;
  comodinesExt?: number;
  largo?: number;
  ancho?: number;
};

/** Lo que el entrenador ha fijado a mano y la tarea tiene que respetar. */
export function restriccionesEnTexto(o: ObjetivosPro): string[] {
  const r: string[] = [];
  if (o.comodinesInt) r.push(`Comodines INTERNOS: exactamente ${o.comodinesInt} (equipo C, dentro del espacio).`);
  if (o.comodinesExt) r.push(`Comodines EXTERIORES: exactamente ${o.comodinesExt} (equipo C, por fuera del espacio, en las bandas o los fondos).`);
  if (o.largo && o.ancho) r.push(`Espacio fijado: ${o.largo} × ${o.ancho} m (largo × ancho). Respétalo.`);
  else if (o.largo) r.push(`Largo del espacio fijado: ${o.largo} m.`);
  else if (o.ancho) r.push(`Ancho del espacio fijado: ${o.ancho} m.`);
  return r;
}

/** Lo mínimo que se necesita de una fila del registro (`RegistroTarea`). */
export type FilaRegistroCasa = {
  temporada: string;
  micro: number;
  md: string;
  fecha: string;
  tarea: string;
  tipoTarea: string;
  fase: string;
  formato: string;
  espacio?: string;
  contenidoPrincipal: string;
  contenidoSecundario: string;
  tiempo: number;
  intensidad: number;
  evaluacion: number;
  analisisPost: string;
  rival: string;
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const palabras = (s: string) => new Set(sinTildes(s).split(/[^a-z0-9]+/).filter((p) => p.length > 3));

/**
 * Las tareas reales que se le enseñan como ejemplo: primero las del mismo MD,
 * con más peso a las que comparten palabras con lo pedido y a las bien
 * valoradas; sin partidos ni filas vacías. Son las que dan la voz de la casa.
 */
export function escogeEjemplos(filas: FilaRegistroCasa[], md: string, pedido: string, tope = 18): EjemploCasa[] {
  const quiero = palabras(pedido);
  const utiles = filas.filter((f) => f.tipoTarea && !/compet/i.test(f.tipoTarea) && !/COMP/.test(f.tarea) && (f.formato || f.contenidoPrincipal));
  const puntua = (f: FilaRegistroCasa) => {
    let s = 0;
    if (md && f.md === md) s += 6;
    const suyas = palabras(`${f.tipoTarea} ${f.contenidoPrincipal} ${f.contenidoSecundario} ${f.fase} ${f.analisisPost}`);
    for (const p of quiero) if (suyas.has(p)) s += 3;
    if (f.contenidoPrincipal) s += 1.5;
    if (f.tiempo && f.intensidad) s += 1;
    if (f.evaluacion >= 8) s += 1;
    return s + f.micro * 0.01;
  };
  const elegidas = [...utiles].sort((a, b) => puntua(b) - puntua(a));
  /* Sin repetir la misma tarea (tipo + formato + contenido). */
  const vistas = new Set<string>();
  const salida: EjemploCasa[] = [];
  for (const f of elegidas) {
    const clave = sinTildes(`${f.tipoTarea}|${f.formato}|${f.contenidoPrincipal}|${f.contenidoSecundario}`);
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    salida.push({
      md: f.md,
      tipo: f.tipoTarea,
      formato: f.formato,
      ...(f.espacio ? { espacio: f.espacio } : {}),
      ...(f.contenidoPrincipal ? { principal: f.contenidoPrincipal } : {}),
      ...(f.contenidoSecundario ? { secundario: f.contenidoSecundario } : {}),
      ...(f.fase ? { fase: f.fase } : {}),
      ...(f.tiempo ? { tiempo: f.tiempo } : {}),
      ...(f.intensidad ? { intensidad: f.intensidad } : {}),
      ...(f.evaluacion ? { valoracion: f.evaluacion } : {}),
      ...(f.analisisPost ? { analisis: f.analisisPost.slice(0, 80) } : {}),
      ...(f.rival ? { rival: f.rival } : {}),
    });
    if (salida.length >= tope) break;
  }
  return salida;
}

/** Carga media de la casa por MD: sesiones con tiempo e intensidad escritos. */
export function referenciaPorMd(filas: FilaRegistroCasa[]): ContextoCasa["referenciaMd"] {
  const sesiones = new Map<string, { md: string; tareas: number; minutos: number; suma: number }>();
  for (const f of filas) {
    if (!f.md || !f.tiempo || !f.intensidad || /compet/i.test(f.tipoTarea)) continue;
    const clave = `${f.temporada}|${f.micro}|${f.fecha}|${f.md}`;
    const s = sesiones.get(clave) ?? { md: f.md, tareas: 0, minutos: 0, suma: 0 };
    s.tareas += 1;
    s.minutos += f.tiempo;
    s.suma += f.tiempo * f.intensidad;
    sesiones.set(clave, s);
  }
  const porMd = new Map<string, { n: number; tareas: number; minutos: number; suma: number }>();
  for (const s of sesiones.values()) {
    const m = porMd.get(s.md) ?? { n: 0, tareas: 0, minutos: 0, suma: 0 };
    m.n += 1;
    m.tareas += s.tareas;
    m.minutos += s.minutos;
    m.suma += s.suma;
    porMd.set(s.md, m);
  }
  return [...porMd.entries()]
    .filter(([, m]) => m.n >= 2)
    .map(([md, m]) => ({ md, sesiones: m.n, tareas: r1(m.tareas / m.n), minutos: Math.round(m.minutos / m.n), intensidad: r1(m.suma / Math.max(1, m.minutos)) }))
    .sort((a, b) => a.md.localeCompare(b.md));
}

/** El MD que toca hoy según los días que faltan al partido. */
export function mdDeHoy(dias: number | null | undefined) {
  if (dias == null || !Number.isFinite(dias)) return "MD-3";
  if (dias <= 0) return "MD-1";
  if (dias >= 6) return "MD+1";
  return `MD-${dias}`;
}

const recorta = (s: string | undefined, n: number) => {
  const t = (s ?? "").replace(/\s+/g, " ").replace(/^[-•\s]+/, "").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** El contexto, en texto para el encargo. */
export function contextoEnTexto(c: ContextoCasa, { corto = false } = {}) {
  const partes: string[] = [];
  const md = MDS.find((m) => m.k === c.md);
  partes.push(`DÍA DEL MICROCICLO: ${c.md}${md ? ` — ${md.foco}` : ""}.`);
  const ref = c.referenciaMd.find((r) => r.md === c.md);
  if (ref) partes.push(`Carga real de la casa en ${c.md} (media de ${ref.sesiones} sesiones de la temporada): ${String(ref.tareas).replace(".", ",")} tareas, ${ref.minutos}′ de trabajo, intensidad media ${String(ref.intensidad).replace(".", ",")}/10. Una tarea debe caber en esa sesión.`);
  if (!corto && c.referenciaMd.length) partes.push(`Resto de días: ${c.referenciaMd.filter((r) => r.md !== c.md).map((r) => `${r.md} ${r.minutos}′ · int ${String(r.intensidad).replace(".", ",")}`).join("; ")}.`);
  const perfil = c.perfilMd;
  if (perfil && perfil.md === c.md) {
    partes.push(
      `CÓMO TRABAJA LA CASA EN ${perfil.md} (registro: ${perfil.tareas} tareas en ${perfil.sesiones} sesiones): ~${String(perfil.tareasSesion).replace(".", ",")} tareas y ${perfil.minutosSesion}′ por sesión; UNA tarea dura de mediana ${perfil.minutosTarea}′ de trabajo (lo normal, ${perfil.rango[0]}-${perfil.rango[1]}′).${perfil.tipos.length ? ` Tipos más usados ese día: ${perfil.tipos.slice(0, corto ? 4 : 7).map((t) => `${t.tipo} (${t.n}, ~${t.minutos}′)`).join(", ")}.` : ""}${!corto && perfil.formatos.length ? ` Formatos: ${perfil.formatos.slice(0, 8).join(", ")}.` : ""}${!corto && perfil.contenidos.length ? ` Contenidos: ${perfil.contenidos.slice(0, 8).join(" · ")}.` : ""} Series × minutos tiene que dar esa duración (±30 %): aquí no se hacen tareas de 25′ salvo el partido.`,
    );
  }
  if (c.hoy && c.hoy.md === c.md && c.hoy.tareas.length) {
    partes.push(
      `YA PLANEADO HOY EN EL MICROCICLO (${c.hoy.md}): ${c.hoy.tareas.map((t, i) => `${i + 1}) ${t.tipo || "tarea"}${t.contenido ? ` · ${t.contenido}` : ""}${t.formato ? ` · ${t.formato}` : ""}${t.tiempo ? ` · ${t.tiempo}′` : ""}`).join("; ")}. La tarea nueva COMPLETA la sesión: no repitas el mismo tipo con el mismo contenido y que la suma de minutos siga siendo la de un ${c.hoy.md}.`,
    );
  }
  if (c.tiposCasa?.length) partes.push(`TIPOS DE TAREA DE LA CASA (en "tipo" usa uno de estos nombres exactos): ${c.tiposCasa.slice(0, 16).join(" | ")}.`);
  partes.push(`DISPONIBLES: ${c.campo} jugadores de campo + ${c.porteros} porteros.`);
  if (c.proximo) partes.push(`PRÓXIMO PARTIDO: ${c.proximo.rival} (${c.proximo.fecha}${c.proximo.lado ? `, ${c.proximo.lado}` : ""}, en ${c.proximo.dias} días).${c.usarRival ? " El entrenador quiere que la tarea prepare ESTE partido." : " Úsalo sólo si el objetivo lo pide."}`);

  if (c.rivalScouting?.campos.length && (c.usarRival || !corto)) {
    const lista = c.rivalScouting.campos.slice(0, c.usarRival ? 40 : 12);
    partes.push(
      `SCOUTING DEL PRÓXIMO RIVAL — ${c.rivalScouting.equipo}${c.rivalScouting.jornada ? ` (J${c.rivalScouting.jornada})` : ""}, de la hoja del cuerpo técnico${c.usarRival ? ". Diseña PARA explotar sus debilidades y neutralizar lo que hace bien; di en \"porque\" qué rasgo concreto suyo ataca la tarea" : " (úsalo sólo si encaja con lo pedido)"}:\n${lista.map((x) => `- ${x.campo}: ${recorta(x.texto, c.usarRival ? 260 : 140)}`).join("\n")}`,
    );
  }

  if (c.ausentes?.length) partes.push(`NO DISPONIBLES HOY (no los pongas en la tarea): ${c.ausentes.map((a) => `${a.nombre} (${a.estado.toLowerCase()})`).join(", ")}.`);

  if (c.ejemplos.length) {
    partes.push(
      `TAREAS REALES DEL REGISTRO DEL CLUB (así escribe y entrena la casa; usa su vocabulario):\n${c.ejemplos
        .slice(0, corto ? 8 : 18)
        .map((e) => `- ${e.md} · ${e.tipo} · ${e.formato || "—"}${e.espacio ? ` · ${e.espacio}` : ""}${e.principal ? ` · ${e.principal}` : ""}${e.secundario ? ` / ${e.secundario}` : ""}${e.fase ? ` · fase ${e.fase}` : ""}${e.tiempo ? ` · ${e.tiempo}′` : ""}${e.intensidad ? ` · int ${e.intensidad}` : ""}${e.valoracion ? ` · valorada ${e.valoracion}` : ""}${e.analisis ? ` («${e.analisis}»)` : ""}`)
        .join("\n")}`,
    );
  }

  if (c.modelo.length && !corto) {
    const porBloque = new Map<string, string[]>();
    for (const p of c.modelo) {
      const k = `${p.fase} › ${p.bloque}${p.apartado && p.apartado !== "GENÉRICO" ? ` › ${p.apartado}` : ""}`;
      porBloque.set(k, [...(porBloque.get(k) ?? []), recorta(p.principio, 220)]);
    }
    partes.push(`MODELO DE JUEGO DEL CLUB (principios; «CLAVE» = prioritario). Cita en "principios" los que trabaje la tarea:\n${[...porBloque.entries()].map(([k, v]) => `- ${k}: ${v.join(" | ")}`).join("\n")}`);
  }

  if (c.plantilla.length) {
    partes.push(
      `PLANTILLA DEL CASTILLA (nombre · puesto · dorsal · foco individual del cuerpo técnico). Pon nombre real a los jugadores de la tarea (A, B y comodines son todos nuestros; los porteros, porteros reales):\n${c.plantilla
        .slice(0, 34)
        .map((p) => `- ${p.nombre} · ${p.puesto}${p.dorsal ? ` · ${p.dorsal}` : ""}${p.estado ? ` · ${p.estado.toLowerCase()}` : ""}${!corto && p.conBalon ? ` · con balón: ${recorta(p.conBalon, 110)}` : ""}${!corto && p.sinBalon ? ` · sin balón: ${recorta(p.sinBalon, 90)}` : ""}`)
        .join("\n")}`,
    );
  }
  return partes.join("\n\n");
}

/* ------------------------------------------------------------------ */
/*  LOS ENCARGOS                                                       */
/* ------------------------------------------------------------------ */

/** Los tres huecos de una propuesta: cada encargo hace una tarea y así salen distintas y en paralelo. */
export const HUECOS_PROPUESTA = [
  "TAREA 1 de 3 — la de MENOR complejidad y mayor repetición del comportamiento: rondo complejo, juego de posición o situación analítica-global con superioridad, donde el gesto buscado salga muchas veces.",
  "TAREA 2 de 3 — SITUACIÓN DE JUEGO con oposición real y orientación: ataque-defensa u oleadas en el carril/altura donde ocurre el problema en el partido, con porterías y transición tras robo.",
  "TAREA 3 de 3 — la de MAYOR transferencia a la competición: partido condicionado o reducido con estructura real (líneas, porteros, zonas) y reglas/puntuación que hagan imprescindible el objetivo.",
];

const FORMATO_TAREA = `FORMATO DE SALIDA — SOLO un objeto JSON, sin texto antes ni después, sin \`\`\`:
{
  "titulo": "Nombre corto de pizarra (≤ 8 palabras)",
  "tipo": "uno de: ${TIPOS_PRO.join(" | ")}",
  "fase": "uno de: ${FASES_PRO.join(" | ")}",
  "md": "MD-3",
  "objetivoPrincipal": "una línea, en el vocabulario del registro (p. ej. «Ataque CP · Último tercio»)",
  "objetivosSecundarios": ["…", "…"],
  "justificacion": "2-3 frases: por qué ESTA tarea para ESTE objetivo y este día (espacio, densidad, reglas)",
  "resumen": "UNA línea para la tarjeta: formato + espacio + la regla que la define (p. ej. «10v10 + 2 porteros en 80×64 m con dos carriles exteriores de 10 m; gol tras centro desde el carril = 2»)",
  "porque": "UNA frase: el problema concreto que resuelve (p. ej. «El rival junta sus líneas: recibir entre ellas obliga a un central a salir y abre el hueco»)",
  "principios": ["principio del modelo de juego del club que trabaja, citado"],
  "espacio": { "x": 52, "y": 8, "largo": 53, "ancho": 52 },
  "series": 4, "minutos": 5, "pausa": 1.5, "pausaTipo": "pasiva",
  "intensidad": 7,
  "carga": { "rpe": 7, "densidad": "alta", "distanciaMin": 450, "distanciaMax": 650, "hsr": "media", "accDec": "alta", "nota": "en qué te apoyas (formato, m²/j, duración): orientativo, sin GPS de esta tarea" },
  "organizacion": "cómo se monta y cómo se juega, en 2-4 frases",
  "reglas": ["regla que PROVOCA el comportamiento buscado", "…"],
  "puntuacion": ["gol tras … = 2", "…"],
  "progresiones": ["qué se cambia para hacerla más difícil"],
  "regresiones": ["qué se cambia para hacerla más fácil"],
  "claves": [{ "rol": "Pivote (Nombre)", "puntos": ["…", "…"] }],
  "errores": ["error típico que vigilar"],
  "corregir": ["situación → lo que se dice", "…", "…"],
  "variantes": [{ "jugadores": "14 de campo", "cambio": "6v6+2 en 45×38 m, misma regla de gol doble" }, { "jugadores": "22 de campo", "cambio": "…" }],
  "portero": ["qué hace y qué se le corrige"],
  "material": ["8 conos", "2 porterías grandes", "petos naranjas ×8", "10 balones"],
  "jugadores": [ { "id": "A1", "equipo": "A", "dorsal": "4", "nombre": "Apellido real", "rol": "Central derecho" }, { "id": "PA", "equipo": "A", "portero": true, "dorsal": "1", "nombre": "…", "rol": "Portero" }, { "id": "B1", "equipo": "B", "dorsal": "9", "nombre": "…", "rol": "…" }, { "id": "C1", "equipo": "C", "dorsal": "C", "nombre": "…", "rol": "Comodín exterior" } ],
  "elementos": [ { "tipo": "porteria", "x": 105, "y": 34, "sentido": "+x" }, { "tipo": "miniporteria", "x": 52, "y": 20, "sentido": "-x" }, { "tipo": "cono", "x": 52, "y": 8 }, { "tipo": "zona", "x": 88.5, "y": 13.8, "largo": 16.5, "ancho": 40.3, "texto": "Zona de finalización", "color": "oro" }, { "tipo": "linea", "x1": 70, "y1": 8, "x2": 70, "y2": 60, "texto": "Línea de 2 toques" } ],
  "fases": [
    { "nombre": "Circulación para fijar", "texto": "qué pasa y qué se busca, 1-2 frases", "duracion": 6,
      "posiciones": [ { "id": "A1", "x": 60, "y": 30 }, "… TODOS los jugadores en la primera fase …" ],
      "balon": { "jugador": "A1" },
      "acciones": [
        { "tipo": "carrera", "jugador": "A7", "hasta": { "x": 80, "y": 14 }, "inicio": 0.0, "fin": 0.35, "curva": 0.2 },
        { "tipo": "pase", "jugador": "A1", "a": "A7", "inicio": 0.25, "fin": 0.45 },
        { "tipo": "presion", "jugador": "B3", "hasta": { "x": 79, "y": 16 }, "inicio": 0.3, "fin": 0.55 },
        { "tipo": "conduccion", "jugador": "A7", "hasta": { "x": 86, "y": 18 }, "inicio": 0.45, "fin": 0.7 },
        { "tipo": "centro", "jugador": "A7", "a": "A9", "inicio": 0.75, "fin": 0.92 },
        { "tipo": "tiro", "jugador": "A9", "inicio": 0.93, "fin": 1.0 }
      ] }
  ]
}`;

const OFICIO = `CONVENCIÓN DEL CAMPO (obligatoria): METROS sobre el campo de 105 × 68. x = 0 es nuestra línea de fondo y x = 105 la contraria; y = 0 banda de arriba, y = 68 banda de abajo. Medidas reales: área grande de x = 88,5 a 105 e y = 13,84 a 54,16; frontal ≈ x 88; centro del campo x = 52,5; portería en (105, 34). El equipo A (blancos) es el que trabaja el objetivo y ataca hacia x creciente; B son los petos; C, comodines (juegan con quien tiene el balón). El "espacio" es el rectángulo donde se juega (x, y = esquina de arriba a la izquierda) y debe estar donde ocurre la situación en el partido.

OFICIO (lo que separa una tarea de élite de una de manual):
- El espacio y el número salen del objetivo y del día: calcula los m²/jugador (largo × ancho / jugadores de campo) y que cuadren con el MD.
- Las REGLAS provocan el comportamiento (no lo piden): limitaciones de toques por zona, goles que valen doble si…, zonas prohibidas, comodines que obligan a fijar, línea que hay que superar antes de finalizar…
- La PUNTUACIÓN premia exactamente lo que se busca.
- Progresión y regresión dicen QUÉ variable se toca (espacio, número, toques, tiempo, regla).
- Claves por ROL con nombre real cuando ayude, usando su foco individual si viene al caso.
- "corregir": EXACTAMENTE 3 consignas que el entrenador dice en el campo, cada una «situación → lo que se dice» (p. ej. «Pivote recibe de espaldas con el central libre → "¡perfílate antes de recibir!"»). Concretas, nada de «estar concentrados».
- "variantes": 2 montajes para otro número de jugadores de campo (uno con 4-6 menos y otro con 4 más que los disponibles): formato, espacio y qué regla se mantiene.
- "portero": 1-3 frases con qué hace y qué se le corrige al portero en esta tarea; sin porteros en la tarea, dónde trabajan mientras (p. ej. «en paralelo con el preparador, blocajes y salidas a centro»).
- Carga honesta: RPE y rangos de distancia orientativos por formato, duración y m²/j; di en "nota" en qué te basas.
- Los jugadores son reales de la plantilla (A, B y C son todos del Castilla): reparte por puestos con sentido (los centrales defienden en B si A ataca…). Los porteros, porteros reales.
- FASES: 3 fases (4 sólo si hace falta; como mucho 12 acciones por fase) que cuenten la secuencia que el entrenador quiere ver, con movimientos de verdad: el que va a recibir se desmarca ANTES o A LA VEZ que sale el pase (el pase llega a donde está el receptor al acabar), el defensor más cercano presiona, los demás basculan unos metros, nadie atraviesa a otro, distancias realistas (≤ 18 m de carrera por fase, ≤ 40 m de pase salvo cambio de orientación). "inicio"/"fin" de cada acción en fracción de la fase (0-1); encadena: el receptor actúa después de recibir. La primera fase pone a TODOS en "posiciones"; las siguientes sólo a quien se recoloca (o nada: siguen donde acabaron).
- Elementos: conos en las esquinas del espacio, porterías (grandes en la línea de fondo) y miniporterías con "sentido" = hacia dónde va el balón para marcar ("+x" si se marca atacando hacia x creciente), zonas y líneas que explican las reglas.
- Español de España, de entrenador a entrenador, frases cortas y concretas. Nada de relleno.`;

/* ------------------------------------------------------------------ */
/*  EL PLAN: TRES CAMINOS DISTINTOS ANTES DE DISEÑAR (25/12/2026)      */
/* ------------------------------------------------------------------ */

/**
 * Como el asistente del Athletic («Quiero atacar un bloque bajo» → por fuera,
 * tercer hombre entre líneas, asedio con presión tras pérdida): primero una
 * llamada corta decide TRES soluciones distintas al mismo problema, con su
 * porqué; después cada tarea se diseña sabiendo cuál le toca y cuáles son las
 * otras dos, así no salen tres variantes de la misma idea.
 */
export type IdeaPlan = { titulo: string; tipo: string; idea: string; porque: string; formato: string };
export type PlanPropuesta = { diagnostico: string; ideas: IdeaPlan[] };

export function validaPlan(crudo: unknown): PlanPropuesta | null {
  if (!esObjeto(crudo) || !Array.isArray(crudo.ideas)) return null;
  const ideas = crudo.ideas
    .filter(esObjeto)
    .map((i) => {
      const tipo = texto(i.tipo, 40);
      return {
        titulo: texto(i.titulo, 90),
        tipo: tipoDeLaCasa(tipo) || "Situación de Juego",
        idea: texto(i.idea, 320),
        porque: texto(i.porque, 260),
        formato: texto(i.formato, 60),
      };
    })
    .filter((i) => i.titulo && i.idea);
  if (ideas.length < 3) return null;
  return { diagnostico: texto(crudo.diagnostico, 420), ideas: ideas.slice(0, 3) };
}

export function encargoPlan(o: ObjetivosPro, contexto: ContextoCasa, pedido: string[]) {
  return `Eres el entrenador (licencia UEFA Pro) del Real Madrid Castilla, filial de élite en Primera Federación. Tu cuerpo técnico te dice qué quiere trabajar y tú, ANTES de diseñar nada, propones TRES caminos distintos para conseguirlo.

LO QUE SE PIDE
${pedido.length ? pedido.map((p) => `- ${p}`).join("\n") : "- Libre: lo más útil para este día del microciclo"}
${restriccionesEnTexto(o)
  .map((r) => `- ${r}`)
  .join("\n")}

${contextoEnTexto(contexto, { corto: true })}

CÓMO TIENEN QUE SER LOS TRES CAMINOS
- Tres SOLUCIONES distintas al mismo problema, no tres formatos de la misma idea: cada una ataca el problema por un mecanismo o una zona diferente (p. ej., para «atacar un bloque bajo»: 1) por los carriles exteriores con cambio de orientación y centro; 2) encontrar al tercer hombre entre líneas; 3) asedio al área con presión tras pérdida para volver a atacar).
- De menos a más transferencia al partido: la 1 repite mucho el comportamiento, la 3 es lo más parecido a competir. Tipos distintos entre sí.
- Cada una cabe en el día (${contexto.md}), en los disponibles (${contexto.campo} de campo + ${contexto.porteros} porteros)${contexto.perfilMd?.md === contexto.md ? ` y en la duración de una tarea de la casa ese día (~${contexto.perfilMd.minutosTarea}′)` : ""}${contexto.hoy?.md === contexto.md && contexto.hoy.tareas.length ? `, y completa lo ya planeado hoy sin repetirlo: ningún camino puede ser ${[...new Set(contexto.hoy.tareas.map((t) => t.tipo).filter(Boolean))].map((t) => `un «${t}»`).join(" ni ")} con el mismo contenido que ya tiene hoy` : ""}.
- Usa los tipos y el vocabulario de la casa (los de su registro), no nombres de manual.
- "titulo": como se diría en la pizarra, ≤ 9 palabras, empezando por el verbo («Atacar el bloque bajo por los carriles exteriores»).
- "idea": 1-2 frases con el formato, el espacio y la regla clave que provoca el comportamiento.
- "porque": UNA frase con el problema concreto que resuelve${contexto.usarRival && contexto.rivalScouting ? ", citando el rasgo del rival que explota" : ""}.
- "formato": p. ej. «10v10 + 2 porteros».
- "diagnostico": 2 frases de entrenador a entrenador: qué pide resolver lo que se quiere trabajar (y, si toca, cómo es el rival) y por qué estos tres caminos.
- Español de España, frases cortas, sin relleno.

SALIDA — SOLO este JSON, sin texto fuera ni \`\`\`:
{ "diagnostico": "…", "ideas": [ { "titulo": "…", "tipo": "uno de: ${TIPOS_PRO.join(" | ")}", "idea": "…", "porque": "…", "formato": "…" }, {…}, {…} ] }`;
}

/** El hueco de una tarea cuando ya hay plan: la idea que le toca y las otras dos, para no repetirlas. */
export function huecoDeIdea(plan: PlanPropuesta, i: number) {
  const idea = plan.ideas[i];
  const otras = plan.ideas.filter((_, k) => k !== i);
  return `TAREA ${i + 1} de 3 — DESARROLLA ESTE CAMINO (ya elegido con el cuerpo técnico):
«${idea.titulo}» (${idea.tipo}${idea.formato ? `, ${idea.formato}` : ""}): ${idea.idea}
Por qué: ${idea.porque}
Usa ese título (puedes pulirlo) y ese tipo. Las otras dos propuestas son «${otras[0]?.titulo ?? ""}» y «${otras[1]?.titulo ?? ""}»: la tuya NO puede parecerse a ellas; resuelve el problema por SU camino.
Referencia de complejidad para este hueco (manda el camino si no encaja): ${HUECOS_PROPUESTA[i].replace(/^TAREA \d de 3 — /, "")}`;
}

export function encargoPropuesta(o: ObjetivosPro, contexto: ContextoCasa, pedido: string[], hueco: string) {
  const fijado = restriccionesEnTexto(o);
  return `Eres el entrenador (licencia UEFA Pro) del Real Madrid Castilla, filial de élite en Primera Federación. Diseñas una tarea de entrenamiento para tu cuerpo técnico, con la metodología y el vocabulario de la casa.

LO QUE SE PIDE
${pedido.length ? pedido.map((p) => `- ${p}`).join("\n") : "- Libre: una tarea útil para este día del microciclo"}
${fijado.length ? `\nFIJADO POR EL ENTRENADOR (obligatorio):\n${fijado.map((r) => `- ${r}`).join("\n")}\n` : ""}
${hueco}

${contextoEnTexto(contexto)}

${OFICIO}

${FORMATO_TAREA}`;
}

export function encargoCambio(tarea: TareaPro, pedido: string, conversacion: { quien: string; texto: string }[], contexto: ContextoCasa | null) {
  const limpia: Partial<TareaPro> = { ...tarea };
  delete limpia.motor;
  delete limpia.id;
  delete limpia.version;
  return `Eres el entrenador (licencia UEFA Pro) del Real Madrid Castilla. Estás ajustando con tu cuerpo técnico esta tarea de entrenamiento (JSON):
${JSON.stringify(limpia)}

${conversacion.length ? `Lo hablado hasta ahora:\n${conversacion.slice(-6).map((m) => `${m.quien === "yo" ? "Entrenador" : "Tú"}: ${m.texto}`).join("\n")}\n` : ""}
EL ENTRENADOR PIDE AHORA: «${pedido}»

Devuelve la tarea COMPLETA con el cambio aplicado: cambia lo necesario y todo lo que arrastra (si cambian jugadores, espacio o reglas, ajusta m²/j, carga, puntuación, claves, fases y movimientos para que sigan siendo coherentes); lo demás, igual.

${contexto ? `${contextoEnTexto(contexto, { corto: true })}\n\n` : ""}${OFICIO}

SALIDA — SOLO este JSON, sin texto fuera:
{ "cambio": "una frase: qué has cambiado", "porque": "una frase: por qué así (efecto en el comportamiento o la carga)", "tarea": { …la tarea entera con el mismo formato… } }`;
}

/** El primer objeto JSON de una respuesta (con o sin ``` y con texto alrededor). */
export function extraeJson(textoCrudo: string): unknown {
  const t = textoCrudo.replace(/```(?:json)?/gi, "");
  const a = t.indexOf("{");
  if (a < 0) return null;
  /* Del primer «{» a su pareja, respetando cadenas. */
  let nivelLlaves = 0;
  let enCadena = false;
  let escape = false;
  for (let i = a; i < t.length; i++) {
    const c = t[i];
    if (enCadena) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') enCadena = true;
    else if (c === "{") nivelLlaves++;
    else if (c === "}") {
      nivelLlaves--;
      if (nivelLlaves === 0) {
        try {
          return JSON.parse(t.slice(a, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  ESQUEMA PARA GEMINI (la reserva)                                   */
/* ------------------------------------------------------------------ */

const S = (type: string, extra: object = {}) => ({ type, ...extra });
const LISTA_S = { type: "array", items: { type: "string" } };
const PUNTO_S = { type: "object", properties: { x: S("number"), y: S("number") }, required: ["x", "y"] };

export const TAREA_PRO_SCHEMA = {
  type: "object",
  properties: {
    titulo: S("string"),
    tipo: S("string", { enum: TIPOS_PRO }),
    fase: S("string", { enum: FASES_PRO }),
    md: S("string"),
    objetivoPrincipal: S("string"),
    objetivosSecundarios: LISTA_S,
    justificacion: S("string"),
    resumen: S("string"),
    porque: S("string"),
    principios: LISTA_S,
    espacio: { type: "object", properties: { x: S("number"), y: S("number"), largo: S("number"), ancho: S("number") }, required: ["x", "y", "largo", "ancho"] },
    series: S("integer"),
    minutos: S("number"),
    pausa: S("number"),
    pausaTipo: S("string", { enum: ["activa", "pasiva"] }),
    intensidad: S("integer"),
    carga: {
      type: "object",
      properties: {
        rpe: S("integer"),
        densidad: S("string", { enum: ["baja", "media", "alta"] }),
        distanciaMin: S("integer"),
        distanciaMax: S("integer"),
        hsr: S("string", { enum: ["baja", "media", "alta"] }),
        accDec: S("string", { enum: ["baja", "media", "alta"] }),
        nota: S("string"),
      },
      required: ["rpe", "densidad", "distanciaMin", "distanciaMax", "hsr", "accDec", "nota"],
    },
    organizacion: S("string"),
    reglas: LISTA_S,
    puntuacion: LISTA_S,
    progresiones: LISTA_S,
    regresiones: LISTA_S,
    claves: { type: "array", items: { type: "object", properties: { rol: S("string"), puntos: LISTA_S }, required: ["rol", "puntos"] } },
    errores: LISTA_S,
    corregir: LISTA_S,
    variantes: { type: "array", items: { type: "object", properties: { jugadores: S("string"), cambio: S("string") }, required: ["jugadores", "cambio"] } },
    portero: LISTA_S,
    material: LISTA_S,
    jugadores: {
      type: "array",
      items: {
        type: "object",
        properties: { id: S("string"), equipo: S("string", { enum: ["A", "B", "C"] }), portero: S("boolean"), dorsal: S("string"), nombre: S("string"), rol: S("string") },
        required: ["id", "equipo", "dorsal"],
      },
    },
    elementos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          tipo: S("string", { enum: ["cono", "miniporteria", "porteria", "zona", "linea", "texto"] }),
          x: S("number"),
          y: S("number"),
          sentido: S("string", { enum: ["+x", "-x", "+y", "-y"] }),
          largo: S("number"),
          ancho: S("number"),
          x1: S("number"),
          y1: S("number"),
          x2: S("number"),
          y2: S("number"),
          texto: S("string"),
          color: S("string", { enum: ["oro", "azul", "rojo", "blanco", "verde"] }),
        },
        required: ["tipo"],
      },
    },
    fases: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nombre: S("string"),
          texto: S("string"),
          duracion: S("number"),
          posiciones: { type: "array", items: { type: "object", properties: { id: S("string"), x: S("number"), y: S("number") }, required: ["id", "x", "y"] } },
          balon: { type: "object", properties: { jugador: S("string"), x: S("number"), y: S("number") } },
          acciones: {
            type: "array",
            items: {
              type: "object",
              properties: {
                tipo: S("string", { enum: TIPOS_ACCION }),
                jugador: S("string"),
                a: S("string"),
                hasta: PUNTO_S,
                inicio: S("number"),
                fin: S("number"),
                curva: S("number"),
              },
              required: ["tipo", "jugador", "inicio", "fin"],
            },
          },
        },
        required: ["nombre", "texto", "duracion", "posiciones", "acciones"],
      },
    },
  },
  required: ["titulo", "tipo", "fase", "md", "objetivoPrincipal", "objetivosSecundarios", "justificacion", "resumen", "porque", "espacio", "series", "minutos", "pausa", "intensidad", "carga", "organizacion", "reglas", "puntuacion", "progresiones", "regresiones", "claves", "errores", "corregir", "variantes", "portero", "material", "jugadores", "elementos", "fases"],
};

export const CAMBIO_PRO_SCHEMA = {
  type: "object",
  properties: { cambio: S("string"), porque: S("string"), tarea: TAREA_PRO_SCHEMA },
  required: ["cambio", "porque", "tarea"],
};

/** El plan de tres caminos (ver `encargoPlan`). */
export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    diagnostico: S("string"),
    ideas: {
      type: "array",
      items: {
        type: "object",
        properties: { titulo: S("string"), tipo: S("string", { enum: TIPOS_PRO }), idea: S("string"), porque: S("string"), formato: S("string") },
        required: ["titulo", "tipo", "idea", "porque", "formato"],
      },
    },
  },
  required: ["diagnostico", "ideas"],
};

/* ------------------------------------------------------------------ */
/*  DE LA PRIMERA VERSIÓN (el generador por reglas, último recurso)    */
/* ------------------------------------------------------------------ */

/**
 * Una tarea del generador por reglas (coordenadas dentro del espacio) pasada
 * al modelo nuevo: el espacio se coloca en el campo (junto a la portería si
 * es de área, si no en el centro) y cada fase se convierte en carreras y un
 * envío al final.
 */
export function deTareaVieja(v: TareaVieja, md = ""): TareaPro {
  const largo = Math.min(CAMPO.largo, v.largo);
  const ancho = Math.min(CAMPO.ancho, v.ancho);
  const ex = v.situacion === "area" ? CAMPO.largo - largo : (CAMPO.largo - largo) / 2;
  const ey = (CAMPO.ancho - ancho) / 2;
  const P = (p: { x: number; y: number }) => ({ x: r1(ex + p.x), y: r1(ey + p.y) });
  const jugadores: JugadorPro[] = v.fichas.map((f) => ({ id: f.id, equipo: f.equipo, ...(f.portero ? { portero: true } : {}), dorsal: f.rotulo }));
  const elementos: ElementoPro[] = [
    { tipo: "cono", ...P({ x: 0, y: 0 }) },
    { tipo: "cono", ...P({ x: largo, y: 0 }) },
    { tipo: "cono", ...P({ x: 0, y: ancho }) },
    { tipo: "cono", ...P({ x: largo, y: ancho }) },
  ];
  if (v.porterias >= 1) elementos.push({ tipo: "porteria", ...P({ x: largo, y: ancho / 2 }), sentido: "+x" });
  if (v.porterias >= 2) elementos.push({ tipo: "porteria", ...P({ x: 0, y: ancho / 2 }), sentido: "-x" });

  const fases: FasePro[] = v.fases.map((f, i) => {
    const acciones: AccionPro[] = [];
    for (const p of f.fin) {
      const a = f.inicio.find((q) => q.id === p.id);
      if (a && Math.hypot(a.x - p.x, a.y - p.y) > 0.8) acciones.push({ tipo: "carrera", jugador: p.id, hasta: P(p), inicio: 0.05, fin: 0.7 });
    }
    /* El balón: de quien lo tiene al principio a quien lo tiene al final. */
    const cerca = (b: { x: number; y: number }, lista: { id: string; x: number; y: number }[]) => lista.find((q) => Math.hypot(q.x - b.x, q.y - b.y) < 2.2)?.id;
    const saca = cerca(f.balon, f.inicio);
    const recibe = cerca(f.balonFin, f.fin);
    if (saca && recibe && saca !== recibe) acciones.push({ tipo: "pase", jugador: saca, a: recibe, inicio: 0.55, fin: 0.85 });
    else if (saca && !recibe) acciones.push({ tipo: "tiro", jugador: saca, hasta: P(f.balonFin), inicio: 0.6, fin: 0.9 });
    return {
      nombre: f.nombre,
      texto: f.texto,
      duracion: 5,
      posiciones: i === 0 ? f.inicio.map((p) => ({ id: p.id, ...P(p) })) : [],
      ...(i === 0 ? (saca ? { balon: { jugador: saca } } : { balon: P(f.balon) }) : {}),
      acciones,
    };
  });

  const t = validaTareaPro(
    {
      id: v.id,
      titulo: v.titulo,
      tipo: v.tipo,
      fase: v.fase,
      md,
      objetivoPrincipal: v.objetivos[0] ?? v.titulo,
      objetivosSecundarios: v.objetivos.slice(1),
      justificacion: v.descripcion,
      espacio: { x: ex, y: ey, largo, ancho },
      series: v.series,
      minutos: v.minutos,
      pausa: v.descanso,
      intensidad: Math.min(10, v.intensidad * 2),
      carga: { rpe: Math.min(10, v.intensidad * 2), densidad: "media", distanciaMin: 0, distanciaMax: 0, hsr: "media", accDec: "media", nota: "Generador propio: sin estimación de distancia." },
      organizacion: v.organizacion,
      reglas: v.reglas,
      puntuacion: [],
      progresiones: v.variantes,
      regresiones: [],
      claves: v.puntosClave.length ? [{ rol: "Todos", puntos: v.puntosClave }] : [],
      errores: v.errores,
      corregir: [],
      variantes: [],
      portero: [],
      material: [],
      jugadores,
      elementos,
      fases,
    },
    "reglas",
    v.id,
  );
  if (!t) throw new Error("tarea del generador no válida");
  return t;
}

/* ------------------------------------------------------------------ */
/*  A LA PIZARRA TÁCTICA                                               */
/* ------------------------------------------------------------------ */

const U = (p: PuntoM) => ({ x: r1(p.x * KX), y: r1(p.y) });

/**
 * La tarea como documento de la pizarra táctica: una escena por fase (con
 * los jugadores donde empiezan y sus acciones como flechas) y una última con
 * dónde acaban. Blancos = nuestros, petos = rival; los comodines van como
 * nuestros con «C». El espacio va como zona, las miniporterías como líneas.
 */
export function aDocPizarra(t: TareaPro, titulo = t.titulo): TacticsDoc {
  const calc = preparaFases(t);
  const escenaFichas = (pos: Record<string, PuntoM>, balon: PuntoM): TacticToken[] => [
    ...t.jugadores.map((j) => ({
      id: `tok-${j.id}`,
      kind: (j.equipo === "B" ? "away" : "home") as TacticToken["kind"],
      label: j.equipo === "C" ? `C${j.dorsal === "C" ? "" : j.dorsal}`.slice(0, 3) : j.dorsal,
      ...(j.nombre ? { nombre: j.nombre } : {}),
      ...(j.rol ? { posicion: j.rol } : {}),
      ...U(pos[j.id] ?? { x: 0, y: 0 }),
    })),
    { id: "tok-balon", kind: "ball", label: "", ...U(balon) },
    ...t.elementos.filter((e) => e.tipo === "cono").map((e, i) => ({ id: `tok-cono-${i}`, kind: "cone" as const, label: "", ...U(e as PuntoM) })),
  ];
  const fijas: TacticShape[] = [
    { id: "sh-espacio", tool: "zone", color: "#FFFFFF", width: 0.3, dash: "dashed", points: [U({ x: t.espacio.x, y: t.espacio.y }), U({ x: t.espacio.x + t.espacio.largo, y: t.espacio.y + t.espacio.ancho })] },
    ...t.elementos.flatMap((e, i): TacticShape[] => {
      if (e.tipo === "zona") return [{ id: `sh-z${i}`, tool: "zone", color: e.color === "rojo" ? "#F87171" : e.color === "azul" ? "#38BDF8" : e.color === "verde" ? "#34D399" : "#C8A96B", width: 0.3, dash: "dotted", points: [U(e), U({ x: e.x + e.largo, y: e.y + e.ancho })] }];
      if (e.tipo === "linea") return [{ id: `sh-l${i}`, tool: "line", color: "#FBBF24", width: 0.3, dash: "dashed", points: [U({ x: e.x1, y: e.y1 }), U({ x: e.x2, y: e.y2 })] }];
      if (e.tipo === "miniporteria") {
        const vertical = e.sentido === "+x" || e.sentido === "-x";
        const a = vertical ? { x: e.x, y: e.y - 1.5 } : { x: e.x - 1.5, y: e.y };
        const b = vertical ? { x: e.x, y: e.y + 1.5 } : { x: e.x + 1.5, y: e.y };
        return [{ id: `sh-m${i}`, tool: "line", color: "#FFFFFF", width: 0.85, dash: "solid", points: [U(a), U(b)] }];
      }
      if (e.tipo === "texto") return [{ id: `sh-t${i}`, tool: "text", color: "#FFFFFF", width: 0.3, text: e.texto, points: [U(e)] }];
      return [];
    }),
  ];
  const COLOR: Record<TipoAccion, string> = { pase: "#FFFFFF", "pase-aereo": "#FFFFFF", centro: "#FFFFFF", tiro: "#C8A96B", conduccion: "#34D399", regate: "#34D399", carrera: "#FBBF24", presion: "#F87171" };
  const scenes: TacticScene[] = calc.map((c, i) => ({
    id: `scene-tarea-${i}`,
    nombre: c.fase.nombre,
    ...(c.fase.texto ? { nota: c.fase.texto } : {}),
    tokens: escenaFichas(c.inicio, c.balonInicio.jugador ? c.inicio[c.balonInicio.jugador] : c.balonInicio.p),
    shapes: [
      ...fijas,
      ...c.acciones.map((a, k): TacticShape => {
        const puntos = trazo(a.g, 1, a.tipo === "conduccion" || a.tipo === "regate" ? 14 : 10).map(U);
        const quiebro = a.tipo === "conduccion" || a.tipo === "regate";
        return {
          id: `sh-a${i}-${k}`,
          tool: quiebro || (a.curva ?? 0) !== 0 ? "free" : "arrow",
          color: COLOR[a.tipo],
          width: a.tipo === "tiro" ? 0.85 : 0.5,
          dash: a.tipo === "carrera" || a.tipo === "presion" ? "dashed" : a.tipo === "pase-aereo" || a.tipo === "centro" ? "dotted" : "solid",
          points: quiebro ? ondula(puntos) : (a.curva ?? 0) !== 0 ? puntos : [puntos[0], puntos[puntos.length - 1]],
        };
      }),
    ],
  }));
  const ultima = calc[calc.length - 1];
  if (ultima) {
    scenes.push({ id: "scene-tarea-fin", nombre: "Cómo acaba", tokens: escenaFichas(ultima.fin, ultima.balonFin.jugador ? ultima.fin[ultima.balonFin.jugador] : ultima.balonFin.p), shapes: fijas });
  }
  /* El encuadre: medio campo si cabe entero en una mitad o en el último tercio. */
  const x0 = t.espacio.x;
  const x1 = t.espacio.x + t.espacio.largo;
  const crop: TacticsDoc["crop"] = x0 * KX >= 62 ? "final-third" : x1 * KX <= 52 ? "own-half" : "full";
  return { version: 1, titulo, crop, scenes, figuras: true };
}

/** Un trazo de conducción en zigzag suave (para que se lea como conducción en la pizarra). */
function ondula(puntos: { x: number; y: number }[]) {
  if (puntos.length < 3) return puntos;
  return puntos.map((p, i) => {
    if (i === 0 || i === puntos.length - 1) return p;
    const a = puntos[i - 1];
    const b = puntos[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const s = i % 2 ? 0.45 : -0.45;
    return { x: r1(p.x - (dy / l) * s), y: r1(p.y + (dx / l) * s) };
  });
}

/* ------------------------------------------------------------------ */
/*  DE LAS HOJAS AL CONTEXTO                                           */
/* ------------------------------------------------------------------ */

/** La plantilla (ya corregida por `cargaPlantilla`) con el foco individual de la hoja, por nombre. */
/** 25/12/2026: estados de la plantilla que no entrenan con el grupo. */
const NO_ENTRENA = /^(LESIONADO|PRIMER EQUIPO|SELECCI[OÓ]N|SANCIONADO)$/i;
/** Los que entrenan con matices (se le dice a la IA para que dosifique). */
const CON_MATIZ = /^(CONTROL DE CARGA|TOCADO|REINCORPORACI[OÓ]N)$/i;

/** Los de la plantilla que hoy no pueden entrenar con el grupo. */
export function ausentesDePlantilla(jugadores: { nombre: string; apodo?: string; esCastilla?: boolean; estado?: string; activo?: boolean }[]) {
  return jugadores
    .filter((j) => j.esCastilla !== false && j.activo !== false && (j.apodo || j.nombre) && NO_ENTRENA.test(String(j.estado ?? "").trim()))
    .map((j) => ({ nombre: j.apodo || j.nombre, estado: String(j.estado).trim() }));
}

/** Disponibles de hoy según la plantilla: de campo y porteros (null si no hay plantilla). */
export function disponiblesDePlantilla(jugadores: { nombre: string; posicion?: string; esCastilla?: boolean; estado?: string; activo?: boolean }[]) {
  const ok = jugadores.filter((j) => j.esCastilla !== false && j.activo !== false && j.nombre && !NO_ENTRENA.test(String(j.estado ?? "").trim()));
  if (!ok.length) return null;
  const porteros = ok.filter((j) => /portero|^por$|^pt$|^gk$/i.test(String(j.posicion ?? "").trim())).length;
  return { campo: ok.length - porteros, porteros };
}

export function plantillaParaContexto(
  jugadores: { nombre: string; apodo?: string; posicion?: string; dorsal?: number; esCastilla?: boolean; estado?: string; activo?: boolean }[],
  focos: Record<string, { conBalon?: string; sinBalon?: string }> = {},
): ContextoCasa["plantilla"] {
  return jugadores
    .filter((j) => j.esCastilla !== false && j.activo !== false && (j.apodo || j.nombre) && !NO_ENTRENA.test(String(j.estado ?? "").trim()))
    .map((j) => {
      const f = focos[sinTildes(j.nombre)] ?? focos[sinTildes(j.apodo ?? "")] ?? {};
      return {
        nombre: j.apodo || j.nombre,
        puesto: j.posicion ?? "",
        ...(j.dorsal ? { dorsal: j.dorsal } : {}),
        ...(f.conBalon ? { conBalon: recorta(f.conBalon, 160) } : {}),
        ...(f.sinBalon ? { sinBalon: recorta(f.sinBalon, 120) } : {}),
        ...(CON_MATIZ.test(String(j.estado ?? "").trim()) ? { estado: String(j.estado).trim() } : {}),
      };
    });
}

/** Los focos individuales de la hoja de la plantilla (columnas CON_BALON / SIN_BALON), por nombre sin tildes. */
export function focosDeLaHoja(filas: Record<string, string>[]) {
  const focos: Record<string, { conBalon?: string; sinBalon?: string }> = {};
  for (const f of filas) {
    if (String(f.ACTIVO).toUpperCase() !== "TRUE") continue;
    const util = (v?: string) => (v?.trim() && !/por definir/i.test(v) ? v.trim() : undefined);
    const foco = { conBalon: util(f.CON_BALON), sinBalon: util(f.SIN_BALON) };
    if (!foco.conBalon && !foco.sinBalon) continue;
    for (const n of [f.NOMBRE, f.APODO]) if (n?.trim()) focos[sinTildes(n.trim())] = foco;
  }
  return focos;
}

/** Los principios del modelo de juego (hoja del /game-model), activos y en orden. */
export function modeloParaContexto(filas: Record<string, string>[]): ContextoCasa["modelo"] {
  return filas
    .filter((f) => String(f.ACTIVO).toUpperCase() !== "FALSE" && f.PRINCIPIO?.trim())
    .map((f) => ({ fase: (f.FASE ?? "").trim(), bloque: (f.BLOQUE ?? "").trim(), apartado: (f.APARTADO ?? "").trim(), principio: f.PRINCIPIO.replace(/\s*\n\s*/g, " ").trim(), orden: Number(f.ORDEN) || 0 }))
    .map(({ fase, bloque, apartado, principio }) => ({ fase, bloque, apartado, principio }));
}

/** Los días que faltan de hoy (AAAA-MM-DD) a la fecha del partido. */
export function diasHasta(hoyIso: string, fechaIso: string) {
  const a = Date.parse(`${hoyIso.slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${fechaIso.slice(0, 10)}T12:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : null;
}
