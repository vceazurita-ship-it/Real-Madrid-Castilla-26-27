"use client";

/*
| TENDENCIA (07/11/2026)
|
| La pestaña de la ficha individual que responde a «¿cómo va?»: la evolución
| del jugador con lo que ya hay, sin escribir nada.
|
| - Valoraciones del cuerpo técnico: desde el 05/12/2026 NO se repiten aquí
|   (la nota partido a partido, las áreas y los minutos ya están en la pestaña
|   Valoraciones); queda un enlace a esa pestaña.
| - Wyscout, fotos semanales (`wyscout-instantaneas`, por /api/docs, sólo
|   lectura): la descarga es acumulada y la resta de dos fotos es lo que hizo
|   entre medias. La resta es la de lib/data-analisis/instantaneas.ts, no otra:
|   tasas deshaciendo el promedio con los minutos, porcentajes recompuestos con
|   su volumen y medias fuera. Las primeras jornadas no se pueden partir: van
|   juntas en el primer tramo.
| - Wyscout, esta temporada frente a la pasada: `evolucionDe`, el mismo salto
|   de percentil que «Evolución (pts vs 25/26)» de la comparativa.
|
| Lo que no tiene dato no se nombra: cada bloque se pinta sólo si su fuente
| trae algo de este jugador.
*/

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, History } from "lucide-react";

import { traeJson } from "@/lib/hojaCsv";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { casaNombre } from "@/lib/data-analisis/once";
import {
  MINUTOS_MINIMOS,
  MINUTOS_MINIMOS_ANTERIOR,
  PUESTOS,
  VOLUMEN_DEL_PORCENTAJE,
  evolucionDe,
  gruposDe,
  metricasDe,
  percentilEnPlantilla,
  puestoDe,
  valorDe,
  volumenDelPorcentaje,
  type MetricaJugador,
} from "@/lib/data-analisis/individual";
import { tipoDeColumna, tramoEntre, type Instantanea } from "@/lib/data-analisis/instantaneas";
import { useInstantaneas } from "@/hooks/useInstantaneas";
import type { RatingsSeason } from "@/lib/ratings/types";
import { MarcoGrafico, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import { OptaTendencia } from "@/components/individual/OptaTendencia";
import { urlPostDelPartido } from "@/lib/post-partido";

const ORO = "#D8B45A";
const AZUL = "#4F8FE8";
const ROJO = "#E5484D";
const VERDE = "#1B9E77";

/** Minutos que tiene que sumar «las últimas semanas» para compararlas con el curso: tres partidos. */
const MINUTOS_RECIENTE = 270;
/** Un tramo de menos intentos o acciones que esto es una tendencia, no un dato: su cambio va en gris. */
const INTENTOS_FIRMES = 10;
/** Un porcentaje de menos intentos que esto ni se enseña («100 % con 0 intentos»). */
const INTENTOS_MINIMOS = 5;
/** Las métricas que se enseñan de entrada en «Semana a semana». */
const VISIBLES_DE_ENTRADA = 6;

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",").replace(/^-/, "−");
const conSigno = (n: number, d = 1) => `${n >= 0 ? "+" : "−"}${coma(Math.abs(n), d)}`;
/** "2026-09-18…" → "18/09". */
const diaMes = (iso: string) => {
  const [, mes, resto] = iso.split("-");
  return mes && resto ? `${resto.slice(0, 2)}/${mes}` : iso;
};
/** El valor de una métrica con su unidad: «72,4 %» o «1,35 por 90′». */
const valorCon = (v: number, porcentaje: boolean) =>
  porcentaje ? `${coma(v, 1)} %` : `${coma(v, Math.abs(v) >= 10 ? 1 : 2)} por 90′`;
const valorCorto = (v: number, porcentaje: boolean) => (porcentaje ? `${coma(v, 1)} %` : coma(v, Math.abs(v) >= 10 ? 1 : 2));

/** «1 intento», «4 intentos». */
const recuento = (n: number, porcentaje: boolean) => `${n} ${porcentaje ? (n === 1 ? "intento" : "intentos") : n === 1 ? "acción" : "acciones"}`;

/* ------------------------------------------------------------------ */
/*  GRÁFICOS                                                           */
/* ------------------------------------------------------------------ */

/** Un mini gráfico de línea: cada punto, con la referencia discontinua; los débiles, huecos. */
function Chispa({ valores, referencia, debiles, color = ORO, alto = 56 }: { valores: (number | null)[]; referencia: number | null; debiles?: boolean[]; color?: string; alto?: number }) {
  const an = 220;
  const conDato = valores.filter((v): v is number => v !== null);
  if (conDato.length < 2) return null;
  const todos = referencia !== null ? [...conDato, referencia] : conDato;
  const min = Math.min(...todos);
  const max = Math.max(...todos);
  const x = (i: number) => 6 + (i * (an - 12)) / Math.max(1, valores.length - 1);
  const y = (v: number) => alto - 6 - ((v - min) / (max - min || 1)) * (alto - 12);
  const tramos: string[] = [];
  let actual: string[] = [];
  valores.forEach((v, i) => {
    if (v === null) {
      if (actual.length) tramos.push(actual.join(" "));
      actual = [];
      return;
    }
    actual.push(`${x(i)},${y(v)}`);
  });
  if (actual.length) tramos.push(actual.join(" "));

  return (
    <svg viewBox={`0 0 ${an} ${alto}`} className="grafico-cabe h-auto w-full" aria-hidden>
      {referencia !== null && <line x1={0} x2={an} y1={y(referencia)} y2={y(referencia)} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="3 3" />}
      {tramos.map((t, k) => (
        <polyline key={k} points={t} fill="none" stroke={color} strokeOpacity={0.7} strokeWidth={2} strokeLinejoin="round" />
      ))}
      {valores.map((v, i) =>
        v === null ? null : debiles?.[i] ? (
          <circle key={i} cx={x(i)} cy={y(v)} r={3.2} fill="none" stroke={color} strokeWidth={1.5} />
        ) : (
          <circle key={i} cx={x(i)} cy={y(v)} r={3.2} fill={color} />
        ),
      )}
    </svg>
  );
}

/** Flecha y color de un cambio según el sentido de la métrica. */
function Cambio({ delta, umbral, mejorAlto, texto, debil }: { delta: number; umbral: number; mejorAlto: boolean | null; texto: string; debil?: string }) {
  /* Poca muestra: el número en gris, sin flecha ni color, y el recuento al lado (05/12/2026). */
  if (debil) {
    return (
      <span className="tabular-nums text-white/50">
        {texto} <span className="text-white/40">({debil}, tendencia)</span>
      </span>
    );
  }
  const quieto = Math.abs(delta) < umbral;
  const bueno = mejorAlto === false ? delta < 0 : delta > 0;
  const color = quieto ? undefined : bueno ? VERDE : ROJO;
  return (
    <span className="inline-flex items-center gap-0.5 tabular-nums" style={{ color }}>
      {/* Sin cambio claro: «≈ −2,1» (07/11/2026: el icono de raya junto al signo menos se leía «— −2,1»). */}
      {quieto ? (/^igual/.test(texto) ? null : <span aria-hidden>≈ </span>) : delta > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
      {texto}
    </span>
  );
}

/** El rótulo de una métrica con su sentido: ↓ = menos es mejor. */
const nombreDe = (m: MetricaJugador) => `${m.nombre}${m.mejorAlto === false ? " ↓" : ""}`;

/* ------------------------------------------------------------------ */
/*  LA PESTAÑA                                                         */
/* ------------------------------------------------------------------ */

type TramoJugador = {
  clave: string;
  /** "18/09 → 25/09", o "hasta 18/09" para el primero. */
  etiqueta: string;
  inicial: boolean;
  /** La foto anterior (null en el primero): los partidos del tramo son los de (desde, clave]. */
  desde: string | null;
  minutos: number;
  partidos: number;
  datos: Record<string, number>;
};

export function Tendencia({
  nombre,
  apodo,
  idJugador,
  ratings,
  alIr,
}: {
  nombre: string;
  apodo?: string;
  idJugador: string;
  ratings: RatingsSeason | null;
  /** Cambia de pestaña en la ficha; sin él se pulsa la pestaña por su `data-pestana-ficha`. */
  alIr?: (pestana: "valoraciones") => void;
}) {
  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);
  const { historial, cargando: cargandoFotos } = useInstantaneas();
  const [tarda, setTarda] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [todas, setTodas] = useState(false);
  const [tipoTramos, setTipoTramos] = useTipoGrafico("tendencia-tramos", "chispas", ["chispas", "tabla"] as const);
  const [tipoTemporadas, setTipoTemporadas] = useTipoGrafico("tendencia-temporadas", "grupos", ["grupos", "metricas"] as const);

  useEffect(() => {
    const reloj = setTimeout(() => setTarda(true), 20_000);
    return () => clearTimeout(reloj);
  }, [vuelta]);

  useEffect(() => {
    let vivo = true;
    /* Como en Área de mejora: en frío la primera respuesta puede llegar vacía, y se reintenta. */
    const pide = async () => {
      for (let intento = 0; intento < 3 && vivo; intento++) {
        try {
          const r = await traeJson<{ jugadores?: FilaJugador[] }>("/api/data-analisis", { forzar: intento > 0 });
          if (r?.jugadores?.length) return r.jugadores;
        } catch {
          /* se reintenta */
        }
        await new Promise((ok) => setTimeout(ok, 2500 * (intento + 1)));
      }
      return null;
    };
    void pide().then((lista) => {
      if (vivo) setJugadores(lista ?? []);
    });
    return () => {
      vivo = false;
    };
  }, [vuelta]);

  /* ---------------- Valoraciones: sólo cuántas hay, para el enlace ---------------- */

  const conValoraciones = useMemo(() => {
    if (!ratings) return 0;
    const ocultos = new Set(ratings.ocultos ?? []);
    return Object.values(ratings.matches).filter((m) => {
      const r = m.players[idJugador];
      return Boolean(r) && !ocultos.has(m.match.id) && ((r.rating > 0 && !r.unrated) || r.minutes > 0);
    }).length;
  }, [ratings, idJugador]);

  /*
  | Los partidos de cada tramo de Wyscout (06/12/2026, expertos r2: «enlazar
  | cada punto de Wyscout con el partido, como el de Opta»): los de
  | Valoraciones en los que jugó, por fecha entre la foto anterior y la del
  | tramo. Cada uno abre su análisis.
  */
  const partidosJugados = useMemo(() => {
    if (!ratings) return [];
    const ocultos = new Set(ratings.ocultos ?? []);
    return Object.values(ratings.matches)
      .filter((m) => !ocultos.has(m.match.id) && (m.players[idJugador]?.minutes ?? 0) > 0 && Boolean(m.match.date))
      .map((m) => ({ iso: String(m.match.date).slice(0, 10), rival: m.match.opponent, local: m.match.isHome, min: m.players[idJugador].minutes }))
      .sort((a, b) => a.iso.localeCompare(b.iso));
  }, [ratings, idJugador]);
  const partidosDelTramo = (t: TramoJugador) => {
    const hasta = t.clave.slice(0, 10);
    const desde = t.desde ? t.desde.slice(0, 10) : null;
    return partidosJugados.filter((p) => p.iso <= hasta && (desde === null || p.iso > desde));
  };

  const irAValoraciones = () => {
    if (alIr) return alIr("valoraciones");
    if (typeof document === "undefined") return;
    const boton = document.querySelector<HTMLElement>('[data-pestana-ficha="valoraciones"]');
    boton?.click();
    boton?.scrollIntoView({ block: "nearest" });
  };

  /* ---------------- Wyscout ---------------- */

  const wys = useMemo(() => {
    const fotos: Instantanea[] = historial.fotos;
    const actuales = (jugadores ?? []).filter((j) => j.temporada === "actual");
    const filaCat = actuales.length ? casaNombre(nombre, actuales, (j) => j.jugador) ?? (apodo ? casaNombre(apodo, actuales, (j) => j.jugador) : null) : null;

    /* Su nombre en las fotos: el mismo de la descarga, o se casa contra lo que haya en ellas. */
    let suNombre: string | null = null;
    if (filaCat && fotos.some((f) => f.jugadores.some((j) => j.jugador === filaCat.jugador))) suNombre = filaCat.jugador;
    else if (fotos.length) {
      const enFotos = [...new Map(fotos.flatMap((f) => f.jugadores).map((j) => [j.jugador, j])).values()];
      suNombre = (casaNombre(nombre, enFotos, (j) => j.jugador) ?? (apodo ? casaNombre(apodo, enFotos, (j) => j.jugador) : null))?.jugador ?? null;
    }

    /* La fila de la temporada: la descarga de la categoría; sin ella, la última foto. */
    let temporada: FilaJugador | null = filaCat;
    if (!temporada && suNombre) {
      for (let i = fotos.length - 1; i >= 0 && !temporada; i--) {
        const f = fotos[i].jugadores.find((j) => j.jugador === suNombre);
        if (f) temporada = { ...f, temporada: "actual", edad: 0, pie: "", altura: 0, peso: 0, contrato: "" };
      }
    }
    if (!temporada) return null;

    const puesto = puestoDe(temporada.posicion);

    /* Los tramos: el primero es todo lo que había en la primera foto (no se puede partir). */
    const tramos: TramoJugador[] = [];
    if (suNombre && fotos.length) {
      const primera = fotos[0].jugadores.find((j) => j.jugador === suNombre);
      if (primera && primera.minutos > 0) {
        tramos.push({ clave: fotos[0].tomadaEn, etiqueta: `hasta ${diaMes(fotos[0].tomadaEn)}`, inicial: true, desde: null, minutos: primera.minutos, partidos: primera.partidos, datos: primera.datos });
      }
      for (let i = 1; i < fotos.length; i++) {
        const t = tramoEntre(fotos[i - 1], fotos[i], VOLUMEN_DEL_PORCENTAJE).find((x) => x.fila.jugador === suNombre);
        if (t) tramos.push({ clave: fotos[i].tomadaEn, etiqueta: `${diaMes(fotos[i - 1].tomadaEn)} → ${diaMes(fotos[i].tomadaEn)}`, inicial: false, desde: fotos[i - 1].tomadaEn, minutos: t.minutos, partidos: t.partidos, datos: t.fila.datos });
      }
    }

    /*
    | Las métricas de su puesto que se pueden partir por tramos: las tasas y los
    | porcentajes con volumen conocido. Los totales y las medias se quedan fuera
    | (la resta de un total no es comparable con el curso, y una media no se
    | puede recomponer).
    */
    const metricas = metricasDe(puesto).filter((m) => {
      if (m.mejorAlto === null) return false;
      const tipo = tipoDeColumna(m.columna);
      return tipo === "tasa" || (tipo === "porcentaje" && Boolean(VOLUMEN_DEL_PORCENTAJE[m.columna]));
    });

    const series = metricas
      .map((m) => {
        const porcentaje = tipoDeColumna(m.columna) === "porcentaje";
        const puntos = tramos.map((t) => {
          const v = t.datos[m.columna];
          /* Una corrección de Wyscout entre fotos puede dar negativo: eso no es un dato. */
          if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
          /*
          | 05/12/2026 (expertos): la resta de fotos da recuentos con decimales
          | («50,3 % con 4 intentos», «0,03 faltas por 90′ en 80′»). Se
          | redondea al recuento entero del tramo y el valor se rehace con él:
          | 2 de 4 = 50 %; 0 faltas en 80′ = 0 por 90′. Un porcentaje de menos
          | de 5 intentos no se enseña.
          */
          if (porcentaje) {
            const vol = VOLUMEN_DEL_PORCENTAJE[m.columna];
            const intentos = Math.round(((t.datos[vol.columna] ?? 0) * t.minutos) / 90);
            if (intentos < INTENTOS_MINIMOS) return null;
            const aciertos = Math.min(intentos, Math.max(0, Math.round((v / 100) * intentos)));
            return { valor: (aciertos / intentos) * 100, acciones: intentos, aciertos, corta: intentos < INTENTOS_FIRMES || t.minutos < MINUTOS_MINIMOS };
          }
          if (t.minutos <= 0) return null;
          const acciones = Math.round((v * t.minutos) / 90);
          return { valor: (acciones * 90) / t.minutos, acciones, aciertos: null as number | null, corta: acciones < INTENTOS_FIRMES || t.minutos < MINUTOS_MINIMOS };
        });
        const curso = valorDe(temporada, m.columna);
        return { m, porcentaje, puntos, curso, n: puntos.filter(Boolean).length };
      })
      .filter((s) => s.n >= 2)
      /* Una métrica a cero en todos los tramos y en la temporada no dice nada (07/11/2026). */
      .filter((s) => s.puntos.some((p) => p && p.valor > 0) || (s.curso ?? 0) > 0);

    /* Las últimas semanas: desde la foto más reciente que deje 270′ o más hasta la última. */
    let reciente: { desde: string; hasta: string; minutos: number; partidos: number; fila: FilaJugador } | null = null;
    if (suNombre && fotos.length >= 2) {
      const ultima = fotos.length - 1;
      for (let k = ultima - 1; k >= 0; k--) {
        const t = tramoEntre(fotos[k], fotos[ultima], VOLUMEN_DEL_PORCENTAJE).find((x) => x.fila.jugador === suNombre);
        if (t && t.minutos >= MINUTOS_RECIENTE) {
          reciente = { desde: fotos[k].tomadaEn, hasta: fotos[ultima].tomadaEn, minutos: t.minutos, partidos: t.partidos, fila: t.fila };
          break;
        }
      }
      /* Si «lo reciente» es casi todo el curso, compararlos no dice nada. */
      if (reciente && reciente.minutos > 0.7 * temporada.minutos) reciente = null;
    }

    let ultimasSemanas: {
      desde: string;
      hasta: string;
      minutos: number;
      partidos: number;
      n: number;
      indiceReciente: number;
      indiceCurso: number;
      filas: { m: MetricaJugador; porcentaje: boolean; reciente: number; curso: number; pReciente: number; pCurso: number; salto: number; intentos: number | null }[];
    } | null = null;
    if (reciente && filaCat) {
      const delPuesto = actuales.filter((j) => j.minutos >= MINUTOS_MINIMOS && puestoDe(j.posicion) === puesto);
      if (delPuesto.length >= 10) {
        const filas = metricas
          .map((m) => {
            const vR = valorDe(reciente.fila, m.columna);
            const vC = valorDe(filaCat, m.columna);
            if (vR === null || vC === null || vR < 0) return null;
            if (!volumenDelPorcentaje(reciente.fila, m.columna).fiable || !volumenDelPorcentaje(filaCat, m.columna).fiable) return null;
            const contra = delPuesto
              .filter((c) => volumenDelPorcentaje(c, m.columna).fiable)
              .map((c) => valorDe(c, m.columna))
              .filter((v): v is number => v !== null);
            const pR = percentilEnPlantilla(vR, contra, m.mejorAlto);
            const pC = percentilEnPlantilla(vC, contra, m.mejorAlto);
            if (pR === null || pC === null) return null;
            const porcentaje = tipoDeColumna(m.columna) === "porcentaje";
            /* De cuántos intentos sale el porcentaje de las últimas semanas (05/12/2026, expertos r1: «25,2 %» sin base). */
            const cuantas = porcentaje ? volumenDelPorcentaje(reciente.fila, m.columna).cuantas : null;
            const intentos = cuantas != null ? Math.round((cuantas * reciente.minutos) / 90) : null;
            return { m, porcentaje, reciente: vR, curso: vC, pReciente: pR, pCurso: pC, salto: pR - pC, intentos };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (filas.length >= 5) {
          ultimasSemanas = {
            desde: reciente.desde,
            hasta: reciente.hasta,
            minutos: reciente.minutos,
            partidos: reciente.partidos,
            n: delPuesto.length,
            indiceReciente: Math.round(media(filas.map((f) => f.pReciente))),
            indiceCurso: Math.round(media(filas.map((f) => f.pCurso))),
            filas: filas.sort((a, b) => b.salto - a.salto),
          };
        }
      }
    }

    /* Esta temporada frente a la pasada, cada una contra su categoría. */
    let temporadas: {
      antes: FilaJugador;
      fiable: boolean;
      salto: number;
      grupos: { grupo: string; salto: number; n: number }[];
      filas: ReturnType<typeof evolucionDe>["filas"];
    } | null = null;
    if (filaCat && jugadores) {
      const evo = evolucionDe(filaCat, jugadores);
      if (evo.antes && evo.filas.length >= 3) {
        temporadas = {
          antes: evo.antes,
          fiable: evo.fiable,
          salto: Math.round(media(evo.filas.map((f) => f.salto))),
          grupos: gruposDe(puesto)
            .map((g) => {
              const del = evo.filas.filter((f) => f.metrica.grupo === g);
              return { grupo: g, salto: Math.round(media(del.map((f) => f.salto))), n: del.length };
            })
            .filter((g) => g.n > 0),
          filas: evo.filas,
        };
      }
    }

    return { temporada, puesto, tramos, series, ultimasSemanas, temporadas, enCategoria: Boolean(filaCat) };
  }, [historial, jugadores, nombre, apodo]);

  const cargandoWyscout = jugadores === null || cargandoFotos;
  const hayTramos = Boolean(wys && wys.tramos.length >= 2 && wys.series.length > 0);
  const hayAlgoWyscout = Boolean(wys && (hayTramos || wys.ultimasSemanas || wys.temporadas));
  const etiquetaPuesto = wys ? PUESTOS.find((p) => p.key === wys.puesto)?.label ?? wys.puesto : "";

  /*
  | Las métricas por lo que se mueven en el último tramo frente a su temporada
  | (en proporción a la temporada), primero las de muestra suficiente. De
  | entrada, las 6 primeras; el resto tras «Ver las N» (05/12/2026: en el móvil
  | salían 15 tarjetas seguidas).
  */
  /*
  | 06/12/2026 (expertos r2): una métrica con 1 acción en el último tramo
  | («Remates bloqueados +1,62 con 1 acción») ya no se destaca. Arriba, sólo
  | las de muestra (10 acciones o intentos y 90′ en su último tramo), de la
  | que más se mueve a la que menos; las demás van juntas y plegadas en
  | «Sin muestra», en gris.
  */
  const { firmes: seriesFirmes, cortas: seriesCortas } = useMemo(() => {
    if (!wys) return { firmes: [], cortas: [] };
    const todasS = wys.series.map((s) => {
      const ultimo = [...s.puntos].reverse().find((p) => p !== null) ?? null;
      const mueve = ultimo && s.curso !== null ? Math.abs(ultimo.valor - s.curso) / Math.max(Math.abs(s.curso), s.porcentaje ? 5 : 0.1) : 0;
      return { s, firme: Boolean(ultimo && !ultimo.corta), mueve, volumen: ultimo?.acciones ?? 0 };
    });
    return {
      firmes: todasS.filter((x) => x.firme).sort((a, b) => b.mueve - a.mueve).map((x) => x.s),
      cortas: todasS.filter((x) => !x.firme).sort((a, b) => b.volumen - a.volumen).map((x) => x.s),
    };
  }, [wys]);
  const seriesVisibles = todas ? seriesFirmes : seriesFirmes.slice(0, VISIBLES_DE_ENTRADA);

  /* La conclusión del bloque: en el último tramo, cuántas con muestra van por encima o por debajo de su temporada. */
  const resumenTramos = useMemo(() => {
    if (!wys || !wys.series.length) return null;
    let arriba = 0;
    let abajo = 0;
    let firmes = 0;
    const ultimoTramo = wys.tramos.length - 1;
    for (const s of wys.series) {
      const p = s.puntos[ultimoTramo];
      if (!p || p.corta || s.curso === null) continue;
      firmes++;
      const umbral = Math.max(Math.abs(s.curso) * 0.1, s.porcentaje ? 3 : 0.05);
      const d = p.valor - s.curso;
      if (Math.abs(d) < umbral) continue;
      const mejor = s.m.mejorAlto === false ? d < 0 : d > 0;
      if (mejor) arriba++;
      else abajo++;
    }
    return { firmes, arriba, abajo, tramo: wys.tramos[ultimoTramo] };
  }, [wys]);

  const nada = !cargandoWyscout && conValoraciones === 0 && !hayAlgoWyscout;

  if (nada) {
    return (
      <div className="min-w-0 space-y-5 pb-10">
        <OptaTendencia nombre={nombre} apodo={apodo} />
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/65">
          Aquí saldrá su evolución en Wyscout semana a semana desde la siguiente descarga semanal en la que tenga minutos.
        </p>
      </div>
    );
  }

  /* Una tarjeta de «Semana a semana»; `apagada`: sin muestra en su último tramo, en gris y sin juicio. */
  const tarjeta = (s: (typeof seriesFirmes)[number], apagada: boolean) => {
    if (!wys) return null;
    const ultimo = [...s.puntos].reverse().find((p) => p !== null) ?? null;
    const iUltimo = s.puntos.lastIndexOf(ultimo);
    const tramo = wys.tramos[iUltimo];
    const delta = ultimo && s.curso !== null ? ultimo.valor - s.curso : null;
    const umbral = s.curso !== null ? Math.max(Math.abs(s.curso) * 0.1, s.porcentaje ? 3 : 0.05) : 0;
    const mejor = delta !== null && (s.m.mejorAlto === false ? delta < 0 : delta > 0);
    const juicio = delta === null ? "" : Math.abs(delta) < umbral ? "Como en su temporada" : mejor ? "Mejor que su temporada" : "Peor que su temporada";
    return (
      <li key={s.m.columna} className={`min-w-0 rounded-xl border border-white/10 p-3 ${apagada ? "bg-white/[0.015] opacity-70" : "bg-white/[0.03]"}`} title={s.m.comoLeer}>
        <div className="flex items-baseline justify-between gap-2">
          <span className={`min-w-0 [overflow-wrap:anywhere] text-[13px] font-semibold ${apagada ? "text-white/60" : "text-white/85"}`}>{nombreDe(s.m)}</span>
          <span className="shrink-0 text-[11px] text-white/45">{s.m.grupo}</span>
        </div>
        <div className={`mt-1 ${apagada ? "text-white/50" : "text-white"}`}>
          <Chispa valores={s.puntos.map((p) => p?.valor ?? null)} referencia={s.curso} debiles={s.puntos.map((p) => Boolean(p?.corta))} color={apagada ? "currentColor" : ORO} />
        </div>
        {ultimo && tramo && (
          <p className="text-[11px] leading-snug text-white/60">
            <b className={apagada ? "text-white/65" : "text-white/85"}>{valorCon(ultimo.valor, s.porcentaje)}</b> en {tramo.etiqueta} ({tramo.minutos}′, {s.porcentaje && ultimo.aciertos !== null ? `${ultimo.aciertos} de ${recuento(ultimo.acciones, true)}` : recuento(ultimo.acciones, false)})
            {s.curso !== null && delta !== null && (
              <span className="block">
                {apagada ? (
                  <span className="text-white/50">Sin muestra · su temporada: {valorCorto(s.curso, s.porcentaje)}</span>
                ) : (
                  <>
                    {juicio} ({valorCorto(s.curso, s.porcentaje)}):{" "}
                    <Cambio delta={delta} umbral={umbral} mejorAlto={s.m.mejorAlto} texto={conSigno(delta, s.porcentaje || Math.abs(delta) >= 10 ? 1 : 2)} />
                  </>
                )}
              </span>
            )}
          </p>
        )}
      </li>
    );
  };

  /* La conclusión del bloque de temporadas: los grupos con 3 métricas o más, ordenados por cambio; los de 1 o 2, juntos al final (06/12/2026, expertos r2). */
  const gruposTemporada = (() => {
    if (!wys?.temporadas) return null;
    const firmes = wys.temporadas.grupos.filter((g) => g.n > 2).sort((a, b) => b.salto - a.salto);
    const pocas = wys.temporadas.grupos.filter((g) => g.n <= 2);
    const filasPocas = wys.temporadas.filas.filter((f) => pocas.some((g) => g.grupo === f.metrica.grupo));
    const otras = pocas.length ? { grupo: `Otras (${pocas.map((g) => g.grupo.toLowerCase()).join(", ")})`, salto: Math.round(media(filasPocas.map((f) => f.salto))), n: filasPocas.length } : null;
    const sube = firmes.find((g) => g.salto > 2) ?? null;
    const baja = [...firmes].reverse().find((g) => g.salto < -2) ?? null;
    return { firmes, otras, sube, baja };
  })();

  /* Lo que se ve de un plegable «Cómo se lee»: el texto largo, a un toque (06/12/2026, expertos r2). */
  const comoSeLee = (texto: React.ReactNode) => (
    <details className="mb-3 text-[12px] text-white/55">
      <summary className="cursor-pointer text-white/65">Cómo se lee</summary>
      <p className="mt-1 [overflow-wrap:anywhere]">{texto}</p>
    </details>
  );

  return (
    <div className="min-w-0 space-y-5 pb-10">
      {/* Valoraciones (05/12/2026): la nota, las áreas y los minutos están en su pestaña; aquí, sólo el enlace. */}
      {conValoraciones > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/65">
          <span className="min-w-0">La nota del cuerpo técnico partido a partido, por áreas y los minutos de cada partido ({conValoraciones} {conValoraciones === 1 ? "partido" : "partidos"}) están en Valoraciones.</span>
          <button type="button" onClick={irAValoraciones} className="inline-flex items-center gap-1 font-semibold text-[#D8B45A] underline underline-offset-2">
            Ver Valoraciones <ArrowRight size={13} />
          </button>
        </p>
      )}

      {/* ================= WYSCOUT ================= */}
      {cargandoWyscout && (
        <div className="space-y-3" role="status" aria-live="polite">
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/70">
            {tarda ? "Tarda más de lo normal: el servidor está leyendo los datos de Wyscout en frío. " : "Leyendo los datos de Wyscout y sus fotos semanales…"}
            {tarda && (
              <button
                type="button"
                onClick={() => {
                  setTarda(false);
                  setJugadores(null);
                  setVuelta((v) => v + 1);
                }}
                className="ml-1 font-semibold text-[#D8B45A] underline underline-offset-2"
              >
                Volver a intentar
              </button>
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.07]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.07]" />
            <div className="h-28 animate-pulse rounded-2xl bg-white/[0.07]" />
          </div>
        </div>
      )}

      {/* Lo primero (06/12/2026, expertos r2): las últimas semanas frente a su temporada, qué sube y qué baja, con su base. */}
      {!cargandoWyscout && wys?.ultimasSemanas && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white">
          <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">Últimas semanas frente a su temporada</h4>
          <p className="mb-1 text-[12px] text-white/55">
            Wyscout · del {diaMes(wys.ultimasSemanas.desde)} al {diaMes(wys.ultimasSemanas.hasta)}: {wys.ultimasSemanas.minutos}′ en {wys.ultimasSemanas.partidos} {wys.ultimasSemanas.partidos === 1 ? "partido" : "partidos"}, frente a su temporada ({wys.temporada.minutos}′), en percentil de los {wys.ultimasSemanas.n} {etiquetaPuesto.toLowerCase()} de la categoría.
          </p>
          {comoSeLee(
            <>Los dos valores, por 90′, puestos en percentil contra los {wys.ultimasSemanas.n} {etiquetaPuesto.toLowerCase()} de la categoría con {MINUTOS_MINIMOS}′ o más; las de ↓ ya vienen dadas la vuelta (alto es mejor). «Lo que sube» y «Lo que baja»: las que se mueven 10 puntos de percentil o más; un porcentaje de menos de 5 intentos no cuenta.</>,
          )}
          <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className="text-3xl font-black tabular-nums text-white">
              {wys.ultimasSemanas.indiceReciente} <span className="text-sm font-semibold text-white/50">percentil medio reciente</span>
            </p>
            <p className="text-[13px]">
              <Cambio
                delta={wys.ultimasSemanas.indiceReciente - wys.ultimasSemanas.indiceCurso}
                umbral={3}
                mejorAlto
                /* 05/12/2026 (expertos r1): «+0 sobre su temporada» no decía nada; sin cambio claro, la conclusión. */
                texto={
                  Math.abs(wys.ultimasSemanas.indiceReciente - wys.ultimasSemanas.indiceCurso) < 3
                    ? `igual que su temporada (${wys.ultimasSemanas.indiceCurso} de percentil medio)`
                    : `${wys.ultimasSemanas.indiceReciente - wys.ultimasSemanas.indiceCurso > 0 ? "+" : "−"}${Math.abs(wys.ultimasSemanas.indiceReciente - wys.ultimasSemanas.indiceCurso)} sobre su temporada (${wys.ultimasSemanas.indiceCurso})`
                }
              />
              <span className="text-white/50"> · en {wys.ultimasSemanas.filas.length} métricas{wys.ultimasSemanas.minutos < 450 ? " · muestra corta: tendencia" : ""}</span>
            </p>
          </div>
          {(() => {
            /* Un porcentaje de menos de 5 intentos no sube ni baja: es ruido. */
            const firme = (f: (typeof wys.ultimasSemanas.filas)[number]) => !(f.intentos != null && f.intentos < 5);
            const sube = wys.ultimasSemanas.filas.filter((f) => f.salto >= 10 && firme(f)).slice(0, 3);
            const baja = [...wys.ultimasSemanas.filas].reverse().filter((f) => f.salto <= -10 && firme(f)).slice(0, 3);
            if (!sube.length && !baja.length) {
              return <p className="text-[13px] text-white/70">Rinde como en su temporada: ninguna de las {wys.ultimasSemanas.filas.length} métricas se mueve 10 puntos de percentil o más.</p>;
            }
            return (
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  { t: "Lo que sube", color: VERDE, lista: sube },
                  { t: "Lo que baja", color: ROJO, lista: baja },
                ]
                  .filter((b) => b.lista.length)
                  .map((b) => (
                    <div key={b.t} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <p className="mb-1.5 text-[12px] font-bold" style={{ color: b.color }}>{b.t}</p>
                      <ul className="space-y-1.5">
                        {b.lista.map((f) => (
                          <li key={f.m.columna} className="text-[13px]" title={f.m.comoLeer}>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="min-w-0 [overflow-wrap:anywhere] text-white/85">{nombreDe(f.m)}</span>
                              <span className="shrink-0 tabular-nums font-semibold" style={{ color: b.color }}>p{f.pCurso} → p{f.pReciente}</span>
                            </div>
                            <p className="text-[11px] text-white/55">{valorCon(f.reciente, f.porcentaje)}{f.intentos != null ? ` (≈ ${Math.round((f.reciente / 100) * f.intentos)} de ${f.intentos})` : ""} en las últimas semanas · {valorCon(f.curso, f.porcentaje)} en la temporada</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
              </div>
            );
          })()}
        </section>
      )}

      {!cargandoWyscout && wys && hayTramos && (
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white">
          <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">Semana a semana en Wyscout</h4>
          <p className="mb-1 text-[12px] text-white/55">
            Wyscout · lo que hizo en cada uno de los {wys.tramos.length} tramos entre fotos semanales, por 90′; la discontinua es su temporada ({wys.temporada.minutos}′ en {wys.temporada.partidos} partidos). Métricas de {etiquetaPuesto.toLowerCase()}.
          </p>
          {comoSeLee(
            <>
              Cada punto es la resta de dos fotos de su fila acumulada: lo que hizo entre una descarga semanal y la siguiente, por 90′ (los porcentajes, con los intentos del tramo), redondeado al recuento entero de acciones. Los porcentajes de menos de {INTENTOS_MINIMOS} intentos no se pintan. Punto hueco: tramo de menos de {MINUTOS_MINIMOS}′ o de menos de {INTENTOS_FIRMES} intentos o acciones. Arriba van sólo las métricas con muestra en su último tramo ({INTENTOS_FIRMES} acciones o intentos y {MINUTOS_MINIMOS}′), de la que más se aleja de su temporada a la que menos; el resto, en «Sin muestra». {wys.tramos[0].inicial ? "El primer tramo junta las primeras jornadas: cuando empezaron las fotos ya venían sumadas. " : ""}Las marcadas con ↓: menos es mejor.
            </>,
          )}

          {resumenTramos && resumenTramos.firmes > 0 ? (
            <p className="mb-3 text-[13px] font-semibold text-white/85">
              En el último tramo ({resumenTramos.tramo.etiqueta}, {resumenTramos.tramo.minutos}′), de {resumenTramos.firmes} {resumenTramos.firmes === 1 ? "métrica" : "métricas"} con muestra suficiente,{" "}
              {resumenTramos.arriba === 0 && resumenTramos.abajo === 0
                ? "todas están en lo de su temporada."
                : `${resumenTramos.arriba} ${resumenTramos.arriba === 1 ? "mejora" : "mejoran"} su temporada y ${resumenTramos.abajo} ${resumenTramos.abajo === 1 ? "queda" : "quedan"} por debajo.`}
            </p>
          ) : (
            <p className="mb-3 text-[13px] font-semibold text-white/85">
              En el último tramo ({wys.tramos[wys.tramos.length - 1].etiqueta}, {wys.tramos[wys.tramos.length - 1].minutos}′) ninguna métrica llega a {INTENTOS_FIRMES} acciones con {MINUTOS_MINIMOS}′: todo es tendencia.
            </p>
          )}

          {/* Minutos de cada tramo: la base de todo lo de abajo */}
          <div className="mb-4">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">Minutos en cada tramo</p>
            {(() => {
              const conMuestra = wys.tramos.filter((t) => t.minutos >= MINUTOS_MINIMOS).length;
              return (
                <p className="mb-1 text-[12px] text-white/65">
                  {conMuestra} de {wys.tramos.length} tramos con {MINUTOS_MINIMOS}′ o más{conMuestra < wys.tramos.length ? "; los de menos, en gris, sólo dan tendencia" : ""}.
                </p>
              );
            })()}
            <div className="flex h-14 items-end gap-1">
              {wys.tramos.map((t) => {
                const max = Math.max(...wys.tramos.map((x) => x.minutos));
                const ps = partidosDelTramo(t);
                return (
                  <div key={t.clave} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${t.etiqueta}: ${t.minutos}′ en ${t.partidos} ${t.partidos === 1 ? "partido" : "partidos"}${ps.length ? ` · ${ps.map((p) => `${p.local ? "vs" : "@"} ${p.rival}`).join(", ")}` : ""}`}>
                    <span className="block rounded-t-sm" style={{ height: `${Math.max(4, (t.minutos / max) * 100)}%`, background: t.minutos < MINUTOS_MINIMOS ? "rgb(var(--rmcf-ink-rgb) / 0.3)" : AZUL }} />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex justify-between gap-2 text-[11px] text-white/50">
              <span className="min-w-0 [overflow-wrap:anywhere]">{wys.tramos[0].etiqueta} · {wys.tramos[0].minutos}′</span>
              <span className="min-w-0 text-right [overflow-wrap:anywhere]">{wys.tramos[wys.tramos.length - 1].etiqueta} · {wys.tramos[wys.tramos.length - 1].minutos}′</span>
            </div>
            {/* Cada tramo con sus partidos y su análisis (06/12/2026, expertos r2) */}
            {partidosJugados.length > 0 && (
              <details className="mt-2 text-[12px]" data-export-hide>
                <summary className="cursor-pointer text-white/65">Qué partidos hay en cada tramo (con su análisis)</summary>
                <ul className="mt-1.5 space-y-1">
                  {[...wys.tramos].reverse().map((t) => {
                    const ps = partidosDelTramo(t);
                    if (!ps.length) return null;
                    return (
                      <li key={t.clave} className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="tabular-nums text-white/55">{t.etiqueta} · {t.minutos}′: </span>
                        {ps.map((p, i) => (
                          <span key={`${p.iso}-${p.rival}`}>
                            {i > 0 ? " · " : ""}
                            <a href={urlPostDelPartido(p.iso, p.rival)} className="font-semibold text-[#D8B45A] underline-offset-2 hover:underline">
                              {p.local ? "vs" : "@"} {p.rival}
                            </a>
                            <span className="text-white/45"> ({p.min}′)</span>
                          </span>
                        ))}
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-1 text-[11px] text-white/45">Por fecha, entre la foto anterior y la del tramo; los minutos, los apuntados en Valoraciones.</p>
              </details>
            )}
          </div>

          <MarcoGrafico
            tipos={[
              { clave: "chispas", nombre: "Mini gráficos" },
              { clave: "tabla", nombre: "Tabla" },
            ]}
            tipo={tipoTramos}
            onTipo={(t) => setTipoTramos(t as "chispas" | "tabla")}
          >
            {tipoTramos === "chispas" ? (
              seriesVisibles.length > 0 ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{seriesVisibles.map((s) => tarjeta(s, false))}</ul> : null
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[32rem] text-[12px]">
                  <thead>
                    <tr className="text-left text-white/50">
                      <th className="sticky left-0 bg-[var(--rmcf-surface,#0B0F14)] px-2 py-1 font-semibold">Métrica</th>
                      {wys.tramos.map((t) => (
                        <th key={t.clave} className="whitespace-nowrap px-2 py-1 text-right font-semibold">
                          {t.etiqueta}
                          <span className="block font-normal text-white/40">{t.minutos}′</span>
                        </th>
                      ))}
                      <th className="whitespace-nowrap px-2 py-1 text-right font-semibold">Temporada<span className="block font-normal text-white/40">{wys.temporada.minutos}′</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...seriesVisibles, ...(todas ? seriesCortas : [])].map((s) => (
                      <tr key={s.m.columna} className="border-t border-white/10">
                        <td className="sticky left-0 max-w-[11rem] bg-[var(--rmcf-surface,#0B0F14)] px-2 py-1 text-white/80 [overflow-wrap:anywhere]">{nombreDe(s.m)}{s.porcentaje ? "" : " /90′"}</td>
                        {s.puntos.map((p, i) => (
                          <td key={wys.tramos[i].clave} className={`px-2 py-1 text-right tabular-nums ${p?.corta ? "text-white/40" : "text-white/80"}`} title={p ? (s.porcentaje ? `${p.aciertos ?? 0} de ${recuento(p.acciones, true)}` : `${recuento(p.acciones, false)} en ${wys.tramos[i].minutos}′`) : undefined}>
                            {p ? valorCorto(p.valor, s.porcentaje) : ""}
                          </td>
                        ))}
                        <td className="px-2 py-1 text-right font-semibold tabular-nums text-white/85">{s.curso !== null ? valorCorto(s.curso, s.porcentaje) : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-1 text-[11px] text-white/45">En gris: tramo corto o de menos de {INTENTOS_FIRMES} intentos o acciones (tendencia).</p>
              </div>
            )}
          </MarcoGrafico>

          {seriesFirmes.length > VISIBLES_DE_ENTRADA ? (
            <button type="button" onClick={() => setTodas((v) => !v)} className="mt-3 text-[12px] font-semibold text-[#D8B45A] underline underline-offset-2">
              {todas ? `Ver sólo las ${VISIBLES_DE_ENTRADA} que más se mueven` : `Ver las ${seriesFirmes.length} con muestra`}
            </button>
          ) : null}

          {/* Sin muestra: juntas, plegadas y en gris (06/12/2026, expertos r2) */}
          {seriesCortas.length > 0 && tipoTramos === "chispas" && (
            <details className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
              <summary className="cursor-pointer text-[12px] font-semibold text-white/60">
                Sin muestra en el último tramo ({seriesCortas.length} {seriesCortas.length === 1 ? "métrica" : "métricas"}): menos de {INTENTOS_FIRMES} acciones o de {MINUTOS_MINIMOS}′, sólo tendencia
              </summary>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{seriesCortas.map((s) => tarjeta(s, true))}</ul>
            </details>
          )}
        </section>
      )}

      {/* ================= ESTA TEMPORADA FRENTE A LA PASADA ================= */}
      {!cargandoWyscout && wys?.temporadas && gruposTemporada && (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white">
          <h4 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]"><History size={15} /> 26/27 frente a 25/26</h4>
          <p className="mb-1 text-[12px] text-white/55">
            Wyscout · su percentil en cada temporada, cada una contra su propia categoría ({etiquetaPuesto.toLowerCase()}). 25/26: {wys.temporadas.antes.minutos}′{wys.temporadas.antes.equipo ? ` (${wys.temporadas.antes.equipo})` : ""}{wys.temporadas.fiable ? "" : `, tendencia`} · 26/27: {wys.temporada.minutos}′{wys.temporada.minutos < 450 ? ", tendencia" : ""}.
          </p>
          {comoSeLee(
            <>Se compara su percentil, no el número, porque la liga y el rol cambian. 25/26: {wys.temporadas.antes.minutos}′ en {wys.temporadas.antes.partidos} partidos{wys.temporadas.fiable ? "" : ` (menos de ${MINUTOS_MINIMOS_ANTERIOR}′: tendencia)`}; 26/27: {wys.temporada.minutos}′ en {wys.temporada.partidos}{wys.temporada.minutos < 450 ? " (menos de 450′: tendencia)" : ""}. Las de ↓ ya vienen dadas la vuelta (subir es mejorar). Los grupos con 1 o 2 métricas van juntos al final, en gris: con tan pocas, su media no dice nada del grupo.</>,
          )}
          <p className="mb-1 text-2xl font-black leading-tight tabular-nums sm:text-3xl" style={{ color: wys.temporadas.salto > 2 ? VERDE : wys.temporadas.salto < -2 ? ROJO : undefined }}>
            {wys.temporadas.salto === 0 ? (
              <>Igual que en 25/26 <span className="block text-sm font-semibold leading-snug text-white/50 sm:inline">de media en {wys.temporadas.filas.length} métricas: sube en unas y baja en otras</span></>
            ) : (
              <>
                {wys.temporadas.salto > 0 ? "+" : "−"}
                {Math.abs(wys.temporadas.salto)} <span className="text-sm font-semibold leading-snug text-white/50">puntos de percentil de media en {wys.temporadas.filas.length} métricas</span>
              </>
            )}
          </p>
          {(gruposTemporada.sube || gruposTemporada.baja) && (
            <p className="mb-3 text-[13px] font-semibold text-white/85 [overflow-wrap:anywhere]">
              {gruposTemporada.sube ? `Donde más sube: ${gruposTemporada.sube.grupo.toLowerCase()} (+${gruposTemporada.sube.salto} en ${gruposTemporada.sube.n} métricas)` : ""}
              {gruposTemporada.sube && gruposTemporada.baja ? "; " : ""}
              {gruposTemporada.baja ? `${gruposTemporada.sube ? "donde más baja" : "Donde más baja"}: ${gruposTemporada.baja.grupo.toLowerCase()} (−${Math.abs(gruposTemporada.baja.salto)} en ${gruposTemporada.baja.n})` : ""}.
            </p>
          )}
          <MarcoGrafico
            tipos={[
              { clave: "grupos", nombre: "Por grupos" },
              { clave: "metricas", nombre: "Métrica a métrica" },
            ]}
            tipo={tipoTemporadas}
            onTipo={(t) => setTipoTemporadas(t as "grupos" | "metricas")}
          >
            {tipoTemporadas === "grupos" ? (
              <ul className="space-y-2">
                {[...gruposTemporada.firmes.map((g) => ({ g, gris: false })), ...(gruposTemporada.otras ? [{ g: gruposTemporada.otras, gris: true }] : [])].map(({ g, gris }) => {
                  const ancho = Math.min(50, (Math.abs(g.salto) / 50) * 50);
                  const color = !gris && g.salto > 2 ? VERDE : !gris && g.salto < -2 ? ROJO : "rgb(var(--rmcf-ink-rgb) / 0.4)";
                  return (
                    <li key={g.grupo} className={`text-[13px] ${gris ? "opacity-80" : ""}`}>
                      <div className="mb-0.5 flex items-baseline justify-between gap-2">
                        <span className={`min-w-0 [overflow-wrap:anywhere] ${gris ? "text-white/55" : "text-white/80"}`}>{g.grupo} <span className="text-[11px] text-white/45">· {g.n} {g.n === 1 ? "métrica" : "métricas"}{gris ? ": pocas, tendencia" : ""}</span></span>
                        <span className={`shrink-0 font-semibold tabular-nums ${gris ? "text-white/50" : ""}`} style={{ color: gris ? undefined : g.salto > 2 ? VERDE : g.salto < -2 ? ROJO : undefined }}>{g.salto > 0 ? "+" : g.salto < 0 ? "−" : ""}{Math.abs(g.salto)}</span>
                      </div>
                      <span className="relative block h-2.5 rounded-full bg-white/10">
                        <span className="absolute inset-y-0 left-1/2 w-px bg-white/40" />
                        <span className="absolute inset-y-0 rounded-full" style={{ left: g.salto >= 0 ? "50%" : `${50 - ancho}%`, width: `${ancho}%`, background: color }} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="space-y-1.5">
                {[...wys.temporadas.filas].sort((a, b) => b.salto - a.salto).map((f) => {
                  const porcentaje = f.metrica.unidad === "porcentaje";
                  return (
                    <li key={f.metrica.columna} className="text-[13px]" title={f.metrica.comoLeer}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 [overflow-wrap:anywhere] text-white/85">{nombreDe(f.metrica)}</span>
                        <span className="shrink-0 tabular-nums">
                          <span className="text-white/60">p{f.percentilAntes} → p{f.percentilAhora} </span>
                          <b style={{ color: f.salto > 2 ? VERDE : f.salto < -2 ? ROJO : undefined }}>{f.salto > 0 ? "+" : f.salto < 0 ? "−" : ""}{Math.abs(f.salto)}</b>
                        </span>
                      </div>
                      <p className="text-[11px] text-white/50">
                        {porcentaje ? `${coma(f.antes, 1)} % → ${coma(f.ahora, 1)} %` : tipoDeColumna(f.metrica.columna) === "tasa" ? `${valorCorto(f.antes, false)} → ${valorCorto(f.ahora, false)} por 90′` : `${valorCorto(f.antes, false)} → ${valorCorto(f.ahora, false)}`}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </MarcoGrafico>
        </section>
      )}

      {/* Wyscout ya leído y sin nada de este jugador: lo que vendrá, en una línea */}
      {!cargandoWyscout && !hayAlgoWyscout && (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/60">
          Su evolución en Wyscout sale en cuanto haya dos fotos semanales con minutos suyos: la foto se toma con cada descarga semanal de Wyscout.
        </p>
      )}

      {/* Opta (09/11/2026), partido a partido; desde el 06/12/2026 al final: arriba, lo que sube y lo que baja (expertos r2). */}
      <OptaTendencia nombre={nombre} apodo={apodo} />
    </div>
  );
}
