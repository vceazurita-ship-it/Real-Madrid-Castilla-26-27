"use client";

/*
|--------------------------------------------------------------------------
| PARA LOS CAMBIOS (28/12/2026) — la columna del banquillo
|--------------------------------------------------------------------------
|
| Juez de marketing de la sala: «de los que están en el campo, amonestados
| primero (con sus faltas), minutos jugados y acciones en los últimos 15′
| frente a su propio ritmo anterior, con “tendencia” si hay menos de 15
| acciones. Del rival, sus amonestados y quién ha entrado. Cada nombre abre su
| ficha». Las cuentas, en `cambiosDe` (lib/sala/modelo.ts).
|
| 2.ª ronda (28/12/2026, los tres jueces): el nombre sin ambigüedad de la sala
| (rotuloJugador: «J. Martínez» / «S. Martínez», también en el rival y en «por
| …»); el puesto de Opta y el portero al final, sin flecha; «Ahora · solía» en
| neutro cuando es tendencia; «con añadidos» en los minutos; arriba, los
| cambios hechos por cada equipo y en cuántas paradas, y una línea de
| conclusión sacada de las mismas filas.
|
| 3.ª ronda (28/12/2026, los tres jueces):
| - En juego, arriba la referencia del equipo con la misma cuenta (acciones de
|   los que siguen en el campo y se pueden comparar, ahora frente a solía), y
|   sólo se nombra (y se pinta en naranja) a quien baja claramente más que el
|   conjunto: su ritmo por debajo del 70 % del ritmo del equipo.
| - Los cambios del descanso van aparte: «3 cambios · 2 paradas en juego y 1
|   en el descanso» (`hechos[l].descanso`, de lib/sala/modelo).
| - Acabado (`final`): «Cómo acabaron · minutos y tarjetas», sin «Ojo», sin
|   «bajan» y sin la columna «Ahora · solía»: ya no hay cambio que decidir.
| - La sección se desplaza por dentro en tableta (md:overflow-y-auto): lo del
|   rival no se corta a 1024×768.
|
| 4.ª ronda (28/12/2026, los tres jueces):
| - Acabado, todos los que jugaron, también los sustituidos («↓75′»): es la
|   carga con la que se reparte la semana. Amonestados primero y luego por
|   minutos.
| - Una sola cuenta de minutos para toda la sala (`minutosJugados`): acabado,
|   los de Opta y, si no los trae, el reloj con añadidos; la misma de las fichas
|   de «En una mirada».
| - Acabado, la amarilla de un rival sustituido se queda, y se lee «Amarilla:
|   X, 60′» (ya no hay a quién atacar).
*/

import Link from "next/link";

import { InfoTip } from "@/components/ui/kit";
import { S, type EnlaceJugador } from "@/components/sala/piezas";
import { POCAS_ACCIONES_CAMBIOS, nombreEquipoCorto, rotuloJugador, type Cambios as DatosCambios, type FilaCambio, type Jugador, type Lado, type Partido } from "@/lib/sala/modelo";

const AMARILLA = "#F5D547";
const ROJA = "#FF4D6D";

function Nombre({ p, j, enlace }: { p: Partido; j: Jugador; enlace?: EnlaceJugador }) {
  const e = enlace?.(j.lado, j.nombre) ?? null;
  const t = rotuloJugador(p, j.id) || j.corto;
  if (!e) return <>{t}</>;
  return (
    <Link href={e.ficha} className="underline decoration-dotted underline-offset-2 hover:decoration-solid" title={`Abrir la ficha de ${j.nombre}`}>
      {t}
    </Link>
  );
}

const uno = (v: number) => (v < 10 ? v.toLocaleString("es-ES", { maximumFractionDigits: 1 }) : String(Math.round(v)));

/** Baja (menos de dos tercios de su ritmo) o sube (un tercio más); el portero no se compara. */
const bajaDe = (f: FilaCambio) => !f.portero && f.antes != null && f.antes >= 3 && f.u15 < f.antes * 0.67;
const subeDe = (f: FilaCambio) => !f.portero && f.antes != null && f.u15 > f.antes * 1.33 && f.u15 >= 3;

/** Los que se pueden comparar: de campo y con 10′ previos (los mismos de la referencia del equipo). */
const comparable = (f: FilaCambio) => !f.portero && f.antes != null && f.antes > 0;
/** El equipo con la misma cuenta: la suma de los comparables, ahora frente a solía (con tres como mínimo). */
export function referenciaEquipo(filas: FilaCambio[]): { n: number; ahora: number; antes: number; ritmo: number } | null {
  const cs = filas.filter(comparable);
  const antes = cs.reduce((s, f) => s + (f.antes ?? 0), 0);
  if (cs.length < 3 || antes <= 0) return null;
  const ahora = cs.reduce((s, f) => s + f.u15, 0);
  return { n: cs.length, ahora, antes, ritmo: ahora / antes };
}
/** Baja claramente más que el equipo: baja de su ritmo y se queda por debajo del 70 % del ritmo del conjunto. */
const bajaMasQue = (f: FilaCambio, ritmoEquipo: number | null) => bajaDe(f) && (ritmoEquipo == null || f.u15 / (f.antes ?? 1) < ritmoEquipo * 0.7);

/** «Ahora · solía»: con tendencia (menos de 15 acciones), en neutro; si no, ↓ naranja (sólo si baja claramente más que el equipo) o ↑ verde. */
function Ritmo({ f, ritmoEquipo }: { f: FilaCambio; ritmoEquipo: number | null }) {
  const baja = bajaDe(f);
  const sube = subeDe(f);
  const color = f.tendencia || f.portero ? S.texto : bajaMasQue(f, ritmoEquipo) ? S.aviso : sube ? S.favor : S.texto;
  const flecha = f.portero ? "·" : baja ? "↓" : sube ? "↑" : "·";
  return (
    <span className="whitespace-nowrap tabular-nums" style={{ color }} title={f.antes != null ? `${f.u15} acciones en los últimos 15′; solía ${uno(f.antes)} cada 15′${f.tendencia ? " (tendencia)" : ""}` : undefined}>
      <b>{f.u15}</b>
      {f.antes != null && (
        <span style={{ color: S.tenue }}>
          {" "}
          {flecha} {uno(f.antes)}
        </span>
      )}
    </span>
  );
}

/** La conclusión de arriba, de las mismas filas: el amonestado que más preocupa y los que bajan claramente más que el equipo. */
function conclusionDe(p: Partido, filas: FilaCambio[], ritmoEquipo: number | null): string {
  const partes: string[] = [];
  const ojo = filas.find((f) => f.amarilla);
  if (ojo) partes.push(`Ojo: ${rotuloJugador(p, ojo.jugador.id) || ojo.jugador.corto}, amarilla ${ojo.amarilla}${ojo.faltas ? ` y ${ojo.faltas} ${ojo.faltas === 1 ? "falta" : "faltas"}` : ""}`);
  const bajan = filas.filter((f) => bajaMasQue(f, ritmoEquipo)).slice(0, 2);
  if (bajan.length) {
    const nombres = bajan.map((f) => rotuloJugador(p, f.jugador.id) || f.jugador.corto);
    const cifras = bajan.map((f) => `${f.u15} frente a ${uno(f.antes ?? 0)}`).join(" y ");
    const tendencia = bajan.every((f) => f.tendencia) ? ", tendencia" : "";
    const verbo = ritmoEquipo == null ? (bajan.length === 1 ? "baja" : "bajan") : bajan.length === 1 ? "baja más que el equipo" : "bajan más que el equipo";
    partes.push(`${nombres.join(" y ")} ${verbo}: ${cifras}${tendencia}`);
  }
  return partes.join(" · ");
}

/** «3 cambios en 2 paradas» o, con cambios en el descanso, «3 cambios · 2 paradas en juego y 1 en el descanso». */
function textoHechos(cambios: number, paradas: number, descanso: number): string {
  const c = `${cambios} ${cambios === 1 ? "cambio" : "cambios"}`;
  const pa = (n: number) => `${n} ${n === 1 ? "parada" : "paradas"}`;
  if (!descanso) return `${c} en ${pa(paradas)}`;
  if (!paradas) return `${c} en el descanso`;
  return `${c} · ${pa(paradas)} en juego y ${descanso === 1 ? "1" : `${descanso} cambios`} en el descanso`;
}

export function Cambios({ p, cambios, enlace, final = false, className = "" }: { p: Partido; cambios: DatosCambios; enlace?: EnlaceJugador; final?: boolean; className?: string }) {
  const { nuestros, rivalAmonestados, rivalEntran, hechos } = cambios;
  const txt = "text-[clamp(13px,0.8vw+0.42vh,22px)]";
  const yo: Lado = p.nuestro ?? "L";
  const el: Lado = yo === "L" ? "V" : "L";
  const nombre = (l: Lado) => nombreEquipoCorto((l === "L" ? p.local : p.visitante).nombre);
  const hecho = (l: Lado) => {
    const h = hechos[l];
    if (!h.cambios) return `${nombre(l)}: sin cambios`;
    return `${nombre(l)}: ${textoHechos(h.cambios, h.paradas, h.descanso)}`;
  };
  /* Acabado no hay referencia, ni «Ojo», ni «bajan»: ya no hay cambio que decidir. */
  const ref = final ? null : referenciaEquipo(nuestros);
  const ritmoEquipo = ref?.ritmo ?? null;
  const conclusion = final ? "" : conclusionDe(p, nuestros, ritmoEquipo);
  const titulo = final ? "Cómo acabaron · minutos y tarjetas" : "Para los cambios";
  return (
    <section className={`flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl p-3 md:overflow-y-auto ${className}`} style={{ background: S.panel, border: `1px solid ${S.borde}` }} aria-label={titulo}>
      <h2 className="flex items-center gap-1.5 text-[clamp(13px,0.85vw+0.35vh,20px)] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
        {titulo}
        <InfoTip etiqueta={`Cómo se lee «${titulo}»`}>
          {final ? (
            <>Con el partido acabado: arriba, los cambios hechos por cada equipo, en cuántas paradas en juego (dos cambios a menos de un minuto, una parada) y cuántos en el descanso (los de la 2.ª parte con el reloj en el 45′), contados de los cambios que da Opta. Debajo, todos los nuestros que jugaron, también los sustituidos (↓ el minuto en que salieron, ↑ el que entraron): los amonestados primero, con sus faltas (las que Opta da como cometidas), y luego por minutos; el puesto de Opta; y los minutos, los que da Opta y, si no los trae, los del reloj con añadidos (la misma cuenta que las fichas de «En una mirada»). Del rival, todos sus amonestados (también los que salieron) y quién entró. Cada nombre abre su ficha.</>
          ) : (
            <>Arriba, los cambios hechos por cada equipo, en cuántas paradas en juego (dos cambios a menos de un minuto, una parada) y, aparte, los del descanso (los de la 2.ª parte con el reloj en el 45′), contados de los cambios que da Opta. Luego, la referencia del equipo: la suma de acciones con balón de los nuestros que siguen en el campo y se pueden comparar (sin el portero y con 10′ previos), en los últimos 15′ frente a las que hacían cada 15′ antes. Debajo, cada uno: los amonestados primero, con sus faltas (las que Opta da como cometidas); el puesto de Opta; los minutos en el campo, con los añadidos; y «Ahora · solía» con la misma cuenta. ↓ en naranja (y nombrado arriba) sólo quien baja claramente más que el equipo: de dos tercios de su ritmo y por debajo del 70 % del ritmo del conjunto; ↑ en verde si sube un tercio. Con menos de {POCAS_ACCIONES_CAMBIOS} acciones es tendencia y va sin color. El portero va al final y sin flecha. Del rival, sus amonestados y quién ha entrado. Cada nombre abre su ficha.</>
          )}
        </InfoTip>
      </h2>
      {/* Con marcas de Opta (los documentos de antes del 26/11 no las traen: ahí no se cuenta nada). */}
      {p.marcas.length > 0 && (
        <p className={`mt-1 flex min-w-0 flex-wrap gap-x-3 font-semibold ${txt}`} style={{ color: S.suave }}>
          <span className="whitespace-nowrap">{hecho(yo)}</span>
          <span className="whitespace-nowrap">{hecho(el)}</span>
        </p>
      )}
      {ref && (
        <p className={`mt-1 leading-snug ${txt}`} style={{ color: S.suave }} title="Suma de acciones con balón de los nuestros que siguen en el campo y se pueden comparar (sin el portero y con 10′ previos)">
          <span className="font-semibold" style={{ color: S.texto }}>Equipo</span> ({ref.n} que siguen):{" "}
          <b className="tabular-nums" style={{ color: S.texto }}>{ref.ahora}</b> acciones en los últimos 15′ · solían <span className="tabular-nums">{uno(ref.antes)}</span>
          <span className="tabular-nums" style={{ color: S.tenue }}> ({ref.ritmo >= 1 ? "+" : "−"}{Math.abs(Math.round((ref.ritmo - 1) * 100))} %)</span>
        </p>
      )}
      {conclusion && (
        <p className={`mt-1 font-bold leading-snug ${txt}`} style={{ color: S.texto }}>
          {conclusion}
        </p>
      )}
      {nuestros.length > 0 && (
        <table className={`mt-1.5 w-full table-fixed ${txt}`}>
          <thead>
            <tr className="text-left text-[clamp(11px,0.6vw+0.3vh,16px)] uppercase tracking-[0.08em]" style={{ color: S.tenue }}>
              <th className={`${final ? "w-[56%]" : "w-[44%]"} pb-1 font-semibold`}>Jugador</th>
              <th className={`${final ? "w-[28%]" : "w-[22%]"} pb-1 font-semibold`}>Tarjeta · faltas</th>
              <th className={`${final ? "w-[16%]" : "w-[13%]"} pb-1 text-right font-semibold`} title={final ? "Minutos jugados: los de Opta; si no los da, el reloj con añadidos" : "Minutos en el campo, con los añadidos"}>Min</th>
              {!final && (
                <th className="w-[21%] pb-1 text-right font-semibold" title="Acciones en los últimos 15′ · las que hacía cada 15′ antes">Ahora · solía</th>
              )}
            </tr>
          </thead>
          <tbody>
            {nuestros.map((f) => (
              <tr key={f.jugador.id} style={{ borderTop: `1px solid ${S.linea}` }}>
                <td className="truncate py-[0.45vh] font-semibold">
                  {f.jugador.dorsal && <span className="mr-1.5 tabular-nums" style={{ color: S.tenue }}>{f.jugador.dorsal}</span>}
                  <Nombre p={p} j={f.jugador} enlace={enlace} />
                  {f.puesto && <span className="ml-1.5 text-[0.75em] font-bold tracking-[0.06em]" style={{ color: S.tenue }}>{f.puesto}</span>}
                  {f.entro && <span className="ml-1.5 font-normal" style={{ color: S.tenue }}>↑{f.entro}</span>}
                  {f.salio && <span className="ml-1.5 font-normal" style={{ color: S.tenue }} title={`Salió en el ${f.salio}`}>↓{f.salio}</span>}
                </td>
                <td className="truncate py-[0.45vh]">
                  {f.amarilla && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <span aria-hidden className="inline-block h-[0.9em] w-[0.6em] rounded-[2px]" style={{ background: AMARILLA }} />
                      <span className="sr-only">Amarilla en el</span>
                      {f.amarilla}
                    </span>
                  )}
                  {f.faltas > 0 && (
                    <span className="ml-1.5 whitespace-nowrap" style={{ color: f.amarilla ? S.aviso : S.tenue }}>
                      {f.faltas} {f.faltas === 1 ? "falta" : "faltas"}
                    </span>
                  )}
                </td>
                <td className="py-[0.45vh] text-right tabular-nums" style={{ color: S.suave }}>{f.minutos}′</td>
                {!final && (
                  <td className="py-[0.45vh] text-right">
                    <Ritmo f={f} ritmoEquipo={ritmoEquipo} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {nuestros.length > 0 && (
        <p className="mt-1 text-[clamp(11px,0.6vw+0.3vh,16px)]" style={{ color: S.tenue }}>
          {final ? "Min = los de Opta (si no los da, el reloj con añadidos); ↑ entró, ↓ salió." : <>Min = en el campo, con añadidos. Ahora · solía = acciones con balón en los últimos 15′ · cada 15′ antes{nuestros.some((f) => f.tendencia) ? `; con menos de ${POCAS_ACCIONES_CAMBIOS}, tendencia (sin color)` : ""}.</>}
        </p>
      )}
      {(rivalAmonestados.length > 0 || rivalEntran.length > 0) && (
        <div className={`mt-[1vh] grid gap-1 pt-[0.8vh] ${txt}`} style={{ borderTop: `1px solid ${S.borde}` }}>
          <p className="text-[clamp(11px,0.6vw+0.3vh,16px)] font-bold uppercase tracking-[0.1em]" style={{ color: S.suave }}>
            {nombre(el)}
          </p>
          {rivalAmonestados.length > 0 && (
            <p className="leading-snug">
              {rivalAmonestados.map((m, i) => (
                <span key={m.jugador.id}>
                  {i > 0 && <span style={{ color: S.tenue }}> · </span>}
                  <span aria-hidden className="mr-1 inline-block h-[0.9em] w-[0.6em] rounded-[2px] align-[-0.1em]" style={{ background: m.tipo === "roja" ? ROJA : AMARILLA }} />
                  {final ? (
                    <>
                      {m.tipo === "amarilla" ? "Amarilla: " : "Roja: "}
                      <b>
                        <Nombre p={p} j={m.jugador} enlace={enlace} />
                      </b>
                      <span style={{ color: S.tenue }}>, {m.reloj}</span>
                    </>
                  ) : (
                    <>
                      {m.tipo === "amarilla" ? "Atacar a " : "Expulsado "}
                      <b>
                        <Nombre p={p} j={m.jugador} enlace={enlace} />
                      </b>
                      <span style={{ color: S.tenue }}>
                        : {m.tipo} en el {m.reloj}
                      </span>
                    </>
                  )}
                </span>
              ))}
            </p>
          )}
          {rivalEntran.length > 0 && (
            <p className="leading-snug">
              <span style={{ color: S.tenue }}>Han entrado: </span>
              {rivalEntran.map((x, i) => (
                <span key={`${x.reloj}-${i}`}>
                  {i > 0 && <span style={{ color: S.tenue }}> · </span>}
                  {x.entra ? <b><Nombre p={p} j={x.entra} enlace={enlace} /></b> : null}
                  <span style={{ color: S.tenue }}>
                    {" "}
                    {x.reloj}
                    {x.sale ? ` por ${rotuloJugador(p, x.sale.id) || x.sale.corto}` : ""}
                  </span>
                </span>
              ))}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
