"use client";

/*
| LOS FILTROS COMUNES DEL BALÓN PARADO CON OPTA (11/12/2026)
|
| El analista: «análisis de ABP de Opta y nuestro mucho más visual, con todas
| las visualizaciones que permitan descargar esa imagen, a favor y en contra;
| los penaltis no se tienen en cuenta salvo que se quiera contar y que afecte
| a todo; que haya varios filtros o selectores o botones que afecten a todas
| las visualizaciones a la vez».
|
| Un solo juego de mandos para toda la pestaña «Categoría · Opta» de ABP a
| favor y en contra (y el área de datos «Balón parado equipo a equipo»):
| penaltis (fuera por defecto), qué saques, últimos N partidos, parte, cómo iba
| el marcador, con qué se remata, su grupo o la categoría y total o por
| partido. La barra va pegada arriba al bajar (en el móvil no: taparía media pantalla); cada gráfico la lee de aquí.
| Lo elegido se recuerda en el aparato (localStorage `abp-opta:filtros`).
*/

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";

import type { Remate, Saque } from "@/lib/opta-eventos";
import type { TipoAbpEq } from "@/lib/abp-equipos-opta";

export type FiltrosAbp = {
  penaltis: "sin" | "con";
  /** Los saques que entran (el penalti va aparte, con su botón). */
  saques: Exclude<TipoAbpEq, "penalti">[];
  /** Últimos N partidos de cada equipo; 0 = la temporada. */
  ventana: 0 | 10 | 5 | 3;
  parte: 0 | 1 | 2;
  marcador: "" | "Tied" | "Ahead" | "Behind";
  cuerpo: "" | "cabeza" | "pie";
  poblacion: "grupo" | "todos";
  escala: "total" | "pp";
};

export const SAQUES_FILTRO: {
  t: Exclude<TipoAbpEq, "penalti">;
  texto: string;
}[] = [
  { t: "corner", texto: "Córner" },
  { t: "falta", texto: "Falta lateral" },
  { t: "directa", texto: "Falta directa" },
  { t: "banda", texto: "Banda" },
];

export const FILTROS_INICIALES: FiltrosAbp = {
  penaltis: "sin",
  saques: ["corner", "falta", "directa", "banda"],
  ventana: 0,
  parte: 0,
  marcador: "",
  cuerpo: "",
  poblacion: "grupo",
  escala: "total",
};

const CLAVE = "abp-opta:filtros";

/** Los tipos de saque que cuentan (con el penalti si se pide). */
export const tiposDe = (f: FiltrosAbp): TipoAbpEq[] => [
  ...f.saques,
  ...(f.penaltis === "con" ? (["penalti"] as const) : []),
];

/** ¿Entra este remate con los filtros de parte, marcador y cuerpo? (El tipo y la ventana van en lib/abp-equipos-opta.ts.) */
export function admiteRemate(f: FiltrosAbp) {
  return (r: Remate) => {
    if (f.parte && r.parte !== f.parte) return false;
    if (f.marcador && r.marcador !== f.marcador) return false;
    if (f.cuerpo === "cabeza" && r.cuerpo !== "Head") return false;
    if (f.cuerpo === "pie" && r.cuerpo === "Head") return false;
    return true;
  };
}

/**
 * Los saques que entran: los últimos N partidos de cada equipo (el que saca a
 * favor; el que los recibe en contra), la parte y el marcador. Para el
 * evento a evento de córners, faltas y banda.
 */
export function filtraSaques(
  saques: Saque[],
  f: FiltrosAbp,
  lado: "favor" | "contra",
): Saque[] {
  let ok = saques;
  if (f.ventana) {
    const quien = (s: Saque) => (lado === "favor" ? s.teamId : s.rivalId);
    const fechas = new Map<string, Map<string, string>>();
    for (const s of saques) {
      const m = fechas.get(quien(s)) ?? new Map<string, string>();
      m.set(s.partido, s.fecha);
      fechas.set(quien(s), m);
    }
    const dentro = new Map(
      [...fechas].map(([id, m]) => [
        id,
        new Set(
          [...m]
            .sort((a, b) => a[1].localeCompare(b[1]))
            .slice(-f.ventana)
            .map(([p]) => p),
        ),
      ]),
    );
    ok = ok.filter((s) => dentro.get(quien(s))?.has(s.partido));
  }
  if (f.parte) ok = ok.filter((s) => s.parte === f.parte);
  if (f.marcador) ok = ok.filter((s) => s.marcador === f.marcador);
  return ok;
}

/** Los filtros en una línea, para el pie de cada imagen descargada. */
export function textoFiltros(f: FiltrosAbp) {
  const saques =
    f.saques.length === SAQUES_FILTRO.length
      ? "todos los saques"
      : SAQUES_FILTRO.filter((x) => f.saques.includes(x.t))
          .map((x) => x.texto.toLowerCase())
          .join(", ") || "ningún saque";
  return [
    saques,
    f.penaltis === "con" ? "con penaltis" : "sin penaltis",
    f.ventana ? `últimos ${f.ventana} partidos` : "toda la temporada",
    f.parte ? `${f.parte}.ª parte` : "",
    f.marcador
      ? { Tied: "empatando", Ahead: "ganando", Behind: "perdiendo" }[f.marcador]
      : "",
    f.cuerpo ? (f.cuerpo === "cabeza" ? "de cabeza" : "con el pie") : "",
    f.poblacion === "grupo" ? "su grupo" : "toda la categoría",
    f.escala === "pp" ? "por partido" : "total",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Lo que aplica al saque de banda, en una línea. */
export const textoBanda = (f: FiltrosAbp) =>
  [
    f.ventana ? `últimos ${f.ventana} partidos` : "toda la temporada",
    f.parte ? `${f.parte}.ª parte` : "",
    f.marcador
      ? { Tied: "empatando", Ahead: "ganando", Behind: "perdiendo" }[f.marcador]
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

type Valor = {
  f: FiltrosAbp;
  pon: (cambio: Partial<FiltrosAbp>) => void;
  reinicia: () => void;
};

const Contexto = createContext<Valor | null>(null);

function lee(): FiltrosAbp {
  if (typeof window === "undefined") return FILTROS_INICIALES;
  try {
    const g = JSON.parse(
      window.localStorage.getItem(CLAVE) ?? "null",
    ) as Partial<FiltrosAbp> | null;
    if (!g || typeof g !== "object") return FILTROS_INICIALES;
    const saques = Array.isArray(g.saques)
      ? g.saques.filter((t) => SAQUES_FILTRO.some((x) => x.t === t))
      : FILTROS_INICIALES.saques;
    return { ...FILTROS_INICIALES, ...g, saques };
  } catch {
    return FILTROS_INICIALES;
  }
}

export function ProveedorFiltrosAbp({ children }: { children: ReactNode }) {
  const [f, setF] = useState<FiltrosAbp>(FILTROS_INICIALES);
  /* Lo recordado se lee tras montar (en el servidor no hay localStorage). */
  useEffect(() => {
    const g = lee();
    if (JSON.stringify(g) !== JSON.stringify(FILTROS_INICIALES))
      queueMicrotask(() => setF(g));
  }, []);
  const valor = useMemo<Valor>(
    () => ({
      f,
      pon: (cambio) =>
        setF((a) => {
          const n = { ...a, ...cambio };
          try {
            window.localStorage.setItem(CLAVE, JSON.stringify(n));
          } catch {
            /* sin almacén: vale para esta visita */
          }
          return n;
        }),
      reinicia: () => {
        try {
          window.localStorage.removeItem(CLAVE);
        } catch {
          /* nada */
        }
        setF(FILTROS_INICIALES);
      },
    }),
    [f],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Los filtros de la pestaña; sin proveedor, los de inicio (y un estado propio). */
export function useFiltrosAbp(): Valor {
  const ctx = useContext(Contexto);
  const [propio, setPropio] = useState<FiltrosAbp>(FILTROS_INICIALES);
  if (ctx) return ctx;
  return {
    f: propio,
    pon: (c) => setPropio((a) => ({ ...a, ...c })),
    reinicia: () => setPropio(FILTROS_INICIALES),
  };
}

/* ------------------------------------------------------------------ */
/*  La barra                                                           */
/* ------------------------------------------------------------------ */

function Grupo<T extends string | number>({
  rotulo,
  valor,
  opciones,
  onChange,
}: {
  rotulo: string;
  valor: T;
  opciones: { k: T; t: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
        {rotulo}
      </span>
      <div
        role="radiogroup"
        aria-label={rotulo}
        className="flex flex-wrap gap-1"
      >
        {opciones.map((o) => {
          const activo = o.k === valor;
          return (
            <button
              key={String(o.k)}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onChange(o.k)}
              className={`min-h-8 rounded-lg border px-2.5 text-[12px] font-semibold transition max-sm:min-h-10 ${
                activo
                  ? "border-[#C8A96B]/70 bg-[#C8A96B]/20 text-white"
                  : "border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25 hover:text-white"
              }`}
            >
              {o.t}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** `modo` «banda»: sólo partidos, parte y marcador (los demás no aplican al saque de banda). */
export function BarraFiltrosAbp({
  lado,
  modo = "abp",
}: {
  lado: "favor" | "contra";
  modo?: "abp" | "banda";
}) {
  const { f, pon, reinicia } = useFiltrosAbp();
  /* En el móvil, plegada en una línea con el resumen (11/12/2026): desplegada ocupaba una pantalla entera. */
  const [abierta, setAbierta] = useState(false);
  /* Pegada arriba al bajar (tableta y portátil) se queda en una línea: abierta tapaba media pantalla del iPad. */
  const centinela = useRef<HTMLDivElement>(null);
  const [pegada, setPegada] = useState(false);
  useEffect(() => {
    const el = centinela.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) =>
      setPegada(!e.isIntersecting && e.boundingClientRect.top < 0),
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const cambiados = JSON.stringify(f) !== JSON.stringify(FILTROS_INICIALES);
  const alterna = (t: FiltrosAbp["saques"][number]) => {
    const n = f.saques.includes(t)
      ? f.saques.filter((x) => x !== t)
      : [...f.saques, t];
    /* Siempre queda al menos uno. */
    if (n.length)
      pon({
        saques: SAQUES_FILTRO.map((x) => x.t).filter((x) => n.includes(x)),
      });
  };
  return (
    <>
      <div ref={centinela} aria-hidden className="h-px" />
      <div
        className="relative z-30 -mx-1 sm:sticky sm:top-0 min-w-0 rounded-2xl border border-white/10 px-3 py-3 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.7)] backdrop-blur-md sm:px-4"
        style={{
          background:
            "color-mix(in srgb, var(--rmcf-surface, #0F151C) 88%, transparent)",
        }}
      >
        <div
          className={`${abierta ? "mb-2" : pegada ? "" : "sm:mb-2"} flex min-w-0 flex-wrap items-center gap-2`}
        >
          <SlidersHorizontal size={15} className="text-[#C8A96B]" aria-hidden />
          <p className="min-w-0 flex-1 text-[12.5px] font-semibold text-white">
            Filtros para todos los gráficos{" "}
            {lado === "favor" ? "a favor" : "en contra"}
            <span className="ml-2 font-normal text-white/50">
              {modo === "banda" ? textoBanda(f) : textoFiltros(f)}
            </span>
          </p>
          <button
            type="button"
            onClick={() => setAbierta((a) => !a)}
            aria-expanded={abierta}
            className={`inline-flex min-h-10 items-center gap-1 rounded-lg border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-3 text-[12px] font-semibold text-white sm:min-h-8 ${pegada ? "" : "sm:hidden"}`}
          >
            {abierta ? "Hecho" : "Cambiar"}
            <ChevronDown
              size={14}
              className={`transition-transform ${abierta ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
          {cambiados && (
            <button
              type="button"
              onClick={reinicia}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/15 px-2.5 text-[12px] text-white/75 hover:text-white"
            >
              <RotateCcw size={13} aria-hidden /> Quitar filtros
            </button>
          )}
        </div>
        <div
          className={`${abierta ? "grid" : pegada ? "hidden" : "hidden sm:grid"} min-w-0 grid-cols-1 gap-x-5 gap-y-2.5 sm:grid-cols-2 xl:grid-cols-4`}
        >
          {modo === "abp" && (
            <>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  Saques
                </span>
                <div
                  className="flex flex-wrap gap-1"
                  role="group"
                  aria-label="Qué saques"
                >
                  {SAQUES_FILTRO.map((x) => {
                    const activo = f.saques.includes(x.t);
                    return (
                      <button
                        key={x.t}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => alterna(x.t)}
                        className={`min-h-8 rounded-lg border px-2.5 text-[12px] font-semibold transition max-sm:min-h-10 ${activo ? "border-[#C8A96B]/70 bg-[#C8A96B]/20 text-white" : "border-white/10 bg-white/[0.03] text-white/50 line-through decoration-white/30 hover:text-white"}`}
                      >
                        {x.texto}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Grupo
                rotulo="Penaltis"
                valor={f.penaltis}
                onChange={(v) => pon({ penaltis: v })}
                opciones={[
                  { k: "sin", t: "Sin penaltis" },
                  { k: "con", t: "Con penaltis" },
                ]}
              />
              <Grupo
                rotulo="Comparar con"
                valor={f.poblacion}
                onChange={(v) => pon({ poblacion: v })}
                opciones={[
                  { k: "grupo", t: "Su grupo" },
                  { k: "todos", t: "Toda la categoría" },
                ]}
              />
              <Grupo
                rotulo="Cifras"
                valor={f.escala}
                onChange={(v) => pon({ escala: v })}
                opciones={[
                  { k: "total", t: "Total" },
                  { k: "pp", t: "Por partido" },
                ]}
              />
            </>
          )}
          <Grupo
            rotulo="Partidos"
            valor={f.ventana}
            onChange={(v) => pon({ ventana: v })}
            opciones={[
              { k: 0, t: "Temporada" },
              { k: 10, t: "Últimos 10" },
              { k: 5, t: "Últimos 5" },
              { k: 3, t: "Últimos 3" },
            ]}
          />
          <Grupo
            rotulo="Parte"
            valor={f.parte}
            onChange={(v) => pon({ parte: v })}
            opciones={[
              { k: 0, t: "Las dos" },
              { k: 1, t: "1.ª" },
              { k: 2, t: "2.ª" },
            ]}
          />
          <Grupo
            rotulo="Marcador al rematar"
            valor={f.marcador}
            onChange={(v) => pon({ marcador: v })}
            opciones={[
              { k: "", t: "Cualquiera" },
              { k: "Tied", t: "Empate" },
              { k: "Ahead", t: lado === "favor" ? "Ganando" : "Ellos ganan" },
              {
                k: "Behind",
                t: lado === "favor" ? "Perdiendo" : "Ellos pierden",
              },
            ]}
          />
          {modo === "abp" && (
            <Grupo
              rotulo="Remate"
              valor={f.cuerpo}
              onChange={(v) => pon({ cuerpo: v })}
              opciones={[
                { k: "", t: "Todos" },
                { k: "cabeza", t: "De cabeza" },
                { k: "pie", t: "Con el pie" },
              ]}
            />
          )}
        </div>
      </div>
    </>
  );
}
