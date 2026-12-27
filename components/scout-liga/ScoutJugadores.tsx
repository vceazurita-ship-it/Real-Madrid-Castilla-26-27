"use client";

/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · JUGADORES (/scout-liga, 29/11/2026)
|--------------------------------------------------------------------------
|
| Encargo del analista: «que alerte de los mejores rendimientos de nuestro
| grupo y del otro grupo de primera rfef por posiciones y perfiles de
| jugadores dentro de esas posiciones por edades también», con Wyscout y Opta.
|
|   1. Filtros: grupo, puesto, perfil, edad, minutos y buscador.
|   2. Alertas: los mejores de cada puesto, de cada perfil, los jóvenes que
|      destacan y los que se salen en algo; cada una con sus tres razones
|      (métrica, valor, percentil y fuente).
|   3. El mapa del puesto: un enjambre por perfil (o por puesto) con el índice
|      de cada uno; el Castilla en oro y los de las alertas en azul.
|   4. La clasificación, y la ficha de cada uno con su radar.
|
| Las cuentas, en lib/scout-liga/*. La vara es fija (los dos grupos, 270′):
| los filtros eligen a quién se enseña, no contra quién se mide.
|
| Por la dirección (08/12/2026, para el buscador del menú, Ctrl+K):
|   ?puesto=DEL            abre con ese puesto (POR, CEN, LAT, MED, BAN, DEL);
|   ?orden=Remates/90,xG/90  la clasificación ordenada por esas columnas de
|                          Wyscout: con una, por su valor; con varias, por la
|                          media de sus percentiles en el puesto (los de 270′
|                          o más de los dos grupos), la misma cuenta que la
|                          respuesta de la paleta;
|   ?sentido=menos         de menos a más.
*/

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { BellRing, ExternalLink, Microscope, MoreHorizontal, Search, Sparkles, Star, Trophy, UserSearch, Video } from "lucide-react";

import { AbpHeader, Dialog, Notice, Select } from "@/components/abp/ui";
import { EsqueletoPantalla, EstadoError } from "@/components/ui/estados";
import { COMPARADO, LeyendaPercentil, ORO, tinta } from "@/components/data/graficas";
import { PUESTOS, type Puesto } from "@/lib/data-analisis/individual";
import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { percentil } from "@/lib/opta";
import { CORTO_GRUPO, FILTROS_EDAD, type FiltroEdad, type FiltroGrupo } from "@/lib/scout-liga/fuentes";
import {
  FILTROS_POR_DEFECTO,
  MINUTOS_OPCIONES,
  MINUTOS_REFERENCIA,
  ORDEN_PUESTOS,
  PERFILES,
  PUESTO_SINGULAR,
  TIPOS_ALERTA,
  agrupaPorJugador,
  alertasJugadores,
  ejesRadar,
  filtra,
  nombreDe,
  perfilesDe,
  textoValor,
  valorMetrica,
  type AvisoJugador,
  type FichaJugador,
  type FiltrosJugadores,
  type Lectura,
  type Poblacion,
  type TipoAlerta,
} from "@/lib/scout-liga/jugadores";
import { colocaEnjambre } from "@/lib/scout-liga/enjambre";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { nombreEquipo } from "@/lib/equipos";

import { EtiquetaEquipo, SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { InterruptorNombres, cabeCaja, type CajaTexto, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { conmutaGuardado, useListaCorta } from "@/lib/buscador/lista";
import type { Jugador as JugadorBuscador } from "@/lib/buscador/modelo";
import { aviso as avisa } from "@/lib/avisos";

import { ESTADO, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { Anillo, BarraNota, ChipP, Escudo, Marco, MenosEsMejor, Radar, SelloFuente, fechaCorta, useAncho, useScout } from "./comun";

const ETIQUETA_TIPO: Record<TipoAlerta, string> = { puesto: "Puesto", perfil: "Perfil", edad: "Edad", pico: "Pico" };
const ICONO_TIPO = { puesto: Trophy, perfil: UserSearch, edad: Sparkles, pico: BellRing } as const;

/* ------------------------------------------------------------------ */
/*  EL ORDEN DE LA DIRECCIÓN (08/12/2026)                              */
/* ------------------------------------------------------------------ */

/* El mismo aviso que escucha `usePestanaUrl` al cambiar la dirección sin recargar. */
const EVENTO_URL = "rmcf-pestana-url";

function suscribeUrl(aviso: () => void) {
  window.addEventListener("popstate", aviso);
  window.addEventListener(EVENTO_URL, aviso);
  return () => {
    window.removeEventListener("popstate", aviso);
    window.removeEventListener(EVENTO_URL, aviso);
  };
}

/** Un parámetro cualquiera de la dirección, tras hidratar (en el servidor, «»). */
function useParametroUrl(nombre: string): string {
  return useSyncExternalStore(
    suscribeUrl,
    () => new URLSearchParams(window.location.search).get(nombre) ?? "",
    () => "",
  );
}

function quitaOrdenDeUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("orden");
    url.searchParams.delete("sentido");
    window.history.replaceState(window.history.state, "", url);
  } catch {
    /* Sin dirección que tocar. */
  }
  window.dispatchEvent(new Event(EVENTO_URL));
}

export type OrdenScout = { claves: string[]; menos: boolean; nota: Map<string, { nota: number; valores: (number | null)[] }> };

/** La nota de cada uno para `?orden=`: el valor (una columna) o la media de sus percentiles en el puesto (varias). */
function notasDeOrden(fichas: FichaJugador[], columnas: string[], menos: boolean): OrdenScout {
  const claves = columnas.map((c) => (c.startsWith("wy:") || c.startsWith("op:") ? c : `wy:${c}`));
  const vara = new Map<string, number[]>();
  for (const f of fichas)
    for (const k of claves) {
      const v = valorMetrica(f, k);
      if (v == null) continue;
      const clave = `${f.puesto}|${k}`;
      vara.set(clave, [...(vara.get(clave) ?? []), v]);
    }
  const nota = new Map<string, { nota: number; valores: (number | null)[] }>();
  for (const f of fichas) {
    const valores = claves.map((k) => valorMetrica(f, k));
    if (valores[0] == null) continue;
    let n: number | null = valores[0];
    if (claves.length > 1) {
      const ps = claves.map((k, i) => percentil(valores[i], vara.get(`${f.puesto}|${k}`) ?? []));
      n = ps.every((p) => p != null) ? (ps as number[]).reduce((s, p) => s + p, 0) / ps.length : null;
    }
    if (n != null) nota.set(f.id, { nota: n, valores });
  }
  return { claves, menos, nota };
}

const apellido = (n: string) => {
  const p = n.trim().split(/\s+/);
  return p.length > 1 ? p.slice(1).join(" ") : n;
};

/*
| 14/12/2026 (jueces, visual): en el mapa salían «Cestero» dos veces y
| «Martínez» tres en Medios. Si el apellido se repite entre los que se pintan,
| va con la inicial del nombre («J. Cestero»).
*/
function rotulosDelMapa(fichas: FichaJugador[]) {
  const cuenta = new Map<string, number>();
  for (const f of fichas) cuenta.set(apellido(f.nombre), (cuenta.get(apellido(f.nombre)) ?? 0) + 1);
  const conInicial = (f: FichaJugador) => {
    const partes = f.nombre.trim().split(/\s+/);
    return partes.length > 1 ? `${partes[0][0]}. ${apellido(f.nombre)}` : f.nombre;
  };
  /* 14/12/2026 (segunda vuelta): «A. García» salía dos veces en Delanteros; si la inicial también se repite, va el nombre («Albert García»). */
  const cuentaIni = new Map<string, number>();
  for (const f of fichas) if ((cuenta.get(apellido(f.nombre)) ?? 0) > 1) cuentaIni.set(conInicial(f), (cuentaIni.get(conInicial(f)) ?? 0) + 1);
  const rotulo = new Map<string, string>();
  for (const f of fichas) {
    const a = apellido(f.nombre);
    if ((cuenta.get(a) ?? 0) <= 1) rotulo.set(f.id, a);
    else if ((cuentaIni.get(conInicial(f)) ?? 0) > 1) rotulo.set(f.id, f.nombre);
    else rotulo.set(f.id, conInicial(f));
  }
  return rotulo;
}

/* 14/12/2026 (jueces, visual): «Acierto en largo %» → «% de acierto en largo», como en la Comparativa de ligas. */
const rotuloMetrica = (n: string) => (/\s%$/.test(n) ? `% de ${n.replace(/\s%$/, "").replace(/^./, (c) => c.toLowerCase())}` : n);

export function ScoutJugadores() {
  const { scout, fallo, reintenta } = useScout();
  const [filtros, setFiltros] = useState<FiltrosJugadores>(FILTROS_POR_DEFECTO);
  const [tipo, setTipo] = useState<TipoAlerta | "todas">("todas");
  const [verTodas, setVerTodas] = useState(false);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  /* 17/12/2026 (estilo visual común, jueces): en el móvil los filtros van plegados tras un botón con su resumen. */
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);

  /* ?puesto= (08/12/2026): se lee tras hidratar y se ajusta el filtro durante el render, sin efecto. */
  const [puestoUrl, setPuestoUrl] = usePestanaUrl<Puesto | "todos">("puesto", ["todos", ...ORDEN_PUESTOS], "todos");
  const [puestoVisto, setPuestoVisto] = useState<Puesto | "todos">("todos");
  if (puestoUrl !== puestoVisto) {
    setPuestoVisto(puestoUrl);
    setFiltros((f) => (f.puesto === puestoUrl ? f : { ...f, puesto: puestoUrl, perfil: "todos" }));
  }
  const ordenUrl = useParametroUrl("orden");
  const menos = useParametroUrl("sentido") === "menos";
  const orden = useMemo(() => {
    const columnas = ordenUrl.split(",").map((c) => c.trim()).filter(Boolean);
    return scout && columnas.length ? notasDeOrden(scout.fichas, columnas, menos) : null;
  }, [scout, ordenUrl, menos]);

  /*
   * ?jugador= y ?equipo= (11/12/2026, jueces del Buscador: «la ficha lleva a
   * /scout-liga sin el jugador elegido»): se abre su ficha al llegar, durante
   * el render y una sola vez por enlace (como ?puesto=).
   */
  const jugadorUrl = useParametroUrl("jugador");
  const equipoUrl = useParametroUrl("equipo");
  const [jugadorVisto, setJugadorVisto] = useState("");
  if (scout && jugadorUrl && jugadorUrl !== jugadorVisto) {
    setJugadorVisto(jugadorUrl);
    const llano = (x: string) => x.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
    const delNombre = scout.fichas.filter((f) => llano(f.nombre) === llano(jugadorUrl));
    const f = delNombre.find((x) => equipoUrl && [x.equipo.nombre, x.equipo.nombreWy, x.equipo.nombreOpta].some((n) => n && llano(n) === llano(equipoUrl))) ?? delNombre[0];
    if (f) setAbierto(f.id);
  }

  /* 27/12/2026 (jueces, fútbol): «Próximo rival» en el filtro de grupo, para llegar a los suyos a un toque (su grupo es el nuestro). */
  const proximo = useProximoRival();
  const [soloRival, setSoloRival] = useState(false);
  const delRival = useMemo(
    () => (f: FichaJugador) => !soloRival || (Boolean(proximo) && !f.equipo.esCastilla && [f.equipo.nombre, f.equipo.nombreWy, f.equipo.nombreOpta].some((n) => n && mismoEquipo(n, proximo))),
    [soloRival, proximo],
  );
  const alertas = useMemo(() => (scout ? alertasJugadores(scout.fichas, filtros).filter((a) => delRival(a.ficha)) : []), [scout, filtros, delRival]);
  const visibles = useMemo(() => (scout ? filtra(scout.fichas, filtros).filter(delRival) : []), [scout, filtros, delRival]);

  if (fallo)
    return (
      <Marco>
        <EstadoError titulo="No se ha podido cargar el scout de la liga" onReintentar={reintenta} />
      </Marco>
    );
  if (!scout)
    return (
      <Marco>
        <EsqueletoPantalla titulo="el scout de la liga" />
      </Marco>
    );

  const cambia = (parte: Partial<FiltrosJugadores>) => {
    /* El puesto elegido a mano también va a la dirección (y un enlace con otro manda sobre él). */
    if (parte.puesto) setPuestoUrl(parte.puesto);
    setFiltros((f) => {
      const n = { ...f, ...parte };
      if (parte.puesto && n.perfil !== "todos" && PERFILES.find((p) => p.clave === n.perfil)?.puesto !== parte.puesto) n.perfil = "todos";
      return n;
    });
    setVerTodas(false);
  };

  const enAlertas = new Set(alertas.map((a) => a.ficha.id));
  /* Una tarjeta por jugador (30/11/2026): Embadje salía tres veces (puesto, perfil y edad). */
  const agrupados = agrupaPorJugador(tipo === "todas" ? alertas : alertas.filter((a) => a.tipo === tipo));
  /* 27/12/2026 (jueces, fútbol): en «Todos» abría con cinco porteros seguidos; primero, el primero de cada puesto (portero, central, lateral, medio, banda, delantero) y luego el resto en su orden. */
  const deTipo =
    tipo === "todas"
      ? (() => {
          const cabezas = ORDEN_PUESTOS.map((p) => agrupados.find((a) => a.ficha.puesto === p)).filter((a): a is (typeof agrupados)[number] => !!a);
          const ya = new Set(cabezas.map((a) => a.id));
          return [...cabezas, ...agrupados.filter((a) => !ya.has(a.id))];
        })()
      : agrupados;
  const cuantosDe = (t: TipoAlerta) => new Set(alertas.filter((a) => a.tipo === t).map((a) => a.ficha.id)).size;
  const jugadoresConAviso = enAlertas.size;
  /* 17/12/2026 (jueces): seis a la vista y «Ver los N»; antes doce. */
  const mostradas = verTodas ? deTipo : deTipo.slice(0, 6);
  const ficha = abierto ? (scout.fichas.find((f) => f.id === abierto) ?? null) : null;
  const ambasFuentes = scout.fichas.filter((f) => f.indiceWy != null && f.indiceOp != null).length;
  /* La base del índice de cada tarjeta: cuántos hay de su puesto en la vara (los dos grupos, con los minutos de referencia). */
  const varaPuesto = new Map<string, number>();
  for (const x of scout.fichas) varaPuesto.set(x.puesto, (varaPuesto.get(x.puesto) ?? 0) + 1);

  const opcionesPerfil = [
    { value: "todos", label: "Todos los perfiles" },
    ...(filtros.puesto === "todos" ? PERFILES : perfilesDe(filtros.puesto)).map((p) => ({ value: p.clave, label: filtros.puesto === "todos" ? `${p.nombre} (${p.puesto})` : p.nombre })),
  ];

  const encontrados = busca.trim().length >= 3 ? scout.fichas.filter((f) => f.nombre.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").includes(busca.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, ""))).slice(0, 8) : [];

  return (
    <Marco>
      {/* 17/12/2026 (estilo visual común, los tres jueces): una línea con el ⓘ; arriba, la cifra protagonista (los avisos) en `Heroe` con su base, y las fechas de cada fuente en una pastilla. */}
      <AbpHeader
        area="RMCF Castilla · Datos y liga"
        title="Jugadores de la liga"
        lead={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Los que destacan en los dos grupos de Primera RFEF, con Wyscout y Opta.</span>
            <InfoTip etiqueta="Qué hay en esta pantalla">
              Los mejores rendimientos de los dos grupos de Primera RFEF por puesto, por perfil dentro del puesto y por edad, con Wyscout y Opta juntos. Cada aviso dice por qué destaca: la métrica, el valor, el percentil y la fuente. La vara de todos los percentiles: los {scout.fichas.length} jugadores con {MINUTOS_REFERENCIA}′ o más en los dos grupos.
            </InfoTip>
            <Pastilla color={ESTADO.neutro} titulo="Hasta dónde llega cada fuente">{[scout.hayOpta && scout.optaHasta && `Opta ${fechaCorta(scout.optaHasta)}`, scout.hayWyscout && scout.wyHasta && `Wyscout ${fechaCorta(scout.wyHasta)}`].filter(Boolean).join(" · ")}</Pastilla>
          </span>
        }
      />

      {/*
      | 27/12/2026 (jueces, los tres): las tres tarjetas de la muestra (con aviso, la
      | vara y las dos fuentes) hablaban de la muestra, no de fútbol, y en el móvil
      | ocupaban la primera pantalla. Quedan en una línea; el resto, al ⓘ, y
      | «Quién destaca» se ve al entrar.
      */}
      <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/75">
        <span>
          <b className="font-mono tabular-nums text-white">{jugadoresConAviso}</b> jugadores con aviso, de <b className="font-mono tabular-nums text-white">{scout.fichas.length}</b> con {MINUTOS_REFERENCIA}′ o más
        </span>
        <InfoTip etiqueta="La muestra">
          <span className="block">{alertas.length} avisos en {jugadoresConAviso} jugadores, con los filtros de ahora ({scout.fichas.length ? Math.round((jugadoresConAviso / scout.fichas.length) * 100) : 0} % de la vara).</span>
          <span className="mt-1.5 block">La vara: todos los percentiles se calculan contra estos {scout.fichas.length} jugadores (los de su puesto), con {MINUTOS_REFERENCIA}′ o más en los dos grupos.</span>
          <span className="mt-1.5 block">Con las dos fuentes (Wyscout y Opta a la vez): {ambasFuentes} de {scout.fichas.length} ({scout.fichas.length ? Math.round((ambasFuentes / scout.fichas.length) * 100) : 0} %).</span>
        </InfoTip>
      </p>

      {(!scout.hayOpta || !scout.hayWyscout) && (
        <div className="mt-4">
          <Notice tone="warn" title={scout.hayOpta ? "Sin Wyscout ahora mismo" : "Sin Opta ahora mismo"}>
            Sale todo con {scout.hayOpta ? "Opta" : "Wyscout"}; el índice y los perfiles se calculan con la fuente que hay.
          </Notice>
        </div>
      )}

      {/* FILTROS */}
      {/* 17/12/2026 (estilo visual común, jueces): grupo, edad y minutos en `Segmentos`; puesto y perfil siguen en desplegable (muchas opciones). En el móvil, plegados tras «Filtros · resumen». */}
      <button
        type="button"
        onClick={() => setFiltrosAbiertos((x) => !x)}
        aria-expanded={filtrosAbiertos}
        className="mt-5 inline-flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-left text-[13px] font-semibold text-white/85 sm:hidden"
      >
        <span className="min-w-0 truncate">
          Filtros · {soloRival && proximo ? nombreEquipo(proximo) : filtros.grupo === "ambos" ? "Los dos" : filtros.grupo === "nuestro" ? CORTO_GRUPO[0] : CORTO_GRUPO[1]} · {filtros.minutos}′
          {filtros.puesto !== "todos" ? ` · ${PUESTOS.find((p) => p.key === filtros.puesto)?.label ?? ""}` : ""}
        </span>
        <span aria-hidden>{filtrosAbiertos ? "▴" : "▾"}</span>
      </button>
      <section className={`mt-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:mt-5 sm:block sm:p-4 ${filtrosAbiertos ? "" : "max-sm:hidden"}`} aria-label="Filtros">
        <div className="flex flex-wrap items-center gap-2">
          <Segmentos<FiltroGrupo | "rival">
            etiqueta="Grupo"
            valor={soloRival ? "rival" : filtros.grupo}
            onCambia={(g) => {
              setSoloRival(g === "rival");
              cambia({ grupo: g === "rival" ? "nuestro" : g });
            }}
            opciones={[
              { k: "ambos", t: "Los dos" },
              { k: "nuestro", t: CORTO_GRUPO[0] },
              { k: "otro", t: CORTO_GRUPO[1] },
              ...(proximo ? [{ k: "rival" as const, t: `Próximo rival · ${nombreEquipo(proximo)}` }] : []),
            ]}
          />
          <Segmentos<FiltroEdad>
            etiqueta="Edad"
            valor={filtros.edad}
            onCambia={(v) => cambia({ edad: v })}
            opciones={FILTROS_EDAD.map((e) => ({ k: e.key, t: e.key === "todas" ? "Todas las edades" : e.key === "sub21" ? "Sub-21" : e.key === "sub23" ? "Sub-23" : "24 o más" }))}
          />
          <Segmentos<string>
            etiqueta="Minutos mínimos"
            valor={String(filtros.minutos)}
            onCambia={(v) => cambia({ minutos: Number(v) })}
            opciones={MINUTOS_OPCIONES.map((m) => ({ k: String(m), t: `${m}′+` }))}
          />
        </div>
        {/* 01/12/2026 (móvil): con base 0 no bajaba de línea y los desplegables se quedaban en 26 px de ancho; con un mínimo, baja. */}
        <div className="mt-3 grid w-full grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:max-w-2xl">
          <Select label="Puesto" value={filtros.puesto} onChange={(v) => cambia({ puesto: v as Puesto | "todos" })} options={[{ value: "todos", label: "Todos los puestos" }, ...PUESTOS.map((p) => ({ value: p.key, label: p.label }))]} />
          <Select label="Perfil" value={filtros.perfil} onChange={(v) => cambia({ perfil: v })} options={opcionesPerfil} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 sm:max-w-sm">
            <Search size={14} className="shrink-0 text-white/40" aria-hidden />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar un jugador de la categoría" className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35" aria-label="Buscar jugador" />
          </label>
          {encontrados.map((f) => (
            <button key={f.id} type="button" onClick={() => setAbierto(f.id)} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              <Escudo equipo={f.equipo.nombre} tam={14} />
              {f.nombre}
            </button>
          ))}
        </div>
      </section>

      {/* ALERTAS */}
      <section className="mt-6" aria-labelledby="titulo-alertas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="titulo-alertas" className="flex items-center gap-2 text-lg font-semibold text-white">
            <BellRing size={17} className="text-[#C8A96B]" aria-hidden /> Quién destaca
            {/* 17/12/2026 (estilo visual común): las reglas de los avisos, al ⓘ. */}
            <InfoTip etiqueta="Cómo se dan los avisos">
              {tipo === "todas" ? "Puesto: los tres mejores de cada uno. Perfil: los dos mejores de cada perfil. Edad: el mejor sub-21 y sub-23 de cada puesto. Pico: una métrica en P97 o más." : TIPOS_ALERTA.find((t) => t.key === tipo)?.explica} Una tarjeta por jugador, con todas sus etiquetas; el índice es contra los de su puesto de los dos grupos con {MINUTOS_REFERENCIA}′ o más.
            </InfoTip>
          </h2>
          <Segmentos<TipoAlerta | "todas">
            etiqueta="Clase de aviso"
            valor={tipo}
            onCambia={(t) => {
              setTipo(t);
              setVerTodas(false);
            }}
            opciones={[{ k: "todas" as const, t: "Todos", n: jugadoresConAviso }, ...TIPOS_ALERTA.filter((t) => alertas.some((a) => a.tipo === t.key)).map((t) => ({ k: t.key, t: ETIQUETA_TIPO[t.key], n: cuantosDe(t.key) }))]}
          />
        </div>
        {mostradas.length > 0 ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mostradas.map((a) => (
              <TarjetaAviso key={a.id} aviso={a} vara={varaPuesto.get(a.ficha.puesto) ?? 0} onAbre={() => setAbierto(a.ficha.id)} />
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-sm text-white/55">Con estos filtros nadie llega al listón de un aviso. Baja los minutos o abre el grupo.</p>
        )}
        {deTipo.length > mostradas.length && (
          <button type="button" onClick={() => setVerTodas(true)} className="mt-3 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:bg-white/[0.06] hover:text-white">
            Ver los {deTipo.length} jugadores con aviso
          </button>
        )}
      </section>

      {/* MAPA */}
      <section className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" aria-labelledby="titulo-mapa">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{filtros.puesto === "todos" ? "¿Dónde cae cada uno en su puesto?" : `¿Cómo rinden los ${PUESTO_SINGULAR[filtros.puesto].varios} de cada perfil?`}</p>
            <h2 id="titulo-mapa" className="mt-0.5 flex flex-wrap items-center gap-1 text-base font-bold text-white sm:text-lg">
              {filtros.puesto === "todos" ? "El índice de todos, puesto a puesto" : `${PUESTOS.find((p) => p.key === filtros.puesto)?.label}: un carril por perfil`}
              <InfoTip etiqueta="Cómo se lee el índice">
                Índice = media de sus percentiles en las métricas de rendimiento de su puesto (una media por fuente y luego la de las dos), contra los de su puesto de los dos grupos con {MINUTOS_REFERENCIA}′ o más. 50 es la media. Pasa el ratón (o toca) un punto para ver quién es.
              </InfoTip>
            </h2>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/55">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} />Castilla</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARADO }} />En los avisos</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: tinta(0.35) }} />El resto</span>
            <span>Tamaño = minutos</span>
          </div>
        </header>
        {visibles.length ? <Enjambre fichas={visibles} puesto={filtros.puesto} destacados={enAlertas} onAbre={setAbierto} /> : <p className="mt-4 text-sm text-white/55">Nadie con estos filtros.</p>}
      </section>

      {/* CLASIFICACIÓN */}
      <Clasificacion fichas={visibles} minutos={filtros.minutos} total={scout.fichas.length} onAbre={setAbierto} orden={orden} />

      <div className="mt-6">
        <LeyendaPercentil poblacion="los de su puesto de los dos grupos" />
      </div>

      {ficha && <FichaDialogo ficha={ficha} poblacion={scout.poblacion} onClose={() => setAbierto(null)} />}
    </Marco>
  );
}

/* ------------------------------------------------------------------ */
/*  TARJETA DE AVISO                                                   */
/* ------------------------------------------------------------------ */

function Motivo({ m }: { m: Lectura }) {
  return (
    /* 01/12/2026 (S23): en el móvil, dos renglones (el nombre entero arriba; cifra, P y fuente a la derecha debajo). */
    <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] sm:flex-nowrap">
      <span className="min-w-0 basis-full text-white/75 sm:flex-1 sm:basis-auto sm:truncate" title={m.inverso ? `${rotuloMetrica(m.nombre)} (menos es mejor)` : rotuloMetrica(m.nombre)}>
        {rotuloMetrica(m.nombre)}
        {m.inverso && <MenosEsMejor />}
      </span>
      <span className="ml-auto inline-flex shrink-0 items-center gap-2">
        <span className="tabular-nums text-white/55">{m.texto}</span>
        <ChipP p={m.percentil} />
        <SelloFuente fuente={m.fuente} />
      </span>
    </li>
  );
}

/** Por qué una tarjeta lleva sólo una fuente, y qué es el número del anillo (14/12/2026, jueces: «aclarar en Otro grupo por qué sólo Opta»). */
function explicaFuentes(f: FichaJugador, motivos: Lectura[]): string {
  const deMotivos = new Set(motivos.map((m) => m.fuente));
  const indice = f.indiceWy != null && f.indiceOp != null ? `Wyscout ${f.indiceWy} y Opta ${f.indiceOp}, media ${f.indice}` : f.indiceWy != null ? `sólo Wyscout (${f.indiceWy})` : f.indiceOp != null ? `sólo Opta (${f.indiceOp})` : "";
  const sinOtra =
    f.indiceWy == null && f.indiceOp != null
      ? " No tiene índice de Wyscout: en su descarga no llega a los minutos de la vara o su ficha no casa con la de Opta."
      : f.indiceOp == null && f.indiceWy != null
        ? " No tiene índice de Opta: no llega a los minutos de la vara en Opta o su ficha no casa con la de Wyscout."
        : deMotivos.size === 1
          ? ` Las razones son de ${[...deMotivos][0] === "opta" ? "Opta" : "Wyscout"} porque es donde más destaca; tiene las dos fuentes.`
          : "";
  return indice ? `El número del anillo es su índice: ${indice}.${sinOtra}` : sinOtra.trim();
}

/** Un jugador del scout, guardado en «Mi lista» del buscador (la misma lista, en este aparato). */
function aJugadorBuscador(f: FichaJugador): JugadorBuscador {
  const liga = f.equipo.grupo === 0 ? "primera-rfef-g2" : "primera-rfef-g1";
  const nombre = f.wy?.jugador ?? f.nombre;
  const equipo = f.equipo.nombreWy ?? f.equipo.nombre;
  return { id: `${liga}|${nombre}|${equipo}`, nombre, equipo, liga, ligaCorto: f.equipo.grupo === 0 ? "1.ª RFEF G2" : "1.ª RFEF G1", nivel: 0, posicion: f.posicion, rol: null, edad: f.edad ?? null, min: f.minutos, pj: null, pie: "", altura: null, v: {} };
}

function BotonMiLista({ f }: { f: FichaJugador }) {
  const { ids } = useListaCorta();
  const j = aJugadorBuscador(f);
  const guardado = ids.has(j.id);
  return (
    <button
      type="button"
      onClick={() => {
        const { guardado: queda, ok } = conmutaGuardado(j);
        if (!ok) avisa.error("No se ha podido guardar en este aparato");
        else avisa.exito(queda ? `${j.nombre}, en mi lista` : `${j.nombre}, fuera de mi lista`, queda ? "Se queda en este aparato; la ves en el Buscador, «Mi lista»." : undefined);
      }}
      aria-pressed={guardado}
      title={guardado ? "Quitar de mi lista (seguimiento del Buscador)" : "Añadir a mi lista para seguirle (Buscador)"}
      className={`inline-flex min-h-7 items-center gap-1 text-[11px] font-semibold underline-offset-2 hover:underline ${guardado ? "text-[color:var(--rmcf-gold-ink,#C8A96B)]" : "text-white/70 hover:text-white"}`}
    >
      <Star size={11} aria-hidden fill={guardado ? "currentColor" : "none"} /> {guardado ? "En mi lista" : "A mi lista"}
    </button>
  );
}

/** A un toque desde cada tarjeta y fila: su ficha, sus clips (si los hay) y Mi lista. */
function EnlacesJugadorScout({ f, onAbre }: { f: FichaJugador; onAbre: () => void }) {
  const ficha = enlaceFicha(f);
  const clips = enlaceClips(f);
  const cls = "inline-flex min-h-7 items-center gap-1 text-[11px] font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline";
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      {ficha ? (
        <Link href={ficha.href} className={cls}>
          <ExternalLink size={11} aria-hidden /> {ficha.texto}
        </Link>
      ) : (
        <button type="button" onClick={onAbre} className={cls}>
          <ExternalLink size={11} aria-hidden /> Su ficha
        </button>
      )}
      {clips && (
        <Link href={clips.href} className={cls}>
          <Video size={11} aria-hidden /> {clips.texto}
        </Link>
      )}
      <BotonMiLista f={f} />
    </span>
  );
}

/** Por debajo de estos minutos (unos 7 partidos enteros), el aviso lleva la Pastilla «tendencia». */
const MINUTOS_TENDENCIA = 630;

function TarjetaAviso({ aviso, vara, onAbre }: { aviso: AvisoJugador; vara: number; onAbre: () => void }) {
  const f = aviso.ficha;
  const alerta = aviso.alertas[0];
  const tipos = [...new Set(aviso.alertas.map((a) => a.tipo))];
  const Icono = ICONO_TIPO[alerta.tipo];
  const [primera, ...resto] = alerta.motivos;
  const fuentes = explicaFuentes(f, alerta.motivos);
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.05]" style={f.equipo.esCastilla ? { boxShadow: `inset 3px 0 0 ${ORO}` } : undefined}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
        <Icono size={12} className="text-[#C8A96B]" aria-hidden />
        {tipos.map((t) => ETIQUETA_TIPO[t]).join(" · ")}
        {f.franja && <span className="whitespace-nowrap rounded-full border border-white/10 px-1.5 py-px normal-case tracking-normal text-white/65">{f.franja}</span>}
        <span className="ml-auto whitespace-nowrap normal-case tracking-normal">{CORTO_GRUPO[f.equipo.grupo]}</span>
      </div>
      <h3 className="mt-1.5 text-sm font-semibold leading-snug text-white">{alerta.titulo}</h3>
      <div className="mt-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onAbre} className="block max-w-full truncate text-left text-base font-bold text-white underline-offset-2 hover:underline">
            {f.nombre}
          </button>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-white/55">
            <Escudo equipo={f.equipo.nombre} tam={14} />
            <span className="truncate">
              {[f.equipo.nombre, f.edad != null ? `${f.edad} años` : "", `${f.minutos}′`].filter(Boolean).join(" · ")}
            </span>
          </p>
          {/* 17/12/2026 (estilo visual común, regla 5): el perfil en `Pastilla` (punto oro, texto en tinta); antes, texto oro sobre blanco. */}
          {f.perfil || f.minutos < MINUTOS_TENDENCIA ? (
            <span className="mt-1 flex flex-wrap gap-1">
              {f.perfil && <Pastilla color={ORO_CP}>{f.perfil.nombre}</Pastilla>}
              {/* 27/12/2026 (jueces, análisis y fútbol): con pocos minutos (450′ son 5 partidos), el aviso es una tendencia. */}
              {f.minutos < MINUTOS_TENDENCIA && (
                <Pastilla color={ESTADO.neutro} titulo={`${f.minutos}′: menos de ${MINUTOS_TENDENCIA}′ (unos ${Math.round(MINUTOS_TENDENCIA / 90)} partidos enteros)`}>
                  tendencia
                </Pastilla>
              )}
            </span>
          ) : null}
        </div>
        {/* 14/12/2026 (jueces): la base del índice; 17/12/2026: al `title` del anillo (sale del flujo, no se pierde). */}
        <Anillo valor={f.indice ?? 0} rotulo={vara > 0 ? `Índice ${f.indice} contra ${vara} ${vara === 1 ? PUESTO_SINGULAR[f.puesto].uno : PUESTO_SINGULAR[f.puesto].varios} con ${MINUTOS_REFERENCIA}′ o más` : "Índice de su puesto"} />
      </div>
      {/* Una métrica a la vista; el resto (otras etiquetas, otras razones y las fuentes), al desplegar. */}
      {primera && (
        <ul className="mt-2 border-t border-white/10 pt-2">
          <Motivo m={primera} />
        </ul>
      )}
      {(resto.length > 0 || aviso.alertas.length > 1 || fuentes) && (
        <details className="group mt-1.5">
          <summary className="dedo-44 cursor-pointer list-none text-[11px] font-semibold text-white/55 hover:text-white">
            <span className="group-open:hidden">Ver {resto.length > 0 ? `${resto.length} ${resto.length > 1 ? "razones" : "razón"} más` : "más"}{aviso.alertas.length > 1 ? ` y ${aviso.alertas.length - 1} etiqueta${aviso.alertas.length > 2 ? "s" : ""}` : ""} ▾</span>
            <span className="hidden group-open:inline">Plegar ▴</span>
          </summary>
          {aviso.alertas.length > 1 && (
            <ul className="mt-1 space-y-0.5 text-[11px] leading-snug text-white/60">
              {aviso.alertas.slice(1).map((a) => (
                <li key={a.id}>{a.titulo}</li>
              ))}
            </ul>
          )}
          {resto.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {resto.map((m) => (
                <Motivo key={m.clave} m={m} />
              ))}
            </ul>
          )}
          {fuentes && <p className="mt-2 text-[11px] leading-snug text-white/50">{fuentes}</p>}
        </details>
      )}
      <div className="mt-auto border-t border-white/10 pt-2">
        <EnlacesJugadorScout f={f} onAbre={onAbre} />
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  ENJAMBRE                                                           */
/* ------------------------------------------------------------------ */

function Enjambre({ fichas, puesto, destacados, onAbre }: { fichas: FichaJugador[]; puesto: Puesto | "todos"; destacados: Set<string>; onAbre: (id: string) => void }) {
  const [ref, medido] = useAncho();
  /* Sin medida aún, un ancho de reserva: el SVG se encoge con el contenedor (max-width) y nunca queda en blanco. */
  const ancho = medido > 0 ? medido : 900;
  const carriles =
    puesto === "todos"
      ? ORDEN_PUESTOS.map((p) => ({ clave: p, rotulo: PUESTOS.find((x) => x.key === p)?.label ?? p, de: fichas.filter((f) => f.puesto === p) }))
      : perfilesDe(puesto).map((pf) => ({ clave: pf.clave, rotulo: pf.nombre, de: fichas.filter((f) => f.perfil?.clave === pf.clave) }));
  const conGente = carriles.filter((c) => c.de.length);
  const indices = fichas.map((f) => f.indice ?? 0);
  const lo = Math.max(0, Math.floor((Math.min(...indices) - 2) / 10) * 10);
  const hi = Math.min(100, Math.ceil((Math.max(...indices) + 2) / 10) * 10);
  const izq = ancho < 520 ? 8 : 150;
  const der = 14;
  const util = Math.max(40, ancho - izq - der);
  const x = (v: number) => izq + ((v - lo) / Math.max(1, hi - lo)) * util;
  /* Rótulos (04/12/2026): Destacados (Castilla, los dos mejores y los de los avisos), Todos o Ninguno. Con «Todos», cada carril crece para que quepan. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const altoBase = ancho < 520 ? 92 : 84;
  /* 27/12/2026 (jueces, fútbol): los nombres salen fuera de la nube (encima o debajo) con una línea guía; cada carril gana sitio para esas filas. */
  const alto = altoBase + (rotulos === "todos" ? 72 : rotulos === "destacados" ? 30 : 0);
  const maxMin = Math.max(...fichas.map((f) => f.minutos), 1);
  const radio = (f: FichaJugador) => 3 + 4 * Math.sqrt(f.minutos / maxMin);
  const marcas: number[] = [];
  for (let v = lo; v <= hi; v += 10) marcas.push(v);
  const rotuloDe = rotulosDelMapa(fichas);
  const textoDe = (f: FichaJugador) => rotuloDe.get(f.id) ?? apellido(f.nombre);
  const altoTotal = conGente.length * alto + 26;

  return (
    <div ref={ref} className="mt-4 min-w-0">
        <div className="mb-2">
          <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={fichas.length} />
        </div>
        <svg width={ancho} height={altoTotal} viewBox={`0 0 ${ancho} ${altoTotal}`} role="img" aria-label="Índice de cada jugador por carril" className="block h-auto max-w-full">
          {marcas.map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={0} y2={altoTotal - 22} strokeWidth={v === 50 ? 1.2 : 0.6} strokeDasharray={v === 50 ? "4 3" : undefined} style={{ stroke: tinta(v === 50 ? 0.3 : 0.1) }} />
              <text x={x(v)} y={altoTotal - 6} textAnchor="middle" fontSize={10} style={{ fill: tinta(0.5) }}>
                {v}
              </text>
            </g>
          ))}
          {conGente.map((c, i) => {
            const y0 = i * alto + alto / 2 + (ancho < 520 ? 8 : 0);
            const puntos = c.de.map((f) => ({ id: f.id, x: x(f.indice ?? 0), r: radio(f), prioridad: f.equipo.esCastilla ? 3 : destacados.has(f.id) ? 2 : 0 }));
            const dy = colocaEnjambre(puntos, altoBase - 22);
            /* Rótulos sin pisarse (30/11/2026): primero los del Castilla, luego los dos mejores (y, desde el 04/12, los de los avisos); arriba del punto o, si choca, debajo; si tampoco cabe, sólo al pasar el ratón. Con «Todos», el resto detrás y con más alturas. */
            const porIndice = [...c.de].sort((a, b) => (b.indice ?? 0) - (a.indice ?? 0));
            /*
            | 14/12/2026 (jueces, segunda vuelta): con «Destacados», un tope de rótulos
            | por carril (12 en todo el mapa, más los del Castilla), para que no se
            | monten Fortea/Corral/Aguado; el resto, al pasar el ratón.
            */
            const tope = Math.max(2, Math.floor(12 / Math.max(1, conGente.length)));
            const otros = [...new Set([...porIndice.slice(0, 2), ...porIndice.filter((f) => destacados.has(f.id))])].filter((f) => !f.equipo.esCastilla);
            const candidatos =
              rotulos === "ninguno"
                ? []
                : [...c.de.filter((f) => f.equipo.esCastilla), ...(rotulos === "todos" ? porIndice : otros.slice(0, tope))];
            const cajas: CajaTexto[] = [];
            const rotulados = new Map<string, { x: number; y: number }>();
            const techo = i * alto + (ancho < 520 ? 18 : 4);
            const suelo = (i + 1) * alto - 2;
            /* La nube del carril: de su punto más alto al más bajo. Los nombres van por fuera, en filas de 13 px. */
            const ys = c.de.map((f) => ({ t: y0 + (dy.get(f.id) ?? 0) - radio(f), b: y0 + (dy.get(f.id) ?? 0) + radio(f) }));
            const nubeArriba = Math.min(...ys.map((v) => v.t));
            const nubeAbajo = Math.max(...ys.map((v) => v.b));
            const filas = rotulos === "todos" ? [nubeArriba - 4, nubeAbajo + 12, nubeArriba - 17, nubeAbajo + 25, nubeArriba - 30, nubeAbajo + 38] : [nubeArriba - 4, nubeAbajo + 12];
            for (const f of candidatos) {
              if (rotulados.has(f.id)) continue;
              const cx = x(f.indice ?? 0);
              /* Ancho medido con holgura (11 px seminegrita ≈ 6,8 px por letra) y 8 px de aire entre rótulos. */
              const w = textoDe(f).length * 6.8 + 8;
              let hecho = false;
              for (const ty of filas) {
                if (ty - 10 < techo || ty + 2 > suelo) continue;
                /* Si choca en vertical con su punto, se prueba un poco a cada lado (la línea guía lo ata). */
                for (const dx of [0, -w / 2, w / 2, -w, w]) {
                  const tx = Math.max(izq + w / 2, Math.min(ancho - der - w / 2, cx + dx));
                  if (!cabeCaja({ x0: tx - w / 2, x1: tx + w / 2, y0: ty - 10, y1: ty + 2 }, cajas)) continue;
                  rotulados.set(f.id, { x: tx, y: ty });
                  hecho = true;
                  break;
                }
                if (hecho) break;
              }
            }
            return (
              <g key={c.clave}>
                {i > 0 && <line x1={0} x2={ancho} y1={i * alto} y2={i * alto} strokeWidth={0.6} style={{ stroke: tinta(0.08) }} />}
                <text x={ancho < 520 ? 4 : 0} y={ancho < 520 ? i * alto + 12 : y0} dominantBaseline="middle" fontSize={11} fontWeight={600} style={{ fill: tinta(0.7) }}>
                  {c.rotulo} · {c.de.length}
                </text>
                {[...c.de]
                  .sort((a, b) => Number(destacados.has(a.id) || a.equipo.esCastilla) - Number(destacados.has(b.id) || b.equipo.esCastilla))
                  .map((f) => {
                    const cx = x(f.indice ?? 0);
                    const cy = y0 + (dy.get(f.id) ?? 0);
                    const color = f.equipo.esCastilla ? ORO : destacados.has(f.id) ? COMPARADO : tinta(0.3);
                    return (
                      <g key={f.id}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={radio(f)}
                          role="button"
                          tabIndex={0}
                          aria-label={`${f.nombre}, ${f.equipo.nombre}: índice ${f.indice}`}
                          onClick={() => onAbre(f.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") onAbre(f.id);
                          }}
                          className="cursor-pointer outline-none"
                          strokeWidth={1}
                          style={{ fill: color, stroke: "var(--rmcf-surface, #11161C)" }}
                        >
                          <title>{`${f.nombre} · ${f.equipo.nombre} · ${f.edad ?? "?"} años · índice ${f.indice}`}</title>
                        </circle>
                        {(() => {
                          const sitio = rotulados.get(f.id);
                          if (!sitio) return null;
                          const arriba = sitio.y < cy;
                          return (
                            <>
                              <line x1={cx} y1={arriba ? cy - radio(f) : cy + radio(f)} x2={sitio.x} y2={arriba ? sitio.y + 2 : sitio.y - 10} strokeWidth={0.8} style={{ stroke: tinta(0.35), pointerEvents: "none" }} />
                              {/* Halo del color del fondo: el nombre se lee aunque pase por encima de una raya o un punto. */}
                              <text x={sitio.x} y={sitio.y} textAnchor="middle" fontSize={11} fontWeight={f.equipo.esCastilla ? 700 : 600} paintOrder="stroke" strokeWidth={3} strokeLinejoin="round" style={{ fill: f.equipo.esCastilla ? "var(--rmcf-gold-ink, #C8A96B)" : tinta(0.8), stroke: "var(--rmcf-surface, #11161C)", pointerEvents: "none" }}>
                                {textoDe(f)}
                              </text>
                            </>
                          );
                        })()}
                      </g>
                    );
                  })}
              </g>
            );
          })}
        </svg>
    </div>
  );
}

/** Su ficha: la nuestra en Individual; la de un rival de nuestro grupo, en Plantillas rivales. */
function enlaceFicha(f: FichaJugador): { href: string; texto: string } | null {
  if (f.equipo.esCastilla) return { href: hrefJugador("ficha", { nombre: f.wy?.jugador ?? f.nombre }), texto: "Su ficha" };
  if (f.equipo.grupo === 0) return { href: `/rivals?${new URLSearchParams({ equipo: f.equipo.nombre, jugador: f.wy?.jugador ?? f.nombre }).toString()}`, texto: "Su ficha y clips" };
  return null;
}

/**
 * Sus vídeos: los del Castilla, en la pestaña Vídeos de su ficha. Los de un
 * rival de nuestro grupo van dentro de su ficha de Plantillas rivales (clips de
 * Hudl, si los hay), que ya enlaza «Su ficha»; del otro grupo no hay.
 */
function enlaceClips(f: FichaJugador): { href: string; texto: string } | null {
  if (f.equipo.esCastilla) return { href: hrefJugador("videos", { nombre: f.wy?.jugador ?? f.nombre }), texto: "Sus vídeos" };
  return null;
}

/* ------------------------------------------------------------------ */
/*  CLASIFICACIÓN                                                      */
/* ------------------------------------------------------------------ */

function Clasificacion({ fichas, minutos, total, onAbre, orden: porOrden }: { fichas: FichaJugador[]; minutos: number; total: number; onAbre: (id: string) => void; orden: OrdenScout | null }) {
  const [cuantos, setCuantos] = useState(25);
  /* Con ?orden=, por esa nota (los que no la tienen, al final, por índice); sin él, por índice. */
  const notaDe = (f: FichaJugador) => porOrden?.nota.get(f.id)?.nota ?? null;
  const orden = [...fichas].sort((a, b) => {
    if (porOrden) {
      const na = notaDe(a);
      const nb = notaDe(b);
      if (na != null && nb != null && na !== nb) return porOrden.menos ? na - nb : nb - na;
      if ((na == null) !== (nb == null)) return na == null ? 1 : -1;
    }
    return (b.indice ?? 0) - (a.indice ?? 0);
  });
  if (!orden.length) return null;
  const nombresOrden = porOrden ? porOrden.claves.map((k) => nombreDe(k)).join(" y ") : "";
  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03]" aria-labelledby="titulo-clasif">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 id="titulo-clasif" className="flex items-center gap-2 text-sm font-semibold text-white">
            <Microscope size={15} className="text-[#C8A96B]" aria-hidden /> La clasificación ({orden.length})
          </h2>
          {orden.length < total && (
            <p className="mt-0.5 text-[11px] text-white/45">
              {orden.length} de los {total} de la vara: los que pasan los filtros de ahora ({minutos}′ o más y el resto de filtros). El índice sigue siendo contra los {total}.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] text-white/45">
            {porOrden
              ? `Por ${nombresOrden.toLowerCase()}${porOrden.claves.length > 1 ? " (media de sus percentiles en el puesto)" : ""}, de ${porOrden.menos ? "menos a más" : "más a menos"}; pulsa un nombre para abrir su ficha.`
              : "Por índice; pulsa un nombre para abrir su ficha."}
          </p>
          {porOrden && (
            <button type="button" onClick={quitaOrdenDeUrl} className="rounded-lg border border-white/10 px-2 py-1 text-[11px] text-white/70 transition hover:bg-white/[0.06] hover:text-white">
              Ordenar por índice
            </button>
          )}
          <SelectorModoEquipo />
        </div>
      </header>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full sm:min-w-[640px] text-left text-[12px]">
          <thead className="text-[10px] uppercase tracking-[0.14em] text-white/40">
            <tr>
              <th className="px-4 py-2 font-semibold">#</th>
              <th className="px-2 py-2 font-semibold">Jugador</th>
              <th className="hidden px-2 py-2 font-semibold sm:table-cell">Puesto · perfil</th>
              <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">Edad</th>
              <th className="px-2 py-2 text-right font-semibold">Min</th>
              {porOrden && <th className="px-2 py-2 text-right font-semibold">{nombresOrden}</th>}
              <th className="w-[30%] px-2 py-2 font-semibold">Índice</th>
              <th className="hidden px-4 py-2 font-semibold sm:table-cell">Fuentes</th>
            </tr>
          </thead>
          <tbody>
            {orden.slice(0, cuantos).map((f, i) => (
              <tr key={f.id} className="border-t border-white/[0.06]" style={f.equipo.esCastilla ? { background: "color-mix(in srgb, var(--rmcf-gold-ink) 8%, transparent)" } : undefined}>
                <td className="px-4 py-2 tabular-nums text-white/45">{i + 1}</td>
                <td className="px-2 py-2">
                  <button type="button" onClick={() => onAbre(f.id)} className="text-left font-semibold text-white underline-offset-2 hover:underline">
                    {f.nombre}
                  </button>
                  <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-white/50">
                    <EtiquetaEquipo nombre={f.equipo.nombre} lado={12} />
                  </span>
                  {/* 14/12/2026 (jueces, segunda vuelta): a un toque, su ficha, sus clips y Mi lista, con el jugador ya elegido. 17/12/2026 (regla 6): en «⋯», no tres enlaces en cada fila. */}
                  {/* Plegado en línea (no un menú flotante: la tabla se desliza y lo recortaría). */}
                  <details className="group mt-0.5">
                    <summary className="inline-flex min-h-[28px] min-w-[28px] cursor-pointer list-none items-center justify-center rounded-md border border-white/10 text-white/60 hover:text-white [&::-webkit-details-marker]:hidden" aria-label={`Más de ${f.nombre}: su ficha, sus clips y mi lista`} title="Su ficha, sus clips y mi lista">
                      <MoreHorizontal size={14} aria-hidden />
                    </summary>
                    <EnlacesJugadorScout f={f} onAbre={() => onAbre(f.id)} />
                  </details>
                </td>
                <td className="hidden px-2 py-2 text-white/70 sm:table-cell">
                  {PUESTOS.find((p) => p.key === f.puesto)?.corto}
                  {f.perfil && <span className="block text-[11px] text-white/50">{f.perfil.nombre}</span>}
                </td>
                <td className="hidden px-2 py-2 text-right tabular-nums text-white/70 sm:table-cell">{f.edad ?? ""}</td>
                <td className="px-2 py-2 text-right tabular-nums text-white/70">{f.minutos}</td>
                {porOrden && (
                  <td className="px-2 py-2 text-right text-[11px] tabular-nums text-white/75">
                    {(porOrden.nota.get(f.id)?.valores ?? [])
                      .map((v, k) => (v == null ? "" : textoValor(porOrden.claves[k], v, f)))
                      .filter(Boolean)
                      .map((t) => (
                        <span key={t} className="block whitespace-nowrap">
                          {t}
                        </span>
                      ))}
                  </td>
                )}
                <td className="px-2 py-2">
                  <BarraNota valor={f.indice ?? 0} />
                </td>
                <td className="hidden px-4 py-2 sm:table-cell">
                  <span className="flex gap-1">
                    {f.indiceWy != null && <SelloFuente fuente="wyscout" />}
                    {f.indiceOp != null && <SelloFuente fuente="opta" />}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {orden.length > cuantos && (
        <div className="border-t border-white/10 px-4 py-3">
          <button type="button" onClick={() => setCuantos((n) => n + 50)} className="rounded-xl border border-white/10 px-3 py-1.5 text-[12px] text-white/70 transition hover:bg-white/[0.06] hover:text-white">
            Ver 50 más
          </button>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  FICHA                                                              */
/* ------------------------------------------------------------------ */

function FichaDialogo({ ficha: f, poblacion, onClose }: { ficha: FichaJugador; poblacion: Poblacion; onClose: () => void }) {
  const ejes = ejesRadar(f, poblacion).map((e) => ({ nombre: e.nombre, valor: e.percentil, fuente: e.fuente }));
  const fuertes = f.lecturas.slice(0, 8);
  const flojos = [...f.lecturas].reverse().filter((l) => l.percentil <= 40).slice(0, 4);
  const enlaces: { href: string; texto: string }[] = [];
  /* 01/12/2026 (navegación, 2.ª ronda): un solo criterio, `hrefJugador`. Los del
     Castilla, a su ficha; sus datos (Wyscout y Opta), a Data análisis, para
     todos los que tengan Wyscout, rotulado «Sus datos». */
  if (f.equipo.esCastilla) enlaces.push({ href: hrefJugador("ficha", { nombre: f.wy?.jugador ?? f.nombre }), texto: "Ficha" });
  if (f.wy) enlaces.push({ href: hrefJugador("data", { nombre: f.wy.jugador }), texto: "Sus datos" });
  if (!f.equipo.esCastilla && f.equipo.grupo === 0) enlaces.push({ href: `/rivals?${new URLSearchParams({ equipo: f.equipo.nombre, jugador: f.wy?.jugador ?? f.nombre }).toString()}`, texto: `Su ficha en Plantillas rivales` });
  enlaces.push({ href: `/scout-liga-equipos?equipo=${encodeURIComponent(f.equipo.clave)}`, texto: `Cómo juega ${f.equipo.nombre}` });

  return (
    <Dialog
      title={f.nombre}
      subtitle={[f.equipo.nombre, CORTO_GRUPO[f.equipo.grupo], f.edad != null ? `${f.edad} años` : "", f.posicion, `${f.minutos}′`].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={
        <>
          {enlaces.map((e) => (
            <Link key={e.href} href={e.href} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-[12px] text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              <ExternalLink size={12} aria-hidden /> {e.texto}
            </Link>
          ))}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-4">
        <Anillo valor={f.indice ?? 0} tam={64} rotulo="Índice de su puesto" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">Índice de {PUESTO_SINGULAR[f.puesto].uno}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-white/65">
            {f.indiceWy != null && (
              <span className="inline-flex items-center gap-1">
                <SelloFuente fuente="wyscout" /> {f.indiceWy}
              </span>
            )}
            {f.indiceOp != null && (
              <span className="inline-flex items-center gap-1">
                <SelloFuente fuente="opta" /> {f.indiceOp}
              </span>
            )}
            {f.franja && <span className="rounded-full border border-white/10 px-2 py-px text-[11px] text-white/70">{f.franja}</span>}
          </p>
          {f.perfil && (
            <p className="mt-1.5 text-sm font-semibold text-[#C8A96B]">
              {f.perfil.nombre}
              {f.casiPerfil && <span className="font-normal text-white/55"> · a caballo con {f.casiPerfil.nombre.toLowerCase()}</span>}
            </p>
          )}
          {f.perfil && <p className="text-[12px] text-white/55">{f.perfil.que}</p>}
        </div>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="min-w-0">
          {ejes.length >= 3 && (
            <>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Su firma frente a los de su puesto</p>
              <Radar ejes={ejes} />
            </>
          )}
          {f.perfiles.length > 1 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Nota de cada perfil</p>
              {f.perfiles.map((n) => (
                <div key={n.perfil.clave} className="flex items-center gap-2 text-[12px]">
                  <span className="w-40 shrink-0 truncate text-white/70">{n.perfil.nombre}</span>
                  <BarraNota valor={n.nota} color={n.perfil.clave === f.perfil?.clave ? ORO : tinta(0.35)} />
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Lo que más destaca</p>
          <ul className="mt-2 space-y-1.5">
            {fuertes.map((m) => (
              <Motivo key={m.clave} m={m} />
            ))}
          </ul>
          {flojos.length > 0 && (
            <>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Dónde queda por debajo</p>
              <ul className="mt-2 space-y-1.5">
                {flojos.map((m) => (
                  <Motivo key={m.clave} m={m} />
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
      <p className="mt-4 text-[11px] text-white/45">Percentiles contra los {PUESTO_SINGULAR[f.puesto].varios} de los dos grupos con {MINUTOS_REFERENCIA}′ o más en esa fuente. Un porcentaje de pocos intentos no se juzga.</p>
    </Dialog>
  );
}
