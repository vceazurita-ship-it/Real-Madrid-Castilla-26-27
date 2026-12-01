"use client";

/**
 * AVISO AL ENTRAR: TAREAS DE DÍAS ANTERIORES SIN HACER (31/10/2026).
 *
 * Montado en el layout, sólo para el administrador: al abrir la app (en
 * cualquier pantalla) mira «Mis tareas» y, si queda algo sin hacer de días
 * anteriores, lo enseña con «Marcar hecha», «Pasar a hoy» e «Ir a mis tareas».
 * 19/11/2026 (revisión de expertos: tapaba casi todas las pantallas al
 * entrar): la ventana sale sólo en la portada; en el resto de pantallas es una
 * franja pequeña abajo que no tapa nada. Sale una vez al día por aparato
 * (localStorage): cerrarla cuenta como visto hasta mañana.
 *
 * Cuenta lo mismo que el correo de las 7:00 (`pendientesAnteriores`).
 *
 * 20/11/2026 (ronda 4, los tres jueces): en la portada ya NO sale sola —tapaba
 * la cabecera del próximo partido—. Allí la franja de atrasadas va dentro de
 * «Tu día» (PanelHoy) y la ventana sólo se abre al tocarla
 * (`EVENTO_VER_ATRASADAS`). Fuera de la portada, la franja va pegada al pie de
 * la pantalla, a todo el ancho y por encima de la zona segura, y mientras se
 * ve la página gana ese hueco por abajo: no tapa contenido.
 * 01/12/2026: la franja pasa a píldora centrada (ver `Franja`): no tapa ni
 * Herramientas ni «subir» ni las barras fijas del pie de cada pantalla.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowDownToLine, Check, X } from "lucide-react";

import { useBodyScrollLock } from "@/components/season/useBodyScrollLock";
import { useAdmin } from "@/hooks/useAdmin";
import { useCalendario } from "@/hooks/useCalendario";
import { useMisTareas, useSesionesDelMicro } from "@/hooks/useMisTareas";
import {
  EVENTO_ABRIR,
  alternaHechaAuto,
  alternaHechaPropia,
  edita,
  hoyEnMadrid,
  nuevoId,
  pendientesAnteriores,
  rotuloDia,
  type TareaDelDia,
} from "@/lib/portada/mis-tareas";

const VISTO = "rmcf-tareas-pendientes-visto";

/** Abre la ventana de tareas atrasadas (la lanza la franja de «Tu día»). */
export const EVENTO_VER_ATRASADAS = "rmcf:tareas-atrasadas-ver";

const yaVisto = (hoy: string) => {
  try {
    return window.localStorage.getItem(VISTO) === hoy;
  } catch {
    return false;
  }
};

const marcaVisto = (hoy: string) => {
  try {
    window.localStorage.setItem(VISTO, hoy);
  } catch {
    /* Sin almacenamiento, sale en cada carga: mejor eso que nunca. */
  }
};

export function AvisoTareasPendientes() {
  const { admin } = useAdmin();
  const ruta = usePathname();

  if (!admin || ruta?.startsWith("/login")) return null;

  /* Ni en las pizarras (proyector) ni en Tareas y alertas, que ya es la pantalla de tareas.
     20/11/2026 (ronda 5, marketing): tampoco en la quiniela ni en el laboratorio (escudos, apuestas): tapaba filas del ranking. */
  if (ruta && ["/pizarra-tactica", "/abp-pizarra", "/alertas", "/laboratorio", "/quiniela"].some((r) => ruta.startsWith(r))) return null;

  return <Vigia enPortada={ruta === "/"} />;
}

function Vigia({ enPortada }: { enPortada: boolean }) {
  const [hoy, setHoy] = useState("");
  /* Abierta a mano desde «Tu día»: la ventana, aunque ya se viera hoy. */
  const [aMano, setAMano] = useState(0);

  /*
  | Al cerrar se esconde la ventana pero el aviso sigue montado: lo marcado un
  | segundo antes tiene que terminar de guardarse y avisar a «Mis tareas».
  */
  const [cerrado, setCerrado] = useState(false);

  /* Se mira un poco después de entrar, para no competir con la carga de la
     pantalla. En la portada no sale sola: allí la lleva «Tu día». */
  useEffect(() => {
    if (enPortada) return;

    const id = setTimeout(() => {
      const dia = hoyEnMadrid();

      if (!yaVisto(dia)) setHoy(dia);
    }, 2500);

    return () => clearTimeout(id);
  }, [enPortada]);

  useEffect(() => {
    const abre = () => {
      setHoy(hoyEnMadrid());
      setCerrado(false);
      setAMano((n) => n + 1);
    };

    window.addEventListener(EVENTO_VER_ATRASADAS, abre);

    return () => window.removeEventListener(EVENTO_VER_ATRASADAS, abre);
  }, []);

  const cierra = useCallback(() => {
    if (hoy) marcaVisto(hoy);

    setCerrado(true);
  }, [hoy]);

  if (!hoy) return null;

  return <Aviso key={aMano} hoy={hoy} cerrado={cerrado} alCerrar={cierra} ventana={aMano > 0} />;
}

function Aviso({ hoy, cerrado, alCerrar, ventana }: { hoy: string; cerrado: boolean; alCerrar: () => void; ventana: boolean }) {
  const { partidos, cargando: sinCalendario } = useCalendario();
  const { sesiones, listo, rastros } = useSesionesDelMicro();
  const { hechas, doc, cambiaHechas, cambiaDoc, cargando } = useMisTareas();

  const todas = useMemo(
    () => (partidos.length && listo && !cargando ? pendientesAnteriores({ partidos, hoy, hechas, doc, sesiones, rastros }) : null),
    [partidos, listo, cargando, hoy, hechas, doc, sesiones, rastros],
  );

  /* La misma tarea del mismo día una sola vez (19/11/2026: salían repetidas
     «Crear la pizarra de ABP del partido»); marcarla marca todas sus copias. */
  const grupos = useMemo(() => {
    const m = new Map<string, TareaDelDia[]>();

    for (const t of todas ?? []) {
      const clave = `${t.texto.trim().toLowerCase()}|${t.fecha}`;

      m.set(clave, [...(m.get(clave) ?? []), t]);
    }

    return m;
  }, [todas]);

  const pendientes = useMemo(() => (todas ? [...grupos.values()].map((g) => g[0]) : null), [todas, grupos]);
  const copias = (t: TareaDelDia) => grupos.get(`${t.texto.trim().toLowerCase()}|${t.fecha}`) ?? [t];

  /* Lo que había al abrir: si se resuelve todo, se dice y se cierra. */
  const [habia, setHabia] = useState<number | null>(null);

  useEffect(() => {
    if (pendientes && habia === null) {
      const id = setTimeout(() => setHabia(pendientes.length), 0);

      return () => clearTimeout(id);
    }
  }, [pendientes, habia]);

  /* Nada pendiente al entrar (o sin calendario): visto, sin enseñar nada. */
  useEffect(() => {
    if (cerrado) return;

    if (habia === 0 || (!sinCalendario && !partidos.length)) alCerrar();
  }, [cerrado, habia, sinCalendario, partidos.length, alCerrar]);

  const abierto = !cerrado && Boolean(habia && pendientes);

  if (!abierto || !pendientes) return null;

  const marca = (t: TareaDelDia) => {
    for (const c of copias(t)) {
      if (c.tipo === "auto") cambiaHechas((h) => alternaHechaAuto(h, c.clave, true, Boolean(c.prueba)));
      else cambiaDoc((d) => alternaHechaPropia(d, c.id, true));
    }
  };

  const aHoy = (t: TareaDelDia) => {
    const lista = copias(t);
    const ids = lista.map(() => nuevoId());

    cambiaDoc((d) => lista.reduce((acc, c, i) => edita(acc, c, { fecha: hoy }, ids[i]), d));
  };

  const todasAHoy = () => {
    const lista = todas ?? [];
    const ids = lista.map(() => nuevoId());

    cambiaDoc((d) => lista.reduce((acc, t, i) => edita(acc, t, { fecha: hoy }, ids[i]), d));
  };

  if (!ventana) return <Franja n={pendientes.length} alCerrar={alCerrar} />;

  return <Ventana pendientes={pendientes} alCerrar={alCerrar} marca={marca} aHoy={aHoy} todasAHoy={todasAHoy} />;
}

/*
| Fuera de la portada: un contador pequeño abajo, sin velo, que no tapa el trabajo.
|
| 01/12/2026 (experto de fútbol, capturas del móvil): la franja a todo el
| ancho se plantaba encima del botón de Herramientas (abajo a la derecha), del
| de subir (abajo a la izquierda) y de las barras fijas de las pantallas
| (Guardar del Plan de partido al editar). Ahora es una píldora centrada que
| cabe entre los dos botones, se sube por encima de cualquier barra fija
| pegada al pie y, mientras se ve, la página gana su alto por abajo
| (`--aviso-tareas-hueco`), así que lo último tampoco queda debajo. Cerrada
| (o pasados 8 s) no vuelve hasta mañana: `marcaVisto` en el localStorage.
*/
const ALTO_PILDORA = 40;
const MARGEN_PILDORA = 10;

/** Lo que ocupan las barras fijas de la pantalla pegadas al pie (a lo ancho). */
function barraDelPie(yo: HTMLElement | null) {
  const alto = window.innerHeight;
  const ancho = document.documentElement.clientWidth;
  let ocupa = 0;

  for (const el of document.querySelectorAll<HTMLElement>(".fixed, .sticky")) {
    if (!el.isConnected || (yo && (yo === el || yo.contains(el) || el.contains(yo))) || el.closest("[data-menu-flotante]")) continue;

    const r = el.getBoundingClientRect();

    if (r.height > 0 && r.height < alto / 3 && r.width >= ancho * 0.6 && r.bottom >= alto - 2 && r.top > alto / 2) ocupa = Math.max(ocupa, alto - r.top);
  }

  return Math.round(ocupa);
}

function Franja({ n, alCerrar }: { n: number; alCerrar: () => void }) {
  const [caja, setCaja] = useState<HTMLDivElement | null>(null);
  const [encima, setEncima] = useState(0);

  /* Se va sola a los 8 s (19/11/2026: aun pequeña tapaba pestañas y fichas de
     la pizarra); cuenta como vista hasta mañana. La cifra sigue en «Tu día». */
  useEffect(() => {
    const id = setTimeout(alCerrar, 8000);

    return () => clearTimeout(id);
  }, [alCerrar]);

  /* Las barras del pie aparecen y se van (Editar del Plan de partido): se mira cada poco mientras se ve. */
  useEffect(() => {
    if (!caja) return;

    const mira = () => setEncima(barraDelPie(caja));
    const primero = setTimeout(mira, 0);
    const cada = setInterval(mira, 700);

    window.addEventListener("resize", mira);

    return () => {
      clearTimeout(primero);
      clearInterval(cada);
      window.removeEventListener("resize", mira);
    };
  }, [caja]);

  /* Mientras se ve, la página gana su alto por abajo: lo último no queda debajo. */
  useEffect(() => {
    const raiz = document.documentElement;
    const previo = document.body.style.paddingBottom;
    const hueco = `calc(${ALTO_PILDORA + 2 * MARGEN_PILDORA}px + env(safe-area-inset-bottom))`;

    raiz.style.setProperty("--aviso-tareas-hueco", hueco);
    document.body.style.paddingBottom = hueco;

    return () => {
      raiz.style.removeProperty("--aviso-tareas-hueco");
      document.body.style.paddingBottom = previo;
    };
  }, []);

  return (
    <div
      ref={setCaja}
      role="status"
      data-export-hide
      /* Centrada y estrecha: entre «subir» (izquierda, 60 px) y Herramientas (derecha, 44 px) en un móvil de 360. */
      className="aviso-tareas siempre-oscuro fixed left-1/2 z-[60] flex max-w-[calc(100vw-136px)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/12 py-0.5 pl-3 pr-0.5 shadow-[0_8px_24px_rgba(0,0,0,.35)] sm:max-w-none sm:gap-2"
      style={{ background: "#11161D", height: ALTO_PILDORA, bottom: `calc(${encima + MARGEN_PILDORA}px + env(safe-area-inset-bottom))` }}
    >
      <AlertTriangle className="h-4 w-4 shrink-0 text-red-300" aria-hidden />
      <span className="truncate whitespace-nowrap text-[13px] text-white/90 sm:text-sm">
        {n} <span className="sm:hidden">{n === 1 ? "atrasada" : "atrasadas"}</span>
        <span className="hidden sm:inline">{n === 1 ? "tarea atrasada" : "tareas atrasadas"}</span>
      </span>
      <Link
        href="/?tareas=1"
        onClick={() => {
          window.dispatchEvent(new Event(EVENTO_ABRIR));
          alCerrar();
        }}
        aria-label={n === 1 ? "Ver la tarea atrasada" : `Ver las ${n} tareas atrasadas`}
        className="ml-1 inline-flex h-8 shrink-0 items-center rounded-full bg-[#D8B45A] px-3 text-sm font-semibold text-[#0B0F14]"
      >
        Ver
      </Link>
      <button type="button" onClick={alCerrar} aria-label="Cerrar el aviso hasta mañana" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/60 hover:text-white">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function Ventana({
  pendientes,
  alCerrar,
  marca,
  aHoy,
  todasAHoy,
}: {
  pendientes: TareaDelDia[];
  alCerrar: () => void;
  marca: (t: TareaDelDia) => void;
  aHoy: (t: TareaDelDia) => void;
  todasAHoy: () => void;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCerrar();
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);

  const vacio = pendientes.length === 0;

  return (
    <div
      /* El fondo lo pone `.modal-veil`, no `bg-black/70` (modo día: ver AlertasPortada). */
      className="modal-veil fixed inset-0 z-[85] flex items-start justify-center overflow-y-auto p-3 backdrop-blur-sm sm:p-6"
      data-export-hide
      role="dialog"
      aria-modal="true"
      aria-label="Tareas pendientes"
      onClick={alCerrar}
    >
      <div className="my-auto w-full max-w-xl overflow-hidden rounded-[22px] border border-white/12 bg-[#11161D] shadow-[0_24px_80px_rgba(0,0,0,.6)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-red-400/40 bg-red-500/10">
              <AlertTriangle className="h-4 w-4 text-red-300" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.32em] text-[#C8A96B]">Mis tareas</p>
              <h2 className="mt-1 text-lg font-semibold text-white">
                {vacio ? "Todo al día" : pendientes.length === 1 ? "Te queda una tarea de días anteriores" : `Te quedan ${pendientes.length} tareas de días anteriores`}
              </h2>
            </div>
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="shrink-0 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/60 transition hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        {!vacio && (
          <ul className="max-h-[55vh] space-y-2 overflow-y-auto px-5 py-4">
            {pendientes.map((t) => (
              <li key={t.clave} className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                {/* basis-48 (19/11/2026): en el móvil el texto se quedaba en una columna de una palabra; ahora los botones bajan debajo. */}
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-medium text-white/90">{t.texto}</p>
                  <p className="text-xs text-red-300/80">
                    {rotuloDia(t.fecha)}
                    {t.prioridad === "alta" ? " · prioridad alta" : ""}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => marca(t)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-emerald-400/40 px-3 py-1 text-xs sm:min-h-0 sm:px-2.5 font-semibold text-emerald-300 hover:bg-emerald-500/10">
                    <Check className="h-3.5 w-3.5" /> Marcar hecha
                  </button>
                  <button type="button" onClick={() => aHoy(t)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-xs font-semibold text-white/75 sm:min-h-0 sm:px-2.5 hover:bg-white/10">
                    <ArrowDownToLine className="h-3.5 w-3.5" /> Pasar a hoy
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.08] px-5 py-3">
          {pendientes.length > 1 && (
            <button type="button" onClick={todasAHoy} className="rounded-full px-3 py-1.5 text-sm text-white/70 hover:text-white">
              Pasar todas a hoy
            </button>
          )}
          <Link
            href="/?tareas=1"
            onClick={() => {
              window.dispatchEvent(new Event(EVENTO_ABRIR));
              alCerrar();
            }}
            className="rounded-full bg-[#D8B45A] px-4 py-1.5 text-sm font-semibold text-[#0B0F14]"
          >
            Ir a mis tareas
          </Link>
        </div>
      </div>
    </div>
  );
}
