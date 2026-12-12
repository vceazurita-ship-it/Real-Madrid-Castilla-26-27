"use client";

/**
 * ¿SU 9 BAJA A RECIBIR? (12/12/2026, idea de X). En el duelo de nuestros
 * centrales contra su delantero: la altura media de sus toques, la parte
 * que toca fuera del último tercio frente a los 9 de la liga y los dos
 * compañeros que más reciben en el área o al espacio en los 10 s siguientes
 * a una bajada suya. Sirve para decidir si el central le sigue cuando baja o
 * pasa la marca, y a quién vigila el otro central.
 *
 * Datos: `opta:directo:archivo` y `opta:directo:<partido>` de sus últimos
 * partidos, por `useDocsOpta` (los mismos que el carril del extremo). Las
 * cuentas, en `lib/duelos-nueve.ts`. Nada se pide hasta que asoma; sin dato
 * no se pinta, salvo si se llega por el enlace de la idea (una línea).
 */

import { useMemo, type ReactNode } from "react";

import { COMPARADO, tinta } from "@/components/data/graficas";
import { cortoDeOpta } from "@/components/duelos/segunda-jugada";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, PUESTO_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import type { JugadorDuelo } from "@/lib/duelos";
import { ESPACIO_X, MAX_PARTIDOS, metros, nueveQueBaja, ULTIMO_TERCIO, VENTANA_S } from "@/lib/duelos-nueve";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };

const NARANJA = "#D95F02";
const pct = (v: number) => `${Math.round(v * 100)} %`;
const m = (x: number) => `${Math.round(metros(x))} m`;
const corto = (j: JugadorDuelo) => j.corto ?? j.nombre.split(/\s+/).slice(-1)[0];

type Props = {
  equipo: string;
  nueve: JugadorDuelo;
  /** Nuestros dos centrales del once (el primero, el que le marca). */
  centrales: JugadorDuelo[];
  /** Nombres cortos de su once, para escribir a los de Opta. */
  suyos: string[];
  /** El id de «Ver lo nuevo», si esta tarjeta lo lleva. */
  ancla?: string;
};

export function NueveQueBaja(props: Props) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} id={props.ancla} className="min-w-0 scroll-mt-48">
      {abierto && <Indice {...props} />}
    </div>
  );
}

function SinDato({ ancla, children }: { ancla?: string; children: ReactNode }) {
  if (!ancla || !anclaPedida(ancla)) return null;
  return <p className="mt-3 rounded-lg border border-dashed border-white/15 px-2.5 py-1.5 text-xs text-white/55">{children}</p>;
}

function Indice(props: Props) {
  const { docs } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const rival = useMemo(() => {
    if (!tEquipos) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(props.equipo, equipos);
    if (!id || id === CASTILLA_OPTA) return null;
    return { id, nombre: equipos.find((e) => e.teamId === id)?.equipo || props.equipo };
  }, [tEquipos, props.equipo]);

  const ids = useMemo(() => {
    if (!rival || !Array.isArray(archivo?.partidos)) return [];
    return archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre) && terminado(p))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
      .slice(0, MAX_PARTIDOS)
      .map((p) => String(p.partido));
  }, [rival, archivo]);

  if (!rival || !ids.length) {
    return (
      <SinDato ancla={props.ancla}>
        ¿Su 9 baja a recibir? · {tEquipos && archivo ? `No hay partidos de ${props.equipo} en el directo de Opta: sin ellos no se mide.` : "Cargando el directo de Opta…"}
      </SinDato>
    );
  }
  return <Bloque {...props} teamId={rival.id} ids={ids} />;
}

function Bloque({ equipo, nueve, centrales, suyos, ancla, teamId, ids }: Props & { teamId: string; ids: string[] }) {
  const { docs } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const cargados = docs.filter(Boolean).length;

  const datos = useMemo(() => {
    const partidos = docs
      .map((d, i) => (d ? { partido: ids[i], eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
      .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
    return partidos.length ? nueveQueBaja(partidos, teamId, [nueve.nombre, nueve.wyscout?.jugador ?? ""]) : null;
  }, [docs, ids, teamId, nueve]);

  if (!datos) {
    return (
      <SinDato ancla={ancla}>
        ¿Su 9 baja a recibir? ·{" "}
        {cargados < ids.length
          ? "Cargando sus partidos de Opta…"
          : `${corto(nueve)} no tiene en Opta toques suficientes como titular en los últimos partidos de ${equipo}: no se mide.`}
      </SinDato>
    );
  }

  const quien = corto(nueve);
  const marca = centrales[0] ? corto(centrales[0]) : "el central que le marca";
  const otro = centrales[1] ? corto(centrales[1]) : "el otro central";
  const color = datos.baja ? NARANJA : COMPARADO;
  const ref = datos.referencia;
  const nombre = (n: string) => cortoDeOpta(n, suyos);
  const puesto = (p: string) => (PUESTO_OPTA[p] ?? "").toLowerCase();
  const [primero, segundo] = datos.atacantes;

  /* La franja: 0-105 m desde su portería; el último tercio sombreado. */
  const izq = (x: number) => `${Math.max(0, Math.min(100, x))}%`;

  return (
    <div className="mt-3 rounded-xl border p-3" style={{ borderColor: `${color}66`, background: `${color}10` }} onClick={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[12px] font-semibold text-white/80">¿Su 9 baja a recibir? · altura de sus toques y quién ataca el hueco</p>
        <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `${color}22`, color }}>
          {datos.baja ? "Baja a coser" : "Se queda arriba"}
        </span>
      </div>

      <p className="fuente-club mt-1.5 text-[22px] font-bold uppercase leading-tight text-white sm:text-[26px]">
        {quien}: <span style={{ color }}>{pct(datos.fuera)}</span> de sus toques, fuera del último tercio
      </p>
      {ref && (
        <p className="mt-0.5 text-xs text-white/60">
          Los {ref.n} 9 de la liga en esos partidos: <b className="tabular-nums text-white/80">{pct(ref.medianaFuera)}</b> (mediana) · percentil{" "}
          <b className="tabular-nums" style={{ color }}>{ref.percentil}</b> (alto = baja más)
        </p>
      )}

      {/* Altura media en el largo del campo: la suya y la de los 9 de la liga. */}
      <div className="relative mt-3 h-8 w-full overflow-hidden rounded-md" style={{ background: tinta(0.06) }} role="img" aria-label={`Altura media de sus toques: ${m(datos.alturaX)} desde su portería${ref ? `; mediana de los 9 de la liga: ${m(ref.medianaX)}` : ""}`}>
        <div className="absolute inset-y-0 right-0" style={{ left: izq(ULTIMO_TERCIO), background: tinta(0.07) }} />
        <span className="absolute inset-y-0 w-px" style={{ left: "50%", background: tinta(0.25) }} aria-hidden />
        <span className="absolute inset-y-0 w-px" style={{ left: izq(ULTIMO_TERCIO), background: tinta(0.35) }} aria-hidden />
        {ref && <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: izq(ref.medianaX), borderColor: tinta(0.6), background: "transparent" }} title={`Mediana de los 9: ${m(ref.medianaX)}`} />}
        <span className="idea-aparece absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: izq(datos.alturaX), background: color }} title={`${quien}: ${m(datos.alturaX)}`} />
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-white/45">
        <span>Su portería</span>
        <span>Último tercio →</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
          {quien} <b className="tabular-nums text-white/80">a {m(datos.alturaX)}</b> de su portería
        </span>
        {ref && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: tinta(0.6) }} />
            Los 9 de la liga <b className="tabular-nums text-white/80">a {m(ref.medianaX)}</b>
          </span>
        )}
      </div>

      {/* Quién ataca el hueco cuando baja. */}
      <div className="mt-3 border-t border-white/[0.08] pt-2">
        <p className="text-[12px] font-semibold text-white/75">Cuando baja, quién ataca el hueco <span className="font-normal text-white/45">({datos.bajadas} bajadas)</span></p>
        {datos.atacantes.length ? (
          <ul className="mt-1.5 space-y-1">
            {datos.atacantes.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
                <span className="min-w-0 truncate">
                  <b className="text-white/90">{nombre(a.nombre)}</b>
                  {puesto(a.puesto) && <span className="text-white/45"> · {puesto(a.puesto)}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-white/60">
                  {a.veces} {a.veces === 1 ? "vez" : "veces"} ({pct(a.veces / Math.max(1, datos.bajadas))}) · {a.enArea} en el área · {a.alEspacio} al espacio
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-white/55">Tras sus bajadas nadie de {equipo} recibe en el área ni al espacio en los {VENTANA_S} s siguientes.</p>
        )}
      </div>

      <p className="mt-2 text-xs leading-relaxed text-white/70">
        {datos.baja ? (
          <>
            Baja a recibir más que los 9 de la liga: si {marca} le sigue hasta el medio, deja la espalda.{" "}
            {primero ? (
              <>
                Quien aprovecha ese hueco es <b className="text-white/90">{nombre(primero.nombre)}</b>
                {segundo ? <> y después {nombre(segundo.nombre)}</> : null}: {otro} lo tiene vigilado antes de que arranque.
              </>
            ) : (
              <>{marca} puede pasar la marca al medio y quedarse con la línea.</>
            )}
          </>
        ) : (
          <>
            Toca sobre todo arriba: el duelo es de {marca} con él dentro del último tercio, sin salir a buscarle lejos.
            {primero ? (
              <>
                {" "}Cuando baja, el hueco lo ataca <b className="text-white/90">{nombre(primero.nombre)}</b>: lo vigila {otro}.
              </>
            ) : null}
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-white/45">
        Opta, {datos.toques} toques en {datos.partidos} {datos.partidos === 1 ? "partido" : "partidos"} como titular. Último tercio: a partir de {m(ULTIMO_TERCIO)}. Bajada = toque por detrás de su altura media; se cuentan los {VENTANA_S} s siguientes:
        un compañero que toca en el área o recibe un pase al espacio (acaba en el último tercio y avanza {m(ESPACIO_X)} o más), una vez por bajada.
        {ref ? ` Los 9 de la liga: delanteros centro titulares de sus rivales en esos partidos.` : ""}
      </p>
    </div>
  );
}
