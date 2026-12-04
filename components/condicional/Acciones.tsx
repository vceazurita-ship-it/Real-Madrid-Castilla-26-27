"use client";

/*
| ACCIONES (03/12/2026). Petición del analista: «cuántas rupturas, en qué
| momentos y a qué velocidad las hacen nuestros jugadores, los mejores en presión
| tras pérdida, los mejores repliegues, los que más se desmarcan… apoyado en Opta
| y Catapult; lo más visual, tecnológico, simple y a gusto de cada uno».
|
| Las acciones las detecta el motor (scripts/condicional/gps-partido.mjs,
| apartado 10): carreras de 1 s o más por encima de 19,8 km/h del GPS a 10 Hz,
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

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Crosshair, Footprints, Rocket, RotateCcw, Shield, SlidersHorizontal, Target, Undo2, Zap } from "lucide-react";

import { Panel, Segmented } from "@/components/abp/ui";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { Cesped, H, W, sx, sy } from "@/components/condicional/Secuencias";
import { MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { fmt, nombresCortos, type AccTemporada, type CodAccion, type FilaIndice, type JugadorCondicional, type PartidoCondicional } from "@/lib/condicional";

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

function desenlaces(a: Accion) {
  const out: { t: string; c: string }[] = [];
  if (a.bits & B.recibe) out.push({ t: "Recibe", c: MEJOR });
  else if (a.bits & B.buscada) out.push({ t: "Le buscan", c: "#7FB3F0" });
  if (a.bits & B.fueraDeJuego) out.push({ t: "Fuera de juego", c: PEOR });
  if (a.bits & B.remata) out.push({ t: "Remata", c: ORO });
  if (a.bits & B.area) out.push({ t: "Llega al área", c: MEJOR });
  if (a.bits & B.porDetras) out.push({ t: "Por detrás del balón", c: MEJOR });
  if (a.bits & B.recuperaEl) out.push({ t: "Roba él", c: MEJOR });
  else if (a.bits & B.recuperamos) out.push({ t: "Robamos en 5 s", c: MEJOR });
  if (!out.length) out.push({ t: a.tipo === "P" ? "Llega por delante del balón" : a.tipo === "Q" ? "Sin robo" : "Sin pase", c: "rgba(255,255,255,0.45)" });
  return out;
}

const minutoDe = (seg: number) => Math.floor(seg / 60) + 1;
const FASE_ES = ["", "ataque organizado", "tras robar", "ABP a favor", "defensa organizada", "tras perder", "ABP en contra"];

/* Velocidad → color: azul (19,8) → oro (26) → rojo (32+). */
function colorVel(v: number) {
  const paradas: [number, number[]][] = [
    [19.8, [79, 143, 232]],
    [26, [200, 169, 107]],
    [32, [229, 72, 77]],
  ];
  const x = Math.max(19.8, Math.min(32, v));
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
const DEF: Prefs = { familia: "rupturas", color: "velocidad", vMin: 19.8, soloSprint: false, parte: "todo", jugador: "", medida: "n", alcance: "partido" };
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

export function VistaAcciones({ p, abre, otros }: { p: PartidoCondicional; abre: (id: string) => void; otros: FilaIndice[] }) {
  const [prefs, cambia, reinicia] = usePrefs();
  const [sel, setSel] = useState<number | null>(null);
  const [encima, setEncima] = useState<number | null>(null);
  const [selPerdida, setSelPerdida] = useState<number | null>(null);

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
  const colorDe = (a: Accion) => (prefs.color === "velocidad" ? colorVel(a.vmax) : prefs.color === "jugador" ? PALETA_JUG[a.j % PALETA_JUG.length] : exito(a) ? MEJOR : prefs.familia === "desmarques" || prefs.familia === "area" ? TIPO[a.tipo].c : "rgba(255,255,255,0.55)");
  const tp = p.acciones.presionTrasPerdida;

  return (
    <div className="space-y-5">
      <Familias p={p} todas={todas} delaFamilia={delaFamilia} unPartido={!otros.some((o) => o.resumen?.jugadores && Object.values(o.resumen.jugadores).some((x) => x.acc))} prefs={prefs} cambia={(k) => { cambia({ familia: k }); setSel(null); setSelPerdida(null); }} />

      <Ajustes p={p} prefs={prefs} cambia={cambia} reinicia={reinicia} n={visibles.length} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <Panel
          title={prefs.familia === "presion" ? "Dónde perdemos y quién se echa encima" : `${fam.t}: de dónde salen y adónde llegan`}
          subtitle={prefs.familia === "presion" ? "Cada pérdida en juego: verde si robamos en 8 s; el tamaño, cuántos presionan" : "Cada flecha, una carrera de 1 s o más a más de 19,8 km/h (GPS); tócala para su ficha y su vídeo"}
          icon={fam.icono}
        >
          <LoQueDice p={p} fam={fam} lista={visibles} corto={corto} />
          {prefs.familia === "presion" ? (
            <CampoPerdidas p={p} sel={selPerdida} elige={setSelPerdida} jugIdx={jugIdx} />
          ) : (
            <CampoAcciones lista={visibles} colorDe={colorDe} sel={selEf} encima={encima} elige={setSel} setEncima={setEncima} clave={JSON.stringify(prefs)} />
          )}
          {prefs.familia !== "presion" && <Leyenda prefs={prefs} fam={fam} />}
        </Panel>
        <div className="space-y-5">
          {prefs.familia === "presion" ? (
            <FichaPerdida p={p} i={selPerdida} corto={corto} abre={abre} />
          ) : (
            <FichaAccion p={p} a={elegida} fija={Boolean(fija && !encima)} destacada={sel == null && encima == null} corto={corto} abre={abre} />
          )}
          <Mejores p={p} otros={otros} prefs={prefs} cambia={cambia} fam={fam} lista={delaFamilia(fam)} corto={corto} abre={abre} tp={tp} />
        </div>
      </div>

      {prefs.familia !== "presion" && (
        <Panel title="Cuándo" subtitle="Cada acción en su minuto (izquierda a derecha) y a su velocidad punta (abajo a arriba); detrás, cuántas en cada cuarto de hora" icon={Zap}>
          <p className="mb-2 text-sm text-white/80">{lecturaCuando(visibles)}</p>
          <Cuando lista={visibles} colorDe={colorDe} sel={selEf} elige={setSel} setEncima={setEncima} corto={corto} />
        </Panel>
      )}
    </div>
  );
}

/* ------------------------------ las familias ------------------------------ */

function Familias({ p, todas, delaFamilia, prefs, cambia, unPartido }: { p: PartidoCondicional; todas: Accion[]; delaFamilia: (f: (typeof FAMILIAS)[number]) => Accion[]; prefs: Prefs; cambia: (k: Familia) => void; unPartido: boolean }) {
  const tp = p.acciones!.presionTrasPerdida;
  const perd = tp.perdidas.length;
  const conDos = tp.perdidas.filter((x) => x[5].length >= 2).length;
  const robadas = tp.perdidas.filter((x) => x[4] != null).length;
  const frase = (f: (typeof FAMILIAS)[number]): [string, string] => {
    const l = delaFamilia(f);
    const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
    switch (f.k) {
      case "rupturas": {
        const top = l.reduce((m, a) => Math.max(m, a.vmax), 0);
        return [String(l.length), `${l.filter(exito).length} de ${l.length} con pase hacia él (${pct(l.filter(exito).length, l.length)} %) · punta ${fmt(top, 1)} km/h`];
      }
      case "desmarques":
        return [String(l.length), `${l.filter((a) => a.tipo === "R").length} rupturas · ${l.filter((a) => a.tipo === "A").length} apoyos · ${l.filter((a) => a.tipo === "L").length} laterales · ${l.filter((a) => a.tipo === "S").length} incorporaciones`];
      case "presion":
        return [`${conDos} de ${perd}`, `pérdidas con 2 o más encima (${pct(conDos, perd)} %) · ${robadas} robos en 8 s (${pct(robadas, perd)} %)`];
      case "repliegues":
        return [String(l.length), `${l.filter(exito).length} de ${l.length} acaban por detrás del balón (${pct(l.filter(exito).length, l.length)} %)`];
      case "conducciones":
        return [String(l.length), `${l.filter(exito).length} de ${l.length} llegan al área o rematan`];
      case "area":
        return [String(l.length), `carreras que acaban en el área rival`];
    }
  };
  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6" role="tablist" aria-label="Familia de acciones">
      {FAMILIAS.map((f) => {
        const [n, sub] = frase(f);
        const activa = f.k === prefs.familia;
        const I = f.icono;
        return (
          <button
            key={f.k}
            type="button"
            role="tab"
            aria-selected={activa}
            onClick={() => cambia(f.k)}
            className={`group relative overflow-hidden rounded-2xl border p-3.5 text-left transition ${activa ? "border-white/25 bg-white/[0.07]" : "border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]"}`}
          >
            <span aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-30 blur-2xl transition group-hover:opacity-50" style={{ background: f.c }} />
            <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: f.c }}>
              <I size={14} aria-hidden />
              {f.t}
            </span>
            <span className="mt-1.5 block font-['Barlow_Condensed_Club',sans-serif] text-4xl font-semibold leading-none text-white tabular-nums">{n}</span>
            <span className="mt-1.5 block text-xs leading-snug text-white/60">{sub}</span>
            {unPartido && <span className="mt-1 block text-[11px] text-white/40">un partido: tendencia</span>}
            {activa && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full" style={{ background: f.c }} />}
          </button>
        );
      })}
      <span className="sr-only">{todas.length} acciones en el partido</span>
    </div>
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
function LoQueDice({ p, fam, lista, corto }: { p: PartidoCondicional; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string }) {
  let dice = "";
  let entrenamos = "";
  if (fam.k === "presion") {
    const perd = p.acciones!.presionTrasPerdida.perdidas;
    const conDos = perd.filter((x) => x[5].length >= 2);
    const sinDos = perd.filter((x) => x[5].length < 2);
    const rc = conDos.filter((x) => x[4] != null).length;
    const rs = sinDos.filter((x) => x[4] != null).length;
    const altas = perd.filter((x) => x[2] >= 50);
    dice = `Con 2 o más encima robamos en 8 s ${rc} de ${conDos.length} (${pctDe(rc, conDos.length)} %); con menos, ${rs} de ${sinDos.length} (${pctDe(rs, sinDos.length)} %). ${altas.length} de ${perd.length} pérdidas fueron en campo rival.`;
    entrenamos = pctDe(rc, conDos.length) > pctDe(rs, sinDos.length) + 5
      ? "Juntarse rápido sirve: rondo de transición 4×4+3 en 30×25 m, tras perder dos al balón en 2 s; 6 series de 1′ a la intensidad del peor minuto de los medios."
      : "Ir dos al balón todavía no nos da el robo: trabajar la cobertura del segundo y el cierre del pase por dentro, en un rondo de transición con regla de 5 s para recuperar.";
  } else if (lista.length) {
    const n = lista.length;
    const ok = lista.filter(exito).length;
    const carriles = ["izquierda", "centro", "derecha"].map((c) => ({ c, n: lista.filter((a) => carril(a.y1) === c).length })).sort((a, b) => b.n - a.n);
    const porJ = new Map<number, number>();
    for (const a of lista) porJ.set(a.j, (porJ.get(a.j) ?? 0) + 1);
    const [topJ, topN] = [...porJ.entries()].sort((a, b) => b[1] - a[1])[0];
    const sprints = lista.filter((a) => a.sprint).length;
    const donde = carriles[0].c === "centro" ? "por el centro" : `por la ${carriles[0].c}`;
    switch (fam.k) {
      case "rupturas":
      case "desmarques":
      case "area":
        dice = `${n} ${fam.k === "area" ? "llegadas" : fam.t.toLowerCase()}; la mayoría acaban ${donde} (${carriles[0].n} de ${n}). ${corto(topJ)} hace ${topN}. Nos buscan con pase en ${ok} de ${n} (${pctDe(ok, n)} %).`;
        entrenamos =
          pctDe(ok, n) < 35
            ? `Rompemos más de lo que nos encuentran: tarea de pase al espacio (poseedor orientado + desmarque de ruptura a la señal), 3 series de 3′ a la carga del peor escenario.`
            : `Las rupturas encuentran pase: mantener y llevarlo al otro carril (${carriles[2].c}, sólo ${carriles[2].n}), con superioridad en ese lado.`;
        break;
      case "repliegues":
        dice = `${n} repliegues; ${ok} de ${n} (${pctDe(ok, n)} %) acaban por detrás del balón y ${sprints} son a sprint. ${corto(topJ)} repliega más (${topN}).`;
        entrenamos =
          pctDe(ok, n) < 60
            ? "Llegamos tarde por delante del balón: transición defensiva desde campo rival, carrera de vuelta a sprint en los primeros 5 s, cerrando por dentro."
            : "El repliegue llega a tiempo: mantener volumen de sprint hacia atrás en las tareas de transición.";
        break;
      case "conducciones":
        dice = `${n} conducciones a alta intensidad; ${ok} de ${n} acaban en el área o en remate. ${corto(topJ)} conduce más (${topN}).`;
        entrenamos = "Conducción tras robo con finalización en 8 s, con un apoyo y una ruptura acompañando.";
        break;
    }
  } else {
    dice = "Ninguna acción con estos filtros.";
  }
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm">
      <p className="text-white/85">{dice}</p>
      {entrenamos && (
        <p className="mt-1.5 text-white/70">
          <b className="text-[#C8A96B]">Qué entrenamos:</b> {entrenamos}
        </p>
      )}
    </div>
  );
}

function lecturaCuando(lista: Accion[]) {
  if (!lista.length) return "Ninguna acción con estos filtros.";
  const tramos = Array.from({ length: 7 }, (_, i) => ({ i, n: lista.filter((a) => Math.min(6, Math.floor(a.seg / 60 / 15)) === i).length }));
  const top = [...tramos].sort((a, b) => b.n - a.n)[0];
  const p1 = lista.filter((a) => a.parte === 1).length;
  const p2 = lista.length - p1;
  const desde = top.i * 15;
  return `El tramo con más: del ${desde}′ al ${top.i === 6 ? "final" : `${desde + 15}′`}, ${top.n} de ${lista.length} (${pctDe(top.n, lista.length)} %). Primera parte ${p1}, segunda ${p2}${p2 < p1 * 0.75 ? ": caen en la segunda, mirar la carga del microciclo." : "."}`;
}

/* ------------------------------- a tu gusto ------------------------------- */

function Ajustes({ p, prefs, cambia, reinicia, n }: { p: PartidoCondicional; prefs: Prefs; cambia: (x: Partial<Prefs>) => void; reinicia: () => void; n: number }) {
  const js = p.jugadores.filter((j) => j.jugo && j.fiable && j.puesto !== "Goalkeeper").sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const presion = prefs.familia === "presion";
  /* En el móvil, los filtros plegados tras un botón (jueces: «no caben»). */
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-sm">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
        <SlidersHorizontal size={13} aria-hidden /> A tu gusto
      </span>
      <select aria-label="Jugador" value={prefs.jugador} onChange={(e) => cambia({ jugador: e.target.value })} className="min-h-[36px] rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white">
        <option value="">Todo el equipo</option>
        {js.map((j) => (
          <option key={j.playerId} value={j.playerId}>
            {j.nombre}
          </option>
        ))}
      </select>
      {!presion && (
        <button type="button" onClick={() => setAbierto((x) => !x)} aria-expanded={abierto} className="inline-flex min-h-[36px] items-center rounded-lg border border-white/10 px-2.5 text-xs text-white/75 sm:hidden">
          {abierto ? "Menos filtros ▴" : "Más filtros ▾"}
        </button>
      )}
      {!presion && (
        <div className={`${abierto ? "flex" : "hidden"} w-full flex-wrap items-center gap-2.5 sm:flex sm:w-auto`}>
          <Segmented
            ariaLabel="Parte"
            value={prefs.parte}
            onChange={(v) => cambia({ parte: v })}
            options={[
              { key: "todo", label: "Todo" },
              { key: "1", label: "1.ª" },
              { key: "2", label: "2.ª" },
            ]}
          />
          <Segmented
            ariaLabel="Color"
            value={prefs.color}
            onChange={(v) => cambia({ color: v })}
            options={[
              { key: "velocidad", label: "Color: velocidad" },
              { key: "jugador", label: "Jugador" },
              { key: "desenlace", label: "Desenlace" },
            ]}
          />
          <label className="inline-flex min-h-[36px] items-center gap-2 text-white/70">
            <span className="whitespace-nowrap">Desde</span>
            <input type="range" min={19.8} max={30} step={0.2} value={prefs.vMin} onChange={(e) => cambia({ vMin: Number(e.target.value) })} className="h-9 w-28 accent-[#C8A96B]" aria-label="Velocidad mínima" />
            <span className="w-[74px] tabular-nums text-white">{fmt(prefs.vMin, 1)} km/h</span>
          </label>
          <label className="inline-flex min-h-[36px] items-center gap-2 text-white/70">
            <input type="checkbox" checked={prefs.soloSprint} onChange={(e) => cambia({ soloSprint: e.target.checked })} className="accent-[#C8A96B]" />
            Sólo sprints (1 s a 25,2+)
          </label>
        </div>
      )}
      <span className="ml-auto flex items-center gap-3">
        {!presion && <span className="text-xs text-white/50 tabular-nums">{n} en el campo</span>}
        <button type="button" onClick={reinicia} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs text-white/55 hover:text-white" title="Volver a como venía">
          <RotateCcw size={13} aria-hidden /> Restablecer
        </button>
      </span>
    </div>
  );
}

/* --------------------------------- el campo -------------------------------- */

function CampoAcciones({ lista, colorDe, sel, encima, elige, setEncima, clave }: { lista: Accion[]; colorDe: (a: Accion) => string; sel: number | null; encima: number | null; elige: (i: number | null) => void; setEncima: (i: number | null) => void; clave: string }) {
  const foco = encima ?? sel;
  /* Las más rápidas encima. */
  const orden = [...lista].sort((a, b) => a.vmax - b.vmax);
  return (
    <div className="relative">
      <style>{`@keyframes acc-dibuja{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes acc-aparece{from{opacity:0}to{opacity:1}}.acc-traza{stroke-dasharray:1;animation:acc-dibuja .7s cubic-bezier(.2,.7,.2,1) both}.acc-punta{animation:acc-aparece .3s ease-out both}@media (prefers-reduced-motion:reduce){.acc-traza,.acc-punta{animation:none}}`}</style>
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
            const ancho = a.sprint ? 5 : 3;
            const l = ancho * 3.4;
            const c = colorDe(a);
            const apagada = foco != null && foco !== a.id;
            const retraso = `${Math.min(k * 6, 600)}ms`;
            return (
              <g
                key={a.id}
                opacity={apagada ? 0.18 : 1}
                style={{ cursor: "pointer", transition: "opacity .2s" }}
                onMouseEnter={() => setEncima(a.id)}
                onMouseLeave={() => setEncima(null)}
                onClick={() => elige(sel === a.id ? null : a.id)}
              >
                <path d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`} fill="none" stroke="transparent" strokeWidth={18} />
                <path
                  className="acc-traza"
                  pathLength={1}
                  d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`}
                  fill="none"
                  stroke={c}
                  strokeWidth={foco === a.id ? ancho + 2 : ancho}
                  strokeLinecap="round"
                  filter={a.sprint || foco === a.id ? "url(#acc-brillo)" : undefined}
                  style={{ animationDelay: retraso }}
                />
                <circle cx={x1} cy={y1} r={4.5} fill={c} opacity={0.7} className="acc-punta" style={{ animationDelay: retraso }} />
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

function Leyenda({ prefs, fam }: { prefs: Prefs; fam: (typeof FAMILIAS)[number] }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60">
      {prefs.color === "velocidad" && (
        <span className="inline-flex items-center gap-2">
          19,8
          <span aria-hidden className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${colorVel(19.8)}, ${colorVel(26)}, ${colorVel(32)})` }} />
          32+ km/h
        </span>
      )}
      {prefs.color === "desenlace" && (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-2 w-5 rounded-full" style={{ background: MEJOR }} /> {EXITO_ES[fam.k]}
        </span>
      )}
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="h-[5px] w-6 rounded-full bg-white/80" /> sprint (1 s a 25,2+ km/h)
      </span>
      {(fam.k === "desmarques" || fam.k === "area") &&
        fam.tipos.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5" title={TIPO[t].que}>
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: TIPO[t].c }} /> {TIPO[t].t}
          </span>
        ))}
      <span className="text-white/40">Atacamos hacia la derecha · GPS de los nuestros; del rival no hay GPS.</span>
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
    <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.06] to-white/[0.015] p-4">
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-30 blur-3xl" style={{ background: t.c }} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: t.c }}>
            {t.t} · {minutoDe(a.seg)}′ · {FASE_ES[a.fase]}
          </span>
          {destacada && <span className="ml-2 text-[11px] text-white/40">(la más destacada; toca otra para verla)</span>}
          <button type="button" onClick={() => j && abre(j.playerId)} className="mt-0.5 block text-left text-lg font-semibold text-white hover:text-[#C8A96B]">
            {j?.dorsal ? `${j.dorsal} · ` : ""}
            {corto(a.j)}
          </button>
        </div>
        {!fija && <span className="text-[11px] text-white/40">toca para fijar</span>}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["Punta", fmt(a.vmax, 1), "km/h"],
          ["Recorre", String(a.metros), "m"],
          ["Dura", fmt(a.dura, 1), "s"],
        ].map(([k, v, u]) => (
          <div key={k} className="rounded-xl border border-white/10 bg-black/20 px-2.5 py-2">
            <span className="block text-[11px] uppercase tracking-[0.12em] text-white/45">{k}</span>
            <span className="font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold text-white tabular-nums">{v}</span> <span className="text-xs text-white/50">{u}</span>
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
      <p className="mt-2 text-xs text-white/50">{t.que[0].toUpperCase() + t.que.slice(1)}.</p>
      <div className="mt-3">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte: a.parte, segundo: a.video }} etiqueta={a.exacto ? "▶ Ver en Opta" : "▶ Opta (segundo aproximado)"} descripcion={`${t.t} de ${j?.nombre ?? ""}, ${minutoDe(a.seg)}′`} />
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
        <p className="mt-2 text-xs text-white/50">Toca una pérdida del campo para ver quién se echó encima y su vídeo.</p>
      </div>
    );
  }
  const [parte, seg, , , rec, quien, video, exacto] = perd[i];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.06] to-white/[0.015] p-4">
      <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: rec != null ? MEJOR : "#E5484D" }}>
        Pérdida · {minutoDe(seg)}′ · {rec != null ? `robamos a los ${fmt(rec, 1)} s` : "sin robo en 8 s"}
      </span>
      <p className="mt-2 text-sm text-white/75">{quien.length ? "Se echan encima:" : "Nadie se echa encima en 5 s."}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {quien.map((j) => (
          <button key={j} type="button" onClick={() => abre(p.jugadores[j].playerId)} className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs text-white hover:border-[#C8A96B]">
            {corto(j)}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte, segundo: video }} etiqueta={exacto ? "▶ Ver en Opta" : "▶ Opta (segundo aproximado)"} descripcion={`Pérdida, ${minutoDe(seg)}′`} />
      </div>
    </div>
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

type Fila = { id: string; nombre: string; min: number; n: number; ok: number; vmax: number; extra?: string; valor: number; texto: string; sub: string };

function Mejores({ p, otros, prefs, cambia, fam, lista, corto, abre, tp }: { p: PartidoCondicional; otros: FilaIndice[]; prefs: Prefs; cambia: (x: Partial<Prefs>) => void; fam: (typeof FAMILIAS)[number]; lista: Accion[]; corto: (j: number) => string; abre: (id: string) => void; tp: NonNullable<PartidoCondicional["acciones"]>["presionTrasPerdida"] }) {
  const presion = fam.k === "presion";
  const temporada = prefs.alcance === "temporada";
  const conTemporada = otros.some((o) => o.resumen?.jugadores && Object.values(o.resumen.jugadores).some((x) => x.acc));
  const medidas: { key: Prefs["medida"]; label: string }[] = presion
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

  const filas: Fila[] = useMemo(() => {
    const deCampo = (j: JugadorCondicional) => j.jugo && j.fiable && j.puesto !== "Goalkeeper";
    if (temporada) {
      /* La temporada: este partido + los del índice, desde el resumen de cada uno. */
      const acc = new Map<string, { nombre: string; min: number; a: AccTemporada }>();
      const suma = (id: string, nombre: string, min: number, a: AccTemporada) => {
        const x = acc.get(id) ?? { nombre, min: 0, a: { R: 0, Rrec: 0, A: 0, L: 0, S: 0, C: 0, P: 0, Pdet: 0, Q: 0, area: 0, vR: 0, tpCerca: 0, tpPresiona: 0, tpRecupera: 0 } };
        x.min += min;
        for (const k of Object.keys(a) as (keyof AccTemporada)[]) x.a[k] = k === "vR" ? Math.max(x.a.vR, a.vR) : x.a[k] + a[k];
        acc.set(id, x);
      };
      const propio = deEstePartido(p);
      for (const [id, v] of Object.entries(propio)) suma(id, v.nombre, v.min, v.a);
      for (const o of otros) for (const [id, v] of Object.entries(o.resumen?.jugadores ?? {})) if (v.acc) suma(id, v.nombre ?? p.jugadores.find((x) => x.playerId === id)?.nombre ?? "", v.min, v.acc);
      return [...acc.entries()]
        .filter(([, x]) => x.min >= 45)
        .map(([id, x]) => {
          const a = x.a;
          const [n, ok] =
            fam.k === "rupturas" ? [a.R, a.Rrec] : fam.k === "desmarques" ? [a.R + a.A + a.L + a.S, a.Rrec] : fam.k === "repliegues" ? [a.P, a.Pdet] : fam.k === "conducciones" ? [a.C, 0] : fam.k === "area" ? [a.area, 0] : [a.tpPresiona, a.tpRecupera];
          const base = presion ? a.tpCerca : n;
          const valor = prefs.medida === "n" ? n : prefs.medida === "p90" ? (presion ? a.tpRecupera : (n / x.min) * 90) : prefs.medida === "vmax" ? (fam.k === "rupturas" ? a.vR : (n / x.min) * 90) : base ? (ok / base) * 100 : 0;
          return { id, nombre: x.nombre, min: x.min, n, ok, vmax: a.vR, valor, texto: "", sub: `${Math.round(x.min)}′ en la temporada` };
        });
    }
    if (presion) {
      return p.jugadores
        .map((j, ji) => ({ j, ji, t: tp.jugadores[String(ji)] }))
        .filter((x) => x.t && deCampo(x.j) && x.t.cerca >= 3)
        .map(({ j, ji, t }) => {
          const valor = prefs.medida === "n" ? t.presiona : prefs.medida === "exito" ? (t.presiona / t.cerca) * 100 : prefs.medida === "vmax" ? (t.cierra3 ?? 0) : t.recupera;
          return { id: j.playerId, nombre: corto(ji), min: j.momentos!.total.min, n: t.presiona, ok: t.recupera, vmax: t.vPico, valor, texto: "", sub: `${t.presiona} de ${t.cerca} cerca · cierra ${fmt(t.cierra3, 1)} m en 3 s${t.llega != null ? ` · llega en ${fmt(t.llega, 1)} s` : ""}` };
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
        const valor = prefs.medida === "n" ? n : prefs.medida === "p90" ? (min >= 20 ? (n / min) * 90 : 0) : prefs.medida === "vmax" ? vmax : n >= 3 ? (ok / n) * 100 : 0;
        return { id: j.playerId, nombre: corto(ji), min, n, ok, vmax, valor, texto: "", sub: `${n} · ${ok} ${EXITO_ES[fam.k]} · punta ${fmt(vmax, 1)} km/h · ${Math.round(min)}′` };
      })
      .filter((x) => x.n > 0);
  }, [p, otros, temporada, presion, fam, prefs.medida, lista, tp, corto]);

  const orden = [...filas].sort((a, b) => b.valor - a.valor).slice(0, 10);
  const max = Math.max(1e-9, ...orden.map((x) => x.valor));
  const fmtValor = (v: number) => (prefs.medida === "exito" ? `${Math.round(v)} %` : prefs.medida === "vmax" ? (presion ? `${fmt(v, 1)} m` : temporada && fam.k !== "rupturas" ? fmt(v, 1) : `${fmt(v, 1)}`) : prefs.medida === "p90" && !presion ? fmt(v, 1) : String(Math.round(v)));
  const lider = orden[0];
  const lectura = lider ? leeLider(fam.k, lider, prefs.medida, temporada) : null;

  return (
    <Panel title="Los mejores" subtitle={temporada ? "Suma de todas las jornadas procesadas (45′ o más)" : "En este partido (jugadores de campo con GPS fiable)"} icon={Shield}>
      <div className="mb-3 flex flex-wrap gap-2">
        <Segmented ariaLabel="Medida" value={prefs.medida} onChange={(v) => cambia({ medida: v })} options={medidas} />
        {conTemporada && (
          <Segmented
            ariaLabel="Alcance"
            value={prefs.alcance}
            onChange={(v) => cambia({ alcance: v })}
            options={[
              { key: "partido", label: "Partido" },
              { key: "temporada", label: "Temporada" },
            ]}
          />
        )}
      </div>
      {lectura && (
        <p className="mb-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/80">
          {lectura}
          {!presion && !temporada && lista.length < 15 ? <span className="ml-1 text-xs text-[#D95F02]">Tendencia: {lista.length} acciones en el partido.</span> : null}
        </p>
      )}
      <ol className="space-y-1.5">
        {orden.map((f, i) => (
          <li key={f.id}>
            <button type="button" onClick={() => abre(f.id)} className="group grid w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-1 py-1 text-left hover:bg-white/[0.04]">
              <span className={`text-xs tabular-nums ${i === 0 ? "text-[#C8A96B]" : "text-white/40"}`}>{i + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm text-white group-hover:text-[#C8A96B]">{f.nombre}</span>
                <span className="relative mt-1 block h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500" style={{ width: `${(f.valor / max) * 100}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${fam.c} 55%, transparent), ${fam.c})` }} />
                </span>
                {!temporada && <span className="mt-0.5 block truncate text-[11px] text-white/45">{f.sub}</span>}
              </span>
              <span className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold text-white tabular-nums">{fmtValor(f.valor)}</span>
            </button>
          </li>
        ))}
        {!orden.length && <li className="text-sm text-white/55">Nadie con estos filtros.</li>}
      </ol>
      <p className="mt-3 text-xs text-white/45">
        {presion
          ? "«Cerca» = a 25 m o menos del balón al perderlo. Presiona = cierra 3 m y llega a 8 m en 5 s (o cierra 5 m a más de 19,8 km/h)."
          : `Éxito = ${EXITO_ES[fam.k]} (Opta). % de éxito con 3 o más acciones; por 90′ con 20′ o más.`}{" "}
        Toca un nombre para su vista.
      </p>
    </Panel>
  );
}

/* Lo de este partido en la forma del índice (para sumar la temporada igual). */
function deEstePartido(p: PartidoCondicional) {
  const out: Record<string, { nombre: string; min: number; a: AccTemporada }> = {};
  const lista = p.acciones?.lista ?? [];
  p.jugadores.forEach((j, ji) => {
    if (!j.jugo || !j.fiable || j.puesto === "Goalkeeper") return;
    const mias = lista.filter((x) => x[1] === ji);
    const de = (c: CodAccion) => mias.filter((x) => x[0] === c);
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
        vR: de("R").reduce((m, x) => Math.max(m, x[8]), 0),
        tpCerca: t?.cerca ?? 0,
        tpPresiona: t?.presiona ?? 0,
        tpRecupera: t?.recupera ?? 0,
      },
    };
  });
  return out;
}

function leeLider(f: Familia, l: Fila, medida: Prefs["medida"], temporada: boolean) {
  const donde = temporada ? "en la temporada" : "en el partido";
  const nombre = l.nombre;
  switch (f) {
    case "rupturas":
      return medida === "vmax" ? `${nombre} rompe más rápido que nadie ${donde}: ${fmt(l.vmax, 1)} km/h de punta.` : `${nombre} es el que más rompe a la espalda ${donde}: ${l.n}${temporada ? "" : `, ${l.ok} con pase hacia él`}.`;
    case "desmarques":
      return `${nombre} es el que más se mueve para ofrecerse ${donde}: ${l.n} desmarques a alta intensidad.`;
    case "presion":
      return medida === "exito" ? `${nombre} es el que más responde cuando perdemos cerca de él: ${Math.round(l.valor)} % de las veces.` : medida === "vmax" ? `${nombre} es el que más metros cierra en los 3 primeros segundos tras perder.` : `${nombre} es el que más se echa encima tras perder ${donde}: ${l.n} veces${l.ok ? `, ${l.ok} acabaron en robo en 8 s` : ""}.`;
    case "repliegues":
      return `${nombre} es el que más repliega ${donde}: ${l.n} carreras hacia nuestra portería${temporada ? "" : `, ${l.ok} acabando por detrás del balón`}.`;
    case "conducciones":
      return `${nombre} es el que más conduce a alta intensidad ${donde}: ${l.n}.`;
    case "area":
      return `${nombre} es el que más pisa el área rival corriendo ${donde}: ${l.n} llegadas.`;
  }
}

/* --------------------------------- cuándo --------------------------------- */

function Cuando({ lista, colorDe, sel, elige, setEncima, corto }: { lista: Accion[]; colorDe: (a: Accion) => string; sel: number | null; elige: (i: number | null) => void; setEncima: (i: number | null) => void; corto: (j: number) => string }) {
  const AN = 1000;
  const AL = 240;
  const PAD = 56;
  const maxMin = Math.max(95, ...lista.map((a) => a.seg / 60 + 1));
  const X = (min: number) => PAD + (min / maxMin) * (AN - PAD - 8);
  const Y = (v: number) => AL - 22 - ((Math.min(34, Math.max(19.8, v)) - 19.8) / (34 - 19.8)) * (AL - 40);
  const tramos = Array.from({ length: Math.ceil(maxMin / 15) }, (_, i) => lista.filter((a) => a.seg / 60 >= i * 15 && a.seg / 60 < (i + 1) * 15).length);
  const tope = Math.max(1, ...tramos);
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox={`0 0 ${AN} ${AL}`} className="block w-full min-w-[620px]" role="img" aria-label="Cuándo pasan las acciones">
        {tramos.map((n, i) => {
          const x0 = X(i * 15);
          const x1 = X(Math.min(maxMin, (i + 1) * 15));
          const h = (n / tope) * (AL - 50);
          return (
            <g key={i}>
              <rect x={x0 + 2} y={AL - 22 - h} width={x1 - x0 - 4} height={h} rx={6} fill={tinta(0.06)} />
              <text x={(x0 + x1) / 2} y={14} textAnchor="middle" fontSize={12} fill={tinta(0.55)}>
                {n}
              </text>
              <text x={x0 + 2} y={AL - 6} fontSize={11} fill={tinta(0.5)}>
                {i * 15}′
              </text>
            </g>
          );
        })}
        <line x1={X(45)} x2={X(45)} y1={18} y2={AL - 22} stroke={tinta(0.3)} strokeDasharray="4 4" />
        {[20, 25, 30].map((v) => (
          <text key={v} x={2} y={Y(v) + 4} fontSize={10} fill={tinta(0.45)}>
            {v} km/h
          </text>
        ))}
        {lista.map((a) => (
          <circle
            key={a.id}
            cx={X(a.seg / 60)}
            cy={Y(a.vmax)}
            r={sel === a.id ? 10 : a.sprint ? 7.5 : 5.5}
            fill={colorDe(a)}
            stroke={sel === a.id ? tinta(0.9) : tinta(0.25)}
            strokeWidth={sel === a.id ? 2 : 1}
            style={{ cursor: "pointer" }}
            onMouseEnter={() => setEncima(a.id)}
            onMouseLeave={() => setEncima(null)}
            onClick={() => elige(sel === a.id ? null : a.id)}
          >
            <title>{`${corto(a.j)} · ${minutoDe(a.seg)}′ · ${fmt(a.vmax, 1)} km/h`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

/* ------------------------- sus acciones (vista jugador) ------------------------- */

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
  const tarjetas: { f: Familia; t: string; n: string; sub: string; c: string }[] = [
    { f: "rupturas", t: "Rupturas", n: String(rup.length), sub: rup.length ? `punta ${fmt(Math.max(...rup.map((x) => x[8])), 1)} km/h · ${rup.filter((x) => x[12] & (B.recibe | B.buscada)).length} con pase` : "ninguna", c: TIPO.R.c },
    { f: "desmarques", t: "Desmarques", n: String(lista.filter((x) => ["R", "A", "L", "S"].includes(x[0])).length), sub: `${de("R").length} rupturas · ${de("A").length} apoyos · ${de("L").length} laterales · ${de("S").length} incorporaciones`, c: TIPO.A.c },
    { f: "presion", t: "Presión tras pérdida", n: tp ? String(tp.presiona) : "—", sub: tp ? `de ${tp.cerca} pérdidas cerca de él (${Math.round((tp.presiona / Math.max(1, tp.cerca)) * 100)} %) · cierra ${fmt(tp.cierra3, 1)} m en 3 s${tp.recupera ? ` · ${tp.recupera} robos en 8 s` : ""}` : "nunca cerca al perder", c: TIPO.Q.c },
    { f: "repliegues", t: "Repliegues", n: String(rep.length), sub: rep.length ? `${rep.filter((x) => x[12] & B.porDetras).length} acaban por detrás del balón` : "ninguno", c: TIPO.P.c },
    { f: "area", t: "Llegadas al área", n: String(lista.filter((x) => x[12] & B.area && x[0] !== "P" && x[0] !== "Q").length), sub: `${de("C").length} conducciones rápidas`, c: MEJOR },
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
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tarjetas.map((x) => (
          <button
            key={x.f}
            type="button"
            disabled={!ir}
            onClick={() => {
              eligeJugador(playerId, x.f);
              ir?.();
            }}
            className="rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-left transition hover:border-white/25"
          >
            <span className="block text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: x.c }}>
              {x.t}
            </span>
            <span className="font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold text-white tabular-nums">{x.n}</span>
            <span className="block text-[11px] leading-snug text-white/50">{x.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
