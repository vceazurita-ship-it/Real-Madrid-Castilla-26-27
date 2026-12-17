"use client";

/**
 * ¿HA CAMBIADO DE PAPEL? (ficha del jugador en /rivals, 02/12/2026, idea de X).
 *
 * Sus últimos 5 partidos frente al resto de su temporada: toques en el área,
 * remates y xA por 90, una etiqueta («Llega más al área» / «Juega más atrás»)
 * y el mapa de sus remates en cada tramo. Cuentas en
 * `lib/rivals/cambio-de-papel.ts`; datos de Opta, pedidos al asomar.
 *
 * Sin su fila en Opta, si es portero o si no ha jugado, no sale nada.
 */

import { useMemo } from "react";
import { Footprints } from "lucide-react";

import { tinta } from "@/components/data/graficas";
import { CalorSuave } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
import { chipInk } from "@/lib/theme";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import {
  CAMBIO_MINIMO,
  CAMBIO_RELATIVO,
  cambioDePapel,
  ETIQUETAS_PAPEL,
  MINUTOS_RESTO_PAPEL,
  MINUTOS_ULTIMOS_PAPEL,
  PARTIDOS_PAPEL,
  type CambioDePapel as Lectura,
  type TramoPapel,
} from "@/lib/rivals/cambio-de-papel";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");
const diaMes = (f: string) => (/^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

export function CambioDePapel<T extends FichaHoja>(props: {
  equipo: string;
  clave: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
}) {
  /* Los remates son ~3 MB: se piden al asomar o, como muy tarde, a los 2 s. */
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} className="min-w-0">
      {abierto && <Bloque {...props} />}
    </div>
  );
}

function Bloque<T extends FichaHoja>({
  equipo,
  clave,
  plantilla,
  claveDe,
}: {
  equipo: string;
  clave: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
}) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    DOCS_OPTA.equipos,
    DOCS_OPTA.jugadores,
    DOCS_OPTA.remates,
    DOCS_OPTA.jugadoresPartidos,
    DOCS_OPTA.partidos,
  );
  const [tEquipos, tJugadores, tRemates, tJugPartidos, tPartidos] = docs;

  const jugadores = useMemo(() => aObjetos(tJugadores), [tJugadores]);
  const equipos = useMemo(
    () => aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })),
    [tEquipos],
  );
  const lista = useMemo(
    () => (tRemates && jugadores.length ? rematesDe(tRemates, pistaDe(jugadores)) : null),
    [tRemates, jugadores],
  );
  const jugPartidos = useMemo(() => aObjetos(tJugPartidos), [tJugPartidos]);

  /* Fecha de cada partido: opta:partidos y, si falta alguno, la de sus remates. */
  const fechas = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of aObjetos(tPartidos)) {
      const id = String(f.partido ?? "");
      const fe = String(f.fecha ?? "");
      if (id && fe && !m.has(id)) m.set(id, fe);
    }
    for (const r of lista ?? []) if (r.partido && r.fecha && !m.has(r.partido)) m.set(r.partido, r.fecha);
    return m;
  }, [tPartidos, lista]);

  /* Su fila de Opta: entre los de su equipo, cruzando la plantilla entera. */
  const suya = useMemo(() => {
    if (!equipos.length || !jugadores.length) return null;
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId) return null;
    const delEquipo = jugadores
      .filter((f) => String(f.teamId ?? "") === teamId)
      .map((f) => ({ jugador: String(f.jugador ?? ""), fila: f }));
    return asignaPerfiles(plantilla, delEquipo, claveDe).get(clave)?.fila ?? null;
  }, [equipos, jugadores, equipo, plantilla, claveDe, clave]);

  const lectura = useMemo(() => {
    if (!suya || !lista || !jugPartidos.length) return null;
    if (String(suya.puesto ?? "") === "Goalkeeper") return null;
    return cambioDePapel(String(suya.playerId ?? ""), jugPartidos, fechas, lista);
  }, [suya, lista, jugPartidos, fechas]);

  if (!lectura) return null;
  return <Tira l={lectura} />;
}

function Tira({ l }: { l: Lectura }) {
  const { ultimos: u, resto: r } = l;
  const e = l.etiqueta ? ETIQUETAS_PAPEL[l.etiqueta] : null;
  const tramoFechas = l.desde && l.hasta ? ` · del ${diaMes(l.desde)} al ${diaMes(l.hasta)}` : "";

  const filas: { nombre: string; u: number; r: number; d: number; nota: (t: TramoPapel) => string }[] = [
    { nombre: "Toques en el área/90", u: u.area90, r: r.area90, d: 1, nota: (t) => `${Math.round(t.area)} toques` },
    { nombre: "Remates/90", u: u.remates90, r: r.remates90, d: 2, nota: (t) => `${Math.round(t.remates)} ${t.remates === 1 ? "remate" : "remates"}` },
    { nombre: "xA/90", u: u.xa90, r: r.xa90, d: 2, nota: (t) => `${coma(t.xa, 2)} de xA` },
  ];

  /* Misma escala en los dos mapas: remates por 90 en cada casilla. */
  const rejillas = [rejilla(u), rejilla(r)];
  const tope = Math.max(0.0001, ...rejillas.flat());

  return (
    <section id="x-idea-2127719725790617772-1" className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-white/40">
          <Footprints size={12} className="text-[#C8A96B]" />
          ¿Ha cambiado de papel? · últimos {PARTIDOS_PAPEL} frente al resto
        </h3>
        <span className="text-[11px] text-white/40">
          Opta · {u.partidos} {u.partidos === 1 ? "partido" : "partidos"}, {u.minutos}′{tramoFechas}
        </span>
      </header>

      {e && (
        <div className="mb-3 min-w-0">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: chipInk(e.color), borderColor: `${e.color}66`, background: `${e.color}1A` }}
          >
            {e.texto}
          </span>
          <p className="mt-1.5 text-[12px] text-white/75">{e.orden}</p>
        </div>
      )}
      <p className="mb-3 text-[11px] text-white/50">{l.porque}</p>

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid min-w-0 content-start gap-2 sm:grid-cols-3 md:grid-cols-1">
          {filas.map((f) => {
            const dif = f.u - f.r;
            const hay = r.partidos > 0 && Math.abs(dif) >= (f.d === 1 ? 0.05 : 0.005);
            return (
              <div key={f.nombre} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/40">{f.nombre}</p>
                <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="text-lg font-semibold tabular-nums text-white">{coma(f.u, f.d)}</span>
                  {hay && (
                    <span className={`text-[11px] font-semibold tabular-nums ${dif > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                      {dif > 0 ? "▲" : "▼"} {coma(Math.abs(dif), f.d)}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-white/45">últimos {u.partidos} · {f.nota(u)}</p>
                {r.partidos > 0 && (
                  <p className="mt-1 text-[11px] tabular-nums text-white/60">
                    Resto <span className="font-semibold text-white/80">{coma(f.r, f.d)}</span>
                    <span className="text-[11px] text-white/40"> · {r.partidos} partidos, {r.minutos}′ · {f.nota(r)}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="grid min-w-0 grid-cols-2 gap-3">
          <Mapa titulo={`Últimos ${u.partidos}`} t={u} celdas={rejillas[0]} tope={tope} />
          {r.partidos > 0 ? (
            <Mapa titulo="Resto de la temporada" t={r} celdas={rejillas[1]} tope={tope} />
          ) : (
            <p className="self-center text-[11px] text-white/40">Sin resto de temporada con el que comparar.</p>
          )}
        </div>
      </div>

      <p className="mt-3 text-[11px] text-white/35">
        Últimos = los {PARTIDOS_PAPEL} últimos partidos en los que ha jugado; resto = el resto de su temporada, sin esos {PARTIDOS_PAPEL}. ▲▼ = últimos menos resto. «Llega más al área» si sus toques en el área/90 o sus remates/90 suben un {Math.round(CAMBIO_RELATIVO * 100)} % y al menos {coma(CAMBIO_MINIMO.area, 1)} toques o {coma(CAMBIO_MINIMO.remates, 1)} remates más por 90, sin que el otro caiga; «juega más atrás», al revés. Con menos de {MINUTOS_ULTIMOS_PAPEL}′ en los últimos o {MINUTOS_RESTO_PAPEL}′ en el resto no se etiqueta. Opta no da los toques por tercios partido a partido de toda la categoría: los mapas son de sus remates (sin penaltis), más intensos donde más remata por 90.
      </p>
    </section>
  );
}

/* La mitad rival en 4 franjas de largo × 5 de ancho; x de Opta 50-100 hacia su portería. */
const FILAS = 4;
const COLS = 5;

function rejilla(t: TramoPapel): number[] {
  const c = new Array<number>(FILAS * COLS).fill(0);
  if (!t.minutos) return c;
  for (const s of t.tiros) {
    if (s.x < 50) continue;
    const fila = Math.min(FILAS - 1, Math.floor(((100 - s.x) / 50) * FILAS));
    const col = Math.min(COLS - 1, Math.max(0, Math.floor((s.y / 100) * COLS)));
    c[fila * COLS + col] += 90 / t.minutos;
  }
  return c;
}

/** Media cancha rival en vertical, portería arriba. */
function Mapa({ titulo, t, celdas, tope }: { titulo: string; t: TramoPapel; celdas: number[]; tope: number }) {
  const W = 120;
  const H = 96;
  /* Opta: y 0 = banda derecha del que ataca; con la portería arriba, la derecha va a la derecha. */
  const cx = (y: number) => W - (y / 100) * W;
  const cy = (x: number) => ((100 - x) / 50) * H;
  const lejos = t.tiros.filter((s) => s.x < 50).length;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-[11px] uppercase tracking-[0.14em] text-white/45">{titulo}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Mapa de remates · ${titulo}`}>
        <rect x={0} y={0} width={W} height={H} fill={tinta(0.03)} stroke={tinta(0.25)} />
        {/* 17/12/2026 (el analista: «mejor tipo mapa de calor y no pixelado»): las casillas, difuminadas dentro del campo; las líneas, encima. */}
        <CalorSuave ancho={W} alto={H} celda={Math.min(W / COLS, H / FILAS)} fuerza={0.5}>
          {celdas.map((v, i) => {
            if (v <= 0) return null;
            const f = Math.floor(i / COLS);
            const c = i % COLS;
            return (
              <rect
                key={i}
                x={W - ((c + 1) / COLS) * W}
                y={(f / FILAS) * H}
                width={W / COLS}
                height={H / FILAS}
                fill="#F87171"
                fillOpacity={Math.min(1, (0.12 + 0.68 * (v / tope)) * 1.05)}
              >
                <title>{`${coma(v)} remates/90 en esta zona`}</title>
              </rect>
            );
          })}
        </CalorSuave>
        {/* Área grande (x 83-100, y 21,1-78,9), área pequeña y punto de penalti. */}
        <rect x={cx(78.9)} y={0} width={cx(21.1) - cx(78.9)} height={cy(83)} fill="none" stroke={tinta(0.35)} />
        <rect x={cx(63.2)} y={0} width={cx(36.8) - cx(63.2)} height={cy(94.2)} fill="none" stroke={tinta(0.3)} />
        <circle cx={W / 2} cy={cy(88.5)} r={1} fill={tinta(0.4)} />
        <path d={`M ${W / 2 - 14} ${H} A 14 14 0 0 1 ${W / 2 + 14} ${H}`} fill="none" stroke={tinta(0.25)} />
        {t.tiros
          .filter((s) => s.x >= 50)
          .map((s, i) => (
            <circle key={i} cx={cx(s.y)} cy={cy(s.x)} r={1.2 + Math.min(2.5, s.xG * 6)} fill={tinta(0.85)} fillOpacity={0.7} />
          ))}
      </svg>
      <p className="mt-1 text-[11px] text-white/45">
        {t.tiros.length} {t.tiros.length === 1 ? "remate" : "remates"} en {t.minutos}′{lejos ? ` · ${lejos} desde su campo` : ""}
      </p>
    </figure>
  );
}

export default CambioDePapel;
