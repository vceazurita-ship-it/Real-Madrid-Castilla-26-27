"use client";

/*
| ACCIONES (03/12/2026). Petición del analista: «cuántas rupturas, en qué
| momentos y a qué velocidad las hacen nuestros jugadores, los mejores en presión
| tras pérdida, los mejores repliegues, los que más se desmarcan… apoyado en Opta
| y Catapult; lo más visual, tecnológico, simple y a gusto de cada uno».
|
| Las acciones las detecta el motor (scripts/condicional/gps-partido.mjs,
| apartado 10): carreras de 1 s o más por encima de 21 km/h del GPS a 10 Hz,
| clasificadas con el balón de Opta y la posesión de Hudl. Aquí sólo se pintan:
|   · seis familias arriba, cada una con su número y su frase;
|   · el campo con cada acción como una flecha (de dónde sale y adónde llega),
|     coloreada por velocidad, jugador o desenlace; las de sprint, más gruesas;
|   · «Los mejores» con la medida que se elija, en el partido o en la temporada;
|   · «Cuándo»: cada acción en su minuto y a su velocidad;
|   · la ficha de cada acción con su vídeo de Opta.
| Lo que cada uno elige (familia, colores, velocidad mínima, parte…) se guarda en
| ese aparato: la pantalla se abre como la dejó.
*/

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Crosshair, Film, Footprints, Play, Rocket, RotateCcw, SlidersHorizontal, Target, Undo2, Zap } from "lucide-react";

import { Panel } from "@/components/abp/ui";
import { Bloque, ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/condicional/kit";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { Cesped, H, W, sx, sy } from "@/components/condicional/Secuencias";
import { MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { EnlaceVista, EnlacesRival, basePerdidas, hrefPlanRival, hrefVista, irAVista, useEstrecho, useParametro } from "@/components/condicional/utiles";
import { ACC_OPCIONALES, deCampo, fmt, mediana, nombresCortos, type AccOpcional, type AccTemporada, type CodAccion, type FilaIndice, type JugadorCondicional, type PartidoCondicional } from "@/lib/condicional";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
import { refEquipo, ultimosAntes, type Referencia } from "@/lib/condicional-referencia";
import type { ResumenComparativa } from "@/lib/condicional-partidos";
/* ------------------------------ las acciones ------------------------------ */

type Accion = {
  id: number;
  tipo: CodAccion;
  j: number;
  parte: number;
  seg: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vmax: number;
  metros: number;
  sprint: boolean;
  fase: number;
  bits: number;
  video: number;
  exacto: boolean;
  dura: number;
};
const B = { recibe: 1, buscada: 2, remata: 4, area: 8, porDetras: 16, recuperaEl: 32, recuperamos: 64, fueraDeJuego: 128 };

const TIPO: Record<CodAccion, { t: string; plural: string; c: string; que: string }> = {
  R: { t: "Ruptura", plural: "Rupturas", c: "#4F8FE8", que: "hacia delante, a la espalda: acaba en campo rival y por delante del balón" },
  A: { t: "Apoyo", plural: "Apoyos", c: "#8E7CF0", que: "se acerca al balón para ofrecerse" },
  L: { t: "Lateral", plural: "Laterales", c: "#2EC4B6", que: "más de lado que de frente: abre o arrastra" },
  S: { t: "Incorporación", plural: "Incorporaciones", c: "#7FB3F0", que: "llega desde atrás, hacia delante y por detrás del balón" },
  C: { t: "Conducción", plural: "Conducciones", c: ORO, que: "con el balón en los pies a alta intensidad" },
  P: { t: "Repliegue", plural: "Repliegues", c: PEOR, que: "hacia nuestra portería con el balón suyo" },
  Q: { t: "Presión", plural: "Presiones", c: "#E5484D", que: "se echa encima del balón suyo y acaba a 10 m o menos" },
};

type Familia = "rupturas" | "desmarques" | "conducciones" | "presion" | "repliegues" | "area";
const FAMILIAS: { k: Familia; t: string; icono: typeof Rocket; tipos: CodAccion[]; c: string }[] = [
  { k: "rupturas", t: "Rupturas", icono: Rocket, tipos: ["R"], c: TIPO.R.c },
  { k: "desmarques", t: "Desmarques", icono: Footprints, tipos: ["R", "A", "L", "S"], c: TIPO.A.c },
  { k: "presion", t: "Presión tras pérdida", icono: Crosshair, tipos: ["Q"], c: TIPO.Q.c },
  { k: "repliegues", t: "Repliegues", icono: Undo2, tipos: ["P"], c: TIPO.P.c },
  { k: "conducciones", t: "Conducciones", icono: Zap, tipos: ["C"], c: TIPO.C.c },
  { k: "area", t: "Llegadas al área", icono: Target, tipos: ["R", "A", "L", "S", "C"], c: MEJOR },
];

/* El éxito de cada tipo, con Opta. */
function exito(a: Accion) {
  if (a.tipo === "P") return Boolean(a.bits & B.porDetras);
  if (a.tipo === "Q") return Boolean(a.bits & (B.recuperamos | B.recuperaEl));
  if (a.tipo === "C") return Boolean(a.bits & (B.area | B.remata));
  return Boolean(a.bits & (B.recibe | B.buscada));
}
const EXITO_ES: Record<Familia, string> = {
  rupturas: "le buscan o recibe",
  desmarques: "le buscan o recibe",
  conducciones: "llega al área o remata",
  presion: "acaba en robo",
  repliegues: "acaba por detrás del balón",
  area: "le buscan o recibe",
};
/* El rótulo de la tarjeta de familia en el móvil (27/12/2026). */
const F_CORTO: Partial<Record<Familia, string>> = { presion: "Tras pérdida", area: "Al área" };
/* La cabecera corta de la columna del % en «Los mejores» (3.ª vuelta, 16/12/2026). */
const EXITO_CORTO: Record<Familia, string> = {
  rupturas: "con pase",
  desmarques: "con pase",
  conducciones: "área/remate",
  presion: "presiona",
  repliegues: "por detrás",
  area: "con pase",
};
/* Un solo corte de tendencia en «Los mejores»: menos de 15 intentos, punto gris. */
const TEND_MEJORES = 15;
/* Las columnas de «Los mejores»: #, barra, %, (coste), cuántas, ▶. Coste y cuántas, del mismo ancho. */
const GRID_SIN = "grid-cols-[18px_minmax(0,1fr)_64px_68px_28px]";
const GRID_COSTE = "grid-cols-[18px_minmax(0,1fr)_64px_68px_28px] sm:grid-cols-[18px_minmax(0,1fr)_64px_68px_68px_28px]";

/*
| QUIÉN HACE MÁS, CON SUS EMPATES (11/12/2026, jueces: «el titular elige a Ciria
| entre cuatro empatados a 4, y a Ciria no le buscan nunca»). Se dice el empate y
| se desempata por el éxito (le buscan o recibe, llega al área…).
*/
const CUANTOS_ES = ["", "Uno", "Dos", "Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho", "Nueve", "Diez"];
function quienMas(lista: Accion[], corto: (j: number) => string, fam: Familia) {
  const porJ = new Map<number, { n: number; ok: number }>();
  for (const a of lista) {
    const x = porJ.get(a.j) ?? { n: 0, ok: 0 };
    x.n++;
    if (exito(a)) x.ok++;
    porJ.set(a.j, x);
  }
  const orden = [...porJ.entries()].map(([j, x]) => ({ j, ...x })).sort((a, b) => b.n - a.n || b.ok - a.ok);
  const top = orden[0];
  if (!top) return "";
  const emp = orden.filter((x) => x.n === top.n);
  const pase = fam === "rupturas" || fam === "desmarques" || fam === "area";
  if (emp.length === 1) return `${corto(top.j)}, ${top.n} de ${lista.length}${pase ? ` (le buscan en ${top.ok})` : ""}`;
  const cuantos = CUANTOS_ES[emp.length] ?? String(emp.length);
  const mejor = emp[0];
  const peor = emp[emp.length - 1];
  if (mejor.ok === peor.ok) return `${cuantos} empatan a ${top.n}, todos con ${mejor.ok} que ${EXITO_ES[fam]}`;
  return pase
    ? `${cuantos} empatan a ${top.n}; a ${corto(mejor.j)} le buscan en ${mejor.ok}, a ${corto(peor.j)} en ${peor.ok ? peor.ok : "ninguna (vídeo para los pasadores)"}`
    : `${cuantos} empatan a ${top.n}; ${EXITO_ES[fam]}: ${corto(mejor.j)} ${mejor.ok}, ${corto(peor.j)} ${peor.ok}`;
}

const BUSCADA = "#7FB3F0";
function desenlaces(a: Accion) {
  const out: { t: string; c: string }[] = [];
  if (a.bits & B.recibe) out.push({ t: "Recibe", c: MEJOR });
  else if (a.bits & B.buscada) out.push({ t: "Le buscan", c: BUSCADA });
  if (a.bits & B.fueraDeJuego) out.push({ t: "Fuera de juego", c: PEOR });
  if (a.bits & B.remata) out.push({ t: "Remata", c: ORO });
  if (a.bits & B.area) out.push({ t: "Llega al área", c: MEJOR });
  if (a.bits & B.porDetras) out.push({ t: "Por detrás del balón", c: MEJOR });
  if (a.bits & B.recuperaEl) out.push({ t: "Roba él", c: MEJOR });
  else if (a.bits & B.recuperamos) out.push({ t: "Robamos en 5 s", c: MEJOR });
  if (!out.length) out.push({ t: a.tipo === "P" ? "Llega por delante del balón" : a.tipo === "Q" ? "Sin robo" : "Sin pase", c: tinta(0.55) });
  return out;
}

const minutoDe = (seg: number) => Math.floor(seg / 60) + 1;
/* El minuto como se dice: el descuento de cada parte, «45+2′» / «90+3′» (el seg de Opta sigue corriendo). */
const minutoEs = (parte: number, seg: number) => (parte === 1 && seg >= 2700 ? `45+${minutoDe(seg) - 45}′` : parte === 2 && seg >= 5400 ? `90+${minutoDe(seg) - 90}′` : `${minutoDe(seg)}′`);
/*
| El tramo de 15′ de cada acción (04/12/2026, revisión): el descuento de la
| primera parte (seg > 2700 en la parte 1) va al último tramo de la primera
| parte, no al 45-60 con las de la segunda. 0-2 primera parte, 3-6 segunda
| (el 6, del 90′ al final).
*/
const tramoDe = (a: { parte: number; seg: number }) => (a.parte === 1 ? Math.min(2, Math.floor(a.seg / 900)) : Math.min(6, Math.max(3, Math.floor(a.seg / 900))));
const TRAMO_ES = ["del 0′ al 15′", "del 15′ al 30′", "del 30′ al descanso", "del 45′ al 60′", "del 60′ al 75′", "del 75′ al 90′", "del 90′ al final"];
const FASE_ES = ["", "ataque organizado", "tras robar", "ABP a favor", "defensa organizada", "tras perder", "ABP en contra"];

/* Velocidad → color: azul (21) → oro (26) → rojo (32+). Desde el 29/12/2026 una acción empieza en 21 km/h (umbral de los preparadores; antes 19,8). */
function colorVel(v: number) {
  const paradas: [number, number[]][] = [
    [21, [79, 143, 232]],
    [26, [200, 169, 107]],
    [32, [229, 72, 77]],
  ];
  const x = Math.max(21, Math.min(32, v));
  const i = x < 26 ? 0 : 1;
  const [a, ca] = paradas[i];
  const [b, cb] = paradas[i + 1];
  const f = (x - a) / (b - a);
  return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * f)).join(",")})`;
}
const PALETA_JUG = ["#4F8FE8", "#E5484D", "#C8A96B", "#2EC4B6", "#8E7CF0", "#F59E0B", "#7FB3F0", "#EC4899", "#22C55E", "#A3A3A3", "#F97316", "#14B8A6", "#EAB308", "#6366F1", "#84CC16", "#F43F5E"];

/* ------------------------- lo que cada uno elige ------------------------- */

type Prefs = {
  familia: Familia;
  color: "velocidad" | "jugador" | "desenlace";
  vMin: number;
  soloSprint: boolean;
  parte: "todo" | "1" | "2";
  jugador: string;
  medida: "n" | "p90" | "vmax" | "exito";
  alcance: "partido" | "temporada";
};
/* 14/12/2026 (análisis): el mapa abre coloreado por desenlace (tres estados en la leyenda); la velocidad, como filtro y como color a elegir. */
const DEF: Prefs = { familia: "rupturas", color: "desenlace", vMin: 21, soloSprint: false, parte: "todo", jugador: "", medida: "n", alcance: "partido" };
const CLAVE = "condicional:acciones:prefs";
const EVENTO = "condicional-acciones-prefs";
let enMemoria = "";
const leePrefs = () => {
  try {
    return window.localStorage.getItem(CLAVE) ?? enMemoria;
  } catch {
    return enMemoria;
  }
};
const suscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENTO, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENTO, cb);
  };
};
function usePrefs(): [Prefs, (p: Partial<Prefs>) => void, () => void] {
  const crudo = useSyncExternalStore(suscribe, leePrefs, () => "");
  const prefs = useMemo<Prefs>(() => {
    try {
      return { ...DEF, ...(crudo ? JSON.parse(crudo) : {}) };
    } catch {
      return DEF;
    }
  }, [crudo]);
  const guarda = (txt: string) => {
    enMemoria = txt;
    try {
      if (txt) window.localStorage.setItem(CLAVE, txt);
      else window.localStorage.removeItem(CLAVE);
    } catch {
      /* sin almacenamiento: vale para esta visita */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [prefs, (p) => guarda(JSON.stringify({ ...prefs, ...p })), () => guarda("")];
}

/* --------------------------------- la vista -------------------------------- */

export function VistaAcciones({ p, abre, otros, todos }: { p: PartidoCondicional; abre: (id: string) => void; otros: FilaIndice[]; todos: FilaIndice[] }) {
  const [prefs, cambia, reinicia] = usePrefs();
  const [sel, setSel] = useState<number | null>(null);
  const [encima, setEncima] = useState<number | null>(null);
  const [selPerdida, setSelPerdida] = useState<number | null>(null);
  /* 04/12/2026 (expertos): ?tipo= / ?familia= y ?jugador= de la dirección (enlaces desde Equipo y Jugador). */
  const tipoUrl = useParametro("tipo");
  const familiaUrl = useParametro("familia");
  const jugadorUrl = useParametro("jugador");
  useEffect(() => {
    const f = familiaDe(tipoUrl || familiaUrl);
    if (!f) return;
    aplicaDireccion(f, p.jugadores.some((x) => x.playerId === jugadorUrl) ? jugadorUrl : "");
  }, [tipoUrl, familiaUrl, jugadorUrl, p]);

  const todas = useMemo<Accion[]>(
    () =>
      (p.acciones?.lista ?? []).map((x, id) => ({ id, tipo: x[0], j: x[1], parte: x[2], seg: x[3], x0: x[4], y0: x[5], x1: x[6], y1: x[7], vmax: x[8], metros: x[9], sprint: x[10] === 1, fase: x[11], bits: x[12], video: x[13], exacto: x[14] === 1, dura: x[15] })),
    [p],
  );
  const nc = useMemo(() => nombresCortos(p.jugadores.map((x) => x.nombre)), [p]);
  const corto = (j: number) => nc.get(p.jugadores[j]?.nombre ?? "") ?? p.jugadores[j]?.nombre ?? "";

  if (!p.acciones) {
    return (
      <Panel title="Acciones" subtitle="Rupturas, desmarques, presión y repliegues" icon={Rocket}>
        <p className="text-sm text-white/60">Este partido se procesó antes de que existieran las acciones. Saldrán la próxima vez que se procese su carpeta de CONDICIONAL.</p>
      </Panel>
    );
  }
  const fam = FAMILIAS.find((f) => f.k === prefs.familia) ?? FAMILIAS[0];
  const delaFamilia = (f: (typeof FAMILIAS)[number]) => todas.filter((a) => f.tipos.includes(a.tipo) && (f.k !== "area" || a.bits & B.area));
  const jugIdx = prefs.jugador ? p.jugadores.findIndex((x) => x.playerId === prefs.jugador) : -1;
  const visibles = delaFamilia(fam).filter(
    (a) => a.vmax >= prefs.vMin && (!prefs.soloSprint || a.sprint) && (prefs.parte === "todo" || String(a.parte) === prefs.parte) && (jugIdx < 0 || a.j === jugIdx),
  );
  /* Abre con una ya elegida (jueces: «la columna vacía no dice qué enseñar»): la más rápida con éxito; si no hay, la más rápida. */
  const porDefecto = [...visibles].sort((a, b) => Number(exito(b)) - Number(exito(a)) || b.vmax - a.vmax)[0] ?? null;
  const selEf = sel ?? porDefecto?.id ?? null;
  const elegida = todas.find((a) => a.id === (encima ?? selEf)) ?? null;
  const fija = todas.find((a) => a.id === selEf) ?? null;
  /* Las sin éxito: blancas sobre el césped oscuro; en el panel claro de «Cuándo», tinta (si no, en modo día casi desaparecen). */
  /* 14/12/2026 (análisis): en rupturas, tres estados por desenlace: recibe, le buscan (sin llegar a recibir) y sin pase. */
  const colorCon = (sinExito: string) => (a: Accion) => (prefs.color === "velocidad" ? colorVel(a.vmax) : prefs.color === "jugador" ? PALETA_JUG[a.j % PALETA_JUG.length] : prefs.familia === "rupturas" ? (a.bits & B.recibe ? MEJOR : a.bits & B.buscada ? BUSCADA : sinExito) : exito(a) ? MEJOR : prefs.familia === "desmarques" || prefs.familia === "area" ? TIPO[a.tipo].c : sinExito);
  const colorDe = colorCon("rgba(255,255,255,0.8)");
  const colorDeCuando = colorCon(tinta(0.55));
  const tp = p.acciones.presionTrasPerdida;
  const conGps = 1 + otros.filter((o) => o.resumen?.jugadores && Object.values(o.resumen.jugadores).some((x) => x.acc)).length;
  const jornada = p.jornada != null ? `J${p.jornada}` : "Este partido";
  /* Lo de hoy de cada tarjeta, con la misma cuenta que el índice (sin filtrar por GPS: así se cuenta en todas las jornadas). */
  const perdHoy = p.acciones.presionTrasPerdida.perdidas;
  const valor = Object.fromEntries(FAMILIAS.map((f) => [f.k, f.k === "presion" ? (perdHoy.length ? (perdHoy.filter((x) => x[5].length >= 2).length / perdHoy.length) * 100 : 0) : delaFamilia(f).length])) as Record<Familia, number>;
  /* 29/12/2026: la referencia, sus 3 últimos partidos con GPS antes de este; necesita la fila del abierto (su fecha), por eso va con `todos`. */
  const medias = mediasEquipo(p, todos, valor);
  /* La línea de cada tarjeta (una, a la vista) y su detalle (al pasar el ratón). */
  const lineaFamilia = (f: (typeof FAMILIAS)[number]): [string, string] => {
    const l = delaFamilia(f);
    const ok = l.filter(exito).length;
    const pc = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
    switch (f.k) {
      case "rupturas":
        return [`${ok} de ${l.length} con pase`, `${ok} de ${l.length} con pase hacia él (${pc(ok, l.length)} %) · punta ${fmt(l.reduce((m, a) => Math.max(m, a.vmax), 0), 1)} km/h`];
      case "desmarques":
        return [`${ok} de ${l.length} con pase`, `${l.filter((a) => a.tipo === "R").length} rupturas · ${l.filter((a) => a.tipo === "A").length} apoyos · ${l.filter((a) => a.tipo === "L").length} laterales · ${l.filter((a) => a.tipo === "S").length} incorporaciones`];
      case "presion": {
        /* 16/12/2026 (jueces): una cifra de cabecera (2 o más encima en 5 s) y el robo en 8 s como subdato con su nombre. */
        const conDos = perdHoy.filter((x) => x[5].length >= 2).length;
        const robo8 = perdHoy.filter((x) => x[4] != null && x[4] <= 8).length;
        return [`${conDos} de ${perdHoy.length} con 2+ encima`, `${conDos} de ${perdHoy.length} pérdidas con 2 o más encima en 5 s · subdato, robo en 8 s: ${robo8} de ${perdHoy.length} (${pc(robo8, perdHoy.length)} %)`];
      }
      case "repliegues":
        return [`${ok} de ${l.length} por detrás del balón`, `${ok} de ${l.length} acaban por detrás del balón (${pc(ok, l.length)} %)`];
      case "conducciones":
        return [`${ok} de ${l.length} al área o remate`, `${ok} de ${l.length} llegan al área o rematan`];
      case "area":
        return ["carreras que acaban en el área", `carreras que acaban en el área rival; ${ok} de ${l.length} ${EXITO_ES.area}`];
    }
  };

  return (
    /* 04/12/2026 (expertos): en el móvil, el mapa antes que los filtros (orden con flex). */
    <div className="flex min-w-0 flex-col gap-5">
      {/* La tendencia, como cinta que se ve (jueces, 2.ª vuelta). Rediseño visual (16/12/2026): una pastilla; la fuente y la base, al ⓘ del titular. */}
      {conGps === 1 ? (
        <div role="note">
          <Pastilla color={ESTADO.alto} fuerte>
            {jornada}, 1 partido con GPS: todo es tendencia
          </Pastilla>
        </div>
      ) : null}
      <Titular
        p={p}
        fam={fam}
        lista={delaFamilia(fam)}
        corto={corto}
        refPresion={medias.por.presion?.ref ?? null}
        refPase={refEquipo(todos, p.partido, (c) => (c.acciones && c.acciones.R ? (c.acciones.Rok / c.acciones.R) * 100 : null))}
        fuente={`${jornada} · ${conGps} ${conGps === 1 ? "partido" : "partidos"} con GPS en la temporada. Fuente: GPS 10 Hz + Opta (y Hudl en la presión tras pérdida). Velocidades en km/h, la punta del GPS; m/min = metros por minuto.`}
        notaTarjetas={
          medias.n >= 1
            ? `Tarjetas: la cifra es la de este partido; ▲/▼, frente a la media por partido de ${medias.n === 1 ? "su último partido" : `sus ${medias.n} últimos partidos`} con GPS antes de este (como el panel de los preparadores)${medias.n < 3 ? ", tendencia con menos de 3" : ""}. Las barras: cada partido de la temporada por 10′ de balón en juego (la presión, en %), en orden de fecha; en color, este; la raya, la media de esos 3 últimos y la banda, su rango. Al pasar el ratón por una tarjeta, su media y su rango.`
            : ""
        }
      />
      <Familias todas={todas.length} linea={lineaFamilia} prefs={prefs} medias={medias} valor={valor} cambia={(k) => { cambia({ familia: k }); setSel(null); setSelPerdida(null); }} />

      <div className="min-w-0 max-sm:order-2">
        <Ajustes p={p} prefs={prefs} cambia={cambia} reinicia={reinicia} n={visibles.length} />
      </div>

      {/* 2.ª vuelta (16/12/2026, jueces: «en el móvil se sale por la derecha»): una columna de verdad (grid-cols-1 = minmax(0,1fr)) y min-w-0 en cada hijo. */}
      <div className="grid min-w-0 grid-cols-1 gap-5 max-sm:order-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        {/* Rediseño visual (16/12/2026, jueces: «el cuadro de texto encima del mapa repite el titular»): al ⓘ; el plan de entrenamiento (si está encendido), debajo del mapa. */}
        <Bloque
          className="min-w-0"
          titulo={prefs.familia === "presion" ? "Dónde perdemos y quién se echa encima" : `${fam.t} · de dónde a dónde`}
          info={
            <>
              <span className="block">{prefs.familia === "presion" ? "Cada pérdida en juego: verde si robamos en 8 s; el tamaño, cuántos presionan." : "Cada flecha, una carrera de 1 s o más a más de 21 km/h (GPS); tócala para su ficha y su vídeo. Atacamos hacia la derecha; del rival no hay GPS."}</span>
              <span className="mt-1.5 block">{analisisMapa(p, fam, visibles, corto, otros).dice}</span>
            </>
          }
          accion={prefs.familia !== "presion" ? <span className="font-mono text-xs tabular-nums text-white/55">{visibles.length} en el campo</span> : undefined}
        >
          {prefs.familia === "presion" ? (
            <CampoPerdidas p={p} sel={selPerdida} elige={setSelPerdida} jugIdx={jugIdx} />
          ) : (
            <CampoAcciones lista={visibles} colorDe={colorDe} sel={selEf} encima={encima} elige={setSel} setEncima={setEncima} clave={JSON.stringify(prefs)} />
          )}
          {prefs.familia !== "presion" && <Leyenda prefs={prefs} fam={fam} lista={visibles} corto={corto} enCampo />}
          <LoQueDice p={p} fam={fam} lista={visibles} corto={corto} otros={otros} />
        </Bloque>
        <div className="min-w-0 space-y-5">
          {prefs.familia === "presion" ? (
            <FichaPerdida p={p} i={selPerdida} corto={corto} abre={abre} />
          ) : (
            <FichaAccion p={p} a={elegida} fija={Boolean(fija && !encima)} destacada={sel == null && encima == null} corto={corto} abre={abre} />
          )}
          <Mejores p={p} otros={otros} prefs={prefs} cambia={cambia} fam={fam} lista={delaFamilia(fam)} corto={corto} abre={abre} tp={tp} />
          {prefs.familia !== "presion" && <EntrenarUltimos p={p} fam={fam} lista={delaFamilia(fam)} corto={corto} cambia={cambia} />}
        </div>
      </div>

      {prefs.familia !== "presion" &&
        (() => {
          const [titular, resto, seCae] = lecturaCuando(visibles);
          return (
            <div className="min-w-0 max-sm:order-3">
              {/* Rediseño visual (16/12/2026, jueces): a todo el ancho, el titular en una línea, la explicación al ⓘ y la leyenda con sus colores en la propia barra. */}
              <Bloque
                titulo="Cuándo"
                frase={titular || undefined}
                info={
                  <>
                    {resto && <span className="block">{resto}</span>}
                    <span className="mt-1.5 block">Barras = cuántas acciones en cada cuarto de hora, partidas por el mismo color que los puntos (el número, encima; el descuento de la 1.ª, en su último tramo); en oro, la franja con más. Puntos = cada acción en su minuto y a su punta (km/h, eje vertical); más grande, sprint (1 s o más a más de 24 km/h).</span>
                    <span className="mt-1.5 block">El número que corona cada columna, cuántas acciones hubo en ese cuarto de hora; el fondo y el punto llevan el color de cómo acabó cada una; en oro, la franja con más. El eje empieza en 21 km/h porque una acción es una carrera de 1 s o más por encima de esa velocidad: por debajo no hay ninguna.</span>
                  </>
                }
                accion={
                  seCae ? (
                    <EnlaceVista partido={p.partido} params={{ vista: "equipo" }} ancla="se-cae">
                      ¿Se cae el equipo? →
                    </EnlaceVista>
                  ) : undefined
                }
              >
                {/*
                | 3.ª vuelta (16/12/2026, jueces: «las etiquetas de franja son lo único que se
                | lee»): la leyenda en una línea ENCIMA del gráfico, qué es el número que
                | corona cada columna, el fondo y el punto (mismo color), y la franja en oro.
                */}
                {/* 27/12/2026 (análisis y fútbol: «la leyenda ocupa cinco renglones en el móvil»): sólo los colores del desenlace; «fondo = cuántas», la franja con más y el eje desde 21 (antes 19,8), al ⓘ. */}
                <Leyenda prefs={prefs} fam={fam} lista={visibles} corto={corto} enCampo={false} clase="mb-2 mt-0" />
                <Cuando lista={visibles} colorDe={colorDeCuando} sel={selEf} elige={setSel} setEncima={setEncima} corto={corto} />
              </Bloque>
            </div>
          );
        })()}
    </div>
  );
}

/* ------------------------------ las familias ------------------------------ */

/*
| LA MEDIA DEL EQUIPO, LA ÚNICA DEL ÁREA (16/12/2026, jueces: «la media de cada
| tarjeta incluye este partido; la presión dice que no tiene media pero Método da
| 63 %»). Sale del índice (fila.comparativa.acciones y .tp de cada partido) con
| refEquipo: la media por partido de sus 3 ÚLTIMOS partidos con GPS antes del
| abierto (29/12/2026, como los preparadores; antes, todos los demás), su n y su rango.
| La presión tras pérdida ya tiene serie: % de pérdidas con 2 o más encima en 5 s.
| Las mini-barras: cada partido por 10′ de balón en juego (minutos de los momentos
| de Hudl; así no pesa que un partido tenga más juego parado); la presión, en %.
*/
type MediaFam = { ref: Referencia; serie: { v: number; este: boolean; t: string; enRef: boolean }[] };
type Medias = { n: number; por: Partial<Record<Familia, MediaFam>> };
type FilaC = FilaIndice & { comparativa?: ResumenComparativa };
const VALOR_FAM: Record<Familia, (c: ResumenComparativa) => number | null> = {
  rupturas: (c) => c.acciones?.R ?? null,
  desmarques: (c) => (c.acciones ? c.acciones.R + c.acciones.A + c.acciones.L + c.acciones.S : null),
  repliegues: (c) => c.acciones?.P ?? null,
  conducciones: (c) => c.acciones?.C ?? null,
  area: (c) => c.acciones?.area ?? null,
  presion: (c) => (c.tp && c.tp.perdidas ? (c.tp.dosEncima / c.tp.perdidas) * 100 : null),
};
function mediasEquipo(p: PartidoCondicional, otros: FilaIndice[], hoy: Record<Familia, number>): Medias {
  const por: Medias["por"] = {};
  let n = 0;
  const deRef = new Set(ultimosAntes(otros, p.partido).map((f) => f.partido));
  for (const k of Object.keys(VALOR_FAM) as Familia[]) {
    const ref = refEquipo(otros, p.partido, VALOR_FAM[k]);
    if (!ref) continue;
    n = Math.max(n, ref.n);
    const por10 = (v: number, enJuego: number | null | undefined) => (k === "presion" ? v : enJuego ? (v / enJuego) * 10 : null);
    const filas = (otros as FilaC[])
      .filter((f) => f.partido !== p.partido && f.comparativa)
      .map((f) => {
        const v = VALOR_FAM[k](f.comparativa!);
        return { fecha: String(f.fecha), v: v == null ? null : por10(v, f.comparativa!.enJuegoMin), este: false, enRef: deRef.has(f.partido), t: `${f.jornada != null ? `J${f.jornada} · ` : ""}${f.rival ?? ""}` };
      });
    filas.push({ fecha: String(p.fecha), v: por10(hoy[k], p.equipo.enJuegoMin), este: true, enRef: false, t: `${p.jornada != null ? `J${p.jornada} · ` : ""}${p.rival} (este)` });
    const serie = filas
      .filter((x): x is typeof x & { v: number } => x.v != null && Number.isFinite(x.v))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map(({ v, este, t, enRef }) => ({ v, este, t, enRef }));
    por[k] = { ref, serie };
  }
  return { n, por };
}

/**
 * Las mini-barras de una tarjeta: un partido por barra, este en el color de la familia.
 * Rediseño visual (16/12/2026, jueces: «la media y el rango como marcas dentro del
 * micrográfico, no en texto»): la raya, la media de los otros; la banda, su rango.
 * 29/12/2026: la raya y la banda, de sus 3 últimos partidos con GPS antes de este
 * (los que entran en la referencia), no de todos los demás.
 */
function MiniSerie({ serie, c, pct }: { serie: MediaFam["serie"]; c: string; pct: boolean }) {
  if (serie.length < 3) return null;
  const max = Math.max(1e-9, ...serie.map((x) => x.v));
  const w = 100 / serie.length;
  const otros = serie.filter((x) => x.enRef).map((x) => x.v);
  const media = otros.length ? otros.reduce((a, b) => a + b, 0) / otros.length : null;
  const y = (v: number) => 22 - (v / max) * 20;
  return (
    <svg viewBox="0 0 100 22" preserveAspectRatio="none" className="mt-2 block h-6 w-full" role="img" aria-label={`Los ${serie.length} partidos de la temporada${pct ? " en %" : " por 10′ de balón en juego"}; raya, la media de sus 3 últimos antes de este; banda, su rango`}>
      {otros.length >= 2 && <rect x={0} width={100} y={y(Math.max(...otros))} height={Math.max(0.5, y(Math.min(...otros)) - y(Math.max(...otros)))} fill={tinta(0.07)} />}
      {serie.map((x, i) => {
        const h = Math.max(1.5, (x.v / max) * 20);
        return (
          <rect key={i} x={i * w + w * 0.15} y={22 - h} width={w * 0.7} height={h} rx={0.6} fill={x.este ? c : tinta(0.26)}>
            <title>{`${x.t}: ${fmt(x.v, 1)}${pct ? " %" : " por 10′ de balón en juego"}`}</title>
          </rect>
        );
      })}
      {media != null && <line x1={0} x2={100} y1={y(media)} y2={y(media)} stroke={tinta(0.7)} strokeWidth={0.8} strokeDasharray="2 1.5" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** La conclusión de una tarjeta, en una línea: ▲ +48 % vs media (la presión, en puntos). Neutra: más no es mejor. */
function ConclusionTarjeta({ v, m, esPct }: { v: number; m: MediaFam; esPct: boolean }) {
  const d = esPct ? v - m.ref.media : m.ref.media ? (v / m.ref.media - 1) * 100 : null;
  if (d == null || !Number.isFinite(d)) return null;
  const r = Math.round(d);
  return (
    <span className="mt-1 flex min-w-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums text-white/85">
      <span aria-hidden className="text-white/55">{r > 0 ? "▲" : r < 0 ? "▼" : "="}</span>
      <span className="truncate">
        {r > 0 ? "+" : r < 0 ? "−" : ""}
        {Math.abs(r)}
        {esPct ? " pt" : " %"} <span className="font-sans font-normal text-white/55">vs media{m.ref.tendencia ? " · tendencia" : ""}</span>
      </span>
    </span>
  );
}

function Familias({ prefs, cambia, medias, valor, linea, todas }: { prefs: Prefs; cambia: (k: Familia) => void; medias: Medias; valor: Record<Familia, number>; linea: (f: (typeof FAMILIAS)[number]) => [string, string]; todas: number }) {
  return (
    /* 16/12/2026 (jueces, móvil): rejilla de 2 columnas. Rediseño visual (16/12/2026): cifra héroe + una línea + micrográfico; la media y el rango, al pasar el ratón y como marcas. */
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6" role="tablist" aria-label="Familia de acciones">
      {FAMILIAS.map((f) => {
        const [una, larga] = linea(f);
        const activa = f.k === prefs.familia;
        const I = f.icono;
        const m = medias.por[f.k];
        const v = valor[f.k];
        const esPct = f.k === "presion";
        const dec = esPct ? 0 : 1;
        const titulo = `${larga}${m ? ` · media de ${m.ref.n === 1 ? "su último partido" : `sus ${m.ref.n} últimos`}: ${fmt(m.ref.media, dec)}${esPct ? " %" : ""} (de ${fmt(m.ref.min, dec)} a ${fmt(m.ref.max, dec)})${m.ref.tendencia ? " · tendencia" : ""}` : ""}`;
        return (
          <button
            key={f.k}
            type="button"
            role="tab"
            aria-selected={activa}
            onClick={() => cambia(f.k)}
            title={titulo}
            className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-3 text-left transition sm:p-3.5 ${activa ? "border-white/25 bg-white/[0.07]" : "border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]"}`}
          >
            <span aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-25 blur-2xl transition group-hover:opacity-45" style={{ background: f.c }} />
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">
              <I size={13} aria-hidden className="shrink-0" style={{ color: f.c }} />
              {/* 27/12/2026 (los tres jueces: «PRESIÓN TRAS P…», «LLEGADAS AL ÁR…» a 390 px): rótulo corto en el móvil y dos líneas si hace falta. */}
              <span className="min-w-0 sm:hidden"><span className="line-clamp-2">{F_CORTO[f.k] ?? f.t}</span></span>
              <span className="hidden min-w-0 sm:block"><span className="line-clamp-2">{f.t}</span></span>
            </span>
            <span className="mt-1.5 flex flex-wrap items-baseline gap-x-1">
              <span className="font-mono text-3xl font-bold leading-none tracking-tight text-white tabular-nums sm:text-4xl">{esPct ? `${Math.round(v)}` : v}</span>
              {esPct && <span className="font-mono text-sm text-white/55">%</span>}
            </span>
            {/* 2.ª vuelta (16/12/2026, jueces: «la conclusión en una línea bajo la cifra, “+48 % vs media”; la base en una sola línea de 11 px»). */}
            {m ? <ConclusionTarjeta v={v} m={m} esPct={esPct} /> : null}
            <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/55">{una}</span>
            {m && <MiniSerie serie={m.serie} c={f.c} pct={esPct} />}
            {activa && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full" style={{ background: f.c }} />}
          </button>
        );
      })}
      <span className="sr-only">{todas} acciones en el partido</span>
    </div>
  );
}

/*
| EL TITULAR DE ARRIBA/*
| EL TITULAR DE ARRIBA (05/12/2026, expertos: «abre con seis tarjetas de números y
| ningún gráfico-conclusión»): una frase con la cifra y su base, y una barra.
| Con la familia elegida y sin filtros (todo el partido).
*/
function Titular({ p, fam, lista, corto, refPresion, refPase = null, fuente, notaTarjetas }: { p: PartidoCondicional; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; refPresion: Referencia | null; refPase?: Referencia | null; fuente: string; notaTarjetas: string }) {
  /* La conclusión para el lunes es un consejo de entrenamiento: tras el interruptor «Qué entrenar». */
  const entrenar = useTextosEntrenar();
  /*
  | Rediseño visual (16/12/2026, jueces: «el titular de rupturas en una línea con su
  | barra; el segundo renglón sobra»): una línea con la cifra y una barra con la
  | marca de la media de los otros partidos; quién más, lo que deja y la fuente, al ⓘ.
  | 29/12/2026: la media, la de sus 3 últimos partidos con GPS antes de este.
  */
  let linea = "";
  let detalle = "";
  let lunesDato = "";
  let lunesAccion = "";
  let barra: { pct: number; ref: number | null; c: string; t: string } | null = null;
  let robos: { t: string; a: number; b: number; c: string }[] = [];
  if (fam.k === "presion") {
    const perd = p.acciones!.presionTrasPerdida.perdidas;
    const dos = perd.filter((x) => x[5].length >= 2);
    const rc = dos.filter((x) => x[4] != null).length;
    const rs = perd.filter((x) => x[5].length < 2 && x[4] != null).length;
    if (!perd.length) return null;
    linea = `Presión tras pérdida: ${dos.length} de ${perd.length} con 2 o más encima`;
    detalle = `${dos.length} de ${perd.length} pérdidas con 2 o más encima en 5 s (${pctDe(dos.length, perd.length)} %)${refPresion ? `, frente a ${Math.round(refPresion.media)} % de media de ${refPresion.n === 1 ? "su último partido" : `sus ${refPresion.n} últimos partidos`} con GPS` : ""}. Con 2 o más encima robamos en 8 s el ${pctDe(rc, dos.length)} % (${rc} de ${dos.length}); con menos, el ${pctDe(rs, perd.length - dos.length)} % (${rs} de ${perd.length - dos.length}).`;
    barra = { pct: pctDe(dos.length, perd.length), ref: refPresion ? refPresion.media : null, c: fam.c, t: "con 2 o más encima en 5 s" };
    robos = [
      { t: "Robo en 8 s · 2 o más encima", a: rc, b: dos.length, c: MEJOR },
      { t: "Robo en 8 s · menos encima", a: rs, b: perd.length - dos.length, c: tinta(0.45) },
    ];
  } else {
    if (!lista.length) return null;
    const ok = lista.filter(exito).length;
    /* 27/12/2026 (análisis y marketing: «“21 de 37 le buscan o recibe” no se entiende»): con pase, la frase entera y su %. */
    const conPase = fam.k === "rupturas" || fam.k === "desmarques" || fam.k === "area";
    linea = conPase ? `${ok} de ${lista.length} ${fam.k === "rupturas" ? "rupturas" : fam.k === "area" ? "llegadas al área" : "desmarques"} acabaron con un pase hacia quien rompe (${pctDe(ok, lista.length)} %)` : `${fam.t}: ${ok} de ${lista.length} ${EXITO_ES[fam.k]}`;
    detalle = `${fam.t}: ${ok} de ${lista.length} (${pctDe(ok, lista.length)} %) ${EXITO_ES[fam.k]}. Quién más: ${quienMas(lista, corto, fam.k)}.`;
    barra = { pct: pctDe(ok, lista.length), ref: fam.k === "rupturas" && refPase && !refPase.tendencia ? refPase.media : null, c: fam.c, t: EXITO_ES[fam.k] };
    /* 16/12/2026 (jueces: «el titular de rupturas con una conclusión para el lunes y su métrica»). */
    if (fam.k === "rupturas" && lista.length >= 10) {
      const porJ = new Map<number, { n: number; ok: number }>();
      for (const a of lista) {
        const x = porJ.get(a.j) ?? { n: 0, ok: 0 };
        x.n++;
        if (exito(a)) x.ok++;
        porJ.set(a.j, x);
      }
      const [tj, top] = [...porJ.entries()].sort((a, b) => b[1].n - a[1].n || b[1].ok - a[1].ok)[0] ?? [];
      const pEq = pctDe(ok, lista.length);
      const ref = refPase && !refPase.tendencia ? refPase : null;
      const refTxt = ref ? `; media de sus ${ref.n} últimos partidos, ${Math.round(ref.media)} %` : "";
      if (top && tj != null && top.n >= 5 && pctDe(top.ok, top.n) <= pEq - 10) {
        lunesDato = `Lo que deja: ${corto(tj)} rompe ${top.n} veces y le buscan en ${top.ok} (${pctDe(top.ok, top.n)} %), frente al ${pEq} % del equipo hoy${refTxt}${top.n < 10 ? " (menos de 10 rupturas: tendencia)" : ""}.`;
        lunesAccion = `Lunes: el pase a la carrera de ${corto(tj)} (≥ ${Math.round(ref?.media ?? pEq)} %)`;
      } else if (ref && pEq <= ref.media - 5) {
        lunesDato = `Lo que deja: hoy ${ok} de ${lista.length} rupturas con pase (${pEq} %)${refTxt}.`;
        lunesAccion = `Lunes: buscar más la ruptura (≥ ${Math.round(ref.media)} % con pase)`;
      }
    }
  }
  return (
    <section aria-label="La conclusión" className="rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-0 text-lg font-semibold leading-snug text-white sm:text-xl">{linea}</p>
        {barra && (
          <span className="flex min-w-[180px] flex-1 items-center gap-2" title={`${barra.pct} % ${barra.t}${barra.ref != null ? ` · media de sus 3 últimos partidos: ${Math.round(barra.ref)} %` : ""}`}>
            <span className="relative h-2.5 flex-1 rounded-full bg-white/10" aria-hidden>
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${barra.pct}%`, background: barra.c }} />
              {barra.ref != null && <span className="absolute -inset-y-1 w-0.5 rounded bg-white/70" style={{ left: `${Math.min(100, barra.ref)}%` }} />}
            </span>
            <span className="font-mono text-base font-bold tabular-nums text-white">{barra.pct} %</span>
          </span>
        )}
        <InfoTip etiqueta="Cómo se lee la conclusión">
          <span className="block">{detalle}</span>
          {lunesDato && <span className="mt-1.5 block">{lunesDato}</span>}
          {barra?.ref != null && <span className="mt-1.5 block">La marca blanca de la barra: la media de sus 3 últimos partidos con GPS antes de este.</span>}
          <span className="mt-1.5 block text-white/60">{fuente}</span>
          {notaTarjetas && <span className="mt-1.5 block text-white/60">{notaTarjetas}</span>}
        </InfoTip>
        {/* 14/12/2026 (análisis): junto a la conclusión, el plan y la ficha del rival (en todas las familias, 16/12). */}
        {p.rival ? <EnlacesRival rival={p.rival} className="flex flex-wrap gap-1.5 sm:ml-auto" /> : null}
      </div>
      {(lunesAccion && entrenar) || robos.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          {lunesAccion && entrenar ? <Pastilla color={ORO}>{lunesAccion}</Pastilla> : null}
          {robos.map((x) => (
            <span key={x.t} className="flex min-w-[220px] flex-1 items-center gap-2" title={`${x.a} de ${x.b}`}>
              <span className="whitespace-nowrap text-white/65">{x.t}</span>
              <span className="relative h-1.5 flex-1 rounded-full bg-white/10" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pctDe(x.a, x.b)}%`, background: x.c }} />
              </span>
              <span className="font-mono tabular-nums text-white/80">{pctDe(x.a, x.b)} %</span>
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------ lo que dice ------------------------------ */

const pctDe = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
/* El carril donde acaba (y de Opta: 100 = banda izquierda, arriba en el campo). */
const carril = (y: number) => (y >= 66.7 ? "izquierda" : y <= 33.3 ? "derecha" : "centro");

/*
| La conclusión y «qué entrenamos» (03/12/2026, jueces: «el mapa no dice qué
| pasó»). Sale de las acciones que se ven (con los filtros puestos).
*/
type PlanMapa = { tarea: string; cuenta: string; objetivo: string; base: string; muestra: number };
function analisisMapa(p: PartidoCondicional, fam: (typeof FAMILIAS)[number], lista: Accion[], corto: (j: number) => string, otros: FilaIndice[]): { dice: string; plan: PlanMapa | null } {
  let dice = "";
  /*
  | «Qué entrenamos» (04/12/2026, jueces: +0,5): la tarea, qué se cuenta y el
  | objetivo con su base sacada de un dato de este partido; ninguna cifra que
  | no salga de aquí.
  */
  /* base: de dónde sale la cifra del objetivo («J14: 4 de 8 por la izquierda»); muestra: sobre cuántas acciones se apoya. */
  let plan: PlanMapa | null = null;
  const enJ = p.jornada != null ? `en J${p.jornada}` : "en este partido";
  const J = p.jornada != null ? `J${p.jornada}` : "Este partido";
  if (fam.k === "presion") {
    const perd = p.acciones!.presionTrasPerdida.perdidas;
    const conDos = perd.filter((x) => x[5].length >= 2);
    const sinDos = perd.filter((x) => x[5].length < 2);
    const rc = conDos.filter((x) => x[4] != null).length;
    const rs = sinDos.filter((x) => x[4] != null).length;
    const altas = perd.filter((x) => x[2] >= 50);
    dice = `Con 2 o más encima robamos en 8 s ${rc} de ${conDos.length} (${pctDe(rc, conDos.length)} %); con menos, ${rs} de ${sinDos.length} (${pctDe(rs, sinDos.length)} %). ${altas.length} de ${perd.length} pérdidas fueron en campo rival.${basePerdidas(p).sinMedir ? ` Base: ${basePerdidas(p).nota}.` : ""}`;
    plan =
      pctDe(rc, conDos.length) > pctDe(rs, sinDos.length) + 5
        ? {
            tarea: "rondo de transición 4×4+3 en 30×25 m; tras perder, dos al balón en 2 s; 6 series de 1′ a la intensidad del peor minuto de los medios.",
            cuenta: "pérdidas con 2 o más encima y cuántas acaban en robo en 8 s.",
            objetivo: `2 o más encima en más de ${conDos.length} de cada ${perd.length} pérdidas (${pctDe(conDos.length, perd.length)} % ${enJ}): con dos robamos el ${pctDe(rc, conDos.length)} %, con menos el ${pctDe(rs, sinDos.length)} %.`,
            base: `${J}: ${conDos.length} de ${perd.length} pérdidas con 2 o más encima; robo en 8 s ${rc} de ${conDos.length} con dos y ${rs} de ${sinDos.length} con menos`,
            muestra: perd.length,
          }
        : {
            tarea: "rondo de transición con regla de 5 s para recuperar; el segundo hombre cubre y cierra el pase por dentro.",
            cuenta: "robos en 8 s cuando van 2 o más al balón.",
            objetivo: `con 2 o más encima, robar más del ${pctDe(rc, conDos.length)} % de ${enJ} (${rc} de ${conDos.length}); hoy no mejora al ${pctDe(rs, sinDos.length)} % de cuando va uno.`,
            base: `${J}: robo en 8 s ${rc} de ${conDos.length} con 2 o más encima y ${rs} de ${sinDos.length} con menos`,
            muestra: perd.length,
          };
  } else if (lista.length) {
    const n = lista.length;
    const ok = lista.filter(exito).length;
    const carriles = ["izquierda", "centro", "derecha"]
      .map((c) => {
        const l = lista.filter((a) => carril(a.y1) === c);
        return { c, n: l.length, ok: l.filter(exito).length };
      })
      .sort((a, b) => b.n - a.n);
    /* Concordancia (jueces, 2.ª vuelta): «el carril izquierdo», no «el carril izquierda». */
    const adj = (c: string) => (c === "centro" ? "central" : c === "izquierda" ? "izquierdo" : "derecho");
    const porEl = (c: string) => (c === "centro" ? "por el centro" : `por la ${c}`);
    const porJ = new Map<number, number>();
    for (const a of lista) porJ.set(a.j, (porJ.get(a.j) ?? 0) + 1);
    const sprints = lista.filter((a) => a.sprint).length;
    /* «La mayoría» sólo si pasa de la mitad (jueces). */
    const reparto = carriles[0].n * 2 > n ? `la mayoría acaban ${porEl(carriles[0].c)} (${carriles[0].n} de ${n})` : `el carril con más, el ${adj(carriles[0].c)}: ${carriles[0].n} de ${n}`;
    /* Por jugador con 3 o más: el mejor % de éxito, base del objetivo. */
    const mejorJ = [...porJ.entries()]
      .filter(([, m]) => m >= 3)
      .map(([j, m]) => ({ j, m, ok: lista.filter((a) => a.j === j && exito(a)).length }))
      .sort((a, b) => b.ok / b.m - a.ok / a.m)[0];
    const nombreFam = fam.k === "area" ? "llegadas" : fam.t.toLowerCase();
    /* El tramo de 15′ con mejor % (con 3 o más), otra base posible del objetivo. */
    const mejorT = Array.from({ length: 7 }, (_, i) => {
      const l = lista.filter((a) => tramoDe(a) === i);
      return { i, n: l.length, ok: l.filter(exito).length };
    })
      .filter((t) => t.n >= 3)
      .sort((a, b) => b.ok / b.n - a.ok / a.n)[0];
    switch (fam.k) {
      case "rupturas":
      case "desmarques":
      case "area": {
        dice = `${n} ${nombreFam}; ${reparto}. Quién más: ${quienMas(lista, corto, fam.k)}. Nos buscan con pase en ${ok} de ${n} (${pctDe(ok, n)} %).`;
        const fuerte = carriles[0];
        const debil = carriles[2];
        const mejorPct = [...carriles].filter((c) => c.n >= 2).sort((a, b) => b.ok / b.n - a.ok / a.n)[0];
        if (pctDe(ok, n) < 35) {
          plan = {
            tarea: "pase al espacio: poseedor orientado y desmarque de ruptura a la señal; 3 series de 3′ a la carga del peor escenario.",
            cuenta: `${nombreFam} con pase hacia él (le buscan o recibe).`,
            objetivo:
              mejorPct && pctDe(mejorPct.ok, mejorPct.n) > pctDe(ok, n)
                ? `≥ ${pctDe(mejorPct.ok, mejorPct.n)} % con pase, lo que ya sacamos ${porEl(mejorPct.c)} ${enJ} (${mejorPct.ok} de ${mejorPct.n}); hoy en total ${ok} de ${n} (${pctDe(ok, n)} %).`
                : `más de ${ok} de ${n} con pase (${pctDe(ok, n)} % ${enJ}).`,
            base: mejorPct && pctDe(mejorPct.ok, mejorPct.n) > pctDe(ok, n) ? `${J}: ${mejorPct.ok} de ${mejorPct.n} con pase ${porEl(mejorPct.c)}` : `${J}: ${ok} de ${n} con pase`,
            muestra: mejorPct && pctDe(mejorPct.ok, mejorPct.n) > pctDe(ok, n) ? mejorPct.n : n,
          };
        } else if (fuerte.n > debil.n && fuerte.n + debil.n >= 15) {
          /* 05/12/2026 (expertos): una tarea por carril sólo con 15 casos o más entre los dos carriles; el objetivo, en % con su base. */
          plan = {
            tarea: `ataque 7×6 con el carril ${adj(debil.c)} obligatorio para finalizar, con superioridad en ese lado.`,
            cuenta: `${nombreFam} con pase ${porEl(debil.c)}.`,
            objetivo: `≥ ${pctDe(fuerte.ok, fuerte.n)} % con pase ${porEl(debil.c)} (hoy ${pctDe(debil.ok, debil.n)} % · ${debil.ok} de ${debil.n}), como ${porEl(fuerte.c)} ${enJ} (${pctDe(fuerte.ok, fuerte.n)} % · ${fuerte.ok} de ${fuerte.n}).`,
            base: `${J}: ${fuerte.ok} de ${fuerte.n} con pase ${porEl(fuerte.c)}; ${debil.ok} de ${debil.n} ${porEl(debil.c)}`,
            muestra: fuerte.n + debil.n,
          };
        } else {
          /*
          | Pocos casos por carril: se apoya en el total. 11/12/2026 (jueces: «el objetivo
          | no puede salir del mismo partido»): la referencia, todos los partidos con GPS
          | (este y los anteriores), en %; con uno solo, no se fija objetivo.
          */
          const ref = refPase(p, otros, fam.k);
          plan = ref
            ? {
                tarea: "mantener la tarea de pase al espacio, alternando el carril de finalización en cada serie.",
                cuenta: `${nombreFam} con pase hacia él, por carril.`,
                objetivo: `≥ ${pctDe(ref.ok, ref.n)} % con pase, lo de ${ref.donde} juntos; hoy ${ok} de ${n} (${pctDe(ok, n)} %).${ref.partidos < 5 ? ` ${ref.partidos} partidos: tendencia.` : ""}`,
                base: `${ref.donde}: ${ref.ok} de ${ref.n} con pase · ${J}, con pase / total por carril: ${carriles.map((c) => `${c.ok}/${c.n} ${porEl(c.c)}`).join(", ")}`,
                muestra: ref.n,
              }
            : {
                tarea: "mantener la tarea de pase al espacio, alternando el carril de finalización en cada serie.",
                cuenta: `${nombreFam} con pase hacia él, por carril.`,
                objetivo: `sin objetivo hasta tener otro partido con GPS con que compararlo; hoy ${ok} de ${n} (${pctDe(ok, n)} %).`,
                base: `${J}, con pase / total por carril: ${carriles.map((c) => `${c.ok}/${c.n} ${porEl(c.c)}`).join(", ")}`,
                muestra: n,
              };
        }
        break;
      }
      case "repliegues":
        dice = `${n} repliegues; ${ok} de ${n} (${pctDe(ok, n)} %) acaban por detrás del balón y ${sprints} son a sprint. Quién más: ${quienMas(lista, corto, fam.k)}.`;
        plan = {
          tarea:
            pctDe(ok, n) < 60
              ? "transición defensiva desde campo rival: carrera de vuelta a sprint en los primeros 5 s, cerrando por dentro."
              : "mantener el volumen de sprint hacia atrás en las tareas de transición.",
          cuenta: "repliegues que acaban por detrás del balón.",
          objetivo:
            mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n)
              ? `≥ ${pctDe(mejorJ.ok, mejorJ.m)} % por detrás del balón, lo de ${corto(mejorJ.j)} ${enJ} (${mejorJ.ok} de ${mejorJ.m}); el equipo, ${ok} de ${n} (${pctDe(ok, n)} %).`
              : mejorT && pctDe(mejorT.ok, mejorT.n) > pctDe(ok, n)
                ? `≥ ${pctDe(mejorT.ok, mejorT.n)} % por detrás del balón, lo del tramo ${TRAMO_ES[mejorT.i]} ${enJ} (${mejorT.ok} de ${mejorT.n}); en todo el partido, ${ok} de ${n}.`
                : `≥ ${pctDe(ok, n)} % por detrás del balón, como ${enJ} (${ok} de ${n}).`,
          base:
            mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n)
              ? `${J}: ${corto(mejorJ.j)}, ${mejorJ.ok} de ${mejorJ.m} por detrás del balón`
              : mejorT && pctDe(mejorT.ok, mejorT.n) > pctDe(ok, n)
                ? `${J}: ${mejorT.ok} de ${mejorT.n} ${TRAMO_ES[mejorT.i]}`
                : `${J}: ${ok} de ${n} por detrás del balón`,
          muestra: mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n) ? mejorJ.m : mejorT && pctDe(mejorT.ok, mejorT.n) > pctDe(ok, n) ? mejorT.n : n,
        };
        break;
      case "conducciones":
        dice = `${n} conducciones a alta intensidad; ${ok} de ${n} acaban en el área o en remate. Quién más: ${quienMas(lista, corto, fam.k)}.`;
        plan = {
          tarea: "conducción tras robo con finalización en 8 s, con un apoyo y una ruptura acompañando.",
          cuenta: "conducciones que llegan al área o acaban en remate.",
          objetivo:
            mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n)
              ? `≥ ${pctDe(mejorJ.ok, mejorJ.m)} % acabando en el área o en remate, lo de ${corto(mejorJ.j)} ${enJ} (${mejorJ.ok} de ${mejorJ.m}); el equipo, ${ok} de ${n}.`
              : `más de ${ok} de ${n} (${pctDe(ok, n)} % ${enJ}) acabando en el área o en remate.`,
          base: mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n) ? `${J}: ${corto(mejorJ.j)}, ${mejorJ.ok} de ${mejorJ.m} al área o a remate` : `${J}: ${ok} de ${n} al área o a remate`,
          muestra: mejorJ && pctDe(mejorJ.ok, mejorJ.m) > pctDe(ok, n) ? mejorJ.m : n,
        };
        break;
    }
  } else {
    dice = "Ninguna acción con estos filtros.";
  }
  return { dice, plan };
}

/* Rediseño visual (16/12/2026): lo que dice el mapa va al ⓘ del bloque; aquí sólo «Qué entrenamos», con el interruptor encendido. */
function LoQueDice({ p, fam, lista, corto, otros }: { p: PartidoCondicional; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; otros: FilaIndice[] }) {
  const entrenar = useTextosEntrenar();
  const { plan } = analisisMapa(p, fam, lista, corto, otros);
  if (!plan || !entrenar) return null;
  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm">
      {plan && (
        <div className="text-white/70">
          <b className="text-[#C8A96B]">Qué entrenamos:</b>
          <dl className="mt-0.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
            <dt className="font-semibold text-white/80">Tarea</dt>
            <dd>{plan.tarea[0].toUpperCase() + plan.tarea.slice(1)}</dd>
            <dt className="font-semibold text-white/80">Se cuenta</dt>
            <dd>{plan.cuenta[0].toUpperCase() + plan.cuenta.slice(1)}</dd>
            {/* 04/12/2026 (expertos): con menos de 15 casos no es un objetivo firme, es algo «a vigilar». */}
            <dt className="font-semibold text-white/80" title={plan.muestra < 15 ? "Menos de 15 casos detrás de la cifra: una referencia para vigilar, no un objetivo" : undefined}>{plan.muestra < 15 ? "A vigilar" : "Objetivo"}</dt>
            {/* 05/12/2026 (expertos): con menos de 15 casos, en gris y con la marca de tendencia (no como una orden). */}
            <dd className={plan.muestra < 15 ? "text-white/50" : undefined}>
              {plan.muestra < 15 ? <span className="mr-1.5 rounded-full border border-white/20 px-1.5 text-[11px] text-white/55">tendencia</span> : null}
              {plan.objetivo[0].toUpperCase() + plan.objetivo.slice(1)}
            </dd>
            <dt className="font-semibold text-white/80">Sale de</dt>
            <dd className="text-white/60">
              {plan.base}
              {plan.muestra < 15 ? ` · ${plan.muestra} ${plan.muestra === 1 ? "caso" : "casos"}, menos de 15: tendencia, no regla` : ""}
            </dd>
          </dl>
        </div>
      )}
    </div>
  );
}

/*
| La lectura de «Cuándo»: un titular con la conclusión y el resto debajo. Con
| 04/12/2026 (expertos): si un tramo de la segunda parte se queda casi vacío
| («0 de 19 del 75′ al 90′»), se dice, y el tercer valor pide el enlace a «¿Se
| cae el equipo?» (vista Equipo, #se-cae).
*/
function lecturaCuando(lista: Accion[]): [string, string, boolean] {
  if (!lista.length) return ["Ninguna acción con estos filtros.", "", false];
  const tramos = Array.from({ length: 7 }, (_, i) => ({ i, n: lista.filter((a) => tramoDe(a) === i).length }));
  const top = [...tramos].sort((a, b) => b.n - a.n)[0];
  const p1 = lista.filter((a) => a.parte === 1).length;
  const p2 = lista.length - p1;
  /* El tramo más vacío entre el 0′ y el 90′ (sin el descuento, que es corto). */
  const vacio = lista.length >= 8 ? [...tramos.slice(0, 6)].sort((a, b) => a.n - b.n || b.i - a.i)[0] : null;
  const importante = vacio && vacio.n * 10 <= lista.length ? vacio : null;
  return [
    /* 2.ª vuelta (16/12/2026, jueces: «quitar “10 de 52 del 0′ al 15′” como titular; la franja más cargada, resaltada»): la franja con más va en el gráfico; la frase, sólo si un tramo se queda casi vacío. */
    importante ? `Sólo ${importante.n} de ${lista.length} ${TRAMO_ES[importante.i]}` : "",
    /* 11/12/2026 (jueces): con pocas acciones es tendencia, y antes de achacarlo al cansancio se cruza con el balón del rival. */
    `El tramo con más: ${TRAMO_ES[top.i]}, ${top.n} de ${lista.length} (${pctDe(top.n, lista.length)} %). Primera parte ${p1}, segunda ${p2}${p2 < p1 * 0.75 ? `${lista.length < 30 ? ` (tendencia: ${lista.length} acciones)` : ""}: bajan en la segunda; antes de achacarlo al cansancio, cruzarlo con cuánto balón tuvo el rival en el pulso del partido.` : "."}`,
    Boolean(importante && importante.i >= 3) || p2 < p1 * 0.75,
  ];
}

/* ------------------------------- a tu gusto ------------------------------- */

function Ajustes({ p, prefs, cambia, reinicia, n }: { p: PartidoCondicional; prefs: Prefs; cambia: (x: Partial<Prefs>) => void; reinicia: () => void; n: number }) {
  const js = p.jugadores.filter((j) => j.jugo && j.fiable && j.puesto !== "Goalkeeper").sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const presion = prefs.familia === "presion";
  /* Los filtros de menos uso, plegados tras «Más filtros» (jueces: «no caben»; expertos 04/12: también en el ordenador). */
  const [abierto, setAbierto] = useState(false);
  /* 14/12/2026 (marketing, móvil): en el móvil, «A tu gusto» y los filtros plegados en un botón; en el ordenador, como siempre. */
  const [verMovil, setVerMovil] = useState(false);
  const conFiltros = Boolean(prefs.jugador) || prefs.parte !== "todo" || prefs.vMin > 21 || prefs.soloSprint;
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-sm">
      <button type="button" onClick={() => setVerMovil((x) => !x)} aria-expanded={verMovil} className="inline-flex min-h-[40px] w-full items-center gap-1.5 text-left text-xs font-semibold uppercase tracking-[0.14em] text-white/60 sm:hidden">
        <SlidersHorizontal size={14} aria-hidden /> A tu gusto: filtros{conFiltros ? " (con filtros)" : ""}
        <span className="ml-auto text-white/50">{verMovil ? "▾" : "▸"}</span>
      </button>
      <div className={`${verMovil ? "flex" : "hidden"} w-full flex-wrap items-center gap-2.5 sm:contents`}>
      <span className="hidden items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45 sm:inline-flex">
        <SlidersHorizontal size={13} aria-hidden /> A tu gusto
      </span>
      {/* Rediseño visual (16/12/2026, jueces: «5 estilos distintos»): todo con el estilo de Segmentos del kit. */}
      <select aria-label="Jugador" value={prefs.jugador} onChange={(e) => cambia({ jugador: e.target.value })} className="min-h-[34px] max-w-[220px] rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-xs font-medium text-white" style={prefs.jugador ? { boxShadow: "inset 0 0 0 1px rgba(200,169,107,0.55)" } : undefined}>
        <option value="">Todo el equipo</option>
        {js.map((j) => (
          <option key={j.playerId} value={j.playerId}>
            {j.nombre}
          </option>
        ))}
      </select>
      {/* 04/12/2026 (expertos): a la vista, Jugador y Color (por desenlace); el resto, en «Más filtros». */}
      {!presion && (
        <Segmentos<Prefs["color"]>
          etiqueta="Color"
          valor={prefs.color}
          onCambia={(v) => cambia({ color: v })}
          opciones={[
            { k: "desenlace", t: "Color: desenlace" },
            { k: "velocidad", t: "Velocidad" },
            { k: "jugador", t: "Jugador" },
          ]}
        />
      )}
      {!presion && (
        <Segmentos<"mas" | "menos">
          etiqueta="Más filtros"
          valor={abierto ? "mas" : "menos"}
          onCambia={() => setAbierto((x) => !x)}
          opciones={[{ k: "mas", t: `Más filtros${!abierto && (prefs.parte !== "todo" || prefs.vMin > 21 || prefs.soloSprint) ? " ●" : ""}` }]}
        />
      )}
      {!presion && abierto && (
        <div className="flex w-full flex-wrap items-center gap-2.5">
          <Segmentos<Prefs["parte"]>
            etiqueta="Parte"
            valor={prefs.parte}
            onCambia={(v) => cambia({ parte: v })}
            opciones={[
              { k: "todo", t: "Todo el partido" },
              { k: "1", t: "1.ª parte" },
              { k: "2", t: "2.ª parte" },
            ]}
          />
          <Segmentos<"todas" | "sprint">
            etiqueta="Sprints"
            valor={prefs.soloSprint ? "sprint" : "todas"}
            onCambia={(v) => cambia({ soloSprint: v === "sprint" })}
            opciones={[
              { k: "todas", t: "Todas" },
              { k: "sprint", t: "Sólo sprints (24+)" },
            ]}
          />
          <label className="inline-flex min-h-[34px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-white/70">
            <span className="whitespace-nowrap">Desde</span>
            <input type="range" min={21} max={30} step={0.2} value={prefs.vMin} onChange={(e) => cambia({ vMin: Number(e.target.value) })} className="h-8 w-28 accent-[#C8A96B]" aria-label="Velocidad mínima" />
            <span className="w-[68px] font-mono tabular-nums text-white">{fmt(prefs.vMin, 1)} km/h</span>
          </label>
        </div>
      )}
      <span className="ml-auto flex items-center gap-3">
        {!presion && <span className="font-mono text-xs text-white/50 tabular-nums">{n} en el campo</span>}
        <button type="button" onClick={reinicia} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs text-white/55 hover:text-white" title="Volver a como venía">
          <RotateCcw size={13} aria-hidden /> Restablecer
        </button>
      </span>
      </div>
    </div>
  );
}

/* --------------------------------- el campo -------------------------------- */

function CampoAcciones({ lista, colorDe, sel, encima, elige, setEncima, clave }: { lista: Accion[]; colorDe: (a: Accion) => string; sel: number | null; encima: number | null; elige: (i: number | null) => void; setEncima: (i: number | null) => void; clave: string }) {
  const foco = encima ?? sel;
  /* Las más rápidas encima. */
  const orden = [...lista].sort((a, b) => a.vmax - b.vmax);
  return (
    <div className="relative w-full min-w-0">
      <style>{`@keyframes acc-dibuja{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes acc-aparece{from{opacity:0}to{opacity:1}}.acc-traza{stroke-dasharray:1;animation:acc-dibuja .7s cubic-bezier(.2,.7,.2,1) both}.acc-punta{animation:acc-aparece .3s ease-out both}@media (prefers-reduced-motion:reduce){.acc-traza,.acc-punta{animation:none}}@media (max-width:640px){.acc-traza{stroke-width:7px}.acc-traza.acc-sprint{stroke-width:10px}.acc-traza.acc-foco{stroke-width:12px}}`}</style>
      <Cesped etiqueta={`${lista.length} acciones en el campo`}>
        <defs>
          <filter id="acc-brillo" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g key={clave}>
          {orden.map((a, k) => {
            const x1 = sx(a.x0);
            const y1 = sy(a.y0);
            const x2 = sx(a.x1);
            const y2 = sy(a.y1);
            /* Una curva suave: el punto de control, un poco a un lado del centro. */
            const mx = (x1 + x2) / 2 - (y2 - y1) * 0.12;
            const my = (y1 + y2) / 2 + (x2 - x1) * 0.12;
            const ang = Math.atan2(y2 - my, x2 - mx);
            /* En el móvil (390 px) el campo se dibuja a ~1/3: el trazo sube por CSS (.acc-traza) para seguir en 2 px o más. */
            const ancho = a.sprint ? 5 : 3.5;
            const l = Math.max(20, ancho * 4.5);
            const c = colorDe(a);
            const apagada = foco != null && foco !== a.id;
            const retraso = `${Math.min(k * 6, 600)}ms`;
            return (
              <g
                key={a.id}
                opacity={apagada ? 0.7 : 1}
                style={{ cursor: "pointer", transition: "opacity .2s" }}
                onMouseEnter={() => setEncima(a.id)}
                onMouseLeave={() => setEncima(null)}
                onClick={() => elige(sel === a.id ? null : a.id)}
              >
                <path d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`} fill="none" stroke="transparent" strokeWidth={18} />
                <path
                  className={`acc-traza${a.sprint ? " acc-sprint" : ""}${foco === a.id ? " acc-foco" : ""}`}
                  pathLength={1}
                  d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`}
                  fill="none"
                  stroke={c}
                  strokeWidth={foco === a.id ? ancho + 2 : ancho}
                  strokeLinecap="round"
                  filter={a.sprint || foco === a.id ? "url(#acc-brillo)" : undefined}
                  style={{ animationDelay: retraso }}
                />
                <circle cx={x1} cy={y1} r={7} fill={c} opacity={0.8} className="acc-punta" style={{ animationDelay: retraso }} />
                <path className="acc-punta" d={`M${x2},${y2} L${x2 - l * Math.cos(ang - 0.45)},${y2 - l * Math.sin(ang - 0.45)} L${x2 - l * Math.cos(ang + 0.45)},${y2 - l * Math.sin(ang + 0.45)} Z`} fill={c} style={{ animationDelay: `calc(${retraso} + 500ms)` }} />
              </g>
            );
          })}
        </g>
        {!lista.length && (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={26} fill="rgba(255,255,255,0.55)">
            Ninguna con estos filtros
          </text>
        )}
      </Cesped>
    </div>
  );
}

function Leyenda({ prefs, fam, lista, corto, enCampo, clase = "mt-3", prefijo }: { prefs: Prefs; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; enCampo: boolean; clase?: string; prefijo?: string }) {
  /* Con «color: jugador», quién es cada color (sólo los que salen). */
  const jugadores = prefs.color === "jugador" ? [...new Set(lista.map((a) => a.j))].sort((a, b) => a - b) : [];
  return (
    <div className={`${clase} flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60`}>
      {prefijo ? <span className="text-[11px] text-white/55">{prefijo}</span> : null}
      {prefs.color === "velocidad" && (
        <span className="inline-flex items-center gap-2">
          21
          <span aria-hidden className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${colorVel(21)}, ${colorVel(26)}, ${colorVel(32)})` }} />
          32+ km/h
        </span>
      )}
      {prefs.color === "desenlace" && fam.k === "rupturas" && (
        <span className="inline-flex flex-wrap items-center gap-2">
          <span aria-hidden className="h-2 w-5 rounded-full" style={{ background: MEJOR }} /> recibe
          <span aria-hidden className="ml-2 h-2 w-5 rounded-full" style={{ background: BUSCADA }} /> le buscan, no recibe
          <span aria-hidden className="ml-2 h-2 w-5 rounded-full" style={{ background: tinta(0.55) }} /> sin pase
        </span>
      )}
      {prefs.color === "desenlace" && fam.k !== "rupturas" && (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-2 w-5 rounded-full" style={{ background: MEJOR }} /> {EXITO_ES[fam.k]}
          {fam.k !== "desmarques" && fam.k !== "area" && (
            <>
              <span aria-hidden className="ml-2 h-2 w-5 rounded-full" style={{ background: tinta(0.55) }} /> {fam.k === "repliegues" ? "llega por delante del balón" : fam.k === "conducciones" ? "ni área ni remate" : "sin pase"}
            </>
          )}
        </span>
      )}
      {jugadores.map((j) => (
        <span key={j} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: PALETA_JUG[j % PALETA_JUG.length] }} /> {corto(j)}
        </span>
      ))}
      <span className="inline-flex items-center gap-2">
        {enCampo ? <span aria-hidden className="h-[5px] w-6 rounded-full" style={{ background: tinta(0.8) }} /> : <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: tinta(0.8) }} />} sprint
      </span>
      {(fam.k === "desmarques" || fam.k === "area") &&
        fam.tipos.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5" title={TIPO[t].que}>
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: TIPO[t].c }} /> {TIPO[t].t}
          </span>
        ))}
      {enCampo ? <span className="text-white/40">atacamos →</span> : null}
    </div>
  );
}

function CampoPerdidas({ p, sel, elige, jugIdx }: { p: PartidoCondicional; sel: number | null; elige: (i: number | null) => void; jugIdx: number }) {
  const perd = p.acciones!.presionTrasPerdida.perdidas;
  return (
    <>
      <style>{`@keyframes acc-pulso{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}.acc-perd{transform-box:fill-box;transform-origin:center;animation:acc-pulso .5s cubic-bezier(.2,.7,.2,1) both}@media (prefers-reduced-motion:reduce){.acc-perd{animation:none}}`}</style>
      <Cesped etiqueta={`${perd.length} pérdidas en juego`}>
        {perd.map((x, i) => {
          const [, , px, py, rec, quien] = x;
          const suyo = jugIdx < 0 || quien.includes(jugIdx);
          const c = rec != null ? MEJOR : "#E5484D";
          const r = 9 + quien.length * 5;
          return (
            <g key={i} style={{ cursor: "pointer" }} opacity={sel != null && sel !== i ? 0.25 : suyo ? 1 : 0.15} onClick={() => elige(sel === i ? null : i)}>
              <circle className="acc-perd" cx={sx(px)} cy={sy(py)} r={r + 10} fill={c} opacity={0.12} style={{ animationDelay: `${i * 12}ms` }} />
              <circle className="acc-perd" cx={sx(px)} cy={sy(py)} r={r} fill={c} fillOpacity={0.35} stroke={c} strokeWidth={sel === i ? 4 : 2} style={{ animationDelay: `${i * 12}ms` }} />
              <text x={sx(px)} y={sy(py) + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill="#fff" pointerEvents="none">
                {quien.length}
              </text>
            </g>
          );
        })}
      </Cesped>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: MEJOR }} /> robamos en 8 s
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: "#E5484D" }} /> no
        </span>
        <span>El número: cuántos de los nuestros se echan encima en 5 s (estaban a 25 m o menos, cierran 3 m y llegan a 8 m del balón).</span>
      </div>
    </>
  );
}

/* --------------------------------- la ficha -------------------------------- */

function FichaAccion({ p, a, fija, destacada, corto, abre }: { p: PartidoCondicional; a: Accion | null; fija: boolean; destacada: boolean; corto: (j: number) => string; abre: (id: string) => void }) {
  if (!a) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-sm text-white/55">
        Toca una flecha (o pasa el ratón por encima) para ver quién, cuándo, a qué velocidad y cómo acabó, con su vídeo de Opta.
      </div>
    );
  }
  const j = p.jugadores[a.j];
  const t = TIPO[a.tipo];
  return (
    /* 2.ª vuelta (16/12/2026, jueces, móvil 390 px: «el panel de la ruptura se sale»): w-full y min-w-0; el aviso de «destacada», una pastilla que se parte; las cifras en una rejilla que cabe. */
    <div className="relative w-full min-w-0 overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.06] to-white/[0.015] p-3 sm:p-4">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-30 blur-3xl" style={{ background: t.c }} />
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-white/70">
              <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: t.c }} />
              {t.t} · {minutoEs(a.parte, a.seg)} · {FASE_ES[a.fase]}
            </span>
            {destacada && (
              <span title="La más rápida con éxito; toca otra flecha para verla">
                <Pastilla color={ORO}>la más destacada</Pastilla>
              </span>
            )}
          </span>
          <button type="button" onClick={() => j && abre(j.playerId)} className="mt-0.5 block max-w-full truncate text-left text-lg font-semibold text-white hover:text-[#C8A96B]">
            {/* 04/12/2026 (expertos): «2 · Fortea» se leía como contador. */}
            {corto(a.j)}
            {j?.dorsal ? <span className="ml-1.5 text-sm font-normal text-white/55">(dorsal {j.dorsal})</span> : null}
          </button>
        </div>
        {!fija && <span className="shrink-0 text-[11px] text-white/40">toca para fijar</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
        {[
          ["Punta", fmt(a.vmax, 1), "km/h"],
          ["Recorre", String(a.metros), "m"],
          ["Dura", fmt(a.dura, 1), "s"],
        ].map(([k, v, u]) => (
          <div key={k} className="min-w-0 rounded-xl border border-white/10 bg-black/20 px-2 py-1.5 sm:px-2.5 sm:py-2">
            <span className="block truncate font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-white/50">{k}</span>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
              <span className="font-mono text-xl font-bold leading-tight text-white tabular-nums sm:text-2xl">{v}</span>
              <span className="text-[11px] text-white/50">{u}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {a.sprint && <Chip c={ORO}>Sprint</Chip>}
        {desenlaces(a).map((d) => (
          <Chip key={d.t} c={d.c}>
            {d.t}
          </Chip>
        ))}
      </div>
      <p className="mt-2 text-xs text-white/50 [overflow-wrap:anywhere]">{t.que[0].toUpperCase() + t.que.slice(1)}.</p>
      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte: a.parte, segundo: a.video }} etiqueta={a.exacto ? "▶ Ver en Opta" : "▶ Opta (segundo aproximado)"} descripcion={`${t.t} de ${j?.nombre ?? ""}, ${minutoEs(a.parte, a.seg)}`} />
        <EnlaceAnalisis p={p} />
        {j && (
          <Link href={hrefJugador("ficha", { nombre: j.nombre })} className="text-xs text-[#C8A96B] hover:underline">
            Su ficha ›
          </Link>
        )}
      </div>
    </div>
  );
}

function FichaPerdida({ p, i, corto, abre }: { p: PartidoCondicional; i: number | null; corto: (j: number) => string; abre: (id: string) => void }) {
  const perd = p.acciones!.presionTrasPerdida.perdidas;
  if (i == null || !perd[i]) {
    const rob = perd.filter((x) => x[4] != null);
    const conDos = perd.filter((x) => x[5].length >= 2);
    const robConDos = conDos.filter((x) => x[4] != null).length;
    const robSin = perd.filter((x) => x[5].length < 2 && x[4] != null).length;
    const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
    return (
      <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 text-sm text-white/75">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5484D]">Lo que dice</span>
        <p className="mt-1.5">
          Con <b className="text-white">dos o más encima</b> robamos en 8 s el <b className="text-white">{pct(robConDos, conDos.length)} %</b> de las veces ({robConDos} de {conDos.length}); con menos, el <b className="text-white">{pct(robSin, perd.length - conDos.length)} %</b>.
          En total, {rob.length} robos en 8 s de {perd.length} pérdidas.
        </p>
        {/* Presionar y robar, cada uno en su barra y con su base (jueces, 04/12/2026). */}
        <div className="mt-3 space-y-2">
          <BarraBase t="Presionamos: 2 o más encima en 5 s" n={conDos.length} de={perd.length} c={TIPO.Q.c} />
          <BarraBase t="Robamos en 8 s" n={rob.length} de={perd.length} c={MEJOR} />
        </div>
        <p className="mt-2 text-xs text-white/50">Toca una pérdida del campo para ver quién se echó encima y su vídeo.</p>
      </div>
    );
  }
  const [parte, seg, , , rec, quien, video, exacto] = perd[i];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.06] to-white/[0.015] p-4">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: rec != null ? MEJOR : "#E5484D" }}>
        Pérdida · {minutoEs(parte, seg)} · {rec != null ? `robamos a los ${fmt(rec, 1)} s` : "sin robo en 8 s"}
      </span>
      <p className="mt-2 text-sm text-white/75">{quien.length ? "Se echan encima:" : "Nadie se echa encima en 5 s."}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {quien.map((j) => (
          <button key={j} type="button" onClick={() => abre(p.jugadores[j].playerId)} className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white hover:border-[#C8A96B]">
            {corto(j)}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte, segundo: video }} etiqueta={exacto ? "▶ Ver en Opta" : "▶ Opta (segundo aproximado)"} descripcion={`Pérdida, ${minutoEs(parte, seg)}`} />
        <EnlaceAnalisis p={p} />
      </div>
    </div>
  );
}

/* Una barra «n de base», con la base escrita. */
function BarraBase({ t, n, de, c }: { t: string; n: number; de: number; c: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-white/70">{t}</span>
        <span className="tabular-nums text-white">
          <b>{n}</b> de {de} <span className="text-white/50">({pctDe(n, de)} %)</span>
        </span>
      </div>
      <span className="relative mt-1 block h-2 overflow-hidden rounded-full bg-white/[0.08]">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${de ? (n / de) * 100 : 0}%`, background: c }} />
      </span>
    </div>
  );
}

/*
| El análisis del partido a un toque (04/12/2026): el «Post del partido» de
| Análisis de datos, que se abre por fecha y rival (la misma dirección que
| `urlPostDelPartido` de lib/post-partido; no se importa para no traerse aquí
| todo Opta).
*/
function EnlaceAnalisis({ p }: { p: PartidoCondicional }) {
  if (!p.fecha || !p.rival) return null;
  const q = new URLSearchParams({ area: "post", fecha: p.fecha.slice(0, 10), rival: p.rival });
  return (
    <Link href={`/data-analisis?${q.toString()}`} className="text-xs text-[#C8A96B] hover:underline" title="El post del partido en Análisis de datos">
      Análisis del partido ›
    </Link>
  );
}

function Chip({ c, children }: { c: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: `color-mix(in srgb, ${c} 35%, transparent)`, color: c, background: `color-mix(in srgb, ${c} 9%, transparent)` }}>
      {children}
    </span>
  );
}

/* -------------------------------- los mejores ------------------------------ */

/** coste (16/12/2026, jueces: «quién rompe mucho y a qué precio»): metros a más de 21 km/h por ruptura, con n rupturas. */
type Fila = { id: string; nombre: string; largo: string; min: number; n: number; ok: number | null; base: number; vmax: number | null; valor: number; sub: string; coste?: { m: number; n: number } };

/*
| Lo que pide cada medida en «Temporada», por familia (04/12/2026, revisión:
| «Los mejores» en Temporada no medía lo mismo que en Partido). Si algún partido
| sumado no trae un campo que la medida necesita, esa medida no se ofrece: mejor
| no enseñarla que enseñar ceros falsos. `null` = no existe en la temporada.
*/
const PIDE: Record<Familia, Record<Prefs["medida"], AccOpcional[] | null>> = {
  rupturas: { n: [], p90: [], vmax: [], exito: ["Rok"] },
  desmarques: { n: [], p90: [], vmax: ["vD"], exito: ["Dok"] },
  repliegues: { n: [], p90: [], vmax: ["vP"], exito: [] },
  conducciones: { n: [], p90: [], vmax: ["vC"], exito: ["Cok"] },
  area: { n: ["areaN"], p90: ["areaN"], vmax: ["areaN", "vA"], exito: ["areaN", "areaOk"] },
  /* «Metros en 3 s» (cierra3) no se guarda en el resumen de cada partido. */
  presion: { n: [], p90: [], vmax: null, exito: [] },
};
const ACC_BASE = ["R", "Rrec", "A", "L", "S", "C", "P", "Pdet", "Q", "area", "vR", "tpCerca", "tpPresiona", "tpRecupera"] as const satisfies readonly (keyof AccTemporada)[];
const accVacia = (): AccTemporada => ({ R: 0, Rrec: 0, A: 0, L: 0, S: 0, C: 0, P: 0, Pdet: 0, Q: 0, area: 0, vR: 0, tpCerca: 0, tpPresiona: 0, tpRecupera: 0 });

function Mejores({ p, otros, prefs, cambia, fam, lista, corto, abre, tp }: { p: PartidoCondicional; otros: FilaIndice[]; prefs: Prefs; cambia: (x: Partial<Prefs>) => void; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; abre: (id: string) => void; tp: NonNullable<PartidoCondicional["acciones"]>["presionTrasPerdida"] }) {
  const presion = fam.k === "presion";
  const conTemporada = otros.some((o) => o.resumen?.jugadores && Object.values(o.resumen.jugadores).some((x) => x.acc));
  /* Sin otros partidos no hay botón para volver: la temporada sólo si existe. */
  const temporada = prefs.alcance === "temporada" && conTemporada;

  /* La temporada: este partido + los del índice, desde el resumen de cada uno. */
  const tempo = useMemo(() => {
    if (!temporada) return null;
    const acc = new Map<string, { nombre: string; min: number; a: AccTemporada }>();
    const faltan = new Set<AccOpcional>();
    const suma = (id: string, nombre: string, min: number, a: AccTemporada) => {
      const x = acc.get(id) ?? { nombre, min: 0, a: accVacia() };
      x.min += min;
      for (const k of ACC_BASE) x.a[k] = k === "vR" ? Math.max(x.a.vR, a.vR) : x.a[k] + a[k];
      for (const k of ACC_OPCIONALES) {
        const v = a[k];
        if (v == null) faltan.add(k);
        else x.a[k] = k.startsWith("v") ? Math.max(x.a[k] ?? 0, v) : (x.a[k] ?? 0) + v;
      }
      acc.set(id, x);
    };
    for (const [id, v] of Object.entries(deEstePartido(p))) suma(id, v.nombre, v.min, v.a);
    for (const o of otros) for (const [id, v] of Object.entries(o.resumen?.jugadores ?? {})) if (v.acc) suma(id, v.nombre ?? p.jugadores.find((x) => x.playerId === id)?.nombre ?? "", v.min, v.acc);
    return { acc, faltan };
  }, [p, otros, temporada]);

  const todas: { key: Prefs["medida"]; label: string }[] = presion
    ? [
        { key: "n", label: "Presiona" },
        { key: "exito", label: "% si está cerca" },
        { key: "vmax", label: "Metros en 3 s" },
        { key: "p90", label: "Robos" },
      ]
    : [
        { key: "n", label: "Cuántas" },
        { key: "p90", label: "Por 90′" },
        { key: "vmax", label: "Punta" },
        { key: "exito", label: "% éxito" },
      ];
  const pide = PIDE[fam.k];
  const medidas = tempo ? todas.filter((m) => pide[m.key] != null && pide[m.key]!.every((k) => !tempo.faltan.has(k))) : todas;
  const quitadas = todas.filter((m) => !medidas.includes(m));
  const medida: Prefs["medida"] | null = medidas.some((m) => m.key === prefs.medida) ? prefs.medida : (medidas[0]?.key ?? null);

  const filas: Fila[] = useMemo(() => {
    if (medida == null) return [];
    const deCampo = (j: JugadorCondicional) => j.jugo && j.fiable && j.puesto !== "Goalkeeper";
    if (tempo) {
      /* Un campo que falta en algún partido no se usa (ni para la frase). */
      const op = (a: AccTemporada, k: AccOpcional) => (tempo.faltan.has(k) ? null : (a[k] ?? 0));
      return [...tempo.acc.entries()]
        .filter(([, x]) => x.min >= 45)
        .map(([id, x]): Fila | null => {
          const a = x.a;
          let n: number;
          let ok: number | null;
          let punta: number | null;
          switch (fam.k) {
            case "rupturas":
              [n, ok, punta] = [a.R, op(a, "Rok"), a.vR];
              break;
            case "desmarques":
              [n, ok, punta] = [a.R + a.A + a.L + a.S, op(a, "Dok"), op(a, "vD")];
              break;
            case "repliegues":
              [n, ok, punta] = [a.P, a.Pdet, op(a, "vP")];
              break;
            case "conducciones":
              [n, ok, punta] = [a.C, op(a, "Cok"), op(a, "vC")];
              break;
            case "area":
              [n, ok, punta] = [op(a, "areaN") ?? 0, op(a, "areaOk"), op(a, "vA")];
              break;
            case "presion":
              [n, ok, punta] = [a.tpPresiona, a.tpRecupera, null];
              break;
          }
          const base = presion ? a.tpCerca : n;
          if (presion ? base < 3 : n <= 0) return null;
          if (medida === "exito" && base < 3) return null;
          const valor = medida === "n" ? n : medida === "p90" ? (presion ? a.tpRecupera : (n / x.min) * 90) : medida === "vmax" ? (punta ?? 0) : base && ok != null ? ((presion ? a.tpPresiona : ok) / base) * 100 : 0;
          const sub = presion
            ? `${a.tpPresiona} de ${a.tpCerca} cerca · ${a.tpRecupera} robos en 8 s · ${Math.round(x.min)}′ en la temporada`
            : `${n}${ok != null ? ` · ${ok} ${EXITO_ES[fam.k]}` : ""}${punta ? ` · punta ${fmt(punta, 1)} km/h` : ""} · ${Math.round(x.min)}′ en la temporada`;
          return { id, nombre: x.nombre, largo: x.nombre, min: x.min, n, ok, base, vmax: punta, valor, sub };
        })
        .filter((x): x is Fila => x != null);
    }
    if (presion) {
      return p.jugadores
        .map((j, ji) => ({ j, ji, t: tp.jugadores[String(ji)] }))
        /* «Metros en 3 s»: sólo quien tiene el dato (sin él no hay cero que valga). */
        .filter((x) => x.t && deCampo(x.j) && x.t.cerca >= 3 && (medida !== "vmax" || x.t.cierra3 != null))
        .map(({ j, ji, t }) => {
          const valor = medida === "n" ? t.presiona : medida === "exito" ? (t.presiona / t.cerca) * 100 : medida === "vmax" ? (t.cierra3 ?? 0) : t.recupera;
          return {
            id: j.playerId,
            nombre: corto(ji),
            largo: j.nombre,
            min: j.momentos!.total.min,
            n: t.presiona,
            ok: t.recupera,
            base: t.cerca,
            vmax: t.vPico,
            valor,
            sub: `${t.presiona} de ${t.cerca} cerca${t.cierra3 != null ? ` · cierra ${fmt(t.cierra3, 1)} m en 3 s` : ""}${t.llega != null ? ` · llega en ${fmt(t.llega, 1)} s` : ""}`,
          };
        });
    }
    return p.jugadores
      .map((j, ji) => ({ j, ji }))
      .filter((x) => deCampo(x.j))
      .map(({ j, ji }) => {
        const mias = lista.filter((a) => a.j === ji);
        const n = mias.length;
        const ok = mias.filter(exito).length;
        const vmax = mias.reduce((m, a) => Math.max(m, a.vmax), 0);
        const min = j.momentos!.total.min;
        const valor = medida === "n" ? n : medida === "p90" ? (min >= 20 ? (n / min) * 90 : 0) : medida === "vmax" ? vmax : n >= 3 ? (ok / n) * 100 : 0;
        const coste = fam.k === "rupturas" && n ? { m: mias.reduce((a, x) => a + x.metros, 0) / n, n } : undefined;
        return { id: j.playerId, nombre: corto(ji), largo: j.nombre, min, n, ok, base: n, vmax, valor, sub: `${n} · ${ok} ${EXITO_ES[fam.k]} · punta ${fmt(vmax, 1)} km/h · ${Math.round(min)}′`, coste };
      })
      /* 04/12/2026 (expertos): para el % y la punta, 3 acciones y 20′ como mínimo; el resto, «muestra corta» aparte. */
      .filter((x) => x.n > 0 && ((medida !== "exito" && medida !== "vmax") || (x.n >= 3 && x.min >= 20)) && (medida !== "p90" || x.min >= 20));
  }, [p, tempo, presion, fam, medida, lista, tp, corto]);
  /* Quién se queda fuera del ranking por muestra corta (sólo en el partido y fuera de la presión). */
  const cortas =
    !tempo && !presion && (medida === "exito" || medida === "vmax" || medida === "p90")
      ? p.jugadores
          .map((j, ji) => ({ j, ji, n: lista.filter((a) => a.j === ji).length }))
          .filter(({ j, n }) => n > 0 && j.jugo && j.fiable && j.puesto !== "Goalkeeper" && !filas.some((f) => f.id === j.playerId))
          .map(({ j, ji, n }) => `${corto(ji)} (${n}, ${Math.round(j.momentos!.total.min)}′)`)
      : [];

  /*
  | 14/12/2026 (análisis, 2.ª vuelta: «que la lista no ordene ruido»): en el partido y fuera de la presión,
  | quien tiene menos de 3 acciones no entra en el orden; va en una sola línea debajo.
  */
  const agrupa = !tempo && !presion;
  const pocas = agrupa ? filas.filter((f) => f.n < 3).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre, "es")) : [];
  /* 11/12/2026 (jueces): el empate se desempata por el éxito (le buscan o recibe…) y después por la punta. */
  const orden = [...filas].filter((f) => !agrupa || f.n >= 3).sort((a, b) => b.valor - a.valor || (b.ok ?? 0) - (a.ok ?? 0) || (b.vmax ?? 0) - (a.vmax ?? 0)).slice(0, 10);
  const empatados = lider0(orden);
  const max = Math.max(1e-9, ...orden.map((x) => x.valor));
  /* La unidad de cada medida; la punta sólo lleva «m» si son metros (cierra3 de la presión). */
  const fmtValor = (v: number) => (medida === "exito" ? `${Math.round(v)} %` : medida === "vmax" ? fmt(v, 1) : medida === "p90" && !presion ? fmt(v, 1) : String(Math.round(v)));
  const unidad = medida === "vmax" ? (presion ? "m" : "km/h") : medida === "p90" && !presion ? "/90′" : "";
  const lider = orden[0];
  const lectura = lider && medida ? (empatados.length > 1 && !presion ? leeEmpate(fam.k, empatados, medida, temporada, fmtValor) : leeLider(fam.k, lider, medida, temporada)) : null;

  const dorsalDe = (id: string) => p.jugadores.find((j) => j.playerId === id)?.dorsal ?? null;
  const pctOk = (f: Fila) => (f.ok != null && f.base ? Math.round(((presion ? f.n : f.ok) / f.base) * 100) : null);
  const conCoste = fam.k === "rupturas" && !temporada && orden.some((f) => f.coste);
  return (
    /*
    | Rediseño visual (16/12/2026, jueces: «barras anchas con dorsal y nombre, chip de
    | éxito, coste como columna de dato, “Ver en campo” como icono ▶; la nota de pie,
    | al ⓘ»). La lectura del líder, en la frase; el resto, en el ⓘ.
    */
    <Bloque
      titulo="Los mejores"
      frase={lectura ? <span className="text-sm font-semibold sm:text-base">{lectura}</span> : undefined}
      info={
        <>
          <span className="block">{temporada ? "Suma de todas las jornadas procesadas (45′ o más)." : "En este partido (jugadores de campo con GPS fiable)."}</span>
          <span className="mt-1.5 block">
            {presion
              ? "«Cerca» = a 25 m o menos del balón al perderlo. Presiona = cierra 3 m y llega a 8 m en 5 s (o cierra 5 m a más de 21 km/h)."
              : `Éxito = ${EXITO_ES[fam.k]} (Opta). % de éxito y punta con 3 o más acciones y 20′ o más; por 90′ con 20′ o más.${fam.k === "rupturas" && !temporada ? " Coste = metros a más de 21 km/h de media en cada una de sus rupturas (GPS), con su n." : ""}`}
          </span>
          {temporada && quitadas.length > 0 && (
            <span className="mt-1.5 block">
              En la temporada no sale {quitadas.map((m) => `«${m.label}»`).join(" ni ")}: {pide.vmax === null && quitadas.some((m) => m.key === "vmax") ? "los metros en 3 s no se guardan por partido" : "algún partido se procesó antes de guardarlo y falta reprocesarlo"}.
            </span>
          )}
          <span className="mt-1.5 block">La barra (oro), la medida elegida; la columna del %, su % de éxito: punto verde con {TEND_MEJORES} intentos o más, punto gris (tendencia) con menos, el mismo corte para todos.</span>
          <span className="mt-1.5 block text-white/60">El nombre, a su ficha individual; la barra o la cifra, a su GPS aquí; ▶, sus acciones en el mapa con su vídeo.</span>
        </>
      }
      accion={
        <Link href={p.rival ? hrefPlanRival(p.rival) : "/match-preparation"} className="text-xs text-[#C8A96B] underline-offset-2 hover:underline">
          Plan de partido ›
        </Link>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {medida && <Segmentos<Prefs["medida"]> etiqueta="Medida" valor={medida} onCambia={(v) => cambia({ medida: v })} opciones={medidas.map((m) => ({ k: m.key, t: m.label }))} />}
        {conTemporada && (
          <Segmentos<Prefs["alcance"]>
            etiqueta="Alcance"
            valor={temporada ? "temporada" : "partido"}
            onCambia={(v) => cambia({ alcance: v })}
            opciones={[
              { k: "partido", t: "Partido" },
              { k: "temporada", t: "Temporada" },
            ]}
          />
        )}
      </div>
      {!presion && !temporada && lista.length < 15 ? (
        <div className="mb-2">
          <Pastilla color={ESTADO.alto}>Tendencia: {lista.length} acciones</Pastilla>
        </div>
      ) : null}
      {/*
      | 3.ª vuelta (16/12/2026, jueces: «un solo criterio de tendencia; la pastilla no
      | se monta sobre el nombre; cabecera del %, también en el móvil; coste y cuántas
      | del mismo ancho»). El % va en su columna con su cabecera; con menos de 15
      | intentos, punto gris (la explicación, en el ⓘ de la cabecera y en el title).
      */}
      {orden.length > 0 && (
        <div className={`mb-1 grid items-end gap-x-2 px-1 font-mono text-[10px] uppercase tracking-[0.12em] text-white/55 ${conCoste ? GRID_COSTE : GRID_SIN}`}>
          <span />
          <span />
          <span className="inline-flex items-center justify-end gap-0.5 text-right normal-case tracking-normal">
            {medida !== "exito" ? EXITO_CORTO[fam.k] : ""}
            <InfoTip etiqueta="Qué es el % y el punto gris" lado="abajo">
              {presion ? "% de las pérdidas cerca de él en que presiona." : `% de sus ${fam.t.toLowerCase()} que ${EXITO_ES[fam.k]}.`} Punto verde: {TEND_MEJORES} intentos o más. Punto gris: menos de {TEND_MEJORES}, tendencia, no regla (el mismo corte para todos).
            </InfoTip>
          </span>
          {conCoste && (
            <span className="hidden text-right sm:block" title="Metros a más de 21 km/h de media en cada ruptura (GPS)">
              Coste
            </span>
          )}
          <span className="text-right">{todas.find((m) => m.key === medida)?.label ?? ""}</span>
          <span />
        </div>
      )}
      <ol className="space-y-1.5">
        {orden.map((f, i) => {
          const ok = pctOk(f);
          const tend = f.base < TEND_MEJORES;
          const dorsal = dorsalDe(f.id);
          const verCampo = !temporada && p.jugadores.some((j) => j.playerId === f.id && j.jugo && j.momentos);
          return (
            <li key={f.id} className={`grid items-center gap-x-2 rounded-lg px-1 py-0.5 hover:bg-white/[0.03] ${conCoste ? GRID_COSTE : GRID_SIN}`}>
              <span className={`font-mono text-xs tabular-nums ${i === 0 ? "text-[#C8A96B]" : "text-white/40"}`}>{i + 1}</span>
              {/* La barra ancha con el dorsal y el nombre dentro; el %, en su columna. */}
              <span className="relative block h-8 min-w-0 overflow-hidden rounded-lg bg-white/[0.05]">
                <button type="button" onClick={() => abre(f.id)} aria-label={`${f.largo}: su vista de condicional`} className="absolute inset-0" title={`${f.sub}${!presion && !temporada && f.n <= 3 ? ` · pocas acciones (${f.n})` : ""}`}>
                  {/* 2.ª vuelta (16/12/2026, jueces: «la barra azul se confunde con “le buscan, no recibe”»): una sola barra en oro, el color de lo nuestro. */}
                  <span className="absolute inset-y-0 left-0 rounded-lg transition-[width] duration-500" style={{ width: `${(f.valor / max) * 100}%`, background: `color-mix(in srgb, ${ORO} 34%, transparent)` }} />
                </button>
                <span className="pointer-events-none relative flex h-full min-w-0 items-center gap-1.5 px-2">
                  {dorsal != null && dorsal !== "" ? <span className="font-mono text-[11px] font-bold tabular-nums text-white/60">{dorsal}</span> : null}
                  <Link href={hrefJugador("ficha", { nombre: f.largo })} title={`Ficha individual de ${f.largo}`} className="pointer-events-auto min-w-0 truncate text-sm font-semibold text-white hover:text-[#C8A96B] hover:underline">
                    {f.nombre}
                  </Link>
                </span>
              </span>
              {/* El % de éxito con su punto: verde con 15 intentos o más; gris (tendencia) con menos, para todos igual. */}
              {ok != null ? (
                <span
                  className="inline-flex items-center justify-end gap-1.5"
                  title={`${presion ? f.n : f.ok} de ${f.base} ${presion ? "presiona si está cerca" : EXITO_ES[fam.k]}${tend ? ` · menos de ${TEND_MEJORES} intentos: tendencia` : ""}`}
                >
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: tend ? ESTADO.neutro : MEJOR }} />
                  {medida !== "exito" ? <span className="font-mono text-sm font-bold tabular-nums text-white">{ok} %</span> : null}
                  {tend && <span className="sr-only">tendencia</span>}
                </span>
              ) : (
                <span />
              )}
              {conCoste ? (
                f.coste ? (
                  <span className="hidden text-right font-mono text-xs tabular-nums text-white/65 sm:block" title={`Coste: metros a más de 21 km/h de media en cada ruptura (GPS), sobre ${f.coste.n}`}>
                    {fmt(f.coste.m)} m
                  </span>
                ) : (
                  <span className="hidden sm:block" />
                )
              ) : null}
              <button type="button" onClick={() => abre(f.id)} className="text-right" aria-label={`${f.largo}: su vista de condicional`} title={medida === "exito" && f.base ? `${presion ? f.n : (f.ok ?? 0)} de ${f.base}` : medida === "p90" && !presion ? `${f.n} en ${Math.round(f.min)}′` : undefined}>
                <span className="font-mono text-lg font-bold text-white tabular-nums">{fmtValor(f.valor)}</span>
                {unidad && <span className="ml-0.5 text-[11px] text-white/45">{unidad}</span>}
              </button>
              {verCampo ? (
                <button
                  type="button"
                  onClick={() => {
                    cambia({ jugador: f.id });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  aria-label={`Ver en el campo, con su vídeo, ${fam.t.toLowerCase()} de ${f.largo}`}
                  title="Ver en el campo, con su vídeo"
                  className="grid h-7 w-7 place-items-center rounded-full border border-white/15 text-[#C8A96B] hover:border-[#C8A96B]/60"
                >
                  <Play size={12} aria-hidden fill="currentColor" />
                </button>
              ) : (
                <span />
              )}
            </li>
          );
        })}
        {!orden.length && !pocas.length && <li className="text-sm text-white/55">{medida ? "Nadie con estos filtros." : "En la temporada aún no hay datos de esta familia: falta reprocesar algún partido."}</li>}
      </ol>
      {pocas.length > 0 && <p className="mt-2 truncate text-xs text-white/50" title={pocas.map((f) => `${f.nombre} (${f.n})`).join(", ")}>Menos de 3, fuera del orden: {pocas.map((f) => `${f.nombre} (${f.n})`).join(", ")}</p>}
      {cortas.length > 0 && <p className="mt-1 truncate text-xs text-white/50" title={cortas.join(", ")}>Muestra corta, fuera del orden: {cortas.join(", ")}</p>}
    </Bloque>
  );
}

/*
| QUÉ ENTRENAMOS CON LOS ÚLTIMOS (16/12/2026, jueces: «para los últimos de cada
| acción, con 45′ o más: tarea, qué contar y objetivo con la mediana de su línea y
| su n, con vídeo filtrado»). Por 90′ para que los minutos no pesen; la línea, los
| de su mismo puesto con 45′ o más hoy (2 o más además de él; si no, no se propone).
| Sólo con «Qué entrenar» encendido en Ajustes, como el resto de tareas del área.
*/
const TAREA_FAM: Record<Exclude<Familia, "presion">, { tarea: string; contar: string }> = {
  rupturas: { tarea: "ataque en campo grande con ruptura a la espalda a la señal del pasador (bloques de 4′)", contar: "sus carreras de 1 s o más a más de 21 km/h hacia la espalda (GPS) y cuántas reciben pase" },
  desmarques: { tarea: "posesión con apoyo y ruptura obligatorios antes de finalizar (bloques de 4′)", contar: "sus desmarques de 1 s o más a más de 21 km/h (GPS)" },
  repliegues: { tarea: "transición defensiva: al perder, repliegue por detrás del balón a la señal (bloques de 4′)", contar: "sus carreras hacia nuestra portería a más de 21 km/h tras perder (GPS)" },
  conducciones: { tarea: "conducción a alta velocidad tras recepción hasta el área (series de 6 s)", contar: "sus conducciones a más de 21 km/h (GPS + Opta)" },
  area: { tarea: "finalización con llegada desde segunda línea al área (bloques de 4′)", contar: "sus carreras que acaban en el área rival (GPS)" },
};
const LINEA_ULTIMOS: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };
function EntrenarUltimos({ p, fam, lista, corto, cambia }: { p: PartidoCondicional; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; cambia: (x: Partial<Prefs>) => void }) {
  const entrenar = useTextosEntrenar();
  if (!entrenar || fam.k === "presion") return null;
  const t = TAREA_FAM[fam.k];
  const filas = p.jugadores
    .map((j, ji) => ({ j, ji }))
    .filter(({ j }) => j.jugo && j.fiable && j.puesto !== "Goalkeeper" && (j.momentos?.total.min ?? 0) >= 45)
    .map(({ j, ji }) => {
      const min = j.momentos!.total.min;
      const n = lista.filter((a) => a.j === ji).length;
      return { j, ji, n, min, p90: (n / min) * 90 };
    });
  const propuestas = filas
    .map((x) => {
      const linea = filas.filter((y) => y.j.puesto === x.j.puesto);
      if (linea.length < 3) return null;
      const med = mediana(linea.map((y) => y.p90))!;
      return x.p90 < med ? { ...x, med, nLinea: linea.length } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x != null)
    .sort((a, b) => a.p90 / (a.med || 1) - b.p90 / (b.med || 1))
    .slice(0, 2);
  if (!propuestas.length) return null;
  return (
    <Panel title="Qué entrenamos con los últimos" subtitle={`${fam.t}: los dos más lejos de la mediana de su línea (45′ o más hoy), por 90′`} icon={Target}>
      <ul className="space-y-2.5">
        {propuestas.map((x) => (
          <li key={x.j.playerId} className="text-sm text-white/80">
            <span className="flex flex-wrap items-center gap-2">
              <b className="text-white">{corto(x.ji)}</b>
              <span className="tabular-nums text-white/60">
                {x.n} en {Math.round(x.min)}′ ({fmt(x.p90, 1)} por 90′)
              </span>
              <button
                type="button"
                onClick={() => {
                  cambia({ jugador: x.j.playerId });
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="ml-auto inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/15 px-2 text-[11px] text-[#C8A96B] hover:border-white/30"
              >
                <Film size={12} aria-hidden /> Sus acciones con vídeo
              </button>
            </span>
            <span className="mt-0.5 block text-white/70">
              <b className="text-[#C8A96B]">Tarea:</b> {t.tarea}. <b className="text-[#C8A96B]">Qué contar:</b> {t.contar}. <b className="text-[#C8A96B]">Objetivo:</b> ≥ {fmt(x.med, 1)} por 90′, la mediana de los {x.nLinea} {LINEA_ULTIMOS[x.j.puesto ?? ""] ?? "de su puesto"} con 45′ o más hoy (n {x.nLinea}).
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* Lo de este partido en la forma del índice (para sumar la temporada igual que el motor). */
function deEstePartido(p: PartidoCondicional) {
  const out: Record<string, { nombre: string; min: number; a: AccTemporada }> = {};
  const lista = p.acciones?.lista ?? [];
  p.jugadores.forEach((j, ji) => {
    if (!j.jugo || !j.fiable || j.puesto === "Goalkeeper") return;
    const mias = lista.filter((x) => x[1] === ji);
    const de = (c: CodAccion) => mias.filter((x) => x[0] === c);
    const des = mias.filter((x) => "RALS".includes(x[0]));
    const alArea = mias.filter((x) => x[12] & B.area && "RALSC".includes(x[0]));
    const punta = (l: typeof mias) => l.reduce((m, x) => Math.max(m, x[8]), 0);
    const t = p.acciones?.presionTrasPerdida.jugadores[String(ji)];
    out[j.playerId] = {
      nombre: j.nombre,
      min: j.momentos!.total.min,
      a: {
        R: de("R").length,
        Rrec: de("R").filter((x) => x[12] & B.recibe).length,
        A: de("A").length,
        L: de("L").length,
        S: de("S").length,
        C: de("C").length,
        P: de("P").length,
        Pdet: de("P").filter((x) => x[12] & B.porDetras).length,
        Q: de("Q").length,
        area: mias.filter((x) => x[12] & B.area).length,
        vR: punta(de("R")),
        Rok: de("R").filter((x) => x[12] & (B.recibe | B.buscada)).length,
        Dok: des.filter((x) => x[12] & (B.recibe | B.buscada)).length,
        vD: punta(des),
        Cok: de("C").filter((x) => x[12] & (B.area | B.remata)).length,
        vC: punta(de("C")),
        vP: punta(de("P")),
        areaN: alArea.length,
        areaOk: alArea.filter((x) => (x[0] === "C" ? true : x[12] & (B.recibe | B.buscada))).length,
        vA: punta(alArea),
        tpCerca: t?.cerca ?? 0,
        tpPresiona: t?.presiona ?? 0,
        tpRecupera: t?.recupera ?? 0,
      },
    };
  });
  return out;
}

const lider0 = (orden: Fila[]) => (orden[0] ? orden.filter((x) => Math.abs(x.valor - orden[0].valor) < 1e-9) : []);
function leeEmpate(f: Familia, emp: Fila[], medida: Prefs["medida"], temporada: boolean, fmtValor: (v: number) => string) {
  const donde = temporada ? "en la temporada" : "en el partido";
  const cuantos = CUANTOS_ES[emp.length] ?? String(emp.length);
  const que = medida === "n" ? "" : medida === "exito" ? " de % de éxito" : medida === "p90" ? " por 90′" : " de punta";
  const conOk = emp.some((x) => x.ok != null);
  return `${cuantos} empatan ${donde} a ${fmtValor(emp[0].valor)}${que}${conOk ? `; el orden, por ${EXITO_ES[f]}: ${emp.map((x) => `${x.nombre} ${x.ok ?? 0}`).join(", ")}` : `: ${emp.map((x) => x.nombre).join(", ")}`}.`;
}

/* La referencia de pase de todos los partidos con GPS (este y los anteriores del índice), por familia. */
function refPase(p: PartidoCondicional, otros: FilaIndice[], fam: Familia) {
  const de = (a: AccTemporada): [number, number] | null =>
    fam === "rupturas" ? (a.Rok == null ? null : [a.R, a.Rok]) : fam === "desmarques" ? (a.Dok == null ? null : [a.R + a.A + a.L + a.S, a.Dok]) : fam === "area" ? (a.areaN == null || a.areaOk == null ? null : [a.areaN, a.areaOk]) : null;
  const suma = (l: AccTemporada[]) => {
    let n = 0;
    let ok = 0;
    for (const a of l) {
      const x = de(a);
      if (!x) return null;
      n += x[0];
      ok += x[1];
    }
    return { n, ok };
  };
  const este = suma(Object.values(deEstePartido(p)).map((x) => x.a));
  if (!este) return null;
  const js: string[] = [p.jornada != null ? `J${p.jornada}` : "este"];
  let n = este.n;
  let ok = este.ok;
  for (const o of otros) {
    const l = Object.values(o.resumen?.jugadores ?? {}).flatMap((x) => (x.acc ? [x.acc] : []));
    const s = l.length ? suma(l) : null;
    if (!s) continue;
    n += s.n;
    ok += s.ok;
    js.push(o.jornada != null ? `J${o.jornada}` : o.rival);
  }
  if (js.length < 2 || !n) return null;
  return { n, ok, partidos: js.length, donde: js.reverse().join(" + ") };
}

function leeLider(f: Familia, l: Fila, medida: Prefs["medida"], temporada: boolean) {
  const donde = temporada ? "en la temporada" : "en el partido";
  const nombre = l.nombre;
  const familia = f === "area" ? "llegadas al área" : (FAMILIAS.find((x) => x.k === f)?.t ?? "").toLowerCase();
  if (f !== "presion") {
    if (medida === "exito") return `${nombre} tiene el mejor % ${donde}: ${Math.round(l.valor)} % (${l.ok ?? 0} de ${l.base}: ${EXITO_ES[f]}).`;
    if (medida === "p90") return `${nombre} es el que más ${familia} hace por 90′ ${donde}: ${fmt(l.valor, 1)} (${l.n} en ${Math.round(l.min)}′).`;
    if (medida === "vmax" && f !== "rupturas") return `${nombre} es el más rápido ${donde} en ${familia}: ${fmt(l.vmax, 1)} km/h de punta.`;
  }
  switch (f) {
    case "rupturas":
      return medida === "vmax" ? `${nombre} rompe más rápido que nadie ${donde}: ${fmt(l.vmax, 1)} km/h de punta.` : `${nombre} es el que más rompe a la espalda ${donde}: ${l.n}${l.ok != null ? `, ${l.ok} con pase hacia él` : ""}.`;
    case "desmarques":
      return `${nombre} es el que más se mueve para ofrecerse ${donde}: ${l.n} desmarques a alta intensidad${l.ok != null ? `, ${l.ok} con pase hacia él` : ""}.`;
    case "presion":
      return medida === "exito"
        ? `${nombre} es el que más responde cuando perdemos cerca de él ${donde}: ${Math.round(l.valor)} % de las veces (${l.n} de ${l.base}).`
        : medida === "vmax"
          ? `${nombre} es el que más metros cierra en los 3 primeros segundos tras perder: ${fmt(l.valor, 1)} m.`
          : medida === "p90"
            ? `${nombre} es el que más roba tras perder ${donde}: ${l.ok ?? 0} robos en 8 s (de ${l.base} pérdidas cerca de él).`
            : `${nombre} es el que más se echa encima tras perder ${donde}: ${l.n} veces${l.ok ? `, ${l.ok} acabaron en robo en 8 s` : ""}.`;
    case "repliegues":
      return `${nombre} es el que más repliega ${donde}: ${l.n} carreras hacia nuestra portería${l.ok != null ? `, ${l.ok} acabando por detrás del balón` : ""}.`;
    case "conducciones":
      return `${nombre} es el que más conduce a alta intensidad ${donde}: ${l.n}${l.ok != null ? `, ${l.ok} llegan al área o rematan` : ""}.`;
    case "area":
      return `${nombre} es el que más pisa el área rival corriendo ${donde}: ${l.n} llegadas.`;
  }
}


/* --------------------------------- cuándo --------------------------------- */

function Cuando({ lista, colorDe, sel, elige, setEncima, corto }: { lista: Accion[]; colorDe: (a: Accion) => string; sel: number | null; elige: (i: number | null) => void; setEncima: (i: number | null) => void; corto: (j: number) => string }) {
  /*
  | 2.ª vuelta (16/12/2026, jueces: «en el móvil se encoge hasta que la letra no se
  | lee»): en el móvil, otro lienzo (más alto que ancho en proporción) para que mida
  | 220 px o más y la letra quede en ~12 px; en el ordenador, como estaba.
  */
  const movil = useEstrecho(640);
  const AN = movil ? 520 : 1000;
  const AL = movil ? 380 : 280;
  const PAD = movil ? 40 : 62;
  const FS = movil ? 19 : 14;
  const ARR = movil ? 34 : 26;
  const ABA = movil ? 34 : 30;
  const maxMin = Math.max(95, ...lista.map((a) => a.seg / 60 + 1));
  const X = (min: number) => PAD + (min / maxMin) * (AN - PAD - 8);
  /* El techo del eje sube con la punta más alta (04/12/2026: con 34 fijo, una de 35 km/h se pintaba como de 34). */
  const techo = Math.max(34, Math.ceil(Math.max(0, ...lista.map((a) => a.vmax))) + 1);
  const alto = AL - ABA - ARR;
  const Y = (v: number) => AL - ABA - ((Math.min(techo, Math.max(21, v)) - 21) / (techo - 21)) * alto;
  /* Siete tramos; el descuento de la 1.ª va al 30-45 (y su punto, pegado al descanso), el último llega al final. */
  const tramos = Array.from({ length: 7 }, (_, i) => lista.filter((a) => tramoDe(a) === i));
  const xDe = (a: Accion) => X(a.parte === 1 ? Math.min(a.seg / 60, 44.6) : Math.max(a.seg / 60, 45.4));
  const tope = Math.max(1, ...tramos.map((t) => t.length));
  /* La franja más cargada, resaltada (jueces: «en vez del titular “10 de 52 del 0′ al 15′”»). */
  const cargada = lista.length ? tramos.reduce((m, t, i) => (t.length > tramos[m].length ? i : m), 0) : -1;
  const pico = [...lista].sort((a, b) => b.vmax - a.vmax)[0];
  const picoX = pico ? xDe(pico) : 0;
  const picoY = pico ? Y(pico.vmax) : 0;
  const picoAncla = picoX > AN - (movil ? 130 : 160) ? "end" : picoX < PAD + (movil ? 110 : 140) ? "start" : "middle";
  /* Si el rótulo choca con las cifras de arriba, va debajo del punto. */
  const picoTy = picoY - 14 < ARR + 6 ? picoY + FS + 10 : picoY - 14;
  return (
    <svg viewBox={`0 0 ${AN} ${AL}`} className="block w-full" style={movil ? { minHeight: 220 } : undefined} role="img" aria-label="Cuándo pasan las acciones">
      {tramos.map((t, i) => {
        const x0 = X(i * 15);
        const x1 = X(i === 6 ? maxMin : (i + 1) * 15);
        const h = (t.length / tope) * alto;
        const porColor = new Map<string, number>();
        for (const a of t) porColor.set(colorDe(a), (porColor.get(colorDe(a)) ?? 0) + 1);
        let y = AL - ABA;
        const es = i === cargada;
        const cx = (x0 + x1) / 2;
        return (
          <g key={i}>
            {es && <rect x={x0 + 1} y={ARR - 4} width={x1 - x0 - 2} height={AL - ABA - ARR + 4} rx={6} fill={ORO} opacity={0.1} stroke={ORO} strokeOpacity={0.55} strokeWidth={1.5} />}
            {[...porColor.entries()].map(([c, n]) => {
              const hh = (n / Math.max(1, t.length)) * h;
              y -= hh;
              return <rect key={c} x={x0 + 3} y={y} width={x1 - x0 - 6} height={hh} fill={c} opacity={0.16} />;
            })}
            {es && <rect x={cx - FS * 1.1} y={2} width={FS * 2.2} height={FS + 8} rx={(FS + 8) / 2} fill={ORO} opacity={0.35} />}
            <text x={cx} y={FS + 3} textAnchor="middle" fontSize={es ? FS + 1 : FS} fontWeight={es ? 800 : 600} fill={tinta(es ? 0.95 : 0.6)}>
              {t.length}
              <title>{`${TRAMO_ES[i]}: ${t.length} de ${lista.length}${es ? " (la franja con más)" : ""}`}</title>
            </text>
            <text x={x0 + 2} y={AL - 8} fontSize={FS} fill={tinta(0.55)}>
              {movil && i % 2 ? "" : `${i * 15}′`}
            </text>
          </g>
        );
      })}
      <line x1={X(45)} x2={X(45)} y1={ARR - 4} y2={AL - ABA} stroke={tinta(0.3)} strokeDasharray="4 4" />
      {[20, 25, 30].map((v) => (
        <g key={v}>
          <line x1={PAD - 6} x2={AN - 8} y1={Y(v)} y2={Y(v)} stroke={tinta(0.08)} />
          <text x={2} y={Y(v) + 5} fontSize={FS} fill={tinta(0.55)}>
            {movil ? v : `${v} km/h`}
          </text>
        </g>
      ))}
      {lista.map((a) => (
        <circle
          key={a.id}
          cx={xDe(a)}
          cy={Y(a.vmax)}
          r={(sel === a.id ? 10 : a.sprint ? 7.5 : 5.5) * (movil ? 1.25 : 1)}
          fill={colorDe(a)}
          stroke={sel === a.id ? tinta(0.9) : tinta(0.25)}
          strokeWidth={sel === a.id ? 2 : 1}
          style={{ cursor: "pointer" }}
          onMouseEnter={() => setEncima(a.id)}
          onMouseLeave={() => setEncima(null)}
          onClick={() => elige(sel === a.id ? null : a.id)}
        >
          <title>{`${corto(a.j)} · ${minutoEs(a.parte, a.seg)} · ${fmt(a.vmax, 1)} km/h`}</title>
        </circle>
      ))}
      {/* El pico, rotulado en todas las pantallas (jueces); se pega al borde si no cabe centrado. */}
      {pico && (
        <text x={picoX} y={picoTy} textAnchor={picoAncla} fontSize={FS} fontWeight={700} fill={tinta(0.85)} pointerEvents="none">
          {`${fmt(pico.vmax, 1)} km/h · ${corto(pico.j)}`}
        </text>
      )}
    </svg>
  );
}

/* ------------------------- sus acciones (vista jugador) ------------------------- */

const LINEA_ES: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };

/* «?tipo=presion» o «?tipo=Q» → la familia (04/12/2026, enlaces con filtro). */
function familiaDe(t: string): Familia | null {
  if (!t) return null;
  if (FAMILIAS.some((f) => f.k === t)) return t as Familia;
  const porCod: Record<string, Familia> = { R: "rupturas", A: "desmarques", L: "desmarques", S: "desmarques", Q: "presion", P: "repliegues", C: "conducciones" };
  return porCod[t.toUpperCase()] ?? null;
}

/* Lo que pide la dirección pasa a lo elegido y se quita de ella (así un clic en otra familia manda). */
function aplicaDireccion(f: Familia, jugador: string) {
  eligeJugador(jugador, f);
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete("tipo");
    url.searchParams.delete("familia");
    window.history.replaceState(window.history.state, "", url);
  } catch {
    /* sin dirección que tocar */
  }
}

/* Deja elegido al jugador en «Acciones» (lo mismo que el desplegable de allí). */
function eligeJugador(id: string, familia?: Familia) {
  let prev: Partial<Prefs> = {};
  try {
    prev = JSON.parse(leePrefs() || "{}");
  } catch {
    prev = {};
  }
  const txt = JSON.stringify({ ...DEF, ...prev, jugador: id, ...(familia ? { familia } : {}) });
  enMemoria = txt;
  try {
    window.localStorage.setItem(CLAVE, txt);
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function SusAcciones({ p, playerId, ir }: { p: PartidoCondicional; playerId: string; ir?: () => void }) {
  const ji = p.jugadores.findIndex((x) => x.playerId === playerId);
  const lista = useMemo(() => (p.acciones?.lista ?? []).filter((x) => x[1] === ji), [p, ji]);
  if (!p.acciones || ji < 0) return null;
  const de = (c: CodAccion) => lista.filter((x) => x[0] === c);
  const tp = p.acciones.presionTrasPerdida.jugadores[String(ji)];
  const rup = de("R");
  const rep = de("P");
  /*
  | 04/12/2026 (expertos): repliegues y llegadas al área, con la mediana de su
  | línea (jugadores de campo de su puesto con GPS fiable y 45′ o más). Con menos
  | de 15 acciones en la línea, «tendencia» en vez de la mediana.
  */
  const yo = p.jugadores[ji];
  const linea = p.jugadores
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => deCampo(x) && x.puesto === yo.puesto && (x.momentos?.total.min ?? 0) >= 45);
  type Fila9 = NonNullable<PartidoCondicional["acciones"]>["lista"][number];
  const enArea = (x: Fila9) => Boolean(x[12] & B.area) && x[0] !== "P" && x[0] !== "Q";
  /*
  | 05/12/2026 (expertos: «compara 6 en total con una mediana de 12,5 de minutos
  | distintos»): todo por 90′, el suyo y la mediana de su línea, con n y la marca
  | de tendencia (menos de 5 en la línea o menos de 15 acciones entre todos).
  */
  const minYo = yo.momentos?.total.min ?? 0;
  const p90 = (n: number, min: number) => (min > 0 ? (n / min) * 90 : 0);
  const deLinea = (f: (x: Fila9) => boolean, n: number) => {
    /* 14/12/2026 (fútbol: «0 · ninguno · 0,0 por 90′ (0 en 99′)»): con cero, sólo «0 en 99′». */
    const suyo = n === 0 ? ` · 0 en ${Math.round(minYo)}′` : minYo >= 20 ? ` · ${fmt(p90(n, minYo), 1)} por 90′ (${n} en ${Math.round(minYo)}′)` : ` · en ${Math.round(minYo)}′`;
    const cuentas = linea.map(({ x, i }) => ({ n: p.acciones!.lista.filter((y) => y[1] === i && f(y)).length, min: x.momentos?.total.min ?? 0 }));
    if (cuentas.length < 2) return suyo;
    const total = cuentas.reduce((s, c) => s + c.n, 0);
    const v = cuentas.map((c) => p90(c.n, c.min)).sort((a, b) => a - b);
    const h = Math.floor(v.length / 2);
    const med = v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
    /* 16/12/2026 (jueces: «“n=3, tendencia”: ¿3 qué?»): la base, dicha. */
    const lineaEs = LINEA_ES[yo.puesto ?? ""] ?? "de su línea";
    return `${suyo} · ${lineaEs} ${fmt(med, 1)} por 90′ (${v.length} ${lineaEs} con 45′ o más hoy${v.length < 5 || total < 15 ? ": tendencia" : ""})`;
  };
  const area = lista.filter(enArea);
  const cond = de("C");
  const tarjetas: { f: Familia; t: string; n: string; sub: string; c: string }[] = [
    { f: "rupturas", t: "Rupturas", n: String(rup.length), sub: rup.length ? `punta ${fmt(Math.max(...rup.map((x) => x[8])), 1)} km/h · ${rup.filter((x) => x[12] & (B.recibe | B.buscada)).length} con pase` : "ninguna", c: TIPO.R.c },
    { f: "desmarques", t: "Desmarques", n: String(lista.filter((x) => ["R", "A", "L", "S"].includes(x[0])).length), sub: `${de("R").length} rupturas · ${de("A").length} apoyos · ${de("L").length} laterales · ${de("S").length} incorporaciones`, c: TIPO.A.c },
    { f: "presion", t: "Presión tras pérdida", n: tp ? String(tp.presiona) : "—", sub: tp ? `de ${tp.cerca} pérdidas cerca de él (${Math.round((tp.presiona / Math.max(1, tp.cerca)) * 100)} %)${tp.cierra3 != null ? ` · cierra ${fmt(tp.cierra3, 1)} m en 3 s` : ""}${tp.recupera ? ` · ${tp.recupera} robos en 8 s` : ""}` : "nunca cerca al perder", c: TIPO.Q.c },
    { f: "repliegues", t: "Repliegues", n: String(rep.length), sub: `${rep.length ? `${rep.filter((x) => x[12] & B.porDetras).length} acaban por detrás del balón` : ""}${deLinea((x) => x[0] === "P", rep.length)}`.replace(/^ · /, ""), c: TIPO.P.c },
    { f: "area", t: "Llegadas al área", n: String(area.length), sub: `carreras que acaban en el área rival${deLinea(enArea, area.length)}`, c: MEJOR },
    /* 05/12/2026 (expertos): las conducciones, en su propia tarjeta (antes, mezcladas con las llegadas). */
    { f: "conducciones", t: "Conducciones", n: String(cond.length), sub: cond.length ? `${cond.filter((x) => x[12] & (B.area | B.remata)).length} de ${cond.length} llegan al área o rematan` : "ninguna a alta intensidad", c: TIPO.C.c },
  ];
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
          <Rocket size={13} aria-hidden /> Sus acciones (GPS + Opta)
        </span>
        {ir && (
          <button
            type="button"
            onClick={() => {
              eligeJugador(playerId);
              ir();
            }}
            className="text-xs text-[#C8A96B] hover:underline"
          >
            Verlas en el campo con su vídeo ›
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {/* 04/12/2026 (expertos): cada tarjeta es un enlace a Acciones con él y la familia (?vista=acciones&jugador=…&tipo=…). */}
        {tarjetas.map((x) => (
          <a
            key={x.f}
            href={hrefVista(p.partido, { vista: "acciones", jugador: playerId, tipo: x.f })}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              eligeJugador(playerId, x.f);
              irAVista({ vista: "acciones", jugador: playerId });
            }}
            className="block rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-left transition hover:border-white/25"
          >
            <span className="block text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: x.c }}>
              {x.t}
            </span>
            <span className="font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold text-white tabular-nums">{x.n}</span>
            <span className="block text-xs leading-snug text-white/55 [overflow-wrap:anywhere]">{x.sub}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
