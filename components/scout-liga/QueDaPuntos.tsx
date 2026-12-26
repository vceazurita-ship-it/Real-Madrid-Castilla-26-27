"use client";

/*
| ¿QUÉ ESTILO DA PUNTOS? (26/12/2026, idea de X)
|
| La segunda vista del «Mapa de estilos» de /scout-liga-equipos: % de pases
| largos contra puntos por partido (o xG a favor, o pases al área) de los 40
| equipos, con su recta de tendencia, y debajo la correlación de cinco rasgos
| de estilo con los puntos. Las cuentas, en lib/scout-liga/que-da-puntos.ts.
| `?mapa=puntos` abre esta vista.
*/

import { useMemo, useState, type ReactNode } from "react";
import { Map as MapaIcono } from "lucide-react";

import { COMPARADO, EscudoPunto, ORO, ladoEscudo, tinta, type RolEscudo } from "@/components/data/graficas";
import { nombreCorto, useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { InterruptorNombres, colocaRotulos, useEscudosVisibles, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { declara } from "@/lib/export/vista-sencilla";
import { CORTO_GRUPO } from "@/lib/scout-liga/fuentes";
import { MIN_EQUIPOS, MIN_PARTIDOS, correlacionesConPuntos, lecturaFruto, umbralAzar, type ClaveFruto, type Correlacion, type EquipoFruto, type PuntoFruto } from "@/lib/scout-liga/que-da-puntos";

import { useAncho } from "./comun";

const ID = "x-idea-2136142158314766786-1";

const FRUTOS: Record<ClaveFruto, { boton: string; eje: string; corto: string; d: number; renta: string }> = {
  puntos: { boton: "Puntos", eje: "puntos por partido", corto: "puntos", d: 2, renta: "Directos a los que sí les renta" },
  xg: { boton: "xG a favor", eje: "xG a favor por partido", corto: "xG a favor", d: 2, renta: "Directos que sí generan xG" },
  area: { boton: "Pases al área", eje: "pases al área por partido", corto: "pases al área", d: 1, renta: "Directos que sí pisan área" },
};

const dec = (v: number, d: number) => v.toFixed(d).replace(".", ",").replace("-", "−");
const conSigno = (v: number, d: number) => `${v > 0 ? "+" : ""}${dec(v, d)}`;
const rotuloDe = (e: EquipoFruto["equipo"]) => (e.esCastilla ? "Castilla" : nombreCorto(e.nombre));

/** Marcas redondas del eje entre a y b (unas cinco). */
function marcas(a: number, b: number): number[] {
  const bruto = (b - a) / 5 || 1;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((k) => k * base).find((p) => p >= bruto) ?? bruto;
  const out: number[] = [];
  for (let i = Math.ceil(a / paso); i * paso <= b + 1e-9; i++) out.push(i * paso);
  return out;
}

export function QueDaPuntos({ equipos, claveProximo, onAbre, selector }: { equipos: EquipoFruto[]; claveProximo: string | null; onAbre: (clave: string) => void; selector: ReactNode }) {
  const [fruto, setFruto] = useState<ClaveFruto>("puntos");
  const F = FRUTOS[fruto];
  const lectura = useMemo(() => lecturaFruto(equipos, fruto), [equipos, fruto]);
  const filas = useMemo(() => correlacionesConPuntos(equipos), [equipos]);
  const { puntos, recta } = lectura;
  const rentables = puntos.filter((p) => p.renta).sort((a, b) => b.resto - a.resto);
  const n = puntos.length;

  const frase = !recta
    ? n
      ? `Sólo ${n} equipos con dato: aún no hay tendencia que leer.`
      : `Opta aún no trae % de pases largos y ${F.corto} de los equipos.`
    : Math.abs(recta.r) < umbralAzar(n)
      ? `Ser directo no explica ${fruto === "puntos" ? "los puntos" : fruto === "xg" ? "el xG" : "los pases al área"}: r ${conSigno(recta.r, 2)} con ${n} equipos.`
      : `Los más directos suelen tener ${recta.r < 0 ? "menos" : "más"} ${F.corto}: r ${conSigno(recta.r, 2)} con ${n} equipos.`;

  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" aria-labelledby="titulo-mapa-eq">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">¿Qué estilo da puntos?</p>
          <h2 id="titulo-mapa-eq" className="mt-0.5 flex items-center gap-2 text-base font-bold text-white">
            <MapaIcono size={15} className="text-[#C8A96B]" aria-hidden /> Mapa de estilos
          </h2>
        </div>
        {selector}
      </header>

      <div id={ID} className="mt-4 min-w-0 scroll-mt-28">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">{frase}</p>
          <InfoTip etiqueta="Cómo se lee: juego directo contra lo que se saca">
            <span className="flex flex-col gap-1.5">
              <span>Cada punto es un equipo de Primera RFEF, de los dos grupos (el filtro de grupo de arriba no cambia este plano). A la derecha, los que más pases largos dan sobre su total; arriba, los que más sacan. La raya es la tendencia (mínimos cuadrados).</span>
              <span>r va de −1 a +1: cerca de 0, no van juntos. «No explica» es que, con {n} equipos, una r así puede salir por azar (menos de {n ? dec(umbralAzar(n), 2) : "—"}).</span>
              <span>«{F.renta}»: más pases largos que la mediana, claramente por encima de la raya (una desviación típica o más) y no por debajo de la media de los equipos.</span>
              <span>Pases al área: Opta no da las entradas al área de los 40; es lo más cercano (centros incluidos, sin contar las conducciones).</span>
              <span>Todo de Opta, temporada entera; entran los equipos con {MIN_PARTIDOS} partidos o más.</span>
            </span>
          </InfoTip>
          <Pastilla color={ESTADO.medio} titulo="Que dos cosas vayan juntas no dice que una provoque la otra: los equipos con mejores jugadores pueden tener más balón y también más puntos.">
            Correlación no es causa
          </Pastilla>
        </div>

        <div className="mt-3">
          <Segmentos<ClaveFruto> etiqueta="Qué se mide en vertical (por partido)" pequeño valor={fruto} onCambia={setFruto} opciones={(Object.keys(FRUTOS) as ClaveFruto[]).map((k) => ({ k, t: FRUTOS[k].boton }))} />
        </div>

        {n > 0 && <Plano puntos={puntos} recta={recta} mediaY={lectura.mediaY} fruto={fruto} claveProximo={claveProximo} onAbre={onAbre} />}

        {recta && (
          <div className="mt-3 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{F.renta}</p>
            {rentables.length ? (
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {rentables.map((p) => (
                  <li key={p.e.equipo.clave} className="min-w-0 max-w-full">
                    <button
                      type="button"
                      onClick={() => onAbre(p.e.equipo.clave)}
                      title={`${dec(p.x, 1)} % de pases largos · ${dec(p.y, F.d)} ${F.eje} · ${CORTO_GRUPO[p.e.equipo.grupo]}`}
                      className="flex min-h-[32px] max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-left text-[12px] text-white/85 transition hover:bg-white/[0.06]"
                      style={{ borderColor: `${ESTADO.bien}88`, background: `${ESTADO.bien}1F` }}
                    >
                      <span className="min-w-0 truncate font-semibold">{p.e.equipo.nombre}</span>
                      <span className="shrink-0 font-mono tabular-nums text-white/70">{conSigno(p.resto, F.d)} sobre la raya</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[12px] text-white/60">Ninguno se separa lo bastante de la raya.</p>
            )}
          </div>
        )}
      </div>

      {filas.length > 0 && <ListaCorrelaciones filas={filas} />}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  EL PLANO                                                           */
/* ------------------------------------------------------------------ */

function Plano({ puntos, recta, mediaY, fruto, claveProximo, onAbre }: { puntos: PuntoFruto[]; recta: { pendiente: number; corte: number } | null; mediaY: number; fruto: ClaveFruto; claveProximo: string | null; onAbre: (clave: string) => void }) {
  const [ref, medido] = useAncho();
  const W = Math.min(medido > 0 ? medido : 560, 860);
  const estrecho = W < 520;
  const H = estrecho ? 380 : 460;
  const [modo] = useModoEquipo();
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const escudoDe = useEscudoDe();
  const F = FRUTOS[fruto];

  const xs = puntos.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const enRecta = (x: number) => (recta ? recta.corte + recta.pendiente * x : mediaY);
  const ys = [...puntos.map((p) => p.y), enRecta(x0), enRecta(x1)];
  const holgura = (a: number, b: number) => (b - a) * 0.08 || 1;
  const ax = x0 - holgura(x0, x1);
  const bx = x1 + holgura(x0, x1);
  const ay = Math.min(...ys) - holgura(Math.min(...ys), Math.max(...ys));
  const by = Math.max(...ys) + holgura(Math.min(...ys), Math.max(...ys));
  const M = { l: 44, r: 12, t: 12, b: 40 };
  const px = (v: number) => M.l + ((v - ax) / (bx - ax)) * (W - M.l - M.r);
  const py = (v: number) => H - M.b - ((v - ay) / (by - ay)) * (H - M.t - M.b);

  const rolDe = (p: PuntoFruto): RolEscudo => (p.e.equipo.esCastilla ? "nuestro" : p.e.equipo.clave === claveProximo ? "comparado" : "fondo");
  /* En el móvil, 40 escudos no caben: sólo los señalados llevan el suyo. */
  const urlDe = (p: PuntoFruto) => (modo === "nombre" || (rolDe(p) === "fondo" && !p.renta && (!conEscudos || estrecho)) ? null : escudoDe(p.e.equipo.nombre));
  const radioDe = (p: PuntoFruto) => (urlDe(p) ? ladoEscudo(rolDe(p)) / 2 + 2 : rolDe(p) === "fondo" ? 5 : 8);
  const peso = (p: PuntoFruto) => (rolDe(p) === "nuestro" ? 3 : rolDe(p) === "comparado" ? 2 : p.renta ? 1 : 0);
  /* Los señalados, encima y con su nombre siempre que quepa. */
  const orden = [...puntos].sort((a, b) => peso(a) - peso(b));
  const sitios = colocaRotulos(
    [...orden].reverse().map((p) => ({ id: p.e.equipo.clave, x: px(p.x), y: py(p.y), r: radioDe(p), texto: rotuloDe(p.e.equipo), destacado: peso(p) > 0, letra: peso(p) > 1 ? 12 : 11 })),
    rotulos,
    { ancho: W, alto: H - M.b },
  );
  const hayEscudos = modo !== "nombre" && !estrecho && puntos.some((p) => escudoDe(p.e.equipo.nombre));

  return (
    <div className="mt-3 min-w-0" data-grafico-datos={declara({ titulo: `% de pases largos y ${F.eje}`, columnas: ["% de pases largos", F.eje], filas: puntos.map((p) => ({ nombre: p.e.equipo.nombre, valores: [Number(p.x.toFixed(1)), Number(p.y.toFixed(F.d))] })) })}>
      <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
      <div ref={ref} className="mt-2 min-w-0">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`% de pases largos frente a ${F.eje}, ${puntos.length} equipos`} className="mx-auto block h-auto max-w-full">
          {marcas(ax, bx).map((v) => (
            <g key={`x${v}`}>
              <line x1={px(v)} x2={px(v)} y1={M.t} y2={H - M.b} strokeWidth={0.6} style={{ stroke: tinta(0.1) }} />
              <text x={px(v)} y={H - M.b + 14} textAnchor="middle" fontSize={11} style={{ fill: tinta(0.6) }}>{dec(v, Number.isInteger(v) ? 0 : 1)}</text>
            </g>
          ))}
          {marcas(ay, by).map((v) => (
            <g key={`y${v}`}>
              <line x1={M.l} x2={W - M.r} y1={py(v)} y2={py(v)} strokeWidth={0.6} style={{ stroke: tinta(0.1) }} />
              <text x={M.l - 6} y={py(v) + 4} textAnchor="end" fontSize={11} style={{ fill: tinta(0.6) }}>{dec(v, by - ay > 8 ? 0 : 1)}</text>
            </g>
          ))}
          <text x={W - M.r} y={H - 8} textAnchor="end" fontSize={11} fontWeight={600} style={{ fill: tinta(0.7) }}>más % de pases largos →</text>
          <text x={11} y={M.t} textAnchor="end" fontSize={11} fontWeight={600} transform={`rotate(-90 11 ${M.t})`} style={{ fill: tinta(0.7) }}>más {F.eje} →</text>
          {recta && <line x1={px(x0)} y1={py(enRecta(x0))} x2={px(x1)} y2={py(enRecta(x1))} strokeWidth={2} strokeDasharray="7 5" style={{ stroke: tinta(0.6) }} />}
          {orden.map((p) => {
            const e = p.e.equipo;
            const rol = rolDe(p);
            const X = px(p.x);
            const Y = py(p.y);
            const url = urlDe(p);
            const sitio = sitios.get(e.clave);
            const color = rol === "nuestro" ? ORO : rol === "comparado" ? COMPARADO : p.renta ? ESTADO.bien : null;
            const texto = `${e.nombre} · ${dec(p.x, 1)} % de pases largos · ${dec(p.y, F.d)} ${F.eje} · ${CORTO_GRUPO[e.grupo]}`;
            return (
              <g
                key={e.clave}
                role="button"
                tabIndex={0}
                aria-label={texto}
                className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-2"
                onClick={() => onAbre(e.clave)}
                onKeyDown={(ev) => {
                  if (ev.key !== "Enter" && ev.key !== " ") return;
                  ev.preventDefault();
                  onAbre(e.clave);
                }}
              >
                <title>{texto}</title>
                {p.renta && <circle cx={X} cy={Y} r={radioDe(p) + 4} strokeWidth={2.5} style={{ fill: `${ESTADO.bien}22`, stroke: ESTADO.bien }} />}
                {url ? (
                  <EscudoPunto cx={X} cy={Y} escudo={url} rol={rol} />
                ) : (
                  <circle cx={X} cy={Y} r={radioDe(p)} strokeWidth={1.5} style={{ fill: color ?? tinta(0.4), stroke: "var(--rmcf-surface, #11161C)" }} />
                )}
                <circle cx={X} cy={Y} r={12} fill="transparent" />
                {sitio && (
                  <text x={sitio.x} y={sitio.y} textAnchor={sitio.ancla} fontSize={peso(p) > 1 ? 12 : 11} fontWeight={peso(p) > 0 ? 700 : 500} style={{ fill: rol === "nuestro" ? ORO : tinta(peso(p) > 0 ? 0.95 : 0.7), paintOrder: "stroke", stroke: "var(--rmcf-surface, #11161C)", strokeWidth: 2.5, strokeLinejoin: "round", pointerEvents: "none" }}>
                    {rotuloDe(e)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-white/60">
        <Leyenda color={ORO} texto="Castilla" />
        {puntos.some((p) => rolDe(p) === "comparado") && <Leyenda color={COMPARADO} texto="Próximo rival" />}
        {puntos.some((p) => p.renta) && <Leyenda color={ESTADO.bien} texto="Directo al que le renta" />}
        {recta && <span>- - tendencia de los {puntos.length}</span>}
      </div>
    </div>
  );
}

const Leyenda = ({ color, texto }: { color: string; texto: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: color }} /> {texto}
  </span>
);

/* ------------------------------------------------------------------ */
/*  QUÉ RASGO VA CON LOS PUNTOS                                        */
/* ------------------------------------------------------------------ */

function ListaCorrelaciones({ filas }: { filas: ReturnType<typeof correlacionesConPuntos> }) {
  const datos = declara({
    titulo: "Correlación de cada rasgo de estilo con los puntos por partido",
    columnas: ["Los dos grupos", CORTO_GRUPO[0], CORTO_GRUPO[1]],
    filas: filas.filter((f) => f.ambos && f.grupos[0] && f.grupos[1]).map((f) => ({ nombre: f.rasgo.nombre, valores: [f.ambos!.r, f.grupos[0]!.r, f.grupos[1]!.r].map((v) => Number(v.toFixed(2))) })),
  });
  return (
    <div className="mt-6 min-w-0 border-t border-white/10 pt-4" data-grafico-datos={datos}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
        Qué rasgo va con los puntos
        <InfoTip etiqueta="Cómo se lee la correlación con los puntos">
          Correlación (r de Pearson) de cada rasgo con los puntos por partido, siempre con los puntos aunque arriba mires otra cosa. Barra a la derecha: quien más lo hace suele sumar más; a la izquierda, menos. En PPDA el signo va dado la vuelta: a la derecha, presionar más. En gris y con «≈», no se distingue del azar con ese número de equipos (|r| por debajo de 1,96 ÷ √n: unas 0,44 con 20 y 0,31 con 40). Hacen falta {MIN_EQUIPOS} equipos. Ordenada por los dos grupos juntos.
        </InfoTip>
      </h3>
      <div className="mt-2 hidden grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] gap-4 text-[11px] text-white/50 sm:grid" aria-hidden>
        <span />
        <span>Los dos grupos</span>
        <span>{CORTO_GRUPO[0]}</span>
        <span>{CORTO_GRUPO[1]}</span>
      </div>
      <ol className="divide-y divide-white/[0.06]">
        {filas.map((f) => (
          <li key={f.rasgo.clave} className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1.5 py-2 sm:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] sm:items-center">
            <span className="min-w-0 text-[13px] font-medium text-white/85">{f.rasgo.nombre}</span>
            <BarraR c={f.ambos} grupo="Los dos grupos" fuerte />
            <BarraR c={f.grupos[0]} grupo={CORTO_GRUPO[0]} />
            <BarraR c={f.grupos[1]} grupo={CORTO_GRUPO[1]} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Barra que sale del centro: a la derecha, va con los puntos; a la izquierda, en contra. */
function BarraR({ c, grupo, fuerte = false }: { c: Correlacion; grupo: string; fuerte?: boolean }) {
  const ancho = c ? Math.min(1, Math.abs(c.r)) * 50 : 0;
  const color = !c?.clara ? tinta(0.3) : c.r > 0 ? ESTADO.bien : ESTADO.alto;
  return (
    <span className="flex min-w-0 items-center gap-2 text-[12px]" title={c ? `${grupo}: r ${conSigno(c.r, 2)} con ${c.n} equipos${c.clara ? "" : " · no se distingue del azar"}` : `${grupo}: sin equipos suficientes`}>
      <span className="w-24 shrink-0 text-[11px] text-white/55 sm:sr-only">{grupo}</span>
      <span aria-hidden className="relative h-2 min-w-0 flex-1 rounded-full" style={{ background: tinta(0.08) }}>
        {c && <span className="absolute inset-y-0 rounded-full" style={{ width: `${ancho}%`, left: c.r > 0 ? "50%" : `${50 - ancho}%`, background: color }} />}
        <span className="absolute -inset-y-0.5 left-1/2 w-px" style={{ background: tinta(0.45) }} />
      </span>
      <span className={`w-14 shrink-0 text-right font-mono tabular-nums ${fuerte ? "font-bold text-white" : "text-white/75"}`}>{c ? `${c.clara ? "" : "≈ "}${conSigno(c.r, 2)}` : "—"}</span>
    </span>
  );
}
