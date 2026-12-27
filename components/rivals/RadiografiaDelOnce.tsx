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

import { useMemo } from "react";

import { VideosDelRival } from "@/components/portada/VideosDelRival";
import { useCuentaHudl } from "@/components/rivals/ClipsDeHudl";
import { EXPLOTABLE, LINEAS, PELIGRO, anclaDe, rangoDePuesto } from "@/components/rivals/VideosDelCanal";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import type { JugadorPlantilla, RasgoCorto } from "@/lib/rivals/youtube-listas";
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

/** La pista de percentil: 0 a la izquierda, 100 a la derecha, la mediana en medio. */
function Pista({ fuerte, flojo }: { fuerte?: RasgoCorto; flojo?: RasgoCorto }) {
  return (
    <span className="relative my-1.5 block h-2 w-full rounded-full bg-white/10" aria-hidden>
      <span className="absolute -top-1 bottom-[-4px] left-1/2 w-px bg-white/45" />
      {flojo && (
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_rgb(0_0_0_/_0.35)]"
          style={{ left: `${Math.max(2, Math.min(98, flojo.percentil))}%`, background: EXPLOTABLE }}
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

export function RadiografiaDelOnce({
  equipo,
  titulares,
  plantilla,
  cortes,
  fuente,
  colocacion,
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
  const lectura = [
    peligros[0] ? `peligro, ${peligros[0].j.nombre} (${peligros[0].r.corta.toLowerCase()}, P${Math.round(peligros[0].r.percentil)})` : "",
    explotables[0] ? `explotable, ${explotables[0].j.nombre} (${explotables[0].r.corta.toLowerCase()}, P${Math.round(explotables[0].r.percentil)})` : "",
  ].filter(Boolean);
  const titular =
    cortes && conCorte.length > 0
      ? `${conCorte.length} de ${ordenados.length} titulares con vídeo (${clipsDelOnce} ${clipsDelOnce === 1 ? "clip" : "clips"})`
      : lectura.length
        ? capital(lectura.join("; "))
        : `Su once probable: ${ordenados.length} titulares`;
  const sinCortesSuyos = cortes !== null && conCorte.length === 0;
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
      href={`#${anclaDe(x.j.nombre)}`}
      onClick={(e) => {
        const destino = document.getElementById(anclaDe(x.j.nombre));

        if (!destino) return;
        e.preventDefault();
        destino.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
      className="max-w-full"
    >
      <Pastilla color={tipo === "peligro" ? PELIGRO : EXPLOTABLE} titulo={capital(frase(x))}>
        {tipo === "peligro" ? "▲" : "▼"} {x.j.nombre}
        {x.r.cifra ? <span className="ml-1 font-mono tabular-nums text-white/70">{x.r.cifra}</span> : null}
      </Pastilla>
    </a>
  );

  return (
    <div role="region" className={`min-w-0 ${className}`} aria-label={`Radiografía del once probable de ${equipo}`}>
      <Bloque
        titulo="Su once probable, uno a uno"
        frase={
          <>
            {titular}
            {detalle.length > 0 && <span className="font-normal text-white/60"> · {detalle.join(" · ")}</span>}
          </>
        }
        info={
          <>
            <span className="block">{fuente}.</span>
            <span className="mt-1 block">
              En cada fila, ● su mejor cifra (rojo: su peligro) y ● la peor (verde: lo explotable) entre las métricas clave de su puesto, contra los de su puesto en la categoría (Wyscout, esta temporada): percentil de 0 a 100, a la derecha mejor; la raya es la mediana (P50). Quien no tiene minutos para el percentil lleva su cifra de Opta. Pasa el ratón por el puesto para ver contra cuántos se le compara y sus minutos.
            </span>
            <span className="mt-1 block">Peligro y explotable: {LEYENDA_JERARQUIA}.</span>
            {peligros.length > 0 && <span className="mt-1 block">▲ {lista(peligros.map(frase))}.</span>}
            {explotables.length > 0 && <span className="mt-1 block">▼ {lista(explotables.map(frase))}.</span>}
          </>
        }
      >
        {/*
        | SIN CORTES SUYOS, LO QUE SÍ HAY (27/12/2026, los tres jueces): sus
        | goles, cómo le marcan y su último partido abren la pantalla, no al final.
        */}
        {sinCortesSuyos && (
          <div className="mb-3 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3">
            <p className="text-[13px] font-medium text-white/85">Los cortes de {equipo} aún no están: ver sus goles en vídeo.</p>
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

        {/* Por líneas del dibujo (18/11/2026): las mismas filas del campograma de /rivals. */}
        <ol className="mt-3 min-w-0 space-y-3">
          {grupos.map((grupo) => (
            <li key={grupo.titulo} className="min-w-0">
              {/*
              | 17/12/2026 (2.ª vuelta del estilo común, fútbol): «mejor que 8 de
              | cada 10» no decía contra quién. El título de cada línea dice la
              | población («frente a 127 centrales y 117 laterales de la
              | categoría») y cada cifra va en percentil (P80).
              */}
              <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">
                <span>
                  {grupo.titulo} · <span className="tabular-nums">{grupo.jugadores.length}</span>
                </span>
                {(() => {
                  const contra = [
                    ...new Set(
                      grupo.jugadores
                        .map(({ j }) => /se le compara con (\d+ [^\s(·]+)/.exec(j.poblacion ?? "")?.[1] ?? "")
                        .filter(Boolean),
                    ),
                  ];

                  return contra.length ? (
                    <span className="min-w-0 font-normal normal-case tracking-normal text-white/55">
                      percentil frente a <span className="tabular-nums">{lista(contra)}</span> de la categoría (Wyscout)
                    </span>
                  ) : null;
                })()}
              </p>
              {grupo.jugadores.some(({ j }) => j.rasgos?.some((r) => r.signo === "▲" || r.signo === "▼")) && (
                <div className="mt-1 grid min-w-0 grid-cols-1 gap-x-6 lg:grid-cols-2">
                  <EscalaPista />
                  {grupo.jugadores.length > 1 && <span className="hidden lg:block"><EscalaPista /></span>}
                </div>
              )}
              <ol className="grid min-w-0 grid-cols-1 gap-x-6 lg:grid-cols-2">
                {grupo.jugadores.map(({ j, codigo, hueco }) => {
                  const fuerte = j.rasgos?.find((r) => r.signo === "▲");
                  const flojo = j.rasgos?.find((r) => r.signo === "▼");
                  const canal = cortes?.[j.nombre] ?? 0;
                  const deHudl = hudl[j.hoja ?? j.nombre] ?? 0;
                  /* El puesto de su once (Palmberg, pivote), el mismo de /rivals; con el de origen si es otro. */
                  const puesto = j.rol || hueco || j.puesto;
                  const veredicto = veredictos.get(j.hoja ?? j.nombre);
                  const tendencia = (j.minutosWyscout ?? MINUTOS_TENDENCIA) < MINUTOS_TENDENCIA;
                  const baseFila = capital([puesto, j.poblacion].filter(Boolean).join("; ")) + (!j.poblacion && j.minutosWyscout ? ` · ${j.minutosWyscout}′ en Wyscout` : "");

                  return (
                    <li key={j.hoja ?? j.nombre} className="min-w-0 border-t border-white/[0.06] py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-8 shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wide text-white/45" title={hueco || grupo.titulo}>
                          {codigo}
                        </span>
                        {j.dorsal && <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-white/70">{j.dorsal}</span>}
                        <a
                          href={`#${anclaDe(j.nombre)}`}
                          onClick={(e) => {
                            const destino = document.getElementById(anclaDe(j.nombre));

                            if (!destino) return;
                            e.preventDefault();
                            destino.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                          className="min-w-0 shrink truncate text-sm font-semibold text-white hover:text-[#C8A96B] hover:underline"
                        >
                          {j.nombre}
                        </a>
                        {puesto && (
                          <span className="hidden min-w-0 truncate text-[11px] text-white/50 sm:inline" title={baseFila}>
                            {capital(puesto)}
                          </span>
                        )}
                        {veredicto && <Pastilla color={veredicto === "peligro" ? PELIGRO : EXPLOTABLE}>{veredicto === "peligro" ? "Peligro" : "Explotable"}</Pastilla>}
                        {tendencia && <Pastilla color={ESTADO.neutro} titulo={`${j.minutosWyscout ?? 0}′ en Wyscout: muestra corta`}>tendencia</Pastilla>}
                        <span className="ml-auto flex shrink-0 gap-1.5 font-mono text-[11px] tabular-nums text-white/60">
                          {canal > 0 && <span title="Cortes suyos en la lista del canal">▶ {canal}</span>}
                          {deHudl > 0 && <span title="Clips suyos de Hudl para ver o bajar">⬇ {deHudl}</span>}
                        </span>
                      </div>
                      {(fuerte || flojo) && (
                        <div className="ml-10 min-w-0">
                          <Pista fuerte={fuerte} flojo={flojo} />
                          <p className="flex min-w-0 flex-wrap gap-x-3 text-[12px] leading-snug text-white/75" title={baseFila}>
                            {fuerte && (
                              <span className="min-w-0">
                                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: PELIGRO }} aria-hidden />
                                {fuerte.corta} <span className="font-mono tabular-nums text-white/55" title={fuerte.marca.replace(/^\s*·\s*/, "")}>P{Math.round(fuerte.percentil)}</span>
                              </span>
                            )}
                            {flojo && (
                              <span className="min-w-0">
                                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: EXPLOTABLE }} aria-hidden />
                                {flojo.corta} <span className="font-mono tabular-nums text-white/55" title={flojo.marca.replace(/^\s*·\s*/, "")}>P{Math.round(flojo.percentil)}</span>
                              </span>
                            )}
                          </p>
                        </div>
                      )}
                      {/*
                      | Sin percentil (27/12/2026, análisis y fútbol): ni barra vacía ni
                      | el puesto otra vez. Su cifra de Opta si la hay; si no, el puesto
                      | sólo en el móvil, donde la cabecera no lo enseña.
                      */}
                      {!fuerte && !flojo && j.cifraOpta && <p className="ml-10 min-w-0 text-[12px] leading-snug text-white/75" title={baseFila}>{j.cifraOpta}</p>}
                      {!fuerte && !flojo && !j.cifraOpta && puesto && <p className="ml-10 truncate text-[12px] text-white/50 sm:hidden" title={baseFila}>{capital(puesto)}</p>}
                    </li>
                  );
                })}
              </ol>
            </li>
          ))}
        </ol>
      </Bloque>
    </div>
  );
}
