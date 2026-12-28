"use client";

/**
 * EL PARTIDO DEL CASTILLA CRUZADO (28/11/2026). El analista: «en los partidos
 * del Castilla debe estar cruzado con la información de plan de partido y
 * duelos y tendencia y comportamientos de partidos previos para facilitar
 * sacar conclusiones».
 *
 * - EnUnaMirada: lo que más pesa de los tres cruces (plan, duelos, tendencia),
 *   arriba, en frases cortas para el banquillo.
 * - DuelosVivo: cada duelo de /duelos (con sus nombres y lo previsto) medido
 *   en su zona del campo contra lo esperado a este minuto.
 * - Tendencia: lo de hoy contra lo habitual de cada uno y lo que suele
 *   conceder el otro, y las llegadas al último cuarto por tramos de 15′.
 * - DominioEsteril (12/12/2026, idea de X): por tramos de 15′, quién tiene
 *   mucho balón y no entra al área (lib/sala/esteril.ts).
 *
 * Las cuentas, en lib/sala/historial.ts; la carga, en ./useContexto.ts.
 */

import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import Link from "next/link";
import { useState } from "react";

import { InfoTip } from "@/components/ui/kit";
import { NombreEquipo, Panel, S, useEscudoSala, type EnlaceJugador } from "@/components/sala/piezas";
import type { DuelosInforme, VeredictoDuelo } from "@/lib/informe-partido/modelo";
import { DUELOS } from "@/lib/duelos";
import { ZONA_DUELO, alMinuto, duelosEnVivo, enElDuelo, huella, type DueloVivo, type EnCampo, type Habitual, type Huella } from "@/lib/sala/historial";
import { alDia, nombreEquipoCorto, relojEn, type Lado, type Partido } from "@/lib/sala/modelo";
import { BLOQUES } from "@/lib/sala/pases";
import { ESTERIL_POSESION, EVENTO_PASES_TRAMO, dominioEsteril, mediaPorTramo, type PasesTramo } from "@/lib/sala/esteril";
import type { Cruce } from "@/lib/sala/rumbo";

const uno = (x: number) => x.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const pc = (x: number) => `${Math.round(x * 100)} %`;
const BIEN = S.favor, MAL = S.aviso;

/**
 * 07/12/2026 (jueces): `texto` es la frase corta con su cifra (la única en el
 * móvil); `detalle`, la base, que en escritorio va detrás en pequeño.
 */
export type Conclusion = {
  de: "Plan" | "Duelo" | "Tendencia";
  texto: string;
  detalle?: string;
  tono: "bien" | "mal";
  ancla: string;
  /** 11/12/2026 (fútbol): la orden que sale de la conclusión («→ ayuda del interior al lateral»). */
  orden?: string;
  /** 14/12/2026 (análisis): con menos de 15 acciones, tendencia: en gris, sin color de alarma. */
  poca?: boolean;
  /** 14/12/2026 (marketing): la base («media de sus 5 últimos partidos de Opta»), que se dice una vez en el panel. */
  base?: string;
  /** 14/12/2026 (3.ª vuelta, análisis y marketing): los jugadores que cita (para su ficha y su seguimiento). */
  jugadores?: { lado: Lado; nombre: string; /** Lo que se pinta (con dorsal si el apellido se repite). */ rotulo?: string; /** 28/12/2026: acabado y con relevo, los minutos que jugó ese duelo. */ minutos?: number }[];
  /** Habla de ellos (su ataque o su tendencia): lleva a sus goles en vídeo. */
  deEllos?: boolean;
  /**
   * 28/12/2026 (marketing y análisis): la cifra de la tarjeta, hoy frente a lo esperado (una sola
   * referencia), para la barra pequeña con las dos cifras en grande. `nota`: lo que antes iba
   * en la línea («suele», «concede»), ahora al ⓘ de la tarjeta.
   */
  /* 28/12/2026 (los tres jueces): `que` es la unidad que se cuenta («pases buenos y regates en el último tercio por nuestra derecha»); `titulo`, el nombre del duelo, que va al ⓘ. */
  medida?: { que: string; titulo?: string; hoy: number; esperado: number; pct?: boolean; nota?: string; /** 4.ª ronda: la base de un % («189 de 290»). */ base?: string };
};

/** 28/12/2026 (análisis y marketing): «contra», no «vs», en lo que se lee. */
const contra = (x: string) => x.replace(/\s+vs\.?\s+/gi, " contra ");

/**
 * La unidad de un duelo (28/12/2026, los tres jueces: «12 hoy frente a 37,3 esperados» no decía 12 qué):
 * la misma frase que usa `d.v.texto` (ZONA_DUELO de lib/sala/historial.ts). En el medio, la cifra es un %.
 */
const unidadDuelo = (clave: string) => {
  const q = ZONA_DUELO[clave]?.que ?? "";
  return clave === "medio" ? `de los ${q}, nuestros` : q;
};

/** Menos acciones que esto en un duelo de zona: tendencia. */
const POCAS_ACCIONES = 15;

/*
| LA ORDEN DE CADA DUELO (11/12/2026, juez de fútbol: «cada línea empieza por la
| conclusión y la orden, y la cifra con su base va detrás»). Lo que se le dice al
| jugador cuando el duelo va mal; si va bien, se sigue por ahí.
*/
const ORDEN_DUELO: Record<string, { mal: [string, string]; bien: [string, string] }> = {
  "lati-band": { mal: ["Nos atacan por nuestra izquierda", "ayuda del interior al lateral izquierdo"], bien: ["Les tapamos nuestra izquierda", "mantener las ayudas en esa banda"] },
  "latd-bani": { mal: ["Nos atacan por nuestra derecha", "ayuda del interior al lateral derecho"], bien: ["Les tapamos nuestra derecha", "mantener las ayudas en esa banda"] },
  "cen-del": { mal: ["Llegan a nuestra área más de lo normal", "cerrar el centro antes de que salga y centrales juntos"], bien: ["No nos llegan al área", "mantener la altura de la línea"] },
  "piv-media": { mal: ["Reciben entre nuestras líneas", "pivote más cerca de los centrales"], bien: ["No reciben entre nuestras líneas", "mantener al pivote cerca de los centrales"] },
  medio: { mal: ["Nos ganan el centro del campo", "más apoyos cerca del balón y vigilar el rechace"], bien: ["Mandamos en el centro del campo", "seguir jugando por dentro"] },
  "media-piv": { mal: ["No recibimos entre sus líneas", "mediapunta más cerca del pivote para girarse"], bien: ["Recibimos entre sus líneas", "seguir buscando al mediapunta"] },
  "band-lati": { mal: ["No ganamos nuestra banda derecha", "doblaje del lateral derecho"], bien: ["Ganamos nuestra banda derecha", "seguir cargando ese lado"] },
  "bani-latd": { mal: ["No ganamos nuestra banda izquierda", "doblaje del lateral izquierdo"], bien: ["Ganamos nuestra banda izquierda", "seguir cargando ese lado"] },
  "del-cen": { mal: ["No llegamos a su área", "más gente dentro en cada centro"], bien: ["Llegamos a su área", "seguir metiendo balones al área"] },
};

/*
| LA ORDEN DE SEMANA (28/12/2026, juez de análisis: «acabado el partido, órdenes de
| semana, no “seguir metiendo balones al área”»). Misma clave y tono que las de juego.
*/
const SEMANA_DUELO: Record<string, { mal: string; bien: string }> = {
  "lati-band": { mal: "trabajar las ayudas del interior al lateral izquierdo (2 contra 1 en banda)", bien: "mantener en la semana las ayudas en esa banda" },
  "latd-bani": { mal: "trabajar las ayudas del interior al lateral derecho (2 contra 1 en banda)", bien: "mantener en la semana las ayudas en esa banda" },
  "cen-del": { mal: "trabajar el cierre del centro antes de que salga y los centrales juntos", bien: "mantener en la semana la altura de la línea" },
  "piv-media": { mal: "trabajar la distancia del pivote a los centrales", bien: "mantener al pivote cerca de los centrales" },
  medio: { mal: "trabajar los apoyos cerca del balón y la vigilancia del rechace", bien: "seguir trabajando el juego por dentro" },
  "media-piv": { mal: "trabajar la recepción del mediapunta a la espalda del pivote rival para girarse", bien: "seguir buscando al mediapunta entre líneas" },
  "band-lati": { mal: "trabajar el doblaje del lateral derecho", bien: "repetir en la semana la carga por esa banda" },
  "bani-latd": { mal: "trabajar el doblaje del lateral izquierdo", bien: "repetir en la semana la carga por esa banda" },
  "del-cen": { mal: "trabajar la ocupación del área en cada centro: más gente dentro", bien: "repetir en la semana las llegadas al área: centro y segunda línea" },
};
const SEMANA_TENDENCIA: Record<string, Record<"nos" | "riv", { mal: string; bien: string }>> = {
  pase: { nos: { mal: "trabajar la salida con apoyos cerca y un toque más de seguridad", bien: "mantener la circulación" }, riv: { mal: "trabajar la presión al receptor", bien: "mantener la presión al pase" } },
  prog: { nos: { mal: "trabajar el pase vertical del pivote antes del tercer toque", bien: "seguir trabajando el pase vertical" }, riv: { mal: "trabajar el cierre de las líneas de pase por dentro", bien: "mantener las líneas juntas" } },
  cuarto: { nos: { mal: "trabajar desmarques a la espalda de los laterales", bien: "repetir en la semana las llegadas al último cuarto" }, riv: { mal: "trabajar el bloque junto y las vigilancias arriba", bien: "mantener la altura del bloque" } },
  sec: { nos: { mal: "trabajar las asociaciones cerca del balón en campo rival", bien: "seguir con las asociaciones" }, riv: { mal: "trabajar la presión tras pérdida", bien: "mantener la presión tras pérdida" } },
  area: { nos: { mal: "trabajar la ocupación del área en cada centro", bien: "repetir en la semana las llegadas al área" }, riv: { mal: "trabajar el cierre del centro antes de que salga", bien: "mantener la línea" } },
};

/*
| LA ORDEN DE CADA TENDENCIA (14/12/2026, 2.ª vuelta, juez de fútbol: «la línea de
| Tendencia con la forma del Duelo, conclusión → orden»). Por métrica, de quién
| es (nuestra o suya) y si va bien o mal para nosotros. Sin orden, la línea no sale.
*/
const ORDEN_TENDENCIA: Record<string, Record<"nos" | "riv", { mal: [string, string]; bien: [string, string] }>> = {
  pase: {
    nos: { mal: ["fallamos más pases de lo normal", "un toque más de seguridad en la salida y apoyos cerca"], bien: ["damos bien el pase", "seguir con la circulación"] },
    riv: { mal: ["juega cómodo con el balón", "presionar antes al receptor"], bien: ["le cuesta dar el pase", "mantener la presión"] },
  },
  prog: {
    nos: { mal: ["avanzamos poco con el pase", "que el pivote dé el pase vertical antes del tercer toque"], bien: ["avanzamos con el pase", "seguir buscando el pase vertical"] },
    riv: { mal: ["nos supera con el pase", "cerrar las líneas de pase por dentro"], bien: ["no nos supera con el pase", "mantener las líneas juntas"] },
  },
  cuarto: {
    nos: { mal: ["llegamos poco al último cuarto", "atacar el espacio a la espalda de su lateral"], bien: ["llegamos al último cuarto", "seguir atacando ese espacio"] },
    riv: { mal: ["nos llega a nuestro último cuarto", "bloque más junto y vigilancias arriba"], bien: ["le cuesta llegar a nuestro último cuarto", "mantener la altura del bloque"] },
  },
  sec: {
    nos: { mal: ["nos cuesta hilar jugadas hasta arriba", "más apoyos cerca del balón en campo rival"], bien: ["hilamos jugadas hasta arriba", "seguir con las asociaciones"] },
    riv: { mal: ["hila jugadas hasta nuestra área", "saltar antes a la presión tras pérdida"], bien: ["no hila jugadas hasta arriba", "mantener la presión tras pérdida"] },
  },
  area: {
    nos: { mal: ["pisamos poco su área", "más gente dentro en cada centro"], bien: ["pisamos su área", "seguir metiendo gente dentro"] },
    riv: { mal: ["pisa nuestra área", "cerrar el centro antes de que salga"], bien: ["no pisa nuestra área", "mantener la línea"] },
  },
};

/* ------------------------------------------------------------------ */
/*  DUELOS EN VIVO                                                     */
/* ------------------------------------------------------------------ */

/**
 * EL VEREDICTO DE CADA DUELO, EN UNA SOLA FRASE (30/11/2026, jueces: «previsto en
 * contra · como se esperaba» no decía si iba bien o mal). Primero cómo va hoy,
 * dicho según la zona (atacando, «lo ganamos»; defendiendo, «lo tapamos»), y
 * detrás, si lo hay, cómo queda frente a lo previsto en /duelos.
 */
function veredictoCruzado(clave: string, previsto: VeredictoDuelo | null, v: DueloVivo): { t: string; tono: "bien" | "mal" | "neutro"; /** La etiqueta sola, sin lo previsto (En una mirada). */ base?: string } {
  if (v.lectura === "pronto") return { t: "pronto para decir", tono: "neutro" };
  /* Sin referencia no se nombra la carencia (jueces, 29/11): sólo la cifra de hoy. */
  if (v.lectura === "sin") return { t: "", tono: "neutro" };
  const quien = ZONA_DUELO[clave]?.quien ?? "nuestro";
  const bien = quien === "suyo" ? "Lo tapamos" : quien === "los dos" ? "Mandamos en el medio" : "Lo ganamos";
  const mal = quien === "suyo" ? "Nos hacen daño" : quien === "los dos" ? "Nos ganan el medio" : "No lo ganamos";
  const pr = previsto === "sin-datos" ? null : previsto;
  if (v.lectura === "como") return { t: `Al nivel de lo esperado${pr === "ventaja" ? " · se preveía a favor" : pr === "desventaja" ? " · se preveía en contra" : ""}`, tono: "neutro" };
  /* 07/12/2026 (juez de fútbol: «Nos hacen daño · no aprovechamos la ventaja» se contradice): una sola etiqueta; lo previsto sólo la matiza. */
  if (v.lectura === "gana") return { t: `${bien}${pr === "ventaja" ? ", como se preveía" : pr === "desventaja" ? ", mejor de lo previsto" : ""}`, tono: "bien", base: bien };
  return { t: `${mal}${pr === "ventaja" ? ", peor de lo previsto" : pr === "desventaja" ? ", como se temía" : ""}`, tono: "mal", base: mal };
}

export function duelosCruzados(p: Partido, t: number, yo: Habitual | null, el: Habitual | null, previstos: DuelosInforme | null) {
  {
    if (!p.nuestro) return [];
    const vivos = duelosEnVivo(p, p.nuestro, t, yo, el, !!p.acabado && alDia(p, t));
    /* 30/11/2026: un duelo sin medida en vivo (clave nueva en /duelos sin zona) no rompe la sala: se queda fuera. */
    return DUELOS.flatMap((def) => {
      const v = vivos.find((x) => x.clave === def.clave);
      if (!v) return [];
      const pr = previstos?.lista.find((x) => x.clave === def.clave) ?? null;
      const rival: Lado = p.nuestro === "L" ? "V" : "L";
      const nos: Lado = p.nuestro === "L" ? "L" : "V";
      /* 27/12/2026: sin repetir jugador (dos nombres de /duelos podían caer en el mismo de Opta). */
      /* 28/12/2026 (fútbol): acabado, quien más minutos jugó ese duelo y, si hubo relevo, los dos con sus minutos. */
      const final = !!p.acabado && alDia(p, t);
      const lista = (nombres: string[], lado: Lado) => nombres.flatMap((n) => enElDuelo(p, lado, n, t, final)).filter((x, i, a) => a.findIndex((y) => y.nombre === x.nombre) === i);
      const quien = pr ? { nuestros: lista(pr.nuestros, nos), suyos: lista(pr.suyos, rival) } : null;
      return [{ def, v, pr, quien, cruzado: veredictoCruzado(def.clave, pr?.veredicto ?? null, v) }];
    });
  }
}
export type DueloCruzado = ReturnType<typeof duelosCruzados>[number];


/** Los que juegan el duelo: el nombre y, en gris, la nota del cambio («entró por Yáñez, 75′»). */
function Quienes({ lista }: { lista: (EnCampo & { minutos?: number })[] }) {
  return (
    <>
      {lista.map((j, i) => (
        <span key={j.nombre}>
          {i > 0 ? " y " : ""}
          {j.rotulo}
          {j.nota ? <span style={{ color: S.tenue }}> ({j.nota})</span> : null}
        </span>
      ))}
    </>
  );
}

export function DuelosVivo({ p, lista, cargando, fallo, fuenteSuya, href, cargandoPrevios = false }: { p: Partido; lista: DueloCruzado[]; cargando: boolean; fallo: boolean; fuenteSuya?: string; href?: string; cargandoPrevios?: boolean }) {
  const rival = nombreEquipoCorto((p.nuestro === "L" ? p.visitante : p.local).nombre);
  const nuestroN = nombreEquipoCorto((p.nuestro === "L" ? p.local : p.visitante).nombre);
  const zonas: { k: "ataque" | "medio" | "defensa"; t: string }[] = [
    { k: "ataque", t: "Cuando atacamos" },
    { k: "medio", t: "En el centro del campo" },
    { k: "defensa", t: "Cuando nos atacan" },
  ];
  const color = (x: "bien" | "mal" | "neutro") => (x === "bien" ? BIEN : x === "mal" ? MAL : S.tenue);
  return (
    <Panel
      id="sala-duelos"
      titulo="Duelos en vivo"
      derecha={
        href ? (
          <a href={href} className="inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
            Abrir Duelos ↗
          </a>
        ) : undefined
      }
      detalle={
        <>
          Los nueve duelos de Duelos (Wyscout: quién gana cada pareja antes del partido{fuenteSuya ? `; su once, ${fuenteSuya}` : ""}) medidos hoy en su zona del campo con Opta. Barra = hoy; raya = lo esperado a este minuto: la media entre lo que suele hacer quien ataca esa zona y lo que suele conceder quien la defiende, en sus 5 últimos partidos de Opta.
          {fallo ? " Lo previsto no ha llegado (sin datos de Wyscout del rival): se ve sólo lo de hoy." : ""}
        </>
      }
    >
      <div className="grid gap-3 lg:grid-cols-3">
        {zonas.map((z) => (
          <div key={z.k} className="min-w-0">
            <p className="mb-1.5 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.oro }}>{z.t}</p>
            <ul className="grid gap-1.5">
              {lista
                .filter((d) => d.def.zona === z.k)
                .map((d) => {
                  const q = d.quien;
                  return (
                    <li key={d.def.clave} className="rounded-xl px-3 py-2 text-[16px] leading-snug" style={{ background: "rgba(255,255,255,0.035)", borderLeft: `3px solid ${color(d.cruzado.tono)}` }} title={d.pr?.resumen ?? ""}>
                      <p className="font-semibold" style={{ color: S.texto }}>{contra(d.def.titulo)}</p>
                      {/* 30/11/2026: los que lo juegan de verdad a este minuto (cambios incluidos), con su equipo. */}
                      {q && (q.nuestros.length > 0 || q.suyos.length > 0) && (
                        <p className="text-[14px]" style={{ color: S.suave }}>
                          {q.nuestros.length > 0 && <><Quienes lista={q.nuestros} /> ({nuestroN})</>}
                          {q.nuestros.length > 0 && q.suyos.length > 0 && <span style={{ color: S.tenue }}> contra </span>}
                          {q.suyos.length > 0 && <><Quienes lista={q.suyos} /> ({rival})</>}
                        </p>
                      )}
                      <p className="mt-1 flex flex-wrap items-center gap-1.5">
                        {!d.pr && cargando && <span className="inline-block h-4 w-24 animate-pulse rounded-full" style={{ background: "rgba(255,255,255,0.10)" }} aria-label="Calculando lo previsto" />}
                        {d.cruzado.t && (
                          <span className="rounded-full px-2.5 py-0.5 text-[14px] font-bold" style={{ color: color(d.cruzado.tono), border: `1px solid ${color(d.cruzado.tono)}`, background: d.cruzado.tono === "neutro" ? "transparent" : `color-mix(in srgb, ${color(d.cruzado.tono)} 14%, transparent)` }}>
                            {d.cruzado.t}
                          </span>
                        )}
                        {cargandoPrevios && d.v.lectura !== "pronto" && <span className="inline-block h-3 w-28 animate-pulse rounded-full" style={{ background: "rgba(255,255,255,0.10)" }} aria-label="Cargando sus partidos previos" />}
                      </p>
                      {d.v.esperado != null && d.v.lectura !== "pronto" && (() => {
                        /* 29/11/2026 (marketing: «semáforos visuales»): hoy (barra) frente a lo esperado (raya). */
                        const tope = Math.max(d.v.hoy, d.v.esperado, d.def.clave === "medio" ? 1 : 1) * 1.15;
                        return (
                          <div className="relative mt-1.5 h-2.5 w-full rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} aria-hidden>
                            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(100 * d.v.hoy) / tope}%`, background: color(d.cruzado.tono) === S.tenue ? S.info : color(d.cruzado.tono) }} />
                            <span className="absolute -inset-y-1 w-0.5" style={{ left: `${(100 * d.v.esperado) / tope}%`, background: S.texto }} />
                          </div>
                        );
                      })()}
                      <p className="mt-1 text-[13px]" style={{ color: S.tenue }}>{d.v.texto}</p>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  TENDENCIA: HOY CONTRA SUS PARTIDOS PREVIOS                         */
/* ------------------------------------------------------------------ */

type Fila = { clave: string; que: string; hoy: number; hab: number | null; concede: number | null; pct?: boolean; texto: (x: number) => string; /** 4.ª ronda (análisis): la base del % de hoy, «189 de 290», como en el bloque Pases. */ base?: string };

function filas(h: Huella, hab: Habitual | null, conc: Habitual | null, t: number): Fila[] {
  const al = (f: (x: Huella) => number, x: Habitual | null, lado: "hace" | "concede") => (x ? alMinuto(f(x[lado]), x[lado], t) : null);
  const pctPase = (x: Huella) => (x.intentos ? x.ok / x.intentos : 0);
  return [
    { clave: "pase", que: "Acierto en el pase", hoy: pctPase(h), hab: hab ? pctPase(hab.hace) : null, concede: conc ? pctPase(conc.concede) : null, pct: true, texto: pc, base: h.intentos ? `${h.ok} de ${h.intentos}` : undefined },
    { clave: "prog", que: "Pases progresivos", hoy: h.progresivos, hab: al((x) => x.progresivos, hab, "hace"), concede: al((x) => x.progresivos, conc, "concede"), texto: uno },
    { clave: "cuarto", que: "Pases al último cuarto", hoy: h.alCuarto, hab: al((x) => x.alCuarto, hab, "hace"), concede: al((x) => x.alCuarto, conc, "concede"), texto: uno },
    { clave: "sec", que: "Secuencias 3+ al último cuarto", hoy: h.sec3, hab: al((x) => x.sec3, hab, "hace"), concede: al((x) => x.sec3, conc, "concede"), texto: uno },
    { clave: "area", que: "Balones al área y remates desde ella", hoy: h.zonas.area, hab: al((x) => x.zonas.area, hab, "hace"), concede: al((x) => x.zonas.area, conc, "concede"), texto: uno },
  ];
}

/** Cuánto se separa lo de hoy de lo esperado (la media de lo habitual y lo que concede el otro): >0, más. */
function desvio(f: Fila): number | null {
  const refs = [f.hab, f.concede].filter((x): x is number => x != null);
  if (!refs.length) return null;
  const e = refs.reduce((a, b) => a + b, 0) / refs.length;
  if (f.pct) return Math.abs(f.hoy - e) >= 0.04 ? f.hoy - e : 0;
  if (Math.abs(f.hoy - e) < 2 || !e) return 0;
  const r = f.hoy / e - 1;
  return Math.abs(r) >= 0.25 ? r : 0;
}

export function tendencia(p: Partido, t: number, yo: Habitual | null, el: Habitual | null) {
  {
    if (!p.nuestro) return null;
    const rival: Lado = p.nuestro === "L" ? "V" : "L";
    const hy = huella(p, p.nuestro, t), he = huella(p, rival, t);
    return { hy, he, nuestras: filas(hy, yo, el, t), suyas: filas(he, el, yo, t) };
  }
}
export type Tendencia = NonNullable<ReturnType<typeof tendencia>>;

const CARRIL = ["su derecha", "el centro", "su izquierda"];
function carrilTexto(c: [number, number, number]) {
  const t = c[0] + c[1] + c[2];
  if (!t) return "—";
  return c.map((n, i) => `${Math.round((100 * n) / t)} % ${CARRIL[i].replace("su ", "")}`).join(" · ");
}

export function TendenciaPanel({ p, t, tend, yo, el, cargando }: { p: Partido; t: number; tend: Tendencia; yo: Habitual | null; el: Habitual | null; cargando: boolean }) {
  const nos = p.nuestro!;
  const escudoDe = useEscudoSala();
  const nuestroN = nombreEquipoCorto((nos === "L" ? p.local : p.visitante).nombre);
  const rivalN = nombreEquipoCorto((nos === "L" ? p.visitante : p.local).nombre);
  const bloque = (l: Lado, lista: Fila[], hab: Habitual | null, conc: Habitual | null, hoy: Huella, esNuestro: boolean) => (
    <div className="min-w-0">
      <p className="mb-1 flex text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.oro }}>
        <NombreEquipo p={p} l={l} lado={18} />
      </p>
      <table className="w-full text-[14px]" style={{ color: S.suave }}>
        <thead>
          <tr className="text-[12px]" style={{ color: S.tenue }}>
            <th className="py-1 text-left font-semibold">a esta altura</th>
            <th className="px-1 text-right font-semibold">hoy</th>
            <th className="px-1 text-right font-semibold" title={hab ? `Media de sus ${hab.n} últimos partidos, llevada a este minuto` : ""}>suele</th>
            <th className="pl-1 text-right font-semibold" title={conc ? `Lo que suele conceder ${esNuestro ? rivalN : nuestroN} (${conc.n} partidos)` : ""}>le conceden</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((f) => {
            const d = desvio(f);
            const bueno = d == null || d === 0 ? null : esNuestro ? d > 0 : d < 0;
            return (
              <tr key={f.clave} className="border-t" style={{ borderColor: S.linea }}>
                <td className="py-1">{f.que}</td>
                <td className="px-1 text-right font-mono font-bold tabular-nums" style={{ color: bueno == null ? S.texto : bueno ? BIEN : MAL }}>{f.texto(f.hoy)}</td>
                <td className="px-1 text-right font-mono tabular-nums">{f.hab == null ? "—" : f.texto(f.hab)}</td>
                <td className="pl-1 text-right font-mono tabular-nums">{f.concede == null ? "—" : f.texto(f.concede)}</td>
              </tr>
            );
          })}
          <tr className="border-t" style={{ borderColor: S.linea }}>
            <td className="py-1">Entra al último tercio por</td>
            <td colSpan={3} className="pl-1 text-right text-[13px]">
              <span style={{ color: S.texto }}>{carrilTexto(hoy.carril)}</span>
              {hab && <span className="block" style={{ color: S.tenue }}>suele: {carrilTexto(hab.hace.carril)}</span>}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
  const maxB = Math.max(1, ...tend.hy.bloques, ...tend.he.bloques, ...(yo?.hace.bloques ?? []), ...(el?.hace.bloques ?? []));
  return (
    <Panel
      id="sala-tendencia"
      titulo="Tendencia: hoy contra sus partidos previos"
      detalle={
        <>
          Cada cifra de hoy al lado de lo que suele hacer ese equipo y de lo que suele conceder el otro, a este mismo minuto (sus 5 últimos partidos de Opta). En verde o naranja, lo que se sale un 25 % o más (4 puntos en el acierto).
          {cargando ? " Leyendo los partidos previos…" : ""}
        </>
      }
    >
      {(yo || el) && (
        <div className="mb-3 grid gap-1 text-[13px] sm:grid-cols-2" style={{ color: S.tenue }}>
          {[{ h: yo, n: nuestroN }, { h: el, n: rivalN }].map(({ h, n }) =>
            h ? (
              <p key={n} className="flex flex-wrap items-center gap-1">
                <b className="mr-0.5" style={{ color: S.suave }}>{n}, últimos {h.n}:</b>
                {h.partidos.map((x) => {
                  const rival = x.rival === "Real Madrid II" ? "Real Madrid Castilla" : x.rival;
                  return (
                    <span key={x.fecha + x.rival} className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1 font-mono" style={{ background: "rgba(255,255,255,0.05)" }} title={`${x.fecha} · ${x.casa ? "en casa" : "fuera"} · ${rival}`}>
                      {x.casa ? "" : "@"}
                      <EtiquetaEquipo nombre={nombreEquipoCorto(rival)} escudo={escudoDe(rival)} lado={14} />
                      {x.marcador}
                    </span>
                  );
                })}
              </p>
            ) : null,
          )}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {bloque(nos, tend.nuestras, yo, el, tend.hy, true)}
        {bloque(nos === "L" ? "V" : "L", tend.suyas, el, yo, tend.he, false)}
      </div>
      <div className="mt-4">
        <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.oro }}>Pases al último cuarto por tramos · hoy (lleno) y lo que suele (raya)</p>
        {/* 30/11/2026: la clave de las dos barras de cada tramo (primero nosotros, luego el rival), con su escudo. */}
        <p className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]" style={{ color: S.suave }} aria-label="Leyenda">
          {([nos, nos === "L" ? "V" : "L"] as Lado[]).map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-3 w-2 rounded-sm" style={{ background: (l === "L" ? p.local : p.visitante).color }} />
              <NombreEquipo p={p} l={l} lado={14} />
            </span>
          ))}
        </p>
        <div className="grid grid-cols-6 gap-1.5">
          {BLOQUES.map((b, i) => (
            <div key={b.k} className="rounded-lg px-1 pb-1 pt-2 text-center" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
              <div className="relative flex h-16 items-end justify-center gap-1.5">
                {([
                  { hoy: tend.hy.bloques[i], hab: yo?.hace.bloques[i], c: (nos === "L" ? p.local : p.visitante).color },
                  { hoy: tend.he.bloques[i], hab: el?.hace.bloques[i], c: (nos === "L" ? p.visitante : p.local).color },
                ]).map((x, k) => (
                  <div key={k} className="relative h-full w-3.5">
                    <span className="absolute bottom-0 left-0 w-full rounded-t" style={{ height: `${(100 * x.hoy) / maxB}%`, background: x.c, opacity: t >= (i + 1) * 15 || i === 5 ? 1 : 0.75 }} />
                    {x.hab != null && <span className="absolute left-[-3px] w-[calc(100%+6px)]" style={{ bottom: `${(100 * x.hab) / maxB}%`, borderTop: `2px solid ${S.texto}` }} title={`suele ${uno(x.hab)}`} />}
                  </div>
                ))}
              </div>
              <p className="mt-0.5 font-mono text-[12px] tabular-nums" style={{ color: S.texto }}>{tend.hy.bloques[i]}-{tend.he.bloques[i]}</p>
              <p className="text-[12px]" style={{ color: S.tenue }}>{b.t}</p>
            </div>
          ))}
        </div>
      </div>
      <DominioEsteril p={p} t={t} yo={yo} el={el} cargando={cargando} nuestroN={nuestroN} rivalN={rivalN} />
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  DOMINIO ESTÉRIL POR TRAMOS (12/12/2026, idea de X)                 */
/* ------------------------------------------------------------------ */

/** Abre el reproductor de Pases con ese equipo y ese tramo de 15′ (Pases escucha el evento). */
const abrePases = (x: PasesTramo) => window.dispatchEvent(new CustomEvent<PasesTramo>(EVENTO_PASES_TRAMO, { detail: x }));

function DominioEsteril({ p, t, yo, el, cargando, nuestroN, rivalN }: { p: Partido; t: number; yo: Habitual | null; el: Habitual | null; cargando: boolean; nuestroN: string; rivalN: string }) {
  const nos = p.nuestro!;
  const otro: Lado = nos === "L" ? "V" : "L";
  const mYo = mediaPorTramo(yo?.hace.entradas), mEl = mediaPorTramo(el?.hace.entradas);
  const medias = { [nos]: mYo, [otro]: mEl } as Record<Lado, number | null>;
  const avisos = dominioEsteril(p, t, medias);
  const nombre = (l: Lado) => (l === nos ? nuestroN : rivalN);
  const base = [mYo != null && yo ? `${nuestroN} suele ${uno(mYo)} por tramo (${yo.n} partidos)` : "", mEl != null && el ? `${rivalN} ${uno(mEl)} (${el.n})` : ""].filter(Boolean).join("; ");
  const entradasTxt = (n: number) => `${n} ${n === 1 ? "entrada" : "entradas"} al área`;
  return (
    <div id="x-idea-2130316443212267880-1" className="mt-4 scroll-mt-28">
      <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.oro }}>Dominio estéril por tramos · mucho balón, pocas entradas al área</p>
      <p className="mb-2 text-[13px] leading-snug" style={{ color: S.tenue }}>
        Salta cuando un equipo pasa del {Math.round(ESTERIL_POSESION * 100)} % de la posesión en un tramo de 15′ y entra al área menos de la mitad de lo que suele por tramo.
        {base ? ` ${base}.` : ""}
      </p>
      {mYo == null && mEl == null ? (
        <p className="text-[14px]" style={{ color: S.tenue }}>
          {cargando ? "Leyendo los partidos previos…" : "Sus partidos previos de Opta no traen entradas al área: sin media con que comparar, no se avisa."}
        </p>
      ) : !avisos.length ? (
        <p className="text-[14px]" style={{ color: S.suave }}>Ningún tramo así hasta el {relojEn(p, Math.min(t, p.ultimo))}: el balón de cada equipo, cuando lo ha tenido, ha llegado al área.</p>
      ) : (
        <ul className="grid gap-1.5 md:grid-cols-2">
          {avisos.map((a) => {
            const esNuestro = a.lado === nos;
            const tono = esNuestro ? MAL : BIEN;
            return (
              <li key={`${a.lado}${a.b}`} className="min-w-0 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.035)", borderLeft: `3px solid ${tono}` }}>
                <p className="text-[15px] leading-snug" style={{ color: S.texto }}>
                  <span className="mr-1.5 font-mono text-[12px] font-bold" style={{ color: S.oro }}>{BLOQUES[a.b].t}{a.enCurso ? " · en juego" : ""}</span>
                  <b className="font-semibold">{nombre(a.lado)}: {pc(a.posesion)} de balón y {entradasTxt(a.entradas)}</b>
                  <span style={{ color: tono }}>{esNuestro ? " → acelerar, atacar la espalda o mover el banquillo" : " → su balón no hace daño: mantener el bloque"}</span>
                </p>
                <p className="mt-0.5 text-[13px]" style={{ color: S.tenue }}>
                  suele {uno(a.media)} por tramo · salta por debajo de {uno(a.liston)}{a.enCurso ? " (la mitad, llevada a los minutos jugados del tramo)" : " (la mitad)"}
                  {((a.lado === nos ? yo : el)?.n ?? 0) < 3 ? " · tendencia" : ""}
                </p>
                <a
                  href="#sala-pases"
                  onClick={() => abrePases({ lado: a.lado, b: a.b })}
                  className="mt-1 inline-block text-[13px] font-semibold underline-offset-2 hover:underline"
                  style={{ color: S.oro }}
                >
                  Ver sus pases del {BLOQUES[a.b].t}, uno a uno ›
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EN UNA MIRADA                                                      */
/* ------------------------------------------------------------------ */

export function conclusiones(p: Partido, t: number, plan: Cruce[], duelos: DueloCruzado[], tend: Tendencia | null, /** De cuántos partidos previos sale el «esperado» (el menor de los dos equipos). */ nPrevios?: number, /** 28/12/2026: todas las candidatas, sin el tope de dos por fuente (para rellenar «Qué tocamos» sin repetir En una mirada). */ todas = false): Conclusion[] {
  if (!p.nuestro || t < 15) return [];
  /* 11/12/2026 (análisis): la base en cada línea, y «tendencia» si sale de menos de 3 partidos. */
  const base = nPrevios ? `media de sus ${nPrevios === 1 ? "último partido" : `${nPrevios} últimos partidos`} de Opta${nPrevios < 3 ? " · tendencia" : ""}` : "";
  /* 14/12/2026 (3.ª vuelta): la misma base corta en cada tarjeta («5 últimos de Opta»). */
  const baseCorta = nPrevios ? `${nPrevios === 1 ? "su último partido" : `${nPrevios} últimos`} de Opta${nPrevios < 3 ? " · tendencia" : ""}` : "";
  const nuestroN = nombreEquipoCorto((p.nuestro === "L" ? p.local : p.visitante).nombre);
  const rivalN = nombreEquipoCorto((p.nuestro === "L" ? p.visitante : p.local).nombre);
  const salida: (Conclusion & { peso: number })[] = [];
  /* 28/12/2026 (análisis): acabado y en el último minuto, la orden de semana en vez de la de juego. */
  const final = !!p.acabado && alDia(p, t);
  /*
   * 28/12/2026 (análisis): «a la espalda de su lateral», ¿de cuál? El de la banda que ganamos en Duelos y, si no
   * lo dice, el de la banda por la que más entramos al último tercio (de nuestra derecha, su lateral izquierdo).
   */
  const ganada = (clave: string) => duelos.some((d) => d.def.clave === clave && d.cruzado.tono === "bien");
  const lateral = ((): string => {
    if (ganada("band-lati") !== ganada("bani-latd")) return ganada("band-lati") ? "su lateral izquierdo (le ganamos esa banda)" : "su lateral derecho (le ganamos esa banda)";
    const c = tend?.hy.carril;
    if (!c || c[0] + c[2] < 4 || Math.max(c[0], c[2]) < 1.3 * Math.min(c[0], c[2])) return "sus laterales";
    const der = c[0] > c[2];
    /* 28/12/2026 (análisis: el «57 % por la izquierda» parecía la prueba de «llegamos poco al último cuarto» y no lo es): sin cifra, sólo por qué ese lateral. */
    return `su lateral ${der ? "izquierdo" : "derecho"} (por nuestra ${der ? "derecha" : "izquierda"} entramos más al último tercio)`;
  })();
  /* 4.ª ronda (los tres jueces): acabado, la tarea es de semana y el lateral de un rival ya jugado no se nombra. */
  const conLateral = (x: string | undefined) => (final ? x : x?.replace("a la espalda de su lateral", `a la espalda de ${lateral}`));
  /* 28/12/2026 (análisis: «19 frente a 14,7» salía en Duelo y en Tendencia): la cifra que ya va en un duelo no se repite. */
  const cifrasDuelo: [number, number][] = [];
  const misma = (a: number, b: number) => Math.round(a * 10) === Math.round(b * 10);
  for (const d of duelos) {
    if (d.cruzado.tono === "neutro") continue;
    const peso = d.v.esperado ? Math.abs(d.v.hoy - d.v.esperado) / Math.max(1, d.v.esperado) : 0.1;
    /* 07/12/2026 (juez de fútbol): una sola etiqueta y su cifra, «Nos hacen daño: 33 frente a 24,7 esperados». */
    /* 11/12/2026 (fútbol): conclusión → orden delante; la cifra, con su base, detrás en gris. */
    const o = ORDEN_DUELO[d.def.clave]?.[d.cruzado.tono];
    /* En las zonas, «hoy» es un recuento (en el medio, un %): con menos de 15 acciones, tendencia. */
    const poca = Number.isInteger(d.v.hoy) && d.v.hoy < POCAS_ACCIONES;
    salida.push({
      de: "Duelo",
      ancla: "sala-duelos",
      tono: d.cruzado.tono,
      peso: peso + (d.pr && d.pr.veredicto !== "parejo" ? 0.3 : 0),
      /* 14/12/2026 (3.ª vuelta, análisis): con pocas acciones la cifra no sostiene la frase: «Posible: …». */
      texto: poca ? `Posible: ${(o ? o[0] : `${contra(d.def.titulo)}: ${d.cruzado.base ?? d.cruzado.t}`).replace(/^./, (x) => x.toLowerCase())}` : o ? o[0] : `${contra(d.def.titulo)}: ${d.cruzado.base ?? d.cruzado.t}`,
      /* 14/12/2026 (2.ª vuelta, análisis): con pocas acciones, sin orden (es tendencia). */
      orden: poca ? undefined : final ? (SEMANA_DUELO[d.def.clave]?.[d.cruzado.tono] ?? o?.[1]) : o?.[1],
      /* 14/12/2026 (3.ª vuelta, análisis y marketing): una sola base por tarjeta, la misma en todas, en la línea de la cifra. */
      detalle: [o ? contra(d.def.titulo) : "", d.v.texto, baseCorta].filter(Boolean).join(" · "),
      /* 28/12/2026 (marketing): la barra hoy / esperado; el texto largo, al ⓘ. */
      /* 28/12/2026 (los tres jueces): la unidad junto a la cifra; el nombre del duelo, al ⓘ. */
      medida: d.v.esperado != null ? { que: unidadDuelo(d.def.clave) || contra(d.def.titulo), titulo: contra(d.def.titulo), hoy: d.v.hoy, esperado: d.v.esperado, pct: d.def.clave === "medio", nota: `${contra(d.def.titulo)}: ${d.v.texto}. Esperado = la media de lo que suele hacer el que ataca esa zona y lo que suele conceder el otro, llevada a este minuto${base ? ` (${base})` : ""}.${final && d.quien && [...d.quien.nuestros, ...d.quien.suyos].some((x) => x.minutos != null) ? " Los minutos de las fichas: los de Opta y, si no los trae, el reloj con añadidos; la misma cuenta que «Cómo acabaron» del banquillo." : ""}` } : undefined,
      poca,
      base,
      deEllos: d.def.zona === "defensa",
      /* 27/12/2026 (análisis): el nombre de Opta, sin la nota del cambio (antes la frase entera iba a la ficha y no casaba). */
      /* 28/12/2026 (fútbol): acabado y con relevo, los dos con sus minutos («Yáñez, 75′ · Meso, 21′»). */
      jugadores: d.quien ? [...d.quien.nuestros.map((n) => ({ lado: p.nuestro as Lado, nombre: n.nombre, rotulo: n.rotulo, minutos: n.minutos })), ...d.quien.suyos.map((n) => ({ lado: (p.nuestro === "L" ? "V" : "L") as Lado, nombre: n.nombre, rotulo: n.rotulo, minutos: n.minutos }))] : undefined,
    });
    if (d.v.esperado != null) cifrasDuelo.push([d.v.hoy, d.v.esperado]);
  }
  if (tend) {
    for (const [lista, esNuestro] of [[tend.nuestras, true], [tend.suyas, false]] as const) {
      for (const f of lista) {
        const d = desvio(f);
        if (!d) continue;
        const bueno = esNuestro ? d > 0 : d < 0;
        const refs = [f.hab, f.concede].filter((x): x is number => x != null);
        const e = refs.reduce((a, b) => a + b, 0) / refs.length;
        const ot = ORDEN_TENDENCIA[f.clave]?.[esNuestro ? "nos" : "riv"]?.[bueno ? "bien" : "mal"];
        if (!ot) continue;
        if (cifrasDuelo.some(([h, x]) => misma(h, f.hoy) && misma(x, e))) continue;
        const semana = SEMANA_TENDENCIA[f.clave]?.[esNuestro ? "nos" : "riv"]?.[bueno ? "bien" : "mal"];
        salida.push({
          de: "Tendencia",
          ancla: "sala-tendencia",
          tono: bueno ? "bien" : "mal",
          /*
           * 28/12/2026 (análisis y fútbol: el 65 % de acierto frente al 85 % no salía arriba): en los %, la
           * diferencia va en puntos (0,20) y en las cuentas en proporción (0,33), así que un hundimiento de 20
           * puntos en el pase perdía siempre. Se pondera ×2,5: 4 puntos pesan 0,1 y 20 puntos, 0,5.
           * Las dos cifras se cuentan igual (huella de lib/sala/historial.ts, sin saques, fallados incluidos).
           */
          peso: f.pct ? Math.abs(d) * 2.5 : Math.abs(d),
          /*
           * 30/11/2026 (jueces): el mismo «suele» y «concede» que el bloque Pases de ese
           * equipo, y de quién es la cifra, delante: antes salía «21 (la media 9)» del rival
           * junto a «16 (suele 16)» nuestro y parecía la misma cuenta.
           */
          /* 07/12/2026 (jueces): la cifra y el sentido en la frase; la fórmula del «esperado», una vez en la leyenda del bloque. */
          /* 11/12/2026 (fútbol): primero la conclusión en lenguaje de vestuario; la cifra y su base, detrás. */
          /* 14/12/2026 (2.ª vuelta, fútbol): conclusión → orden, como el Duelo; la cifra, detrás. */
          texto: `${esNuestro ? nuestroN : rivalN}: ${ot[0]}`,
          orden: conLateral(final ? (semana ?? ot[1]) : ot[1]),
          deEllos: !esNuestro,
          /* 28/12/2026 (análisis: «se esperaban 46» y «suele 51,8» juntos sin explicar): una sola referencia, el esperado; «suele» y «concede», al ⓘ. */
          detalle: [`${f.que}: ${f.texto(f.hoy)} frente a ${f.texto(e)} esperados`, baseCorta].filter(Boolean).join(" · "),
          medida: {
            que: f.que,
            hoy: f.hoy,
            esperado: e,
            pct: f.pct,
            base: f.base,
            nota: `Esperado ${f.texto(e)} = la media de ${[f.hab != null ? `lo que suele ${esNuestro ? nuestroN : rivalN} (${f.texto(f.hab)})` : "", f.concede != null ? `lo que concede ${esNuestro ? rivalN : nuestroN} (${f.texto(f.concede)})` : ""].filter(Boolean).join(" y ")}${base ? `, ${base}` : ""}${f.pct ? "" : ", llevada a este minuto"}. Sin saques; los pases fallados cuentan igual hoy y en los previos.`,
          },
          base,
        });
      }
    }
  }
  for (const c of plan) {
    if (c.tono === "neutro" || !c.cifra) continue;
    salida.push({ de: "Plan", ancla: "sala-plan", tono: c.tono, peso: 0.6, texto: `${c.apartado} — «${c.linea.length > 70 ? `${c.linea.slice(0, 68)}…` : c.linea}»: ${c.lectura}` });
  }
  /* Lo malo primero (es lo que se corrige), y de cada fuente como mucho dos. */
  salida.sort((a, b) => Number(a.tono === "bien") - Number(b.tono === "bien") || b.peso - a.peso);
  if (todas) return salida;
  /* 11/12/2026 (fútbol): los duelos, antes que las tendencias (antes salían mezclados). */
  const ORDEN = { Duelo: 0, Tendencia: 1, Plan: 2 } as const;
  /*
   * 27/12/2026 (fútbol y marketing: «la leyenda promete verde y no sale ninguno»): de cada fuente, la peor
   * y, si la hay, la mejor «a mantener»; si no hay buena, las dos peores.
   */
  const elegidas: typeof salida = [];
  for (const de of ["Duelo", "Tendencia", "Plan"] as const) {
    const suyas = salida.filter((c) => c.de === de);
    const mal = suyas.filter((c) => c.tono === "mal");
    const bien = suyas.filter((c) => c.tono === "bien" && !c.poca);
    const dos = mal.length && bien.length ? [mal[0], bien[0]] : suyas.slice(0, 2);
    elegidas.push(...dos);
  }
  return elegidas.slice(0, 6).sort((a, b) => ORDEN[a.de] - ORDEN[b.de] || Number(a.tono === "bien") - Number(b.tono === "bien") || b.peso - a.peso);
}

/**
 * HOY FRENTE A LO ESPERADO (28/12/2026, marketing): las dos cifras en grande y
 * una barra pequeña (hoy, relleno; esperado, la raya blanca), como en Duelos.
 */
function HoyEsperado({ m, color }: { m: NonNullable<Conclusion["medida"]>; color: string }) {
  const f = m.pct ? pc : uno;
  const tope = Math.max(m.hoy, m.esperado, m.pct ? 0.01 : 1) * 1.15;
  return (
    <span className="mt-1 block">
      {/* 28/12/2026 (los tres jueces): qué se cuenta, pegado a la cifra: «12 pases buenos y regates… hoy · esperados 37,3». */}
      <span className="flex flex-wrap items-baseline gap-x-1.5 text-[13px]" style={{ color: S.tenue }}>
        <b className="fuente-club text-[22px] leading-none tabular-nums" style={{ color }}>{f(m.hoy)}</b>
        <span style={{ color: S.suave }}>{m.que.replace(/^./, (x) => x.toLowerCase())} hoy{m.base ? <span className="tabular-nums" style={{ color: S.tenue }}> ({m.base})</span> : null}</span>
        <span>· esperado{m.pct ? "" : "s"}</span>
        <b className="fuente-club text-[22px] leading-none tabular-nums" style={{ color: S.texto }}>{f(m.esperado)}</b>
      </span>
      <span className="relative mt-1 block h-2 w-full rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (100 * m.hoy) / tope)}%`, background: color }} />
        <span className="absolute -inset-y-1 w-0.5" style={{ left: `${Math.min(100, (100 * m.esperado) / tope)}%`, background: S.texto }} />
      </span>
    </span>
  );
}

export function EnUnaMirada({ lista, cargando, planHref = "", rival = "", partido: _partido = "", enlace, golesRivalHref = "", final = false }: { lista: Conclusion[]; cargando: boolean; /** 28/12/2026 (análisis y marketing): acabado, sólo el diagnóstico; las órdenes, en «Qué tocamos esta semana». */ final?: boolean; /** El plan de partido con el rival ya elegido: cierra cada duelo. */ planHref?: string; /** 14/12/2026 (2.ª vuelta, análisis): sus goles en vídeo, con el rival ya elegido. */ rival?: string; /** El id de Opta del partido, para los goles del partido. */ partido?: string; /** 14/12/2026 (3.ª vuelta): ficha y seguimiento del jugador citado (por nombre). */ enlace?: EnlaceJugador; /** Los goles del rival en vídeo, con el equipo ya elegido. */ golesRivalHref?: string }) {
  /* 14/12/2026 (3.ª vuelta, análisis y marketing a 390 px): dos tarjetas y «ver las demás». Antes del return (regla de los hooks). */
  const [todas, setTodas] = useState(false);
  if (!lista.length && !cargando) return null;
  /* 14/12/2026 (marketing): la base, una vez bajo el título; y desde la 3.ª vuelta, también la misma base corta en cada tarjeta. */
  const bases = [...new Set(lista.map((c) => c.base).filter((b): b is string => Boolean(b)))];
  const rivalCorto = rival ? nombreEquipoCorto(rival) : "";
  const enlaceCls = "text-[13px] font-semibold underline-offset-2 hover:underline";
  /* 27/12/2026 (fútbol): la leyenda sólo nombra los colores que salen. */
  const colores = [lista.some((c) => !c.poca && c.tono === "mal") ? "naranja, a corregir" : "", lista.some((c) => !c.poca && c.tono === "bien") ? "verde, a mantener" : "", lista.some((c) => c.poca) ? `gris, tendencia (menos de ${POCAS_ACCIONES} acciones: «posible»)` : ""].filter(Boolean);
  return (
    <Panel
      id="sala-mirada"
      titulo="En una mirada"
      /* 27/12/2026 (análisis y fútbol): la leyenda (cuatro líneas, seis en el móvil), al ⓘ del kit. */
      info={
        <>
          {colores.length ? `${colores.join("; ").replace(/^./, (x) => x.toUpperCase())}. ` : ""}Cada línea lleva a su bloque.{bases.length ? ` «Esperado»: ${bases.join("; ")}.` : ""} Esperado = la media de lo que suele hacer ese equipo y lo que suele conceder el otro en sus últimos partidos de Opta, llevada a este minuto y sin saques. La barra: hoy (relleno) frente a lo esperado (raya blanca); el ⓘ de cada tarjeta da el «suele» y el «concede».{final ? " Los minutos de cada ficha, con la misma cuenta que «Cómo acabaron» del banquillo: los de Opta y, si no los trae, el reloj con añadidos." : ""}
        </>
      }
    >
      {!lista.length ? (
        <p className="text-[14px]" style={{ color: S.tenue }}>Cruzando el plan, los duelos y los partidos previos…</p>
      ) : (
        <>
        <ul className="grid gap-1.5 md:grid-cols-2">
          {lista.map((c, i) => {
            /* 27/12/2026 (fútbol y marketing): sin fichas repetidas (por su ruta) y como mucho dos, sólo con el nombre. */
            const fichas = (c.jugadores ?? [])
              .map((j) => ({ ...j, e: enlace?.(j.lado, j.nombre) ?? null }))
              .filter((j) => j.e)
              .filter((j, k, a) => a.findIndex((x) => x.e!.ficha === j.e!.ficha) === k)
              /* 28/12/2026 (fútbol): con relevo en el duelo salen los dos (y el rival), cada uno con sus minutos. */
              .slice(0, (c.jugadores ?? []).some((j) => j.minutos != null) ? 3 : 2);
            return (
            <li key={i} className={`min-w-0 rounded-xl ${i >= 2 && !todas ? "hidden md:block" : ""}`} style={{ background: "rgba(255,255,255,0.035)", borderLeft: `3px solid ${c.poca ? S.tenue : c.tono === "bien" ? BIEN : MAL}` }}>
              <a href={`#${c.ancla}`} className="block px-3 pt-2 text-[16px] leading-snug" style={{ color: S.texto }}>
                <span className="mr-1.5 text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: S.oro }}>{c.de}</span>
                {c.poca && (
                  <span className="mr-1.5 rounded-full px-1.5 py-px text-[11px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.tenue }}>
                    tendencia
                  </span>
                )}
                <b className="font-semibold">{c.texto}</b>
                {c.orden && !final && <span style={{ color: c.poca ? S.suave : c.tono === "bien" ? BIEN : MAL }}>{` → ${c.orden}`}</span>}
                {/* 11/12/2026 (análisis): la cifra y su base en cada línea, también en el móvil. 28/12/2026: con medida, la barra hoy / esperado. */}
                {c.medida ? (
                  <HoyEsperado m={c.medida} color={c.poca ? S.info : c.tono === "bien" ? BIEN : MAL} />
                ) : (
                  c.detalle && <span className="mt-0.5 block text-[13px]" style={{ color: S.tenue }}>{c.detalle}</span>
                )}
              </a>
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 px-3 pb-2">
                {c.de === "Duelo" && planHref ? (
                  <a href={planHref} className={enlaceCls} style={{ color: S.oro }}>
                    Plan de partido ›
                  </a>
                ) : null}
                {/* 14/12/2026 (marketing): la tendencia también dice adónde lleva. */}
                {c.de === "Tendencia" ? (
                  <a href={`#${c.ancla}`} className={enlaceCls} style={{ color: S.oro }}>
                    Ver la tendencia del partido ›
                  </a>
                ) : null}
                {/* 14/12/2026 (3.ª vuelta, análisis y marketing): la ficha y el seguimiento de los jugadores que cita, por nombre. */}
                {/* 28/12/2026 (marketing): «Ficha de Meso · Su seguimiento» y, del rival, «Ficha de Aznar (Huesca)». */}
                {fichas.map((j) => (
                  <span key={`${j.lado}${j.nombre}`} className="inline-flex flex-wrap items-baseline gap-x-1.5">
                    <Link href={j.e!.ficha} className={enlaceCls} style={{ color: S.oro }} title={`Ficha de ${j.nombre}`}>
                      Ficha de {j.rotulo ?? j.nombre}
                      {j.minutos != null ? ` (${j.minutos}′)` : ""}
                      {!j.e!.seguimiento && rivalCorto ? ` (${rivalCorto})` : ""}
                    </Link>
                    {j.e!.seguimiento ? (
                      <>
                        <span aria-hidden style={{ color: S.tenue }}>·</span>
                        <Link href={j.e!.seguimiento} className={enlaceCls} style={{ color: S.suave }}>
                          Su seguimiento
                        </Link>
                      </>
                    ) : null}
                  </span>
                ))}
                {c.medida?.nota ? (
                  <InfoTip etiqueta={`De dónde sale el esperado: ${c.medida.titulo ?? c.medida.que}`}>{c.medida.nota}</InfoTip>
                ) : null}
                {/* 14/12/2026 (3.ª vuelta, análisis): las tarjetas que hablan de ellos llevan a sus goles en vídeo, con el equipo ya elegido. */}
                {c.deEllos && golesRivalHref ? (
                  <Link href={golesRivalHref} className={enlaceCls} style={{ color: S.oro }}>
                    Goles de {rivalCorto} en vídeo ›
                  </Link>
                ) : null}
                {/* 27/12/2026 (análisis): fuera «▶ Los goles del partido en vídeo» de la primera tarjeta: no habla de goles y cada gol ya tiene su botón en el marcador. */}
              </span>
            </li>
            );
          })}
        </ul>
        {lista.length > 2 && (
          <button type="button" onClick={() => setTodas((v) => !v)} aria-expanded={todas} className="mt-2 inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-semibold md:hidden" style={{ border: `1px solid ${S.borde}`, color: S.texto }}>
            {todas ? "Ver sólo las dos primeras" : `Ver las demás (${lista.length - 2})`}
          </button>
        )}
        </>
      )}
    </Panel>
  );
}
