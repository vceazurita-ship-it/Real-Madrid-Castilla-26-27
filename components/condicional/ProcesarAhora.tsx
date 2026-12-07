"use client";

/*
| «PROCESAR AHORA» (07/12/2026). El analista: «que me deje desde la app lanzarlo
| y no esperar a la lectura automática si no quiero». Deja el encargo
| (/api/condicional/procesar) y el ordenador del club lo atiende en un minuto:
| lee la carpeta CONDICIONAL de cada jornada y publica lo nuevo. «Rehacer»
| vuelve a procesar aunque la jornada ya esté. Mientras dura, se mira cada 5 s.
*/

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

type Encargo = { pedidoEn?: string; empezadoEn?: string; hechoEn?: string; ok?: boolean; resultado?: string };

const ms = (v?: string) => (v ? Date.parse(v) || 0 : 0);
const hora = (v?: string) => (v ? new Date(v).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "");

function estadoDe(e: Encargo): "libre" | "pedido" | "en-marcha" {
  const p = ms(e.pedidoEn);
  const em = ms(e.empezadoEn);
  const h = ms(e.hechoEn);
  if (p && p > h && p > em) return "pedido";
  if (em && em > h) return "en-marcha";
  return "libre";
}

export function ProcesarAhora() {
  const [encargo, setEncargo] = useState<Encargo | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [permitido, setPermitido] = useState(true);

  const lee = useCallback(async () => {
    try {
      const r = await fetch("/api/condicional/procesar", { cache: "no-store" });
      if (r.status === 403) {
        setPermitido(false);
        return;
      }
      const j = await r.json();
      if (j?.ok) setEncargo(j.encargo ?? {});
    } catch {
      /* sin red: se vuelve a mirar en la siguiente vuelta */
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    fetch("/api/condicional/procesar", { cache: "no-store" })
      .then((r) => (r.status === 403 ? null : r.json()))
      .then((j) => {
        if (!vivo) return;
        if (j === null) setPermitido(false);
        else if (j?.ok) setEncargo(j.encargo ?? {});
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  const estado = encargo ? estadoDe(encargo) : "libre";
  const ocupado = estado !== "libre";

  useEffect(() => {
    if (!ocupado) return;
    const t = window.setInterval(() => void lee(), 5000);
    return () => window.clearInterval(t);
  }, [ocupado, lee]);

  const pide = async (rehacer: boolean) => {
    setPidiendo(true);
    try {
      const r = await fetch("/api/condicional/procesar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rehacer }) });
      const j = await r.json().catch(() => null);
      if (j?.ok) setEncargo(j.encargo);
    } finally {
      setPidiendo(false);
    }
  };

  if (!permitido) return null;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2" data-export-hide>
      <button
        type="button"
        onClick={() => void pide(false)}
        disabled={ocupado || pidiendo}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C8A96B] bg-[#C8A96B] px-3 text-[13px] font-semibold text-black hover:bg-[#d8bc82] disabled:opacity-60"
        title="Lee ya la carpeta CONDICIONAL de cada jornada y publica lo nuevo, sin esperar a la pasada automática de cada dos horas"
      >
        {ocupado || pidiendo ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <RefreshCw size={14} aria-hidden />}
        Procesar ahora
      </button>
      <button
        type="button"
        onClick={() => void pide(true)}
        disabled={ocupado || pidiendo}
        className="inline-flex min-h-[38px] items-center rounded-xl border border-white/15 px-3 text-[13px] text-white/80 hover:bg-white/[0.06] disabled:opacity-60"
        title="Vuelve a procesar también las jornadas que ya están (p. ej. tras cambiar algún CSV)"
      >
        Rehacer todo
      </button>
      <p className="min-w-0 flex-1 text-[12px] leading-snug text-white/60" role="status">
        {estado === "pedido"
          ? `Pedido a las ${hora(encargo?.pedidoEn)}: el ordenador del club lo recoge en menos de un minuto.`
          : estado === "en-marcha"
            ? `Procesando desde las ${hora(encargo?.empezadoEn)}: sincroniza el GPS con Opta y Hudl (unos minutos por jornada).`
            : encargo?.hechoEn
              ? `${encargo.ok ? "Hecho" : "No ha salido"} a las ${hora(encargo.hechoEn)}${encargo.resultado ? `: ${encargo.resultado}` : "."}${encargo.ok ? " Recarga la página para verlo." : ""}`
              : "Se procesa solo cada dos horas; con este botón, ahora."}
      </p>
    </div>
  );
}
