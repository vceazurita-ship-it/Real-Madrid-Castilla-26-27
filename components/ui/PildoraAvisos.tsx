"use client";

/**
 * PÍLDORA DE AVISOS (06/12/2026). Abajo a la izquierda, encima del botón de
 * «subir» (que ocupa la esquina cuando se baja) y lejos del menú de
 * herramientas (derecha). Plegada sólo dice cuántos avisos hay; al tocarla se
 * despliega la lista con «Ver» y cerrar. Lo que contiene está en
 * lib/avisos-pildora.ts. No se pinta con un modal delante, en la sala de
 * partido ni al imprimir (components/ui/avisos.css), ni en las pizarras.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Bell, ChevronDown, X } from "lucide-react";

import { quitaDePildora, useAvisosPildora } from "@/lib/avisos-pildora";
import { useOcultaAlBajar } from "@/components/ui/useOcultaAlBajar";

const COLOR = { ok: "var(--av-exito)", aviso: "var(--av-aviso)", error: "var(--av-error)" } as const;

export function PildoraAvisos() {
  const avisos = useAvisosPildora();
  const ruta = usePathname();
  const [abierta, setAbierta] = useState(false);
  /* 17/12/2026: en el móvil se aparta al bajar (tapaba contenido); abierta, se queda. */
  const oculta = useOcultaAlBajar() && !abierta;

  if (!avisos.length) return null;
  /* Proyector y pantalla de entrar: nada flotando. */
  if (ruta && ["/login", "/pizarra-tactica", "/abp-pizarra"].some((r) => ruta.startsWith(r))) return null;

  const peor = avisos.some((a) => a.tono === "error") ? "error" : avisos.some((a) => a.tono === "aviso") ? "aviso" : "ok";

  return (
    <div
      data-export-hide
      className={`pildora-avisos fixed bottom-[4.25rem] left-4 z-[65] flex max-w-[min(calc(100vw-2rem),360px)] flex-col items-start gap-2 transition-[transform,opacity] duration-200 md:bottom-[4.5rem] md:left-[92px] ${oculta ? "pointer-events-none translate-y-24 opacity-0" : ""}`}
      style={{ color: "var(--av-tinta)" }}
    >
      {abierta && (
        <div
          role="region"
          aria-label="Avisos"
          className="max-h-[50vh] w-[min(calc(100vw-2rem),360px)] overflow-y-auto rounded-2xl border p-2"
          style={{ background: "var(--av-fondo)", borderColor: "var(--av-canto)", boxShadow: "var(--av-sombra)" }}
        >
          <ul className="space-y-1">
            {avisos.map((a) => (
              <li key={a.id} className="flex items-start gap-2 rounded-xl px-2 py-2" style={{ boxShadow: `inset 3px 0 0 ${COLOR[a.tono]}` }}>
                <div className="min-w-0 flex-1 pl-1">
                  <p className="text-[13px] font-semibold leading-snug">{a.titulo}</p>
                  {a.texto && (
                    <p className="mt-0.5 text-xs leading-snug" style={{ color: "var(--av-tinta-2)" }}>
                      {a.texto}
                    </p>
                  )}
                  {a.href && (
                    <Link
                      href={a.href}
                      onClick={() => {
                        quitaDePildora(a.id);
                        setAbierta(false);
                      }}
                      className="mt-1 inline-block text-xs font-semibold underline underline-offset-2"
                      style={{ color: "var(--av-oro)" }}
                    >
                      Ver
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => quitaDePildora(a.id)}
                  aria-label={`Quitar «${a.titulo}»`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ color: "var(--av-tinta-2)" }}
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {avisos.length > 1 && (
            <button
              type="button"
              onClick={() => {
                quitaDePildora();
                setAbierta(false);
              }}
              className="mt-1 w-full rounded-lg px-2 py-1.5 text-xs font-semibold"
              style={{ color: "var(--av-tinta-2)" }}
            >
              Quitar todos
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        aria-label={avisos.length === 1 ? `Aviso: ${avisos[0].titulo}` : `${avisos.length} avisos`}
        /* 17/12/2026: en el móvil, plegada, sólo la campana con el número (la frase tapaba el contenido); desde sm, como antes. */
        className="flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold sm:gap-2 sm:px-3"
        style={{ background: "var(--av-fondo)", borderColor: "var(--av-canto)", boxShadow: "var(--av-sombra)" }}
      >
        <span className="h-2 w-2 rounded-full" style={{ background: COLOR[peor] }} aria-hidden />
        <Bell size={14} aria-hidden />
        <span className="font-mono tabular-nums sm:hidden">{avisos.length}</span>
        <span className="hidden max-w-[220px] truncate sm:inline">{avisos.length === 1 ? avisos[0].titulo : `${avisos.length} avisos`}</span>
        <ChevronDown size={14} aria-hidden className={`hidden sm:block ${abierta ? "" : "rotate-180"}`} />
      </button>
    </div>
  );
}
