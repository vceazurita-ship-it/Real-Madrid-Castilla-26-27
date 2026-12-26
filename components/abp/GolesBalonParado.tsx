"use client";

/**
 * GOLES A BALÓN PARADO (19/12/2026) — /abp-goles.
 *
 * Lo de setpiecegoals.com (cada gol a balón parado con minuto, autor, tipo y
 * vídeo, filtrable por liga, jornada y equipo), montado con nuestros eventos
 * de Wyscout y con más: nuestra categoría, Segunda y Champions además de las
 * cinco grandes, el lanzador, la cabeza, el xG, el peso del ABP en el gol de
 * cada liga y el equipo a equipo a favor y en contra. El dato y las reglas
 * viven en `lib/abp-goles.ts`; se renueva solo cada día con la tarea «RMCF
 * Castilla - ABP de cada jornada».
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { Antetitulo } from "@/components/ui/Migas";
import { Bloque, Heroe, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { COLOR_TIPO_ABP, CSS_TIPOS_ABP } from "@/components/data/AbpDefensivoEquipos";
import type { TipoAccion } from "@/lib/abp-lab/acciones";
import {
  CINCO_GRANDES,
  ES_CATEGORIA,
  TIPOS_GOL,
  formato,
  porTipo,
  suma,
  textoTipo,
  videoDelGol,
  type AbpGoles,
  type CompeticionGoles,
  type GolAbp,
} from "@/lib/abp-goles";

const { dec } = formato;

let enVuelo: Promise<AbpGoles> | null = null;

const trae = () => {
  enVuelo ??= fetch("/data/abp-goles.json", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<AbpGoles>) : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      enVuelo = null;
      throw e;
    });
  return enVuelo;
};

/*
| El gol en Opta (26/12/2026, «que lleve al gol en Opta, no al resumen de
| YouTube»): scripts/abp-goles-opta.mjs casa cada gol de la lista con su
| partido y su segundo en Opta y lo deja en `opta:abp-goles`. Con eso,
| VideoOpta abre el corte de B2 si lo hay o el Event Log de ProVision.
*/
type GolesOpta = Record<string, [string, string, number, number]>;

let optaEnVuelo: Promise<GolesOpta> | null = null;

const traeOpta = () => {
  optaEnVuelo ??= fetch("/api/docs?key=opta%3Aabp-goles")
    .then((r) => (r.ok ? (r.json() as Promise<{ data?: { goles?: GolesOpta } }>) : null))
    .then((j) => j?.data?.goles ?? {})
    .catch(() => {
      optaEnVuelo = null;
      return {} as GolesOpta;
    });
  return optaEnVuelo;
};

const claveOpta = (g: GolAbp) => `${g.id}|${g.min}|${g.parte ?? ""}`;

type FiltroTipo = "todos" | TipoAccion;
type Lado = "favor" | "contra";

const fecha = (f: string) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

/** Una barra apilada por tipo de saque. */
function BarraTipos({ cuenta, max, alto = 10, titulo }: { cuenta: Partial<Record<TipoAccion, number>>; max: number; alto?: number; titulo: string }) {
  return (
    <div className="flex w-full overflow-hidden rounded-full bg-white/[0.06]" style={{ height: alto }} role="img" aria-label={titulo} title={titulo}>
      {TIPOS_GOL.map(({ t }) => {
        const n = cuenta[t] ?? 0;
        if (!n || !max) return null;
        return <span key={t} style={{ width: `${(n / max) * 100}%`, background: COLOR_TIPO_ABP[t] }} />;
      })}
    </div>
  );
}

function Leyenda({ cuenta }: { cuenta?: Partial<Record<TipoAccion, number>> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65" aria-label="Leyenda: tipo de saque">
      {TIPOS_GOL.map(({ t, texto }) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_TIPO_ABP[t] }} />
          {texto}
          {cuenta && <span className="font-mono tabular-nums text-white/45">{cuenta[t] ?? 0}</span>}
        </span>
      ))}
    </div>
  );
}

const selectCls = "min-h-[34px] max-w-full rounded-xl border border-white/10 bg-[#121820] px-3 text-xs text-white/85";

export function GolesBalonParado() {
  const params = useSearchParams();
  const router = useRouter();
  const [datos, setDatos] = useState<AbpGoles | null>(null);
  const [fallo, setFallo] = useState(false);

  const [liga, setLiga] = useState<string>(params.get("liga") ?? "");
  const [equipo, setEquipo] = useState<string>(params.get("equipo") ?? "");
  const [jornada, setJornada] = useState<string>(params.get("jornada") ?? "");
  const [tipo, setTipo] = useState<FiltroTipo>("todos");
  const [lado, setLado] = useState<Lado>("favor");
  const [conPenaltis, setConPenaltis] = useState<"con" | "sin">("con");
  const [cuantos, setCuantos] = useState(40);
  const [golesOpta, setGolesOpta] = useState<GolesOpta | null>(null);

  useEffect(() => {
    let vivo = true;
    void traeOpta().then((m) => vivo && setGolesOpta(m));
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    trae()
      .then((j) => vivo && setDatos(j))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, []);

  const comp: CompeticionGoles | null = useMemo(() => {
    if (!datos) return null;
    return datos.competiciones.find((c) => c.slug === liga) ?? datos.competiciones[0] ?? null;
  }, [datos, liga]);

  /* La dirección lleva el filtro: el buscador y los enlaces llegan con ?liga=&equipo=. */
  useEffect(() => {
    if (!comp) return;
    const q = new URLSearchParams();
    q.set("liga", comp.slug);
    if (equipo) q.set("equipo", equipo);
    if (jornada) q.set("jornada", jornada);
    router.replace(`/abp-goles?${q.toString()}`, { scroll: false });
  }, [comp, equipo, jornada, router]);

  const sinPen = conPenaltis === "sin";

  const jornadas = useMemo(() => (comp ? [...new Set(comp.goles.map((g) => g.j).filter((j): j is number => j != null))].sort((a, b) => b - a) : []), [comp]);

  const equiposLista = useMemo(() => (comp ? Object.keys(comp.equipos).sort((a, b) => a.localeCompare(b, "es")) : []), [comp]);

  const filtrados = useMemo(() => {
    if (!comp) return [] as GolAbp[];
    return comp.goles.filter(
      (g) =>
        (!equipo || g.eq === equipo || g.rival === equipo) &&
        (!jornada || String(g.j) === jornada) &&
        (tipo === "todos" || g.t === tipo) &&
        !(sinPen && g.t === "penalti"),
    );
  }, [comp, equipo, jornada, tipo, sinPen]);

  /* Las cifras de arriba: la competición (o el equipo, a favor) sin el filtro de tipo ni jornada. */
  const resumen = useMemo(() => {
    if (!comp) return null;
    const base = comp.goles.filter((g) => (!equipo || g.eq === equipo) && !(sinPen && g.t === "penalti"));
    const totales = equipo ? comp.equipos[equipo]?.gt ?? 0 : comp.golesTotales;
    const pj = equipo ? comp.equipos[equipo]?.pj ?? 0 : comp.partidos;
    const tipos = porTipo(base);
    const [masT, masN] = (Object.entries(tipos) as [TipoAccion, number][]).sort((a, b) => b[1] - a[1])[0] ?? ["corner", 0];
    const cabeza = base.filter((g) => g.cabeza).length;
    const penaltis = comp.goles.filter((g) => (!equipo || g.eq === equipo) && g.t === "penalti").length;
    const denominador = sinPen ? totales - penaltis : totales;
    /* Jornada a jornada, para el micrográfico. */
    const porJ = new Map<number, number>();
    for (const g of base) if (g.j != null) porJ.set(g.j, (porJ.get(g.j) ?? 0) + 1);
    const js = [...porJ.keys()].sort((a, b) => a - b);
    const serie = js.length ? Array.from({ length: js[js.length - 1] - js[0] + 1 }, (_, i) => ({ v: porJ.get(js[0] + i) ?? 0, titulo: `J${js[0] + i}: ${porJ.get(js[0] + i) ?? 0}` })) : [];
    return { n: base.length, totales: denominador, pj, tipos, masT, masN, cabeza, serie };
  }, [comp, equipo, sinPen]);

  /* Liga a liga: qué parte de los goles nace del balón parado. */
  const ligas = useMemo(() => {
    if (!datos) return [];
    return datos.competiciones
      .map((c) => {
        const goles = c.goles.filter((g) => !(sinPen && g.t === "penalti"));
        const pen = c.goles.filter((g) => g.t === "penalti").length;
        const tot = sinPen ? c.golesTotales - pen : c.golesTotales;
        return { c, n: goles.length, tipos: porTipo(goles), pct: tot ? (goles.length / tot) * 100 : 0, pp: c.partidos ? goles.length / c.partidos : 0 };
      })
      .filter((x) => x.c.partidos > 0)
      .sort((a, b) => b.pct - a.pct);
  }, [datos, sinPen]);

  /* Equipo a equipo, a favor o en contra. */
  const equipos = useMemo(() => {
    if (!comp) return [];
    return Object.entries(comp.equipos)
      .map(([nombre, e]) => {
        const cuenta = lado === "favor" ? e.g : e.gc;
        const limpio = sinPen ? { ...cuenta, penalti: 0 } : cuenta;
        return { nombre, e, cuenta: limpio, n: suma(limpio), xg: lado === "favor" ? e.xg : e.xgc, r: lado === "favor" ? e.r : e.rc };
      })
      .filter((x) => x.e.pj > 0)
      .sort((a, b) => b.n - a.n || b.xg - a.xg);
  }, [comp, lado, sinPen]);

  if (fallo)
    return (
      <Marco>
        <p className="text-sm text-white/70">No se han podido leer los goles a balón parado. Recarga la página en un rato.</p>
      </Marco>
    );

  if (!datos || !comp || !resumen)
    return (
      <Marco>
        <p className="animate-pulse text-sm text-white/55">Cargando los goles a balón parado…</p>
      </Marco>
    );

  const pct = resumen.totales ? Math.round((resumen.n / resumen.totales) * 100) : 0;
  const maxEq = Math.max(1, ...equipos.map((x) => x.n));
  const maxLiga = Math.max(1, ...ligas.map((x) => x.pct));
  const enlace = ES_CATEGORIA(comp.slug) ? ("grupo" as const) : undefined;
  const ultima = jornadas[0];

  return (
    <Marco generado={datos.generado}>
      <style>{CSS_TIPOS_ABP}</style>

      <div className="abp-def space-y-4">
        {/* Filtros */}
        <div className="flex min-w-0 flex-col gap-2">
          <Segmentos
            etiqueta="Competición"
            valor={comp.slug}
            onCambia={(v) => {
              setLiga(v);
              setEquipo("");
              setJornada("");
              setCuantos(40);
            }}
            opciones={datos.competiciones.map((c) => ({ k: c.slug, t: c.corto, n: c.goles.length }))}
          />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Segmentos
              etiqueta="Tipo de saque"
              pequeño
              valor={tipo}
              onCambia={(v) => {
                setTipo(v);
                setCuantos(40);
              }}
              opciones={[{ k: "todos" as FiltroTipo, t: "Todos" }, ...TIPOS_GOL.map(({ t, texto }) => ({ k: t as FiltroTipo, t: texto, off: sinPen && t === "penalti" }))]}
            />
            <Segmentos etiqueta="Penaltis" pequeño valor={conPenaltis} onCambia={setConPenaltis} opciones={[{ k: "con", t: "Con penaltis" }, { k: "sin", t: "Sin penaltis" }]} />
            <select aria-label="Jornada" className={selectCls} value={jornada} onChange={(e) => setJornada(e.target.value)}>
              <option value="">Todas las jornadas</option>
              {jornadas.map((j) => (
                <option key={j} value={String(j)}>
                  Jornada {j}
                  {j === ultima ? " (la última)" : ""}
                </option>
              ))}
            </select>
            <select aria-label="Equipo" className={selectCls} value={equipo} onChange={(e) => setEquipo(e.target.value)}>
              <option value="">Todos los equipos</option>
              {equiposLista.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cifras */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Heroe
            etiqueta={equipo ? `Goles ABP · ${equipo}` : `Goles ABP · ${comp.corto}`}
            valor={resumen.n}
            serie={resumen.serie}
            pie={`en ${resumen.pj} partidos · ${dec(resumen.pj ? resumen.n / resumen.pj : 0, 2)} por partido`}
            info="Goles a balón parado de la temporada (sin goles en propia puerta). La serie es jornada a jornada."
          />
          <Heroe
            etiqueta="De cada 100 goles"
            valor={pct}
            unidad="%"
            pie={`${resumen.n} de ${resumen.totales} goles${sinPen ? " sin penaltis" : ""}`}
            info="Qué parte de los goles del marcador nace de un balón parado. Con «Sin penaltis» se quitan los penaltis de arriba y de abajo."
          />
          <Heroe
            etiqueta="El saque que más marca"
            valor={resumen.masN ? textoTipo(resumen.masT) : "—"}
            pie={resumen.n ? `${resumen.masN} goles · ${Math.round((resumen.masN / resumen.n) * 100)} % del ABP` : "sin goles"}
          />
          <Heroe
            etiqueta="De cabeza"
            valor={resumen.n ? Math.round((resumen.cabeza / resumen.n) * 100) : 0}
            unidad="%"
            pie={`${resumen.cabeza} de ${resumen.n} goles`}
            info="Goles a balón parado rematados de cabeza (parte del cuerpo de Wyscout)."
          />
        </div>

        {/* Liga a liga */}
        <Bloque
          titulo="Liga a liga"
          frase={
            ligas[0] ? (
              <>
                {ligas[0].c.corto} es donde más pesa: {Math.round(ligas[0].pct)} de cada 100 goles salen de un balón parado.
              </>
            ) : undefined
          }
          info={
            <>
              Una barra por competición: el porcentaje de sus goles que nace de un balón parado, partida por tipo de saque. A la derecha, goles a balón parado por partido. Las cinco grandes ligas llevan la marca «5G». Pincha una liga para verla abajo.
            </>
          }
        >
          <Leyenda />
          <ul className="mt-3 space-y-2">
            {ligas.map((x) => (
              <li key={x.c.slug}>
                <button
                  type="button"
                  onClick={() => {
                    setLiga(x.c.slug);
                    setEquipo("");
                    setJornada("");
                  }}
                  className={`grid w-full grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-white/[0.04] sm:grid-cols-[10rem_minmax(0,1fr)_auto] ${x.c.slug === comp.slug ? "bg-white/[0.05] ring-1 ring-[#C8A96B]/50" : ""}`}
                  aria-pressed={x.c.slug === comp.slug}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate text-xs text-white/85">
                    <span className="truncate">{x.c.corto}</span>
                    {CINCO_GRANDES.has(x.c.slug) && <span className="shrink-0 rounded bg-white/[0.06] px-1 font-mono text-[9px] text-white/50">5G</span>}
                  </span>
                  <span className="relative">
                    <span className="block" style={{ width: `${(x.pct / maxLiga) * 100}%` }}>
                      <BarraTipos cuenta={x.tipos} max={x.n} titulo={`${x.c.nombre}: ${x.n} goles a balón parado, ${dec(x.pct)} % de sus goles`} />
                    </span>
                  </span>
                  <span className="font-mono text-xs tabular-nums text-white/80">
                    {Math.round(x.pct)} %<span className="ml-2 text-white/45">{dec(x.pp, 2)}/p</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Bloque>

        {/* Equipo a equipo */}
        <Bloque
          titulo={`Equipo a equipo · ${comp.corto}`}
          frase={
            equipos[0] ? (
              <>
                {equipos[0].nombre} {lado === "favor" ? "marca" : "encaja"} más a balón parado: {equipos[0].n} goles en {equipos[0].e.pj} partidos.
              </>
            ) : undefined
          }
          accion={<Segmentos etiqueta="A favor o en contra" pequeño valor={lado} onCambia={setLado} opciones={[{ k: "favor", t: "A favor" }, { k: "contra", t: "En contra" }]} />}
          info="Goles a balón parado de cada equipo, partidos por tipo de saque, a favor (los que marca) o en contra (los que encaja). A la derecha, el total y el xG de todos sus remates a balón parado. Pincha un equipo para filtrar la lista de goles."
        >
          <Leyenda />
          <ul className="mt-3 space-y-1.5">
            {equipos.map((x) => (
              <li key={x.nombre}>
                <div
                  className={`grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-1.5 py-1 sm:grid-cols-[12rem_minmax(0,1fr)_auto] ${equipo === x.nombre ? "bg-white/[0.05] ring-1 ring-[#C8A96B]/50" : ""}`}
                >
                  <button type="button" onClick={() => setEquipo(equipo === x.nombre ? "" : x.nombre)} className="min-w-0 text-left text-xs text-white/85 hover:text-white" title={`Ver los goles de ${x.nombre}`}>
                    <EtiquetaEquipo nombre={x.nombre} corto className="max-w-full" />
                  </button>
                  <span style={{ width: `${(x.n / maxEq) * 100}%` }} className="block min-w-[2px]">
                    <BarraTipos cuenta={x.cuenta} max={x.n} titulo={`${x.nombre}: ${TIPOS_GOL.map(({ t, texto }) => `${texto} ${x.cuenta[t] ?? 0}`).join(" · ")} · ${x.r} remates a balón parado, xG ${dec(x.xg, 2)}`} />
                  </span>
                  <span className="font-mono text-xs tabular-nums text-white/85">
                    {x.n}
                    <span className="ml-2 text-white/45">xG {dec(x.xg)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          {enlace && equipo && (
            <p className="mt-3 text-xs text-white/60">
              <EtiquetaEquipo nombre={equipo} enlace={enlace} /> · abrir su ficha
            </p>
          )}
        </Bloque>

        {/* La lista de goles */}
        <Bloque
          titulo="Los goles"
          frase={
            <>
              {filtrados.length} goles a balón parado
              {equipo ? ` en los partidos de ${equipo}` : ""}
              {jornada ? ` en la jornada ${jornada}` : ""}
              {tipo !== "todos" ? ` de ${textoTipo(tipo).toLowerCase()}` : ""}.
            </>
          }
          info="Del más reciente al más antiguo. Minuto, goleador (y quién sacó, si consta), el partido con su marcador, el tipo de saque, cabeza y el xG del remate. «▶ Opta» abre el gol en Opta: el corte guardado aquí mismo si lo hay, si no el Event Log de ProVision en ese segundo (hace falta la sesión de Opta). Sólo si el gol no está casado con Opta queda el resumen de YouTube."
        >
          {filtrados.length === 0 ? (
            <p className="text-sm text-white/60">Ningún gol a balón parado con estos filtros.</p>
          ) : (
            <ol className="divide-y divide-white/[0.06]">
              {filtrados.slice(0, cuantos).map((g, i) => {
                const anterior = filtrados[i - 1];
                const cabeceraJ = !anterior || anterior.j !== g.j;
                const v = videoDelGol(comp, g);
                const o = golesOpta?.[claveOpta(g)];
                const partido = comp.tabla[g.id]?.p ?? `${g.eq} - ${g.rival}`;
                const propio = equipo && g.rival === equipo;
                return (
                  <li key={`${g.id}-${g.min}-${g.rm ?? i}`} className="py-2">
                    {cabeceraJ && <p className="mb-1.5 mt-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">{g.j ? `Jornada ${g.j}` : "Sin jornada"}</p>}
                    <div className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto_auto]">
                      <span className="font-mono text-sm font-bold tabular-nums text-white">{g.min}′</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {g.rm ?? "Sin goleador"}
                          {g.cabeza && <span className="ml-1.5 text-[11px] font-normal text-white/55">de cabeza</span>}
                          {g.lz && <span className="ml-1.5 text-[11px] font-normal text-white/55">· saca {g.lz}</span>}
                        </p>
                        <p className="truncate text-xs text-white/60">
                          <span className={propio ? "text-white/45" : "text-white/80"}>{g.eq}</span> · {partido} · {fecha(g.f)}
                          {g.xg != null && <span className="ml-1.5 font-mono tabular-nums text-white/45">xG {dec(g.xg, 2)}</span>}
                        </p>
                      </div>
                      <span className="hidden sm:block">
                        <Pastilla color={COLOR_TIPO_ABP[g.t]}>{textoTipo(g.t)}</Pastilla>
                      </span>
                      {o ? (
                        <VideoOpta
                          evento={{ partido: o[0], fecha: o[1], parte: o[2], segundo: o[3] }}
                          tipo="shots"
                          etiqueta="▶ Opta"
                          descripcion={`Gol de ${g.rm ?? g.eq}, ${g.min}′ (${partido})`}
                        />
                      ) : (
                        <a
                          href={v.href}
                          target="_blank"
                          rel="noreferrer"
                          title={`${v.titulo} (este gol no está casado con Opta)`}
                          className="inline-flex min-h-[30px] items-center rounded-lg border border-white/10 px-2 text-[11px] text-white/80 hover:border-[#C8A96B]/60 hover:text-white"
                        >
                          ▶ {v.texto}
                        </a>
                      )}
                    </div>
                    <span className="mt-1 block sm:hidden">
                      <Pastilla color={COLOR_TIPO_ABP[g.t]}>{textoTipo(g.t)}</Pastilla>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {filtrados.length > cuantos && (
            <button
              type="button"
              onClick={() => setCuantos((n) => n + 60)}
              className="mt-3 rounded-xl border px-4 py-2 text-xs font-semibold text-white"
              style={{ borderColor: `${ORO_CP}88`, background: `${ORO_CP}22` }}
            >
              Ver más ({filtrados.length - cuantos})
            </button>
          )}
        </Bloque>
      </div>
    </Marco>
  );
}

function Marco({ children, generado }: { children: React.ReactNode; generado?: string }) {
  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />
      <main className="min-w-0 flex-1">
        <Topbar />
        <div className="py-6 pb-24 pl-4 pr-12 sm:pl-6 sm:pr-14 md:py-10 md:pl-10 md:pr-[76px]">
          <div className="mb-6">
            <p className="text-xs uppercase tracking-[0.3em] text-[#C8A96B]">
              <Antetitulo />
            </p>
            <h1 className="mt-2 flex flex-wrap items-center gap-2 text-3xl font-semibold">
              Goles a balón parado
              <InfoTip etiqueta="De dónde sale">
                Cada gol a balón parado de la temporada en nuestra categoría, Segunda, las cinco grandes ligas y la Champions, sacado de los eventos de Wyscout: córner, falta lateral, falta directa, saque de banda largo y penalti. Se renueva solo cada día (tarea «ABP de cada jornada»). Los goles en propia puerta no cuentan. Para las acciones que no acaban en gol, el{" "}
                <Link href="/laboratorio/abp" className="underline">
                  Laboratorio ABP
                </Link>
                .
              </InfoTip>
            </h1>
            {generado && <p className="mt-1 text-xs text-white/50">Datos al {new Date(generado).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" })}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
