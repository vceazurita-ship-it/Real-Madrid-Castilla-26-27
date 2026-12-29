/**
 * LOS DOS ONCES DE LOS DUELOS, SIN PANTALLA (06/10/2026).
 *
 * Lo que antes vivía dentro de `app/duelos/page.tsx`, sacado aquí para que el
 * informe del partido (lib/informe-partido/carga.ts) arme EXACTAMENTE los
 * mismos onces y los mismos duelos que se ven en Competición → Duelos:
 * - nuestro once, propuesto con los minutos de Wyscout en 4-2-3-1;
 * - el suyo, del once marcado en Plantillas rivales, o su último once de
 *   BeSoccer, o los de más minutos;
 * - y lo cambiado a mano en Duelos (`duelos:<rival>`), que manda sobre todo.
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { esNuestro } from "@/lib/data-analisis/individual";
import { HUECOS, casaNombre, proponeOnce, sitioDe } from "@/lib/data-analisis/once";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import { playerKey } from "@/lib/rivals/once";
import { conTildes } from "@/lib/rivals/tildes";
import { bajaDe } from "@/lib/rivals/bajas";
import { nombrePuesto } from "@/lib/posiciones";
import type { InformeEquipo } from "@/lib/rivals/informe";
import { colocacionDelOnce, ladoDeLaHoja, puestoDelRival, slotDeLaHoja } from "@/lib/rivals/colocacion-once";
import { dibujoParecido, leePosicionesDeLaTemporada } from "@/lib/rivals/posiciones-temporada";
import { sugiereOnce,type JugadorDeLaHoja, type OnceSugerido } from "@/lib/rivals/once-sugerido";
import { DIBUJO_POR_DEFECTO } from "@/lib/rivals/campograma-motor";
import {
  HUECO_VACIO,
  alturaEnCm,
  conApellidosClaros,
  mideDuelos,
  referenciasPorPuesto,
  type DuelosDoc,
  type JugadorDuelo,
  type ResultadoDuelo,
} from "@/lib/duelos";

type Fila = Record<string, unknown>;

/** Lo que hace falta de una ficha de nuestra plantilla. */
export type FichaPropia = { id: string; nombre: string; apodo?: string; foto?: string; posicion: string };

const texto = (v: unknown) => String(v ?? "").trim();

/** La hoja escribe muchos nombres en mayúsculas («CARLOS LAZO»): en pantalla, como los nuestros. */
export const comoNombre = (t: string) =>
  t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s\-'.])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : t;

/** Los nuestros: los de Wyscout de esta temporada y, sin datos, los de la plantilla que no tienen fila. */
export function nuestrosDe(jugadores: FilaJugador[], fichas: FichaPropia[]): JugadorDuelo[] {
  const filas = jugadores.filter((j) => esNuestro(j) && j.temporada === "actual" && j.minutos > 0);
  /* Wyscout repite a alguno (dos filas con nombres distintos): manda la de más minutos. */
  const porNombre = new Map<string, FilaJugador>();
  for (const f of filas) {
    const previo = porNombre.get(f.jugador);
    if (!previo || f.minutos > previo.minutos) porNombre.set(f.jugador, f);
  }
  const conFicha = new Set<string>();
  const deWyscout: JugadorDuelo[] = [...porNombre.values()].map((f) => {
    /*
    | Sin cruce por nombre ni apodo, por el apellido si sólo lo tiene uno de la
    | plantilla (16/11/2026, ronda 17): «D. Yáñez» de Wyscout se quedaba sin
    | ficha y salía «Yáñez» donde la pizarra dice el nombre corto de la plantilla.
    */
    const sinTilde = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const apellidoWy = sinTilde(f.jugador.trim().split(/\s+/).slice(-1)[0] ?? "");
    const porApellido = apellidoWy.length > 2 ? fichas.filter((p) => sinTilde(`${p.nombre} ${p.apodo ?? ""}`).split(/\s+/).includes(apellidoWy)) : [];
    const ficha =
      casaNombre(f.jugador, fichas, (p) => p.nombre) ??
      casaNombre(f.jugador, fichas, (p) => p.apodo ?? "") ??
      (porApellido.length === 1 && !conFicha.has(porApellido[0].id) ? porApellido[0] : null);
    if (ficha) conFicha.add(ficha.id);
    const sitio = sitioDe(ficha?.posicion ?? "", f.posicion);
    return {
      clave: f.jugador,
      nombre: ficha?.nombre ?? f.jugador,
      foto: ficha?.foto,
      puesto: sitio.puesto,
      lado: sitio.lado,
      posicion: f.posicion.split(",")[0],
      altura: alturaEnCm(f.altura),
      pie: f.pie,
      minutos: f.minutos,
      wyscout: f,
      fichaId: ficha?.id,
    };
  });
  /* Y los de la plantilla sin fila de Wyscout (un fichaje, uno sin minutos): se pueden poner, sin datos. */
  const sinWyscout: JugadorDuelo[] = fichas
    .filter((p) => !conFicha.has(p.id))
    .map((p) => {
      const sitio = sitioDe(p.posicion, null);
      return {
        clave: `plantilla:${p.id}`,
        nombre: p.nombre,
        foto: p.foto,
        puesto: sitio.puesto,
        lado: sitio.lado,
        posicion: p.posicion,
        altura: null,
        pie: "",
        minutos: 0,
        wyscout: null,
        fichaId: p.id,
      };
    });
  return conNombreCorto(conApellidosClaros([...deWyscout, ...sinWyscout]), fichas);
}

/*
| UN SOLO NOMBRE POR JUGADOR (16/11/2026, jueces): la pizarra decía «Dani», «Pol»
| y «Sergio» (el APODO de la plantilla) y Duelos y el Plan «Yáñez», «Fortuny» y
| «S. Martínez». Ahora los tres leen el mismo campo: el nombre corto de la
| plantilla (`apodo`, que ya trae el NOMBRE si la hoja no tiene apodo). Si dos
| de los nuestros comparten nombre corto, se queda el apellido con inicial.
*/
function conNombreCorto(lista: JugadorDuelo[], fichas: FichaPropia[]): JugadorDuelo[] {
  const porId = new Map(fichas.map((f) => [f.id, f]));
  const cortoDe = (j: JugadorDuelo) => {
    const f = j.fichaId ? porId.get(j.fichaId) : undefined;
    return (f?.apodo || f?.nombre || "").trim();
  };
  const cuenta = new Map<string, number>();
  lista.forEach((j) => {
    const c = cortoDe(j).toLowerCase();
    if (c) cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
  });
  return lista.map((j) => {
    const c = cortoDe(j);
    return c && cuenta.get(c.toLowerCase()) === 1 ? { ...j, corto: c } : j;
  });
}

/*
| Dos rivales con el mismo apellido (Jorge y Javi Mier, 16/11/2026, jueces):
| «Mier» a secas no dice cuál. A los dos se les pone nombre y apellido.
*/
function conNombreCompletoSiSeRepite(lista: JugadorDuelo[]): JugadorDuelo[] {
  const apellido = (n: string) => {
    const t = n.trim().split(/\s+/);
    return (t.length > 1 ? t.slice(1).join(" ") : n).toLowerCase();
  };
  const cuenta = new Map<string, number>();
  lista.forEach((j) => cuenta.set(apellido(j.nombre), (cuenta.get(apellido(j.nombre)) ?? 0) + 1));
  return lista.map((j) => ((cuenta.get(apellido(j.nombre)) ?? 0) > 1 ? { ...j, corto: j.nombre } : j));
}

/** Los suyos: la plantilla de la hoja RIVALES, cada uno con su fila de Wyscout si se encuentra. */
export function suyosDe(filasHoja: Fila[], equipo: string, jugadores: FilaJugador[]): JugadorDuelo[] {
  const filasWy = jugadores.filter((j) => j.temporada === "actual" && mismoClub(j.equipo, equipo));
  const fichas = filasHoja.filter((f) => texto(f.NOMBRE_EQUIPO) === equipo);
  /*
  | 27/11/2026 (ronda 10, fútbol): la fila de Wyscout de cada ficha, con la
  | MISMA función que Plantillas rivales (`asignaPerfiles`): la plantilla entera
  | a la vez, misma inicial y nadie con la fila de un compañero. Con
  | `casaNombre` suelto, «Jeremy José» casaba por «José» con otro jugador y
  | Duelos le daba 855′ frente a los 415′ de /rivals.
  */
  const casados = asignaPerfiles(fichas, filasWy, (f) => playerKey(f as never));
  return conNombreCompletoSiSeRepite(fichas
    .map((f) => {
      const nombre = conTildes(comoNombre(texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR)));
      const wy = casados.get(playerKey(f as never)) ?? null;
      const sitio = sitioDe(texto(f["POSICIÓN"]), wy?.posicion ?? null);
      return {
        clave: playerKey(f as never),
        nombre,
        foto: texto(f.FOTO) || undefined,
        dorsal: texto(f.DORSAL),
        puesto: sitio.puesto,
        lado: sitio.lado,
        posicion: wy?.posicion.split(",")[0] || texto(f["POSICIÓN"]),
        puestoHoja: nombrePuesto(texto(f["POSICIÓN"])).toLowerCase() || undefined,
        posicionHoja: texto(f["POSICIÓN"]) || undefined,
        altura: alturaEnCm(wy?.altura || f.ALTURA),
        pie: wy?.pie || texto(f["PIE DOMINANTE"]),
        minutos: wy?.minutos ?? 0,
        wyscout: wy,
        baja: bajaDe(f) ?? undefined,
      };
    }));
}

/** Lesionado o sancionado: no entra solo en el once (sí si alguien lo pone a mano). */
const fuera = (j: JugadorDuelo) => j.baja === "lesionado" || j.baja === "sancionado";

/**
 * Su once de partida: el marcado, el probable que enseña /rivals sin nadie
 * marcado (`sugerido`, de `onceProbableDelRival`), su último once o los de
 * más minutos.
 */
export function baseSuyaDe(
  suyos: JugadorDuelo[],
  marcados: string[] | null,
  informe: InformeEquipo | null,
  sugerido: OnceSugerido | null = null,
) {
  const porClave = new Map(suyos.map((j) => [j.clave, j]));
  /*
  | 08/11/2026 (jueces, ronda 14): el once marcado llevaba a Yago Cantero, con
  | la etiqueta «Lesionado» en su ficha, y la pizarra lo colocaba. Los de baja
  | salen de la base y se dice quién y por qué; su hueco lo rellena el motor.
  */
  const sinBajas = (lista: JugadorDuelo[]) => lista.filter((j) => !fuera(j));
  const nota = (lista: JugadorDuelo[]) => {
    const quitados = lista.filter(fuera);
    return quitados.length ? `, sin ${quitados.map((j) => `${j.nombre} (${j.baja})`).join(" ni ")}` : "";
  };
  const deLaMarca = (marcados ?? []).map((k) => porClave.get(k)).filter((j): j is JugadorDuelo => Boolean(j));
  if (deLaMarca.length >= 7) return { lista: sinBajas(deLaMarca), fuente: `Once probable marcado en Plantillas rivales${nota(deLaMarca)}` };
  /*
  | Sin once marcado, el MISMO once probable que enseña /rivals (21/11/2026,
  | jueces de fútbol): antes se cogía su último once de BeSoccer y salían
  | Calçada y Mesa en vez de Manin e I. Ramos, con Díez de delantero.
  */
  if (sugerido) {
    const lista = sugerido.titulares.map((k) => porClave.get(k)).filter((j): j is JugadorDuelo => Boolean(j));
    if (lista.length >= 7) {
      const n = sugerido.alineaciones;
      return {
        lista: sinBajas(lista),
        fuente: `Su once probable de Plantillas rivales en ${sugerido.dibujo}, propuesto con ${n === 1 ? "su último once" : `sus últimos ${n} onces`}${sugerido.conAmistosos ? " (con pretemporada)" : ""}${nota(lista)}: nadie lo ha marcado`,
      };
    }
  }
  const ultimo = informe?.onces?.find((o) => o.jugadores.length > 0);
  if (ultimo) {
    const lista = ultimo.jugadores.map((u) => casaNombre(u.nombre, suyos, (j) => j.nombre)).filter((j): j is JugadorDuelo => Boolean(j));
    if (lista.length >= 7) return { lista: sinBajas(lista), fuente: `Su último once en ${ultimo.origen === "opta" ? "Opta" : "BeSoccer"} (${ultimo.estructura || "sin dibujo"})${nota(lista)}: nadie ha marcado el once probable` };
  }
  return { lista: sinBajas(suyos), fuente: "Los de más minutos: no hay once marcado ni alineaciones de BeSoccer" };
}

const candidato = (j: JugadorDuelo) => ({
  id: j.clave,
  sitio: { puesto: j.puesto, lado: j.lado, segun: "wyscout" as const, wyscout: "", hoja: "" },
  minutos: j.minutos,
});

/*
| Lo puesto a mano se le pasa a `proponeOnce`, que lo reserva y rellena
| alrededor: así el mismo jugador no puede quedar en dos huecos. Un hueco
| vaciado a mano (`HUECO_VACIO`) se queda vacío.
*/
export function armaOnce(candidatos: JugadorDuelo[], todos: JugadorDuelo[], manual: Record<string, string>) {
  const elegidos = Object.fromEntries(Object.entries(manual).filter(([, c]) => c !== HUECO_VACIO));
  const conElegidos = [...candidatos, ...todos.filter((j) => Object.values(elegidos).includes(j.clave) && !candidatos.includes(j))];
  const huecos = proponeOnce(conElegidos.map(candidato), elegidos);
  const porClave = new Map(todos.map((j) => [j.clave, j]));
  return Object.fromEntries(
    HUECOS.map((h) => [h.clave, manual[h.clave] === HUECO_VACIO ? undefined : porClave.get(huecos[h.clave])]),
  ) as Record<string, JugadorDuelo | undefined>;
}

/**
 * Nuestro once. Sin `base`, el propuesto con los minutos de Wyscout. Con
 * `base` —hueco → id de ficha, el último once de Valoraciones que también usa
 * la pizarra (`huecosDelUltimoOnce`)— arranca de ése, y lo cambiado a mano
 * manda sobre él (23/10/2026: Duelos y la pizarra proponían dos onces
 * distintos para el mismo partido).
 */
export const onceNuestroDe = (
  nuestros: JugadorDuelo[],
  manual: Record<string, string>,
  base?: Record<string, string> | null,
  /** La plantilla: si el id de la base no casa (los JUG-XX se renumeran), se resuelve por nombre. */
  fichas: FichaPropia[] = [],
) => {
  if (!base || Object.keys(base).length === 0) {
    return armaOnce(
      nuestros.filter((j) => j.wyscout),
      nuestros,
      manual,
    );
  }

  const porFicha = new Map(nuestros.filter((j) => j.fichaId).map((j) => [j.fichaId as string, j.clave]));
  const aMano = new Set(Object.values(manual).filter((c) => c !== HUECO_VACIO));

  const deLaBase: Record<string, string> = {};

  for (const [hueco, fichaId] of Object.entries(base)) {
    const ficha = fichas.find((f) => f.id === fichaId);
    const clave =
      porFicha.get(fichaId) ??
      (ficha ? (casaNombre(ficha.nombre, nuestros, (j) => j.nombre) ?? casaNombre(ficha.apodo ?? "", nuestros, (j) => j.nombre))?.clave : undefined);

    if (clave && !(hueco in manual) && !aMano.has(clave)) deLaBase[hueco] = clave;
  }

  return armaOnce(
    nuestros.filter((j) => j.wyscout),
    nuestros,
    { ...deLaBase, ...manual },
  );
};

/** Su base va primero (le sobran minutos) y el resto de la plantilla completa los huecos que falten. */
/*
| A qué huecos puede ir cada puesto cuando el suyo está lleno, del más al menos
| natural. Los dos primeros son «su sitio»; más allá, el jugador está fuera de
| sitio y el duelo de ese hueco no se mide (10/11/2026, jueces).
*/
const AFINES: Record<string, string[]> = {
  POR: ["POR"],
  CEN: ["CEN", "LAT", "MED"],
  LAT: ["LAT", "BAN", "CEN"],
  MED: ["MED", "BAN", "CEN"],
  BAN: ["BAN", "DEL", "LAT", "MED"],
  DEL: ["DEL", "BAN"],
};

/*
| 14/12/2026 (3.ª vuelta, fútbol): el puesto de cada bloque del campograma, en
| el vocabulario de los huecos. Si su bloque cae en la familia del hueco, el
| jugador está en su sitio aunque la hoja diga otra cosa («defensa» a secas).
*/
const PUESTO_DEL_BLOQUE: Record<string, string> = {
  por: "POR",
  dfc: "CEN",
  dfci: "CEN",
  dfcd: "CEN",
  li: "LAT",
  ld: "LAT",
  cari: "LAT",
  card: "LAT",
  mci: "MED",
  mcd: "MED",
  inti: "MED",
  intd: "MED",
  ei: "BAN",
  ed: "BAN",
  mi: "BAN",
  md: "BAN",
  mp: "BAN",
  dc: "DEL",
  dci: "DEL",
  dcd: "DEL",
};

/** Huecos de su dibujo que no tiene nuestro 4-2-3-1: el tercer central y el segundo punta (emparejados por zona). */
export const HUECOS_DE_SU_DIBUJO: Record<string, string> = { "cen-c": "CEN", "del-2": "DEL" };

/** `true` si el jugador ocupa un hueco que no es de su puesto ni de uno vecino (un central en la banda). */
export function fueraDeSitio(j: JugadorDuelo | undefined, hueco: string, bloque?: string | null) {
  const puestoHueco = HUECOS.find((x) => x.clave === hueco)?.puesto ?? HUECOS_DE_SU_DIBUJO[hueco];

  if (!j || !puestoHueco) return false;
  if (bloque && PUESTO_DEL_BLOQUE[bloque] === puestoHueco) return false;

  return !(AFINES[j.puesto] ?? [j.puesto]).slice(0, 2).includes(puestoHueco);
}

/*
| Coloca SÓLO a los de la base (10/11/2026, jueces). Antes la base subía un
| millón de minutos pero competía con todos en cada pasada: en la tercera
| («su puesto, aunque sea del otro lado») un extremo de fuera de la base ganaba
| la banda a un titular que no era extremo, y el once marcado en Plantillas
| (3-5-2 con Fran Gil y Pere Marco) salía con Ramírez y Shinno. Ahora los
| titulares van primero a su puesto, luego a uno afín y al final a lo que
| quede; sólo si faltan titulares (bajas) entra alguien de fuera.
*/
function colocaBase(base: JugadorDuelo[], reservados: Record<string, string>) {
  const puestos: Record<string, string> = { ...reservados };
  const usados = new Set(Object.values(reservados));
  const rellena = (vale: (hueco: (typeof HUECOS)[number], j: JugadorDuelo) => boolean) => {
    for (const hueco of HUECOS) {
      if (puestos[hueco.clave]) continue;
      const elegido = base.filter((j) => !usados.has(j.clave) && vale(hueco, j)).sort((a, b) => b.minutos - a.minutos)[0];
      if (elegido) {
        puestos[hueco.clave] = elegido.clave;
        usados.add(elegido.clave);
      }
    }
  };
  rellena((h, j) => j.puesto === h.puesto && j.lado === h.lado);
  rellena((h, j) => j.puesto === h.puesto && (h.lado === "C" || j.lado === "C" || j.lado === h.lado));
  rellena((h, j) => j.puesto === h.puesto);
  for (let k = 1; k < 4; k++) rellena((h, j) => (AFINES[j.puesto] ?? [])[k] === h.puesto);
  rellena(() => true);
  return puestos;
}

/*
| EL SITIO QUE LE DAN EN PLANTILLAS RIVALES (16/11/2026, jueces de fútbol): Diao
| salía delantero en el campograma de /rivals y extremo izquierdo en Duelos y en
| la pizarra. Lo que alguien ha colocado a mano en ese campograma (`puestos` del
| documento `rival-once:<equipo>`, bloque del dibujo) se traduce a nuestro hueco
| del 4-2-3-1 y se reserva antes de rellenar, por debajo de lo cambiado en Duelos.
| Los bloques sin equivalente (tercer central, doble punta) no reservan nada.
*/
const HUECO_DEL_BLOQUE: Record<string, string> = {
  por: "por",
  ld: "lat-d",
  card: "lat-d",
  li: "lat-i",
  cari: "lat-i",
  dfcd: "cen-d",
  dfci: "cen-i",
  mcd: "piv-d",
  intd: "piv-d",
  mci: "piv-i",
  inti: "piv-i",
  ed: "ban-d",
  md: "ban-d",
  ei: "ban-i",
  mi: "ban-i",
  mp: "media",
  dc: "del",
};

/*
| Los bloques sin hueco propio en nuestro 4-2-3-1 (21/11/2026): el central del
| medio de una línea de tres y la doble punta, o el segundo de un bloque ya
| ocupado. Van al hueco libre más cercano en el campo, después de colocar a
| todos los que sí lo tienen; antes se quedaban para el relleno por puesto,
| que llegó a poner a un central de delantero.
*/
/*
| 14/12/2026 (3.ª vuelta, fútbol): el tercer central y el segundo punta ya no
| se meten en un pivote o en la mediapunta (Kembo, central, salía en el
| círculo central como «mediapunta» y su duelo no se medía). Van a su propio
| hueco («cen-c», «del-2») y se emparejan por zona: el tercer central con
| nuestro delantero, el segundo punta con nuestros centrales.
*/
const HUECO_SEGUNDO: Record<string, string[]> = {
  dfc: ["cen-d", "cen-i", "cen-c"],
  dcd: ["del", "del-2"],
  dci: ["del", "del-2"],
  card: ["lat-d", "ban-d"],
  cari: ["lat-i", "ban-i"],
  dfcd: ["cen-d", "cen-i"],
  dfci: ["cen-i", "cen-d"],
  mcd: ["piv-d", "piv-i", "media"],
  mci: ["piv-i", "piv-d", "media"],
  intd: ["piv-d", "media", "piv-i"],
  inti: ["piv-i", "media", "piv-d"],
  ed: ["ban-d", "media"],
  md: ["ban-d", "media"],
  ei: ["ban-i", "media"],
  mi: ["ban-i", "media"],
  mp: ["media", "piv-d", "piv-i"],
  dc: ["del", "media"],
};

export function huecosDePlantillas(puestos: Record<string, string> | undefined, titulares: string[]): Record<string, string> {
  const salida: Record<string, string> = {};
  const colocados = new Set<string>();
  for (const clave of titulares) {
    const hueco = HUECO_DEL_BLOQUE[puestos?.[clave] ?? ""];
    if (hueco && !salida[hueco]) {
      salida[hueco] = clave;
      colocados.add(clave);
    }
  }
  for (const clave of titulares) {
    if (colocados.has(clave)) continue;
    const hueco = (HUECO_SEGUNDO[puestos?.[clave] ?? ""] ?? []).find((h) => !salida[h]);
    if (hueco) {
      salida[hueco] = clave;
      colocados.add(clave);
    }
  }
  return salida;
}

/*
| EL ONCE ÚNICO (16/11/2026, ronda 17): dónde cae cada jugador del rival con
| la MISMA cuenta del campograma de /rivals (`colocacionDelOnce` de la capa
| común, lib/rivals/colocacion-once.ts): toda su plantilla repartida en el
| dibujo del once (el elegido en Plantillas o el que más repite), con lo que
| lleva jugado esta temporada y lo puesto a mano, que manda.
| Devuelve clave del jugador → clave del bloque.
*/
export function colocacionDelCampograma(
  filasHoja: Fila[],
  equipo: string,
  informe: InformeEquipo | null,
  doc: { dibujo?: string; puestos?: Record<string, string>; titulares?: string[] },
): Map<string, string> {
  const plantilla = filasHoja.filter((f) => texto(f.NOMBRE_EQUIPO) === equipo && texto(f.ESTADO).toUpperCase() !== "NO EN PLANTILLA");
  if (!plantilla.length) return new Map();
  const lectura = leePosicionesDeLaTemporada(
    informe,
    plantilla.map((f) => ({
      clave: playerKey(f as never),
      dorsal: texto(f.DORSAL),
      nombre: texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR),
      slot: slotDeLaHoja(texto(f["POSICIÓN"]))?.key ?? "otros",
      lado: ladoDeLaHoja(texto(f["POSICIÓN"])),
    })),
  );
  const colocados = colocacionDelOnce(
    plantilla.map((f) => ({ clave: playerKey(f as never), posicion: texto(f["POSICIÓN"]) })),
    /* Los titulares, uno por hueco (17/11/2026): como el campograma, nunca dos en el mismo bloque. */
    { dibujo: doc.dibujo || lectura.dibujo, sitios: lectura.porJugador, puestos: doc.puestos, titulares: doc.titulares },
  );
  return new Map([...colocados].map(([clave, bloque]) => [clave, bloque.key]));
}

/** La plantilla de la hoja como la lee /rivals para su once (`jugadoresPlantilla`): clave, dorsal, nombre, slot y lado. */
export function plantillaDeLaHoja(filasHoja: Fila[], equipo: string): JugadorDeLaHoja[] {
  return filasHoja
    .filter((f) => texto(f.NOMBRE_EQUIPO) === equipo && texto(f.ESTADO).toUpperCase() !== "NO EN PLANTILLA")
    .map((f) => ({
      clave: playerKey(f as never),
      dorsal: texto(f.DORSAL),
      nombre: texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR) || "Sin nombre",
      slot: slotDeLaHoja(texto(f["POSICIÓN"]))?.key ?? "otros",
      lado: ladoDeLaHoja(texto(f["POSICIÓN"])),
    }));
}

/** Su sistema más usado según Wyscout, en el vocabulario del campograma («4-3-3»), como en /rivals; null sin Wyscout. */
export function dibujoDeWyscout(sistemas: SistemasWyscout | null | undefined): string | null {
  const elegido = sistemaDeWyscout(sistemas);
  return elegido ? dibujoParecido(elegido.sistema) : null;
}

export type SistemasWyscout = { partidos: number; lista: { sistema: string; veces?: number }[]; ultimos?: string[] };

/**
 * EL SISTEMA DE WYSCOUT QUE MANDA (29/12/2026, el analista: «que el once por
 * defecto tenga más sentido en la estructura»). El más usado de la temporada,
 * salvo que en sus últimos cinco partidos haya salido con otro en tres o más:
 * entonces ha cambiado y manda el de ahora («4 de sus últimos 5»).
 */
export function sistemaDeWyscout(
  sistemas: SistemasWyscout | null | undefined,
): { sistema: string; veces: number; de: number; reciente: boolean } | null {
  const primero = sistemas?.lista[0];
  if (!sistemas || !primero || sistemas.partidos === 0) return null;
  const ultimos = sistemas.ultimos ?? [];
  if (ultimos.length >= 3) {
    const cuenta = new Map<string, number>();
    for (const s of ultimos) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
    const [reciente, veces] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0];
    if (veces >= 3 && dibujoParecido(reciente) !== dibujoParecido(primero.sistema)) {
      return { sistema: reciente, veces, de: ultimos.length, reciente: true };
    }
  }
  return { sistema: primero.sistema, veces: primero.veces ?? 0, de: sistemas.partidos, reciente: false };
}

/**
 * EL ONCE PROBABLE DE /rivals, FUERA DE LA PANTALLA (21/11/2026, jueces de
 * fútbol: Duelos ponía a Díez, central, de delantero y no sacaba a Manin).
 *
 * La misma cuenta que `onceSugeridoVivo` y `titularesEnSuHueco` de
 * app/rivals/page.tsx:
 * - dibujo: el elegido en Plantillas; si no, el más usado en Wyscout; si no,
 *   el que más repite en BeSoccer; si no, el de siempre;
 * - titulares: los marcados; sin ninguno, los que propone `sugiereOnce` con
 *   sus últimos onces y lo jugado esta temporada (sin escribir nada);
 * - el bloque de cada uno: `colocacionDelOnce`, con lo puesto a mano (que
 *   manda) y, si no, el bloque que le da la sugerencia.
 */
export function onceProbableDelRival(
  filasHoja: Fila[],
  equipo: string,
  informe: InformeEquipo | null,
  doc: { dibujo?: string; puestos?: Record<string, string>; titulares?: string[] },
  sistemaWyscout: string | null = null,
): { titulares: string[]; colocacion: Map<string, string>; sugerido: OnceSugerido | null; dibujo: string } {
  const plantilla = plantillaDeLaHoja(filasHoja, equipo);
  const lectura = leePosicionesDeLaTemporada(informe, plantilla);
  const dibujo = doc.dibujo || sistemaWyscout || lectura.dibujo || DIBUJO_POR_DEFECTO;
  const marcados = doc.titulares ?? [];
  /*
  | 01/12/2026 (navegación, fase 4 «una cifra, una fuente»): con el once a
  | medias (1-10 marcados) se completa IGUAL que en /rivals (`onceSugeridoVivo`):
  | el sugerido con los marcados dentro (`fijos`). Antes aquí se quedaban sólo
  | los marcados y Duelos completaba el hueco por minutos: con 10 marcados del
  | Majadahonda (J14), el undécimo podía salir distinto en Plantillas y en Duelos.
  */
  const aMedias = marcados.length > 0 && marcados.length < 11;
  const sugerido =
    (marcados.length === 0 || aMedias) && informe && plantilla.length > 0
      ? sugiereOnce(informe, plantilla, { dibujo, sitios: lectura.porJugador, fijos: aMedias ? marcados : [] })
      : null;
  const titulares =
    marcados.length > 0 && !aMedias
      ? marcados
      : sugerido
        ? [...sugerido.titulares, ...(aMedias ? marcados.filter((c) => !sugerido.titulares.includes(c)) : [])]
        : marcados;
  const puestos = sugerido ? { ...sugerido.puestos, ...(doc.puestos ?? {}) } : doc.puestos;
  const colocacion = colocacionDelCampograma(filasHoja, equipo, informe, { dibujo, puestos, titulares });
  return { titulares, colocacion, sugerido, dibujo };
}

/** Los titulares, a nuestro hueco del 4-2-3-1 según su bloque del campograma (sin equivalencia, nada). */
export function huecosDeBloques(colocacion: Map<string, string>, titulares: string[]): Record<string, string> {
  return huecosDePlantillas(Object.fromEntries(titulares.map((c) => [c, colocacion.get(c) ?? ""])), titulares);
}

/** El puesto del rival, el mismo de todas las pantallas: «extremo izquierdo en su once (delantero de origen)». */
export function puestoDelSuyo(j: JugadorDuelo, colocacion: Map<string, string>): string {
  return puestoDelRival(j.posicionHoja ?? "", colocacion.get(j.clave) ?? null).texto;
}

export function onceSuyoDe(suyos: JugadorDuelo[], base: JugadorDuelo[], manualDuelos: Record<string, string>, dePlantillasEntero: Record<string, string> = {}) {
  /*
  | SU ONCE EN SU DIBUJO (14/12/2026, 3.ª vuelta, fútbol): los huecos que no
  | tiene nuestro 4-2-3-1 («cen-c», «del-2») se apartan y se devuelven aparte;
  | y con su once entero colocado (diez o más en un bloque), los huecos
  | nuestros que su dibujo no llena (la mediapunta de un 3-4-3) se quedan
  | vacíos en vez de rellenarse con un suplente o con un central.
  */
  const enDuelos = new Set(Object.values(manualDuelos));
  const extras = Object.entries(dePlantillasEntero).filter(
    ([h, c]) => h in HUECOS_DE_SU_DIBUJO && !enDuelos.has(c) && suyos.some((j) => j.clave === c),
  );
  const apartados = new Set(extras.map(([, c]) => c));
  const dentro = Object.fromEntries(Object.entries(dePlantillasEntero).filter(([h]) => !(h in HUECOS_DE_SU_DIBUJO)));
  const completo = Object.keys(dentro).length + extras.length >= 10;
  const sinPar = completo
    ? Object.fromEntries(HUECOS.filter((h) => !(h.clave in dentro) && !(h.clave in manualDuelos)).map((h) => [h.clave, HUECO_VACIO]))
    : {};
  const dePlantillas = { ...sinPar, ...dentro };
  const enSuSitio = onceSuyoEnHuecos(
    suyos.filter((j) => !apartados.has(j.clave)),
    base.filter((j) => !apartados.has(j.clave)),
    manualDuelos,
    dePlantillas,
  );
  const porClave = new Map(suyos.map((j) => [j.clave, j]));
  return { ...enSuSitio, ...Object.fromEntries(extras.map(([h, c]) => [h, porClave.get(c)])) } as Record<string, JugadorDuelo | undefined>;
}

function onceSuyoEnHuecos(suyos: JugadorDuelo[], base: JugadorDuelo[], manualDuelos: Record<string, string>, dePlantillas: Record<string, string>) {
  /* Lo de Duelos manda; lo colocado en Plantillas, debajo (sin repetir jugador). */
  const enDuelos = new Set(Object.values(manualDuelos));
  const manual = {
    ...Object.fromEntries(Object.entries(dePlantillas).filter(([h, c]) => !(h in manualDuelos) && !enDuelos.has(c))),
    ...manualDuelos,
  };
  const enBase = new Set(base.map((j) => j.clave));
  /* Los de baja, al fondo: sólo entran si no queda nadie más para su hueco o si se ponen a mano. */
  const ordenados = suyos.map((j) => (enBase.has(j.clave) ? { ...j, minutos: j.minutos + 1e6 } : fuera(j) ? { ...j, minutos: j.minutos - 1e6 } : j));
  const elegidos = Object.fromEntries(Object.entries(manual).filter(([, c]) => c !== HUECO_VACIO && suyos.some((j) => j.clave === c)));
  const vaciados = Object.fromEntries(Object.entries(manual).filter(([, c]) => c === HUECO_VACIO));
  /* Los vaciados a mano se reservan con su marca: no los rellena nadie. */
  const deLaBase = colocaBase(base.filter((j) => !Object.values(elegidos).includes(j.clave)), { ...elegidos, ...vaciados });
  const llenos = Object.fromEntries(Object.entries(deLaBase).filter(([, c]) => c !== HUECO_VACIO));
  const resultado = armaOnce(ordenados, ordenados, { ...llenos, ...vaciados });
  const porClave = new Map(suyos.map((j) => [j.clave, j]));
  return Object.fromEntries(Object.entries(resultado).map(([h, j]) => [h, j ? porClave.get(j.clave) : undefined])) as Record<
    string,
    JugadorDuelo | undefined
  >;
}

/**
 * Los duelos que tienen pareja de verdad (10/11/2026, jueces). Si en el hueco
 * del rival hay alguien fuera de sitio —el tercer central de un 3-5-2 en la
 * banda—, ese duelo no existe en el campo y no se mide: «nuestro lateral
 * contra su extremo» con un central enfrente sacaba conclusiones absurdas.
 */
export function separaSinPareja(
  duelos: ResultadoDuelo[],
  onceSuyo: Record<string, JugadorDuelo | undefined>,
  /** El bloque del campograma de cada uno (clave → bloque): si su bloque es de la familia del hueco, está en su sitio. */
  colocacion?: Map<string, string>,
) {
  const sinSitio = new Set(Object.entries(onceSuyo).filter(([h, j]) => fueraDeSitio(j, h, j ? colocacion?.get(j.clave) : null)).map(([h]) => h));
  const conPareja = duelos.filter((d) => !d.def.suyos.some((h) => sinSitio.has(h)));
  const fueraDeSitioEn = [...sinSitio].map((h) => ({ hueco: h, jugador: onceSuyo[h]! }));
  return { conPareja, fueraDeSitioEn };
}

/*
| «Joan» era nuestro central y también Joan Rojas, del rival (16/11/2026,
| jueces): si el nombre corto de uno de los nuestros es también un nombre o
| apellido de alguien de su once, va con nombre y apellido.
*/
export function sinChoqueDeNombres(
  onceNuestro: Record<string, JugadorDuelo | undefined>,
  onceSuyo: Record<string, JugadorDuelo | undefined>,
): Record<string, JugadorDuelo | undefined> {
  const palabra = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const suyas = new Set(Object.values(onceSuyo).flatMap((j) => (j ? j.nombre.split(/\s+/).map(palabra) : [])));
  return Object.fromEntries(
    Object.entries(onceNuestro).map(([h, j]) => [h, j && j.corto && suyas.has(palabra(j.corto)) ? { ...j, corto: j.nombre } : j]),
  );
}

/** Todo de una vez, para quien no tiene pantalla (el informe). */
export function duelosDelPartido(entrada: {
  jugadores: FilaJugador[];
  fichas: FichaPropia[];
  filasHoja: Fila[];
  equipo: string;
  marcados: string[] | null;
  informe: InformeEquipo | null;
  aMano: DuelosDoc;
  /** Nuestro último once de Valoraciones (hueco → id de ficha), si se conoce. */
  baseNuestra?: Record<string, string> | null;
  /** Lo colocado a mano en el campograma de Plantillas rivales (clave → bloque). */
  puestosPlantillas?: Record<string, string>;
  /** El dibujo elegido en Plantillas rivales para su campograma. */
  dibujoPlantillas?: string;
  /** Su sistema más usado en Wyscout (`dibujoDeWyscout`), como en /rivals. */
  sistemaWyscout?: string | null;
}): { duelos: ResultadoDuelo[]; fuenteSuya: string; suyosDelOnce: { nombre: string; wyscout: string | null; puesto: string }[] } {
  const nuestros = nuestrosDe(entrada.jugadores, entrada.fichas);
  const suyos = suyosDe(entrada.filasHoja, entrada.equipo, entrada.jugadores);
  const probable = onceProbableDelRival(
    entrada.filasHoja,
    entrada.equipo,
    entrada.informe,
    { dibujo: entrada.dibujoPlantillas, puestos: entrada.puestosPlantillas, titulares: entrada.marcados ?? [] },
    entrada.sistemaWyscout ?? null,
  );
  const base = baseSuyaDe(suyos, entrada.marcados, entrada.informe, probable.sugerido);
  const referencias = referenciasPorPuesto(entrada.jugadores);
  const onceSuyo = onceSuyoDe(suyos, base.lista, entrada.aMano.suyo, huecosDeBloques(probable.colocacion, probable.titulares));
  const onceNuestro = sinChoqueDeNombres(onceNuestroDe(nuestros, entrada.aMano.nuestro, entrada.baseNuestra, entrada.fichas), onceSuyo);
  return {
    duelos: separaSinPareja(mideDuelos(onceNuestro, onceSuyo, referencias), onceSuyo, probable.colocacion).conPareja,
    fuenteSuya: base.fuente,
    /* 14/12/2026 (2.ª vuelta, fútbol): los once suyos, con su nombre de Wyscout y el de la hoja, para nombrar al titular del carril. */
    suyosDelOnce: Object.values(onceSuyo)
      .filter((j): j is JugadorDuelo => !!j)
      .map((j) => ({ nombre: j.nombre, wyscout: j.wyscout?.jugador ?? null, puesto: j.puestoHoja ?? j.posicion })),
  };
}
