"use client";

/*
|--------------------------------------------------------------------------
| POST PARTIDO DEL CONDICIONAL (05/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «una sección post partido: el equipo completo en una slide y
| luego una slide por jugador, con toda la información top a nivel visual,
| novedosa, tecnológica, impactante, usable y entendible, de lo colectivo y lo
| condicional en esa sinergia; en la plataforma y exportando a PDF con un clic».
|
| - Diapositivas de 1600 × 900 (16:9) que se escalan al hueco; pantalla
|   completa con ← →; la diapositiva va en la dirección (?diapo=).
| - Colores fijos (es una lámina, como el césped: el modo día no la traduce).
| - El PDF: una hoja 16:9 por diapositiva, fotografiadas fuera de la vista a
|   tamaño real con `capturaNodo` (lib/export/captura.ts).
| - Cuentas en lib/condicional-post.ts. Opta se baja sólo en esta vista.
*/

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Download, Expand, ListChecks, Loader2 } from "lucide-react";

import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aviso, enPalabras } from "@/lib/avisos";
import { capturaNodo, fuentesIncrustadas, fuentesListas, respira } from "@/lib/export/captura";
import { apodo, descarga, esperaFotos } from "@/lib/export/lienzos";
import { getPlayerImage } from "@/lib/playerImages";
import { partidoDe, type DocPartido, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import {
  HX,
  HY,
  MIN_RANKING,
  PUESTO_ES,
  fmt,
  nombresCortos,
  type ClaveMomento,
  type FilaIndice,
  type JugadorCondicional,
  type PartidoCondicional,
} from "@/lib/condicional";
import {
  TIROS,
  accionesJugador,
  caidaJugador,
  centroHuella,
  fasesJugador,
  formaEquipo,
  latido,
  minutosJugador,
  motorJugador,
  optaPorJugador,
  pctDif,
  resumenEquipo,
  suaviza,
  tramos15,
  type BarraMotor,
  type OptaJugador,
} from "@/lib/condicional-post";

/* ------------------------------------------------------------------ */
/*  LÁMINA                                                             */
/* ------------------------------------------------------------------ */

const W = 1600;
const H = 900;
const C = {
  fondo: "#060A11",
  tarjeta: "rgba(255,255,255,0.035)",
  borde: "rgba(255,255,255,0.09)",
  texto: "#EEF2F7",
  suave: "#A3AEBF",
  tenue: "#6B7686",
  oro: "#C8A96B",
  azul: "#4F8FE8",
  naranja: "#F08A3C",
  verde: "#3CCB7F",
  rojo: "#E5484D",
  violeta: "#8E7CF0",
  cesped: "#0D1A14",
  linea: "rgba(255,255,255,0.22)",
};
const FASE: Partial<Record<ClaveMomento, { t: string; c: string }>> = {
  ataqueOrg: { t: "Ataque organizado", c: C.azul },
  transOf: { t: "Tras robar", c: C.verde },
  abpOf: { t: "ABP a favor", c: C.violeta },
  defensaOrg: { t: "Defensa organizada", c: C.naranja },
  transDef: { t: "Tras perder", c: C.rojo },
  abpDef: { t: "ABP en contra", c: "#C46BD0" },
};
const LINEA_ES: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };
const coma = (n: number, d = 0) => fmt(n, d);
const signo = (v: number | null) => (v == null ? "" : v > 0 ? `+${v} %` : `${v} %`);

function Lamina({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return (
    <div
      role="img"
      aria-label={etiqueta}
      /* siempre-oscuro (05/12/2026, revisión): sin ella, el modo día traducía el oro escrito en línea y la lámina (y el PDF) cambiaba de color según el tema. */
      className="siempre-oscuro"
      style={{
        width: W,
        height: H,
        position: "relative",
        overflow: "hidden",
        background: `radial-gradient(1200px 600px at 85% -10%, rgba(200,169,107,0.10), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(79,143,232,0.10), transparent 60%), ${C.fondo}`,
        color: C.texto,
        fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        padding: 44,
        boxSizing: "border-box",
      }}
    >
      {/* Rejilla tenue de fondo: la lámina de «sala de datos». */}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, opacity: 0.05, pointerEvents: "none" }} aria-hidden>
        <defs>
          <pattern id="post-rejilla" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#fff" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#post-rejilla)" />
      </svg>
      <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column", gap: 16 }}>{children}</div>
    </div>
  );
}

function Tarjeta({ titulo, fuente, children, style }: { titulo: string; fuente?: string; children: ReactNode; style?: CSSProperties }) {
  return (
    <section style={{ background: C.tarjeta, border: `1px solid ${C.borde}`, borderRadius: 18, padding: "14px 18px", display: "flex", flexDirection: "column", minWidth: 0, ...style }}>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15, letterSpacing: "0.16em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>{titulo}</h3>
        {fuente && <span style={{ fontSize: 13, color: C.tenue, whiteSpace: "nowrap" }}>{fuente}</span>}
      </header>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </section>
  );
}

function Kpi({ valor, unidad, titulo, pie, color = C.texto }: { valor: string; unidad?: string; titulo: string; pie?: string; color?: string }) {
  /* Lo que no tiene dato no se nombra: sin cifra, no hay tarjeta. */
  if (!valor || valor === "—") return null;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase", color: C.suave }}>{titulo}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: 46, fontWeight: 800, lineHeight: 1.05, color, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
        {unidad && <span style={{ fontSize: 17, color: C.suave }}>{unidad}</span>}
      </div>
      {pie && <div style={{ fontSize: 14, color: C.tenue, marginTop: 2 }}>{pie}</div>}
    </div>
  );
}

function Conclusiones({ frases }: { frases: { t: string; c: string; texto: ReactNode }[] }) {
  if (!frases.length) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${frases.length}, minmax(0, 1fr))`, gap: 14, flex: 1, minHeight: 0 }}>
      {frases.map((f) => (
        <div key={f.t} style={{ borderLeft: `4px solid ${f.c}`, background: C.tarjeta, borderRadius: 12, padding: "10px 16px", minWidth: 0 }}>
          <div style={{ fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase", color: f.c, fontWeight: 700 }}>{f.t}</div>
          <div style={{ fontSize: 18, lineHeight: 1.35, color: C.texto, marginTop: 4 }}>{f.texto}</div>
        </div>
      ))}
    </div>
  );
}

/* El campo (105 × 68): 1 m = k px. Atacamos a la derecha; arriba, nuestra banda izquierda (y de Opta = 100). */
function Campo({ ancho, children, rotulo = true }: { ancho: number; children: (sx: (x: number) => number, sy: (y: number) => number) => ReactNode; rotulo?: boolean }) {
  const k = ancho / 105;
  const alto = 68 * k;
  const sx = (x: number) => (Math.max(-1, Math.min(101, x)) / 100) * ancho;
  const sy = (y: number) => alto - (Math.max(-1, Math.min(101, y)) / 100) * alto;
  const ln = { fill: "none", stroke: C.linea, strokeWidth: 1.5 } as const;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", borderRadius: 10, background: `linear-gradient(90deg, ${C.cesped}, #0F1F18 50%, ${C.cesped})` }}>
      {Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * ancho) / 10} y={0} width={ancho / 10} height={alto} fill="rgba(255,255,255,0.018)" /> : null))}
      <rect x={1} y={1} width={ancho - 2} height={alto - 2} {...ln} />
      <line x1={ancho / 2} x2={ancho / 2} y1={0} y2={alto} {...ln} />
      <circle cx={ancho / 2} cy={alto / 2} r={9.15 * k} {...ln} />
      <rect x={1} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={ancho - 1 - 16.5 * k} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={1} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      <rect x={ancho - 1 - 5.5 * k} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      {children(sx, sy)}
      {rotulo && (
        <text x={ancho - 10} y={alto - 10} textAnchor="end" fontSize={13} fill="rgba(255,255,255,0.45)">
          ataque →
        </text>
      )}
    </svg>
  );
}

/* Rótulos sin pisarse: encima del punto; si choca con uno ya puesto, debajo; si también, más arriba. */
function rotulos(ps: { id: string; x: number; y: number; t: string }[]) {
  const puestos: { x: number; y: number; w: number }[] = [];
  const choca = (x: number, y: number, w: number) => puestos.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 4 && Math.abs(q.y - y) < 15);
  return [...ps]
    .sort((a, b) => a.y - b.y)
    .map((p) => {
      const w = p.t.length * 7.6;
      const opciones = [p.y - 13, p.y + 24, p.y - 28, p.y + 39];
      const y = opciones.find((o) => !choca(p.x, o, w)) ?? opciones[0];
      puestos.push({ x: p.x, y, w });
      return { ...p, y };
    });
}

/* ------------------------------------------------------------------ */
/*  DIAPOSITIVA DEL EQUIPO                                             */
/* ------------------------------------------------------------------ */

/* «domingo, 29 de noviembre»; vacío si la fecha no se puede leer (nunca «Invalid Date»). */
function fechaLarga(fecha: string) {
  const d = new Date(`${String(fecha ?? "").slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}

function Cabecera({ p, sub, derecha }: { p: PartidoCondicional; sub: string; derecha?: ReactNode }) {
  return (
    <header style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24, height: 86, flex: "none" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, letterSpacing: "0.22em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
          Post partido{p.jornada ? ` · J${p.jornada}` : ""} · {sub}
        </div>
        <div style={{ fontSize: 50, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          Castilla{" "}
          {p.goles.nuestros != null && p.goles.suyos != null ? (
            <span style={{ color: C.oro, fontVariantNumeric: "tabular-nums" }}>
              {p.goles.nuestros}-{p.goles.suyos}
            </span>
          ) : (
            <span style={{ color: C.oro }}>vs</span>
          )}{" "}
          {p.rival}
        </div>
        <div style={{ fontSize: 16, color: C.suave, marginTop: 2 }}>
          {fechaLarga(p.fecha)}
          {p.campo ? ` · ${p.campo}` : ""}
          {fechaLarga(p.fecha) || p.campo ? " · " : ""}{p.momentosDe === "opta" ? "GPS Catapult 10 Hz + Opta, sincronizados al segundo (Hudl, pendiente)" : "GPS Catapult 10 Hz + Opta + Hudl, sincronizados al segundo"}
        </div>
      </div>
      {derecha}
    </header>
  );
}

function DiapoEquipo({ p, op, otros }: { p: PartidoCondicional; op: Partido | null; otros: FilaIndice[] }) {
  const r = useMemo(() => resumenEquipo(p, op, otros), [p, op, otros]);
  const forma = useMemo(() => formaEquipo(p), [p]);
  const lat = useMemo(() => latido(p, op, op?.nuestro ?? null), [p, op]);
  const cortos = useMemo(() => nombresCortos(p.jugadores.map((j) => j.nombre)), [p]);
  const tramos = useMemo(() => tramos15(lat.minutos), [lat]);
  const conMin = r.fases.find((f) => f.k === "transDef");
  const defOrg = r.fases.find((f) => f.k === "defensaOrg");

  /* Las tres conclusiones: sólo las que tienen dato. */
  const frases: { t: string; c: string; texto: ReactNode }[] = [];
  if (r.opta) {
    const n = r.opta.nuestro;
    const s = r.opta.suyo;
    frases.push({
      t: "Lo colectivo · Opta",
      c: C.azul,
      texto: (
        <>
          {n.xg >= s.xg ? "Generamos más que el rival" : "El rival generó más"}: <b>{coma(n.xg, 2)}</b> xG frente a <b>{coma(s.xg, 2)}</b>
          {n.dominio != null ? (
            <>
              ; el <b>{Math.round(n.dominio * 100)} %</b> de los pases en último tercio fueron nuestros.
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  }
  if (conMin && defOrg) {
    const d = pctDif(conMin.mMin, defOrg.mMin);
    frases.push({
      t: "Lo condicional · GPS",
      c: C.oro,
      texto: (
        <>
          Tras perder corrimos a <b>{coma(conMin.mMin)} m/min</b> ({signo(d)} que en defensa organizada)
          {r.presion ? (
            <>
              ; <b>{r.presion.dosEncima}</b> de {r.presion.n} pérdidas con dos o más encima y <b>{r.presion.recupera8}</b> recuperadas en 8 s.
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  }
  const conInt = tramos.filter((t) => t.mMin != null);
  if (op && conInt.length >= 4) {
    const media = conInt.reduce((a, t) => a + t.mMin!, 0) / conInt.length;
    const nuestro = [...conInt].sort((a, b) => b.nuestra - a.nuestra)[0];
    const suyo = [...conInt].sort((a, b) => b.suya - a.suya)[0];
    frases.push({
      t: "La sinergia",
      c: C.verde,
      texto: (
        <>
          Nuestro mejor tramo ({nuestro.t}) llegó a <b>{coma(nuestro.mMin!)} m/min</b> ({signo(pctDif(nuestro.mMin!, media))} sobre la media); el del rival ({suyo.t}), con nosotros a <b>{coma(suyo.mMin!)} m/min</b> ({signo(pctDif(suyo.mMin!, media))}).
        </>
      ),
    });
  }

  return (
    <Lamina etiqueta={`Post partido del equipo contra ${p.rival}`}>
      <Cabecera
        p={p}
        sub="El equipo"
        derecha={
          <div style={{ display: "flex", gap: 34, flex: "none" }}>
            <Kpi titulo="Metros/min" valor={coma(r.total.mMin)} pie={r.temporada ? `temporada ${coma(r.temporada)} (${signo(pctDif(r.total.mMin, r.temporada))})` : undefined} color={C.oro} />
            <Kpi titulo="HSR" valor={coma(r.total.hsrMin, 1)} unidad="m/min" pie="> 19,8 km/h" />
            {r.opta && <Kpi titulo="xG" valor={`${coma(r.opta.nuestro.xg, 2)}`} pie={`rival ${coma(r.opta.suyo.xg, 2)}`} color={C.azul} />}
          </div>
        }
      />
      <div style={{ display: "grid", gridTemplateColumns: "530px minmax(0,1fr) 430px", gap: 16, height: 398, flex: "none" }}>
        <Tarjeta titulo="La forma del equipo" fuente="GPS · sitio medio de cada uno">
          {forma ? (
            <>
              <Campo ancho={492}>
                {(sx, sy) => (
                  <>
                    {(["sin", "con"] as const).map((k) => {
                      const b = forma[k];
                      const col = k === "con" ? C.azul : C.naranja;
                      return <rect key={k} x={sx(b.x0)} y={sy(b.y1)} width={sx(b.x1) - sx(b.x0)} height={sy(b.y0) - sy(b.y1)} fill={col} fillOpacity={0.07} stroke={col} strokeOpacity={0.7} strokeDasharray="6 5" strokeWidth={1.5} rx={6} />;
                    })}
                    {forma.puntos.map((q) => (
                      <line key={`l${q.id}`} x1={sx(q.sin.x)} y1={sy(q.sin.y)} x2={sx(q.con.x)} y2={sy(q.con.y)} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} />
                    ))}
                    {forma.puntos.map((q) => (
                      <g key={q.id}>
                        <circle cx={sx(q.sin.x)} cy={sy(q.sin.y)} r={7} fill={C.fondo} stroke={C.naranja} strokeWidth={3} />
                        <circle cx={sx(q.con.x)} cy={sy(q.con.y)} r={8} fill={C.azul} />
                      </g>
                    ))}
                    {rotulos(forma.puntos.map((q) => ({ id: q.id, x: sx(q.con.x), y: sy(q.con.y), t: cortos.get(q.nombre) ?? q.nombre }))).map((r) => (
                      <text key={`t${r.id}`} x={r.x} y={r.y} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff" stroke={C.fondo} strokeWidth={3} paintOrder="stroke">
                        {r.t}
                      </text>
                    ))}
                  </>
                )}
              </Campo>
              <div style={{ display: "flex", gap: 22, marginTop: 10, fontSize: 16, color: C.suave, flexWrap: "wrap" }}>
                <span>
                  <b style={{ color: C.azul }}>● Con balón</b> {coma(forma.con.largo)} × {coma(forma.con.ancho)} m
                </span>
                <span>
                  <b style={{ color: C.naranja }}>○ Sin balón</b> {coma(forma.sin.largo)} × {coma(forma.sin.ancho)} m
                </span>
                <span>largo × ancho</span>
              </div>
            </>
          ) : (
            <TablaTop p={p} cortos={cortos} />
          )}
        </Tarjeta>
        {r.opta ? (
          <Tarjeta titulo="El partido" fuente="Opta">
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, color: C.suave, marginBottom: 6 }}>
              <b style={{ color: C.azul }}>Castilla</b>
              <b style={{ color: C.rojo, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.rival}</b>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              <Duelo t="xG" a={r.opta.nuestro.xg} b={r.opta.suyo.xg} dec={2} />
              <Duelo t="Remates (a puerta)" a={r.opta.nuestro.tiros} b={r.opta.suyo.tiros} txtA={`${r.opta.nuestro.tiros} (${r.opta.nuestro.aPuerta})`} txtB={`${r.opta.suyo.tiros} (${r.opta.suyo.aPuerta})`} />
              <Duelo t="Posesión (pases)" a={r.opta.nuestro.posesion * 100} b={r.opta.suyo.posesion * 100} sufijo=" %" />
              {r.opta.nuestro.dominio != null && <Duelo t="Dominio del último tercio" a={r.opta.nuestro.dominio * 100} b={(r.opta.suyo.dominio ?? 0) * 100} sufijo=" %" />}
              <Duelo t="Pases al área" a={r.opta.nuestro.entradasArea} b={r.opta.suyo.entradasArea} />
              {r.opta.nuestro.ppda != null && r.opta.suyo.ppda != null && <Duelo t="PPDA (menos = presiona más)" a={r.opta.nuestro.ppda} b={r.opta.suyo.ppda} dec={1} invertido />}
              <Duelo t="Pérdidas" a={r.opta.nuestro.perdidas} b={r.opta.suyo.perdidas} invertido />
            </div>
          </Tarjeta>
        ) : (
          <Tarjeta titulo="Los que más corrieron" fuente="GPS">
            <TablaTop p={p} cortos={cortos} />
          </Tarjeta>
        )}
        <Tarjeta titulo="Coste por momento" fuente="GPS · m/min del equipo">
          <CosteFases fases={r.fases} total={r.total.mMin} />
        </Tarjeta>
      </div>
      <Tarjeta titulo="El latido del partido" fuente={op ? "GPS: intensidad del equipo · Opta: amenaza (xPV + xG) de cada uno" : "GPS: intensidad del equipo"} style={{ height: 178, flex: "none" }}>
        <Latido lat={lat} p={p} op={op} cortos={cortos} />
      </Tarjeta>
      <Conclusiones frases={frases} />
    </Lamina>
  );
}

function Duelo({ t, a, b, dec = 0, sufijo = "", invertido = false, txtA, txtB }: { t: string; a: number; b: number; dec?: number; sufijo?: string; invertido?: boolean; txtA?: string; txtB?: string }) {
  const s = a + b || 1;
  const gana = invertido ? a < b : a > b;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 19, fontVariantNumeric: "tabular-nums" }}>
        <b style={{ color: gana ? C.texto : C.suave }}>{txtA ?? `${coma(a, dec)}${sufijo}`}</b>
        <span style={{ fontSize: 14, color: C.suave }}>{t}</span>
        <b style={{ color: !gana && a !== b ? C.texto : C.suave }}>{txtB ?? `${coma(b, dec)}${sufijo}`}</b>
      </div>
      <div style={{ display: "flex", height: 7, borderRadius: 4, overflow: "hidden", marginTop: 3, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ width: `${(a / s) * 100}%`, background: C.azul, opacity: gana ? 1 : 0.55 }} />
        <div style={{ width: 3 }} />
        <div style={{ flex: 1, background: C.rojo, opacity: gana ? 0.5 : 0.95 }} />
      </div>
    </div>
  );
}

function CosteFases({ fases, total }: { fases: ReturnType<typeof resumenEquipo>["fases"]; total: number }) {
  const max = Math.max(total, ...fases.map((f) => f.mMin)) * 1.08;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, justifyContent: "center", flex: 1 }}>
      {fases.map((f) => {
        const fa = FASE[f.k]!;
        return (
          <div key={f.k}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16 }}>
              <span style={{ color: fa.c, fontWeight: 700 }}>{fa.t}</span>
              <span style={{ color: C.suave, fontVariantNumeric: "tabular-nums" }}>
                <b style={{ color: C.texto, fontSize: 19 }}>{coma(f.mMin)}</b> m/min{f.minutos != null ? ` · ${coma(f.minutos)}′` : ""}
              </span>
            </div>
            <div style={{ position: "relative", height: 10, background: "rgba(255,255,255,0.06)", borderRadius: 5, marginTop: 3 }}>
              <div style={{ position: "absolute", inset: 0, width: `${(f.mMin / max) * 100}%`, background: `linear-gradient(90deg, ${fa.c}55, ${fa.c})`, borderRadius: 5 }} />
              <div style={{ position: "absolute", left: `${(total / max) * 100}%`, top: -4, bottom: -4, width: 2, background: "rgba(255,255,255,0.8)" }} />
            </div>
          </div>
        );
      })}
      <div style={{ fontSize: 13, color: C.tenue }}>Raya blanca: media del partido ({coma(total)} m/min) · minutos de cada fase.</div>
    </div>
  );
}

function TablaTop({ p, cortos }: { p: PartidoCondicional; cortos: Map<string, string> }) {
  const lista = p.jugadores
    .filter((j) => j.jugo && j.fiable && j.momentos && j.puesto !== "Goalkeeper" && j.momentos.total.min >= MIN_RANKING)
    .sort((a, b) => b.momentos!.total.mMin - a.momentos!.total.mMin)
    .slice(0, 8);
  const max = Math.max(1, ...lista.map((j) => j.momentos!.total.mMin));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {lista.map((j) => (
        <div key={j.playerId} style={{ display: "grid", gridTemplateColumns: "150px 1fr 70px", alignItems: "center", gap: 10, fontSize: 17 }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cortos.get(j.nombre)}</span>
          <div style={{ height: 10, borderRadius: 5, background: "rgba(255,255,255,0.06)" }}>
            <div style={{ height: "100%", width: `${(j.momentos!.total.mMin / max) * 100}%`, background: C.oro, borderRadius: 5 }} />
          </div>
          <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{coma(j.momentos!.total.mMin)}</b>
        </div>
      ))}
    </div>
  );
}

/* El latido: arriba la intensidad del equipo (m/min, 5′ suavizado) y la parte con balón; abajo, la amenaza de cada uno. */
function Latido({ lat, p, op, cortos }: { lat: ReturnType<typeof latido>; p: PartidoCondicional; op: Partido | null; cortos: Map<string, string> }) {
  const ancho = 1470;
  const alto = 112;
  const ms = lat.minutos;
  const x = (pos: number) => 40 + (pos / lat.eje.total) * (ancho - 50);
  const ints = ms.map((m) => m.mMin ?? NaN);
  const suave = suaviza(ints.map((v) => (Number.isFinite(v) ? v : (null as unknown as number))), 5);
  const validos = suave.filter((v) => v > 0);
  const lo = Math.min(...validos) * 0.95;
  const hi = Math.max(...validos) * 1.03;
  const yI = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * 46;
  const nuestra = suaviza(ms.map((m) => m.nuestra), 3);
  const suya = suaviza(ms.map((m) => m.suya), 3);
  const maxA = Math.max(0.05, ...nuestra, ...suya);
  const base = 84;
  const linea = ms.map((m, i) => (suave[i] > 0 ? `${x(m.pos)},${yI(suave[i])}` : null)).filter(Boolean);
  const media = validos.length ? validos.reduce((a, b) => a + b, 0) / validos.length : 0;
  const goles = op
    ? op.eventos.filter((e) => e.tipo === "Goal" || e.tipo === "GolPropia").map((e) => ({ lado: e.lado, pos: lat.eje.pos(e.parte, Math.floor(e.reloj)), quien: op.jugadores.get(e.jugador)?.corto ?? "" }))
    : [];
  return (
    <svg width={ancho} height={alto + 14} viewBox={`0 0 ${ancho} ${alto + 14}`} style={{ display: "block" }}>
      <defs>
        <linearGradient id="post-int" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.oro} stopOpacity={0.45} />
          <stop offset="1" stopColor={C.oro} stopOpacity={0} />
        </linearGradient>
      </defs>
      <text x={0} y={22} fontSize={12} fill={C.oro}>m/min</text>
      <text x={0} y={base + 4} fontSize={12} fill={C.suave}>xPV</text>
      {/* Con balón: la franja fina sobre el eje (azul = nuestro balón). */}
      {ms.map((m, i) => (m.con == null ? null : <rect key={`c${i}`} x={x(m.pos)} y={57} width={Math.max(1, x(m.pos + 1) - x(m.pos))} height={7} fill={m.con >= 0.5 ? C.azul : C.naranja} opacity={0.25 + Math.abs(m.con - 0.5) * 1.4} />))}
      <text x={ancho - 6} y={55} textAnchor="end" fontSize={11} fill={C.tenue}>franja: azul, el balón es nuestro · naranja, del rival</text>
      {linea.length > 1 && (
        <>
          <polygon points={`${linea[0]!.split(",")[0]},54 ${linea.join(" ")} ${linea[linea.length - 1]!.split(",")[0]},54`} fill="url(#post-int)" />
          <polyline points={linea.join(" ")} fill="none" stroke={C.oro} strokeWidth={2.5} />
          <line x1={40} x2={ancho - 10} y1={yI(media)} y2={yI(media)} stroke="rgba(255,255,255,0.3)" strokeDasharray="4 5" />
          <text x={ancho - 6} y={yI(media) - 4} textAnchor="end" fontSize={11} fill={C.suave}>media {coma(media)}</text>
        </>
      )}
      {op &&
        ms.map((m, i) => {
          const w = Math.max(1.5, x(m.pos + 1) - x(m.pos) - 1);
          const a = (nuestra[i] / maxA) * 20;
          const b = (suya[i] / maxA) * 20;
          return (
            <g key={`a${i}`}>
              {a > 0.5 && <rect x={x(m.pos)} y={base - a} width={w} height={a} fill={C.azul} opacity={0.9} />}
              {b > 0.5 && <rect x={x(m.pos)} y={base} width={w} height={b} fill={C.rojo} opacity={0.85} />}
            </g>
          );
        })}
      <line x1={40} x2={ancho - 10} y1={base} y2={base} stroke="rgba(255,255,255,0.25)" />
      <line x1={x(lat.eje.inicio2)} x2={x(lat.eje.inicio2)} y1={4} y2={alto} stroke="rgba(255,255,255,0.3)" />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => {
        const pos = mi < 45 ? lat.eje.pos(1, mi) : lat.eje.pos(2, mi);
        return (
          <text key={mi} x={x(pos)} y={alto + 12} fontSize={12} fill={C.tenue} textAnchor="middle">
            {mi}′
          </text>
        );
      })}
      {goles.map((g, i) => (
        <g key={`g${i}`}>
          <line x1={x(g.pos + 0.5)} x2={x(g.pos + 0.5)} y1={6} y2={alto - 4} stroke={g.lado === op?.nuestro ? C.verde : C.rojo} strokeWidth={1.5} strokeDasharray="2 3" />
          <circle cx={x(g.pos + 0.5)} cy={10} r={7} fill={g.lado === op?.nuestro ? C.verde : C.rojo} />
          <text x={x(g.pos + 0.5) + 10} y={14} fontSize={12} fontWeight={700} fill={C.texto}>
            ⚽ {g.quien}
          </text>
        </g>
      ))}
      {(p.equipo.cambios ?? []).map((c, i) => (
        <text key={`ch${i}`} x={x(lat.eje.pos(c.parte, c.minuto) + 0.5)} y={alto - 2} fontSize={11} fill={C.suave} textAnchor="middle">
          ⇄
        </text>
      ))}
      <title>{`Cambios: ${(p.equipo.cambios ?? []).map((c) => `${c.minuto + 1}′ ${cortos.get(c.entra) ?? c.entra} por ${cortos.get(c.sale) ?? c.sale}`).join(", ")}`}</title>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  DIAPOSITIVA DE UN JUGADOR                                          */
/* ------------------------------------------------------------------ */

function DiapoJugador({ p, j, opta, otros, numero, de }: { p: PartidoCondicional; j: JugadorCondicional; opta: Map<string, OptaJugador>; otros: FilaIndice[]; numero: number; de: number }) {
  const motor = useMemo(() => motorJugador(p, j, otros), [p, j, otros]);
  const fases = useMemo(() => fasesJugador(p, j), [p, j]);
  /* GPS fuera de las cuentas (señal mala): sólo lo de Opta; huella, minutos, carreras y caída del GPS no se enseñan (revisión 05/12/2026: salían ceros y «frente a 0 de los primeros»). */
  const gpsOk = Boolean(j.fiable);
  const acc = useMemo(() => (gpsOk ? accionesJugador(p, j) : null), [p, j, gpsOk]);
  const mins = useMemo(() => minutosJugador(j), [j]);
  const caida = useMemo(() => (gpsOk ? caidaJugador(j) : null), [j, gpsOk]);
  const o = opta.get(j.playerId) ?? null;
  const foto = getPlayerImage(j.nombre, "cerca");
  const t = j.momentos?.total;
  const linea = LINEA_ES[j.puesto ?? ""];
  const amenazaEq = useMemo(() => [...opta.values()].reduce((a, x) => a + x.amenaza, 0), [opta]);
  const puestoAmenaza = o ? [...opta.values()].filter((x) => x.amenaza > o.amenaza).length + 1 : null;

  const frases: { t: string; c: string; texto: ReactNode }[] = [];
  const mMin = motor.find((m) => m.k === "mMin");
  const hsr = motor.find((m) => m.k === "hsrMin");
  if (mMin && (mMin.linea != null || mMin.temporada != null)) {
    const ref = mMin.linea ?? mMin.temporada!;
    frases.push({
      t: "Su motor · GPS",
      c: C.oro,
      texto: (
        <>
          <b>{coma(mMin.valor)} m/min</b>, {signo(pctDif(mMin.valor, ref))} que {mMin.linea != null ? `la mediana de los ${linea ?? "de su línea"}` : "su media de la temporada"}
          {hsr && hsr.linea != null ? (
            <>
              ; en HSR, <b>{signo(pctDif(hsr.valor, hsr.linea))}</b>.
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  }
  if (o && o.toques >= 5) {
    frases.push({
      t: "Con balón · Opta",
      c: C.azul,
      texto: (
        <>
          {o.toques} toques, {o.pasesOk}/{o.pases} pases{o.progresivos ? `, ${o.progresivos} progresivos` : ""}
          {amenazaEq > 0 && o.amenaza > 0 ? (
            <>
              ; el <b>{Math.round((o.amenaza / amenazaEq) * 100)} %</b> de la amenaza del equipo (el {puestoAmenaza}.º).
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  }
  if (acc?.tp && acc.tp.cerca >= 2) {
    frases.push({
      t: "Sin balón · la sinergia",
      c: C.verde,
      texto: (
        <>
          Presionó <b>{acc.tp.presiona}</b> de las {acc.tp.cerca} pérdidas que le pillaron cerca{acc.tp.recupera ? `; recuperamos ${acc.tp.recupera}` : ""}
          {acc.rupturas ? (
            <>
              . <b>{acc.rupturas}</b> rupturas, {acc.rupturasBuscadas} buscadas con pase.
            </>
          ) : (
            "."
          )}
        </>
      ),
    });
  } else if (caida) {
    frases.push({
      t: "Cómo acabó",
      c: C.verde,
      texto: (
        <>
          Sus últimos 15′ a <b>{coma(caida.final)} m/min</b> frente a {coma(caida.inicio)} de los primeros ({signo(pctDif(caida.final, caida.inicio))}).
        </>
      ),
    });
  }

  return (
    <Lamina etiqueta={`Post partido de ${j.nombre}`}>
      <header style={{ display: "flex", alignItems: "center", gap: 22, height: 100, flex: "none" }}>
        <div style={{ width: 104, height: 104, borderRadius: 999, overflow: "hidden", flex: "none", background: `radial-gradient(circle at 50% 30%, ${C.oro}55, rgba(255,255,255,0.04))`, border: `2px solid ${C.oro}`, display: "grid", placeItems: "center" }}>
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
          ) : (
            <span style={{ fontSize: 42, fontWeight: 800, color: C.oro }}>{j.dorsal ?? "·"}</span>
          )}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 15, letterSpacing: "0.22em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
            Post partido{p.jornada ? ` · J${p.jornada}` : ""} · {p.goles.nuestros != null && p.goles.suyos != null ? `${p.goles.nuestros}-${p.goles.suyos} ` : ""}vs {p.rival} · jugador {numero} de {de}
          </div>
          <div style={{ fontSize: 50, fontWeight: 800, lineHeight: 1.05, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {j.dorsal != null && <span style={{ color: C.oro, marginRight: 14 }}>{j.dorsal}</span>}
            {j.nombre}
          </div>
          <div style={{ fontSize: 17, color: C.suave }}>
            {PUESTO_ES[j.puesto ?? ""] ?? j.puesto ?? ""}
            {t ? ` · ${coma(t.min)}′ con GPS` : ""}
            {j.minOpta != null ? ` · ${j.minOpta}′ en Opta` : ""}
            {t && t.min < MIN_RANKING ? " · muestra corta: se compara con cautela" : ""}
            {!j.fiable && <b style={{ color: C.naranja }}> · GPS fuera de las cuentas{j.motivo ? ` (${j.motivo})` : ""}</b>}
          </div>
        </div>
        {t && j.fiable && (
          <div style={{ display: "flex", gap: 30, flex: "none" }}>
            <Kpi titulo="Distancia" valor={coma(t.m / 1000, 2)} unidad="km" color={C.oro} />
            <Kpi titulo="HSR" valor={coma(t.hsr)} unidad="m" />
            <Kpi titulo="Sprints" valor={coma(t.sprints)} />
            <Kpi titulo="Punta" valor={coma(t.vmax, 1)} unidad="km/h" />
          </div>
        )}
      </header>
      <div style={{ display: "grid", gridTemplateColumns: motor.length || acc ? "530px minmax(0,1fr) 410px" : "530px minmax(0,1fr)", gap: 16, height: 404, flex: "none" }}>
        <Tarjeta titulo="Dónde y cómo jugó" fuente={gpsOk ? "GPS huella + Opta + carreras" : "Opta"}>
          <CampoJugador j={j} o={o} acc={acc} gpsOk={gpsOk} />
          <div style={{ display: "flex", gap: 11, marginTop: 8, fontSize: 13, color: C.suave, whiteSpace: "nowrap" }}>
            {gpsOk && <span><b style={{ color: C.azul }}>■</b> con balón</span>}
            {gpsOk && <span><b style={{ color: C.naranja }}>■</b> sin balón</span>}
            <span><b style={{ color: "#fff" }}>→</b> pase</span>
            {gpsOk && <span><b style={{ color: C.verde }}>➜</b> carrera</span>}
            <span><b style={{ color: C.oro }}>○</b> remate (xG)</span>
            <span><b style={{ color: C.verde }}>◆</b> recupera</span>
            <span><b style={{ color: C.rojo }}>✕</b> pierde</span>
          </div>
        </Tarjeta>
        {motor.length ? (
          <Tarjeta titulo="Su motor" fuente="▲ mediana de su línea · │ equipo · ◇ su temporada">
            <Motor barras={motor} />
          </Tarjeta>
        ) : o ? (
          <Tarjeta titulo="Con balón" fuente="Opta">
            <Fichas datos={fichasOpta(o, puestoAmenaza)} />
          </Tarjeta>
        ) : (
          <div />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          {o && motor.length > 0 && (
            <Tarjeta titulo="Con balón" fuente="Opta" style={{ flex: 1 }}>
              <Fichas datos={fichasOpta(o, puestoAmenaza)} />
            </Tarjeta>
          )}
          {acc && (
            <Tarjeta titulo="Sin balón" fuente="GPS + Opta" style={{ flex: 1 }}>
              <Fichas
                datos={[
                  { t: "Rupturas", v: String(acc.rupturas), pie: `${acc.rupturasBuscadas} buscadas` },
                  { t: "Desmarques", v: String(acc.desmarques), pie: `${acc.desmarquesBuscados} con pase` },
                  { t: "Llega al área", v: String(acc.area) },
                  { t: "Repliegues", v: String(acc.repliegues) },
                  { t: "Tras pérdida", v: acc.tp ? `${acc.tp.presiona}/${acc.tp.cerca}` : "0", pie: acc.tp?.llega != null ? `presiona · llega ${coma(acc.tp.llega, 1)} s` : "presiona" },
                  { t: "Conducciones", v: String(acc.conducciones) },
                ]}
              />
            </Tarjeta>
          )}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: fases.length ? "minmax(0,1fr) 430px" : "minmax(0,1fr)", gap: 16, height: 168, flex: "none" }}>
        <Tarjeta titulo="Su partido minuto a minuto" fuente={gpsOk ? "claro: metros · fuerte: > 19,8 km/h · azul: acciones con balón (Opta)" : "sus acciones con balón (Opta) · ◆ recupera · ● pierde"}>
          <MinutoAMinuto p={p} j={j} o={o} mejor={gpsOk ? mins.mejor : null} gpsOk={gpsOk} />
        </Tarjeta>
        {fases.length > 0 && (
          <Tarjeta titulo="Por momentos del juego" fuente="m/min · │ equipo">
            <FasesJugador fases={fases} />
          </Tarjeta>
        )}
      </div>
      <Conclusiones frases={frases} />
    </Lamina>
  );
}

function fichasOpta(o: OptaJugador, puestoAmenaza: number | null) {
  return [
    { t: "Toques", v: String(o.toques) },
    { t: "Pases", v: o.pases ? `${Math.round((o.pasesOk / o.pases) * 100)} %` : "0", pie: o.pases ? `${o.pasesOk} de ${o.pases}` : undefined },
    { t: "Progresivos", v: String(o.progresivos) },
    { t: "Remates", v: String(o.remates), pie: o.remates ? `xG ${coma(o.xg, 2)}` : undefined },
    { t: "Amenaza", v: coma(o.amenaza, 2), pie: puestoAmenaza ? `${puestoAmenaza}.º del equipo` : undefined },
    { t: "Recupera", v: String(o.recuperaciones), pie: `${o.perdidas} pérdidas` },
  ];
}

function Fichas({ datos }: { datos: { t: string; v: string; pie?: string }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: "6px 12px" }}>
      {datos.map((d) => (
        <div key={d.t} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: C.suave, textTransform: "uppercase", letterSpacing: "0.08em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.t}</div>
          <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>{d.v}</div>
          {d.pie && <div style={{ fontSize: 13, color: C.tenue, whiteSpace: "nowrap" }}>{d.pie}</div>}
        </div>
      ))}
    </div>
  );
}

function Motor({ barras }: { barras: BarraMotor[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 13, justifyContent: "center", flex: 1 }}>
      {barras.filter((b) => Number.isFinite(b.valor)).map((b) => {
        const max = Math.max(b.valor, b.linea ?? 0, b.equipo ?? 0, b.temporada ?? 0) * 1.12 || 1;
        const ref = b.linea ?? b.equipo;
        const d = ref != null ? pctDif(b.valor, ref) : null;
        const col = d == null ? C.oro : d >= 5 ? C.verde : d <= -10 ? C.naranja : C.oro;
        const pc = (v: number) => `${(v / max) * 100}%`;
        return (
          <div key={b.k}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 16 }}>
              <span style={{ color: C.suave }}>{b.t}</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                <b style={{ fontSize: 22 }}>{coma(b.valor, b.dec)}</b> <span style={{ color: C.tenue, fontSize: 13 }}>{b.unidad}</span>
                {d != null && <b style={{ color: col, marginLeft: 8, fontSize: 15 }}>{signo(d)}</b>}
              </span>
            </div>
            <div style={{ position: "relative", height: 12, borderRadius: 6, background: "rgba(255,255,255,0.06)", marginTop: 4 }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: pc(b.valor), borderRadius: 6, background: `linear-gradient(90deg, ${col}44, ${col})` }} />
              {b.equipo != null && <div title="equipo" style={{ position: "absolute", left: pc(b.equipo), top: -4, bottom: -4, width: 2, background: "rgba(255,255,255,0.75)" }} />}
              {b.linea != null && <div title="su línea" style={{ position: "absolute", left: pc(b.linea), top: -11, transform: "translateX(-6px)", width: 0, height: 0, borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: `8px solid ${C.texto}` }} />}
              {b.temporada != null && <div title="su temporada" style={{ position: "absolute", left: pc(b.temporada), top: 1, width: 10, height: 10, transform: "translateX(-5px) rotate(45deg)", border: `2px solid ${C.oro}`, background: C.fondo }} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FasesJugador({ fases }: { fases: ReturnType<typeof fasesJugador> }) {
  const max = Math.max(...fases.map((f) => Math.max(f.suyo ?? 0, f.equipo))) * 1.1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, justifyContent: "center", flex: 1 }}>
      {fases.map((f) => {
        const fa = FASE[f.k]!;
        return (
          <div key={f.k} style={{ display: "grid", gridTemplateColumns: "150px 1fr 54px", alignItems: "center", gap: 10, fontSize: 15 }}>
            <span style={{ color: fa.c, fontWeight: 700, whiteSpace: "nowrap" }}>{fa.t}</span>
            <div style={{ position: "relative", height: 12, borderRadius: 6, background: "rgba(255,255,255,0.06)" }}>
              <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${((f.suyo ?? 0) / max) * 100}%`, borderRadius: 6, background: fa.c }} />
              <div style={{ position: "absolute", left: `${(f.equipo / max) * 100}%`, top: -4, bottom: -4, width: 2, background: "rgba(255,255,255,0.8)" }} />
            </div>
            <b style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{coma(f.suyo ?? 0)}</b>
          </div>
        );
      })}
    </div>
  );
}

function CampoJugador({ j, o, acc, gpsOk }: { j: JugadorCondicional; o: OptaJugador | null; acc: ReturnType<typeof accionesJugador>; gpsOk: boolean }) {
  const con = gpsOk ? (j.huella?.conBalon ?? []) : [];
  const sin = gpsOk ? (j.huella?.sinBalon ?? []) : [];
  const maxC = Math.max(1, ...con);
  const maxS = Math.max(1, ...sin);
  const cCon = centroHuella(con);
  const cSin = centroHuella(sin);
  const carreras = (acc?.lista ?? []).filter((a) => ["R", "A", "L", "S", "C"].includes(a[0]));
  const ev = o?.eventos ?? [];
  return (
    <Campo ancho={480}>
      {(sx, sy) => {
        const cw = sx(100 / HX) - sx(0);
        const ch = sy(0) - sy(100 / HY);
        return (
          <>
            <defs>
              <marker id="post-flecha" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L10 5L0 10z" fill="#fff" />
              </marker>
              <marker id="post-flecha-v" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L10 5L0 10z" fill={C.verde} />
              </marker>
              <filter id="post-desenfoque" x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="9" />
              </filter>
            </defs>
            <g filter="url(#post-desenfoque)">
              {sin.map((v, i) => (v > 0 ? <rect key={`s${i}`} x={(i % HX) * cw} y={sy(((Math.floor(i / HX) + 1) / HY) * 100)} width={cw} height={ch} fill={C.naranja} opacity={Math.pow(v / maxS, 0.8) * 0.55} /> : null))}
              {con.map((v, i) => (v > 0 ? <rect key={`c${i}`} x={(i % HX) * cw} y={sy(((Math.floor(i / HX) + 1) / HY) * 100)} width={cw} height={ch} fill={C.azul} opacity={Math.pow(v / maxC, 0.8) * 0.6} /> : null))}
            </g>
            {carreras.map((a, i) => (
              <line key={`r${i}`} x1={sx(a[4])} y1={sy(a[5])} x2={sx(a[6])} y2={sy(a[7])} stroke={C.verde} strokeWidth={a[10] ? 3.5 : 2.2} strokeOpacity={0.85} markerEnd="url(#post-flecha-v)" strokeLinecap="round" />
            ))}
            {ev
              .filter((e) => e.tipo === "Pass" && e.ok && !e.saque && e.fx != null && e.fy != null)
              .map((e, i) => (
                <line key={`p${i}`} x1={sx(e.x)} y1={sy(e.y)} x2={sx(e.fx!)} y2={sy(e.fy!)} stroke="#fff" strokeOpacity={0.55} strokeWidth={1.3} markerEnd="url(#post-flecha)" />
              ))}
            {ev
              .filter((e) => (e.tipo === "Pass" && !e.ok && !e.saque) || e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok))
              .map((e, i) => (
                <g key={`x${i}`} stroke={C.rojo} strokeWidth={2.5}>
                  <line x1={sx(e.x) - 5} y1={sy(e.y) - 5} x2={sx(e.x) + 5} y2={sy(e.y) + 5} />
                  <line x1={sx(e.x) - 5} y1={sy(e.y) + 5} x2={sx(e.x) + 5} y2={sy(e.y) - 5} />
                </g>
              ))}
            {ev
              .filter((e) => e.tipo === "BallRecovery" || e.tipo === "Interception" || (e.tipo === "Tackle" && e.ok))
              .map((e, i) => (
                <rect key={`d${i}`} x={sx(e.x) - 6} y={sy(e.y) - 6} width={12} height={12} transform={`rotate(45 ${sx(e.x)} ${sy(e.y)})`} fill={C.verde} stroke={C.fondo} strokeWidth={1.5} />
              ))}
            {ev
              .filter((e) => TIROS.has(e.tipo))
              .map((e, i) => (
                <circle key={`t${i}`} cx={sx(e.x)} cy={sy(e.y)} r={6 + Math.sqrt(e.xG ?? 0.03) * 26} fill={e.tipo === "Goal" ? C.oro : "none"} fillOpacity={0.85} stroke={C.oro} strokeWidth={2.5} />
              ))}
            {cCon && cSin && (
              <>
                <line x1={sx(cSin.x)} y1={sy(cSin.y)} x2={sx(cCon.x)} y2={sy(cCon.y)} stroke="#fff" strokeWidth={2} strokeDasharray="3 4" />
                <circle cx={sx(cSin.x)} cy={sy(cSin.y)} r={11} fill={C.fondo} stroke={C.naranja} strokeWidth={3.5} />
                <circle cx={sx(cCon.x)} cy={sy(cCon.y)} r={11} fill={C.azul} stroke="#fff" strokeWidth={2} />
              </>
            )}
          </>
        );
      }}
    </Campo>
  );
}

function MinutoAMinuto({ p, j, o, mejor, gpsOk }: { p: PartidoCondicional; j: JugadorCondicional; o: OptaJugador | null; mejor: ReturnType<typeof minutosJugador>["mejor"]; gpsOk: boolean }) {
  const lat = useMemo(() => latido(p, null, null), [p]);
  const ancho = 1050;
  const alto = 108;
  const x = (pos: number) => 34 + (pos / lat.eje.total) * (ancho - 40);
  const pm = gpsOk ? (j.porMinuto ?? []) : [];
  const max = Math.max(150, ...pm.map((q) => q[2]));
  const y = (v: number) => 30 + (1 - v / max) * 64;
  const porMin = new Map<string, Ev[]>();
  for (const e of o?.eventos ?? []) {
    const k = `${e.parte}-${Math.floor(e.reloj)}`;
    porMin.set(k, [...(porMin.get(k) ?? []), e]);
  }
  return (
    <svg width={ancho} height={alto + 14} viewBox={`0 0 ${ancho} ${alto + 14}`} style={{ display: "block", maxWidth: "100%" }}>
      <text x={0} y={40} fontSize={11} fill={C.oro}>m</text>
      <text x={0} y={16} fontSize={11} fill={C.azul}>Opta</text>
      {mejor && (
        <>
          <rect x={x(lat.eje.pos(mejor.parte, mejor.desde))} y={28} width={x(lat.eje.pos(mejor.parte, mejor.hasta + 1)) - x(lat.eje.pos(mejor.parte, mejor.desde))} height={66} fill={C.oro} opacity={0.14} rx={4} />
          <text x={Math.min(ancho - 160, x(lat.eje.pos(mejor.parte, mejor.desde)))} y={alto - 1} fontSize={11.5} fontWeight={700} fill={C.oro}>
            mejor 5′: {mejor.desde + 1}-{mejor.hasta + 1}′ · {coma(mejor.mMin)} m/min
          </text>
        </>
      )}
      {pm.map(([parte, mi, m, ai], i) => {
        const x0 = x(lat.eje.pos(parte, mi));
        const w = Math.max(1.5, x(lat.eje.pos(parte, mi) + 1) - x0 - 1.2);
        return (
          <g key={i}>
            <rect x={x0} y={y(m)} width={w} height={94 - y(m)} fill={C.oro} opacity={0.35} />
            <rect x={x0} y={y(ai)} width={w} height={94 - y(ai)} fill={C.oro} />
          </g>
        );
      })}
      {[...porMin.entries()].map(([k, evs]) => {
        const [parte, mi] = k.split("-").map(Number);
        const cx = x(lat.eje.pos(parte, mi) + 0.5);
        const tiro = evs.some((e) => TIROS.has(e.tipo));
        const gol = evs.some((e) => e.tipo === "Goal");
        const rec = evs.some((e) => e.tipo === "BallRecovery" || e.tipo === "Interception" || (e.tipo === "Tackle" && e.ok));
        const pierde = evs.some((e) => (e.tipo === "Pass" && !e.ok && !e.saque) || e.tipo === "Dispossessed");
        return (
          <g key={k}>
            <rect x={cx - 1} y={18 - Math.min(14, evs.length * 2.5)} width={2} height={Math.min(14, evs.length * 2.5)} fill={C.azul} />
            {(tiro || gol) && <circle cx={cx} cy={6} r={4} fill={gol ? C.oro : "none"} stroke={C.oro} strokeWidth={1.5} />}
            {rec && <rect x={cx - 3} y={20} width={6} height={6} transform={`rotate(45 ${cx} 23)`} fill={C.verde} />}
            {pierde && !rec && <circle cx={cx} cy={23} r={2.5} fill={C.rojo} />}
          </g>
        );
      })}
      <line x1={x(lat.eje.inicio2)} x2={x(lat.eje.inicio2)} y1={0} y2={alto - 12} stroke="rgba(255,255,255,0.3)" />
      <line x1={34} x2={ancho - 6} y1={94} y2={94} stroke="rgba(255,255,255,0.25)" />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => (
        <text key={mi} x={x(mi < 45 ? lat.eje.pos(1, mi) : lat.eje.pos(2, mi))} y={alto + 10} fontSize={11} fill={C.tenue} textAnchor="middle">
          {mi}′
        </text>
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  EL VISOR Y EL PDF                                                  */
/* ------------------------------------------------------------------ */

/* La lámina, escalada al hueco (o a la pantalla, en pantalla completa). */
function Escalada({ children, completa }: { children: ReactNode; completa: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMedida({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const escala = medida.w ? (completa ? Math.min(medida.w / W, medida.h / H) : medida.w / W) : 0;
  return (
    <div ref={caja} style={completa ? { position: "absolute", inset: 0, display: "grid", placeItems: "center" } : { width: "100%", height: escala ? H * escala : undefined, aspectRatio: escala ? undefined : "16 / 9" }}>
      {escala > 0 && (
        <div style={{ width: W * escala, height: H * escala, overflow: "hidden", borderRadius: completa ? 0 : 16 }}>
          <div style={{ width: W, height: H, transform: `scale(${escala})`, transformOrigin: "top left" }}>{children}</div>
        </div>
      )}
    </div>
  );
}

export function VistaPost({ p, js, otros }: { p: PartidoCondicional; js: JugadorCondicional[]; otros: FilaIndice[] }) {
  const { docs: [doc], cargando } = useDocsOpta<[DocPartido]>(`opta:directo:${p.partido}`);
  const op = useMemo(() => (doc ? partidoDe(doc) : null), [doc]);
  const lado: Lado | null = op?.nuestro ?? null;
  const opta = useMemo(() => (op && lado ? optaPorJugador(op, lado) : new Map<string, OptaJugador>()), [op, lado]);
  const ids = useMemo(() => ["equipo", ...js.map((j) => j.playerId)], [js]);
  const [diapo, setDiapo] = usePestanaUrl<string>("diapo", ids, "equipo");
  const i = Math.max(0, ids.indexOf(diapo));
  const ve = (k: number) => setDiapo(ids[(k + ids.length) % ids.length]);
  const cortos = useMemo(() => nombresCortos(js.map((j) => j.nombre)), [js]);

  const marco = useRef<HTMLDivElement>(null);
  /* El iPhone no pone a pantalla completa un bloque: entonces, un visor fijo a toda la pantalla. */
  const [grande, setGrande] = useState(false);
  const enPantalla = useSyncExternalStore(
    (aviso) => {
      document.addEventListener("fullscreenchange", aviso);
      return () => document.removeEventListener("fullscreenchange", aviso);
    },
    () => Boolean(document.fullscreenElement && document.fullscreenElement === marco.current),
    () => false,
  );
  const completa = enPantalla || grande;

  /* ← → (y Re Pág / Av Pág de los mandos de presentación). */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "Escape") setGrande(false);
      else if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        setDiapo(ids[(i + 1) % ids.length]);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setDiapo(ids[(i - 1 + ids.length) % ids.length]);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [i, ids, setDiapo]);

  /* El PDF: todas las láminas a tamaño real fuera de la vista, una foto por hoja. */
  const [exportando, setExportando] = useState<null | { hecho: number; de: number; cuales: number[] }>(null);
  const fuera = useRef<HTMLDivElement>(null);
  /* 05/12/2026 (el analista: «poder seleccionar exportar sólo un jugador»): uno, varios o todos. */
  const [eligiendo, setEligiendo] = useState(false);
  const [marcados, setMarcados] = useState<Set<number>>(() => new Set());
  const marca = (k: number) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const exporta = async (lista?: number[]) => {
    if (exportando) return;
    const cuales = lista?.length ? [...lista].sort((a, b) => a - b) : ids.map((_, k) => k);
    setExportando({ hecho: 0, de: cuales.length, cuales });
    try {
      await respira(3);
      const raiz = fuera.current;
      if (!raiz) throw new Error("No se ha podido preparar el PDF");
      await fuentesListas();
      await esperaFotos(raiz);
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [W * 0.6, H * 0.6], compress: true });
      /* Sólo se montan las que se exportan, en su orden; las fuentes se incrustan una vez para todas (antes, cada lámina las volvía a leer y 17 tardaban minutos). */
      const nodos = Array.from(raiz.querySelectorAll<HTMLElement>("[data-post-lamina]"));
      const fontEmbedCSS = nodos[0] ? await fuentesIncrustadas(nodos[0], {}) : undefined;
      for (let k = 0; k < nodos.length; k++) {
        const nodo = nodos[k];
        const foto = await capturaNodo(nodo, { formato: "jpeg", quality: 0.88, pixelRatio: 1.5, width: W, height: H, backgroundColor: C.fondo, ...(fontEmbedCSS ? { fontEmbedCSS } : {}) });
        if (k > 0) pdf.addPage([W * 0.6, H * 0.6], "landscape");
        pdf.addImage(foto.dataUrl, "JPEG", 0, 0, W * 0.6, H * 0.6, undefined, "FAST");
        setExportando({ hecho: k + 1, de: cuales.length, cuales });
        await respira();
      }
      const sufijo = cuales.length === ids.length ? "" : cuales.length === 1 ? `-${cuales[0] === 0 ? "equipo" : apodo(js[cuales[0] - 1]?.nombre ?? "")}` : `-${cuales.length}-diapositivas`;
      const nombre = `post-partido-${p.jornada ? `j${p.jornada}-` : ""}${apodo(p.rival)}${sufijo}.pdf`;
      descarga(pdf.output("blob"), nombre);
      aviso.exito(`PDF listo: ${cuales.length === 1 ? "1 diapositiva" : `${cuales.length} diapositivas`}`);
    } catch (e) {
      aviso.error("No se ha podido sacar el PDF", enPalabras(e));
    } finally {
      setExportando(null);
    }
  };

  const pantallaCompleta = () => {
    const el = marco.current;
    if (!el) return;
    if (grande) return setGrande(false);
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (!el.requestFullscreen) return setGrande(true);
    void el.requestFullscreen().catch(() => setGrande(true));
  };

  const lamina = (k: number) =>
    k === 0 ? <DiapoEquipo p={p} op={op} otros={otros} /> : <DiapoJugador p={p} j={js[k - 1]} opta={opta} otros={otros} numero={k} de={js.length} />;

  const boton = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-sm text-white/85 transition hover:border-white/30 hover:bg-white/[0.04] disabled:opacity-50";
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2" data-export-hide>
        <button type="button" className={`${boton} border-[#C8A96B]/60 bg-[#C8A96B]/10 font-semibold text-[#C8A96B]`} onClick={() => void exporta()} disabled={Boolean(exportando)}>
          {exportando ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}
          {exportando ? `Preparando ${exportando.hecho} de ${exportando.de}…` : `PDF completo (${ids.length})`}
        </button>
        <button type="button" className={boton} onClick={() => void exporta([i])} disabled={Boolean(exportando)}>
          <Download size={16} aria-hidden /> {i === 0 ? "PDF del equipo" : `PDF de ${cortos.get(js[i - 1].nombre) ?? js[i - 1].nombre}`}
        </button>
        <button type="button" className={boton} aria-expanded={eligiendo} onClick={() => setEligiendo((v) => !v)} disabled={Boolean(exportando)}>
          <ListChecks size={16} aria-hidden /> Elegir jugadores
        </button>
        <button type="button" className={boton} onClick={pantallaCompleta}>
          <Expand size={16} aria-hidden /> Presentar
        </button>
        <span className="text-xs text-white/50">{cargando && !doc ? "Leyendo el evento a evento de Opta…" : !op ? "Sin el evento a evento de Opta de este partido: va sólo el GPS." : "← → para pasar"}</span>
      </div>

      {eligiendo && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-export-hide>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-white/75">Marca qué diapositivas van al PDF:</span>
            <button type="button" className="min-h-[32px] rounded-lg px-2 text-xs text-white/60 underline-offset-2 hover:underline" onClick={() => setMarcados(new Set(ids.map((_, k) => k)))}>
              Todas
            </button>
            <button type="button" className="min-h-[32px] rounded-lg px-2 text-xs text-white/60 underline-offset-2 hover:underline" onClick={() => setMarcados(new Set())}>
              Ninguna
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ids.map((id, k) => {
              const j = k ? js[k - 1] : null;
              const on = marcados.has(k);
              return (
                <label key={id} className={`inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3 text-sm transition ${on ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/70 hover:border-white/25"}`}>
                  <input type="checkbox" checked={on} onChange={() => marca(k)} className="accent-[#C8A96B]" />
                  {j ? `${j.dorsal != null ? `${j.dorsal} · ` : ""}${cortos.get(j.nombre)}` : "Equipo"}
                </label>
              );
            })}
          </div>
          <button
            type="button"
            className={`${boton} mt-3 border-[#C8A96B]/60 bg-[#C8A96B]/10 font-semibold text-[#C8A96B]`}
            disabled={!marcados.size || Boolean(exportando)}
            onClick={() => void exporta([...marcados])}
          >
            <Download size={16} aria-hidden /> {marcados.size ? `PDF con ${marcados.size === 1 ? "1 diapositiva" : `${marcados.size} diapositivas`}` : "Marca al menos una"}
          </button>
        </div>
      )}

      {/* La tira: equipo y cada jugador. */}
      <nav aria-label="Diapositivas" className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1">
        {ids.map((id, k) => {
          const j = k ? js[k - 1] : null;
          return (
            <button
              key={id}
              type="button"
              aria-current={k === i ? "true" : undefined}
              onClick={() => ve(k)}
              className={`min-h-[36px] flex-none whitespace-nowrap rounded-full border px-3 text-sm transition ${k === i ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white" : "border-white/10 text-white/70 hover:border-white/25"}`}
            >
              {j ? `${j.dorsal != null ? `${j.dorsal} · ` : ""}${cortos.get(j.nombre)}${j.fiable ? "" : " *"}` : "Equipo"}
            </button>
          );
        })}
      </nav>

      <div ref={marco} className={grande ? "fixed inset-0 z-[80] min-w-0" : "relative min-w-0"} style={completa ? { background: "#000" } : undefined}>
        {grande && (
          <button type="button" onClick={() => setGrande(false)} className="absolute right-3 top-3 z-10 min-h-[44px] rounded-full bg-black/70 px-4 text-sm font-semibold text-white">
            Cerrar ✕
          </button>
        )}
        <Escalada completa={completa}>{lamina(i)}</Escalada>
        <button type="button" aria-label="Anterior" onClick={() => ve(i - 1)} className={`absolute left-2 top-1/2 h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 backdrop-blur hover:bg-black/70 ${completa ? "grid" : "hidden sm:grid"}`} data-export-hide>
          <ChevronLeft size={22} aria-hidden />
        </button>
        <button type="button" aria-label="Siguiente" onClick={() => ve(i + 1)} className={`absolute right-2 top-1/2 h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 backdrop-blur hover:bg-black/70 ${completa ? "grid" : "hidden sm:grid"}`} data-export-hide>
          <ChevronRight size={22} aria-hidden />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 sm:hidden" data-export-hide>
        <button type="button" aria-label="Anterior" onClick={() => ve(i - 1)} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white/85">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button type="button" onClick={pantallaCompleta} className="min-h-[44px] flex-1 rounded-xl border border-white/15 px-3 text-sm text-white/85">
          Ver en grande ({i + 1} de {ids.length})
        </button>
        <button type="button" aria-label="Siguiente" onClick={() => ve(i + 1)} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white/85">
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>
      <p className="text-xs text-white/45">
        {i + 1} de {ids.length} · «*» = GPS fuera de las cuentas en ese jugador (se ve lo de Opta). En el móvil, «Presentar» y el teléfono en horizontal.
      </p>

      {exportando && (
        <div ref={fuera} aria-hidden style={{ position: "fixed", left: -20000, top: 0, width: W, pointerEvents: "none" }}>
          {exportando.cuales.map((k) => (
            <div key={ids[k]} data-post-lamina style={{ width: W, height: H }}>
              {lamina(k)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
