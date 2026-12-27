"use client";

/**
 * «PROYECCIÓN DE LA JORNADA» (12/11/2026).
 *
 * Un panel para el balón parado (/scout-rival-abp, pestaña propia) y otro para
 * el juego (/match-preparation, debajo del contexto del partido). Lee
 * `/api/proyeccion` (sólo lectura) y enseña: cifras con su intervalo frente a
 * la media del grupo, el porqué, los puntos fuertes y débiles cruzados, dónde
 * hay más ventaja con su consigna y, plegado, cómo se cuenta. Si el partido ya
 * se jugó y Opta lo tiene, lo proyectado al lado de lo real.
 *
 * Lo que no tiene dato no sale (informes sin huecos). El fetch va dentro del
 * efecto con su bandera, como `useRemoteDoc` (regla de pureza de React 19).
 */

import { useEffect, useState, type ReactNode } from "react";
import { CornerDownRight, Crosshair, Lightbulb, ShieldAlert, Sparkles, Swords, TrendingUp } from "lucide-react";

import { diaLargoDelCalendario, horaDelCalendarioLocal } from "@/lib/castilla/calendario";
import {
  COMO_SE_CUENTA_ABP,
  MIN_CORNERS_LADO,
  NOMBRE_ZONA_CORNER,
  dentroDelRango,
  type EntregaCorner,
  type EntregaLado,
  type ProyeccionAbp,
} from "@/lib/proyeccion/abp";
import { coma, pct, rango, type Proyeccion } from "@/lib/proyeccion/base";
import { COMO_SE_CUENTA_JUEGO, type ProyeccionJuego } from "@/lib/proyeccion/juego";
import type { PartidoObjetivo } from "@/lib/proyeccion/montaje";
import { FasesEnfrentadas, FasesSinDatos } from "@/components/proyeccion/FasesEnfrentadas";
import { fuerteYFlojoDelRival } from "@/components/rivals/VistazoRival";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { BarraBanda, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { useOptaLigero } from "@/hooks/useOptaLigero";

type Respuesta = {
  success: boolean;
  partido?: PartidoObjetivo;
  abp?: ProyeccionAbp | null;
  juego?: ProyeccionJuego | null;
};

type Props = {
  tipo: "abp" | "juego";
  /**
   * Lo que el Plan ya enseña arriba, en «Cómo le ganamos» (27/12/2026, fútbol):
   * `salida` quita la fase «Su salida ante nuestra presión» y `presion` la cifra
   * del PPDA de «Tipo de partido», que repetían palabra por palabra sus tarjetas.
   */
  yaEnElPlan?: { salida?: boolean; presion?: boolean };
  /** El rival que se mira en la pantalla (el nombre de la hoja o de BeSoccer). */
  equipo?: string | null;
  /**
   * La jornada del partido que se mira (21/11/2026): el Plan de partido manda
   * la del plan elegido. Con sólo el rival, el servidor buscaba «el próximo
   * contra él» y, con la J13 ya jugada, enseñaba la J23 (la vuelta).
   */
  jornada?: number | null;
};

export function PanelProyeccion({ tipo, equipo, jornada = null, yaEnElPlan }: Props) {
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [cargando, setCargando] = useState(true);
  /* Ver el último partido jugado: lo proyectado frente a lo real (para calibrar). No guarda nada. */
  const [anterior, setAnterior] = useState(false);
  /* Lo fuerte, lo flojo y la presión del rival con la cuenta de Plantillas rivales (sólo el panel del juego). */
  const perfiles = useRivalPerfiles(tipo === "juego" ? (equipo ?? "") : "");
  /* La cifra que manda en presión, la misma de Plantillas y del Scout colectivo (lib/rivals/cifra-principal.ts, 16/11/2026). */
  const { tablas } = useOptaLigero();

  useEffect(() => {
    let vivo = true;
    const q = new URLSearchParams({ que: tipo });
    if (anterior) q.set("anterior", "1");
    else {
      if (equipo) q.set("rival", equipo);
      if (jornada) q.set("jornada", String(jornada));
    }
    fetch(`/api/proyeccion?${q.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Respuesta | null) => {
        if (!vivo) return;
        setDatos(j?.success ? j : null);
        setCargando(false);
      })
      .catch(() => {
        if (!vivo) return;
        setDatos(null);
        setCargando(false);
      });
    return () => {
      vivo = false;
    };
  }, [tipo, equipo, jornada, anterior]);

  const cambia = () => {
    setCargando(true);
    setAnterior((x) => !x);
  };

  if (cargando)
    return (
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-7">
        <p className="animate-pulse text-sm text-white/50">Preparando la proyección de la jornada…</p>
      </section>
    );

  const p = datos?.partido;
  const boton = (
    <button
      type="button"
      onClick={cambia}
      className="shrink-0 rounded-lg border border-white/15 px-2.5 py-1 text-[12px] text-white/70 hover:bg-white/[0.06]"
    >
      {anterior ? "Volver a la próxima jornada" : "Ver el último partido: proyectado y real"}
    </button>
  );
  if (p && tipo === "abp" && datos?.abp) return <PanelAbp partido={p} d={datos.abp} accion={boton} />;
  if (p && tipo === "juego" && datos?.juego) return (
      <PanelJuego
        partido={p}
        d={datos.juego}
        accion={boton}
        yaEnElPlan={anterior ? undefined : yaEnElPlan}
        rival={perfiles && equipo ? { ...fuerteYFlojoDelRival(equipo, perfiles.aspectos ?? [], perfiles.equipos ?? 0, tablas), partidos: perfiles.partidos ?? 0 } : null}
      />
    );
  /* Sin datos del último partido, que se pueda volver; sin datos de la próxima, el panel no sale. */
  if (anterior) return <div className="flex justify-end">{boton}</div>;
  return tipo === "juego" ? <FasesSinDatos /> : null;
}

/* ------------------------------------------------------------------ */
/*  PIEZAS COMUNES                                                     */
/* ------------------------------------------------------------------ */

function Cabecera({ partido, titulo, hasta, accion }: { partido: PartidoObjetivo; titulo: string; hasta: string; accion?: ReactNode }) {
  const hora = horaDelCalendarioLocal(partido.cuando);
  const dia = diaLargoDelCalendario(partido.cuando);
  const lado = partido.lado === "casa" ? "en casa" : "fuera";
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C8A96B]">
          Proyección de la jornada · J{partido.jornada}
        </p>
        <h2 className="mt-1 text-lg font-bold md:text-xl">
          {titulo} · {partido.rival} ({lado})
        </h2>
        <p className="mt-0.5 text-xs text-white/55">
          {dia ? `${dia.charAt(0).toUpperCase()}${dia.slice(1)}` : ""}
          {hora ? ` · ${hora}` : ""}
          {hasta ? ` · datos de Opta hasta el ${hasta.slice(8, 10)}/${hasta.slice(5, 7)}` : ""}
          {partido.jugado
            ? ` · jugado${partido.golesFavor != null && partido.golesContra != null ? ` (${partido.golesFavor}-${partido.golesContra})` : ""}: proyectado con lo de antes y, debajo, lo real`
            : ""}
        </p>
      </div>
      {accion}
    </div>
  );
}

/* 17/12/2026 (estilo visual común): «tendencia», pastilla gris del kit. */
function Tendencia() {
  return (
    <span className="ml-1 inline-flex align-middle">
      <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>
    </span>
  );
}

/* 17/12/2026 (estilo visual común): el rótulo en versalitas mono y, si lo hay, el ⓘ con lo que explica. */
function Bloque({ titulo, icono, children, id, info }: { titulo: string; icono: ReactNode; children: ReactNode; id?: string; info?: ReactNode }) {
  return (
    <div id={id} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-2 flex items-center gap-1.5">
        {icono}
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">{titulo}</p>
        {info && <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>{info}</InfoTip>}
      </div>
      {children}
    </div>
  );
}

function PorQue({ frases }: { frases: string[] }) {
  if (!frases.length) return null;
  return (
    <Bloque titulo="Por qué" icono={<Lightbulb size={13} className="text-[#C8A96B]" />}>
      <ul className="space-y-1.5 text-sm leading-snug text-white/80">
        {frases.map((f) => (
          <li key={f} className="flex gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#C8A96B]" />
            <span className="min-w-0">{f}</span>
          </li>
        ))}
      </ul>
    </Bloque>
  );
}

function ComoSeCuenta({ lineas }: { lineas: string[] }) {
  return (
    <details className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-sm text-white/70">
      <summary className="cursor-pointer select-none text-[11px] font-semibold uppercase tracking-wider text-white/60">Cómo se cuenta</summary>
      <ul className="mt-2 space-y-1.5 leading-snug">
        {lineas.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </details>
  );
}

function Punto({ titulo, frase, tendencia, tono }: { titulo: string; frase?: string | null; tendencia?: boolean; tono: "oro" | "rojo" | "verde" }) {
  if (!frase) return null;
  /* 17/12/2026 (estilo visual común): el color en el punto, el texto en tinta (se lee en modo día). */
  const color = tono === "oro" ? ORO_CP : tono === "rojo" ? ESTADO.mal : ESTADO.bien;
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">
        <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        {titulo}
      </p>
      <p className="mt-1 text-sm leading-snug text-white/80">
        {frase}
        {tendencia && <Tendencia />}
      </p>
    </div>
  );
}

/*
| 17/12/2026 (2.ª vuelta del estilo común, los tres jueces): «Correr al robo:
| concede 1,2 contraataques por partido (media de los 20 equipos del grupo en
| Wyscout: 0,9)» era una frase de dos líneas con la media incrustada. Si la
| consigna trae su cifra y su media, se parte: la orden de titular, la cifra en
| mono y una barra frente a la media del grupo (la raya); la frase entera, al ⓘ.
*/
function partesDeConsigna(c: string) {
  const m = /^([^:]{3,60}):\s*(.*?)\s*\(([^()]*?):\s*(\d+(?:,\d+)?)\)\.?\s*(.*)$/.exec(c);
  if (!m) return null;
  const cifra = /\d+(?:,\d+)?/.exec(m[2])?.[0];
  if (!cifra) return null;
  const num = (t: string) => Number(t.replace(",", "."));
  const media = num(m[4]);
  return { orden: m[1], que: m[2], cifra, media: m[4], pct: media > 0 ? (num(cifra) / media) * 100 : null, resto: m[5] };
}

function Consignas({ titulo, icono, items, tono }: { titulo: string; icono: ReactNode; items: { clave: string; frase: string; consigna: string; tendencia?: boolean; base?: string }[]; tono?: "ventaja" | "riesgo" }) {
  if (!items.length) return null;
  return (
    <Bloque titulo={titulo} icono={icono}>
      <ol className="space-y-3">
        {items.map((v, i) => {
          const p = tono ? partesDeConsigna(v.consigna) : null;
          return (
          <li key={v.clave} className="text-[15px] leading-snug">
            {/* 17/12/2026 (estilo visual común, jueces): la orden de una línea a la vista; el dato, qué entrenamos y la base, al ⓘ. */}
            <p className="font-semibold text-white/90">
              <span className="font-mono tabular-nums text-white/55">{i + 1}.</span> {p ? p.orden : v.consigna}
              {v.tendencia && <Tendencia />}
              <span className="ml-1 inline-flex align-middle">
                <InfoTip etiqueta={`De dónde sale: ${p ? p.orden : v.consigna}`}>
                  {p && <span className="block">{v.consigna}</span>}
                  <span className={p ? "mt-1 block" : "block"}>{v.frase}</span>
                  {/* La base de cada línea (05/12/2026, jueces de análisis): fuente y partidos de cada lado. */}
                  {v.base && <span className="mt-1 block">{v.base}</span>}
                </InfoTip>
              </span>
            </p>
            {p && (
              <div className="mt-1 min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-white/65">
                  <span className="font-mono text-xl font-bold leading-none tabular-nums text-white">{p.cifra}</span>
                  <span className="min-w-0">{p.que.replace(p.cifra, "").replace(/\s+/g, " ").trim()}</span>
                  <span className="font-mono tabular-nums text-white/55">· media {p.media}</span>
                </p>
                <div className="mt-1 max-w-sm">
                  <BarraBanda pct={p.pct} color={tono === "riesgo" ? ESTADO.mal : ESTADO.bien} titulo={`${p.cifra} frente a la media del grupo, ${p.media} (la raya)`} />
                </div>
                {p.resto && <p className="mt-1 text-[13px] font-normal text-white/75">{p.resto}</p>}
              </div>
            )}
          </li>
          );
        })}
      </ol>
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  BALÓN PARADO                                                       */
/* ------------------------------------------------------------------ */

function Celda({ p, real, tendencia, dec = 1 }: { p: Proyeccion; real?: number | null; tendencia?: boolean; dec?: number }) {
  const acierto = real != null ? dentroDelRango(p, real) : null;
  return (
    <td className="px-2 py-2 text-right align-top">
      <span className="font-semibold tabular-nums text-white">{coma(p.valor, dec)}</span>
      <span className="ml-1 text-[11px] tabular-nums text-white/45">({rango(p)})</span>
      {tendencia && <Tendencia />}
      {real != null && (
        <span className={`block text-[11px] tabular-nums ${acierto ? "text-emerald-300" : "text-amber-300"}`}>real {coma(real, 0)}</span>
      )}
    </td>
  );
}

export function PanelAbp({ partido, d, accion }: { partido: PartidoObjetivo; d: ProyeccionAbp; accion?: ReactNode }) {
  const hayReal = d.lineas.some((l) => l.real && l.real.favor != null);
  const ventajas = d.ventajas.slice(0, 2).map((v) => ({ clave: v.tipo, frase: v.frase, consigna: v.consigna, tendencia: v.tendencia }));
  /* Si su córner repite una zona (Cómo saca el córner), el córner en contra entra siempre en los riesgos. */
  const enRiesgo = d.riesgos.slice(0, 2);
  const cornerC = d.entregaCorner?.mayor ? d.riesgos.find((v) => v.tipo === "corner") : undefined;
  if (cornerC && !enRiesgo.includes(cornerC)) enRiesgo.push(cornerC);
  const riesgos = enRiesgo.map((v) => ({ clave: v.tipo, frase: v.frase, consigna: v.consigna, tendencia: v.tendencia }));
  return (
    <section className="space-y-4 rounded-3xl border border-[#C8A96B]/20 bg-white/[0.03] p-5 md:p-7">
      <Cabecera partido={partido} titulo="Balón parado" hasta={d.hasta} accion={accion} />

      {d.tipoPartido && (
        <p className="flex items-start gap-2 rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 px-3 py-2 text-sm text-white/85">
          <Swords size={15} className="mt-0.5 shrink-0 text-[#C8A96B]" />
          <span className="min-w-0">
            {d.tipoPartido}
            {d.posesion ? ` (${pct(d.posesion.valor)} de posesión esperada para nosotros).` : "."}
          </span>
        </p>
      )}

      <div className="-mx-1 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-white/50">
              <th className="px-2 py-2 text-left font-semibold">Acción</th>
              <th className="px-2 py-2 text-right font-semibold">A favor</th>
              <th className="px-2 py-2 text-right font-semibold">En contra</th>
              <th className="px-2 py-2 text-right font-semibold">Media del grupo</th>
            </tr>
          </thead>
          <tbody>
            {d.lineas.map((l) => (
              <tr key={l.tipo} className="border-b border-white/5">
                <td className="px-2 py-2 align-top text-white/85">{l.nombre}</td>
                <Celda p={l.favor.acciones} real={l.real?.favor} tendencia={l.favor.tendencia} />
                <Celda p={l.contra.acciones} real={l.real?.contra} tendencia={l.contra.tendencia} />
                <td className="px-2 py-2 text-right align-top tabular-nums text-white/60">{coma(l.liga)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-white/80">
              <td className="px-2 pt-3 text-[11px] uppercase tracking-wider text-white/50">xG de balón parado</td>
              <td className="px-2 pt-3 text-right tabular-nums">
                {coma(d.total.xGFavor, 2)}
                {hayReal && <span className="block text-[11px] text-white/50">real {coma(d.lineas.reduce((s, l) => s + (l.real?.xGFavor ?? 0), 0), 2)}</span>}
              </td>
              <td className="px-2 pt-3 text-right tabular-nums">
                {coma(d.total.xGContra, 2)}
                {hayReal && <span className="block text-[11px] text-white/50">real {coma(d.lineas.reduce((s, l) => s + (l.real?.xGContra ?? 0), 0), 2)}</span>}
              </td>
              <td className="px-2 pt-3 text-right tabular-nums text-white/60">{coma(d.lineas.reduce((s, l) => s + l.ligaXG, 0), 2)}</td>
            </tr>
            <tr className="text-white/80">
              <td className="px-2 pt-1 text-[11px] uppercase tracking-wider text-white/50">Gol a balón parado (al menos uno)</td>
              <td className="px-2 pt-1 text-right tabular-nums">{pct(d.total.golFavor)}</td>
              <td className="px-2 pt-1 text-right tabular-nums">{pct(d.total.golContra)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-[11px] text-white/45">
        Entre paréntesis, el intervalo del 80 %. Remates esperados de balón parado:{" "}
        {coma(d.lineas.reduce((s, l) => s + l.favor.conversion.remates, 0))} a favor y {coma(d.lineas.reduce((s, l) => s + l.contra.conversion.remates, 0))} en contra.
      </p>

      <PorQue frases={d.porque} />

      <div className="grid gap-3 md:grid-cols-3">
        <Punto titulo="Su punto fuerte" frase={d.suFuerte?.frase} tendencia={d.suFuerte?.tendencia} tono="rojo" />
        <Punto titulo="Su punto débil" frase={d.suDebil?.frase} tendencia={d.suDebil?.tendencia} tono="verde" />
        <Punto titulo="El nuestro" frase={d.nuestroFuerte?.frase} tendencia={d.nuestroFuerte?.tendencia} tono="oro" />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Consignas titulo="Dónde más ventaja" icono={<Sparkles size={13} className="text-emerald-300" />} items={ventajas} />
        <Consignas titulo="Dónde más riesgo" icono={<ShieldAlert size={13} className="text-rose-300" />} items={riesgos} />
      </div>

      {d.entregaCorner && <ComoSacaElCorner e={d.entregaCorner} rival={partido.rival} />}

      {(d.amenaza || d.nuestroRematador) && (
        <div className="grid gap-3 md:grid-cols-2">
          {d.amenaza && (
            <Punto
              titulo="Su rematador a balón parado"
              frase={`${d.amenaza.tirador}: ${d.amenaza.remates} remates${d.amenaza.cabeza ? ` (${d.amenaza.cabeza} de cabeza)` : ""}, ${coma(d.amenaza.xG, 2)} xG${d.amenaza.goles ? ` y ${d.amenaza.goles} ${d.amenaza.goles === 1 ? "gol" : "goles"}` : ""}.`}
              tono="rojo"
            />
          )}
          {d.nuestroRematador && (
            <Punto
              titulo="Nuestro rematador a balón parado"
              frase={`${d.nuestroRematador.tirador}: ${d.nuestroRematador.remates} remates${d.nuestroRematador.cabeza ? ` (${d.nuestroRematador.cabeza} de cabeza)` : ""}, ${coma(d.nuestroRematador.xG, 2)} xG${d.nuestroRematador.goles ? ` y ${d.nuestroRematador.goles} ${d.nuestroRematador.goles === 1 ? "gol" : "goles"}` : ""}.`}
              tono="oro"
            />
          )}
        </div>
      )}

      <ComoSeCuenta lineas={COMO_SE_CUENTA_ABP} />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  CÓMO SACA EL CÓRNER (15/11/2026)                                   */
/* ------------------------------------------------------------------ */

/** Puntos de diferencia con signo: «+14», «−9». */
const puntos = (dif: number) => {
  const v = Math.round(dif * 100);
  return v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0";
};

/*
| CADA CÓRNER, DEL BANDERÍN A DONDE CAE (16/11/2026, como el original de X
| «¿Cómo saca cada equipo sus córners?»): el área atacando hacia arriba, una
| línea por córner desde su banderín hasta donde cae el balón y un punto al
| final: oro si el siguiente toque es un remate, verde si llega a un compañero,
| rojo si no llega; el gol, con bola blanca. Antes sólo había barras por zona.
*/
const CORNER_REMATE = "#C8A96B";
const CORNER_LLEGA = "#22B573";
const CORNER_NO = "#E5534B";

function MapaCaidas({ l }: { l: EntregaLado }) {
  /* Una proyección guardada antes del 16/11/2026 no trae las caídas. */
  if (!l.caidas?.length) return null;
  /* Coordenadas de Opta (x hacia su portería, y = 0 su banda derecha) a metros, atacando hacia arriba. */
  const X = (y: number) => ((100 - y) / 100) * 68;
  const Y = (x: number) => ((100 - x) / 100) * 105;
  const alto = 30;
  const linea = { stroke: "rgb(var(--rmcf-ink-rgb) / 0.4)", fill: "none", strokeWidth: 0.35 } as const;
  const remates = l.caidas.filter((c) => c.remate).length;
  const llegan = l.caidas.filter((c) => c.llega).length;
  const goles = l.caidas.filter((c) => c.gol).length;
  return (
    <figure className="m-0 mt-2">
      <svg viewBox={`-1 -2 70 ${alto + 3}`} className="block w-full rounded-lg" style={{ background: "rgb(var(--rmcf-ink-rgb) / 0.04)" }} role="img" aria-label={`${l.n} córners desde su ${l.lado}: ${llegan} llegan a un compañero, ${remates} acaban en remate directo${goles ? `, ${goles} con gol` : ""}`}>
        {/* Área grande, área chica, portería y semicírculo. */}
        <rect x={0} y={0} width={68} height={alto} style={linea} />
        <rect x={13.84} y={0} width={40.32} height={16.5} style={linea} />
        <rect x={24.84} y={0} width={18.32} height={5.5} style={linea} />
        <rect x={30.34} y={-1.6} width={7.32} height={1.6} style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.35)" }} />
        <path d="M26.69,16.5 A9.15,9.15 0 0 0 41.31,16.5" style={linea} />
        {[...l.caidas.filter((c) => !c.remate), ...l.caidas.filter((c) => c.remate)].map((c, i) => {
          const color = c.remate ? CORNER_REMATE : c.llega ? CORNER_LLEGA : CORNER_NO;
          const fx = X(c.finY);
          const fy = Math.min(alto - 0.6, Y(c.finX));
          return (
            <g key={i}>
              <line
                x1={X(c.y)}
                y1={Y(c.x)}
                x2={fx}
                y2={fy}
                pathLength={1}
                className="idea-trazo"
                style={{ stroke: color, strokeWidth: c.remate ? 0.45 : 0.25, opacity: c.remate ? 0.9 : 0.4, strokeLinecap: "round", animationDelay: `${Math.min(i, 40) * 20}ms` }}
              />
              <circle className="idea-aparece" cx={fx} cy={fy} r={c.remate ? 0.9 : 0.7} style={{ fill: color, animationDelay: `${300 + Math.min(i, 40) * 20}ms` }} />
              {c.gol && <circle cx={fx} cy={fy} r={1.3} style={{ fill: "#FFFFFF", stroke: "#111111", strokeWidth: 0.45 }} />}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-white/60">
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ background: CORNER_REMATE }} />
          Remate directo {pct(remates / l.n)}
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ background: CORNER_LLEGA }} />
          Llega a un compañero {pct(llegan / l.n)}
        </span>
        <span className="inline-flex items-center gap-1">
          <i className="inline-block h-2 w-2 rounded-full" style={{ background: CORNER_NO }} />
          No llega
        </span>
        {goles > 0 && (
          <span className="inline-flex items-center gap-1">
            <i className="inline-block h-2 w-2 rounded-full bg-white" style={{ boxShadow: "0 0 0 1px #111" }} />
            Gol ({goles})
          </span>
        )}
      </figcaption>
    </figure>
  );
}

function LadoEntrega({ l, rival }: { l: EntregaLado; rival: string }) {
  const corto = l.n < MIN_CORNERS_LADO;
  return (
    <div className="portada-celda min-w-0 p-3">
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="fuente-club text-[20px] font-bold uppercase leading-none text-white">Desde su {l.lado}</span>
        <span className="text-[12px] text-white/50">
          {l.n} {l.n === 1 ? "córner" : "córners"}
        </span>
        {corto && <Tendencia />}
      </p>
      <MapaCaidas l={l} />
      <ul className="mt-2 space-y-2">
        {l.zonas.map((z) => {
          const tono = !z.destaca ? "text-white/45" : z.dif > 0 ? "text-rose-300" : "text-sky-300";
          return (
            <li
              key={z.zona}
              className={`rounded-lg px-2 py-1.5 ${z.destaca ? "border border-[#C8A96B]/40 bg-[#C8A96B]/10" : "border border-transparent"}`}
              title={`${rival}: ${pct(z.cuota)} desde la ${l.lado}; el resto del grupo, ${pct(z.cuotaGrupo)} (${l.nGrupo} córners)`}
            >
              <div className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="min-w-0 truncate text-white/80">{NOMBRE_ZONA_CORNER[z.zona]}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-white">{pct(z.cuota)}</span>
                  <span className="ml-1 text-white/45">grupo {pct(z.cuotaGrupo)}</span>
                  <span className={`ml-1.5 font-semibold ${tono}`}>{puntos(z.dif)}</span>
                </span>
              </div>
              {/* La barra es su parte; la raya, la del grupo. */}
              <div className="relative mt-1 h-1.5 rounded-full bg-white/10">
                <div className="absolute inset-y-0 left-0 rounded-full bg-[#C8A96B]" style={{ width: `${Math.min(100, z.cuota * 100)}%` }} />
                <div className="absolute -top-0.5 h-2.5 w-0.5 rounded bg-current text-white/70" style={{ left: `calc(${Math.min(100, z.cuotaGrupo * 100)}% - 1px)` }} />
              </div>
              {z.n > 0 && (
                <p className="mt-0.5 text-[11px] tabular-nums text-white/50">
                  {z.n} {z.n === 1 ? "córner" : "córners"} · {z.conRemate} con remate · {z.remates} {z.remates === 1 ? "remate" : "remates"} en la acción · {coma(z.xG, 2)} xG
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ComoSacaElCorner({ e, rival }: { e: EntregaCorner; rival: string }) {
  const m = e.mayor;
  return (
    <Bloque id="x-idea-2121648614506422379-1" titulo="Cómo saca el córner" icono={<CornerDownRight size={13} className="text-[#C8A96B]" />}>
      <p className="mb-3 text-[12px] leading-snug text-white/60">
        {e.n} córners del {rival} en {e.partidos} {e.partidos === 1 ? "partido" : "partidos"}, por dónde caen (destino del pase de Opta) y frente al resto del grupo desde el mismo lado.
        Resaltado, lo que se separa 10 puntos o más{m ? "" : "; esta temporada no se separa en ninguna zona"}.
      </p>
      {m && (
        <div className="mb-3 rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 px-3 py-2">
          <p className="fuente-club text-[22px] font-bold uppercase leading-[1.1] text-white sm:text-[26px]">
            {NOMBRE_ZONA_CORNER[m.zona.zona]} desde su {m.lado}: {pct(m.zona.cuota)}
          </p>
          <p className="text-sm text-white/80">
            Lo que más repite, frente a {pct(m.zona.cuotaGrupo)} del grupo ({puntos(m.zona.dif)}). Va a «Dónde más riesgo».
          </p>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {e.lados.filter((l) => l.n > 0).map((l) => (
          <LadoEntrega key={l.lado} l={l} rival={rival} />
        ))}
      </div>
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  JUEGO                                                              */
/* ------------------------------------------------------------------ */

/** «Córners rematados 44,6 %» dicho en claro: qué es y por qué es malo para ellos (16/11/2026, ronda 17). */
export function enClaro(dato: string): string {
  const m = dato.match(/c[óo]rners rematados ([\d,]+ ?%)/i);
  return m ? `${dato}: de los córners que le sacan, el ${m[1].replace(/ ?%$/, " %")} acaba en remate del rival` : dato;
}

export function PanelJuego({
  partido,
  d,
  accion,
  rival,
  yaEnElPlan,
}: {
  partido: PartidoObjetivo;
  d: ProyeccionJuego;
  accion?: ReactNode;
  yaEnElPlan?: { salida?: boolean; presion?: boolean };
  /** Lo más fuerte y lo más flojo del rival y su presión, de la misma cuenta que Plantillas rivales (Wyscout). */
  rival?: { fuerte: string; flojo: string; ppda: { valor: string; puesto: number; de: number; proveedor?: string; partidos?: number | null } | null; partidos: number } | null;
}) {
  const f = (cuota: boolean | undefined, dec: number, v: number | null | undefined) => (cuota ? pct(v ?? null) : coma(v ?? null, dec));
  const baseDe = (clave: string) => {
    const fuente = d.lineas.find((l) => l.metrica.clave === clave)?.metrica.fuente;
    /* Los partidos son los de Opta: con una cifra de Wyscout sólo se dice la fuente. */
    if (fuente === "Wyscout") return "Base: Wyscout, temporada.";
    return d.partidos.nos > 0 && d.partidos.riv > 0
      ? `Base: ${fuente ? `${fuente}, ` : ""}${d.partidos.nos} partidos nuestros y ${d.partidos.riv} del ${partido.rival} en la temporada.`
      : undefined;
  };
  const fasesVisibles = d.fases.filter((x) => x.consigna && !(yaEnElPlan?.salida && x.titulo === "Su salida ante nuestra presión"));
  const ventajas = d.ventajas.slice(0, 2).map((v) => ({ clave: v.clave, frase: `${v.frase} ${v.entrena}`, consigna: v.consigna, base: baseDe(v.clave) }));
  const riesgos = d.riesgos.slice(0, 2).map((v) => ({ clave: v.clave, frase: `${v.frase} ${v.entrena}`, consigna: v.consigna, base: baseDe(v.clave) }));
  return (
    <section className="space-y-4 rounded-3xl border border-[#C8A96B]/20 bg-white/[0.03] p-5 md:p-7">
      <Cabecera partido={partido} titulo="Juego" hasta={d.hasta} accion={accion} />

      {/* «Por qué», en tabla y la primera (16/11/2026; 17/11/2026, ronda 19: antes del texto de «Tipo de partido»): nosotros, el rival y la media, con el sentido. xG = goles esperados. */}
      {d.porqueTabla.length > 0 && (
        <Bloque
          titulo="Por qué"
          icono={<Lightbulb size={13} className="text-[#C8A96B]" />}
          info={
            <>
              <span className="block">
                Barra oro: nosotros; punto blanco: {partido.rival}; raya: la media; ◆: lo esperado en este partido. Por partido en la temporada (Opta, {d.partidos.nos} partidos nuestros y {d.partidos.riv} del {partido.rival}){d.presion ? `; la media es la de los ${d.presion.de} equipos del grupo` : ""}. xG = goles esperados.
              </span>
              {/* La lectura (17/11/2026, ronda 19, jueces de análisis y marketing): eran seis párrafos antes de la tabla. */}
              {[...d.porque, ...d.tipoPartido.slice(3)].map((t) => (
                <span key={t} className="mt-1 block">{t}</span>
              ))}
              {d.comoSeCalcula && <span className="mt-1 block">{d.comoSeCalcula}</span>}
            </>
          }
        >
          {/*
            17/12/2026 (estilo visual común, los tres jueces): la tabla de 5 × 5 y
            las fichas del móvil pasan a una barra por cifra con nosotros (oro), el
            rival (blanco), la media (raya) y lo esperado (rombo); las mismas
            cifras debajo en mono. La nota, el porqué y el cálculo, al ⓘ.
          */}
          <ul className="space-y-3">
            {d.porqueTabla.map((r) => {
              const n = (t: string) => {
                const v = parseFloat(t.replace(/[−–]/g, "-").replace(/[^\d,.-]/g, "").replace(",", "."));
                return Number.isFinite(v) ? v : null;
              };
              const vs = [n(r.nosotros), n(r.rival), n(r.media), n(r.esperado)];
              const tope = Math.max(...vs.map((v) => Math.abs(v ?? 0)), 0.0001) * 1.1;
              const x = (v: number | null) => (v == null ? null : `${Math.max(0, Math.min(100, (v / tope) * 100))}%`);
              const [xNos, xRiv, xMed, xEsp] = vs.map(x);
              return (
                <li key={r.cifra} className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] sm:items-center">
                  <p className="min-w-0 text-[13px] font-semibold text-white/90">
                    {r.cifra} <span className="font-normal text-white/55">· {r.sentido}</span>
                  </p>
                  <div className="min-w-0">
                    <div className="relative h-3 rounded-full bg-white/[0.06]" role="img" aria-label={`${r.cifra}: nosotros ${r.nosotros}, ${partido.rival} ${r.rival}, media ${r.media}, esperado ${r.esperado}`}>
                      {xNos && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: xNos, background: `${ORO_CP}99` }} />}
                      {xMed && <span className="absolute -inset-y-1 w-px" style={{ left: xMed, background: tinta(0.6) }} />}
                      {xRiv && <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/30 bg-white" style={{ left: xRiv }} />}
                      {xEsp && <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-black/40" style={{ left: xEsp, background: ORO_CP }} />}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-white/60">
                      nosotros {r.nosotros} · {partido.rival} {r.rival} <span className="font-sans">({r.rivalEs})</span> · media {r.media}
                    </p>
                  </div>
                  <p className="font-mono text-sm tabular-nums text-white sm:text-right">
                    ◆ <b>{r.esperado}</b> <span className="font-sans text-[11px] text-white/55">{r.consecuencia}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        </Bloque>
      )}

      {/* Nuestra fase contra la suya (24/12/2026, idea de X): ataque contra defensa, y al revés. */}
      <FasesEnfrentadas d={d.enfrentadas} rival={partido.rival} />

      {d.tipoPartido.length > 0 && (
        <Bloque titulo="Tipo de partido" icono={<Swords size={13} className="text-[#C8A96B]" />}>
          {/*
            LA PRESIÓN, UNA SOLA HISTORIA (16/11/2026, jueces): arriba su presión de
            la temporada con la cifra y el puesto de Plantillas rivales; debajo lo
            esperado contra nosotros, que es otra cifra (Opta) y se dice por qué.
          */}
          {/*
            16/11/2026 (3.ª vuelta, jueces): la cifra principal es la de Opta de la
            temporada (lib/proyeccion/presion.ts), la de Plantillas rivales y el
            Scout colectivo; la de Wyscout, sólo como 2.ª lectura.
          */}
          {/* 17/12/2026 (estilo visual común, fútbol): la cifra de la presión en grande; qué es el PPDA y la 2.ª lectura de Wyscout, al ⓘ. */}
          {d.presion && !yaEnElPlan?.presion && (
            <div className="mb-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/55">PPDA</span>
              <span className="font-mono text-3xl font-bold leading-none tabular-nums text-white">{coma(d.presion.valor)}</span>
              <span className="text-sm font-semibold text-white/85">
                <span className="font-mono tabular-nums">{d.presion.puesto}.º</span> de {d.presion.de} que más aprieta
              </span>
              <InfoTip etiqueta="Qué es el PPDA">
                PPDA: pases que nos deja dar antes de presionar; menos es más presión. {d.presion.proveedor}, temporada.
                {/* La de Wyscout sólo si da otro puesto, y con el motivo (16/11/2026, ronda 17). */}
                {rival?.ppda && rival.ppda.puesto !== d.presion.puesto ? ` Wyscout lo pone ${rival.ppda.puesto}.º: cuenta distinto las acciones defensivas.` : ""}
              </InfoTip>
              {d.presion.puesto <= Math.floor(d.presion.de * 0.3) && <span className="basis-full text-sm text-white/80">Salir con superioridad atrás y tercer hombre; no regalar el pase al pivote de espaldas.</span>}
            </div>
          )}
          {/*
          | 17/12/2026 (2.ª vuelta, los tres jueces): con la cifra del PPDA arriba,
          | las tres frases del partido y «Contraste con los datos» van al ⓘ; sin
          | ella, la primera frase hace de titular.
          */}
          <p className="flex flex-wrap items-center gap-1 text-sm leading-snug text-white/85">
            {(!d.presion || yaEnElPlan?.presion) && <span className="min-w-0">{d.tipoPartido[0]}</span>}
            <span className={d.presion && !yaEnElPlan?.presion ? "text-[12px] text-white/55" : "sr-only"}>El partido que se espera</span>
            <InfoTip etiqueta="El partido que se espera">
              {d.tipoPartido.slice(0, 3).map((t, i) => (
                <span key={t} className={i ? "mt-1 block" : "block"}>
                  {t}
                </span>
              ))}
              {d.contraste && (
                <span className="mt-1 block">
                  <b>Contraste con los datos:</b> {d.contraste}
                </span>
              )}
            </InfoTip>
          </p>
        </Bloque>
      )}

      <details className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
        <summary className="cursor-pointer select-none text-[12px] font-semibold text-white/75">
          Ver las {d.lineas.length} cifras del partido
          <span className="ml-1 font-normal text-white/50">· nosotros, {partido.rival} y la media del grupo</span>
        </summary>
        <div className="-mx-1 mt-2 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-white/50">
                <th className="px-2 py-2 text-left font-semibold">Cifra</th>
                <th className="px-2 py-2 text-right font-semibold">Nosotros</th>
                <th className="px-2 py-2 text-right font-semibold">{partido.rival}</th>
                <th className="px-2 py-2 text-right font-semibold">Media del grupo</th>
              </tr>
            </thead>
            <tbody>
              {d.lineas.map((l) => {
                const m = l.metrica;
                const celda = (p: Proyeccion, real: number | null | undefined) => {
                  const dentro = real != null ? real >= p.bajo && real <= p.alto : null;
                  return (
                    <td className="px-2 py-2 text-right align-top">
                      <span className="font-semibold tabular-nums text-white">{f(m.cuota, m.dec, p.valor)}</span>
                      <span className="ml-1 text-[11px] tabular-nums text-white/45">
                        ({f(m.cuota, m.dec, p.bajo)}-{f(m.cuota, m.dec, p.alto)})
                      </span>
                      {real != null && (
                        <span className={`block text-[11px] tabular-nums ${dentro ? "text-emerald-300" : "text-amber-300"}`}>real {f(m.cuota, m.dec, real)}</span>
                      )}
                    </td>
                  );
                };
                return (
                  <tr key={m.clave} className="border-b border-white/5">
                    <td className="px-2 py-2 align-top text-white/85" title={m.comoLeer}>
                      {m.nombre}
                      <span className="ml-1 text-[11px] text-white/50">· {m.fuente}</span>
                      {(m.clave === "ExpG" || m.clave === "TouchOpBox" || m.clave === "PPDA") && (
                        <span className="block text-[11px] leading-snug text-white/50">{m.comoLeer}</span>
                      )}
                    </td>
                    {celda(l.favor, l.real?.favor)}
                    {celda(l.contra, l.real?.contra)}
                    <td className="px-2 py-2 text-right align-top tabular-nums text-white/60">{f(m.cuota, m.dec, l.liga)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-[11px] text-white/50">Entre paréntesis, el intervalo del 80 %.</p>
      </details>

      {/* «Su punto fuerte / débil / El nuestro» se quitaron (16/11/2026, ronda 17): repetían «Cómo le ganamos», arriba del Plan. */}

      {/* 14/12/2026 (2.ª vuelta, análisis): si sólo hay uno de los dos, a todo el ancho. */}
      <div className={`grid gap-3 ${ventajas.length && riesgos.length ? "md:grid-cols-2" : ""}`}>
        <Consignas titulo="Dónde más ventaja" icono={<Crosshair size={13} className="text-emerald-300" />} items={ventajas} tono="ventaja" />
        <Consignas titulo="Dónde más riesgo" icono={<TrendingUp size={13} className="text-rose-300" />} items={riesgos} tono="riesgo" />
      </div>

      {/* Fases (16/11/2026, jueces de fútbol): cómo sale cada uno ante la presión del otro y cómo transita. */}
      {fasesVisibles.length > 0 && (
        <Bloque titulo="Fases del juego" icono={<CornerDownRight size={13} className="text-[#C8A96B]" />}>
          <ul className="grid gap-3 md:grid-cols-2">
            {fasesVisibles.map((x) => (
              <li key={x.titulo} className="min-w-0 text-sm leading-snug">
                {/* 17/12/2026 (estilo visual común): el título y la orden a la vista; el dato, al ⓘ. */}
                <p className="flex items-center gap-1 font-semibold text-white/90">
                  {x.titulo}
                  {x.frase && <InfoTip etiqueta={`De dónde sale: ${x.titulo}`}>{x.frase}</InfoTip>}
                </p>
                {x.consigna && <p className="mt-0.5 text-white/85">{x.consigna}</p>}
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      <ComoSeCuenta lineas={COMO_SE_CUENTA_JUEGO} />
    </section>
  );
}

/** La proyección del juego de un rival, para quien la necesite fuera del panel (las tres ideas del Plan). */
export function useProyeccionJuego(equipo?: string | null, jornada: number | null = null) {
  const [datos, setDatos] = useState<{ clave: string; juego: ProyeccionJuego | null } | null>(null);
  /* Con la jornada del plan (21/11/2026): sin ella salía la del próximo partido contra ese rival. */
  const clave = `${equipo ?? ""}|${jornada ?? ""}`;
  useEffect(() => {
    if (!equipo) return;
    let vivo = true;
    const q = new URLSearchParams({ que: "juego", rival: equipo });
    if (jornada) q.set("jornada", String(jornada));
    fetch(`/api/proyeccion?${q.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Respuesta | null) => {
        if (vivo) setDatos({ clave, juego: j?.success ? (j.juego ?? null) : null });
      })
      .catch(() => {
        if (vivo) setDatos({ clave, juego: null });
      });
    return () => {
      vivo = false;
    };
  }, [equipo, jornada, clave]);
  return datos && datos.clave === clave ? datos.juego : null;
}
