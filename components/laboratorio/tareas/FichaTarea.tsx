"use client";

/**
 * LA FICHA DE UNA TAREA (24/12/2026): lo que un cuerpo técnico necesita para
 * montarla y dirigirla. En pantalla (`FichaTarea`, con el kit de la app) y en
 * PDF (`HojasPdfTarea`: dos hojas A4 apaisadas con la paleta de los
 * documentos del club, papel blanco y tinta azul).
 *
 * 26/12/2026: «Qué corregir» (tres consignas «situación → lo que se dice»)
 * arriba del todo, variantes por número de jugadores y el papel del portero;
 * y `HojaUnicaTarea`, la tarea en UNA hoja A4 vertical (PNG o PDF) para
 * colgar en el vestuario o mandar por WhatsApp.
 */

import { forwardRef, useMemo, type ReactNode } from "react";

import { InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import {
  cargaPonderada,
  formatoPro,
  m2PorJugadorPro,
  minutosDeTrabajo,
  minutosTexto,
  preparaFases,
  tiempoTotalPro,
  type Nivel,
  type TareaPro,
} from "@/lib/laboratorio/tareas-pro";

import { CampoTarea, encuadreDe } from "./CampoTarea";

const NIVEL: Record<Nivel, string> = { baja: "Baja", media: "Media", alta: "Alta" };

function Lista({ titulo, items, info }: { titulo: string; items: string[]; info?: ReactNode }) {
  if (!items.length) return null;
  return (
    <div className="min-w-0">
      <h4 className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">
        {titulo}
        {info && <InfoTip>{info}</InfoTip>}
      </h4>
      <ul className="mt-1.5 space-y-1.5 text-sm leading-snug text-white/85">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ORO_CP }} aria-hidden />
            <span className="min-w-0">{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dato({ etiqueta, valor, pie }: { etiqueta: string; valor: string; pie?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <div className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">{etiqueta}</div>
      <div className="truncate font-mono text-lg font-bold tabular-nums text-white">{valor}</div>
      {pie && <div className="truncate text-[11px] text-white/55">{pie}</div>}
    </div>
  );
}

export function datosDeTarea(t: TareaPro) {
  return [
    { etiqueta: "Formato", valor: formatoPro(t), pie: `${t.jugadores.length} jugadores` },
    { etiqueta: "Espacio", valor: `${t.espacio.largo}×${t.espacio.ancho}`, pie: `${m2PorJugadorPro(t)} m²/jugador` },
    { etiqueta: "Series", valor: `${t.series}×${minutosTexto(t.minutos)}`, pie: `pausa ${minutosTexto(t.pausa)} ${t.pausaTipo}` },
    { etiqueta: "Tiempo", valor: `${minutosTexto(tiempoTotalPro(t))}`, pie: `${minutosTexto(minutosDeTrabajo(t))} de trabajo` },
    { etiqueta: "Intensidad", valor: `${t.intensidad}/10`, pie: `carga ${cargaPonderada(t)} (min × int.)` },
    { etiqueta: "RPE estimado", valor: `${t.carga.rpe}/10`, pie: t.carga.distanciaMax ? `${t.carga.distanciaMin.toLocaleString("es-ES")}-${t.carga.distanciaMax.toLocaleString("es-ES")} m` : `densidad ${NIVEL[t.carga.densidad].toLowerCase()}` },
  ];
}

/** La ficha en pantalla. `alElegirFase` lleva el visor a esa fase. */
export function FichaTarea({ tarea, alElegirFase, fotos }: { tarea: TareaPro; alElegirFase?: (n: number) => void; fotos?: Record<string, string> }) {
  const calc = useMemo(() => preparaFases(tarea), [tarea]);
  const encuadre = useMemo(() => encuadreDe(tarea), [tarea]);
  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {datosDeTarea(tarea).map((d) => (
          <Dato key={d.etiqueta} {...d} />
        ))}
      </div>

      {tarea.corregir.length > 0 && (
        <div className="min-w-0 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] p-4">
          <h4 className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">
            Qué corregir · {tarea.corregir.length} consignas
            <InfoTip>Lo que el entrenador dice en el campo cuando pasa cada situación. Son las tres correcciones que más rinden en esta tarea; los errores de fondo van abajo, en «Errores a vigilar».</InfoTip>
          </h4>
          <ol className="mt-2 grid gap-2 md:grid-cols-3">
            {tarea.corregir.map((c, i) => {
              const [situacion, consigna] = c.split(/\s*(?:→|->)\s*/, 2);
              return (
                <li key={i} className="flex min-w-0 gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#C8A96B] font-mono text-[12px] font-bold text-black">{i + 1}</span>
                  <span className="min-w-0 text-[13.5px] leading-snug">
                    {consigna ? (
                      <>
                        <span className="block text-white/65">{situacion}</span>
                        <b className="mt-0.5 block font-semibold text-white">{consigna}</b>
                      </>
                    ) : (
                      <span className="text-white/90">{c}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <div>
            <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Objetivo</h4>
            <p className="mt-1 text-base font-semibold text-white">{tarea.objetivoPrincipal}</p>
            {tarea.objetivosSecundarios.length > 0 && <p className="mt-1 text-sm text-white/70">{tarea.objetivosSecundarios.join(" · ")}</p>}
          </div>
          {tarea.justificacion && (
            <div>
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Por qué esta tarea</h4>
              <p className="mt-1 text-sm leading-relaxed text-white/85">{tarea.justificacion}</p>
            </div>
          )}
          {tarea.organizacion && (
            <div>
              <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Organización</h4>
              <p className="mt-1 text-sm leading-relaxed text-white/85">{tarea.organizacion}</p>
            </div>
          )}
          <Lista titulo="Modelo de juego" items={tarea.principios} info="Principios de la hoja del modelo de juego del club (Identidad › Modelo de juego) que trabaja la tarea." />
        </div>
        <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <Lista titulo="Reglas que provocan" items={tarea.reglas} />
          <Lista titulo="Puntuación" items={tarea.puntuacion} />
        </div>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4 lg:col-span-2">
          <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Claves por puesto</h4>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {tarea.claves.map((c, i) => (
              <div key={i} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-sm font-semibold text-[#E9C46A]">{c.rol}</div>
                <ul className="mt-1 space-y-1 text-[13px] leading-snug text-white/80">
                  {c.puntos.map((p, k) => (
                    <li key={k}>· {p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <Lista titulo="Progresión" items={tarea.progresiones} />
          <Lista titulo="Regresión" items={tarea.regresiones} />
          <Lista titulo="Con otro número" items={tarea.variantes.map((v) => `${v.jugadores}: ${v.cambio}`)} info="Cómo montarla si hoy hay menos o más jugadores de campo, manteniendo la regla que la define." />
        </div>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <Lista titulo="Errores a vigilar" items={tarea.errores} />
          <Lista titulo="Portero" items={tarea.portero} />
        </div>
        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <h4 className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">
            Carga estimada
            <InfoTip>{tarea.carga.nota || "Estimación orientativa por formato, espacio y duración: no hay GPS de esta tarea."}</InfoTip>
          </h4>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pastilla color={ORO_CP}>RPE {tarea.carga.rpe}</Pastilla>
            <Pastilla color="#94A3B8">Densidad {NIVEL[tarea.carga.densidad].toLowerCase()}</Pastilla>
            <Pastilla color="#94A3B8">HSR {NIVEL[tarea.carga.hsr].toLowerCase()}</Pastilla>
            <Pastilla color="#94A3B8">Acel./fren. {NIVEL[tarea.carga.accDec].toLowerCase()}</Pastilla>
          </div>
          {tarea.carga.distanciaMax > 0 && (
            <p className="mt-2 font-mono text-sm tabular-nums text-white/80">
              {tarea.carga.distanciaMin.toLocaleString("es-ES")}-{tarea.carga.distanciaMax.toLocaleString("es-ES")} m por jugador
            </p>
          )}
        </div>
        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
          <Lista titulo="Material" items={tarea.material} />
        </div>
      </div>

      {/* Las fases, en pizarra: un vistazo de toda la secuencia. */}
      <div className="min-w-0">
        <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Fases</h4>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {tarea.fases.map((f, i) => (
            <button key={i} type="button" onClick={() => alElegirFase?.(i)} className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] text-left transition hover:border-[#C8A96B]/50">
              <div className="w-full bg-[#123A25]" style={{ aspectRatio: `${encuadre.w} / ${encuadre.h}` }}>
                <CampoTarea tarea={tarea} calc={calc} fase={i} t={0} modo="pizarra" encuadre={encuadre} fotos={fotos} />
              </div>
              <div className="p-3">
                <div className="text-sm font-semibold text-white">
                  <span className="mr-1.5 font-mono text-[#C8A96B]">{i + 1}</span>
                  {f.nombre}
                </div>
                {f.texto && <p className="mt-0.5 text-[13px] leading-snug text-white/70">{f.texto}</p>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EL PDF                                                             */
/* ------------------------------------------------------------------ */

const PAPEL = "#FFFFFF";
const TINTA = "#0F1E3D";
const VERDE = "#1B3A2E";
const CREMA = "#F7F4EC";
const ROSA = "#F6AFB6";
export const HOJA_PDF = { ancho: 1400, alto: 990 };

function SeccionPdf({ titulo, children, pequena = false }: { titulo: string; children: ReactNode; pequena?: boolean }) {
  return (
    <div style={{ background: CREMA, borderRadius: 10, padding: "12px 16px", borderLeft: `4px solid ${ROSA}` }}>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase", color: VERDE }}>{titulo}</div>
      <div style={{ marginTop: 6, fontSize: pequena ? 13 : 14.5, lineHeight: pequena ? 1.3 : 1.38, color: TINTA }}>{children}</div>
    </div>
  );
}

const ListaPdf = ({ items }: { items: string[] }) => (
  <ul style={{ margin: 0, paddingLeft: 18, listStyleType: "disc" }}>
    {items.map((x, i) => (
      <li key={i} style={{ marginBottom: 3 }}>
        {x}
      </li>
    ))}
  </ul>
);

function CabeceraPdf({ tarea, hoja }: { tarea: TareaPro; hoja: string }) {
  return (
    <div style={{ background: TINTA, color: CREMA, padding: "18px 28px", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 24 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, letterSpacing: "0.22em", textTransform: "uppercase", color: ROSA, fontWeight: 800 }}>Real Madrid Castilla · Tarea de entrenamiento · {hoja}</div>
        <div style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.1, marginTop: 4 }}>{tarea.titulo}</div>
        <div style={{ fontSize: 15, marginTop: 4, opacity: 0.85 }}>{tarea.objetivoPrincipal}</div>
      </div>
      <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
        {[tarea.md, tarea.tipo, tarea.fase].filter(Boolean).map((x) => (
          <span key={x} style={{ background: VERDE, color: CREMA, borderRadius: 999, padding: "5px 12px", fontSize: 13, fontWeight: 700 }}>
            {x}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Las dos hojas del PDF, fuera de la vista: se capturan una a una. */
export const HojasPdfTarea = forwardRef<HTMLDivElement, { tarea: TareaPro; fotos?: Record<string, string> }>(function HojasPdfTarea({ tarea, fotos }, ref) {
  const calc = preparaFases(tarea);
  const encuadre = encuadreDe(tarea);
  const hoja = { width: HOJA_PDF.ancho, height: HOJA_PDF.alto, background: PAPEL, color: TINTA, fontFamily: "Barlow, 'Barlow Condensed', system-ui, sans-serif", display: "flex", flexDirection: "column" as const, overflow: "hidden" };
  const campoAlto = 560;
  const campoAncho = Math.min(780, (campoAlto * encuadre.w) / encuadre.h);
  return (
    <div ref={ref} aria-hidden style={{ position: "fixed", left: -10000, top: 0, zIndex: -1 }}>
      {/* HOJA 1: la tarea */}
      <div data-hoja-pdf style={hoja}>
        <CabeceraPdf tarea={tarea} hoja="1/2" />
        <div style={{ display: "flex", gap: 10, padding: "14px 28px 0" }}>
          {datosDeTarea(tarea).map((d) => (
            <div key={d.etiqueta} style={{ flex: 1, background: CREMA, borderRadius: 10, padding: "8px 12px" }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: VERDE }}>{d.etiqueta}</div>
              <div style={{ fontSize: 24, fontWeight: 800 }}>{d.valor}</div>
              <div style={{ fontSize: 12, opacity: 0.75 }}>{d.pie}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 18, padding: "14px 28px", flex: 1, minHeight: 0 }}>
          <div style={{ width: campoAncho, flexShrink: 0 }}>
            <div style={{ width: campoAncho, height: (campoAncho * encuadre.h) / encuadre.w, borderRadius: 12, overflow: "hidden", background: "#123A25" }}>
              <CampoTarea tarea={tarea} calc={calc} fase={0} t={0} modo="pizarra" encuadre={encuadre} figuras={false} fotos={fotos} />
            </div>
            <div style={{ fontSize: 13, marginTop: 6, color: TINTA }}>
              <b>Fase 1 · {calc[0]?.fase.nombre}.</b> {calc[0]?.fase.texto}
            </div>
            <div style={{ fontSize: 12, marginTop: 6, color: VERDE }}>
              Blanco: equipo A · Azul y rojo: petos · Amarillo: comodín · Verde/morado: porteros · Flecha llena: pase · Discontinua: desmarque · Roja: presión · Zigzag: conducción
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {(tarea.porque || tarea.justificacion) && (
              <SeccionPdf titulo="Por qué esta tarea">
                {tarea.porque && <b style={{ display: "block", marginBottom: 4 }}>{tarea.porque}</b>}
                {tarea.justificacion}
              </SeccionPdf>
            )}
            {tarea.organizacion && <SeccionPdf titulo="Organización">{tarea.organizacion}</SeccionPdf>}
            <SeccionPdf titulo="Reglas que provocan">
              <ListaPdf items={tarea.reglas} />
            </SeccionPdf>
            {tarea.puntuacion.length > 0 && (
              <SeccionPdf titulo="Puntuación">
                <ListaPdf items={tarea.puntuacion} />
              </SeccionPdf>
            )}
          </div>
        </div>
      </div>

      {/* HOJA 2: fases y dirección */}
      <div data-hoja-pdf style={{ ...hoja, marginTop: 20 }}>
        <CabeceraPdf tarea={tarea} hoja="2/2" />
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(4, calc.length)}, 1fr)`, gap: 12, padding: "14px 28px 0" }}>
          {calc.slice(0, 4).map((c, i) => (
            <div key={i} style={{ minWidth: 0 }}>
              <div style={{ width: "100%", aspectRatio: `${encuadre.w} / ${encuadre.h}`, borderRadius: 10, overflow: "hidden", background: "#123A25" }}>
                <CampoTarea tarea={tarea} calc={calc} fase={i} t={0} modo="pizarra" encuadre={encuadre} figuras={false} nombres={false} />
              </div>
              <div style={{ fontSize: 13, marginTop: 5, lineHeight: 1.3 }}>
                <b style={{ color: VERDE }}>
                  {i + 1}. {c.fase.nombre}.
                </b>{" "}
                {c.fase.texto}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 12, padding: "14px 28px", flex: 1, minHeight: 0 }}>
          <SeccionPdf pequena titulo="Claves por puesto">
            {tarea.claves.slice(0, 6).map((c, i) => (
              <div key={i} style={{ marginBottom: 5 }}>
                <b>{c.rol}:</b> {c.puntos.join(" · ")}
              </div>
            ))}
          </SeccionPdf>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <SeccionPdf pequena titulo="Progresión">
              <ListaPdf items={tarea.progresiones} />
            </SeccionPdf>
            <SeccionPdf pequena titulo="Regresión">
              <ListaPdf items={tarea.regresiones} />
            </SeccionPdf>
            {tarea.variantes.length > 0 && (
              <SeccionPdf pequena titulo="Con otro número">
                <ListaPdf items={tarea.variantes.map((v) => `${v.jugadores}: ${v.cambio}`)} />
              </SeccionPdf>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <SeccionPdf pequena titulo={tarea.corregir.length ? "Qué corregir" : "Errores a corregir"}>
              <ListaPdf items={tarea.corregir.length ? tarea.corregir : tarea.errores} />
            </SeccionPdf>
            {tarea.portero.length > 0 && (
              <SeccionPdf pequena titulo="Portero">
                <ListaPdf items={tarea.portero.slice(0, 2)} />
              </SeccionPdf>
            )}
            <SeccionPdf pequena titulo="Carga y material">
              <div>
                RPE {tarea.carga.rpe} · densidad {tarea.carga.densidad} · HSR {tarea.carga.hsr} · acel./fren. {tarea.carga.accDec}
                {tarea.carga.distanciaMax ? ` · ${tarea.carga.distanciaMin}-${tarea.carga.distanciaMax} m` : ""}
              </div>
              <div style={{ marginTop: 4, fontSize: 12, opacity: 0.8, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{tarea.carga.nota}</div>
              {tarea.material.length > 0 && <div style={{ marginTop: 6 }}>{tarea.material.join(" · ")}</div>}
            </SeccionPdf>
          </div>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/*  UNA HOJA (26/12/2026)                                              */
/* ------------------------------------------------------------------ */

/** A4 vertical a 990 × 1400 px (la captura va a ×2). */
export const HOJA_UNICA = { ancho: 990, alto: 1400 };

const recorta = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * La tarea entera en UNA hoja vertical, con la paleta de los documentos del
 * club: cabecera azul con la firma rosa, las seis cifras, el montaje (fase 1
 * en pizarra), organización, reglas y puntuación, las tres consignas de «Qué
 * corregir», claves por puesto, progresión/regresión, otro número, portero,
 * carga y material. Los textos se recortan para que quepa siempre.
 */
export const HojaUnicaTarea = forwardRef<HTMLDivElement, { tarea: TareaPro; fotos?: Record<string, string>; pie?: string }>(function HojaUnicaTarea({ tarea, fotos, pie }, ref) {
  const calc = preparaFases(tarea);
  const encuadre = encuadreDe(tarea);
  const campoAncho = HOJA_UNICA.ancho - 56;
  const campoAlto = Math.min(400, (campoAncho * encuadre.h) / encuadre.w);
  const anchoReal = Math.min(campoAncho, (campoAlto * encuadre.w) / encuadre.h);
  const col = { display: "flex", flexDirection: "column" as const, gap: 9, minWidth: 0 };
  return (
    <div ref={ref} aria-hidden style={{ position: "fixed", left: -10000, top: 0, zIndex: -1 }}>
      <div data-hoja-pdf style={{ width: HOJA_UNICA.ancho, height: HOJA_UNICA.alto, background: PAPEL, color: TINTA, fontFamily: "Barlow, 'Barlow Condensed', system-ui, sans-serif", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <CabeceraPdf tarea={tarea} hoja="1 hoja" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8, padding: "12px 28px 0" }}>
          {datosDeTarea(tarea).map((d) => (
            <div key={d.etiqueta} style={{ background: CREMA, borderRadius: 9, padding: "6px 10px", minWidth: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: VERDE }}>{d.etiqueta}</div>
              <div style={{ fontSize: 20, fontWeight: 800, whiteSpace: "nowrap" }}>{d.valor}</div>
              <div style={{ fontSize: 11, opacity: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.pie}</div>
            </div>
          ))}
        </div>
        <div style={{ padding: "12px 28px 0", display: "flex", justifyContent: "center" }}>
          <div style={{ width: anchoReal, height: campoAlto, borderRadius: 12, overflow: "hidden", background: "#123A25" }}>
            <CampoTarea tarea={tarea} calc={calc} fase={0} t={0} modo="pizarra" encuadre={encuadre} figuras={false} fotos={fotos} />
          </div>
        </div>
        <div style={{ padding: "5px 28px 0", fontSize: 11.5, color: VERDE }}>
          Blanco: equipo A · Petos: B · Amarillo: comodín · Verde/morado: porteros · Flecha llena: pase · Discontinua: desmarque · Roja: presión · Zigzag: conducción
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, padding: "10px 28px 0", flex: 1, minHeight: 0 }}>
          <div style={col}>
            {(tarea.porque || tarea.organizacion) && (
              <SeccionPdf pequena titulo="Por qué y cómo se juega">
                {tarea.porque && <b style={{ display: "block", marginBottom: 3 }}>{recorta(tarea.porque, 200)}</b>}
                {recorta(tarea.organizacion, 340)}
              </SeccionPdf>
            )}
            <SeccionPdf pequena titulo="Reglas que provocan">
              <ListaPdf items={tarea.reglas.slice(0, 5).map((x) => recorta(x, 140))} />
            </SeccionPdf>
            {tarea.puntuacion.length > 0 && (
              <SeccionPdf pequena titulo="Puntuación">
                <ListaPdf items={tarea.puntuacion.slice(0, 4).map((x) => recorta(x, 110))} />
              </SeccionPdf>
            )}
            <SeccionPdf pequena titulo="Progresión · Regresión">
              <ListaPdf items={[...tarea.progresiones.slice(0, 2).map((x) => `+ ${recorta(x, 110)}`), ...tarea.regresiones.slice(0, 2).map((x) => `− ${recorta(x, 110)}`)]} />
            </SeccionPdf>
          </div>
          <div style={col}>
            {(tarea.corregir.length > 0 || tarea.errores.length > 0) && (
              <div style={{ background: TINTA, color: CREMA, borderRadius: 10, padding: "10px 14px", borderLeft: `4px solid ${ROSA}` }}>
                <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase", color: ROSA }}>Qué corregir</div>
                <ol style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13.5, lineHeight: 1.3 }}>
                  {(tarea.corregir.length ? tarea.corregir : tarea.errores).slice(0, 3).map((x, i) => (
                    <li key={i} style={{ marginBottom: 4 }}>
                      {recorta(x, 150)}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {tarea.claves.length > 0 && (
              <SeccionPdf pequena titulo="Claves por puesto">
                {tarea.claves.slice(0, 4).map((c, i) => (
                  <div key={i} style={{ marginBottom: 4 }}>
                    <b>{c.rol}:</b> {recorta(c.puntos.slice(0, 2).join(" · "), 150)}
                  </div>
                ))}
              </SeccionPdf>
            )}
            {(tarea.variantes.length > 0 || tarea.portero.length > 0) && (
              <SeccionPdf pequena titulo="Otro número · Portero">
                <ListaPdf items={[...tarea.variantes.slice(0, 2).map((v) => recorta(`${v.jugadores}: ${v.cambio}`, 130)), ...tarea.portero.slice(0, 1).map((x) => `Portero: ${recorta(x, 140)}`)]} />
              </SeccionPdf>
            )}
            <SeccionPdf pequena titulo="Carga y material">
              <div>
                RPE {tarea.carga.rpe} · densidad {tarea.carga.densidad} · HSR {tarea.carga.hsr} · acel./fren. {tarea.carga.accDec}
                {tarea.carga.distanciaMax ? ` · ${tarea.carga.distanciaMin}-${tarea.carga.distanciaMax} m` : ""}
              </div>
              {tarea.material.length > 0 && <div style={{ marginTop: 4 }}>{recorta(tarea.material.join(" · "), 160)}</div>}
            </SeccionPdf>
          </div>
        </div>
        <div style={{ padding: "8px 28px 12px", fontSize: 11, color: VERDE, display: "flex", justifyContent: "space-between", gap: 12 }}>
          <span>{pie ?? ""}</span>
          <span>Real Madrid Castilla · Creador de tareas · carga orientativa, sin GPS</span>
        </div>
      </div>
    </div>
  );
});
