/**
 * EL RIVAL DE UN VISTAZO (21/10/2026).
 *
 * Lo primero que se pregunta al abrir la plantilla de un rival no es quién es
 * su lateral izquierdo, sino **cómo llega**: dónde está en la tabla, cómo le va
 * en el campo donde nos recibe (o donde le recibimos), qué dibujo saca y quién
 * le hace los goles. Todo eso ya está en el documento del informe de BeSoccer
 * (`rivals:informe`), que la pantalla baja al entrar para colocar el
 * campograma; aquí sólo se lee.
 *
 * Regla de la casa: lo que no tiene dato no se nombra. Cada pieza es `null` o
 * una lista vacía cuando falta, y la tarjeta no la pinta.
 */
import {
  deSuLiga,
  filaPropia,
  jugados,
  type FilaClasificacion,
  type Goleador,
  type InformeEquipo,
  type Partido,
} from "@/lib/rivals/informe";

export type ResultadoForma = {
  resultado: "G" | "E" | "P";
  /** «2-1», siempre con los goles del rival delante. */
  marcador: string;
  rival: string;
  enCasa: boolean;
  /** «18/10». */
  fecha: string;
};

export type Vistazo = {
  /** Con la mediana de goles del grupo (30/10/2026): «14-9» solo no decía si es mucho o poco. */
  tabla:
    | (FilaClasificacion & {
        equipos: number;
        medianaFavor: number | null;
        medianaContra: number | null;
        /**
         * Sus goles a favor por partido frente a los del grupo, con la cuenta
         * de la tira del Scout colectivo (mediana de goles/partidos equipo a
         * equipo, BeSoccer). 27/11/2026, ronda 11: /rivals decía «mediana 1,4»
         * (Wyscout) y el Scout colectivo «1,3».
         */
        golesPorPartido?: { valor: number; mediana: number; puesto: number; de: number; partidos: number } | null;
      })
    | null;
  /** Su balance en el campo del partido contra nosotros: fuera si jugamos en casa. */
  enEseCampo: { fila: FilaClasificacion; donde: "en casa" | "fuera" } | null;
  /** Los últimos partidos de liga, del más reciente al más antiguo. */
  forma: ResultadoForma[];
  dibujo: { estructura: string; veces: number; de: number } | null;
  goleadores: Goleador[];
  /**
   * 07/12/2026 (jueces): de dónde salen los goles y hasta cuándo. BeSoccer
   * está bloqueado desde el 02/12: lo de después lo pone Opta (`origen`).
   * `hasta`, «06/12»: el último partido de liga contado.
   */
  fuenteGoles?: { opta: boolean; hasta: string };
};

/** Cuántos resultados entran en la forma. */
export const PARTIDOS_FORMA = 5;

const fechaCorta = (iso: string) => {
  const dia = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return dia ? `${dia[3]}/${dia[2]}` : "";
};

function resultadoDe(partido: Partido): ResultadoForma | null {
  if (!partido.jugado || !partido.resultado) return null;

  const suyo = partido.enCasa ? partido.local : partido.visitante;
  const otro = partido.enCasa ? partido.visitante : partido.local;

  if (suyo.goles === null || otro.goles === null) return null;

  return {
    resultado: partido.resultado,
    marcador: `${suyo.goles}-${otro.goles}`,
    rival: otro.nombre,
    enCasa: partido.enCasa,
    fecha: fechaCorta(partido.fecha),
  };
}

/**
 * @param nosotrosEnCasa el partido contra nosotros es en nuestro campo (la
 *   hoja lo dice en `LOCAL_VISITANTE`); `null` si no se sabe.
 */
export function vistazoDe(
  informe: InformeEquipo | null,
  nosotrosEnCasa: boolean | null,
): Vistazo | null {
  if (!informe) return null;

  const total = informe.clasificacion?.total ?? [];
  const propia = total.length ? filaPropia(total, informe) : null;

  const mediana = (valores: number[]) => {
    const orden = valores.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);

    if (!orden.length) return null;

    const mitad = Math.floor(orden.length / 2);

    return orden.length % 2 ? orden[mitad] : Math.round((orden[mitad - 1] + orden[mitad]) / 2);
  };

  const tabla =
    propia && propia.jugados > 0
      ? {
          ...propia,
          equipos: total.length,
          medianaFavor: mediana(total.map((f) => f.favor)),
          medianaContra: mediana(total.map((f) => f.contra)),
          golesPorPartido: (() => {
            /* Sin redondear la mediana: la misma de `medianaLiga` (TiraJornadas). */
            const tasas = total.filter((f) => f.jugados > 0).map((f) => f.favor / f.jugados);
            const orden = [...tasas].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);

            if (orden.length < 2) return null;

            const mitad = Math.floor(orden.length / 2);
            const valor = propia.favor / propia.jugados;

            return {
              valor,
              mediana: orden.length % 2 ? orden[mitad] : (orden[mitad - 1] + orden[mitad]) / 2,
              puesto: 1 + tasas.filter((t) => t > valor + 1e-9).length,
              de: tasas.length,
              partidos: propia.jugados,
            };
          })(),
        }
      : null;

  let enEseCampo: Vistazo["enEseCampo"] = null;

  if (nosotrosEnCasa !== null) {
    const filas = nosotrosEnCasa
      ? informe.clasificacion?.visitante ?? []
      : informe.clasificacion?.local ?? [];
    const fila = filas.length ? filaPropia(filas, informe) : null;

    if (fila && fila.jugados > 0) {
      enEseCampo = { fila, donde: nosotrosEnCasa ? "fuera" : "en casa" };
    }
  }

  const deLiga = deSuLiga(jugados(informe));

  const forma = deLiga
    .map(resultadoDe)
    .filter((r): r is ResultadoForma => r !== null)
    .slice(0, PARTIDOS_FORMA);

  const de = (informe.estructuras ?? []).reduce((suma, e) => suma + e.veces, 0);
  const primera = informe.estructuras?.[0];

  const dibujo = primera && primera.estructura && de > 0 ? { estructura: primera.estructura, veces: primera.veces, de } : null;

  const goleadores = (informe.goleadores ?? []).filter((g) => g.goles > 0).slice(0, 3);

  if (!tabla && !forma.length && !dibujo && !goleadores.length) return null;

  const ultimo = deLiga.reduce((a, p) => (String(p.fecha ?? "") > a ? String(p.fecha ?? "") : a), "");
  const fuenteGoles = { opta: deLiga.some((p) => p.origen === "opta"), hasta: fechaCorta(ultimo) };

  return { tabla, enEseCampo, forma, dibujo, goleadores, fuenteGoles };
}

/**
 * De dónde salen sus goles, dicho como en «Quién marca sus goles» (07/12/2026).
 * 08/12/2026: aquí y no en la tarjeta, para que la paleta (Ctrl+K) lo diga con
 * las mismas palabras y la misma cifra que la ficha.
 */
export function deDondeGolesDe(vistazo: Vistazo | null): string {
  const fuente = vistazo?.fuenteGoles;
  return fuente?.hasta ? `todos sus partidos, hasta el último, el ${fuente.hasta}${fuente.opta ? "; desde el 02/12, de Opta" : ""}` : "todos sus partidos";
}

/**
 * La base de «Quién marca sus goles»; null sin tabla.
 * 15/12/2026 (jueces): en una línea, «10 de sus 18 goles · 16 partidos de liga
 * hasta el 11/12 (BeSoccer y Opta)». Antes, «… en 16 partidos (todos sus
 * partidos, hasta el último, el 11/12; desde el 02/12, de Opta)».
 */
export function baseGoleadores(vistazo: Vistazo | null): string | null {
  const tabla = vistazo?.tabla;
  if (!vistazo || !tabla || tabla.favor <= 0) return null;
  const suma = vistazo.goleadores.reduce((total, g) => total + g.goles, 0);
  const fuente = vistazo.fuenteGoles;
  const hasta = fuente?.hasta ? ` hasta el ${fuente.hasta}` : "";
  return `${suma} de sus ${tabla.favor} goles · ${tabla.jugados} ${tabla.jugados === 1 ? "partido" : "partidos"} de liga${hasta} (${fuente?.opta ? "BeSoccer y Opta" : "BeSoccer"})`;
}

/** «3V 1E 4D»: con las mismas letras que la forma, que «3-1-4» no se sabe en qué orden va. */
export const balanceDe = (fila: FilaClasificacion) => `${fila.ganados}V ${fila.empatados}E ${fila.perdidos}D`;

/**
 * La misma franja en una frase, para leerla antes que las cifras.
 *
 * «Llega 13.º con 10 puntos, 3 victorias en sus últimos 5 y lejos de casa ha
 * ganado 1 de 4.» Sólo con lo que hay: sin tabla empieza por la forma, y sin nada no
 * hay frase. Las rachas se nombran cuando dicen algo (tres o más sin perder,
 * dos o más derrotas seguidas).
 */
/** Por debajo de estos partidos, una cifra es tendencia y se dice. */
export const MUESTRA_TENDENCIA = 6;

export function fraseDelVistazo(vistazo: Vistazo | null): string {
  if (!vistazo) return "";

  const partes: string[] = [];

  if (vistazo.tabla) {
    const { puesto, puntos } = vistazo.tabla;
    partes.push(`${puesto}.º con ${puntos} ${puntos === 1 ? "punto" : "puntos"}`);
  }

  const forma = vistazo.forma;

  if (forma.length >= 3) {
    const ganados = forma.filter((r) => r.resultado === "G").length;

    let sinPerder = 0;
    while (sinPerder < forma.length && forma[sinPerder].resultado !== "P") sinPerder++;

    let derrotas = 0;
    while (derrotas < forma.length && forma[derrotas].resultado === "P") derrotas++;

    const racha =
      derrotas >= 2
        ? ` (pierde los ${derrotas} últimos)`
        : sinPerder >= 3
          ? ` (${sinPerder === forma.length ? "sin perder ninguno" : `${sinPerder} partidos seguidos sin perder`})`
          : "";

    partes.push(
      `${ganados === 0 ? "ninguna victoria" : `${ganados} ${ganados === 1 ? "victoria" : "victorias"}`} en sus últimos ${forma.length}${racha}`,
    );
  }

  if (vistazo.enEseCampo) {
    const { ganados, jugados } = vistazo.enEseCampo.fila;
    const donde = vistazo.enEseCampo.donde === "fuera" ? "lejos de casa" : "en su campo";

    /* Con menos de 6 partidos es tendencia, no costumbre (11/11/2026, jueces de análisis). */
    const tendencia = jugados < MUESTRA_TENDENCIA ? ` (tendencia: ${jugados === 1 ? "un partido" : `${jugados} partidos`})` : "";

    partes.push(
      ganados === 0
        ? `${donde} no ha ganado ${jugados === 1 ? "su partido" : `ninguno de ${jugados}`}${tendencia}`
        : `${donde} ha ganado ${ganados} de ${jugados}${tendencia}`,
    );
  }

  if (!partes.length) return "";

  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;

  return `Llega ${lista}.`;
}
