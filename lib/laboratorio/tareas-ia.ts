/**
 * CREADOR DE TAREAS CON IA (24/12/2026).
 *
 * Petición del analista a partir de dos publicaciones de @ibonlanda
 * (responsable de analistas de cantera del Athletic): «Yo: quiero atacar un
 * bloque bajo. La IA: aquí tienes 3 ejercicios… Elijo uno, ajusto detalles y
 * listo» y «¿Y si pudieras hablar con tus ejercicios?».
 *
 * Aquí vive todo lo que no es pantalla, y lo usan a la vez el servidor
 * (`app/api/laboratorio/tareas-ia`) y el navegador:
 *
 * - **El modelo de una tarea** y su validación (`validaTarea`): la salida de
 *   Gemini NUNCA se pinta sin pasar por aquí (forma y rangos).
 * - **El generador por reglas** (`proponePorReglas`): nueve moldes de tarea
 *   (rondo, juego de posición, atacar bloque bajo, oleadas, asedio, salida,
 *   finalización, partido reducido, defensa del área) que se ajustan a los
 *   objetivos elegidos. Es la reserva cuando la cuota gratis de Gemini da 429.
 * - **Los cambios por palabras clave** (`aplicaCambioPorReglas`): comodín,
 *   más/menos jugadores, espacio, toques, series y minutos, porteros…
 * - **Los esquemas y las instrucciones** para Gemini.
 *
 * Convención del campo: metros dentro del espacio de la tarea; x de 0 a
 * `largo` (los blancos, equipo A, atacan hacia x = largo), y de 0 a `ancho`.
 */

/* ------------------------------------------------------------------ */
/*  MODELO                                                             */
/* ------------------------------------------------------------------ */

export type Equipo = "A" | "B" | "C";
export type Punto = { x: number; y: number };
export type PosFicha = { id: string; x: number; y: number };

export type Ficha = {
  id: string;
  /** A = blancos (los nuestros, atacan hacia la derecha), B = azules, C = comodín. */
  equipo: Equipo;
  portero?: boolean;
  /** Lo que se lee en la ficha (dorsal, «C», «P»). */
  rotulo: string;
};

export type FaseTarea = {
  nombre: string;
  texto: string;
  /** Dónde está cada ficha al empezar la fase… */
  inicio: PosFicha[];
  /** …y adónde llega al acabarla. */
  fin: PosFicha[];
  balon: Punto;
  balonFin: Punto;
};

export type Motor = "gemini" | "reglas";
export type Situacion = "centro" | "area";
export type Zonas = "ninguna" | "carriles" | "tercios" | "mitad";

export type Tarea = {
  id: string;
  titulo: string;
  /** Vocabulario de la hoja de registro (`TIPOS_TAREA`). */
  tipo: string;
  /** Vocabulario de la hoja de registro (`FASES`). */
  fase: string;
  objetivos: string[];
  jugadoresA: number;
  jugadoresB: number;
  comodines: number;
  porteros: number;
  /** Porterías grandes: 0, 1 (en x = largo) o 2. */
  porterias: number;
  situacion: Situacion;
  zonas: Zonas;
  largo: number;
  ancho: number;
  series: number;
  /** Minutos de cada serie. */
  minutos: number;
  /** Minutos de descanso entre series. */
  descanso: number;
  /** 1-5, como la columna «Intensidad (1-5)» de la hoja. */
  intensidad: number;
  descripcion: string;
  organizacion: string;
  reglas: string[];
  puntosClave: string[];
  variantes: string[];
  errores: string[];
  fichas: Ficha[];
  fases: FaseTarea[];
  motor: Motor;
};

export const LIMITES = {
  jugadores: [1, 11],
  comodines: [0, 6],
  porteros: [0, 2],
  porterias: [0, 2],
  largo: [10, 100],
  ancho: [8, 68],
  series: [1, 10],
  minutos: [0.5, 30],
  descanso: [0, 10],
  intensidad: [1, 5],
  fases: [1, 5],
  fichas: 30,
} as const;

export const TIPOS_TAREA_IA = [
  "Rondo",
  "Rondo Complejo",
  "Juego de Posesión",
  "Juego Posicional",
  "Oleadas",
  "Partido Condicionado",
  "Situación de Juego",
  "Finalizaciones",
  "Ataque - Defensa",
  "Tarea Integrada",
  "Analítica",
];

export const FASES_IA = ["Ofensiva", "Defensiva", "Tr Ofensiva", "Tr Defensiva", "Global"];

/* ------------------------------------------------------------------ */
/*  CUENTAS DE LA FICHA                                                */
/* ------------------------------------------------------------------ */

const r1 = (n: number) => Math.round(n * 10) / 10;
const limita = (n: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, n));

/** Jugadores de campo (sin porteros), los que reparten el espacio. */
export const jugadoresDeCampo = (t: Pick<Tarea, "fichas">) => t.fichas.filter((f) => !f.portero).length;

/** m² por jugador de campo: largo × ancho entre los que no son porteros. */
export const m2PorJugador = (t: Pick<Tarea, "fichas" | "largo" | "ancho">) =>
  Math.round((t.largo * t.ancho) / Math.max(1, jugadoresDeCampo(t)));

/** «7v7+3+2P». */
export function formato(t: Pick<Tarea, "jugadoresA" | "jugadoresB" | "comodines" | "porteros">) {
  return `${t.jugadoresA}v${t.jugadoresB}${t.comodines ? `+${t.comodines}` : ""}${t.porteros ? ` +${t.porteros === 1 ? "P" : `${t.porteros}P`}` : ""}`;
}

/** «4 × 5′», con medios minutos como «1′30″». */
export function minutosTexto(m: number) {
  const enteros = Math.floor(m);
  const segundos = Math.round((m - enteros) * 60);
  return segundos ? `${enteros}′${segundos}″` : `${enteros}′`;
}

export const tiempoTotal = (t: Pick<Tarea, "series" | "minutos" | "descanso">) =>
  r1(t.series * t.minutos + Math.max(0, t.series - 1) * t.descanso);

/** La fila para la hoja de registro (cabecera + valores, con tabuladores). */
export function filaParaMicrociclo(t: Tarea) {
  const cabecera = ["Tipo Tarea", "Fase", "Formato", "Nº Jugadores", "Espacio", "Contenido Principal", "Contenido Secundario", "Tiempo", "Intensidad (1-5)", "NºComodines", "Observaciones"];
  const valores = [
    t.tipo,
    t.fase,
    formato(t),
    String(t.fichas.length),
    `${t.largo}x${t.ancho}`,
    t.objetivos[0] ?? t.titulo,
    t.objetivos[1] ?? "",
    String(Math.round(t.series * t.minutos)),
    String(t.intensidad),
    String(t.comodines),
    `${t.titulo}. ${t.series}x${minutosTexto(t.minutos)}, desc. ${minutosTexto(t.descanso)}. ${t.reglas.join(" · ")}`.replace(/[\t\n]+/g, " "),
  ];
  return `${cabecera.join("\t")}\n${valores.join("\t")}`;
}

/* ------------------------------------------------------------------ */
/*  VALIDACIÓN                                                         */
/* ------------------------------------------------------------------ */

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const texto = (v: unknown, tope = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, tope) : "");
const numero = (v: unknown, def: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) ? n : def;
};
const lista = (v: unknown, tope = 8) =>
  (Array.isArray(v) ? v : [])
    .map((x) => texto(x, 240))
    .filter(Boolean)
    .slice(0, tope);

function punto(v: unknown, def: Punto, largo: number, ancho: number): Punto {
  if (!esObjeto(v)) return def;
  return {
    x: r1(limita(numero(v.x, def.x), [-4, largo + 4])),
    y: r1(limita(numero(v.y, def.y), [-4, ancho + 4])),
  };
}

/** Posición por defecto de una ficha que no la trae (blancos a la izquierda, azules a la derecha). */
function colocaPorDefecto(fichas: Ficha[], largo: number, ancho: number): Record<string, Punto> {
  const pos: Record<string, Punto> = {};
  const grupo = (eq: Equipo) => fichas.filter((f) => f.equipo === eq && !f.portero).map((f) => f.id);
  Object.assign(pos, reparte(grupo("A"), { x0: largo * 0.08, x1: largo * 0.48, y0: ancho * 0.1, y1: ancho * 0.9 }));
  Object.assign(pos, reparte(grupo("B"), { x0: largo * 0.52, x1: largo * 0.92, y0: ancho * 0.1, y1: ancho * 0.9 }));
  Object.assign(pos, reparte(grupo("C"), { x0: largo * 0.45, x1: largo * 0.55, y0: ancho * 0.15, y1: ancho * 0.85 }));
  for (const f of fichas.filter((f) => f.portero)) pos[f.id] = { x: f.equipo === "A" ? 0.8 : largo - 0.8, y: ancho / 2 };
  return pos;
}

/**
 * La salida de la IA (o lo guardado en el aparato) convertida en una tarea
 * que se puede pintar. Recorta textos, encaja cada número en su rango, rehace
 * las cuentas desde las fichas y rellena la posición que falte con la de la
 * fase anterior. Devuelve `null` si no se parece a una tarea.
 */
export function validaTarea(crudo: unknown, motor: Motor, idPorDefecto = "tarea"): Tarea | null {
  if (!esObjeto(crudo)) return null;

  const titulo = texto(crudo.titulo, 120);
  if (!titulo) return null;

  const largo = Math.round(limita(numero(crudo.largo, 40), LIMITES.largo));
  const ancho = Math.round(limita(numero(crudo.ancho, 30), LIMITES.ancho));

  /* Fichas: ids únicos, equipo válido, como mucho 30. */
  const vistos = new Set<string>();
  const fichas: Ficha[] = [];
  for (const f of Array.isArray(crudo.fichas) ? crudo.fichas : []) {
    if (!esObjeto(f)) continue;
    const id = texto(f.id, 12);
    const equipo = f.equipo === "A" || f.equipo === "B" || f.equipo === "C" ? f.equipo : null;
    if (!id || !equipo || vistos.has(id)) continue;
    vistos.add(id);
    fichas.push({ id, equipo, portero: f.portero === true && equipo !== "C", rotulo: texto(f.rotulo, 3) || id.replace(/^[A-Z]/, "").slice(0, 3) || equipo });
    if (fichas.length >= LIMITES.fichas) break;
  }
  if (!fichas.some((f) => f.equipo === "A") || !fichas.some((f) => f.equipo === "B")) return null;

  const defecto = colocaPorDefecto(fichas, largo, ancho);

  /* Fases: cada ficha con su inicio y su fin; lo que falte, de la fase anterior. */
  const crudas = (Array.isArray(crudo.fases) ? crudo.fases : []).filter(esObjeto).slice(0, LIMITES.fases[1]);
  if (!crudas.length) return null;

  const fases: FaseTarea[] = [];
  let previo: Record<string, Punto> = defecto;
  let balonPrevio: Punto = { x: largo * 0.3, y: ancho / 2 };

  for (const [i, f] of crudas.entries()) {
    const mapa = (v: unknown, base: Record<string, Punto>) => {
      const leidas: Record<string, Punto> = {};
      for (const p of Array.isArray(v) ? v : []) {
        if (!esObjeto(p)) continue;
        const id = texto(p.id, 12);
        if (vistos.has(id)) leidas[id] = punto(p, base[id] ?? defecto[id], largo, ancho);
      }
      return fichas.map((ficha) => ({ id: ficha.id, ...(leidas[ficha.id] ?? base[ficha.id] ?? defecto[ficha.id]) }));
    };
    const inicio = mapa(f.inicio, previo);
    const inicioMapa = Object.fromEntries(inicio.map((p) => [p.id, { x: p.x, y: p.y }]));
    const fin = mapa(f.fin, inicioMapa);
    const balon = punto(f.balon, balonPrevio, largo, ancho);
    const balonFin = punto(f.balonFin, balon, largo, ancho);
    fases.push({ nombre: texto(f.nombre, 60) || `Fase ${i + 1}`, texto: texto(f.texto, 280), inicio, fin, balon, balonFin });
    previo = Object.fromEntries(fin.map((p) => [p.id, { x: p.x, y: p.y }]));
    balonPrevio = balonFin;
  }

  const cuenta = (eq: Equipo) => fichas.filter((f) => f.equipo === eq && !f.portero).length;
  const tipo = texto(crudo.tipo, 40);
  const fase = texto(crudo.fase, 30);
  const situacion: Situacion = crudo.situacion === "area" ? "area" : "centro";
  const zonas: Zonas = crudo.zonas === "carriles" || crudo.zonas === "tercios" || crudo.zonas === "mitad" ? crudo.zonas : "ninguna";

  return {
    id: texto(crudo.id, 60) || idPorDefecto,
    titulo,
    tipo: TIPOS_TAREA_IA.includes(tipo) ? tipo : "Situación de Juego",
    fase: FASES_IA.includes(fase) ? fase : "Global",
    objetivos: lista(crudo.objetivos, 6),
    jugadoresA: limita(cuenta("A"), LIMITES.jugadores),
    jugadoresB: limita(cuenta("B"), LIMITES.jugadores),
    comodines: cuenta("C"),
    porteros: fichas.filter((f) => f.portero).length,
    porterias: Math.round(limita(numero(crudo.porterias, 0), LIMITES.porterias)),
    situacion,
    zonas,
    largo,
    ancho,
    series: Math.round(limita(numero(crudo.series, 4), LIMITES.series)),
    minutos: Math.round(limita(numero(crudo.minutos, 4), LIMITES.minutos) * 2) / 2,
    descanso: Math.round(limita(numero(crudo.descanso, 1.5), LIMITES.descanso) * 2) / 2,
    intensidad: Math.round(limita(numero(crudo.intensidad, 3), LIMITES.intensidad)),
    descripcion: texto(crudo.descripcion, 600),
    organizacion: texto(crudo.organizacion, 600),
    reglas: lista(crudo.reglas),
    puntosClave: lista(crudo.puntosClave),
    variantes: lista(crudo.variantes),
    errores: lista(crudo.errores),
    fichas,
    fases,
    motor,
  };
}

/* ------------------------------------------------------------------ */
/*  GEOMETRÍA DE LOS MOLDES                                            */
/* ------------------------------------------------------------------ */

type Zona = { x0: number; x1: number; y0: number; y1: number };

/** Reparte ids en columnas de hasta cuatro, al tresbolillo, dentro de una zona. */
function reparte(ids: string[], z: Zona): Record<string, Punto> {
  const pos: Record<string, Punto> = {};
  if (!ids.length) return pos;
  const columnas = Math.ceil(ids.length / 4);
  const porColumna = Math.ceil(ids.length / columnas);
  ids.forEach((id, i) => {
    const c = Math.floor(i / porColumna);
    const enEsta = Math.min(porColumna, ids.length - c * porColumna);
    const j = i - c * porColumna;
    const x = z.x0 + ((c + 0.5) * (z.x1 - z.x0)) / columnas;
    const salto = c % 2 ? ((z.y1 - z.y0) / enEsta) * 0.18 : 0;
    const y = z.y0 + ((j + 0.5) * (z.y1 - z.y0)) / enEsta + salto;
    pos[id] = { x: r1(x), y: r1(y) };
  });
  return pos;
}

/** En corro, alrededor de un centro. */
function corro(ids: string[], cx: number, cy: number, rx: number, ry: number, giro = 0): Record<string, Punto> {
  const pos: Record<string, Punto> = {};
  ids.forEach((id, i) => {
    const a = giro + (i / ids.length) * Math.PI * 2;
    pos[id] = { x: r1(cx + Math.cos(a) * rx), y: r1(cy + Math.sin(a) * ry) };
  });
  return pos;
}

type Params = {
  jugadoresA: number;
  jugadoresB: number;
  comodines: number;
  porteros: number;
  porterias: number;
  largo: number;
  ancho: number;
  series: number;
  minutos: number;
  descanso: number;
  intensidad: number;
};

type Ids = {
  A: (i: number) => string;
  B: (i: number) => string;
  C: (i: number) => string | null;
  a: string[];
  b: string[];
  c: string[];
  PA: string | null;
  PB: string | null;
};

type Paso = {
  nombre: string;
  texto: string;
  /** Adónde va el balón al acabar la fase: una ficha (su posición final) o un punto. */
  balonA: string | Punto;
  /** Carreras de la fase: posición final de cada ficha que se mueve. */
  mueve?: Record<string, Punto>;
  /** Qué equipo bascula hacia el balón (por defecto los azules). */
  presiona?: Equipo;
};

type Textos = Pick<Tarea, "descripcion" | "organizacion" | "reglas" | "puntosClave" | "variantes" | "errores">;

type Molde = {
  clave: string;
  /** Para el chip «Tipo de tarea». */
  familia: "rondo" | "posicion" | "oleadas" | "condicionado" | "finalizacion";
  tipo: string;
  fase: string;
  etiquetas: string[];
  base: Params;
  situacion: Situacion;
  zonas: Zonas;
  titulo: string;
  objetivos: string[];
  textos: (p: Params) => Textos;
  coloca: (p: Params, ids: Ids) => Record<string, Punto>;
  guion: (p: Params, ids: Ids) => Paso[];
  /** Con quién empieza el balón. */
  saca: (ids: Ids) => string;
  /** Con un solo portero, de quién es (por defecto, de los azules). */
  porteroSolo?: "A" | "B";
};

function construyeFichas(p: Params, porteroSolo: "A" | "B" = "B"): { fichas: Ficha[]; ids: Ids } {
  const fichas: Ficha[] = [];
  const a = Array.from({ length: p.jugadoresA }, (_, i) => `A${i + 1}`);
  const b = Array.from({ length: p.jugadoresB }, (_, i) => `B${i + 1}`);
  const c = Array.from({ length: p.comodines }, (_, i) => `C${i + 1}`);
  a.forEach((id, i) => fichas.push({ id, equipo: "A", rotulo: String(i + 2) }));
  b.forEach((id, i) => fichas.push({ id, equipo: "B", rotulo: String(i + 2) }));
  c.forEach((id) => fichas.push({ id, equipo: "C", rotulo: "C" }));
  /* Un portero: el de los azules (defienden la portería de x = largo). Dos: uno por equipo. */
  const PB = p.porteros >= 2 || (p.porteros === 1 && porteroSolo === "B") ? "PB" : null;
  const PA = p.porteros >= 2 || (p.porteros === 1 && porteroSolo === "A") ? "PA" : null;
  if (PA) fichas.push({ id: PA, equipo: "A", portero: true, rotulo: "1" });
  if (PB) fichas.push({ id: PB, equipo: "B", portero: true, rotulo: "1" });
  const modulo = (arr: string[]) => (i: number) => arr[(i - 1) % arr.length];
  return { fichas, ids: { A: modulo(a), B: modulo(b), C: (i) => (c.length ? c[(i - 1) % c.length] : null), a, b, c, PA, PB } };
}

/** Las fases a partir del guion: cada una empieza donde acabó la anterior; el equipo que presiona bascula. */
function construyeFases(m: Molde, p: Params, fichas: Ficha[], ids: Ids): FaseTarea[] {
  let pos = { ...colocaPorDefecto(fichas, p.largo, p.ancho), ...m.coloca(p, ids) };
  if (ids.PA) pos[ids.PA] = { x: 0.8, y: p.ancho / 2 };
  if (ids.PB) pos[ids.PB] = { x: p.largo - 0.8, y: p.ancho / 2 };
  let balon: Punto = { ...pos[m.saca(ids)] };
  const fases: FaseTarea[] = [];

  for (const paso of m.guion(p, ids)) {
    const fin: Record<string, Punto> = { ...pos };
    for (const [id, destino] of Object.entries(paso.mueve ?? {})) if (fin[id]) fin[id] = destino;
    const balonFin = typeof paso.balonA === "string" ? { ...(fin[paso.balonA] ?? balon) } : paso.balonA;

    /* Basculación: el más cercano aprieta el balón; el resto se acerca un tercio. */
    const quien = paso.presiona ?? "B";
    const presionan = fichas.filter((f) => f.equipo === quien && !paso.mueve?.[f.id]);
    const cercano = presionan
      .filter((f) => !f.portero)
      .sort((x, y) => Math.hypot(pos[x.id].x - balonFin.x, pos[x.id].y - balonFin.y) - Math.hypot(pos[y.id].x - balonFin.x, pos[y.id].y - balonFin.y))[0];
    for (const f of presionan) {
      const o = pos[f.id];
      if (f.portero) {
        fin[f.id] = { x: o.x, y: r1(o.y + limita((balonFin.y - o.y) * 0.3, [-3, 3])) };
        continue;
      }
      const k = f.id === cercano?.id ? 0.75 : 0.3;
      const tope = f.id === cercano?.id ? 9 : 4.5;
      const dx = limita((balonFin.x - o.x) * k, [-tope, tope]);
      const dy = limita((balonFin.y - o.y) * k, [-tope, tope]);
      /* Que el que presiona no se meta encima: se queda a metro y medio. */
      const nx = o.x + dx;
      const ny = o.y + dy;
      const d = Math.hypot(balonFin.x - nx, balonFin.y - ny);
      const empuje = d < 1.5 ? (1.5 - d) / Math.max(0.1, d) : 0;
      fin[f.id] = {
        x: r1(limita(nx - (balonFin.x - nx) * empuje, [0, p.largo])),
        y: r1(limita(ny - (balonFin.y - ny) * empuje, [0, p.ancho])),
      };
    }

    const lista = (mapa: Record<string, Punto>) => fichas.map((f) => ({ id: f.id, x: r1(mapa[f.id].x), y: r1(mapa[f.id].y) }));
    fases.push({ nombre: paso.nombre, texto: paso.texto, inicio: lista(pos), fin: lista(fin), balon: { ...balon }, balonFin: { x: r1(balonFin.x), y: r1(balonFin.y) } });
    pos = fin;
    balon = balonFin;
  }
  return fases;
}

/* ------------------------------------------------------------------ */
/*  LOS MOLDES                                                         */
/* ------------------------------------------------------------------ */

const P = (largo: number, ancho: number, extra: Partial<Params> = {}): Params => ({
  jugadoresA: 4,
  jugadoresB: 4,
  comodines: 0,
  porteros: 0,
  porterias: 0,
  largo,
  ancho,
  series: 4,
  minutos: 4,
  descanso: 1.5,
  intensidad: 3,
  ...extra,
});

const MOLDES: Molde[] = [
  {
    clave: "rondo",
    familia: "rondo",
    tipo: "Rondo Complejo",
    fase: "Ofensiva",
    etiquetas: ["rondo", "posesion", "pase", "presion-tras-perdida", "tercer-hombre", "intensidad"],
    base: P(24, 22, { comodines: 3, intensidad: 4 }),
    situacion: "centro",
    zonas: "ninguna",
    titulo: "Rondo de conservación con tres comodines y presión tras pérdida",
    objetivos: ["Conservación", "Presión tras pérdida"],
    textos: (p) => ({
      descripcion: `${p.jugadoresA} contra ${p.jugadoresB} con ${p.comodines} comodines que juegan siempre con el que tiene el balón. Se puntúa por pases seguidos y por encontrar al comodín del lado contrario.`,
      organizacion: `Cuadrado de ${p.largo}×${p.ancho} m. Dos comodines en los lados cortos y uno dentro. Balones en las esquinas para reponer sin parar el juego.`,
      reglas: ["8 pases seguidos = 1 punto", "Pase de comodín a comodín no cuenta", "Tras pérdida, 5 segundos para recuperar o el rival suma punto"],
      puntosClave: ["Perfil abierto antes de recibir", "Dar línea de pase al poseedor a 8-10 m", "Tras pérdida, el más cercano presiona y los demás cierran el pase interior"],
      variantes: ["Máximo dos toques", "El comodín interior a un toque", "Punto doble si se juega de banda a banda"],
      errores: ["Recibir de espaldas con un rival encima", "Todos a la misma altura: sin profundidad ni amplitud", "Presión tras pérdida en solitario"],
    }),
    coloca: (p, ids) => ({
      ...corro(ids.a, p.largo / 2, p.ancho / 2, p.largo * 0.38, p.ancho * 0.36, 0.4),
      ...corro(ids.b, p.largo / 2, p.ancho / 2, p.largo * 0.16, p.ancho * 0.16, 0),
      ...(ids.c[0] ? { [ids.c[0]]: { x: 0.6, y: p.ancho / 2 } } : {}),
      ...(ids.c[1] ? { [ids.c[1]]: { x: p.largo - 0.6, y: p.ancho / 2 } } : {}),
      ...(ids.c[2] ? { [ids.c[2]]: { x: p.largo / 2, y: p.ancho / 2 + 1.5 } } : {}),
      ...Object.fromEntries(ids.c.slice(3).map((id, i) => [id, { x: p.largo / 2, y: i % 2 ? 0.6 : p.ancho - 0.6 }])),
    }),
    saca: (ids) => ids.A(1),
    guion: (p, ids) => [
      { nombre: "Fijar y circular", texto: "Circulación al comodín del lado corto: los azules basculan hacia él.", balonA: ids.C(1) ?? ids.A(2) },
      {
        nombre: "Tercer hombre",
        texto: "El comodín la juega de cara al tercer hombre, que ataca el espacio que ha dejado la basculación.",
        balonA: ids.A(3),
        mueve: { [ids.A(3)]: { x: r1(p.largo * 0.62), y: r1(p.ancho * 0.28) } },
      },
      {
        nombre: "Pérdida y 5 segundos",
        texto: "Si roban, presión inmediata: el más cercano al balón y dos más cerrando los pases cortos.",
        balonA: ids.B(2),
        presiona: "A",
      },
    ],
  },
  {
    clave: "posicion",
    familia: "posicion",
    tipo: "Juego Posicional",
    fase: "Ofensiva",
    etiquetas: ["posicion", "tercer-hombre", "posesion", "entre-lineas", "ataque", "pase"],
    base: P(44, 36, { jugadoresA: 7, jugadoresB: 7, comodines: 3, series: 4, minutos: 5, descanso: 1.5, intensidad: 3 }),
    situacion: "centro",
    zonas: "tercios",
    titulo: "Juego de posición: encontrar al tercer hombre entre líneas",
    objetivos: ["Juego entre líneas", "Tercer hombre"],
    textos: (p) => ({
      descripcion: `${formato(p)} en tres zonas. Se busca recibir en la zona central de cara al juego y terminar en el comodín del lado contrario.`,
      organizacion: `Rectángulo de ${p.largo}×${p.ancho} m dividido en tres zonas. Un comodín en cada línea de fondo y otro dentro.`,
      reglas: ["Punto al llegar de un comodín al otro", "Doble si la recepción entre líneas es de cara", "En la zona central, como mucho dos defensores a la vez"],
      puntosClave: ["Atraer para liberar: el pase al tercer hombre sale de fijar", "Escalonarse en alturas distintas", "Orientar el control hacia delante"],
      variantes: ["Limitar a dos toques en la zona central", "Quitar el comodín interior", "Sumar un defensor que solo vigila la zona central"],
      errores: ["Recibir en línea con el defensor", "Precipitar el pase vertical sin fijar antes", "Ocupar todos el mismo pasillo"],
    }),
    coloca: (p, ids) => ({
      ...reparte(ids.a.slice(0, 2), { x0: p.largo * 0.08, x1: p.largo * 0.22, y0: p.ancho * 0.2, y1: p.ancho * 0.8 }),
      ...reparte(ids.a.slice(2, 5), { x0: p.largo * 0.36, x1: p.largo * 0.5, y0: p.ancho * 0.08, y1: p.ancho * 0.92 }),
      ...reparte(ids.a.slice(5), { x0: p.largo * 0.66, x1: p.largo * 0.82, y0: p.ancho * 0.12, y1: p.ancho * 0.88 }),
      ...reparte(ids.b.slice(0, 3), { x0: p.largo * 0.3, x1: p.largo * 0.38, y0: p.ancho * 0.2, y1: p.ancho * 0.8 }),
      ...reparte(ids.b.slice(3), { x0: p.largo * 0.56, x1: p.largo * 0.66, y0: p.ancho * 0.15, y1: p.ancho * 0.85 }),
      ...(ids.c[0] ? { [ids.c[0]]: { x: 0.6, y: p.ancho / 2 } } : {}),
      ...(ids.c[1] ? { [ids.c[1]]: { x: p.largo - 0.6, y: p.ancho / 2 } } : {}),
      ...(ids.c[2] ? { [ids.c[2]]: { x: p.largo / 2, y: p.ancho / 2 } } : {}),
    }),
    saca: (ids) => ids.A(1),
    guion: (p, ids) => [
      { nombre: "Atraer", texto: "El central conduce y fija; el comodín de fondo da la línea de pase segura.", balonA: ids.C(1) ?? ids.A(2), mueve: { [ids.A(1)]: { x: r1(p.largo * 0.24), y: r1(p.ancho * 0.4) } } },
      {
        nombre: "Tercer hombre",
        texto: "El interior baja a la espalda del primer defensor y recibe de cara del comodín.",
        balonA: ids.A(4),
        mueve: { [ids.A(4)]: { x: r1(p.largo * 0.46), y: r1(p.ancho * 0.5) } },
      },
      {
        nombre: "Romper la línea",
        texto: "De cara, pase al delantero que ataca el espacio y la deja al comodín del fondo contrario.",
        balonA: ids.C(2) ?? ids.A(7),
        mueve: { [ids.A(7)]: { x: r1(p.largo * 0.88), y: r1(p.ancho * 0.42) } },
      },
    ],
  },
  {
    clave: "bloque-bajo",
    familia: "condicionado",
    tipo: "Partido Condicionado",
    fase: "Ofensiva",
    etiquetas: ["bloque-bajo", "carriles", "ataque", "centro", "finalizacion", "juego-exterior"],
    base: P(52, 64, { jugadoresA: 8, jugadoresB: 8, porteros: 1, porterias: 1, series: 3, minutos: 7, descanso: 2, intensidad: 4 }),
    situacion: "area",
    zonas: "carriles",
    titulo: "Atacar el bloque bajo por los carriles exteriores",
    objetivos: ["Ataque a bloque bajo", "Juego exterior"],
    textos: (p) => ({
      descripcion: `${formato(p)} en medio campo contra un bloque bajo. Los blancos atacan la portería grande; si los azules roban, atacan dos miniporterías en la línea de medio campo.`,
      organizacion: `${p.largo}×${p.ancho} m desde la línea de fondo. Dos carriles exteriores marcados a 13 m de cada banda: en ellos no puede entrar más de un defensor.`,
      reglas: ["Gol tras centro desde el carril = 2", "En el carril, superioridad 2v1 garantizada", "Robo azul: 8 segundos para marcar en miniportería"],
      puntosClave: ["Mover rápido de dentro a fuera para desplazar el bloque", "Llegar al área con cuatro: primer palo, punto de penalti, segundo palo y rechace", "El lateral dobla por fuera cuando el extremo fija por dentro"],
      variantes: ["Centro solo raso atrás", "Un comodín en cada carril", "Gol solo de primeras dentro del área"],
      errores: ["Centrar sin nadie atacando el primer palo", "Circular en U sin amenaza interior", "Perder la vigilancia: quedar sin dos atrás tras el centro"],
    }),
    coloca: (p, ids) => ({
      ...reparte(ids.a.slice(0, 2), { x0: p.largo * 0.08, x1: p.largo * 0.14, y0: p.ancho * 0.3, y1: p.ancho * 0.7 }),
      ...reparte(ids.a.slice(2, 3), { x0: p.largo * 0.3, x1: p.largo * 0.34, y0: p.ancho * 0.45, y1: p.ancho * 0.55 }),
      ...(ids.a[3] ? { [ids.a[3]]: { x: r1(p.largo * 0.38), y: r1(p.ancho * 0.08) } } : {}),
      ...(ids.a[4] ? { [ids.a[4]]: { x: r1(p.largo * 0.38), y: r1(p.ancho * 0.92) } } : {}),
      ...reparte(ids.a.slice(5), { x0: p.largo * 0.58, x1: p.largo * 0.66, y0: p.ancho * 0.12, y1: p.ancho * 0.88 }),
      ...reparte(ids.b.slice(0, 4), { x0: p.largo * 0.86, x1: p.largo * 0.9, y0: p.ancho * 0.25, y1: p.ancho * 0.75 }),
      ...reparte(ids.b.slice(4), { x0: p.largo * 0.72, x1: p.largo * 0.76, y0: p.ancho * 0.22, y1: p.ancho * 0.78 }),
    }),
    saca: (ids) => ids.A(3),
    guion: (p, ids) => [
      { nombre: "De dentro a fuera", texto: "El pivote abre al lateral del carril: el bloque bascula hacia la banda.", balonA: ids.A(4) },
      {
        nombre: "2v1 en el carril",
        texto: "El extremo fija por dentro y el lateral dobla por fuera hasta la línea de fondo.",
        balonA: ids.A(4),
        mueve: { [ids.A(4)]: { x: r1(p.largo * 0.86), y: r1(p.ancho * 0.06) }, [ids.A(6)]: { x: r1(p.largo * 0.74), y: r1(p.ancho * 0.28) } },
      },
      {
        nombre: "Centro y llegada",
        texto: "Centro atrás con cuatro llegando: primer palo, penalti, segundo palo y rechace.",
        balonA: { x: r1(p.largo - 11), y: r1(p.ancho / 2) },
        mueve: {
          [ids.A(7)]: { x: r1(p.largo - 6), y: r1(p.ancho * 0.42) },
          [ids.A(8)]: { x: r1(p.largo - 7), y: r1(p.ancho * 0.6) },
          [ids.A(3)]: { x: r1(p.largo - 17), y: r1(p.ancho * 0.5) },
        },
      },
    ],
  },
  {
    clave: "oleadas",
    familia: "oleadas",
    tipo: "Oleadas",
    fase: "Tr Ofensiva",
    etiquetas: ["oleadas", "transicion-ofensiva", "finalizacion", "velocidad", "1v1", "conduccion"],
    base: P(36, 40, { jugadoresA: 3, jugadoresB: 2, porteros: 1, porterias: 1, series: 3, minutos: 4, descanso: 2, intensidad: 5 }),
    situacion: "area",
    zonas: "ninguna",
    titulo: "Oleadas 3v2 tras robo: atacar rápido antes de que se cierren",
    objetivos: ["Transición ofensiva", "Finalización"],
    textos: (p) => ({
      descripcion: `${p.jugadoresA} contra ${p.jugadoresB} con portero, saliendo desde la línea de ${p.largo} m. La jugada nace de un robo y hay ocho segundos para rematar.`,
      organizacion: `Pasillo de ${p.largo}×${p.ancho} m hasta la portería grande. Salen por grupos; el siguiente grupo espera detrás.`,
      reglas: ["8 segundos para rematar", "Gol en los primeros 5 segundos = 2", "Si el defensor roba, ataca una miniportería en la salida"],
      puntosClave: ["Conducir hacia dentro para fijar a un defensor", "Los de fuera abren y atacan la espalda", "Rematar al primer palo o pase atrás, nunca al portero"],
      variantes: ["Un defensor más que entra desde atrás a los 3 segundos", "3v2 + 2v1 de vuelta", "Salida desde un pase del entrenador en sitio distinto"],
      errores: ["Conducir hacia la banda y facilitar la defensa", "Llegar los tres en línea", "Soltar el balón antes de fijar"],
    }),
    coloca: (p, ids) => ({
      ...reparte(ids.a, { x0: p.largo * 0.06, x1: p.largo * 0.12, y0: p.ancho * 0.15, y1: p.ancho * 0.85 }),
      ...reparte(ids.b, { x0: p.largo * 0.66, x1: p.largo * 0.72, y0: p.ancho * 0.3, y1: p.ancho * 0.7 }),
    }),
    saca: (ids) => ids.A(2),
    guion: (p, ids) => [
      {
        nombre: "Conducir y fijar",
        texto: "El del centro conduce recto; los de fuera abren a la altura del balón.",
        balonA: ids.A(2),
        mueve: { [ids.A(2)]: { x: r1(p.largo * 0.5), y: r1(p.ancho * 0.5) }, [ids.A(1)]: { x: r1(p.largo * 0.5), y: r1(p.ancho * 0.15) }, [ids.A(3)]: { x: r1(p.largo * 0.5), y: r1(p.ancho * 0.85) } },
      },
      {
        nombre: "Pase al libre",
        texto: "Cuando el defensor sale a por él, pase al compañero que queda libre por fuera.",
        balonA: ids.A(3),
        mueve: { [ids.A(3)]: { x: r1(p.largo * 0.74), y: r1(p.ancho * 0.8) }, [ids.A(1)]: { x: r1(p.largo * 0.76), y: r1(p.ancho * 0.36) } },
      },
      {
        nombre: "Remate",
        texto: "Pase atrás al que llega al primer palo, o remate directo si el portero cierra el pase.",
        balonA: { x: r1(p.largo - 0.5), y: r1(p.ancho / 2 - 2) },
        mueve: { [ids.A(1)]: { x: r1(p.largo - 6), y: r1(p.ancho * 0.44) }, [ids.A(2)]: { x: r1(p.largo - 12), y: r1(p.ancho * 0.5) } },
      },
    ],
  },
  {
    clave: "asedio",
    familia: "condicionado",
    tipo: "Situación de Juego",
    fase: "Tr Defensiva",
    etiquetas: ["presion-tras-perdida", "transicion-defensiva", "bloque-bajo", "finalizacion", "intensidad"],
    base: P(40, 50, { jugadoresA: 6, jugadoresB: 5, porteros: 1, porterias: 1, series: 4, minutos: 4, descanso: 2, intensidad: 5 }),
    situacion: "area",
    zonas: "mitad",
    titulo: "Asedio al área con presión tras pérdida",
    objetivos: ["Presión tras pérdida", "Ataque al área"],
    textos: (p) => ({
      descripcion: `${formato(p)} junto al área. Los blancos atacan; si los azules recuperan, tienen que salir de la mitad del campo con el balón controlado. Los blancos lo impiden presionando al momento.`,
      organizacion: `${p.largo}×${p.ancho} m desde la línea de fondo, con una línea de salida a la mitad. Balones junto al poste para reanudar rápido.`,
      reglas: ["Robo blanco en la mitad del rival y gol en 6 segundos = 2", "Azul que cruza la línea de salida conduciendo = 1", "Despeje fuera: el entrenador mete otro balón a los blancos"],
      puntosClave: ["Ocupar el área con tres y rodearla con dos", "Tras pérdida, el más cercano salta y los demás cierran la salida", "Vigilancia: dos jugadores siempre por detrás del balón"],
      variantes: ["Los azules salen por dos miniporterías", "Centro obligatorio antes de rematar", "Un comodín exterior para los blancos"],
      errores: ["Celebrar el centro y no reaccionar a la pérdida", "Presionar todos al balón y dejar libre el pase de salida", "Llegar al área en fila"],
    }),
    coloca: (p, ids) => ({
      ...reparte(ids.a.slice(0, 2), { x0: p.largo * 0.35, x1: p.largo * 0.42, y0: p.ancho * 0.3, y1: p.ancho * 0.7 }),
      ...reparte(ids.a.slice(2), { x0: p.largo * 0.6, x1: p.largo * 0.78, y0: p.ancho * 0.1, y1: p.ancho * 0.9 }),
      ...reparte(ids.b, { x0: p.largo * 0.8, x1: p.largo * 0.9, y0: p.ancho * 0.25, y1: p.ancho * 0.75 }),
    }),
    saca: (ids) => ids.A(1),
    guion: (p, ids) => [
      { nombre: "Asedio", texto: "Circulación por fuera para meter el balón al área con cuatro dentro.", balonA: ids.A(3) },
      {
        nombre: "Pérdida",
        texto: "El azul despeja hacia la frontal y un compañero la controla.",
        balonA: { x: r1(p.largo * 0.62), y: r1(p.ancho * 0.45) },
        mueve: { [ids.B(2)]: { x: r1(p.largo * 0.62), y: r1(p.ancho * 0.45) } },
      },
      {
        nombre: "Presión tras pérdida",
        texto: "Los dos de atrás saltan al receptor y el resto cierra la salida: recuperación y nuevo ataque.",
        balonA: ids.A(1),
        presiona: "A",
        mueve: { [ids.A(1)]: { x: r1(p.largo * 0.6), y: r1(p.ancho * 0.42) } },
      },
    ],
  },
  {
    clave: "salida",
    familia: "condicionado",
    tipo: "Situación de Juego",
    fase: "Ofensiva",
    etiquetas: ["salida", "presion-alta", "posesion", "pase", "defensa"],
    base: P(50, 56, { jugadoresA: 6, jugadoresB: 5, porteros: 1, porterias: 1, series: 4, minutos: 5, descanso: 2, intensidad: 4 }),
    porteroSolo: "A",
    situacion: "centro",
    zonas: "tercios",
    titulo: "Salida de balón ante presión alta: superar la primera línea",
    objetivos: ["Salida de balón", "Presión alta"],
    textos: (p) => ({
      descripcion: `${p.jugadoresA} y portero salen jugando contra ${p.jugadoresB} que presionan. Los blancos puntúan al cruzar conduciendo el último tercio; los azules, robando y marcando en la portería grande.`,
      organizacion: `${p.largo}×${p.ancho} m en tres tercios. Portería grande con portero en la salida de los blancos.`,
      reglas: ["Cruzar el último tercio conduciendo = 1", "Robo azul y gol en 6 segundos = 2", "El portero no puede jugar en largo"],
      puntosClave: ["Abrir los centrales a la altura del área", "El pivote se ofrece a la espalda del primer presionador", "Atraer con el pase al portero para liberar al lateral"],
      variantes: ["Los azules con un presionador más a partir del minuto 2", "Solo dos toques en el primer tercio", "Salida desde saque de puerta en corto"],
      errores: ["Pase horizontal sin atraer antes", "Pivote tapado detrás del delantero rival", "Los laterales pegados a la cal y lejos"],
    }),
    coloca: (p, ids) => ({
      ...(ids.a[0] ? { [ids.a[0]]: { x: r1(p.largo * 0.12), y: r1(p.ancho * 0.25) } } : {}),
      ...(ids.a[1] ? { [ids.a[1]]: { x: r1(p.largo * 0.12), y: r1(p.ancho * 0.75) } } : {}),
      ...(ids.a[2] ? { [ids.a[2]]: { x: r1(p.largo * 0.3), y: r1(p.ancho * 0.5) } } : {}),
      ...(ids.a[3] ? { [ids.a[3]]: { x: r1(p.largo * 0.32), y: r1(p.ancho * 0.08) } } : {}),
      ...(ids.a[4] ? { [ids.a[4]]: { x: r1(p.largo * 0.32), y: r1(p.ancho * 0.92) } } : {}),
      ...reparte(ids.a.slice(5), { x0: p.largo * 0.5, x1: p.largo * 0.56, y0: p.ancho * 0.3, y1: p.ancho * 0.7 }),
      ...reparte(ids.b, { x0: p.largo * 0.24, x1: p.largo * 0.4, y0: p.ancho * 0.18, y1: p.ancho * 0.82 }),
    }),
    saca: (ids) => ids.PA ?? ids.A(1),
    guion: (p, ids) => [
      { nombre: "Atraer", texto: "El portero da al central abierto; el primer presionador sale a por él.", balonA: ids.A(1) },
      {
        nombre: "Pivote libre",
        texto: "El pivote se ofrece a la espalda del presionador y recibe de cara.",
        balonA: ids.A(3),
        mueve: { [ids.A(3)]: { x: r1(p.largo * 0.26), y: r1(p.ancho * 0.38) } },
      },
      {
        nombre: "Superar la línea",
        texto: "Pase al lateral, que ya ha dado un paso adelante, y conducción al último tercio.",
        balonA: ids.A(4),
        mueve: { [ids.A(4)]: { x: r1(p.largo * 0.58), y: r1(p.ancho * 0.12) } },
      },
    ],
  },
  {
    clave: "finalizacion",
    familia: "finalizacion",
    tipo: "Finalizaciones",
    fase: "Ofensiva",
    etiquetas: ["finalizacion", "centro", "remate", "tecnica", "1v1"],
    base: P(30, 44, { jugadoresA: 4, jugadoresB: 2, porteros: 1, porterias: 1, series: 3, minutos: 5, descanso: 1.5, intensidad: 3 }),
    situacion: "area",
    zonas: "carriles",
    titulo: "Centro y remate con llegada de segunda línea",
    objetivos: ["Finalización", "Centro y remate"],
    textos: (p) => ({
      descripcion: `${p.jugadoresA} atacantes contra ${p.jugadoresB} defensores y portero. Juego por banda, centro y llegada de dos rematadores más uno de segunda línea.`,
      organizacion: `${p.largo}×${p.ancho} m desde la línea de fondo, con dos carriles exteriores libres de defensores.`,
      reglas: ["Gol de cabeza o de primeras = 2", "El extremo no puede ser defendido en el carril", "Máximo 10 segundos desde el primer pase"],
      puntosClave: ["Atacar el primer palo con un desmarque de dentro a fuera", "El de segunda línea llega al punto de penalti, no al área pequeña", "Centrar mirando la llegada, no el área"],
      variantes: ["Centro raso atrás obligatorio", "Un defensor que entra a vigilar la segunda línea", "Alternar banda en cada repetición"],
      errores: ["Rematadores parados esperando el balón", "Los dos al mismo palo", "Centro al portero"],
    }),
    coloca: (p, ids) => ({
      ...(ids.a[0] ? { [ids.a[0]]: { x: r1(p.largo * 0.35), y: r1(p.ancho * 0.08) } } : {}),
      ...(ids.a[1] ? { [ids.a[1]]: { x: r1(p.largo * 0.55), y: r1(p.ancho * 0.42) } } : {}),
      ...(ids.a[2] ? { [ids.a[2]]: { x: r1(p.largo * 0.2), y: r1(p.ancho * 0.5) } } : {}),
      ...(ids.a[3] ? { [ids.a[3]]: { x: r1(p.largo * 0.5), y: r1(p.ancho * 0.62) } } : {}),
      ...reparte(ids.a.slice(4), { x0: p.largo * 0.3, x1: p.largo * 0.4, y0: p.ancho * 0.75, y1: p.ancho * 0.92 }),
      ...reparte(ids.b, { x0: p.largo * 0.78, x1: p.largo * 0.84, y0: p.ancho * 0.38, y1: p.ancho * 0.62 }),
    }),
    saca: (ids) => ids.A(3),
    guion: (p, ids) => [
      { nombre: "Abrir a banda", texto: "Pase al extremo en el carril; los rematadores esperan fuera del área.", balonA: ids.A(1) },
      {
        nombre: "Desborde",
        texto: "El extremo conduce hasta la línea de fondo; los rematadores arrancan.",
        balonA: ids.A(1),
        mueve: { [ids.A(1)]: { x: r1(p.largo - 3), y: r1(p.ancho * 0.1) }, [ids.A(2)]: { x: r1(p.largo * 0.75), y: r1(p.ancho * 0.36) }, [ids.A(4)]: { x: r1(p.largo * 0.72), y: r1(p.ancho * 0.6) } },
      },
      {
        nombre: "Centro y remate",
        texto: "Centro al primer palo; el segundo ataca el segundo palo y el de segunda línea, el penalti.",
        balonA: { x: r1(p.largo - 5.5), y: r1(p.ancho * 0.44) },
        mueve: { [ids.A(2)]: { x: r1(p.largo - 5.5), y: r1(p.ancho * 0.44) }, [ids.A(4)]: { x: r1(p.largo - 6), y: r1(p.ancho * 0.58) }, [ids.A(3)]: { x: r1(p.largo - 11), y: r1(p.ancho * 0.5) } },
      },
    ],
  },
  {
    clave: "reducido",
    familia: "condicionado",
    tipo: "Partido Condicionado",
    fase: "Global",
    etiquetas: ["intensidad", "1v1", "duelos", "transicion-ofensiva", "transicion-defensiva", "finalizacion", "velocidad"],
    base: P(32, 25, { jugadoresA: 4, jugadoresB: 4, porteros: 2, porterias: 2, series: 6, minutos: 2, descanso: 2, intensidad: 5 }),
    situacion: "centro",
    zonas: "ninguna",
    titulo: "Partido reducido de alta intensidad con porteros",
    objetivos: ["Duelos", "Intensidad"],
    textos: (p) => ({
      descripcion: `${formato(p)} en espacio reducido, con balones preparados en las porterías para que el juego no pare.`,
      organizacion: `${p.largo}×${p.ancho} m con dos porterías grandes. Series cortas y recuperación completa.`,
      reglas: ["Balón fuera: saca el portero al momento", "Gol tras robo en campo rival = 2", "Sin saques de banda: reanuda el entrenador"],
      puntosClave: ["Ganar el duelo: cuerpo entre rival y balón", "Rematar en cuanto haya ángulo", "Reacción inmediata tras perder"],
      variantes: ["Con un comodín ofensivo", "Gol solo de primeras", "Dos toques como máximo"],
      errores: ["Bajar el ritmo en la segunda mitad de la serie", "Conducir de más en lugar de rematar", "Defender de lado"],
    }),
    coloca: (p, ids) => ({
      ...reparte(ids.a, { x0: p.largo * 0.15, x1: p.largo * 0.45, y0: p.ancho * 0.12, y1: p.ancho * 0.88 }),
      ...reparte(ids.b, { x0: p.largo * 0.55, x1: p.largo * 0.85, y0: p.ancho * 0.12, y1: p.ancho * 0.88 }),
    }),
    saca: (ids) => ids.A(2),
    guion: (p, ids) => [
      { nombre: "Pase vertical", texto: "Pase al compañero adelantado, que protege de espaldas.", balonA: ids.A(4) },
      {
        nombre: "Apoyo y ruptura",
        texto: "Descarga al que llega de cara mientras otro rompe a la espalda.",
        balonA: ids.A(3),
        mueve: { [ids.A(3)]: { x: r1(p.largo * 0.55), y: r1(p.ancho * 0.6) }, [ids.A(1)]: { x: r1(p.largo * 0.8), y: r1(p.ancho * 0.3) } },
      },
      {
        nombre: "Remate",
        texto: "Pase al espacio y remate antes de que el portero se coloque.",
        balonA: { x: r1(p.largo - 0.5), y: r1(p.ancho / 2 + 1.5) },
        mueve: { [ids.A(1)]: { x: r1(p.largo - 5), y: r1(p.ancho * 0.42) } },
      },
    ],
  },
  {
    clave: "defensa-area",
    familia: "finalizacion",
    tipo: "Ataque - Defensa",
    fase: "Defensiva",
    etiquetas: ["defensa-area", "defensa", "bloque-bajo", "centro", "duelos"],
    base: P(34, 50, { jugadoresA: 5, jugadoresB: 4, porteros: 1, porterias: 1, series: 4, minutos: 4, descanso: 1.5, intensidad: 4 }),
    situacion: "area",
    zonas: "carriles",
    titulo: "Defender el centro lateral en inferioridad: los azules protegen el área",
    objetivos: ["Defensa del área", "Duelo aéreo"],
    textos: (p) => ({
      descripcion: `Se trabaja con los azules: ${p.jugadoresB} y portero defienden el área contra ${p.jugadoresA} que atacan por banda. Si recuperan, salen conduciendo por un carril.`,
      organizacion: `${p.largo}×${p.ancho} m desde la línea de fondo, con dos carriles exteriores por donde llega el centro.`,
      reglas: ["Despeje controlado fuera del área = 1 para los azules", "Gol de los blancos tras centro = 2", "Máximo 12 segundos por ataque"],
      puntosClave: ["Proteger primero el primer palo y el punto de penalti", "Ver balón y rival a la vez: perfil abierto", "Atacar el balón, no esperarlo"],
      variantes: ["Un atacante más de segunda línea", "Los azules con un medio que cierra la frontal", "Centro desde las dos bandas sin aviso"],
      errores: ["Defender mirando solo el balón", "Línea hundida en el área pequeña", "Nadie en el rechace"],
    }),
    coloca: (p, ids) => ({
      ...(ids.a[0] ? { [ids.a[0]]: { x: r1(p.largo * 0.45), y: r1(p.ancho * 0.08) } } : {}),
      ...reparte(ids.a.slice(1), { x0: p.largo * 0.45, x1: p.largo * 0.6, y0: p.ancho * 0.3, y1: p.ancho * 0.75 }),
      ...reparte(ids.b, { x0: p.largo * 0.8, x1: p.largo * 0.86, y0: p.ancho * 0.32, y1: p.ancho * 0.68 }),
    }),
    saca: (ids) => ids.A(2),
    guion: (p, ids) => [
      { nombre: "Balón a banda", texto: "Los blancos abren al carril; la línea azul se coloca entre balón y portería.", balonA: ids.A(1) },
      {
        nombre: "Antes del centro",
        texto: "El extremo conduce; los atacantes arrancan y cada azul toma referencia de su zona y su hombre.",
        balonA: ids.A(1),
        mueve: { [ids.A(1)]: { x: r1(p.largo - 5), y: r1(p.ancho * 0.08) }, [ids.A(2)]: { x: r1(p.largo * 0.78), y: r1(p.ancho * 0.42) }, [ids.A(3)]: { x: r1(p.largo * 0.76), y: r1(p.ancho * 0.58) } },
      },
      {
        nombre: "Despeje",
        texto: "El central ataca el balón en el primer palo y despeja lejos y fuera.",
        balonA: { x: r1(p.largo * 0.45), y: r1(p.ancho * 0.15) },
        mueve: { [ids.B(1)]: { x: r1(p.largo - 5.5), y: r1(p.ancho * 0.43) } },
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  OBJETIVOS (los chips de la pantalla)                               */
/* ------------------------------------------------------------------ */

export type OpcionObjetivo = { k: string; t: string; etiquetas?: string[] };
export type GrupoObjetivo = { clave: ClaveGrupo; nombre: string; opciones: OpcionObjetivo[] };
export type ClaveGrupo = "tactico" | "tecnico" | "condicional" | "categoria" | "momento" | "tipo" | "jugadores" | "espacio";
export type Objetivos = Partial<Record<ClaveGrupo, string>> & { texto?: string };

export const GRUPOS_OBJETIVO: GrupoObjetivo[] = [
  {
    clave: "tactico",
    nombre: "Táctico",
    opciones: [
      { k: "bloque-bajo", t: "Atacar bloque bajo", etiquetas: ["bloque-bajo", "carriles", "ataque"] },
      { k: "tercer-hombre", t: "Tercer hombre", etiquetas: ["tercer-hombre", "posicion"] },
      { k: "salida", t: "Salida de balón", etiquetas: ["salida"] },
      { k: "presion-tras-perdida", t: "Presión tras pérdida", etiquetas: ["presion-tras-perdida"] },
      { k: "presion-alta", t: "Presión alta", etiquetas: ["presion-alta"] },
      { k: "defensa-area", t: "Defender el área", etiquetas: ["defensa-area"] },
    ],
  },
  {
    clave: "tecnico",
    nombre: "Técnico",
    opciones: [
      { k: "pase", t: "Pase y control", etiquetas: ["pase", "posesion"] },
      { k: "conduccion", t: "Conducción", etiquetas: ["conduccion", "1v1"] },
      { k: "centro", t: "Centro y remate", etiquetas: ["centro", "remate", "finalizacion"] },
      { k: "finalizacion", t: "Finalización", etiquetas: ["finalizacion"] },
      { k: "1v1", t: "1v1", etiquetas: ["1v1", "duelos"] },
    ],
  },
  {
    clave: "condicional",
    nombre: "Condicional",
    opciones: [
      { k: "fuerza", t: "Fuerza (tensión)", etiquetas: ["intensidad", "duelos"] },
      { k: "resistencia", t: "Resistencia (duración)", etiquetas: ["posesion"] },
      { k: "velocidad", t: "Velocidad", etiquetas: ["velocidad", "transicion-ofensiva"] },
      { k: "recuperacion", t: "Recuperación" },
    ],
  },
  {
    clave: "categoria",
    nombre: "Categoría",
    opciones: [
      { k: "filial", t: "Filial" },
      { k: "juvenil", t: "Juvenil" },
      { k: "primer-equipo", t: "Primer equipo" },
    ],
  },
  {
    clave: "momento",
    nombre: "Momento",
    opciones: [
      { k: "ataque", t: "Ataque", etiquetas: ["ataque", "posicion"] },
      { k: "defensa", t: "Defensa", etiquetas: ["defensa", "defensa-area", "presion-alta"] },
      { k: "tr-ofensiva", t: "Transición ofensiva", etiquetas: ["transicion-ofensiva"] },
      { k: "tr-defensiva", t: "Transición defensiva", etiquetas: ["transicion-defensiva", "presion-tras-perdida"] },
    ],
  },
  {
    clave: "tipo",
    nombre: "Tipo de tarea",
    opciones: [
      { k: "rondo", t: "Rondo" },
      { k: "posicion", t: "Juego de posición" },
      { k: "oleadas", t: "Oleadas" },
      { k: "condicionado", t: "Partido condicionado" },
      { k: "finalizacion", t: "Finalización" },
    ],
  },
  {
    clave: "jugadores",
    nombre: "Jugadores",
    opciones: ["3v3", "4v4", "5v5", "6v6", "7v7", "8v8", "10v10"].map((k) => ({ k, t: k })),
  },
  {
    clave: "espacio",
    nombre: "Espacio",
    opciones: [
      { k: "reducido", t: "Reducido" },
      { k: "medio", t: "Medio" },
      { k: "amplio", t: "Amplio" },
    ],
  },
];

/** Lo que se lee del texto libre («quiero atacar un bloque bajo»). */
const PALABRAS: [RegExp, string[]][] = [
  [/bloque\s*bajo|defensa\s*replegada|encerrad/i, ["bloque-bajo", "carriles", "ataque"]],
  [/carril|banda|fuera|exterior|amplitud/i, ["carriles", "juego-exterior", "centro"]],
  [/tercer\s*hombre|entre\s*l[ií]neas/i, ["tercer-hombre", "entre-lineas", "posicion"]],
  [/rondo|conserva|posesi[oó]n|mantener/i, ["rondo", "posesion"]],
  [/tras\s*p[eé]rdida|presi[oó]n\s*inmediata|recuperar/i, ["presion-tras-perdida", "transicion-defensiva"]],
  [/presi[oó]n\s*alta|presionar\s*arriba/i, ["presion-alta"]],
  [/salida|sacar\s*el\s*bal[oó]n|construcci/i, ["salida"]],
  [/transici[oó]n|contraataque|contra\b|robo/i, ["transicion-ofensiva", "oleadas"]],
  [/centro|cabeza|remate|finaliza|gol/i, ["finalizacion", "centro", "remate"]],
  [/defend|[aá]rea\s*propia|despej/i, ["defensa-area", "defensa"]],
  [/duelo|1\s*v\s*1|uno\s*contra\s*uno|intensi/i, ["duelos", "1v1", "intensidad"]],
  [/velocidad|sprint|r[aá]pid/i, ["velocidad"]],
];

const nombreDe = (g: ClaveGrupo, k: string | undefined) => GRUPOS_OBJETIVO.find((x) => x.clave === g)?.opciones.find((o) => o.k === k)?.t;

/** Las etiquetas que piden los objetivos (chips + texto libre). */
function etiquetasDe(o: Objetivos) {
  const etiquetas = new Map<string, number>();
  const suma = (e: string, peso: number) => etiquetas.set(e, (etiquetas.get(e) ?? 0) + peso);
  for (const g of GRUPOS_OBJETIVO) {
    const elegida = g.opciones.find((op) => op.k === o[g.clave]);
    for (const e of elegida?.etiquetas ?? []) suma(e, g.clave === "tactico" ? 5 : g.clave === "tecnico" ? 3 : g.clave === "momento" ? 2 : 1);
  }
  for (const [re, es] of PALABRAS) if (o.texto && re.test(o.texto)) es.forEach((e, i) => suma(e, i === 0 ? 4 : 2));
  return etiquetas;
}

/** Lo que se ha pedido, en palabras, para el resumen y para la IA. */
export function objetivosEnTexto(o: Objetivos) {
  const partes = GRUPOS_OBJETIVO.map((g) => (o[g.clave] ? `${g.nombre}: ${nombreDe(g.clave, o[g.clave])}` : null)).filter(Boolean) as string[];
  if (o.texto?.trim()) partes.unshift(`Petición: «${o.texto.trim()}»`);
  return partes;
}

/* ------------------------------------------------------------------ */
/*  EL GENERADOR POR REGLAS                                            */
/* ------------------------------------------------------------------ */

function personaliza(m: Molde, o: Objetivos): Params {
  const p = { ...m.base };
  const totalBase = p.jugadoresA + p.jugadoresB + p.comodines;

  const nv = o.jugadores ? Number(/^(\d+)v/.exec(o.jugadores)?.[1]) : 0;
  if (nv) {
    const diferencia = m.base.jugadoresA - m.base.jugadoresB;
    p.jugadoresA = nv;
    p.jugadoresB = Math.max(1, nv - Math.max(0, diferencia));
  }
  /* Mismo espacio por jugador que el molde, con el número nuevo. */
  let escala = Math.sqrt((p.jugadoresA + p.jugadoresB + p.comodines) / totalBase);
  if (o.espacio === "reducido") escala *= 0.82;
  if (o.espacio === "amplio") escala *= 1.2;

  switch (o.condicional) {
    case "fuerza":
      Object.assign(p, { series: 4, minutos: 4, descanso: 2, intensidad: 5 });
      escala *= 0.88;
      break;
    case "resistencia":
      Object.assign(p, { series: 3, minutos: 8, descanso: 2, intensidad: 3 });
      escala *= 1.1;
      break;
    case "velocidad":
      Object.assign(p, { series: 6, minutos: 1.5, descanso: 2, intensidad: 5 });
      escala *= 1.2;
      break;
    case "recuperacion":
      Object.assign(p, { series: 2, minutos: 6, descanso: 1, intensidad: 2 });
      break;
  }
  if (o.categoria === "juvenil") p.minutos = Math.max(1, Math.round(p.minutos * 0.85 * 2) / 2);

  p.largo = Math.round(limita(p.largo * escala, LIMITES.largo));
  p.ancho = Math.round(limita(p.ancho * escala, LIMITES.ancho));
  return p;
}

function deMolde(m: Molde, o: Objetivos, id: string): Tarea {
  const p = personaliza(m, o);
  const { fichas, ids } = construyeFichas(p, m.porteroSolo);
  const pedidos = [nombreDe("tactico", o.tactico), nombreDe("tecnico", o.tecnico), nombreDe("condicional", o.condicional)].filter(Boolean) as string[];
  const objetivos = [...new Set([...pedidos, ...m.objetivos])].slice(0, 4);
  const crudo = {
    id,
    titulo: m.titulo,
    tipo: m.tipo,
    fase: m.fase,
    objetivos,
    porterias: p.porterias,
    situacion: m.situacion,
    zonas: m.zonas,
    largo: p.largo,
    ancho: p.ancho,
    series: p.series,
    minutos: p.minutos,
    descanso: p.descanso,
    intensidad: p.intensidad,
    ...m.textos(p),
    fichas,
    fases: construyeFases(m, p, fichas, ids),
  };
  const t = validaTarea(crudo, "reglas", id);
  if (!t) throw new Error(`Molde ${m.clave} no válido`);
  if (o.categoria === "juvenil") t.puntosClave = [...t.puntosClave, "Juvenil: corregir en las pausas, no durante la serie"].slice(0, 8);
  return t;
}

/**
 * Tres propuestas distintas para los objetivos. `tanda` cambia el trío
 * («Otras tres»). Si el tipo de tarea está fijado y hay menos de tres moldes
 * de ese tipo, se completan con variantes del mejor (comodín y toques,
 * espacio reducido).
 */
export function proponePorReglas(o: Objetivos, tanda = 0): Tarea[] {
  const etiquetas = etiquetasDe(o);
  const puntua = (m: Molde) => m.etiquetas.reduce((s, e) => s + (etiquetas.get(e) ?? 0), 0);
  let candidatos = MOLDES.map((m, i) => ({ m, s: puntua(m) - i * 0.01 })).sort((a, b) => b.s - a.s).map((x) => x.m);
  if (o.tipo) candidatos = candidatos.filter((m) => m.familia === o.tipo);
  if (!candidatos.length) candidatos = MOLDES;

  const n = candidatos.length;
  const desde = n > 3 ? (tanda * 3) % n : 0;
  const elegidos = Array.from({ length: Math.min(3, n) }, (_, i) => candidatos[(desde + i) % n]);
  const tareas = elegidos.map((m, i) => deMolde(m, o, `reglas-${m.clave}-${tanda}-${i}`));

  const variantes = [
    { pedido: "Añade un comodín interno y máximo dos toques", rotulo: "con comodín interno y dos toques" },
    { pedido: "Menos espacio y series más cortas: 4 series de 3 minutos", rotulo: "en espacio reducido" },
  ];
  for (let i = 0; tareas.length < 3; i++) {
    const base = tareas[0];
    const v = variantes[(i + tanda) % variantes.length];
    const { tarea } = aplicaCambioPorReglas(base, v.pedido);
    tareas.push({ ...tarea, id: `${base.id}-v${i}`, titulo: `${base.titulo} · ${v.rotulo}` });
  }
  return tareas;
}

/* ------------------------------------------------------------------ */
/*  CAMBIOS POR PALABRAS CLAVE                                         */
/* ------------------------------------------------------------------ */

const NUMEROS: Record<string, number> = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const num = (s: string | undefined) => (s == null ? NaN : (NUMEROS[s.toLowerCase()] ?? Number(s.replace(",", "."))));
const NUM = "(\\d+(?:[.,]\\d+)?|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)";

const clona = (t: Tarea): Tarea => JSON.parse(JSON.stringify(t)) as Tarea;

/** Pone una ficha nueva en todas las fases, en la misma posición. */
function anadeFicha(t: Tarea, ficha: Ficha, pos: Punto) {
  t.fichas.push(ficha);
  for (const f of t.fases) {
    f.inicio.push({ id: ficha.id, ...pos });
    f.fin.push({ id: ficha.id, ...pos });
  }
}

function quitaFicha(t: Tarea, id: string) {
  t.fichas = t.fichas.filter((f) => f.id !== id);
  for (const f of t.fases) {
    f.inicio = f.inicio.filter((p) => p.id !== id);
    f.fin = f.fin.filter((p) => p.id !== id);
  }
}

function idLibre(t: Tarea, prefijo: string) {
  for (let i = 1; ; i++) if (!t.fichas.some((f) => f.id === `${prefijo}${i}`)) return `${prefijo}${i}`;
}

/** Sube o baja un equipo a `n` jugadores de campo; el nuevo sale junto a un compañero. */
function ajustaEquipo(t: Tarea, eq: "A" | "B", n: number) {
  n = limita(n, LIMITES.jugadores);
  let deCampo = t.fichas.filter((f) => f.equipo === eq && !f.portero);
  while (deCampo.length > n) {
    quitaFicha(t, deCampo[deCampo.length - 1].id);
    deCampo = deCampo.slice(0, -1);
  }
  let k = 0;
  while (deCampo.length < n && t.fichas.length < LIMITES.fichas) {
    const id = idLibre(t, eq);
    const companero = deCampo[k % Math.max(1, deCampo.length)];
    const p0 = t.fases[0].inicio.find((p) => p.id === companero?.id) ?? { x: eq === "A" ? t.largo * 0.3 : t.largo * 0.7, y: t.ancho / 2 };
    const sale = { x: r1(limita(p0.x + (eq === "A" ? -4 : 4), [1, t.largo - 1])), y: r1(limita(p0.y + (k % 2 ? -5 : 5), [1, t.ancho - 1])) };
    anadeFicha(t, { id, equipo: eq, rotulo: String(deCampo.length + 2) }, sale);
    deCampo = [...deCampo, t.fichas[t.fichas.length - 1]];
    k++;
  }
}

/** Escala el espacio y todas las posiciones. */
function escalaEspacio(t: Tarea, largo: number, ancho: number) {
  largo = Math.round(limita(largo, LIMITES.largo));
  ancho = Math.round(limita(ancho, LIMITES.ancho));
  const fx = largo / t.largo;
  const fy = ancho / t.ancho;
  const e = (p: { x: number; y: number }) => {
    p.x = r1(p.x * fx);
    p.y = r1(p.y * fy);
  };
  for (const f of t.fases) {
    f.inicio.forEach(e);
    f.fin.forEach(e);
    e(f.balon);
    e(f.balonFin);
  }
  t.largo = largo;
  t.ancho = ancho;
}

const recuenta = (t: Tarea) => {
  t.jugadoresA = t.fichas.filter((f) => f.equipo === "A" && !f.portero).length;
  t.jugadoresB = t.fichas.filter((f) => f.equipo === "B" && !f.portero).length;
  t.comodines = t.fichas.filter((f) => f.equipo === "C").length;
  t.porteros = t.fichas.filter((f) => f.portero).length;
};

const ponRegla = (t: Tarea, re: RegExp, regla: string | null) => {
  t.reglas = t.reglas.filter((r) => !re.test(r));
  if (regla) t.reglas = [regla, ...t.reglas].slice(0, 8);
};

/**
 * Aplica un cambio pedido en palabras («añade un comodín interno», «7v7»,
 * «más espacio», «dos toques», «5 series de 3 minutos», «sin porteros»…).
 * Devuelve la tarea nueva y lo que ha hecho; si no entiende nada, apunta el
 * pedido en las reglas para que no se pierda.
 */
export function aplicaCambioPorReglas(original: Tarea, pedido: string): { tarea: Tarea; hechos: string[] } {
  const t = clona(original);
  const s = pedido.toLowerCase();
  const hechos: string[] = [];

  /* Comodines. */
  if (/comod[ií]n/.test(s)) {
    const cuantos = num(new RegExp(`${NUM}\\s+comod`).exec(s)?.[1]) || 1;
    if (/(quita|sin|elimina|menos)\s.*comod|sin\s+comod/.test(s)) {
      const quitar = /sin\s+comod/.test(s) ? t.comodines : cuantos;
      const cs = t.fichas.filter((f) => f.equipo === "C");
      cs.slice(-quitar).forEach((f) => quitaFicha(t, f.id));
      ponRegla(t, /comod[ií]n/i, null);
      hechos.push(quitar > 1 ? `Quitados ${quitar} comodines` : "Quitado un comodín");
    } else {
      const externo = /extern|banda|fuera|exterior/.test(s);
      for (let i = 0; i < cuantos && t.fichas.length < LIMITES.fichas; i++) {
        const id = idLibre(t, "C");
        const k = t.fichas.filter((f) => f.equipo === "C").length;
        const pos = externo ? { x: r1(t.largo * (0.35 + 0.3 * (k % 2))), y: k % 2 ? -1.2 : r1(t.ancho + 1.2) } : { x: r1(t.largo / 2 + (k % 2 ? 2 : -2)), y: r1(t.ancho / 2 + (k % 2 ? -2 : 2)) };
        anadeFicha(t, { id, equipo: "C", rotulo: "C" }, pos);
      }
      ponRegla(t, /comod[ií]n (interno|externo)/i, externo ? "Comodín externo: juega desde fuera con el que tiene el balón, a dos toques" : "Comodín interno: juega siempre con el equipo que tiene el balón");
      hechos.push(`${cuantos > 1 ? `${cuantos} comodines` : "Un comodín"} ${externo ? "externo" : "interno"} más`);
    }
  }

  /* Jugadores: «7v7», «7 contra 7», «más/menos jugadores», «un jugador más». */
  const vs = /\b(\d{1,2})\s*(?:v|x|contra|vs\.?)\s*(\d{1,2})\b/.exec(s);
  if (vs && Number(vs[1]) <= 11 && Number(vs[2]) <= 11) {
    ajustaEquipo(t, "A", Number(vs[1]));
    ajustaEquipo(t, "B", Number(vs[2]));
    hechos.push(`Ahora ${vs[1]} contra ${vs[2]}`);
  } else if (/(m[aá]s|un|a[ñn]ade)\s+jugador(es)?(\s+m[aá]s)?|jugador(es)?\s+m[aá]s/.test(s) && !/menos/.test(s)) {
    const n = num(new RegExp(`${NUM}\\s+jugador`).exec(s)?.[1]) || 1;
    recuenta(t);
    ajustaEquipo(t, "A", t.jugadoresA + n);
    ajustaEquipo(t, "B", t.jugadoresB + n);
    hechos.push(`${n} jugador${n > 1 ? "es" : ""} más por equipo`);
  } else if (/menos\s+jugador|jugador(es)?\s+menos|quita\s+(un\s+)?jugador/.test(s)) {
    recuenta(t);
    ajustaEquipo(t, "A", t.jugadoresA - 1);
    ajustaEquipo(t, "B", t.jugadoresB - 1);
    hechos.push("Un jugador menos por equipo");
  } else if (/superioridad/.test(s)) {
    recuenta(t);
    ajustaEquipo(t, "A", t.jugadoresB + 1);
    hechos.push("Superioridad de uno para los blancos");
  }

  /* Porteros. */
  if (/sin\s+porter/.test(s)) {
    t.fichas.filter((f) => f.portero).forEach((f) => quitaFicha(t, f.id));
    t.porterias = 0;
    hechos.push("Sin porteros ni porterías grandes");
  } else if (/(con|a[ñn]ade|pon)\s+(dos\s+)?porter/.test(s)) {
    if (!t.fichas.some((f) => f.portero && f.equipo === "B")) anadeFicha(t, { id: "PB", equipo: "B", portero: true, rotulo: "1" }, { x: t.largo - 0.8, y: t.ancho / 2 });
    if (/dos\s+porter|porter[ií]as?\s+grandes/.test(s) && !t.fichas.some((f) => f.portero && f.equipo === "A")) anadeFicha(t, { id: "PA", equipo: "A", portero: true, rotulo: "1" }, { x: 0.8, y: t.ancho / 2 });
    t.porterias = Math.max(t.porterias, t.fichas.filter((f) => f.portero).length);
    hechos.push("Con porteros");
  }

  /* Espacio: «40x30», «más espacio», «menos espacio». */
  const medida = /(\d{2,3})\s*[x×]\s*(\d{1,2})/.exec(s);
  if (medida && !(Number(medida[1]) <= 11 && Number(medida[2]) <= 11)) {
    escalaEspacio(t, Number(medida[1]), Number(medida[2]));
    hechos.push(`Espacio de ${t.largo}×${t.ancho} m`);
  } else if (/m[aá]s\s+(espacio|grande|amplio)|ampl[ií]a|agranda|campo\s+m[aá]s\s+grande/.test(s)) {
    escalaEspacio(t, t.largo * 1.15, t.ancho * 1.15);
    hechos.push(`Más espacio: ${t.largo}×${t.ancho} m`);
  } else if (/menos\s+espacio|m[aá]s\s+peque|reduc|achica|espacio\s+reducido/.test(s)) {
    escalaEspacio(t, t.largo * 0.85, t.ancho * 0.85);
    hechos.push(`Menos espacio: ${t.largo}×${t.ancho} m`);
  }

  /* Toques. */
  const toques = new RegExp(`(?:m[aá]ximo\\s+(?:de\\s+)?|a\\s+)?${NUM}\\s+toques?`).exec(s);
  if (/toques?\s+libres?|libre\s+de\s+toques/.test(s)) {
    ponRegla(t, /toque/i, null);
    hechos.push("Toques libres");
  } else if (toques) {
    const n = num(toques[1]);
    if (n >= 1 && n <= 5) {
      ponRegla(t, /toque/i, n === 1 ? "Juego a un toque" : `Máximo ${n} toques por jugador`);
      hechos.push(n === 1 ? "A un toque" : `Máximo ${n} toques`);
    }
  }

  /* Series, minutos y descanso. */
  const series = new RegExp(`${NUM}\\s+series`).exec(s);
  if (series) {
    t.series = Math.round(limita(num(series[1]), LIMITES.series));
    hechos.push(`${t.series} series`);
  }
  const descanso = new RegExp(`descans\\w*\\s+(?:de\\s+)?${NUM}\\s*(?:min|minutos|′|')`).exec(s);
  if (descanso) {
    t.descanso = Math.round(limita(num(descanso[1]), LIMITES.descanso) * 2) / 2;
    hechos.push(`Descanso de ${minutosTexto(t.descanso)}`);
  }
  const minutos = new RegExp(`(?:series\\s+de\\s+|de\\s+)?${NUM}\\s*(?:min|minutos|′|')`).exec(s.replace(/descans\w*\s+(?:de\s+)?\S+\s*(?:min|minutos|′|')/, ""));
  if (minutos) {
    t.minutos = Math.round(limita(num(minutos[1]), LIMITES.minutos) * 2) / 2;
    hechos.push(`Series de ${minutosTexto(t.minutos)}`);
  }
  if (!minutos && !series && /m[aá]s\s+corta|acorta/.test(s)) {
    t.minutos = Math.max(1, Math.round(t.minutos * 0.75 * 2) / 2);
    hechos.push(`Series más cortas: ${minutosTexto(t.minutos)}`);
  }

  /* Intensidad. */
  if (/(m[aá]s|sube\s+la)\s+intensidad|intensidad\s+alta/.test(s)) {
    t.intensidad = Math.min(5, t.intensidad + 1);
    hechos.push(`Intensidad ${t.intensidad}/5`);
  } else if (/(menos|baja\s+la)\s+intensidad|intensidad\s+baja|m[aá]s\s+suave/.test(s)) {
    t.intensidad = Math.max(1, t.intensidad - 1);
    hechos.push(`Intensidad ${t.intensidad}/5`);
  }

  /* Miniporterías / zonas. */
  if (/mini\s*porter/.test(s)) {
    ponRegla(t, /miniporter/i, "Tras robo, gol en cualquiera de las dos miniporterías de la línea de salida");
    hechos.push("Miniporterías para el que roba");
  }
  if (/carril/.test(s) && t.zonas !== "carriles") {
    t.zonas = "carriles";
    hechos.push("Carriles exteriores marcados");
  }

  recuenta(t);
  if (!hechos.length) {
    ponRegla(t, /^Ajuste pedido:/i, `Ajuste pedido: ${pedido.trim().slice(0, 160)}`);
  }
  return { tarea: t, hechos };
}

/* ------------------------------------------------------------------ */
/*  GEMINI: ESQUEMA E INSTRUCCIONES                                    */
/* ------------------------------------------------------------------ */

const PUNTO_SCHEMA = { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"] };
const POS_SCHEMA = { type: "object", properties: { id: { type: "string" }, x: { type: "number" }, y: { type: "number" } }, required: ["id", "x", "y"] };
const LISTA = { type: "array", items: { type: "string" } };

export const TAREA_SCHEMA = {
  type: "object",
  properties: {
    titulo: { type: "string" },
    tipo: { type: "string", enum: TIPOS_TAREA_IA },
    fase: { type: "string", enum: FASES_IA },
    objetivos: LISTA,
    situacion: { type: "string", enum: ["centro", "area"] },
    zonas: { type: "string", enum: ["ninguna", "carriles", "tercios", "mitad"] },
    porterias: { type: "integer" },
    largo: { type: "number" },
    ancho: { type: "number" },
    series: { type: "integer" },
    minutos: { type: "number" },
    descanso: { type: "number" },
    intensidad: { type: "integer" },
    descripcion: { type: "string" },
    organizacion: { type: "string" },
    reglas: LISTA,
    puntosClave: LISTA,
    variantes: LISTA,
    errores: LISTA,
    fichas: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, equipo: { type: "string", enum: ["A", "B", "C"] }, portero: { type: "boolean" }, rotulo: { type: "string" } },
        required: ["id", "equipo", "rotulo"],
      },
    },
    fases: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nombre: { type: "string" },
          texto: { type: "string" },
          inicio: { type: "array", items: POS_SCHEMA },
          fin: { type: "array", items: POS_SCHEMA },
          balon: PUNTO_SCHEMA,
          balonFin: PUNTO_SCHEMA,
        },
        required: ["nombre", "texto", "inicio", "fin", "balon", "balonFin"],
      },
    },
  },
  required: ["titulo", "tipo", "fase", "objetivos", "situacion", "zonas", "porterias", "largo", "ancho", "series", "minutos", "descanso", "intensidad", "descripcion", "organizacion", "reglas", "puntosClave", "variantes", "errores", "fichas", "fases"],
};

export const PROPUESTAS_SCHEMA = {
  type: "object",
  properties: { tareas: { type: "array", items: TAREA_SCHEMA } },
  required: ["tareas"],
};

export const CAMBIO_SCHEMA = {
  type: "object",
  properties: { cambios: LISTA, tarea: TAREA_SCHEMA },
  required: ["cambios", "tarea"],
};

const CONVENCION = `CONVENCIÓN DEL CAMPO (obligatoria):
- Coordenadas en METROS dentro del espacio de la tarea: x de 0 a "largo", y de 0 a "ancho". Nada fuera de [-2, largo+2] × [-2, ancho+2].
- Equipo "A" = blancos, el nuestro, ataca hacia x = largo. Equipo "B" = azules. "C" = comodín (juega con el que tiene el balón).
- Ids: A1, A2… / B1, B2… / C1… ; porteros "PA" (equipo A, en x≈0.8) y "PB" (equipo B, en x≈largo-0.8) con portero=true. Rótulo = dorsal corto o "C".
- "porterias": 0, 1 (en x = largo) o 2 (también en x = 0). "situacion": "area" si la tarea se juega junto a una portería real (el espacio arranca en la línea de fondo), si no "centro".
- 2 a 4 fases. Cada fase lista TODAS las fichas en "inicio" y en "fin" (mismos ids que "fichas"); el inicio de una fase es el fin de la anterior. "balon"/"balonFin": dónde está el balón al empezar y al acabar la fase (en el pie de un jugador o en un punto). Los movimientos deben ser realistas (≤ 15 m por fase) y explicar la idea de la tarea.
- Rangos: jugadores por equipo 1-11, comodines 0-6, largo 10-100, ancho 8-68, series 1-10, minutos 0.5-30, descanso 0-10, intensidad 1-5.
- "tipo" y "fase" usan el vocabulario de la hoja de registro del club. Textos en español de España, de entrenador a entrenador, frases cortas.`;

export function instruccionesPropuesta(o: Objetivos) {
  const pedidos = objetivosEnTexto(o);
  return `Eres entrenador UEFA Pro del Real Madrid Castilla (Primera Federación) y diseñas tareas de entrenamiento.
Diseña TRES tareas DISTINTAS entre sí (formato, espacio y lógica diferentes) para estos objetivos:
${pedidos.length ? pedidos.map((p) => `- ${p}`).join("\n") : "- Libre: tres tareas útiles para un microciclo de filial"}

${CONVENCION}

Devuelve {"tareas":[t1,t2,t3]} con el esquema dado.`;
}

export function instruccionesCambio(t: Tarea, pedido: string) {
  const sinMeta: Partial<Tarea> = { ...t };
  delete sinMeta.motor;
  delete sinMeta.id;
  return `Eres entrenador UEFA Pro del Real Madrid Castilla. Esta es una tarea de entrenamiento en JSON:
${JSON.stringify(sinMeta)}

El entrenador pide este cambio: «${pedido}»

Devuelve la tarea COMPLETA modificada (mismas convenciones, cambia solo lo necesario, ajusta fichas y fases si cambian jugadores o espacio) y en "cambios" una lista corta de lo que has cambiado.

${CONVENCION}`;
}

/** Dónde se dibujan las porterías grandes: la de x = largo y/o la de x = 0. */
export function porteriasDe(t: Pick<Tarea, "porterias" | "fichas">) {
  const pa = t.fichas.some((f) => f.portero && f.equipo === "A");
  const pb = t.fichas.some((f) => f.portero && f.equipo === "B");
  return {
    derecha: t.porterias >= 2 || (t.porterias === 1 && (pb || !pa)),
    izquierda: t.porterias >= 2 || (t.porterias === 1 && pa && !pb),
  };
}
