"use client";

/*
| SUS GOLES EN EL CAMPO Y EN VÍDEO (18/11/2026, petición del analista: «el
| campograma de goles y el ver sus goles en vídeo… me parece bastante chulo y
| visual, debe ser de lo primero a ver de esa sección»).
|
| Lo primero de /analisis-goles: los goles del equipo elegido (a favor o en
| contra) en el campograma de remates de Opta y, pegado, el reproductor «de
| seguido» (`GolesDeSeguido`, el mismo de «Sus goles en vídeo»). Pinchar un gol
| en el campo lo reproduce. Juntos se quedan los filtros que tenía cada uno:
| en jugada o a balón parado y los últimos 3 o 5 partidos (de «Sus goles en
| vídeo»), y «Todos los remates», el partido y los enlaces a Opta y Wyscout
| (del campograma). Sirve para el Castilla y para cualquier rival: los datos
| salen como «En el campo» (useOpta + useRemates) y el equipo se casa por
| nombre con `casaEquipo`.
*/

import { useMemo, useState } from "react";
import Link from "next/link";

import { equiposDe, useRemates } from "@/app/opta/_piezas/eventos";
import { GolesDeSeguido, type PedidoGol } from "@/app/opta/_piezas/GolesDeSeguido";
import { MapaRemates } from "@/app/opta/_piezas/Remates";
import { useOpta, type DatosOpta } from "@/app/opta/_piezas/useOpta";
import { Bloque, Desplegable, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { SlidersHorizontal } from "lucide-react";
import { Entrenar } from "@/components/ui/textos-analisis";
import { CASTILLA_OPTA } from "@/lib/opta";
import { nombreEquipo } from "@/lib/equipos";
import { casaEquipo, minutoTexto, SITUACION, type Remate } from "@/lib/opta-eventos";
import type { LadoGoles } from "@/lib/rivals/goles-en-video";
import { franjaDe, type Franja } from "@/lib/goles/analisis";
import { fechaCorta } from "@/lib/opta-analisis";
import { ORO, tinta } from "@/components/data/graficas";

/** Los goles de BeSoccer del equipo (todos, también en propia puerta), para casar el titular con las franjas. */
export type TotalesGoles = { favor: { n: number; propia: number }; contra: { n: number; propia: number }; partidos: number };

/** Un tramo pedido desde la gráfica de franjas («Ver en vídeo»): sólo los goles de ese tramo. */
export type TramoVideo = { franja: Franja; lista: Franja[] };
const enTramo = (r: Remate, t: TramoVideo) => r.parte === t.franja.parte && franjaDe(t.lista, r.minuto, 0, r.parte === 1 ? 1 : 2)?.clave === t.franja.clave;

/*
| POR ZONAS (14/12/2026, jueces de la segunda vuelta: «los 15 goles dentro del
| área son una mancha»): el recuento por zona del remate, en coordenadas de
| Opta (0-100, atacando hacia x = 100). Área pequeña: x ≥ 94,2 y entre los
| palos largos (36,8-63,2); área central: el resto del área por dentro de esa
| franja; área lateral: el área por fuera; fuera del área: lo demás.
*/
type Zona = "pequena" | "central" | "lateral" | "fuera";
const ZONAS: { k: Zona; nombre: string }[] = [
  { k: "pequena", nombre: "Área pequeña" },
  { k: "central", nombre: "Área, por el centro" },
  { k: "lateral", nombre: "Área, por un lado" },
  { k: "fuera", nombre: "Fuera del área" },
];
function zonaDe(r: Remate): Zona {
  const centro = r.y >= 36.8 && r.y <= 63.2;
  if (r.x >= 94.2 && centro) return "pequena";
  if (r.x >= 83 && r.y >= 21.1 && r.y <= 78.9) return centro ? "central" : "lateral";
  return "fuera";
}
/** Juego, balón parado (sin penaltis) y penalti: los tres grupos de la lista de vídeo. */
const grupoDe = (r: Remate): "juego" | "abp" | "penalti" => (r.situacion === "Penalty" ? "penalti" : EN_JUGADA_GRUPO.has(r.situacion) ? "juego" : "abp");
const EN_JUGADA_GRUPO = new Set(["Open play", "Fastbreak/Counter"]);

type Tipo = "todos" | "jugada" | "abp";
type Ultimos = "todos" | "3" | "5";

/** Situaciones de Opta que son juego (el resto —córner, faltas, banda, penalti— es balón parado). Igual que en «Sus goles en vídeo». */
const EN_JUGADA = new Set(["Open play", "Fastbreak/Counter"]);
const tipoDe = (r: Remate): Exclude<Tipo, "todos"> => (EN_JUGADA.has(r.situacion) ? "jugada" : "abp");
/** Dentro del área, en las coordenadas de Opta (0-100, atacando hacia x = 100). */
const enArea = (r: Remate) => r.x >= 83 && r.y >= 21.1 && r.y <= 78.9;

const Esqueleto = () => <div className="h-72 animate-pulse rounded-2xl bg-white/[0.05]" role="status" aria-label="Cargando los goles de Opta" />;

export function GolesCampoVideo({
  equipo,
  esCastilla,
  nombre,
  ladoInicial = "favor",
  tramo = null,
  alQuitarTramo,
  totales,
}: {
  equipo: string;
  esCastilla: boolean;
  nombre: string;
  ladoInicial?: LadoGoles;
  tramo?: TramoVideo | null;
  alQuitarTramo?: () => void;
  totales?: TotalesGoles;
}) {
  const { datos } = useOpta();

  if (!datos) return <Esqueleto />;

  return <Cuerpo datos={datos} equipo={equipo} esCastilla={esCastilla} nombre={nombre} ladoInicial={ladoInicial} tramo={tramo} alQuitarTramo={alQuitarTramo} totales={totales} />;
}

function Cuerpo({
  datos,
  equipo,
  esCastilla,
  nombre,
  ladoInicial,
  tramo,
  alQuitarTramo,
  totales,
}: {
  datos: DatosOpta;
  equipo: string;
  esCastilla: boolean;
  nombre: string;
  ladoInicial: LadoGoles;
  tramo: TramoVideo | null;
  alQuitarTramo?: () => void;
  totales?: TotalesGoles;
}) {
  const { remates, cargando, hay } = useRemates(datos);
  const [lado, setLado] = useState<LadoGoles>(ladoInicial);
  const [tipoPedido, setTipo] = useState<Tipo>("todos");
  const [ultimos, setUltimos] = useState<Ultimos>("todos");
  const [pedido, setPedido] = useState<PedidoGol | null>(null);
  const [vistaCampo, setVistaCampo] = useState<"campo" | "zonas">("campo");

  const teamId = useMemo(() => {
    if (!datos.equipos.length) return "";
    if (esCastilla) return CASTILLA_OPTA;
    return casaEquipo(equipo, equiposDe(datos)) ?? "";
  }, [datos, equipo, esCastilla]);

  const suyos = useMemo(() => remates.filter((r) => teamId && (r.teamId === teamId || r.rivalId === teamId)), [remates, teamId]);
  /* Sus partidos, del más reciente al más antiguo (por los remates de los dos lados: un 0-0 también cuenta). */
  const partidos = useMemo(() => {
    const fecha = new Map<string, string>();
    for (const r of suyos) if ((fecha.get(r.partido) ?? "") < r.fecha) fecha.set(r.partido, r.fecha);
    return [...fecha.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([p]) => p);
  }, [suyos]);
  const recientes = useMemo(() => (ultimos === "todos" ? suyos : suyos.filter((r) => partidos.slice(0, Number(ultimos)).includes(r.partido))), [suyos, partidos, ultimos]);
  const golesFavor = recientes.filter((r) => r.gol && r.teamId === teamId).length;
  const golesContra = recientes.filter((r) => r.gol && r.rivalId === teamId).length;
  /* Con un tramo pedido desde las franjas, sólo los remates de ese tramo. */
  const delLado = useMemo(() => recientes.filter((r) => (lado === "favor" ? r.teamId === teamId : r.rivalId === teamId) && (!tramo || enTramo(r, tramo))), [recientes, lado, teamId, tramo]);
  const enJugada = delLado.filter((r) => r.gol && tipoDe(r) === "jugada").length;
  const aBalonParado = delLado.filter((r) => r.gol).length - enJugada;
  /* Un filtro que se quedaría vacío no se aplica: se ven todos. */
  const tipo: Tipo = (tipoPedido === "abp" && aBalonParado === 0) || (tipoPedido === "jugada" && enJugada === 0) ? "todos" : tipoPedido;
  const delTipo = useMemo(() => (tipo === "todos" ? delLado : delLado.filter((r) => tipoDe(r) === tipo)), [delLado, tipo]);
  /* Memorizado: una lista nueva en cada pintado rehacía las tomas y volvía a cargar el corte que se estaba viendo. */
  const goles = useMemo(() => delTipo.filter((r) => r.gol), [delTipo]);

  if (cargando) return <Esqueleto />;
  if (!hay || !teamId || !suyos.some((r) => r.gol)) return null;

  const nPartidos = partidos.length;
  const cuantos = ultimos === "todos" ? nPartidos : Math.min(Number(ultimos), nPartidos);
  const deArea = goles.filter(enArea).length;
  const deJugadaVistos = goles.filter((r) => tipoDe(r) === "jugada").length;
  const quien = esCastilla ? "El Castilla" : nombre;
  const verbo = lado === "favor" ? "marca" : "encaja";
  /* El titular: cuántos, desde dónde y cómo llegan; la base, en la fuente. */
  /* 14/12/2026 (jueces, partido): la base en el titular («17 goles en 15 partidos»), para que no choque con los 18 de BeSoccer de las franjas. */
  const enPartidos = ` en ${cuantos === nPartidos ? "" : "sus últimos "}${cuantos} ${cuantos === 1 ? "partido" : "partidos"}${tramo ? ` (tramo ${tramo.franja.nombre})` : ""}`;
  /*
  | 27/12/2026 (los tres jueces, partido y visual): arriba decía 14 y las franjas
  | 15. Cuando la diferencia con BeSoccer son justo sus goles en propia puerta
  | (misma temporada y mismos partidos), el titular da el total y la división:
  | «marca 15 goles en 17 partidos: 14 de remate (11 desde dentro del área) y 1
  | en propia puerta». Si no cuadra, se queda como estaba.
  */
  const deBeSoccer = totales ? (lado === "favor" ? totales.favor : totales.contra) : null;
  const casaConPropia =
    deBeSoccer && tipo === "todos" && ultimos === "todos" && !tramo && totales?.partidos === nPartidos && deBeSoccer.propia > 0 && deBeSoccer.n === goles.length + deBeSoccer.propia;
  const titular = casaConPropia && deBeSoccer
    ? `${quien} ${verbo} ${deBeSoccer.n} goles en ${nPartidos} ${nPartidos === 1 ? "partido" : "partidos"}: ${goles.length} de remate (${deArea} desde dentro del área) y ${deBeSoccer.propia} en propia puerta`
    : goles.length
    ? `${quien} ${verbo} ${goles.length} ${goles.length === 1 ? "gol" : "goles"}${tipo === "jugada" ? " en jugada" : tipo === "abp" ? " a balón parado" : ""}${enPartidos}${
        goles.length >= 2 ? `: ${deArea === goles.length ? "todos" : `${deArea} de ${goles.length}`} desde dentro del área${tipo === "todos" ? ` y ${deJugadaVistos === goles.length ? "todos" : deJugadaVistos} en jugada` : ""}` : ""
      }`
    : `${quien} no ${verbo} goles${tipo === "jugada" ? " en jugada" : tipo === "abp" ? " a balón parado" : ""} en ${cuantos === nPartidos ? "estos partidos" : `sus últimos ${cuantos}`}`;
  /* Qué entrenamos: sólo si la carencia es clara (al menos 4 goles y 3 de cada 4 desde dentro del área). */
  const rematesDentro = delTipo.filter(enArea).length;
  const porPartidoDentro = cuantos ? rematesDentro / cuantos : 0;
  const coma1 = (v: number) => v.toFixed(1).replace(".", ",");
  const queEntrenamos =
    goles.length >= 4 && deArea / goles.length >= 0.75 && cuantos > 0
      ? lado === "favor" && !esCastilla
        ? `defender el área con gente (${deArea} de sus ${goles.length} goles, desde dentro): tarea de centros y segundas jugadas con remate dentro del área; se cuentan los remates que dejamos dentro. Objetivo: menos de ${coma1(porPartidoDentro)} por partido, lo que ${nombre} remata dentro ahora.`
        : lado === "contra" && esCastilla
          ? `defender el área con gente (${deArea} de los ${goles.length} que encajamos, desde dentro): tarea de centros y segundas jugadas con remate dentro del área; se cuentan los remates rivales dentro. Objetivo: menos de ${coma1(porPartidoDentro)} por partido, lo que nos rematan dentro ahora.`
          : null
      : null;
  const tituloVideo = `${lado === "favor" ? (esCastilla ? "Nuestros goles" : `Goles de ${nombre}`) : esCastilla ? "Los goles que encajamos" : `Goles que encaja ${nombre}`}${tipo === "jugada" ? " en jugada" : tipo === "abp" ? " a balón parado" : ""}`;

  return (
    /*
    | 17/12/2026 (estilo visual común, los tres jueces): un Bloque del kit. La
    | base y la regla de los goles en propia puerta, al ⓘ. A la vista, dos
    | selectores (marca o encaja; en jugada o a balón parado); qué partidos y
    | campo o zonas, en «Filtros ▾». Con el filtro activo, el botón lo dice.
    */
    <Bloque
      titulo={lado === "favor" ? "¿Desde dónde marca y cómo son sus goles?" : "¿Desde dónde le marcan y cómo?"}
      frase={titular}
      info={`Opta · ${cuantos} ${cuantos === 1 ? "partido" : "partidos"} con remates${ultimos === "todos" ? " esta temporada" : ", los últimos"}${cuantos < 15 ? " · tendencia" : ""} · sin goles en propia puerta (no son remates)${casaConPropia ? "; en el titular se suman, de BeSoccer" : ""}. Las franjas y la liga cuentan todos los partidos jugados (BeSoccer y Opta): puede haber uno más. Pincha un gol en el campo o en la lista para verlo en vídeo.`}
    >
      {/* 14/12/2026 (jueces, tercera vuelta): la carencia del titular atada a su métrica y a una tarea; sólo con «Qué entrenar y microciclo» encendido. */}
      {queEntrenamos ? (
        <Entrenar>
          <p className="-mt-1 mb-3 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-3 py-2 text-[12.5px] leading-snug text-white/85">
            <b className="text-[var(--rmcf-gold-ink)]">Qué entrenamos · </b>
            {queEntrenamos}
          </p>
        </Entrenar>
      ) : null}

      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos<LadoGoles>
          etiqueta="Los que marca o los que encaja"
          valor={lado}
          onCambia={(v) => {
            setLado(v);
            setTipo("todos");
            setPedido(null);
          }}
          opciones={[
            { k: "favor", t: esCastilla ? "Nuestros goles" : "Sus goles", n: golesFavor },
            { k: "contra", t: esCastilla ? "Los que encajamos" : "Los que encaja", n: golesContra },
          ]}
        />
        {enJugada > 0 && aBalonParado > 0 && (
          <Segmentos<Tipo>
            etiqueta="En jugada o a balón parado"
            valor={tipo}
            onCambia={(v) => (setTipo(v), setPedido(null))}
            opciones={[
              { k: "todos", t: "Todos" },
              { k: "jugada", t: "En jugada", n: enJugada },
              { k: "abp", t: "A balón parado", n: aBalonParado },
            ]}
          />
        )}
        <Desplegable
          etiqueta="Más filtros: qué partidos y campo o zonas"
          ancho={300}
          boton={
            <>
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
              Filtros
              {ultimos !== "todos" || vistaCampo !== "campo" ? <span className="font-mono text-[10px] tabular-nums text-[var(--rmcf-gold-ink)]">·{(ultimos !== "todos" ? 1 : 0) + (vistaCampo !== "campo" ? 1 : 0)}</span> : null}
              <span aria-hidden>▾</span>
            </>
          }
        >
          {() => (
            <div className="grid gap-3 p-1.5">
              {nPartidos > 3 && (
                <div className="grid gap-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Qué partidos</span>
                  <Segmentos<Ultimos>
                    etiqueta="Qué partidos"
                    valor={ultimos}
                    pequeño
                    onCambia={(v) => (setUltimos(v), setPedido(null))}
                    opciones={[
                      { k: "todos", t: "Temporada" },
                      { k: "3", t: "Últimos 3" },
                      ...(nPartidos > 5 ? [{ k: "5" as const, t: "Últimos 5" }] : []),
                    ]}
                  />
                </div>
              )}
              <div className="grid gap-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Cómo se ve</span>
                <Segmentos<"campo" | "zonas">
                  etiqueta="El campo o por zonas"
                  valor={vistaCampo}
                  pequeño
                  onCambia={setVistaCampo}
                  opciones={[
                    { k: "campo", t: "En el campo" },
                    { k: "zonas", t: "Por zonas" },
                  ]}
                />
              </div>
            </div>
          )}
        </Desplegable>
        {tramo && (
          <button
            type="button"
            onClick={alQuitarTramo}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/10 px-2.5 py-1 text-[12px] font-semibold text-white"
            title="Volver a todos los goles"
          >
            Tramo {tramo.franja.nombre} · quitar ✕
          </button>
        )}
      </div>

      {/* Campo a la izquierda y vídeo a la derecha; en el móvil, el campo arriba y el vídeo debajo. */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {vistaCampo === "zonas" ? (
            <PorZonas goles={goles} enContra={lado === "contra"} />
          ) : (
          <MapaRemates
            key={`${teamId}-${lado}-${tipo}-${ultimos}`}
            remates={delTipo}
            enContra={lado === "contra"}
            soloGolesInicial
            listaGoles={false}
            cifrasKit
            alPincharGol={(g) => setPedido({ gol: g })}
            maxAlto={420}
            ariaLabel={`Goles ${lado === "favor" ? "de" : "contra"} ${esCastilla ? "el Castilla" : nombre} en el campo`}
          />
          )}
        </div>
        <div className="min-w-0">
          {/* 17/12/2026 (estilo común, fútbol): «N goles en vídeo» en una Pastilla; «pincha un gol…», al ⓘ del Bloque. */}
          <p className="mb-2">
            <Pastilla color={ORO_CP}>
              <span className="font-mono tabular-nums">{goles.length}</span> {goles.length === 1 ? "gol" : "goles"} en vídeo
            </Pastilla>
          </p>
          {goles.length ? (
            <GolesDeSeguido
              key={`seguido-${teamId}-${lado}-${tipo}-${ultimos}`}
              goles={goles}
              titulo={tituloVideo}
              /* 14/12/2026 (jueces, tercera vuelta): una sola lista, la de por tipo (abajo), con ▶ en cada fila; antes salían dos. */
              conLista={goles.length < 2}
              pedido={pedido}
              /* 28/11/2026 (estilo, los tres jueces): mientras llegan los vídeos (o si no llegan en 12 s), la columna
                 ya no queda en blanco: la lista de goles con minuto, rival y cómo fue, del más reciente al más antiguo. */
              mientras={<ListaGoles goles={goles} />}
              alAgotar={(reintentar) => <ListaGoles goles={goles} reintentar={reintentar} />}
            />
          ) : (
            <p className="text-[13px] text-white/60">{titular}.</p>
          )}
          {/* 14/12/2026 (jueces, segunda vuelta): los goles agrupados por tipo, cada uno con su ▶ y el minuto como botón. */}
          {goles.length > 1 && <PorTipo goles={goles} alPedir={(g) => setPedido({ gol: g })} />}
          {/* 14/12/2026 (jueces, visual): cada goleador, a su ficha (los nuestros en Individual; los rivales en Scout individual con su equipo ya elegido). */}
          {goles.length > 0 && <Goleadores goles={goles} />}
        </div>
      </div>
    </Bloque>
  );
}

/*
| 28/11/2026 (estilo): la lista de goles que llena la columna del vídeo mientras
| llegan los cortes (o si no llegan): minuto, quién, contra quién y cómo, del
| más reciente al más antiguo. Pinchar un gol en el campo sigue abriéndolo en
| cuanto el vídeo está.
*/
/** La ficha de quien marcó: la nuestra en Individual; la de un rival en Scout individual con su equipo. */
function hrefGoleador(g: Remate) {
  return g.teamId === CASTILLA_OPTA
    ? `/individual?nombre=${encodeURIComponent(g.tirador)}`
    : `/scout-rival-individual?${new URLSearchParams({ equipo: nombreEquipo(g.equipo), jugador: g.tirador }).toString()}`;
}

function Goleadores({ goles }: { goles: Remate[] }) {
  const cuenta = new Map<string, { g: Remate; n: number }>();
  for (const g of goles) {
    if (!g.tirador) continue;
    const ya = cuenta.get(g.tirador);
    if (ya) ya.n += 1;
    else cuenta.set(g.tirador, { g, n: 1 });
  }
  /* 27/12/2026 (jueces, fútbol y marketing): antes cortaba en 8 sin avisar y faltaban goleadores; ahora salen 8 y «y N más» despliega el resto. */
  const todos = [...cuenta.values()].sort((a, b) => b.n - a.n || a.g.tirador.localeCompare(b.g.tirador, "es"));
  const [enteros, setEnteros] = useState(false);
  const lista = enteros ? todos : todos.slice(0, 8);
  if (!todos.length) return null;
  return (
    <p className="mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] text-white/60">
      <span className="font-semibold uppercase tracking-[0.12em] text-[11px] text-white/50">Quién marca</span>
      {lista.map(({ g, n }) => (
        <Link key={g.tirador} href={hrefGoleador(g)} className="text-white/85 underline decoration-dotted underline-offset-2 hover:text-[var(--rmcf-gold-ink)]">
          {g.tirador}
          {n > 1 ? ` (${n})` : ""}
        </Link>
      ))}
      {todos.length > 8 && (
        <button type="button" onClick={() => setEnteros((v) => !v)} className="font-semibold text-[var(--rmcf-gold-ink)] hover:underline">
          {enteros ? "ver menos" : `y ${todos.length - 8} más`}
        </button>
      )}
    </p>
  );
}

function ListaGoles({ goles, reintentar }: { goles: Remate[]; reintentar?: () => void }) {
  const orden = [...goles].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.segundo - a.segundo).slice(0, 12);
  const fecha = (f: string) => (/^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

  return (
    <div className="min-w-0">
      <ol className="grid min-w-0 gap-1" aria-label="Los goles, uno a uno">
        {orden.map((g, k) => (
          <li key={`${g.partido}-${g.segundo}-${k}`} className="flex min-w-0 items-baseline gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <span className="shrink-0 font-mono text-[13px] font-bold tabular-nums text-[var(--rmcf-gold-ink)]">{minutoTexto(g.minuto, g.parte)}</span>
            <span className="min-w-0 flex-1">
              <Link href={hrefGoleador(g)} className="block truncate text-[13px] font-semibold text-white/85 underline-offset-2 hover:underline">
                {g.tirador}
              </Link>
              <span className="block break-words text-[11.5px] text-white/55">
                {nombreEquipo(g.equipo, "corto")} – {nombreEquipo(g.rival, "corto")}
                {fecha(g.fecha) ? ` · ${fecha(g.fecha)}` : ""}
                {SITUACION[g.situacion] ? ` · ${SITUACION[g.situacion]}` : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {goles.length > orden.length && <p className="mt-1 text-[11px] text-white/50">Y {goles.length - orden.length} más en el campo.</p>}
      {reintentar && (
        <button
          type="button"
          onClick={reintentar}
          className="mt-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1.5 text-[12px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/20"
        >
          Volver a pedir los vídeos
        </button>
      )}
    </div>
  );
}

/** Los goles por tipo (juego, balón parado, penalti), cada uno con su ▶: pulsarlo lo pone en el vídeo de al lado. */
function PorTipo({ goles, alPedir }: { goles: Remate[]; alPedir: (g: Remate) => void }) {
  const grupos = (["juego", "abp", "penalti"] as const)
    .map((k) => ({ k, nombre: k === "juego" ? "En juego" : k === "abp" ? "A balón parado" : "De penalti", lista: [...goles].filter((g) => grupoDe(g) === k).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.segundo - a.segundo) }))
    .filter((g) => g.lista.length);
  return (
    <div className="mt-3 grid min-w-0 gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5" aria-label="Los goles por tipo">
      {/* 14/12/2026 (jueces, tercera vuelta): es LA lista de goles (ya no hay otra encima): cada fila con ▶, minuto, quién, contra quién y cuándo. */}
      {grupos.map((g) => (
        <div key={g.k} className="min-w-0">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
            {g.nombre} · <span className="tabular-nums">{g.lista.length} de {goles.length}</span>
          </p>
          <ol className="mt-1 grid min-w-0 gap-1 sm:grid-cols-2">
            {g.lista.map((x, i) => (
              <li key={`${x.partido}-${x.segundo}-${i}`} className="min-w-0">
                <button
                  type="button"
                  onClick={() => alPedir(x)}
                  aria-label={`Ver en vídeo el gol de ${x.tirador}, minuto ${minutoTexto(x.minuto, x.parte)}`}
                  className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-left text-[12px] transition hover:border-[#C8A96B]/60 hover:bg-[#C8A96B]/10"
                >
                  <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 bg-[#C8A96B]/10 text-[10px] text-[var(--rmcf-gold-ink)]">▶</span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-[var(--rmcf-gold-ink)]">{minutoTexto(x.minuto, x.parte)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-white/85">{x.tirador}</span>
                    <span className="block truncate text-[11px] text-white/55">
                      {fechaCorta(x.fecha)} · {nombreEquipo(x.equipo, "corto")} – {nombreEquipo(x.rival, "corto")}
                      {SITUACION[x.situacion] && g.k === "abp" ? ` · ${SITUACION[x.situacion]}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** Media área de Opta con el recuento de goles por zona (la alternativa al campo cuando los puntos se amontonan). */
function PorZonas({ goles, enContra }: { goles: Remate[]; enContra: boolean }) {
  const cuenta = new Map<Zona, number>(ZONAS.map((z) => [z.k, 0]));
  for (const g of goles) cuenta.set(zonaDe(g), (cuenta.get(zonaDe(g)) ?? 0) + 1);
  const total = goles.length || 1;
  const max = Math.max(1, ...cuenta.values());
  /* Lienzo: 0-100 de ancho (y de Opta) y la profundidad de x = 66 a 100 hacia arriba. */
  const W = 340;
  const H = 230;
  const X = (y: number) => (y / 100) * W;
  const Y = (x: number) => ((100 - x) / 34) * H;
  const relleno = (k: Zona) => `color-mix(in srgb, ${ORO} ${Math.round(10 + ((cuenta.get(k) ?? 0) / max) * 55)}%, transparent)`;
  const rotulo = (k: Zona) => {
    const n = cuenta.get(k) ?? 0;
    return `${n} · ${Math.round((n / total) * 100)} %`;
  };
  return (
    <div className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block h-auto w-full max-w-[460px]" role="img" aria-label={`Goles ${enContra ? "encajados" : "marcados"} por zona: ${ZONAS.map((z) => `${z.nombre} ${cuenta.get(z.k)}`).join(", ")}`}>
        <rect x={0} y={0} width={W} height={H} rx={6} style={{ fill: tinta(0.03), stroke: tinta(0.25) }} />
        {/* Fuera del área (todo el fondo) */}
        <rect x={0} y={0} width={W} height={H} rx={6} style={{ fill: relleno("fuera") }} />
        {/* Área grande, por los lados */}
        <rect x={X(21.1)} y={0} width={X(78.9) - X(21.1)} height={Y(83)} style={{ fill: "var(--rmcf-surface, #11161C)", stroke: tinta(0.5) }} />
        <rect x={X(21.1)} y={0} width={X(36.8) - X(21.1)} height={Y(83)} style={{ fill: relleno("lateral") }} />
        <rect x={X(63.2)} y={0} width={X(78.9) - X(63.2)} height={Y(83)} style={{ fill: relleno("lateral") }} />
        {/* Área por el centro */}
        <rect x={X(36.8)} y={0} width={X(63.2) - X(36.8)} height={Y(83)} style={{ fill: relleno("central"), stroke: tinta(0.3) }} />
        {/* Área pequeña */}
        <rect x={X(36.8)} y={0} width={X(63.2) - X(36.8)} height={Y(94.2)} style={{ fill: relleno("pequena"), stroke: tinta(0.5) }} />
        {/* Portería */}
        <rect x={X(45.2)} y={0} width={X(54.8) - X(45.2)} height={4} style={{ fill: tinta(0.8) }} />
        <text x={W / 2} y={Y(97)} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: tinta(0.95) }}>{rotulo("pequena")}</text>
        <text x={W / 2} y={Y(88)} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: tinta(0.95) }}>{rotulo("central")}</text>
        <text x={(X(21.1) + X(36.8)) / 2} y={Y(88)} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: tinta(0.95) }}>{`${cuenta.get("lateral") ?? 0} lados`}</text>
        <text x={W / 2} y={Y(73)} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: tinta(0.95) }}>Fuera del área: {rotulo("fuera")}</text>
      </svg>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-white/75">
        {ZONAS.map((z) => (
          <li key={z.k} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-2 py-1">
            <span>{z.nombre}</span>
            <b className="tabular-nums">{rotulo(z.k)}</b>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-white/50">Goles {enContra ? "encajados" : "marcados"} con remate en Opta ({goles.length}); el área lateral suma los dos lados.</p>
    </div>
  );
}
