"use client";

/**
 * EL PEDIDO A OPUS, DE PRINCIPIO A FIN (24/12/2026).
 *
 * `pide(cuerpo)` deja el pedido en /api/laboratorio/tareas-ia y espera:
 * - Si la API contesta ya (el PC del club no late), es Gemini o el
 *   generador: se devuelve tal cual.
 * - Si va a Opus, se pregunta cada 1,5 s por el pedido y se publica su
 *   progreso de verdad (etapa, %, lo que está haciendo, las tareas que ya
 *   han salido). Si en 20 s el PC no lo ha recogido, o si Opus falla, se pide
 *   el respaldo (Gemini) y se dice por qué.
 * - `aGemini()` corta la espera y pide el respaldo en el momento.
 * - 25/12/2026: pasados TOPE_MS + 1 min con Opus aún «en marcha», se pide a
 *   Gemini igualmente (forzar) y no se pregunta el respaldo cada 1,5 s.
 *
 * Al acabar, `avisaHecho` (con notificación del sistema si la pestaña está
 * escondida).
 */

import { useCallback, useRef, useState } from "react";

import { avisaHecho } from "@/lib/aviso-hecho";
import type { PlanPropuesta, TareaPro } from "@/lib/laboratorio/tareas-pro";

export type ViaRespuesta = "opus" | "gemini" | "reglas";

export type Resultado = { tareas?: TareaPro[]; tarea?: TareaPro; cambio?: string; porque?: string; modelo?: string; aviso?: string; segundos?: number; plan?: PlanPropuesta; diagnostico?: string };

export type Progreso = {
  tipo: "proponer" | "cambiar";
  via: ViaRespuesta | "esperando";
  estado: string;
  etapa: number;
  etapas: string[];
  pct: number;
  detalle: string;
  modelo?: string;
  desde: number;
  /** Las tareas que ya han salido, en su sitio (null = aún no). */
  parciales: unknown[];
  /** 25/12/2026: los tres caminos, antes de que estén las tareas. */
  plan?: PlanPropuesta | null;
};

const ETAPAS_ESPERA = ["Enviado al PC del club", "Contexto de la casa", "Tres caminos", "Claude diseña", "Comprobación", "Listo"];
const RECOGIDA_MS = 20_000;
const TOPE_MS = 9 * 60_000;
/** Pasado TOPE_MS + este margen con Opus «en marcha», se pide a Gemini sin esperar más. */
const MARGEN_FORZADO_MS = 60_000;

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function json<T>(r: Response): Promise<T> {
  const d = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(d?.error || `HTTP ${r.status}`);
  return d;
}

export function useEncargoTareas() {
  const [progreso, setProgreso] = useState<Progreso | null>(null);
  const corta = useRef<(() => void) | null>(null);

  const aGemini = useCallback(() => corta.current?.(), []);

  const pide = useCallback(async (cuerpo: Record<string, unknown> & { tipo: "proponer" | "cambiar" }): Promise<{ via: ViaRespuesta; resultado: Resultado; aviso: string }> => {
    const desde = Date.now();
    setProgreso({ tipo: cuerpo.tipo, via: "esperando", estado: "enviando", etapa: 0, etapas: ETAPAS_ESPERA, pct: 1, detalle: "Enviando el pedido…", desde, parciales: [] });
    try {
      const r = await json<{ via: ViaRespuesta; id?: string; resultado?: Resultado; aviso?: string }>(
        await fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "pedir", ...cuerpo }) }),
      );
      if (r.via !== "opus" || !r.id) return { via: r.via, resultado: r.resultado ?? {}, aviso: r.aviso ?? "" };

      const id = r.id;
      let cortado = false;
      corta.current = () => {
        cortado = true;
      };
      const respaldo = async (porque?: string) => {
        setProgreso((p) => (p ? { ...p, via: "gemini", detalle: porque ?? "Gemini está preparando la respuesta…", pct: Math.max(p.pct, 50) } : p));
        const d = await json<{ via?: ViaRespuesta; resultado?: Resultado; aviso?: string; sigue?: boolean }>(
          await fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "respaldo", id }) }),
        );
        return d;
      };
      /* Pide a Gemini aunque Opus siga en marcha (el pedido de Opus se deja correr y se ignora). */
      const forzado = async () => {
        setProgreso((p) => (p ? { ...p, via: "gemini", estado: "forzado", detalle: "Opus no ha terminado en el tiempo máximo: responde Gemini…", pct: Math.max(p.pct, 50) } : p));
        const d = await json<{ via: ViaRespuesta; resultado?: Resultado; aviso?: string }>(
          await fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "pedir", ...cuerpo, forzar: "gemini" }) }),
        );
        const aviso = ["Opus no terminó a tiempo en el PC del club", d.aviso].filter(Boolean).join(". ");
        return { via: d.via ?? "gemini", resultado: d.resultado ?? {}, aviso };
      };
      /* Tras un «sigue» por tope, no se vuelve a pedir el respaldo cada 1,5 s. */
      let toqueTope = false;

      for (;;) {
        await espera(1500);
        if (cortado) {
          const d = await respaldo("Pedido a Gemini a mano: preparando…");
          if (!d.sigue) return { via: d.via ?? "gemini", resultado: d.resultado ?? {}, aviso: d.aviso ?? "" };
          /* Opus ya lo tenía: no se puede anular, se espera. */
          cortado = false;
        }
        const e = await json<{ estado: string; etapa?: number; etapas?: string[]; pct?: number; detalle?: string; modelo?: string; parciales?: unknown[]; plan?: PlanPropuesta; resultado?: Resultado; error?: string }>(
          await fetch(`/api/laboratorio/tareas-ia?id=${encodeURIComponent(id)}`, { cache: "no-store" }),
        ).catch(() => null);
        if (!e) {
          /* Sin respuesta del servidor tampoco se espera para siempre. */
          if (Date.now() - desde > TOPE_MS + MARGEN_FORZADO_MS) return await forzado();
          continue;
        }
        setProgreso({
          tipo: cuerpo.tipo,
          via: e.estado === "pedido" ? "esperando" : "opus",
          estado: e.estado,
          etapa: e.etapa ?? 0,
          etapas: e.etapas?.length ? e.etapas : ETAPAS_ESPERA,
          pct: e.pct ?? 1,
          detalle:
            e.estado === "pedido"
              ? `Esperando a que el PC del club lo recoja (${Math.round((Date.now() - desde) / 1000)} s)`
              : toqueTope
                ? `Opus está terminando en el PC del club; si en ${Math.max(0, Math.round((desde + TOPE_MS + MARGEN_FORZADO_MS - Date.now()) / 1000))} s no acaba, responde Gemini.`
                : e.detalle ?? "",
          modelo: e.modelo ?? e.resultado?.modelo,
          desde,
          parciales: Array.isArray(e.parciales) ? e.parciales : [],
          plan: e.plan ?? null,
        });
        if (e.estado === "hecho" && e.resultado) return { via: "opus", resultado: e.resultado, aviso: e.resultado.aviso ?? "" };
        if (e.estado === "fallido" || e.estado === "anulado") {
          const d = await respaldo();
          return { via: d.via ?? "gemini", resultado: d.resultado ?? {}, aviso: d.aviso ?? "" };
        }
        const tarda = Date.now() - desde;
        /* Nunca se espera para siempre: pasado el tope y el margen, Gemini sí o sí. */
        if (tarda > TOPE_MS + MARGEN_FORZADO_MS) return await forzado();
        if ((e.estado === "pedido" && tarda > RECOGIDA_MS) || (tarda > TOPE_MS && !toqueTope)) {
          const d = await respaldo(e.estado === "pedido" ? "El PC del club no lo ha recogido: responde Gemini…" : "Opus tarda demasiado: responde Gemini…");
          if (!d.sigue) return { via: d.via ?? "gemini", resultado: d.resultado ?? {}, aviso: d.aviso ?? "" };
          if (tarda > TOPE_MS) {
            toqueTope = true;
            setProgreso((p) => (p ? { ...p, via: "opus", detalle: `Opus ya está terminando en el PC del club; si en ${Math.round(MARGEN_FORZADO_MS / 1000)} s no acaba, responde Gemini.` } : p));
          }
        }
      }
    } finally {
      corta.current = null;
      setProgreso(null);
    }
  }, []);

  return { progreso, pide, aGemini };
}

/** El aviso de «ya está» (con notificación si la pestaña está escondida). */
export function avisaTareas(ok: boolean, titulo: string, texto: string) {
  avisaHecho({ titulo, texto, ok, href: "/laboratorio/tareas-ia", enPildora: true });
}
