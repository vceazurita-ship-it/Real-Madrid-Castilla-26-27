"use client";

/*
|--------------------------------------------------------------------------
| LA RADIOGRAFÍA DEL ONCE PROBABLE (17/11/2026, ronda 21, jueces de análisis)
|--------------------------------------------------------------------------
|
| Scout individual abría con listas (la del canal, el selector repetido) y sin
| un resumen por jugador. Arriba va ahora la conclusión: el titular («6 clips
| de 6 titulares probables») y, por cada titular del once probable —el mismo
| que Plantillas rivales y Duelos: el marcado, o su último once de BeSoccer—,
| su mejor y su peor cifra de Wyscout contra los de su puesto en una pista de
| percentil (la raya, la mediana), cuántos clips suyos hay en el canal y en
| Hudl, y contra quién se le compara si no es su puesto de la hoja. Pinchar
| el nombre baja a su tarjeta.
*/

import Link from "next/link";
import { useMemo, useState } from "react";

import { VideosDelRival } from "@/components/portada/VideosDelRival";
import { ClipsHudlJugador, useCuentaHudl } from "@/components/rivals/ClipsDeHudl";
import { EXPLOTABLE, LINEAS, PELIGRO, anclaDe, rangoDePuesto } from "@/components/rivals/VideosDelCanal";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { esEtiquetaDebil, etiquetaEnCaseta, type JugadorPlantilla, type RasgoCorto } from "@/lib/rivals/youtube-listas";
import { LEYENDA_JERARQUIA, MINUTOS_TENDENCIA, jerarquiaDelOnce } from "@/lib/rivals/metricas-del-puesto";
import { dibujoDeCampo } from "@/lib/rivals/campograma-motor";
import { dibujoDeLasClaves, lineasDelDibujo, puestoDelBloque } from "@/lib/rivals/colocacion-once";

const CORTO = ["POR", "DEF", "MED", "DEL", ""] as const;

const capital = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** Frases con comas dentro: «A (…); B (…) y C (…)». */
const lista = (frases: string[]) => (frases.length < 2 ? frases.join("") : `${frases.slice(0, -1).join("; ")} y ${frases[frases.length - 1]}`);

/*
| La escala de las pistas, una vez por línea (27/12/2026, análisis): las bolas
| no decían dónde está el 0, el 50 y el 100.
*/
function EscalaPista() {
  return (
    <span className="relative mb-0.5 ml-10 block h-3.5 font-mono text-[10px] tabular-nums text-white/50" aria-hidden>
      <span className="absolute left-0">P0</span>
      <span className="absolute left-1/2 -translate-x-1/2">P50 · mediana</span>
      <span className="absolute right-0">P100</span>
    </span>
  );
}

/*
| 28/12/2026 (análisis): un percentil medio no es explotable. Teto Martín salía
| en verde con remates en P34: su cifra más baja, pero en la media. El verde
| sólo con P30 o menos; por encima, su cifra más baja va en gris.
*/
const TECHO_EXPLOTABLE = 30;
const GRIS = "rgb(148 163 184)";
const colorFlojo = (r: RasgoCorto) => (r.percentil <= TECHO_EXPLOTABLE ? EXPLOTABLE : GRIS);

/** «10 de 20» de un porcentaje con sus intentos (la base lo trae como «10 de 20 intentos»). */
const deIntentos = (r: RasgoCorto) => /(\d+ de \d+) intentos/.exec(r.base)?.[1] ?? "";

/** Sin percentil ni cifra de Opta: va a la línea final «También en su once». */
const sinFila = (j: JugadorPlantilla) => !j.rasgos?.some((r) => r.signo === "▲" || r.signo === "▼") && !j.cifraOpta;

/** El ancla de su fila en la radiografía (la de su tarjeta de cortes es `anclaDe`). */
const anclaFila = (nombre: string) => `fila-${anclaDe(nombre)}`;

/** La pista de percentil: 0 a la izquierda, 100 a la derecha, la mediana en medio. */
function Pista({ fuerte, flojo }: { fuerte?: RasgoCorto; flojo?: RasgoCorto }) {
  return (
    <span className="relative my-1.5 block h-2 w-full rounded-full bg-white/10" aria-hidden>
      <span className="absolute -top-1 bottom-[-4px] left-1/2 w-px bg-white/45" />
      {flojo && (
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_rgb(0_0_0_/_0.35)]"
          style={{ left: `${Math.max(2, Math.min(98, flojo.percentil))}%`, background: colorFlojo(flojo) }}
        />
      )}
      {fuerte && (
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_rgb(0_0_0_/_0.35)]"
          style={{ left: `${Math.max(2, Math.min(98, fuerte.percentil))}%`, background: PELIGRO }}
        />
      )}
    </span>
  );
}

/*
| MIENTRAS CONTESTAN EL ONCE Y WYSCOUT (28/12/2026, ronda 3, los tres jueces):
| la radiografía se pintaba antes de los perfiles de Wyscout, con otro dibujo
| (Mascaró y una línea de cuatro en el ordenador; tres centrales en el móvil) y
| titulares «sin minutos para el percentil» que sí los tenían. Ahora, hasta que
| contestan el once marcado, rivals:informe y los perfiles (con dato o con
| fallo), este esqueleto de 11 filas con el alto de las de verdad.
*/
export function RadiografiaEsqueleto({ equipo, className = "" }: { equipo: string; className?: string }) {
  return (
    <div role="region" aria-busy="true" className={`min-w-0 ${className}`} aria-label={`Cargando el once probable de ${equipo}`}>
      <Bloque titulo="Su once probable, uno a uno" frase={<span aria-hidden className="block h-5 w-3/4 max-w-full animate-pulse rounded-md bg-white/[0.06] sm:h-6" />}>
        <span aria-hidden className="block h-6 w-2/3 max-w-full animate-pulse rounded-full bg-white/[0.04]" />
        <ol className="mt-3 grid min-w-0 grid-cols-1 gap-x-6 lg:grid-cols-2" aria-hidden>
          {Array.from({ length: 11 }, (_, i) => (
            <li key={i} className="h-[136px] min-w-0 border-t border-white/[0.06] py-2 sm:h-[118px]">
              <span className="flex items-center gap-2">
                <span className="h-3 w-8 shrink-0 animate-pulse rounded bg-white/[0.06]" />
                <span className="h-4 w-40 max-w-[60%] animate-pulse rounded bg-white/[0.06]" />
              </span>
              <span className="ml-10 mt-3 block h-2 animate-pulse rounded-full bg-white/[0.06]" />
              <span className="ml-10 mt-2 block h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
              <span className="ml-10 mt-3 flex gap-1.5">
                <span className="h-8 w-20 animate-pulse rounded-full bg-white/[0.04]" />
                <span className="h-8 w-20 animate-pulse rounded-full bg-white/[0.04]" />
              </span>
            </li>
          ))}
        </ol>
      </Bloque>
    </div>
  );
}

export function RadiografiaDelOnce({
  equipo,
  titulares,
  plantilla,
  cortes,
  fuente,
  colocacion,
  perfilesCargados = false,
  className = "",
}: {
  equipo: string;
  titulares: JugadorPlantilla[];
  plantilla: JugadorPlantilla[];
  /** Cortes del canal por jugador (nombre de pantalla); `null` mientras no se sabe. */
  cortes: Record<string, number> | null;
  /** De dónde sale el once: «Once probable marcado en Plantillas rivales». */
  fuente: string;
  /**
   * Dónde cae cada titular en su once (clave → bloque): la misma cuenta del
   * campograma de /rivals (`colocacionDelCampograma` con los titulares). Con
   * ella las filas van por las líneas del dibujo —en un 4-2-3-1, 4 + 2 + 3 + 1—
   * y cada uno con el hueco de su once (18/11/2026, jueces).
   */
  colocacion?: Map<string, string>;
  /**
   * Wyscout ha contestado CON perfiles de este rival (28/12/2026, ronda 3). Sólo
   * entonces se puede decir que alguien «no llega a los minutos del percentil»;
   * sin perfiles, la línea final da nombre, puesto y minutos, sin motivo.
   */
  perfilesCargados?: boolean;
  className?: string;
}) {
  const paraHudl = useMemo(() => plantilla.map((j) => ({ nombres: [j.nombre, j.hoja], dorsal: j.dorsal })), [plantilla]);
  const buscados = useMemo(() => titulares.map((j) => ({ clave: j.hoja ?? j.nombre, nombres: [j.nombre, j.hoja], dorsal: j.dorsal })), [titulares]);
  const hudl = useCuentaHudl(equipo, buscados, paraHudl);

  /*
  | Las líneas del dibujo y el hueco de cada uno: las mismas del campograma y
  | de «El once de un vistazo». Sin colocación, por el puesto de la hoja.
  */
  const grupos = useMemo(() => {
    const porMinutos = (a: JugadorPlantilla, b: JugadorPlantilla) => (b.minutos ?? 0) - (a.minutos ?? 0);
    const claves = titulares.map((j) => (j.clave ? colocacion?.get(j.clave) : undefined)).filter((k): k is string => Boolean(k));

    if (!colocacion || claves.length === 0) {
      return LINEAS.map((titulo, rango) => ({
        titulo,
        jugadores: titulares.filter((j) => rangoDePuesto(j.puesto ?? "") === rango).sort(porMinutos).map((j) => ({ j, codigo: CORTO[rango], hueco: "" })),
      })).filter((g) => g.jugadores.length > 0);
    }

    const dibujo = dibujoDeLasClaves(claves);
    const bloques = dibujoDeCampo(dibujo);
    const lineas = lineasDelDibujo(dibujo);
    const bloqueDe = (j: JugadorPlantilla) => bloques.find((b) => b.key === (j.clave ? colocacion.get(j.clave) : undefined));
    const sueltos = titulares.filter((j) => !bloqueDe(j));

    return [
      ...lineas.map((linea) => ({
        titulo: linea.titulo,
        jugadores: titulares
          .filter((j) => linea.bloques.includes(bloqueDe(j)?.key ?? ""))
          .sort((a, b) => (bloqueDe(a)?.anchorX ?? 0.5) - (bloqueDe(b)?.anchorX ?? 0.5))
          .map((j) => ({ j, codigo: bloqueDe(j)?.code ?? "", hueco: puestoDelBloque(bloqueDe(j)) })),
      })),
      { titulo: "Otros", jugadores: sueltos.map((j) => ({ j, codigo: CORTO[rangoDePuesto(j.puesto ?? "")], hueco: "" })) },
    ].filter((g) => g.jugadores.length > 0);
  }, [titulares, colocacion]);

  const ordenados = useMemo(() => grupos.flatMap((g) => g.jugadores.map((x) => x.j)), [grupos]);
  /* Los clips de Hudl abiertos bajo una fila («▶ Su vídeo» de quien no tiene cortes del canal). */
  const [abierto, setAbierto] = useState<string | null>(null);

  if (!ordenados.length) return null;

  /* El titular de la pantalla (marketing): «6 clips de 6 titulares probables», sin dos cifras que suenen a lo mismo. */
  const conCorte = ordenados.filter((j) => (cortes?.[j.nombre] ?? 0) > 0);
  const clipsDelOnce = conCorte.reduce((s, j) => s + (cortes?.[j.nombre] ?? 0), 0);
  const deOtros = cortes ? Object.values(cortes).reduce((s, n) => s + n, 0) - clipsDelOnce : 0;
  const soloHudl = ordenados.filter((j) => !(cortes?.[j.nombre] ?? 0) && (hudl[j.hoja ?? j.nombre] ?? 0) > 0).length;
  /*
  | PELIGRO Y EXPLOTABLE CON JERARQUÍA (18/11/2026, ronda 23, fútbol y
  | guionista): «Algo que explotar en … y 7 más» nombraba a 10 de 11. Ahora,
  | como mucho 3 de cada lado, los más extremos frente a su puesto en una
  | métrica clave (`jerarquiaDelOnce`, la misma cuenta que /rivals), y con su
  | cifra: «Explotables: Palmberg por alto (duelos aéreos ganados 27,8 %, peor
  | que 9 de cada 10)». Un jugador, un veredicto.
  */
  const veredictos = jerarquiaDelOnce(
    ordenados.map((j) => ({
      id: j.hoja ?? j.nombre,
      fuerte: j.rasgos?.find((r) => r.signo === "▲"),
      flojo: j.rasgos?.find((r) => r.signo === "▼"),
    })),
  );
  const nombrados = (tipo: "peligro" | "explotable") =>
    ordenados
      .filter((j) => veredictos.get(j.hoja ?? j.nombre) === tipo)
      .map((j) => ({ j, r: j.rasgos?.find((x) => x.signo === (tipo === "peligro" ? "▲" : "▼")) }))
      .filter((x): x is { j: JugadorPlantilla; r: RasgoCorto } => Boolean(x.r))
      .sort((a, b) => (tipo === "peligro" ? b.r.percentil - a.r.percentil : a.r.percentil - b.r.percentil));
  const frase = ({ j, r }: { j: JugadorPlantilla; r: RasgoCorto }) =>
    `${j.nombre}${r.enQue ? ` ${r.enQue}` : ""} (${r.nombre ?? r.corta} ${r.cifra ?? ""}${r.marca.replace(/^·/, ",")}${j.minutosWyscout ? `, ${j.minutosWyscout.toLocaleString("es-ES")}′` : ""}${(j.minutosWyscout ?? MINUTOS_TENDENCIA) < MINUTOS_TENDENCIA ? ", tendencia" : ""})`.replace(/\s+,/g, ",");
  const peligros = nombrados("peligro");
  const explotables = nombrados("explotable");

  /*
  | 27/12/2026 (fútbol y marketing): «5 clips de 5 titulares probables» ocultaba
  | que son 5 de 11 (y salía de cortes de otro rival). Ahora «N de 11 titulares
  | con vídeo», contando sólo la lista de este rival; con cero, el titular es la
  | lectura del once: su peligro y lo explotable.
  */
  /*
  | 28/12/2026 (ronda 3, los tres jueces): el titular ocupaba cuatro líneas a
  | 390 px con la métrica y el percentil. Ahora sólo los nombres («Peligro: F.
  | Ribeiro · Explotable: A. Campeny»); la métrica y la cifra van en las
  | pastillas de debajo.
  */
  const lectura = [
    peligros[0] ? `Peligro: ${peligros[0].j.nombre}` : "",
    explotables[0] ? `Explotable: ${explotables[0].j.nombre}` : "",
  ].filter(Boolean);
  const titular =
    cortes && conCorte.length > 0
      ? `${conCorte.length} de ${ordenados.length} titulares con vídeo (${clipsDelOnce} ${clipsDelOnce === 1 ? "clip" : "clips"})`
      : lectura.length
        ? lectura.join(" · ")
        : `Su once probable: ${ordenados.length} titulares`;
  const sinCortesSuyos = cortes !== null && conCorte.length === 0;
  const tambien = ordenados.filter(sinFila);
  const conPista = ordenados.some((j) => j.rasgos?.some((r) => r.signo === "▲" || r.signo === "▼"));
  const detalle = [
    cortes && deOtros > 0 ? `${deOtros} más de otros jugadores` : "",
    soloHudl > 0 ? `${soloHudl === ordenados.length - conCorte.length && conCorte.length > 0 ? "los otros " : ""}${soloHudl} con sus clips de Hudl` : "",
  ].filter(Boolean);

  /*
  | ESTILO VISUAL COMÚN (17/12/2026, jueces de la tanda visual): el titular en una
  | línea, peligros y explotables como `Pastilla` (el color en el punto, el texto
  | en tinta: en modo día el verde y el naranja sobre blanco no se leían), la
  | leyenda y la fuente al ⓘ del bloque, y cada fila con una sola línea de texto:
  | contra quién se le compara pasa al `title` del puesto.
  */
  const pastilla = (tipo: "peligro" | "explotable", x: { j: JugadorPlantilla; r: RasgoCorto }) => (
    <a
      key={`${tipo}-${x.j.hoja ?? x.j.nombre}`}
      href={`#${anclaFila(x.j.nombre)}`}
      onClick={(e) => {
        const destino = document.getElementById(anclaFila(x.j.nombre));

        if (!destino) return;
        e.preventDefault();
        destino.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      className="max-w-full"
    >
      <Pastilla color={tipo === "peligro" ? PELIGRO : EXPLOTABLE} titulo={capital(frase(x))}>
        {/* 28/12/2026 (ronda 3, análisis y marketing): la cifra dice de qué es («F. Ribeiro · conducciones progresivas 3,0 por 90′»). */}
        {tipo === "peligro" ? "▲" : "▼"} {x.j.nombre}
        {x.r.nombre ? <span className="font-normal text-white/70"> · {x.r.nombre}</span> : null}
        {x.r.cifra ? <span className="ml-1 font-mono tabular-nums text-white/70">{x.r.cifra}</span> : null}
      </Pastilla>
    </a>
  );

  return (
    <div role="region" className={`min-w-0 ${className}`} aria-label={`Radiografía del once probable de ${equipo}`}>
      <Bloque
        titulo="Su once probable, uno a uno"
        frase={
          <span className="max-sm:text-sm">
            {titular}
            {/* A 390 px el titular en una línea (28/12/2026, ronda 3): el detalle, sólo desde sm y en el ⓘ. */}
            {detalle.length > 0 && <span className="hidden font-normal text-white/60 sm:inline"> · {detalle.join(" · ")}</span>}
          </span>
        }
        info={
          <>
            <span className="block">{fuente}.</span>
            {detalle.length > 0 && <span className="mt-1 block">{capital(detalle.join(" · "))}.</span>}
            <span className="mt-1 block">
              En cada fila, ● su mejor cifra (rojo: lo que hace bien) y ● la peor entre las métricas clave de su puesto, contra los de su puesto en la categoría (Wyscout, esta temporada): percentil de 0 a 100, a la derecha mejor; la raya es la mediana (P50). La peor sólo es explotable (verde) con P30 o menos; si no, va en gris. En los porcentajes, entre paréntesis, de cuántos intentos sale («10 de 20»). Debajo, contra cuántos de su puesto se le compara y sus minutos en Wyscout. {perfilesCargados
                ? "Quien no llega a los minutos de Wyscout para el percentil lleva su cifra de Opta, o va al final en «También en su once» con su puesto y sus minutos."
                : "Quien no tiene percentil lleva su cifra de Opta, o va al final en «También en su once» con su puesto y sus minutos."}
            </span>
            <span className="mt-1 block">Peligro y explotable: {LEYENDA_JERARQUIA}.</span>
            {peligros.length > 0 && <span className="mt-1 block">▲ {lista(peligros.map(frase))}.</span>}
            {explotables.length > 0 && <span className="mt-1 block">▼ {lista(explotables.map(frase))}.</span>}
          </>
        }
      >
        {/*
        | SIN CORTES SUYOS, LO QUE SÍ HAY (27/12/2026, los tres jueces; 28/12/2026):
        | sin la frase de lo que falta. Sólo el título y los botones que abren
        | vídeo: sus goles, cómo le marcan y su último partido.
        */}
        {sinCortesSuyos && (
          <div className="mb-3 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
            <p className="text-[13px] font-semibold text-white/85">{equipo} en vídeo</p>
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
              <VideosDelRival rival={equipo} etiqueta={`${equipo} · vídeo`} />
            </div>
          </div>
        )}

        {(peligros.length > 0 || explotables.length > 0) && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {peligros.length > 0 && <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{peligros.length === 1 ? "Peligro" : "Peligros"}</span>}
            {peligros.map((x) => pastilla("peligro", x))}
            {explotables.length > 0 && <span className="ml-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{explotables.length === 1 ? "Explotable" : "Explotables"}</span>}
            {explotables.map((x) => pastilla("explotable", x))}
          </div>
        )}

        {/*
        | LA LEYENDA, ENCIMA DEL PRIMER GRÁFICO (28/12/2026, análisis): antes sólo
        | estaba en el ⓘ del final y la pista se leía sin saber qué era cada bola.
        */}
        {conPista && (
          <p className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/70">
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: PELIGRO }} aria-hidden />rojo = lo que hace bien</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: EXPLOTABLE }} aria-hidden />verde = explotable (P{TECHO_EXPLOTABLE} o menos)</span>
            <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: GRIS }} aria-hidden />gris = su cifra más baja, en la media</span>
            {/* El percentil, explicado una vez (28/12/2026, ronda 3, marketing). */}
            <span className="font-mono tabular-nums text-white/60">P50 = la mitad de su puesto está por debajo</span>
          </p>
        )}

        {/* Por líneas del dibujo (18/11/2026): las mismas filas del campograma de /rivals. */}
        <ol className="mt-3 min-w-0 space-y-3">
          {grupos.map((grupo) => {
            const filas = grupo.jugadores.filter(({ j }) => !sinFila(j));

            if (!filas.length) return null;

            return (
            <li key={grupo.titulo} className="min-w-0">
              {/*
              | 28/12/2026 (fútbol): el título de la línea mezclaba poblaciones
              | («118 laterales; 91 delanteros y 143 bandas») y no se sabía con
              | quién iba cada uno. Ahora la población va en cada fila.
              */}
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">
                {grupo.titulo} · <span className="tabular-nums">{filas.length}</span>
              </p>
              {filas.some(({ j }) => j.rasgos?.some((r) => r.signo === "▲" || r.signo === "▼")) && (
                <div className="mt-1 grid min-w-0 grid-cols-1 gap-x-6 lg:grid-cols-2">
                  <EscalaPista />
                  {filas.length > 1 && <span className="hidden lg:block"><EscalaPista /></span>}
                </div>
              )}
              <ol className="grid min-w-0 grid-cols-1 gap-x-6 lg:grid-cols-2">
                {filas.map(({ j, codigo, hueco }) => {
                  const fuerte = j.rasgos?.find((r) => r.signo === "▲");
                  const flojo = j.rasgos?.find((r) => r.signo === "▼");
                  const canal = cortes?.[j.nombre] ?? 0;
                  const deHudl = hudl[j.hoja ?? j.nombre] ?? 0;
                  /* El puesto de su once (Palmberg, pivote), el mismo de /rivals; con el de origen si es otro. */
                  const puesto = j.rol || hueco || j.puesto;
                  const veredicto = veredictos.get(j.hoja ?? j.nombre);
                  const tendencia = (j.minutosWyscout ?? MINUTOS_TENDENCIA) < MINUTOS_TENDENCIA;
                  const contra = (j.poblacion ?? "").replace(/^se le compara con /, "frente a ").replace(/ · tendencia$/, "");
                  /* Sin repetir minutos (28/12/2026, ronda 3): la cifra de Opta ya los lleva («… · 1392′ (Opta)»). */
                  const conCifraOpta = !fuerte && !flojo && Boolean(j.cifraOpta);
                  const minutos = !contra && !conCifraOpta && j.minutos ? `${j.minutos.toLocaleString("es-ES")}′` : "";
                  const portero = /portero|guardameta/i.test(`${j.rol ?? ""} ${j.puesto ?? ""}`);
                  const enCaseta = (j.etiquetas ?? []).map((e) => ({ texto: etiquetaEnCaseta(e, j, plantilla), debil: esEtiquetaDebil(e) })).filter((e) => e.texto);
                  const clave = j.hoja ?? j.nombre;
                  const conVideo = canal > 0 || deHudl > 0;
                  const boton = "inline-flex min-h-8 items-center rounded-full border border-white/15 px-2.5 text-[12px] font-semibold text-white/80 transition hover:border-[#C8A96B]/60 hover:text-white";

                  return (
                    <li key={clave} id={anclaFila(j.nombre)} className="min-w-0 scroll-mt-24 border-t border-white/[0.06] py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-8 shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wide text-white/45" title={hueco || grupo.titulo}>
                          {codigo}
                        </span>
                        {j.dorsal && <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-white/70">{j.dorsal}</span>}
                        <span className="min-w-0 shrink truncate text-sm font-semibold text-white">{j.nombre}</span>
                        {puesto && (
                          <span className="hidden min-w-0 truncate text-[11px] text-white/50 sm:inline" title={puesto}>
                            {capital(puesto)}
                          </span>
                        )}
                        {veredicto && <Pastilla color={veredicto === "peligro" ? PELIGRO : EXPLOTABLE}>{veredicto === "peligro" ? "Peligro" : "Explotable"}</Pastilla>}
                        {tendencia && <Pastilla color={ESTADO.neutro} titulo={`${j.minutosWyscout ?? 0}′ en Wyscout: muestra corta`}>tendencia</Pastilla>}
                      </div>
                      {/* A 390 px el puesto en su propia línea y entero, con salto de línea (28/12/2026: «Carrilero izquierdo en su once (lateral izquierdo de o…»). */}
                      {puesto && <p className="ml-10 text-[12px] leading-snug text-white/55 sm:hidden">{capital(puesto)}</p>}
                      {(fuerte || flojo) && (
                        <div className="ml-10 min-w-0">
                          <Pista fuerte={fuerte} flojo={flojo} />
                          <p className="flex min-w-0 flex-wrap gap-x-3 text-[12px] leading-snug text-white/75">
                            {fuerte && (
                              <span className="min-w-0">
                                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: PELIGRO }} aria-hidden />
                                {fuerte.corta}
                                {deIntentos(fuerte) && <span className="font-mono tabular-nums text-white/55"> ({deIntentos(fuerte)})</span>}{" "}
                                <span className="font-mono tabular-nums text-white/55" title={fuerte.marca.replace(/^\s*·\s*/, "")}>P{Math.round(fuerte.percentil)}</span>
                              </span>
                            )}
                            {flojo && (
                              <span className="min-w-0">
                                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: colorFlojo(flojo) }} aria-hidden />
                                {flojo.corta}
                                {deIntentos(flojo) && <span className="font-mono tabular-nums text-white/55"> ({deIntentos(flojo)})</span>}{" "}
                                <span className="font-mono tabular-nums text-white/55" title={flojo.marca.replace(/^\s*·\s*/, "")}>P{Math.round(flojo.percentil)}</span>
                              </span>
                            )}
                          </p>
                        </div>
                      )}
                      {/* Sin percentil (27/12/2026): su cifra de Opta. */}
                      {!fuerte && !flojo && j.cifraOpta && <p className="ml-10 min-w-0 text-[12px] leading-snug text-white/75">{j.cifraOpta}</p>}
                      {/* Contra quién y con cuántos minutos, en cada fila (28/12/2026, análisis y fútbol). */}
                      {(contra || minutos) && <p className="ml-10 mt-0.5 min-w-0 text-[11.5px] leading-snug text-white/55">{contra || minutos}</p>}
                      {/*
                      | 28/12/2026 (marketing y fútbol): el once salía dos veces (estas
                      | filas y once tarjetas debajo). Las etiquetas del analista y los
                      | botones de la tarjeta vienen aquí: Su ficha, Su duelo y ▶ Su
                      | vídeo (sus cortes del canal o sus clips de Hudl, sólo si los hay).
                      */}
                      <div className="ml-10 mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
                        {enCaseta.map((e, i) => (
                          <Pastilla key={`${e.texto}-${i}`} color={e.debil ? EXPLOTABLE : PELIGRO} titulo={`${e.debil ? "Explotable" : "Hace bien"}: ${e.texto}`}>
                            <span className="sr-only">{e.debil ? "Explotable: " : "Hace bien: "}</span>
                            {e.texto.split(":")[0].trim()}
                          </Pastilla>
                        ))}
                        <Link href={`/rivals?equipo=${encodeURIComponent(equipo)}${j.clave ? `&jugador=${encodeURIComponent(j.clave)}` : ""}`} className={boton}>
                          Su ficha
                        </Link>
                        {!portero && (
                          <Link href={`/duelos?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(j.nombre)}`} className={boton}>
                            Su duelo
                          </Link>
                        )}
                        {conVideo && (
                          <button
                            type="button"
                            className={boton}
                            aria-expanded={canal > 0 ? undefined : abierto === clave}
                            title={canal > 0 ? `Sus ${canal} cortes del canal` : `Sus ${deHudl} clips de Hudl`}
                            onClick={() => {
                              const destino = canal > 0 ? document.getElementById(anclaDe(j.nombre)) : null;

                              if (destino) destino.scrollIntoView({ behavior: "smooth", block: "start" });
                              else setAbierto((a) => (a === clave ? null : clave));
                            }}
                          >
                            ▶ Su vídeo <span className="ml-1 font-mono tabular-nums text-white/55">{canal > 0 ? canal : deHudl}</span>
                          </button>
                        )}
                      </div>
                      {abierto === clave && deHudl > 0 && (
                        <ClipsHudlJugador className="ml-10 mt-2" equipo={equipo} jugador={{ nombres: [j.nombre, j.hoja], dorsal: j.dorsal }} plantilla={paraHudl} />
                      )}
                    </li>
                  );
                })}
              </ol>
            </li>
            );
          })}
        </ol>

        {/*
        | SIN CIFRAS, EN UNA LÍNEA (28/12/2026, fútbol y análisis): Joan Puig y
        | Tito salían con la fila vacía. Quien no tiene percentil ni cifra de
        | Opta va al final, con su puesto y sus minutos.
        */}
        {tambien.length > 0 && (
          <p className="mt-3 min-w-0 border-t border-white/[0.06] pt-2 text-[12px] leading-snug text-white/70">
            {/* El motivo, al ⓘ del bloque y sólo con los perfiles de Wyscout cargados (28/12/2026, ronda 3, fútbol y marketing). */}
            <span className="font-semibold text-white/85">También en su once</span>:{" "}
            {lista(
              tambien.map((j) => {
                const datos = [j.rol || j.puesto ? capital(j.rol || j.puesto || "") : "", j.minutos ? `${j.minutos.toLocaleString("es-ES")}′` : ""].filter(Boolean).join(", ");

                return `${j.dorsal ? `${j.dorsal} ` : ""}${j.nombre}${datos ? ` (${datos})` : ""}`;
              }),
            )}
            .
          </p>
        )}
      </Bloque>
    </div>
  );
}
