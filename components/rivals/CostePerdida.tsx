"use client";

/**
 * QUÉ LE CUESTA PERDERLA EN CAMPO CONTRARIO, Y SI YA ARRIESGA MENOS
 * (Cómo juega, 24/12/2026, idea de X). Partido a partido: sus pérdidas en
 * campo contrario y, sobre ellas, las que acaban en remate en contra en 15 s;
 * al lado, su % de pases hacia delante; las rayas, la media de los últimos 5 y
 * la del resto. Un campo con las zonas de pérdida que más remates le cuestan.
 *
 * Datos: `opta:directo:archivo` y `opta:directo:<partido>` de toda su
 * temporada, por `useDocsOpta` (misma caché que el resto de la pantalla).
 * Cuentas en `lib/rivals/coste-perdida.ts`. Nada se pide hasta que asoma.
 */

import { useEffect, useMemo, useRef, type ReactNode } from "react";

import { CampoOpta } from "@/components/campo/CampoOpta";
import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { nombreEquipo } from "@/lib/equipos";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos } from "@/lib/opta-directo-mapas";
import { casaEquipo } from "@/lib/opta-eventos";
import { useTramo } from "@/lib/rivals/recorte-partidos";
import {
  filaCoste,
  lecturaCoste,
  MIN_DIF_REMATES,
  MIN_RESTO,
  POCO_COSTE,
  tramoCoste,
  ULTIMOS,
  UMBRAL_ADELANTE,
  UMBRAL_COSTE,
  UMBRAL_PERDIDAS,
  VENTANA_S,
  zonaMasCara,
  zonasCoste,
  type Carril,
  type FilaCoste,
  type LecturaCoste,
  type ZonaCoste,
} from "@/lib/rivals/coste-perdida";

const ID = "x-idea-2135690360005255669-1";
const TITULO = "Qué le cuesta perderla en campo contrario";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta };
type Partido = { partido: string; fecha: string; oponente: string };

const dec = (v: number, n = 1) => v.toFixed(n).replace(".", ",");
const pct = (v: number, n = 0) => `${dec(v * 100, n)} %`;
const remates = (n: number) => `${n} ${n === 1 ? "remate" : "remates"}`;
const fechaCorta = (f: string) => {
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : f;
};

const COLOR: Record<LecturaCoste["clave"], string> = {
  "sin-comparar": ESTADO.neutro,
  poca: ESTADO.neutro,
  corregida: ESTADO.mal,
  "a-medias": ESTADO.medio,
  abierta: ESTADO.bien,
};
/** Su izquierda es nuestra derecha. */
const CARRIL: Record<Carril, string> = {
  izquierda: "por su izquierda (nuestra derecha)",
  centro: "por dentro",
  derecha: "por su derecha (nuestra izquierda)",
};

export function CostePerdida({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <Bloque id={ID} titulo={TITULO} className="mt-8 min-w-0">
      <p className="text-sm text-white/60">{children}</p>
    </Bloque>
  );
}

/** Sin nada que pintar: el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ motivo }: { motivo: string }) {
  return anclaPedida(ID) ? <Marco>{motivo}</Marco> : null;
}

function Indice({ equipo }: { equipo: string }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId || teamId === CASTILLA_OPTA) return null;
    const nombre = equipos.find((e) => e.teamId === teamId)?.equipo || "";
    const partidos = archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(nombre) && terminado(p))
      .sort((a, b) => String(a.fecha ?? "").localeCompare(String(b.fecha ?? "")))
      .map((p) => ({ partido: String(p.partido), fecha: String(p.fecha ?? ""), oponente: nombreEquipo((p.equipos ?? []).find((e) => e !== nombre) ?? "", "corto") }));
    return partidos.length ? { teamId, partidos } : null;
  }, [tEquipos, archivo, equipo]);

  if (!plan) return cargando ? <Marco>Leyendo sus partidos en Opta…</Marco> : <SinDato motivo={`Sin evento a evento de Opta de ${nombreEquipo(equipo)}: no se pueden contar sus pérdidas.`} />;
  return <Contenido {...plan} equipo={equipo} />;
}

function Contenido({ teamId, partidos, equipo }: { teamId: string; partidos: Partido[]; equipo: string }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...partidos.map((p) => DOCS_OPTA.directo(p.partido)));

  const datos = useMemo(() => {
    const filas: FilaCoste[] = [];
    partidos.forEach((p, i) => {
      const eventos = leeEventos(docs[i]?.eventos);
      const f = eventos.length ? filaCoste({ ...p, eventos }, teamId) : null;
      if (f) filas.push(f);
    });
    if (!filas.length) return null;
    const ult = tramoCoste(filas.slice(-ULTIMOS));
    const resto = tramoCoste(filas.slice(0, -ULTIMOS));
    const zonas = zonasCoste(filas);
    return { filas, ult, resto, total: tramoCoste(filas), zonas, zona: zonaMasCara(zonas), lectura: lecturaCoste(ult, resto) };
  }, [docs, partidos, teamId]);

  /* Los bloques de arriba crecen al llegar sus datos: al tener los suyos, se vuelve al ancla una vez. */
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (cargando || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [cargando]);

  if (!datos) return cargando ? <Marco>Leyendo el evento a evento de sus {partidos.length} partidos…</Marco> : <SinDato motivo={`Los partidos de ${nombreEquipo(equipo)} aún no tienen evento a evento en Opta.`} />;

  const { filas, ult, resto, total, zonas, zona, lectura } = datos;
  const compara = lectura.clave !== "sin-comparar";
  const frase = compara
    ? `${dec(ult.perdidas, 0)} pérdidas por partido (antes ${dec(resto.perdidas, 0)}): ${lectura.frase}`
    : `${dec(total.perdidas, 0)} pérdidas por partido: ${lectura.frase}`;

  const cifras = compara
    ? [
        { k: "Pérdidas por partido", a: dec(resto.perdidas), b: dec(ult.perdidas) },
        { k: "Remates en contra por partido", a: dec(resto.caras), b: dec(ult.caras) },
        { k: "Pérdidas que acaban en remate", a: pct(resto.coste, 1), b: pct(ult.coste, 1) },
        { k: "Pases hacia delante", a: pct(resto.adelante, 1), b: pct(ult.adelante, 1) },
      ]
    : [];

  return (
    <Bloque
      id={ID}
      titulo={TITULO}
      className="mt-8 min-w-0"
      frase={frase}
      info={
        <>
          Opta, evento a evento, sus {filas.length} partidos{filas.length < partidos.length ? ` con datos (de ${partidos.length})` : ""}. Pérdida: pase fallado, regate perdido o robo en conducción, sin
          saques de banda ni de puerta, donde está quien la pierde. Acaba en remate si le rematan en los {VENTANA_S} s siguientes; cada remate cuenta sólo para la última pérdida. Pase hacia delante: avanza más
          metros de los que se abre. La lectura compara sus últimos {ULTIMOS} con los de antes (al menos {MIN_RESTO}): pierde menos, {Math.round(UMBRAL_PERDIDAS * 100)} % menos por partido; arriesga menos,{" "}
          {Math.round(UMBRAL_ADELANTE * 100)} puntos menos de pases hacia delante; deja de quedar abierto, {Math.round(UMBRAL_COSTE * 100)} % menos remates de los que le tocarían por sus pérdidas, y{" "}
          {dec(MIN_DIF_REMATES)} menos como mínimo. Poca renta: menos de {dec(POCO_COSTE)} remates por partido en los dos tramos. Son pocos remates: es una tendencia, no una sentencia. No descuenta si ha tenido
          menos el balón ni quién era el contrario.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <Pastilla color={COLOR[lectura.clave]} titulo="Si el contraataque contra este rival sigue siendo una vía">
          Contraataque: {lectura.estado.toLowerCase()}
        </Pastilla>
        {zona && (
          <span className="min-w-0 text-sm text-white/80">
            Lánzalo {CARRIL[zona.carril]}, {zona.altura}.
          </span>
        )}
      </div>

      {cifras.length > 0 && (
        <dl className="mt-3 grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-4">
          {cifras.map((c) => (
            <div key={c.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <dt className="text-[11px] leading-4 text-white/55">{c.k}</dt>
              <dd className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                {c.b} <span className="whitespace-nowrap text-xs font-normal text-white/55">antes {c.a}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        <SeriePerdidas filas={filas} compara={compara} ult={ult.perdidas} resto={resto.perdidas} />
        <SerieAdelante filas={filas} compara={compara} ult={ult.adelante} resto={resto.adelante} />
      </div>
      <CampoZonasCaras zonas={zonas} zona={zona} total={total.totalCaras} />
    </Bloque>
  );
}

/* ------------------------------ las dos series ------------------------------ */

const W = 400;
const H = 190;
const IZQ = 6;
const ARRIBA = 30;
const SUELO = 142;

const sitio = (n: number) => {
  const paso = (W - IZQ * 2) / n;
  return { paso, x: (i: number) => IZQ + paso * (i + 0.5), cada: Math.max(1, Math.ceil(36 / paso)) };
};

/** Media del resto y de los últimos 5, cada una sobre sus partidos. */
function Medias({ n, y, ult, resto }: { n: number; y: (v: number) => number; ult: number; resto: number }) {
  const { paso } = sitio(n);
  const corte = IZQ + paso * (n - ULTIMOS);
  return (
    <g style={{ pointerEvents: "none" }}>
      <line x1={corte} x2={corte} y1={4} y2={SUELO} style={{ stroke: tinta(0.25), strokeWidth: 1 }} />
      <text x={corte + 3} y={12} style={{ fill: tinta(0.6), fontSize: 10 }}>
        últimos {ULTIMOS}
      </text>
      <line x1={IZQ} x2={corte} y1={y(resto)} y2={y(resto)} style={{ stroke: tinta(0.65), strokeWidth: 1.5, strokeDasharray: "5 3" }} />
      <line x1={corte} x2={W - IZQ} y1={y(ult)} y2={y(ult)} style={{ stroke: tinta(0.95), strokeWidth: 2, strokeDasharray: "5 3" }} />
    </g>
  );
}

function Fechas({ filas, y }: { filas: FilaCoste[]; y: number }) {
  const { x, cada } = sitio(filas.length);
  return (
    <>
      {filas.map((f, i) =>
        (filas.length - 1 - i) % cada ? null : (
          <text key={f.partido} x={x(i)} y={y} textAnchor="middle" className="font-mono" style={{ fill: tinta(0.6), fontSize: 10 }}>
            {fechaCorta(f.fecha)}
          </text>
        ),
      )}
    </>
  );
}

function SeriePerdidas({ filas, compara, ult, resto }: { filas: FilaCoste[]; compara: boolean; ult: number; resto: number }) {
  const n = filas.length;
  const { paso, x } = sitio(n);
  const max = Math.max(1, ...filas.map((f) => f.perdidas.length));
  const alto = (v: number) => (v / max) * (SUELO - ARRIBA);
  const y = (v: number) => SUELO - alto(v);
  const ancho = Math.min(26, paso * 0.7);
  return (
    <figure
      className="m-0 min-w-0"
      data-grafico-datos={declara({
        titulo: "Pérdidas en campo contrario",
        columnas: ["Pérdidas", "Acaban en remate en contra"],
        filas: filas.map((f) => ({ nombre: `${fechaCorta(f.fecha)} ${f.oponente}`, valores: [f.perdidas.length, f.caras] })),
      })}
    >
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
        <span className="font-semibold text-white">Pérdidas en campo contrario</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ background: ESTADO.mal }} aria-hidden />
          acaban en remate en {VENTANA_S} s
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block h-auto w-full" role="img" aria-label="Pérdidas del rival en campo contrario partido a partido y cuántas acaban en remate en contra">
        {filas.map((f, i) => (
          <g key={f.partido}>
            <title>{`${fechaCorta(f.fecha)} · ${f.oponente}: ${f.perdidas.length} pérdidas en campo contrario, ${f.caras} acaban en remate en contra`}</title>
            <rect x={x(i) - paso / 2} y={0} width={paso} height={H} style={{ fill: "transparent" }} />
            <rect x={x(i) - ancho / 2} y={y(f.perdidas.length)} width={ancho} height={alto(f.perdidas.length)} rx={2} style={{ fill: tinta(compara && i >= n - ULTIMOS ? 0.34 : 0.18) }} />
            {f.caras > 0 && <rect x={x(i) - ancho / 2} y={y(f.caras)} width={ancho} height={alto(f.caras)} style={{ fill: ESTADO.mal }} />}
            {n <= 24 && (
              <text x={x(i)} y={y(f.perdidas.length) - 3} textAnchor="middle" className="font-mono" style={{ fill: tinta(0.7), fontSize: 10 }}>
                {f.perdidas.length}
              </text>
            )}
            <text x={x(i)} y={SUELO + 14} textAnchor="middle" className="font-mono" style={{ fill: tinta(f.caras ? 0.95 : 0.4), fontSize: 11, fontWeight: 700 }}>
              {f.caras}
            </text>
          </g>
        ))}
        <line x1={IZQ} x2={W - IZQ} y1={SUELO} y2={SUELO} style={{ stroke: tinta(0.3), strokeWidth: 1 }} />
        {compara && <Medias n={n} y={y} ult={ult} resto={resto} />}
        <Fechas filas={filas} y={SUELO + 32} />
      </svg>
    </figure>
  );
}

function SerieAdelante({ filas, compara, ult, resto }: { filas: FilaCoste[]; compara: boolean; ult: number; resto: number }) {
  const n = filas.length;
  const { paso, x } = sitio(n);
  const vs = filas.map((f) => f.pctAdelante).filter((v): v is number => v != null);
  const min = Math.min(...vs) - 0.02;
  const max = Math.max(...vs) + 0.02;
  const y = (v: number) => SUELO - ((v - min) / (max - min)) * (SUELO - ARRIBA);
  const puntos = filas.flatMap((f, i) => (f.pctAdelante == null ? [] : [{ f, i, v: f.pctAdelante }]));
  if (!puntos.length) return null;
  return (
    <figure
      className="m-0 min-w-0"
      data-grafico-datos={declara({
        titulo: "Pases hacia delante",
        columnas: ["% hacia delante"],
        filas: puntos.map(({ f, v }) => ({ nombre: `${fechaCorta(f.fecha)} ${f.oponente}`, valores: [Math.round(v * 1000) / 10] })),
      })}
    >
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
        <span className="font-semibold text-white">% de pases hacia delante</span>
        {compara && <span>rayas: media de cada tramo</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block h-auto w-full" role="img" aria-label="Porcentaje de pases hacia delante del rival partido a partido">
        <polyline points={puntos.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} style={{ fill: "none", stroke: tinta(0.3), strokeWidth: 1.5 }} />
        {compara && <Medias n={n} y={y} ult={ult} resto={resto} />}
        {puntos.map(({ f, i, v }) => (
          <g key={f.partido}>
            <title>{`${fechaCorta(f.fecha)} · ${f.oponente}: ${pct(v, 1)} de sus pases hacia delante (${f.adelante} de ${f.pases})`}</title>
            <rect x={x(i) - paso / 2} y={0} width={paso} height={H} style={{ fill: "transparent" }} />
            <circle cx={x(i)} cy={y(v)} r={4} style={{ fill: tinta(compara && i >= n - ULTIMOS ? 0.9 : 0.5) }} />
            {n <= 24 && (
              <text x={x(i)} y={SUELO + 14} textAnchor="middle" className="font-mono" style={{ fill: tinta(0.75), fontSize: 10 }}>
                {Math.round(v * 100)}
              </text>
            )}
          </g>
        ))}
        <line x1={IZQ} x2={W - IZQ} y1={SUELO} y2={SUELO} style={{ stroke: tinta(0.3), strokeWidth: 1 }} />
        <Fechas filas={filas} y={SUELO + 32} />
      </svg>
    </figure>
  );
}

/* ------------------------------ el campo ------------------------------ */

function CampoZonasCaras({ zonas, zona, total }: { zonas: ZonaCoste[]; zona: ZonaCoste | null; total: number }) {
  const tramo = useTramo();
  const max = Math.max(1, ...zonas.map((z) => z.caras));
  return (
    <figure
      className="m-0 mt-4 min-w-0"
      data-grafico-datos={declara({
        titulo: "Zonas de pérdida que más remates le cuestan",
        columnas: ["Remates en contra", "Pérdidas"],
        filas: zonas.map((z) => ({ nombre: `${CARRIL[z.carril]}, ${z.altura}`, valores: [z.caras, z.perdidas] })),
      })}
    >
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">Dónde la pierde cuando se la rematan</span> · {remates(total)} {tramo.en} · él ataca hacia arriba
      </figcaption>
      <div className="mt-2">
        <CampoOpta
          vertical
          mitad
          maxAlto={360}
          ariaLabel="Campo contrario en nueve zonas con los remates en contra que le cuestan sus pérdidas en cada una"
          debajo={(proyecta) =>
            zonas.map((z) => {
              const [x0, y0] = proyecta(z.x1, z.y1);
              const [x1, y1] = proyecta(z.x0, z.y0);
              return <rect key={`${z.x0}-${z.carril}`} x={x0} y={y0} width={x1 - x0} height={y1 - y0} style={{ fill: ESTADO.mal, fillOpacity: (z.caras / max) * 0.7 }} />;
            })
          }
        >
          {(proyecta) =>
            zonas.map((z) => {
              const [x0, y0] = proyecta(z.x1, z.y1);
              const [x1, y1] = proyecta(z.x0, z.y0);
              const cx = (x0 + x1) / 2;
              const cy = (y0 + y1) / 2;
              return (
                <g key={`${z.x0}-${z.carril}`}>
                  <title>{`Pérdidas ${CARRIL[z.carril]}, ${z.altura}: ${z.perdidas}, y ${z.caras} acaban en remate en contra`}</title>
                  <rect
                    x={x0 + 3}
                    y={y0 + 3}
                    width={x1 - x0 - 6}
                    height={y1 - y0 - 6}
                    rx={6}
                    style={{ fill: "transparent", stroke: z === zona ? "#FFFFFF" : "rgba(255,255,255,0.15)", strokeWidth: z === zona ? 5 : 2 }}
                  />
                  <text x={cx} y={cy + 6} textAnchor="middle" className="font-mono" style={{ fill: "#FFFFFF", fontSize: 46, fontWeight: 700 }}>
                    {z.caras}
                  </text>
                  <text x={cx} y={cy + 38} textAnchor="middle" style={{ fill: "rgba(255,255,255,0.85)", fontSize: 22 }}>
                    de {z.perdidas} pérdidas
                  </text>
                </g>
              );
            })
          }
        </CampoOpta>
      </div>
    </figure>
  );
}
