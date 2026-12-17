"use client";

/**
 * LO SUYO QUE HAY QUE PARAR (17/11/2026, ronda 19, jueces de fútbol): la
 * amenaza principal del rival con la cifra que la sostiene, para Scout
 * colectivo («Cómo nos hacen daño», arriba) y el Plan de partido (punto 4 de
 * «Cómo le ganamos»).
 *
 * - Quién le hace el gol: el primero de su reparto del xG en Opta
 *   (`repartoXg`, el mismo bloque «Reparto del xG» del Scout colectivo), con su
 *   parte, su xG y sus minutos.
 * - Por dónde llegan sus centros: la banda que más centra en Wyscout y quién
 *   los carga (`/api/data-analisis?bandas=`, el mismo de «Por dónde ataca»).
 *
 * Cada punto con su orden y los enlaces a la ficha del jugador y a Área del
 * rival. Lo que no tiene dato no sale; sin nada, no se pinta.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useDocsOpta } from "@/hooks/useDocsOpta";
import { traeJson } from "@/lib/hojaCsv";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { nombreDeRival, type FichaNombre } from "@/lib/rivals/nombre-jugador";
import type { PorDondeAtaca } from "@/lib/rivals/por-donde-ataca";
import { repartoXg } from "@/lib/rivals/reparto-xg";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { nombrePropio } from "@/lib/rivals/dano";
import { conTildes } from "@/lib/rivals/tildes";
import { veredictoCentros, type FilaCentros } from "@/lib/rivals/veredicto-centros";
import { BarraBanda, ORO_CP } from "@/components/ui/kit";

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");

export type PuntoAmenaza = {
  clave: "xg" | "centros";
  /** La amenaza, con su cifra. */
  dato: string;
  /** Lo nuestro. */
  orden: string;
  /** El jugador, para su ficha en Scout individual. */
  jugador: string;
  /** La base, en el formato de las tarjetas de /rivals: «1020′ en Opta · 11 partidos» (27/11/2026, ronda 10). */
  base?: string;
  /** 15/12/2026 (jueces): el minigráfico de los centros, cada cifra frente a la mediana del grupo. */
  barras?: { nombre: string; valor: number; mediana: number; unidad: string }[];
};

/** Los dos puntos de su amenaza; vacío mientras carga o si no hay dato. */
export function useAmenazaDelRival(equipo: string, nombres: FichaNombre[] = [], titulares: string[] = []): PuntoAmenaza[] {
  /*
  | 14/12/2026 (2.ª vuelta, fútbol): con su once probable (`titulares`, nombres
  | de la hoja o de Wyscout), el bloque de centros sólo nombra a un titular: si
  | el que más centra de esa banda no está en el once, se nombra al titular que
  | más centra por ahí (10 % o más de sus centros) y, si ninguno llega, la banda.
  */
  const firmaTitulares = JSON.stringify([...new Set(titulares.filter(Boolean))].sort());
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.jugadoresPartidos);
  const [tEquipos, tJugPartidos] = docs;
  const [bandas, setBandas] = useState<{ equipo: string; datos: PorDondeAtaca | null }>({ equipo: "", datos: null });

  useEffect(() => {
    if (!equipo) return;

    let cancelado = false;

    traeJson<{ ok?: boolean } & Partial<PorDondeAtaca>>(`/api/data-analisis?bandas=${encodeURIComponent(equipo)}`)
      .then((r) => {
        if (!cancelado) setBandas({ equipo, datos: r?.ok && Array.isArray(r.bandas) && r.total ? (r as PorDondeAtaca) : null });
      })
      .catch(() => {
        if (!cancelado) setBandas({ equipo, datos: null });
      });

    return () => {
      cancelado = true;
    };
  }, [equipo]);

  /*
  | El veredicto de centros de Área del rival (27/11/2026, ronda 10, fútbol):
  | la misma petición que esa pantalla (misma caché de `traeJson`) y la misma
  | regla (`lib/rivals/veredicto-centros.ts`). Si centra poco, la orden ya no
  | es «cerrar el carril antes del centro» sino no dejar el pase interior.
  */
  const [centrosLiga, setCentrosLiga] = useState<{ equipo: string; filas: FilaCentros[] }>({ equipo: "", filas: [] });

  useEffect(() => {
    if (!equipo) return;

    let cancelado = false;

    traeJson<{ ok?: boolean; aspectos?: { filas?: FilaCentros[] }[] }>(`/api/data-analisis?abpRival=${encodeURIComponent(equipo)}&ambito=area&v=7`)
      .then((r) => {
        if (!cancelado) setCentrosLiga({ equipo, filas: r?.ok && Array.isArray(r.aspectos) ? r.aspectos.flatMap((a) => a.filas ?? []) : [] });
      })
      .catch(() => {
        if (!cancelado) setCentrosLiga({ equipo, filas: [] });
      });

    return () => {
      cancelado = true;
    };
  }, [equipo]);

  /* Sin nombres de fuera (el Plan), los de su plantilla de la hoja: «Flakus», no «David Flakus Bosilj». */
  const [deLaHoja, setDeLaHoja] = useState<{ equipo: string; nombres: FichaNombre[] }>({ equipo: "", nombres: [] });
  const sinNombres = nombres.length === 0;

  useEffect(() => {
    if (!equipo || !sinNombres) return;

    let cancelado = false;

    traeJson<Record<string, unknown>[]>("/api/rivals?action=rivalesPlantillas")
      .then((filas) => {
        if (cancelado || !Array.isArray(filas)) return;

        setDeLaHoja({
          equipo,
          nombres: filas
            .filter((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipo))
            /* Con el nombre completo (JUGADOR), para casar «M. Sanhaji» de Wyscout con «Moha» (30/11/2026). */
            .map((f) => ({
              nombre: conTildes(nombrePropio(String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim())),
              completo: String(f.JUGADOR ?? "").trim(),
            }))
            .filter((f) => f.nombre),
        });
      })
      .catch(() => undefined);

    return () => {
      cancelado = true;
    };
  }, [equipo, sinNombres]);

  const firmaNombres = JSON.stringify(sinNombres ? (deLaHoja.equipo === equipo ? deLaHoja.nombres : []) : nombres);

  return useMemo(() => {
    const puntos: PuntoAmenaza[] = [];
    const lista = JSON.parse(firmaNombres) as FichaNombre[];
    const conNombre = (j: string) => nombreDeRival(j, lista);
    const titu = JSON.parse(firmaTitulares) as string[];
    const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const enElOnce = new Set(titu.flatMap((t) => [normal(t), normal(conNombre(t))]));
    /*
    | 14/12/2026 (3.ª vuelta, fútbol): sin su once probable (`titu` vacío) dejaba
    | pasar a cualquiera y salía «Cerrar a Víctor García», que no es titular.
    | Sin once no se nombra a nadie: la orden va a la banda.
    */
    const esTitular = (j: string) => titu.length > 0 && (enElOnce.has(normal(j)) || enElOnce.has(normal(conNombre(j))));

    if (tEquipos && tJugPartidos) {
      const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
      const id = casaEquipo(equipo, equipos);
      const reparto = id && id !== CASTILLA_OPTA ? repartoXg(aObjetos(tJugPartidos), id) : null;
      const primero = reparto?.jugadores[0];

      /* Sólo si de verdad concentra: con un 12 % no hay «su hombre» que marcar. */
      if (reparto && primero && primero.pct >= 18 && primero.minutos >= 270) {
        const nombre = conNombre(primero.jugador);
        /* Los partidos que jugó, de la misma tabla (jugador × partido con minutos). */
        const partidos = aObjetos(tJugPartidos).filter((f) => String(f.teamId ?? "") === id && String(f.playerId ?? "") === primero.playerId && Number(f.Min ?? 0) > 0).length;

        puntos.push({
          clave: "xg",
          /* 19/11/2026 (fútbol): «el % de su xG» parecía el del jugador; es el del equipo. */
          dato: `${nombre} hace el ${Math.round(primero.pct)} % de los goles esperados (xG) de ${equipo} (${coma(primero.xg)} en ${Math.round(primero.minutos)}′${primero.xg90 != null ? `, ${coma(primero.xg90)} por 90′` : ""}; Opta, ${reparto.sinPenaltis ? "sin penaltis" : "con penaltis"})`,
          orden: `marcar a ${nombre} en el área: vigilancia al hombre en el centro y en el segundo palo`,
          jugador: nombre,
          base: `${Math.round(primero.minutos)}′ en Opta${partidos > 0 ? ` · ${partidos} ${partidos === 1 ? "partido" : "partidos"}` : ""}`,
        });
      }
    }

    const datos = bandas.equipo === equipo ? bandas.datos : null;
    const totalCentros = datos?.total.centros ?? 0;

    if (datos && totalCentros >= 20) {
      const porFuera = datos.bandas.filter((b) => b.banda !== "centro").sort((a, b) => b.acciones.centros - a.acciones.centros);
      const banda = porFuera[0];
      const parte = banda ? Math.round((100 * banda.acciones.centros) / totalCentros) : 0;
      const liderTemporada = banda?.lider.centros ?? null;
      /* El que centra de esa banda, pero del once probable (si se sabe). */
      const lider =
        liderTemporada && esTitular(liderTemporada.jugador)
          ? liderTemporada
          : (banda?.centros ?? []).find((c) => esTitular(c.jugador) && (100 * c.acciones) / Math.max(1, totalCentros) >= 10) ?? null;
      const conTitulares = titu.length > 0;

      if (banda && parte >= 50) {
        const nombre = lider ? conNombre(lider.jugador) : "";
        const suParte = lider ? Math.round((100 * lider.acciones) / totalCentros) : 0;
        const veredicto = centrosLiga.equipo === equipo ? veredictoCentros(centrosLiga.filas) : null;
        /*
        | 27/11/2026 (ronda 11, fútbol): «Cerrar a Juan Duran» cuando él pone el
        | 11 % de los centros y el equipo centra poco: la orden no la sostenía el
        | dato. Si centra poco, se nombra a quien carga ESA banda con balón (el
        | que más parte tiene de sus acciones progresivas o de sus regates, de
        | «Por dónde ataca»), el mismo en Plantillas, Scout colectivo y el Plan.
        */
        const lideres = banda.lider;
        const totales = datos.total;
        const carga = (() => {
          if (!veredicto || veredicto.muchos) return null;
          const opciones = (["progresivas", "regates"] as const)
            .map((tipo) => {
              const quien = lideres[tipo];
              const total = totales[tipo] ?? 0;
              return quien && total > 0 && esTitular(quien.jugador) ? { tipo, jugador: quien.jugador, parte: Math.round((100 * quien.acciones) / total) } : null;
            })
            .filter((x): x is NonNullable<typeof x> => x !== null && x.parte >= 10)
            .sort((a, b) => b.parte - a.parte);
          return opciones[0] ?? null;
        })();
        const quienCarga = carga ? conNombre(carga.jugador) : "";

        /*
        | 17/11/2026 (ronda 20, fútbol): «207» aquí y «208» en Área; éste es la
        | suma de sus jugadores. 27/11/2026 (ronda 10): la salvedad del redondeo
        | va en «Cómo se cuenta», no en la tarjeta; y la frase abre con el
        | veredicto de Área del rival, el mismo en las cuatro pantallas.
        */
        puntos.push({
          clave: "centros",
          dato: veredicto
            ? carga && quienCarga
              ? `${veredicto.frase}; lo que centra, el ${parte} % por la ${banda.banda}, pero esa banda la carga ${quienCarga} con balón: el ${carga.parte} % de sus ${carga.tipo === "progresivas" ? "acciones progresivas" : "regates"} (Wyscout, temporada)`
              : nombre
                ? `${veredicto.frase}; lo que centra, el ${parte} % por la ${banda.banda}, y ${nombre}${conTitulares ? " (titular en su once probable)" : ""} pone el ${suParte} % (Wyscout, temporada)`
                : `${veredicto.frase}; lo que centra, el ${parte} % por la ${banda.banda}, repartido: ningún titular de su once probable pone el 10 % (Wyscout, temporada)`
            : nombre
              ? `Centra sobre todo por la ${banda.banda}: ${parte} % de los ${totalCentros} centros de sus jugadores; ${nombre}${conTitulares ? " (titular en su once probable)" : ""}, el ${suParte} % (Wyscout, temporada)`
              : `Centra sobre todo por la ${banda.banda}: ${parte} % de los ${totalCentros} centros de sus jugadores, repartido entre varios (Wyscout, temporada)`,
          orden:
            veredicto && !veredicto.muchos
              ? quienCarga
                ? `cerrar a ${quienCarga} por la ${banda.banda} sin dejar el pase interior: su peligro llega conduciendo y con pase hacia dentro, no con el centro`
                : `cerrar la ${banda.banda} sin dejar el pase interior: su peligro no llega con el centro`
              : nombre
                ? `cerrar a ${nombre} por la ${banda.banda} antes del centro y defender el área con la línea ya hecha`
                : `cerrar la ${banda.banda} antes del centro y defender el área con la línea ya hecha`,
          jugador: veredicto && !veredicto.muchos && quienCarga ? quienCarga : nombre,
          barras: veredicto
            ? centrosLiga.filas
                .filter((f) => (f.nombre === "Centros laterales" || f.nombre === "Centros precisos %") && Number.isFinite(f.valor) && Number.isFinite(f.mediana))
                .map((f) => ({ nombre: f.nombre === "Centros laterales" ? "Centros por partido" : "Acierto del centro", valor: f.valor, mediana: f.mediana, unidad: f.nombre === "Centros precisos %" ? "%" : "" }))
            : undefined,
          /* 15/12/2026 (jueces, fútbol): la base, el total del equipo que lee el veredicto (241), no la suma de sus jugadores (240). */
          base: veredicto?.centros
            ? `${veredicto.centros} centros${veredicto.partidos ? ` · ${veredicto.partidos} partidos` : ""} (Wyscout); el reparto por banda, de los ${totalCentros} con jugador identificado`
            : `${totalCentros} centros en Wyscout${veredicto?.partidos ? ` · ${veredicto.partidos} partidos` : ""}`,
        });
      }
    }

    return puntos;
  }, [tEquipos, tJugPartidos, bandas, equipo, firmaNombres, centrosLiga, firmaTitulares]);
}

/** Los enlaces de un punto: su ficha en Scout individual y, en los centros, Área del rival. */
export function EnlacesAmenaza({ punto, equipo, rivalId = "" }: { punto: PuntoAmenaza; equipo: string; rivalId?: string }) {
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold">
      {punto.jugador && (
      <Link
        href={`/scout-rival-individual?${new URLSearchParams({ equipo, jugador: punto.jugador }).toString()}`}
        className="hover:underline"
        style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
      >
        Su ficha y sus cortes ›
      </Link>
      )}
      {punto.clave === "centros" && (
        <Link href={conRivalEnUrl("/scout-rival-area", { equipo, id: rivalId })} className="hover:underline" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>
          Sus centros ›
        </Link>
      )}
    </span>
  );
}

/** Como sección (Scout colectivo): «Cómo nos hacen daño · lo que dicen los datos». */
export function AmenazaDelRival({ equipo, rivalId = "", nombres = [], titulares = [] }: { equipo: string; rivalId?: string; nombres?: string[]; titulares?: string[] }) {
  const puntos = useAmenazaDelRival(equipo, nombres, titulares);

  if (!puntos.length) return null;

  return (
    <section aria-label="Cómo nos hacen daño, en datos" className="mb-6 rounded-2xl border border-rose-400/25 bg-rose-400/[0.05] px-5 py-4">
      <p className="flex flex-wrap items-baseline gap-x-2 text-base font-bold text-rose-300">
        Cómo nos hacen daño
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/60">dato · Opta y Wyscout, temporada</span>
      </p>
      <ul className="mt-2 grid gap-3 md:grid-cols-2">
        {puntos.map((p) => (
          <li key={p.clave} className="min-w-0">
            <p className="text-sm leading-6 text-white/85">{p.dato}.</p>
            {p.base && <p className="text-[12px] tabular-nums text-white/55">Base: {p.base}</p>}
            <p className="mt-0.5 text-sm leading-6 text-white/85">
              <b className="font-semibold text-rose-300">Qué hacemos:</b> {p.orden.charAt(0).toUpperCase() + p.orden.slice(1)}.
            </p>
            <EnlacesAmenaza punto={p} equipo={equipo} rivalId={rivalId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default AmenazaDelRival;

/*
| LAS CIFRAS DE LA AMENAZA, DIBUJADAS (17/12/2026, 2.ª vuelta del estilo común,
| fútbol y análisis): «Cómo nos hacen daño» era un párrafo de 4 líneas. Cada
| cifra (centros por partido, acierto del centro) en una barra frente a la
| mediana del grupo (la raya; la banda sombreada, ±20 %), con la cifra en mono.
*/
export function BarrasAmenaza({ barras }: { barras: NonNullable<PuntoAmenaza["barras"]> }) {
  return (
    <ul className="mt-1.5 space-y-2">
      {barras.map((b) => {
        const pct = b.mediana > 0 ? (b.valor / b.mediana) * 100 : null;

        return (
          <li key={b.nombre} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="text-white/70">{b.nombre}</span>
              <span className="font-mono tabular-nums">
                <b className="text-[15px] text-white">
                  {coma(b.valor, 1)}
                  {b.unidad === "%" ? " %" : ""}
                </b>
                <span className="ml-1.5 text-[11px] text-white/55">
                  mediana {coma(b.mediana, 1)}
                  {b.unidad === "%" ? " %" : ""}
                </span>
              </span>
            </div>
            <div className="mt-1">
              <BarraBanda pct={pct} color={ORO_CP} titulo={`${b.nombre}: ${coma(b.valor, 1)} frente a la mediana del grupo ${coma(b.mediana, 1)} (la raya)`} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** «Centra por la derecha: 16,1 por partido (mediana 14,9)» o «Sergi Enrich: el 34 % de su xG»; vacío si no se sabe decir en una línea. */
export function titularDeAmenaza(p: PuntoAmenaza): string {
  const barra = p.barras?.[0];
  const banda = /por la (izquierda|derecha)/.exec(p.dato)?.[1];

  if (p.clave === "centros" && barra) return `${banda ? `Centra por la ${banda}` : "Su vía es el centro"}: ${coma(barra.valor, 1)} ${barra.nombre.toLowerCase()} (mediana ${coma(barra.mediana, 1)})`;

  const xg = /hace el (\d+) %/.exec(p.dato)?.[1];

  if (p.clave === "xg" && xg && p.jugador) return `Su gol pasa por ${p.jugador}: el ${xg} % de su xG`;

  return "";
}
