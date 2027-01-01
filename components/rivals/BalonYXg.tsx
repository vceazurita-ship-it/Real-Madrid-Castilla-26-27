"use client";

/**
 * CON BALÓN · ¿LE REGALAMOS EL BALÓN? (Cómo juega, 01/01/2027, idea de X).
 * Un punto por partido del rival: su posesión (o el PPDA de su adversario) en X
 * y el xG que generó (o su xG por remate) en Y, con la mediana de cada eje. El
 * titular dice la fuerza de la relación y la media con más y con menos balón.
 * Tocar un punto abre ese partido en la sala.
 *
 * Datos: `opta:partidos` por `useOptaLigero`; las rojas, de la tabla `marcas` de
 * `opta:directo:<partido>` (los mismos documentos que ya baja «Qué le cuesta
 * perderla»). Cuentas en `lib/rivals/balon-y-xg.ts`.
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { COMPARADO, tinta } from "@/components/data/graficas";
import { nombreCorto } from "@/components/data/visual/EtiquetaEquipo";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { Bloque, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import { anclaPedida } from "@/lib/ancla-pedida";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { fechaCorta, partidosDe } from "@/lib/opta-analisis";
import { casaEquipo } from "@/lib/opta-eventos";
import { balonYXg, GOLES_ABIERTO, MIN_LECTURA, MINUTO_ROJA, type BalonYXg as Datos, type EjeX, type EjeY, type PuntoBalon, type Relacion } from "@/lib/rivals/balon-y-xg";
import { useTramo } from "@/lib/rivals/recorte-partidos";

const ID = "x-idea-2138198590757503186-1";
const TITULO = "¿Le regalamos el balón?";

type Archivo = { partidos?: { partido?: string }[] };
type DocDirecto = { marcas?: TablaOpta };

const dec = (v: number | null, d = 2) => (v == null ? "—" : v.toFixed(d).replace(".", ","));
const conSigno = (v: number) => `${v < 0 ? "−" : "+"}${dec(Math.abs(v))}`;

const EJE_X: Record<EjeX, { eje: string; valor: (v: number) => string; menos: string; mas: string; conMas: string; conMenos: string }> = {
  posesion: { eje: "Posesión", valor: (v) => `${Math.round(v)} %`, menos: "← menos balón", mas: "más balón →", conMas: "con más balón", conMenos: "con menos" },
  ppda: { eje: "PPDA de su adversario", valor: (v) => dec(v, 1), menos: "← más le aprietan", mas: "más espacio →", conMas: "con más espacio", conMenos: "cuando le aprietan" },
};
const EJE_Y: Record<EjeY, { eje: string; unidad: string }> = {
  xg: { eje: "xG que genera", unidad: "xG" },
  remate: { eje: "xG por remate", unidad: "xG por remate" },
};

export function BalonYXg({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && <Contenido equipo={equipo} />}</div>;
}

/** Sin nada que pintar: una línea con el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ children }: { children: string }) {
  if (!anclaPedida(ID)) return null;
  return (
    <p id={ID} className="mb-6 scroll-mt-28 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-[13px] text-white/60">
      {TITULO} {children}
    </p>
  );
}

function Contenido({ equipo }: { equipo: string }) {
  const { opta, cargando } = useOptaLigero();
  const { docs: [archivo] } = useDocsOpta<[Archivo]>("opta:directo:archivo");
  const tramo = useTramo();
  const [ejeX, setEjeX] = useState<EjeX>("posesion");
  const [ejeY, setEjeY] = useState<EjeY>("xg");

  const suyos = useMemo(() => {
    if (!opta) return null;
    const rivalId = casaEquipo(equipo, opta.equipos.map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    return rivalId && rivalId !== CASTILLA_OPTA ? partidosDe(opta.partidos, rivalId).filter((p) => p.otra) : null;
  }, [opta, equipo]);

  /* Los partidos que la sala puede abrir: los del archivo del directo. */
  const ids = useMemo(() => {
    const enSala = new Set((archivo?.partidos ?? []).map((p) => String(p?.partido ?? "")));
    return (suyos ?? []).map((p) => String(p.fila.partido ?? "")).filter((id) => id && enSala.has(id));
  }, [archivo, suyos]);
  const abribles = useMemo(() => new Set(ids), [ids]);

  const { docs: directos, cargando: leyendoRojas } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const { rojas, conMarcas } = useMemo(() => {
    const m = new Map<string, number>();
    let leidos = 0;
    if (!leyendoRojas)
      ids.forEach((id, i) => {
        const tabla = directos[i]?.marcas;
        if (!tabla) return;
        leidos += 1;
        const minutos = aObjetos(tabla)
          .filter((x) => x.tipo === "roja" && num(x.segundo) != null)
          /* El 45+3′ es de la primera parte: cuenta como 45′. */
          .map((x) => (num(x.parte) === 1 ? Math.min(45, num(x.segundo)! / 60) : num(x.segundo)! / 60))
          .filter((min) => min < MINUTO_ROJA);
        if (minutos.length) m.set(id, Math.min(...minutos));
      });
    return { rojas: m, conMarcas: leidos };
    // `directos` es nuevo en cada pintada: bastan los ids y si siguen llegando (misma caché de useDocsOpta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, leyendoRojas]);

  const datos = useMemo(() => (suyos ? balonYXg(suyos, ejeX, ejeY, rojas) : null), [suyos, ejeX, ejeY, rojas]);
  /* El xG total con más y con menos balón se dice siempre, también mirando el xG por remate. */
  const total = useMemo(() => (suyos && ejeY !== "xg" ? balonYXg(suyos, ejeX, "xg", rojas) : null), [suyos, ejeX, ejeY, rojas]);

  if (cargando) return <SinDato>Leyendo sus partidos en Opta…</SinDato>;
  if (!suyos) return <SinDato>Este rival no está en los datos de Opta.</SinDato>;
  if (!suyos.length) return <SinDato>Opta no tiene partidos suyos en este tramo.</SinDato>;

  const X = EJE_X[ejeX];
  const Y = EJE_Y[ejeY];
  const rel = datos?.relacion ?? null;
  const medias = datos ? `${dec(datos.mas.y)} ${Y.unidad} ${X.conMas}, ${dec(datos.menos.y)} ${X.conMenos}` : "";
  const sinRojas = suyos.length - conMarcas;

  return (
    <Bloque
      id={ID}
      className="mb-6"
      titulo={`${TITULO} · su xG según el balón que tiene`}
      frase={!datos ? "Sin dato de Opta para estos ejes" : rel ? `${rel.fuerza === "sin señal" ? "Sin señal" : `Relación ${rel.fuerza}`}: ${medias}` : `Aún sin lectura: ${medias}`}
      info={
        <>
          Un punto por partido del rival {tramo.en} (Opta). Las rayas discontinuas son la mediana de cada eje; «con más» y «con menos» son la media de sus partidos a cada lado de
          la mediana del eje horizontal. PPDA de su adversario: pases que le deja dar por cada acción defensiva; más alto, más espacio. El xG incluye los penaltis. Fuerza, por la r
          de Pearson sin signo: menos de 0,3 sin señal; hasta 0,5 débil; hasta 0,7 moderada; desde 0,7 fuerte. «Puede ser casualidad»: el intervalo del 95 % de la r incluye el cero.
          Una relación no es una causa: quien va perdiendo suele tener más balón. Marcados, sin quitarlos: roja de cualquiera de los dos antes del {MINUTO_ROJA}′ y diferencia final de{" "}
          {GOLES_ABIERTO} goles o más.
          {!leyendoRojas && sinRojas > 0 ? ` En ${sinRojas} de sus ${suyos.length} partidos Opta no nos da las rojas.` : ""}
        </>
      }
    >
      <div className="flex min-w-0 flex-wrap gap-2" data-export-hide>
        <Segmentos<EjeX> etiqueta="Eje horizontal" pequeño valor={ejeX} onCambia={setEjeX} opciones={[{ k: "posesion", t: "Posesión" }, { k: "ppda", t: "Espacio (PPDA)" }]} />
        <Segmentos<EjeY> etiqueta="Eje vertical" pequeño valor={ejeY} onCambia={setEjeY} opciones={[{ k: "xg", t: "xG" }, { k: "remate", t: "xG por remate" }]} />
      </div>

      {datos && (
        <>
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
            {rel ? (
              <>
                <Pastilla color={rel.fuerza === "sin señal" ? ESTADO.neutro : COMPARADO}>{`r ${conSigno(rel.r)} · ${rel.n} partidos`}</Pastilla>
                {rel.fuerza !== "sin señal" && <Pastilla color={rel.firme ? ESTADO.bien : ESTADO.medio}>{rel.firme ? "difícil que sea casualidad" : "puede ser casualidad"}</Pastilla>}
              </>
            ) : (
              <Pastilla color={ESTADO.neutro}>{datos.puntos.length < MIN_LECTURA ? `${datos.puntos.length} de ${MIN_LECTURA} partidos para leerlo` : "sin variación que leer"}</Pastilla>
            )}
            {datos.limpia && <Pastilla color={ESTADO.neutro}>{`sin los marcados: ${datos.limpia.fuerza} (r ${conSigno(datos.limpia.r)})`}</Pastilla>}
          </div>
          {(rel || total) && (
            <p className="mt-2 text-sm leading-6 text-white/75">
              {rel ? lectura(ejeX, ejeY, rel) : ""}
              {total ? ` En xG total: ${dec(total.mas.y)} ${X.conMas} y ${dec(total.menos.y)} ${X.conMenos}.` : ""}
            </p>
          )}
          <Grafica datos={datos} ejeX={ejeX} ejeY={ejeY} abribles={abribles} leyendoRojas={leyendoRojas && ids.length > 0} />
        </>
      )}
    </Bloque>
  );
}

/** Qué hacemos con ello, en una frase. */
function lectura(x: EjeX, y: EjeY, rel: Relacion): string {
  const cola = rel.firme ? "" : " Es una pista, no una certeza.";
  if (rel.fuerza === "sin señal") {
    if (x === "posesion") return y === "xg" ? "Genera parecido con mucho o poco balón: dejárselo no es, por sí solo, ni premio ni castigo." : "Con más balón no remata ni mejor ni peor.";
    return y === "xg" ? "Genera parecido con espacio o apretado: la presión, por sí sola, no le cambia el ataque." : "Con más espacio no remata ni mejor ni peor.";
  }
  const sube = rel.r > 0;
  if (x === "posesion") {
    if (y === "xg") return (sube ? "Vive del balón: cuanto más lo tiene, más genera. Mejor no regalárselo." : "El balón no le ayuda: cuanto más lo tiene, menos genera. Se le puede dejar.") + cola;
    return (sube ? "Con más balón llega a remates mejores." : "Con más balón remata peor: sus tiros son de menos calidad.") + cola;
  }
  if (y === "xg") return (sube ? "Con espacio hace daño: cuanto más le dejan jugar, más genera. Apretarle tiene sentido." : "Genera más cuando le aprietan: ojo a lo que deja la presión a la espalda.") + cola;
  return (sube ? "Con más espacio llega a remates mejores." : "Con más espacio remata peor: sus mejores tiros llegan cuando le aprietan.") + cola;
}

const M = { izq: 40, der: 14, arriba: 24, abajo: 42 };

/** El ancho real de la caja: el texto del gráfico no encoge en el móvil. */
function useAncho() {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(680);
  useEffect(() => {
    const el = caja.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      if (e.contentRect.width > 0) setAncho(Math.round(Math.max(260, e.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { caja, ancho };
}

function marcaDe(p: PuntoBalon): string {
  return [p.roja != null ? `roja en el ${Math.floor(p.roja) + 1}′` : "", p.abierto ? "marcador muy abierto" : ""].filter(Boolean).join(" y ");
}

/** Rombo = roja temprana; cuadrado = marcador muy abierto; círculo = el resto. */
function Forma({ x, y, roja, abierto }: { x: number; y: number; roja: boolean; abierto: boolean }) {
  const borde = { stroke: "var(--background)", strokeWidth: 1.25 };
  if (roja) return <rect x={x - 5.5} y={y - 5.5} width={11} height={11} transform={`rotate(45 ${x} ${y})`} style={{ fill: ESTADO.mal, ...borde }} />;
  if (abierto) return <rect x={x - 5.5} y={y - 5.5} width={11} height={11} rx={1.5} style={{ fill: ESTADO.medio, ...borde }} />;
  return <circle cx={x} cy={y} r={5.5} style={{ fill: tinta(0.55), ...borde }} />;
}

function Grafica({ datos, ejeX, ejeY, abribles, leyendoRojas }: { datos: Datos; ejeX: EjeX; ejeY: EjeY; abribles: ReadonlySet<string>; leyendoRojas: boolean }) {
  const router = useRouter();
  const { caja, ancho: W } = useAncho();
  /* Destacados = los marcados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const { puntos, medianaX, medianaY, relacion } = datos;
  const X = EJE_X[ejeX];
  const Y = EJE_Y[ejeY];
  const H = W < 480 ? 300 : 340;

  const xs = puntos.map((p) => p.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const aire = (maxX - minX || 2) * 0.08;
  const xLo = Math.max(0, minX - aire);
  const xHi = maxX + aire;
  const yHi = Math.max(...puntos.map((p) => p.y)) * 1.12 || 1;
  const xDe = (v: number) => M.izq + ((v - xLo) / (xHi - xLo)) * (W - M.izq - M.der);
  const yDe = (v: number) => M.arriba + (1 - v / yHi) * (H - M.arriba - M.abajo);

  const titulo = (p: PuntoBalon) => {
    const m = marcaDe(p);
    return `${fechaCorta(p.fecha)} · ante ${p.oponente}${p.gf != null && p.gc != null ? ` (${p.gf}-${p.gc})` : ""}: ${X.eje} ${X.valor(p.x)}, ${dec(p.y)} ${Y.unidad}${m ? ` · ${m}` : ""}`;
  };
  const sitios = colocaRotulos(
    puntos.map((p, i) => ({ id: String(i), x: xDe(p.x), y: yDe(p.y), r: 7, texto: nombreCorto(p.oponente), destacado: p.roja != null || p.abierto })),
    rotulos,
    { ancho: W, alto: H - M.abajo },
  );

  /* La tendencia, recortada a la caja del gráfico; sin señal no se pinta. */
  const recta = relacion && relacion.fuerza !== "sin señal" ? [xLo, xHi].map((v) => ({ x: xDe(v), y: yDe(Math.min(yHi, Math.max(0, relacion.a + relacion.b * v))) })) : null;
  const hayRoja = puntos.some((p) => p.roja != null);
  const hayAbierto = puntos.some((p) => p.roja == null && p.abierto);

  return (
    <figure
      className="m-0 mt-3 min-w-0"
      data-grafico-datos={declara({
        titulo: TITULO,
        columnas: [X.eje, Y.eje],
        filas: puntos.map((p) => ({ nombre: `${fechaCorta(p.fecha)} ${p.oponente}`, valores: [Math.round(p.x * 10) / 10, Math.round(p.y * 100) / 100] })),
      })}
    >
      <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} />
      <div ref={caja} className="mt-1 min-w-0">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="group" aria-label={`${X.eje} y ${Y.eje} del rival, un punto por partido`}>
          {[0, yHi / 2, yHi].map((v) => (
            <g key={v}>
              <line x1={M.izq} x2={W - M.der} y1={yDe(v)} y2={yDe(v)} style={{ stroke: tinta(0.08), strokeWidth: 1 }} />
              <text x={M.izq - 5} y={yDe(v) + 4} textAnchor="end" className="font-mono" style={{ fill: tinta(0.6), fontSize: 11 }}>{dec(v, ejeY === "xg" ? 1 : 2)}</text>
            </g>
          ))}
          {[minX, maxX].map((v, i) =>
            i === 1 && maxX === minX ? null : (
              <text key={i} x={xDe(v)} y={H - M.abajo + 15} textAnchor="middle" className="font-mono" style={{ fill: tinta(0.6), fontSize: 11 }}>{X.valor(v)}</text>
            ),
          )}
          <text x={M.izq} y={12} style={{ fill: tinta(0.7), fontSize: 11, fontWeight: 600 }}>{`${Y.eje} · mediana ${dec(medianaY)}`}</text>
          <text x={W - M.der} y={12} textAnchor="end" style={{ fill: tinta(0.7), fontSize: 11, fontWeight: 600 }}>{`mediana ${X.valor(medianaX)}`}</text>
          <text x={M.izq} y={H - 6} style={{ fill: tinta(0.7), fontSize: 11, fontWeight: 600 }}>{X.menos}</text>
          <text x={W - M.der} y={H - 6} textAnchor="end" style={{ fill: tinta(0.7), fontSize: 11, fontWeight: 600 }}>{X.mas}</text>

          <line x1={xDe(medianaX)} x2={xDe(medianaX)} y1={M.arriba} y2={H - M.abajo} strokeDasharray="4 4" style={{ stroke: tinta(0.4), strokeWidth: 1 }} />
          <line x1={M.izq} x2={W - M.der} y1={yDe(medianaY)} y2={yDe(medianaY)} strokeDasharray="4 4" style={{ stroke: tinta(0.4), strokeWidth: 1 }} />
          {recta && <line x1={recta[0].x} y1={recta[0].y} x2={recta[1].x} y2={recta[1].y} style={{ stroke: COMPARADO, strokeWidth: 2.5, strokeLinecap: "round" }} />}

          {puntos.map((p, i) => {
            const [x, y] = [xDe(p.x), yDe(p.y)];
            const st = sitios.get(String(i));
            const dentro = (
              <>
                <title>{titulo(p)}</title>
                <circle cx={x} cy={y} r={13} style={{ fill: "transparent" }} />
                <Forma x={x} y={y} roja={p.roja != null} abierto={p.abierto} />
                {st && (
                  <text x={st.x} y={st.y} textAnchor={st.ancla} style={{ ...FONDO_ROTULO, fill: tinta(0.8), fontSize: 11 }}>{nombreCorto(p.oponente)}</text>
                )}
              </>
            );
            if (!abribles.has(p.partido)) return <g key={p.partido || i}>{dentro}</g>;
            const href = `/directo?partido=${encodeURIComponent(p.partido)}`;
            return (
              <a
                key={p.partido}
                href={href}
                aria-label={`${titulo(p)}. Abrir el partido`}
                className="cursor-pointer"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  router.push(href);
                }}
              >
                {dentro}
              </a>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
        {abribles.size > 0 && <span>Toca un punto para abrir el partido</span>}
        {hayRoja && <Clave roja texto={`Roja antes del ${MINUTO_ROJA}′`} />}
        {hayAbierto && <Clave texto={`Ganado o perdido por ${GOLES_ABIERTO} o más`} />}
        {leyendoRojas && <span>Buscando expulsiones…</span>}
      </figcaption>
    </figure>
  );
}

function Clave({ roja = false, texto }: { roja?: boolean; texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="16" height="16" aria-hidden className="shrink-0"><Forma x={8} y={8} roja={roja} abierto /></svg>
      {texto}
    </span>
  );
}
