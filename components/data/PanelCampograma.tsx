"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, LayoutGrid, Scale } from "lucide-react";

import { Notice, Panel } from "@/components/abp/ui";
import { Lectura } from "@/components/data/formas";
import { Campograma } from "@/components/data/Campograma";
import { COMPARADO, MEJOR, ORO, PEOR } from "@/components/data/graficas";
import { chipInk } from "@/lib/theme";

/** «2026-12-06» → «06/12/2026». */
const fechaEntera = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
/*
| 07/12/2026 (jueces, marketing): el campo del partido se titulaba «REAL JAÉN ·
| 0-0» con nuestras cifras. Ahora dice quién juega, cuándo y la fuente, igual
| que el de Opta («Castilla vs Real Jaén · 06/12/2026 (Wyscout)»); el
| marcador, al lado. Vale en «El partido» y en «Partido en el campo».
*/
const tituloPartido = (p: FilaPartido) => `Castilla vs ${p.rival} · ${fechaEntera(p.fecha)} (Wyscout)`;
const marcadorPartido = (p: FilaPartido) => `Resultado ${p.golesFavor}-${p.golesContra}`;
import {
  MOMENTOS_CAMPO,
  REFERENCIAS_CAMPO,
  fichasDe,
  lecturaDeMomento,
  type MomentoJuego,
  type OtroEquipo,
  type ReferenciaCampo,
  type ValorFicha,
} from "@/lib/data-analisis/campograma";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { formatea } from "@/lib/data-analisis/metricas";
import { urlPostDelPartido } from "@/lib/post-partido";
import { Explicativo } from "@/components/ui/textos-analisis";

/**
 * PARTIDO A PARTIDO, PINTADO EN EL CAMPO.
 *
 * A la izquierda el partido elegido y a la derecha lo que llevamos de
 * temporada, con las mismas cifras en el mismo sitio. Es la forma de contestar
 * a la pregunta que se hace el lunes por la mañana: **¿esto fue cosa de este
 * partido o es lo que somos?**
 */
export function PanelCampograma({
  nuestros,
  contrarios,
  liga,
  equipos,
  temporada,
  otro = null,
  fijo,
  cara = false,
  conPartido,
  inicial = "",
}: {
  /** Nuestras filas de la temporada elegida. */
  nuestros: FilaPartido[];
  /** Las filas de quien nos jugó, para las cifras «en contra». */
  contrarios: FilaPartido[];
  /** Todas las filas de la temporada, para la media de la categoría. */
  liga: FilaPartido[];
  /** Cuántos equipos hay detrás de esa media. */
  equipos: number;
  temporada: string;
  /** El equipo de la categoría elegido arriba para compararse, si lo hay. */
  otro?: OtroEquipo | null;
  /**
   * El partido, ya elegido fuera (`fecha|rival`, 10/11/2026): lo manda el
   * selector único de «Post del partido» y aquí no se pinta el propio.
   */
  fijo?: string;
  /**
   * 26/11/2026 (el analista, «idem con el de Wyscout»): las cifras del
   * partido en un cara a cara a la izquierda (el partido, la referencia y
   * cuánto cambia) y el campo del partido a la derecha, como el bloque de Opta.
   */
  cara?: boolean;
  /**
   * 07/12/2026 (el analista, el minuto a minuto también aquí): lo que va encima
   * del campograma cuando se mira UN partido (no la temporada entera) en el
   * selector propio: el tramo y el campo de Opta de ese partido
   * (`TramoOptaDelPartido`). Con `fijo` no se usa (ya lo pone «El partido»).
   */
  conPartido?: (partido: FilaPartido, momento: MomentoJuego) => ReactNode;
  /**
   * 07/12/2026 (jueces): en «Partido en el campo» ya no está el selector
   * «Partido» de arriba (era el mismo que «Qué se mira»); si venía uno elegido
   * de otra área (`fecha|rival`), se abre en él.
   */
  inicial?: string;
}) {
  const [momento, setMomento] = useState<MomentoJuego>("con");

  /*
  | Contra qué se compara el segundo campo.
  |
  | Se empieza por lo nuestro, que es la pregunta del lunes —¿fue este partido
  | o es lo que somos?—; la categoría contesta la de después, que es si lo que
  | somos es mucho o poco, y además no se mueve con un partido.
  */
  const [referencia, setReferencia] = useState<ReferenciaCampo>(
    otro ? "equipo" : "nuestra",
  );

  /*
  | Elegir un equipo arriba es pedir compararse con él: la referencia salta a
  | su media sola. Se ajusta en el render, con el nombre anterior guardado, que
  | es lo que React pide en vez de un efecto.
  */
  const nombreOtro = otro?.nombre ?? "";
  const [otroVisto, setOtroVisto] = useState(nombreOtro);

  if (otroVisto !== nombreOtro) {
    setOtroVisto(nombreOtro);
    setReferencia(nombreOtro ? "equipo" : "nuestra");
  }

  const jugados = useMemo(
    () => [...nuestros].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [nuestros],
  );

  /*
  | Qué se pinta a la izquierda: un partido, o nosotros enteros.
  |
  | `-1` es «nuestra temporada»: el lado izquierdo deja de ser un partido y
  | pasa a ser la media de todos los nuestros, que con la categoría al lado
  | contesta la pregunta de después —no «cómo fue este partido» sino **cómo
  | somos**—. Va en el mismo desplegable, arriba del todo, porque es la misma
  | pregunta con otro sujeto y no merece otro mando.
  */
  /*
  | 19/10/2026: se guarda el partido por su clave y no por su posición en la
  | lista. Con la posición, cambiar de temporada o de filtro arriba dejaba el
  | mismo número elegido y la pantalla pasaba a otro partido sin avisar; si el
  | elegido ya no está, se vuelve al último jugado.
  */
  const [claveSuelta, setClaveElegida] = useState("");

  const claveElegida = fijo ?? (claveSuelta || inicial);

  const claveDe = (p: FilaPartido) => `${p.fecha}|${p.rival}`;

  const cual =
    claveElegida === "todo"
      ? -1
      : Math.max(0, jugados.findIndex((p) => claveDe(p) === claveElegida));

  const setCual = (i: number) =>
    setClaveElegida(i < 0 ? "todo" : jugados[i] ? claveDe(jugados[i]) : "");

  const partido =
    cual < 0 ? null : jugados[Math.min(cual, Math.max(0, jugados.length - 1))] ?? null;

  const nosotrosEnteros = cual < 0;

  /* La fila del rival de ese mismo partido: el informe trae las dos. */
  const contraDelPartido = useMemo(() => {
    if (!partido) return null;

    return (
      contrarios.find(
        (c) => c.fecha === partido.fecha && c.rival === partido.equipo,
      ) ?? null
    );
  }, [contrarios, partido]);

  /*
  | Mirándonos enteros, la referencia sólo puede ser la categoría: compararnos
  | con nuestra propia media daría cero en todas las fichas.
  */
  const referenciaUsada: ReferenciaCampo =
    referencia === "equipo" && otro
      ? "equipo"
      : nosotrosEnteros
        ? "liga"
        : referencia === "equipo"
          ? "nuestra"
          : referencia;

  const fichas = useMemo(
    () =>
      fichasDe(
        momento,
        partido,
        contraDelPartido,
        nuestros,
        contrarios,
        referenciaUsada,
        liga,
        otro,
      ),
    [
      contraDelPartido,
      contrarios,
      liga,
      momento,
      nuestros,
      otro,
      partido,
      referenciaUsada,
    ],
  );

  if (jugados.length === 0) {
    return (
      <div className="mt-5">
        <Notice tone="warn" title="Sin partidos del Castilla en esta temporada">
          No hay informes del Castilla en {temporada}. Elige otra temporada
          arriba.
        </Notice>
      </div>
    );
  }

  const meta = MOMENTOS_CAMPO.find((m) => m.key === momento)!;

  /* Sin filas de la categoría el conmutador está apagado y manda lo nuestro. */
  const contraLaLiga = referenciaUsada === "liga" && liga.length > 0;
  const contraOtro = referenciaUsada === "equipo" && !!otro;

  /* Cuántos informes hay detrás de la referencia, para poder decirlo. */
  const cuantos = contraLaLiga ? liga.length : nuestros.length;

  /* Cómo se nombra la referencia en cada frase. */
  const nombreReferencia = contraOtro
    ? `la media de ${otro!.nombre}`
    : contraLaLiga
      ? "la media de la categoría"
      : "nuestra media";

  return (
    <>
      {/* 07/12/2026 (jueces, análisis y marketing, 2.ª ronda): arriba del todo y a un toque, la ficha del rival, su balón parado y el post de ese partido. */}
      {!fijo && partido && !nosotrosEnteros && (
        <nav aria-label="De este partido" className="mt-5 flex min-w-0 flex-wrap items-center gap-2">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">De este partido</span>
          {[
            { href: `/rivals?equipo=${encodeURIComponent(partido.rival)}`, texto: `Ficha de ${partido.rival}` },
            { href: `/scout-rival-abp?equipo=${encodeURIComponent(partido.rival)}`, texto: "Su balón parado" },
            { href: urlPostDelPartido(partido.fecha, partido.rival), texto: "El post del partido" },
          ].map((e) => (
            <Link
              key={e.texto}
              href={e.href}
              className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white"
            >
              <span className="truncate">{e.texto}</span>
              <ArrowRight size={13} aria-hidden className="shrink-0" />
            </Link>
          ))}
        </nav>
      )}

      {/* Qué momento y qué partido. */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
          {MOMENTOS_CAMPO.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setMomento(m.key)}
              aria-pressed={momento === m.key}
              title={m.pregunta}
              className={`rounded-lg px-3 py-2 text-xs transition ${
                momento === m.key
                  ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                  : "text-white/50 hover:text-white"
              }`}
            >
              {m.corto}
            </button>
          ))}
        </div>

        {!fijo && (
        <label className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
            Qué se mira
          </span>

          <select
            value={cual}
            onChange={(e) => setCual(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
          >
            <option value={-1} className="bg-[#11161C]">
              Nuestra temporada entera ({nuestros.length}{" "}
              {nuestros.length === 1 ? "partido" : "partidos"})
            </option>

            {jugados.map((p, i) => (
              <option key={p.fecha + p.rival} value={i} className="bg-[#11161C]">
                {p.fecha.slice(8, 10)}/{p.fecha.slice(5, 7)} · {p.rival} {p.golesFavor}-{p.golesContra}
              </option>
            ))}
          </select>
        </label>
        )}

        {/* Y contra qué se compara: nosotros o la categoría entera. */}
        <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
          {REFERENCIAS_CAMPO.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setReferencia(r.key)}
              aria-pressed={referenciaUsada === r.key}
              title={r.explica}
              disabled={r.key === "liga" && liga.length === 0}
              className={`rounded-lg px-3 py-2 text-xs transition disabled:opacity-40 ${
                referenciaUsada === r.key
                  ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                  : "text-white/50 hover:text-white"
              }`}
            >
              {r.corto}
            </button>
          ))}

          {otro && (
            <button
              type="button"
              onClick={() => setReferencia("equipo")}
              aria-pressed={referenciaUsada === "equipo"}
              title={`Lo que hace ${otro.nombre} de media esta temporada: ¿estamos por encima o por debajo de él?`}
              className={`rounded-lg px-3 py-2 text-xs transition ${
                referenciaUsada === "equipo"
                  ? "bg-[#4F8FE8]/15"
                  : "text-white/50 hover:text-white"
              }`}
              style={referenciaUsada === "equipo" ? { color: COMPARADO } : undefined}
            >
              Media de {otro.nombre}
            </button>
          )}
        </div>

        <span className="text-[11px] text-white/35">{meta.pregunta}</span>
      </div>

      {/* 07/12/2026: un partido elegido → su tramo y su campo de Opta, encima del de Wyscout. */}
      {!fijo && conPartido && partido && !nosotrosEnteros ? conPartido(partido, momento) : null}

      <div className="mt-5">
        <Panel
          /* 07/12/2026 (jueces, marketing): «Con balón» salía tres veces seguidas
             (botón, rótulo y bloque). El momento ya lo dice el botón encendido;
             el título dice la fuente y qué se compara. */
          title={`Wyscout · ${nosotrosEnteros ? "nuestra temporada" : "el partido"} frente a ${nombreReferencia}`}
          subtitle={
            contraOtro
              ? `${nosotrosEnteros ? "Nosotros" : "El partido"} a la izquierda y lo que hace ${otro!.nombre} de media a la derecha, con las mismas cifras en el mismo sitio`
              : nosotrosEnteros
              ? "Nosotros a la izquierda y un equipo medio de la categoría a la derecha, con las mismas cifras en el mismo sitio"
              : contraLaLiga
                ? "El partido a la izquierda y lo que hace un equipo medio de la categoría a la derecha, con las mismas cifras en el mismo sitio"
                : "El partido a la izquierda y lo que llevamos de temporada a la derecha, con las mismas cifras en el mismo sitio"
          }
          icon={LayoutGrid}
        >
          {/* La leyenda del color, una vez y arriba. */}
          <div className="mb-3 flex flex-wrap items-center gap-4 text-[11px] uppercase tracking-[0.16em]">
            <span className="flex items-center gap-1.5" style={{ color: chipInk(MEJOR) }}>
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px]"
                style={{ background: MEJOR }}
              />
              {contraOtro
                ? `Mejor que ${otro!.nombre}`
                : contraLaLiga
                  ? "Mejor que la categoría"
                  : "Mejor que nuestra media"}
            </span>

            <span className="flex items-center gap-1.5" style={{ color: chipInk(PEOR) }}>
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px]"
                style={{ background: PEOR }}
              />
              Peor
            </span>

            {/* 19/10/2026: las fichas de estilo (posesión, longitud de pase…)
                salen en oro y la leyenda no lo decía. */}
            <span className="flex items-center gap-1.5" style={{ color: ORO }}>
              <span
                className="inline-block h-2.5 w-2.5 rounded-[2px]"
                style={{ background: ORO }}
              />
              Estilo: ni mejor ni peor
            </span>

            <span className="text-white/35">
              El campo ataca siempre hacia la derecha
            </span>
          </div>

          {/* Lo que hay que saber de este momento antes de leer el dibujo. */}
          {meta.aviso && (
            <div className="mb-3">
              <Explicativo><Notice tone="warn" title="El campo, aquí, es un reparto">
                {meta.aviso}
              </Notice></Explicativo>
            </div>
          )}

          {cara && partido ? (
            <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
              <CaraWyscout fichas={fichas} referencia={contraOtro ? `Media de ${otro!.nombre}` : contraLaLiga ? "Media de la liga" : "Nuestra media"} />
              <Campograma
                fichas={fichas}
                lado="partido"
                titulo={tituloPartido(partido)}
                subtitulo={marcadorPartido(partido)}
              />
            </div>
          ) : (
          <div className="grid min-w-0 gap-6 xl:grid-cols-2">
            <Campograma
              fichas={fichas}
              lado="partido"
              titulo={partido ? tituloPartido(partido) : "Nuestra media (Wyscout)"}
              subtitulo={
                partido
                  ? marcadorPartido(partido)
                  : `${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"} de ${temporada}`
              }
            />

            <Campograma
              fichas={fichas}
              lado="media"
              titulo={
                contraOtro
                  ? `La media de ${otro!.nombre}`
                  : contraLaLiga
                    ? "La media de la liga"
                    : "Nuestra media"
              }
              subtitulo={
                contraOtro
                  ? `${otro!.suyos.length} ${otro!.suyos.length === 1 ? "partido" : "partidos"} de ${temporada}`
                  : contraLaLiga
                  ? `${equipos} equipos · ${liga.length} informes de ${temporada}`
                  : partido && nuestros.length > 1
                    ? `los otros ${nuestros.length - 1} de ${temporada} (sin este)`
                    : `${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"} de ${temporada}`
              }
            />
          </div>
          )}

          <Lectura>
            {lecturaDeMomento(fichas, partido?.rival ?? "", referenciaUsada, otro?.nombre)}
          </Lectura>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            El tanto por ciento de encima de cada cifra es{" "}
            <strong className="text-white/60">cuánto cambia respecto a{" "}
            {nombreReferencia}, tal
            cual</strong>: 13 remates en contra sobre una media de 8,33 son un
            +56 %. Lo que dice si eso es bueno o malo es{" "}
            <strong className="text-white/60">el color</strong>, que sí lleva el
            sentido de la métrica puesto: en PPDA, pérdidas o remates en contra,
            subir sale en naranja.{" "}
            {contraOtro ? (
              <>
                Detrás de la media de {otro!.nombre} hay {otro!.suyos.length}{" "}
                {otro!.suyos.length === 1 ? "partido" : "partidos"} suyos: con
                pocos, un partido la mueve entera.
              </>
            ) : nosotrosEnteros ? (
              <>
                A la izquierda no hay un partido: son nuestros{" "}
                {nuestros.length}{" "}
                {nuestros.length === 1 ? "partido" : "partidos"} juntos, contra
                los {cuantos} informes de {equipos} equipos de la derecha. Es la
                pregunta de después: no cómo fue un día, sino cómo somos.
              </>
            ) : contraLaLiga ? (
              <>
                Detrás de esa media hay {cuantos} informes de {equipos} equipos,
                así que no la mueve un partido: lo que se ve es cómo se juega en
                la categoría, no cómo jugamos nosotros.
              </>
            ) : (
              <>
                Nuestra media es la de los otros{" "}
                {Math.max(1, nuestros.length - 1)} partidos (sin el que se mira,
                como en Opta): con tan pocos, un partido la mueve entera.
              </>
            )}
          </p></Explicativo>
        </Panel>
      </div>

      {/* La tabla, para quien quiera el número exacto. 20/11/2026 (ronda 7,
          marketing): plegada por defecto; repite el campo de arriba. */}
      <details className="group mt-5 min-w-0">
        <summary className="inline-flex min-h-[40px] cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/10 px-3 text-[13px] font-medium text-[#C8A96B] hover:border-[#C8A96B]/50 [&::-webkit-details-marker]:hidden">
          <Scale size={14} aria-hidden />
          <span className="group-open:hidden">Detalle: las cifras del momento, en columna ▾</span>
          <span className="hidden group-open:inline">Plegar las cifras del momento ▴</span>
        </summary>
        <div className="mt-3">
        <Panel
          title="Las cifras del momento"
          subtitle={`Lo mismo del campo, en columna, por si hace falta el número exacto. La referencia es ${
            contraOtro || contraLaLiga ? nombreReferencia : "nuestra media de la temporada"
          }.`}
          icon={Scale}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.16em] text-white/40">
                  <th className="pb-2 pr-3 font-medium">Métrica</th>
                  <th className="pb-2 pr-3 text-right font-medium">
                    {partido?.rival ?? "Nosotros"}
                  </th>
                  <th className="pb-2 pr-3 text-right font-medium">
                    {contraOtro
                      ? `Media ${otro!.nombre}`
                      : contraLaLiga
                        ? "Media liga"
                        : "Nuestra media"}
                  </th>
                  <th className="pb-2 text-right font-medium" title="Cuánto cambia la cifra respecto a la referencia. El color dice si ese cambio es bueno o malo.">
                    Cambio
                  </th>
                </tr>
              </thead>

              <tbody>
                {fichas.map((f) => (
                  <tr
                    key={f.ficha.rotulo}
                    className="border-t border-white/[0.06]"
                  >
                    <td className="py-2 pr-3 text-white/75">
                      {f.ficha.rotulo}

                      {f.ficha.contra && (
                        <span className="ml-1.5 text-[11px] uppercase tracking-[0.14em] text-white/30">
                          del rival
                        </span>
                      )}
                    </td>

                    <td className="py-2 pr-3 text-right font-semibold tabular-nums text-white">
                      {formateaCelda(f.partido, f.unidad)}
                    </td>

                    <td className="py-2 pr-3 text-right tabular-nums text-white/55">
                      {formateaCelda(f.media, f.unidad)}
                    </td>

                    <td
                      className="py-2 text-right tabular-nums"
                      /* 10/11/2026: el gris de «estilo» medía 2,3 de contraste
                         en modo día; ahora tinta al 70 % y los colores de
                         mejor/peor oscurecidos en día con chipInk. */
                      style={{
                        color:
                          f.diferencia === null || f.mejorAlto === null
                            ? "rgb(var(--rmcf-ink-rgb) / .7)"
                            : chipInk(f.diferencia >= 0 ? MEJOR : PEOR),
                      }}
                    >
                      {f.cambio === null
                        ? ""
                        : `${f.cambio >= 0 ? "+" : ""}${f.cambio.toFixed(0)} %`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        </div>
      </details>
    </>
  );
}

/* 07/12/2026: sin guiones (regla del club): sin dato, la celda queda vacía. */
const formateaCelda = (valor: number | null, unidad: Parameters<typeof formatea>[1]) =>
  valor === null ? "" : formatea(valor, unidad);

/* El cara a cara de Wyscout (26/11/2026): cada cifra del momento elegido, el partido, la referencia y cuánto cambia, con el color del campo. */
function CaraWyscout({ fichas, referencia }: { fichas: ValorFicha[]; referencia: string }) {
  return (
    <div className="min-w-0">
      <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] items-end gap-x-2 border-b border-white/10 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45">
        <span>Cifra</span>
        <span className="text-right">Partido</span>
        <span className="text-right">{referencia.replace(/^Media de /, "Media ")}</span>
        <span className="text-right">Cambio</span>
      </div>
      <ul className="divide-y divide-white/[0.06]">
        {fichas.map((f) => {
          const color = f.diferencia == null || f.mejorAlto == null ? ORO : f.diferencia >= 0 ? MEJOR : PEOR;
          return (
            <li key={f.ficha.rotulo} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_4rem] items-center gap-x-2 py-2 text-[13px]" title={f.ficha.nota}>
              <span className="min-w-0 truncate text-white/80">{f.ficha.rotulo}{f.ficha.contra ? <span className="text-white/40"> · en contra</span> : null}</span>
              <span className="text-right font-semibold tabular-nums text-white">{formatea(f.partido, f.unidad)}</span>
              <span className="text-right tabular-nums text-white/55">{formatea(f.media, f.unidad)}</span>
              <span className="text-right text-[12px] font-semibold tabular-nums" style={{ color: chipInk(color) }}>
                {f.cambio == null ? "" : `${f.cambio > 0 ? "+" : f.cambio < 0 ? "−" : ""}${Math.abs(Math.round(f.cambio))} %`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
