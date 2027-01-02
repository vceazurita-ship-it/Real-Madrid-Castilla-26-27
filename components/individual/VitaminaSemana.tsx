"use client";

/*
| VITAMINA DE LA SEMANA (02/01/2027, idea de X 2120497146818384039-1).
|
| En la ficha (pestaña Área de mejora) de cada jugador del Castilla, UNA
| necesidad propuesta con Opta; el técnico la acepta o la cambia, pone dosis
| (5, 10 o 15′) y día (MD-4 / MD-3 campo, MD-2 vídeo). Debajo, la métrica
| partido a partido con el inicio marcado y, a los 5 partidos, el aviso para
| mantener, cambiar o cerrar. En la plantilla, la tabla de quién tiene
| vitamina, de qué, qué día y cómo va.
|
| Las cuentas, en lib/individual/vitamina.ts. Se guarda en el documento
| `individual:vitaminas` (useRemoteDoc), por nombre de jugador: el hook se
| monta UNA vez en la página (ficha y plantilla están a la vez en pantalla) y
| se pasa a los dos bloques.
*/

import { useEffect, useMemo, useRef, useState } from "react";

import { SaveState } from "@/components/abp/ui";
import { Bloque, ESTADO, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { confirmar } from "@/lib/avisos";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, num, type TablaOpta } from "@/lib/opta";
import { NOMBRE_PUESTO, casaOpta, puestoOpta, textoFicha, valorFicha, type FilaOpta, type MetricaFicha, type PuestoOpta } from "@/lib/opta-ficha";
import { partidosJugador } from "@/lib/opta-jugador";
import {
  CLAVE_DOC_VITAMINAS,
  DIAS_VITAMINA,
  DOC_VITAMINAS_VACIO,
  DOSIS,
  MIN_ULTIMOS,
  MIN_VARA,
  PARTIDOS_VITAMINA,
  candidatas,
  claveJugador,
  marcha,
  metricaPorClave,
  viaDe,
  type Candidata,
  type DiaVitamina,
  type DocVitaminas,
  type Marcha,
  type PartidoVit,
  type Vitamina,
} from "@/lib/individual/vitamina";

export const ID_IDEA_VITAMINA = "x-idea-2120497146818384039-1";

/* ------------------------------------------------------------------ */
/*  El documento y los datos                                           */
/* ------------------------------------------------------------------ */

export type Vitaminas = ReturnType<typeof useVitaminas>;

/** Se llama UNA vez en la página y se pasa a la ficha y a la plantilla. */
export function useVitaminas() {
  const r = useRemoteDoc<DocVitaminas>({ key: CLAVE_DOC_VITAMINAS, kind: "individual-vitaminas", fallback: DOC_VITAMINAS_VACIO });
  const escribe = (nombre: string, cambio: (v: Vitamina | undefined) => Vitamina | undefined) =>
    r.setValue((actual) => {
      const k = claveJugador(nombre);
      const todos = { ...(actual.jugadores ?? {}) };
      const nuevo = cambio(todos[k]);
      if (nuevo) todos[k] = nuevo;
      else delete todos[k];
      return { ...actual, jugadores: todos };
    });
  return { ...r, escribe };
}

type DatosJugador = { puesto: PuestoOpta; partidos: PartidoVit[]; vara: FilaOpta[]; ultimos: PartidoVit[]; lista: Candidata[] } | null;

function useDatosOpta() {
  const {
    docs: [tJug, tCas],
    cargando,
  } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.jugadores, DOCS_OPTA.castillaPartidos);
  const filasJug = useMemo(() => aObjetos(tJug) as FilaOpta[], [tJug]);
  const filasCas = useMemo(() => aObjetos(tCas) as FilaOpta[], [tCas]);
  const nuestros = useMemo(() => filasJug.filter((f) => f.teamId === CASTILLA_OPTA), [filasJug]);

  const de = useMemo(() => {
    return (nombre: string, apodo?: string): DatosJugador => {
      const yo = casaOpta(nombre, apodo, nuestros);
      const puesto = yo ? puestoOpta(yo.puesto) : null;
      let r: DatosJugador = null;
      if (yo && puesto) {
        const partidos = partidosJugador(filasCas, String(yo.playerId ?? ""), null) as PartidoVit[];
        const vara = filasJug.filter((f) => (num(f.Min) ?? 0) >= MIN_VARA && puestoOpta(f.puesto) === puesto);
        const ultimos = partidos.slice(-PARTIDOS_VITAMINA);
        r = { puesto, partidos, vara, ultimos, lista: candidatas(puesto, ultimos, vara) };
      }
      return r;
    };
  }, [nuestros, filasCas, filasJug]);

  return { de, cargando };
}

/* ------------------------------------------------------------------ */
/*  Piezas                                                             */
/* ------------------------------------------------------------------ */

const isoDe = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
const fechaCorta = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

const COLOR_TENDENCIA: Record<Marcha["tendencia"], string> = { mejora: ESTADO.bien, igual: ESTADO.neutro, peor: ESTADO.alto, pronto: ESTADO.neutro };
const TEXTO_TENDENCIA: Record<Marcha["tendencia"], string> = { mejora: "Mejora", igual: "Igual", peor: "Peor", pronto: "Pronto para decir" };

/** «41,2 % frente a 52,0 % de los centrales» */
const frenteA = (c: Candidata, puesto: PuestoOpta) => `${textoFicha(c.m, c.suyo)}${c.m.modo === "pct" ? "" : " por 90′"} frente a ${textoFicha(c.m, c.ref.media)} de los ${NOMBRE_PUESTO[puesto].varios}`;

/** La métrica partido a partido: puntos unidos, raya en la media del puesto y el inicio marcado. */
function SerieVitamina({ m, partidos, media, inicio }: { m: MetricaFicha; partidos: PartidoVit[]; media: number; inicio: string | null }) {
  /* Mide lo que mide la caja: con un viewBox fijo se estiraba y las letras salían enormes en el PC (02/01/2027). */
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(600);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const puntos = partidos
    .slice(-14)
    .map((p) => ({ p, v: valorFicha(m, p.fila) }))
    .filter((x): x is { p: PartidoVit; v: number } => x.v != null && Number.isFinite(x.v));
  if (puntos.length < 2) return <p ref={caja} className="text-xs text-white/50">Pocos partidos con esta cifra para dibujar la línea.</p>;
  const W = Math.max(280, ancho);
  const H = 150;
  const izq = 8;
  const der = 8;
  const arr = 14;
  const aba = 22;
  const vs = [...puntos.map((x) => x.v), media];
  const max = Math.max(...vs);
  const min = Math.min(0, ...vs);
  const span = max - min || 1;
  const x = (i: number) => izq + (i / (puntos.length - 1)) * (W - izq - der);
  const y = (v: number) => arr + (1 - (v - min) / span) * (H - arr - aba);
  const iInicio = inicio ? puntos.findIndex((q) => q.p.fecha >= inicio) : -1;
  const linea = puntos.map((q, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(q.v).toFixed(1)}`).join(" ");
  return (
    <div ref={caja} className="min-w-0">
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`${m.nombre}, partido a partido; raya: media del puesto${inicio ? `; desde el ${fechaCorta(inicio)}, con la vitamina` : ""}`}>
      {iInicio >= 0 && <rect x={x(iInicio) - 6} y={arr - 6} width={W - der - x(iInicio) + 6} height={H - arr - aba + 12} fill={ORO_CP} opacity={0.1} rx={6} />}
      {iInicio >= 0 && (
        <>
          <line x1={x(iInicio) - 6} x2={x(iInicio) - 6} y1={arr - 6} y2={H - aba + 6} stroke={ORO_CP} strokeWidth={1.5} strokeDasharray="4 3" />
          <text x={x(iInicio) - 2} y={arr + 2} fontSize={11} fill={tinta(0.8)} fontWeight={600}>
            inicio {fechaCorta(inicio ?? "")}
          </text>
        </>
      )}
      <line x1={izq} x2={W - der} y1={y(media)} y2={y(media)} stroke={tinta(0.55)} strokeDasharray="5 4" strokeWidth={1.2} />
      <text x={W - der} y={y(media) - 4} fontSize={11} textAnchor="end" fill={tinta(0.7)}>
        media del puesto {textoFicha(m, media)}
      </text>
      <path d={linea} fill="none" stroke={tinta(0.45)} strokeWidth={1.5} />
      {puntos.map((q, i) => (
        <g key={q.p.partido}>
          <circle cx={x(i)} cy={y(q.v)} r={q.p.min < 30 ? 3 : 4.5} fill={iInicio >= 0 && i >= iInicio ? ORO_CP : tinta(0.6)} opacity={q.p.min < 30 ? 0.5 : 1}>
            <title>{`${fechaCorta(q.p.fecha)} · ${q.p.rival} · ${q.p.min}′ · ${textoFicha(m, q.v)}${q.p.min < 30 ? " (muestra corta)" : ""}`}</title>
          </circle>
          {(i === 0 || i === puntos.length - 1 || i === iInicio) && (
            <text x={x(i)} y={H - 6} fontSize={10} textAnchor={i === 0 ? "start" : i === puntos.length - 1 ? "end" : "middle"} fill={tinta(0.6)}>
              {fechaCorta(q.p.fecha)}
            </text>
          )}
        </g>
      ))}
    </svg>
    </div>
  );
}

const claseSelect = "w-full min-w-0 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-2 text-[12.5px] text-white sm:w-auto sm:max-w-[360px]";

/* ------------------------------------------------------------------ */
/*  En la ficha                                                        */
/* ------------------------------------------------------------------ */

export function VitaminaFicha({ nombre, apodo, vitaminas, hoy }: { nombre: string; apodo?: string; vitaminas: Vitaminas; hoy: Date }) {
  const { de, cargando } = useDatosOpta();
  const datos = useMemo(() => de(nombre, apodo), [de, nombre, apodo]);
  const vit = vitaminas.value.jugadores?.[claveJugador(nombre)];
  const activa = vit?.estado === "activa" ? vit : null;
  const [elegida, setElegida] = useState<string | null>(null);
  const [dosis, setDosis] = useState<number>(10);
  const [dia, setDia] = useState<DiaVitamina>("MD-3");
  const hoyIso = isoDe(hoy);

  const guardado = (
    <SaveState status={vitaminas.status} localOnly={vitaminas.localOnly} savedAt={vitaminas.lastSavedAt} sinGuardar={vitaminas.sinGuardar} onGuardar={() => void vitaminas.guardaYa()} rotulo="Vitamina guardada" />
  );
  const info = (
    <>
      Propone la métrica de Opta de su puesto en la que sus <b>últimos {PARTIDOS_VITAMINA} partidos</b> (opta:castilla-partidos, {MIN_ULTIMOS}′ como mínimo) quedan <b>más lejos, a peor, de la media de su puesto</b> en Primera RFEF (opta:jugadores, {MIN_VARA}′ o más, su temporada por 90′). «Más lejos» se mide en desviaciones típicas, para poder comparar porcentajes con recuentos. Por 90′ = suma ÷ minutos × 90; un porcentaje, ponderado por intentos (15 como mínimo). Fuera: goles, asistencias, tarjetas, faltas, despejes, volumen de toques o pases, lo de portería y lo que su puesto hace menos de 0,25 veces por 90′.
      <br />
      Dosis de 5 a 15′; MD-4 y MD-3 en el campo, MD-2 en vídeo. A los {PARTIDOS_VITAMINA} partidos jugados desde el inicio, aviso para mantener (cuenta otros {PARTIDOS_VITAMINA}), cambiar o cerrar. «Cómo va» compara esos partidos con los {PARTIDOS_VITAMINA} de antes del inicio (mejora o empeora si cambia un 10 %, o 3 puntos en un porcentaje).
    </>
  );

  if (cargando) return null;
  if (!datos) {
    return (
      <Bloque id={ID_IDEA_VITAMINA} titulo="Vitamina de la semana" info={info} frase="Sin ficha de Opta con su puesto: no se puede proponer">
        <Pastilla color={ESTADO.neutro}>Sin datos de Opta</Pastilla>
      </Bloque>
    );
  }

  const { puesto, partidos, lista } = datos;
  const propuesta = lista[0] ?? null;

  /* Con vitamina activa. */
  if (activa) {
    const m = metricaPorClave(activa.metrica);
    const c = lista.find((x) => x.m.a === activa.metrica) ?? null;
    const va = m ? marcha(activa, m, partidos) : null;
    const otra = elegida && elegida !== activa.metrica ? elegida : lista.find((x) => x.m.a !== activa.metrica)?.m.a ?? null;
    const decide = async (que: "mantener" | "cambiar" | "cerrar") => {
      if (que === "cerrar" && !(await confirmar({ titulo: `¿Cerrar la vitamina de ${m?.nombre.toLowerCase() ?? "este jugador"}?`, texto: "Queda cerrada en su historial; se puede empezar otra cuando se quiera.", aceptar: "Cerrar" }))) return;
      vitaminas.escribe(nombre, (v) => {
        if (!v) return v;
        const decisiones = [...(v.decisiones ?? []), { en: hoyIso, que, tras: va?.tras ?? 0 }];
        const sello = new Date().toISOString();
        if (que === "mantener") return { ...v, ciclo: hoyIso, decisiones, actualizada: sello };
        if (que === "cerrar") return { ...v, estado: "cerrada", decisiones, actualizada: sello };
        if (!otra) return v;
        return { ...v, metrica: otra, inicio: hoyIso, ciclo: hoyIso, decisiones, actualizada: sello };
      });
      setElegida(null);
    };
    const cambiaDosis = (d: number) => vitaminas.escribe(nombre, (v) => (v ? { ...v, dosis: d, actualizada: new Date().toISOString() } : v));
    const cambiaDia = (d: DiaVitamina) => vitaminas.escribe(nombre, (v) => (v ? { ...v, dia: d, actualizada: new Date().toISOString() } : v));

    return (
      <Bloque
        id={ID_IDEA_VITAMINA}
        titulo="Vitamina de la semana"
        info={info}
        accion={guardado}
        frase={
          <>
            {m?.nombre ?? activa.metrica} · {activa.dosis}′ de {viaDe(activa.dia)} el {activa.dia} · <span className="font-mono tabular-nums">{Math.min(va?.tras ?? 0, PARTIDOS_VITAMINA)}</span> de {PARTIDOS_VITAMINA} partidos
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          {va && <Pastilla color={COLOR_TENDENCIA[va.tendencia]}>{TEXTO_TENDENCIA[va.tendencia]}{va.antes != null && va.ahora != null && m ? ` · ${textoFicha(m, va.antes)} → ${textoFicha(m, va.ahora)}` : ""}</Pastilla>}
          {c && <span className="text-xs text-white/60">Últimos 5: {frenteA(c, puesto)}</span>}
          {activa.metrica !== activa.propuesta && <span className="text-[11px] text-white/45">(cambiada por el técnico)</span>}
        </div>

        {m && c && (
          <div className="mt-3">
            <SerieVitamina m={m} partidos={partidos} media={c.ref.media} inicio={activa.inicio} />
          </div>
        )}

        {va?.toca && (
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 rounded-xl border p-2.5" style={{ borderColor: `${ESTADO.medio}66`, background: `${ESTADO.medio}14` }}>
            <Pastilla color={ESTADO.medio} fuerte>
              {va.tras} partidos con la vitamina: toca decidir
            </Pastilla>
            <span className="ml-auto flex flex-wrap gap-2">
              <button type="button" onClick={() => void decide("mantener")} className="min-h-[36px] rounded-lg bg-[#C8A96B] px-3 text-xs font-semibold text-[#0B0F14]">
                Mantener
              </button>
              <button type="button" disabled={!otra} onClick={() => void decide("cambiar")} className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80 disabled:opacity-40">
                Cambiar{otra ? ` a ${metricaPorClave(otra)?.nombre.toLowerCase()}` : ""}
              </button>
              <button type="button" onClick={() => void decide("cerrar")} className="min-h-[36px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80">
                Cerrar
              </button>
            </span>
          </div>
        )}

        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
          <Segmentos pequeño etiqueta="Dosis" valor={String(activa.dosis)} onCambia={(v) => cambiaDosis(Number(v))} opciones={DOSIS.map((d) => ({ k: String(d), t: `${d}′` }))} />
          <Segmentos pequeño etiqueta="Día" valor={activa.dia} onCambia={cambiaDia} opciones={DIAS_VITAMINA.map((d) => ({ k: d.k, t: `${d.k} · ${d.via}` }))} />
          <select aria-label="Cambiar la métrica" value={elegida ?? ""} onChange={(e) => setElegida(e.target.value || null)} className={claseSelect}>
            <option value="">Cambiar a otra métrica…</option>
            {lista
              .filter((x) => x.m.a !== activa.metrica)
              .map((x) => (
                <option key={x.m.a} value={x.m.a}>
                  {x.m.nombre} · {textoFicha(x.m, x.suyo)} ({x.z > 0 ? "por debajo" : "en su media o mejor"})
                </option>
              ))}
          </select>
          {elegida && elegida !== activa.metrica && (
            <button type="button" onClick={() => void decide("cambiar")} className="min-h-[34px] rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80">
              Cambiar y empezar hoy
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-white/45">Desde el {fechaCorta(activa.inicio)}{activa.ciclo !== activa.inicio ? ` · cuenta de nuevo desde el ${fechaCorta(activa.ciclo)}` : ""}</p>
      </Bloque>
    );
  }

  /* Sin vitamina activa: la propuesta. */
  if (!propuesta) {
    return (
      <Bloque id={ID_IDEA_VITAMINA} titulo="Vitamina de la semana" info={info} frase={`Sin muestra: hace falta ${MIN_ULTIMOS}′ en sus últimos ${PARTIDOS_VITAMINA} partidos con Opta`}>
        <Pastilla color={ESTADO.neutro}>Muestra corta</Pastilla>
      </Bloque>
    );
  }

  const escogida = lista.find((x) => x.m.a === elegida) ?? propuesta;
  const empieza = () =>
    vitaminas.escribe(nombre, () => ({
      jugador: nombre,
      metrica: escogida.m.a,
      propuesta: propuesta.m.a,
      dosis,
      dia,
      inicio: hoyIso,
      ciclo: hoyIso,
      estado: "activa",
      decisiones: vit?.decisiones,
      actualizada: new Date().toISOString(),
    }));

  return (
    <Bloque
      id={ID_IDEA_VITAMINA}
      titulo="Vitamina de la semana"
      info={info}
      accion={vitaminas.status === "saving" || vitaminas.sinGuardar ? guardado : undefined}
      frase={
        <>
          {escogida === propuesta ? "Propuesta" : "Elegida"}: {escogida.m.nombre} · {frenteA(escogida, puesto)}
        </>
      }
    >
      {vit?.estado === "cerrada" && <p className="mb-2 text-[11px] text-white/50">La anterior ({metricaPorClave(vit.metrica)?.nombre.toLowerCase() ?? vit.metrica}) se cerró.</p>}
      <SerieVitamina m={escogida.m} partidos={partidos} media={escogida.ref.media} inicio={null} />
      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
        <select aria-label="Métrica de la vitamina" value={escogida.m.a} onChange={(e) => setElegida(e.target.value)} className={claseSelect}>
          {lista.map((x, i) => (
            <option key={x.m.a} value={x.m.a}>
              {i === 0 ? "★ " : ""}
              {x.m.nombre} · {textoFicha(x.m, x.suyo)} ({x.z > 0 ? "por debajo" : "en su media o mejor"})
            </option>
          ))}
        </select>
        <Segmentos pequeño etiqueta="Dosis" valor={String(dosis)} onCambia={(v) => setDosis(Number(v))} opciones={DOSIS.map((d) => ({ k: String(d), t: `${d}′` }))} />
        <Segmentos pequeño etiqueta="Día" valor={dia} onCambia={setDia} opciones={DIAS_VITAMINA.map((d) => ({ k: d.k, t: `${d.k} · ${d.via}` }))} />
        <button type="button" onClick={empieza} className="min-h-[36px] rounded-lg bg-[#C8A96B] px-3 text-xs font-semibold text-[#0B0F14] transition hover:bg-[#d8bd85]">
          Empezar hoy
        </button>
      </div>
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  En la plantilla                                                    */
/* ------------------------------------------------------------------ */

export function VitaminasPlantilla<J>({ jugadores, vitaminas, onAbrir }: { jugadores: { nombre: string; apodo?: string; jugador: J }[]; vitaminas: Vitaminas; onAbrir: (j: J) => void }) {
  const { de, cargando } = useDatosOpta();
  const [filtro, setFiltro] = useState<"con" | "todos">("con");
  const doc = useMemo(() => vitaminas.value.jugadores ?? {}, [vitaminas.value]);

  const filas = useMemo(() => jugadores
    .map((j) => {
      const v = doc[claveJugador(j.nombre)];
      const activa = v?.estado === "activa" ? v : null;
      const m = activa ? metricaPorClave(activa.metrica) : null;
      const datos = activa && m ? de(j.nombre, j.apodo) : null;
      const va = activa && m && datos ? marcha(activa, m, datos.partidos) : null;
      return { ...j, activa, m, va };
    })
    .sort((a, b) => Number(Boolean(b.activa)) - Number(Boolean(a.activa)) || Number(Boolean(b.va?.toca)) - Number(Boolean(a.va?.toca)) || (a.apodo || a.nombre).localeCompare(b.apodo || b.nombre, "es")), [jugadores, doc, de]);

  const con = filas.filter((f) => f.activa);
  const tocan = con.filter((f) => f.va?.toca).length;
  const vistas = filtro === "con" ? con : filas;

  return (
    <Bloque
      id={`${ID_IDEA_VITAMINA}-plantilla`}
      titulo="Vitaminas de la semana"
      frase={
        <>
          <span className="font-mono tabular-nums">{con.length}</span> de {jugadores.length} con vitamina{tocan ? ` · ${tocan} para decidir` : ""}
        </>
      }
      info={<>Una necesidad por jugador, elegida en su ficha (Área de mejora) con Opta. «Cómo va» compara sus partidos desde el inicio con los 5 de antes; a los 5 partidos, toca decidir si se mantiene, se cambia o se cierra.</>}
      accion={<Segmentos pequeño etiqueta="Qué jugadores" valor={filtro} onCambia={setFiltro} opciones={[{ k: "con", t: "Con vitamina", n: con.length }, { k: "todos", t: "Todos", n: jugadores.length }]} />}
    >
      {/* El gráfico del bloque: cuántos llevan vitamina y cuántos esperan decisión. */}
      {jugadores.length > 0 && (
        <div className="mb-3 flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`${con.length} con vitamina, ${tocan} para decidir, de ${jugadores.length}`}>
          <span style={{ width: `${((con.length - tocan) / jugadores.length) * 100}%`, background: ORO_CP }} />
          <span style={{ width: `${(tocan / jugadores.length) * 100}%`, background: ESTADO.medio }} />
        </div>
      )}
      {vistas.length === 0 ? (
        <p className="text-xs text-white/50">Nadie con vitamina todavía: se empieza desde la ficha del jugador, pestaña Área de mejora.</p>
      ) : (
        <ul className="divide-y divide-white/10">
          {vistas.map((f) => (
            <li key={f.nombre}>
              <button type="button" onClick={() => onAbrir(f.jugador)} className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 text-left sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto_auto]">
                <span className="truncate text-sm font-semibold text-white">{f.apodo || f.nombre}</span>
                {f.activa ? (
                  <>
                    <span className="order-3 col-span-2 truncate text-xs text-white/65 sm:order-none sm:col-span-1">
                      {f.m?.nombre ?? f.activa.metrica} · {f.activa.dosis}′ {viaDe(f.activa.dia)}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-white/70">{f.activa.dia}</span>
                    <span className="order-4 col-span-2 sm:order-none sm:col-span-1">
                      {cargando ? (
                        <span className="text-[11px] text-white/40">…</span>
                      ) : f.va?.toca ? (
                        <Pastilla color={ESTADO.medio}>Decidir · {f.va.tras} partidos</Pastilla>
                      ) : f.va ? (
                        <Pastilla color={COLOR_TENDENCIA[f.va.tendencia]}>
                          {TEXTO_TENDENCIA[f.va.tendencia]} · {Math.min(f.va.tras, PARTIDOS_VITAMINA)}/{PARTIDOS_VITAMINA}
                        </Pastilla>
                      ) : (
                        <Pastilla color={ESTADO.neutro}>Sin Opta</Pastilla>
                      )}
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-white/40 sm:col-span-3">Sin vitamina</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Bloque>
  );
}
