/*
|--------------------------------------------------------------------------
| SI LE TAPAMOS SU BANDA FUERTE (30/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| Cómo juega · su banda fuerte sale de sus últimos partidos de Opta con la
| regla de la sala (`carriles` de lib/sala/modelo.ts): sus pases completados
| que entran en el último tercio (de x < 66,7 a x ≥ 66,7, sin saques), por el
| carril donde acaban. La banda fuerte es la de más entradas (izquierda o
| derecha, nunca el centro) sumando todos los partidos; su carga en cada
| partido es la parte de las entradas de ese partido que van por ella.
|
| («Por dónde ataca», arriba en la pantalla, la lee de Wyscout con toda la
| temporada; aquí hace falta partido a partido, por eso sale de Opta.)
|
| Los partidos se parten en dos: los que cargó su banda fuerte tanto o más que
| su media (la parte sobre el total de todos sus partidos) y los que menos (se
| la taparon o no la buscó). Por grupo, por partido: xG y remates de juego,
| entradas al área (pase o conducción, `entradasPorTramo` de la sala), puntos,
| y a qué carril se fue el juego.
|
| Cuentas puras, sin React.
*/

import { carriles, type Lado } from "@/lib/sala/modelo";
import { entradasPorTramo } from "@/lib/sala/esteril";
import { marcador, otroLado, posesionesJuego, type PartidoLado } from "@/lib/rivals/posesiones-sala";

export type LadoBanda = "izq" | "der";
export const NOMBRE_BANDA: Record<LadoBanda, string> = { izq: "izquierda", der: "derecha" };

export type PartidoBanda = {
  partido: string;
  contra: string;
  fecha: string;
  /** Entradas al último tercio por carril: su derecha, centro, su izquierda (orden de `carriles`). */
  entradas: [number, number, number];
  carga: number;
  xg: number;
  remates: number;
  area: number;
  puntos: number;
  marcador: string;
};

export type GrupoBanda = { partidos: PartidoBanda[]; xg: number; remates: number; area: number; puntos: number; /** Parte de las entradas por carril (su izquierda, centro, su derecha). */ reparto: [number, number, number] };

export type BandaFuerte = { banda: LadoBanda; media: number; partidos: PartidoBanda[]; carga: GrupoBanda; tapada: GrupoBanda };

function grupo(ps: PartidoBanda[]): GrupoBanda {
  const k = Math.max(1, ps.length);
  const tot = [0, 0, 0];
  for (const x of ps) x.entradas.forEach((v, i) => (tot[i] += v));
  const s = tot[0] + tot[1] + tot[2] || 1;
  return {
    partidos: ps,
    xg: ps.reduce((a, x) => a + x.xg, 0) / k,
    remates: ps.reduce((a, x) => a + x.remates, 0) / k,
    area: ps.reduce((a, x) => a + x.area, 0) / k,
    puntos: ps.reduce((a, x) => a + x.puntos, 0) / k,
    /* De su derecha/centro/izquierda (Opta) a izquierda/centro/derecha para leer. */
    reparto: [tot[2] / s, tot[1] / s, tot[0] / s],
  };
}

export function bandaFuerte(lista: PartidoLado[]): BandaFuerte | null {
  if (lista.length < 2) return null;
  const partidos: PartidoBanda[] = lista.map(({ p, lado, contra, fecha }) => {
    const c = carriles(p, lado, 0, Infinity);
    const entradas = c.lista.map((x) => x.n) as [number, number, number];
    const pos = posesionesJuego(p, lado);
    const g = marcador(p);
    const yo = g[lado], el = g[otroLado(lado) as Lado];
    return {
      partido: p.id,
      contra,
      fecha,
      entradas,
      carga: 0,
      xg: pos.reduce((a, x) => a + x.xg, 0),
      remates: pos.reduce((a, x) => a + x.remates, 0),
      area: entradasPorTramo(p, lado).reduce((a, v) => a + v, 0),
      puntos: yo > el ? 3 : yo === el ? 1 : 0,
      marcador: `${yo}-${el}`,
    };
  });
  const der = partidos.reduce((a, x) => a + x.entradas[0], 0), izq = partidos.reduce((a, x) => a + x.entradas[2], 0);
  const total = partidos.reduce((a, x) => a + x.entradas[0] + x.entradas[1] + x.entradas[2], 0);
  if (!total || der + izq === 0) return null;
  const banda: LadoBanda = izq >= der ? "izq" : "der";
  const i = banda === "izq" ? 2 : 0;
  const media = (banda === "izq" ? izq : der) / total;
  for (const x of partidos) {
    const t = x.entradas[0] + x.entradas[1] + x.entradas[2];
    x.carga = t ? x.entradas[i] / t : 0;
  }
  const carga = partidos.filter((x) => x.carga >= media);
  const tapada = partidos.filter((x) => x.carga < media);
  if (!carga.length || !tapada.length) return null;
  return { banda, media, partidos, carga: grupo(carga), tapada: grupo(tapada) };
}

const uno = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const dos = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** La frase de lectura: qué pierde cuando no la carga y a dónde se va el juego. */
export function fraseBanda(b: BandaFuerte, nombre: string) {
  const ladoOtro = b.banda === "izq" ? 2 : 0;
  const reparto = b.tapada.reparto;
  const dest = reparto[1] >= reparto[ladoOtro] ? "el centro" : `la ${NOMBRE_BANDA[b.banda === "izq" ? "der" : "izq"]}`;
  const dif = b.tapada.xg - b.carga.xg;
  const titular = Math.abs(dif) < 0.15
    ? `Tapar su ${NOMBRE_BANDA[b.banda]} no le cambia el xG (${dos(b.tapada.xg)} frente a ${dos(b.carga.xg)})`
    : dif < 0
      ? `Sin su ${NOMBRE_BANDA[b.banda]}, ${nombre} baja de ${dos(b.carga.xg)} a ${dos(b.tapada.xg)} xG`
      : `Sin su ${NOMBRE_BANDA[b.banda]}, ${nombre} no pierde: ${dos(b.tapada.xg)} xG frente a ${dos(b.carga.xg)}`;
  const lectura = `Cuando no la carga, el juego se va por ${dest}; entra al área ${uno(b.tapada.area)} veces por partido (${uno(b.carga.area)} cuando la carga) y suma ${uno(b.tapada.puntos)} puntos por partido (${uno(b.carga.puntos)}).`;
  return { titular, lectura };
}
