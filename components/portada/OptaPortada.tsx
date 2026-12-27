"use client";

/**
 * OPTA EN LA PORTADA (10/11/2026): una tarjeta para el día a día.
 *
 * - **Frente a frente**: el próximo rival (calendario de BeSoccer, cruzado
 *   con Opta por `casaEquipo`, como en 11 metros) y el Castilla en cuatro
 *   cifras por partido con su puesto en el grupo: xG a favor, xG en contra,
 *   PPDA y xG a balón parado. Si el rival no casa con Opta o no es del
 *   grupo, sale sólo el Castilla.
 * - **Lo que dicen las cifras** (17/11/2026): las dos conclusiones que más
 *   pesan del rival (tercio de arriba o de abajo de su grupo), con su cifra,
 *   la nuestra y, desde el 18/11/2026, la orden («→ qué hacemos»); la que es
 *   tendencia (balón parado) nunca abre. Cada fila del gráfico lleva su
 *   sentido («más es mejor», «menos es mejor») bajo la pista.
 *
 * 10/11/2026 (expertos): la base en el título («11 partidos»), «puesto en el
 * grupo» como cabecera de la columna, «xG» y «PPDA» explicados la primera vez
 * y el balón parado marcado como tendencia (pocos remates por partido).
 * 17/11/2026: fuera «El último partido» (lo cuenta ya «El último partido en
 * 3D» con las mismas cifras).
 *
 * 25/12/2026 (ronda 2): las órdenes («→ qué hacemos») suben al héroe, bajo la
 * tarjeta oscura del rival (`OrdenesRival`), con la nuestra de balón parado si
 * estamos en el tercio de abajo; aquí quedan el titular y el gráfico, con las
 * siglas escritas («Goles esperados (xG)», el PPDA explicado en su fila).
 *
 * Sólo documentos ligeros al abrir la portada (`opta:meta`, `opta:equipos`,
 * `opta:partidos`, ≈0,5 MB, compartidos con «Análisis de datos»). Mientras
 * carga, la tarjeta ya tiene su alto: no empuja la portada.
 */

import Link from "next/link";
import { useMemo } from "react";
import { ChevronRight, Database } from "lucide-react";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";

import { COMPARADO, ORO, colorPercentil, tinta } from "@/components/data/graficas";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import { trackModuleVisit } from "@/lib/module-usage";
import { ponEquipoElegido } from "@/lib/data-analisis/eleccion-compartida";
import { CASTILLA_OPTA } from "@/lib/opta";
import { nombreEquipo, partidosDe, valorEquipo, type Fila } from "@/lib/opta-analisis";
import { contextoGrupo, equipoOptaDe, hastaElPartido, type FilaLab, type MetricaLab } from "@/lib/opta-laboratorio";
import { SelloFuente } from "@/components/ui/SelloFuente";
import { CabeceraBloque } from "@/components/portada/CabeceraBloque";

/** Lo que se lee bajo el nombre de cada fila: la sigla explicada y el sentido. */
const AYUDA: Record<string, string> = {
  ExpG: "goles esperados",
  ExpGAg: "goles esperados que concede",
  PPDA: "pases que deja dar antes de presionar",
  xGSetPly: "córner y falta, sin penaltis",
};

/**
 * El sentido de cada fila, dentro del propio gráfico (18/11/2026, ronda 22,
 * análisis): bajo la pista, a la derecha (donde está «mejor»), no sólo en la
 * leyenda de arriba.
 */
const SENTIDO: Record<string, string> = {
  ExpG: "más es mejor",
  ExpGAg: "menos es mejor",
  PPDA: "menos es más presión",
  xGSetPly: "más es mejor",
};

/**
 * La base del balón parado (11/11/2026, análisis y fútbol): cuántas ocasiones
 * a balón parado y cuántos córners lleva cada uno en la temporada, de la misma
 * fila de Opta del equipo. Sin las dos columnas, no sale nada.
 */
function baseAbp(fila: Fila | undefined, partidos: number): { remates: number | null; texto: string } {
  if (!fila) return { remates: null, texto: "" };
  const ocasiones = valorEquipo(fila, "ChncSetPl", "total");
  const corners = valorEquipo(fila, "Corners", "total");
  /* 16/11/2026 (marketing): cada cifra con su base: son totales de la temporada, no por partido.
     17/11/2026 (ronda 21, análisis): con los partidos al lado, que es lo que dice por qué es tendencia. */
  const partes = [
    ocasiones != null ? `${Math.round(ocasiones)} remates a balón parado` : "",
    corners != null ? `${Math.round(corners)} córners` : "",
  ].filter(Boolean);
  if (!partes.length) return { remates: null, texto: "" };
  return {
    remates: ocasiones == null ? null : Math.round(ocasiones),
    texto: `${partes.join(" y ")} en ${partidos} ${partidos === 1 ? "partido" : "partidos"}`,
  };
}

/** «grupo de 20 equipos»: la única forma de decir la población en todo el bloque (17/11/2026, ronda 21). */
const grupoDe = (n: number) => `grupo de ${n} equipos`;

/**
 * Las filas que se leen como tendencia: el xG a balón parado sale de uno o dos
 * remates por partido, y unas décimas lo mueven varios puestos. Se marca en el
 * propio gráfico (puntos huecos y el rótulo), no sólo en el texto.
 */
const ES_TENDENCIA = new Set(["xGSetPly"]);

/** Las cuatro de la tarjeta, todas por partido. */
const CLAVE: MetricaLab[] = [
  /* 25/12/2026 (ronda 2, fútbol y análisis): la sigla explicada a la vista, no sólo al ⓘ. */
  { a: "ExpG", nombre: "Goles esperados a favor (xG)", comoLeer: "Goles esperados de sus remates, por partido." },
  { a: "ExpGAg", nombre: "Goles esperados en contra (xG)", comoLeer: "Goles esperados de los remates que le hacen, por partido." },
  { a: "PPDA", nombre: "PPDA", comoLeer: "Pases que deja dar al rival por cada acción defensiva: cuanto más bajo, más presiona." },
  { a: "xGSetPly", nombre: "Goles esperados a balón parado (xG)", comoLeer: "Goles esperados de sus remates a balón parado (sin penaltis), por partido." },
];

const coma = (v: number, d: number) => v.toFixed(d).replace(".", ",");
/* 18/11/2026 (ronda 22, fútbol): una cifra, un formato: xG y PPDA por partido con un decimal.
   25/12/2026 (marketing: «0,2 · 20.º de 20» frente a «0,2 · 17.º»): el xG a balón parado, con dos; con uno, dos puestos distintos parecían la misma cifra. */
const decimalesDe = (a: string) => (a === "xGSetPly" ? 2 : 1);
const valorTexto = (x: FilaLab) => (x.pos.valor == null ? "" : coma(x.pos.valor, decimalesDe(x.a)));

/**
 * 25/12/2026 (ronda 2, los tres jueces): las cuentas, en un hook que comparten
 * el bloque del gráfico (`OptaPortada`) y las órdenes que van en el héroe, bajo
 * la tarjeta oscura del rival (`OrdenesRival`). Los documentos son los mismos
 * (`useOptaLigero` los guarda una vez).
 */
function useLecturasOpta() {
  const { opta, cargando } = useOptaLigero();
  const proximo = useProximoRival();

  const nuestro = useMemo(() => (opta ? contextoGrupo(opta.equipos, opta.grupos, CASTILLA_OPTA, CLAVE, opta.catalogo) : []), [opta]);
  const idRival = useMemo(() => (opta && proximo ? equipoOptaDe(proximo, opta.equipos) : null), [opta, proximo]);
  const suyo = useMemo(
    () =>
      opta && idRival && idRival !== CASTILLA_OPTA && opta.grupos.get(idRival) === opta.grupos.get(CASTILLA_OPTA)
        ? contextoGrupo(opta.equipos, opta.grupos, idRival, CLAVE, opta.catalogo)
        : [],
    [opta, idRival],
  );
  const rival = useMemo(() => {
    const f = opta?.equipos.find((e) => e.teamId === idRival);
    return f && suyo.length ? nombreEquipo(f) : "";
  }, [opta, idRival, suyo]);
  const filaNuestra = opta?.equipos.find((e) => e.teamId === CASTILLA_OPTA);
  const filaSuya = rival ? opta?.equipos.find((e) => e.teamId === idRival) : undefined;
  /* Los partidos de cada uno, para la base del balón parado. */
  const jugadosSuyos = useMemo(() => (opta && idRival ? partidosDe(opta.partidos, idRival).length : 0), [opta, idRival]);
  const jugados = opta ? partidosDe(opta.partidos, CASTILLA_OPTA).length : 0;
  const conclusiones = opta && rival ? lecturas(nuestro, suyo, rival, baseAbp(filaSuya, jugadosSuyos).texto) : [];
  const propia = opta ? flojoNuestroAbp(nuestro, baseAbp(filaNuestra, jugados).texto) : null;
  return { opta, cargando, nuestro, suyo, rival, filaNuestra, filaSuya, jugadosSuyos, jugados, conclusiones, propia };
}

export function OptaPortada() {
  const { opta, cargando, nuestro, suyo, rival, filaNuestra, filaSuya, jugadosSuyos, jugados } = useLecturasOpta();

  if (cargando) {
    /* El alto de la tarjeta de verdad (cabecera y cuerpo): que la portada no salte al llegar. */
    return (
      <div role="status" aria-label="Cargando las cifras de Opta" className="portada-tarjeta p-4 sm:p-6">
        <div className="h-9 w-56 animate-pulse rounded-xl bg-white/[0.05]" />
        <div className="portada-celda mt-5 h-[300px] animate-pulse" />
      </div>
    );
  }
  if (!opta || !nuestro.length) return null;

  const hasta = hastaElPartido(opta.meta, opta.partidos);
  const deCuantos = nuestro[0]?.pos.deCuantos ?? 0;
  const poblacion = grupoDe(deCuantos);

  /*
   * 17/11/2026 (ronda 21, marketing): cada fila abre «Un equipo de un vistazo»
   * de Análisis de datos con el rival ya elegido. La pantalla no lee la URL
   * para esto: se deja el nombre en la elección compartida de sus lecturas
   * (`ponEquipoElegido`) al pulsar, y `?equipo=` queda en el enlace para quien
   * lo copie.
   */
  const equipoFila = rival || "Real Madrid Castilla";
  const hrefFila = `/data-analisis?area=equipo&equipo=${encodeURIComponent(equipoFila)}`;
  const abreFila = () => {
    ponEquipoElegido(equipoFila);
    trackModuleVisit("/data-analisis");
  };

  /*
   * 17/11/2026 (ronda 20, los tres jueces): el bloque es el ÚNICO sitio de
   * las cifras del rival en la portada (la tarjeta oscura del héroe ya no las
   * repite). Abre con la conclusión como titular, sigue con el gráfico
   * «Frente a frente» (puesto en el grupo de cada uno, a la derecha mejor,
   * con la mediana) y debajo, a lo ancho, las dos lecturas con su toque.
   */
  /* 25/12/2026 (ronda 2): las órdenes suben al héroe, bajo la tarjeta del rival (`OrdenesRival`); aquí queda el titular con su cifra y el gráfico. */
  /* 27/12/2026 (los tres jueces): el titular repetía palabra por palabra la primera orden de «Contra …» (en el héroe) y su explicación de PPDA. Ahora dice la comparación del cara a cara, que no está arriba. */
  const principal = rival ? caraACara(nuestro, suyo, rival) : null;

  return (
    <section id="opta-portada" className="portada-tarjeta min-w-0 scroll-mt-24 p-4 sm:p-6" aria-label="Opta de un vistazo">
      {/* 16/11/2026 (marketing): la fuente y su base, una sola vez, en la cabecera del bloque. */}
      <CabeceraBloque
        icono={Database}
        titulo={rival ? `${rival} frente a nosotros` : "El Castilla en el grupo"}
        /* 20/11/2026 (ronda 4, análisis): la población y la base, una sola vez aquí; ni el sello, ni los titulares, ni las lecturas las repiten. */
        sub={`Opta · media por partido y puesto en el ${poblacion} · ${jugados} ${jugados === 1 ? "partido" : "partidos"}${rival && jugadosSuyos && jugadosSuyos !== jugados ? ` (${rival}, ${jugadosSuyos})` : ""}`}
        accion={
          <p className="flex flex-wrap items-center gap-2 text-[12px] text-white/60">
            <SelloFuente fuente="opta" hasta={hasta ? `hasta el ${hasta}` : undefined} />
          </p>
        }
      />

      {principal ? (
        <div className="mt-5 flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-[280px]" style={{ boxShadow: `inset 3px 0 0 ${principal.color}`, paddingLeft: 14 }}>
            {/* 17/12/2026 (estilo visual común): el titular con su cifra y, al ⓘ, la base (su media y la nuestra). */}
            <p className="flex flex-wrap items-center gap-x-1.5">
              <span className="fuente-club text-[22px] font-bold uppercase leading-tight text-white sm:text-[26px]">{principal.titular}</span>
              <InfoTip etiqueta="De dónde sale">{principal.base}</InfoTip>
            </p>
          </div>
        </div>
      ) : null}

      {/* ---------- frente a frente: el gráfico ---------- */}
      <div className="portada-celda mt-4 min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-white/70">
          <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: ORO }}>
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} />
            Castilla
          </span>
          {rival ? (
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: COMPARADO }}>
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARADO }} />
              {rival}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-3 w-px bg-white/40" />
            mediana del grupo
          </span>
          <span className="ml-auto inline-flex items-center gap-1 font-semibold text-white/60">
            a la derecha, mejor →
            {/* 17/12/2026 (estilo visual común): de dónde sale cada cifra, qué es cada métrica y su sentido, y la base de la tendencia, al ⓘ. */}
            <InfoTip etiqueta="Cómo se lee: frente a frente">
              <span className="block">Media por partido de la temporada, con todos sus partidos de Opta. Cada pista va del peor del grupo (izquierda) al mejor (derecha); la raya, la mediana.</span>
              {nuestro.map((x) => (
                <span key={x.a} className="mt-1 block">
                  <b className="font-semibold text-white">{x.nombre}</b>
                  {AYUDA[x.a] ? `: ${AYUDA[x.a]}` : ""}
                  {SENTIDO[x.a] ? ` · ${SENTIDO[x.a]}` : ""}
                </span>
              ))}
              {(() => {
                const bN = baseAbp(filaNuestra, jugados);
                const bS = rival ? baseAbp(filaSuya, jugadosSuyos) : null;
                return bN?.texto || bS?.texto ? (
                  <span className="mt-1.5 block">
                    Pocos remates a balón parado, léase como tendencia: {bN?.texto ? `Castilla, ${bN.texto}` : ""}
                    {bN?.texto && bS?.texto ? " · " : ""}
                    {bS?.texto ? `${rival}, ${bS.texto}` : ""}
                  </span>
                ) : null;
              })()}
            </InfoTip>
          </span>
        </div>

        <ul className="mt-3 divide-y divide-white/[0.06]">
          {nuestro.map((x) => {
            const r = suyo.find((s) => s.a === x.a);
            const tendencia = ES_TENDENCIA.has(x.a);
            return (
              <li key={x.a}>
                <Link
                  href={hrefFila}
                  onClick={abreFila}
                  title={`${x.nombre}${AYUDA[x.a] ? ` (${AYUDA[x.a]})` : ""}${SENTIDO[x.a] ? ` · ${SENTIDO[x.a]}` : ""}. ${x.comoLeer} Abre ${equipoFila} en Análisis de datos.`}
                  className="group -mx-2 grid min-w-0 gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition-colors hover:bg-white/[0.03] sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)_auto_16px] sm:items-center"
                >
                  <span className="block min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[14px] font-semibold leading-tight text-white/90">{x.nombre}</span>
                      {tendencia ? <Pastilla color={ESTADO.neutro} titulo="Pocos remates: léase como tendencia">tendencia</Pastilla> : null}
                    </span>
                    {/* 25/12/2026 (ronda 2, fútbol y análisis): el PPDA explicado en su fila, a la vista. */}
                    {x.a === "PPDA" ? <span className="mt-0.5 block text-[12px] leading-snug text-white/60">pases que deja dar antes de presionar; menos es más presión</span> : null}
                  </span>

                  <span className="block min-w-0">
                    <Pista nuestro={x} suyo={rival ? r : undefined} hueca={tendencia} />
                  </span>

                  <span className="flex items-baseline justify-between gap-4 tabular-nums sm:justify-end">
                    <Valor x={x} color={ORO} />
                    {rival && r ? <Valor x={r} color={COMPARADO} /> : null}
                  </span>

                  <ChevronRight className="hidden h-4 w-4 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-white/70 sm:block" aria-hidden />

                  {/* 17/11/2026 (ronda 21, análisis): la base de la tendencia. 17/12/2026: al ⓘ de la leyenda. */}
                </Link>
              </li>
            );
          })}
        </ul>

        <Link
          href="/data-analisis?area=estilos"
          onClick={() => trackModuleVisit("/data-analisis")}
          className="group mt-2 inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-white/70 transition-colors duration-300 hover:text-[#D8B45A]"
          title="Los estilos de la categoría: dominio, peligro y solidez de cada equipo"
        >
          Los estilos de la categoría
          <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
        </Link>
      </div>

    </section>
  );
}

/**
 * La pista del puesto (17/11/2026, ronda 20): del peor (izquierda) al mejor
 * (derecha) del grupo, con el tercio de abajo en naranja tenue, el de arriba
 * en verde tenue, la mediana en el centro y un punto por equipo.
 */
function Pista({ nuestro, suyo, hueca = false }: { nuestro: FilaLab; suyo?: FilaLab; hueca?: boolean }) {
  const lugar = (x: FilaLab) => {
    const { puesto, deCuantos } = x.pos;
    if (!puesto || deCuantos < 2) return null;
    return ((deCuantos - puesto) / (deCuantos - 1)) * 100;
  };
  const a = lugar(nuestro);
  const b = suyo ? lugar(suyo) : null;
  const estilo = nuestro.mejor === null;

  return (
    <div className="relative h-7 min-w-0" aria-hidden>
      <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-white/[0.07]">
        {!estilo ? (
          <>
            <span className="absolute inset-y-0 left-0 w-1/3" style={{ background: "rgba(249,115,22,.16)" }} />
            <span className="absolute inset-y-0 right-0 w-1/3" style={{ background: "rgba(16,185,129,.16)" }} />
          </>
        ) : null}
      </div>
      <span className="absolute left-1/2 top-0 h-full w-px bg-white/40" />
      {/* Tendencia (17/11/2026, ronda 21): el punto hueco dice en el propio gráfico que es poca muestra. */}
      {b != null ? (
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--portada-sup-2)]"
          style={hueca ? { left: `${b}%`, border: `3px solid ${COMPARADO}`, background: "var(--portada-sup-2)" } : { left: `${b}%`, background: COMPARADO }}
        />
      ) : null}
      {a != null ? (
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--portada-sup-2)]"
          style={hueca ? { left: `${a}%`, border: `3px solid ${ORO}`, background: "var(--portada-sup-2)" } : { left: `${a}%`, background: ORO }}
        />
      ) : null}
    </div>
  );
}

/** La cifra de cada uno con su puesto, en su color (oro el Castilla, azul el rival). */
function Valor({ x, color }: { x: FilaLab; color: string }) {
  const puesto = x.pos.puesto;
  return (
    <span className="min-w-[64px] text-right">
      <span className="block font-mono text-[24px] font-bold leading-none tabular-nums sm:text-[26px]" style={{ color }}>
        {valorTexto(x)}
      </span>
      {puesto ? (
        <span
          className="mt-0.5 block text-[12px] font-semibold"
          style={{ color: x.mejor === null ? tinta(0.55) : colorPercentil(x.pos.percentil) }}
          title={`Puesto ${puesto} de ${x.pos.deCuantos} del grupo, del mejor al peor`}
        >
          {puesto}.º de {x.pos.deCuantos}
        </span>
      ) : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  La lectura: una conclusión por fila (17/11/2026)                   */
/* ------------------------------------------------------------------ */

type Lectura = { a: string; titular: string; base: string; orden: string; color: string; peso: number; tendencia: boolean; explica?: string; propia?: boolean };

/** En qué se mide cada titular («18.º de 20 en PPDA»). */
const EN_QUE: Record<string, string> = {
  ExpG: "en goles esperados (xG)",
  ExpGAg: "en goles esperados en contra (xG)",
  PPDA: "en PPDA",
  xGSetPly: "en xG a balón parado",
};
/** La sigla explicada bajo el titular, cuando la lleva. */
const EXPLICA: Record<string, string> = {
  PPDA: "PPDA: pases que deja dar antes de presionar; menos es más presión.",
  ExpG: "xG: goles esperados de sus remates, por partido.",
  ExpGAg: "xG en contra: goles esperados de los remates que le hacen, por partido.",
  xGSetPly: "xG a balón parado: goles esperados de córners y faltas, sin penaltis.",
};

/**
 * A un toque, la pantalla de cada lectura (20/11/2026, ronda 4, marketing):
 * el balón parado, a ABP del rival con él ya elegido; el resto, a su equipo
 * en Análisis de datos (presión, peligro y solidez se ven allí).
 */
function EnlaceLectura({ lectura, rival, hrefFila, abreFila }: { lectura: Lectura; rival: string; hrefFila: string; abreFila: () => void }) {
  const abp = lectura.a === "xGSetPly";
  /* 25/12/2026 (ronda 2, análisis): nuestro balón parado flojo lleva al informe de ABP ofensivo. */
  const href = lectura.propia ? "/abp-informe" : abp ? `/scout-rival-abp?equipo=${encodeURIComponent(rival)}` : hrefFila;
  const texto = lectura.propia ? "Nuestro informe de ABP" : abp ? `El ABP de ${rival}` : lectura.a === "PPDA" ? `Cómo presiona ${rival}` : `${rival}, en Análisis de datos`;

  return (
    <Link
      href={href}
      onClick={() => (lectura.propia ? trackModuleVisit("/abp-informe") : abp ? trackModuleVisit("/scout-rival-abp") : abreFila())}
      className="group mt-1.5 inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold"
      style={{ color: "var(--rmcf-gold-ink)" }}
    >
      {texto}
      <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

/** Qué quiere decir cada métrica del rival cuando es de las mejores o de las peores del grupo. */
/* 18/11/2026 (ronda 22, fútbol): cada lectura con su orden: qué hacemos contra eso. */
const FRASES: Record<string, { fuerte: string; flojo: string; ordenFuerte: string; ordenFlojo: string }> = {
  xGSetPly: {
    fuerte: "Ojo a su balón parado",
    flojo: "Su balón parado apenas genera",
    ordenFuerte: "defensa del balón parado en la semana: marcas, primer palo y rechace",
    ordenFlojo: "no regalarle faltas laterales ni córners: su peligro está en el juego, no en la pelota parada",
  },
  PPDA: {
    fuerte: "Presiona de los que más",
    flojo: "Presiona poco y deja salir jugando",
    ordenFuerte: "salida en corto con apoyos por dentro o balón al espacio a la espalda de su presión",
    /* 27/12/2026 (fútbol): a un equipo que presiona poco no se le «atrae», porque espera; se le fija con la conducción. */
    ordenFlojo: "salir con los centrales en conducción hasta fijar a un rival, circular rápido y buscar al hombre libre entre líneas",
  },
  ExpG: {
    fuerte: "Genera mucho peligro",
    flojo: "Genera poco peligro",
    ordenFuerte: "defensa del área: vigilancias y cerrar su remate",
    ordenFlojo: "bloque más alto y asumir riesgo arriba: le cuesta llegar",
  },
  ExpGAg: {
    fuerte: "Concede poco y cuesta hacerle ocasiones",
    flojo: "Concede mucho y por ahí se le hace daño",
    ordenFuerte: "paciencia con balón: circular para abrirle y llegar al área con segunda línea",
    ordenFlojo: "atacar el área con gente: llegadas desde segunda línea y remate",
  },
};

/**
 * Las dos conclusiones que más pesan para preparar al rival: las métricas en
 * las que está en el tercio de arriba o en el de abajo de su grupo, primero
 * las más extremas, con la nuestra al lado. Si ninguna se sale de la media,
 * no se dice nada (la tabla ya lo cuenta).
 */
function lecturas(nuestro: FilaLab[], suyo: FilaLab[], rival: string, baseTendencia: string): Lectura[] {
  const salen: Lectura[] = [];

  for (const r of suyo) {
    const frase = FRASES[r.a];
    const { puesto, deCuantos, valor } = r.pos;

    if (!frase || !puesto || !deCuantos || valor == null) continue;

    const fuerte = puesto <= Math.ceil(deCuantos / 3);
    const flojo = puesto > Math.floor((2 * deCuantos) / 3);

    if (!fuerte && !flojo) continue;

    const n = nuestro.find((x) => x.a === r.a);
    const decimales = decimalesDe(r.a);
    const unidad = r.a === "PPDA" ? "pases por acción defensiva" : "xG por partido";
    /* 18/11/2026 (ronda 23): cada media con su base («nuestra media, 11,9 en 12 partidos»). */
    /* 20/11/2026 (ronda 4, análisis): sin «en 12 partidos» en cada frase; la base va una vez en la cabecera. */
    const nuestra = n?.pos.puesto && n.pos.valor != null ? ` · la nuestra, ${coma(n.pos.valor, decimales)} (${n.pos.puesto}.º)` : "";

    salen.push({
      a: r.a,
      /* 17/11/2026 (ronda 21, análisis): la población con la misma fórmula que el subtítulo y la leyenda. */
      /* 25/12/2026 (ronda 2, marketing): sin dos «:»; el puesto, con « · » y en qué se mide. */
      titular: `${fuerte ? frase.fuerte : frase.flojo} · ${puesto}.º de ${deCuantos} ${EN_QUE[r.a] ?? ""}`.trim(),
      explica: EXPLICA[r.a],
      base: `${rival}, ${coma(valor, decimales)} ${unidad}${nuestra}${ES_TENDENCIA.has(r.a) && baseTendencia ? ` · tendencia: ${baseTendencia}` : ""}`,
      orden: fuerte ? frase.ordenFuerte : frase.ordenFlojo,
      tendencia: ES_TENDENCIA.has(r.a),
      /* Lo que es una amenaza del rival, en naranja; por donde se le puede hacer daño, en verde. */
      color: fuerte ? "#F97316" : "#10B981",
      peso: Math.min(puesto, deCuantos + 1 - puesto),
    });
  }

  /* 18/11/2026 (ronda 22, guionista): la conclusión más sólida abre; la que es tendencia (poca muestra) nunca es el titular. */
  return salen.sort((x, y) => Number(x.tendencia) - Number(y.tendencia) || x.peso - y.peso).slice(0, 3);
}


/**
 * EL CARA A CARA (27/12/2026, los tres jueces): el titular del bloque «… frente
 * a nosotros» dice dónde más nos separamos del rival en el grupo, con las dos
 * cifras: «Encajamos menos que ellos: 1,0 frente a 1,6 goles esperados en
 * contra por partido». Se elige la métrica con más puestos de diferencia; el
 * balón parado (tendencia, poca muestra) no abre. El puesto 1 es siempre el
 * mejor del grupo (para PPDA, el que más presiona).
 */
const CARA: Record<string, { mejor: string; peor: string; unidad: string }> = {
  ExpGAg: { mejor: "Encajamos menos que ellos", peor: "Nos generan más que a ellos", unidad: "goles esperados en contra por partido" },
  ExpG: { mejor: "Generamos más que ellos", peor: "Generan más que nosotros", unidad: "goles esperados a favor por partido" },
  PPDA: { mejor: "Presionamos más que ellos", peor: "Presionan más que nosotros", unidad: "pases que dejamos dar antes de presionar" },
};

function caraACara(nuestro: FilaLab[], suyo: FilaLab[], rival: string): { titular: string; base: string; color: string } | null {
  let elegida: { n: FilaLab; r: FilaLab; dif: number } | null = null;
  for (const n of nuestro) {
    const r = suyo.find((x) => x.a === n.a);
    if (!CARA[n.a] || !r || !n.pos.puesto || !r.pos.puesto || n.pos.valor == null || r.pos.valor == null) continue;
    const dif = r.pos.puesto - n.pos.puesto;
    if (dif !== 0 && (!elegida || Math.abs(dif) > Math.abs(elegida.dif))) elegida = { n, r, dif };
  }
  if (!elegida) return null;
  const { n, r, dif } = elegida;
  const frase = CARA[n.a];
  const d = decimalesDe(n.a);
  const deCuantos = n.pos.deCuantos;
  return {
    titular: `${dif > 0 ? frase.mejor : frase.peor}: ${coma(n.pos.valor!, d)} frente a ${coma(r.pos.valor!, d)} ${frase.unidad}`,
    base: `Castilla ${coma(n.pos.valor!, d)} (${n.pos.puesto}.º de ${deCuantos}) · ${rival} ${coma(r.pos.valor!, d)} (${r.pos.puesto}.º). Es la métrica en la que más puestos nos separan (${Math.abs(dif)}). Opta, media por partido.`,
    /* Verde si vamos por delante; naranja si es una amenaza. */
    color: dif > 0 ? "#10B981" : "#F97316",
  };
}

/**
 * Nuestro balón parado, cuando genera poco (25/12/2026, ronda 2, análisis:
 * «somos 20.º de 20 en xG a balón parado y ninguna conclusión lo dice»):
 * sólo si estamos en el tercio de abajo del grupo. Es tendencia (uno o dos
 * remates por partido), y lo dice su base.
 */
function flojoNuestroAbp(nuestro: FilaLab[], baseTendencia: string): Lectura | null {
  const n = nuestro.find((x) => x.a === "xGSetPly");
  if (!n) return null;
  const { puesto, deCuantos, valor } = n.pos;
  if (!puesto || !deCuantos || valor == null) return null;
  if (puesto <= Math.floor((2 * deCuantos) / 3)) return null;
  const v = coma(valor, decimalesDe("xGSetPly"));
  return {
    a: "xGSetPly-propio",
    titular: `Nuestro balón parado genera poco · ${v} por partido, ${puesto}.º de ${deCuantos}`,
    explica: EXPLICA.xGSetPly,
    base: `Castilla, ${v} xG a balón parado por partido${baseTendencia ? ` · tendencia: ${baseTendencia}` : ""}`,
    orden: "más remate en córners y faltas a favor: repasar el ABP ofensivo en la semana",
    color: "#F97316",
    peso: deCuantos + 1 - puesto,
    tendencia: true,
    propia: true,
  };
}

/**
 * LAS ÓRDENES CONTRA EL RIVAL, EN EL HÉROE (25/12/2026, ronda 2, los tres
 * jueces): en escritorio llenan el hueco bajo la tarjeta oscura del rival y en
 * el móvil van justo debajo de ella (antes quedaban tras los últimos 5, la
 * liga y los goles frente a lo esperado). Las del rival primero y, si nuestro
 * balón parado está en el tercio de abajo, su tarjeta al final. El gráfico
 * «frente a frente» sigue en su bloque, más abajo.
 */
export function OrdenesRival() {
  const { opta, cargando, rival, conclusiones, propia, nuestro } = useLecturasOpta();

  if (cargando) return <div aria-hidden className="portada-celda h-[180px] min-w-0 animate-pulse" />;
  if (!opta || !nuestro.length) return null;

  const todas = [...conclusiones, ...(propia ? [propia] : [])];
  if (!todas.length) return null;

  const equipoFila = rival || "Real Madrid Castilla";
  const hrefFila = `/data-analisis?area=equipo&equipo=${encodeURIComponent(equipoFila)}`;
  const abreFila = () => {
    ponEquipoElegido(equipoFila);
    trackModuleVisit("/data-analisis");
  };

  return (
    <section className="portada-celda min-w-0 p-4" aria-label={rival ? `Qué hacemos contra ${rival}` : "Qué dicen las cifras"}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/65">
          {rival ? `Contra ${rival} · ${todas.length} ${todas.length === 1 ? "orden" : "órdenes"}` : "Lo que dicen las cifras"}
        </p>
        <a href="#opta-portada" className="inline-flex min-h-9 items-center gap-1 text-[12px] font-semibold text-white/60 hover:text-white">
          Frente a frente ↓
        </a>
      </div>
      <ul className="mt-2 grid gap-2.5">
        {todas.map((c) => (
          <li key={c.a} className="min-w-0 pl-3" style={{ boxShadow: `inset 3px 0 0 ${c.color}` }}>
            <p className="flex flex-wrap items-center gap-x-1.5">
              <span className="text-[14px] font-semibold leading-snug text-white">{c.titular}</span>
              <InfoTip etiqueta="De dónde sale">{c.base}</InfoTip>
            </p>
            {c.explica && (c.a === "PPDA" || c.propia) ? <p className="mt-0.5 text-[12px] leading-snug text-white/60">{c.explica}</p> : null}
            <p className="mt-1 text-[13px] font-semibold leading-snug text-white/90">
              <span style={{ color: "var(--rmcf-gold-ink)" }}>→</span> {c.orden}
            </p>
            <EnlaceLectura lectura={c} rival={rival} hrefFila={hrefFila} abreFila={abreFila} />
          </li>
        ))}
      </ul>
    </section>
  );
}
