"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BarChart3 } from "lucide-react";

import { Panel } from "@/components/abp/ui";
import { EnlacesDelRival } from "@/components/abp/EnlacesDelRival";
import { traeJson } from "@/lib/hojaCsv";
import { formatea, type Unidad } from "@/lib/data-analisis/metricas";
import type { GolesAbp } from "@/lib/data-analisis/goles-abp";
import type { RivalPlayerAerial } from "@/lib/abp/rival";
import type { RivalScoutAction } from "@/lib/abp/rivalScout";
import { estructuraDefensiva } from "@/lib/abp/defensa-rival";
import { casaNombre } from "@/lib/data-analisis/once";
import { normalizePlayerName } from "@/lib/playerImages";
import { normalizarOnce, playerKey, rivalOnceKey } from "@/lib/rivals/once";
import { filaPropia, findInforme } from "@/lib/rivals/informe";
import { aJornada, type FilaRival } from "@/lib/abp/jornada";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { nombreEquipo } from "@/lib/rivals/nombre-equipo";
import { MapaDosEjes } from "@/components/data/visual/MapaDosEjes";
import { cuantoCentra, veredictoCentros, verboCentra } from "@/lib/rivals/veredicto-centros";
import { lecturaDePuesto, type LecturaPuesto } from "@/lib/rivals/puesto-liga";
import { cargaDatosMarcas } from "@/lib/abp/marcas-datos";
import { motivoAtacante, ordenaAtacantes, ordenaMarcadores, type Atacante, type Marcador } from "@/lib/abp/marcas-corner";
import { usePlayers } from "@/hooks/usePlayers";
import { useRivalInforme } from "@/hooks/useRivalInforme";
import Link from "next/link";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe, saquesDe } from "@/lib/opta-eventos";
import { golesAbpOpta, gruposDePartidos } from "@/lib/opta-abp";
import { comoMarca } from "@/lib/abp/corner-como-marca";
import { lanzadorAusente, SIN_JUGAR_AVISO } from "@/lib/abp/lanzador-ausente";
import { nombreDelClub } from "@/lib/dorsales";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { PorDondeAtaca as DatosBandas } from "@/lib/rivals/por-donde-ataca";

import { Entrenar } from "@/components/ui/textos-analisis";
import { ESTADO, Heroe, InfoTip, Pastilla } from "@/components/ui/kit";
import { useAmenazaDelRival } from "@/components/rivals/AmenazaDelRival";
/* Un color por origen del gol (24/11/2026); la jugada, neutra. */
const ORIGEN_GOL = [
  { clave: "penalti", nombre: "Penalti", color: "#C8A96B" },
  { clave: "corner", nombre: "Córner", color: "#4F8FE8" },
  { clave: "faltaDirecta", nombre: "Falta directa", color: "#E8735F" },
  { clave: "banda", nombre: "Saque de banda", color: "#3FBF9B" },
  { clave: "resto", nombre: "Falta indirecta", color: "#A98BF0" },
] as const;

/*
|--------------------------------------------------------------------------
| SU BALÓN PARADO SEGÚN WYSCOUT (23/10/2026)
|--------------------------------------------------------------------------
|
| Cuando de un rival no hay acciones registradas a mano, la pantalla no se
| queda en un hueco: enseña lo que ya se sabe de él. Córners, córners con
| remate y cuota de remates a balón parado frente a los veinte equipos de la
| liga (`/api/data-analisis?abpRival=`), sus goles a balón parado y quién los
| saca y los remata según las etiquetas de Plantillas.
|
| Lo que no hay no se nombra: si Wyscout no trae al rival ni hay etiquetas, el
| bloque no sale.
*/

type Fila = {
  nombre: string;
  valor: number;
  mediana: number;
  unidad: Unidad;
  percentil: number;
  /** Si más es mejor; null cuando es un estilo y no hay «bueno». */
  mejorAlto?: boolean | null;
  /** «x de y» de un porcentaje, y los partidos que lo respaldan. */
  base?: { arriba: number; abajo: number } | null;
  partidos?: number;
  /** El menor y el mayor de la liga, para la barra (11/11/2026). */
  minimo?: number | null;
  maximo?: number | null;
  /** Puesto, población y lectura de la cuenta común (`lib/rivals/puesto-liga.ts`, 16/11/2026). */
  puesto?: number | null;
  de?: number | null;
  lectura?: LecturaPuesto;
};

/*
| TENDENCIA, SIN FLECHA (11/11/2026, análisis): «córners con remate 27,0 %,
| 10 de 37» salía con ▼ como si fuera una carencia. Un porcentaje con menos de
| 15 casos arriba (o menos de 25 abajo) se lee como tendencia: sin flecha, sin
| color y fuera de «Qué hacemos».
*/
const POCOS_CASOS = 15;

const esTendencia = (fila: Fila) =>
  fila.unidad === "porcentaje" && !!fila.base && (fila.base.arriba < POCOS_CASOS || fila.base.abajo < 25);

/*
| NUESTRO NOMBRE, CON DORSAL E INICIAL (16/11/2026, fútbol): «Joan con A.
| González» y «Mario con Joan Rojas» confundían a nuestro Joan con su Joan
| Rojas. Ahora «5 J. Martínez con 6 A. González»: dorsal, inicial y primer
| apellido (con sus partículas: «de la Fuente»).
*/
const PARTICULAS = new Set(["de", "del", "la", "las", "los", "da", "dos", "van", "von", "di"]);

function inicialApellido(nombre: string) {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  const bonito =
    limpio === limpio.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{2}/.test(limpio)
      ? limpio.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toUpperCase())
      : limpio;
  const trozos = bonito.split(" ");

  if (trozos.length < 2 || trozos[0].endsWith(".")) return bonito;

  const apellido: string[] = [];

  for (const t of trozos.slice(1)) {
    apellido.push(t);
    if (!PARTICULAS.has(t.toLowerCase())) break;
  }

  return `${trozos[0].charAt(0)}. ${apellido.join(" ")}`;
}

/** «Córner con remate», dicho la primera vez que sale (16/11/2026, marketing). */
const QUE_ES_CORNER_CON_REMATE = "córner con remate es el que acaba en un tiro de cualquiera, vaya o no a puerta";

/*
| «CÓMO SE CUENTA», UNA VEZ Y PLEGADO (11/11/2026, análisis y marketing): el
| párrafo metodológico salía a 8 px en la cabecera de ABP del Rival y de Área
| del Rival, repetido. Ahora la cabecera es una línea y el método va aquí, a
| 12 px, con el mismo texto para las dos pantallas.
*/
export function ComoSeCuenta({ ambito, extra }: { ambito: "abp" | "area"; extra?: string }) {
  /* 17/12/2026 (2.ª vuelta del estilo común, los tres jueces): el método ya no se abre en la página; va al ⓘ. */
  return (
    <p className="mb-3 flex items-center gap-1 text-[12px] text-white/55">
      Cómo se cuenta
      <InfoTip etiqueta="Cómo se cuenta">
        <span className="block">La descarga de Wyscout puede ir una jornada por detrás del calendario: por eso sus partidos pueden ser uno menos que los de BeSoccer.</span>
        <span className="mt-1 block">▲ mejor y ▼ peor ya tienen en cuenta si a ese equipo le conviene más o menos, y sólo salen entre los 6 primeros o los 6 últimos de 20: lo de en medio no es fortaleza ni carencia. El puesto va del mejor (1.º) al peor y es el mismo que en Ficha del rival y en Cómo juega.</span>
        <span className="mt-1 block">Un porcentaje con menos de {POCOS_CASOS} casos detrás es una tendencia: va sin flecha y no se lee como fortaleza ni como carencia.</span>
        <span className="mt-1 block">En la barra, la raya es la mediana de la liga y el rombo verde, el mejor de la liga (en una cifra de estilo, el que más).</span>
        {ambito === "area" && <span className="mt-1 block">Centro lateral: pase al área desde la banda; preciso, si llega a un compañero. «x de y» es la base real: en «sus centros», los que hace; en «los que recibe», los que le hacen.</span>}
        {ambito === "abp" && <span className="mt-1 block">{QUE_ES_CORNER_CON_REMATE.charAt(0).toUpperCase() + QUE_ES_CORNER_CON_REMATE.slice(1)}; «x de y» son los córners con remate y los córners.</span>}
        {extra && <span className="mt-1 block">{extra}</span>}
        <span className="mt-1 block">«Qué hacemos» y «Qué entrenamos» son criterio de juego a partir de la cifra: la cifra los sostiene, no los dicta.</span>
      </InfoTip>
    </p>
  );
}

/*
| LA BARRA CONTRA LA LIGA (11/11/2026, análisis y marketing): las tarjetas
| sólo daban la cifra y la mediana. La barra pone al rival (oro) entre el cero y
| el máximo de la liga, con la mediana (raya) y el mejor de la liga (rombo).
| Si la API no trae los extremos, no sale.
*/
/** `de`: en Área del rival, «mediana de los 20 equipos» (16/11/2026, ronda 18); en balón parado, «mediana» a secas como hasta ahora. */
/*
| 20/11/2026 (jueces, ronda 4): todas las barras iban en el mismo oro y «el
| peor» se veía igual que el resto. En el balón parado del rival el color dice
| si la cifra nos conviene a NOSOTROS: verde, sí; rojo, no; oro, cifra de
| estilo o con poca muestra.
*/
const COLOR_NOS = (nos: boolean | null) =>
  nos === true ? "var(--rmcf-rate-good, #15803D)" : nos === false ? "var(--rmcf-rate-low, #DC2626)" : "var(--rmcf-gold-ink, #C8A96B)";

function BarraLiga({ fila, de, color }: { fila: Fila; de?: number; color?: string }) {
  const { minimo, maximo } = fila;

  if (minimo == null || maximo == null || !Number.isFinite(maximo) || maximo <= 0) return null;

  const tope = Math.max(maximo, fila.valor) * 1.06;
  const pos = (v: number) => `${Math.max(0, Math.min(100, (v / tope) * 100))}%`;
  const elite = fila.mejorAlto === false ? minimo : maximo;
  /* 20/11/2026 (jueces, ronda 5): «el mejor: 8,8» en «Centros que recibe» no decía que ahí menos es mejor. */
  const rotuloElite = fila.mejorAlto == null ? "el que más" : fila.mejorAlto === false ? "el mejor (menos es mejor)" : "el mejor";

  return (
    <span
      className="mt-1 block w-full"
      role="img"
      aria-label={`${cifra1(fila.valor, fila.unidad)} frente a la mediana ${cifra1(fila.mediana, fila.unidad)} y ${rotuloElite} de la liga ${cifra1(elite, fila.unidad)}`}
    >
      <span className="relative block h-2 w-full rounded-full bg-white/10">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: pos(fila.valor), background: color ?? "var(--rmcf-gold-ink, #C8A96B)" }} />
        <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded bg-white/50" style={{ left: pos(fila.mediana) }} />
        <span
          className="absolute -top-[3px] h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[2px]"
          style={{ left: pos(elite), background: "var(--rmcf-rate-good, #15803D)" }}
        />
      </span>
      <span className="mt-1 flex justify-between gap-2 text-[11px] text-white/50">
        {/* Sólo las cifras: qué es la raya y qué el rombo va una vez, en la leyenda de arriba (16/11/2026, marketing). */}
        <span>{de ? `mediana de los ${de} equipos` : "mediana"} {cifra1(fila.mediana, fila.unidad)}</span>
        <span>{rotuloElite}: {cifra1(elite, fila.unidad)}</span>
      </span>
    </span>
  );
}

type Aspecto = { clave: string; aspecto: string; filas: Fila[] };

type Lanzador = { nombre: string; tipo: "corner" | "falta"; total: number; partidos: number; pie?: string };

type Datos = {
  equipos: number;
  lanzadores?: Lanzador[];
  aspectos: Aspecto[];
  golesAbp: { aFavor: GolesAbp; enContra: GolesAbp } | null;
  /** Fecha (ISO) de su último partido en la descarga de Wyscout. */
  hasta?: string | null;
  /** Área: los equipos de la liga en centros por partido (x) y centros precisos % (y). */
  nubeCentros?: { puntos: { equipo: string; x: number; y: number | null }[]; medianaX: number; medianaY: number | null } | null;
};

/** «2026-11-09…» → «9 nov.»; lo que no se entiende, vacío. */
function diaCorto(iso?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");

  if (!m) return "";

  const meses = ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sept.", "oct.", "nov.", "dic."];

  return `${Number(m[3])} ${meses[Number(m[2]) - 1] ?? ""}`.trim();
}

/** El percentil 0-100 de cada valor dentro de su lista (más es más). */
function percentiles(valores: number[]) {
  return valores.map((v) => {
    const debajo = valores.filter((o) => o < v).length;
    const iguales = valores.filter((o) => o === v).length;

    return Math.round(((debajo + (iguales - 1) / 2) / Math.max(1, valores.length - 1)) * 100);
  });
}

/** Cifras por partido a un decimal (16,1 y no 16,08); porcentajes, enteros y minutos, como siempre. */
function cifra1(valor: number | null, unidad: Unidad) {
  if (valor === null || !Number.isFinite(valor) || unidad === "porcentaje" || unidad === "entero" || unidad === "minutos") {
    return formatea(valor, unidad);
  }

  return valor.toFixed(1).replace(".", ",");
}

/** «Mejor que 8 de cada 10» / «Peor que 8 de cada 10»: percentil ya orientado. El extremo se dice como es: «el mejor/peor de los 20». */
function lectura(
  percentil: number,
  equipos: number,
  mejorAlto?: boolean | null,
  /* El puesto que manda el servidor (16/11/2026): el mismo del Scout colectivo y de Plantillas. */
  sitio?: Pick<Fila, "puesto" | "de" | "lectura">,
) {
  const base = lecturaSinPuesto(percentil, equipos, mejorAlto);

  /*
  | Con el puesto absoluto (07/11/2026, análisis): «peor que 9 de cada 10» no
  | decía si era el 18.º o el 20.º. El 1.º es el mejor (o, en una métrica de
  | estilo, el que más).
  */
  if (!equipos || equipos < 2) return base;

  if (sitio?.puesto != null && sitio.puesto > 0) {
    const de = sitio.de ?? equipos;
    const puesto = sitio.puesto;

    /*
    | 27/11/2026 (jueces, ronda 9): «5.º de 20» salía «mejor que 8 de cada 10»
    | porque la frase salía del percentil y el puesto, de otra cuenta. Con el
    | puesto, la frase sale del puesto: deja detrás a (de − puesto) de los otros
    | (de − 1), redondeado hacia abajo. 5.º de 20 → mejor que 7 de cada 10.
    */
    const desdePuesto = deCadaDiezPorPuesto(puesto, de, mejorAlto);
    if (desdePuesto) base.texto = desdePuesto;

    if (mejorAlto === null) {
      if (puesto === 1) return { texto: `el que más de los ${de}`, bueno: null };
      if (puesto === de) return { texto: `el que menos de los ${de}`, bueno: null };

      return { texto: `${base.texto} (${puesto}.º de ${de}, de más a menos)`, bueno: null };
    }

    if (puesto === 1) return { texto: `el mejor de los ${de} en esta cifra`, bueno: true };
    if (puesto === de) return { texto: `el peor de los ${de} en esta cifra`, bueno: false };

    /* Flecha sólo en los extremos (6 primeros o 6 últimos de 20): lo de en medio no es fortaleza ni carencia. */
    const bueno = sitio.lectura === "fuerte" ? true : sitio.lectura === "flojo" ? false : null;
    /*
    | 16/11/2026 (tercera vuelta, fútbol): «faltas que le sacan 2,9 · 5.º de
    | 20» salía como «zona media». Sin juicio del servidor pero en los
    | extremos (6 de 20), se dice «de los que más / de los que menos», sin flecha.
    */
    const punta = Math.round(de * 0.3);
    const texto =
      bueno === null && mejorAlto !== false && puesto <= punta
        ? "de los que más"
        : bueno === null && mejorAlto !== false && puesto > de - punta
          ? "de los que menos"
          : bueno === null && /^(mejor|peor) que/.test(base.texto)
            ? "en la zona media de la liga"
            : base.texto;

    if (texto === "de los que más" || texto === "de los que menos") return { texto: `${texto} (${puesto}.º de ${de}, de más a menos)`, bueno: null };

    return { texto: `${texto} (${puesto}.º de ${de})`, bueno };
  }

  const puesto = 1 + Math.round(((100 - percentil) / 100) * (equipos - 1));
  const extremo = /^el (mejor|peor|que más|que menos) de los/.test(base.texto);

  return extremo ? base : { ...base, texto: `${base.texto} (${puesto}.º de ${equipos}${mejorAlto === null ? ", de más a menos" : ""})` };
}

/**
 * «Mejor/peor que X de cada 10» desde el puesto (1.º = el mejor o el que más).
 * X = suelo((de − puesto) / (de − 1) × 10) por arriba; por abajo, al revés.
 * En la mitad (X < 6 por los dos lados) no devuelve nada: «en la media de la liga».
 */
function deCadaDiezPorPuesto(puesto: number, de: number, mejorAlto?: boolean | null): string | null {
  if (!(de >= 2) || puesto < 1 || puesto > de) return null;

  const arriba = Math.floor(((de - puesto) / (de - 1)) * 10);
  const abajo = Math.floor(((puesto - 1) / (de - 1)) * 10);

  if (arriba >= 6) return mejorAlto === null ? `más que ${Math.min(9, arriba)} de cada 10` : `mejor que ${Math.min(9, arriba)} de cada 10`;
  if (abajo >= 6) return mejorAlto === null ? `menos que ${Math.min(9, abajo)} de cada 10` : `peor que ${Math.min(9, abajo)} de cada 10`;

  return "en la media de la liga";
}

function lecturaSinPuesto(percentil: number, equipos: number, mejorAlto?: boolean | null) {
  /* Métrica de estilo: se compara, no se juzga (que te centren más no es una virtud). */
  if (mejorAlto === null) {
    if (percentil >= 97) return { texto: `el que más de los ${equipos}`, bueno: null };
    if (percentil <= 3) return { texto: `el que menos de los ${equipos}`, bueno: null };
    if (percentil >= 60) return { texto: `más que ${Math.round(percentil / 10)} de cada 10`, bueno: null };
    if (percentil <= 40) return { texto: `menos que ${Math.max(1, Math.round((100 - percentil) / 10))} de cada 10`, bueno: null };

    return { texto: "en la media de la liga", bueno: null };
  }

  if (percentil >= 97) return { texto: `el mejor de los ${equipos} en esta cifra`, bueno: true };
  if (percentil <= 3) return { texto: `el peor de los ${equipos} en esta cifra`, bueno: false };
  /* Tope en 9 (29/10/2026): con P95 salía «mejor que 10 de cada 10». */
  if (percentil >= 60) return { texto: `mejor que ${Math.min(9, Math.round(percentil / 10))} de cada 10`, bueno: true };
  if (percentil <= 40) return { texto: `peor que ${Math.min(9, Math.max(1, Math.round((100 - percentil) / 10)))} de cada 10`, bueno: false };

  return { texto: "en la media de la liga", bueno: null };
}

/*
| LO QUE RECIBE SE LEE AL REVÉS (29/10/2026)
|
| «Centros que recibe» llega de Wyscout como métrica de estilo (sin «bueno»):
| con 18,2 frente a 13,6 de mediana decía «más que 9 de cada 10», como si
| fuera una virtud. Que te centren más es peor: se le pone «menos es mejor» y
| el percentil se gira para que diga «peor que 9 de cada 10».
*/
/* 20/11/2026 (jueces, ronda 5): y el acierto de los centros que le hacen, que también se lee al revés. */
const RECIBE_MENOS_ES_MEJOR = new Set(["Centros que recibe", "Acierto de los centros que recibe %", "Acierto de los centros que recibe"]);

function orientada(fila: Fila): Fila {
  if (!RECIBE_MENOS_ES_MEJOR.has(fila.nombre) || fila.mejorAlto != null) return fila;

  /* El puesto se cuenta al revés (de menos a más) y se vuelve a leer con la regla común. */
  const puesto = fila.puesto != null && fila.de != null ? fila.de + 1 - fila.puesto : null;

  return {
    ...fila,
    mejorAlto: false,
    percentil: 100 - fila.percentil,
    puesto,
    lectura: puesto != null && fila.de != null ? lecturaDePuesto(puesto, fila.de, false) : null,
  };
}

/* «Córners con remate %» → «Córners con remate»: la cifra ya lleva el «%» (29/10/2026). */
const rotuloDe = (fila: Fila) => (fila.unidad === "porcentaje" ? fila.nombre.replace(/\s*%\s*$/, "") : fila.nombre);

/*
| Si concede como los peores de la liga, eso también es nuestro balón parado
| (29/10/2026): la consigna ofensiva va debajo de «Balón parado en contra».
| Sólo en el peor tramo (peor que 8 de cada 10).
*/
/*
| 11/11/2026 (análisis): el dato y la decisión van separados. «Llegar a línea
| de fondo» o «preparar dos rutinas» no salen de la cifra: son criterio de
| juego a partir de ella, y se rotulan así.
*/
/*
| 11/11/2026 (análisis, segunda vuelta): la métrica y la decisión en la MISMA
| frase («como concede 7,1 córners…, llegar a línea de fondo») y, debajo, la
| tarea con un objetivo que sale de la cifra. Las filas en tendencia no entran.
*/
const NOSOTROS_WYSCOUT = "Real Madrid Castilla";

/* 20/11/2026 (jueces, ronda 5): dato y decisión en dos líneas («El dato» / «Qué hacemos»). */
function consignaOfensiva(aspecto: Aspecto | undefined, equipos: number, nuestro?: Aspecto | null): { dato: string; frase: string; tarea: string }[] {
  if (!aspecto || aspecto.clave !== "abpDef") return [];

  const peor = (fila: Fila | undefined) => (fila && fila.mejorAlto === false && fila.percentil <= 20 && !esTendencia(fila) ? fila : null);
  const corners = peor(aspecto.filas.find((f) => f.nombre === "Córners"));
  const conRemate = peor(aspecto.filas.find((f) => f.nombre === "Córners con remate %"));
  const partes: { dato: string; frase: string; tarea: string }[] = [];

  if (corners) {
    /*
    | 27/11/2026 (jueces, ronda 9): «objetivo: 8 córners a favor» no salía de
    | ningún dato nuestro. Ahora la meta es la mediana de la liga en córners a
    | favor por partido (la misma unidad), con nuestro dato al lado (Wyscout).
    */
    const nuestros = nuestro?.filas.find((f) => f.nombre === "Córners");
    const meta = nuestros
      ? nuestros.valor < nuestros.mediana
        ? `subir de nuestros ${cifra1(nuestros.valor, nuestros.unidad)} córners a favor por partido a la mediana de la liga, ${cifra1(nuestros.mediana, nuestros.unidad)}`
        : `sostener nuestros ${cifra1(nuestros.valor, nuestros.unidad)} córners a favor por partido, por encima de la mediana de la liga (${cifra1(nuestros.mediana, nuestros.unidad)})`
      : `llegar a la mediana de la liga en córners a favor por partido`;
    partes.push({
      dato: `concede ${cifra1(corners.valor, corners.unidad)} córners por partido (mediana ${cifra1(corners.mediana, corners.unidad)}; ${lectura(corners.percentil, equipos, false, corners).texto})`,
      frase: "llegar a línea de fondo y forzar córner",
      tarea: `dos rutinas de córner ofensivo; objetivo: ${meta} (córners por partido, Wyscout)`,
    });
  }

  if (conRemate) {
    const nuestra = nuestro?.filas.find((f) => f.nombre === "Córners con remate %");
    /*
    | UN OBJETIVO ALCANZABLE (16/11/2026, tercera vuelta, análisis y fútbol):
    | «pasar de nuestro 23,6 % al 44,6 %» tomaba como meta su peor cifra, que
    | además es otra población (lo que concede él). La meta es la mediana de la
    | liga en córners a favor (la misma población que la nuestra) y el 44,6 %
    | queda como techo de referencia.
    */
    const nuestroTxt = nuestra
      ? `nuestro ${cifra1(nuestra.valor, nuestra.unidad)}${nuestra.base ? ` (${Math.round(nuestra.base.arriba)} de ${Math.round(nuestra.base.abajo)})` : ""}`
      : "";
    const techo = `techo de referencia, el ${cifra1(conRemate.valor, conRemate.unidad)} que le rematan sus rivales`;
    const desde = !nuestra
      ? ""
      : nuestra.valor < nuestra.mediana
        ? `subir de ${nuestroTxt} a la mediana de la liga, ${cifra1(nuestra.mediana, nuestra.unidad)}; ${techo}`
        : `sostener ${nuestroTxt}, ya por encima de la mediana de la liga (${cifra1(nuestra.mediana, nuestra.unidad)}); ${techo}`;

    partes.push({
      dato: `le rematan el ${cifra1(conRemate.valor, conRemate.unidad)} de los córners${conRemate.base ? ` (${Math.round(conRemate.base.arriba)} de ${Math.round(conRemate.base.abajo)})` : ""}, con la mediana de la liga en ${cifra1(conRemate.mediana, conRemate.unidad)} (${QUE_ES_CORNER_CON_REMATE})`,
      frase: "cargar el área con nuestros mejores rematadores en cada córner",
      /*
      | El objetivo sale del dato (16/11/2026, fútbol y marketing): «rematar 5
      | de cada 10» era una cifra redonda inventada. Ahora es lo que le rematan
      | sus rivales, con su fuente y su unidad, y la mediana como referencia.
      */
      tarea: desde
        ? `córner con cinco en el área y bloqueo al que defiende el primer palo; objetivo: ${desde} (córners con remate, Wyscout)`
        : `córner con cinco en el área y bloqueo al que defiende el primer palo; objetivo: que acabe en remate al menos la mediana de la liga, ${cifra1(conRemate.mediana, conRemate.unidad)}, de nuestros córners; ${techo} (córners con remate, Wyscout)`,
    });
  }

  return partes;
}

/** La lectura de los centros: qué hacemos según cuánto centra y con qué acierto. */
/*
| 30/10/2026: «Qué hacemos» con los centros va en dos frases, cada una con su
| sentido y su cifra: cuando nos centran (sus centros) y cuando les centramos
| (los que recibe). Antes era una sola frase que juntaba defensa y ataque.
*/
/*
| 30/10/2026: primero el dato y luego la acción, con el sujeto concordado
| («Cuando nos centran: centran 17,8 por partido (mediana 14,4) con un
| acierto como el de la liga (33,8 % frente a 33,9 %) → cerrar el carril y
| ganar el área»), y un titular con verbo y cifra para la cabecera.
*/
/*
| 11/11/2026 (análisis): cada frase en dos trozos, el dato y la decisión. La
| decisión («tres hombres en el área», «extremo y lateral doblando») no sale de
| la cifra: es criterio de juego y se pinta rotulada aparte.
*/
/*
| 11/11/2026 (segunda vuelta de los expertos): la cifra iba tres veces
| («centra 12,1 por partido (mediana 14,6)» en el titular, en el bloque y en la
| tarjeta). Ahora el titular es la lectura sin números, el bloque lleva la
| cifra UNA vez en la misma frase que la decisión («como centra poco…,
| cerrar el pase interior») y la tarjeta, la barra contra la liga. Cada bloque
| acaba en «Qué entrenamos», con un objetivo medible.
*/
/* `detalle` (27/12/2026): la cifra larga, que va al ⓘ de la orden; a la vista, la orden con su base corta. */
type BloqueCentros = { rotulo: string; frase: string; tarea: string; detalle?: string };

function queHacemosConCentros(
  aspectos: Aspecto[],
  equipo: string,
  equipos: number,
  /** Lo del Castilla en las mismas columnas (de la nube de la liga): ningún objetivo por debajo de lo que ya hacemos. */
  nuestros: { centros: number | null; precisos: number | null } = { centros: null, precisos: null },
): { titular: string; bloques: BloqueCentros[]; poco: boolean | null } {
  const filas = aspectos.flatMap((a) => a.filas);
  const volumen = filas.find((f) => f.nombre === "Centros laterales");
  const acierto = filas.find((f) => f.nombre === "Centros precisos %");
  const recibeCruda = filas.find((f) => f.nombre === "Centros que recibe");
  const recibe = recibeCruda ? orientada(recibeCruda) : undefined;

  /*
  | Lo que recibe (menos es mejor): si es más que la mediana, se le ataca por
  | fuera. 09/11/2026 (jueces): con un valor cerca de la mediana (menos de un
  | 15 % de diferencia) no es un rasgo del equipo sino una tendencia.
  */
  const cercaDeLaMediana = !!recibe && Math.abs(recibe.valor - recibe.mediana) <= recibe.mediana * 0.15;
  const muchoRecibe = !!recibe && recibe.valor > recibe.mediana && !cercaDeLaMediana;
  const cuantoRecibe = recibe ? `${cifra1(recibe.valor, recibe.unidad)} centros por partido (mediana ${cifra1(recibe.mediana, recibe.unidad)})` : "";

  /*
  | 16/11/2026 (jueces, fútbol): la regla mira también el ACIERTO de los
  | centros que recibe. Con el 36,5 % (15.º de 20) decía «probar primero por
  | dentro» aunque defiende mal el centro. Ahora, si ese acierto está entre los
  | 6 peores de la liga (y no es tendencia), manda: atacar el área con centro.
  | Si está entre los 6 mejores, el «por dentro» lleva su porqué.
  */
  const aciertoRecibe = filas.find((f) => f.nombre === "Acierto de los centros que recibe %");
  const lecturaAcierto = aciertoRecibe && !esTendencia(aciertoRecibe) ? aciertoRecibe.lectura ?? null : null;
  const defiendeMal = lecturaAcierto === "flojo";
  const defiendeBien = lecturaAcierto === "fuerte";
  const cuantoAcierta = aciertoRecibe
    ? /* 16/11/2026 (jueces de fútbol): «encuentra a un rival» se leía al revés; es el rematador CONTRARIO a él. */
      `el ${cifra1(aciertoRecibe.valor, aciertoRecibe.unidad)} de los centros que le hacen llega a un rematador contrario${
        aciertoRecibe.base ? ` (${Math.round(aciertoRecibe.base.arriba)} de ${Math.round(aciertoRecibe.base.abajo)})` : ""
      }, con la mediana de la liga en ${cifra1(aciertoRecibe.mediana, aciertoRecibe.unidad)}${
        aciertoRecibe.puesto != null ? ` (${aciertoRecibe.puesto}.º de ${aciertoRecibe.de ?? equipos})` : ""
      }`
    : "";
  /*
  | 27/12/2026 (los tres jueces): la orden de «Nuestro ataque» era una frase de
  | seis líneas. A la vista, la orden con su base corta («26,0 % rematados, 71
  | de 273, 2.º de 20»); la frase entera, al ⓘ.
  */
  /*
  | 28/12/2026 (fútbol): «26,0 % de los centros que le hacen, rematados» estaba
  | mal dicho: la cifra es de centros precisos (los que llegan a un compañero
  | del que centra), no de remates.
  */
  const cortoAcierta = aciertoRecibe
    ? `${aciertoRecibe.valor < aciertoRecibe.mediana ? "sólo " : ""}el ${cifra1(aciertoRecibe.valor, aciertoRecibe.unidad)} de los centros que le hacen llega a un compañero del que centra${aciertoRecibe.base || aciertoRecibe.puesto != null ? ` (${[aciertoRecibe.base ? `${Math.round(aciertoRecibe.base.arriba)} de ${Math.round(aciertoRecibe.base.abajo)}` : "", aciertoRecibe.puesto != null ? `${aciertoRecibe.puesto}.º de ${aciertoRecibe.de ?? equipos}` : ""].filter(Boolean).join("; ")})` : ""}`
    : "";
  /* El objetivo con su decimal y su unidad: «14,5 centros por partido» (16/11/2026). */
  const objetivoCentros = (n: number, unidad: Unidad) => `${cifra1(n, unidad)} centros por partido`;
  /*
  | Y de calidad, no sólo de cantidad (16/11/2026, jueces de análisis): que
  | lleguen a un rematador como en la mediana de la liga (Centros precisos %).
  */
  /*
  | 16/11/2026 (jueces de fútbol, 3.ª vuelta): la misma métrica que el dato
  | —el acierto de los centros que le hacen, con la mediana de esa columna— y
  | nunca por debajo de lo que ya hacemos.
  */
  /*
  | 16/11/2026 (ronda 18, fútbol): el objetivo era «lo que ya hacemos» sin
  | más. Ahora es mantener o subir frente a lo que le hacen SUS rivales, en la
  | misma unidad: «que llegue a un rematador al menos el 37,3 % (contra él, sus
  | rivales lo consiguen en el 36,5 %; nosotros, en el 37,3 %: mantenerlo)».
  */
  const metaCalidad = aciertoRecibe ? Math.max(aciertoRecibe.valor, nuestros.precisos ?? 0) : null;
  const deCalidad =
    aciertoRecibe && metaCalidad != null
      ? /* 17/11/2026 (ronda 19, jueces de análisis): «mantener o subir» frente a lo que le hacen sus rivales, en la misma unidad, sin repetir la cifra. */
        /* 19/11/2026 (fútbol): con la misma cifra (36,5 % y 36,5 %) no se dice «por encima de»; se dice que coincide. */
        nuestros.precisos != null && Math.abs(nuestros.precisos - aciertoRecibe.valor) < 0.5
        ? ` y, en acierto, mantener nuestro ${cifra1(nuestros.precisos, aciertoRecibe.unidad)} de centros que llegan a un rematador (el mismo acierto que tienen contra él sus rivales)`
        : nuestros.precisos != null && nuestros.precisos >= aciertoRecibe.valor
        ? ` y, en acierto, mantener o subir nuestro ${cifra1(nuestros.precisos, aciertoRecibe.unidad)} de centros que llegan a un rematador, por encima del ${cifra1(aciertoRecibe.valor, aciertoRecibe.unidad)} que le hacen sus rivales`
        : ` y, en acierto, subir${nuestros.precisos != null ? ` de nuestro ${cifra1(nuestros.precisos, aciertoRecibe.unidad)}` : ""} al ${cifra1(metaCalidad, aciertoRecibe.unidad)} de centros que llegan a un rematador, lo que le hacen sus rivales`
      : "";
  /* La cantidad, tampoco por debajo de la nuestra. */
  const metaCentros = (n: number) => Math.max(n, nuestros.centros ?? 0);
  /*
  | 19/11/2026 (fútbol): «subir de 14,2 a 14,3 centros» no es un objetivo.
  | Si la meta queda a menos de un centro por partido de lo que ya hacemos,
  | el objetivo de volumen se quita y manda el de acierto.
  */
  const volumenObjetivo = (n: number, porDefecto: string) =>
    nuestros.centros != null && recibe && metaCentros(n) - nuestros.centros < 1
      ? `mantener nuestros ${cifra1(nuestros.centros, recibe.unidad)} centros por partido`
      : `${objetivoCentros(metaCentros(n), recibe?.unidad ?? "decimal")}, ${porQueMeta(n, porDefecto)}`;
  const porQueMeta = (n: number, porDefecto: string) =>
    nuestros.centros != null && nuestros.centros > n
      ? `mantener los que ya hacemos nosotros${recibe ? ` (a él le hacen ${cifra1(recibe.valor, recibe.unidad)} por partido sus rivales)` : ""}`
      : nuestros.centros != null && recibe
        ? `subir de los ${cifra1(nuestros.centros, recibe.unidad)} que hacemos nosotros a ${porDefecto}`
        : porDefecto;

  const lesCentramos: BloqueCentros | null = !recibe
    ? null
    : defiendeMal
      ? {
          rotulo: "Nuestro ataque · cuando les centramos",
          frase: `defiende mal el centro, ${cortoAcierta}: atacar el área con centro y tres rematadores`,
          detalle: `Como ${cuantoAcierta}, defiende mal el centro.`,
          tarea: `centro lateral con tres rematadores atacando primer palo, punto de penalti y segundo palo; objetivo en el partido: ${volumenObjetivo(
            Math.max(recibe.valor, recibe.mediana),
            recibe.valor >= recibe.mediana ? "los que le hacen de media" : "la mediana de la liga",
          )}${deCalidad}`,
        }
      : muchoRecibe
        ? {
            rotulo: "Nuestro ataque · cuando les centramos",
            frase: `como le hacen ${cuantoRecibe}, ${lectura(recibe.percentil, equipos, false, recibe).texto}, atacarle por fuera, con extremo y lateral doblando y tres hombres en el área`,
            tarea: `centro lateral tras el doblaje del lateral, con tres en el área; objetivo en el partido: ${volumenObjetivo(recibe.valor, "los que le hacen de media")}${deCalidad}`,
          }
        : cercaDeLaMediana
          ? {
              rotulo: "Nuestro ataque · cuando les centramos",
              frase: defiendeBien
                ? `defiende bien el centro, ${cortoAcierta}: probar primero por dentro y centrar sólo con el área cargada`
                : `alternar el centro con el juego por dentro y centrar con el área cargada (tendencia, no rasgo)`,
              detalle: defiendeBien
                ? `Le hacen ${cuantoRecibe}, cerca de lo normal en la liga, y ${cuantoAcierta}.`
                : `Le hacen ${cuantoRecibe}, cerca de lo normal en la liga.`,
              tarea: `finalización tras centro con tres en el área; objetivo: ${volumenObjetivo(recibe.mediana, "la mediana de la liga")}${deCalidad}`,
            }
          : {
              rotulo: "Nuestro ataque · cuando les centramos",
              frase: `como sólo le hacen ${cuantoRecibe}, el centro no es la primera vía: llegar por dentro y centrar sólo con el área cargada`,
              tarea: `juego interior hasta el área, con pase entre líneas y apoyo-desmarque; objetivo: más llegadas por dentro que centros, que le hacen ${cifra1(recibe.valor, recibe.unidad)} por partido de media`,
            };

  if (!volumen || !acierto) {
    return { titular: "", bloques: lesCentramos ? [lesCentramos] : [], poco: null };
  }

  const muchos = volumen.valor > volumen.mediana;
  /* 10/12/2026 (fútbol): la palabra, de tres franjas (lib/rivals/veredicto-centros.ts); la orden, por encima o por debajo de la mediana. */
  const verbo = verboCentra(cuantoCentra(volumen.valor, volumen.mediana, volumen.puesto ?? null, volumen.de ?? null));
  /* 29/10/2026: «bien» o «mal» sólo si el acierto se separa de la mediana más de
     2 puntos; con 33,8 % frente a 33,9 % no es poco, es lo de la liga. */
  const dif = acierto.valor - acierto.mediana;
  const bien = dif > 2 && !esTendencia(acierto);
  const mal = dif < -2 && !esTendencia(acierto);

  /* Atada al dato (11/11/2026, fútbol): el porqué va en la frase, no se da la orden suelta. */
  const [porque, accion, tarea] =
    muchos && bien
      ? /* 27/12/2026 (fútbol): «El centro es su vía de gol» no enseñaba ningún gol de centro; se dice lo que mide, con sus puestos. */
        [`centra mucho y bien${volumen.puesto != null && acierto.puesto != null ? ` (${volumen.puesto}.º en volumen y ${acierto.puesto}.º en acierto)` : ""}`, "cerrar el carril exterior y proteger el segundo palo", `defensa del centro lateral con el segundo palo ocupado; objetivo: que acierte por debajo de la mediana de la liga (${cifra1(acierto.mediana, acierto.unidad)})`]
      : muchos && mal
        ? /*
            | UNA SOLA ORDEN CON LAS DEMÁS PANTALLAS (10/12/2026, fútbol): aquí decía
            | «dejarle centrar desde fuera del área» y Ficha del rival, Cómo juega y el
            | Plan, «cerrar su carril antes del centro». Ahora la misma.
            */
          [`${verbo} pero encuentra poco`, "cerrar su carril antes del centro, presión al que centra y defender el área con la línea ya hecha", `defensa del área ante centro desde tres cuartos, con presión al que centra; objetivo: ${
            /* La misma columna que su dato, «centros precisos %» (16/11/2026, 3.ª vuelta). */
            `que siga por debajo de la mediana de la liga en centros precisos (${cifra1(acierto.mediana, acierto.unidad)}; el equipo que mejor centra de la liga acierta el ${cifra1(acierto.maximo ?? acierto.mediana, acierto.unidad)})`
          }`]
        : muchos
          ? ["el centro es una de sus vías", "cerrar el carril exterior y ganar el área", `basculación al carril exterior y defensa del área; objetivo: dejarle en la mediana de la liga (${cifra1(volumen.mediana, volumen.unidad)} centros) o menos`]
          : bien
            ? ["centra poco pero bien", "cuando centre, tapar al rematador del segundo palo", "defensa del centro con marca al rematador del segundo palo; objetivo: ningún remate suyo en el segundo palo"]
            : ["su peligro no llega por fuera", "cerrar el pase interior antes que el centro", /* 27/11/2026 (ronda 9): el objetivo era su propia media; ahora, la referencia de la liga. */
              /* 05/12/2026 (fútbol): «que no llegue a la mediana» ya estaba cumplido; el objetivo es sostenerlo con lo de dentro cerrado. */
              `bloque medio con los pasillos interiores cerrados; objetivo: que siga por debajo de la mediana de la liga (${cifra1(volumen.mediana, volumen.unidad)} centros por partido; hoy hace ${cifra1(volumen.valor, volumen.unidad)}) sin que el balón le llegue por dentro`];

  const nosCentran: BloqueCentros = {
    rotulo: "Su ataque · cuando nos centran",
    /* Una frase de decisión; las cifras, en la tarjeta (16/11/2026, análisis). */
    frase: `${porque}: ${accion}`,
    tarea,
  };

  /* El titular, la lectura sin cifras: las cifras van una vez, abajo. */
  const deAcierto = bien ? " y con acierto" : mal ? " y con poco acierto" : "";
  return {
    /* Con su base al lado (16/11/2026, jueces de análisis). */
    /* Una idea con su dato (16/11/2026, marketing): lo que reciben va en su bloque. */
    titular: `${equipo} ${verbo}${deAcierto}${
      acierto.base && acierto.partidos ? `: ${Math.round(acierto.base.arriba)} precisos de ${Math.round(acierto.base.abajo)} en ${acierto.partidos} partidos` : ""
    }`,
    bloques: [nosCentran, ...(lesCentramos ? [lesCentramos] : [])],
    poco: !muchos,
  };
}

/*
| QUIÉN CENTRA Y POR DÓNDE (14/12/2026, jueces de fútbol): «Su ataque · cuando
| nos centran» se quedaba en una consigna genérica («cerrar el carril exterior»).
| Ahora nombra la banda y a quien pone los centros, con su base, desde el mismo
| punto de «Cómo nos hacen daño» que leen el Plan y Cómo juega
| (`useAmenazaDelRival`). Si la banda no concentra la mitad de sus centros, no sale.
*/
/*
| 17/12/2026 (2.ª vuelta del estilo común, análisis y marketing): «Quién y por
| dónde» era un recuadro de 5 líneas. Ahora la orden con su base en una línea, y
| el dato entero, la consigna general y la fuente, al ⓘ.
*/
/*
| DE QUIÉN ES LA BANDA (28/12/2026, los tres jueces): «Cerrar la derecha antes
| del centro» parecía contradecir el «por fuera, la izquierda» de «Por dónde
| ataca». Son dos cuentas: allí, todas sus acciones por carril; aquí, sólo los
| centros y desde qué lado sale cada uno. La orden dice de quién es la banda
| («su derecha, nuestra izquierda»), y debajo, los centros de cada banda con la
| otra cuenta al lado. La base («281 centros · 17 partidos…»), al ⓘ.
*/
const NUESTRA: Record<string, string> = { derecha: "izquierda", izquierda: "derecha" };
const conDueno = (texto: string) => texto.replace(/\bla (derecha|izquierda)\b/g, (_, b: string) => `su ${b} (nuestra ${NUESTRA[b]})`);

function useBandas(equipo: string, activo: boolean) {
  const [estado, setEstado] = useState<{ equipo: string; datos: DatosBandas | null }>({ equipo: "", datos: null });

  useEffect(() => {
    if (!equipo || !activo) return;
    let vivo = true;
    /* La misma petición (y la misma caché) que «Por dónde ataca» y «Cómo nos hacen daño». */
    traeJson<{ ok?: boolean } & Partial<DatosBandas>>(`/api/data-analisis?bandas=${encodeURIComponent(equipo)}`)
      .then((r) => {
        if (vivo) setEstado({ equipo, datos: r?.ok && Array.isArray(r.bandas) && r.total ? (r as DatosBandas) : null });
      })
      .catch(() => {
        if (vivo) setEstado({ equipo, datos: null });
      });
    return () => {
      vivo = false;
    };
  }, [equipo, activo]);

  return estado.equipo === equipo ? estado.datos : null;
}

function OrdenConQuien({ equipo, general, extra }: { equipo: string; general: string; extra?: ReactNode }) {
  const punto = useAmenazaDelRival(equipo).find((p) => p.clave === "centros");
  const orden = conDueno(punto?.orden || general);
  const bandas = useBandas(equipo, true);

  /* Sus centros por banda (desde dónde sale cada uno) y su reparto de todas las acciones por carril, el de «Por dónde ataca». */
  const reparto = (() => {
    if (!bandas || !(bandas.total.centros > 0)) return null;
    const de = (b: "izquierda" | "derecha" | "centro") => bandas.bandas.find((x) => x.banda === b);
    const centros = (b: "izquierda" | "derecha") => de(b)?.acciones.centros ?? 0;
    const acciones = (b: "izquierda" | "derecha" | "centro") => {
      const p = de(b);
      return p ? p.acciones.centros + p.acciones.regates + p.acciones.pasesArea + p.acciones.progresivas : 0;
    };
    const totalAcc = acciones("izquierda") + acciones("centro") + acciones("derecha");
    const pctAcc = (b: "izquierda" | "derecha") => (totalAcc > 0 ? Math.round((acciones(b) / totalAcc) * 100) : 0);
    const izq = centros("izquierda");
    const der = centros("derecha");
    if (izq + der === 0) return null;
    const masCentros = der >= izq ? "derecha" : "izquierda";
    const masAcciones = pctAcc("izquierda") >= pctAcc("derecha") ? "izquierda" : "derecha";
    return { total: bandas.total.centros, izq, der, masCentros, masAcciones, pctIzq: pctAcc("izquierda"), pctDer: pctAcc("derecha") } as const;
  })();

  return (
    <>
      <p className="flex min-w-0 flex-wrap items-center gap-x-1.5">
        <b className="text-white">Qué hacemos:</b>
        <span className="min-w-0">{orden.charAt(0).toUpperCase() + orden.slice(1)}.</span>
        <InfoTip etiqueta="De dónde sale la orden">
          {punto && <span className="block">Quién y por dónde: {punto.dato}.</span>}
          {punto?.base && <span className="mt-1 block">Base: {punto.base}.</span>}
          {punto && general && <span className="mt-1 block">Consigna general: {general}.</span>}
          <span className="mt-1 block">
            Izquierda y derecha son siempre las suyas: su derecha es nuestra izquierda. «Por dónde ataca» reparte todas sus acciones (centros, regates, pases al área y progresivas) por el carril del puesto de quien las hace; esta orden cuenta sólo los centros y el lado desde el que sale cada uno, así que pueden señalar bandas distintas.
          </span>
          <span className="mt-1 block">La cifra es de Wyscout; la decisión y la tarea son criterio de juego a partir de ella.</span>
          {extra}
        </InfoTip>
      </p>
      {reparto && (
        <p className="min-w-0 text-[13px] leading-snug text-white/75">
          {reparto.masAcciones !== reparto.masCentros ? (
            <>
              Llegan más por su {reparto.masAcciones} (<span className="font-mono tabular-nums">{reparto.masAcciones === "izquierda" ? reparto.pctIzq : reparto.pctDer} %</span> de sus acciones), pero centran más por su {reparto.masCentros}:{" "}
            </>
          ) : (
            <>Centran más por su {reparto.masCentros}: </>
          )}
          <span className="font-mono tabular-nums text-white">{reparto.masCentros === "derecha" ? reparto.der : reparto.izq}</span> de sus{" "}
          <span className="font-mono tabular-nums">{reparto.total}</span> centros (su {reparto.masCentros} = nuestra {NUESTRA[reparto.masCentros]}).{" "}
          <span className="font-mono text-[12px] tabular-nums text-white/55">
            Su izquierda {reparto.izq} · su derecha {reparto.der}
          </span>
        </p>
      )}
    </>
  );
}

export function AbpWyscoutRival({
  equipo,
  plantilla,
  ambito = "abp",
  acciones = [],
  lado,
  onCambiaLado,
}: {
  equipo: string;
  plantilla: RivalPlayerAerial[];
  /** "area": sus centros laterales en vez de su balón parado (Área del rival). */
  ambito?: "abp" | "area";
  /** Sus acciones de las hojas de ABP: de ahí sale cómo defiende el córner, si está escrito. */
  acciones?: RivalScoutAction[];
  /**
   * 27/11/2026 (jueces, ronda 9): el conmutador «Su ataque / Su defensa» de la
   * página. Con «Su ataque», su balón parado a favor y quién remata; con «Su
   * defensa», lo que concede y nuestro córner. Sin él, todo junto (como antes).
   */
  lado?: "ofensivo" | "defensivo";
  onCambiaLado?: (lado: "ofensivo" | "defensivo") => void;
}) {
  const [estado, setEstado] = useState<{ equipo: string; datos: Datos | null; fallo?: boolean }>({
    equipo: "",
    datos: null,
  });
  /* 27/11/2026 (jueces, ronda 9): un hueco mudo tras la carga contaba como fallo; ahora hay «Reintentar». */
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!equipo) return;

    let cancelado = false;

    /* v=5 (11/11/2026): la respuesta trae el mínimo y el máximo de la liga para la barra. */
    traeJson<{ ok?: boolean } & Partial<Datos>>(
      `/api/data-analisis?abpRival=${encodeURIComponent(equipo)}${ambito === "area" ? "&ambito=area" : ""}&v=7`,
    )
      .then((r) => {
        if (cancelado) return;

        setEstado({
          equipo,
          datos: r?.ok && Array.isArray(r.aspectos) ? (r as Datos) : null,
        });
      })
      .catch((error) => {
        console.error("[abp-rival] Wyscout", error);

        if (!cancelado) setEstado({ equipo, datos: null, fallo: true });
      });

    return () => {
      cancelado = true;
    };
  }, [equipo, ambito, intento]);

  /*
  | NUESTRO DATO AL LADO DEL SUYO (16/11/2026, segunda vuelta, fútbol y
  | análisis): el objetivo «44,6 % de nuestros córners» copiaba su cifra sin
  | enseñar la nuestra. Se pide nuestro balón parado a la misma API (Wyscout,
  | misma liga) para poner el hueco.
  */
  const [nuestroAbp, setNuestroAbp] = useState<Aspecto | null>(null);

  /*
  | GOLES A BALÓN PARADO DE OPTA (24/11/2026, petición del analista: «que salga
  | de Opta, que sí es fiable»). Opta clasifica cada gol por su jugada: córner,
  | falta, banda y penalti son dato. Wyscout queda de respaldo si el equipo no
  | está en Opta.
  */
  const { docs: docsOpta } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const [equiposOptaT, partidosOptaT] = docsOpta;
  const golesOpta = useMemo(() => {
    if (!equipo || !equiposOptaT) return null;
    const filas = aObjetos(equiposOptaT);
    const id = casaEquipo(equipo, filas.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    const fila = id ? filas.find((f) => String(f.teamId) === id) : null;
    if (!fila) return null;
    const filasPartidos = aObjetos(partidosOptaT);
    const jugadosDe = (t: string) => filasPartidos.filter((f) => String(f.teamId) === t).length;
    const partidos = jugadosDe(id!);
    if (partidos <= 0) return null;
    const propio = golesAbpOpta(fila, partidos);
    /* Su grupo: puesto y media del grupo, para que el número diga algo. */
    const grupos = gruposDePartidos(partidosOptaT);
    const g = grupos.get(id!);
    const delGrupo = filas
      .filter((f) => g != null && grupos.get(String(f.teamId)) === g)
      .map((f) => golesAbpOpta(f, jugadosDe(String(f.teamId))))
      .filter((x) => x.partidos > 0);
    const lado = (de: "aFavor" | "enContra") => {
      const suma = delGrupo.reduce((s, x) => ({ abp: s.abp + x[de].abp, goles: s.goles + x[de].goles, partidos: s.partidos + x.partidos }), { abp: 0, goles: 0, partidos: 0 });
      const mas = delGrupo.filter((x) => x[de].abp / x.partidos > propio[de].abp / propio.partidos).length;
      return {
        puesto: mas + 1,
        equipos: delGrupo.length,
        cuotaGrupo: suma.goles ? suma.abp / suma.goles : null,
        porPartidoGrupo: suma.partidos ? suma.abp / suma.partidos : null,
      };
    };
    return { ...propio, corners: Math.max(0, Math.round(num(fila.Corners) ?? 0)), grupo: { aFavor: lado("aFavor"), enContra: lado("enContra") } };
  }, [equipo, equiposOptaT, partidosOptaT]);

  /*
  | QUIÉN SACA SI NO JUEGA EL DE SIEMPRE Y QUIÉN REMATA SUS CÓRNERS, DE OPTA
  | (28/12/2026, los tres jueces). Gori Gracia (CE Europa) salía con sus ≈44
  | córners sin decir que no había jugado sus tres últimas jornadas; y la tabla
  | «Rematan» salía de etiquetas a mano cuando Opta, en «Cómo marca de córner»,
  | daba a Cano 6 remates de córner, a Campeny 4 y a Noureddine 3. Los mismos
  | documentos (y la misma caché) que «Cómo marca de córner», más los minutos
  | de cada partido.
  */
  const { docs: docsAbpOpta } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    ...(ambito === "abp" ? [DOCS_OPTA.abpEventos, DOCS_OPTA.remates, DOCS_OPTA.jugadores, DOCS_OPTA.castilla, DOCS_OPTA.jugadoresPartidos] : []),
  );
  const [abpOptaT, rematesOptaT, jugadoresOptaT, castillaOptaT, jugPartidosOptaT] = docsAbpOpta;
  const optaCorner = useMemo(() => {
    if (ambito !== "abp" || !equipo || !equiposOptaT || !jugadoresOptaT) return null;
    const id = casaEquipo(equipo, aObjetos(equiposOptaT).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    if (!id) return null;
    const jugadores = aObjetos(jugadoresOptaT);
    const suyos = jugadores.filter((f) => String(f.teamId ?? "") === id).map((f) => String(f.jugador ?? "")).filter(Boolean);
    /* Remates de córner por tirador: la cuenta de «Cómo marca de córner» (misma jugada o rechace). */
    let remates: Map<string, number> | null = null;
    if (abpOptaT && rematesOptaT) {
      const pista = pistaDe(jugadores, aObjetos(castillaOptaT));
      const corners = saquesDe(abpOptaT, rematesDe(rematesOptaT, pista), pista).filter((s) => s.abp === "corner" && s.teamId === id);
      remates = new Map();
      for (const r of comoMarca(corners).remates) if (r.tirador) remates.set(r.tirador, (remates.get(r.tirador) ?? 0) + 1);
    }
    const ausente =
      partidosOptaT && jugPartidosOptaT
        ? lanzadorAusente({ teamId: id, partidos: aObjetos(partidosOptaT), jugadores, jugPartidos: aObjetos(jugPartidosOptaT), abp: abpOptaT })
        : null;
    return { remates, ausente, suyos };
  }, [ambito, equipo, equiposOptaT, jugadoresOptaT, abpOptaT, rematesOptaT, castillaOptaT, partidosOptaT, jugPartidosOptaT]);

  /*
  | EL DATO AÉREO QUE FALTABA (28/12/2026, fútbol): K. Noureddine salía sin %
  | de duelos aéreos ganados, que sí estaba en Vídeos y en Sus centros: Wyscout
  | lo escribe «Khalid» y el cruce por apellido no llegaba. Se busca su fila de
  | Wyscout como allí (`asignaPerfiles`, con su nombre de Opta como alias).
  */
  const [wyDe, setWyDe] = useState<{ equipo: string; filas: FilaJugador[] }>({ equipo: "", filas: [] });

  useEffect(() => {
    if (ambito !== "abp" || !equipo) return;
    let vivo = true;
    traeJson<{ jugadores?: FilaJugador[] }>("/api/data-analisis")
      .then((r) => {
        if (vivo) setWyDe({ equipo, filas: (r.jugadores ?? []).filter((j) => j.temporada === "actual" && mismoClub(j.equipo, equipo)) });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [ambito, equipo]);

  useEffect(() => {
    if (ambito !== "abp") return;

    let vivo = true;

    traeJson<{ ok?: boolean } & Partial<Datos>>(`/api/data-analisis?abpRival=${encodeURIComponent(NOSOTROS_WYSCOUT)}&v=7`)
      .then((r) => {
        if (vivo && r?.ok && Array.isArray(r.aspectos)) setNuestroAbp(r.aspectos.find((a) => a.clave === "abpOf") ?? null);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, [ambito]);

  /*
  | Su once probable (29/10/2026), el mismo documento que /rivals y /duelos:
  | «Rematan» y la consigna se cruzan con los titulares. Si el único
  | rematador etiquetado no es titular, la consigna no puede emparejar a
  | nuestro central con alguien que empieza en el banquillo.
  */
  const [titularesDe, setTitularesDe] = useState<{ equipo: string; claves: Set<string> | null }>({ equipo: "", claves: null });

  useEffect(() => {
    if (!equipo || ambito !== "abp") return;

    let vivo = true;

    fetch(`/api/docs?key=${encodeURIComponent(rivalOnceKey(equipo))}`, { cache: "no-store" })
      .then((r) => r.json() as Promise<{ data?: unknown }>)
      .then((j) => {
        const titulares = normalizarOnce(j?.data ?? null).titulares;

        if (vivo) setTitularesDe({ equipo, claves: titulares.length >= 7 ? new Set(titulares) : null });
      })
      .catch(() => {
        if (vivo) setTitularesDe({ equipo, claves: null });
      });

    return () => {
      vivo = false;
    };
  }, [equipo, ambito]);

  const titulares = titularesDe.equipo === equipo ? titularesDe.claves : null;

  /*
  | Quién marca a quién, con nombre (11/11/2026, fútbol y marketing): la
  | misma propuesta que /abp-pizarra («Quién marca a quién»): su once por
  | remates, altura y aéreos contra nuestro once de la pizarra táctica por su
  | valor por arriba. Sólo cuenta; no escribe nada en la pizarra.
  */
  const { players } = usePlayers();
  const [marcasDe, setMarcasDe] = useState<{ equipo: string; filas: { nuestro: Marcador; suyo: Atacante }[]; atacantes: Atacante[]; fuente: string } | null>(null);

  useEffect(() => {
    if (ambito !== "abp" || !equipo || players.length === 0) return;

    let vivo = true;

    cargaDatosMarcas(equipo, players)
      .then((d) => {
        if (!vivo) return;

        if (!d) {
          setMarcasDe({ equipo, filas: [], atacantes: [], fuente: "" });
          return;
        }

        const nuestros = ordenaMarcadores(d.plantel.filter((m) => m.titular));
        const suyos = ordenaAtacantes(d.atacantes).filter((a) => a.remates > 0 || a.remataAbp || (a.altura ?? 0) >= 183);
        const filas = suyos.slice(0, 3).flatMap((suyo, i) => (nuestros[i] ? [{ nuestro: nuestros[i], suyo }] : []));

        setMarcasDe({ equipo, filas, atacantes: d.atacantes, fuente: d.fuente });
      })
      .catch((error) => {
        console.error("[abp-rival] marcas", error);

        if (vivo) setMarcasDe({ equipo, filas: [], atacantes: [], fuente: "" });
      });

    return () => {
      vivo = false;
    };
  }, [equipo, ambito, players]);

  const marcasListas = marcasDe?.equipo === equipo;
  const marcas = marcasDe && marcasDe.equipo === equipo && marcasDe.filas.length > 0 ? marcasDe : null;

  /*
  | EL PLAZO (11/11/2026, fútbol): en el móvil «Quién lo lanza y quién remata»
  | no llegaba a salir porque esperaba al once probable, a la plantilla y a las
  | marcas sin tope. Mientras esperan se pinta un esqueleto; pasados 8 s sale
  | con lo que haya y se completa cuando llegue el resto.
  */
  const [plazoDe, setPlazoDe] = useState("");

  useEffect(() => {
    if (!equipo || ambito !== "abp") return;

    const t = setTimeout(() => setPlazoDe(equipo), 8000);

    return () => clearTimeout(t);
  }, [equipo, ambito]);

  const plazoCumplido = plazoDe === equipo;

  /*
  | LA BASE DE BESOCCER (11/11/2026, fútbol): «15 goles en 10 partidos» aquí y
  | «16 en 11» en Plantillas rivales sin decir por qué. Wyscout puede ir una
  | jornada por detrás; si BeSoccer lleva otra cuenta, se dice al lado.
  */
  const { doc: informeDoc } = useRivalInforme({ alEntrar: ambito === "abp" });
  const filaBeSoccer = (() => {
    const informe = ambito === "abp" ? findInforme(informeDoc, equipo) : null;
    const total = informe?.clasificacion?.total ?? [];

    return informe && total.length ? filaPropia(total, informe) : null;
  })();

  /*
  | LO QUE ESCRIBE EL ANALISTA (11/11/2026, fútbol): si Scout Colectivo dice
  | «cargan el área de centros» y Wyscout «centra poco», se ponen juntos en una
  | línea, como el contraste de ABP del Plan de partido. Sólo en Área.
  */
  const [colectivoDe, setColectivoDe] = useState<{ equipo: string; id: string; lineas: { rotulo: string; texto: string }[] } | null>(null);

  useEffect(() => {
    if (!equipo || ambito !== "area") return;

    let vivo = true;

    traeJson<unknown>("/api/rivals?action=rivales")
      .then((filas) => {
        if (!vivo || !Array.isArray(filas)) return;

        const primeraLinea = (valor: string) =>
          String(valor ?? "")
            .split(/\r?\n/)
            .map((l) => l.replace(/^[\s\-–•*·]+/, "").trim())
            .find((l) => !/^[\s\-—–.]*$/.test(l)) ?? "";

        const jornadas = (filas as FilaRival[])
          .filter((f) => f && typeof f === "object")
          .map(aJornada)
          .filter((j) => mismoClub(j.equipo, equipo))
          .sort((a, b) => Number(b.jornada || 0) - Number(a.jornada || 0));

        for (const j of jornadas) {
          const lineas = [
            { campo: "OF_AREA_CENTROS", rotulo: "Sus centros" },
            { campo: "OF_CAMPO_CARRIL_EXTERIOR", rotulo: "Por fuera" },
          ]
            .map((c) => ({ rotulo: c.rotulo, texto: primeraLinea(j.fila[c.campo]) }))
            .filter((c) => c.texto);

          if (lineas.length) {
            setColectivoDe({ equipo, id: j.id, lineas });
            return;
          }
        }

        setColectivoDe({ equipo, id: "", lineas: [] });
      })
      .catch((error) => console.error("[area-rival] scout colectivo", error));

    return () => {
      vivo = false;
    };
  }, [equipo, ambito]);

  const colectivo = colectivoDe?.equipo === equipo && colectivoDe.lineas.length > 0 ? colectivoDe : null;

  /*
  | «Quién remata» sólo cuando ha llegado todo (30/10/2026): Wyscout, el once
  | probable y las etiquetas de la plantilla. Con una carga a medias la
  | consigna emparejaba al central con un suplente y, al completarse, con otro.
  | Desde el 11/11/2026, con el plazo de arriba.
  */
  const onceListo = titularesDe.equipo === equipo;
  const wyscoutListo = estado.equipo === equipo;
  const esTitular = (uno: RivalPlayerAerial) =>
    titulares ? titulares.has(playerKey({ FOTO: uno.foto, NOMBRE_EQUIPO: equipo, JUGADOR: uno.nombre })) : null;

  const datos = estado.equipo === equipo ? estado.datos : null;

  const aspectos = datos?.aspectos ?? [];

  const goles = datos?.golesAbp ?? null;

  const rematan = plantilla.filter((uno) => uno.remataAbp);
  const sacanEtiquetados = plantilla.filter((uno) => uno.sacaAbp);

  /*
  | UN SOLO NOMBRE POR JUGADOR (11/11/2026, fútbol): Wyscout escribe «Eugeni
  | Valderrama» o «O. Castro», las marcas salían en mayúsculas («FRAN GIL») y
  | Plantillas dice otra cosa. Todo se cruza con la plantilla y sale con el
  | nombre de Plantillas rivales; si la plantilla tiene un solo nombre de pila
  | que casa sin duda con uno de los trozos, vale ese.
  */
  const nombreVisible = (nombre: string) => {
    const casado = casaNombre(nombre, plantilla, (uno) => uno.nombre);

    if (casado) return casado.nombre;

    const trozos = normalizePlayerName(nombre).split(" ").filter((t) => t.length > 2);
    const porPila = plantilla.filter((uno) => {
      const suyo = normalizePlayerName(uno.nombre);

      return !suyo.includes(" ") && trozos.includes(suyo);
    });

    if (porPila.length === 1) return porPila[0].nombre;

    /* «FRAN GIL» → «Fran Gil»: sin plantilla con la que cruzar, al menos sin gritar. */
    return nombre === nombre.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{2}/.test(nombre)
      ? nombre.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toUpperCase())
      : nombre;
  };

  /* Nuestro jugador con dorsal e inicial; el suyo con dorsal y el nombre de Plantillas. */
  const nuestroVisible = (m: Marcador) => {
    const ficha = players.find((p) => p.id === m.playerId);

    return `${ficha?.dorsal ? `${ficha.dorsal} ` : ""}${inicialApellido(nombreDelClub(ficha?.nombre || m.nombre))}`;
  };
  const suyoVisible = (a: Atacante) => `${String(a.dorsal ?? "").trim() ? `${String(a.dorsal).trim()} ` : ""}${nombreVisible(a.nombre)}`;

  /* Sin etiquetas de «sacador», los lanza quien más saca según Wyscout. */
  const lanzadoresWyscout = datos?.lanzadores ?? [];

  /*
  | UNA FILA POR LANZADOR (11/11/2026, marketing): antes «Eugeni Valderrama ·
  | córner» y «Eugeni Valderrama · falta» en dos filas. Ahora columnas
  | córner y falta, con el «≈» de la estimación.
  */
  const porLanzador = (() => {
    const mapa = new Map<string, { nombre: string; corner: number; falta: number; partidos: number }>();

    for (const uno of lanzadoresWyscout) {
      const nombre = nombreVisible(uno.nombre);
      const fila = mapa.get(nombre) ?? { nombre, corner: 0, falta: 0, partidos: 0 };

      fila[uno.tipo] += uno.total;
      fila.partidos = Math.max(fila.partidos, uno.partidos);
      mapa.set(nombre, fila);
    }

    return [...mapa.values()].sort((a, b) => b.corner + b.falta - (a.corner + a.falta));
  })();

  const sacan: { nombre: string }[] =
    sacanEtiquetados.length > 0 ? sacanEtiquetados : porLanzador.map((uno) => ({ nombre: uno.nombre }));
  const lanzaDeWyscout = sacanEtiquetados.length === 0 && sacan.length > 0;

  /* La consigna sale de lo etiquetado: marcar al más alto de los rematadores y vigilar al que saca. */
  const alturaDe = (uno: RivalPlayerAerial) => Number(uno.altura) || 0;
  /*
  | 07/11/2026 (análisis): la base de cada rematador, no sólo la altura:
  | «Miki Bosch (190 cm, 4 remates)». Y se ordena primero por remates
  | contados y, a igualdad, por altura.
  */
  const conCm = (uno: RivalPlayerAerial) => {
    const partes = [alturaDe(uno) ? `${alturaDe(uno)} cm${uno.alturaHoja ? `, hoja ${uno.alturaHoja}` : ""}` : "", uno.remates > 0 ? `${uno.remates} ${uno.remates === 1 ? "remate" : "remates"}` : ""].filter(Boolean);

    return `${uno.nombre}${partes.length ? ` (${partes.join(", ")})` : ""}`;
  };
  const porAltura = (lista: RivalPlayerAerial[]) => [...lista].sort((a, b) => (b.remates || 0) - (a.remates || 0) || alturaDe(b) - alturaDe(a));

  /*
  | Con once probable: primero los titulares que rematan (etiquetados, con
  | remates en los datos o de 186 cm o más, sin el portero); los etiquetados
  | que no son titulares van aparte, «si entra…». Sin once, como antes.
  */
  const esPortero = (uno: RivalPlayerAerial) => /portero|^po?r?$|^gk$/i.test(uno.posicion.trim());
  const titularesQueRematan = titulares
    ? porAltura(plantilla.filter((uno) => esTitular(uno) && !esPortero(uno) && (uno.remataAbp || uno.remates > 0 || alturaDe(uno) >= 186)))
    : [];
  const rematanFuera = titulares ? porAltura(rematan.filter((uno) => !esTitular(uno))) : [];
  const rematanVisibles = titulares ? [...titularesQueRematan, ...rematanFuera] : porAltura(rematan);

  /*
  | LA TABLA «REMATAN» CON TODOS LOS EMPAREJADOS (16/11/2026, fútbol): sólo
  | salía A. González, el etiquetado, mientras «Qué hacemos» nombraba también a
  | Joan Rojas y a Flakus. Ahora van primero los de la propuesta de marcas, con
  | su altura y su % de duelos aéreos, y después el resto de rematadores.
  */
  type FilaRemata = {
    clave: string;
    dorsal: string;
    nombre: string;
    altura: number | null;
    alturaHoja?: number | null;
    aereoPct: number | null;
    duelos: number | null;
    remates: number;
    fuera: boolean;
  };
  const atacantesWy = marcasDe?.equipo === equipo ? marcasDe.atacantes : [];

  /* Su % de duelos aéreos de Wyscout, cruzado como en Vídeos y Sus centros (28/12/2026): por el nombre de Plantillas, con el de Opta de alias. */
  const aereoWy = (() => {
    const mapa = new Map<string, { aereoPct: number; duelos: number | null }>();
    const filas = wyDe.equipo === equipo ? wyDe.filas : [];
    if (!filas.length || !plantilla.length) return mapa;
    const suyosOpta = (optaCorner?.suyos ?? []).map((jugador) => ({ jugador }));
    const fichas = plantilla.map((uno) => ({ JUGADOR: uno.nombre, clave: normalizePlayerName(uno.nombre) }));
    const asignados = asignaPerfiles(fichas, filas, (f) => f.clave, (f) => {
      const o = suyosOpta.length ? casaNombre(f.JUGADOR, suyosOpta, (x) => x.jugador) : null;
      return o ? [o.jugador] : [];
    });
    for (const [clave, wy] of asignados) {
      const pct = wy.datos["Duelos aéreos ganados, %"];
      const por90 = wy.datos["Duelos aéreos en los 90"];
      if (typeof pct === "number" && pct > 0) mapa.set(clave, { aereoPct: pct, duelos: typeof por90 === "number" && por90 > 0 ? (por90 * wy.minutos) / 90 : null });
    }
    return mapa;
  })();
  const aereoDe = (nombre: string) => aereoWy.get(normalizePlayerName(nombreVisible(nombre))) ?? null;

  /* Remates de córner de Opta por jugador, con el nombre de Plantillas. */
  const rematesCorner = new Map<string, { nombre: string; n: number }>();
  for (const [tirador, n] of optaCorner?.remates ?? []) {
    const nombre = nombreVisible(tirador);
    const k = normalizePlayerName(nombre);
    rematesCorner.set(k, { nombre, n: (rematesCorner.get(k)?.n ?? 0) + n });
  }
  const remCornerDe = (nombre: string) => rematesCorner.get(normalizePlayerName(nombre))?.n ?? 0;
  const conRematesCorner = rematesCorner.size > 0;

  const filasRemata: FilaRemata[] = [];
  const yaEsta = (nombre: string) => filasRemata.some((f) => normalizePlayerName(f.nombre) === normalizePlayerName(nombre));

  for (const f of marcas?.filas ?? []) {
    const nombre = nombreVisible(f.suyo.nombre);

    if (yaEsta(nombre)) continue;

    const relleno = f.suyo.duelos ? null : aereoDe(f.suyo.nombre);

    filasRemata.push({
      clave: f.suyo.clave || nombre,
      dorsal: String(f.suyo.dorsal ?? "").trim(),
      nombre,
      altura: f.suyo.altura,
      alturaHoja: f.suyo.alturaHoja,
      aereoPct: relleno ? relleno.aereoPct : f.suyo.duelos ? f.suyo.aereoPct : null,
      duelos: relleno ? relleno.duelos : f.suyo.duelos,
      remates: f.suyo.remates,
      fuera: false,
    });
  }

  for (const uno of rematanVisibles) {
    if (yaEsta(uno.nombre)) continue;

    const wy = casaNombre(uno.nombre, atacantesWy, (a) => a.nombre);
    const relleno = wy?.duelos ? null : aereoDe(uno.nombre);

    filasRemata.push({
      clave: uno.id || uno.nombre,
      dorsal: String(uno.dorsal ?? wy?.dorsal ?? "").trim(),
      nombre: uno.nombre,
      altura: alturaDe(uno) || wy?.altura || null,
      alturaHoja: uno.alturaHoja,
      aereoPct: relleno ? relleno.aereoPct : wy?.duelos ? wy.aereoPct : null,
      duelos: relleno ? relleno.duelos : (wy?.duelos ?? null),
      remates: uno.remates,
      fuera: !!titulares && esTitular(uno) === false,
    });
  }

  /* Los que más rematan sus córneres en Opta y no tenían etiqueta (Campeny, 28/12/2026): dos o más remates. */
  for (const { nombre, n } of [...rematesCorner.values()].sort((a, b) => b.n - a.n)) {
    if (n < 2 || yaEsta(nombre)) continue;
    const ficha = casaNombre(nombre, plantilla, (p) => p.nombre);
    const wy = casaNombre(nombre, atacantesWy, (a) => a.nombre);
    const relleno = wy?.duelos ? null : aereoDe(nombre);

    filasRemata.push({
      clave: ficha?.id || nombre,
      dorsal: String(ficha?.dorsal ?? wy?.dorsal ?? "").trim(),
      nombre: ficha?.nombre ?? nombre,
      altura: (ficha ? alturaDe(ficha) : 0) || wy?.altura || null,
      alturaHoja: ficha?.alturaHoja,
      aereoPct: relleno ? relleno.aereoPct : wy?.duelos ? wy.aereoPct : null,
      duelos: relleno ? relleno.duelos : (wy?.duelos ?? null),
      remates: ficha?.remates ?? 0,
      fuera: !!titulares && !!ficha && esTitular(ficha) === false,
    });
  }

  /* Ordenada por remates de córner de Opta (28/12/2026, fútbol); a igualdad, como venía (marcas primero, luego por altura). */
  if (conRematesCorner) {
    const antes = new Map(filasRemata.map((f, i) => [f.clave, i]));
    filasRemata.sort((a, b) => remCornerDe(b.nombre) - remCornerDe(a.nombre) || (antes.get(a.clave) ?? 0) - (antes.get(b.clave) ?? 0));
  }

  const conRemates = filasRemata.some((uno) => uno.remates > 0);
  const conAereos = filasRemata.some((uno) => uno.aereoPct != null);
  /*
  | 07/11/2026 (fútbol): «nuestro central más alto» salía para dos rematadores
  | distintos. Ahora se empareja por orden: nuestro más alto con su primer
  | rematador, el segundo más alto con el segundo; quien entre desde el
  | banquillo lo coge el que marcaba al que sale.
  */
  /*
  | QUIÉN SACA, CON UN SOLO «Y» Y SU CIFRA (16/11/2026, tercera vuelta,
  | fútbol): «vigilar la trayectoria de Joel Jorquera y Javi Moreno y Chema
  | Núñez» pasa a «vigilar los córners de Javi Moreno (≈23) y Joel Jorquera
  | (≈18); las faltas, Chema Núñez (≈8)».
  */
  /*
  | EL LANZADOR QUE NO JUEGA (28/12/2026, los tres jueces): si el que más
  | córners saca (Opta) lleva dos o más partidos seguidos sin jugar, se dice
  | junto a su nombre y la orden nombra a quien los sacó en esos partidos.
  */
  const ausente = optaCorner?.ausente && optaCorner.ausente.sinJugar >= SIN_JUGAR_AVISO ? optaCorner.ausente : null;
  const ausenteVisible = ausente ? nombreVisible(ausente.lanzador) : "";
  /* El mismo jugador: el mismo nombre de Plantillas o, por apellido, con la misma inicial si los dos traen nombre de pila («Gori» casa con «Gori Gracia»). */
  const mismaPersona = (a: string, b: string) => {
    const x = normalizePlayerName(a).split(" ");
    const y = normalizePlayerName(b).split(" ");
    return x.length < 2 || y.length < 2 || x[0].charAt(0) === y[0].charAt(0);
  };
  const esAusente = (nombre: string) =>
    !!ausente && (normalizePlayerName(nombre) === normalizePlayerName(ausenteVisible) || (!!casaNombre(ausente.lanzador, [{ nombre }], (x) => x.nombre) && mismaPersona(ausente.lanzador, nombre)));
  const sinJugarTxt = ausente ? `sin jugar ${ausente.sinJugar === 1 ? "el último partido" : `los últimos ${ausente.sinJugar}`}` : "";
  const ordenSustituto =
    ausente?.sustituto
      ? `Si no juega ${ausenteVisible}, prepararse para los córners de ${nombreVisible(ausente.sustituto.lanzador)}: sacó ${ausente.sustituto.corners} de los ${ausente.sustituto.de} de su equipo en esos ${ausente.sinJugar} partidos (Opta)`
      : "";

  const conY = (lista: string[]) => (lista.length <= 1 ? lista.join("") : `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`);
  const vigilar = (() => {
    if (!lanzaDeWyscout) return sacan.length > 0 ? `vigilar los saques de ${conY(sacan.map((uno) => uno.nombre))}` : "";

    const deCorner = porLanzador.filter((u) => u.corner > 0).sort((a, b) => b.corner - a.corner);
    const deFalta = porLanzador.filter((u) => u.falta > 0).sort((a, b) => b.falta - a.falta);
    const partes = [
      deCorner.length ? `vigilar los córners de ${conY(deCorner.map((u) => `${u.nombre} (≈${u.corner}${esAusente(u.nombre) ? `; ${sinJugarTxt}` : ""})`))}` : "",
      deFalta.length ? `${deCorner.length ? "las faltas, " : "vigilar las faltas de "}${conY(deFalta.map((u) => `${u.nombre} (≈${u.falta})`))}` : "",
    ].filter(Boolean);

    return partes.join("; ");
  })();

  const principales = (titulares ? titularesQueRematan : porAltura(rematan)).slice(0, 2);
  const ORDINAL = ["nuestro jugador más alto", "nuestro segundo más alto"];
  /*
  | 20/11/2026 (jueces, ronda 5): el párrafo de cinco líneas pasa a acciones
  | numeradas, y las marcas, a parejas (nuestro → suyo) que se leen como en la
  | pizarra.
  */
  const parejasMarca = marcas
    ? marcas.filas.map((f) => {
        /* El dato aéreo que faltaba, de la misma fuente que la tabla (28/12/2026). */
        const relleno = f.suyo.duelos ? null : aereoDe(f.suyo.nombre);
        return { nuestro: nuestroVisible(f.nuestro), suyo: suyoVisible(f.suyo), motivo: motivoAtacante(relleno ? { ...f.suyo, ...relleno } : f.suyo) };
      })
    : [];

  const accionesConsigna = [
    !marcas && principales.length ? `En el córner, ${principales.map((uno, i) => `${ORDINAL[i]} con ${conCm(uno)}`).join(" y ")}` : "",
    ...rematanFuera.slice(0, 2).map((uno) => `Si entra ${conCm(uno)}, lo coge quien marcaba al que sale`),
    vigilar ? vigilar.charAt(0).toLocaleUpperCase("es-ES") + vigilar.slice(1) : "",
    ordenSustituto,
  ].filter(Boolean);
  const consigna = parejasMarca.length > 0 || accionesConsigna.length > 0;

  /*
  | CÓMO DEFIENDE EL CÓRNER (11/11/2026, marketing): zonal, mixto o al hombre,
  | sólo si nuestras hojas de ABP lo dicen. Si no está escrito, no sale.
  */
  const defensaCorner = ambito === "abp" ? estructuraDefensiva(acciones, "corner") : null;

  const hayGoles = (!!goles && (goles.aFavor.abp > 0 || goles.enContra.abp > 0)) || (!!golesOpta && (golesOpta.aFavor.goles > 0 || golesOpta.enContra.goles > 0));

  if (aspectos.length === 0 && !hayGoles && rematan.length === 0 && sacan.length === 0) {
    /* Mientras llega Wyscout, un esqueleto: un hueco mudo parecía un fallo (11/11/2026). */
    if (!wyscoutListo) {
      return (
        <div className="space-y-3" role="status" aria-busy="true" aria-label="Cargando el balón parado del rival">
          <div className="h-5 w-64 animate-pulse rounded bg-white/10" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.06]" />
          </div>
        </div>
      );
    }

    /*
    | 27/11/2026 (jueces, ronda 9): después de cargar, sin nada que pintar, se
    | dice por qué y qué hacer, en vez de dejar la pestaña en blanco.
    */
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/75" role="status">
        <p className="font-semibold text-white">
          {estado.fallo
            ? `No ha llegado ${ambito === "area" ? "lo de sus centros" : "su balón parado"} de Wyscout.`
            : `${equipo} todavía no tiene ${ambito === "area" ? "centros" : "balón parado"} en la descarga de Wyscout de esta liga.`}
        </p>
        <p className="mt-1 text-[13px] text-white/60">
          {estado.fallo
            ? "Puede ser la conexión o que el servidor esté despertando: vuelve a pedirlo."
            : "Llega con la descarga semanal de los lunes; mientras, lo que hay de él está en sus goles en vídeo y en Ficha del rival."}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIntento((n) => n + 1)}
            className="inline-flex min-h-9 items-center rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/10 px-3 py-1 text-xs font-semibold text-[var(--rmcf-gold-ink,#C8A96B)] max-sm:min-h-11"
          >
            Reintentar
          </button>
          <EnlacesDelRival equipo={equipo} incluye={["goles", "encaja"]} />
        </div>
      </div>
    );
  }

  const nEquipos = datos?.equipos ?? 20;
  const porLado = ambito === "abp" && !!lado;
  const aspectosVisibles = porLado
    ? aspectos.filter((a) => (lado === "ofensivo" ? a.clave !== "abpDef" : a.clave !== "abpOf"))
    : aspectos;
  const partidosWy = aspectos[0]?.filas[0]?.partidos ?? null;
  const ofensiva = ambito === "abp" ? consignaOfensiva(aspectos.find((a) => a.clave === "abpDef"), nEquipos, nuestroAbp) : [];
  const conTendencia = golesOpta
    ? [golesOpta.aFavor, golesOpta.enContra].some((g) => g.abp > 0 && (g.abp < 10 || golesOpta.partidos < 10))
    : hayGoles && !!goles && [goles.aFavor, goles.enContra].some((g) => g.abp > 0 && (g.abp < 10 || g.partidos < 10));

  /* Córners, faltas y penaltis van en la tabla de arriba (16/11/2026); las tarjetas, con los porcentajes. */
  const VOLUMEN = ["Córners", "Faltas lanzadas", "Penaltis"];
  const abpOf = aspectos.find((a) => a.clave === "abpOf");
  const abpDef = aspectos.find((a) => a.clave === "abpDef");
  const volumen =
    ambito === "abp"
      ? VOLUMEN.map((nombre) => ({
          nombre,
          favor: abpOf?.filas.find((f) => f.nombre === nombre) ?? null,
          contra: abpDef?.filas.find((f) => f.nombre === nombre) ?? null,
        })).filter((v) => v.favor || v.contra)
      : [];
  const enTarjeta = (fila: Fila) => !(volumen.length > 0 && VOLUMEN.includes(fila.nombre));
  /* Cuántos saca el equipo en la temporada (por partido × partidos), la base de los lanzadores. */
  const totalEquipo = (nombre: string) => {
    const fila = volumen.find((v) => v.nombre === nombre)?.favor;
    return fila?.partidos ? Math.round(fila.valor * fila.partidos) : null;
  };
  /* 20/11/2026 (jueces, ronda 4): cada nombre lleva a su ficha de scout con sus vídeos, con el rival ya elegido. */
  const fichaYClips = (nombre: string) =>
    `/scout-rival-individual?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(nombre)}`;

  /* La lectura de cada celda de volumen: con menos de 15 casos, tendencia sin flecha ni puesto. */
  /*
  | CANTIDAD, NO CALIDAD (28/12/2026, fútbol): «el peor de los 20» en córners
  | y «mejor que 8 de cada 10» en los que le sacan sonaban a calidad y son
  | cantidad. La frase dice cuánto: «el que menos saca de los 20», «le sacan
  | pocas: 3.ª que menos». El color (para nosotros) no cambia.
  */
  const textoVolumen = (fila: Fila, lado: "favor" | "contra", nombre: string, base: string) => {
    const de = fila.de ?? nEquipos;
    if (fila.puesto == null || !(de >= 2)) return base;
    /* Puesto desde el que más: con «menos es mejor» (lo que le sacan) el 1.º es al que menos; si no, el que más. */
    const desdeMas = fila.mejorAlto === false ? de + 1 - fila.puesto : fila.puesto;
    const desdeMenos = de + 1 - desdeMas;
    const fem = nombre.startsWith("Faltas");
    const muchos = fem ? "muchas" : "muchos";
    const pocos = fem ? "pocas" : "pocos";
    const ord = fem ? "ª" : "º";
    const verbo = lado === "favor" ? (nombre === "Penaltis" ? "tiene" : "saca") : "le sacan";
    const punta = Math.round(de * 0.3);
    if (desdeMas === 1) return lado === "favor" ? `el que más ${verbo} de los ${de}` : `al que más le sacan de los ${de}`;
    if (desdeMenos === 1) return lado === "favor" ? `el que menos ${verbo} de los ${de}` : `al que menos le sacan de los ${de}`;
    if (desdeMas <= punta) return `${lado === "favor" ? verbo : "le sacan"} ${muchos}: ${desdeMas}.${ord} que más de ${de}`;
    if (desdeMenos <= punta) return `${lado === "favor" ? verbo : "le sacan"} ${pocos}: ${desdeMenos}.${ord} que menos de ${de}`;
    return `en la media de la liga (${desdeMas}.${ord} de ${de}, de más a menos)`;
  };
  const leeVolumen = (fila: Fila, lado: "favor" | "contra", nombre: string) => {
    const casos = fila.partidos ? Math.round(fila.valor * fila.partidos) : null;
    const corta = casos != null && casos < POCOS_CASOS;
    const base = lectura(fila.percentil, nEquipos, fila.mejorAlto, fila);
    const lee = corta
      ? { texto: `tendencia: sólo ${casos} en ${fila.partidos} partidos`, bueno: null as boolean | null }
      : { ...base, texto: textoVolumen(fila, lado, nombre, base.texto) };

    return { corta, lee };
  };

  const hayEstilo = aspectos.some((a) => a.filas.filter(enTarjeta).map(orientada).some((f) => f.mejorAlto == null));

  const esperaQuien =
    ambito === "abp" && !plazoCumplido && (!wyscoutListo || !onceListo || plantilla.length === 0 || (players.length > 0 && !marcasListas));
  const salenQuien = ambito === "abp" && !esperaQuien && wyscoutListo && (filasRemata.length > 0 || sacan.length > 0);

  /* Lo nuestro en las mismas columnas, de la nube de la liga. */
  const nuestrosCentros = datos?.nubeCentros?.puntos.find((p) => /castilla/i.test(p.equipo)) ?? null;
  const centros =
    ambito === "area"
      ? queHacemosConCentros(aspectos, equipo, nEquipos, { centros: nuestrosCentros?.x ?? null, precisos: nuestrosCentros?.y ?? null })
      : null;

  /*
  | El contraste con el analista: si su texto habla de muchos centros (cargar,
  | constante, principal…) o de pocos, se dice si Wyscout lo respalda.
  */
  const volumenCentros = aspectos.flatMap((a) => a.filas).find((f) => f.nombre === "Centros laterales");
  const contraste = (() => {
    if (!colectivo || !volumenCentros || centros?.poco == null) return null;

    const texto = colectivo.lineas.map((l) => l.texto).join(" ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const diceMucho = /carg|much|constant|principal|abus|insist|frecuen|continu|siempre|busca/.test(texto);
    const dicePoco = /\bpoco|apenas|rara vez|no centra|evita/.test(texto);
    const puesto = lectura(volumenCentros.percentil, nEquipos, null, volumenCentros).texto;

    /* 27/11/2026 (ronda 9): el veredicto corto, con icono; el texto entero va plegado. */
    const coincide = diceMucho && !dicePoco ? !centros.poco : dicePoco && !diceMucho ? centros.poco : null;
    const wyscoutDice = `${centros.poco ? "centra poco" : "centra mucho"}: ${cifra1(volumenCentros.valor, volumenCentros.unidad)} por partido, ${puesto}`;
    const scoutDice = diceMucho && !dicePoco ? "que centra mucho" : dicePoco && !diceMucho ? "que centra poco" : null;

    const veredicto =
      diceMucho && !dicePoco
        ? centros.poco
          ? `no lo respalda: Wyscout le cuenta pocos centros (${puesto}); se lee como lectura de vídeo, de dónde llegan más que de cuántos`
          : `lo respalda: Wyscout le cuenta muchos centros (${puesto})`
        : dicePoco && !diceMucho
          ? centros.poco
            ? `lo respalda: Wyscout le cuenta pocos centros (${puesto})`
            : `no lo respalda: Wyscout le cuenta muchos centros (${puesto}); conviene revisarlo en vídeo`
          : `Wyscout le cuenta ${centros.poco ? "pocos" : "muchos"} centros (${puesto})`;

    return { veredicto, coincide, wyscoutDice, scoutDice };
  })();

  /*
  | Cada «Qué hacemos / Qué entrenamos» bajo su bloque (16/11/2026, jueces de
  | marketing): el de su ataque junto a «Sus centros laterales», el nuestro
  | junto a «Los centros que recibe».
  */
  /*
  | El mapa de dos ejes (16/11/2026, jueces de análisis y marketing): cuánto
  | centra cada equipo de la liga frente a cuánto acierta, en percentil dentro
  | de la liga, con el rival marcado. Ronda 18: arriba, con la conclusión en
  | el título («centra mucho y mal: 3.º en volumen, 19.º en acierto»).
  */
  const mapaCentros = (() => {
    if (ambito !== "area" || !datos?.nubeCentros) return null;
    const nube = datos.nubeCentros;
    const con = nube.puntos.filter((p): p is { equipo: string; x: number; y: number } => p.y != null);
    if (con.length < 5) return null;
    const px = percentiles(con.map((p) => p.x));
    const py = percentiles(con.map((p) => p.y));
    const puntos = con.map((p, i) => ({
      id: p.equipo,
      /* Un solo nombre en el área (16/11/2026): «Atlético Madrileño», no «Atlético Madrid B». */
      nombre: nombreEquipo(p.equipo),
      x: px[i],
      y: py[i],
      propio: mismoClub(p.equipo, equipo) || /castilla/i.test(p.equipo),
      color: mismoClub(p.equipo, equipo) ? "#4F8FE8" : /castilla/i.test(p.equipo) ? "#D8B45A" : undefined,
      detalle: `${cifra1(p.x, "decimal")} centros por partido · ${cifra1(p.y, "porcentaje")} precisos`,
    }));
    /* El puesto en la liga, contado aquí mismo con los equipos del mapa (de más a menos). */
    const suyo = con.find((p) => mismoClub(p.equipo, equipo));
    const puestoEn = (valor: number, todos: number[]) => 1 + todos.filter((v) => v > valor).length;
    /* La base del titular de arriba, aquí (17/11/2026): un solo titular con su «60 precisos de 208». */
    const filaAcierto = aspectos.flatMap((a) => a.filas).find((f) => /centros precisos/i.test(f.nombre) && f.base);
    const baseAcierto = filaAcierto?.base ? ` (${Math.round(filaAcierto.base.arriba)} precisos de ${Math.round(filaAcierto.base.abajo)}${filaAcierto.partidos ? ` en ${filaAcierto.partidos} partidos` : ""})` : "";
    /*
    | 28/11/2026 (jueces de fútbol): el titular decía «centra poco y MAL (12.º en
    | acierto)» y la barra, «en la media de la liga». El adjetivo del acierto
    | sale ahora de la regla común (`veredictoCentros`: bueno o malo sólo a más
    | de 2 puntos de la mediana y sin ser tendencia), la misma de la barra y de
    | las demás pantallas; el puesto en el mapa se queda como dato.
    */
    const comun = veredictoCentros(aspectos.flatMap((a) => a.filas));
    /*
    | 05/12/2026 (jueces de fútbol): «acierto normal» con el 6.º de 20 (P74) y el
    | punto en «centran poco pero bien» se leía como una contradicción. Si la
    | regla común no lo da por bueno ni por malo, se dice de qué lado de la
    | mediana queda (el puesto del mapa) sin llamarlo «bueno».
    */
    const pctAcierto = py[con.indexOf(suyo ?? con[0])];
    const muchos = comun ? comun.muchos : px[con.indexOf(suyo ?? con[0])] >= 50;
    const arriba = comun ? comun.bien || (!comun.mal && pctAcierto >= 50) : pctAcierto >= 50;
    const deAcierto = comun
      ? comun.bien
        ? "con buen acierto"
        : comun.mal
          ? "con poco acierto"
          : pctAcierto >= 67
            ? "con acierto por encima de la mediana"
            : pctAcierto <= 33
              ? "con acierto por debajo de la mediana"
              : "con acierto normal"
      : pctAcierto >= 50
        ? "bien"
        : "mal";
    const enlace = muchos !== arriba ? "pero" : "y";
    /* 10/12/2026 (fútbol): «mucho» sólo en el cuarto de arriba, como en el resto del área. */
    const verboMapa = comun ? verboCentra(comun.cuanto) : muchos ? "centra mucho" : "centra poco";
    /*
    | 17/12/2026 (estilo visual común, sólo /scout-rival-area): el titular en una
    | línea con los dos puestos; el adjetivo, la base («75 precisos de 241») y la
    | leyenda de los ejes, al ⓘ.
    */
    const conclusion = suyo
      ? `${nombreEquipo(suyo.equipo)}: ${puestoEn(suyo.x, con.map((p) => p.x))}.º de ${con.length} en volumen, ${puestoEn(suyo.y, con.map((p) => p.y))}.º en acierto`
      : `Cuánto centra y con qué acierto, frente a los ${con.length} de la liga`;
    return (
      <div className="mb-4 min-w-0 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-x-2">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Cuánto centra y con qué acierto</p>
          <InfoTip etiqueta="Cómo se lee: cuánto centra y con qué acierto">
            {suyo ? (
              <span className="block">
                {nombreEquipo(suyo.equipo)} {verboMapa} {enlace} {deAcierto}{baseAcierto}.
              </span>
            ) : null}
            <span className="mt-1 block">
              Centros laterales por partido (eje horizontal) y centros precisos % (vertical), en percentil dentro de los {con.length} de la liga: arriba a la derecha, los que centran mucho y bien. ● azul, {equipo}; ● oro, Real Madrid Castilla. Wyscout, esta temporada.
            </span>
          </InfoTip>
        </div>
        <p className="mt-1 text-base font-semibold leading-snug text-white sm:text-lg">{conclusion}</p>
        <p className="mb-2 mt-1 flex flex-wrap gap-x-3 text-[12px] text-white/60">
          <span><span style={{ color: "#4F8FE8" }} aria-hidden>●</span> {equipo}</span>
          <span><span style={{ color: "#D8B45A" }} aria-hidden>●</span> Real Madrid Castilla</span>
        </p>
        <MapaDosEjes
          puntos={puntos}
          ejeX="Centros por partido"
          ejeY="Centros precisos"
          rotulos={{ ambos: "Centran mucho y bien", soloX: "Mucho, sin acierto", soloY: "Centran poco pero bien", nada: "Centran poco y mal", nadaCorto: "Poco y mal" }}
          compacto
        />
      </div>
    );
  })();

  const pintaBloque = (b: BloqueCentros) => (
                <div key={b.rotulo} className="space-y-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{b.rotulo}</p>
                  {/*
                  | 17/12/2026 (estilo visual común, jueces de fútbol): «Cuando nos
                  | centran, el rival el centro es una de sus vías» era una frase rota.
                  | En «Su ataque», el porqué va en una `Pastilla` y la orden debajo,
                  | en una línea; en «Nuestro ataque», la orden con su dato.
                  */}
                  {(() => {
                    const suAtaque = b.rotulo.startsWith("Su ataque");
                    const corte = suAtaque ? b.frase.indexOf(": ") : -1;
                    const porque = corte > 0 ? b.frase.slice(0, corte) : "";
                    const general = corte > 0 ? b.frase.slice(corte + 2) : b.frase;
                    /* 17/12/2026 (2.ª vuelta): el contraste vídeo ↔ Wyscout, al ⓘ de la orden (antes, un recuadro con su desplegable). */
                    const extra =
                      suAtaque && colectivo && contraste ? (
                        <>
                          {contraste.scoutDice && <span className="mt-1 block">«Cómo juega» (vídeo) dice {contraste.scoutDice}.</span>}
                          <span className="mt-1 block">Wyscout: {contraste.wyscoutDice}.</span>
                          <span className="mt-1 block">{colectivo.lineas.map((l) => `${l.rotulo}: «${l.texto}»`).join("; ")}</span>
                        </>
                      ) : undefined;

                    return (
                      <>
                        {/* 28/12/2026 (los tres jueces): a 390 px la pastilla se cortaba («…3.º en acie…»); el veredicto en la pastilla y los puestos, debajo, en texto que salta de línea. */}
                        {porque && (() => {
                          const partes = /^(.*?)\s*\((.+)\)$/.exec(porque);
                          const veredicto = partes ? partes[1] : porque;
                          return (
                            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <Pastilla color={ESTADO.medio} fuerte>
                                {veredicto.charAt(0).toUpperCase() + veredicto.slice(1)}
                              </Pastilla>
                              {partes && <span className="min-w-0 font-mono text-[12px] tabular-nums text-white/60">{partes[2]}</span>}
                            </span>
                          );
                        })()}
                        {ambito === "area" && suAtaque ? (
                          <OrdenConQuien equipo={equipo} general={general} extra={extra} />
                        ) : (
                          <p className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                            <b className="text-white">Qué hacemos:</b>
                            <span className="min-w-0">{general.charAt(0).toUpperCase() + general.slice(1)}.</span>
                            <InfoTip etiqueta="De dónde sale la orden">
                              {b.detalle && <span className="block">{b.detalle}</span>}
                              <span className={b.detalle ? "mt-1 block" : "block"}>La cifra es de Wyscout; la decisión y la tarea son criterio de juego a partir de ella.</span>
                              {extra}
                            </InfoTip>
                          </p>
                        )}
                      </>
                    );
                  })()}
                  <Entrenar>
                  <p>
                    <b className="text-white">Qué entrenamos: </b>
                    {b.tarea}.
                    {/* La tarea, al microciclo a un toque (16/11/2026, ronda 18, marketing). */}
                    {ambito === "area" && (
                      <>
                        {" "}
                        <Link href="/laboratorio/microciclo" className="whitespace-nowrap text-[13px] font-semibold text-[#C8A96B] hover:underline">
                          Meter en el microciclo →
                        </Link>
                      </>
                    )}
                  </p>
                  </Entrenar>
                  {/* 14/12/2026 (jueces de fútbol): quién centra y por qué lado, en la orden de arriba (con su base) y el dato al ⓘ. */}
                  {b.rotulo.startsWith("Su ataque") && colectivo && contraste && (
                    <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[13px] text-white/75">
                      {/* 05/12/2026 → 17/12/2026: una línea con la decisión; lo que dice cada uno, en el ⓘ de la orden. */}
                      <Pastilla color={contraste.coincide === true ? ESTADO.bien : contraste.coincide === false ? ESTADO.mal : ESTADO.neutro}>
                        {contraste.coincide === true ? "Vídeo y Wyscout coinciden" : contraste.coincide === false ? "Vídeo y Wyscout no coinciden: mirar desde dónde centra" : "Vídeo y Wyscout"}
                      </Pastilla>
                      <Link
                        href={colectivo.id ? `/scout-rival-collective?rival=${encodeURIComponent(colectivo.id)}` : "/scout-rival-collective"}
                        className="text-[12px] text-[var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        Ver el análisis →
                      </Link>
                    </p>
                  )}
                </div>
  );

  return (
    <div className="space-y-5">
      {/* 27/12/2026 (fútbol y análisis): quién lanza, quién remata y nuestras marcas, lo primero de la pantalla; las barras de Wyscout, debajo. */}
      {esperaQuien && lado !== "defensivo" && (
        <div
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"
          role="status"
          aria-busy="true"
          aria-label="Cargando quién lo lanza y quién remata"
        >
          <div className="h-4 w-48 animate-pulse rounded bg-white/10" />
          <div className="mt-3 h-16 animate-pulse rounded bg-white/[0.06]" />
        </div>
      )}

      {salenQuien && lado !== "defensivo" && (
        <Panel
          title={sacan.length > 0 && filasRemata.length > 0 ? "Quién lo lanza y quién remata" : sacan.length > 0 ? "Quién lo lanza" : "Quién remata"}
          subtitle={`${lanzaDeWyscout ? "Lanzan: Wyscout, estimado (≈) con lanzamientos por 90 × minutos" : "Lanzan: etiquetas de la plantilla"}. Rematan: etiquetas de Ficha del rival${conRemates ? " y remates contados en nuestras hojas de ABP" : ""}${conRematesCorner ? "; remates de córner, Opta (los de «Cómo marca de córner»)" : ""}${titulares ? ", cruzados con su once probable" : ""}.`}
          icon={BarChart3}
        >
          {/*
          | 17/12/2026 (2.ª vuelta del estilo común, fútbol): un titular de una
          | línea con la cifra antes de «Qué hacemos»: quién lanza y cuántos.
          */}
          {/*
          | 28/12/2026 (análisis): antes de la tabla, un bloque visual con las tres
          | cifras de su córner, cada una con su base y su referencia.
          */}
          {(() => {
            const cornersFila = abpOf?.filas.find((f) => f.nombre === "Córners");
            const conRemateFila = abpOf?.filas.find((f) => f.nombre === "Córners con remate %");
            const golesCorner = golesOpta ? golesOpta.aFavor.corner : null;
            const piezas = [
              cornersFila && (
                <Heroe
                  key="c"
                  etiqueta="Córners a favor por partido"
                  valor={cifra1(cornersFila.valor, cornersFila.unidad)}
                  pie={`mediana ${cifra1(cornersFila.mediana, cornersFila.unidad)}${cornersFila.partidos ? ` · ${Math.round(cornersFila.valor * cornersFila.partidos)} en ${cornersFila.partidos} partidos` : ""} · Wyscout`}
                />
              ),
              golesCorner != null && golesOpta && golesOpta.corners > 0 && (
                <Heroe
                  key="g"
                  etiqueta="Goles de córner"
                  valor={golesCorner}
                  delta={golesCorner < 10 ? <Pastilla color={ESTADO.neutro} titulo="Menos de 10 goles: tendencia, no patrón">tendencia</Pastilla> : undefined}
                  pie={`en ${golesOpta.corners} córners · ${golesOpta.partidos} partidos · Opta`}
                />
              ),
              conRemateFila?.base && (
                <Heroe
                  key="r"
                  etiqueta="Córners con remate"
                  valor={`${Math.round(conRemateFila.base.arriba)} de ${Math.round(conRemateFila.base.abajo)}`}
                  pie={`${cifra1(conRemateFila.valor, conRemateFila.unidad)} · mediana ${cifra1(conRemateFila.mediana, conRemateFila.unidad)} · Wyscout`}
                />
              ),
            ].filter(Boolean);
            return piezas.length >= 2 ? <div className="mb-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">{piezas}</div> : null;
          })()}
          {(() => {
            const primero = lanzaDeWyscout ? [...porLanzador].sort((a, b) => b.corner - a.corner)[0] : undefined;
            const total = totalEquipo("Córners");

            return primero && primero.corner > 0 ? (
              <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold leading-snug text-white sm:text-lg">
                <span className="min-w-0">
                  {primero.nombre} lanza <span className="font-mono tabular-nums">≈ {primero.corner}</span>
                  {total ? (
                    <>
                      {" "}
                      de sus <span className="font-mono tabular-nums">{total}</span> córners
                    </>
                  ) : (
                    " córners"
                  )}
                </span>
                {esAusente(primero.nombre) && (
                  <Pastilla color={ESTADO.medio} titulo="Opta: minutos de cada partido de su equipo">
                    {sinJugarTxt}
                  </Pastilla>
                )}
              </p>
            ) : null;
          })()}
          {/* Qué hacemos primero (11/11/2026, marketing): la consigna antes que las listas. */}
          {consigna && (
            <div className="mb-3 border-b border-white/10 pb-3 text-sm text-white/85">
              <b className="text-white">Qué hacemos</b>
              <ol className="mt-1.5 space-y-1.5">
                {parejasMarca.length > 0 && (
                  <li className="flex gap-2">
                    <span className="w-4 shrink-0 font-semibold tabular-nums text-[#C8A96B]">1.</span>
                    <span className="min-w-0">
                      Marcas en el córner:
                      {/* 28/12/2026 (análisis y marketing): una tarjeta por marca en dos líneas (pareja arriba, su motivo debajo); a 390 px salían tres columnas estrechas. */}
                      <span className="mt-1 grid min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                        {parejasMarca.map((par) => (
                          <span
                            key={`${par.nuestro}-${par.suyo}`}
                            className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[13px]"
                          >
                            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                              <b className="font-semibold text-white">{par.nuestro}</b>
                              <span aria-label="marca a" className="text-white/45">→</span>
                              <span className="font-semibold text-white/90">{par.suyo}</span>
                            </span>
                            {par.motivo && <span className="min-w-0 break-words font-mono text-[11px] tabular-nums text-white/60">{par.motivo}</span>}
                          </span>
                        ))}
                      </span>
                    </span>
                  </li>
                )}
                {accionesConsigna.map((accion, i) => (
                  <li key={accion} className="flex gap-2">
                    <span className="w-4 shrink-0 font-semibold tabular-nums text-[#C8A96B]">{i + (parejasMarca.length > 0 ? 2 : 1)}.</span>
                    <span className="min-w-0">{accion}.</span>
                  </li>
                ))}
              </ol>
              <span className="mt-2 flex items-center gap-1.5 text-[12px] text-white/55">
                <Link href="/abp-pizarra" className="font-semibold text-[#C8A96B] hover:underline">
                  Llevarlo a la pizarra de balón parado →
                </Link>
                {/* La nota de cómo se proponen las marcas, al ⓘ (17/12/2026, 2.ª vuelta). */}
                {marcas && <InfoTip etiqueta="Cómo se proponen las marcas">Propuesta de marcas con nuestro once de la pizarra táctica, la misma de «Quién marca a quién»: su más peligroso por arriba, para nuestro mejor.</InfoTip>}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {sacan.length > 0 && (
              <div className="min-w-0 overflow-x-auto">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Lanzan</p>
                {lanzaDeWyscout ? (
                  <>
                    {/* Una fila por lanzador (11/11/2026, marketing), con el «≈» de la estimación. */}
                    <table className="mt-1 w-full text-sm text-white/85">
                      <thead>
                        <tr className="text-left text-[11px] text-white/50">
                          <th className="py-0.5 pr-2 font-semibold">Jugador</th>
                          {/* 20/11/2026 (jueces, ronda 4): la base en la cabecera, de cuántos del equipo salen. */}
                          <th className="py-0.5 pr-2 text-right font-semibold">Córners ≈{totalEquipo("Córners") ? ` · de ${totalEquipo("Córners")}` : ""}</th>
                          <th className="py-0.5 pr-2 text-right font-semibold">Faltas ≈{totalEquipo("Faltas lanzadas") ? ` · de ${totalEquipo("Faltas lanzadas")}` : ""}</th>
                          <th className="py-0.5 text-right font-semibold">Partidos suyos</th>
                        </tr>
                      </thead>
                      <tbody>
                        {porLanzador.map((uno) => (
                          <tr key={uno.nombre} className="border-t border-white/[0.06]">
                            <td className="py-1 pr-2">
                              <Link href={fichaYClips(uno.nombre)} title={`${uno.nombre}: su ficha y sus vídeos`} className="hover:underline">
                                {uno.nombre}
                              </Link>
                              {esAusente(uno.nombre) && (
                                <span className="ml-1 inline-flex max-w-full align-middle">
                                  <Pastilla color={ESTADO.medio} titulo="Opta: minutos de cada partido de su equipo">{sinJugarTxt}</Pastilla>
                                </span>
                              )}
                            </td>
                            <td className="py-1 pr-2 text-right tabular-nums">{uno.corner > 0 ? `≈${uno.corner}` : ""}</td>
                            <td className="py-1 pr-2 text-right tabular-nums">{uno.falta > 0 ? `≈${uno.falta}` : ""}</td>
                            <td className="py-1 text-right tabular-nums">{uno.partidos}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-white/50">
                      ≈ estimado
                      <InfoTip etiqueta="Cómo se estima">Lanzamientos por 90 × minutos (Wyscout). «Partidos suyos» son los que ha jugado cada uno; por eso no coinciden entre lanzadores.</InfoTip>
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-white/85">{sacan.map((uno) => uno.nombre).join(", ")}</p>
                )}
              </div>
            )}

            {filasRemata.length > 0 && (
              <div className="min-w-0 overflow-x-auto">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Rematan</p>
                {/* Sin remates contados, la columna no sale (11/11/2026, fútbol): lo que no tiene dato no se nombra. */}
                <table className="mt-1 w-full text-sm text-white/85">
                  <thead>
                    <tr className="text-left text-[11px] text-white/50">
                      <th className="py-0.5 pr-2 font-semibold">Jugador</th>
                      <th className="py-0.5 pr-2 text-right font-semibold">Altura</th>
                      {conAereos && <th className="py-0.5 pr-2 text-right font-semibold">Aéreos ganados</th>}
                      {conRematesCorner && <th className="py-0.5 pr-2 text-right font-semibold">Remates de córner</th>}
                      {conRemates && <th className="py-0.5 text-right font-semibold">Remates ABP</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filasRemata.map((uno) => (
                      <tr key={uno.clave} className="border-t border-white/[0.06]">
                        <td className="py-1 pr-2">
                          {uno.dorsal && <span className="mr-1 tabular-nums text-white/55">{uno.dorsal}</span>}
                          <Link href={fichaYClips(uno.nombre)} title={`${uno.nombre}: su ficha y sus vídeos`} className="hover:underline">
                            {uno.nombre}
                          </Link>
                          {uno.fuera && <span className="ml-1 text-[11px] text-white/50">fuera del once</span>}
                        </td>
                        <td className="py-1 pr-2 text-right tabular-nums">{uno.altura ? `${uno.altura} cm${uno.alturaHoja ? ` · hoja ${uno.alturaHoja}` : ""}` : ""}</td>
                        {conAereos && (
                          <td className="py-1 pr-2 text-right tabular-nums">
                            {uno.aereoPct != null ? `${Math.round(uno.aereoPct)} %` : ""}
                            {/* «67 % · 8 de 12 duelos», sin paréntesis (27/11/2026, ronda 9); con menos de 15, tendencia. */}
                            {uno.aereoPct != null && uno.duelos ? (
                              <span className="ml-1 text-[12px] text-white/55">
                                · {Math.round((uno.aereoPct * uno.duelos) / 100)} de {Math.round(uno.duelos)}
                                {uno.duelos < POCOS_CASOS ? " · tendencia" : ""}
                              </span>
                            ) : null}
                          </td>
                        )}
                        {conRematesCorner && <td className="py-1 pr-2 text-right font-mono tabular-nums">{remCornerDe(uno.nombre) > 0 ? remCornerDe(uno.nombre) : ""}</td>}
                        {conRemates && <td className="py-1 text-right tabular-nums">{uno.remates > 0 ? uno.remates : ""}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Panel>
      )}

      {aspectos.length > 0 && (
        <Panel
          title={ambito === "area" ? "Sus centros laterales, los que hace y los que recibe, según Wyscout" : "Su balón parado según Wyscout"}
          /* Una línea (11/11/2026): el método, plegado en «Cómo se cuenta». */
          /* Con la fecha de su último partido incluido (16/11/2026, segunda vuelta): el sello de la cabecera dice cuándo se bajó, no hasta dónde llega. */
          subtitle={`${equipo}${partidosWy != null ? `: ${partidosWy} partidos de Wyscout${diaCorto(datos?.hasta) ? `, hasta el del ${diaCorto(datos?.hasta)}` : ""}` : ""} frente a los ${nEquipos} equipos de la liga${nEquipos === 20 ? ", el Castilla incluido" : ""}.`}
          icon={BarChart3}
        >
          {/* Lo que hacemos, en el primer pliegue (11/11/2026, marketing): encima de la tabla y de los goles. */}
          {ofensiva.length > 0 && lado !== "ofensivo" && (
            <div className="mb-4 space-y-2 border-b border-white/10 pb-3 text-sm text-white/85">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Nuestro balón parado · qué hacemos</p>
              {ofensiva.map((o) => (
                <div key={o.frase} className="space-y-0.5">
                  <p className="text-white/70">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">El dato · Wyscout </span>
                    {o.dato.charAt(0).toUpperCase() + o.dato.slice(1)}.
                  </p>
                  <p>
                    <b className="text-white">Qué hacemos: </b>
                    {o.frase.charAt(0).toUpperCase() + o.frase.slice(1)}.
                  </p>
                  <Entrenar>
                    <p>
                      <b className="text-white">Qué entrenamos: </b>
                      {o.tarea}.
                    </p>
                  </Entrenar>
                </div>
              ))}
              <p className="text-[12px] text-white/55">
                La cifra es de Wyscout; la decisión y la tarea son criterio de juego a partir de ella.{" "}
                <Link href="/abp-pizarra" className="font-semibold text-[#C8A96B] hover:underline">
                  Preparar las rutinas en la pizarra de balón parado →
                </Link>{" "}
                {/* La tarea, también al microciclo (16/11/2026, análisis). */}
                <Link href="/abp-microciclo" className="font-semibold text-[#C8A96B] hover:underline">
                  Meter la tarea en el microciclo de ABP →
                </Link>
              </p>
            </div>
          )}

          {/* El mapa y su conclusión, lo primero (05/12/2026, jueces de análisis): antes se abría con dos tarjetas de texto. */}
          {mapaCentros}

          {centros && centros.bloques.length > 0 && (
            /*
            | Arriba del todo (30/10/2026): la acción antes que las cifras.
            | 11/11/2026: cada bloque con la cifra una vez, la decisión en la
            | misma frase y «Qué entrenamos» con objetivo.
            */
            <div className="mb-4 space-y-3 border-b border-white/10 pb-3 text-sm text-white/85">
              {/* Con el mapa debajo, un solo titular: el del mapa, con esta base (17/11/2026, ronda 19, jueces de fútbol). */}
              {centros.titular && !mapaCentros && <p className="text-base font-semibold text-white md:text-lg">{centros.titular}</p>}
              {/* 20/11/2026 (jueces, ronda 5): «Qué hacemos» de los centros encima del mapa de dos ejes. */}
              {/* Dos columnas, cada una con su rótulo (05/12/2026, jueces de análisis): «cuando nos centran» y «cuando les centramos» se leían al revés. */}
              <div className={`grid gap-3 ${centros.bloques.length > 1 ? "md:grid-cols-2" : ""}`}>
                {centros.bloques.map((b) => (
                  <div key={b.rotulo} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                    {pintaBloque(b)}
                  </div>
                ))}
              </div>
              {/* La nota de la base, en el ⓘ de cada «Qué hacemos» (17/12/2026, 2.ª vuelta). */}
            </div>
          )}


          {defensaCorner && lado !== "ofensivo" && (
            <p className="mb-4 border-b border-white/10 pb-3 text-sm text-white/85">
              <b className="text-white">Cómo defiende el córner: </b>
              {defensaCorner.tipo === "zonal" ? "en zona" : defensaCorner.tipo === "hombre" ? "al hombre" : "mixto"}
              {defensaCorner.enZona ? `, con ${defensaCorner.enZona} en zona` : ""}
              <span className="text-[12px] text-white/55">
                {" "}
                (nuestras hojas de ABP, {defensaCorner.acciones} {defensaCorner.acciones === 1 ? "acción" : "acciones"})
              </span>
              .
            </p>
          )}

          {volumen.length > 0 && (
            /*
            | CUÁNTO BALÓN PARADO HAY, ARRIBA (16/11/2026, análisis): córners,
            | faltas y penaltis por partido, los suyos y los que le sacan, contra
            | la mediana de los 20 y con el sentido (▲ le conviene, ▼ no).
            */
            /*
            | 17/12/2026 (estilo visual común, sólo /scout-rival-abp: este bloque
            | es de ambito "abp"): de tabla con texto en verde y rojo a barras
            | frente a su mediana (raya), la cifra en mono y la lectura con un
            | punto de color y el texto en tinta; la leyenda, al ⓘ.
            */
            <div className="mb-4 border-b border-white/10 pb-3">
              <div className="flex flex-wrap items-center gap-x-2">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">Cuánto balón parado hay · por partido</p>
                <InfoTip etiqueta="Cómo se lee: cuánto balón parado hay">
                  Cada barra es su cifra por partido frente a la mediana de la liga (la raya). ▲ le conviene · ▼ no le conviene: más a favor es mejor para él, más en contra es peor. El punto de color es para nosotros: verde, nos conviene; rojo, no. Con menos de {POCOS_CASOS} casos, tendencia sin flecha. Estos córners por partido son de Wyscout; los de «Volumen o acierto en el córner», de Opta: cada proveedor cuenta sus córners y los partidos que tiene bajados, por eso pueden diferir en una décima.
                </InfoTip>
              </div>
              {/* 28/12/2026 (análisis): «el que menos saca» salía en verde sin decir por qué; la clave del color, a la vista. */}
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: ESTADO.bien }} aria-hidden />
                  bueno para nosotros
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full" style={{ background: ESTADO.mal }} aria-hidden />
                  malo para nosotros
                </span>
              </p>
              <table className="mt-1.5 w-full table-fixed text-sm text-white/85">
                <thead>
                  <tr className="text-left text-[11px] text-white/55">
                    <th className="w-[22%] py-0.5 pr-2 font-semibold sm:w-[24%]" />
                    <th className="py-0.5 pr-2 font-semibold">Los suyos (a favor)</th>
                    <th className="py-0.5 font-semibold">Los que le sacan (en contra)</th>
                  </tr>
                </thead>
                <tbody>
                  {volumen.map((v) => (
                    <tr key={v.nombre} className="border-t border-white/[0.06] align-top">
                      <td className="py-1.5 pr-2 text-white/80">{v.nombre}</td>
                      {[v.favor, v.contra].map((fila, i) => {
                        if (!fila) return <td key={i} className="py-1.5 pr-2" />;

                        /*
                        | MUESTRA CORTA (16/11/2026, segunda vuelta): «1 penalti en 12» salía
                        | con ▲ como una fortaleza. Con menos de 15 casos en la temporada,
                        | sin flecha ni color y rotulado «tendencia».
                        */
                        const { corta, lee } = leeVolumen(fila, i === 0 ? "favor" : "contra", v.nombre);
                        const total = v.nombre === "Penaltis" && !corta && fila.partidos ? Math.round(fila.valor * fila.partidos) : null;

                        return (
                          <td key={i} className="py-1.5 pr-2">
                            {/* 01/12/2026 (S23): cifra grande y la mediana debajo en el móvil; en línea desde sm. */}
                            <span className="font-mono text-base font-bold tabular-nums text-white sm:text-sm">{cifra1(fila.valor, fila.unidad)}</span>
                            {total != null && (
                              <span className="ml-1 font-mono text-[11px] tabular-nums text-white/55">
                                ({total} en {fila.partidos})
                              </span>
                            )}
                            <span className="block font-mono text-[11px] tabular-nums text-white/55 sm:ml-1.5 sm:inline">mediana {cifra1(fila.mediana, fila.unidad)}</span>
                            {/* La barra frente a su mediana (la raya, en el centro de la escala: hasta 2 × mediana). */}
                            {fila.mediana != null && fila.mediana > 0 && (
                              <span className="relative mt-1 block h-1.5 w-full max-w-[220px] rounded-full bg-white/[0.06]" aria-hidden>
                                <span
                                  className="absolute inset-y-0 left-0 rounded-full"
                                  style={{ width: `${Math.min(100, (fila.valor / (fila.mediana * 2)) * 100)}%`, background: lee.bueno === true ? ESTADO.mal : lee.bueno === false ? ESTADO.bien : ESTADO.neutro }}
                                />
                                <span className="absolute -inset-y-0.5 left-1/2 w-px bg-white/60" />
                              </span>
                            )}
                            <span className="mt-0.5 flex items-start gap-1.5 text-[11px] text-white/75">
                              {/* 20/11/2026 (ronda 4): el color, para nosotros (lo que le conviene a él, nos perjudica); 17/12/2026: en el punto, no en el texto. */}
                              {lee.bueno !== null && <span className="mt-1 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: lee.bueno ? ESTADO.mal : ESTADO.bien }} aria-hidden />}
                              <span className="min-w-0">
                                {lee.bueno === true ? "▲ " : lee.bueno === false ? "▼ " : ""}
                                {lee.texto}
                              </span>
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* La leyenda ▲/▼ pasó al ⓘ del rótulo (17/12/2026). */}
            </div>
          )}

          {/* 27/12/2026 (fútbol): la leyenda de las barras, que iba a la vista, pasa al ⓘ de «Cómo se cuenta». */}
          <ComoSeCuenta
            ambito={ambito}
            extra={`${ambito === "abp" ? "La flecha dice si a él le conviene; el color, si nos conviene a nosotros: verde, sí; rojo, no." : ""}${hayEstilo ? " Sin flecha: cifra de estilo, ni buena ni mala por sí misma; el puesto va de más a menos." : ""}`.trim() || undefined}
          />

          <div className={`grid grid-cols-1 gap-5 ${aspectosVisibles.length > 1 ? "md:grid-cols-2" : "md:max-w-xl"}`}>
            {aspectosVisibles.map((aspecto) => (
              <div key={aspecto.clave} className="min-w-0">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">
                  {/* Quién centra a quién, en el rótulo (16/11/2026, ronda 18, análisis): los dos bloques se leían al revés. */}
                  {ambito === "area" && aspecto.clave === "centrosOf" && <span className="text-[#C8A96B]">{"Cuando nos centran · "}</span>}
                  {ambito === "area" && aspecto.clave === "centrosDef" && <span className="text-[#C8A96B]">{"Cuando les centramos · "}</span>}
                  {/* 19/11/2026 (fútbol): en ABP del rival, «Balón parado a favor» se leía como el nuestro: es el SUYO. */}
                  {ambito === "abp" ? aspecto.aspecto.replace(/^Balón parado/, "Su balón parado") : aspecto.aspecto}
                  {aspecto.filas[0]?.partidos != null && aspecto.filas[0].partidos < 10 && (
                    <span className="ml-2 font-normal normal-case tracking-normal italic text-white/45">
                      tendencia, {aspecto.filas[0].partidos} partidos
                    </span>
                  )}
                </h3>

                {/* 20/11/2026 (ronda 5): el «Qué hacemos» de cada bloque subió encima del mapa. */}
                <ul className="mt-2 space-y-2">
                  {aspecto.filas.filter(enTarjeta).map(orientada).map((fila) => {
                    const lee = lectura(fila.percentil, nEquipos, fila.mejorAlto, fila);
                    const tendencia = esTendencia(fila);
                    /* En tendencia, sin flecha ni color (11/11/2026, análisis). */
                    const bueno = tendencia ? null : lee.bueno;

                    return (
                      <li
                        key={fila.nombre}
                        className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                      >
                        <span className="min-w-0 text-sm text-white/80">{rotuloDe(fila)}</span>

                        <span className="text-sm font-semibold tabular-nums text-white">
                          {cifra1(fila.valor, fila.unidad)}
                          {/* La unidad también en balón parado: «5,4 por partido» (30/10/2026). */}
                          {fila.unidad !== "porcentaje" && (
                            <span className="ml-1 text-xs font-normal text-white/55">
                              por partido
                              {/* La base de cada barra (16/11/2026, jueces de fútbol): «208 en 12 partidos». */}
                              {fila.partidos ? ` · ${Math.round(fila.valor * fila.partidos)} en ${fila.partidos} ${fila.partidos === 1 ? "partido" : "partidos"}` : ""}
                            </span>
                          )}
                          {/* La base (partidos) va una vez, en el subtítulo (30/10/2026); aquí sólo si esta fila tiene otra. */}
                          {fila.partidos != null && fila.partidos !== aspecto.filas[0]?.partidos && (
                            <span className="ml-2 text-xs font-normal text-white/55">
                              en {fila.partidos} {fila.partidos === 1 ? "partido" : "partidos"}
                            </span>
                          )}
                          {fila.unidad === "porcentaje" && fila.base && (
                            <span className="ml-2 text-xs font-normal text-white/55">
                              {Math.round(fila.base.arriba)} de {Math.round(fila.base.abajo)}
                            </span>
                          )}
                          {(fila.minimo == null || fila.maximo == null) && (
                            <span className="ml-2 text-xs font-normal text-white/45">
                              mediana {cifra1(fila.mediana, fila.unidad)}
                            </span>
                          )}
                        </span>

                        <BarraLiga
                          fila={fila}
                          de={ambito === "area" ? nEquipos : undefined}
                          color={ambito === "abp" ? COLOR_NOS(bueno === null ? null : !bueno) : undefined}
                        />

                        <span
                          className="w-full text-[12px]"
                          style={{
                            color:
                              ambito === "abp"
                                ? bueno === null
                                  ? undefined
                                  : COLOR_NOS(!bueno)
                                : bueno === true
                                  ? "var(--rmcf-rate-good, #15803D)"
                                  : bueno === false
                                    ? "var(--rmcf-rate-low, #DC2626)"
                                    : undefined,
                          }}
                        >
                          {bueno === true ? "▲ " : bueno === false ? "▼ " : ""}
                          {lee.texto}
                          {tendencia && fila.base ? ` · tendencia: sólo ${Math.round(fila.base.arriba)} casos` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {/* Lo del otro lado, a un toque (27/11/2026, ronda 9): cada pestaña lee un solo lado. */}
          {porLado && onCambiaLado && (
            <button
              type="button"
              onClick={() => onCambiaLado(lado === "ofensivo" ? "defensivo" : "ofensivo")}
              className="mt-3 text-[13px] font-semibold text-[var(--rmcf-gold-ink,#C8A96B)] hover:underline"
            >
              {lado === "ofensivo"
                ? "Lo que concede a balón parado y qué hacemos con nuestro córner: en «Su defensa» →"
                : "Su balón parado a favor, quién lo lanza y quién remata: en «Su ataque» →"}
            </button>
          )}
        </Panel>
      )}

      {/*
        UNA SOLA COPIA (28/11/2026, los tres jueces): en Área del rival el
        bloque de goles a balón parado salía entero, igual que en ABP del
        rival. Aquí, una línea con la cifra y el enlace; el bloque, en ABP.
      */}
      {ambito === "area" && hayGoles && (golesOpta ?? goles) && (() => {
        const favor = golesOpta ? golesOpta.aFavor : goles!.aFavor;
        const contra = golesOpta ? golesOpta.enContra : goles!.enContra;
        return (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] leading-snug text-white/75">
            <b className="font-semibold text-white">A balón parado:</b>{" "}
            {favor.goles > 0 ? `${favor.abp} de sus ${favor.goles} goles` : `${favor.abp} goles a favor`}
            {" · "}
            {contra.goles > 0 ? `${contra.abp} de los ${contra.goles} que encaja` : `${contra.abp} en contra`}
            {golesOpta ? ` (Opta, ${golesOpta.partidos} ${golesOpta.partidos === 1 ? "partido" : "partidos"})` : ""}.{" "}
            <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(equipo)}`} className="font-semibold hover:underline" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>
              Cómo y de qué, en Su balón parado ›
            </Link>
          </p>
        );
      })()}

      {ambito !== "area" && hayGoles && golesOpta && (
        <Panel
          title="Goles a balón parado esta temporada"
          subtitle="De Opta: cada gol, clasificado por la jugada de la que nace. Es dato, no estimación"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {([
              ["Los que marca", golesOpta.aFavor, true, filaBeSoccer?.favor, golesOpta.grupo.aFavor],
              ["Los que encaja", golesOpta.enContra, false, filaBeSoccer?.contra, golesOpta.grupo.enContra],
            ] as const).map(([titulo, g, aFavor, deBeSoccer, grupo]) => {
              const cuota = g.goles ? g.abp / g.goles : 0;
              const jugada = Math.max(0, g.goles - g.abp);
              const tramos = ORIGEN_GOL.map((o) => ({ ...o, n: g[o.clave], nombre: !aFavor && o.clave === "resto" ? "Falta indirecta o banda" : o.nombre })).filter((o) => o.n > 0);
              const acento = aFavor ? "#C8A96B" : "#D2553D"; /* Revisión 24/11/2026: coral más oscuro, que se lea también en modo día. */
              return (
              <div key={titulo} className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4">
                <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl" style={{ background: acento, opacity: 0.14 }} />
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{titulo}</p>

                <div className="mt-1 flex items-end gap-3">
                  <p className="text-5xl font-black leading-none tabular-nums text-white">{g.abp}</p>
                  <div className="pb-0.5 text-[12px] leading-tight text-white/55">
                    <p>
                      de <span className="font-semibold text-white/80">{g.goles}</span> goles · <span className="font-semibold" style={{ color: acento }}>{Math.round(cuota * 100)} %</span> a balón parado
                    </p>
                    <p>
                      en {golesOpta.partidos} {golesOpta.partidos === 1 ? "partido" : "partidos"} de Opta
                      {grupo.cuotaGrupo != null && <> · media del grupo {Math.round(grupo.cuotaGrupo * 100)} %</>}
                    </p>
                  </div>
                </div>

                {/* Todos sus goles en una barra: cada color, un origen; lo gris, en jugada. */}
                {g.goles > 0 && (
                  <div className="mt-3">
                    <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`${g.abp} de ${g.goles} goles a balón parado`}>
                      {tramos.map((t) => (
                        <div key={t.clave} title={`${t.nombre}: ${t.n}`} style={{ width: `${(t.n / g.goles) * 100}%`, background: t.color }} className="h-full border-r border-black/30 last:border-r-0" />
                      ))}
                      {jugada > 0 && <div title={`En jugada: ${jugada}`} style={{ width: `${(jugada / g.goles) * 100}%` }} className="h-full bg-white/15" />}
                    </div>
                    {grupo.cuotaGrupo != null && (
                      <div className="relative h-3">
                        <div className="absolute top-0 h-2 w-px bg-white/60" style={{ left: `${Math.min(100, grupo.cuotaGrupo * 100)}%` }} />
                        <span className="absolute top-1 -translate-x-1/2 text-[11px] uppercase tracking-wider text-white/45" style={{ left: `${Math.min(92, Math.max(8, grupo.cuotaGrupo * 100))}%` }}>media</span>
                      </div>
                    )}
                  </div>
                )}

                {grupo.equipos > 1 && g.abp > 0 && (
                  <p className="mt-2 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: `${acento}66`, color: acento }}>
                    {/* 28/11/2026 (jueces de fútbol): con la cifra por partido delante, «50 %» y «14.º de 20» no parecen contradecirse (uno es la cuota; el otro, el volumen). */}
                    {golesOpta.partidos > 0 && `${(g.abp / golesOpta.partidos).toFixed(1).replace(".", ",")} por partido · `}
                    {grupo.puesto}.º de {grupo.equipos} que más {aFavor ? "marca" : "encaja"} a balón parado por partido
                  </p>
                )}

                {filaBeSoccer && deBeSoccer != null && (filaBeSoccer.jugados !== golesOpta.partidos || deBeSoccer !== g.goles) && (
                  <p className="mt-0.5 text-[12px] text-white/55">
                    En BeSoccer van {deBeSoccer} en {filaBeSoccer.jugados} {filaBeSoccer.jugados === 1 ? "partido" : "partidos"}, la cuenta de Ficha del rival.
                  </p>
                )}

                {g.abp > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
                    {tramos.map((t) => (
                      <li key={t.clave} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-white/80">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
                        {t.nombre}
                        <span className="font-bold tabular-nums text-white">{t.n}</span>
                      </li>
                    ))}
                    {jugada > 0 && (
                      <li className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-white/50">
                        <span className="h-2.5 w-2.5 rounded-full bg-white/25" />
                        En jugada <span className="font-bold tabular-nums">{jugada}</span>
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="mt-2 text-[12px] text-white/60">Ninguno a balón parado: todos en jugada{g.goles ? "" : " (no ha encajado)"}.</p>
                )}
              </div>
              );
            })}
          </div>
          {conTendencia && (
            <p className="mt-2 text-[12px] italic text-white/55">
              Con menos de 10 goles a balón parado, es una tendencia: no se lee como fortaleza ni como carencia.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
            <EnlacesDelRival equipo={equipo} incluye={["goles", "encaja"]} />
            <Link
              href="/abp-microciclo"
              className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white max-sm:min-h-11"
            >
              Plan de ABP de la semana →
            </Link>
          </div>
        </Panel>
      )}

      {/* Respaldo: el equipo no está en Opta (o aún no ha llegado): la cuenta de Wyscout con su estimación. */}
      {ambito !== "area" && hayGoles && !golesOpta && goles && (
        <Panel
          title="Goles a balón parado esta temporada"
          subtitle="Los goles y los penaltis son dato del marcador; el reparto entre córner y falta es una estimación calibrada con Opta"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {([
              ["Los que marca", goles.aFavor, filaBeSoccer?.favor],
              ["Los que encaja", goles.enContra, filaBeSoccer?.contra],
            ] as const).map(([titulo, g, deBeSoccer]) => (
              <div key={titulo} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{titulo}</p>

                <p className="mt-1 text-2xl font-black tabular-nums text-white">
                  {g.abp}
                  <span className="ml-2 text-sm font-normal text-white/45">
                    de {g.goles} goles en {g.partidos} partidos de Wyscout
                  </span>
                </p>

                {/* La otra base, dicha (11/11/2026, fútbol): «en BeSoccer van 16 en 11». */}
                {filaBeSoccer && deBeSoccer != null && (filaBeSoccer.jugados !== g.partidos || deBeSoccer !== g.goles) && (
                  <p className="mt-0.5 text-[12px] text-white/55">
                    En BeSoccer van {deBeSoccer} en {filaBeSoccer.jugados} {filaBeSoccer.jugados === 1 ? "partido" : "partidos"}, la cuenta de Ficha del rival.
                  </p>
                )}

                {/* 11/11/2026 (análisis): penalti (dato) y córner o falta (estimado), en líneas separadas. */}
                {g.hayOrigen && g.abp > 0 && (
                  <ul className="mt-1 space-y-0.5 text-[12px] text-white/60">
                    {g.penalti > 0 && <li>De penalti: {g.penalti} · dato</li>}
                    {g.corner > 0 && <li>De córner: {g.corner} · estimado</li>}
                    {g.falta > 0 && <li>De falta: {g.falta} · estimado</li>}
                  </ul>
                )}
              </div>
            ))}
          </div>
          {/* Una sola vez, debajo de los dos (11/11/2026, análisis y marketing). */}
          {conTendencia && (
            <p className="mt-2 text-[12px] italic text-white/55">
              Con menos de 10 goles a balón parado, es una tendencia: no se lee como fortaleza ni como carencia.
            </p>
          )}
          {/* 20/11/2026 (jueces, ronda 5): de los goles, a su vídeo y al plan de ABP de la semana. */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
            <EnlacesDelRival equipo={equipo} incluye={["goles", "encaja"]} />
            <Link
              href="/abp-microciclo"
              className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white max-sm:min-h-11"
            >
              Plan de ABP de la semana →
            </Link>
          </div>
        </Panel>
      )}
    </div>
  );
}

export default AbpWyscoutRival;
