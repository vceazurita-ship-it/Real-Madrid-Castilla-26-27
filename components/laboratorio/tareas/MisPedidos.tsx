"use client";

/**
 * TUS PEDIDOS (26/12/2026, «si me logo con mi usuario en otro dispositivo que
 * pueda ver las tareas solicitadas»): los últimos pedidos al PC del club, se
 * hicieran en el aparato que fuera. Los en marcha muestran su avance (se
 * refresca cada 5 s mientras haya alguno) y los hechos se abren con un toque.
 * Los pedidos viven 3 días. Lo que contestó Gemini al momento no pasa por aquí:
 * ya queda en «Propuestas anteriores».
 */

import { useCallback, useEffect, useState } from "react";

import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";

export type PedidoRemoto = {
  id: string;
  pedidoEn: string;
  accion: "proponer" | "cambiar";
  texto: string;
  md?: string;
  calidad?: string;
  estado: "pedido" | "en-marcha" | "hecho" | "fallido" | "anulado";
  pct: number;
  detalle: string;
  hechoEn: string | null;
  error: string | null;
  modelo: string | null;
  resultado: { tareas?: unknown[]; tarea?: unknown; plan?: unknown } | null;
};

const ROTULO: Record<PedidoRemoto["estado"], { t: string; c: string }> = {
  pedido: { t: "Esperando al PC", c: ESTADO.neutro },
  "en-marcha": { t: "En marcha", c: ESTADO.medio },
  hecho: { t: "Hecho", c: ESTADO.bien },
  fallido: { t: "Ha fallado", c: ESTADO.mal },
  anulado: { t: "Lo contestó Gemini", c: ESTADO.neutro },
};

const cuando = (iso: string) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleString("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

export function MisPedidos({ abiertoId, onAbrir, refresco }: { abiertoId?: string | null; onAbrir: (p: PedidoRemoto) => void; refresco: number }) {
  const [pedidos, setPedidos] = useState<PedidoRemoto[] | null>(null);

  const carga = useCallback(async () => {
    try {
      const r = await fetch("/api/laboratorio/tareas-ia?pedidos=1", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { pedidos?: PedidoRemoto[] };
      setPedidos(j.pedidos ?? []);
    } catch {
      /* Sin red: se queda lo que había. */
    }
  }, []);

  /* Al abrir, tras cada pedido de este aparato y al volver a la pestaña. */
  useEffect(() => {
    const t = setTimeout(() => void carga(), 0);
    const alVolver = () => {
      if (document.visibilityState === "visible") void carga();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [carga, refresco]);

  /* Mientras haya alguno en marcha, cada 5 s (sólo con la pestaña a la vista). */
  const enMarcha = (pedidos ?? []).some((p) => p.estado === "pedido" || p.estado === "en-marcha");
  useEffect(() => {
    if (!enMarcha) return;
    const reloj = setInterval(() => {
      if (document.visibilityState === "visible") void carga();
    }, 5_000);
    return () => clearInterval(reloj);
  }, [enMarcha, carga]);

  if (!pedidos?.length) return null;

  const hechos = pedidos.filter((p) => p.estado === "hecho").length;

  return (
    <Bloque
      titulo="Tus pedidos"
      frase={`${pedidos.length} en los últimos 3 días · ${hechos} listos${enMarcha ? " · uno en marcha" : ""}`}
      info="Los pedidos al PC del club desde cualquier aparato con tu sesión: el móvil, la tableta o el portátil. Los hechos se abren con un toque, aunque se pidieran en otro aparato; los que van en marcha se ven avanzar. Se guardan 3 días. Lo que contestó Gemini al momento (PC apagado) está en «Propuestas anteriores» de la biblioteca."
    >
      <ul className="mt-2 flex min-w-0 flex-col gap-1.5">
        {pedidos.map((p) => {
          const r = ROTULO[p.estado] ?? ROTULO.pedido;
          const titulos = p.accion === "proponer" ? (p.resultado?.tareas ?? []).map((t) => String((t as { titulo?: string })?.titulo ?? "")).filter(Boolean) : [];
          const abierto = p.id === abiertoId;
          return (
            <li key={p.id} className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 ${abierto ? "border-[#C8A96B]/50 bg-[#C8A96B]/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold text-white">
                  {p.accion === "cambiar" ? "Cambio: " : ""}
                  {p.texto}
                </p>
                <p className="truncate text-[12px] text-white/55">
                  {cuando(p.pedidoEn)}
                  {p.md ? ` · ${p.md}` : ""}
                  {p.calidad === "elaborada" ? " · más elaborada" : ""}
                  {titulos.length ? ` · ${titulos.join(" · ")}` : ""}
                  {p.estado === "en-marcha" && p.detalle ? ` · ${p.detalle}` : ""}
                  {p.estado === "fallido" && p.error ? ` · ${p.error}` : ""}
                </p>
              </div>
              <Pastilla color={r.c}>{p.estado === "en-marcha" ? `${r.t} · ${Math.round(p.pct)} %` : r.t}</Pastilla>
              {p.estado === "hecho" && p.resultado && (
                <button
                  type="button"
                  onClick={() => onAbrir(p)}
                  className="rounded-lg border border-[#C8A96B]/50 px-2.5 py-1 text-[12px] font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/10"
                >
                  {abierto ? "Abierto" : "Abrir"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Bloque>
  );
}
