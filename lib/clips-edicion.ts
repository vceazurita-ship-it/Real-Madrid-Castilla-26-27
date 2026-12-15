/**
 * EL VÍDEO POR CLIPS, EDITADO A MANO (29/11/2026).
 *
 * Petición del analista: «que cada clip que compone el vídeo completo pueda
 * quitarse o añadirse, acortarse o alargarse de manera independiente; que se
 * pueda pedir algún clip más y ofrezca varios de Opta para elegir», y sobre la
 * lupa: «las lupas no señalan al jugador correcto, fallan muchísimo; si en
 * algún vídeo no eres capaz, prefiero que no lo hagas y me pidas que yo te lo
 * indique». Vale para las dos secciones del laboratorio:
 *   - /laboratorio/jugadores-rival  (scripts/opta-clips-jugador.mjs)
 *   - /laboratorio/clips-propios    (scripts/opta-clips-castilla.mjs)
 *
 * Lo editado vive en su propio documento, uno por sección, sólo del
 * administrador (vetado en /api/docs; se lee y escribe por
 * /api/opta/clips-edicion). Una entrada por vídeo:
 *   - rival:    clave = playerId de Opta
 *   - castilla: clave = `<partido>|<playerId>`
 * Con edición, el montaje usa SU lista (en su orden, con sus segundos y la
 * marca del jugador) y no la que elige el script.
 *
 * LOS SEGUNDOS. `antes` y `despues` son los segundos de verdad del clip antes
 * y después del momento que da Opta para la acción (el de la foto). El punto
 * de la marca va en fracciones de la imagen 16:9 (0-1) y `t` en segundos
 * desde ese momento (0 = el instante de la foto).
 *
 * Módulo puro: lo usan la pantalla, la ruta y los scripts de Node (por
 * scripts/cargador-ts.cjs). Nada de React ni del servidor.
 */

export const CLAVE_EDICION_RIVAL = "opta:clips-jugador-edicion";
export const CLAVE_EDICION_CASTILLA = "opta:clips-castilla-edicion";
/**
 * LAS LISTAS DE HUDL DE LOS JUGADORES RIVALES (11/12/2026, el analista: «que
 * sea una subsección de Clips rival y que tenga la misma funcionalidad»). Cada
 * lista «RIVAL - JUGADOR» se monta en un vídeo (scripts/hudl-montaje.mjs) y se
 * edita con el mismo editor. Clave = id de la lista en Hudl. Cada clip es un
 * corte con `partido` = id del clip, `parte` 0 y `segundo` 0; `antes` y
 * `despues` cuentan desde la mitad del clip bajado (no se puede alargar más
 * allá de lo que dio Hudl: el montaje lo recorta a lo que hay).
 */
export const CLAVE_EDICION_HUDL = "hudl:clips-edicion";

export type SeccionClips = "rival" | "castilla" | "hudl";

export const CLAVE_EDICION: Record<SeccionClips, string> = { rival: CLAVE_EDICION_RIVAL, castilla: CLAVE_EDICION_CASTILLA, hudl: CLAVE_EDICION_HUDL };

/**
 * La medida del vídeo de cada jugador rival: 2 min es a lo que apunta la
 * selección automática de cortes (scripts/opta-clips-jugador.mjs). Ya NO es un
 * tope en el editor (01/12/2026, el analista: «quita el tope de 2 min, no pasa
 * nada porque sea un pelín más»): la pausa con lupa y el haz suman segundos.
 */
export const TOPE_RIVAL_SEGUNDOS = 120;
/** Carátula (3 s) + portada de fortalezas (5 s) del vídeo del rival. */
export const PORTADA_RIVAL = 8;
/** La carátula del club delante del vídeo de una lista de Hudl. */
export const PORTADA_HUDL = 3;
/** La carátula del vídeo completo de los nuestros. */
export const PORTADA_CASTILLA = 4;
/** Lo que dura el congelado con aro y nombre de un clip marcado (estilo de antes, sin la pausa del canal). */
export const CONGELADO = 1;
/**
 * LOS EFECTOS DEL VÍDEO DEL CANAL (01/12/2026, «3 DAVID SERRANO»). En un clip
 * marcado: pausa de 2 s (velo, caja con lupa que crece y franja con el rótulo)
 * y, antes, el haz de luz con 0,8 s a cámara lenta ×2 (0,8 s más). Los números
 * de verdad están en lib/efectos-video/valores.json (pausa.msLaboratorio,
 * haz.segundosLaboratorio, haz.lenta): si cambian allí, cambiar aquí.
 */
export const PAUSA_CANAL = 2;
export const LENTA_EXTRA = 0.8;
/** Los efectos apagados a mano en un clip (sólo se guarda lo apagado). */
export type EfectosCorte = { pausa?: false; haz?: false };
/** Lo que añade al clip su marca: congelado y cámara lenta. */
export function extraMarca(c: { punto?: PuntoJugador | null; efectos?: EfectosCorte }) {
  if (!c.punto) return 0;
  return (c.efectos?.pausa === false ? CONGELADO : PAUSA_CANAL) + (c.efectos?.haz === false ? 0 : LENTA_EXTRA);
}

/**
 * MARCAR EN CUALQUIER MOMENTO DEL CLIP (02/12/2026, el analista: «que el marcar
 * me deje en cualquier momento del clip»). El editor enseña el clip YA MONTADO,
 * que puede traer la marca de antes: el haz a cámara lenta ×2 (0,8 s del
 * partido que duran 1,6) y la pausa, puestos en el instante de esa marca. Esto
 * pasa del segundo que se ve en el clip montado a `t` (segundos del partido
 * desde la acción) y al revés. `extra` = lo que dura el clip montado de más
 * sobre antes + después: 0 sin marca; 1 o 2 (congelado o pausa) y 0,8 más con
 * el haz. `tMarca` = el `t` de la marca con la que se montó.
 */
export type MedidaMontada = { antes: number; despues: number; dura: number; marcado: boolean; tMarca?: number };

function tramosMarca(m: MedidaMontada) {
  const extra = m.marcado ? Math.max(0, m.dura - m.antes - m.despues) : 0;
  if (extra < 0.3) return null;
  const lenta = Math.abs(extra - (CONGELADO + LENTA_EXTRA)) < 0.1 || extra > PAUSA_CANAL + LENTA_EXTRA / 2 ? LENTA_EXTRA : 0;
  const marca = m.antes + (m.tMarca ?? 0);
  return { extra, lenta, pausa: extra - lenta, marca };
}

export function tDesdeVisto(visto: number, m: MedidaMontada) {
  const z = tramosMarca(m);
  if (!z) return visto - m.antes;
  const a0 = z.marca - z.lenta;
  let real: number;
  if (visto < a0) real = visto;
  else if (visto < a0 + 2 * z.lenta) real = a0 + (visto - a0) / 2;
  else if (visto < z.marca + z.lenta + z.pausa) real = z.marca;
  else real = visto - z.extra;
  return real - m.antes;
}

export function vistoDesdeT(t: number, m: MedidaMontada) {
  const real = m.antes + t;
  const z = tramosMarca(m);
  if (!z) return real;
  const a0 = z.marca - z.lenta;
  if (real < a0) return real;
  if (real < z.marca) return a0 + 2 * (real - a0);
  if (real === z.marca) return z.marca + z.lenta;
  return real + z.extra;
}

/** Topes razonables para acortar o alargar cada clip (segundos de verdad). */
export const LIMITES: Record<SeccionClips, { antes: [number, number]; despues: [number, number] }> = {
  /* 10/12/2026: los clips del rival llevan 4 s más antes y 6 s más después (scripts/opta-clips-jugador.mjs, MAS_ANTES/MAS_DESPUES): cabe hasta 20. */
  /*
  | 15/12/2026 (el analista: «el corte para reducir por delante o por detrás no
  | funciona perfecto»): el recorte no podía pasar de 1 s antes o después del
  | instante del clip, y en Hudl ese instante es la MITAD del clip: no se podía
  | quitar más de medio clip por ningún lado. Ahora `antes` o `despues` pueden
  | ser negativos (el clip empieza después del instante, o acaba antes); lo
  | único fijo es que quede al menos DURA_MINIMA (cambiaCorte).
  */
  rival: { antes: [-20, 20], despues: [-20, 20] },
  /* Los nuestros juntan acciones seguidas en un clip: el «después» llega más lejos. */
  castilla: { antes: [-20, 12], despues: [-12, 20] },
  /* Los de Hudl: desde la mitad del clip; más de lo que dio Hudl no hay (el montaje lo recorta). */
  hudl: { antes: [-30, 30], despues: [-30, 30] },
};
/** Lo menos que puede durar un clip recortado (segundos de verdad). */
export const DURA_MINIMA = 1;

/** El jugador señalado por el analista en la imagen del clip. */
export type PuntoJugador = { x: number; y: number; t: number };

export type CorteEditado = {
  /** `partido|parte|segundo`: lo que identifica al clip entre montajes. */
  clave: string;
  partido: string;
  parte: number;
  segundo: number;
  /** El tipo de evento de Opta (Pass, TakeOn…): lo pide /vod-url. */
  tipo: string;
  /** El capítulo (fortaleza o rasgo) en el rival; la categoría en los nuestros. */
  fortaleza?: string;
  titulo?: string;
  /** El rótulo: qué hace. */
  que: string;
  antes: number;
  despues: number;
  /** El día y el rival de ese partido (el montaje los necesita si el partido ya no está entre los últimos). */
  fecha?: string;
  rival?: string;
  /** Quitado del vídeo (se puede volver a poner). */
  fuera?: boolean;
  /** Elegido en «Pedir más clips»: se corta en el próximo montaje. */
  nuevo?: boolean;
  /** Dónde está el jugador; null o ausente = sin indicar. */
  punto?: PuntoJugador | null;
  /** El analista dice que en esa imagen no se le ve: sin marca, y no cuenta como pendiente. */
  sinJugador?: boolean;
  /** Efectos del vídeo del canal apagados en este clip (encendidos por defecto). */
  efectos?: EfectosCorte;
};

export type SubidaYoutube = { url: string; titulo: string; lista: string; en: string; aplazado?: boolean };

export type EdicionClips = {
  cortes: CorteEditado[];
  actualizado: string;
  /** «Volver a montar»: cuándo se pidió. El montaje responde en `montaje.pedidoEn` del documento del script. */
  pedidoEn?: string;
  /** La última subida a YouTube (sólo rival). */
  youtube?: SubidaYoutube;
};

export type DocEdicionClips = { jugadores: Record<string, EdicionClips> };

/** Lo que apunta el script en su documento tras montar una edición. */
export type MontajeHecho = { pedidoEn?: string; en: string; ok: boolean; texto?: string; marcados?: number };

/** Un candidato de Opta que no entró en el vídeo («Pedir más clips»). */
export type CandidatoClip = {
  clave: string;
  partido: string;
  parte: number;
  segundo: number;
  tipo: string;
  fortaleza?: string;
  titulo?: string;
  que: string;
  antes: number;
  despues: number;
  fecha?: string;
  rival?: string;
  xG?: number | null;
  xPV?: number | null;
  /** Por qué encaja: «Remate · xG 0,31 · su fortaleza (p88)». */
  porque: string;
};

export const claveCorte = (c: { partido: string; parte: number; segundo: number }) => `${c.partido}|${c.parte}|${c.segundo}`;

export const claveCastilla = (partido: string, playerId: string) => `${partido}|${playerId}`;

const num = (v: unknown, defecto: number) => (typeof v === "number" && Number.isFinite(v) ? v : defecto);

/** Redondea a medio segundo y lo deja dentro del tope. */
export function ajusta(valor: number, [min, max]: [number, number]) {
  /* A la décima (15/12/2026): el recorte sobre el vídeo marca donde se para, no de medio en medio segundo. */
  const decima = Math.round(valor * 10) / 10;
  return Math.min(max, Math.max(min, decima));
}

function limpiaPunto(p: unknown): PuntoJugador | null {
  if (!p || typeof p !== "object") return null;
  const { x, y, t } = p as Record<string, unknown>;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, t: Math.round(num(t, 0) * 100) / 100 };
}

/** Un corte tal como venga (del navegador o de un documento viejo), en la forma buena. */
/**
 * Que el clip dure al menos DURA_MINIMA sin salirse de los topes: cede el lado
 * que no se ha tocado y, si no le llega, el tocado. Y la marca del jugador,
 * dentro de lo que queda (si no, el montaje la pondría fuera del clip).
 */
function sujeta(c: CorteEditado, seccion: SeccionClips, tocado: "antes" | "despues") {
  const lim = LIMITES[seccion];
  c.antes = ajusta(c.antes, lim.antes);
  c.despues = ajusta(c.despues, lim.despues);
  if (c.antes + c.despues < DURA_MINIMA) {
    const otro = tocado === "antes" ? "despues" : "antes";
    c[otro] = ajusta(Math.ceil((DURA_MINIMA - c[tocado]) * 10) / 10, lim[otro]);
    if (c.antes + c.despues < DURA_MINIMA) c[tocado] = ajusta(Math.ceil((DURA_MINIMA - c[otro]) * 10) / 10, lim[tocado]);
  }
  if (c.punto) {
    const t = Math.min(c.despues - 0.2, Math.max(-c.antes + 0.2, c.punto.t));
    if (t !== c.punto.t) c.punto = { ...c.punto, t: Math.round(t * 100) / 100 };
  }
  return c;
}

export function limpiaCorte(crudo: unknown, seccion: SeccionClips): CorteEditado | null {
  if (!crudo || typeof crudo !== "object") return null;
  const c = crudo as Record<string, unknown>;
  const partido = String(c.partido ?? "").trim();
  const parte = Number(c.parte);
  const segundo = Number(c.segundo);
  if (!partido || !Number.isFinite(parte) || !Number.isFinite(segundo)) return null;
  const punto = limpiaPunto(c.punto);
  const ef = (c.efectos && typeof c.efectos === "object" ? c.efectos : {}) as Record<string, unknown>;
  const efectos: EfectosCorte = { ...(ef.pausa === false ? { pausa: false as const } : {}), ...(ef.haz === false ? { haz: false as const } : {}) };
  return sujeta({
    clave: claveCorte({ partido, parte, segundo }),
    partido,
    parte,
    segundo,
    tipo: String(c.tipo ?? "Pass"),
    ...(c.fortaleza ? { fortaleza: String(c.fortaleza) } : {}),
    ...(c.titulo ? { titulo: String(c.titulo).slice(0, 80) } : {}),
    que: String(c.que ?? "").slice(0, 120),
    antes: num(c.antes, 4),
    despues: num(c.despues, 3),
    ...(/^\d{4}-\d{2}-\d{2}$/.test(String(c.fecha ?? "")) ? { fecha: String(c.fecha) } : {}),
    ...(c.rival ? { rival: String(c.rival).slice(0, 60) } : {}),
    ...(c.fuera ? { fuera: true } : {}),
    ...(c.nuevo ? { nuevo: true } : {}),
    ...(punto ? { punto } : {}),
    ...(c.sinJugador && !punto ? { sinJugador: true } : {}),
    ...(Object.keys(efectos).length ? { efectos } : {}),
  }, seccion, "antes");
}

export function normalizaEdicion(crudo: unknown, seccion: SeccionClips): EdicionClips | null {
  if (!crudo || typeof crudo !== "object") return null;
  const e = crudo as Record<string, unknown>;
  const vistos = new Set<string>();
  const cortes = (Array.isArray(e.cortes) ? e.cortes : [])
    .map((c) => limpiaCorte(c, seccion))
    .filter((c): c is CorteEditado => Boolean(c))
    .filter((c) => (vistos.has(c.clave) ? false : (vistos.add(c.clave), true)));
  const yt = e.youtube && typeof e.youtube === "object" ? (e.youtube as SubidaYoutube) : undefined;
  return {
    cortes,
    actualizado: typeof e.actualizado === "string" ? e.actualizado : "",
    ...(typeof e.pedidoEn === "string" ? { pedidoEn: e.pedidoEn } : {}),
    ...(yt && typeof yt.titulo === "string" ? { youtube: yt } : {}),
  };
}

export function normalizaDocEdicion(crudo: unknown, seccion: SeccionClips): DocEdicionClips {
  const d = (crudo && typeof crudo === "object" ? crudo : {}) as { jugadores?: Record<string, unknown> };
  const jugadores: Record<string, EdicionClips> = {};
  for (const [k, v] of Object.entries(d.jugadores && typeof d.jugadores === "object" ? d.jugadores : {})) {
    const e = normalizaEdicion(v, seccion);
    if (e) jugadores[k] = e;
  }
  return { jugadores };
}

/**
 * Lo que se ve en el editor: la edición si la hay (manda ella: orden, segundos,
 * quitados y marcas) y, detrás, lo del montaje que la edición no tenga. Sin
 * edición, los cortes del montaje tal cual.
 */
export function listaDeTrabajo(base: CorteEditado[], edicion?: EdicionClips | null): CorteEditado[] {
  if (!edicion?.cortes.length) return base.map((c) => ({ ...c }));
  const enEdicion = new Set(edicion.cortes.map((c) => c.clave));
  return [...edicion.cortes.map((c) => ({ ...c })), ...base.filter((c) => !enEdicion.has(c.clave)).map((c) => ({ ...c }))];
}

/** Los que entran en el vídeo, en su orden. */
export const enVideo = (lista: CorteEditado[]) => lista.filter((c) => !c.fuera);

/** Los que esperan a que el analista diga dónde está el jugador. */
export const faltaMarcar = (lista: CorteEditado[]) => enVideo(lista).filter((c) => !c.punto && !c.sinJugador);

/** Lo que durará el vídeo: portada, cada clip y lo que añade la marca (pausa y cámara lenta) de cada clip marcado. */
export function duracionPrevista(lista: CorteEditado[], portada: number) {
  return Math.round((portada + enVideo(lista).reduce((s, c) => s + c.antes + c.despues + extraMarca(c), 0)) * 10) / 10;
}

/** Lo que pasa de los 2 min de referencia (sólo el del rival). Informativo. */
export function sobraDelTope(lista: CorteEditado[], seccion: SeccionClips) {
  if (seccion !== "rival") return 0;
  return Math.max(0, Math.round((duracionPrevista(lista, PORTADA_RIVAL) - TOPE_RIVAL_SEGUNDOS) * 10) / 10);
}
/** Ya no bloquea nada: el editor sólo lo enseña como dato (01/12/2026). */

export function cambiaCorte(lista: CorteEditado[], clave: string, cambio: Partial<CorteEditado>, seccion: SeccionClips): CorteEditado[] {
  return lista.map((c) => {
    if (c.clave !== clave) return c;
    const nuevo: CorteEditado = { ...c, ...cambio };
    /* Lo tocado manda: con los dos (el recorte del modal), el inicio. */
    sujeta(nuevo, seccion, cambio.despues != null && cambio.antes == null ? "despues" : "antes");
    if (!nuevo.fuera) delete nuevo.fuera;
    if (nuevo.punto) delete nuevo.sinJugador;
    if (!nuevo.punto) delete nuevo.punto;
    if (!nuevo.sinJugador) delete nuevo.sinJugador;
    if (nuevo.efectos) {
      const ef: EfectosCorte = { ...(nuevo.efectos.pausa === false ? { pausa: false as const } : {}), ...(nuevo.efectos.haz === false ? { haz: false as const } : {}) };
      if (Object.keys(ef).length) nuevo.efectos = ef;
      else delete nuevo.efectos;
    }
    return nuevo;
  });
}

/** Sube (-1) o baja (+1) un clip un puesto. */
export function mueve(lista: CorteEditado[], clave: string, paso: -1 | 1): CorteEditado[] {
  const i = lista.findIndex((c) => c.clave === clave);
  const j = i + paso;
  if (i < 0 || j < 0 || j >= lista.length) return lista;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}

/** Los elegidos de «Pedir más clips», al final y marcados como nuevos. */
export function anadeCandidatos(lista: CorteEditado[], elegidos: CandidatoClip[], seccion: SeccionClips): CorteEditado[] {
  const ya = new Set(lista.map((c) => c.clave));
  const nuevos = elegidos
    .filter((c) => !ya.has(c.clave))
    .map((c) => limpiaCorte({ ...c, nuevo: true }, seccion))
    .filter((c): c is CorteEditado => Boolean(c));
  return [...lista, ...nuevos];
}

/** Los candidatos que todavía no están en la lista. */
export const candidatosLibres = (candidatos: CandidatoClip[] | undefined, lista: CorteEditado[]) => {
  const ya = new Set(lista.map((c) => c.clave));
  return (candidatos ?? []).filter((c) => !ya.has(c.clave));
};

/**
 * La firma de lo que se va a montar: si no cambia, no se vuelve a montar. Va
 * todo lo que cambia el vídeo (orden, segundos, marca y, desde el 30/11/2026,
 * el capítulo y el rótulo que se pintan en cada clip), nada de lo demás.
 */
export function firmaEdicion(lista: CorteEditado[]) {
  return enVideo(lista)
    .map((c) => `${c.clave}:${c.antes}:${c.despues}:${c.punto ? `${c.punto.x},${c.punto.y},${c.punto.t}` : c.sinJugador ? "no" : "-"}:${c.titulo ?? ""}:${c.que}${firmaEfectos(c)}`)
    .join(";");
}

/**
 * Los efectos en la firma de un clip marcado: «:canal» (con lo apagado) para
 * que los vídeos montados con el estilo de antes se rehagan con el del canal
 * la próxima vez que se pidan. Sin marca no hay efectos que firmar.
 */
export function firmaEfectos(c: { punto?: PuntoJugador | null; efectos?: EfectosCorte }) {
  if (!c.punto) return "";
  return `:canal${c.efectos?.pausa === false ? "-sp" : ""}${c.efectos?.haz === false ? "-sh" : ""}`;
}

/** Hay un «Volver a montar» sin atender. */
export function montajePendiente(edicion: EdicionClips | null | undefined, montaje: MontajeHecho | null | undefined) {
  if (!edicion?.pedidoEn) return false;
  return !montaje?.pedidoEn || Date.parse(montaje.pedidoEn) < Date.parse(edicion.pedidoEn);
}

/** Lo que dice el editor de lo que falta por marcar. */
export function textoFaltaMarcar(n: number) {
  if (!n) return "";
  return n === 1 ? "Te falta indicar al jugador en 1 clip" : `Te falta indicar al jugador en ${n} clips`;
}

/** «1:05» */
export const reloj = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
