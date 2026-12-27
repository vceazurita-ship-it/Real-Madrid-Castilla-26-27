"use client";

/*
| ÁREA DE MEJORA (05/11/2026)
|
| La pestaña de la ficha individual que responde a «¿dónde está y qué le
| falta?». Todo sale de lo que ya hay:
|
| - Wyscout de la categoría (/api/data-analisis): percentil en cada métrica de
|   su puesto contra dos grupos — toda la categoría del puesto y los de su
|   edad ±3 años —, agrupado por momento del juego.
| - Valoraciones: la nota partido a partido y su tendencia.
| - Élite (Primera, Premier, Serie A y Champions —esta desde el 29/11/2026—,
|   ±3 años, mismo puesto): /api/data-elite, de la descarga mensual en
|   `public/data/wys-elite/<liga>`. Una liga sin descarga no se pinta (lo que
|   no tiene dato no se nombra).
*/

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Crosshair, Sparkles, TrendingUp } from "lucide-react";

import { traeJson } from "@/lib/hojaCsv";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { casaNombre } from "@/lib/data-analisis/once";
import { GRUPOS_JUGADOR, MINUTOS_MINIMOS, PUESTOS, puestoDe, volumenDelPorcentaje } from "@/lib/data-analisis/individual";

/** Los minutos con los que se compara en toda la pestaña. */
const MINUTOS_COMPARA = 450;

/*
| LA FASE DEL JUEGO EN LA RADIOGRAFÍA DE WYSCOUT (30/11/2026, el analista: «una
| comparativa general y otras más específicas por fases del juego que con un
| clic se puedan cambiar»). Cada fase, los grupos de métricas de Wyscout que la
| cuentan; «Balón parado» y «Disciplina» sólo en la general.
*/
type FaseW = "general" | "finalizar" | "crear" | "construir" | "defender" | "presion" | "porteria";
const FASES_W: { clave: FaseW; nombre: string; grupos: string[]; titulo: string }[] = [
  { clave: "general", nombre: "General", grupos: [], titulo: "Todas las métricas de su puesto" },
  { clave: "finalizar", nombre: "Finalizar", grupos: ["Valor gol", "Ocupación del área"], titulo: "Goles, xG, remates y toques en el área" },
  { clave: "crear", nombre: "Crear", grupos: ["Creación"], titulo: "Asistencias, xA, pases clave, centros y regates" },
  { clave: "construir", nombre: "Progresar y circular", grupos: ["Progresión", "Circulación"], titulo: "Pases, pases progresivos, conducciones y pases al último tercio" },
  { clave: "defender", nombre: "Defender y duelos", grupos: ["Defensa", "Duelos"], titulo: "Duelos, aéreos, intercepciones y entradas" },
  { clave: "presion", nombre: "Presión y transición", grupos: ["Presión y transición"], titulo: "Recuperaciones altas, contraataques y pérdidas" },
  { clave: "porteria", nombre: "Portería", grupos: ["Portería"], titulo: "Paradas, goles evitados y salidas" },
];
const enFaseW = (fase: FaseW, grupo: string) => fase === "general" || FASES_W.find((f) => f.clave === fase)!.grupos.includes(grupo);
/** Acciones mínimas para dar una carencia por firme: un solo corte en el filtro, en «A vigilar» y en el rótulo «tendencia». */
const MUESTRA_MIN = 15;
/** Por debajo de este percentil es carencia real; de ahí a p65 es «en la media» y no lleva tarea. */
const P_CARENCIA = 35;

/*
| QUÉ ENTRENAMOS (05/11/2026): cada área de mejora acaba en un objetivo de
| campo con su criterio de éxito (la mediana de su edad). Por grupo de
| métricas; el cuerpo técnico lo concreta en la tarea.
*/
const ENTRENAR: { patron: RegExp; tarea: string; medir: string }[] = [
  /* 06/12/2026 (expertos r2): «Acciones de ataque exitosas» se quedaba sin «Qué entrenamos». */
  { patron: /acciones de ataque/i, tarea: "Ataque en el último tercio 4c4+2 comodines: acabar cada posesión en remate, centro o pase dentro del área", medir: "posesiones suyas que acaban en remate, centro o pase al área" },
  { patron: /toques en el área|entradas al área/i, tarea: "Ataque al área en centro lateral y pase atrás: llegar a tiempo al primer palo, al punto de penalti y al segundo palo", medir: "toques dentro del área" },
  { patron: /centro/i, tarea: "Centro tras ganar línea de fondo con dos rematadores atacando primer y segundo palo", medir: "centros que llegan a un compañero dentro del área" },
  { patron: /conduc|progresi/i, tarea: "Rondo de progresión 4c4+3: fijar y conducir hasta 10 m cuando haya espacio a la espalda del medio", medir: "conducciones que superan una línea" },
  { patron: /regate/i, tarea: "1c1 en banda con apoyo: encarar, amagar y salir por fuera o por dentro", medir: "regates completados" },
  { patron: /aére|cabez/i, tarea: "Duelos aéreos en centros laterales: tiempo de salto y orientación del cuerpo", medir: "duelos aéreos ganados" },
  { patron: /duelo/i, tarea: "Duelos 1c1 en carril con portería pequeña: proteger con el cuerpo y salir hacia dentro", medir: "duelos ganados" },
  { patron: /remate|tiro|goles|xg/i, tarea: "Finalización tras pase atrás y tras conducción, con portero: atacar el espacio entre central y lateral", medir: "remates a puerta" },
  { patron: /área|último tercio|profundidad|asist|xa\b|clave|desmarque/i, tarea: "Último pase en superioridad (3c2 en el último tercio): elegir entre pase atrás, pase al hueco o pared", medir: "pases que dejan a un compañero rematando" },
  { patron: /pase|circula/i, tarea: "Juego de posición 5c5+3 a dos toques: perfil abierto antes de recibir y pase al pie del compañero libre", medir: "pases al pie con perfil abierto" },
  { patron: /falta|tarjeta|amarilla/i, tarea: "Defensa sin falta: temporizar, orientar hacia fuera y no entrar al balón dividido por detrás", medir: "faltas cometidas" },
  { patron: /presi|pérdida|transici|recupera.*alt/i, tarea: "Transición tras pérdida 4c4: presión en 5 segundos sobre el poseedor, cerrando su pase hacia delante", medir: "recuperaciones en los 5 segundos siguientes a perder" },
  { patron: /intercep|recupera|entrada|defens|despej|bloque/i, tarea: "Defensa del lado débil en 6c6: cerrar la línea de pase interior y anticipar al que recibe de espaldas", medir: "anticipaciones e interceptaciones" },
];
/** La tarea que mide lo mismo que falta. */
const tareaDe = (nombre: string) => ENTRENAR.find((e) => e.patron.test(nombre)) ?? null;
import { indiceDe, percentilesDe, type Percentil } from "@/lib/comparativa-u21";
import type { RatingsSeason } from "@/lib/ratings/types";
import { RadiografiaPercentiles } from "@/components/data/visual/RadiografiaPercentiles";
import { ComparaElite, cunasDe, idElite, type JugadorElite } from "@/components/individual/ComparaElite";
import { DatosDePartido, usePartidoElegido } from "@/components/individual/DatosDePartido";
import { EnlacesDeTrabajo } from "@/components/individual/EnlacesDeTrabajo";
import { OptaPuesto } from "@/components/individual/OptaPuesto";
import { AccionesPorTipo } from "@/components/individual/AccionesPorTipo";
import { PartidoAPartido } from "@/components/individual/PartidoAPartido";
import { ComoComparamos, Pastillas, percentilEnPalabras } from "@/components/individual/CompararCon";
import { MapaDosEjes, type PuntoMapa } from "@/components/data/visual/MapaDosEjes";
import { MarcoGrafico, usePesos, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import type { Puesto } from "@/lib/data-analisis/individual";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
const ORO = "#D8B45A";
const AZUL = "#4F8FE8";
const ROJO = "#E5484D";
const VERDE = "#1B9E77";
/* Primera, Premier, Serie A y Champions: colores que no se confunden con bueno (verde) y malo (rojo), ni con la categoría (azul). */
const COLOR_LIGA: Record<string, string> = { Primera: "#A78BFA", Premier: "#22D3EE", "Serie A": "#F472B6", Champions: "#94A3B8", "Ligue 1": "#34D399" };
const colorLiga = (liga: string) => COLOR_LIGA[liga] ?? "#A78BFA";

/** /api/data-elite: los «Search results» de Primera, Premier, Serie A y Champions, menores de 28 con 450′ (270′ en la Champions). */
type Elite = {
  actualizado: string | null;
  ligas: { liga: string; minutos?: number; jugadores: FilaJugador[] }[];
  todos?: { liga: string; jugadores: FilaJugador[] }[];
};

/*
| «Se parece a»: el estilo, no el nivel. Cada métrica del puesto se pasa a
| z-score dentro del grupo (él + los de élite de su puesto y edad) y se mide
| el coseno entre perfiles: dos jugadores con la misma forma de jugar se
| parecen aunque uno haga todo el doble.
*/
function parecidos(yo: FilaJugador, otros: FilaJugador[], columnas: string[], cuantos = 3) {
  const todos = [yo, ...otros];
  const cols = columnas.filter((c) => todos.filter((j) => typeof j.datos[c] === "number").length >= todos.length * 0.8);
  if (cols.length < 5) return [];
  const est = cols.map((c) => {
    const v = todos.map((j) => j.datos[c] ?? 0);
    const m = media(v);
    const d = Math.sqrt(media(v.map((x) => (x - m) ** 2))) || 1;
    return { c, m, d };
  });
  const vec = (j: FilaJugador) => est.map(({ c, m, d }) => ((j.datos[c] ?? m) - m) / d);
  const a = vec(yo);
  const na = Math.hypot(...a) || 1;
  return otros
    .map((j) => {
      const b = vec(j);
      const sim = a.reduce((s2, x, i) => s2 + x * b[i], 0) / (na * (Math.hypot(...b) || 1));
      return { j, sim };
    })
    .sort((x, y) => y.sim - x.sim)
    .slice(0, cuantos);
}

/*
| Los dos ejes del mapa de cada puesto (05/11/2026): lo que un entrenador
| pregunta de él, cada eje una media de percentiles de grupos de métricas.
*/
const EJES: Record<Puesto, { x: string; y: string; gx: string[]; gy: string[]; rotulos: { ambos: string; soloX: string; soloY: string; nada: string; nadaCorto?: string } } | null> = {
  POR: null,
  CEN: { x: "Salida de balón", y: "Defensa", gx: ["Progresión", "Circulación"], gy: ["Defensa", "Duelos"], rotulos: { ambos: "Completos", soloX: "Constructores", soloY: "Defensivos", nada: "Por debajo en las dos", nadaCorto: "Por debajo" } },
  LAT: { x: "Ataque", y: "Defensa", gx: ["Creación", "Progresión", "Ocupación del área"], gy: ["Defensa", "Duelos"], rotulos: { ambos: "Completos", soloX: "Carrileros", soloY: "Defensivos", nada: "Por debajo en las dos", nadaCorto: "Por debajo" } },
  MED: { x: "Construcción", y: "Recuperación", gx: ["Circulación", "Progresión", "Creación"], gy: ["Defensa", "Duelos", "Presión y transición"], rotulos: { ambos: "Box to box", soloX: "Organizadores", soloY: "Destructores", nada: "Por debajo en las dos", nadaCorto: "Por debajo" } },
  BAN: { x: "Creación", y: "Gol", gx: ["Creación", "Progresión"], gy: ["Valor gol", "Ocupación del área"], rotulos: { ambos: "Completos", soloX: "Creadores", soloY: "Finalizadores", nada: "Por debajo en las dos", nadaCorto: "Por debajo" } },
  DEL: { x: "Gol", y: "Juego asociado", gx: ["Valor gol", "Ocupación del área"], gy: ["Creación", "Circulación", "Duelos"], rotulos: { ambos: "Completos", soloX: "Rematadores", soloY: "Asociativos", nada: "Por debajo en las dos", nadaCorto: "Por debajo" } },
};

/** Percentil de cada valor dentro de la lista (0 el peor, 100 el mejor). */
function aRango(vals: number[]) {
  const orden = [...vals].sort((a, b) => a - b);
  return vals.map((v) => (vals.length < 2 ? 50 : (100 * orden.indexOf(v)) / (vals.length - 1)));
}

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

/** La nota de cada partido, con su media móvil de tres. */
function Tendencia({ puntos }: { puntos: { fecha: string; rival: string; nota: number }[] }) {
  if (puntos.length < 2) return null;

  const an = 560;
  const al = 150;
  const x = (i: number) => 24 + (i * (an - 48)) / (puntos.length - 1);
  const y = (v: number) => al - 20 - ((v - 3) / 7) * (al - 40);
  const movil = puntos.map((_, i) => media(puntos.slice(Math.max(0, i - 2), i + 1).map((p) => p.nota)));

  return (
    <svg viewBox={`0 0 ${an} ${al}`} className="h-auto w-full" role="img" aria-label="Nota por partido">
      {[4, 5.5, 7, 8.5, 10].map((v) => (
        <g key={v}>
          <line x1={20} x2={an - 10} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.1} />
          <text x={2} y={y(v)} fontSize="10" dominantBaseline="middle" fill="currentColor" fillOpacity={0.55}>{String(v).replace(".", ",")}</text>
        </g>
      ))}
      <polyline points={movil.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={ORO} strokeWidth={2.5} strokeLinecap="round" />
      {puntos.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.nota)} r={4} fill={p.nota >= 7 ? VERDE : p.nota >= 5.5 ? AZUL : ROJO}>
          <title>{`${p.fecha} · ${p.rival}: ${coma(p.nota)}`}</title>
        </circle>
      ))}
    </svg>
  );
}

/**
 * Lo de Wyscout que no depende de los mandos del mapa (05/12/2026): su fila,
 * las dos poblaciones y lo que le distingue y le falta. Lo usa la pestaña y,
 * con `useResumenMejora`, el borrador del Informe (las mismas cifras).
 */
export function analisisWyscout(jugadores: FilaJugador[], nombre: string, apodo?: string) {
  const actuales = jugadores.filter((j) => j.temporada === "actual");
  /*
   * Primero entre los del Castilla (27/11/2026): buscando en toda la categoría,
   * Adrián Pérez casaba con el del Águilas, Diego Arroyo con uno del Racing de
   * Ferrol y Fran Santamaría con uno del Avilés. Fuera, sólo si en el Castilla
   * no está (un fichaje que aún sale con su equipo anterior).
   */
  const delCastilla = actuales.filter((j) => /castilla|real madrid ii\b/i.test(String(j.equipo)));
  const busca = (lista: FilaJugador[]) => casaNombre(nombre, lista, (j) => j.jugador) ?? (apodo ? casaNombre(apodo, lista, (j) => j.jugador) : null);
  /* Fuera del Castilla, además, el nombre de pila tiene que empezar igual (Diego Arroyo no es Roberto Arroyo). */
  const fuera = busca(actuales);
  const pila = (n: string) => n.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toLowerCase();
  const fila = busca(delCastilla) ?? (fuera && [nombre, apodo ?? ""].some((n) => n && pila(n) === pila(fuera.jugador)) ? fuera : null);

  if (!fila) return null;

  const puesto = puestoDe(fila.posicion);
  /* Una sola población (05/11/2026): 450′ en todo, como el mapa y la élite. Antes convivían 90′ y 450′ y el mismo jugador salía 78 en un sitio y 88 en otro. */
  const conMinutos = actuales.filter((j) => j.minutos >= MINUTOS_COMPARA && puestoDe(j.posicion) === puesto);
  const delPuesto = conMinutos.length >= 15 ? conMinutos : actuales.filter((j) => j.minutos >= MINUTOS_MINIMOS && puestoDe(j.posicion) === puesto);
  const minimo = conMinutos.length >= 15 ? MINUTOS_COMPARA : MINUTOS_MINIMOS;
  const deSuEdad = delPuesto.filter((j) => j.edad > 0 && Math.abs(j.edad - fila.edad) <= 3);

  const contraTodos = percentilesDe(fila, delPuesto, puesto);
  const contraEdad = percentilesDe(fila, deSuEdad, puesto);

  const grupos = GRUPOS_JUGADOR.map((g) => ({
    grupo: g,
    todos: contraTodos.filter((p) => p.metrica.grupo === g).map((p) => p.percentil),
    edad: contraEdad.filter((p) => p.metrica.grupo === g).map((p) => p.percentil),
  })).filter((g) => g.todos.length);

  /* De cuántas acciones sale cada porcentaje (05/11/2026): «88,9 %» de 9 centros no es una fortaleza. */
  const baseDe = (p: Percentil) => {
    if (p.metrica.unidad !== "porcentaje") {
      /* Por 90′ → total de la temporada: «≈ 8 en 646′». */
      return { total: Math.round((p.valor * fila.minutos) / 90), aciertos: null as number | null };
    }
    const v = volumenDelPorcentaje(fila, p.metrica.columna);
    if (v.cuantas === null) return null;
    const total = Math.round((v.cuantas * fila.minutos) / 90);
    return { total, aciertos: Math.round((p.valor / 100) * total) as number | null };
  };
  /* Uno por grupo (05/11/2026): tres «acierto de pase» seguidos decían lo mismo. */
  const unoPorGrupo = (lista: Percentil[]) => lista.filter((p, i) => lista.findIndex((q) => q.metrica.grupo === p.metrica.grupo) === i);
  /* Puesto entre los de su edad: «16º de 17». */
  const puestoEnEdad = (p: Percentil) => Math.max(1, Math.round((1 - p.percentil / 100) * (deSuEdad.length - 1)) + 1);
  const ordenados = [...contraEdad]
    .filter((p) => !/penalti/i.test(p.metrica.nombre))
    /* Una acción que ni la mediana de su edad haría 10 veces en sus minutos es demasiado rara para juzgarla (07/11/2026, jueces). */
    .filter((p) => {
      if (p.metrica.unidad === "porcentaje") return true;
      const vals = deSuEdad.map((j) => j.datos[p.metrica.columna]).filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
      const med = vals.length ? vals[Math.floor(vals.length / 2)] : 0;
      return Math.max(med, p.valor) * fila.minutos / 90 >= 10;
    })
    .filter((p) => p.metrica.unidad !== "porcentaje" || (baseDe(p)?.total ?? 0) >= 15)
    .sort((a, b) => b.percentil - a.percentil);

  const mediana = (p: Percentil) => {
    const vals = deSuEdad.map((j) => j.datos[p.metrica.columna]).filter((v): v is number => typeof v === "number").sort((a, b) => a - b);
    return vals.length ? vals[Math.floor(vals.length / 2)] : null;
  };

  return {
    delPuesto,
    deSuEdad,
    cunas: cunasDe(contraTodos),
    fila,
    puesto,
    nPuesto: delPuesto.length,
    nEdad: deSuEdad.length,
    indiceTodos: indiceDe(contraTodos),
    indiceEdad: indiceDe(contraEdad),
    grupos,
    minimo,
    fuertes: unoPorGrupo(ordenados).slice(0, 3).map((p) => ({ p, mediana: mediana(p), base: baseDe(p), puesto: puestoEnEdad(p) })),
    /* Carencias firmes (15 acciones o más) con tarea; las de muestra corta, aparte y sin tarea (07/11/2026, jueces). */
    mejora: unoPorGrupo([...ordenados].reverse())
      .map((p) => ({ p, mediana: mediana(p), base: baseDe(p), puesto: puestoEnEdad(p) }))
      .filter((x) => !(x.base && x.base.total < MUESTRA_MIN) && x.p.percentil < P_CARENCIA)
      .slice(0, 3),
    vigilar: unoPorGrupo([...ordenados].reverse())
      .slice(0, 6)
      .map((p) => ({ p, base: baseDe(p) }))
      .filter((x) => x.base && x.base.total < MUESTRA_MIN && x.p.percentil < 40)
      .slice(0, 3),
    contraEdad,
  };
}

/*
| LO DE ÁREA DE MEJORA EN UNA LÍNEA (05/12/2026, expertos: el borrador del
| Informe no llevaba ninguna cifra). Las mismas fortalezas y carencias que la
| pestaña, cada una con su percentil, su puesto entre los de su edad, su base
| y, en las carencias, «Qué entrenamos».
*/
export type ResumenMejora = { nEdad: number; minutos: number; fuente: string; fuertes: string[]; carencias: { texto: string; tarea: string | null }[] };

type Wy = NonNullable<ReturnType<typeof analisisWyscout>>;

function lineaMejora(x: Wy["fuertes"][number], a: Wy) {
  const { p, base, puesto } = x;
  const cifra =
    p.metrica.unidad === "porcentaje"
      ? `${coma(p.valor, 1)} %${base?.aciertos != null ? ` (≈ ${base.aciertos} de ${base.total})` : ""}`
      : `${coma(p.valor, Math.abs(p.valor) >= 10 ? 1 : 2)} por 90′${base ? ` (≈ ${base.total} en ${a.fila.minutos}′)` : ""}`;
  return `${p.metrica.nombre.replace(/ %$/, "")}: p${Math.round(p.percentil)}, ${puesto}º de los ${a.nEdad} de su edad · ${cifra}`;
}

export function resumenMejora(a: Wy): ResumenMejora {
  return {
    nEdad: a.nEdad,
    minutos: a.fila.minutos,
    fuente: `Wyscout, temporada (${a.fila.minutos}′), frente a los ${a.nEdad} de su puesto y edad (±3 años, ${a.minimo}′ o más)`,
    fuertes: a.fuertes.map((x) => lineaMejora(x, a)),
    carencias: a.mejora.map((x) => ({ texto: lineaMejora(x, a), tarea: tareaDe(x.p.metrica.nombre)?.tarea ?? null })),
  };
}

/** Para el Informe: pide Wyscout (la misma caché que la pestaña) sólo si `activo`. */
export function useResumenMejora(nombre: string, apodo: string | undefined, activo: boolean) {
  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);
  useEffect(() => {
    if (!activo || jugadores) return;
    let vivo = true;
    traeJson<{ jugadores?: FilaJugador[] }>("/api/data-analisis")
      .then((r) => vivo && setJugadores(r?.jugadores ?? []))
      .catch(() => vivo && setJugadores([]));
    return () => {
      vivo = false;
    };
  }, [activo, jugadores]);
  return useMemo(() => {
    if (!jugadores?.length) return null;
    const a = analisisWyscout(jugadores, nombre, apodo);
    return a && (a.fuertes.length || a.mejora.length) ? resumenMejora(a) : null;
  }, [jugadores, nombre, apodo]);
}

export function AreaMejora({
  nombre,
  apodo,
  idJugador,
  ratings,
}: {
  nombre: string;
  apodo?: string;
  idJugador: string;
  ratings: RatingsSeason | null;
}) {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  /* 05/12/2026 (el analista: «no veo cómo hacer de un partido en lugar del sumatorio de todos»): el partido elegido arriba manda en los bloques de Opta. */
  const partidoElegido = usePartidoElegido(nombre, apodo);
  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);
  const [elite, setElite] = useState<Elite | null>(null);
  const [sinDatos, setSinDatos] = useState(false);
  /* Gráficos pinchables (06/11/2026): tipo de visualización y ponderación, recordados en el aparato. */
  const [tipoRadiografia, setTipoRadiografia] = useTipoGrafico("radiografia", "pizza", ["pizza", "barras"] as const);
  const [tipoMapa, setTipoMapa] = useTipoGrafico("mapa-mejora", "mapa", ["mapa", "ranking"] as const);
  const [pesosMapa, setPesosMapa] = usePesos("mapa-mejora");
  /* Filtro de edad del mapa de su puesto (07/11/2026): «de X a Y años»; null = sin tope. */
  const [edadMapa, setEdadMapa] = useState<{ desde: number | null; hasta: number | null }>({ desde: null, hasta: null });
  /* La carga en frío (07/11/2026, jueces): un recuadro mudo parecía un hueco; a los 20 s se dice que tarda. */
  const [tarda, setTarda] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    const reloj = setTimeout(() => setTarda(true), 20_000);
    return () => clearTimeout(reloj);
  }, [vuelta]);

  useEffect(() => {
    let vivo = true;
    /* En frío la primera respuesta puede llegar sin jugadores (05/11/2026): se
       decía «no está en Wyscout» de alguien que sí está. Se reintenta y, si
       no llegan, se dice que no han llegado. */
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
      if (!vivo) return;
      setJugadores(lista ?? []);
      setSinDatos(!lista);
    });
    fetch("/api/data-elite?todos=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((e: Elite | null) => vivo && e?.ligas?.length && setElite(e))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [vuelta]);

  const analisis = useMemo(() => {
    if (!jugadores?.length) return null;
    const wy = analisisWyscout(jugadores, nombre, apodo);
    if (!wy) return null;
    const { fila, puesto, delPuesto } = wy;

    /* El mapa: todos los de su puesto con 450′, cada eje re-escalado a percentil. */
    const ejes = EJES[puesto];
    let mapa: { puntos: PuntoMapa[]; ejes: NonNullable<typeof ejes>; n: number; nTotal: number; edades: number[]; elFuera: boolean } | null = null;
    if (ejes) {
      /* Con filtro de edad se ordena sólo entre los de esa edad (él siempre dentro). */
      const filtrando = edadMapa.desde !== null || edadMapa.hasta !== null;
      const base = filtrando
        ? delPuesto.filter((j) => j === fila || (j.edad > 0 && (edadMapa.desde === null || j.edad >= edadMapa.desde) && (edadMapa.hasta === null || j.edad <= edadMapa.hasta)))
        : delPuesto;
      const conEl = base.some((j) => j === fila) ? base : [...base, fila];
      const crudos = conEl.map((j) => {
        const ps = percentilesDe(j, base, puesto);
        /* Media de cada grupo y, entre grupos, con el peso elegido (1 por defecto). */
        const m = (gs: string[]) => {
          let suma = 0;
          let pesoTotal = 0;
          for (const g of gs) {
            const vals = ps.filter((p) => p.metrica.grupo === g).map((p) => p.percentil);
            const w = pesosMapa[g] ?? 1;
            if (!vals.length || w <= 0) continue;
            suma += media(vals) * w;
            pesoTotal += w;
          }
          return pesoTotal ? suma / pesoTotal : 0;
        };
        return { j, x: m(ejes.gx), y: m(ejes.gy) };
      });
      const elFuera = filtrando && !(fila.edad > 0 && (edadMapa.desde === null || fila.edad >= edadMapa.desde) && (edadMapa.hasta === null || fila.edad <= edadMapa.hasta));
      const rx = aRango(crudos.map((c) => c.x));
      const ry = aRango(crudos.map((c) => c.y));
      mapa = {
        ejes,
        /* Él entra siempre; si su edad cae fuera del filtro no se cuenta en «los n de esa edad». */
        elFuera,
        n: conEl.length - (elFuera ? 1 : 0),
        nTotal: delPuesto.length,
        edades: delPuesto.map((j) => j.edad).filter((e) => e > 0),
        puntos: crudos.map((c, i) => ({
          id: `${c.j.jugador}|${c.j.equipo}`,
          nombre: c.j.jugador,
          x: rx[i],
          y: ry[i],
          propio: c.j === fila,
          detalle: `${c.j.equipo} · ${c.j.edad} años · ${c.j.minutos}′`,
        })),
      };
    }

    return { ...wy, mapa };
  }, [jugadores, nombre, apodo, pesosMapa, edadMapa]);

  const notas = useMemo(() => {
    if (!ratings) return [];
    return Object.values(ratings.matches)
      .map((m) => ({ m, r: m.players[idJugador] }))
      .filter(({ r }) => r && r.rating > 0 && !r.unrated)
      .sort((a, b) => a.m.match.date.localeCompare(b.m.match.date))
      .map(({ m, r }) => ({ fecha: m.match.date.slice(5).split("-").reverse().join("/"), rival: m.match.opponent, nota: r!.rating }));
  }, [ratings, idJugador]);

  const tendencia = notas.length >= 4 ? media(notas.slice(-3).map((n) => n.nota)) - media(notas.slice(0, -3).map((n) => n.nota)) : null;

  /* Élite: percentil de su valor dentro de los de cada liga (Primera, Premier, Serie A, Champions) de su puesto y edad. */
  const contraElite = useMemo(() => {
    if (!elite || !analisis) return [];
    return elite.ligas
      .map((liga) => {
        const pares = liga.jugadores.filter((j) => puestoDe(j.posicion) === analisis.puesto && Math.abs(j.edad - analisis.fila.edad) <= 3);
        if (pares.length < 5) return null;
        const ps = percentilesDe(analisis.fila, pares, analisis.puesto);
        return {
          liga: liga.liga,
          n: pares.length,
          indice: indiceDe(ps),
          grupos: GRUPOS_JUGADOR.map((g) => media(ps.filter((p) => p.metrica.grupo === g).map((p) => p.percentil))),
          parecidos: parecidos(analisis.fila, pares, analisis.contraEdad.map((p) => p.metrica.columna)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [elite, analisis]);

  const eliteJugadores = useMemo<JugadorElite[]>(() => (elite ? elite.ligas.flatMap((l) => l.jugadores.map((j) => ({ ...j, liga: l.liga }))) : []), [elite]);
  /* El buscador libre del cara a cara: cualquier edad y puesto de las dos ligas (18/11/2026). */
  const eliteTodos = useMemo<JugadorElite[]>(() => (elite?.todos ? elite.todos.flatMap((l) => l.jugadores.map((j) => ({ ...j, liga: l.liga }))) : []), [elite]);

  /*
  | LA RADIOGRAFÍA CON VARA Y FASE (30/11/2026). «Comparar con»: toda la
  | categoría de su puesto, los de su edad (±3) o una liga de élite de Wyscout
  | (todas las edades de su puesto, 450′; la Champions, 270′). Sus cifras son
  | siempre las de Primera RFEF. «Fase del juego»: sólo las métricas de esa fase.
  */
  /* 06/12/2026 (expertos r2): se arranca con UNA población, la de su edad (la misma de «Qué trabajar»); las demás, tras «Comparar con». */
  const [varaElegida, setVaraW] = useState<string>("edad");
  /* Con menos de 10 de su edad no se puede ordenar: entonces arranca con la categoría. */
  const varaW = varaElegida === "edad" && analisis && analisis.deSuEdad.length < 10 ? "categoria" : varaElegida;
  const [faseW, setFaseW] = useState<FaseW>("general");
  const radiografia = useMemo(() => {
    if (!analisis) return null;
    const { fila, puesto } = analisis;
    const puestoTxt = (PUESTOS.find((p) => p.key === puesto)?.label ?? String(puesto)).toLowerCase();
    let pares: FilaJugador[];
    let quienes: string;
    let corto: string;
    let minimo = analisis.minimo;
    if (varaW === "categoria") {
      pares = analisis.delPuesto;
      quienes = `${puestoTxt} de la categoría (los dos grupos de Primera RFEF)`;
      corto = "de la categoría";
    } else if (varaW === "edad") {
      pares = analisis.deSuEdad;
      quienes = `${puestoTxt} de la categoría de ${Math.max(15, fila.edad - 3)} a ${fila.edad + 3} años`;
      corto = "de su edad";
    } else {
      const liga = elite?.todos?.find((l) => l.liga === varaW);
      minimo = varaW === "Champions" ? 270 : MINUTOS_COMPARA;
      pares = (liga?.jugadores ?? []).filter((j) => j.minutos >= minimo && puestoDe(j.posicion) === puesto);
      corto = `de ${varaW === "Champions" ? "la Champions" : varaW === "Primera" ? "LaLiga" : `la ${varaW}`}`;
      quienes = `${puestoTxt} de ${varaW === "Champions" ? "la Champions League" : varaW === "Primera" ? "LaLiga" : varaW === "Premier" ? "la Premier League" : `la ${varaW}`}`;
    }
    const todas = percentilesDe(fila, pares, puesto).filter((p) => !/penalti/i.test(p.metrica.nombre));
    const ps = todas.filter((p) => enFaseW(faseW, p.metrica.grupo));
    const fasesConDatos = new Set(FASES_W.filter((f) => todas.some((p) => enFaseW(f.clave, p.metrica.grupo) && p.valor !== 0)).map((f) => f.clave));
    const ordenados = [...ps].filter((p) => p.valor !== 0).sort((a, b) => b.percentil - a.percentil);
    /*
    | 06/12/2026 (expertos r2): «Acierto de centro (p99)» iba sin intentos y
    | chocaba con Opta. Cada porcentaje con su base («≈ 7 de 20»); con menos
    | de 15 intentos no va en «Por encima / Por debajo», sino aparte, como
    | tendencia.
    */
    const intentos = (p: Percentil) => {
      if (p.metrica.unidad !== "porcentaje") return null;
      const v = volumenDelPorcentaje(fila, p.metrica.columna);
      return v.cuantas === null ? null : Math.round((v.cuantas * fila.minutos) / 90);
    };
    const corta = (p: Percentil) => {
      const n = intentos(p);
      return n !== null && n < MUESTRA_MIN;
    };
    const base = (p: Percentil) => {
      const n = intentos(p);
      return n === null ? "" : `, ≈ ${Math.round((p.valor / 100) * n)} de ${n}`;
    };
    const extremos = ordenados.filter((p) => p.percentil >= 60 || p.percentil < 40);
    return {
      n: pares.length,
      base,
      cortas: extremos.filter(corta).slice(0, 3),
      minimo,
      quienes,
      corto,
      cunas: cunasDe(ps),
      ps,
      indice: indiceDe(ps),
      fasesConDatos,
      arriba: ordenados.filter((p) => p.percentil >= 60 && !corta(p)).slice(0, 3),
      abajo: [...ordenados].reverse().filter((p) => p.percentil < 40 && !corta(p)).slice(0, 3),
    };
  }, [analisis, elite, varaW, faseW]);

  if (jugadores === null) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/70">
          {tarda ? "Tarda más de lo normal: el servidor está leyendo los datos de Wyscout en frío. " : "Leyendo los datos de Wyscout de la categoría…"}
          {tarda && (
            <button
              type="button"
              onClick={() => {
                setTarda(false);
                setVuelta((v) => v + 1);
              }}
              className="ml-1 font-semibold text-[#D8B45A] underline underline-offset-2"
            >
              Volver a intentar
            </button>
          )}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-24 animate-pulse rounded-2xl bg-white/[0.07]" />
          <div className="h-24 animate-pulse rounded-2xl bg-white/[0.07]" />
        </div>
        <div className="mx-auto aspect-square w-full max-w-md animate-pulse rounded-full bg-white/[0.07]" />
      </div>
    );
  }

  const etiquetaPuesto = analisis ? PUESTOS.find((p) => p.key === analisis.puesto)?.label ?? analisis.puesto : "";
  const textoEdad = textoDeEdad(edadMapa);

  return (
    <div className="space-y-5 pb-10">
      <DatosDePartido {...partidoElegido} />
      <style>{`.am-capa{transform-origin:center;animation:am-entra .7s cubic-bezier(.2,.8,.2,1) both}@keyframes am-entra{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}`}</style>

      {analisis ? (
        <>
          {/* Con qué se compara: una sola línea fija para toda la pestaña */}
          {/* 05/12/2026 (expertos, ficha r0): plegado y con una sola línea; ocupaba una pantalla antes del primer gráfico. */}
          <details className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12.5px] leading-relaxed text-white/70">
            <summary className="cursor-pointer text-white/75">
              <b className="text-white/90">Cómo comparamos</b> · frente a los {analisis.nEdad} de su edad (±3), {analisis.minimo}′ o más · Wyscout
            </summary>
            <p className="mt-1.5">
              Sus cifras de esta temporada en Primera RFEF ({analisis.fila.minutos}′), <b className="text-white/85">por 90′</b> (sus acciones entre sus minutos, por 90: así se compara igual a quien juega mucho y a quien juega poco). El <b className="text-white/85">percentil</b> dice cuántos de cada 100 tienen una cifra peor que la suya: p50 es justo la mitad, p90 que sólo 10 de cada 100 están por encima.
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              <li><b className="text-white/85">Lo que le distingue y Qué trabajar</b>: frente a los {analisis.nEdad} {etiquetaPuesto.toLowerCase()} de su edad (±3 años) en la categoría con {analisis.minimo}′ o más.</li>
              <li><b className="text-white/85">Radiografía</b>: tú eliges con quién (la categoría, su edad o una liga de élite) y qué fase del juego.</li>
              <li><b className="text-white/85">Mapa de su puesto</b>: frente a los {analisis.nPuesto} de la categoría en su puesto (con el filtro de edad que elijas).</li>
              <li><b className="text-white/85">Momentos del juego</b>: la barra, frente a los de su edad; las marcas de color, frente a la categoría entera y a cada liga de élite (sólo los de su edad ±3 de esas ligas).</li>
              <li><b className="text-white/85">Frente a la élite y Cara a cara</b>: los de su puesto y edad (±3) en LaLiga, Premier, Serie A y Champions.</li>
              <li><b className="text-white/85">Partido a partido</b> (abajo, con Opta): un partido suyo frente a otro o frente a su temporada, o él frente a otro jugador en un partido concreto; cada cifra por 90′ y su percentil contra los de su puesto en Primera RFEF con 270′ o más. Wyscout sólo da la temporada acumulada, así que aquí no entra.</li>
            </ul>
            <p className="mt-1.5 text-white/55">Con una liga de élite, sus números siguen siendo de Primera RFEF: dicen dónde caerían allí, no que fuera a hacer lo mismo contra rivales de ese nivel. Abajo, el bloque de Opta hace lo mismo con los datos de Opta (y además con la Ligue 1).</p>
            <p className="mt-1.5 text-white/55">Cada bloque dice en su título contra cuántos se mide. Por eso una misma métrica puede salir con percentiles distintos en dos bloques: no se contradicen, se miden contra grupos distintos (Opta, además, cuenta sus propios minutos).</p>
          </details>

          {/* En tres líneas, lo que importa (05/11/2026): estaba al final, tras tres pantallas. */}
          {analisis.fuertes[0] && analisis.mejora[0] && (
            <div className="rounded-2xl border border-[#D8B45A]/30 bg-[#D8B45A]/[0.06] p-4 text-[13px] leading-relaxed text-white/85">
              <p><b style={{ color: VERDE }}>Destaca en {analisis.fuertes[0].p.metrica.nombre.replace(/ %$/, "").toLowerCase()}:</b> es el {analisis.fuertes[0].puesto}º de los {analisis.nEdad} de su edad (p{Math.round(analisis.fuertes[0].p.percentil)}).</p>
              <p><b style={{ color: ROJO }}>{/^\S+s/.test(analisis.mejora[0].p.metrica.nombre) ? "Le faltan" : "Le falta"} {analisis.mejora[0].p.metrica.nombre.replace(/ %$/, "").toLowerCase()}:</b> es el {analisis.mejora[0].puesto}º de {analisis.nEdad} (p{Math.round(analisis.mejora[0].p.percentil)}).</p>
              {tareaDe(analisis.mejora[0].p.metrica.nombre) && <p><b className="text-white">Esta semana entrenamos:</b> {tareaDe(analisis.mejora[0].p.metrica.nombre)!.tarea.split(":")[0]}.</p>}
            </div>
          )}

          {/* Acciones por tipo (27/12/2026, radar semanal h4): volumen, acierto y «n.º X de Y» en su puesto, encima de la radiografía. Sin dato no se pinta. */}
          <AccionesPorTipo fila={analisis.fila} pares={analisis.delPuesto} puesto={analisis.puesto} minimo={analisis.minimo} />

          {/* Radiografía de percentiles: cada métrica, su valor por 90 y su percentil */}
          {radiografia && (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:p-5">
              <h4 className="text-sm font-bold uppercase tracking-[0.18em]" style={{ color: "#EC4899" }}>Radiografía de percentiles <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a {radiografia.n} {radiografia.corto} (Wyscout)</span></h4>
              <div className="mb-3 mt-2 space-y-2">
                <Pastillas
                  rotulo="Comparar con"
                  acento="#EC4899"
                  valor={varaW}
                  onCambio={setVaraW}
                  opciones={[
                    { clave: "categoria", nombre: "Toda la categoría", titulo: "Los de su puesto en los dos grupos de Primera RFEF" },
                    { clave: "edad", nombre: "Su edad (±3)", titulo: "Los de su puesto y su edad, ±3 años, en la categoría" },
                    ...(elite?.todos ?? []).map((l) => ({ clave: l.liga, nombre: l.liga === "Primera" ? "LaLiga" : l.liga, titulo: `Los de su puesto en ${l.liga === "Primera" ? "LaLiga" : l.liga}, todas las edades, con ${l.liga === "Champions" ? 270 : MINUTOS_COMPARA}′ o más` })),
                  ]}
                />
                <Pastillas
                  rotulo="Fase del juego"
                  acento="#22D3EE"
                  valor={faseW}
                  onCambio={setFaseW}
                  opciones={FASES_W.filter((f) => f.clave !== "porteria" || analisis.puesto === "POR").map((f) => ({ clave: f.clave, nombre: f.nombre, titulo: f.titulo, apagada: !radiografia.fasesConDatos.has(f.clave) }))}
                />
              </div>
              {/* 05/12/2026 (expertos): la explicación, plegada; a la vista, el gráfico y su conclusión. */}
              <details className="text-[12px]">
                <summary className="cursor-pointer text-white/65">Cómo se lee</summary>
                <div className="mt-1.5">
              <ComoComparamos
                ahora={
                  <>
                    sus cifras ({analisis.fila.edad} años, {analisis.fila.minutos}′, {analisis.fila.partidos} partidos) frente a los <b className="text-white">{radiografia.n} {radiografia.quienes}</b> con {radiografia.minimo}′ o más
                    {faseW !== "general" ? <>, sólo en <b className="text-white">{FASES_W.find((f) => f.clave === faseW)!.nombre.toLowerCase()}</b></> : ", en todas las métricas de su puesto"}. Percentil medio:{" "}
                    <b className="tabular-nums">{radiografia.indice ?? "—"}</b> (50 = la mitad).
                  </>
                }
                ejemplo={
                  radiografia.arriba[0] || radiografia.abajo[0] ? (
                    (() => {
                      const p = (radiografia.arriba[0] ?? radiografia.abajo[0])!;
                      return (
                        <>
                          «{p.metrica.nombre.replace(/ %$/, "")}» <b style={{ color: "#EC4899" }}>p{Math.round(p.percentil)}</b>: {percentilEnPalabras(p.percentil, radiografia.quienes, p.metrica.mejorAlto === false)}. En el gráfico, la cuña llega hasta su percentil (la discontinua es el 50); a la derecha con balón, a la izquierda sin balón; las de ↓ (menos es mejor) ya van dadas la vuelta.
                        </>
                      );
                    })()
                  ) : undefined
                }
              />
                </div>
              </details>
              {(radiografia.arriba.length > 0 || radiografia.abajo.length > 0) && (
                <div className={`mt-3 grid gap-2 text-[12.5px] ${radiografia.arriba.length && radiografia.abajo.length ? "sm:grid-cols-2" : ""}`}>
                  {radiografia.arriba.length > 0 && (
                    <p><b style={{ color: VERDE }}>Por encima:</b> {radiografia.arriba.map((p) => `${p.metrica.nombre.replace(/ %$/, "")} (p${Math.round(p.percentil)}${radiografia.base(p)})`).join(" · ")}</p>
                  )}
                  {radiografia.cortas.length > 0 && (
                    <p className="text-white/55 sm:col-span-2"><b className="text-white/70">Tendencia, pocos intentos:</b> {radiografia.cortas.map((p) => `${p.metrica.nombre.replace(/ %$/, "")} (p${Math.round(p.percentil)}${radiografia.base(p)})`).join(" · ")}</p>
                  )}
                  {radiografia.abajo.length > 0 && (
                    <p><b style={{ color: ROJO }}>Por debajo:</b> {radiografia.abajo.map((p) => `${p.metrica.nombre.replace(/ %$/, "")} (p${Math.round(p.percentil)})`).join(" · ")}</p>
                  )}
                </div>
              )}
              {/* La misma métrica con otro percentil en «Lo que le distingue / Qué trabajar» (05/12/2026, expertos): se dice por qué. */}
              {(() => {
                if (varaW === "edad") return null;
                const otros = [...analisis.fuertes, ...analisis.mejora];
                const distintos = [...radiografia.arriba, ...radiografia.abajo]
                  .map((p) => ({ p, q: otros.find((o) => o.p.metrica.columna === p.metrica.columna) }))
                  .filter((x): x is { p: Percentil; q: (typeof otros)[number] } => Boolean(x.q) && Math.round(x.q!.p.percentil) !== Math.round(x.p.percentil));
                if (!distintos.length) return null;
                const { p, q } = distintos[0];
                const donde = analisis.fuertes.includes(q) ? "Lo que le distingue" : "Qué trabajar";
                return (
                  <p className="mt-1.5 text-[11.5px] leading-snug text-white/50">
                    «{p.metrica.nombre.replace(/ %$/, "")}» sale p{Math.round(p.percentil)} aquí y p{Math.round(q.p.percentil)} en «{donde}»: aquí frente a {radiografia.n} {radiografia.corto}, allí frente a {analisis.nEdad} de su edad. Otra población, otro puesto en la lista.
                  </p>
                );
              })()}
              {radiografia.n < 10 ? (
                <p className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-[13px] text-white/65">Con esa comparación sólo hay {radiografia.n} {radiografia.quienes} con {radiografia.minimo}′: pocos para ordenar. Elige otra.</p>
              ) : radiografia.cunas.length < 3 ? (
                <p className="mt-3 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-[13px] text-white/65">En esta fase no hay métricas suyas con dato que pintar.</p>
              ) : (
              <div className="mt-3">
              <MarcoGrafico tipos={[{ clave: "pizza", nombre: "Radiografía" }, { clave: "barras", nombre: "Barras" }]} tipo={tipoRadiografia} onTipo={(t) => setTipoRadiografia(t as "pizza" | "barras")}>
              {/* La radiografía también en el móvil y la tablet (18/11/2026): por debajo de 620 px se dibuja la compacta. */}
              {tipoRadiografia === "pizza" && <RadiografiaPercentiles cunas={radiografia.cunas} />}
              {tipoRadiografia === "barras" && (
              <ul className="mt-3 space-y-2 sm:grid sm:grid-cols-2 sm:gap-x-8 sm:space-y-0">
                {(["con", "sin"] as const).map((lado) => (
                  <li key={lado}>
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-white/50">{lado === "con" ? "Con balón" : "Sin balón"}</p>
                    <ul className="space-y-1.5">
                      {radiografia.cunas.filter((c) => c.lado === lado).map((c) => (
                        <li key={c.nombre} className="text-[13px]">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 [overflow-wrap:anywhere] text-white/80">{c.nombre}</span>
                            <span className="shrink-0 tabular-nums"><b className="text-white">{c.valor}</b> <span style={{ color: "#EC4899" }}>P{Math.round(c.percentil)}</span> <span className="text-[11px] text-white/45">de {radiografia.n}</span></span>
                          </div>
                          <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full" style={{ width: `${c.percentil}%`, background: "#EC4899" }} /></span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              )}
              </MarcoGrafico>
              </div>
              )}
            </div>
          )}

          {/* Lo que le distingue y lo que tiene que mejorar: arriba, antes de los gráficos (07/11/2026, jueces: el plan de trabajo llegaba tras dos pantallas). */}
          <div className="grid gap-3 md:grid-cols-2">
            {[
              { t: "Lo que le distingue", icono: Sparkles, color: VERDE, lista: analisis.fuertes, entrenar: false },
              /* «Qué trabajar»: no repite el nombre de la pestaña (07/11/2026). */
              { t: "Qué trabajar", icono: Crosshair, color: ROJO, lista: analisis.mejora, entrenar: true },
            ].map((b) => (
              <div key={b.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h4 className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: b.color }}>
                  <b.icono size={15} className="shrink-0" /> <span>{b.t} <span className="text-[11px] font-semibold text-white/55">· frente a {analisis.nEdad} de su edad</span></span>
                </h4>
                {b.entrenar && b.lista.length === 0 && (
                  <p className="text-[12px] text-white/65">
                    Ninguna métrica queda por debajo del percentil {P_CARENCIA} con {MUESTRA_MIN} acciones o más: está en la media de su edad y no hay tarea que programar por datos.
                  </p>
                )}
                <ul className="space-y-2">
                  {b.lista.map(({ p, mediana, base, puesto }) => (
                    <li key={p.metrica.columna} className="text-[13px]" title={p.metrica.comoLeer}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 [overflow-wrap:anywhere] text-white/85">{p.metrica.nombre}</span>
                        <span className="shrink-0 tabular-nums font-semibold" style={{ color: b.color }}>p{Math.round(p.percentil)} <span className="text-[11px] font-normal text-white/50">· {puesto}º de {analisis.nEdad}</span></span>
                      </div>
                      <p className="text-[12px] text-white/55">
                        {p.metrica.unidad === "porcentaje"
                          ? `${coma(p.valor, 1)} %${base?.aciertos !== null && base ? ` (≈ ${base.aciertos} de ${base.total}${base.total < MUESTRA_MIN ? ", pocas: tendencia" : ""})` : ""}`
                          : base && base.total === 0
                            ? `0 por 90′ (ninguno en ${analisis.fila.minutos}′)`
                            : `${coma(p.valor, Math.abs(p.valor) >= 10 ? 1 : 2)} por 90′${base ? ` (≈ ${base.total} en ${analisis.fila.minutos}′${base.total < MUESTRA_MIN ? ", pocas: tendencia" : ""})` : ""}`}
                        {mediana !== null ? ` · mediana de su edad: ${p.metrica.unidad === "porcentaje" ? `${coma(mediana, 1)} %` : coma(mediana, Math.abs(mediana) >= 10 ? 1 : 2)}` : ""}
                      </p>
                      {b.entrenar && verEntrenar && tareaDe(p.metrica.nombre) && (
                        <p className="mt-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[12px] text-white/75">
                          <b className="text-white/90">Qué entrenamos:</b> {tareaDe(p.metrica.nombre)!.tarea}.
                          <span className="mt-1 block text-white/70"><b className="text-white/85">Qué medir en la tarea:</b> {tareaDe(p.metrica.nombre)!.medir}, para ver si se acerca al objetivo de partido.</span>
                          {mediana !== null && <span className="block text-white/60"><b className="text-white/75">Objetivo de partido:</b> acercarse a {p.metrica.unidad === "porcentaje" ? `${coma(mediana, 1)} %` : `${coma(mediana, Math.abs(mediana) >= 10 ? 1 : 2)} por 90′`}{p.metrica.mejorAlto === false ? " o menos" : ""}, la mediana de los {analisis.nEdad} de su edad (Wyscout).</span>}
                        </p>
                      )}
                      {b.entrenar && <EnlacesDeTrabajo nombre={nombre} apodo={apodo} idJugador={idJugador} metrica={p.metrica.nombre} />}
                    </li>
                  ))}
                </ul>
                {b.entrenar && analisis.vigilar.length > 0 && (
                  <div className="mt-3 border-t border-white/10 pt-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/50">A vigilar · muestra corta, sin tarea</p>
                    <ul className="mt-1 space-y-1">
                      {analisis.vigilar.map(({ p, base }) => (
                        <li key={p.metrica.columna} className="flex items-baseline justify-between gap-2 text-[12px] text-white/65" title={p.metrica.comoLeer}>
                          <span className="min-w-0 [overflow-wrap:anywhere]">{p.metrica.nombre.replace(/ %$/, "")}</span>
                          <span className="shrink-0 tabular-nums">p{Math.round(p.percentil)} · ≈ {base!.total} en {analisis.fila.minutos}′</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 sm:gap-3">
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-3 sm:p-4">
              <p className="text-[12px] text-white/60">Nota de perfil · percentil medio en las métricas de su puesto</p>
              <p className="mt-1 text-3xl font-black tabular-nums" style={{ color: (analisis.indiceEdad ?? 0) >= 66 ? VERDE : (analisis.indiceEdad ?? 0) >= 40 ? ORO : ROJO }}>
                {analisis.indiceEdad}{" "}
                <span className="text-sm font-semibold text-white/50">/ 100 frente a los {analisis.nEdad} de su edad</span>
              </p>
              <p className="text-[12px] text-white/55">
                {analisis.fila.minutos}′ en {analisis.fila.partidos} partidos
                {analisis.indiceTodos !== analisis.indiceEdad ? ` · otra referencia: ${analisis.indiceTodos} frente a los ${analisis.nPuesto} de toda la categoría en su puesto` : ""}
                {analisis.fila.minutos >= 450 ? " · base sólida" : " · muestra corta: orientativa"}
              </p>
            </div>
            {notas.length > 0 && (
              <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-3 sm:p-4">
                <p className="flex items-center gap-1.5 text-[12px] text-white/60"><TrendingUp size={13} /> Nota del cuerpo técnico en Valoraciones (0-10, por partido)</p>
                <p className="mt-1 text-3xl font-black tabular-nums text-white">
                  {coma(media(notas.map((n) => n.nota)))}{" "}
                  <span className="text-sm font-semibold text-white/50">de media en {notas.length} {notas.length === 1 ? "partido" : "partidos"}{notas.length < 5 ? " · tendencia, pocas valoraciones" : ""}</span>
                </p>
                {tendencia !== null && (
                  <p className="flex items-center gap-1 text-[12px]" style={{ color: Math.abs(tendencia) < 0.2 ? undefined : tendencia > 0 ? VERDE : ROJO }}>
                    {Math.abs(tendencia) >= 0.2 && (tendencia > 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />)}
                    {coma(media(notas.slice(-3).map((n) => n.nota)))} en los 3 últimos ({tendencia >= 0 ? "+" : "−"}{coma(Math.abs(tendencia))} sobre los anteriores)
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Mapa de su puesto: dos ejes, zona de élite y su sitio */}
          {analisis.mapa && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white">
              <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">
                {analisis.mapa.ejes.y} frente a {analisis.mapa.ejes.x.toLowerCase()} <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a {analisis.mapa.n}{textoEdad ? ` ${textoEdad}` : ""} de la categoría{analisis.mapa.elFuera ? ` (y él, con ${analisis.fila.edad})` : ""}</span>
              </h4>
              <FiltroEdad
                valor={edadMapa}
                onCambio={setEdadMapa}
                suya={analisis.fila.edad}
                edades={analisis.mapa.edades}
                n={analisis.mapa.n}
                nTotal={analisis.mapa.nTotal}
              />
              {/* Una frase a la vista y el resto en «Cómo leerlo» (07/11/2026, jueces: seis frases encima del gráfico). */}
              <p className="mb-1 text-[12px] text-white/55">
                {textoEdad ? `Los ${analisis.mapa.n} ${etiquetaPuesto.toLowerCase()} ${textoEdad}` : `Los mismos ${analisis.mapa.n} ${etiquetaPuesto.toLowerCase()}`} de la categoría con {analisis.minimo}′ o más; más es mejor en los dos ejes y la zona sombreada es la élite en las dos cosas.
              </p>
              <details className="mb-2 text-[12px] text-white/50">
                <summary className="cursor-pointer text-white/65">Cómo leerlo</summary>
                <p className="mt-1">
                  Cada eje es su puesto dentro de su posición (0 el último, 100 el primero) en {analisis.mapa.ejes.gx.join(", ").toLowerCase()} y en {analisis.mapa.ejes.gy.join(", ").toLowerCase()}: la media de sus percentiles en esos grupos, vuelta a ordenar entre estos {analisis.mapa.n}. Por eso no coincide con «Momentos del juego», que le compara con los de su edad. Zona sombreada: suma de 160 o más.
                </p>
              </details>
              <MarcoGrafico
                tipos={[{ clave: "mapa", nombre: "Mapa" }, { clave: "ranking", nombre: "Ranking" }]}
                tipo={tipoMapa}
                onTipo={(t) => setTipoMapa(t as "mapa" | "ranking")}
                items={[
                  ...analisis.mapa.ejes.gx.map((g) => ({ clave: g, nombre: g, grupo: `Eje «${analisis.mapa!.ejes.x}»` })),
                  ...analisis.mapa.ejes.gy.filter((g) => !analisis.mapa!.ejes.gx.includes(g)).map((g) => ({ clave: g, nombre: g, grupo: `Eje «${analisis.mapa!.ejes.y}»` })),
                ]}
                pesos={pesosMapa}
                onPesos={setPesosMapa}
              >
                {analisis.mapa.n - (analisis.mapa.elFuera ? 0 : 1) < 5 ? (
                  <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-4 text-center text-[13px] text-white/70">
                    Con ese filtro sólo quedan {analisis.mapa.n} {etiquetaPuesto.toLowerCase()} con {analisis.minimo}′: hacen falta 5 además de él para ordenarlos. Abre el margen de edad.
                  </p>
                ) : tipoMapa === "mapa" ? (
                  <MapaDosEjes puntos={analisis.mapa.puntos} ejeX={analisis.mapa.ejes.x} ejeY={analisis.mapa.ejes.y} rotulos={analisis.mapa.ejes.rotulos} />
                ) : (
                  <ol className="space-y-1 text-[13px]">
                    {(() => {
                      const orden = [...analisis.mapa.puntos].sort((a, b) => b.x + b.y - (a.x + a.y));
                      const suyo = orden.findIndex((p) => p.propio);
                      return orden
                        .map((p, i) => ({ p, i }))
                        .filter(({ i }) => i < 10 || i === suyo)
                        .map(({ p, i }) => (
                          <li key={p.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${p.propio ? "bg-[#D8B45A]/15 font-semibold" : ""}`}>
                            <span className="w-7 tabular-nums text-white/50">{i + 1}º</span>
                            <span className="min-w-0 flex-1 truncate text-white/85">{p.nombre} <span className="text-white/45">· {p.detalle}</span></span>
                            <span className="shrink-0 tabular-nums text-white/70">{Math.round(p.x)} · {Math.round(p.y)}</span>
                          </li>
                        ));
                    })()}
                  </ol>
                )}
              </MarcoGrafico>
            </div>
          )}

          {/* Momentos del juego: barras (frente a su edad) con marcas para la categoría y la élite (05/11/2026: el radar salía diminuto y repetía las barras). */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white">
            <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">Momentos del juego <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a {analisis.nEdad} de su edad</span></h4>
            <p className="mb-3 text-[12px] text-white/55">
              Percentil medio por grupo de métricas (50 es la mitad), de lo más bajo a lo más alto: la barra, frente a los de su edad; las marcas, frente a otras muestras:{" "}
              <span style={{ color: AZUL }}>▮</span> toda la categoría ({analisis.nPuesto})
              {contraElite.map((e) => (
                <span key={e.liga}> · <span style={{ color: colorLiga(e.liga) }}>▮</span> {e.liga} ({e.n}{e.n < 25 ? ", pocos" : ""})</span>
              ))}
            </p>
            <ul className="grid gap-x-8 gap-y-2.5 md:grid-cols-2">
              {/* 05/12/2026 (expertos): lo más bajo primero, y «pocos» en la barra que se mide contra menos de 25. */}
              {analisis.grupos
                .map((g) => ({ g, v: Math.round(media(g.edad.length ? g.edad : g.todos)), n: g.edad.length ? analisis.nEdad : analisis.nPuesto }))
                .sort((a, b) => a.v - b.v)
                .map(({ g, v, n }) => {
                const marcas = [
                  { color: AZUL, valor: media(g.todos), nombre: "Categoría" },
                  ...contraElite.map((e) => ({ color: colorLiga(e.liga), valor: e.grupos[GRUPOS_JUGADOR.indexOf(g.grupo)] || 0, nombre: e.liga })),
                ].filter((m) => m.valor > 0);
                return (
                  <li key={g.grupo} className="text-[13px]" title={marcas.map((m) => `${m.nombre}: ${Math.round(m.valor)}`).join(" · ")}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 [overflow-wrap:anywhere] text-white/80">{g.grupo}</span>
                      <span className="shrink-0 tabular-nums"><span className="text-[11px] text-white/50">{g.edad.length ? "Su edad" : "Categoría"}{n < 25 ? ` · pocos (${n})` : ""} </span><b style={{ color: v >= 66 ? VERDE : v >= 40 ? ORO : ROJO }}>{v}</b></span>
                    </div>
                    {/* Las otras muestras en palabras y en su propia línea (07/11/2026): «Cat./1.ª/Prem.» no se leían y a 390 px se salían. */}
                    {marcas.length > 0 && (
                      <div className="mb-1 flex flex-wrap justify-end gap-x-3 text-[11px] tabular-nums">
                        {marcas.map((m) => <span key={m.nombre} style={{ color: m.color }}>{m.nombre} {Math.round(m.valor)}</span>)}
                      </div>
                    )}
                    <span className="relative block h-2.5 rounded-full bg-white/10">
                      <span className="absolute inset-y-0 left-0 rounded-full transition-all duration-700" style={{ width: `${v}%`, background: v >= 66 ? VERDE : v >= 40 ? ORO : ROJO }} />
                      <span className="absolute inset-y-0 left-1/2 w-px bg-white/40" />
                      {marcas.map((m) => (
                        <span key={m.nombre} className="absolute -top-0.5 h-3.5 w-1 -translate-x-1/2 rounded-sm" style={{ left: `${m.valor}%`, background: m.color }} />
                      ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* 05/12/2026 (expertos): el resumen de la élite antes del cara a cara, sin repetir su radiografía. */}
          {contraElite.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[linear-gradient(135deg,rgba(27,158,119,.10),transparent_45%,rgba(229,72,77,.08))] p-4">
              <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-[#D8B45A]">Frente a la élite de su edad <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a {contraElite.reduce((s, e) => s + e.n, 0)} de élite de su edad (Wyscout)</span></h4>
              <p className="mb-3 text-[12px] text-white/55">
                Mismo puesto y ±3 años, con 450′ o más esta temporada en su liga
                {contraElite.some((e) => e.liga === "Champions") ? " (en la Champions, 270′ o más en la Champions: sólo cuentan sus partidos de Champions)" : ""} · Wyscout
                {elite?.actualizado ? ` · descarga del ${elite.actualizado.split("-").reverse().join("/")}` : ""}. «Se parece a»: la misma forma de jugar, no el mismo nivel.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                {contraElite.map((e) => (
                  <div key={e.liga} className="rounded-xl border border-white/10 bg-black/20 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold" style={{ color: colorLiga(e.liga) }}>{e.liga === "Champions" ? "Champions League" : e.liga}</span>
                      <span className="text-[12px] text-white/50">{e.n} jugadores{e.n < 25 ? " · pocos: tendencia" : ""}</span>
                    </div>
                    <p className="mt-1 text-2xl font-black tabular-nums text-white">
                      {e.indice}{" "}<span className="text-sm font-semibold text-white/50">percentil medio</span>
                    </p>
                    {e.parecidos.filter((x) => x.sim >= 0.4).length === 0 && e.parecidos[0] && (
                      /* Con menos del 40 % no se nombra a nadie: no es un parecido real (07/11/2026). */
                      <p className="mt-2 text-[12px] text-white/55">Ninguno con un estilo de verdad parecido.</p>
                    )}
                    {e.parecidos.filter((x) => x.sim >= 0.4).length > 0 && (
                      <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45" title="Similitud de la forma de jugar en todas las métricas de su puesto (coseno entre perfiles normalizados): 100 % es idéntico, 0 % nada que ver. Sólo los de 20 % o más.">Se parece a · similitud de estilo en {analisis.contraEdad.length} métricas</p>
                    )}
                    {e.parecidos.filter((x) => x.sim >= 0.4).length > 0 && (
                      <ul className="mt-1 space-y-1">
                        {e.parecidos.filter((x) => x.sim >= 0.4).map(({ j, sim }) => (
                          <li key={j.jugador + j.equipo} className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]">
                            <span className="min-w-0 text-white/85">{j.jugador} <span className="text-white/45">· {j.equipo} · {j.edad} años</span></span>
                            <span className="shrink-0 tabular-nums text-white/60">{Math.round(sim * 100)} %{sim < 0.6 ? " · parecido moderado" : ""}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Cara a cara con la élite (07/11/2026): elegir jugadores de LaLiga, Premier, Serie A, Ligue 1 o Champions y verlos encima de su radiografía; con Opta, Wyscout o las dos (01/12/2026). */}
          {eliteJugadores.length > 0 && (
            <ComparaElite
              partido={partidoElegido.usado}
              fila={analisis.fila}
              puesto={analisis.puesto}
              nombre={nombre}
              apodo={apodo}
              nombreCorto={apodo || nombre}
              elite={eliteJugadores}
              todos={eliteTodos}
              sugeridos={contraElite.flatMap((e) => e.parecidos.filter((x) => x.sim >= 0.4).slice(0, 1).map((x) => idElite({ ...x.j, liga: e.liga })))}
              actualizado={elite?.actualizado}
            />
          )}

        </>
      ) : (
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/65">
          {sinDatos
            ? "Los datos de Wyscout no han llegado: vuelve a abrir la pestaña en un momento."
            : "No está en la descarga de Wyscout de la categoría con minutos esta temporada: el radar sale en cuanto juegue y entre en la siguiente descarga."}
        </p>
      )}

      {/* Opta (09/11/2026): su puesto en Primera RFEF, sumado a lo de Wyscout y con la fuente escrita. */}
      <OptaPuesto nombre={nombre} apodo={apodo} partido={partidoElegido.usado} />

      {/* Partido a partido (05/12/2026, el analista: «compararle a él mismo contra él en otro partido y a nuestro jugador contra otros jugadores en partidos concretos»): con Opta, que es lo que tiene el partido suelto. */}
      <PartidoAPartido key={nombre} nombre={nombre} apodo={apodo} />

      {notas.length >= 2 && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="mb-1 text-sm font-bold text-white">Nota partido a partido</h4>
          <p className="mb-2 text-[12px] text-white/50">
            {notas.length} partidos, de {coma(Math.min(...notas.map((n) => n.nota)))} a {coma(Math.max(...notas.map((n) => n.nota)))}; media de los 3 últimos, {coma(media(notas.slice(-3).map((n) => n.nota)))}. Puntos: cada partido, de {notas[0].rival} a {notas[notas.length - 1].rival} (verde 7 o más, azul 5,5 a 7, rojo por debajo) · línea dorada: media de los tres últimos.
          </p>
          <div className="text-white"><Tendencia puntos={notas} /></div>
        </div>
      )}
    </div>
  );
}

type RangoEdad = { desde: number | null; hasta: number | null };

/** «sub-21», «de 22 a 25 años», «de 24 años o más»; vacío sin filtro. */
function textoDeEdad({ desde, hasta }: RangoEdad) {
  if (desde === null && hasta === null) return "";
  if (desde === null) return `sub-${hasta}`;
  if (hasta === null) return `de ${desde} años o más`;
  if (desde === hasta) return `de ${desde} años`;
  return `de ${desde} a ${hasta} años`;
}

/* Filtro de edad del mapa (07/11/2026, petición del analista): atajos y un rango a medida.
   Se ordena de nuevo sólo entre los de esa edad; él entra siempre. */
function FiltroEdad({ valor, onCambio, suya, edades, n, nTotal }: { valor: RangoEdad; onCambio: (v: RangoEdad) => void; suya: number; edades: number[]; n: number; nTotal: number }) {
  const min = edades.length ? Math.min(...edades) : 16;
  const max = edades.length ? Math.max(...edades) : 38;
  const opciones = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const cuenta = (r: RangoEdad) => edades.filter((e) => (r.desde === null || e >= r.desde) && (r.hasta === null || e <= r.hasta)).length;
  const atajos: { t: string; r: RangoEdad }[] = [
    { t: "Todas", r: { desde: null, hasta: null } },
    { t: "Sub-21", r: { desde: null, hasta: 21 } },
    { t: "Sub-23", r: { desde: null, hasta: 23 } },
    ...(suya > 0 ? [{ t: `Su edad ±2 (${suya - 2}-${suya + 2})`, r: { desde: suya - 2, hasta: suya + 2 } }] : []),
  ];
  const igual = (a: RangoEdad, b: RangoEdad) => a.desde === b.desde && a.hasta === b.hasta;
  return (
    <div className="mb-2 mt-1 flex flex-wrap items-center gap-1.5 text-[12px]" role="group" aria-label="Filtrar el mapa por edad">
      <span className="mr-0.5 font-semibold text-white/60">Edad:</span>
      {atajos.map((a) => {
        const activo = igual(valor, a.r);
        const cuantos = cuenta(a.r);
        return (
          <button
            key={a.t}
            type="button"
            onClick={() => onCambio(a.r)}
            aria-pressed={activo}
            className={`rounded-full border px-2.5 py-1 font-semibold transition-colors ${activo ? "border-[#D8B45A] bg-[#D8B45A]/20 text-[#D8B45A]" : "border-white/15 bg-white/[0.04] text-white/75 hover:border-white/30"}`}
          >
            {a.t} <span className="font-normal tabular-nums text-white/45">{cuantos}</span>
          </button>
        );
      })}
      <span className="ml-1 inline-flex items-center gap-1 text-white/60">
        de
        <select
          aria-label="Edad mínima"
          value={valor.desde ?? min}
          onChange={(e) => {
            /* El más joven = sin tope por abajo; si el máximo queda por debajo, se abre. */
            const d = Number(e.target.value) <= min ? null : Number(e.target.value);
            onCambio({ desde: d, hasta: valor.hasta !== null && d !== null && valor.hasta < d ? null : valor.hasta });
          }}
          className="rounded-md border border-white/10 bg-white/[0.04] px-1 py-0.5 text-white"
        >
          {opciones.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
        a
        <select
          aria-label="Edad máxima"
          value={valor.hasta ?? max}
          onChange={(e) => {
            const h = Number(e.target.value) >= max ? null : Number(e.target.value);
            onCambio({ desde: valor.desde !== null && h !== null && valor.desde > h ? null : valor.desde, hasta: h });
          }}
          className="rounded-md border border-white/10 bg-white/[0.04] px-1 py-0.5 text-white"
        >
          {opciones.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
        años
      </span>
      {n !== nTotal && <span className="text-white/45">· {n} de {nTotal}</span>}
    </div>
  );
}
