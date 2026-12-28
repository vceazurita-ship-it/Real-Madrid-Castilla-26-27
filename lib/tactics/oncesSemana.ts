/*
|--------------------------------------------------------------------------
| LOS ONCES DE LA SEMANA, PARA LA PIZARRA TÁCTICA (13/10/2026)
|--------------------------------------------------------------------------
|
| El tablero de los onces se rellena solo cada semana con:
|   - NUESTRO ÚLTIMO ONCE: los titulares del último partido jugado según
|     Valoraciones (`/api/ratings/load`, `starter`), colocados en 4-2-3-1 por
|     su puesto de la plantilla con `proponeOnce` (el mismo reparto que
|     Duelos y el once de DATA);
|   - SU ONCE TEÓRICO: lo cambiado a mano en Duelos (`duelos:<rival>`) manda;
|     si no, el once probable marcado en Plantillas rivales
|     (`rival-once:<rival>`); si no, su último once de BeSoccer
|     (`rivals:informe`); si no, los de su plantilla por puesto.
|
| Se lee sólo en el navegador y sólo cuando cambia la semana: el informe de
| BeSoccer pesa y únicamente se pide si el rival no tiene once marcado.
*/

import { cargaCalendario } from "@/hooks/useCalendario";
import { alrededorDe, soloDia } from "@/lib/castilla/calendario";
import { HUECOS, casaNombre, proponeOnce, sitioDe } from "@/lib/data-analisis/once";
import { formations } from "@/lib/formations";
import { traeJson } from "@/lib/hojaCsv";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { slugClave } from "@/lib/rivals/media";
import { bajaDe, estaFuera } from "@/lib/rivals/bajas";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { normalizarOnce, playerKey, rivalOnceKey } from "@/lib/rivals/once";
import type { RatingsSeason } from "@/lib/ratings/types";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { baseSuyaDe, dibujoDeWyscout, huecosDeBloques, onceNuestroDe, onceProbableDelRival, onceSuyoDe, nuestrosDe, suyosDe } from "@/lib/duelos-onces";
import { normalizaDuelos, type JugadorDuelo } from "@/lib/duelos";
import type { Player } from "@/types/player";

import { DIBUJO_DE_PARTIDA, numerosDelOnce } from "./dosOnces";
import { nombreCortoUnico } from "./nombreCorto";
import { fuenteUltimoOnce, huecosDelUltimoOnce } from "./ultimoOnce";
import { rivalTokenId } from "./rivals";
import { separaParaExportar } from "./separa";
import { PITCH_HEIGHT, type TacticToken } from "./types";
import { dibujoDeCampo, type BloqueOnce } from "@/lib/rivals/campograma-motor";

type Fila = Record<string, unknown>;

const texto = (v: unknown) => String(v ?? "").trim();

/** El hueco de `proponeOnce` → la ficha del 4-2-3-1 de `lib/formations` (nosotros atacando a la derecha). */
export const FICHA_DEL_HUECO: Record<string, string> = {
  por: "POR",
  "lat-i": "LI",
  "cen-i": "DFC1",
  "cen-d": "DFC2",
  "lat-d": "LD",
  "piv-i": "MCD1",
  "piv-d": "MCD2",
  "ban-i": "MI",
  media: "DC2",
  "ban-d": "MD",
  del: "DC1",
};

/** «once-home-MCD1» → «piv-i»: el hueco de una ficha nuestra del tablero de los onces. */
export const huecoDeFicha = (tokenId: string): string | null => {
  const ficha = tokenId.startsWith("once-home-") ? tokenId.slice("once-home-".length) : "";

  return Object.entries(FICHA_DEL_HUECO).find(([, f]) => f === ficha)?.[0] ?? null;
};

/** El número de la camiseta de cada hueco, como en `dosOnces`. */
export const NUMERO_DEL_HUECO: Record<string, string> = { por: "1", "lat-d": "2", "lat-i": "3", "cen-d": "4", "cen-i": "5", "piv-d": "6", "piv-i": "8", "ban-d": "7", media: "10", "ban-i": "11", del: "9" };

/* Igual que `dosOnces`: cada equipo comprimido en su mitad. */
const comprime = (porcentaje: number) => 10 + ((porcentaje - 12) / (87 - 12)) * 35;

function sitioDeFicha(ficha: string) {
  const puesto = (formations[DIBUJO_DE_PARTIDA] ?? []).find((p) => p.id === ficha);

  return puesto ? { x: comprime(Number.parseFloat(puesto.left)), y: (Number.parseFloat(puesto.top) / 100) * PITCH_HEIGHT } : { x: 30, y: PITCH_HEIGHT / 2 };
}

/** Dónde cae cada hueco en el tablero, para nuestro equipo (el rival, media vuelta). */
export const sitioDelHueco = (clave: string) => sitioDeFicha(FICHA_DEL_HUECO[clave] ?? "");

export type OncesSemana = {
  /** «2026-10-18|UD Ibiza»: con esto se sabe si el tablero ya es de esta semana. */
  semana: string;
  rival: string;
  tokens: TacticToken[];
  /** De dónde sale cada once, para decirlo en pantalla. */
  fuenteNuestra: string;
  fuenteSuya: string;
  /** «Así salen: tres atrás (…)»: la frase de vestuario de la escena de los onces, sin cifras; vacía si no se sabe su dibujo. */
  asiSalen?: string;
  /**
   * Los de su once en una línea que nunca han ocupado en Wyscout (28/12/2026:
   * Marcel Sgró, central, de delantero). Con alguno, no hay «Así salen» y la
   * pantalla pide «revisa a…». Vacío si todo cuadra.
   */
  revisa?: RevisaSitio[];
};

/** Un jugador suyo colocado donde Wyscout no lo ha visto jugar nunca. */
export type RevisaSitio = { nombre: string; donde: string; jugo: string; posiciones: string };

async function leeDoc<T>(key: string): Promise<T | null> {
  try {
    const r = await fetch(`/api/docs?key=${encodeURIComponent(key)}`, { cache: "no-store" });
    const j = (await r.json()) as { data?: T | null };

    return j?.data ?? null;
  } catch {
    return null;
  }
}

/*
| EL MOTOR VA EN LA MARCA DE LA SEMANA (29/10/2026)
|
| El tablero sólo se rellena solo cuando cambia `semanaOnces`. Al pasar al
| motor de /duelos, el tablero de esta semana ya estaba rellenado con la regla
| vieja (diez fichas con nombre, Martínez y Ramírez en vez de Corral y
| Ribeiro) y no se volvía a tocar hasta la semana siguiente: el cuerpo técnico
| seguía viendo el once que no era. Con el motor dentro de la marca, cada
| cambio de motor rellena una vez (con «Deshacer» a mano). Los lectores que
| parten la marca por «|» siguen leyendo día y rival en [0] y [1].
*/
/* 14/12/2026 (3.ª vuelta, fútbol): «duelos-dibujo», el rival ya va en SU dibujo; el cambio de marca rellena una vez (con «Deshacer»). */
/*
| 28/12/2026 (jueces de análisis, fútbol y marketing): «campograma-2». La
| pizarra ponía a Enol Coto de central y a A. Campeny de carrilero, al revés
| que la Ficha y Duelos: el tablero se rellenó con una colocación vieja y,
| dentro de la misma semana, no se volvía a mirar. Ahora `oncesDeLaSemana`
| añade a la marca un cuarto trozo, la huella de la colocación del rival
| (`huellaColocacion`): si cambia su once o su sitio en el campograma de
| /rivals, la pizarra lo ve (se pone al día sola si nadie la ha tocado; si no,
| sale «Actualizar»). Los lectores siguen leyendo día y rival en [0] y [1].
*/
/*
| 28/12/2026, 3.ª ronda (fútbol): «campograma-3». La escena de los onces ya no
| dice «Así salen…» si alguien está en una línea que nunca ha jugado
| (`fueraDeSuLinea`): el cambio de marca rellena una vez (con «Deshacer») para
| que la nota guardada («arriba Marcel Sgró») no siga dándolo por hecho.
*/
const MOTOR_ONCES = "campograma-3";

/** La marca sin la huella de la colocación: «día|rival|motor», la que da `semanaActual`. */
export const semanaSinHuella = (marca: string | undefined) => String(marca ?? "").split("|").slice(0, 3).join("|");

/** La semana del próximo partido, sin cargar nada más: para saber si hay que rellenar. */
export async function semanaActual(): Promise<{ semana: string; rival: string; fecha: string; lado: "casa" | "fuera"; anteriorCuando: string | null; jornada: number } | null> {
  const partidos = await cargaCalendario();
  const { proximo, anterior } = alrededorDe(partidos, Date.now());

  return proximo
    ? { semana: `${soloDia(proximo.cuando)}|${proximo.rival}|${MOTOR_ONCES}`, rival: proximo.rival, fecha: soloDia(proximo.cuando), lado: proximo.lado, anteriorCuando: anterior?.cuando ?? null, jornada: proximo.jornada || 0 }
    : null;
}

/**
 * Un tablero de onces al que le falta gente: menos de once fichas con nombre
 * en algún equipo (29/10/2026). No se da por bueno: al abrirlo se rellena otra
 * vez, aunque la semana sea la misma.
 */
export function onceIncompleto(tokens: TacticToken[] | undefined): boolean {
  const lista = tokens ?? [];
  const conNombre = (kind: "home" | "away") => lista.filter((t) => t.kind === kind && texto(t.nombre)).length;

  return conNombre("home") < 11 || conNombre("away") < 11;
}

/* ------------------------------------------------------------------ */
/*  NUESTRO ÚLTIMO ONCE                                                */
/* ------------------------------------------------------------------ */


function nuestroUltimoOnce(temporada: RatingsSeason | null, plantilla: Player[], aMano: Record<string, string> = {}) {
  const reparto = huecosDelUltimoOnce(temporada, plantilla, aMano);
  const { huecos, porId } = reparto;

  const tokens: TacticToken[] = HUECOS.flatMap((h) => {
    const p = porId.get(huecos[h.clave]);
    const ficha = FICHA_DEL_HUECO[h.clave];

    if (!ficha) return [];

    const sitio = sitioDeFicha(ficha);

    return [
      {
        id: `once-home-${ficha}`,
        kind: "home" as const,
        label: p?.dorsal ? String(p.dorsal) : NUMERO_DEL_HUECO[h.clave],
        nombre: p ? nombreCortoUnico(p, plantilla) : undefined,
        foto: p?.foto,
        posicion: p?.posicion,
        ...sitio,
      },
    ];
  });

  return { tokens, fuente: `${fuenteUltimoOnce(reparto)}${Object.keys(aMano).length ? ", con lo cambiado en Duelos" : ""}` };
}

/**
 * Nuestro último once, suelto (24/12/2026): para «el once del Castilla del
 * último partido en 4-2-3-1» de la caja «Describe el sistema» de la pizarra.
 * Las fichas salen en su sitio del 4-2-3-1 y el que pide otro dibujo las
 * recoloca después.
 */
export async function nuestroUltimoOnceFichas(plantilla: Player[]): Promise<{ tokens: TacticToken[]; fuente: string }> {
  const temporada = await traeJson<{ success?: boolean; season?: RatingsSeason }>("/api/ratings/load")
    .then((r) => (r?.success ? r.season ?? null : null))
    .catch(() => null);
  const nuestro = nuestroUltimoOnce(temporada, plantilla);

  return { tokens: sinNumeroRepetido(nuestro.tokens), fuente: nuestro.fuente };
}

/* ------------------------------------------------------------------ */
/*  SU ONCE TEÓRICO                                                    */
/* ------------------------------------------------------------------ */

export async function suOnceTeorico(rival: string) {
  const filas = await traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas").catch(() => [] as Fila[]);
  const suyas = (Array.isArray(filas) ? filas : []).filter((f) => mismoClub(texto(f.NOMBRE_EQUIPO), rival));
  const equipo = texto(suyas[0]?.NOMBRE_EQUIPO) || rival;

  const jugadores = suyas.map((f) => {
    const nombre = texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR) || "Sin nombre";
    const foto = texto(f.FOTO);

    return {
      clave: playerKey(f as never),
      tokenId: rivalTokenId(texto(f.ID_JUGADOR) || `${equipo}-${nombre}`),
      nombre,
      dorsal: texto(f.DORSAL),
      foto: foto && foto !== "." ? foto : undefined,
      posicion: texto(f["POSICIÓN"]) || texto(f["2º POSICIÓN"]),
      sitio: sitioDe(texto(f["POSICIÓN"]), null),
      fuera: estaFuera(f),
    };
  });

  const [duelos, onceDoc] = await Promise.all([leeDoc<{ suyo?: Record<string, string>; nuestro?: Record<string, string> }>(`duelos:${slugClave(equipo)}`), leeDoc<unknown>(rivalOnceKey(equipo))]);

  /* La base: el once marcado; si no, su último once de BeSoccer. */
  let base = normalizarOnce(onceDoc).titulares;
  let fuente = "Once probable marcado en Plantillas rivales";

  if (base.length < 7) {
    const informe = findInforme(await leeDoc<InformeDoc>("rivals:informe"), equipo);
    const ultimo = informe?.onces?.find((o) => o.jugadores.length > 0);
    const deBeSoccer = (ultimo?.jugadores ?? []).map((u) => casaNombre(u.nombre, jugadores, (j) => j.nombre)?.clave).filter((k): k is string => Boolean(k));

    if (deBeSoccer.length >= 7) {
      base = deBeSoccer;
      fuente = `Su último once en ${ultimo?.origen === "opta" ? "Opta" : "BeSoccer"}${ultimo?.estructura ? ` (${ultimo.estructura})` : ""}`;
    } else {
      base = [];
      fuente = "Sin once marcado ni alineaciones: su plantilla por puesto";
    }
  }

  const enBase = new Set(base);
  const aMano = Object.fromEntries(Object.entries(duelos?.suyo ?? {}).filter(([, c]) => c && c !== "∅"));

  if (Object.keys(aMano).length) fuente = `${fuente}, con lo cambiado en Duelos`;

  const huecos = proponeOnce(
    jugadores.map((j) => ({ id: j.clave, sitio: j.sitio, minutos: j.fuera ? -10_000 : enBase.has(j.clave) ? 10_000 : 0 })),
    aMano,
  );

  const porClave = new Map(jugadores.map((j) => [j.clave, j]));

  /* Media vuelta entera, como en `dosOnces`: su izquierda es nuestra derecha. */
  const tokens: TacticToken[] = HUECOS.flatMap((h) => {
    const ficha = FICHA_DEL_HUECO[h.clave];
    const j = porClave.get(huecos[h.clave]);

    if (!ficha) return [];

    const sitio = sitioDeFicha(ficha);

    return [
      {
        id: j ? j.tokenId : `once-away-${ficha}`,
        kind: "away" as const,
        label: j?.dorsal || NUMERO_DEL_HUECO[h.clave],
        nombre: j?.nombre,
        foto: j?.foto,
        posicion: j?.posicion,
        x: 100 - sitio.x,
        y: PITCH_HEIGHT - sitio.y,
      },
    ];
  });

  return { tokens, fuente, equipo, nuestroAMano: duelos?.nuestro ?? {} };
}

/**
 * Los veintidós de la semana, con el MISMO motor que /duelos (29/10/2026).
 *
 * El cuerpo técnico no puede proyectar un once distinto del que se analiza:
 * antes la pizarra armaba el suyo con otra regla y salían diez fichas, o
 * titulares que /duelos y /rivals no ponían. Aquí se llama a las mismas
 * funciones de `lib/duelos-onces`. Si Wyscout no contesta, queda la vía
 * anterior (`oncesPorLaVieja`).
 */
export async function oncesDeLaSemana(plantilla: Player[]): Promise<OncesSemana | null> {
  const semana = await semanaActual();

  if (!semana) return null;

  const [datos, filas, informeDoc, temporada] = await Promise.all([
    traeJson<{ ok?: boolean; jugadores?: FilaJugador[] }>("/api/data-analisis").catch(() => null),
    traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas").catch(() => [] as Fila[]),
    leeDoc<InformeDoc>("rivals:informe"),
    traeJson<{ success?: boolean; season?: RatingsSeason }>("/api/ratings/load")
      .then((r) => (r?.success ? r.season ?? null : null))
      .catch(() => null),
  ]);

  const jugadores = datos?.jugadores ?? [];
  const hoja = Array.isArray(filas) ? filas : [];
  const equipo = texto(hoja.find((f) => mismoClub(texto(f.NOMBRE_EQUIPO), semana.rival))?.NOMBRE_EQUIPO) || semana.rival;

  /* Sin Wyscout no hay forma de repartir igual que Duelos: la vía anterior. */
  if (jugadores.length === 0 || !hoja.some((f) => texto(f.NOMBRE_EQUIPO) === equipo)) return oncesPorLaVieja(plantilla, semana, temporada);

  const [onceDoc, duelosDoc, perfiles] = await Promise.all([
    leeDoc<unknown>(rivalOnceKey(equipo)),
    leeDoc<unknown>(`duelos:${slugClave(equipo)}`),
    /* Su sistema más usado en Wyscout, como en /rivals y /duelos (27/11/2026). */
    traeJson<{ ok?: boolean; sistemas?: { partidos: number; lista: { sistema: string }[] } }>(`/api/data-analisis?perfiles=${encodeURIComponent(equipo)}&v=5`).catch(() => null),
  ]);
  const aMano = normalizaDuelos(duelosDoc);

  const nuestros = nuestrosDe(jugadores, plantilla);
  const suyos = suyosDe(hoja, equipo, jugadores);
  /*
  | EL MISMO ONCE PROBABLE QUE /rivals Y /duelos (27/11/2026, jueces, ronda 9):
  | sin once marcado, la pizarra cogía su último once de BeSoccer (1-5-4-1 sin
  | Manin y con Ale Díez de delantero) mientras las otras dos pantallas usaban
  | el que propone el motor. Ahora pasa por `onceProbableDelRival`, igual que
  | Duelos: mismos titulares y cada uno en el bloque del campograma.
  */
  const marcado = normalizarOnce(onceDoc);
  const informe = findInforme(informeDoc, equipo);
  const probable = onceProbableDelRival(
    hoja,
    equipo,
    informe,
    { dibujo: marcado.dibujo, puestos: marcado.puestos, titulares: marcado.titulares },
    dibujoDeWyscout(perfiles?.ok === false ? null : perfiles?.sistemas),
  );
  const baseSuya = baseSuyaDe(suyos, marcado.titulares, informe, probable.sugerido);
  const reparto = huecosDelUltimoOnce(temporada, plantilla);
  const baseNuestra = reparto.ultimo ? Object.fromEntries(Object.entries(reparto.huecos).filter(([, id]) => id)) : null;

  const onceNuestro = onceNuestroDe(nuestros, aMano.nuestro, baseNuestra, plantilla);
  /* Lo colocado a mano en el campograma de Plantillas rivales, como en Duelos (16/11/2026). */
  const onceSuyo = onceSuyoDe(suyos, baseSuya.lista, aMano.suyo, huecosDeBloques(probable.colocacion, probable.titulares));

  const fichaDe = new Map(plantilla.map((p) => [p.id, p]));
  const idHoja = new Map(hoja.map((f) => [playerKey(f as never), texto(f.ID_JUGADOR)]));
  /*
  | SU ONCE EN SU DIBUJO (14/12/2026, 3.ª vuelta, fútbol): el rival salía en
  | nuestro 4-2-3-1 en espejo (cuatro atrás y un central de mediapunta). Cada
  | ficha suya va ahora al bloque que le da el campograma de Plantillas
  | rivales (`probable.colocacion`) dentro de SU dibujo; quien no tenga bloque
  | se queda en el sitio de antes. Los huecos siguen siendo los nuestros:
  | sólo cambia dónde se pinta.
  */
  const sitioEnSuDibujo = sitiosEnSuDibujo(probable.dibujo, probable.colocacion, onceSuyo);

  const nuestrasFichas: TacticToken[] = HUECOS.flatMap((h) => {
    const ficha = FICHA_DEL_HUECO[h.clave];
    const nuestro: JugadorDuelo | undefined = onceNuestro[h.clave];

    if (!ficha) return [];

    /*
    | El dorsal sale siempre de la ficha (10/11/2026, jueces): sin `fichaId`
    | (cruzado sólo por Wyscout) caía el número del hueco y Carvajal salía con
    | el 9 en el campo y con el 19 en la lista. Se busca la ficha por nombre.
    */
    const p =
      (nuestro?.fichaId ? fichaDe.get(nuestro.fichaId) : undefined) ??
      (nuestro ? (casaNombre(nuestro.nombre, plantilla, (f) => f.apodo || f.nombre) ?? casaNombre(nuestro.nombre, plantilla, (f) => f.nombre) ?? undefined) : undefined);

    return [
      {
        id: `once-home-${ficha}`,
        kind: "home" as const,
        label: p?.dorsal ? String(p.dorsal) : NUMERO_DEL_HUECO[h.clave],
        nombre: p ? nombreCortoUnico(p, plantilla) : nuestro?.nombre,
        foto: p?.foto ?? nuestro?.foto,
        posicion: p?.posicion ?? nuestro?.posicion,
        ...sitioDeFicha(ficha),
      },
    ];
  });

  /*
  | Las suyas salen de TODAS las claves de su once con jugador (14/12/2026,
  | 3.ª vuelta): con el emparejamiento por zona puede traer huecos que no son
  | de nuestro 4-2-3-1 («cen-c», el tercer central; «del-2», el segundo punta)
  | y dejar vacíos los nuestros sin equivalente («media» en un 3-4-3). Sólo si
  | faltan jugadores (bajas) se ponen fichas sin nombre en los huecos libres.
  */
  const sitioPorDefecto = (clave: string) => {
    const ficha = FICHA_DEL_HUECO[clave];
    const sitio = ficha ? sitioDeFicha(ficha) : { x: 30, y: PITCH_HEIGHT / 2 };
    return { x: 100 - sitio.x, y: PITCH_HEIGHT - sitio.y };
  };
  const conJugador = Object.entries(onceSuyo).filter((par): par is [string, JugadorDuelo] => Boolean(par[1]));
  /*
  | SIN DORSAL CONFIRMADO, SU PUESTO (28/12/2026, fútbol y marketing): Joan
  | Puig salía con el 1, el número de relleno, y parecía el portero. Sin dorsal
  | en la hoja, o con un dorsal que la hoja da a dos de su once (Puig y Cano,
  | los dos con el 4), la ficha lleva el código de su bloque del campograma
  | («CAR», «DFC») o, sin bloque, sus iniciales. Nunca un número inventado.
  */
  const bloquesSuyos = bloquesDelOnce(probable.dibujo, probable.colocacion, onceSuyo);
  const dorsalesSuyos = new Map<string, number>();
  for (const [, suyo] of conJugador) if (suyo.dorsal) dorsalesSuyos.set(suyo.dorsal, (dorsalesSuyos.get(suyo.dorsal) ?? 0) + 1);
  const etiquetaSuya = (clave: string, suyo: JugadorDuelo) =>
    suyo.dorsal && (dorsalesSuyos.get(suyo.dorsal) ?? 0) < 2 ? suyo.dorsal : bloquesSuyos.get(clave)?.bloque.code || inicialesDe(suyo.nombre) || "";
  const suyasFichas: TacticToken[] = conJugador.map(([clave, suyo]) => ({
    id: rivalTokenId(idHoja.get(suyo.clave) || `${equipo}-${suyo.nombre}`),
    kind: "away" as const,
    label: etiquetaSuya(clave, suyo),
    nombre: suyo.nombre,
    foto: suyo.foto,
    posicion: suyo.posicion,
    ...(sitioEnSuDibujo.get(clave) ?? sitioPorDefecto(clave)),
  }));
  const libres = HUECOS.filter((h) => FICHA_DEL_HUECO[h.clave] && !onceSuyo[h.clave]).slice(0, Math.max(0, 11 - suyasFichas.length));
  const tokens: TacticToken[] = [
    ...nuestrasFichas,
    ...suyasFichas,
    ...libres.map((h) => ({
      id: `once-away-${FICHA_DEL_HUECO[h.clave]}`,
      kind: "away" as const,
      label: NUMERO_DEL_HUECO[h.clave],
      ...sitioPorDefecto(h.clave),
    })),
  ];

  return {
    /* La huella de su colocación va en la marca (28/12/2026): cambia su once o su sitio → la pizarra lo sabe. */
    semana: `${semana.semana}|${huellaColocacion(probable.dibujo, probable.colocacion, onceSuyo)}`,
    rival: equipo,
    /* Fichas que se tocan, abiertas lo justo (lib/tactics/separa.ts, 28/12/2026: «Enol Coto» y «Nil Ruiz» se fundían). */
    tokens: separaParaExportar([...sinNumeroRepetido(tokens.filter((t) => t.kind === "home")), ...sinNumeroRepetido(tokens.filter((t) => t.kind === "away"))], DIAMETRO_CON_HOLGURA),
    fuenteNuestra: `${fuenteUltimoOnce(reparto)}${Object.keys(aMano.nuestro).length ? ", con lo cambiado en Duelos" : ""}`,
    fuenteSuya: `${baseSuya.fuente}${Object.keys(aMano.suyo).length ? ", con lo cambiado en Duelos" : ""}`,
    ...(() => {
      const revisa = fueraDeSuLinea(probable.dibujo, probable.colocacion, onceSuyo, marcado.puestos, aMano.suyo);
      /* Con uno fuera de su línea, la frase no se da por hecha (28/12/2026, fútbol): «arriba Marcel Sgró» con un central. */
      return { asiSalen: revisa.length ? "" : asiSalenDe(probable.dibujo, probable.colocacion, onceSuyo), revisa };
    })(),
  };
}

/* ------------------------------------------------------------------ */
/*  SU ONCE EN SU DIBUJO                                              */
/* ------------------------------------------------------------------ */

/** El bloque de cada hueco suyo (hueco → bloque del dibujo), sólo los que lo tienen. */
function bloquesDelOnce(dibujo: string, colocacion: Map<string, string>, onceSuyo: Record<string, JugadorDuelo | undefined>) {
  const bloques = new Map(dibujoDeCampo(dibujo).map((b) => [b.key, b]));
  const salida = new Map<string, { bloque: BloqueOnce; jugador: JugadorDuelo }>();

  for (const [hueco, jugador] of Object.entries(onceSuyo)) {
    const bloque = jugador ? bloques.get(colocacion.get(jugador.clave) ?? "") : undefined;
    if (jugador && bloque) salida.set(hueco, { bloque, jugador });
  }

  return salida;
}

/**
 * Dónde va cada ficha suya en el tablero: el ancla de su bloque (ataque hacia
 * arriba: anchorY 0,1 el delantero y 0,93 el portero; anchorX 0, su banda
 * izquierda) llevada a su mitad del campo y en espejo, como se pinta el rival.
 * Dos en el mismo bloque se abren a lo ancho para no taparse.
 */
function sitiosEnSuDibujo(dibujo: string, colocacion: Map<string, string>, onceSuyo: Record<string, JugadorDuelo | undefined>) {
  const salida = new Map<string, { x: number; y: number }>();
  const porBloque = new Map<string, string[]>();

  for (const [hueco, { bloque }] of bloquesDelOnce(dibujo, colocacion, onceSuyo)) porBloque.set(bloque.key, [...(porBloque.get(bloque.key) ?? []), hueco]);

  const bloques = new Map(dibujoDeCampo(dibujo).map((b) => [b.key, b]));

  for (const [clave, huecos] of porBloque) {
    const bloque = bloques.get(clave);
    if (!bloque) continue;
    /* Lo hondo, en el % del largo de `lib/formations` (12 el portero, 87 el delantero). */
    /*
    | 28/12/2026 (fútbol, ya pedido en la ronda anterior): en el 3-4-3 el central
    | del medio (anchorY 0,8) caía a 5 unidades del portero y a su misma altura,
    | y los nombres se pisaban. La defensa no baja de 30 (unas 8,5 unidades por
    | delante del portero, más que nuestra línea de cuatro).
    */
    const hondo = clave === "por" ? 12 : Math.max(HONDO_MIN_DEFENSA, 12 + ((0.93 - bloque.anchorY) / 0.83) * 75);

    huecos.forEach((hueco, i) => {
      const abre = huecos.length > 1 ? (i - (huecos.length - 1) / 2) * 0.12 : 0;
      const ancho = Math.min(0.94, Math.max(0.06, bloque.anchorX + abre));

      salida.set(hueco, { x: 100 - comprime(hondo), y: PITCH_HEIGHT - ancho * PITCH_HEIGHT });
    });
  }

  return salida;
}

/** Lo más hondo que se pinta un defensa suyo, en el % del largo (el portero va en 12). */
const HONDO_MIN_DEFENSA = 30;

/** Dos fichas (radio 2,4) y un margen: lo mínimo entre centros para que no se toquen. */
const DIAMETRO_CON_HOLGURA = 5.6;

/** «Joan Puig» → «JP»; «Tito» → «TI». */
function inicialesDe(nombre: string) {
  const palabras = nombre.replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);

  if (!palabras.length) return "";

  return (palabras.length > 1 ? `${palabras[0][0]}${palabras[palabras.length - 1][0]}` : palabras[0].slice(0, 2)).toUpperCase();
}

/**
 * La huella de su colocación (28/12/2026): su dibujo y, de cada uno de su
 * once, la clave y el bloque del campograma. Va en la marca de la semana.
 */
function huellaColocacion(dibujo: string, colocacion: Map<string, string>, onceSuyo: Record<string, JugadorDuelo | undefined>): string {
  const cadena = [
    dibujo,
    ...Object.values(onceSuyo)
      .filter((j): j is JugadorDuelo => Boolean(j))
      .map((j) => `${j.clave}:${colocacion.get(j.clave) ?? ""}`)
      .sort(),
  ].join("|");
  let h = 5381;

  for (let i = 0; i < cadena.length; i++) h = ((h * 33) ^ cadena.charCodeAt(i)) >>> 0;

  return `c${h.toString(36)}`;
}

/*
| ¿HA JUGADO ALGUNA VEZ AHÍ? (28/12/2026, jueces de fútbol)
|
| Marcel Sgró (Wyscout: CB, LCB, RB) salía de delantero por la izquierda y la
| nota decía «arriba Marcel Sgró». El motor del campograma (el mismo de /rivals
| y /duelos) respeta el once entero, 11 en 11, y el que no encaja va al hueco
| libre más cercano: eso no se toca aquí. Lo que sí: si un titular cae en una
| línea que no figura en ninguna de sus posiciones de Wyscout, la pizarra no
| lo cuenta como hecho y pide revisarlo. Las líneas, por la altura del bloque:
| - arriba (la punta): tiene que haber jugado de atacante;
| - por detrás de la punta (mediapunta y extremos): de atacante o de medio;
| - atrás: de defensa o de mediocentro defensivo.
| El medio y los carriles no se miran (ahí cabe casi cualquiera). Lo colocado
| a mano en la Ficha o en Duelos no se discute: lo ha decidido alguien.
*/
const LINEA_WYSCOUT: Record<string, "def" | "med" | "atq"> = {
  CB: "def", LCB: "def", RCB: "def", LB: "def", RB: "def", LWB: "def", RWB: "def",
  DMF: "med", LDMF: "med", RDMF: "med", CMF: "med", LCMF: "med", RCMF: "med",
  AMF: "atq", LAMF: "atq", RAMF: "atq", LW: "atq", RW: "atq", LWF: "atq", RWF: "atq", CF: "atq", SS: "atq",
};
const NOMBRE_LINEA = { def: "defensa", med: "centrocampista", atq: "atacante" } as const;

function fueraDeSuLinea(
  dibujo: string,
  colocacion: Map<string, string>,
  onceSuyo: Record<string, JugadorDuelo | undefined>,
  puestosAMano: Record<string, string> | undefined,
  enDuelos: Record<string, string>,
): RevisaSitio[] {
  const puestosDuelos = new Set(Object.values(enDuelos));
  const salida: RevisaSitio[] = [];

  for (const { bloque, jugador } of bloquesDelOnce(dibujo, colocacion, onceSuyo).values()) {
    if (bloque.key === "por" || puestosAMano?.[jugador.clave] === bloque.key || puestosDuelos.has(jugador.clave)) continue;

    const codigos = String(jugador.wyscout?.posicion ?? "")
      .split(",")
      .map((c) => c.trim().toUpperCase().replace(/\d+$/, ""))
      .filter((c) => c in LINEA_WYSCOUT);

    if (!codigos.length) continue;

    const lineas = new Set(codigos.map((c) => LINEA_WYSCOUT[c]));
    const mcd = codigos.some((c) => c.endsWith("DMF"));
    const donde = bloque.anchorY < 0.2 ? "arriba" : bloque.anchorY < 0.4 ? (bloque.banda ? "por fuera, en ataque" : "de mediapunta") : bloque.anchorY >= 0.7 ? "atrás" : "";
    const cuadra =
      donde === "" ||
      (donde === "arriba" && lineas.has("atq")) ||
      (donde !== "arriba" && donde !== "atrás" && (lineas.has("atq") || lineas.has("med"))) ||
      (donde === "atrás" && (lineas.has("def") || mcd));

    if (cuadra) continue;

    salida.push({
      nombre: jugador.nombre,
      donde,
      jugo: enLista([...lineas].map((l) => NOMBRE_LINEA[l])).replace(/ y /, " o "),
      posiciones: codigos.join(", "),
    });
  }

  return salida;
}

const NUMERO_EN_LETRA = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis"];

const enLista = (nombres: string[]) => (nombres.length < 2 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`);

/**
 * La frase de vestuario de la escena de los onces (14/12/2026, 3.ª vuelta,
 * fútbol): cómo salen, línea a línea y sin cifras —«Así salen: tres atrás
 * (Kembo, Fornos y Salva Ruiz), Molina y Rodríguez de carrileros…»—. Sólo con
 * nombres de su once; con menos de nueve colocados en su dibujo, nada.
 */
function asiSalenDe(dibujo: string, colocacion: Map<string, string>, onceSuyo: Record<string, JugadorDuelo | undefined>): string {
  const colocados = [...bloquesDelOnce(dibujo, colocacion, onceSuyo).values()].filter(({ bloque }) => bloque.key !== "por");

  if (colocados.length < 9) return "";

  const nombre = (j: JugadorDuelo) => j.corto || j.nombre;
  /* De su banda izquierda a la derecha, como se ven en el campograma. */
  const de = (vale: (b: BloqueOnce) => boolean) =>
    colocados
      .filter(({ bloque }) => vale(bloque))
      .sort((a, b) => a.bloque.anchorX - b.bloque.anchorX)
      .map(({ jugador }) => nombre(jugador));
  const atras = de((b) => b.anchorY >= 0.7);
  const carrileros = de((b) => b.anchorY < 0.7 && (b.key === "cari" || b.key === "card"));
  const medio = de((b) => b.anchorY < 0.7 && b.anchorY >= 0.4 && b.key !== "cari" && b.key !== "card");
  const fuera = de((b) => b.anchorY < 0.4 && b.anchorY >= 0.2 && b.banda);
  const media = de((b) => b.anchorY < 0.4 && b.anchorY >= 0.2 && !b.banda);
  const arriba = de((b) => b.anchorY < 0.2);
  const partes = [
    atras.length ? `${NUMERO_EN_LETRA[atras.length] || atras.length} atrás (${enLista(atras)})` : "",
    carrileros.length ? `${enLista(carrileros)} de carrileros` : "",
    medio.length ? `${enLista(medio)} en el medio` : "",
    media.length ? `${enLista(media)} por dentro` : "",
    fuera.length ? `${enLista(fuera)} por fuera` : "",
    arriba.length ? `arriba ${enLista(arriba)}` : "",
  ].filter(Boolean);

  return partes.length ? `Así salen: ${enLista(partes)}.` : "";
}

/**
 * Las fichas (id de token) de su once marcado en Plantillas rivales y de lo
 * puesto a mano en Duelos (07/11/2026): con ellas la pizarra sabe si su once
 * ha cambiado después de rellenar el tablero. `null` sin once marcado.
 */
export async function fichasDeSuOnceMarcado(rival: string): Promise<Set<string> | null> {
  const filas = await traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas").catch(() => [] as Fila[]);
  const hoja = (Array.isArray(filas) ? filas : []).filter((f) => mismoClub(texto(f.NOMBRE_EQUIPO), rival));
  const equipo = texto(hoja[0]?.NOMBRE_EQUIPO) || rival;
  const [onceDoc, duelosDoc] = await Promise.all([leeDoc<unknown>(rivalOnceKey(equipo)), leeDoc<unknown>(`duelos:${slugClave(equipo)}`)]);
  const marcadosTodos = normalizarOnce(onceDoc).titulares;

  if (marcadosTodos.length < 7) return null;

  /* Los de baja no cuentan: el motor los deja fuera y el aviso no se iría nunca (08/11/2026). */
  const deBaja = new Set(hoja.filter(estaFuera).map((f) => playerKey(f as never)));
  const marcados = marcadosTodos.filter((k) => !deBaja.has(k));

  const aMano = Object.values(normalizaDuelos(duelosDoc).suyo).filter((c) => c && c !== "∅");
  const porClave = new Map(hoja.map((f) => [playerKey(f as never), f]));
  const ids = new Set<string>();

  for (const clave of new Set([...marcados, ...aMano])) {
    const f = porClave.get(clave);

    if (f) ids.add(rivalTokenId(texto(f.ID_JUGADOR) || `${equipo}-${texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR)}`));
  }

  return ids;
}

/**
 * Los rivales de baja, por id de ficha del tablero (08/11/2026, fútbol): la
 * pizarra avisa si alguno sigue colocado. Lesionado, sancionado o tocado
 * (duda), según el estado de la hoja o las etiquetas de su ficha.
 */
export async function bajasDelRival(rival: string): Promise<Map<string, { nombre: string; baja: string }>> {
  const filas = await traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas").catch(() => [] as Fila[]);
  const hoja = (Array.isArray(filas) ? filas : []).filter((f) => mismoClub(texto(f.NOMBRE_EQUIPO), rival));
  const equipo = texto(hoja[0]?.NOMBRE_EQUIPO) || rival;
  const salida = new Map<string, { nombre: string; baja: string }>();

  for (const f of hoja) {
    const baja = bajaDe(f);
    const nombre = texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR);

    if (baja) salida.set(rivalTokenId(texto(f.ID_JUGADOR) || `${equipo}-${nombre}`), { nombre, baja });
  }

  return salida;
}

/*
| ¿TABLERO SIN TOCAR? (08/11/2026)
|
| Los jueces vieron el tablero con el once viejo del rival (Yago Cantero,
| lesionado) y un aviso «Actualizar» que nadie pulsaba. Si nadie ha tocado el
| tablero desde que se rellenó, se actualiza solo. Para saberlo, la escena del
| relleno lleva en su id la huella de sus fichas: si la huella sigue siendo la
| misma, nadie ha movido, cambiado ni dibujado nada.
*/
export function huellaFichas(tokens: TacticToken[]): string {
  const cadena = [...tokens]
    .map((t) => `${t.id}:${t.label}:${t.nombre ?? ""}:${Math.round(t.x * 10)}:${Math.round(t.y * 10)}`)
    .sort()
    .join("|");
  let h = 5381;

  for (let i = 0; i < cadena.length; i++) h = ((h * 33) ^ cadena.charCodeAt(i)) >>> 0;

  return h.toString(36);
}

export const idEscenaOnces = (tokens: TacticToken[]) => `onces-auto-${huellaFichas(tokens)}`;

export function tableroSinTocar(escenas: { id: string; tokens: TacticToken[]; shapes: unknown[] }[]): boolean {
  /* Las escenas de los puntos del Plan (17/11/2026), sin dibujar, no cuentan como tocado. */
  const extra = escenas.slice(1);
  if (escenas.length === 0 || extra.some((e) => !e.id.startsWith("onces-plan-") || e.shapes.length > 0)) return false;

  const [escena] = escenas;

  if (escena.shapes.length > 0) return false;

  if (escena.id.startsWith("onces-auto-")) return escena.id === idEscenaOnces(escena.tokens);

  /* Rellenado antes del 08/11/2026 (sin huella): NUNCA se da por no tocado.
     Cambiar un jugador (pinchar la ficha, «Para entrar») cambia el nombre y
     no el sitio, así que «cada ficha en su hueco» no prueba nada y la
     autoactualización pisaba esos cambios. Para estos tableros sólo sale el
     aviso «Actualizar», que decide el analista. */
  return false;
}

/** La vía anterior, sólo si Wyscout o las plantillas no contestan. */
async function oncesPorLaVieja(plantilla: Player[], semana: { semana: string; rival: string }, temporada: RatingsSeason | null): Promise<OncesSemana> {
  const suyo = await suOnceTeorico(semana.rival);
  const nuestro = nuestroUltimoOnce(temporada, plantilla, suyo.nuestroAMano);

  return {
    semana: semana.semana,
    rival: suyo.equipo,
    tokens: [...sinNumeroRepetido(nuestro.tokens), ...sinNumeroRepetido(suyo.tokens)],
    fuenteNuestra: nuestro.fuente,
    fuenteSuya: suyo.fuente,
  };
}

/*
| DOS «6» EN EL MISMO ONCE (21/10/2026)
|
| La hoja trae en DORSAL el número del puesto, no el de la camiseta (ver
| `dorsales-plantilla-y-rivales`): los dos mediocentros salían con un 6 y en
| la charla se leía como un dorsal repetido. Si dos del mismo equipo llevan el
| mismo número, el que no está en su hueco natural se queda con el del hueco
| (el doble pivote, 6 y 8) o, si ya está cogido, con el más bajo libre.
*/
export function sinNumeroRepetido(tokens: TacticToken[]): TacticToken[] {
  const delHueco = numerosDelOnce(DIBUJO_DE_PARTIDA);
  const huecoDe = (token: TacticToken) => delHueco[token.id];

  const cuenta = new Map<string, number>();

  /* Sólo los números: dos «DFC» (su puesto, sin dorsal confirmado) no son un dorsal repetido (28/12/2026). */
  for (const token of tokens) if (/^\d+$/.test(token.label)) cuenta.set(token.label, (cuenta.get(token.label) ?? 0) + 1);

  if ([...cuenta.values()].every((veces) => veces < 2)) return tokens;

  const usados = new Set(tokens.map((token) => token.label));
  const visto = new Set<string>();

  /* Primero se queda el número quien lo tiene por su hueco. */
  for (const token of tokens) if ((cuenta.get(token.label) ?? 0) > 1 && huecoDe(token) === token.label) visto.add(token.label);

  return tokens.map((token) => {
    if ((cuenta.get(token.label) ?? 0) < 2) return token;

    if (!visto.has(token.label)) {
      visto.add(token.label);

      return token;
    }

    if (huecoDe(token) === token.label) return token;

    let numero = huecoDe(token);

    /*
    | 28/12/2026 (fútbol y marketing): sin hueco propio (las fichas del rival)
    | se cogía el número libre más bajo, el 1, y Joan Puig parecía el portero.
    | Ahora sus iniciales; sólo sin nombre, un número libre desde el 2.
    */
    if (!numero || usados.has(numero)) {
      const iniciales = token.nombre ? inicialesDe(token.nombre) : "";
      let libre = 2;

      while (usados.has(String(libre))) libre += 1;

      numero = iniciales && !usados.has(iniciales) ? iniciales : String(libre);
    }

    usados.add(numero);

    return { ...token, label: numero };
  });
}

/**
 * Las escenas de un tablero ya guardado, sin números repetidos en ningún
 * equipo. Devuelve `null` si no había nada que arreglar: el tablero de los
 * onces que se rellenó antes del 21/10/2026 sigue con sus dos «6» hasta que
 * cambie la semana, y así se arregla al abrirlo.
 */
export function escenasSinNumeroRepetido<E extends { tokens: TacticToken[] }>(escenas: E[]): E[] | null {
  let cambio = false;

  const salida = escenas.map((escena) => {
    const nuevos = new Map<string, string>();

    for (const kind of ["home", "away"] as const) {
      const equipo = escena.tokens.filter((token) => token.kind === kind);

      for (const token of sinNumeroRepetido(equipo)) {
        if (token.label !== equipo.find((t) => t.id === token.id)?.label) nuevos.set(token.id, token.label);
      }
    }

    if (nuevos.size === 0) return escena;

    cambio = true;

    return { ...escena, tokens: escena.tokens.map((token) => (nuevos.has(token.id) ? { ...token, label: nuevos.get(token.id)! } : token)) };
  });

  return cambio ? salida : null;
}
