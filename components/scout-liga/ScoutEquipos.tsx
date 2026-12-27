"use client";

/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · EQUIPOS (/scout-liga-equipos, 29/11/2026)
|--------------------------------------------------------------------------
|
| «Y lo mismo con los equipos en comportamientos colectivos.» Once
| comportamientos con Wyscout (Team Stats, sólo nuestro grupo) y Opta (los
| dos grupos), con el percentil frente a su grupo:
|
|   1. Avisos: quién lidera cada comportamiento en su grupo y quién se sale
|      en una métrica concreta.
|   2. Huella colectiva: equipo × comportamiento, ordenable.
|   3. Mapa de estilos: dos comportamientos en los ejes, con las familias de
|      estilo (k-means) y cómo le va al Castilla contra cada una (05/12/2026).
|      Su otra vista, «Qué da puntos» (`?mapa=puntos`), en ./QueDaPuntos.tsx.
|   4. La ficha de cada equipo con su radar.
|
| Las cuentas en lib/scout-liga/equipos.ts; lo común con la de jugadores en
| ./comun.tsx. `?equipo=<clave>` abre la ficha (la usa la ficha del jugador).
*/

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BellRing, ChevronDown, ExternalLink, Grid3x3, Map as MapaIcono, MoreHorizontal, Shield, Zap } from "lucide-react";

import { AbpHeader, Dialog, Segmented, Select } from "@/components/abp/ui";
import { EsqueletoPantalla, EstadoError } from "@/components/ui/estados";
import { Anillo as AnilloKit, Desplegable, ESTADO, FilaConFundido, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { COMPARADO, MEJOR, ORO, PEOR, colorPercentil, tinta } from "@/components/data/graficas";
import { agrupaFamilias, balanceContra, envolvente, pearson, type BalanceFamilia, type Familia, type PartidoCastilla } from "@/lib/scout-liga/familias";
import { CORTO_GRUPO, NOMBRE_GRUPO, pasaGrupo, type FiltroGrupo } from "@/lib/scout-liga/fuentes";
import {
  COMPORTAMIENTOS,
  alertasEquipos,
  notaDe,
  rasgosDe,
  type AlertaEquipo,
  type FichaEquipo,
  type LecturaColectiva,
} from "@/lib/scout-liga/equipos";

import { EtiquetaEquipo, SelectorModoEquipo, useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { InterruptorNombres, cabeCaja, useEscudosVisibles, type CajaTexto, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";

import { useProximoRival } from "@/hooks/useAbpLigas";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { Relacionista } from "@/components/data/Relacionista";

import { QueDaPuntos } from "./QueDaPuntos";
import { BarraNota, ChipP, Escudo, Marco, MenosEsMejor, Radar, SelloFuente, fechaCorta, useAncho, useScout } from "./comun";

/** ¿Es el próximo rival del Castilla? (calendario de BeSoccer; nombre cruzado palabra a palabra). */
const esProximo = (f: Pick<FichaEquipo, "equipo">, proximo: string) => Boolean(proximo) && !f.equipo.esCastilla && [f.equipo.nombre, f.equipo.nombreWy, f.equipo.nombreOpta].some((n) => n && mismoEquipo(n, proximo));

const pedidoEnUrl = () => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("equipo"));

type VistaMapa = "familias" | "puntos";
const vistaEnUrl = (): VistaMapa => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mapa") === "puntos" ? "puntos" : "familias");

const mezcla = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** «Real Madrid Castilla» → «R. M. Castilla» no; se corta por palabras para la etiqueta del mapa. */
const corto = (n: string) => (n.length <= 14 ? n : n.split(" ").sort((a, b) => b.length - a.length)[0]);

export function ScoutEquipos() {
  const { scout, fallo, reintenta } = useScout();
  const [grupo, setGrupo] = useState<FiltroGrupo>("nuestro");
  const [solo, setSolo] = useState("todos");
  const [orden, setOrden] = useState(COMPORTAMIENTOS[0].clave);
  const [ejeX, setEjeX] = useState("posesion");
  const [ejeY, setEjeY] = useState("presion");
  const [abierto, setAbierto] = useState<string | null>(pedidoEnUrl);
  const [verTodas, setVerTodas] = useState(false);
  const [vistaMapa, setVistaMapa] = useState<VistaMapa>(vistaEnUrl);
  const proximo = useProximoRival();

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

  const visibles = scout.fichasEquipo.filter((f) => pasaGrupo(f.equipo.grupo, grupo));
  const alertas = alertasEquipos(scout.fichasEquipo, grupo, solo);
  const mostradas = verTodas ? alertas : alertas.slice(0, 9);
  const ficha = abierto ? (scout.fichasEquipo.find((f) => f.equipo.clave === abierto) ?? null) : null;
  const conWy = scout.fichasEquipo.filter((f) => f.partidosWy >= 3).length;
  const selectorMapa = (
    <Segmentos<VistaMapa>
      etiqueta="Vista del mapa de estilos"
      valor={vistaMapa}
      onCambia={setVistaMapa}
      opciones={[
        { k: "familias", t: "Familias" },
        { k: "puntos", t: "Qué da puntos" },
      ]}
    />
  );

  return (
    <Marco>
      {/* 17/12/2026 (estilo visual común, los tres jueces): una línea con el ⓘ (ahí van el párrafo de entrada y el aviso «Wyscout, sólo en nuestro grupo»); un único `Heroe` con los avisos y su base; filtros en `Segmentos`. */}
      <AbpHeader
        area="RMCF Castilla · Datos y liga"
        title="Equipos de la liga"
        lead={
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Qué equipos de Primera RFEF destacan y en qué, con Wyscout y Opta.</span>
            <InfoTip etiqueta="Qué hay en esta pantalla">
              Los comportamientos colectivos que más destacan en los dos grupos de Primera RFEF —presión, salida, juego directo, centros, transiciones, balón parado…— con Wyscout y Opta, y el percentil de cada equipo frente a su grupo.
              {conWy > 0 && conWy < scout.fichasEquipo.length ? ` Wyscout, sólo en nuestro grupo: los informes de equipo de Wyscout están bajados para los ${conWy} del grupo del Castilla; en el otro grupo cada comportamiento sale sólo con Opta. El percentil es siempre contra los de su grupo.` : ""}
            </InfoTip>
            <Pastilla color={ESTADO.neutro} titulo="Hasta dónde llega cada fuente">
              {[scout.optaHasta && `Opta ${fechaCorta(scout.optaHasta)}`, scout.wyHasta && `Wyscout ${fechaCorta(scout.wyHasta)}`].filter(Boolean).join(" · ")}
            </Pastilla>
            {conWy > 0 && conWy < scout.fichasEquipo.length && (
              <Pastilla color={ESTADO.medio} titulo="Los informes de equipo de Wyscout, bajados sólo para nuestro grupo; en el otro, sólo Opta">
                Wyscout, sólo en nuestro grupo
              </Pastilla>
            )}
          </span>
        }
      />

      {/*
      | 27/12/2026 (jueces, los tres): fuera la tarjeta suelta «20 avisos» (la cifra
      | pasa al título de los avisos). En su sitio, lo primero útil de la semana: el
      | próximo rival, con sus notas más altas (puesto en su grupo) y su «Ir a».
      */}
      {(() => {
        const prox = scout.fichasEquipo.find((f) => esProximo(f, proximo));
        if (!prox) return null;
        const notas = COMPORTAMIENTOS.map((c) => ({ c, n: notaDe(prox, c.clave) }))
          .filter((x): x is { c: (typeof COMPORTAMIENTOS)[number]; n: NonNullable<ReturnType<typeof notaDe>> } => x.n != null)
          .sort((a, b) => b.n.nota - a.n.nota);
        if (!notas.length) return null;
        const altas = notas.slice(0, 2);
        const bajas = notas.slice(-2).reverse();
        return (
          <section className="mt-4 rounded-2xl border border-[#C8A96B]/40 bg-white/[0.03] p-3 sm:p-4" aria-label="Próximo rival">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              <Escudo equipo={prox.equipo.nombre} tam={30} />
              <p className="min-w-0 flex-1 text-base font-semibold leading-snug text-white sm:text-lg">
                {prox.equipo.nombre}, próximo rival: {altas.map((x) => `${x.n.nota} en ${x.c.nombre.toLowerCase()} (${x.n.puesto}.º de ${x.n.de})`).join("; ")}
              </p>
              <Desplegable etiqueta={`Ir a: ${prox.equipo.nombre}`} ancho={220} boton={<><span>Ir a</span><ChevronDown size={13} aria-hidden /></>}>
                {(cierra) => <EnlacesFila f={prox} menu cierra={cierra} />}
              </Desplegable>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {altas.map((x) => (
                <Pastilla key={x.c.clave} color={colorPercentil(x.n.nota)} titulo={x.c.que}>
                  {x.c.nombre} <span className="font-mono tabular-nums">{x.n.nota}</span>
                </Pastilla>
              ))}
              {bajas
                .filter((x) => !altas.includes(x))
                .map((x) => (
                  <Pastilla key={x.c.clave} color={colorPercentil(x.n.nota)} titulo={x.c.que}>
                    {x.c.nombre} <span className="font-mono tabular-nums">{x.n.nota}</span>
                  </Pastilla>
                ))}
              <InfoTip etiqueta="Cómo se leen las notas del próximo rival">
                Nota de 0 a 100 en cada comportamiento colectivo frente a los equipos de su grupo (50, la media), con Wyscout y Opta. Las dos más altas y las dos más bajas; todas, en la huella colectiva de abajo.
              </InfoTip>
            </div>
          </section>
        );
      })()}

      <section className="mt-5 flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Filtros">
        <Segmentos<FiltroGrupo>
          etiqueta="Grupo"
          valor={grupo}
          onCambia={(g) => {
            setGrupo(g);
            setVerTodas(false);
          }}
          opciones={[
            { k: "nuestro", t: CORTO_GRUPO[0] },
            { k: "otro", t: CORTO_GRUPO[1] },
            { k: "ambos", t: "Los dos" },
          ]}
        />
        {/* Comportamiento: de desplegable a `Segmentos` que se desliza (con fundido en el móvil). */}
        <FilaConFundido etiqueta="Comportamiento">
          <Segmentos<string>
            etiqueta="Comportamiento"
            pequeño
            valor={solo}
            onCambia={(v) => {
              setSolo(v);
              if (v !== "todos") setOrden(v);
              setVerTodas(false);
            }}
            opciones={[{ k: "todos", t: "Todos" }, ...COMPORTAMIENTOS.map((c) => ({ k: c.clave, t: c.nombre }))]}
          />
        </FilaConFundido>
      </section>

      {/* AVISOS */}
      <section className="mt-6" aria-labelledby="titulo-avisos-eq">
        <h2 id="titulo-avisos-eq" className="flex items-center gap-2 text-lg font-semibold text-white">
          <BellRing size={17} className="text-[#C8A96B]" aria-hidden /> <span className="font-mono tabular-nums">{alertas.length}</span> avisos: qué equipos destacan y en qué
          <InfoTip etiqueta="Cómo se dan los avisos">
            Líder: el primero de su grupo en ese comportamiento, con nota 75 o más. Extremo: una métrica en P95 o más de su grupo. Con los filtros de ahora, entre {scout.fichasEquipo.length} equipos de los dos grupos y {COMPORTAMIENTOS.length} comportamientos.
          </InfoTip>
        </h2>
        {mostradas.length > 0 ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mostradas.map((a) => (
              <TarjetaEquipo key={a.id} alerta={a} onAbre={() => setAbierto(a.ficha.equipo.clave)} />
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-sm text-white/55">Nadie se separa tanto de su grupo en este comportamiento.</p>
        )}
        {alertas.length > mostradas.length && (
          <button type="button" onClick={() => setVerTodas(true)} className="mt-3 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 transition hover:bg-white/[0.06] hover:text-white">
            Ver los {alertas.length} avisos
          </button>
        )}
      </section>

      <Huella fichas={visibles} orden={orden} onOrden={setOrden} onAbre={setAbierto} proximo={proximo} />

      {/* 26/12/2026 (idea de X): segunda vista del mapa, «Qué da puntos» (juego directo contra puntos, los 40 equipos). */}
      {vistaMapa === "puntos" ? (
        <QueDaPuntos equipos={scout.frutos} claveProximo={scout.equipos.find((equipo) => esProximo({ equipo }, proximo))?.clave ?? null} onAbre={setAbierto} selector={selectorMapa} />
      ) : (
        <MapaEstilos fichas={visibles} ejeX={ejeX} ejeY={ejeY} onX={setEjeX} onY={setEjeY} onAbre={setAbierto} dosGrupos={grupo === "ambos"} proximo={proximo} partidosCastilla={scout.partidosCastilla} selector={selectorMapa} />
      )}

      {/* 24/12/2026 (idea de X, @AlexDeLlano): ¿equipo relacionista? Tres filtros de pase con umbral; el próximo rival enfocado. */}
      <Relacionista foco={proximo} id="x-idea-relacionista" />

      {ficha && <FichaEquipoDialogo ficha={ficha} proximo={proximo} onClose={() => setAbierto(null)} />}
    </Marco>
  );
}

/* ------------------------------------------------------------------ */
/*  TARJETA                                                            */
/* ------------------------------------------------------------------ */

/*
| 14/12/2026 (jueces, segunda vuelta): «Juego largo %» → «% de juego largo»,
| como en el resto de la app; y la clave para juntar la misma métrica de las
| dos fuentes («Duelos aéreos ganados» de Opta y «Duelos aéreos ganados %» de
| Wyscout salían en dos filas).
*/
/* 14/12/2026 (jueces, tercera vuelta): «% de aBP con remate» → «% de balón parado con remate»; PPDA explicado. */
const minuscula = (t: string) => (/^[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ]/.test(t) ? t : t.replace(/^./, (c) => c.toLowerCase()));
const sinSiglas = (t: string) => t.replace(/\bABP\b/g, "balón parado").replace(/^PPDA$/, "PPDA (pases que deja dar antes de presionar)");
const rotuloMet = (n: string) => sinSiglas(/\s%$/.test(n) ? `% de ${minuscula(n.replace(/\s%$/, ""))}` : n);
const claveMet = (n: string) =>
  n
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/%/g, "")
    .replace(/^\s*de\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
/** El rótulo de un grupo de lecturas: si alguna cifra es un porcentaje, «% de …». */
const rotuloGrupo = (g: LecturaColectiva[]) => {
  const conPct = g.find((m) => /%$/.test(m.nombre.trim()));
  if (conPct) return rotuloMet(conPct.nombre);
  return g.some((m) => /%\s*$/.test(m.texto)) && g.length > 1 ? sinSiglas(`% de ${minuscula(g[0].nombre)}`) : rotuloMet(g[0].nombre);
};

/**
 * La misma métrica con las dos fuentes, en una sola línea (30/11/2026):
 * «Posesión» salía dos veces (Wyscout 60,0 % y Opta 59,7 %).
 */
function MotivosEq({ motivos }: { motivos: LecturaColectiva[] }) {
  const grupos: LecturaColectiva[][] = [];
  for (const m of motivos) {
    const ya = grupos.find((g) => claveMet(g[0].nombre) === claveMet(m.nombre) && !g.some((x) => x.metrica.fuente === m.metrica.fuente));
    if (ya) ya.push(m);
    else grupos.push([m]);
  }
  /*
  | 27/12/2026 (jueces, análisis): la misma cifra salía dos veces (PPDA 9,3 con P98 en
  | Opta y 9,6 con P83 en Wyscout). Una fuente por métrica a la vista —Opta, que
  | cubre los dos grupos y va al día— y la otra, al ⓘ de la línea.
  */
  return (
    <>
      {grupos.map((g) => {
        const vista = g.find((m) => m.metrica.fuente === "opta") ?? g[0];
        const otras = g.filter((m) => m !== vista);
        return (
          <li key={g.map((m) => `${m.metrica.fuente}:${m.metrica.clave}`).join("|")} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] sm:flex-nowrap">
            <span className="min-w-0 basis-full break-words leading-snug text-white/75 sm:flex-1 sm:basis-auto" title={rotuloGrupo(g)}>
              {rotuloGrupo(g)}
              {vista.metrica.inv && <MenosEsMejor />}
            </span>
            <span className="ml-auto inline-flex shrink-0 items-center gap-2">
              <span className="tabular-nums text-white/55">{vista.texto}</span>
              <ChipP p={vista.percentil} />
              <SelloFuente fuente={vista.metrica.fuente} />
              {otras.length > 0 && (
                <InfoTip etiqueta={`${rotuloMet(vista.nombre)} en la otra fuente`}>
                  {otras.map((m) => `${m.metrica.fuente === "opta" ? "Opta" : "Wyscout"}: ${m.texto}, P${m.percentil} de su grupo.`).join(" ")} Cada proveedor cuenta a su manera (definiciones y partidos incluidos), por eso no coinciden del todo.
                </InfoTip>
              )}
            </span>
          </li>
        );
      })}
    </>
  );
}

function TarjetaEquipo({ alerta, onAbre }: { alerta: AlertaEquipo; onAbre: () => void }) {
  const e = alerta.ficha.equipo;
  const n = notaDe(alerta.ficha, alerta.comportamiento.clave);
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.05]" style={e.esCastilla ? { boxShadow: `inset 3px 0 0 ${ORO}` } : undefined}>
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
        {alerta.tipo === "lider" ? <Zap size={12} className="text-[#C8A96B]" aria-hidden /> : <BellRing size={12} className="text-[#C8A96B]" aria-hidden />}
        {alerta.tipo === "lider" ? "Líder" : "Extremo"} · {alerta.comportamiento.nombre}
        <span className="ml-auto whitespace-nowrap normal-case tracking-normal">{CORTO_GRUPO[e.grupo]}</span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Escudo equipo={e.nombre} tam={34} />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={onAbre} className="block max-w-full text-left text-sm font-semibold leading-snug text-white underline-offset-2 hover:underline">
            {alerta.titulo}
          </button>
          <p className="mt-0.5 line-clamp-2 text-[11px] text-white/50" title={alerta.comportamiento.que}>{alerta.comportamiento.que}</p>
        </div>
        {/* 17/12/2026 (estilo visual común, regla 5): la nota en tinta dentro de un anillo oro, y el puesto en `Pastilla` (antes, verde sobre blanco). */}
        {n && (
          <span className="flex shrink-0 flex-col items-center gap-1">
            <AnilloKit pct={n.nota} color={ORO_CP} tam={52} grosor={5} dentro={n.nota} etiqueta={`Nota ${n.nota} de 100 en ${alerta.comportamiento.nombre}`} />
            <Pastilla color={colorPercentil(n.nota)} titulo={`${n.puesto}.º de ${n.de} de su grupo`}>
              <span className="font-mono tabular-nums">{n.puesto}.º/{n.de}</span>
            </Pastilla>
          </span>
        )}
      </div>
      <ul className="mb-3 mt-3 space-y-1.5 border-t border-white/10 pt-3">
        <MotivosEq motivos={alerta.motivos} />
      </ul>
      {/* 14/12/2026 (jueces, tercera vuelta): los enlaces a un toque también en la tarjeta, con el equipo ya elegido. */}
      {/* 17/12/2026 (regla 6): los cuatro enlaces, en «⋯» con el equipo ya elegido (antes repetidos en cada tarjeta). */}
      {!e.esCastilla && (
        <div className="mt-auto flex items-center justify-end border-t border-white/10 pt-2">
          <Desplegable etiqueta={`Ir a: ${e.nombre}`} ancho={220} boton={<><span>Ir a</span><ChevronDown size={13} aria-hidden /></>}>
            {(cierra) => <EnlacesFila f={alerta.ficha} menu cierra={cierra} />}
          </Desplegable>
        </div>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  HUELLA COLECTIVA (equipo × comportamiento)                         */
/* ------------------------------------------------------------------ */

function Huella({ fichas, orden, onOrden, onAbre, proximo }: { fichas: FichaEquipo[]; orden: string; onOrden: (c: string) => void; onAbre: (clave: string) => void; proximo: string }) {
  if (!fichas.length) return null;
  const filas = [...fichas].sort((a, b) => (notaDe(b, orden)?.nota ?? -1) - (notaDe(a, orden)?.nota ?? -1));
  const ordenado = COMPORTAMIENTOS.find((c) => c.clave === orden);
  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03]" aria-labelledby="titulo-huella">
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">¿Cómo es cada equipo?</p>
          <h2 id="titulo-huella" className="mt-0.5 flex items-center gap-2 text-base font-bold text-white">
            <Grid3x3 size={15} className="text-[#C8A96B]" aria-hidden /> Huella colectiva, ordenada por {ordenado?.nombre.toLowerCase()}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <InfoTip etiqueta="Cómo se lee la huella">
            Pulsa una columna para ordenar; un equipo, para su ficha, sus goles y su balón parado. Nota 0-100 = media de los percentiles de sus métricas frente a su grupo (una media por fuente y la de las dos), orientada al comportamiento: 90 es que lo hace más que el 90 % de su grupo. En el otro grupo la nota sale sólo de Opta (Wyscout está bajado para nuestro grupo); las cifras llevan su fuente (Wyscout u Opta).
          </InfoTip>
          <SelectorModoEquipo />
        </div>
      </header>
      {/* 14/12/2026 (jueces, visual): la conclusión del próximo rival encima de la matriz (sus dos notas más altas). */}
      {(() => {
        const prox = fichas.find((f) => esProximo(f, proximo));
        if (!prox) return null;
        const altas = COMPORTAMIENTOS.map((c) => ({ c, n: notaDe(prox, c.clave) }))
          .filter((x): x is { c: (typeof COMPORTAMIENTOS)[number]; n: NonNullable<ReturnType<typeof notaDe>> } => x.n != null && x.n.nota >= 65)
          .sort((a, b) => b.n.nota - a.n.nota)
          .slice(0, 2);
        if (!altas.length) return null;
        return (
          <p className="border-b border-white/10 px-4 py-2 text-[13px] leading-snug text-white/85 sm:px-5">
            <b>{prox.equipo.nombre}</b>, próximo rival: {altas.map((x) => `${x.n.nota} en ${x.c.nombre.toLowerCase()} (${x.n.puesto}.º de ${x.n.de})`).join(" y ")}.
          </p>
        );
      })()}
      {/* Leyenda junto a la tabla (30/11/2026), no sólo al pie. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-white/10 px-4 py-2 text-[11px] text-white/55 sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          {/* 14/12/2026 (jueces, segunda vuelta): la leyenda dice bajo/alto encima de la tabla; la nota larga del pie, a una línea y el resto al pasar el ratón. */}
          <span>0 · bajo</span>
          <span aria-hidden className="h-2.5 w-24 rounded-sm" style={{ background: `linear-gradient(90deg, ${mezcla(COMPARADO, 6)}, ${mezcla(COMPARADO, 61)})` }} />
          <span>100 · alto</span>
          <span className="text-white/45">· 50 = la media de su grupo · más intenso, lo hace más</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: ORO }} /> Castilla
        </span>
        {fichas.some((f) => esProximo(f, proximo)) && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm border-2" style={{ borderColor: COMPARADO }} /> Próximo rival
          </span>
        )}
      </div>
      <p className="px-4 pt-2 text-[11px] text-white/50 lg:hidden sm:px-5" aria-hidden>
        Desliza la tabla a la derecha para ver los {COMPORTAMIENTOS.length} comportamientos y los enlaces →
      </p>
      {/* 14/12/2026 (jueces, móvil): fundido a la derecha mientras haya más columnas. */}
      <div className="min-w-0 overflow-x-auto max-lg:[mask-image:linear-gradient(to_right,#000_88%,transparent)]">
        <table className="w-full min-w-[980px] border-separate border-spacing-0 text-[12px]">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-[#0B0F14] px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Equipo</th>
              {COMPORTAMIENTOS.map((c) => (
                <th key={c.clave} className="px-1 py-2 align-bottom">
                  <button
                    type="button"
                    onClick={() => onOrden(c.clave)}
                    title={c.que}
                    aria-pressed={c.clave === orden}
                    className={`w-full rounded-md px-1 py-1 text-[10px] font-semibold leading-tight transition ${c.clave === orden ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/55 hover:bg-white/[0.06] hover:text-white"}`}
                  >
                    {c.nombre}
                  </button>
                </th>
              ))}
              <th className="px-2 py-2 text-left align-bottom text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40">Ir a</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const prox = esProximo(f, proximo);
              return (
              <tr key={f.equipo.clave} style={f.equipo.esCastilla ? { background: mezcla(ORO, 10) } : prox ? { background: mezcla(COMPARADO, 8) } : undefined}>
                <th scope="row" className="sticky left-0 z-10 bg-[#0B0F14] px-2 py-1 text-left font-normal shadow-[4px_0_6px_-4px_rgba(0,0,0,0.35)] sm:px-3" style={f.equipo.esCastilla ? { boxShadow: `inset 3px 0 0 ${ORO}` } : prox ? { boxShadow: `inset 3px 0 0 ${COMPARADO}` } : undefined}>
                  <button type="button" onClick={() => onAbre(f.equipo.clave)} className={`flex min-h-8 max-w-[150px] items-center gap-1.5 truncate text-left underline-offset-2 hover:underline sm:max-w-[190px] ${f.equipo.esCastilla ? "font-bold text-[#C8A96B]" : prox ? "font-semibold text-white" : "text-white/80"}`}>
                    <EtiquetaEquipo nombre={f.equipo.nombre} lado={20} />
                    {prox && <span className="shrink-0 rounded-full border border-white/15 px-1.5 text-[10px] font-semibold text-white/70">próximo</span>}
                  </button>
                </th>
                {COMPORTAMIENTOS.map((c) => {
                  const n = notaDe(f, c.clave);
                  return (
                    <td key={c.clave} className="px-0.5 py-0.5">
                      {n ? (
                        <span
                          className="flex h-7 items-center justify-center rounded-md text-[11px] font-semibold tabular-nums"
                          title={`${f.equipo.nombre} · ${c.nombre}: ${n.nota} (${n.puesto}.º de ${n.de})`}
                          style={{ background: mezcla(f.equipo.esCastilla ? ORO : COMPARADO, 6 + Math.round(n.nota * 0.55)), color: tinta(n.nota >= 50 ? 0.95 : 0.6) }}
                        >
                          {n.nota}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                <td className="px-2 py-0.5">
                  {/* 17/12/2026 (regla 6): «⋯» plegado en línea (un menú flotante lo recortaría la tabla que se desliza). */}
                  {!f.equipo.esCastilla && (
                    <details className="group">
                      <summary className="inline-flex min-h-[28px] min-w-[28px] cursor-pointer list-none items-center justify-center rounded-md border border-white/10 text-white/60 hover:text-white [&::-webkit-details-marker]:hidden" aria-label={`Ir a: ${f.equipo.nombre}`} title="Ficha, goles, balón parado y plan">
                        <MoreHorizontal size={14} aria-hidden />
                      </summary>
                      <EnlacesFila f={f} />
                    </details>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * A un toque desde cada fila (14/12/2026, jueces): de nuestro grupo, su
 * ficha en Plantillas rivales, sus goles, su balón parado y el plan de
 * partido con el equipo ya elegido (las cuatro leen ?equipo=). Del otro grupo
 * no hay pantallas propias: sus jugadores en el scout.
 */
function EnlacesFila({ f, menu = false, cierra }: { f: FichaEquipo; menu?: boolean; cierra?: () => void }) {
  const e = f.equipo;
  const q = encodeURIComponent(e.nombre);
  /* 17/12/2026: `menu`, los mismos enlaces como filas de un menú «Ir a ▾» / «⋯». */
  const cls = menu
    ? "flex min-h-[36px] items-center rounded-lg px-2 text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white"
    : "whitespace-nowrap text-[12px] font-semibold text-white/65 underline-offset-2 hover:text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline";
  if (e.esCastilla) return null;
  if (menu)
    return (
      <div role="none" onClick={cierra}>
        {e.grupo !== 0 ? (
          <Link role="menuitem" href={`/scout-liga?equipo=${q}`} className={cls}>Sus jugadores</Link>
        ) : (
          <>
            <Link role="menuitem" href={`/rivals?equipo=${q}`} className={cls}>Ficha en Plantillas rivales</Link>
            <Link role="menuitem" href={`/analisis-goles?vista=campo&equipo=${q}`} className={cls}>Sus goles</Link>
            <Link role="menuitem" href={`/scout-rival-abp?equipo=${q}`} className={cls}>Su balón parado</Link>
            <Link role="menuitem" href={`/match-preparation?equipo=${q}`} className={cls}>Plan de partido</Link>
          </>
        )}
      </div>
    );
  if (e.grupo !== 0)
    return (
      <Link href={`/scout-liga?equipo=${q}`} className={cls} title={`Los jugadores de ${e.nombre} en el scout de la liga`}>
        Sus jugadores
      </Link>
    );
  return (
    <span className="flex items-center gap-x-2">
      <Link href={`/rivals?equipo=${q}`} className={cls} title={`La plantilla de ${e.nombre} en Plantillas rivales`}>
        Ficha
      </Link>
      <Link href={`/analisis-goles?vista=campo&equipo=${q}`} className={cls} title={`Los goles de ${e.nombre}`}>
        Goles
      </Link>
      <Link href={`/scout-rival-abp?equipo=${q}`} className={cls} title={`El balón parado de ${e.nombre}`}>
        ABP
      </Link>
      <Link href={`/match-preparation?equipo=${q}`} className={cls} title={`Plan de partido contra ${e.nombre}`}>
        Plan
      </Link>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  MAPA DE ESTILOS                                                    */
/* ------------------------------------------------------------------ */

function MapaEstilos({
  fichas,
  ejeX,
  ejeY,
  onX,
  onY,
  onAbre,
  dosGrupos,
  proximo,
  partidosCastilla,
  selector,
}: {
  fichas: FichaEquipo[];
  ejeX: string;
  ejeY: string;
  onX: (c: string) => void;
  onY: (c: string) => void;
  onAbre: (clave: string) => void;
  dosGrupos: boolean;
  proximo: string;
  partidosCastilla: PartidoCastilla[];
  /** El mando «Familias · Qué da puntos». */
  selector: ReactNode;
}) {
  /* 30/11/2026: salía vacío (sólo cabecera y selectores). El ancho llegaba sólo
     por un ResizeObserver montado en un efecto y, sin aviso, se quedaba en 0 y no
     se dibujaba nada. Ahora se mide al montar y, si aún no hay medida, se dibuja
     a 560 y se encoge con el contenedor. */
  const [ref, medido] = useAncho();
  const ancho = medido > 0 ? medido : 560;
  const [modoEquipo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const cx = COMPORTAMIENTOS.find((c) => c.clave === ejeX)!;
  const cy = COMPORTAMIENTOS.find((c) => c.clave === ejeY)!;
  const puntos = fichas
    .map((f) => ({ f, x: notaDe(f, ejeX)?.nota, y: notaDe(f, ejeY)?.nota }))
    .filter((p): p is { f: FichaEquipo; x: number; y: number } => p.x != null && p.y != null);
  const lado = Math.min(ancho, 640);
  const m = 34;
  const px = (v: number) => m + (v / 100) * (lado - m * 2);
  const py = (v: number) => lado - m - (v / 100) * (lado - m * 2);
  const opciones = COMPORTAMIENTOS.map((c) => ({ value: c.clave, label: c.nombre }));

  /* FAMILIAS DE ESTILO (05/12/2026): k-means sobre las dos notas del mapa,
     contorno (envolvente convexa) por familia, medias de cada eje, r y R², y el
     balance del Castilla contra los rivales de cada familia. Las cuentas, en
     lib/scout-liga/familias.ts. */
  const [kElegido, setKElegido] = useState<"auto" | "4" | "5">("auto");
  const k = kElegido === "auto" ? (puntos.length >= 16 ? 5 : 4) : Number(kElegido);
  const { familias, de: familiaDe } = agrupaFamilias(
    puntos.map((p) => ({ id: p.f.equipo.clave, x: p.x, y: p.y })),
    k,
  );
  const [elegida, setElegida] = useState<number | null>(null);
  const sel = elegida != null && elegida < familias.length ? elegida : null;
  const colorFam = (i: number | undefined) => COLORES_FAMILIA[(i ?? 0) % COLORES_FAMILIA.length];
  const apagado = (clave: string) => sel != null && familiaDe.get(clave) !== sel;
  const mediaX = puntos.length ? puntos.reduce((s, p) => s + p.x, 0) / puntos.length : 50;
  const mediaY = puntos.length ? puntos.reduce((s, p) => s + p.y, 0) / puntos.length : 50;
  const r = pearson(puntos);
  const fichaDe = new Map(puntos.map((p) => [p.f.equipo.clave, p.f]));
  const balances = familias.map((fam) => balanceContra(partidosCastilla, new Set(fam.ids.map((id) => fichaDe.get(id)?.equipo.nombreWy).filter((n): n is string => Boolean(n)))));
  const balanceLiga = balanceContra(partidosCastilla, new Set(puntos.map((p) => p.f.equipo.nombreWy).filter((n): n is string => Boolean(n))));
  const famProximo = puntos.find((p) => esProximo(p.f, proximo));
  const famDelProximo = famProximo ? familiaDe.get(famProximo.f.equipo.clave) : undefined;
  const nivel = (v: number, nombre: string) => (v >= 55 ? `mucha ${nombre}` : v <= 45 ? `poca ${nombre}` : `${nombre} media`);
  /* 14/12/2026 (jueces, visual): dos familias salían con la misma frase; ahora con su nota media en cada eje. */
  const queEs = (cxF: number, cyF: number) => `${nivel(cxF, cx.nombre.toLowerCase())} (${Math.round(cxF)}) · ${nivel(cyF, cy.nombre.toLowerCase())} (${Math.round(cyF)})`;

  /* Castilla y próximo rival: etiqueta con escudo, nombre y X/Y, unida al punto con una flecha discontinua. */
  const anchoC = lado < 380 ? 128 : 156;
  const altoC = 26;
  const tope = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  const llamadas = puntos
    .filter((p) => p.f.equipo.esCastilla || esProximo(p.f, proximo))
    .map((p) => {
      const X = px(p.x);
      const Y = py(p.y);
      const bx = tope(X > lado / 2 ? X - 40 - anchoC : X + 40, 2, lado - anchoC - 2);
      const by = tope(Y < lado / 2 ? Y + 34 : Y - 34 - altoC, 2, lado - altoC - 2);
      return { p, X, Y, bx, by };
    });
  if (llamadas.length === 2) {
    const [a, b] = llamadas;
    if (Math.abs(a.bx - b.bx) < anchoC + 4 && Math.abs(a.by - b.by) < altoC + 4) b.by = tope(a.by > lado / 2 ? a.by - altoC - 8 : a.by + altoC + 8, 2, lado - altoC - 2);
  }
  /* Mandos (04/12/2026, «que en todos salgan las opciones»): nombres Destacados (Castilla, el próximo rival y los que caben sin pisarse) · Todos · Ninguno; escudos de todos o sólo los implicados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const urlDe = (f: FichaEquipo) => (modoEquipo === "nombre" || !(conEscudos || f.equipo.esCastilla || esProximo(f, proximo)) ? null : escudoDe(f.equipo.nombre));
  const hayEscudos = modoEquipo !== "nombre" && puntos.some((p) => escudoDe(p.f.equipo.nombre));
  const rotuloEn = new Map<string, { x: number; y: number; ancla: "middle" | "start" | "end" }>();
  {
    const cajas: CajaTexto[] = [];
    const ladoDe = (f: FichaEquipo) => (urlDe(f) ? (f.equipo.esCastilla ? 22 : 18) / 2 : f.equipo.esCastilla || esProximo(f, proximo) ? 8 : 6);
    /* Los puntos ocupan su sitio: el texto no se monta encima de un escudo. */
    for (const { f, x, y } of puntos) cajas.push({ x0: px(x) - ladoDe(f), x1: px(x) + ladoDe(f), y0: py(y) - ladoDe(f), y1: py(y) + ladoDe(f) });
    /* Ni encima de las etiquetas del Castilla y del próximo rival. */
    for (const l of llamadas) cajas.push({ x0: l.bx, x1: l.bx + anchoC, y0: l.by, y1: l.by + altoC });
    const prioridad = (f: FichaEquipo) => (f.equipo.esCastilla ? 2 : esProximo(f, proximo) ? 1 : 0);
    for (const { f, x, y } of [...puntos].sort((a, b) => prioridad(b.f) - prioridad(a.f))) {
      const fijo = prioridad(f) > 0;
      if (rotulos === "ninguno" || fijo) continue;
      /* «Escudo»: el escudo ya dice quién es; sólo llevan nombre el Castilla y el próximo rival. */
      if (modoEquipo === "escudo" && urlDe(f) && !fijo) continue;
      const w = corto(f.equipo.nombre).length * 6.2 + 4;
      const r = ladoDe(f);
      const X = px(x);
      const Y = py(y);
      const sitios = [
        { x: X, y: Y - r - 5, ancla: "middle" as const, c: { x0: X - w / 2, x1: X + w / 2, y0: Y - r - 16, y1: Y - r - 3 } },
        { x: X, y: Y + r + 13, ancla: "middle" as const, c: { x0: X - w / 2, x1: X + w / 2, y0: Y + r + 2, y1: Y + r + 15 } },
        { x: X + r + 4, y: Y + 4, ancla: "start" as const, c: { x0: X + r + 3, x1: X + r + 4 + w, y0: Y - 7, y1: Y + 6 } },
        { x: X - r - 4, y: Y + 4, ancla: "end" as const, c: { x0: X - r - 4 - w, x1: X - r - 3, y0: Y - 7, y1: Y + 6 } },
      ];
      const bueno = sitios.find((st) => st.c.x0 >= 0 && st.c.x1 <= lado && cabeCaja(st.c, cajas));
      if (bueno) rotuloEn.set(f.equipo.clave, bueno);
      else if (fijo || rotulos === "todos") rotuloEn.set(f.equipo.clave, sitios[0]);
    }
  }

  return (
    <section className="mt-8 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5" aria-labelledby="titulo-mapa-eq">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">¿Quién se parece a quién?</p>
          <h2 id="titulo-mapa-eq" className="mt-0.5 flex items-center gap-2 text-base font-bold text-white">
            <MapaIcono size={15} className="text-[#C8A96B]" aria-hidden /> Mapa de estilos
          </h2>
          <div className="mt-2">{selector}</div>
        </div>
        <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:max-w-md">
          <Select label="Eje horizontal" value={ejeX} onChange={onX} options={opciones} />
          <Select label="Eje vertical" value={ejeY} onChange={onY} options={opciones} />
        </div>
      </header>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(hayEscudos ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
        <div className="min-w-0">
          <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">Familias</span>
          <Segmented<"auto" | "4" | "5">
            ariaLabel="Cuántas familias de estilo"
            value={kElegido}
            onChange={(v) => {
              setKElegido(v);
              setElegida(null);
            }}
            options={[
              { key: "auto", label: "Auto" },
              { key: "4", label: "4" },
              { key: "5", label: "5" },
            ]}
          />
        </div>
      </div>
      <div id="x-idea-2128818202532565460-1" className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <div ref={ref} className="min-w-0">
        {puntos.length === 0 ? (
          <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center text-sm text-white/55">Ningún equipo tiene nota en {cx.nombre.toLowerCase()} y en {cy.nombre.toLowerCase()} a la vez. Elige otro eje.</p>
        ) : (
          <svg width={lado} height={lado} viewBox={`0 0 ${lado} ${lado}`} role="img" aria-label={`${cx.nombre} frente a ${cy.nombre}`} className="mx-auto block h-auto max-w-full">
            <rect x={px(50)} y={py(100)} width={px(100) - px(50)} height={py(50) - py(100)} style={{ fill: mezcla(COMPARADO, 6) }} />
            {[0, 25, 50, 75, 100].map((v) => (
              <g key={v}>
                <line x1={px(v)} x2={px(v)} y1={py(0)} y2={py(100)} strokeWidth={v === 50 ? 1.2 : 0.5} strokeDasharray={v === 50 ? "4 3" : undefined} style={{ stroke: tinta(v === 50 ? 0.3 : 0.1) }} />
                <line x1={px(0)} x2={px(100)} y1={py(v)} y2={py(v)} strokeWidth={v === 50 ? 1.2 : 0.5} strokeDasharray={v === 50 ? "4 3" : undefined} style={{ stroke: tinta(v === 50 ? 0.3 : 0.1) }} />
              </g>
            ))}
            <text x={px(100)} y={lado - 8} textAnchor="end" fontSize={11} fontWeight={600} style={{ fill: tinta(0.65) }}>
              más {cx.nombre.toLowerCase()} →
            </text>
            <text x={12} y={py(100)} fontSize={11} fontWeight={600} transform={`rotate(-90 12 ${py(100)})`} textAnchor="end" style={{ fill: tinta(0.65) }}>
              más {cy.nombre.toLowerCase()} →
            </text>
            {/* Contorno de cada familia: la envolvente convexa, engordada con un trazo redondo del mismo color (opacidad del grupo, para no sumar). */}
            {familias.map((fam) => {
              const casco = envolvente(fam.ids.map((id) => puntos.find((p) => p.f.equipo.clave === id)!).map((p) => ({ x: px(p.x), y: py(p.y) })));
              const c = colorFam(fam.indice);
              const op = sel == null ? 0.16 : sel === fam.indice ? 0.28 : 0.05;
              return (
                <g key={`fam-${fam.letra}`} opacity={op} style={{ pointerEvents: "none" }}>
                  {casco.length >= 3 ? (
                    <polygon points={casco.map((q) => `${q.x},${q.y}`).join(" ")} strokeWidth={26} strokeLinejoin="round" style={{ fill: c, stroke: c }} />
                  ) : casco.length === 2 ? (
                    <line x1={casco[0].x} y1={casco[0].y} x2={casco[1].x} y2={casco[1].y} strokeWidth={26} strokeLinecap="round" style={{ stroke: c }} />
                  ) : (
                    <circle cx={casco[0].x} cy={casco[0].y} r={13} style={{ fill: c }} />
                  )}
                </g>
              );
            })}
            {familias.map((fam) => (
              <text key={`letra-${fam.letra}`} x={px(fam.cx)} y={py(fam.cy) + 4} textAnchor="middle" fontSize={13} fontWeight={800} opacity={sel == null || sel === fam.indice ? 0.55 : 0.15} style={{ fill: colorFam(fam.indice), pointerEvents: "none" }}>
                {fam.letra}
              </text>
            ))}
            {/* Media de cada eje con los equipos del mapa. */}
            {puntos.length > 1 && (
              <g style={{ pointerEvents: "none" }}>
                <line x1={px(mediaX)} x2={px(mediaX)} y1={py(0)} y2={py(100)} strokeWidth={1.2} strokeDasharray="6 4" style={{ stroke: tinta(0.55) }} />
                <line x1={px(0)} x2={px(100)} y1={py(mediaY)} y2={py(mediaY)} strokeWidth={1.2} strokeDasharray="6 4" style={{ stroke: tinta(0.55) }} />
                <text x={px(mediaX) + 4} y={py(100) + 11} fontSize={10} fontWeight={700} className="se-rotulo" style={{ fill: tinta(0.8) }}>
                  media
                </text>
                <text x={px(100) - 2} y={py(mediaY) - 4} textAnchor="end" fontSize={10} fontWeight={700} className="se-rotulo" style={{ fill: tinta(0.8) }}>
                  media
                </text>
              </g>
            )}
            {puntos.map(({ f, x, y }) => {
              const fam = familiaDe.get(f.equipo.clave);
              const color = colorFam(fam);
              const borde = f.equipo.esCastilla ? ORO : tinta(0.95);
              const gris = apagado(f.equipo.clave);
              const hueco = dosGrupos && f.equipo.grupo === 1;
              const prox = esProximo(f, proximo);
              /* «Nombre»: punto y nombre; «Escudo»: el escudo es el punto y sólo el Castilla lleva rótulo; «Ambos»: escudo y nombre. Sin escudo, punto. */
              const url = urlDe(f);
              const sitio = rotuloEn.get(f.equipo.clave);
              const rotulo = sitio ? (
                <text x={sitio.x} y={sitio.y} textAnchor={sitio.ancla} fontSize={11} fontWeight={f.equipo.esCastilla ? 700 : 500} className="se-rotulo" style={{ fill: f.equipo.esCastilla ? ORO : tinta(0.75), pointerEvents: "none" }}>
                  {corto(f.equipo.nombre)}
                </text>
              ) : null;
              const abre = () => onAbre(f.equipo.clave);
              if (url) {
                const t = f.equipo.esCastilla ? 22 : 18;
                return (
                  <g
                    key={f.equipo.clave}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.equipo.nombre}: ${cx.nombre} ${x}, ${cy.nombre} ${y}`}
                    onClick={abre}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        abre();
                      }
                    }}
                    className="cursor-pointer outline-none"
                    opacity={gris ? 0.25 : 1}
                  >
                    <title>{`${f.equipo.nombre} · ${cx.nombre} ${x} · ${cy.nombre} ${y}`}</title>
                    <circle cx={px(x)} cy={py(y)} r={t / 2 + 3} fill="none" strokeWidth={f.equipo.esCastilla || prox ? 3.5 : hueco ? 1.5 : 2} strokeDasharray={hueco && !(f.equipo.esCastilla || prox) ? "3 2" : undefined} style={{ stroke: f.equipo.esCastilla || prox ? borde : color }} />
                    <image href={url} x={px(x) - t / 2} y={py(y) - t / 2} width={t} height={t} preserveAspectRatio="xMidYMid meet" />
                    {rotulo}
                  </g>
                );
              }
              return (
                <g key={f.equipo.clave} opacity={gris ? 0.25 : 1}>
                  <circle
                    cx={px(x)}
                    cy={py(y)}
                    r={f.equipo.esCastilla || prox ? 8 : 6}
                    role="button"
                    tabIndex={0}
                    aria-label={`${f.equipo.nombre}: ${cx.nombre} ${x}, ${cy.nombre} ${y}`}
                    onClick={abre}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        abre();
                      }
                    }}
                    className="cursor-pointer outline-none"
                    strokeWidth={f.equipo.esCastilla || prox ? 3.5 : hueco ? 2 : 1}
                    style={{ fill: hueco ? "var(--rmcf-surface, #11161C)" : mezcla(color, 85), stroke: f.equipo.esCastilla || prox ? borde : hueco ? color : "var(--rmcf-surface, #11161C)" }}
                  >
                    <title>{`${f.equipo.nombre} · ${cx.nombre} ${x} · ${cy.nombre} ${y}`}</title>
                  </circle>
                  {rotulo}
                </g>
              );
            })}
            {/* Etiquetas del Castilla y del próximo rival, con flecha discontinua al punto. */}
            <defs>
              <marker id="se-flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" style={{ fill: tinta(0.7) }} />
              </marker>
            </defs>
            {llamadas.map(({ p, X, Y, bx, by }) => {
              const ax = tope(X, bx, bx + anchoC);
              const ay = tope(Y, by, by + altoC);
              const d = Math.hypot(X - ax, Y - ay) || 1;
              const radio = urlDe(p.f) ? (p.f.equipo.esCastilla ? 11 : 9) + 5 : 11;
              const ex = X - ((X - ax) / d) * radio;
              const ey = Y - ((Y - ay) / d) * radio;
              const esc = escudoDe(p.f.equipo.nombre);
              const c = p.f.equipo.esCastilla ? ORO : tinta(0.85);
              return (
                <g key={`llamada-${p.f.equipo.clave}`} style={{ pointerEvents: "none" }}>
                  {d > radio + 4 && <line x1={ax} y1={ay} x2={ex} y2={ey} strokeWidth={1.3} strokeDasharray="4 3" markerEnd="url(#se-flecha)" style={{ stroke: tinta(0.7) }} />}
                  <rect x={bx} y={by} width={anchoC} height={altoC} rx={7} strokeWidth={2} style={{ fill: "var(--rmcf-surface, #11161C)", stroke: c }} />
                  {esc && <image href={esc} x={bx + 5} y={by + 4} width={18} height={18} preserveAspectRatio="xMidYMid meet" />}
                  {/* 14/12/2026 (jueces, tercera vuelta): sin «X 94 · Y 63» en el dibujo; las dos notas, al pasar el ratón por el punto. */}
                  <text x={bx + (esc ? 28 : 8)} y={by + 17} fontSize={11} fontWeight={700} style={{ fill: c }}>
                    {corto(p.f.equipo.nombre)}
                    {!p.f.equipo.esCastilla ? " · próx." : ""}
                  </text>
                </g>
              );
            })}
            <style>{`.se-rotulo{paint-order:stroke;stroke:var(--rmcf-surface, #11161C);stroke-width:2.5px;stroke-linejoin:round}`}</style>
          </svg>
        )}
        {r != null && (
          <p className="mt-2 text-center text-[11px] tabular-nums text-white/60" title={`Correlación de Pearson r = ${coma2(r)}`}>
            {/* 14/12/2026 (jueces, visual): sin «r» ni «R²» a la vista; la frase, y la cifra al pasar el ratón. */}
            {/* 14/12/2026 (jueces, tercera vuelta): la frase explicada, no «Los dos ejes: suelen ir muy juntos». */}
            <b className="text-white/80">
              {Math.abs(r) < 0.3
                ? `Hacer mucho de ${cx.nombre.toLowerCase()} no dice nada de ${cy.nombre.toLowerCase()}`
                : r > 0
                  ? `El que hace mucho de ${cx.nombre.toLowerCase()} ${r >= 0.6 ? "casi siempre hace" : "suele hacer"} también mucho de ${cy.nombre.toLowerCase()}`
                  : `El que hace mucho de ${cx.nombre.toLowerCase()} suele hacer poco de ${cy.nombre.toLowerCase()}`}
            </b>
            <span className="text-white/45"> ({puntos.length} equipos)</span>
          </p>
        )}
      </div>
      <TablaFamilias
        familias={familias}
        balances={balances}
        balanceLiga={balanceLiga}
        sel={sel}
        onSel={(i) => setElegida(sel === i ? null : i)}
        delProximo={famDelProximo}
        proximoNombre={famProximo?.f.equipo.nombre ?? null}
        queEs={queEs}
        fichaDe={fichaDe}
        onAbre={onAbre}
        colorFam={colorFam}
        hayPartidos={partidosCastilla.length > 0}
      />
      </div>
      <p className="mt-2 text-[11px] text-white/45">
        Cada eje es la nota del comportamiento frente a su grupo (50 = la media del grupo). Arriba a la derecha, los que hacen mucho de las dos cosas. El color y el contorno son la familia de estilo (equipos agrupados por parecido en las dos notas); las rayas discontinuas, la media de cada eje. El Castilla (oro) y el próximo rival llevan borde grueso y su etiqueta.
        {dosGrupos ? " Punto relleno (o escudo suelto): nuestro grupo; aro: el otro." : ""}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  FAMILIAS DE ESTILO: RECUENTO Y CÓMO NOS VA (05/12/2026)            */
/* ------------------------------------------------------------------ */

/** Colores de las familias: se leen en día y en noche y no chocan con el oro del Castilla. */
const COLORES_FAMILIA = ["#4F8FE8", "#14B8A6", "#E8743B", "#A26BE0", "#D6487E"];
const coma2 = (v: number) => v.toFixed(2).replace(".", ",");
/** Formato común (14/12/2026, jueces): un decimal desde 1 y dos sólo por debajo. */
const comaN = (v: number) => (v === 0 ? "0" : v.toFixed(Math.abs(v) >= 1 ? 1 : 2).replace(".", ","));
/** «0 puntos en 2 partidos» (14/12/2026, jueces): mejor que «0,00 puntos por partido». */
const puntosEn = (b: BalanceFamilia) => {
  const p = Math.round((b.puntosPorPartido ?? 0) * b.partidos);
  return `${p} ${p === 1 ? "punto" : "puntos"} en ${b.partidos} ${b.partidos === 1 ? "partido" : "partidos"}`;
};

function TablaFamilias({
  familias,
  balances,
  balanceLiga,
  sel,
  onSel,
  delProximo,
  proximoNombre,
  queEs,
  fichaDe,
  onAbre,
  colorFam,
  hayPartidos,
}: {
  familias: Familia[];
  balances: BalanceFamilia[];
  balanceLiga: BalanceFamilia;
  sel: number | null;
  onSel: (i: number) => void;
  delProximo: number | undefined;
  proximoNombre: string | null;
  queEs: (x: number, y: number) => string;
  fichaDe: Map<string, FichaEquipo>;
  onAbre: (clave: string) => void;
  colorFam: (i: number | undefined) => string;
  hayPartidos: boolean;
}) {
  /* 27/12/2026 (jueces, análisis): «0,33 puntos por partido» salía de 3 partidos; se escribe «1 de 9» y, con menos de 5 partidos, «tendencia». */
  const ppp = (b: BalanceFamilia) => {
    if (b.puntosPorPartido == null) return <span className="text-white/40">no jugado</span>;
    const pts = Math.round(b.puntosPorPartido * b.partidos);
    return (
      <span className="inline-flex flex-col items-end gap-0.5" title={`${comaN(b.puntosPorPartido)} puntos por partido`}>
        <b style={{ color: b.puntosPorPartido >= 2 ? MEJOR : b.puntosPorPartido < 1 ? PEOR : undefined }}>
          {pts} de {b.partidos * 3}
        </b>
        {b.partidos < 5 && <span className="text-[10px] font-normal text-white/45">tendencia</span>}
      </span>
    );
  };
  const dxg = (b: BalanceFamilia) =>
    b.difXg == null ? null : <span style={{ color: b.difXg > 0.05 ? MEJOR : b.difXg < -0.05 ? PEOR : undefined }}>{`${b.difXg > 0 ? "+" : ""}${comaN(b.difXg)}`}</span>;
  if (!familias.length) return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Familias de estilo · cómo nos va</p>
      {(() => {
        /* 14/12/2026 (jueces, visual): la lectura en una frase, con su base. */
        const k = familias.findIndex((fam) => fam.ids.some((id) => fichaDe.get(id)?.equipo.esCastilla));
        const nuestra = k >= 0 ? familias[k] : null;
        if (!nuestra) return null;
        /* 14/12/2026 (jueces, segunda vuelta): sólo los rivales (el Castilla no se cuenta a sí mismo), con nombre y enlace, y cómo nos va contra ellos si se ha jugado. */
        const rivales = nuestra.ids
          .map((id) => fichaDe.get(id))
          .filter((f): f is FichaEquipo => Boolean(f) && !f!.equipo.esCastilla)
          .sort((a, b) => a.equipo.nombre.localeCompare(b.equipo.nombre, "es"));
        const b = balances[k];
        return (
          <p className="mt-1 text-[12px] leading-snug text-white/80">
            Nos parecemos a la familia <b style={{ color: colorFam(nuestra.indice) }}>{nuestra.letra}</b> ({queEs(nuestra.cx, nuestra.cy)})
            {rivales.length > 0 ? (
              <>
                : {rivales.length} {rivales.length === 1 ? "rival" : "rivales"},{" "}
                {rivales.map((f, i) => (
                  <span key={f.equipo.clave}>
                    {i > 0 ? (i === rivales.length - 1 ? " y " : ", ") : ""}
                    <button type="button" onClick={() => onAbre(f.equipo.clave)} className="font-semibold text-white underline decoration-dotted underline-offset-2 hover:text-[color:var(--rmcf-gold-ink,#C8A96B)]">
                      {corto(f.equipo.nombre)}
                    </button>
                  </span>
                ))}
                {b && b.partidos > 0 && b.puntosPorPartido != null ? `; contra ellos, ${puntosEn(b)}` : ""}.
              </>
            ) : (
              <>: el Castilla va solo en ella.</>
            )}
          </p>
        );
      })()}
      <div className="mt-2 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[280px] text-left text-[12px] tabular-nums">
          <thead className="bg-white/[0.04] text-[10px] uppercase tracking-[0.12em] text-white/50">
            <tr>
              <th className="px-2 py-1.5 font-semibold">Familia</th>
              {/* 14/12/2026 (jueces): cabeceras enteras, sin abreviaturas. */}
              <th className="px-2 py-1.5 text-right font-semibold" title="Rivales de la familia en el mapa (sin contar al Castilla)">Equipos</th>
              <th className="px-2 py-1.5 text-right font-semibold" title="Partidos del Castilla contra equipos de la familia">Partidos</th>
              <th className="px-2 py-1.5 text-right font-semibold" title="Puntos del Castilla contra la familia, de los posibles (resultados de Opta)">Puntos</th>
              <th className="px-2 py-1.5 text-right font-semibold normal-case tracking-normal" title="Goles esperados a favor menos en contra del Castilla, por partido">Diferencia de goles esperados</th>
            </tr>
          </thead>
          <tbody>
            {familias.map((fam, i) => {
              const b = balances[i];
              const activa = sel === fam.indice;
              return (
                <tr
                  key={fam.letra}
                  tabIndex={0}
                  aria-pressed={activa}
                  onClick={() => onSel(fam.indice)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSel(fam.indice);
                    }
                  }}
                  className={`cursor-pointer border-t border-white/10 align-top outline-none transition hover:bg-white/[0.05] focus-visible:bg-white/[0.06] ${activa ? "bg-white/[0.07]" : ""} ${sel != null && !activa ? "opacity-50" : ""}`}
                >
                  <td className="px-2 py-1.5">
                    <span className="flex items-center gap-1.5 font-bold text-white">
                      <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorFam(fam.indice) }} />
                      {fam.letra}
                      {delProximo === fam.indice && <span className="rounded-full border border-white/20 px-1.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-white/70">próx. rival</span>}
                    </span>
                    <span className="block text-[10px] leading-tight text-white/45">{queEs(fam.cx, fam.cy)}</span>
                  </td>
                  <td className="px-2 py-1.5 text-right text-white/80">
                    {fam.ids.filter((id) => !fichaDe.get(id)?.equipo.esCastilla).length}
                    {fam.ids.some((id) => fichaDe.get(id)?.equipo.esCastilla) && <span className="block text-[10px] text-[color:var(--rmcf-gold-ink,#C8A96B)]">+ Castilla</span>}
                  </td>
                  <td className="px-2 py-1.5 text-right text-white/70">{b.partidos}</td>
                  <td className="px-2 py-1.5 text-right">{ppp(b)}</td>
                  <td className="px-2 py-1.5 text-right">{dxg(b)}</td>
                </tr>
              );
            })}
            <tr className="border-t border-white/15 bg-white/[0.03] text-white/70">
              <td className="px-2 py-1.5 font-semibold">Todo el mapa</td>
              <td className="px-2 py-1.5 text-right">{familias.reduce((s, f) => s + f.ids.filter((id) => !fichaDe.get(id)?.equipo.esCastilla).length, 0)}</td>
              <td className="px-2 py-1.5 text-right">{balanceLiga.partidos}</td>
              <td className="px-2 py-1.5 text-right">{ppp(balanceLiga)}</td>
              <td className="px-2 py-1.5 text-right">{dxg(balanceLiga)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-white/45">
        {hayPartidos
          ? "Puntos: los partidos del Castilla de esta temporada contra cada familia, con el resultado de Opta («1 de 9» = 1 punto de 9 posibles; tendencia con menos de 5 partidos). Diferencia de goles esperados: los Team Stats de Wyscout, sólo de los partidos que ya tiene. Pincha una familia para resaltarla."
          : "Aún no han llegado los Team Stats de Wyscout del Castilla de esta temporada: el recuento de familias sí vale; los puntos y el xG saldrán con ellos."}
        {proximoNombre && delProximo != null && balances[delProximo]?.puntosPorPartido != null
          ? ` ${proximoNombre} cae en la familia ${familias[delProximo].letra}: ${puntosEn(balances[delProximo])} contra ella (${comaN(balanceLiga.puntosPorPartido ?? 0)} puntos por partido en todo el mapa).`
          : ""}
      </p>
      <ul className="mt-3 space-y-2" aria-label="Equipos por familia">
        {familias.map((fam) => (
          <li key={fam.letra} className={`transition ${sel != null && sel !== fam.indice ? "opacity-35" : ""}`}>
            <span className="text-[10px] font-bold" style={{ color: colorFam(fam.indice) }}>
              {fam.letra}
            </span>
            <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle">
              {fam.ids
                .map((id) => fichaDe.get(id))
                .filter((f): f is FichaEquipo => Boolean(f))
                .sort((a, b) => a.equipo.nombre.localeCompare(b.equipo.nombre, "es"))
                .map((f) => (
                  <button
                    key={f.equipo.clave}
                    type="button"
                    onClick={() => onAbre(f.equipo.clave)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] transition hover:bg-white/[0.08] ${sel === fam.indice ? "text-white" : "text-white/70"} ${f.equipo.esCastilla ? "font-bold" : ""}`}
                    style={{ borderColor: mezcla(colorFam(fam.indice), sel === fam.indice ? 80 : 40), ...(f.equipo.esCastilla ? { color: ORO } : {}) }}
                  >
                    {corto(f.equipo.nombre)}
                  </button>
                ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  FICHA DEL EQUIPO                                                   */
/* ------------------------------------------------------------------ */

function FichaEquipoDialogo({ ficha: f, onClose, proximo = "" }: { ficha: FichaEquipo; onClose: () => void; proximo?: string }) {
  const e = f.equipo;
  const rasgos = rasgosDe(f);
  const enlaces: { href: string; texto: string }[] = [];
  if (e.grupo === 0 && e.nombreWy && f.partidosWy >= 3) enlaces.push({ href: `/data-analisis?area=equipo&equipo=${encodeURIComponent(e.nombreWy)}`, texto: "De un vistazo en DATA" });
  if (e.grupo === 0 && !e.esCastilla) enlaces.push({ href: `/rivals?equipo=${encodeURIComponent(e.nombre)}`, texto: "Su plantilla en Plantillas rivales" });
  /* 14/12/2026 (jueces, visual): con el equipo ya elegido, sus goles y su balón parado (los de nuestro grupo). */
  if (e.grupo === 0 && !e.esCastilla) enlaces.push({ href: `/analisis-goles?vista=campo&equipo=${encodeURIComponent(e.nombre)}`, texto: "Sus goles" });
  if (e.grupo === 0 && !e.esCastilla) enlaces.push({ href: `/scout-rival-abp?equipo=${encodeURIComponent(e.nombre)}`, texto: "Su balón parado" });
  if (e.grupo === 0 && !e.esCastilla && proximo && esProximo(f, proximo)) enlaces.push({ href: `/match-preparation?equipo=${encodeURIComponent(e.nombre)}`, texto: "Plan de partido" });
  if (e.nombreOpta) enlaces.push({ href: `/directo?equipo=${encodeURIComponent(e.nombreOpta)}`, texto: "Sus partidos en la sala" });
  enlaces.push({ href: `/scout-liga?equipo=${encodeURIComponent(e.nombre)}`, texto: "Sus jugadores en el scout" });

  return (
    <Dialog
      title={e.nombre}
      subtitle={[NOMBRE_GRUPO[e.grupo], f.partidosOp ? `${f.partidosOp} partidos en Opta` : "", f.partidosWy ? `${f.partidosWy} en Wyscout` : ""].filter(Boolean).join(" · ")}
      onClose={onClose}
      footer={
        <>
          {enlaces.map((x) => (
            <Link key={x.href} href={x.href} className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-[12px] text-white/75 transition hover:bg-white/[0.06] hover:text-white">
              <ExternalLink size={12} aria-hidden /> {x.texto}
            </Link>
          ))}
        </>
      }
    >
      <div className="flex items-center gap-3">
        <Escudo equipo={e.nombre} tam={44} />
        <div className="min-w-0">
          {rasgos.length > 0 ? (
            <p className="text-sm font-semibold text-white">
              Lo que le define: <span className="text-[#C8A96B]">{rasgos.slice(0, 3).map((r) => r.comportamiento.nombre.toLowerCase()).join(", ")}</span>
            </p>
          ) : (
            <p className="text-sm font-semibold text-white">Un equipo de término medio en su grupo</p>
          )}
          <p className="text-[12px] text-white/55">Nota de cada comportamiento frente a los de su grupo.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="min-w-0">
          <Radar ejes={f.notas.map((n) => ({ nombre: n.comportamiento.nombre, valor: n.nota }))} color={e.esCastilla ? ORO : COMPARADO} />
        </div>
        <div className="min-w-0 space-y-3">
          {[...f.notas]
            .sort((a, b) => b.nota - a.nota)
            .map((n) => (
              <details key={n.comportamiento.clave} className="group rounded-xl border border-white/10 px-3 py-2">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[12px]">
                  <Shield size={12} className="shrink-0 text-white/35" aria-hidden />
                  <span className="w-36 shrink-0 truncate font-medium text-white/80">{n.comportamiento.nombre}</span>
                  <BarraNota valor={n.nota} />
                  <span className="w-12 shrink-0 text-right text-[10px] text-white/45">
                    {n.puesto}.º/{n.de}
                  </span>
                </summary>
                <ul className="mt-2 space-y-1.5">
                  <MotivosEq motivos={n.lecturas} />
                </ul>
              </details>
            ))}
        </div>
      </div>
    </Dialog>
  );
}
