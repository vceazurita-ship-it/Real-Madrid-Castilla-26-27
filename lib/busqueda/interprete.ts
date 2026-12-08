/**
 * EL INTÉRPRETE DEL BUSCADOR (Ctrl+K, 08/12/2026).
 *
 * Convierte lo que se escribe en la paleta en destinos concretos: «posesión
 * del Zaragoza» → Posesión por zonas con el Zaragoza elegido; «delantero que
 * más y mejor remata» → la respuesta (nombre y cifra) y el scout de la liga
 * ordenado. Sólo reglas y vocabulario (lib/busqueda/vocabulario.ts), nada de
 * IA de pago.
 *
 * Tres pasos:
 *
 *   1. **Quién**: equipos (los 40 de los dos grupos, con sus apodos), los
 *      rivales de la hoja, nuestros jugadores (plantilla + Wyscout) y los de
 *      la liga. Lo que se reconoce como nombre sale del texto.
 *   2. **Qué**: con lo que queda, el tema (posesión, balón parado, goles,
 *      GPS, rupturas, valoraciones…), el puesto, el superlativo y el lado.
 *      Cada regla da uno o varios destinos con su dirección, parámetros
 *      incluidos (`?equipo=`, `?vista=`, `?area=`, `?jugador=`…).
 *   3. **Dónde**: lo que queda, contra el índice de bloques de todas las
 *      pantallas (scripts/indice-busqueda.mjs), para «En las pantallas».
 *
 * Cada dirección puede llevar `#ir=<texto>` (y `#pulsa=<texto>`): el
 * componente `IrAlPunto` del layout baja hasta ese bloque y lo resalta.
 *
 * Sin React ni navegador: se prueba en Node (scripts/indice-busqueda.mjs
 * escribe el índice; el intérprete se puede ejecutar con él).
 */

import { canoniza, CANONICAS, FORMAS, MINUTOS_RESPUESTA, NOMBRE_PUESTO, pliega, PUESTO_DE_PALABRA, RANKINGS, VACIAS, type PuestoBusqueda, type Ranking } from "./vocabulario";

/* ------------------------------------------------------------------ */
/*  TIPOS                                                              */
/* ------------------------------------------------------------------ */

/** public/data/indice-busqueda.json */
export type IndiceBusqueda = {
  version: number;
  generado: string;
  /** [ruta, título, sección del menú] */
  pantallas: [string, string, string][];
  /** [pantalla, consulta, título, ir («» = el título, «-» = nada), bolsa, padre] */
  items: [number, string, string, string, string, number][];
  /** [nombre (Wyscout), grupo (0 = el nuestro), goleadores [nombre, goles]] */
  equipos: [string, number, [string, number][]][];
  /** [nombre, equipo, puesto, minutos] */
  jugadores: [string, number, string, number][];
  /** «DEL|remates» → [nombre, equipo, minutos, valor…] */
  rankings: Record<string, (string | number | null)[][]>;
};

export type JugadorPropio = { id?: string; nombre: string; apodo?: string };

export type ContextoBusqueda = {
  indice: IndiceBusqueda | null;
  /** Los equipos de la hoja de rivales (orden del calendario). */
  rivales: string[];
  /** El próximo rival (calendario), o null. */
  proximo: string | null;
  plantilla: JugadorPropio[];
  /** ¿Puede abrir esta ruta (sin consulta) quien busca? Los permisos del menú. */
  puede: (ruta: string) => boolean;
};

export type Destino = { href: string; titulo: string; detalle: string; puntos: number };
export type Respuesta = { titulo: string; lineas: string[]; fuente: string; href: string };
export type ResultadoBusqueda = { respuesta: Respuesta | null; irA: Destino[]; enPantallas: Destino[] };

/* ------------------------------------------------------------------ */
/*  DIRECCIONES                                                        */
/* ------------------------------------------------------------------ */

const enc = encodeURIComponent;

/** `ruta` con su consulta y, si se pide, el ancla para IrAlPunto. */
export function direccion(ruta: string, consulta: Record<string, string | null | undefined> = {}, punto: { ir?: string[]; pulsa?: string[] } = {}): string {
  const [camino, previa = ""] = ruta.split("?");
  const q = new URLSearchParams(previa);
  for (const [k, v] of Object.entries(consulta)) if (v) q.set(k, v);
  const hash = new URLSearchParams();
  for (const p of punto.pulsa ?? []) if (p) hash.append("pulsa", p);
  for (const t of punto.ir ?? []) if (t) hash.append("ir", t);
  const qs = q.toString();
  const hs = hash.toString();
  return `${camino}${qs ? `?${qs}` : ""}${hs ? `#${hs}` : ""}`;
}

const caminoDe = (href: string) => href.split(/[?#]/)[0] || "/";

/** Lo mismo que `hrefJugador` (components/individual/EnlacesJugador.tsx), sin React. */
function hrefPropio(destino: "ficha" | "valoraciones" | "videos" | "seguimiento" | "data" | "notas", j: JugadorPropio): string {
  const ficha = j.id ? `/individual?player=${enc(j.id)}` : `/individual?nombre=${enc(j.nombre)}`;
  switch (destino) {
    case "ficha":
      return ficha;
    case "valoraciones":
    case "videos":
    case "seguimiento":
      return `${ficha}&pestana=${destino}`;
    case "data":
      return `/data-analisis?area=individual&jugador=${enc(j.nombre)}`;
    case "notas":
      return j.id ? `/ratings?player=${enc(j.id)}` : `/ratings?jugador=${enc(j.nombre)}`;
  }
}

/* ------------------------------------------------------------------ */
/*  LO PREPARADO (una vez por índice y contexto)                       */
/* ------------------------------------------------------------------ */

type Equipo = {
  /** Nombre de Wyscout (el que entienden Análisis de datos y Sus goles). */
  nombre: string;
  /** Nombre en la hoja de rivales, si lo es. */
  rival: string | null;
  esCastilla: boolean;
  grupo: number | null;
  goleadores: [string, number][];
};

type JugadorLiga = { nombre: string; equipo: Equipo | null; puesto: string; minutos: number };

type Alias<T> = { forma: string; que: T };

type Preparado = {
  equipos: Equipo[];
  aliasEquipo: Alias<Equipo>[];
  aliasPropio: Alias<JugadorPropio>[];
  aliasLiga: Alias<JugadorLiga>[];
  items: { p: number; consulta: string; titulo: string; ir: string; padre: number; tt: string[]; bt: Set<string>; pt: Set<string> }[];
  /** Todas las palabras del índice: lo que no esté aquí no se busca (un equipo de otra liga, una errata). */
  conocidas: Set<string>;
};

/** Palabras que no distinguen a un equipo. */
const GENERICAS = new Set(["real", "club", "cd", "ud", "sd", "fc", "cf", "rc", "ad", "sad", "de", "del", "la", "el", "b", "ii", "c", "cp", "ce", "cdf", "1924", "sociedad", "deportiva"]);

/** Apodos que no salen del nombre. La clave es una palabra del nombre ya plegada. */
const APODOS_EQUIPO: Record<string, string[]> = {
  castilla: ["castilla", "el castilla", "nosotros", "nuestro", "nuestra", "nuestros", "nuestras", "rmcf", "real madrid castilla", "real madrid ii", "rm castilla", "filial"],
  gimnastic: ["nastic", "gimnastic"],
  atletico: ["atleti", "atletico b", "atletico madrileno", "atletico de madrid b"],
  fabril: ["depor b", "deportivo b", "fabril"],
  athletic: ["bilbao athletic", "athletic b"],
  villarreal: ["villarreal b"],
  murcia: ["murcia"],
  jaen: ["jaen"],
};

const esCastilla = (n: string) => /castilla|real madrid ii/i.test(pliega(n));

const nucleo = (n: string) => pliega(n).split(" ").filter((w) => w && !GENERICAS.has(w));

const cache = new WeakMap<object, { clave: string; prep: Preparado }>();

function prepara(ctx: ContextoBusqueda): Preparado {
  const indice = ctx.indice ?? { version: 0, generado: "", pantallas: [], items: [], equipos: [], jugadores: [], rankings: {} };
  const firma = `${ctx.rivales.join("|")}#${ctx.plantilla.length}#${ctx.proximo ?? ""}`;
  const guardado = cache.get(indice);
  if (guardado && guardado.clave === firma) return guardado.prep;

  /* Equipos: los 40 de Wyscout, y los de la hoja de rivales casados con ellos. */
  const equipos: Equipo[] = indice.equipos.map(([nombre, grupo, goleadores]) => ({ nombre, rival: null, esCastilla: esCastilla(nombre), grupo, goleadores }));
  for (const r of ctx.rivales) {
    const n = nucleo(r);
    const casa = equipos.find((e) => pliega(e.nombre) === pliega(r)) ?? equipos.find((e) => { const m = nucleo(e.nombre); return n.length > 0 && n.every((w) => m.includes(w)); }) ?? equipos.find((e) => nucleo(e.nombre).some((w) => w.length >= 5 && n.includes(w)));
    if (casa) casa.rival ??= r;
    else equipos.push({ nombre: r, rival: r, esCastilla: esCastilla(r), grupo: 0, goleadores: [] });
  }

  /* Palabras que salen en los títulos de las pantallas: no sirven de apellido suelto. */
  const deTitulos = new Set<string>();
  for (const it of indice.items) for (const w of pliega(it[2]).split(" ")) deTitulos.add(w);
  const comun = (w: string) => w.length < 4 || VACIAS.has(w) || FORMAS.has(w) || CANONICAS.has(w) || deTitulos.has(w) || /^\d+$/.test(w);

  const aliasEquipo: Alias<Equipo>[] = [];
  const cuantasVeces = new Map<string, number>();
  for (const e of equipos) for (const w of new Set(nucleo(e.nombre))) cuantasVeces.set(w, (cuantasVeces.get(w) ?? 0) + 1);
  for (const e of equipos) {
    const n = nucleo(e.nombre);
    const formas = new Set<string>([pliega(e.nombre)]);
    if (n.join(" ").length >= 4) formas.add(n.join(" "));
    for (const w of n) if (w.length >= 4 && cuantasVeces.get(w) === 1 && !VACIAS.has(w) && !CANONICAS.has(w)) formas.add(w);
    for (const w of n) for (const a of APODOS_EQUIPO[w] ?? []) formas.add(pliega(a));
    if (e.rival) formas.add(pliega(e.rival));
    for (const f of formas) aliasEquipo.push({ forma: f, que: e });
  }

  /* Los nuestros: la plantilla de la hoja y los del Castilla en Wyscout. */
  const propios: JugadorPropio[] = [...ctx.plantilla];
  const castilla = equipos.findIndex((e) => e.esCastilla);
  for (const [nombre, eq] of indice.jugadores) {
    if (eq !== castilla) continue;
    const ap = pliega(nombre).split(" ").pop() ?? "";
    if (!propios.some((p) => pliega(p.nombre) === pliega(nombre) || (ap.length >= 4 && pliega(`${p.nombre} ${p.apodo ?? ""}`).split(" ").includes(ap)))) propios.push({ nombre });
  }
  const aliasPropio: Alias<JugadorPropio>[] = [];
  const vecesPropio = new Map<string, number>();
  const palabrasPropio = (j: JugadorPropio) => [...new Set(pliega(`${j.nombre} ${j.apodo ?? ""}`).split(" "))];
  for (const j of propios) for (const w of palabrasPropio(j)) vecesPropio.set(w, (vecesPropio.get(w) ?? 0) + 1);
  for (const j of propios) {
    const formas = new Set<string>([pliega(j.nombre)]);
    if (j.apodo && pliega(j.apodo).length >= 3) formas.add(pliega(j.apodo));
    const nombre = pliega(j.nombre).split(" ");
    /* Los apellidos (no el nombre de pila, que se repite y confunde), si sólo los lleva él. */
    for (const w of nombre.length > 1 ? nombre.slice(1) : nombre) if (w.length >= 4 && vecesPropio.get(w) === 1 && !VACIAS.has(w) && !CANONICAS.has(w) && !FORMAS.has(w)) formas.add(w);
    for (const f of formas) aliasPropio.push({ forma: f, que: j });
  }

  /* Los de la liga (sin los nuestros). */
  const aliasLiga: Alias<JugadorLiga>[] = [];
  const vecesLiga = new Map<string, number>();
  const liga: JugadorLiga[] = indice.jugadores.filter(([, eq]) => eq !== castilla).map(([nombre, eq, puesto, minutos]) => ({ nombre, equipo: equipos[eq] ?? null, puesto, minutos }));
  for (const j of liga) for (const w of new Set(pliega(j.nombre).split(" "))) vecesLiga.set(w, (vecesLiga.get(w) ?? 0) + 1);
  for (const j of liga) {
    const formas = new Set<string>([pliega(j.nombre)]);
    const ws = pliega(j.nombre).split(" ");
    for (const w of ws.length > 1 ? ws.slice(1) : ws) if (w.length >= 5 && vecesLiga.get(w) === 1 && !comun(w) && !aliasEquipo.some((a) => a.forma === w)) formas.add(w);
    for (const f of formas) if (f.length >= 4) aliasLiga.push({ forma: f, que: j });
  }

  const porLargo = <T>(xs: Alias<T>[]) => xs.sort((a, b) => b.forma.length - a.forma.length);

  const items = indice.items.map(([p, consulta, titulo, ir, bolsa, padre]) => ({
    p,
    consulta,
    titulo,
    ir,
    padre,
    tt: canoniza(titulo).split(" ").filter(Boolean),
    bt: new Set(bolsa.split(" ").filter(Boolean)),
    pt: new Set(canoniza(`${indice.pantallas[p]?.[1] ?? ""}`).split(" ")),
  }));

  const conocidas = new Set<string>();
  for (const it of items) {
    for (const w of it.tt) conocidas.add(w);
    for (const w of it.bt) conocidas.add(w);
    for (const w of it.pt) conocidas.add(w);
  }

  const prep: Preparado = { equipos, aliasEquipo: porLargo(aliasEquipo), aliasPropio: porLargo(aliasPropio), aliasLiga: porLargo(aliasLiga), items, conocidas };
  cache.set(indice, { clave: firma, prep });
  return prep;
}

/* ------------------------------------------------------------------ */
/*  1. QUIÉN                                                           */
/* ------------------------------------------------------------------ */

/** Busca la primera forma que esté entera en el texto y la quita. */
function saca<T>(texto: string, alias: Alias<T>[]): { que: T; forma: string; resto: string } | null {
  const t = ` ${texto} `;
  for (const a of alias) {
    if (t.includes(` ${a.forma} `)) return { que: a.que, forma: a.forma, resto: t.replace(` ${a.forma} `, " ").trim() };
  }
  return null;
}

const fmt = (v: number | string | null | undefined) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",")) : "");

/* ------------------------------------------------------------------ */
/*  EL INTÉRPRETE                                                      */
/* ------------------------------------------------------------------ */

export function interpreta(texto: string, ctx: ContextoBusqueda): ResultadoBusqueda {
  const vacio: ResultadoBusqueda = { respuesta: null, irA: [], enPantallas: [] };
  const plano = pliega(texto);
  if (plano.length < 2) return vacio;

  const prep = prepara(ctx);
  const indice = ctx.indice;

  /* 1. Quién. */
  let resto = plano;
  const propio = saca(resto, prep.aliasPropio);
  if (propio) resto = propio.resto;
  const eq = saca(resto, prep.aliasEquipo);
  if (eq) resto = eq.resto;
  const ligaJ = !propio ? saca(resto, prep.aliasLiga) : null;
  if (ligaJ) resto = ligaJ.resto;

  /* 2. Qué. */
  const canon = canoniza(resto);
  const T = new Set(canon.split(" ").filter(Boolean));
  const tiene = (...ws: string[]) => ws.some((w) => T.has(w));
  const pideRival = T.has("rival") || T.has("rivales") || T.has("proximo");

  const proximo = ctx.proximo ? (prep.equipos.find((e) => e.rival === ctx.proximo) ?? prep.equipos.find((e) => pliega(e.nombre) === pliega(ctx.proximo!)) ?? { nombre: ctx.proximo, rival: ctx.proximo, esCastilla: false, grupo: 0, goleadores: [] }) : null;
  let equipo: Equipo | null = eq?.que ?? null;
  if (!equipo && pideRival && proximo) equipo = proximo;
  const esElProximo = !!equipo && !!proximo && equipo.nombre === proximo.nombre;
  const nombreEq = equipo ? (equipo.esCastilla ? "Castilla" : (equipo.rival ?? equipo.nombre)) : "";
  const conProximo = esElProximo ? " (próximo rival)" : "";
  /** El nombre que entiende cada pantalla en `?equipo=`. */
  const enUrl = (e: Equipo, deRivales: boolean) => (deRivales ? (e.rival ?? e.nombre) : e.nombre);
  const esRival = (e: Equipo | null) => !!e && !e.esCastilla && (!!e.rival || e.grupo === 0);

  const puesto: PuestoBusqueda | null = (Object.entries(PUESTO_DE_PALABRA).find(([w]) => T.has(w))?.[1] as PuestoBusqueda | undefined) ?? null;
  const sentido: "mas" | "menos" | null = T.has("s_menos") ? "menos" : T.has("s_mas") ? "mas" : null;
  const contra = T.has("contra");
  const quien = T.has("quien") || T.has("goleador");

  const destinos: Destino[] = [];
  let respuesta: Respuesta | null = null;
  const pon = (href: string, titulo: string, detalle: string, puntos: number) => {
    if (!ctx.puede(caminoDe(href))) return;
    if (destinos.some((d) => d.href === href)) return;
    destinos.push({ href, titulo, detalle, puntos });
  };
  const jp = propio?.que ?? null;
  const apellido = jp ? (propio!.forma.split(" ").length === 1 ? propio!.forma : (pliega(jp.nombre).split(" ").pop() ?? propio!.forma)) : "";
  const nombreJp = jp ? jp.apodo || jp.nombre : "";

  /* --- Rankings de la liga: «delantero que más y mejor remata» --- */
  const ranking: Ranking | null =
    !equipo && !jp && (sentido || quien || puesto)
      ? (RANKINGS.find((r) => r.clave === "remates" && T.has("remate")) ?? RANKINGS.find((r) => r.pide.every((w) => T.has(w))) ?? (T.has("goleador") ? RANKINGS.find((r) => r.clave === "goles")! : null))
      : null;
  if (ranking && indice) {
    const p = puesto ?? (ranking.clave === "paradas" ? "POR" : "todos");
    const filas = indice.rankings[`${p}|${ranking.clave}${sentido === "menos" ? "|menos" : ""}`] ?? [];
    const consulta: Record<string, string> = { orden: ranking.columnas.join(",") };
    if (p !== "todos") consulta.puesto = p;
    if (sentido === "menos") consulta.sentido = "menos";
    const href = direccion("/scout-liga", consulta, { ir: ["La clasificación"] });
    const varios = NOMBRE_PUESTO[p].varios;
    const titulo = sentido === "menos" ? `${varios}: los que menos (${ranking.rotulos.join(" y ")})` : `${varios} que ${ranking.verbo}`;
    if (filas.length && ctx.puede("/scout-liga")) {
      respuesta = {
        titulo,
        lineas: filas.slice(0, 3).map((f, i) => {
          const [nombre, e, minutos, ...vs] = f;
          const club = typeof e === "number" ? (indice.equipos[e]?.[0] ?? "") : "";
          return `${i + 1}. ${nombre}${club ? ` (${club})` : ""} · ${vs.map((v, k) => `${fmt(v)} ${ranking.rotulos[k] ?? ""}`.trim()).join(" · ")} · ${minutos}′`;
        }),
        fuente: `Wyscout · los dos grupos · ${MINUTOS_RESPUESTA}′ o más${ranking.columnas.length > 1 ? " · por la media de sus percentiles en el puesto" : ""}`,
        href,
      };
    }
    pon(href, `Jugadores de la liga · ${varios.toLowerCase()} por ${ranking.rotulos.join(" y ")}`, "Scout de la liga, ya ordenado", 100);
    pon(direccion("/data-analisis", { area: "buscador" }), "Buscador de la categoría (Opta)", "Análisis de datos · por puesto, edad y métrica", 55);
  }

  /* «el mejor lateral», sin decir en qué: el scout de la liga con ese puesto, por índice. */
  if (!ranking && puesto && (sentido || quien) && !equipo && !jp && destinos.length === 0) {
    pon(direccion("/scout-liga", { puesto }, { ir: ["La clasificación"] }), `Jugadores de la liga · ${NOMBRE_PUESTO[puesto].varios.toLowerCase()} por índice`, "Scout de la liga · el índice de su puesto (Wyscout y Opta)", 95);
  }

  /* --- Posesión --- */
  if (T.has("posesion")) {
    const e = equipo && !equipo.esCastilla ? equipo : null;
    /* «la posesión de tal equipo», sin nombre: la pantalla, para elegirlo allí. */
    const cualquiera = !equipo && /\bequipos?\b/.test(plano);
    pon(
      direccion("/data-analisis", { area: "posesion", equipo: e ? enUrl(e, false) : null }),
      `Posesión por zonas · ${e ? nombreEq : cualquiera ? "cualquier equipo" : "Castilla"}`,
      cualquiera ? "Análisis de datos · el equipo se elige arriba de la pantalla" : `Análisis de datos · posesión y secuencias de pase${conProximo}`,
      100,
    );
    pon(direccion("/data-analisis", { area: "estilos", equipo: e ? enUrl(e, false) : null }), "Estilos de juego", "Análisis de datos · quién domina el balón y quién aprieta", 50);
  }

  /* --- Cómo juega --- */
  if (T.has("estilo") || (pideRival && T.size <= 2 && !jp && !tiene("abp", "corner", "gol", "goleador", "plan", "posesion", "video", "presion"))) {
    if (equipo?.esCastilla) {
      pon("/game-model", "Modelo de juego", "Identidad · principios", 90);
      pon(direccion("/data-analisis", { area: "campo" }), "Partido en el campo", "Análisis de datos · por momentos", 80);
    } else if (equipo) {
      if (esElProximo) pon(direccion("/scout-rival-collective", { equipo: enUrl(equipo, true) }), `Cómo juega · ${nombreEq}`, "Próximo rival · sistema y fases", 100);
      pon(direccion("/data-analisis", { area: "equipo", equipo: enUrl(equipo, false) }), `Un equipo de un vistazo · ${nombreEq}`, `Análisis de datos · cómo le va, cómo juega y quién lo hace${conProximo}`, 90);
      if (esRival(equipo)) pon(direccion("/rivals", { equipo: enUrl(equipo, true) }, { ir: ["Cómo juega"] }), `Ficha del rival · ${nombreEq}`, "Plantillas rivales · cómo juega contra la categoría", 70);
    } else {
      pon("/scout-rival-collective", "Cómo juega el próximo rival", "Próximo rival · sistema y fases", 90);
    }
  }

  /* --- Balón parado --- */
  if (tiene("abp", "corner", "faltaabp", "saquebanda", "penalti") || (T.has("falta") && T.has("abp"))) {
    const queIr = T.has("corner") ? "Córner" : T.has("saquebanda") ? "Banda" : T.has("penalti") ? "Penalti" : T.has("faltaabp") ? "Falta" : "";
    const que = T.has("corner") ? "Córners" : T.has("saquebanda") ? "Saques de banda" : T.has("penalti") ? "Penaltis" : T.has("faltaabp") ? "Faltas" : "Balón parado";
    if (equipo && !equipo.esCastilla) {
      pon(direccion("/scout-rival-abp", { equipo: enUrl(equipo, true) }, { ir: queIr ? [queIr] : [] }), `${que} · ${nombreEq}`, `Su balón parado${conProximo}`, 100);
      if (T.has("penalti")) pon(direccion("/data-analisis", { area: "penaltis" }), "Penaltis de la categoría", "Análisis de datos · dónde se tiran y quién los para", 70);
      pon(direccion("/abp-pizarra", { equipo: enUrl(equipo, true) }), `Pizarra ABP · ${nombreEq}`, "Marcas y plan contra su balón parado", 60);
    } else {
      const favor = T.has("saquebanda") ? "/throw-ins" : "/setpieces";
      const enContra = T.has("saquebanda") ? "/throw-ins-def" : "/setpieces_def";
      const punto = { ir: queIr ? [queIr] : [] };
      pon(direccion(contra ? enContra : favor, {}, punto), `${que} · ${contra ? "en contra" : "a favor"} del Castilla`, contra ? "ABP del partido · en contra" : "ABP del partido · a favor", 100);
      pon(direccion(contra ? favor : enContra, {}, punto), `${que} · ${contra ? "a favor" : "en contra"} del Castilla`, contra ? "ABP del partido · a favor" : "ABP del partido · en contra", 80);
      if (T.has("penalti")) pon(direccion("/data-analisis", { area: "penaltis" }), "Penaltis", "Análisis de datos · dónde se tiran, quién los mete y quién los para", 75);
      if (!T.has("saquebanda")) pon(direccion("/data-analisis", { area: "abp" }), "Nuestro balón parado", "Análisis de datos · Wyscout y Opta", 60);
    }
  }

  /* --- Goles --- */
  if (tiene("gol", "goleador") && !ranking) {
    const e = equipo ?? null;
    if (e && quien) {
      const lista = e.goleadores;
      const hrefFicha = esRival(e) ? direccion("/rivals", { equipo: enUrl(e, true) }, { ir: ["Quién marca sus goles"] }) : direccion("/analisis-goles", { equipo: enUrl(e, false), vista: "goles" });
      if (lista.length && ctx.puede(caminoDe(hrefFicha))) {
        respuesta = {
          titulo: `Quién marca los goles ${e.esCastilla ? "del Castilla" : `de ${nombreEq}`}`,
          lineas: lista.map(([n, g], i) => `${i + 1}. ${n} · ${g} ${g === 1 ? "gol" : "goles"}`),
          fuente: "Wyscout · Player Stats de esta temporada (liga)",
          href: hrefFicha,
        };
      }
      if (esRival(e)) pon(hrefFicha, `Quién marca sus goles · ${nombreEq}`, `Ficha del rival${conProximo}`, 100);
      pon(direccion("/analisis-goles", { equipo: enUrl(e, false), vista: "goles" }), `Gol a gol · ${nombreEq}`, "Sus goles · cada gol, con su vídeo", 90);
    } else if (e) {
      const lado = contra ? "contra" : null;
      if (T.has("video")) pon(direccion("/analisis-goles", { equipo: enUrl(e, false), lado }, { ir: ["en vídeo", "vídeo"] }), `${contra ? "Goles que encaja" : "Sus goles"} en vídeo · ${nombreEq}`, `Sus goles · el campo y el vídeo${conProximo}`, 100);
      pon(direccion("/analisis-goles", { equipo: enUrl(e, false), lado }), `${contra ? "Goles que encaja" : "Sus goles"} · ${nombreEq}`, `Franjas, casa y fuera, tipología${conProximo}`, 90);
      if (!e.esCastilla) pon(direccion("/data-analisis", { area: "rematesLiga", equipo: enUrl(e, false) }), `Los remates de ${nombreEq}`, "Análisis de datos · desde dónde remata y le rematan", 60);
    } else if (jp) {
      pon(hrefPropio("data", jp), `Datos de ${nombreJp}`, "Análisis de datos · jugador a jugador", 80);
    } else {
      pon(direccion("/analisis-goles", {}, T.has("video") ? { ir: ["en vídeo", "vídeo"] } : {}), "Análisis de goles", "Franjas, casa y fuera, tipología y vídeo", 70);
    }
  }

  /* --- GPS y rupturas (Condicional) --- */
  if (tiene("gps", "hsr", "hmld")) {
    const ir = T.has("hsr") ? ["Carrera rápida (HSR)", "HSR"] : T.has("hmld") ? ["Carga alta (HMLD)", "HMLD"] : [];
    if (jp) pon(direccion("/condicional", {}, { pulsa: [`Ver a ${apellido}`], ir }), `GPS de ${nombreJp}`, "Condicional · su partido, momento a momento", 100);
    else pon(direccion("/condicional", {}, { ir }), "Condicional · GPS del partido", "El equipo por momentos del juego", 90);
  }
  if (T.has("ruptura")) {
    if (jp) {
      pon(direccion("/condicional", {}, { pulsa: [`Ver a ${apellido}`, "Sus rupturas en vídeo"] }), `Rupturas de ${nombreJp}`, "Condicional · sus rupturas en el campo y en vídeo", 100);
      pon(direccion("/condicional", {}, { pulsa: [`Ver a ${apellido}`] }), `GPS de ${nombreJp}`, "Condicional · su partido", 70);
    } else pon(direccion("/condicional", { vista: "acciones" }), "Rupturas, presión y repliegues", "Condicional · acciones", 90);
  }

  /* --- Valoraciones, seguimiento, vídeos y ficha de los nuestros --- */
  if (T.has("valoracion")) {
    if (jp) {
      pon(hrefPropio("notas", jp), `Valoraciones de ${nombreJp}`, "Valoraciones · sus notas partido a partido", 100);
      pon(hrefPropio("valoraciones", jp), `Ficha de ${nombreJp} · valoraciones`, "Ficha del jugador", 75);
    } else pon("/ratings", "Valoraciones", "Las notas de cada partido", 90);
  }
  if (jp && T.has("seguimiento")) pon(hrefPropio("seguimiento", jp), `Seguimiento de ${nombreJp}`, "Ficha del jugador · seguimiento", 95);
  if (jp && T.has("video") && !T.has("ruptura")) pon(hrefPropio("videos", jp), `Vídeos de ${nombreJp}`, "Ficha del jugador · vídeos", 95);
  if (jp && T.has("remate")) pon(hrefPropio("data", jp), `Datos de ${nombreJp}`, "Análisis de datos · remates y el resto, por 90′", 85);

  /* --- Lo demás, con o sin equipo --- */
  if (T.has("quiniela")) pon("/quiniela", "Quiniela", "La de la semana", 100);
  if (T.has("apuesta")) pon("/laboratorio/apuestas", "Apuestas del staff", "Club", 100);
  if (T.has("plan")) {
    const e = equipo && !equipo.esCastilla ? equipo : proximo;
    pon(direccion("/match-preparation", { equipo: e ? enUrl(e, true) : null }), `Plan de partido${e ? ` · ${e.rival ?? e.nombre}` : ""}`, e && proximo && e.nombre === proximo.nombre ? "Próximo rival" : "Partido", 100);
  }
  if (T.has("previa")) pon("/microcycles?informe=previa", "Informe previo", "El de la semana, para el correo", 95);
  if (T.has("postpartido")) {
    pon("/microcycles?informe=post", "Informe post", "El del último partido", 95);
    pon(direccion("/data-analisis", { area: "post" }), "Post del partido", "Análisis de datos · qué pasó y por qué", 85);
  }
  if (T.has("clasificacion")) pon("/collective_history", "Clasificación", "Puntos, tabla e histórico", 90);
  if (T.has("presion")) pon(direccion("/data-analisis", { area: "estilos", equipo: equipo && !equipo.esCastilla ? enUrl(equipo, false) : null }, { ir: ["Presión", "aprieta"] }), `Presión${equipo ? ` · ${nombreEq}` : ""} (PPDA)`, "Análisis de datos · estilos de juego", 85);
  if (T.has("remate") && !ranking && !jp && !tiene("gol")) {
    if (equipo && !equipo.esCastilla) pon(direccion("/data-analisis", { area: "rematesLiga", equipo: enUrl(equipo, false) }), `Los remates de ${nombreEq}`, "Análisis de datos · desde dónde remata y le rematan", 90);
    else pon(direccion("/data-analisis", { area: "remates" }), "Nuestros remates", "Análisis de datos · desde dónde rematamos y nos rematan", 85);
  }
  if (T.has("xg") && equipo && !ranking) pon(direccion("/data-analisis", { area: "equipo", equipo: equipo.esCastilla ? null : enUrl(equipo, false) }, { ir: ["xG"] }), `xG · ${nombreEq}`, "Análisis de datos · un equipo de un vistazo", 80);
  if (T.has("evolucion") && equipo) pon(direccion("/data-analisis", { area: equipo.esCastilla ? "evolucion" : "evolucionLiga", equipo: equipo.esCastilla ? null : enUrl(equipo, false) }), `Jornada a jornada · ${nombreEq}`, "Análisis de datos · evolución contra la media", 85);
  if (tiene("centro", "area") && equipo && !equipo.esCastilla && !ranking) pon(direccion("/scout-rival-area", { equipo: enUrl(equipo, true) }), `Sus centros · ${nombreEq}`, "Área del rival · centros y remates", 85);
  if (T.has("robo") && !ranking) pon("/laboratorio/transiciones", "Robos y transiciones", "Partido jugado", 80);
  if (T.has("perdida")) pon("/laboratorio/perdidas", "Pérdidas y transiciones defensivas", "Partido jugado", 80);
  if (T.has("falta") && !T.has("abp")) pon("/laboratorio/faltas", "Faltas", "Partido jugado · faltas y tarjetas", 75);
  if (T.has("duelo") && !ranking) pon(direccion("/duelos", { equipo: equipo && !equipo.esCastilla ? enUrl(equipo, true) : null }), `Duelos${equipo && !equipo.esCastilla ? ` · ${nombreEq}` : ""}`, "Once contra once", 85);
  if (T.has("viaje")) pon("/desplazamiento", "Viaje", "Desplazamiento · hotel y horario", 85);

  /* --- Sólo un nombre: sus pantallas --- */
  const sinTema = destinos.length === 0;
  if (jp && sinTema) {
    pon(hrefPropio("ficha", jp), `Ficha de ${nombreJp}`, "Ficha del jugador", 100);
    pon(hrefPropio("data", jp), `Datos de ${nombreJp}`, "Análisis de datos · jugador a jugador", 80);
    pon(hrefPropio("notas", jp), `Valoraciones de ${nombreJp}`, "Valoraciones", 70);
    pon(direccion("/condicional", {}, { pulsa: [`Ver a ${apellido}`] }), `GPS de ${nombreJp}`, "Condicional", 60);
  } else if (equipo && sinTema) {
    if (equipo.esCastilla) {
      pon(direccion("/data-analisis", { area: "post" }), "Post del partido", "Análisis de datos · el último partido", 80);
      pon("/collective_history", "Clasificación", "Puntos y tabla", 60);
    } else {
      if (esRival(equipo)) pon(direccion("/rivals", { equipo: enUrl(equipo, true) }), `Ficha del rival · ${nombreEq}`, `Plantilla, once probable y cómo llega${conProximo}`, 100);
      if (esElProximo) pon(direccion("/scout-rival-collective", { equipo: enUrl(equipo, true) }), `Cómo juega · ${nombreEq}`, "Próximo rival", 90);
      pon(direccion("/data-analisis", { area: "equipo", equipo: enUrl(equipo, false) }), `Un equipo de un vistazo · ${nombreEq}`, "Análisis de datos", 85);
      pon(direccion("/analisis-goles", { equipo: enUrl(equipo, false) }), `Sus goles · ${nombreEq}`, "En el campo y en vídeo", 75);
      if (esRival(equipo)) pon(direccion("/scout-rival-abp", { equipo: enUrl(equipo, true) }), `Su balón parado · ${nombreEq}`, "ABP del rival", 70);
    }
  } else if (ligaJ && sinTema) {
    const j = ligaJ.que;
    const e = j.equipo;
    if (e && esRival(e)) {
      pon(direccion("/rivals", { equipo: enUrl(e, true), jugador: j.nombre }), `${j.nombre} · ${e.rival ?? e.nombre}`, "Su ficha en Plantillas rivales", 100);
      pon(direccion("/scout-rival-individual", { equipo: enUrl(e, true), jugador: j.nombre }), `Vídeos de ${j.nombre}`, "Sus jugadores en vídeo", 85);
    }
    pon(direccion("/data-analisis", { area: "individual", jugador: j.nombre }), `Datos de ${j.nombre}`, `Análisis de datos${e ? ` · ${e.nombre}` : ""}`, 80);
  } else if (ligaJ && T.has("video") && ligaJ.que.equipo) {
    const e = ligaJ.que.equipo;
    pon(direccion("/scout-rival-individual", { equipo: enUrl(e, true), jugador: ligaJ.que.nombre }), `Vídeos de ${ligaJ.que.nombre}`, "Sus jugadores en vídeo", 95);
  }

  /* 3. Dónde: el resto contra el índice de bloques. */
  const enPantallas: Destino[] = [];
  if (indice) {
    /* Sin lo que ya dijo quién (el próximo, el rival) ni los superlativos y puestos. */
    const Q = [...T].filter((w) => !VACIAS.has(w) && !/^(s_|p_)/.test(w) && !["quien", "rival", "rivales", "proximo"].includes(w) && w.length >= 2 && (prep.conocidas.has(w) || [...prep.conocidas].some((c) => w.length >= 3 && c.startsWith(w))));
    if (Q.length) {
      const puntuados: { i: number; puntos: number }[] = [];
      prep.items.forEach((it, i) => {
        let suma = 0;
        let casan = 0;
        for (const q of Q) {
          let v = 0;
          if (it.tt.includes(q)) v = 3;
          else if (q.length >= 3 && it.tt.some((w) => w.startsWith(q))) v = 2;
          else if (it.bt.has(q) || it.pt.has(q)) v = 1;
          else if (q.length >= 4 && [...it.bt].some((w) => w.startsWith(q))) v = 0.5;
          if (v > 0) casan++;
          suma += v;
        }
        if (!casan) return;
        const cobertura = casan / Q.length;
        if (cobertura < (Q.length <= 2 ? 1 : 0.6)) return;
        /* Lo que se ve (títulos de bloque y vistas) antes que la fila de la ayuda; más corto, más preciso. */
        const puntos = suma + (cobertura === 1 ? 2 : 0) + (it.padre === -1 ? 0.6 : 0) - Math.min(1, it.tt.length / 12);
        puntuados.push({ i, puntos });
      });
      puntuados.sort((a, b) => b.puntos - a.puntos);
      for (const { i, puntos } of puntuados) {
        const it = prep.items[i];
        const [ruta, tituloPantalla] = indice.pantallas[it.p] ?? ["/", ""];
        const consulta: Record<string, string | null> = Object.fromEntries(new URLSearchParams(it.consulta));
        /* El equipo o el jugador de la pregunta, si la pantalla lo entiende. */
        if (equipo && !equipo.esCastilla) {
          if (ruta === "/data-analisis") consulta.equipo = enUrl(equipo, false);
          else if (["/rivals", "/scout-rival-abp", "/scout-rival-area", "/scout-rival-individual", "/match-preparation", "/duelos", "/abp-pizarra", "/analisis-goles"].includes(ruta)) consulta.equipo = enUrl(equipo, true);
        }
        if (jp && ["/comparative_ind", "/individual_proc"].includes(ruta)) consulta.jugador = jp.nombre;
        const padre = it.padre >= 0 ? prep.items[it.padre] : null;
        const ir = it.ir === "-" ? [] : [it.ir || it.titulo, ...(padre && padre.ir !== "-" ? [padre.ir || padre.titulo] : [])];
        const href = direccion(ruta, consulta, { ir: [...new Set(ir)] });
        if (!ctx.puede(caminoDe(href))) continue;
        if (enPantallas.some((d) => d.href === href) || destinos.some((d) => d.href === href)) continue;
        const vista = it.consulta ? prep.items.find((x) => x.p === it.p && x.consulta === it.consulta && x.ir === "-")?.titulo : null;
        const camino = [tituloPantalla, vista && vista !== it.titulo ? vista : null, padre?.titulo].filter(Boolean).join(" › ");
        enPantallas.push({ href, titulo: it.titulo, detalle: camino, puntos });
        if (enPantallas.length >= 8) break;
      }
    }
  }

  destinos.sort((a, b) => b.puntos - a.puntos);
  return { respuesta, irA: destinos.slice(0, 5), enPantallas };
}
