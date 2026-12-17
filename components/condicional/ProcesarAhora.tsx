"use client";

/*
| «PROCESAR AHORA» (07/12/2026). El analista: «que me deje desde la app lanzarlo
| y no esperar a la lectura automática si no quiero». Deja el encargo
| (/api/condicional/procesar) y el ordenador del club lo atiende en un minuto:
| lee la carpeta CONDICIONAL de cada jornada y publica lo nuevo. «Rehacer»
| vuelve a procesar aunque la jornada ya esté. Mientras dura, se mira cada 5 s.
| 16/12/2026 (rediseño visual, los tres jueces): un icono ↻ en la barra fija del
| área con su menú (Procesar ahora / Rehacer todo, con confirmación) y el estado
| dentro; mientras trabaja, el icono gira.
*/

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

import { Desplegable } from "@/components/condicional/kit";
import { confirmar } from "@/lib/avisos";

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

  const texto =
    estado === "pedido"
      ? `Pedido a las ${hora(encargo?.pedidoEn)}: el ordenador del club lo recoge en menos de un minuto.`
      : estado === "en-marcha"
        ? `Procesando desde las ${hora(encargo?.empezadoEn)}: sincroniza el GPS con Opta y Hudl (unos minutos por jornada).`
        : encargo?.hechoEn
          ? `${encargo.ok ? "Hecho" : "No ha salido"} a las ${hora(encargo.hechoEn)}${encargo.resultado ? `: ${encargo.resultado}` : "."}${encargo.ok ? " Recarga la página para verlo." : ""}`
          : "Se procesa solo cada dos horas; con este botón, ahora.";
  const item = "flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-white/85 hover:bg-white/[0.06] disabled:opacity-50";
  return (
    <span data-export-hide title={texto}>
      <Desplegable
        etiqueta={ocupado ? "Procesando la carpeta CONDICIONAL" : "Procesar ahora o rehacer todo"}
        boton={
          ocupado || pidiendo ? (
            <Loader2 size={15} className="animate-spin text-[#C8A96B]" aria-hidden />
          ) : (
            /* El resultado del último encargo se ve sin abrir el menú: punto rojo si no salió, verde si hay que recargar. */
            <span className="relative inline-flex">
              <RefreshCw size={15} aria-hidden />
              {encargo?.hechoEn && <span aria-hidden className={`absolute -right-1 -top-1 h-2 w-2 rounded-full ${encargo.ok ? "bg-[#1B9E77]" : "bg-[#D9534F]"}`} />}
            </span>
          )
        }
        ancho={300}
      >
        {(cierra) => (
          <div className="space-y-1">
            <button
              type="button"
              role="menuitem"
              className={item}
              disabled={ocupado || pidiendo}
              onClick={() => {
                cierra();
                void pide(false);
              }}
            >
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-[#C8A96B]" aria-hidden />
              <span>
                <b className="text-white">Procesar ahora</b>
                <span className="block text-[11px] text-white/55">Lee ya la carpeta CONDICIONAL de cada jornada y publica lo nuevo.</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className={item}
              disabled={ocupado || pidiendo}
              onClick={async () => {
                cierra();
                if (await confirmar({ titulo: "¿Rehacer todas las jornadas?", texto: "Vuelve a procesar también las que ya están (p. ej. tras cambiar algún CSV). Tarda unos minutos por jornada.", aceptar: "Rehacer todo" })) void pide(true);
              }}
            >
              <RefreshCw size={14} className="mt-0.5 shrink-0 text-white/45" aria-hidden />
              <span>
                <b className="text-white">Rehacer todo</b>
                <span className="block text-[11px] text-white/55">También las jornadas que ya están.</span>
              </span>
            </button>
            <p className="border-t border-white/10 px-2.5 pt-1.5 text-[11px] leading-snug text-white/60" role="status">
              {texto}
            </p>
          </div>
        )}
      </Desplegable>
    </span>
  );
}
