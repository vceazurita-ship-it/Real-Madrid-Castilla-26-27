"use client";

/**
 * CORREOS AUTOMÁTICOS (25/12/2026) · Ajustes, sólo administrador.
 *
 * El analista: «que no se envíen tantos mails, que desde Ajustes pueda
 * definir qué mails llegan automáticamente y por defecto ahora ninguno».
 *
 * Una fila por tipo (catálogo en lib/correos-automaticos.ts) con su
 * interruptor y un botón «Prueba». Cada cambio se guarda en el acto en
 * `ajustes:correos` por /api/correos (como los interruptores de textos);
 * si no se guarda, el interruptor vuelve a como estaba.
 */

import { useEffect, useState } from "react";
import { Mail, Send } from "lucide-react";
import { toast } from "sonner";

import { Bloque } from "@/components/ui/kit";
import { CORREOS_AUTOMATICOS } from "@/lib/correos-automaticos";

type Respuesta = { ok?: boolean; activos?: string[]; error?: string; para?: string };

const TODAS = CORREOS_AUTOMATICOS.map((c) => c.clave);

export function CorreosAutomaticos({ deshabilitado = false }: { deshabilitado?: boolean }) {
  const [activos, setActivos] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [probando, setProbando] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;

    void fetch("/api/correos", { cache: "no-store" })
      .then((r) => r.json() as Promise<Respuesta>)
      .then((r) => {
        if (!vivo) return;
        if (r.ok) setActivos(r.activos ?? []);
        else setError(r.error ?? "No se han podido leer.");
      })
      .catch(() => vivo && setError("No se han podido leer."));

    return () => {
      vivo = false;
    };
  }, []);

  const guarda = async (nuevos: string[], frase: string) => {
    const antes = activos;

    setActivos(nuevos);
    setGuardando(true);

    try {
      const r = await fetch("/api/correos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activos: nuevos }),
      });
      const datos = (await r.json()) as Respuesta;

      if (!r.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${r.status}`);

      setActivos(datos.activos ?? nuevos);
      toast.success(frase);
    } catch (e) {
      setActivos(antes);
      toast.error("No se ha podido guardar", { description: e instanceof Error ? e.message : "" });
    } finally {
      setGuardando(false);
    }
  };

  const prueba = async (clave: string, titulo: string) => {
    setProbando(clave);

    try {
      const r = await fetch("/api/correos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prueba: clave }),
      });
      const datos = (await r.json()) as Respuesta;

      if (!r.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${r.status}`);

      toast.success(`Prueba de «${titulo}» enviada`, { description: datos.para ? `A ${datos.para}` : undefined });
    } catch (e) {
      toast.error("No ha salido la prueba", { description: e instanceof Error ? e.message : "" });
    } finally {
      setProbando(null);
    }
  };

  const total = CORREOS_AUTOMATICOS.length;
  const n = activos?.length ?? 0;
  const bloqueado = deshabilitado || guardando || activos === null;

  return (
    <Bloque
      className="mt-5"
      titulo="Correos automáticos"
      frase={activos === null ? (error ? "No se han podido leer" : "Leyendo…") : n === 0 ? `0 de ${total} activos: no sale ninguno` : `${n} de ${total} activos`}
      info={
        <>
          Los correos que salen solos, sin que nadie pulse «Enviar». Sólo sale el tipo que esté encendido; por defecto
          ninguno. Si la base no contesta, tampoco sale. Los que se mandan a mano (informes, la quiniela desde su
          pantalla, el informe de ABP, «Enviar ahora» de una alerta, el correo de cada publicación) salen siempre.
          «Prueba» manda un correo de ese tipo a la cuenta del club aunque esté apagado.
        </>
      }
      accion={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={bloqueado || n === total}
            onClick={() => void guarda(TODAS, "Todos los correos automáticos activos")}
            className="min-h-[32px] rounded-lg border border-white/10 px-2.5 text-[12px] text-white/75 hover:bg-white/5 disabled:opacity-40"
          >
            Activar todos
          </button>
          <button
            type="button"
            disabled={bloqueado || n === 0}
            onClick={() => void guarda([], "Ningún correo automático: no sale ninguno")}
            className="min-h-[32px] rounded-lg border border-white/10 px-2.5 text-[12px] text-white/75 hover:bg-white/5 disabled:opacity-40"
          >
            Ninguno
          </button>
        </div>
      }
    >
      {error && activos === null ? (
        <p className="text-[12px] text-white/55">{error}</p>
      ) : (
        <ul className="flex min-w-0 flex-col divide-y divide-white/[0.07]">
          {CORREOS_AUTOMATICOS.map((c) => {
            const encendido = activos?.includes(c.clave) ?? false;

            return (
              <li key={c.clave} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Mail size={14} className="shrink-0 text-[#C8A96B]" aria-hidden />
                    <span className="min-w-0 break-words">{c.titulo}</span>
                  </p>
                  <p className="mt-0.5 break-words text-[12px] leading-relaxed text-white/55">
                    {c.que} <span className="text-white/40">{c.cuando}</span>
                  </p>
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={deshabilitado || probando !== null}
                    onClick={() => void prueba(c.clave, c.titulo)}
                    title={`Manda un correo de prueba de «${c.titulo}» a la cuenta del club`}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[12px] text-white/75 hover:bg-white/5 disabled:opacity-40"
                  >
                    <Send size={12} aria-hidden />
                    {probando === c.clave ? "Enviando…" : "Prueba"}
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={encendido}
                    disabled={bloqueado}
                    onClick={() =>
                      void guarda(
                        encendido ? (activos ?? []).filter((k) => k !== c.clave) : [...(activos ?? []), c.clave],
                        encendido ? `«${c.titulo}» apagado: no sale` : `«${c.titulo}» activo`,
                      )
                    }
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${
                      encendido ? "border-[#C8A96B] bg-[#C8A96B]" : "border-white/15 bg-white/10"
                    }`}
                  >
                    <span className="sr-only">{c.titulo}</span>
                    <span
                      className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${
                        encendido ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Bloque>
  );
}
