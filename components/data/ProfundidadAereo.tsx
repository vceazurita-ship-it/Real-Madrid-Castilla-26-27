"use client";

/*
| PASES EN PROFUNDIDAD Y DUELO AÉREO (30/11/2026, idea de X)
|
| Todos los equipos de la competición del rival en un plano con cifras reales
| (no percentiles): pases en profundidad completados por partido (horizontal)
| y % de duelos aéreos ganados (vertical), con las dos medias de la liga en
| raya. El rival en azul y el Castilla en oro, como en «Progresar y pisar
| área». Al lado, la misma pareja en sus últimos 5 partidos frente a su
| temporada: dice si nos buscará la espalda por abajo o por arriba con
| segunda jugada.
|
| El tamaño del punto: duelos aéreos por partido. La idea pedía el acierto en
| el pase en profundidad, pero la descarga de equipos de Wyscout sólo trae los
| COMPLETADOS (no los intentados): el acierto no se puede calcular y no se
| inventa. Se dice en la tarjeta.
*/

import { useMemo, useState } from "react";

import { chipInk } from "@/lib/theme";
import { EscudoPunto, ladoEscudo, useEscudos } from "@/components/data/graficas";
import { useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, useEscudosVisibles, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { nombreEquipo } from "@/lib/rivals/nombre-equipo";

const NOSOTROS = "Real Madrid Castilla";
const COL_PROF = "Pases en profundidad completados";
const COL_AER = "Duelos aéreos";
const COL_AER_G = "Duelos aéreos · ganados";
const ORO = "#D8B45A";
const AZUL = "#4F8FE8";
const ULTIMOS = 5;

const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

type Cifras = { prof: number; aerPct: number; aer: number; partidos: number };
type Punto = Cifras & { id: string; nombre: string };

/** Medias de un puñado de partidos: profundidad y duelos por partido; el % con la suma (no la media de %). */
function cifrasDe(filas: FilaPartido[]): Cifras | null {
  const buenas = filas.filter((f) => typeof f.datos[COL_PROF] === "number" && typeof f.datos[COL_AER] === "number" && typeof f.datos[COL_AER_G] === "number");
  if (!buenas.length) return null;
  const prof = buenas.reduce((a, f) => a + (f.datos[COL_PROF] as number), 0);
  const aer = buenas.reduce((a, f) => a + (f.datos[COL_AER] as number), 0);
  const gan = buenas.reduce((a, f) => a + (f.datos[COL_AER_G] as number), 0);
  if (!aer) return null;
  return { prof: prof / buenas.length, aer: aer / buenas.length, aerPct: (100 * gan) / aer, partidos: buenas.length };
}

export function ProfundidadAereo({ id, liga, equipo }: { id?: string; liga: FilaPartido[]; equipo: string }) {
  const [encima, setEncima] = useState<string | null>(null);
  /* Mandos (04/12/2026): nombres Destacados (el rival y el Castilla) · Todos · Ninguno; Escudo · Nombre · Ambos; escudos de todos o sólo los implicados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const [modoEquipo] = useModoEquipo();
  const escudoReal = useEscudos();

  const modelo = useMemo(() => {
    const competicion = liga.find((f) => f.equipo === equipo)?.competicion ?? "";
    if (!competicion) return null;
    const porEquipo = new Map<string, FilaPartido[]>();
    for (const f of liga) {
      if (f.competicion !== competicion) continue;
      const l = porEquipo.get(f.equipo) ?? [];
      l.push(f);
      porEquipo.set(f.equipo, l);
    }
    const puntos: Punto[] = [];
    for (const [nombre, filas] of porEquipo) {
      const c = cifrasDe(filas);
      if (c && c.partidos >= 2) puntos.push({ ...c, id: nombre, nombre: nombreEquipo(nombre) });
    }
    if (puntos.length < 6) return null;
    const mediaX = puntos.reduce((a, p) => a + p.prof, 0) / puntos.length;
    const mediaY = puntos.reduce((a, p) => a + p.aerPct, 0) / puntos.length;
    const suyas = [...(porEquipo.get(equipo) ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha));
    const ultimos = suyas.length > ULTIMOS ? cifrasDe(suyas.slice(0, ULTIMOS)) : null;
    return { puntos, mediaX, mediaY, ultimos };
  }, [liga, equipo]);

  if (!modelo) return null;
  const { puntos, mediaX, mediaY, ultimos } = modelo;
  const suyo = puntos.find((p) => p.id === equipo);
  if (!suyo) return null;
  const nuestro = puntos.find((p) => p.id === NOSOTROS);
  const esNuestro = equipo === NOSOTROS;
  const nombre = nombreEquipo(equipo);

  /* El plano, en cifras reales. */
  const W = 640;
  const H = 400;
  const M = { l: 50, r: 18, t: 24, b: 46 };
  const xs = puntos.map((p) => p.prof);
  const ys = puntos.map((p) => p.aerPct);
  const minX = Math.max(0, Math.min(...xs, mediaX) * 0.85);
  const maxX = Math.max(...xs, mediaX) * 1.08;
  const minY = Math.max(0, Math.floor(Math.min(...ys, mediaY) - 3));
  const maxY = Math.min(100, Math.ceil(Math.max(...ys, mediaY) + 3));
  const px = (v: number) => M.l + ((v - minX) / (maxX - minX || 1)) * (W - M.l - M.r);
  const py = (v: number) => M.t + (H - M.t - M.b) - ((v - minY) / (maxY - minY || 1)) * (H - M.t - M.b);
  const ticksX = Array.from({ length: 5 }, (_, i) => minX + ((maxX - minX) * i) / 4);
  const ticksY = Array.from({ length: 5 }, (_, i) => minY + ((maxY - minY) * i) / 4);
  const aerMin = Math.min(...puntos.map((p) => p.aer));
  const aerMax = Math.max(...puntos.map((p) => p.aer));
  const radio = (p: Punto) => 4 + (6 * (p.aer - aerMin)) / (aerMax - aerMin || 1);
  const marcado = (p: Punto) => p.id === equipo || p.id === NOSOTROS;
  const colorDe = (p: Punto) => (p.id === NOSOTROS ? ORO : p.id === equipo ? AZUL : undefined);
  const activo = puntos.find((p) => p.id === encima);
  const rolDe = (p: Punto) => (p.id === NOSOTROS ? "nuestro" : p.id === equipo ? "comparado" : "fondo") as "nuestro" | "comparado" | "fondo";
  const escudoDe = (p: Punto) => (modoEquipo !== "nombre" && (conEscudos || marcado(p)) ? escudoReal(p.nombre) : null);
  const radioDe = (p: Punto) => (escudoDe(p) ? ladoEscudo(rolDe(p)) / 2 + (marcado(p) ? 4 : 2) : colorDe(p) ? radio(p) + 2 : radio(p));
  const hayEscudos = modoEquipo !== "nombre" && puntos.some((p) => escudoReal(p.nombre));
  const sitios = colocaRotulos(
    [...puntos]
      .sort((a, b) => Number(marcado(b)) - Number(marcado(a)))
      /* «Escudo»: el escudo ya dice quién es; sólo llevan nombre el rival y el Castilla. */
      .filter((p) => !(modoEquipo === "escudo" && escudoDe(p) && !marcado(p)))
      .map((p) => ({ id: p.id, x: px(p.prof), y: py(p.aerPct), r: radioDe(p), texto: p.nombre, destacado: marcado(p), letra: marcado(p) ? 14 : 12 })),
    rotulos,
    { ancho: W, alto: H - M.b + 4 },
  );
  const linea = (p: Punto) => `${p.nombre} · ${coma(p.prof)} pases en profundidad por partido · ${coma(p.aerPct)} % de duelos aéreos ganados (${coma(p.aer)} por partido) · ${p.partidos} partidos`;

  /* Su perfil frente a la liga: «±10 %» en profundidad; ±2 puntos en el % aéreo (la liga entera ronda el 50 %). */
  const puesto = (clave: "prof" | "aerPct") => [...puntos].sort((a, b) => b[clave] - a[clave]).findIndex((p) => p.id === equipo) + 1;
  const abajo = suyo.prof >= mediaX * 1.1;
  const arriba = suyo.aerPct >= mediaY + 2;
  const titulo = abajo && arriba
    ? "Por abajo y por arriba"
    : abajo
      ? "Nos buscará la espalda por abajo"
      : arriba
        ? "Por arriba, con segunda jugada"
        : "Ni la espalda ni el balón aéreo son su vía";
  const plan = abajo && arriba
    ? "Última línea sin adelantarse de más y con la cobertura cerrada; de central, el que gane por arriba y tenga piernas para correr hacia atrás. Mediocentros cerca del rechace."
    : abajo
      ? "No adelantar la línea sin presión al poseedor: si no hay presión, temporizar y correr hacia atrás. De central, el más rápido; el lateral contrario, cerrando por dentro."
      : arriba
        ? "La línea puede vivir más arriba, pero cada balón largo es suyo si no se gana el primero: de central, el más fuerte por arriba, y los mediocentros a por la segunda jugada."
        : "Se puede defender con la línea alta y el central de salida: su peligro está en otro sitio (mira «Progresar y pisar área»).";

  /* Los últimos 5 frente a su temporada. */
  const cambio = (() => {
    if (!ultimos) return null;
    const dProf = ultimos.prof - suyo.prof;
    const dAer = ultimos.aerPct - suyo.aerPct;
    const profCambia = Math.abs(dProf) >= Math.max(0.5, 0.15 * suyo.prof);
    const aerCambia = Math.abs(dAer) >= 3;
    const partes: string[] = [];
    if (profCambia) partes.push(dProf > 0 ? "busca más la espalda" : "busca menos la espalda");
    if (aerCambia) partes.push(dAer > 0 ? "gana más por arriba" : "gana menos por arriba");
    return {
      dProf,
      dAer,
      frase: partes.length ? `Últimamente ${partes.join(" y ")}.` : "Sin cambio claro: juega como en toda la temporada.",
    };
  })();
  const signo = (n: number, d = 1) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${coma(Math.abs(n), d)}`;

  return (
    <div id={id} className="min-w-0 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">
          Pases en profundidad y duelo aéreo · {puntos.length} equipos
        </p>
      </div>
      <p className="mb-1 text-[15px] font-semibold text-white">
        {esNuestro ? "Cómo buscamos la espalda y cómo ganamos por arriba" : `${nombre}: ${titulo.charAt(0).toLowerCase()}${titulo.slice(1)}`}
      </p>
      <p className="mb-2 text-[12px] text-white/55">
        Pases en profundidad completados por partido frente a % de duelos aéreos ganados, esta temporada (Wyscout); el tamaño del punto, cuántos duelos aéreos juega por partido. <span style={{ color: ORO }}>●</span> {NOSOTROS}
        {!esNuestro && <> · <span style={{ color: AZUL }}>●</span> {nombre}</>}. Las rayas, las medias de la liga.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <div className="mb-2">
            <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
          </div>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mx-auto h-auto w-full max-w-[760px] text-white"
            role="img"
            aria-label="Pases en profundidad por partido frente a porcentaje de duelos aéreos ganados de los equipos de la liga"
            onMouseLeave={() => setEncima(null)}
          >
            {ticksX.map((v) => (
              <g key={`x${v}`}>
                <line x1={px(v)} x2={px(v)} y1={py(minY)} y2={py(maxY)} stroke="currentColor" strokeOpacity={0.07} />
                <text x={px(v)} y={py(minY) + 16} textAnchor="middle" fontSize={12} fill="currentColor" fillOpacity={0.55}>{coma(v)}</text>
              </g>
            ))}
            {ticksY.map((v) => (
              <g key={`y${v}`}>
                <line x1={px(minX)} x2={px(maxX)} y1={py(v)} y2={py(v)} stroke="currentColor" strokeOpacity={0.07} />
                <text x={M.l - 6} y={py(v) + 4} textAnchor="end" fontSize={12} fill="currentColor" fillOpacity={0.55}>{`${coma(v, 0)} %`}</text>
              </g>
            ))}

            <line x1={px(mediaX)} x2={px(mediaX)} y1={py(minY)} y2={py(maxY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
            <line x1={px(minX)} x2={px(maxX)} y1={py(mediaY)} y2={py(mediaY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
            <text x={px(mediaX) + 4} y={M.t + 10} fontSize={11} fill="currentColor" fillOpacity={0.6}>{`media ${coma(mediaX)}`}</text>
            <text x={px(maxX) - 2} y={py(mediaY) - 5} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>{`media ${coma(mediaY)} %`}</text>

            <text x={px(minX) + 6} y={M.t + 10} fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>POR ARRIBA</text>
            <text x={px(maxX) - 4} y={M.t + 24} textAnchor="end" fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>POR ABAJO Y POR ARRIBA</text>
            <text x={px(maxX) - 4} y={py(minY) - 6} textAnchor="end" fontSize={11} fontWeight={700} letterSpacing="0.1em" fill="currentColor" fillOpacity={0.45}>A LA ESPALDA</text>

            {[...puntos].sort((a, b) => Number(marcado(a)) - Number(marcado(b))).map((p) => {
              const color = colorDe(p);
              const sitio = sitios.get(p.id);
              const visto = !!sitio || encima === p.id;
              const derecha = px(p.prof) > W - 170;
              const escudo = escudoDe(p);
              return (
                <g key={p.id} onMouseEnter={() => setEncima(p.id)} onClick={() => setEncima(p.id)} style={{ cursor: "pointer" }}>
                  {escudo && <EscudoPunto cx={px(p.prof)} cy={py(p.aerPct)} escudo={escudo} rol={rolDe(p)} color={color} />}
                  <circle
                    opacity={escudo ? 0 : 1}
                    cx={px(p.prof)}
                    cy={py(p.aerPct)}
                    r={color ? radio(p) + 2 : radio(p)}
                    fill={color ?? "currentColor"}
                    fillOpacity={color ? 0.95 : encima === p.id ? 0.8 : 0.3}
                    stroke={color ? "var(--background)" : "none"}
                    strokeWidth={2}
                  >
                    <title>{linea(p)}</title>
                  </circle>
                  <circle cx={px(p.prof)} cy={py(p.aerPct)} r={14} fill="transparent" />
                  {visto && (
                    <text
                      x={sitio ? sitio.x : derecha ? px(p.prof) - 14 : px(p.prof) + 14}
                      y={sitio ? sitio.y : py(p.aerPct) < M.t + 20 ? py(p.aerPct) + 16 : py(p.aerPct) - 8}
                      textAnchor={sitio ? sitio.ancla : derecha ? "end" : "start"}
                      fontSize={color ? 14 : 12}
                      fontWeight={color ? 800 : 600}
                      fill="currentColor"
                      style={{ ...FONDO_ROTULO, pointerEvents: "none", ...(color ? { fill: chipInk(color) } : {}) }}
                    >
                      {p.nombre}
                    </text>
                  )}
                </g>
              );
            })}

            <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" fontSize={12} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75}>PASES EN PROFUNDIDAD POR PARTIDO</text>
            <text x={13} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize={12} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75} transform={`rotate(-90 13 ${(M.t + H - M.b) / 2})`}>% DUELOS AÉREOS GANADOS</text>
          </svg>
          <p className="mt-1 min-h-[1.25rem] text-[12px] text-white/60">
            {activo && !marcado(activo) ? linea(activo) : "Toca o pasa por un punto para ver quién es."}
          </p>
        </div>

        <div className="min-w-0 space-y-2.5 text-[13.5px] leading-relaxed text-white/80">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{esNuestro ? "Nosotros" : "Su vía"}</p>
          <p className="text-white/70">
            {nombre}: {coma(suyo.prof)} pases en profundidad por partido (media {coma(mediaX)}; {puesto("prof")}.º de {puntos.length}) y {coma(suyo.aerPct)} % de duelos aéreos ganados (media {coma(mediaY)} %; {puesto("aerPct")}.º), con {coma(suyo.aer)} duelos aéreos por partido.
          </p>

          {/* La misma pareja, temporada frente a sus últimos 5. */}
          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-[12.5px] tabular-nums">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-white/45">
                  <th className="px-2.5 py-1.5 font-semibold" />
                  <th className="px-2.5 py-1.5 text-right font-semibold">Profundidad</th>
                  <th className="px-2.5 py-1.5 text-right font-semibold">Aéreos ganados</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-white/10">
                  <td className="px-2.5 py-1.5 text-white/65">Temporada · {suyo.partidos} p.</td>
                  <td className="px-2.5 py-1.5 text-right text-white/85">{coma(suyo.prof)}</td>
                  <td className="px-2.5 py-1.5 text-right text-white/85">{coma(suyo.aerPct)} %</td>
                </tr>
                {ultimos && cambio && (
                  <tr className="border-t border-white/10">
                    <td className="px-2.5 py-1.5 font-semibold text-white/85">Últimos {ultimos.partidos}</td>
                    <td className="px-2.5 py-1.5 text-right font-semibold text-white">
                      {coma(ultimos.prof)} <span className="text-[11px] font-normal text-white/50">({signo(cambio.dProf)})</span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-semibold text-white">
                      {coma(ultimos.aerPct)} % <span className="text-[11px] font-normal text-white/50">({signo(cambio.dAer)})</span>
                    </td>
                  </tr>
                )}
                {nuestro && !esNuestro && (
                  <tr className="border-t border-white/10">
                    <td className="px-2.5 py-1.5" style={{ color: chipInk(ORO) }}>Castilla · temporada</td>
                    <td className="px-2.5 py-1.5 text-right text-white/70">{coma(nuestro.prof)}</td>
                    <td className="px-2.5 py-1.5 text-right text-white/70">{coma(nuestro.aerPct)} %</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {cambio ? (
            <p className="text-white/80">{cambio.frase}</p>
          ) : (
            <p className="text-[12px] text-white/50">Con {suyo.partidos} partidos no hay «últimos {ULTIMOS}» que separar de la temporada.</p>
          )}

          {!esNuestro && (
            <div className="rounded-xl border border-[#D8B45A]/30 bg-[#D8B45A]/[0.06] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Qué hacemos · última línea</p>
              <p className="mt-1 text-white/85">{plan}</p>
              {nuestro && arriba && (
                <p className="mt-1 text-[12px] text-white/65">
                  Por arriba, nosotros ganamos el {coma(nuestro.aerPct)} % {nuestro.aerPct >= suyo.aerPct ? "(no menos que él)" : `(${coma(suyo.aerPct - nuestro.aerPct)} puntos menos que él)`}.
                </p>
              )}
            </div>
          )}

          <p className="text-[11.5px] text-white/45">
            «Por abajo»: un 10 % o más por encima de la media de pases en profundidad; «por arriba»: 2 puntos o más por encima de la media de duelos aéreos ganados. El % es la suma de los ganados entre la de los disputados. Wyscout sólo da los pases en profundidad completados, no los intentados: el acierto no se puede calcular, por eso el tamaño del punto es el volumen de duelos aéreos. Medias de la temporada: tendencia, no veredicto.
          </p>
        </div>
      </div>
    </div>
  );
}
