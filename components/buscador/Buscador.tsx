"use client";

/*
| EL BUSCADOR (04/12/2026). Petición del analista: «un buscador en una sección
| nueva al que pueda pedir algo y me responda, y también a través de filtros;
| ambas cosas; que me saque a ese jugador con visualizadores top, modernos,
| tecnológicos, impactantes… y lo mismo con un equipo de las ligas que tenemos».
|
|   · Arriba, la pregunta en lenguaje normal: /api/buscador/pregunta la traduce
|     (Gemini, o el intérprete propio) a los MISMOS filtros de abajo, que se
|     quedan puestos para retocarlos a mano.
|   · Jugadores: Wyscout de cada liga (public/data/buscador-jugadores.json, lo
|     compacta scripts/buscador-datos.cjs). Equipos: ligas-comparativa.json.
|   · Ranking con la barra de cada bloque, constelación (cada uno en dos ejes
|     que se eligen) y la ficha: anillo del índice, radiografía de percentiles,
|     comparación con el primero y «se parece a».
| Las cuentas, en lib/buscador/modelo.ts.
*/

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, Loader2, RotateCcw, Search, SlidersHorizontal, Sparkles, Users, Shield, X } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, Panel, Segmented } from "@/components/abp/ui";
import { EsqueletoPantalla } from "@/components/ui/estados";
import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { tinta } from "@/components/data/graficas";
import {
  LIGAS_JUGADORES,
  META,
  METRICAS_EQUIPO,
  METRICAS_JUGADOR,
  PEDIDO_BASE,
  PERFILES,
  PERFILES_EQUIPO,
  ROLES,
  busca,
  buscaEquipos,
  descomprime,
  factorLiga,
  parecidos,
  percentilesPorLiga,
  type DatosBuscador,
  type DatosLigas,
  type Pedido,
  type Resultado,
  type ResultadoEquipo,
  type Rol,
} from "@/lib/buscador/modelo";

/* ------------------------------ colores ------------------------------ */

const COLOR_LIGA: Record<string, string> = {
  "premier-league": "#8E7CF0",
  laliga: "#E5484D",
  "serie-a": "#4F8FE8",
  "ligue-1": "#2EC4B6",
  champions: "#7FB3F0",
  "primera-rfef-g1": "#F59E0B",
  "primera-rfef-g2": "#C8A96B",
};
const COLOR_BLOQUE = ["#4F8FE8", "#2EC4B6", "#C8A96B", "#EC4899"];
const colorLiga = (s: string) => COLOR_LIGA[s] ?? "#8A94A6";
const NOMBRE_LIGA_EQ: Record<string, string> = { laliga: "LaLiga", "premier-league": "Premier", "serie-a": "Serie A", "primera-rfef-g1": "1.ª RFEF G1", "primera-rfef-g2": "1.ª RFEF G2" };

const num = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }));

const EJEMPLOS = [
  "Los mejores 6 de las grandes ligas",
  "Centrales zurdos sub-23 que ganen duelos aéreos",
  "Extremos que regateen y lleguen al área en Primera RFEF",
  "Un 9 goleador de menos de 25 años",
  "Equipos que presionan alto en LaLiga",
  "Los equipos más sólidos de nuestro grupo",
];

/* ------------------------------ la pantalla ------------------------------ */

export function Buscador() {
  const [jugadoresCrudo, setJugadoresCrudo] = useState<DatosBuscador | null>(null);
  const [ligasEq, setLigasEq] = useState<DatosLigas | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    Promise.all([fetch("/data/buscador-jugadores.json").then((r) => r.json()), fetch("/data/ligas-comparativa.json").then((r) => r.json())])
      .then(([j, e]) => {
        if (!vivo) return;
        setJugadoresCrudo(j);
        setLigasEq(e);
      })
      .catch(() => vivo && setFallo("No se han podido leer los datos del buscador."));
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-6 lg:px-10 xl:pr-16">
            <AbpHeader area="Datos y liga" title="Buscador" lead="Pide lo que buscas con tus palabras o con filtros: jugadores y equipos de todas las ligas que hay en la app, medidos contra los de su puesto en su liga." />
            {fallo ? (
              <p className="text-sm text-white/60">{fallo}</p>
            ) : !jugadoresCrudo || !ligasEq ? (
              <EsqueletoPantalla titulo="el buscador" />
            ) : (
              <Motor crudo={jugadoresCrudo} ligasEq={ligasEq} />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function Motor({ crudo, ligasEq }: { crudo: DatosBuscador; ligasEq: DatosLigas }) {
  const todos = useMemo(() => descomprime(crudo), [crudo]);
  const pre = useMemo(() => percentilesPorLiga(todos), [todos]);
  const [pedido, setPedido] = useState<Pedido>(PEDIDO_BASE);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [respuesta, setRespuesta] = useState<{ texto: string; motor: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);

  const cambia = (p: Partial<Pedido>) => {
    setPedido((x) => ({ ...x, ...p }));
    setSel(null);
  };
  const pregunta = async (t: string) => {
    const q = t.trim();
    if (!q) return;
    setTexto(q);
    setPensando(true);
    try {
      const r = await fetch("/api/buscador/pregunta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: q }) });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error ?? "sin respuesta");
      setPedido({ ...PEDIDO_BASE, ...d.pedido });
      setRespuesta({ texto: d.respuesta, motor: d.motor });
      setSel(null);
    } catch (e) {
      setRespuesta({ texto: `No he podido entender la pregunta (${(e as Error).message}). Usa los filtros.`, motor: "error" });
    } finally {
      setPensando(false);
    }
  };

  const jug = useMemo(() => (pedido.modo === "jugadores" ? busca(todos, pre, pedido) : []), [todos, pre, pedido]);
  const eqs = useMemo(() => (pedido.modo === "equipos" ? buscaEquipos(ligasEq, pedido) : []), [ligasEq, pedido]);

  return (
    <div className="space-y-5">
      <Pregunta texto={texto} setTexto={setTexto} pregunta={pregunta} pensando={pensando} />
      {respuesta && <Respuesta respuesta={respuesta} pedido={pedido} jug={jug} eqs={eqs} cierra={() => setRespuesta(null)} />}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          ariaLabel="Qué buscas"
          value={pedido.modo}
          onChange={(m) => cambia({ modo: m, ligas: [] })}
          options={[
            { key: "jugadores", label: "Jugadores" },
            { key: "equipos", label: "Equipos" },
          ]}
        />
        <button type="button" onClick={() => setFiltrosAbiertos((x) => !x)} aria-expanded={filtrosAbiertos} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm text-white/80 hover:bg-white/[0.05] lg:hidden">
          <SlidersHorizontal size={14} aria-hidden /> {filtrosAbiertos ? "Ocultar filtros" : "Filtros"}
        </button>
        <button type="button" onClick={() => { setPedido({ ...PEDIDO_BASE, modo: pedido.modo }); setRespuesta(null); setTexto(""); }} className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs text-white/55 hover:text-white">
          <RotateCcw size={13} aria-hidden /> Empezar de cero
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`${filtrosAbiertos ? "block" : "hidden"} lg:block`}>
          <Filtros pedido={pedido} cambia={cambia} ligasEq={ligasEq} ligasJug={crudo.ligas.map((l) => l.slug)} conteo={pedido.modo === "jugadores" ? jug.length : eqs.length} />
        </aside>
        <div className="min-w-0 space-y-5">
          {pedido.modo === "jugadores" ? <Jugadores res={jug} pedido={pedido} sel={sel} setSel={setSel} /> : <Equipos res={eqs} pedido={pedido} sel={sel} setSel={setSel} />}
        </div>
      </div>
      <p className="text-xs text-white/45">
        Jugadores: Wyscout de {crudo.ligas.map((l) => `${l.corto} (${l.jugadores.length})`).join(", ")}, al {new Date(crudo.generado).toLocaleDateString("es-ES")}. Equipos: los «Team Stats» de Wyscout de {ligasEq.ligas.map((l) => l.corto).join(", ")}. Cada uno se mide contra los de su puesto (o su liga) con 450′ o más; «ajustar por liga» multiplica por el nivel de la liga (élite 1; Primera RFEF 0,72).
      </p>
    </div>
  );
}

/* ------------------------------ la pregunta ------------------------------ */

function Pregunta({ texto, setTexto, pregunta, pensando }: { texto: string; setTexto: (t: string) => void; pregunta: (t: string) => void; pensando: boolean }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#C8A96B]/[0.09] via-white/[0.02] to-[#4F8FE8]/[0.08] p-4 sm:p-6">
      <style>{`@keyframes bus-giro{to{transform:rotate(360deg)}}@keyframes bus-brillo{0%,100%{opacity:.35}50%{opacity:.8}}.bus-halo{animation:bus-brillo 4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.bus-halo{animation:none}}`}</style>
      <span aria-hidden className="bus-halo pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#C8A96B] blur-[90px]" />
      <span aria-hidden className="bus-halo pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-[#4F8FE8] blur-[100px]" style={{ animationDelay: "2s" }} />
      <p className="relative flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
        <Sparkles size={14} aria-hidden /> Pregúntale
      </p>
      <form
        className="relative mt-2 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          pregunta(texto);
        }}
      >
        <label className="relative flex-1">
          <span className="sr-only">Qué buscas</span>
          <Search size={18} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/45" />
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="«Un 6 zurdo sub-23 que robe mucho y progrese» · «equipos que presionan alto en la Premier»"
            className="h-14 w-full rounded-2xl border border-white/15 bg-[#0B0F14]/70 pl-11 pr-4 text-base text-white shadow-[0_0_0_1px_rgba(200,169,107,0.12),0_12px_40px_-20px_rgba(200,169,107,0.6)] outline-none backdrop-blur placeholder:text-white/35 focus:border-[#C8A96B]/70"
          />
        </label>
        <button type="submit" disabled={pensando || !texto.trim()} className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#C8A96B] px-6 text-base font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-50">
          {pensando ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}
          {pensando ? "Pensando…" : "Buscar"}
        </button>
      </form>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {EJEMPLOS.map((e) => (
          <button key={e} type="button" onClick={() => pregunta(e)} className="min-h-[32px] rounded-full border border-white/12 bg-white/[0.04] px-3 text-xs text-white/75 transition hover:border-[#C8A96B]/60 hover:text-white">
            {e}
          </button>
        ))}
      </div>
    </section>
  );
}

function Respuesta({ respuesta, pedido, jug, eqs, cierra }: { respuesta: { texto: string; motor: string }; pedido: Pedido; jug: Resultado[]; eqs: ResultadoEquipo[]; cierra: () => void }) {
  const top = pedido.modo === "jugadores" ? jug.slice(0, 3).map((r) => `${r.j.nombre} (${r.j.equipo}, ${r.j.ligaCorto})`) : eqs.slice(0, 3).map((r) => `${r.nombre} (${r.ligaCorto})`);
  const total = pedido.modo === "jugadores" ? jug.length : eqs.length;
  return (
    <div className="relative flex gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#C8A96B] to-[#8E7CF0] text-[#0B0F14]">
        <Sparkles size={16} />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-white/90">{respuesta.texto}</p>
        {respuesta.motor !== "error" && (
          <p className="mt-1.5 text-white/75">
            {total ? (
              <>
                {total} {pedido.modo === "jugadores" ? "jugadores cumplen" : "equipos entran"}. Arriba: <b className="text-white">{top.join(" · ")}</b>.
              </>
            ) : (
              "Nadie cumple todo eso a la vez: afloja algún filtro (edad, minutos o lo que se exige)."
            )}
          </p>
        )}
        <p className="mt-1 text-[11px] text-white/40">{respuesta.motor === "local" ? "Interpretado sin IA (Gemini no ha contestado)" : respuesta.motor === "error" ? "" : `Interpretado con ${respuesta.motor}`} · los filtros de la izquierda ya están puestos: retócalos a tu gusto.</p>
      </div>
      <button type="button" onClick={cierra} aria-label="Cerrar la respuesta" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/45 hover:text-white">
        <X size={16} />
      </button>
    </div>
  );
}

/* ------------------------------ los filtros ------------------------------ */

function Chip({ on, children, onClick, color }: { on: boolean; children: ReactNode; onClick: () => void; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 text-xs transition"
      style={{ borderColor: on ? (color ?? "#C8A96B") : "rgb(var(--rmcf-ink-rgb) / .14)", background: on ? `color-mix(in srgb, ${color ?? "#C8A96B"} 18%, transparent)` : "transparent", color: on ? undefined : "rgb(var(--rmcf-ink-rgb) / .7)" }}
    >
      {color && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: color }} />}
      {children}
    </button>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">{titulo}</p>
      {children}
    </div>
  );
}

function Filtros({ pedido, cambia, ligasEq, ligasJug, conteo }: { pedido: Pedido; cambia: (p: Partial<Pedido>) => void; ligasEq: DatosLigas; ligasJug: string[]; conteo: number }) {
  /* Sólo las ligas con datos (la Ligue 1 y la Champions entran cuando las baje la descarga mensual). */
  const ligas = pedido.modo === "jugadores" ? LIGAS_JUGADORES.filter((l) => ligasJug.includes(l.slug)).map((l) => ({ slug: l.slug, corto: l.corto })) : ligasEq.ligas.map((l) => ({ slug: l.slug, corto: l.corto }));
  const conmuta = (s: string) => cambia({ ligas: pedido.ligas.includes(s) ? pedido.ligas.filter((x) => x !== s) : [...pedido.ligas, s] });
  const perfil = pedido.rol ? PERFILES[pedido.rol] : null;
  const input = "h-9 w-full rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white";
  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4 lg:sticky lg:top-24">
      <p className="text-sm text-white/70">
        <b className="text-xl font-semibold text-white tabular-nums">{conteo}</b> {pedido.modo === "jugadores" ? "jugadores" : "equipos"}
      </p>
      <Grupo titulo="Ligas (ninguna = todas)">
        <div className="flex flex-wrap gap-1.5">
          {ligas.map((l) => (
            <Chip key={l.slug} on={pedido.ligas.includes(l.slug)} onClick={() => conmuta(l.slug)} color={colorLiga(l.slug)}>
              {l.corto}
            </Chip>
          ))}
        </div>
      </Grupo>
      {pedido.modo === "jugadores" ? (
        <>
          <Grupo titulo="Puesto">
            <div className="flex flex-wrap gap-1.5">
              {ROLES.map((r) => (
                <Chip key={r.k} on={pedido.rol === r.k} onClick={() => cambia({ rol: pedido.rol === r.k ? null : r.k, pesos: {}, exige: pedido.exige })}>
                  {r.nombre}
                </Chip>
              ))}
            </div>
          </Grupo>
          <div className="grid grid-cols-2 gap-2">
            <Grupo titulo="Edad desde">
              <input type="number" min={15} max={45} value={pedido.edadMin ?? ""} onChange={(e) => cambia({ edadMin: e.target.value ? Number(e.target.value) : null })} className={input} aria-label="Edad mínima" />
            </Grupo>
            <Grupo titulo="Hasta">
              <input type="number" min={15} max={45} value={pedido.edadMax ?? ""} onChange={(e) => cambia({ edadMax: e.target.value ? Number(e.target.value) : null })} className={input} aria-label="Edad máxima" />
            </Grupo>
            <Grupo titulo="Minutos">
              <select value={pedido.minutos} onChange={(e) => cambia({ minutos: Number(e.target.value) })} className={input} aria-label="Minutos mínimos">
                {[180, 450, 600, 900, 1200].map((m) => (
                  <option key={m} value={m}>
                    {m}′ o más
                  </option>
                ))}
              </select>
            </Grupo>
            <Grupo titulo="Pie">
              <select value={pedido.pie} onChange={(e) => cambia({ pie: e.target.value as Pedido["pie"] })} className={input} aria-label="Pie">
                <option value="">Cualquiera</option>
                <option value="izquierdo">Zurdo</option>
                <option value="derecho">Diestro</option>
              </select>
            </Grupo>
          </div>
          {perfil && (
            <Grupo titulo="Qué pesa más (perfil del puesto)">
              <div className="space-y-2">
                {perfil.map((b, i) => {
                  const w = pedido.pesos[b.k] ?? b.peso;
                  return (
                    <label key={b.k} className="block text-xs text-white/75">
                      <span className="flex justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR_BLOQUE[i] }} />
                          {b.nombre}
                        </span>
                        <span className="tabular-nums text-white/50">{Math.round(w * 100)}</span>
                      </span>
                      <input type="range" min={0} max={1} step={0.05} value={w} onChange={(e) => cambia({ pesos: { ...pedido.pesos, [b.k]: Number(e.target.value) } })} className="h-8 w-full" style={{ accentColor: COLOR_BLOQUE[i] }} aria-label={`Peso de ${b.nombre}`} />
                    </label>
                  );
                })}
              </div>
            </Grupo>
          )}
          <Grupo titulo="Que destaque en (percentil en su liga)">
            <div className="space-y-1.5">
              {pedido.exige.map((e) => (
                <div key={e.k} className="flex items-center gap-2 text-xs">
                  <span className="flex-1 truncate text-white/80">{META.get(e.k)?.nombre}</span>
                  <select value={e.p} onChange={(ev) => cambia({ exige: pedido.exige.map((x) => (x.k === e.k ? { ...x, p: Number(ev.target.value) } : x)) })} className="h-8 rounded-md border border-white/10 bg-[#0B0F14] px-1 text-xs text-white" aria-label={`Percentil mínimo de ${META.get(e.k)?.nombre}`}>
                    {[50, 60, 70, 80, 90].map((p) => (
                      <option key={p} value={p}>
                        P{p}+
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => cambia({ exige: pedido.exige.filter((x) => x.k !== e.k) })} aria-label="Quitar" className="grid h-8 w-8 place-items-center rounded-md text-white/45 hover:text-white">
                    <X size={13} />
                  </button>
                </div>
              ))}
              <select value="" onChange={(e) => e.target.value && cambia({ exige: [...pedido.exige, { k: e.target.value, p: 70 }] })} className={input} aria-label="Añadir una métrica que tenga que destacar">
                <option value="">+ Añadir una métrica…</option>
                {METRICAS_JUGADOR.filter((m) => !pedido.exige.some((x) => x.k === m.k)).map((m) => (
                  <option key={m.k} value={m.k}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          </Grupo>
        </>
      ) : (
        <Grupo titulo="Qué tipo de equipo (perfiles de juego)">
          <div className="space-y-2">
            {PERFILES_EQUIPO.map((pf, i) => {
              const w = pedido.perfilEquipo[pf.k] ?? 0;
              return (
                <label key={pf.k} className="block text-xs text-white/75">
                  <span className="flex justify-between">
                    <span>{pf.nombre}</span>
                    <span className="tabular-nums text-white/50">{Math.round(w * 100)}</span>
                  </span>
                  <input type="range" min={0} max={1} step={0.05} value={w} onChange={(e) => cambia({ perfilEquipo: { ...pedido.perfilEquipo, [pf.k]: Number(e.target.value) } })} className="h-8 w-full" style={{ accentColor: COLOR_BLOQUE[i % 4] }} aria-label={`Peso de ${pf.nombre}`} />
                </label>
              );
            })}
          </div>
        </Grupo>
      )}
      <label className="flex min-h-[36px] items-center gap-2 text-sm text-white/75">
        <input type="checkbox" checked={pedido.ajusteLiga} onChange={(e) => cambia({ ajusteLiga: e.target.checked })} className="accent-[#C8A96B]" />
        Ajustar por nivel de liga
      </label>
      <Grupo titulo="Nombre (opcional)">
        <input value={pedido.nombre} onChange={(e) => cambia({ nombre: e.target.value })} placeholder={pedido.modo === "jugadores" ? "Jugador o equipo" : "Equipo"} className={input} aria-label="Buscar por nombre" />
      </Grupo>
    </div>
  );
}

/* ------------------------------ jugadores ------------------------------ */

function Jugadores({ res, pedido, sel, setSel }: { res: Resultado[]; pedido: Pedido; sel: string | null; setSel: (id: string | null) => void }) {
  const lista = res.slice(0, pedido.n);
  const elegido = res.find((r) => r.j.id === sel) ?? lista[0] ?? null;
  if (!lista.length) return <Panel title="Nadie cumple todo" icon={Search}><p className="text-sm text-white/60">Afloja algún filtro: edad, minutos, ligas o lo que se exige.</p></Panel>;
  return (
    <>
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel title={`Los ${lista.length} primeros`} subtitle={`${pedido.rol ? ROLES.find((r) => r.k === pedido.rol)?.plural : "Todos los puestos"} · índice de 0 a 100${pedido.ajusteLiga ? ", ajustado por liga" : ""}`} icon={Users} bodyClassName="p-2 sm:p-3">
          <ol className="max-h-[720px] space-y-1 overflow-y-auto pr-1">
            {lista.map((r, i) => (
              <li key={r.j.id}>
                <FilaJugador r={r} i={i} on={elegido?.j.id === r.j.id} onClick={() => setSel(r.j.id)} />
              </li>
            ))}
          </ol>
        </Panel>
        {elegido && <FichaJugador r={elegido} todos={res} primero={lista[0]} setSel={setSel} />}
      </div>
      <Constelacion res={lista} sel={elegido?.j.id ?? null} setSel={setSel} />
    </>
  );
}

function FilaJugador({ r, i, on, onClick }: { r: Resultado; i: number; on: boolean; onClick: () => void }) {
  const perfil = r.j.rol ? PERFILES[r.j.rol] : [];
  return (
    <button type="button" onClick={onClick} className={`group grid w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-2 text-left transition ${on ? "bg-white/[0.07] ring-1 ring-[#C8A96B]/50" : "hover:bg-white/[0.04]"}`}>
      <span className={`text-center font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold tabular-nums ${i < 3 ? "text-[#C8A96B]" : "text-white/40"}`}>{i + 1}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">{r.j.nombre}</span>
          <span className="shrink-0 rounded-full px-1.5 text-[11px] font-medium" style={{ background: `color-mix(in srgb, ${colorLiga(r.j.liga)} 20%, transparent)`, color: colorLiga(r.j.liga) }}>
            {r.j.ligaCorto}
          </span>
        </span>
        <span className="block truncate text-xs text-white/50">
          {r.j.equipo} · {r.j.edad ?? "?"} años · {r.j.min}′ · {r.j.posicion.split(",")[0]}
        </span>
        <span className="mt-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {r.bloques.map((b, k) => (
            <span key={b.k} className="h-full rounded-full" style={{ width: `${(perfil[k]?.peso ?? 0.3) * 100}%`, background: `linear-gradient(90deg, ${COLOR_BLOQUE[k]} ${b.p}%, rgb(var(--rmcf-ink-rgb) / .08) ${b.p}%)` }} />
          ))}
        </span>
      </span>
      <span className="text-right">
        <span className="block font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold leading-none text-white tabular-nums">{Math.round(r.ajustado)}</span>
        <span className="text-[11px] text-white/40">índice</span>
      </span>
    </button>
  );
}

/* El anillo del índice: el arco crece al aparecer. */
function Anillo({ valor, color, rotulo }: { valor: number; color: string; rotulo: string }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 130 130" className="h-28 w-28 shrink-0" role="img" aria-label={`${rotulo}: ${Math.round(valor)} de 100`}>
      <style>{`@keyframes bus-arco{from{stroke-dashoffset:${C}}}`}</style>
      <circle cx={65} cy={65} r={R} fill="none" stroke={tinta(0.1)} strokeWidth={10} />
      <circle cx={65} cy={65} r={R} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - valor / 100)} transform="rotate(-90 65 65)" style={{ animation: "bus-arco 1s cubic-bezier(.2,.7,.2,1)", filter: `drop-shadow(0 0 6px ${color})` }} />
      <text x={65} y={68} textAnchor="middle" fontSize={34} fontWeight={700} fill={tinta(0.95)}>
        {Math.round(valor)}
      </text>
      <text x={65} y={88} textAnchor="middle" fontSize={11} fill={tinta(0.55)}>
        {rotulo}
      </text>
    </svg>
  );
}

function FichaJugador({ r, todos, primero, setSel }: { r: Resultado; todos: Resultado[]; primero: Resultado; setSel: (id: string) => void }) {
  const [compara, setCompara] = useState(false);
  const perfil = PERFILES[r.j.rol as Rol];
  const claves = [...new Set(perfil.flatMap((b) => b.metricas.map(([k]) => k)))];
  const cunas: CunaPercentil[] = claves.map((k) => {
    const m = META.get(k)!;
    const v = r.j.v[k];
    return { nombre: m.corto, valor: v == null ? "—" : `${num(v, m.dec)}${m.pct ? " %" : ""}`, percentil: Math.round(r.pcts[k] ?? 0), lado: m.lado, ayuda: m.nombre, clave: k };
  });
  const otro = compara && primero.j.id !== r.j.id ? primero : null;
  const gemelos = parecidos(r, todos, 3);
  const color = colorLiga(r.j.liga);
  return (
    <Panel title="La ficha" subtitle="Percentil contra los de su puesto en su liga (450′ o más)" icon={Sparkles}>
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-40 blur-3xl" style={{ background: color }} />
        <div className="relative flex flex-wrap items-center gap-4">
          <Anillo valor={r.ajustado} color={color} rotulo="índice" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color }}>
              {r.j.ligaCorto} · {ROLES.find((x) => x.k === r.j.rol)?.nombre}
            </p>
            <h3 className="truncate text-2xl font-semibold text-white">{r.j.nombre}</h3>
            <p className="text-sm text-white/60">
              {r.j.equipo} · {r.j.edad ?? "?"} años · {r.j.pie || "pie ?"}
              {r.j.altura ? ` · ${r.j.altura} cm` : ""} · {r.j.min}′ en {r.j.pj ?? "?"} partidos
            </p>
            <div className="mt-2 space-y-1">
              {r.bloques.map((b, i) => (
                <div key={b.k} className="grid grid-cols-[120px_1fr_32px] items-center gap-2 text-xs">
                  <span className="truncate text-white/70">{b.nombre}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${b.p}%`, background: COLOR_BLOQUE[i], boxShadow: `0 0 10px ${COLOR_BLOQUE[i]}` }} />
                  </span>
                  <span className="text-right tabular-nums text-white">{Math.round(b.p)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        {r.j.liga !== "premier-league" && r.j.liga !== "champions" && <p className="relative mt-2 text-[11px] text-white/45">Sin ajustar, {Math.round(r.indice)}; su liga pesa {factorLiga(r.j.liga).toLocaleString("es-ES")}.</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {primero.j.id !== r.j.id && (
          <label className="inline-flex min-h-[36px] items-center gap-2 text-sm text-white/75">
            <input type="checkbox" checked={compara} onChange={(e) => setCompara(e.target.checked)} className="accent-[#C8A96B]" />
            Comparar con el n.º 1 ({primero.j.nombre})
          </label>
        )}
      </div>
      <RadiografiaPercentiles cunas={cunas} acento={color} centro={r.j.nombre.split(" ").slice(-1)[0]} superpuestos={otro ? [{ nombre: otro.j.nombre, color: "#C8A96B", percentiles: claves.map((k) => (otro.pcts[k] == null ? null : Math.round(otro.pcts[k]!))) }] : undefined} />
      {gemelos.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Se parece a</p>
          <div className="flex flex-wrap gap-2">
            {gemelos.map(({ r: g, s }) => (
              <button key={g.j.id} type="button" onClick={() => setSel(g.j.id)} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs hover:border-white/25">
                <span className="block font-semibold text-white">{g.j.nombre}</span>
                <span className="text-white/55">
                  {g.j.equipo} · {g.j.ligaCorto} · {Math.round(s * 100)} % parecido
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

/* La constelación: cada uno en dos ejes que se eligen; el tamaño, su índice. */
function Constelacion({ res, sel, setSel }: { res: Resultado[]; sel: string | null; setSel: (id: string) => void }) {
  const rol = res[0]?.j.rol;
  const mismos = rol && res.every((r) => r.j.rol === rol);
  const ejes = mismos ? PERFILES[rol!].map((b) => ({ k: b.k, nombre: b.nombre })) : [];
  const [ex, setEx] = useState(0);
  const [ey, setEy] = useState(1);
  const [encima, setEncima] = useState<string | null>(null);
  /* Nombres: los 5 primeros y el elegido, todos o ninguno (04/12/2026, el analista: «que en todos salgan las opciones»). */
  const [nombres, setNombres] = useState<"destacados" | "todos" | "ninguno">("destacados");
  if (!mismos || ejes.length < 2) return null;
  const ix = Math.min(ex, ejes.length - 1);
  const iy = Math.min(ey, ejes.length - 1) === ix ? (ix + 1) % ejes.length : Math.min(ey, ejes.length - 1);
  const W = 1000;
  const H = 560;
  const P = 56;
  const X = (p: number) => P + (p / 100) * (W - P - 20);
  const Y = (p: number) => H - P - (p / 100) * (H - P - 20);
  const foco = encima ?? sel;
  return (
    <Panel title="La constelación" subtitle="Cada punto, un jugador de la lista; el tamaño, su índice; el color, su liga. Arriba a la derecha, los que lo hacen todo" icon={Sparkles}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-white/55">Eje horizontal</span>
        <select value={ix} onChange={(e) => setEx(Number(e.target.value))} className="h-9 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white" aria-label="Eje horizontal">
          {ejes.map((e, i) => (
            <option key={e.k} value={i}>
              {e.nombre}
            </option>
          ))}
        </select>
        <span className="text-white/55">vertical</span>
        <select value={iy} onChange={(e) => setEy(Number(e.target.value))} className="h-9 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white" aria-label="Eje vertical">
          {ejes.map((e, i) => (
            <option key={e.k} value={i}>
              {e.nombre}
            </option>
          ))}
        </select>
        <span className="ml-auto">
          <Segmented
            ariaLabel="Nombres"
            value={nombres}
            onChange={setNombres}
            options={[
              { key: "destacados", label: "Destacados" },
              { key: "todos", label: `Todos (${res.length})` },
              { key: "ninguno", label: "Ninguno" },
            ]}
          />
        </span>
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[560px]" role="img" aria-label="Constelación de jugadores">
          <defs>
            <radialGradient id="bus-fondo" cx="80%" cy="15%" r="80%">
              <stop offset="0" stopColor="#C8A96B" stopOpacity="0.16" />
              <stop offset="1" stopColor="#C8A96B" stopOpacity="0" />
            </radialGradient>
            <filter id="bus-luz" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect x={X(50)} y={Y(100)} width={X(100) - X(50)} height={Y(50) - Y(100)} fill="url(#bus-fondo)" rx={12} />
          {[0, 25, 50, 75, 100].map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={Y(0)} y2={Y(100)} stroke={tinta(t === 50 ? 0.25 : 0.08)} strokeDasharray={t === 50 ? "5 5" : undefined} />
              <line x1={X(0)} x2={X(100)} y1={Y(t)} y2={Y(t)} stroke={tinta(t === 50 ? 0.25 : 0.08)} strokeDasharray={t === 50 ? "5 5" : undefined} />
              <text x={X(t)} y={H - P + 22} textAnchor="middle" fontSize={13} fill={tinta(0.5)}>
                P{t}
              </text>
              <text x={P - 10} y={Y(t) + 4} textAnchor="end" fontSize={13} fill={tinta(0.5)}>
                P{t}
              </text>
            </g>
          ))}
          <text x={W - 24} y={Y(100) + 18} textAnchor="end" fontSize={14} fontWeight={700} fill="#C8A96B">
            LO HACEN TODO
          </text>
          <text x={X(50)} y={H - 10} textAnchor="middle" fontSize={14} fill={tinta(0.65)}>
            {ejes[ix].nombre} →
          </text>
          <text x={16} y={Y(50)} textAnchor="middle" fontSize={14} fill={tinta(0.65)} transform={`rotate(-90 16 ${Y(50)})`}>
            {ejes[iy].nombre} →
          </text>
          {[...res].reverse().map((r, k) => {
            const x = X(r.bloques[ix].p);
            const y = Y(r.bloques[iy].p);
            const rad = 5 + (r.ajustado / 100) * 12;
            const c = colorLiga(r.j.liga);
            const on = foco === r.j.id;
            const rotulo = on || (nombres === "todos" ? true : nombres === "destacados" ? res.indexOf(r) < 5 : false);
            return (
              <g key={r.j.id} style={{ cursor: "pointer" }} onClick={() => setSel(r.j.id)} onMouseEnter={() => setEncima(r.j.id)} onMouseLeave={() => setEncima(null)} opacity={foco && !on ? 0.45 : 1}>
                <circle cx={x} cy={y} r={rad + 6} fill="transparent" />
                <circle cx={x} cy={y} r={rad} fill={c} fillOpacity={0.75} stroke={on ? tinta(0.95) : c} strokeWidth={on ? 3 : 1.5} filter={on || res.indexOf(r) < 3 ? "url(#bus-luz)" : undefined} style={{ transition: "all .3s", animation: `bus-entra .6s ${Math.min(k * 15, 600)}ms both` }} />
                {rotulo && (
                  <text x={x + rad + 5} y={y + 4} fontSize={on ? 15 : 13} fontWeight={on ? 700 : 500} fill={tinta(on ? 0.95 : 0.75)} pointerEvents="none">
                    {r.j.nombre}
                  </text>
                )}
              </g>
            );
          })}
          <style>{`@keyframes bus-entra{from{opacity:0;transform:translateY(8px)}}`}</style>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-white/60">
        {[...new Set(res.map((r) => r.j.liga))].map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: colorLiga(l) }} /> {res.find((r) => r.j.liga === l)?.j.ligaCorto}
          </span>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------ equipos ------------------------------ */

const CUNAS_EQUIPO = ["xg", "tiros", "toquesArea", "posesion", "pasesPct", "progresivos", "ppda", "recAltas", "duelosPct", "xgContra", "tirosContra", "abpRemate"];

function Equipos({ res, pedido, sel, setSel }: { res: ResultadoEquipo[]; pedido: Pedido; sel: string | null; setSel: (id: string | null) => void }) {
  const lista = res.slice(0, pedido.n);
  const idDe = (r: ResultadoEquipo) => `${r.liga}|${r.nombre}`;
  const elegido = res.find((r) => idDe(r) === sel) ?? lista[0] ?? null;
  const activos = Object.entries(pedido.perfilEquipo).filter(([, w]) => w > 0).map(([k]) => PERFILES_EQUIPO.find((p) => p.k === k)?.nombre).filter(Boolean);
  if (!lista.length) return <Panel title="Ningún equipo" icon={Shield}><p className="text-sm text-white/60">Elige otra liga o quita el nombre.</p></Panel>;
  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Panel title={`Los ${lista.length} primeros`} subtitle={`Perfil: ${activos.join(" + ") || "mejor en general"}${pedido.ajusteLiga ? " · ajustado por liga" : ""}`} icon={Shield} bodyClassName="p-2 sm:p-3">
        <ol className="max-h-[720px] space-y-1 overflow-y-auto pr-1">
          {lista.map((r, i) => (
            <li key={idDe(r)}>
              <button type="button" onClick={() => setSel(idDe(r))} className={`grid w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-2 text-left transition ${elegido && idDe(elegido) === idDe(r) ? "bg-white/[0.07] ring-1 ring-[#C8A96B]/50" : "hover:bg-white/[0.04]"}`}>
                <span className={`text-center font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold tabular-nums ${i < 3 ? "text-[#C8A96B]" : "text-white/40"}`}>{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-white">{r.nombre}</span>
                    <span className="shrink-0 rounded-full px-1.5 text-[11px] font-medium" style={{ background: `color-mix(in srgb, ${colorLiga(r.liga)} 20%, transparent)`, color: colorLiga(r.liga) }}>
                      {NOMBRE_LIGA_EQ[r.liga] ?? r.ligaCorto}
                    </span>
                  </span>
                  <span className="mt-1 flex h-1.5 gap-0.5" aria-hidden>
                    {r.perfiles.slice(1, 7).map((p, k) => (
                      <span key={p.k} className="h-full flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${COLOR_BLOQUE[k % 4]} ${p.p}%, rgb(var(--rmcf-ink-rgb) / .08) ${p.p}%)` }} title={`${p.nombre}: P${Math.round(p.p)}`} />
                    ))}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold leading-none text-white tabular-nums">{Math.round(r.ajustado)}</span>
                  <span className="text-[11px] text-white/40">{r.pj} PJ</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Panel>
      {elegido && <FichaEquipo r={elegido} todos={res} setSel={(id) => setSel(id)} />}
    </div>
  );
}

function FichaEquipo({ r, todos, setSel }: { r: ResultadoEquipo; todos: ResultadoEquipo[]; setSel: (id: string) => void }) {
  const color = colorLiga(r.liga);
  const meta = new Map(METRICAS_EQUIPO.map((m) => [m.id, m]));
  const cunas: CunaPercentil[] = CUNAS_EQUIPO.filter((k) => meta.has(k)).map((k) => {
    const m = meta.get(k)!;
    const ofensiva = ["ataque", "balon"].includes(m.grupo);
    return { nombre: m.nombre, valor: `${num(r.v[k], m.dec)}${m.unidad === "%" ? " %" : ""}`, percentil: Math.round(r.pcts[k] ?? 0), lado: ofensiva ? "con" : "sin", ayuda: m.que, clave: k };
  });
  /* Los que más se le parecen en estilo, en cualquier liga (perfiles de juego). */
  const vec = (x: ResultadoEquipo) => x.perfiles.map((p) => p.p - 50);
  const a = vec(r);
  const gemelos = todos
    .filter((x) => !(x.nombre === r.nombre && x.liga === r.liga))
    .map((x) => {
      const b = vec(x);
      return { x, s: a.reduce((acc, v, i) => acc + v * b[i], 0) / ((Math.hypot(...a) || 1) * (Math.hypot(...b) || 1)) };
    })
    .sort((p, q) => q.s - p.s)
    .slice(0, 3);
  return (
    <Panel title="La ficha del equipo" subtitle="Percentil en su liga (en defensa, más alto = concede menos)" icon={Sparkles}>
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-40 blur-3xl" style={{ background: color }} />
        <div className="relative flex flex-wrap items-center gap-4">
          <Anillo valor={r.ajustado} color={color} rotulo="índice" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color }}>
              {NOMBRE_LIGA_EQ[r.liga] ?? r.ligaCorto} · {r.pj} partidos
            </p>
            <h3 className="truncate text-2xl font-semibold text-white">{r.nombre}</h3>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {r.perfiles.map((p, i) => (
                <div key={p.k} className="grid grid-cols-[110px_1fr_28px] items-center gap-2 text-xs">
                  <span className="truncate text-white/70">{p.nombre}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <span className="block h-full rounded-full" style={{ width: `${p.p}%`, background: COLOR_BLOQUE[i % 4] }} />
                  </span>
                  <span className="text-right tabular-nums text-white">{Math.round(p.p)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3">
        <RadiografiaPercentiles cunas={cunas} acento={color} centro={r.nombre.split(" ")[0]} />
      </div>
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Juega parecido</p>
        <div className="flex flex-wrap gap-2">
          {gemelos.map(({ x, s }) => (
            <button key={`${x.liga}|${x.nombre}`} type="button" onClick={() => setSel(`${x.liga}|${x.nombre}`)} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs hover:border-white/25">
              <span className="block font-semibold text-white">{x.nombre}</span>
              <span className="text-white/55">
                {NOMBRE_LIGA_EQ[x.liga] ?? x.ligaCorto} · {Math.round(s * 100)} % parecido
              </span>
            </button>
          ))}
        </div>
      </div>
    </Panel>
  );
}
