"use client";

/**
 * RESUMEN DE AJUSTES (25/12/2026). El analista: «reordena y mejora toda la
 * zona de ajustes… que se quede top». La primera pestaña dice en una línea lo
 * que pide atención (procesos con aviso, datos atrasados, límites gratis,
 * sesión de YouTube, el ordenador del club sin señal) y lleva a su sitio.
 * No lee nada propio: usa lo que ya ha leído la página.
 */

import { ArrowRight, RefreshCw } from "lucide-react";

import { Bloque, ESTADO, Heroe, ORO_CP, Pastilla } from "@/components/ui/kit";
import { EstadoVigia, NOMBRE, hace } from "@/components/ajustes/encargos";
import { TAREAS_PANEL } from "@/components/ajustes/PanelEncargos";
import type { Tono } from "@/components/ajustes/Plegable";
import { atrasadas, cuentaFrescura, type FechasActualizaciones } from "@/components/ajustes/useFechasActualizaciones";
import { usosPlataformas, type SaludPlataformas } from "@/components/ui/AvisoBaseDatos";
import { AVISO as AVISO_YOUTUBE } from "@/components/ajustes/SesionYoutube";
import { vigiaVivo, type SesionYoutube, type Tarea, type Vigia } from "@/lib/mantenimiento";

export type PestanaAjustes = "resumen" | "datos" | "automatico" | "plataformas" | "acceso";

export type Ir = (pestana: PestanaAjustes, ancla?: string) => void;

/**
 * Una fila de «Lo que pide atención» (25/12/2026, repaso de los expertos):
 * `texto` es «qué pasa · qué hacer» en una frase entera; `corto` da el
 * titular («Primero, Render»); `detalle`, el texto crudo del registro.
 */
type Punto = {
  clave: string;
  color: string;
  etiqueta: string;
  texto: string;
  corto: string;
  /** 27/12/2026 (marketing): lo que pasa, con verbo, para el titular («la jornada de BeSoccer falló hace 12 días»). */
  titular: string;
  detalle?: string;
  pestana: PestanaAjustes;
  ancla?: string;
  /** 27/12/2026 (fútbol y marketing): el encargo que lo vuelve a pedir, para el botón de la propia fila. */
  encargo?: Tarea;
};

export type DatosResumen = {
  ahora: number;
  vigia: Vigia | null;
  tonoDe: (t: Tarea) => Tono;
  resumenDe: (t: Tarea) => string;
  avisoDe: (t: Tarea) => { texto: string; detalle?: string; titular: string };
  f: FechasActualizaciones;
  salud: SaludPlataformas | null | undefined;
  youtube: SesionYoutube | null;
};

/** Gravedad por color: rojo, naranja, amarillo y lo demás, como promete el ⓘ. */
const GRAVEDAD: Record<string, number> = { [ESTADO.mal]: 0, [ESTADO.alto]: 1, [ESTADO.medio]: 2 };
const gravedad = (color: string) => GRAVEDAD[color] ?? 3;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lo que pide atención, de lo más grave a lo menos (a igual gravedad, en el orden de siempre). */
export function puntosDeAtencion(d: DatosResumen): Punto[] {
  const { ahora, vigia, tonoDe, avisoDe, f, salud, youtube } = d;
  if (!ahora) return [];
  const p: Punto[] = [];

  if (!vigiaVivo(vigia, ahora)) {
    p.push({
      clave: "vigia",
      color: ESTADO.alto,
      etiqueta: "Sin señal",
      corto: "el ordenador del club",
      titular: `el ordenador del club no contesta${vigia?.vistoEn ? ` desde ${hace(vigia.vistoEn, ahora)}` : ""}`,
      texto: `El ordenador del club no contesta${vigia?.vistoEn ? ` desde ${hace(vigia.vistoEn, ahora)}` : ""} · lo que se pida espera a que se encienda`,
      pestana: "datos",
      ancla: "pedir",
    });
  }

  for (const t of TAREAS_PANEL) {
    if (tonoDe(t) !== "aviso") continue;
    const { texto, detalle, titular } = avisoDe(t);
    p.push({ clave: `tarea:${t}`, color: ESTADO.alto, etiqueta: "Con aviso", corto: NOMBRE[t], titular, texto, detalle, pestana: "datos", ancla: `encargo-${t}`, encargo: t });
  }

  if (f.error) p.push({ clave: "fechas", color: ESTADO.neutro, etiqueta: "Sin fechas", corto: "las fechas del catálogo", titular: "no se han podido leer las fechas del catálogo", texto: "No se han podido leer las fechas del catálogo · recargar la página", pestana: "datos", ancla: "catalogo" });

  for (const a of atrasadas(f, ahora)) {
    const fecha = f.fechas?.[a.clave];
    const cuanto = fecha ? hace(fecha, ahora).replace(/^hace\s+/, "") : "";
    p.push({
      clave: `act:${a.clave}`,
      color: ESTADO.medio,
      etiqueta: "Atrasada",
      corto: a.nombre,
      titular: `«${a.nombre}» lleva ${cuanto || "tiempo"} sin actualizarse`,
      /* Con encargo, se pide en la fila; sin él (va solo), se dice cada cuánto debería llegar. */
      texto: `${a.nombre}: el último dato es de ${fecha ? hace(fecha, ahora) : "hace tiempo"} · ${a.encargo ? "pedirlo de nuevo" : `${a.cuando.charAt(0).toLowerCase()}${a.cuando.slice(1)}: mirar en Ver por qué no llega`}`,
      pestana: "datos",
      ancla: "catalogo",
      encargo: a.encargo,
    });
  }

  /* Render en una sola fila (uso + aviso del parte): el aviso queda de detalle. */
  const avisos = salud?.avisos ?? [];
  const avisoRender = avisos.filter((a) => /^Render\b/i.test(a));
  for (const u of usosPlataformas(salud)) {
    if (u.pct < 70) continue;
    /* 26/12/2026: una estimación no «pasa el tope» ni sale en rojo: se dice que es estimación. */
    const pasado = u.pct >= 100 && !u.estimado;
    const nombre = u.nombre.split(" ·")[0].split(" (")[0];
    const texto =
      u.clave === "render" && u.usado != null && u.tope != null
        ? `Render${pasado ? ", pasado el tope" : ""}: ${u.estimado ? "≈ " : ""}${u.usado} de ${u.tope} minutos este mes${u.estimado ? " (estimación)" : ""} · juntar lo pendiente en una publicación`
        : `${nombre}: ${u.pct} % de su tope gratis${pasado ? ", pasado el tope" : ""} · liberar espacio en Plataformas`;
    p.push({
      clave: `uso:${u.clave}`,
      color: u.pct >= 85 && !u.estimado ? ESTADO.mal : ESTADO.medio,
      etiqueta: `${u.estimado ? "≈ " : ""}${u.pct} %`,
      corto: nombre,
      titular: `${nombre} ${u.estimado ? "va por un ≈" : "está al"} ${u.pct} % de su tope gratis`,
      texto,
      detalle: u.clave === "render" && avisoRender.length ? avisoRender.join(" ") : undefined,
      pestana: "plataformas",
      ancla: "limites",
    });
  }
  const hayFilaRender = p.some((x) => x.clave === "uso:render");
  const base = salud?.base;
  if (base?.caduca && base.dias != null && base.dias >= 0 && base.dias <= 10) {
    p.push({
      clave: "caduca",
      color: ESTADO.mal,
      etiqueta: "Caduca",
      corto: "la base de datos",
      titular: `la base de datos gratis caduca en ${plural(base.dias, "día", "días")}`,
      texto: `La base de datos gratis caduca el ${base.caduca.split("-").reverse().join("/")} (${plural(base.dias, "día", "días")}) · pasarla a otra antes`,
      pestana: "plataformas",
      ancla: "limites",
    });
  }
  for (const a of avisos) {
    if (hayFilaRender && /^Render\b/i.test(a)) continue;
    p.push({ clave: `aviso:${a}`, color: ESTADO.medio, etiqueta: "Aviso", corto: a.split(/[:·]/)[0].trim(), titular: `aviso de ${a.split(/[:·]/)[0].trim()}`, texto: a, pestana: "plataformas", ancla: "limites" });
  }
  for (const x of salud?.pendientes ?? []) p.push({ clave: `pend:${x.id}`, color: ESTADO.medio, etiqueta: "Pendiente", corto: x.titulo, titular: `queda pendiente «${x.titulo}»`, texto: `${x.titulo} · cerrarlo en Plataformas`, detalle: x.texto, pestana: "plataformas", ancla: "limites" });

  /* El texto, el mismo del bloque de la sesión: «ocupado» o «comprobación» no son una sesión cerrada. */
  if (youtube && youtube.estado !== "ok")
    p.push({
      clave: "youtube",
      color: youtube.estado === "ocupado" ? ESTADO.medio : ESTADO.alto,
      etiqueta: "YouTube",
      corto: "YouTube",
      titular: youtube.estado === "ocupado" ? "YouTube está ocupado" : "la sesión de YouTube pide entrar otra vez",
      texto: AVISO_YOUTUBE[youtube.estado as Exclude<SesionYoutube["estado"], "ok">] ?? "No se ha podido leer YouTube con la sesión del ordenador del club: abre «YouTube · iniciar sesión» y entra otra vez.",
      pestana: "plataformas",
      ancla: "youtube",
    });

  return p.map((x, i) => ({ x, i })).sort((a, b) => gravedad(a.x.color) - gravedad(b.x.color) || a.i - b.i).map(({ x }) => x);
}

const MAX_VISIBLES = 8;

/** `pide` y `ocupada`: «Pedir de nuevo» en la fila, sin pasar por la pestaña de datos (27/12/2026). */
export function Resumen({ d, ir, pide, ocupada }: { d: DatosResumen; ir: Ir; pide?: (t: Tarea) => void; ocupada?: (t: Tarea) => boolean }) {
  const { ahora, vigia, tonoDe, resumenDe, f, salud } = d;
  const puntos = puntosDeAtencion(d);
  const enMarcha = TAREAS_PANEL.filter((t) => tonoDe(t) === "marcha");

  const tonos = TAREAS_PANEL.map(tonoDe);
  const ok = tonos.filter((t) => t === "ok").length;
  const avisos = tonos.filter((t) => t === "aviso").length;
  const cuenta = cuentaFrescura(f, ahora);
  const usos = usosPlataformas(salud);
  const mayor = usos.reduce<(typeof usos)[number] | null>((m, u) => (!m || u.pct > m.pct ? u : m), null);

  const n = puntos.length;
  /* Titular distinto en cada sitio (la pestaña ya lleva la cifra): arriba, lo
     primero que hay que mirar; abajo, cuántas de cada gravedad. */
  const primero = puntos[0];
  const frase = !ahora
    ? "Mirando cómo va todo…"
    : n === 0
      ? enMarcha.length
        ? `Todo en orden · ${enMarcha.length} en marcha ahora`
        : "Todo en orden: nada que mirar"
      : /* 27/12/2026 (marketing y fútbol: «“Primero, Jornada de BeSoccer” no dice qué pasa»): el titular con verbo, lo primero y lo segundo. */
        `${primero.titular.charAt(0).toUpperCase()}${primero.titular.slice(1)}${n > 1 ? ` y ${puntos[1].titular}` : ""}${n > 2 ? ` · y ${plural(n - 2, "cosa", "cosas")} más` : ""}`;
  /* El segundo titular repetía el primero («1 con aviso · 1 a vigilar»): sólo se dice cuando no hay nada. */
  const fraseLista = !ahora ? "Leyendo…" : n === 0 ? "Nada pendiente" : undefined;
  const conDato = cuenta ? cuenta["al-dia"] + cuenta.atrasada : 0;

  const ficha = "min-w-0 rounded-2xl text-left transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Bloque
        id="resumen"
        titulo="Cómo va todo"
        frase={frase}
        info="Lo que pide atención en toda la zona de Ajustes: procesos que fallaron o se cortaron, datos atrasados, plataformas por encima del 70 % de su tope gratis, avisos del parte diario y la sesión de YouTube. Cada fila lleva a su sitio. Se pone al día sola mientras la página está abierta."
      >
        <EstadoVigia vigia={vigia} ahora={ahora} />

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          <button type="button" className={ficha} onClick={() => ir("datos", "pedir")} aria-label="Ver los procesos que se piden a mano">
            <Heroe
              etiqueta="Procesos"
              valor={ahora ? `${ok}/${TAREAS_PANEL.length}` : "…"}
              unidad="al día"
              delta={
                avisos || enMarcha.length ? (
                  <>
                    {avisos > 0 && <Pastilla color={ESTADO.alto}>{avisos} con aviso</Pastilla>}
                    {enMarcha.length > 0 && <Pastilla color={ORO_CP}>{enMarcha.length} en marcha</Pastilla>}
                  </>
                ) : undefined
              }
            />
          </button>
          <button type="button" className={ficha} onClick={() => ir("datos", "catalogo")} aria-label="Ver el catálogo de actualizaciones">
            <Heroe
              etiqueta="Datos"
              valor={cuenta ? `${cuenta["al-dia"]}/${conDato}` : "…"}
              unidad="al día"
              delta={
                cuenta && cuenta.atrasada > 0 ? (
                  /* 27/12/2026 (análisis): la cifra cuenta sólo las que tienen dato; «sin dato» no va en el resumen (está en el catálogo). */
                  <Pastilla color={ESTADO.medio}>{plural(cuenta.atrasada, "atrasada", "atrasadas")}</Pastilla>
                ) : undefined
              }
            />
          </button>
          <button type="button" className={ficha} onClick={() => ir("plataformas", "limites")} aria-label="Ver los límites gratis de las plataformas">
            <Heroe
              etiqueta="Límites"
              valor={mayor ? `${mayor.pct} %` : salud === undefined ? "…" : "—"}
              unidad={mayor ? (mayor.estimado ? "estimación" : mayor.pct >= 100 ? "pasado el tope" : "lo más lleno") : undefined}
              delta={mayor ? <Pastilla color={mayor.pct >= 85 && !mayor.estimado ? ESTADO.mal : mayor.pct >= 70 ? ESTADO.medio : ESTADO.bien}>{mayor.nombre.split(" ·")[0].split(" (")[0]}</Pastilla> : undefined}
            />
          </button>
        </div>
      </Bloque>

      <Bloque
        id="atencion"
        titulo="Lo que pide atención"
        frase={fraseLista}
        info="Ordenado por gravedad: primero lo rojo (urgente), luego lo naranja (con aviso) y después lo amarillo (a vigilar). Cada fila dice qué pasa y qué hacer; «Pedir de nuevo» (cuando hay un encargo para ese dato) lo vuelve a pedir al ordenador del club desde aquí, «Ver» abre la pestaña y baja hasta el sitio, y «Detalle» enseña el texto tal cual lo dejó el ordenador del club."
      >
        {!ahora ? (
          <div className="space-y-2" aria-hidden>
            {[0, 1].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : n === 0 && enMarcha.length === 0 ? (
          <p className="flex flex-wrap items-center gap-2 text-[12px] text-white/60">
            <Pastilla color={ESTADO.bien}>Todo en orden</Pastilla>
            Ningún proceso con aviso, ningún dato atrasado y las plataformas por debajo del 70 %.
          </p>
        ) : (
          <ul className="flex min-w-0 flex-col divide-y divide-white/[0.07]">
            {enMarcha.map((t) => (
              <Fila key={`marcha:${t}`} color={ORO_CP} etiqueta="En marcha" texto={`${NOMBRE[t]} · ${resumenDe(t).replace(/^En marcha · /, "")}`} onIr={() => ir("datos", `encargo-${t}`)} />
            ))}
            {puntos.slice(0, MAX_VISIBLES).map((p) => (
              <Fila
                key={p.clave}
                color={p.color}
                etiqueta={p.etiqueta}
                texto={p.texto}
                detalle={p.detalle}
                onIr={() => ir(p.pestana, p.ancla)}
                onPide={p.encargo && pide ? () => pide(p.encargo!) : undefined}
                ocupada={p.encargo ? (ocupada?.(p.encargo) ?? false) : false}
              />
            ))}
            {puntos.length > MAX_VISIBLES && (
              <li className="py-2 text-[12px] text-white/55">Y {puntos.length - MAX_VISIBLES} más en sus pestañas.</li>
            )}
          </ul>
        )}
      </Bloque>
    </div>
  );
}

function Fila({ color, etiqueta, texto, detalle, onIr, onPide, ocupada = false }: { color: string; etiqueta: string; texto: string; detalle?: string; onIr: () => void; onPide?: () => void; ocupada?: boolean }) {
  return (
    <li className="flex min-w-0 flex-wrap items-start gap-2 py-2 sm:flex-nowrap">
      <span className="shrink-0 pt-1">
        <Pastilla color={color}>{etiqueta}</Pastilla>
      </span>
      <div className="min-w-0 flex-1 pt-1 text-[12px] leading-snug text-white/75">
        <p className="break-words">{texto}</p>
        {detalle && (
          <details className="mt-0.5">
            <summary className="inline-flex min-h-9 cursor-pointer items-center text-[12px] text-white/60 underline decoration-white/25 underline-offset-2 hover:text-white">
              Detalle
            </summary>
            <span className="mt-1 block max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/20 p-2 font-mono text-[11px] text-white/55 [overflow-wrap:anywhere]">
              {detalle}
            </span>
          </details>
        )}
      </div>
      {/* En el móvil, los botones bajan a su propia fila: el texto no se estrecha. */}
      <div className="flex shrink-0 items-center gap-1 max-sm:basis-full max-sm:justify-end">
        {onPide && (
          <button
            type="button"
            onClick={onPide}
            disabled={ocupada}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2.5 text-[12px] font-semibold text-white/85 transition hover:bg-[#C8A96B]/20 disabled:opacity-50"
          >
            <RefreshCw size={12} aria-hidden className="text-[#C8A96B]" /> {ocupada ? "Pedido" : "Pedir de nuevo"}
          </button>
        )}
        <button
          type="button"
          onClick={onIr}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[12px] font-semibold text-white/70 hover:bg-white/5 hover:text-white"
        >
          Ver <ArrowRight size={12} aria-hidden />
        </button>
      </div>
    </li>
  );
}
