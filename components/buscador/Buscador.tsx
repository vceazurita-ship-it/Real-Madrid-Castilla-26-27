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
|
| Segunda vuelta (04/12/2026, «corrige errores de diseño y amplía»): la ficha
| al lado de la lista y fija (en el móvil, hoja a pantalla completa con Esc),
| filtros fijos a la izquierda (o en cajón por debajo de 1280 px), filas de
| ~50 px, muestra corta relativa a su liga, «Cómo se lee» plegado, y además:
| ordenar por cualquier cosa, CSV, «Mi lista» (lib/buscador/lista.ts), el
| comparador de hasta tres (Comparador.tsx), el estado en la dirección
| (lib/buscador/url.ts), «como X» / parecidos y el equipo frente al Castilla.
*/

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, BarChart3, ExternalLink, GitCompareArrows, Link2, Loader2, RotateCcw, Scale, Search, SlidersHorizontal, Sparkles, Star, Users, Shield, UserRound, X } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, Panel, Segmented } from "@/components/abp/ui";
import { EsqueletoPantalla } from "@/components/ui/estados";
import { Hoja, useEsAncha, useEsMuyAncha } from "@/components/buscador/Hoja";
import { Herramientas } from "@/components/buscador/Herramientas";
import { ListaCorta } from "@/components/buscador/ListaCorta";
import { Comparador, MAX_COMPARA } from "@/components/buscador/Comparador";
import { aviso, enPalabras } from "@/lib/avisos";
import { csvEquipos, csvJugadores, descarga, nombreArchivo } from "@/lib/buscador/csv";
import { conmutaGuardado, useListaCorta } from "@/lib/buscador/lista";
import { ORDEN_BASE, opcionesEquipo, opcionesJugador, ordena, rotuloValor, valorEquipo, valorJugador, type Orden } from "@/lib/buscador/orden";
import { aUrl, escribeUrl, leeUrl } from "@/lib/buscador/url";
import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { tinta } from "@/components/data/graficas";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { FONDO_ROTULO } from "@/components/data/visual/InterruptorNombres";
import {
  LIGAS_JUGADORES,
  LIGA_NUESTRA,
  META,
  minutosLider,
  muestraCorta,
  METRICAS_EQUIPO,
  METRICAS_JUGADOR,
  PEDIDO_BASE,
  PERFILES,
  PERFILES_EQUIPO,
  ROLES,
  busca,
  buscaEquipos,
  buscaJugadorPorNombre,
  detectaComo,
  interpretaLocal,
  resultadoDe,
  similares,
  descomprime,
  esCastilla,
  factorLiga,
  parecidos,
  percentilesPorLiga,
  puestoEs,
  puestosEs,
  type DatosBuscador,
  type DatosLigas,
  type Jugador,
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
  "Parecidos a Rodri pero más jóvenes",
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
          {/* 14/12/2026 (fútbol): a 390 px el ⋮ pisaba la cabecera de «Los 25 primeros»: margen derecho en el móvil.
              Tercera vuelta (marketing): seguía montado sobre el borde de «La constelación» y de la lista; el canal derecho
              ya es más ancho que el botón flotante (right-2 + 44 px en el móvil, right-5 + 44 px en escritorio). */}
          <div className="mx-auto w-full max-w-[1600px] space-y-5 py-5 pl-4 pr-14 sm:pl-6 sm:pr-20 lg:pl-10">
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
  const lider = useMemo(() => minutosLider(todos), [todos]);
  /* El enlace compartido (04/12/2026): lo que traiga la dirección manda al abrir. Motor sólo se pinta en el cliente. */
  const [inicial] = useState(leeUrl);
  const [pedido, setPedido] = useState<Pedido>(inicial?.pedido ?? PEDIDO_BASE);
  const [orden, setOrden] = useState<Orden>(inicial?.orden ?? ORDEN_BASE);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [respuesta, setRespuesta] = useState<{ texto: string; motor: string } | null>(null);
  const [sel, setSel] = useState<string | null>(inicial?.sel ?? null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  /* «Ver más» (04/12/2026, revisión de expertos): la lista crece de 25 en 25 y vuelve a su tamaño con cada búsqueda. */
  const [extra, setExtra] = useState(0);
  /* Móvil: la constelación va tras su botón, junto a Filtros (en escritorio se ve siempre, encima de la lista). */
  const [verConst, setVerConst] = useState(false);
  /* 04/12/2026 (diseño): en escritorio la ficha va al lado, fija; en el móvil, en una hoja que se abre al tocar. */
  const ancha = useEsAncha();
  const muyAncha = useEsMuyAncha();
  const [fichaAbierta, setFichaAbierta] = useState(Boolean(inicial?.sel));
  const cierraFicha = useCallback(() => setFichaAbierta(false), []);
  const cierraFiltros = useCallback(() => setFiltrosAbiertos(false), []);
  /* Mi lista y el comparador. */
  const { lista: guardados, ids: idsGuardados } = useListaCorta();
  const [listaAbierta, setListaAbierta] = useState(false);
  const cierraLista = useCallback(() => setListaAbierta(false), []);
  const [comp, setComp] = useState<string[]>([]);
  const [compAbierto, setCompAbierto] = useState(false);
  const cierraComp = useCallback(() => setCompAbierto(false), []);

  useEffect(() => {
    escribeUrl({ pedido, sel, orden });
  }, [pedido, sel, orden]);

  const elige = (id: string | null) => {
    setSel(id);
    if (id) setFichaAbierta(true);
  };
  const cambia = (p: Partial<Pedido>) => {
    setPedido((x) => {
      const n = { ...x, ...p };
      /* Otro puesto u otro modo: se sale de «parecidos a». */
      if (n.parecidoA && (("rol" in p && p.rol !== x.rol) || n.modo !== "jugadores")) n.parecidoA = null;
      return n;
    });
    setSel(null);
    setExtra(0);
  };
  /* «Como X» / «Buscar parecidos»: los de su puesto, del más parecido al menos; los filtros de edad y liga siguen valiendo. */
  const buscaParecidos = (id: string, mas: Partial<Pedido> = {}) => {
    const j = todos.find((x) => x.id === id);
    if (!j?.rol) return;
    setPedido((x) => ({ ...x, modo: "jugadores", rol: j.rol, pesos: x.rol === j.rol ? x.pesos : {}, exige: [], nombre: "", ...mas, parecidoA: id }));
    setOrden({ k: "parecido", asc: false });
    setSel(null);
    setExtra(0);
    setFichaAbierta(false);
  };
  const quitaParecidos = () => {
    cambia({ parecidoA: null });
    setOrden(ORDEN_BASE);
  };
  const pregunta = async (t: string) => {
    const q = t.trim();
    if (!q) return;
    setTexto(q);
    /* «como Rodri pero más joven», «parecidos a Rodri»: lo resuelve la pantalla, que tiene los nombres. */
    const como = detectaComo(q);
    const ref = como ? buscaJugadorPorNombre(todos, como.nombre) : null;
    if (como && ref?.rol) {
      const { pedido: p } = interpretaLocal(q);
      const edadMax = como.masJoven && ref.edad ? Math.min(p.edadMax ?? 99, ref.edad - 1) : p.edadMax;
      buscaParecidos(ref.id, { ligas: p.ligas, edadMin: p.edadMin, edadMax, pie: p.pie, alturaMin: p.alturaMin, exige: p.exige, n: p.n, minutos: PEDIDO_BASE.minutos, ajusteLiga: true });
      setRespuesta({
        texto: `Busco los ${ROLES.find((r) => r.k === ref.rol)?.plural.toLowerCase() ?? "jugadores"} que más se parecen a ${ref.nombre} (${ref.equipo}, ${ref.ligaCorto}) por su perfil de percentiles${como.masJoven && ref.edad ? `, de ${ref.edad - 1} años o menos` : ""}.`,
        motor: "local",
      });
      return;
    }
    setPensando(true);
    try {
      const r = await fetch("/api/buscador/pregunta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: q }) });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error ?? "sin respuesta");
      setPedido({ ...PEDIDO_BASE, ...d.pedido, parecidoA: null });
      setOrden(ORDEN_BASE);
      setRespuesta({ texto: d.respuesta, motor: d.motor });
      setSel(null);
      setExtra(0);
    } catch (e) {
      setRespuesta({ texto: `No he podido entender la pregunta (${(e as Error).message}). Usa los filtros.`, motor: "error" });
    } finally {
      setPensando(false);
    }
  };

  /* El de referencia del modo «como X» (aunque los filtros lo dejen fuera). */
  const ref = useMemo(() => (pedido.modo === "jugadores" && pedido.parecidoA ? resultadoDe(todos, pre, pedido.parecidoA, pedido) : null), [todos, pre, pedido]);
  const jug = useMemo(() => {
    if (pedido.modo !== "jugadores") return [];
    const res = busca(todos, pre, ref ? { ...pedido, rol: ref.j.rol } : pedido);
    return ref ? res.filter((r) => r.j.id !== ref.j.id) : res;
  }, [todos, pre, pedido, ref]);
  const parecido = useMemo(() => (ref ? new Map(similares(ref, jug).map((x) => [x.r.j.id, x.s])) : undefined), [ref, jug]);
  /* Revisión 04/12: un orden que ya no existe (un bloque de otro puesto) vuelve al índice, y el selector lo dice. */
  const opcionesOrden = pedido.modo === "jugadores" ? opcionesJugador(ref?.j.rol ?? pedido.rol, Boolean(parecido)) : opcionesEquipo();
  const ordenEf = opcionesOrden.some((o) => o.k === orden.k) ? orden : ORDEN_BASE;
  const jugOrd = useMemo(() => (ordenEf.k === "indice" && !ordenEf.asc ? jug : ordena(jug, (r) => valorJugador(r, ordenEf.k, parecido), ordenEf.asc)), [jug, ordenEf.k, ordenEf.asc, parecido]);
  /* El del Castilla de cada puesto (el de más minutos), con los mismos pesos: para comparar y para «Qué hacemos con él». */
  const castilla = useMemo(() => {
    const m = new Map<Rol, Resultado>();
    if (pedido.modo !== "jugadores") return m;
    const nuestros = busca(todos, pre, { ...PEDIDO_BASE, rol: null, ligas: [LIGA_NUESTRA], minutos: 0, pesos: pedido.pesos, ajusteLiga: pedido.ajusteLiga, exige: [] }).filter((r) => esCastilla(r.j.equipo));
    for (const r of nuestros) {
      const ya = m.get(r.j.rol as Rol);
      if (!ya || r.j.min > ya.j.min) m.set(r.j.rol as Rol, r);
    }
    return m;
  }, [todos, pre, pedido.modo, pedido.pesos, pedido.ajusteLiga]);
  const eqs = useMemo(() => (pedido.modo === "equipos" ? buscaEquipos(ligasEq, pedido) : []), [ligasEq, pedido]);
  const eqsOrd = useMemo(() => (ordenEf.k === "indice" && !ordenEf.asc ? eqs : ordena(eqs, (r) => valorEquipo(r, ordenEf.k), ordenEf.asc)), [eqs, ordenEf.k, ordenEf.asc]);
  /* El Castilla entre los equipos (con el perfil pedido), para «Comparar con el Castilla» en la ficha de equipo. */
  const castillaEq = useMemo(() => (pedido.modo === "equipos" ? buscaEquipos(ligasEq, { ...pedido, ligas: [], nombre: "" }).find((r) => esCastilla(r.nombre)) ?? null : null), [ligasEq, pedido]);

  const resuelve = (id: string) => jug.find((r) => r.j.id === id) ?? resultadoDe(todos, pre, id, pedido);
  const conmutaEstrella = (j: Jugador) => {
    const { guardado: queda, ok } = conmutaGuardado(j);
    if (!ok) return aviso.error("No se ha podido guardar", "Este navegador no deja guardar (modo privado o sin sitio).");
    aviso.exito(queda ? `${j.nombre}, en Mi lista` : `${j.nombre}, fuera de Mi lista`, queda ? "Se queda guardado en este aparato. Ábrela con «Mi lista»." : undefined);
  };
  const conmutaComp = (id: string) => {
    if (comp.includes(id)) return setComp(comp.filter((x) => x !== id));
    if (comp.length >= MAX_COMPARA) {
      aviso.info("Como mucho tres a la vez", "Quita uno de la comparación para añadir otro.");
      return;
    }
    setComp([...comp, id]);
  };
  const compRs = comp.map(resuelve).filter((r): r is Resultado => r != null);
  const marcas: Marcas = { guardados: idsGuardados, estrella: conmutaEstrella, comp, conmutaComp, parecidos: buscaParecidos };
  const cuantos = pedido.n + extra;
  const exporta = () => {
    if (pedido.modo === "jugadores") descarga(nombreArchivo("buscador-jugadores"), csvJugadores(jugOrd.slice(0, cuantos), parecido));
    else descarga(nombreArchivo("buscador-equipos"), csvEquipos(eqsOrd.slice(0, cuantos)));
  };
  const copiaEnlace = async () => {
    escribeUrl({ pedido, sel, orden });
    try {
      await navigator.clipboard.writeText(window.location.href);
      aviso.exito("Enlace copiado", "Quien lo abra verá esta misma búsqueda, con sus filtros y el jugador elegido.");
    } catch (e) {
      aviso.error("No se ha podido copiar el enlace", enPalabras(e) || "El navegador no deja copiar: copia la dirección de arriba.");
    }
  };
  const herramientas = <Herramientas orden={ordenEf} setOrden={setOrden} opciones={opcionesOrden} exporta={exporta} />;
  const filtros = (
    <Filtros
      pedido={pedido}
      cambia={cambia}
      ligasEq={ligasEq}
      ligasJug={crudo.ligas.map((l) => l.slug)}
      conteo={pedido.modo === "jugadores" ? jug.length : eqs.length}
      deNombre={(t) => {
        const c = detectaComo(t);
        return c ? buscaJugadorPorNombre(todos, c.nombre) : null;
      }}
      buscaParecidos={(id) => buscaParecidos(id)}
    />
  );
  /* Dónde va la ficha: columna fija al lado (lg+) u hoja a pantalla completa (móvil y tableta en vertical). */
  const sitioFicha = (titulo: string, ficha: ReactNode) =>
    ancha ? (
      <div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-2xl">{ficha}</div>
    ) : (
      <Hoja titulo={titulo} abierta={fichaAbierta} cierra={cierraFicha} lado="inferior">
        {ficha}
      </Hoja>
    );
  /* «Ver la constelación» (móvil): se abre y la vista baja hasta ella, con su frase arriba. */
  const abreConst = () => {
    setVerConst(true);
    requestAnimationFrame(() => document.getElementById("buscador-constelacion")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const boton = "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm text-white/80 hover:bg-white/[0.05] hover:text-white";

  return (
    <div className={`space-y-5 ${pedido.modo === "jugadores" && comp.length ? "pb-20" : ""}`}>
      <Pregunta texto={texto} setTexto={setTexto} pregunta={pregunta} pensando={pensando} />
      {respuesta && <Respuesta respuesta={respuesta} pedido={pedido} jug={jugOrd} eqs={eqsOrd} cierra={() => setRespuesta(null)} />}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          ariaLabel="Qué buscas"
          value={pedido.modo}
          onChange={(m) => {
            cambia({ modo: m, ligas: [] });
            setOrden(ORDEN_BASE);
          }}
          options={[
            { key: "jugadores", label: "Jugadores" },
            { key: "equipos", label: "Equipos" },
          ]}
        />
        <button type="button" onClick={() => setFiltrosAbiertos((x) => !x)} aria-expanded={filtrosAbiertos} className={`${boton} xl:hidden`}>
          <SlidersHorizontal size={14} aria-hidden /> Filtros
        </button>
        {pedido.modo === "jugadores" && pedido.rol && (
          <button type="button" onClick={() => (verConst ? setVerConst(false) : abreConst())} aria-expanded={verConst} className={`${boton} lg:hidden`}>
            <Sparkles size={14} aria-hidden /> {verConst ? "Ocultar la constelación" : "Ver la constelación"}
          </button>
        )}
        <button type="button" onClick={() => setListaAbierta(true)} className={boton}>
          <Star size={14} aria-hidden /> Mi lista ({guardados.length})
        </button>
        <button type="button" onClick={copiaEnlace} className={boton} title="Copia un enlace con esta búsqueda para compartirla">
          <Link2 size={14} aria-hidden /> Copiar enlace
        </button>
        <button
          type="button"
          onClick={() => {
            setPedido({ ...PEDIDO_BASE, modo: pedido.modo });
            setOrden(ORDEN_BASE);
            setRespuesta(null);
            setTexto("");
            setExtra(0);
            setSel(null);
          }}
          className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs text-white/55 hover:text-white"
        >
          <RotateCcw size={13} aria-hidden /> Empezar de cero
        </button>
      </div>

      <div className="grid gap-5 xl:grid-cols-[272px_minmax(0,1fr)]">
        {muyAncha ? (
          <aside className="min-w-0">
            {/* 14/12/2026 (tercera vuelta, fútbol): la caja acaba por encima de la píldora de avisos (abajo a la izquierda) y deja aire al final para que «Nombre» no quede tapado. */}
            <div className="sticky top-20 max-h-[calc(100dvh-12.5rem)] overflow-y-auto overscroll-contain rounded-2xl pb-14">{filtros}</div>
          </aside>
        ) : (
          <Hoja titulo="Filtros" abierta={filtrosAbiertos} cierra={cierraFiltros} lado="izquierda">
            {filtros}
          </Hoja>
        )}
        <div className="min-w-0 space-y-5">
          {pedido.modo === "jugadores" ? (
            <Jugadores
              res={jugOrd}
              porIndice={jug}
              pedido={pedido}
              sel={sel}
              setSel={elige}
              cuantos={cuantos}
              verMas={() => setExtra((x) => x + 25)}
              tamano={pre.tamano}
              castilla={castilla}
              verConst={verConst}
              abreConst={abreConst}
              sitio={sitioFicha}
              lider={lider}
              resuelve={resuelve}
              marcas={marcas}
              herramientas={herramientas}
              orden={ordenEf}
              parecido={parecido}
              refParecido={ref}
              quitaParecidos={quitaParecidos}
            />
          ) : (
            <Equipos res={eqsOrd} pedido={pedido} sel={sel} setSel={elige} cuantos={cuantos} verMas={() => setExtra((x) => x + 25)} sitio={sitioFicha} herramientas={herramientas} orden={orden} castilla={castillaEq} />
          )}
        </div>
      </div>
      <p className="text-xs text-white/45">
        Jugadores: Wyscout de {crudo.ligas.map((l) => `${l.corto} (${l.jugadores.length})`).join(", ")}, al {new Date(crudo.generado).toLocaleDateString("es-ES")}. Equipos: los «Team Stats» de Wyscout de {ligasEq.ligas.map((l) => l.corto).join(", ")}.
        {ligasEq.ligas.some((l) => l.slug === "primera-rfef-g1") && !crudo.ligas.some((l) => l.slug === "primera-rfef-g1") ? " De Primera RFEF, los equipos de los dos grupos y los jugadores sólo del nuestro (G2): del G1 no se descargan jugadores." : ""}{" "}
        Cada uno se mide contra los de su puesto (o su liga) con 450′ o más; «ajustar por liga» multiplica por el nivel de la liga (élite 1; Primera RFEF 0,72).
      </p>

      <Hoja titulo={`Mi lista (${guardados.length})`} abierta={listaAbierta} cierra={cierraLista} ancho="max-w-2xl">
        <ListaCorta
          lista={guardados}
          resuelve={resuelve}
          abre={(id) => {
            setListaAbierta(false);
            if (pedido.modo !== "jugadores") cambia({ modo: "jugadores", ligas: [] });
            elige(id);
          }}
        />
      </Hoja>
      <Hoja titulo={`Comparar (${compRs.length})`} abierta={compAbierto} cierra={cierraComp} ancho="max-w-5xl">
        <Comparador
          rs={compRs}
          quita={(id) => setComp(comp.filter((x) => x !== id))}
          abre={(id) => {
            setCompAbierto(false);
            elige(id);
          }}
        />
      </Hoja>
      {/* La barra flotante del comparador (sólo jugadores). */}
      {pedido.modo === "jugadores" && comp.length > 0 && !compAbierto && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex max-w-full items-center gap-2 rounded-full border border-white/15 bg-[#0B0F14] py-1.5 pl-3 pr-1.5 shadow-2xl">
            <span className="hidden min-w-0 truncate text-xs text-white/65 sm:block">{compRs.map((r) => r.j.nombre).join(" · ")}</span>
            <button type="button" onClick={() => setCompAbierto(true)} className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#C8A96B] px-4 text-sm font-semibold text-[#0B0F14]">
              <GitCompareArrows size={15} aria-hidden /> Comparar ({comp.length})
            </button>
            <button type="button" onClick={() => setComp([])} aria-label="Vaciar la comparación" title="Vaciar" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/55 hover:bg-white/[0.06] hover:text-white">
              <X size={15} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Lo que se marca desde una fila o la ficha: estrella (Mi lista), comparar y «Buscar parecidos». */
type Marcas = { guardados: Set<string>; estrella: (j: Jugador) => void; comp: string[]; conmutaComp: (id: string) => void; parecidos: (id: string) => void };

/* ------------------------------ la pregunta ------------------------------ */

/* En el móvil (390 px) el ejemplo largo se cortaba: uno corto en pantalla estrecha. */
const ESTRECHA = "(max-width: 639px)";
const suscribeAncho = (aviso: () => void) => {
  const m = window.matchMedia(ESTRECHA);
  m.addEventListener("change", aviso);
  return () => m.removeEventListener("change", aviso);
};
const esEstrecha = () => window.matchMedia(ESTRECHA).matches;

function Pregunta({ texto, setTexto, pregunta, pensando }: { texto: string; setTexto: (t: string) => void; pregunta: (t: string) => void; pensando: boolean }) {
  const estrecha = useSyncExternalStore(suscribeAncho, esEstrecha, () => false);
  const listo = Boolean(texto.trim());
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
            placeholder={estrecha ? "«Un 6 zurdo sub-23 que robe»" : "«Un 6 zurdo sub-23 que robe mucho y progrese» · «equipos que presionan alto en la Premier»"}
            className="h-14 w-full rounded-2xl border border-white/15 bg-[#0B0F14]/70 pl-11 pr-4 text-base text-white shadow-[0_0_0_1px_rgba(200,169,107,0.12),0_12px_40px_-20px_rgba(200,169,107,0.6)] outline-none backdrop-blur placeholder:text-white/35 focus:border-[#C8A96B]/70"
          />
        </label>
        <button
          type="submit"
          disabled={pensando || !listo}
          title={listo ? undefined : "Escribe qué buscas"}
          className={`inline-flex h-14 items-center justify-center gap-2 rounded-2xl px-6 text-base font-semibold transition ${
            listo || pensando
              ? "bg-[#C8A96B] text-[#0B0F14] shadow-[0_10px_30px_-10px_rgba(200,169,107,0.9)] ring-2 ring-[#C8A96B]/40 hover:brightness-110"
              : "cursor-not-allowed bg-[#C8A96B]/45 text-[#0B0F14]/80"
          }`}
        >
          {pensando ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ArrowUpRight size={18} aria-hidden />}
          {pensando ? "Pensando…" : "Buscar"}
        </button>
      </form>
      {/* En el móvil, una sola fila que se desliza (los seis ocupaban una pantalla); 05/12/2026: con un difuminado a la derecha que dice que sigue (antes parecía cortada). */}
      <div className="relative -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-none [mask-image:linear-gradient(to_right,#000_80%,transparent)] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 sm:[mask-image:none]">
        {EJEMPLOS.map((e) => (
          <button key={e} type="button" onClick={() => pregunta(e)} className="min-h-[32px] shrink-0 whitespace-nowrap rounded-full border border-white/12 bg-white/[0.04] px-3 text-xs text-white/75 transition hover:border-[#C8A96B]/60 hover:text-white">
            {e}
          </button>
        ))}
        {/* Hueco final: el último ejemplo se lee entero al llegar al final, fuera del difuminado. */}
        <span aria-hidden className="w-16 shrink-0 sm:hidden" />
      </div>
    </section>
  );
}

/*
| CÓMO SE HA TRADUCIDO LA PREGUNTA (04/12/2026, segunda vuelta de los jueces):
| chips con los filtros y los pesos que quedan puestos.
*/
function traduccion(p: Pedido): string[] {
  const nombreLiga = (s: string) => LIGAS_JUGADORES.find((l) => l.slug === s)?.corto ?? NOMBRE_LIGA_EQ[s] ?? s;
  const out: string[] = [p.modo === "jugadores" ? "Jugadores" : "Equipos", p.ligas.length ? `Ligas: ${p.ligas.map(nombreLiga).join(", ")}` : "Todas las ligas"];
  if (p.modo === "jugadores") {
    out.push(p.rol ? `Puesto: ${ROLES.find((r) => r.k === p.rol)?.nombre}` : "Todos los puestos");
    if (p.edadMin != null || p.edadMax != null) out.push(`Edad: ${p.edadMin ?? "—"} a ${p.edadMax ?? "—"}`);
    if (p.pie) out.push(p.pie === "izquierdo" ? "Zurdo" : "Diestro");
    if (p.alturaMin != null) out.push(`${p.alturaMin} cm o más`);
    out.push(`${p.minutos}′ o más`);
    for (const e of p.exige) out.push(`${META.get(e.k)?.nombre ?? e.k}: P${e.p}+`);
    if (p.rol && Object.keys(p.pesos).length) out.push(`Pesos: ${pesosSobre100(p.rol, p).map((b) => `${b.nombre} ${b.pct} %`).join(" · ")}`);
  } else {
    const activos = Object.entries(p.perfilEquipo).filter(([, w]) => w > 0);
    out.push(`Perfil: ${activos.map(([k, w]) => `${PERFILES_EQUIPO.find((x) => x.k === k)?.nombre ?? k}${activos.length > 1 ? ` ${Math.round(w * 100)}` : ""}`).join(" + ") || "mejor en general"}`);
  }
  if (p.modo === "jugadores" && p.parecidoA) out.push(`Parecidos a ${p.parecidoA.split("|")[1] ?? ""}`);
  if (p.ajusteLiga) out.push("Ajustado por liga");
  if (p.nombre) out.push(`Nombre: ${p.nombre}`);
  return out;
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
        {respuesta.motor !== "error" && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Cómo se ha traducido">
            <span className="text-[11px] text-white/50">Así lo he traducido:</span>
            {traduccion(pedido).map((t) => (
              <span key={t} className="rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/80">
                {t}
              </span>
            ))}
          </div>
        )}
        <p className="mt-1 text-[11px] text-white/40">{respuesta.motor === "local" ? "Interpretado sin IA (Gemini no ha contestado)" : respuesta.motor === "error" ? "" : `Interpretado con ${respuesta.motor}`} · los filtros ya están puestos: retócalos a tu gusto en «Filtros».</p>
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

function Filtros({ pedido, cambia, ligasEq, ligasJug, conteo, deNombre, buscaParecidos }: { pedido: Pedido; cambia: (p: Partial<Pedido>) => void; ligasEq: DatosLigas; ligasJug: string[]; conteo: number; deNombre: (t: string) => Jugador | null; buscaParecidos: (id: string) => void }) {
  /* «como Rodri» o «parecidos a Rodri» escrito en Nombre: se ofrece el modo parecidos. */
  const comoNombre = pedido.modo === "jugadores" ? deNombre(pedido.nombre) : null;
  /* Sólo las ligas con datos (la Ligue 1 y la Champions entran cuando las baje la descarga mensual). */
  const ligas = pedido.modo === "jugadores" ? LIGAS_JUGADORES.filter((l) => ligasJug.includes(l.slug)).map((l) => ({ slug: l.slug, corto: l.corto })) : ligasEq.ligas.map((l) => ({ slug: l.slug, corto: l.corto }));
  const conmuta = (s: string) => cambia({ ligas: pedido.ligas.includes(s) ? pedido.ligas.filter((x) => x !== s) : [...pedido.ligas, s] });
  const perfil = pedido.rol ? PERFILES[pedido.rol] : null;
  const input = "h-9 w-full rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white";
  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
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
                    {m}′ o +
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
        <input value={pedido.nombre} onChange={(e) => cambia({ nombre: e.target.value })} placeholder={pedido.modo === "jugadores" ? "Jugador, equipo o «como Rodri»" : "Equipo"} className={input} aria-label="Buscar por nombre" />
        {comoNombre && (
          <button type="button" onClick={() => buscaParecidos(comoNombre.id)} className="mt-1.5 inline-flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#C8A96B] px-2 text-xs font-semibold text-[#0B0F14]">
            <Users size={13} aria-hidden /> Buscar parecidos a {comoNombre.nombre}
          </button>
        )}
      </Grupo>
    </div>
  );
}

/* ------------------------------ jugadores ------------------------------ */

/* Oro de texto que el modo día oscurece (una tinta, no un relleno). */
const ORO_TINTA = "var(--rmcf-gold-ink, #C8A96B)";
const cifra = (p: number | null) => (p == null ? "—" : String(Math.round(p)));
const pluralDe = (rol: Rol | null) => (rol ? (ROLES.find((r) => r.k === rol)?.plural ?? "").toLowerCase() : "jugadores de todos los puestos");

/** Los pesos de los bloques del puesto, sobre 100 (los de serie o los movidos en «Qué pesa más»). */
function pesosSobre100(rol: Rol, pedido: Pedido) {
  const perfil = PERFILES[rol];
  const w = perfil.map((b) => pedido.pesos[b.k] ?? b.peso);
  const t = w.reduce((a, b) => a + b, 0) || 1;
  return perfil.map((b, i) => ({ k: b.k, nombre: b.nombre, pct: Math.round((w[i] / t) * 100) }));
}

/** «Muestra corta»: menos de la mitad de los minutos del que más lleva en su liga; la cifra vale, pero se lee como tendencia. */
function Tendencia({ min, corta }: { min: number; corta: boolean }) {
  if (!corta) return null;
  return (
    <span title={`${min}′: menos de la mitad de los minutos del que más lleva en su liga; léelo como tendencia`} className="shrink-0 rounded-full border border-white/15 px-1.5 text-[11px] font-medium text-white/65">
      tendencia
    </span>
  );
}

/*
| A UN TOQUE (04/12/2026, revisión de expertos): del Castilla, a su ficha; de
| nuestro grupo, a Plantillas rivales (/rivals lee ?equipo= y ?jugador= y casa
| por nombre); de Primera RFEF, al Scout de la liga (que aún no lee un jugador
| en la dirección: abre la pantalla y allí se busca). Los datos de Wyscout de
| nuestro grupo, en Data análisis.
*/
type Enlace = { href: string; texto: string; titulo: string; icono: ReactNode };
function enlacesDe(j: Jugador): Enlace[] {
  const out: Enlace[] = [];
  const nuestro = j.liga === LIGA_NUESTRA;
  if (nuestro && esCastilla(j.equipo)) {
    out.push({ href: hrefJugador("ficha", { nombre: j.nombre }), texto: "Su ficha", titulo: `Ficha de ${j.nombre} en Individual`, icono: <UserRound size={12} aria-hidden /> });
    /* 14/12/2026 (tercera vuelta, análisis y marketing): el seguimiento del nuestro, siempre, ya elegido por nombre. */
    out.push({ href: hrefJugador("seguimiento", { nombre: j.nombre }), texto: "Seguimiento", titulo: `Seguimientos de ${j.nombre}`, icono: <UserRound size={12} aria-hidden /> });
  } else if (nuestro) {
    out.push({ href: `/rivals?${new URLSearchParams({ equipo: j.equipo, jugador: j.nombre }).toString()}`, texto: "Plantillas rivales", titulo: `${j.nombre} en la plantilla de ${j.equipo}`, icono: <Shield size={12} aria-hidden /> });
    /* El rival de nuestro grupo: su informe individual (/scout-rival-individual lee ?equipo= y ?jugador=). */
    out.push({ href: `/scout-rival-individual?${new URLSearchParams({ equipo: j.equipo, jugador: j.nombre }).toString()}`, texto: "Su informe individual", titulo: `${j.nombre} en Scout rival · individual`, icono: <UserRound size={12} aria-hidden /> });
  }
  if (nuestro) out.push({ href: hrefJugador("data", { nombre: j.nombre }), texto: "Sus datos", titulo: `Wyscout y Opta de ${j.nombre} en Data análisis`, icono: <BarChart3 size={12} aria-hidden /> });
  /* 05/12/2026 (expertos): de nuestro grupo, también su ABP (/scout-rival-abp lee ?equipo=). */
  if (nuestro && !esCastilla(j.equipo)) out.push({ href: `/scout-rival-abp?${new URLSearchParams({ equipo: j.equipo }).toString()}`, texto: "ABP de su equipo", titulo: `El balón parado de ${j.equipo}`, icono: <Shield size={12} aria-hidden /> });
  /* 11/12/2026 (jueces, tercera ronda): con el jugador ya elegido (/scout-liga lee ?jugador= y ?equipo= y abre su ficha). */
  if (j.liga.startsWith("primera-rfef")) out.push({ href: `/scout-liga?${new URLSearchParams({ jugador: j.nombre, equipo: j.equipo }).toString()}`, texto: "Su ficha en Scout de la liga", titulo: `${j.nombre} en el Scout de la liga (Primera RFEF)`, icono: <ExternalLink size={12} aria-hidden /> });
  /* Fuera de Primera RFEF, su liga frente a la nuestra (la ficha nunca acaba sin salida). */
  else if (!nuestro) out.push({ href: `/comparativa-ligas?${new URLSearchParams({ liga: j.liga, equipo: j.equipo }).toString()}`, texto: `${j.ligaCorto} frente a la nuestra`, titulo: `Comparativa de ligas: ${j.ligaCorto} y Primera RFEF`, icono: <BarChart3 size={12} aria-hidden /> });
  /* Su equipo en el Scout de equipos de la liga, ya elegido (/scout-liga-equipos lee ?equipo=). */
  if (j.liga.startsWith("primera-rfef") && !esCastilla(j.equipo)) out.push({ href: `/scout-liga-equipos?${new URLSearchParams({ equipo: j.equipo }).toString()}`, texto: `${j.equipo} en la liga`, titulo: `${j.equipo} en Scout de la liga · equipos`, icono: <BarChart3 size={12} aria-hidden /> });
  /*
  | 14/12/2026 (tercera vuelta, análisis): fuera de Primera RFEF no hay Scout de la liga; para que siempre haya un
  | enlace al jugador ya elegido, el de su ficha en el Buscador (su puesto y su liga, abierto en él), para guardarlo o compartirlo.
  */
  if (!j.liga.startsWith("primera-rfef") && j.rol) out.push({ href: `/buscador?${aUrl({ pedido: { ...PEDIDO_BASE, rol: j.rol, ligas: [j.liga] }, sel: j.id, orden: ORDEN_BASE })}`, texto: "Enlace a su ficha", titulo: `La ficha de ${j.nombre} en el Buscador, ya abierta (para compartir)`, icono: <Link2 size={12} aria-hidden /> });
  return out;
}

/*
| LOS ENLACES DE UN EQUIPO (05/12/2026, expertos): de nuestro grupo, a
| Plantillas rivales y a su ABP con el equipo ya elegido (?equipo=); de
| Primera RFEF, al Scout de equipos de la liga. Fuera de ahí no hay pantalla
| propia del equipo: no se pone enlace.
*/
function enlacesEquipo(r: ResultadoEquipo): Enlace[] {
  const out: Enlace[] = [];
  if (esCastilla(r.nombre)) return out;
  const q = new URLSearchParams({ equipo: r.nombre }).toString();
  if (r.liga === LIGA_NUESTRA) {
    out.push({ href: `/rivals?${q}`, texto: "Plantilla rival", titulo: `La plantilla de ${r.nombre} en Plantillas rivales`, icono: <Users size={12} aria-hidden /> });
    out.push({ href: `/scout-rival-abp?${q}`, texto: "Su ABP", titulo: `El balón parado de ${r.nombre}`, icono: <Shield size={12} aria-hidden /> });
  }
  if (r.liga.startsWith("primera-rfef")) out.push({ href: `/scout-liga-equipos?${q}`, texto: "Scout de la liga", titulo: `${r.nombre} en Scout de la liga · equipos`, icono: <BarChart3 size={12} aria-hidden /> });
  return out;
}

/** El porcentaje y el por 90 del que sale (para «13 de 17»). */
const BASE_DEL_PCT: Record<string, string> = { aereosPct: "aereos", duelosDefPct: "duelosDef", pasesPct: "pases", progresivosPct: "progresivos", largosPct: "largos", centrosPct: "centros", regatesPct: "regates", remPuerta: "remates" };

/** Con menos de estos comparables en su puesto y liga, el percentil se lee como tendencia. */
const BASE_CORTA = 25;
const sinParentesis = (t: string) => t.replace(/\s*\(.*?\)\s*/g, " ").trim();
const nombreRol = (rol: Rol | null) => (rol ? sinParentesis(ROLES.find((r) => r.k === rol)?.nombre ?? "").toLowerCase() : "jugador");

/* «Pivote · pivote, perfil derecho» repetía: se quita el que ya va dentro de otro. */
function puestosLimpios(posicion: string) {
  const ps = puestosEs(posicion);
  const limpios = ps.filter((p) => !ps.some((q) => q !== p && q.startsWith(p)));
  return limpios.map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p));
}

/** La línea común de población (ranking y ficha). */
function lineaPoblacion(minutos: number, bases: number[]) {
  const n = [...new Set(bases)].sort((a, b) => a - b);
  const cuantos = !n.length ? "" : n.length === 1 ? ` (${n[0]} en su liga)` : ` (entre ${n[0]} y ${n[n.length - 1]} según la liga)`;
  return `La lista enseña a los de ${minutos}′ o más; cada uno se mide contra todos los de su puesto y liga con 450′ o más${cuantos}.`;
}

/*
| POCOS COMPARABLES, UNA VEZ POR LIGA (04/12/2026, diseño): «LaLiga y Serie A:
| 21 pivotes comparables (menos de 25): percentiles orientativos», en vez de
| «percentil sobre 21: tendencia» en cada fila.
*/
function basesCortas(lista: Resultado[], tamano: Map<string, number>) {
  const grupos = new Map<string, string[]>();
  const vistos = new Set<string>();
  for (const r of lista) {
    const clave = `${r.j.liga}|${r.j.rol}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const n = tamano.get(clave) ?? 0;
    if (!n || n >= BASE_CORTA) continue;
    const plural = (ROLES.find((x) => x.k === r.j.rol)?.plural ?? "jugadores").toLowerCase();
    const k = `${n} ${plural}`;
    grupos.set(k, [...(grupos.get(k) ?? []), r.j.ligaCorto]);
  }
  return [...grupos].map(([k, ligas]) => `${ligas.length > 1 ? `${ligas.slice(0, -1).join(", ")} y ${ligas[ligas.length - 1]}` : ligas[0]}: ${k} comparables (menos de ${BASE_CORTA}): percentiles orientativos.`);
}

/*
| LA CONCLUSIÓN DE ARRIBA (04/12/2026, segunda vuelta de los jueces): una
| frase con los datos — quién es el mejor de lo pedido, en qué destaca y cuánto
| le saca al segundo.
*/
function conclusion(res: Resultado[], pedido: Pedido) {
  const a = res[0];
  if (!a) return "";
  const que = [nombreRol(pedido.rol), pedido.pie === "izquierdo" ? "zurdo" : pedido.pie === "derecho" ? "diestro" : "", pedido.edadMax != null ? `de ${pedido.edadMax} años o menos` : "", pedido.edadMin != null ? `de ${pedido.edadMin} años o más` : ""].filter(Boolean).join(" ");
  const ligas = pedido.ligas.length ? ` en ${pedido.ligas.map((s) => res.find((r) => r.j.liga === s)?.j.ligaCorto ?? LIGAS_JUGADORES.find((l) => l.slug === s)?.corto ?? s).join(", ")}` : "";
  const bs = a.bloques.filter((b) => b.p != null).sort((x, y) => y.p! - x.p!);
  const alto = bs[0];
  const bajo = bs.length > 1 ? bs[bs.length - 1] : null;
  const b = res[1];
  /* 05/12/2026 (experto de análisis): con los índices redondeados que se ven en la lista (81 y 73 → 8, no 9). */
  const ventaja = b ? Math.round(a.ajustado) - Math.round(b.ajustado) : 0;
  return [
    `El mejor ${que}${ligas}: ${a.j.nombre} (${a.j.equipo}, ${a.j.ligaCorto}), índice ${Math.round(a.ajustado)}.`,
    alto ? `Lo más alto, ${alto.nombre.toLowerCase()} (P${Math.round(alto.p!)})${bajo && bajo.p! < 60 ? `; lo más flojo, ${bajo.nombre.toLowerCase()} (P${Math.round(bajo.p!)})` : ""}.` : "",
    b ? (ventaja >= 3 ? `Le saca ${ventaja} puntos al n.º 2 (${b.j.nombre}).` : `El n.º 2, ${b.j.nombre}, está a ${Math.max(0, ventaja)}: casi empatados.`) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/* La tira de los 5 primeros con su anillo (cuando hay varios puestos y no hay constelación). */
function TiraTop({ res, setSel }: { res: Resultado[]; setSel: (id: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {res.slice(0, 5).map((r, i) => (
        <button key={r.j.id} type="button" onClick={() => setSel(r.j.id)} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 text-left transition hover:border-white/25">
          <span className="w-16 shrink-0">
            <Anillo valor={r.ajustado} color={colorLiga(r.j.liga)} rotulo={`n.º ${i + 1}`} pequeno />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">{r.j.nombre}</span>
            <span className="block truncate text-[11px] text-white/55">{r.j.equipo}</span>
            <span className="block truncate text-[11px] text-white/45">{puestoEs(r.j.posicion.split(",")[0])}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

type SitioFicha = (titulo: string, ficha: ReactNode) => ReactNode;

/* La estrella (Mi lista) y la casilla de comparar, en horizontal, en la fila. */
function AccionesFila({ j, marcas }: { j: Jugador; marcas: Marcas }) {
  const guardado = marcas.guardados.has(j.id);
  const enComp = marcas.comp.includes(j.id);
  const icono = "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition hover:bg-white/[0.05]";
  return (
    <>
      <button type="button" onClick={() => marcas.estrella(j)} aria-pressed={guardado} title={guardado ? "Quitar de Mi lista" : "Guardar en Mi lista"} aria-label={`${guardado ? "Quitar de" : "Guardar en"} Mi lista: ${j.nombre}`} className={`${icono} ${guardado ? "text-[#C8A96B]" : "text-white/45 hover:text-white"}`}>
        <Star size={14} aria-hidden fill={guardado ? "currentColor" : "none"} />
      </button>
      <label title={enComp ? "Quitar de la comparación" : "Añadir a la comparación (hasta 3)"} className={`${icono} cursor-pointer text-white/45 hover:text-white`}>
        <input type="checkbox" checked={enComp} onChange={() => marcas.conmutaComp(j.id)} className="h-3.5 w-3.5 accent-[#C8A96B]" aria-label={`Comparar a ${j.nombre}`} />
      </label>
    </>
  );
}

/* El modo «como X»: de quién son los parecidos y cómo salir. */
function AvisoParecidos({ r, abre, quita }: { r: Resultado; abre: () => void; quita: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-white/80">
      <Users size={15} aria-hidden style={{ color: ORO_TINTA }} />
      <span className="min-w-0 flex-1">
        Parecidos a <b className="text-white">{r.j.nombre}</b> ({r.j.equipo}, {r.j.ligaCorto}): los {(ROLES.find((x) => x.k === r.j.rol)?.plural ?? "jugadores").toLowerCase()} que pasan los filtros, del más parecido al menos por su perfil de percentiles (la misma cuenta que «Se parece a»).
      </span>
      <button type="button" onClick={abre} className="min-h-[32px] rounded-lg border border-white/10 px-2.5 text-xs font-semibold text-white/75 hover:bg-white/[0.06] hover:text-white">
        Su ficha
      </button>
      <button type="button" onClick={quita} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs font-semibold text-white/75 hover:bg-white/[0.06] hover:text-white">
        <X size={12} aria-hidden /> Quitar
      </button>
    </div>
  );
}

function conclusionParecidos(ref: Resultado, res: Resultado[], parecido: Map<string, number>) {
  const top = [...res].sort((a, b) => (parecido.get(b.j.id) ?? -2) - (parecido.get(a.j.id) ?? -2)).slice(0, 3);
  if (!top.length) return "";
  const pct = (r: Resultado) => Math.round((parecido.get(r.j.id) ?? 0) * 100);
  const [a, ...resto] = top;
  return `El que más se parece a ${ref.j.nombre}: ${a.j.nombre} (${a.j.equipo}, ${a.j.ligaCorto}${a.j.edad ? `, ${a.j.edad} años` : ""}), ${pct(a)} % parecido e índice ${Math.round(a.ajustado)}.${resto.length ? ` Detrás, ${resto.map((r) => `${r.j.nombre} (${pct(r)} %)`).join(" y ")}.` : ""}`;
}

function Jugadores({ res, porIndice, pedido, sel, setSel, cuantos, verMas, tamano, castilla, verConst, abreConst, sitio, lider, resuelve, marcas, herramientas, orden, parecido, refParecido, quitaParecidos }: { res: Resultado[]; porIndice: Resultado[]; pedido: Pedido; sel: string | null; setSel: (id: string | null) => void; cuantos: number; verMas: () => void; tamano: Map<string, number>; castilla: Map<Rol, Resultado>; verConst: boolean; abreConst: () => void; sitio: SitioFicha; lider: Map<string, number>; resuelve: (id: string) => Resultado | null; marcas: Marcas; herramientas: ReactNode; orden: Orden; parecido?: Map<string, number>; refParecido: Resultado | null; quitaParecidos: () => void }) {
  const lista = res.slice(0, cuantos);
  /* El elegido puede no estar en la lista de ahora (abierto desde «Mi lista», el comparador o un enlace). */
  const elegido = res.find((r) => r.j.id === sel) ?? (sel ? resuelve(sel) : null) ?? lista[0] ?? null;
  const [conCastilla, setConCastilla] = useState(false);
  const bandaParecidos = refParecido ? <AvisoParecidos r={refParecido} abre={() => setSel(refParecido.j.id)} quita={quitaParecidos} /> : null;
  if (!lista.length)
    return (
      <>
        {bandaParecidos}
        <Panel title="Nadie cumple todo" icon={Search}>
          <p className="text-sm text-white/60">Afloja algún filtro: edad, minutos, ligas o lo que se exige.</p>
        </Panel>
      </>
    );
  const poblacion = `${lista.length} de ${res.length} · ${pluralDe(pedido.rol)} con ${pedido.minutos}′ o más · percentil contra su puesto en su liga (450′+)${pedido.ajusteLiga ? " · ajustado por liga" : ""}`;
  const pesos = pedido.rol ? pesosSobre100(pedido.rol, pedido) : null;
  const baseDe = (r: Resultado) => tamano.get(`${r.j.liga}|${r.j.rol}`) ?? 0;
  const linea = lineaPoblacion(pedido.minutos, lista.map(baseDe));
  const rol = lista[0]?.j.rol;
  const hayConstelacion = Boolean(rol && lista.every((r) => r.j.rol === rol) && PERFILES[rol!].length >= 2);
  /* La frase de la constelación con sus ejes de salida (los dos primeros bloques del puesto), la misma que abre el gráfico. */
  const fraseConst = hayConstelacion
    ? titularConstelacion(
        lista.filter((r) => r.bloques[0]?.p != null && r.bloques[1]?.p != null),
        0,
        1,
        PERFILES[rol!][0].nombre,
        PERFILES[rol!][1].nombre,
      )
    : "";
  /* Abrir la ficha de otro (desde «Se parece a», la tira o el icono de comparar): en escritorio está al lado, fija; en el móvil se abre la hoja. */
  const abre = (id: string) => setSel(id);
  const comparaConCastilla = (id: string) => {
    setConCastilla(true);
    abre(id);
  };
  return (
    <>
      {bandaParecidos}
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-white/85">
        <Sparkles size={14} aria-hidden className="mr-1.5 inline align-[-2px]" style={{ color: ORO_TINTA }} />
        {refParecido && parecido ? conclusionParecidos(refParecido, res, parecido) : conclusion(porIndice, pedido)}
      </p>
      {/* 14/12/2026 (tercera vuelta, análisis): en el móvil, la conclusión de la constelación se lee sin abrirla, con el botón que la abre. */}
      {hayConstelacion && !verConst && fraseConst && (
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-1 text-sm leading-snug text-white/80 lg:hidden [overflow-wrap:anywhere]">
          <span className="min-w-0">{fraseConst}</span>
          <button type="button" onClick={abreConst} className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold underline decoration-dotted underline-offset-2" style={{ color: ORO_TINTA }}>
            <Sparkles size={12} aria-hidden /> Ver la constelación
          </button>
        </p>
      )}
      {/* Lo primero que se ve, visual: la constelación (en el móvil, tras su botón) o, con varios puestos, la tira de los 5 primeros. */}
      {hayConstelacion ? (
        <div id="buscador-constelacion" className={`${verConst ? "block" : "hidden"} scroll-mt-20 lg:block`}>
          <Constelacion res={lista} sel={elegido?.j.id ?? null} setSel={setSel} minutos={pedido.minutos} />
        </div>
      ) : (
        <TiraTop res={lista} setSel={abre} />
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] 2xl:grid-cols-[minmax(0,1fr)_minmax(400px,480px)]">
        <Panel title={refParecido ? `Los ${lista.length} más parecidos` : `Los ${lista.length} primeros`} subtitle={poblacion} icon={Users} action={herramientas} className="@container [&>header]:pr-12" bodyClassName="p-2 sm:p-3">
          <div className="mb-2 space-y-1 px-2 text-[11px] text-white/55">
            {/* Una sola leyenda arriba: la muestra corta y, por liga, cuando hay pocos comparables (antes iba fila a fila). */}
            {/* 05/12/2026 (expertos): las marcas van en la fila de cada uno; aquí sólo qué significan, y la cifra de la derecha es el índice (antes, «índice» repetido en cada fila). */}
            {/* 14/12/2026 (tercera vuelta, marketing): a la vista sólo la base corta por liga; la leyenda de marcas, dentro de «Cómo se lee». */}
            {basesCortas(lista, tamano).map((t) => (
              <p key={t}>{t}</p>
            ))}
            <details className="group">
              <summary className="cursor-pointer select-none text-white/60 hover:text-white">Cómo se lee</summary>
              <div className="mt-1 space-y-1">
                <p className="[overflow-wrap:anywhere]">
                  A la derecha, el índice (0-100){orden.k !== "indice" ? " y, debajo, lo que ordena" : ""}. En la fila: <b className="font-semibold text-white/70">tendencia</b>, menos de la mitad de los minutos del que más lleva en su liga;{" "}
                  <b className="font-semibold text-white/70">*</b>, menos de {BASE_CORTA} comparables en su puesto y su liga: percentil orientativo
                  {pedido.ajusteLiga ? <>; <b className="font-semibold text-white/70">×N</b>, el peso de su liga en el índice</> : null}. En el móvil, cada cifra lleva la inicial de su bloque.
                </p>
                <p className="text-white/70">{linea}</p>
                {pesos ? (
                  <>
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-white/45">Barras:</span>
                      {pesos.map((b, i) => (
                        <span key={b.k} className="inline-flex items-center gap-1.5">
                          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR_BLOQUE[i] }} />
                          {b.nombre}
                        </span>
                      ))}
                      <span className="text-white/45">· la cifra, su percentil (0-100)</span>
                    </p>
                    <p>
                      Índice = {pesos.map((b) => `${b.nombre} ${b.pct} %`).join(" · ")} (la media de los bloques con esos pesos; se mueven en «Qué pesa más»).
                    </p>
                  </>
                ) : (
                  <p>Barras: los bloques del puesto de cada uno, en su orden (pasa el ratón por la barra para ver cuál); la cifra, su percentil. El índice pondera los bloques con los pesos de su puesto.</p>
                )}
              </div>
            </details>
          </div>
          <ol className="space-y-1">
            {lista.map((r, i) => (
              <li key={r.j.id}>
                <FilaJugador r={r} i={i} on={elegido?.j.id === r.j.id} onClick={() => setSel(r.j.id)} corta={muestraCorta(r.j, lider)} base={baseDe(r)} factor={pedido.ajusteLiga ? factorLiga(r.j.liga) : 1} dato={rotuloValor(orden.k, valorJugador(r, orden.k, parecido))} acciones={<AccionesFila j={r.j} marcas={marcas} />} comparar={castilla.has(r.j.rol as Rol) && !esCastilla(r.j.equipo) ? () => comparaConCastilla(r.j.id) : null} />
              </li>
            ))}
          </ol>
          {res.length > lista.length && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 px-2 pt-2">
              <span className="text-xs text-white/50">
                Faltan {res.length - lista.length}
              </span>
              <button type="button" onClick={verMas} className="min-h-[36px] rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white">
                Ver {Math.min(25, res.length - lista.length)} más
              </button>
            </div>
          )}
        </Panel>
        {elegido &&
          sitio(
            `Ficha de ${elegido.j.nombre}`,
          <FichaJugador
            key={elegido.j.id}
            r={elegido}
            todos={res}
            primero={lista[0]}
            setSel={abre}
            pedido={pedido}
            tamano={tamano}
            puesto={res.indexOf(elegido) + 1}
            nuestro={castilla.get(elegido.j.rol as Rol) ?? null}
            conCastilla={conCastilla}
            setConCastilla={setConCastilla}
            corta={muestraCorta(elegido.j, lider)}
            marcas={marcas}
            parecidoA={parecido?.get(elegido.j.id) ?? null}
            refNombre={refParecido?.j.nombre ?? null}
          />,
          )}
      </div>
    </>
  );
}

/* «Pivote, perfil izquierdo» → «Pivote izq.»: el puesto corto de la fila. */
const puestoCorto = (codigo: string) => {
  const t = sinParentesis(puestoEs(codigo))
    .replace(/,?\s*perfil\s+/, " ")
    .replace(/\s+por la\s+/, " ")
    .replace(/izquierd[oa]/, "izq.")
    .replace(/derech[oa]/, "der.")
    .replace("adelantado", "adel.");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/*
| LA FILA, COMPACTA (04/12/2026, diseño): ~50 px. Arriba nombre, liga y
| equipo · edad · minutos (con sus marcas: MarcasFila, 05/12); abajo el
| puesto corto y las barras finas con su cifra. Las acciones, en horizontal.
| Ya no se atenúa la fila: la muestra corta es una marca junto a los minutos.
*/
/*
| LAS MARCAS DE LA FILA (05/12/2026, expertos): «tendencia» (muestra corta),
| la base cuando hay menos de 25 comparables y el peso de su liga si se ajusta.
| Antes iban en un aviso general arriba y no se veía a quién se referían.
*/
function MarcasFila({ r, corta, base, factor }: { r: Resultado; corta: boolean; base: number; factor: number }) {
  return (
    <>
      <Tendencia min={r.j.min} corta={corta} />
      {/* 14/12/2026 (jueces, segunda vuelta): sin la pastilla «n 21» en cada fila; la base va en la leyenda única de arriba y aquí sólo un asterisco. */}
      {base > 0 && base < BASE_CORTA && (
        <span className="text-[11px] font-semibold text-white/55" title={`Percentil sobre ${base} comparables de su puesto en su liga (menos de ${BASE_CORTA}): orientativo`} aria-label={`Orientativo: ${base} comparables`}>
          *
        </span>
      )}
      {/* 11/12/2026 (marketing): el «×0,98» del ajuste por liga sale en la ficha y en la cabecera, no en cada fila. */}
      {factor !== 1 && <span className="sr-only">{`Índice ajustado por liga: ×${factor.toLocaleString("es-ES")}`}</span>}
    </>
  );
}

function FilaJugador({ r, i, on, onClick, corta, comparar, dato, acciones, base = 0, factor = 1 }: { r: Resultado; i: number; on: boolean; onClick: () => void; corta: boolean; comparar: (() => void) | null; dato?: string; acciones?: ReactNode; base?: number; factor?: number }) {
  const perfil = r.j.rol ? PERFILES[r.j.rol] : [];
  const marcasFila = <MarcasFila r={r} corta={corta} base={base} factor={factor} />;
  const atajo = enlacesDe(r.j)[0];
  const directo = atajo && atajo.texto !== "Scout de la liga" && atajo.texto !== "Sus datos" ? atajo : null;
  /* Sin `grid` aquí: lo pone `@lg:grid` (con `hidden` y `grid` juntos, manda el orden del CSS, no el de la clase). */
  const icono = "h-8 w-8 shrink-0 place-items-center rounded-lg text-white/50 transition hover:bg-white/[0.05] hover:text-white";
  return (
    <span className="flex items-center gap-0.5">
      <button type="button" onClick={onClick} className={`grid min-w-0 flex-1 grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-xl px-1.5 py-1 text-left transition ${on ? "bg-white/[0.07] ring-1 ring-[#C8A96B]/50" : "hover:bg-white/[0.04]"}`}>
        <span className={`text-center font-['Barlow_Condensed_Club',sans-serif] text-base font-semibold tabular-nums ${i < 3 ? "text-[#C8A96B]" : "text-white/40"}`}>{i + 1}</span>
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-1.5 leading-5">
            {/* El nombre manda (revisión 04/12: en el móvil salía «Ro…»): el equipo baja a su propia línea en estrecho. */}
            <span className="min-w-0 max-w-[80%] shrink-0 truncate text-sm font-semibold text-white">{r.j.nombre}</span>
            <span className="shrink-0 rounded-full px-1.5 text-[11px] font-medium leading-4" style={{ background: `color-mix(in srgb, ${colorLiga(r.j.liga)} 20%, transparent)`, color: colorLiga(r.j.liga) }}>
              {r.j.ligaCorto}
            </span>
          </span>
          {/* 14/12/2026 (marketing: «Real Ma…», «Sevilla · 24 a · 62…»): club, edad y minutos en su propia línea también en escritorio. */}
          <span className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] leading-4 text-white/55">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {r.j.equipo} · {r.j.edad ?? "?"} a · {r.j.min}′
            </span>
            {marcasFila}
          </span>
          {/*
          | 14/12/2026 (tercera vuelta, los tres jueces): a 390 px el cuadradito se seguía montando en la cifra de al lado
          | («67▪ 91»), porque el peso del bloque (flex) dejaba a «Seguridad con balón» por debajo de lo que mide. En estrecho
          | (bajo @sm del panel) las métricas bajan a su propia línea, en una rejilla de celdas iguales con la inicial del
          | bloque (D · S · P) y la cifra; el peso sólo se aplica con barra (desde @sm), donde la rejilla pasa a flex.
          */}
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 @sm:flex-nowrap">
            <span className="w-[72px] shrink-0 truncate text-[11px] text-white/45">{puestoCorto(r.j.posicion.split(",")[0])}</span>
            <span className="grid min-w-0 basis-full items-center gap-2 @sm:flex @sm:flex-1 @sm:basis-auto @sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, r.bloques.length)}, minmax(0, 1fr))` }}>
              {r.bloques.map((b, k) => (
                <span key={b.k} className="flex min-w-0 items-center gap-1" style={{ flex: `${perfil[k]?.peso ?? 0.3} 1 0` }} title={`${b.nombre}: ${b.p == null ? "sin dato" : `percentil ${Math.round(b.p)}`}`}>
                  <span aria-hidden className="hidden h-1 min-w-[10px] flex-1 rounded-full @sm:block" style={{ background: b.p == null ? "rgb(var(--rmcf-ink-rgb) / .08)" : `linear-gradient(90deg, ${COLOR_BLOQUE[k]} ${b.p}%, rgb(var(--rmcf-ink-rgb) / .08) ${b.p}%)` }} />
                  <span aria-hidden className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm text-[10px] font-bold leading-none text-[#0B0F14] @sm:hidden" style={{ background: COLOR_BLOQUE[k] }}>
                    {b.nombre.charAt(0).toUpperCase()}
                  </span>
                  <span className="w-6 shrink-0 text-left text-[11px] font-semibold tabular-nums text-white/70 @sm:w-5 @sm:text-right">
                    <span className="sr-only">{b.nombre} </span>
                    {cifra(b.p)}
                  </span>
                </span>
              ))}
            </span>
          </span>
        </span>
        <span className="w-9 text-right">
          <span className="block font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{Math.round(r.ajustado)}</span>
          {dato && <span className="block truncate text-[10px] leading-tight text-white/40">{dato}</span>}
        </span>
      </button>
      <span className="flex shrink-0 items-center">
        {acciones}
        {directo && (
          <Link href={directo.href} title={directo.titulo} aria-label={`${directo.texto}: ${r.j.nombre}`} className={`${icono} hidden @lg:grid`}>
            {directo.icono}
          </Link>
        )}
        {comparar && (
          <button type="button" onClick={comparar} title={`Compararlo con el Castilla (${r.j.nombre})`} aria-label={`Comparar a ${r.j.nombre} con el del Castilla`} className={`${icono} hidden @lg:grid`}>
            <Scale size={13} aria-hidden />
          </button>
        )}
      </span>
    </span>
  );
}

/* El anillo del índice: el arco crece al aparecer. */
function Anillo({ valor, color, rotulo, pequeno = false, medio = false }: { valor: number; color: string; rotulo: string; pequeno?: boolean; medio?: boolean }) {
  const R = 52;
  const C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 130 130" className={pequeno ? "h-16 w-16 shrink-0" : medio ? "h-20 w-20 shrink-0 sm:h-24 sm:w-24" : "h-28 w-28 shrink-0"} role="img" aria-label={`${rotulo}: ${Math.round(valor)} de 100`}>
      <style>{`@keyframes bus-arco{from{stroke-dashoffset:${C}}}`}</style>
      <circle cx={65} cy={65} r={R} fill="none" stroke={tinta(0.1)} strokeWidth={10} />
      <circle cx={65} cy={65} r={R} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - valor / 100)} transform="rotate(-90 65 65)" style={{ animation: "bus-arco 1s cubic-bezier(.2,.7,.2,1)", filter: `drop-shadow(0 0 6px ${color})` }} />
      <text x={65} y={68} textAnchor="middle" fontSize={34} fontWeight={700} fill={tinta(0.95)}>
        {Math.round(valor)}
      </text>
      <text x={65} y={88} textAnchor="middle" fontSize={pequeno ? 16 : 11} fill={tinta(0.55)}>
        {rotulo}
      </text>
    </svg>
  );
}

/* Glosario corto (04/12/2026, revisión de expertos): sólo de lo que sale en la ficha. */
const GLOSARIO: Record<string, string> = {
  xg: "xG (goles esperados): lo que valían los remates por la calidad de cada ocasión.",
  xa: "xA (asistencias esperadas): el xG de los remates que salen de sus pases.",
  xgContra: "xG en contra: el xG de los remates que recibe; cuanto menos, mejor.",
};
function Glosario({ claves }: { claves: string[] }) {
  const hay = Object.keys(GLOSARIO).filter((k) => claves.includes(k));
  if (!hay.length) return null;
  return <p className="mt-2 text-[11px] leading-snug text-white/50">{hay.map((k) => GLOSARIO[k]).join(" ")}</p>;
}

/*
| «QUÉ HACEMOS CON ÉL» (04/12/2026, segunda vuelta): una línea de encaje con
| los datos. Si hay un Castilla del mismo puesto (el de más minutos), sus dos
| bloques más altos frente a los de él; si es nuestro, fuerte y a mejorar; si
| no, sus fuertes y su flojo.
*/
function queHacemos(r: Resultado, nuestro: Resultado | null) {
  const bs = r.bloques.filter((b) => b.p != null).sort((x, y) => y.p! - x.p!);
  if (!bs.length) return "";
  const fuertes = bs.slice(0, 2);
  const flojo = bs.length > 2 ? bs[bs.length - 1] : null;
  const txt = (b: { nombre: string; p: number | null }) => `${b.nombre.toLowerCase()} (P${Math.round(b.p!)})`;
  if (esCastilla(r.j.equipo)) return `Es nuestro. Lo que más da: ${fuertes.map(txt).join(" y ")}${flojo ? `; a trabajar: ${txt(flojo)}` : ""}.`;
  if (nuestro) {
    /* 05/12/2026 (experto de fútbol): frase de vestuario, no «+29 sobre X · −2 sobre X». */
    const corto = nuestro.j.nombre.split(" ").slice(-1)[0] || nuestro.j.nombre;
    const frases = fuertes.map((b) => {
      const n = nuestro.bloques.find((x) => x.k === b.k)?.p;
      const suyo = Math.round(b.p!);
      if (n == null) return `${b.nombre} P${suyo}.`;
      const d = suyo - Math.round(n);
      if (d >= 10) return `${b.nombre} P${suyo} (${corto}, P${Math.round(n)}) → nos daría más ahí.`;
      if (d > -10) return `${b.nombre}: parecido a ${corto} (P${suyo} frente a P${Math.round(n)}).`;
      return `${b.nombre} P${suyo}: por debajo de ${corto} (P${Math.round(n)}).`;
    });
    return `${frases.join(" ")}${flojo ? ` Ojo: ${flojo.nombre.toLowerCase()} P${Math.round(flojo.p!)}.` : ""} (Contra ${nuestro.j.nombre}, nuestro ${nombreRol(r.j.rol)} con más minutos; cada uno, percentil en su liga.)`;
  }
  return `Puntos fuertes: ${fuertes.map(txt).join(" y ")}${flojo ? `; lo más flojo: ${txt(flojo)}` : ""}.`;
}

function FichaJugador({ r, todos, primero, setSel, pedido, tamano, puesto, nuestro, conCastilla, setConCastilla, corta, marcas, parecidoA, refNombre }: { corta: boolean; marcas: Marcas; parecidoA: number | null; refNombre: string | null; r: Resultado; todos: Resultado[]; primero: Resultado; setSel: (id: string) => void; pedido: Pedido; tamano: Map<string, number>; puesto: number; nuestro: Resultado | null; conCastilla: boolean; setConCastilla: (v: boolean) => void }) {
  const [compara, setCompara] = useState(false);
  const perfil = PERFILES[r.j.rol as Rol];
  const claves = [...new Set(perfil.flatMap((b) => b.metricas.map(([k]) => k)))];
  const cunas: CunaPercentil[] = claves.map((k) => {
    const m = META.get(k)!;
    const v = r.j.v[k];
    /* 14/12/2026 (marketing: «Acc. def.», «Intercep.»): el nombre entero, sin abreviaturas. */
    return { nombre: m.nombre, valor: v == null ? "—" : `${num(v, m.dec)}${m.pct ? " %" : ""}`, percentil: Math.round(r.pcts[k] ?? 0), lado: m.lado, ayuda: m.nombre, clave: k };
  });
  /*
  | 14/12/2026 (fútbol, tercera vez que se pide): cada porcentaje con los intentos
  | de los que sale. Wyscout da el por 90 y el %, así que los intentos son el por 90
  | por sus minutos / 90 y los buenos, ese total por el %. Sin el por 90, sólo la cifra.
  */
  const basesPct = claves.flatMap((k) => {
    const de = BASE_DEL_PCT[k];
    const m = META.get(k);
    const pct = r.j.v[k];
    const p90 = de ? r.j.v[de] : null;
    if (!de || !m || pct == null || p90 == null || !r.j.min) return [];
    const total = Math.round((p90 * r.j.min) / 90);
    if (total <= 0) return [];
    return [{ k, nombre: m.nombre, pct, buenos: Math.round((total * pct) / 100), total, p: Math.round(r.pcts[k] ?? 0) }];
  });
  const otro = compara && primero.j.id !== r.j.id ? primero : null;
  const delCastilla = conCastilla && nuestro && nuestro.j.id !== r.j.id ? nuestro : null;
  const superpuestos = [
    ...(otro ? [{ nombre: otro.j.nombre, color: "#C8A96B", percentiles: claves.map((k) => (otro.pcts[k] == null ? null : Math.round(otro.pcts[k]!))) }] : []),
    ...(delCastilla ? [{ nombre: `${delCastilla.j.nombre} (Castilla)`, color: "#8E7CF0", percentiles: claves.map((k) => (delCastilla.pcts[k] == null ? null : Math.round(delCastilla.pcts[k]!))) }] : []),
  ];
  const gemelos = parecidos(r, todos, 3);
  const color = colorLiga(r.j.liga);
  const base = tamano.get(`${r.j.liga}|${r.j.rol}`) ?? 0;
  const subtitulo = `${lineaPoblacion(pedido.minutos, [base])}${r.j.min < 450 ? ` Él lleva ${r.j.min}′: se mide contra ellos, pero no entra en la base.` : ""}`;
  const pesos = pesosSobre100(r.j.rol as Rol, pedido);
  const puestos = puestosLimpios(r.j.posicion);
  const enlaces = enlacesDe(r.j);
  const esNuestro = r.j.liga === LIGA_NUESTRA && esCastilla(r.j.equipo);
  /* Los nuestros: área de mejora (ya están en `enlaces` la ficha, el seguimiento y sus datos). */
  const masNuestros: Enlace[] = esNuestro
    ? [
        { href: `${hrefJugador("ficha", { nombre: r.j.nombre })}&pestana=mejora`, texto: "Área de mejora", titulo: `Área de mejora de ${r.j.nombre}`, icono: <ArrowUpRight size={12} aria-hidden /> },
      ]
    : [];
  /* Para cualquiera: abrir al Castilla del mismo puesto en Individual (la ficha nunca acaba sin salida). */
  const alCastilla: Enlace[] = nuestro && !esNuestro ? [{ href: hrefJugador("ficha", { nombre: nuestro.j.nombre }), texto: `Nuestro ${nombreRol(r.j.rol)}: ${nuestro.j.nombre}`, titulo: `Ficha de ${nuestro.j.nombre} en Individual`, icono: <UserRound size={12} aria-hidden /> }] : [];
  /* 11/12/2026 (marketing: «Nuestro pivote» y «Compararlo con el Castilla» decían lo mismo): su ficha va junto a la casilla de comparar. */
  const todosEnlaces = [...enlaces, ...masNuestros];
  const encaje = queHacemos(r, nuestro && nuestro.j.id !== r.j.id ? nuestro : null);
  return (
    <Panel id="buscador-ficha" title="La ficha" subtitle={subtitulo} icon={Sparkles}>
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-4">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-40 blur-3xl" style={{ background: color }} />
        {/* El anillo, pequeño arriba a la izquierda; las barras debajo, a todo el ancho (al lado apretaba el texto). */}
        <div className="relative">
          <div className="flex items-center gap-3">
            <Anillo valor={r.ajustado} color={color} rotulo="índice" medio />
            <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color }}>
              {r.j.ligaCorto} · {puesto > 0 ? `n.º ${puesto} de ${todos.length}` : "fuera de la lista de ahora"}
            </p>
            <h3 className="flex flex-wrap items-center gap-x-2 text-2xl font-semibold leading-tight text-white">
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.j.nombre}</span>
              <Tendencia min={r.j.min} corta={corta} />
            </h3>
            {puestos.length > 0 && <p className="text-sm font-medium text-white/75">{puestos.join(" · ")}</p>}
            <p className="text-sm text-white/60">
              {r.j.equipo} · {r.j.edad ?? "?"} años · {r.j.pie || "pie ?"}
              {r.j.altura ? ` · ${r.j.altura} cm` : ""} · {r.j.min}′ en {r.j.pj ?? "?"} partidos
            </p>
            </div>
          </div>
          <div className="min-w-0">
            {base > 0 && base < BASE_CORTA && <p className="mt-1 text-xs text-white/55">Percentil sobre {base} comparables: orientativo (menos de {BASE_CORTA} en su liga).</p>}
            <div className="mt-2 space-y-1">
              {r.bloques.map((b, i) => (
                <div key={b.k} className="grid grid-cols-[minmax(0,130px)_1fr_32px] items-center gap-2 text-xs">
                  <span className="truncate text-white/70">{b.nombre}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-white/[0.07]">
                    <span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${b.p ?? 0}%`, background: COLOR_BLOQUE[i], boxShadow: `0 0 10px ${COLOR_BLOQUE[i]}` }} />
                  </span>
                  <span className="text-right tabular-nums text-white">{cifra(b.p)}</span>
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-white/45">
              Índice = {pesos.map((b) => `${b.nombre} ${b.pct} %`).join(" · ")}
              {r.bloques.some((b) => b.p == null) ? " (el bloque sin datos no cuenta)" : ""}.
            </p>
          </div>
        </div>
        {r.j.liga !== "premier-league" && r.j.liga !== "champions" && <p className="relative mt-2 text-[11px] text-white/45">Sin ajustar, {Math.round(r.indice)}; su liga pesa {factorLiga(r.j.liga).toLocaleString("es-ES")}.</p>}
      </div>
      {/* 14/12/2026 (tercera vuelta, análisis): la radiografía sube justo tras la tarjeta, para que se vea entera en la columna fija. */}
      {/* 05/12/2026 (experto de análisis): de quién es cada cifra y sobre qué base, antes de la rueda. */}
      <p className="mb-1 mt-3 text-[12px] leading-snug text-white/60 [overflow-wrap:anywhere]">
        <b className="font-semibold" style={{ color }}>
          {r.j.nombre}
        </b>{" "}
        {/* 11/12/2026 (análisis y fútbol: «sale pegado y roto»): dos frases y la base una sola vez. */}
        · radiografía: su dato y su percentil (P98 = mejor que el 98 % de los de su puesto en su liga). Base: {r.j.min}′{base > 0 ? ` · ${base} comparables en ${r.j.ligaCorto}` : ""}{base > 0 && base < BASE_CORTA ? " (tendencia)" : ""}
        {superpuestos.map((s) => (
          <span key={s.nombre}>
            {" · "}
            <b className="font-semibold" style={{ color: s.color === "#C8A96B" ? ORO_TINTA : s.color }}>
              {s.nombre}
            </b>{" "}
            (sólo su arco, de referencia)
          </span>
        ))}
        .
      </p>
      <RadiografiaPercentiles cunas={cunas} acento={color} centro={r.j.nombre.split(" ").slice(-1)[0]} compacta superpuestos={superpuestos.length ? superpuestos : undefined} />
      {basesPct.length > 0 && (
        <ul className="mt-1 grid gap-x-4 gap-y-0.5 text-[12px] text-white/70 sm:grid-cols-2" aria-label="Los porcentajes, con los intentos de los que salen">
          {basesPct.map((b) => (
            <li key={b.k} className="tabular-nums">
              <span className="text-white/85">{b.nombre}</span> · {num(b.pct, 1)} % · <b className="font-semibold text-white">{b.buenos} de {b.total}</b> · P{b.p}
            </li>
          ))}
        </ul>
      )}
      {delCastilla && <p className="mt-1 text-[11px] text-white/45">Cada uno, en percentil contra su propia liga: compara perfiles, no niveles.</p>}
      {encaje && (
        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/80">
          <b className="font-semibold" style={{ color: ORO_TINTA }}>Qué hacemos con él · </b>
          {encaje}
        </p>
      )}
      {/*
      | 14/12/2026 (tercera vuelta, marketing): de «Qué hacemos con él» a la acción. «Comparar con» nuestro del mismo
      | puesto es el botón principal (oro, pone su arco en la radiografía de arriba); guardar, comparar y parecidos, secundarios.
      */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {nuestro && nuestro.j.id !== r.j.id && (
          <button type="button" onClick={() => setConCastilla(!conCastilla)} aria-pressed={conCastilla} title={conCastilla ? `Quitar el arco de ${nuestro.j.nombre} de la radiografía` : `Su radiografía con la de ${nuestro.j.nombre}, nuestro ${nombreRol(r.j.rol)} con más minutos`} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-sm font-semibold text-[#0B0F14] transition hover:brightness-110">
            <Scale size={14} aria-hidden /> {conCastilla ? `Comparado con ${nuestro.j.nombre} ✓` : `Comparar con ${nuestro.j.nombre}`}
          </button>
        )}
        <button type="button" onClick={() => marcas.estrella(r.j)} aria-pressed={marcas.guardados.has(r.j.id)} className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-semibold transition hover:bg-white/[0.06] ${marcas.guardados.has(r.j.id) ? "text-[#C8A96B]" : "text-white/75 hover:text-white"}`}>
          <Star size={13} aria-hidden fill={marcas.guardados.has(r.j.id) ? "currentColor" : "none"} /> {marcas.guardados.has(r.j.id) ? "En Mi lista" : "Guardar en Mi lista"}
        </button>
        <label className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-semibold transition hover:bg-white/[0.06] cursor-pointer text-white/75 hover:text-white">
          <input type="checkbox" checked={marcas.comp.includes(r.j.id)} onChange={() => marcas.conmutaComp(r.j.id)} className="h-3.5 w-3.5 accent-[#C8A96B]" />
          Comparar
        </label>
        <button type="button" onClick={() => marcas.parecidos(r.j.id)} className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-semibold transition hover:bg-white/[0.06] text-white/75 hover:text-white">
          <Users size={13} aria-hidden /> Buscar parecidos
        </button>
        {parecidoA != null && refNombre && (
          <span className="text-xs text-white/60">
            {Math.round(parecidoA * 100)} % parecido a {refNombre}
          </span>
        )}
      </div>
      {todosEnlaces.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {todosEnlaces.map((e) => (
            <Link key={e.href} href={e.href} title={e.titulo} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              {e.icono} {e.texto}
            </Link>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {primero.j.id !== r.j.id && (
          <label className="inline-flex min-h-[36px] items-center gap-2 text-sm text-white/75">
            <input type="checkbox" checked={compara} onChange={(e) => setCompara(e.target.checked)} className="accent-[#C8A96B]" />
            Comparar con el n.º 1 ({primero.j.nombre})
          </label>
        )}
        {alCastilla.map((e) => (
          <Link key={e.href} href={e.href} title={e.titulo} className="inline-flex min-h-[32px] items-center gap-1 text-xs font-semibold text-white/70 underline decoration-dotted underline-offset-2 hover:text-white">
            {e.icono} Ficha de {nuestro?.j.nombre ?? "nuestro jugador"}
          </Link>
        ))}
      </div>
      <Glosario claves={claves} />
      {gemelos.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Se parece a · toca para abrir su ficha</p>
          <div className="flex flex-wrap gap-2">
            {gemelos.map(({ r: g, s }) => (
              <button key={g.j.id} type="button" onClick={() => setSel(g.j.id)} title={`Abrir la ficha de ${g.j.nombre}`} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-xs hover:border-white/25">
                <span className="flex items-center gap-1 font-semibold text-white">
                  {g.j.nombre} <ArrowUpRight size={12} aria-hidden className="text-white/45" />
                </span>
                <span className="text-white/55">
                  {g.j.equipo} · {g.j.ligaCorto} · n.º {todos.indexOf(g) + 1} · {Math.round(s * 100)} % parecido
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

/*
| Los nombres de la constelación sin pisarse (04/12/2026, revisión de expertos:
| «E. Anderson/Mainoo, Rodri/Palacios»). En «Destacados» van los 8 primeros y
| el elegido; prueban a la derecha, a la izquierda, arriba y abajo y, si no
| caben, se desplazan en vertical con una línea guía hasta su punto. En «Todos»,
| el resto sólo si cabe junto a su punto (si no, su nombre sale al pasar).
*/
type SitioNombre = { x: number; y: number; ancla: "start" | "middle" | "end"; guia?: { x1: number; y1: number; x2: number; y2: number } };
type Caja = { x0: number; x1: number; y0: number; y1: number };
const choca = (a: Caja, cajas: Caja[]) => cajas.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
function colocaNombres(puntos: { id: string; x: number; y: number; r: number; texto: string; destacado: boolean; letra: number }[], modo: "destacados" | "todos" | "ninguno", ancho: number, alto: number) {
  const fuera = new Map<string, SitioNombre>();
  if (modo === "ninguno") return fuera;
  const circulos = puntos.map((p) => ({ id: p.id, c: { x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r } }));
  const rotulos: Caja[] = [];
  const orden = [...puntos.filter((p) => p.destacado), ...(modo === "todos" ? puntos.filter((p) => !p.destacado) : [])];
  for (const p of orden) {
    /* 05/12/2026 (expertos: «Rodri, E. Palacios y Marc Roca se montan»): la caja de cada nombre, con holgura (el halo del rótulo también ocupa). */
    const w = p.texto.length * p.letra * 0.62 + 10;
    const h = p.letra + 6;
    const g = p.r + 4;
    const obst = [...rotulos, ...circulos.filter((c) => c.id !== p.id).map((c) => c.c)];
    const sitios: (SitioNombre & { c: Caja })[] = [
      { x: p.x + g, y: p.y + p.letra * 0.35, ancla: "start", c: { x0: p.x + g, x1: p.x + g + w, y0: p.y - h / 2, y1: p.y + h / 2 } },
      { x: p.x - g, y: p.y + p.letra * 0.35, ancla: "end", c: { x0: p.x - g - w, x1: p.x - g, y0: p.y - h / 2, y1: p.y + h / 2 } },
      { x: p.x, y: p.y - g - 2, ancla: "middle", c: { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - g - h, y1: p.y - g } },
      { x: p.x, y: p.y + g + p.letra - 1, ancla: "middle", c: { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y + g, y1: p.y + g + h } },
    ];
    if (p.destacado) {
      for (let k = 1; k <= 6; k++) {
        for (const signo of [-1, 1]) {
          const dy = signo * k * (h + 2);
          const yc = p.y + dy;
          sitios.push({ x: p.x + g + 10, y: yc + p.letra * 0.35, ancla: "start", c: { x0: p.x + g + 10, x1: p.x + g + 10 + w, y0: yc - h / 2, y1: yc + h / 2 }, guia: { x1: p.x + p.r, y1: p.y, x2: p.x + g + 8, y2: yc } });
          sitios.push({ x: p.x - g - 10, y: yc + p.letra * 0.35, ancla: "end", c: { x0: p.x - g - 10 - w, x1: p.x - g - 10, y0: yc - h / 2, y1: yc + h / 2 }, guia: { x1: p.x - p.r, y1: p.y, x2: p.x - g - 8, y2: yc } });
        }
      }
    }
    const dentro = sitios.filter((s) => s.c.x0 >= 0 && s.c.x1 <= ancho && s.c.y0 >= 0 && s.c.y1 <= alto);
    const elegido = dentro.find((s) => !choca(s.c, obst)) ?? (p.destacado ? dentro[0] ?? sitios[0] : undefined);
    if (!elegido) continue;
    rotulos.push(elegido.c);
    fuera.set(p.id, { x: elegido.x, y: elegido.y, ancla: elegido.ancla, guia: elegido.guia });
  }
  return fuera;
}

/* La constelación: cada uno en dos ejes que se eligen; el tamaño, su índice. */
/* El titular de la constelación (05/12/2026, experto de fútbol): sale de los mismos puntos que se pintan. */
const ALTO = 75;
function titularConstelacion(puntos: Resultado[], ix: number, iy: number, ejeX: string, ejeY: string) {
  if (!puntos.length) return "";
  const arriba = puntos.filter((r) => r.bloques[ix].p! >= ALTO && r.bloques[iy].p! >= ALTO);
  const que = `${ejeX.toLowerCase()} y ${ejeY.toLowerCase()}`;
  if (!arriba.length) {
    const cerca = [...puntos].sort((a, b) => Math.min(b.bloques[ix].p!, b.bloques[iy].p!) - Math.min(a.bloques[ix].p!, a.bloques[iy].p!))[0];
    return `Nadie de los ${puntos.length} está en P${ALTO} o más en ${que} a la vez; el más cerca, ${cerca.j.nombre} (P${Math.round(cerca.bloques[ix].p!)} y P${Math.round(cerca.bloques[iy].p!)}).`;
  }
  const nombres = arriba.slice(0, 3).map((r) => r.j.nombre);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}` : nombres[0];
  return `${arriba.length} de ${puntos.length} en P${ALTO} o más en ${que} a la vez: ${lista}${arriba.length > 3 ? ` y ${arriba.length - 3} más` : ""}.`;
}

function Constelacion({ res, sel, setSel, minutos }: { res: Resultado[]; sel: string | null; setSel: (id: string) => void; minutos: number }) {
  const rol = res[0]?.j.rol;
  const mismos = rol && res.every((r) => r.j.rol === rol);
  const ejes = mismos ? PERFILES[rol!].map((b) => ({ k: b.k, nombre: b.nombre })) : [];
  const [ex, setEx] = useState(0);
  const [ey, setEy] = useState(1);
  const [encima, setEncima] = useState<string | null>(null);
  /* Nombres: los 8 primeros y el elegido, todos o ninguno (04/12/2026, el analista: «que en todos salgan las opciones»). */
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
  /* Sin dato en uno de los dos ejes, no hay sitio donde ponerlo. */
  const conSitio = res.filter((r) => r.bloques[ix].p != null && r.bloques[iy].p != null);
  const sitios = colocaNombres(
    conSitio.map((r) => ({ id: r.j.id, x: X(r.bloques[ix].p!), y: Y(r.bloques[iy].p!), r: 5 + (r.ajustado / 100) * 12, texto: r.j.nombre, destacado: r.j.id === sel || res.indexOf(r) < 8, letra: r.j.id === sel ? 15 : 13 })),
    nombres,
    W,
    H - P + 6,
  );
  return (
    <Panel title="La constelación" className="[&>header]:pr-12" subtitle={`${res.length} ${(ROLES.find((x) => x.k === rol)?.plural ?? "jugadores").toLowerCase()} de ${minutos}′ o más (los de la lista). Cada punto, uno; el tamaño, su índice; el color, su liga. En los dos ejes, más es mejor: arriba a la derecha, los que lo hacen todo`} icon={Sparkles}>
      <p className="mb-3 text-sm font-semibold leading-snug text-white [overflow-wrap:anywhere]">{titularConstelacion(conSitio, ix, iy, ejes[ix].nombre, ejes[iy].nombre)}</p>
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
          <text x={W - 24} y={Y(100) + 18} textAnchor="end" fontSize={14} fontWeight={700} style={{ fill: ORO_TINTA }}>
            LO HACEN TODO
          </text>
          <text x={X(50)} y={H - 10} textAnchor="middle" fontSize={14} fill={tinta(0.65)}>
            {ejes[ix].nombre} → más es mejor
          </text>
          <text x={16} y={Y(50)} textAnchor="middle" fontSize={14} fill={tinta(0.65)} transform={`rotate(-90 16 ${Y(50)})`}>
            {ejes[iy].nombre} → más es mejor
          </text>
          {[...conSitio].reverse().map((r, k) => {
            const x = X(r.bloques[ix].p!);
            const y = Y(r.bloques[iy].p!);
            const rad = 5 + (r.ajustado / 100) * 12;
            const c = colorLiga(r.j.liga);
            const on = foco === r.j.id;
            return (
              <g key={r.j.id} style={{ cursor: "pointer" }} onClick={() => setSel(r.j.id)} onMouseEnter={() => setEncima(r.j.id)} onMouseLeave={() => setEncima(null)} opacity={foco && !on ? 0.9 : 1}>
                <title>{`${r.j.nombre} (${r.j.equipo}) · ${ejes[ix].nombre} ${cifra(r.bloques[ix].p)} · ${ejes[iy].nombre} ${cifra(r.bloques[iy].p)} · índice ${Math.round(r.ajustado)}`}</title>
                <circle cx={x} cy={y} r={rad + 6} fill="transparent" />
                <circle cx={x} cy={y} r={rad} fill={c} fillOpacity={1} stroke={on ? tinta(0.95) : tinta(0.85)} strokeWidth={on ? 3 : 1.75} filter={on || res.indexOf(r) < 3 ? "url(#bus-luz)" : undefined} style={{ transition: "all .3s", animation: `bus-entra .6s ${Math.min(k * 15, 600)}ms both` }} />
              </g>
            );
          })}
          {/* Los nombres, encima de todos los puntos (si no, un punto posterior tapaba el rótulo de otro). */}
          {conSitio.map((r) => {
            const s = sitios.get(r.j.id);
            const on = foco === r.j.id;
            const x = X(r.bloques[ix].p!);
            const y = Y(r.bloques[iy].p!);
            const rad = 5 + (r.ajustado / 100) * 12;
            const sitio = s ?? (on ? { x: x + rad + 5, y: y + 4, ancla: "start" as const } : null);
            if (!sitio) return null;
            return (
              <g key={`n-${r.j.id}`} pointerEvents="none" opacity={foco && !on ? 0.8 : 1}>
                {"guia" in sitio && sitio.guia && <line x1={sitio.guia.x1} y1={sitio.guia.y1} x2={sitio.guia.x2} y2={sitio.guia.y2} stroke={tinta(0.35)} strokeWidth={1} />}
                <text x={sitio.x} y={sitio.y} textAnchor={sitio.ancla} fontSize={on ? 15 : 13} fontWeight={on ? 700 : 500} fill={tinta(on ? 0.95 : 0.78)} style={FONDO_ROTULO}>
                  {r.j.nombre}
                </text>
              </g>
            );
          })}
          <style>{`@keyframes bus-entra{from{opacity:0;transform:translateY(8px)}}`}</style>
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-white/60">
        {/* 14/12/2026 (jueces, segunda vuelta): qué dice el tamaño del punto, en la leyenda. */}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2 w-2 rounded-full border border-white/50" />
          <span aria-hidden className="inline-block h-4 w-4 rounded-full border border-white/50" />
          tamaño = índice (0-100)
        </span>
        {[...new Set(res.map((r) => r.j.liga))].map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: colorLiga(l) }} /> {res.find((r) => r.j.liga === l)?.j.ligaCorto}
          </span>
        ))}
        {conSitio.length < res.length && <span className="text-white/45">{res.length - conSitio.length} sin dato en uno de los dos ejes: no salen.</span>}
      </div>
    </Panel>
  );
}

/* ------------------------------ equipos ------------------------------ */

const CUNAS_EQUIPO = ["xg", "tiros", "toquesArea", "posesion", "pasesPct", "progresivos", "ppda", "recAltas", "duelosPct", "xgContra", "tirosContra", "abpRemate"];

function Equipos({ res, pedido, sel, setSel, cuantos, verMas, sitio, herramientas, orden, castilla }: { res: ResultadoEquipo[]; pedido: Pedido; sel: string | null; setSel: (id: string | null) => void; cuantos: number; verMas: () => void; sitio: SitioFicha; herramientas: ReactNode; orden: Orden; castilla: ResultadoEquipo | null }) {
  const lista = res.slice(0, cuantos);
  const idDe = (r: ResultadoEquipo) => `${r.liga}|${r.nombre}`;
  const elegido = res.find((r) => idDe(r) === sel) ?? lista[0] ?? null;
  const activos = Object.entries(pedido.perfilEquipo).filter(([, w]) => w > 0).map(([k]) => PERFILES_EQUIPO.find((p) => p.k === k)?.nombre).filter(Boolean);
  if (!lista.length) return <Panel title="Ningún equipo" icon={Shield}><p className="text-sm text-white/60">Elige otra liga o quita el nombre.</p></Panel>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] 2xl:grid-cols-[minmax(0,1fr)_minmax(400px,480px)]">
      <Panel title={`Los ${lista.length} primeros`} subtitle={`${lista.length} de ${res.length} equipos · perfil: ${activos.join(" + ") || "mejor en general"} · percentil contra los equipos de su liga${pedido.ajusteLiga ? " · ajustado por liga" : ""}`} icon={Shield} action={herramientas} bodyClassName="p-2 sm:p-3">
        <p className="mb-2 px-2 text-[11px] text-white/55">
          Barras, en este orden: {PERFILES_EQUIPO.slice(1, 7).map((p) => p.nombre).join(" · ")} (pasa el ratón para ver cada percentil).
        </p>
        <ol className="space-y-1">
          {lista.map((r, i) => {
            const atajo = enlacesEquipo(r)[0];
            return (
            <li key={idDe(r)} className="flex items-center gap-0.5">
              <button type="button" onClick={() => setSel(idDe(r))} className={`grid min-w-0 flex-1 grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl px-2 py-2 text-left transition ${elegido && idDe(elegido) === idDe(r) ? "bg-white/[0.07] ring-1 ring-[#C8A96B]/50" : "hover:bg-white/[0.04]"}`}>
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
                  <span className="text-[11px] text-white/40">{rotuloValor(orden.k, valorEquipo(r, orden.k)) ?? `${r.pj} PJ`}</span>
                </span>
              </button>
              {atajo && (
                <Link href={atajo.href} title={atajo.titulo} aria-label={`${atajo.texto}: ${r.nombre}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/50 transition hover:bg-white/[0.05] hover:text-white">
                  {atajo.icono}
                </Link>
              )}
            </li>
            );
          })}
        </ol>
        {res.length > lista.length && (
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 px-2 pt-2">
            <span className="text-xs text-white/50">Faltan {res.length - lista.length}</span>
            <button type="button" onClick={verMas} className="min-h-[36px] rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              Ver {Math.min(25, res.length - lista.length)} más
            </button>
          </div>
        )}
      </Panel>
      {elegido && sitio(`Ficha de ${elegido.nombre}`, <FichaEquipo key={idDe(elegido)} r={elegido} todos={res} setSel={(id) => setSel(id)} castilla={castilla} />)}
    </div>
  );
}

function FichaEquipo({ r, todos, setSel, castilla }: { r: ResultadoEquipo; todos: ResultadoEquipo[]; setSel: (id: string) => void; castilla: ResultadoEquipo | null }) {
  /* «Comparar con el Castilla» (04/12/2026): sus perfiles y su radiografía, encima. */
  const [conCastilla, setConCastilla] = useState(false);
  const nuestro = castilla && !esCastilla(r.nombre) ? castilla : null;
  const encima = conCastilla && nuestro ? nuestro : null;
  const color = colorLiga(r.liga);
  const enlaces = enlacesEquipo(r);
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
        {/* 05/12/2026 (el analista: «se solapan textos»): la ficha vive en una columna de ~400 px; las familias van debajo, a todo el ancho, y en dos columnas sólo si el hueco (no la pantalla) da para ello. */}
        <div className="relative flex items-center gap-4">
          <Anillo valor={r.ajustado} color={color} rotulo="índice" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color }}>
              {NOMBRE_LIGA_EQ[r.liga] ?? r.ligaCorto} · {r.pj} partidos
            </p>
            <h3 className="text-2xl font-semibold leading-tight text-white [overflow-wrap:anywhere]">{r.nombre}</h3>
          </div>
        </div>
        <div className="@container relative mt-3">
          <div className="grid gap-x-5 gap-y-2 @[480px]:grid-cols-2">
            {r.perfiles.map((p, i) => {
              const suyo = encima ? Math.round(encima.perfiles.find((x) => x.k === p.k)?.p ?? 0) : null;
              return (
                <div key={p.k} className="min-w-0 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-white/70" title={p.nombre}>{p.nombre}</span>
                    <span className="shrink-0 tabular-nums text-white">
                      <b className="font-semibold">{Math.round(p.p)}</b>
                      {suyo != null && <span className="ml-1.5 text-[#8E7CF0]">Castilla {suyo}</span>}
                    </span>
                  </div>
                  <span className="relative mt-1 block h-2 rounded-full bg-white/[0.07]">
                    <span className="block h-full rounded-full" style={{ width: `${p.p}%`, background: COLOR_BLOQUE[i % 4] }} />
                    {suyo != null && <span aria-hidden title={`Castilla: ${suyo}`} className="absolute -top-0.5 h-3 w-1 -translate-x-1/2 rounded-full" style={{ left: `${suyo}%`, background: "#8E7CF0" }} />}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {enlaces.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {enlaces.map((e) => (
            <Link key={e.href} href={e.href} title={e.titulo} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              {e.icono} {e.texto}
            </Link>
          ))}
        </div>
      )}
      {nuestro && (
        <div className="mt-3">
          <label className="inline-flex min-h-[36px] items-center gap-2 text-sm text-white/75">
            <input type="checkbox" checked={conCastilla} onChange={(e) => setConCastilla(e.target.checked)} className="accent-[#8E7CF0]" />
            Comparar con el Castilla
          </label>
          {encima && (
            <p className="text-[11px] text-white/50">
              En morado, el Castilla (raya en las barras, arco en la radiografía).{encima.liga !== r.liga ? " Cada uno en percentil contra su propia liga: compara estilos, no niveles." : ""}
            </p>
          )}
        </div>
      )}
      <div className="mt-3">
        <RadiografiaPercentiles cunas={cunas} acento={color} centro={r.nombre.split(" ")[0]} compacta superpuestos={encima ? [{ nombre: "Castilla", color: "#8E7CF0", percentiles: cunas.map((c) => (c.clave && encima.pcts[c.clave] != null ? Math.round(encima.pcts[c.clave]!) : null)) }] : undefined} />
        <Glosario claves={CUNAS_EQUIPO} />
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
