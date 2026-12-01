"use client";

/**
 * CHULETA DE ATAJOS (22/11/2026). «?» la abre y la cierra desde cualquier
 * pantalla; Esc la cierra. No salta escribiendo en un campo ni en las
 * pantallas que ya tienen su propia chuleta con «?» (coding, pizarras,
 * jugadores de sesión, el coding de ABP del rival): allí manda la suya.
 */

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { pantallaDeJugador } from "@/lib/acceso/rutas";
import { useEsJugador } from "@/hooks/useRolPlataforma";
import { trackModuleVisit } from "@/lib/module-usage";
import { conRivalEnUrl, rivalEnCursoActual } from "@/lib/rivals/rival-en-curso";
import { createPortal } from "react-dom";
import { Keyboard, X } from "lucide-react";

const CON_LA_SUYA = ["/coding", "/jugadores-sesion", "/pizarra", "/abp-pizarra", "/scout-rival-abp", "/laboratorio/abp", "/setpieces"];

/*
| IR A (01/12/2026, navegación; experto de usabilidad): «G» y una letra,
| como en Gmail o GitHub. Las del rival llevan el rival que se está mirando.
| Mismas reglas que «?»: no saltan escribiendo, con una ventana abierta ni en
| las pantallas con atajos propios. Un jugador sólo va a lo que puede abrir.
*/
const IR_A: { tecla: string; ruta: string; que: string; conRival?: boolean }[] = [
  { tecla: "i", ruta: "/", que: "Hoy (portada)" },
  { tecla: "s", ruta: "/directo", que: "Sala de partido" },
  { tecla: "m", ruta: "/microcycles", que: "Microciclo" },
  { tecla: "r", ruta: "/rivals", que: "Ficha del rival", conRival: true },
  { tecla: "c", ruta: "/scout-rival-collective", que: "Cómo juega el rival", conRival: true },
  { tecla: "p", ruta: "/match-preparation", que: "Plan de partido", conRival: true },
  { tecla: "b", ruta: "/setpieces", que: "ABP del partido" },
  { tecla: "v", ruta: "/match-plans", que: "Vídeos de partidos" },
  { tecla: "j", ruta: "/individual", que: "Ficha del jugador" },
  { tecla: "d", ruta: "/data-analisis", que: "Análisis de datos" },
];

/** Cuánto espera la segunda letra tras la «G». */
const ESPERA_G = 1200;

const GRUPOS: { titulo: string; atajos: [string, string][] }[] = [
  {
    titulo: "En toda la plataforma",
    atajos: [
      ["Ctrl K · ⌘ K", "Buscar y abrir cualquier pantalla"],
      ["?", "Esta chuleta"],
      ["Esc", "Cerrar la ventana o el panel abierto"],
      ["Tab · Mayús Tab", "Moverse por botones y enlaces"],
    ],
  },
  {
    titulo: "Ir a (G y luego la letra)",
    atajos: IR_A.map((a) => [`G ${a.tecla.toUpperCase()}`, a.que] as [string, string]),
  },
  {
    titulo: "Mis tareas y Tu día",
    atajos: [
      ["Ctrl Z", "Deshacer lo último movido"],
      ["H · Intro", "Modo foco: hecha"],
      ["S · →", "Modo foco: saltar"],
      ["P", "Modo foco: pasar a mañana"],
    ],
  },
  {
    titulo: "Pizarras y coding",
    atajos: [["?", "Cada una tiene su chuleta propia: pulsa «?» dentro"]],
  },
];

export function ChuletaAtajos() {
  const ruta = usePathname() ?? "/";
  const [abierta, setAbierta] = useState(false);
  const propia = CON_LA_SUYA.some((r) => ruta === r || ruta.startsWith(`${r}/`));
  const router = useRouter();
  const esJugador = useEsJugador();
  /* Cuándo se pulsó la «G» (0 = no hay ninguna en espera). */
  const g = useRef(0);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || propia) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      if (g.current && e.timeStamp - g.current < ESPERA_G) {
        g.current = 0;
        const destino = IR_A.find((a) => a.tecla === k);
        if (!destino || (esJugador && !pantallaDeJugador(destino.ruta))) return;
        e.preventDefault();
        const href = destino.conRival ? conRivalEnUrl(destino.ruta, rivalEnCursoActual()) : destino.ruta;
        trackModuleVisit(destino.ruta);
        router.push(href);
        return;
      }
      g.current = k === "g" && !e.shiftKey ? e.timeStamp : 0;
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [propia, esJugador, router]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierta(false);
        return;
      }
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || propia) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (document.querySelector('[aria-modal="true"]') && !abierta) return;
      e.preventDefault();
      setAbierta((v) => !v);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [propia, abierta]);

  if (!abierta) return null;

  return createPortal(
    <div className="modal-veil foco-velo fixed inset-0 z-[95] flex items-end justify-center p-0 sm:items-center sm:p-4" onClick={() => setAbierta(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Atajos de teclado"
        onClick={(e) => e.stopPropagation()}
        className="hoja-abajo cristal relative max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border border-white/10 p-5 sm:max-w-lg sm:rounded-3xl sm:p-6"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" aria-hidden />
        <button type="button" onClick={() => setAbierta(false)} aria-label="Cerrar" className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white">
          <X className="h-5 w-5" />
        </button>
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Keyboard className="h-5 w-5 text-[color:var(--rmcf-gold-ink)]" aria-hidden /> Atajos de teclado
        </h2>
        {GRUPOS.map((g) => (
          <section key={g.titulo} className="mt-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">{g.titulo}</h3>
            <dl className="mt-2 divide-y divide-white/[0.06]">
              {g.atajos.map(([k, que]) => (
                <div key={k + que} className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-sm text-white/80">{que}</dt>
                  <dd>
                    <kbd className="whitespace-nowrap rounded-md border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[12px] text-white/85">{k}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>,
    document.body,
  );
}
