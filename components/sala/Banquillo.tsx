"use client";

/*
|--------------------------------------------------------------------------
| BANQUILLO (28/12/2026) — la sala en una pantalla, para el directo
|--------------------------------------------------------------------------
|
| 30/12/2026, REDISEÑO (el analista: «el modo banquillo no me gusta; debe
| estar más bien para alertar de lo que se sale de lo normal en sala de video
| convencional o en el promedio nuestro o del rival, ya sea colectivo o
| individual, de lo que sabemos antes del partido»). Ahora es un PANEL DE
| ALERTAS (lib/sala/fuera-de-lo-normal): cada cifra de la sala (remates, xG,
| toques y pases al área, pases, pérdidas, robos y su altura, duelos, PPDA,
| líneas) y cada jugador, hoy frente a sus 5 últimos partidos y a lo que suele
| conceder el otro, más los avisos de la propia sala; ordenadas por fuerza y
| en dos columnas, nosotros | rival (sin el Castilla, local | visitante), con
| «Colectivo / Individual». Cada una dice la cifra contra su referencia, cuánto
| se desvía, desde cuándo y lleva al bloque de la sala, a la ficha o al vídeo.
| Lo de antes (órdenes y «Para la semana» con sus enlaces) queda en una fila
| debajo; el campo de remates y «Para los cambios» siguen en la sala completa.
| Se abre y se cierra igual (botón, B, ?tv=1, ?vista=banquillo; por defecto en
| juego) y la T sigue abriendo el Descanso. Lo de abajo es la historia.
|
| Los tres jueces de la sala (fútbol, análisis y marketing): «en juego, una
| vista que quepa sin desplazar en una tableta de 1024×768 y en la tele». Lleva
| el marcador y el reloj compactos, tres órdenes como máximo (orden corta y una
| referencia debajo), el campo con los remates de los últimos 15′ y la columna
| «Para los cambios». Es la vista por defecto con el partido en juego; se abre
| y se cierra con el botón «Banquillo», la tecla B, ?tv=1 o ?vista=banquillo.
| La tecla T abre el modo Descanso (components/sala/Descanso).
|
| Todo sale de lo que la sala ya tiene cargado: avisos (`alertas`), «Qué tocar»
| (`queTocar`) y «En una mirada» (`conclusiones`). Nada se pide de más.
|
| 2.ª ronda (28/12/2026, los tres jueces):
| - Un solo minuto para todas las piezas (el del marcador: min(t, último − 0,01)).
| - En directo, primero el aviso vigente y luego lo de todo el partido; acabado,
|   órdenes de semana («Para la semana»), nunca «juntar el bloque».
| - Orden de 8 palabras como mucho y una sola referencia debajo; la del córner,
|   con «Marcas en córner».
| - Parado (flechas, repetición) no parece en directo: «Parado en el 63′» y
|   «Al directo»; las flechas y el espacio no mueven la sala con el banquillo
|   abierto. Sin directo, «Último partido · 20 dic» y «Resumen en la tele».
| - El día de partido del Castilla (Opta no da en juego la 1.ª RFEF), el
|   banquillo abre las claves del plan en grande, cada una con «se cumple / no
|   se cumple» guardado en el aparato, y los enlaces de ese partido.
|
| 3.ª ronda (28/12/2026, los tres jueces):
| - Acabado, «Para la semana» da las mismas tres de «Qué tocamos esta semana»
|   (las consignas de `tocar`, en su orden; antes se perdían la del córner y
|   las de relleno), con «▶ Ver el gol» en la que lleva gol y, debajo, los
|   enlaces del partido: plan del próximo, análisis y goles en vídeo.
| - Acabado, el campo pinta todo el partido («Remates · todo el partido») y
|   la columna pasa a «Cómo acabaron» (Cambios con `final`).
| - El marco se desplaza también en tableta: nada del rival queda cortado.
*/

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, LayoutGrid, Radio, SkipForward, Tv, X } from "lucide-react";

import { InfoTip, Segmentos } from "@/components/ui/kit";
import type { Conclusion } from "@/components/sala/Contexto";
import { AvisoNovedad, NombreEquipo, S, type EnlaceJugador, type Novedad } from "@/components/sala/piezas";
import { ID_ROBOS } from "@/components/sala/RobosTramos";
import type { ResumenPartido } from "@/lib/sala/historial";
import { baseDe, fueraDeLoNormal, type AlertaRara } from "@/lib/sala/fuera-de-lo-normal";
import { nombreLista } from "@/lib/sala/liga";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { urlPostDelPartido } from "@/lib/post-partido";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { ORDEN_DOMINIO, enDescanso, nombreEquipoCorto, parteEn, reloj, relojEn, type Alerta, type Cifras, type Consigna, type FichaGol, type Lado, type Partido } from "@/lib/sala/modelo";

/* ------------------------------------------------------------------ */
/*  LAS ÓRDENES: orden corta y una referencia                          */
/* ------------------------------------------------------------------ */

export type Orden = {
  clave: string;
  conclusion: string;
  orden: string;
  cifra?: string;
  base?: string;
  tendencia: boolean;
  /** La orden en 8 palabras como mucho (lo que se lee de lejos). */
  corta: string;
  /** La única referencia de debajo: la conclusión y la cifra que la sostiene. */
  ref: string;
  /** De qué habla («corner», «carril»…): el córner lleva a «Marcas en córner». */
  tema: string;
  /** El gol encajado que sostiene la tarea de semana (su «▶ Ver el gol», como en «Qué tocamos»). */
  gol?: FichaGol;
};

/** El minuto de todas las piezas: el mismo que el marcador («90+5′», no «90+6′»). */
export const minutoSala = (p: Partido, t: number) => Math.min(t, p.ultimo - 0.01);

/** De qué habla (para no decir lo mismo dos veces con palabras distintas). */
export function temaDe(texto: string): string {
  const t = texto.toLowerCase();
  if (/entran por|llega por|último tercio/.test(t)) return "carril";
  if (/presion|ppda/.test(t)) return "presion";
  if (/córner|corner/.test(t)) return "corner";
  if (/pérdidas? en salida|salida/.test(t)) return "salida";
  if (/remates? seguidos|manda|aprieta/.test(t)) return "dominio";
  return t.slice(0, 40);
}

/** «Conclusión (cifra): orden.» → sus tres partes (el formato de `queTocar`). */
function partesConsigna(texto: string): { conclusion: string; orden: string; cifra?: string } | null {
  const limpio = texto.trim().replace(/\.$/, "");
  const i = limpio.lastIndexOf(": ");
  if (i < 0) return null;
  let cabeza = limpio.slice(0, i);
  const orden = limpio.slice(i + 2);
  let cifra: string | undefined;
  const j = cabeza.indexOf(": ");
  if (j >= 0) {
    cifra = cabeza.slice(j + 2);
    cabeza = cabeza.slice(0, j);
  } else {
    const m = cabeza.match(/^(.*?)\s*\(([^()]*)\)$/);
    if (m) {
      cabeza = m[1];
      cifra = m[2];
    }
  }
  return { conclusion: cabeza, orden: orden.replace(/^./, (x) => x.toUpperCase()), cifra };
}

const mayus = (x: string) => x.replace(/^./, (c) => c.toUpperCase());
/** Las frases largas de siempre, ya dichas en corto (juez de marketing: «Atacad la espalda de su lateral derecho»). */
/*
 * 4.ª ronda (los tres jueces): el corte a 8 palabras dejaba «Trabajar el ataque a la espalda» y «Trabajar la
 * recepción del mediapunta a la espalda», sin decir de quién. Las órdenes largas de semana y de juego, en corto
 * y a mano (con su complemento); para las demás, `ordenCorta` corta en una pausa con sentido.
 */
const REESCRIBE: [RegExp, string][] = [
  [/^atacar el espacio a la espalda de /i, "Atacad la espalda de "],
  [/^trabajar el ataque al espacio a la espalda de /i, "Atacar la espalda de "],
  [/^trabajar la recepción del mediapunta a la espalda (del|de su) pivote( rival)?( para girarse)?/i, "Recibir a espaldas del pivote y girarse"],
  [/^trabajar el cierre del centro antes de que salga y los centrales juntos/i, "Cerrar al centrador y centrales juntos"],
  [/^trabajar los apoyos cerca del balón y la vigilancia del rechace/i, "Apoyos cerca del balón y vigilar el rechace"],
  [/^que el pivote dé el pase vertical antes del tercer toque/i, "Pase vertical del pivote antes del tercer toque"],
  [/^trabajar el pase vertical del pivote antes del tercer toque/i, "Trabajar el pase vertical del pivote"],
];
/** Lo que no puede cerrar una orden cortada («… a la espalda de»; «espalda», «antes», «cerca», sin su complemento). */
const COLA = new Set(["de", "a", "la", "el", "en", "vez", "del", "los", "las", "y", "o", "que", "su", "sus", "con", "por", "para", "al", "más", "espalda", "espaldas", "antes", "cerca", "detrás", "delante"]);
/** Donde empieza un complemento: si el corte cae dentro de uno («… a la espalda | de su lateral»), se corta antes de él. */
const ARRANQUE = new Set(["a", "al", "de", "del", "para", "con", "en", "por", "antes", "tras"]);
const palabras = (x: string) => x.trim().split(/\s+/).filter(Boolean);

/** La orden en 8 palabras como mucho: sin paréntesis y cortada por la primera pausa natural. */
export function ordenCorta(texto: string, max = 8): string {
  let x = texto.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim().replace(/\.$/, "");
  for (const [re, por] of REESCRIBE) x = x.replace(re, por);
  if (palabras(x).length <= max) return mayus(x);
  for (const sep of [/\s*[:;—]\s*/, /,\s*/, /\s+y\s+/, /\s+o\s+/]) {
    const m = x.split(sep);
    if (m.length > 1 && palabras(m[0]).length >= 3 && palabras(m[0]).length <= max) return mayus(m[0]);
  }
  const todas = palabras(x);
  let ps = todas.slice(0, max);
  const quita = () => {
    while (ps.length > 3 && COLA.has(ps[ps.length - 1].toLowerCase())) ps.pop();
  };
  quita();
  /* Si lo que sigue es «de/del …», el corte deja un complemento a medias: se corta antes del último que empieza. */
  const sigue = (todas[ps.length] ?? "").toLowerCase();
  if (sigue === "de" || sigue === "del") {
    const i = ps.map((w) => w.toLowerCase()).findLastIndex((w, k) => k >= 3 && ARRANQUE.has(w));
    if (i >= 3) {
      ps = ps.slice(0, i);
      quita();
    }
  }
  return mayus(ps.join(" "));
}

/** La cifra que sostiene la conclusión, sin la base («5 últimos de Opta», «media de…») ni repetir el título. */
function cifraCorta(cifra?: string): string {
  if (!cifra) return "";
  return cifra
    .split(" · ")
    .filter((s) => s && !/últimos? (partidos? )?de opta|^media de|^tendencia$/i.test(s))
    .slice(0, 2)
    .join(" · ");
}

const completa = (o: Omit<Orden, "corta" | "ref" | "tema">, corta?: string): Orden => {
  const c = cifraCorta(o.cifra);
  return { ...o, corta: corta ?? ordenCorta(o.orden), ref: [o.conclusion.replace(/^Posible: /, ""), c].filter(Boolean).join(" · "), tema: temaDe(o.conclusion) };
};

/**
 * Los avisos que piden algo al banquillo en juego (los mismos verbos que
 * `queTocar`); los demás avisos cuentan, pero no mandan, y no entran.
 */
function ordenDeAviso(p: Partido, a: Alerta): string | null {
  if (!p.nuestro || a.tono !== "aviso") return null;
  const yo = p.nuestro;
  const el: Lado = yo === "L" ? "V" : "L";
  /* 28/12/2026: la racha va dentro de `manda-` (una sola orden, ORDEN_DOMINIO de lib/sala/modelo). */
  if (a.clave === `manda-${el}`) return mayus(ORDEN_DOMINIO.riv);
  if (a.clave === `carril-${el}`) {
    const lado = /nuestra izquierda/.test(a.texto) ? "izquierdo" : /nuestra derecha/.test(a.texto) ? "derecho" : "";
    return lado ? `Ayuda del interior a nuestro lateral ${lado}` : "Cerrar el pasillo central, pivotes más juntos";
  }
  if (a.clave === `ppda-baja-${yo}`) return "Adelantar la primera línea y juntar el bloque";
  return null;
}

/**
 * Acabado el partido, lo de «Qué tocar» dicho como trabajo de semana (juez de análisis).
 * 3.ª ronda (28/12/2026, los tres jueces): nunca devuelve null. Antes se perdían la del córner (iba por
 * `c.gol` y buscaba «Trabajar» con mayúscula en un texto que dice «trabajar») y las de relleno (`resto-…`),
 * así que el banquillo daba una y «Qué tocamos esta semana» tres. Primero las claves conocidas (el córner,
 * antes que el gol); si no, la orden de la propia consigna.
 */
function ordenDeSemana(c: Consigna, orden: string): string {
  if (/^carril-/.test(c.clave)) {
    const lado = /lateral izquierdo/i.test(orden) ? "izquierdo" : /lateral derecho/i.test(orden) ? "derecho" : "";
    return lado ? `Trabajar las ayudas al lateral ${lado}` : "Trabajar el cierre del pasillo central";
  }
  if (c.clave === "tocar-salida") return "Trabajar la salida cuando nos aprietan";
  if (/^ppda-baja-/.test(c.clave)) return "Trabajar la presión de la primera línea";
  if (c.clave === "tocar-corner") return "Revisar las marcas y el primer palo";
  if (c.clave === "tocar-ataque") return "Trabajar el remate: pase atrás y segundo palo";
  return mayus(orden);
}

/**
 * Las tres partes de una consigna de «Qué tocar» sin volver a adivinarlas cuando vienen dadas (`partes`, el
 * relleno de SalaPartido); la de un gol encajado («Encajamos el 63′… . Trabajar X.»), por su «trabajar»
 * (sin distinguir mayúsculas); el resto, «Conclusión (cifra): orden.».
 */
function partesDe(c: Consigna): { conclusion: string; orden: string; cifra?: string } | null {
  if (c.partes) return { ...c.partes, orden: mayus(c.partes.orden) };
  const g = c.texto.trim().replace(/\.$/, "").match(/^(.*?)\.\s+(trabajar .+)$/i);
  if (g) return { conclusion: g[1], orden: mayus(g[2]) };
  return partesConsigna(c.texto);
}

/**
 * Tres como mucho y sin repetir tema. En directo: primero el aviso vigente
 * (manda, carril, presión), luego lo que el cruce con el plan, los
 * duelos y la tendencia dan por corregir en todo el partido y, si aún falta,
 * «Qué tocar». Acabado (`semana`): sólo órdenes de semana.
 */
export function ordenesBanquillo(p: Partido, alertas: Alerta[], tocar: Consigna[], mirada: Conclusion[], baseTocar: string, semana = false): Orden[] {
  const out: Orden[] = [];
  const temas = new Set<string>();
  const claves = new Set<string>();
  const pon = (o: Orden, mismoTema = false) => {
    if (out.length >= 3 || claves.has(o.clave) || (!mismoTema && temas.has(o.tema))) return;
    temas.add(o.tema);
    claves.add(o.clave);
    out.push(o);
  };
  /*
   * 3.ª ronda (28/12/2026, los tres jueces): acabado, las mismas tres de «Qué tocamos esta semana», en su
   * orden y sin volver a filtrar por tema (esa lista ya viene sin repetir). Sólo si no hay ninguna, las
   * «a corregir» de En una mirada.
   */
  if (semana) {
    for (const c of tocar) {
      const x = partesDe(c);
      if (!x) continue;
      const orden = ordenDeSemana(c, x.orden);
      pon(completa({ clave: c.clave, ...x, orden, base: baseTocar, tendencia: !!c.poca, gol: c.gol }, ordenCorta(orden)), true);
    }
    if (!out.length)
      mirada
        .filter((c) => c.tono === "mal" && !c.poca && c.orden)
        .forEach((c, i) => pon(completa({ clave: `mirada-${i}`, conclusion: c.texto, orden: mayus(c.orden ?? ""), cifra: c.detalle, base: c.base, tendencia: false })));
    return out;
  }
  /* En juego, como estaba: el aviso vigente, luego En una mirada y luego «Qué tocar» (sin los goles encajados, que son de semana). */
  for (const a of alertas) {
    const orden = ordenDeAviso(p, a);
    if (orden) pon(completa({ clave: a.clave, conclusion: a.titulo, orden, cifra: a.texto, base: a.ventana, tendencia: !!a.tendencia || /tendencia/.test(a.texto) }));
  }
  mirada
    .filter((c) => c.tono === "mal" && !c.poca && c.orden)
    .forEach((c, i) => pon(completa({ clave: `mirada-${i}`, conclusion: c.texto, orden: mayus(c.orden ?? ""), cifra: c.detalle, base: c.base, tendencia: false })));
  for (const c of tocar) {
    if (c.gol) continue;
    const x = partesDe(c);
    if (x) pon(completa({ clave: c.clave, ...x, base: baseTocar, tendencia: !!c.poca }));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  QUÉ VISTA: el banquillo o todo el análisis                         */
/* ------------------------------------------------------------------ */

const enCampo = (el: EventTarget | null) => !!(el as HTMLElement | null)?.closest?.("input, select, textarea, [contenteditable='true']");

/**
 * La vista de la sala: el banquillo por defecto con el partido en juego (o el
 * día de partido del Castilla, ya jugándose); ?tv=1 o ?vista=banquillo lo
 * abren siempre; B lo alterna y T abre el descanso. El descanso se abre solo
 * al llegar (estado de Opta o el añadido de la 1.ª parte) una vez por partido:
 * si se cierra, no vuelve (se recuerda en el aparato). Si se abrió solo, se
 * cierra solo al empezar la 2.ª parte y vuelve al banquillo; si lo abrió el
 * usuario, el descanso avisa (`segundaEmpezada`).
 */
export function useVistaSala({ partido, t, activo, enDirecto, hoyEnJuego = false }: { partido: Partido | null; t: number; activo: boolean; enDirecto: boolean; hoyEnJuego?: boolean }) {
  const partidoId = partido?.id ?? "";
  /* Sólo en el directo que se sigue (no al repasar un descanso ya pasado). */
  const descansoAhora = !!partido && enDirecto && enDescanso(partido, t);
  /* La 2.ª parte ya en juego en el directo (para cerrar o avisar). */
  const segundaAhora = !!partido && enDirecto && !descansoAhora && parteEn(partido, t) >= 2;
  const [eleccion, setEleccion] = useState<"banquillo" | "todo" | null>(null);
  const [descanso, setDescanso] = useState<null | "solo" | "usuario">(null);
  /* Abierto (por el usuario) mientras era el descanso: al empezar la 2.ª parte, el aviso. */
  const [vioDescanso, setVioDescanso] = useState(false);
  /* Lo pedido en el enlace, una vez (tras montar: el servidor no conoce la URL). */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("vista") === "banquillo" || q.get("tv") === "1") void Promise.resolve().then(() => setEleccion("banquillo"));
  }, []);
  const porDefecto = enDirecto || hoyEnJuego;
  const banquillo = activo && (eleccion ? eleccion === "banquillo" : porDefecto);
  const alterna = useCallback(() => setEleccion(banquillo ? "todo" : "banquillo"), [banquillo]);
  const clave = partidoId ? `sala-descanso-cerrado:${partidoId}` : "";
  const recuerdaCerrado = useCallback(() => {
    try {
      if (clave) localStorage.setItem(clave, "1");
    } catch {
      /* sin almacenamiento: se cierra igual */
    }
  }, [clave]);
  const cierraDescanso = useCallback(() => {
    setDescanso(null);
    setVioDescanso(false);
    recuerdaCerrado();
  }, [recuerdaCerrado]);
  /* «Volver» del aviso de la 2.ª parte: cierra y deja el banquillo. */
  const vuelveAlBanquillo = useCallback(() => {
    cierraDescanso();
    setEleccion("banquillo");
  }, [cierraDescanso]);
  /* El descanso, solo, una vez por partido. */
  useEffect(() => {
    if (!activo || !descansoAhora || !clave) return;
    let cerrado = false;
    try {
      cerrado = localStorage.getItem(clave) === "1";
    } catch {
      /* nada */
    }
    if (!cerrado) void Promise.resolve().then(() => setDescanso((d) => d ?? "solo"));
  }, [activo, descansoAhora, clave]);
  useEffect(() => {
    if (descanso && descansoAhora) void Promise.resolve().then(() => setVioDescanso(true));
  }, [descanso, descansoAhora]);
  /* Empezada la 2.ª parte: si se abrió solo, se cierra solo y vuelve al banquillo. */
  useEffect(() => {
    if (descanso !== "solo" || !segundaAhora) return;
    void Promise.resolve().then(() => {
      setDescanso(null);
      setVioDescanso(false);
      setEleccion("banquillo");
      recuerdaCerrado();
    });
  }, [descanso, segundaAhora, recuerdaCerrado]);
  /* B y T (el resto de teclas son de la sala). */
  useEffect(() => {
    if (!activo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || enCampo(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        setEleccion((x) => ((x ? x === "banquillo" : porDefecto) ? "todo" : "banquillo"));
      } else if (k === "t") {
        e.preventDefault();
        setDescanso((d) => (d ? null : "usuario"));
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [activo, porDefecto]);
  /*
   * Con el banquillo abierto (y sin el descanso encima), las flechas y el espacio no son de la sala: antes una
   * pulsación paraba el directo sin que se viera (juez de fútbol). Se atienden antes y no siguen.
   */
  const abiertoBanquillo = banquillo && !descanso;
  useEffect(() => {
    if (!abiertoBanquillo) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || enCampo(e.target)) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.code !== "Space") return;
      e.stopImmediatePropagation();
      /* En un botón, el espacio sigue siendo del botón. */
      if (!(e.target as HTMLElement | null)?.closest?.("button, a")) e.preventDefault();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [abiertoBanquillo]);
  const abierto = activo && !!descanso;
  return {
    banquillo,
    alterna,
    descanso: abierto,
    abreDescanso: () => setDescanso("usuario"),
    cierraDescanso,
    /** Abierto por el usuario en el descanso y ya en juego la 2.ª parte: «Ha empezado la 2.ª parte · Volver». */
    segundaEmpezada: abierto && descanso === "usuario" && vioDescanso && segundaAhora,
    vuelveAlBanquillo,
  };
}

/** El botón de la cabecera de la sala. */
export function BotonBanquillo({ activo, onClick }: { activo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title="Vista de banquillo (B)"
      className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold"
      style={{ border: `1px solid ${activo ? "rgba(233,196,106,0.8)" : S.borde}`, color: activo ? S.texto : S.suave, background: activo ? "rgba(233,196,106,0.16)" : "transparent" }}
    >
      <Tv size={14} aria-hidden /> Banquillo
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  LAS ALERTAS: lo que se sale de lo normal (30/12/2026)              */
/* ------------------------------------------------------------------ */

const dos = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uno = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Las que se ven de cada lado antes de «Ver N más» (caben en una tableta de 1024 × 768 sin desplazar la página). */
const A_LA_VISTA = 6;

type FiltroAlertas = "todo" | "equipo" | "jugador";

/** Una alerta: quién y desde cuándo, el titular con cuánto se desvía, las cifras contra su referencia y dónde verlo. */
function TarjetaAlerta({ a, p, enlace, onIr, conVideo }: { a: AlertaRara; p: Partido; enlace?: EnlaceJugador; onIr?: (bloque: string) => void; conVideo: boolean }) {
  const color = a.tono === "favor" ? S.favor : a.tono === "aviso" ? S.aviso : S.info;
  const muy = a.fuerza >= 4;
  const ficha = a.ambito === "jugador" && a.jugador ? enlace?.(a.lado, a.jugador)?.ficha : undefined;
  const ancla = a.bloque === "sala-robos" ? ID_ROBOS : a.bloque;
  /* El vídeo, donde lo hay: los goles del equipo en las alertas de remate y de eficacia. */
  const golesEquipo = conVideo && p.fecha && /-(tiros|xg|toquesArea)$|^sala-(eficaz|xg)-/.test(a.clave) && p.eventos.some((e) => e.lado === a.lado && e.tipo === "Goal");
  const enlaceCls = "inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap font-semibold underline decoration-dotted underline-offset-2 pointer-coarse:min-h-[44px]";
  return (
    <li className="min-w-0 rounded-2xl px-3.5 py-[0.8vh]" style={{ background: `${color}14`, borderLeft: `${muy ? 6 : 4}px solid ${color}` }} title={`Fuerza ${uno(a.fuerza)}: desviaciones típicas sobre lo esperado (desde 2 se alerta; desde 4, muy raro)`}>
      <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-[clamp(11px,0.6vw+0.3vh,16px)] font-bold uppercase tracking-[0.1em]" style={{ color: S.tenue }}>
        <span className="min-w-0 truncate" style={{ color: S.suave }}>{a.ambito === "jugador" ? a.quien : a.ambito === "sala" ? "Aviso de la sala" : "Equipo"}</span>
        {a.desde && <span className="font-mono normal-case tracking-normal tabular-nums">{a.desde === "inicio" ? "desde el inicio" : `desde el ${a.desde}`}</span>}
        {a.poca && <span className="normal-case tracking-normal">· tendencia</span>}
        {muy && <span style={{ color }}>· muy raro</span>}
      </p>
      <p className="mt-0.5 flex min-w-0 items-baseline justify-between gap-2">
        <span className="min-w-0 text-[clamp(16px,1.05vw+0.5vh,30px)] font-bold leading-tight [overflow-wrap:anywhere]" style={{ color: S.texto }}>{a.titulo}</span>
        {a.desvio && <span className="shrink-0 font-mono text-[clamp(14px,0.9vw+0.4vh,26px)] font-black tabular-nums" style={{ color }}>{a.desvio}</span>}
      </p>
      <p className="mt-0.5 text-[clamp(12px,0.65vw+0.35vh,19px)] leading-snug [overflow-wrap:anywhere] md:line-clamp-2" style={{ color: S.tenue }}>{a.cifra}</p>
      <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 text-[clamp(12px,0.65vw+0.35vh,18px)]">
        {onIr && (
          <button type="button" onClick={() => onIr(ancla)} className={enlaceCls} style={{ color: S.oro }} title="Cierra el banquillo y lleva a ese bloque de la sala">
            Verlo en la sala <ArrowUpRight size={14} aria-hidden />
          </button>
        )}
        {ficha && (
          <Link href={ficha} className={enlaceCls} style={{ color: S.oro }}>
            Su ficha <ArrowUpRight size={14} aria-hidden />
          </Link>
        )}
        {golesEquipo && (
          <BotonGolesEnVideo equipo={(a.lado === "L" ? p.local : p.visitante).nombre} lado="favor" partido={p.id} fecha={p.fecha.slice(0, 10)} className={enlaceCls} title="Los goles del partido en vídeo">
            <span style={{ color: S.oro }}>▶ Sus goles</span>
          </BotonGolesEnVideo>
        )}
      </p>
    </li>
  );
}

/** Un lado (nosotros o el rival): su escudo, cuántas alertas y contra cuántos partidos, y la lista por fuerza. */
function ColumnaAlertas({ p, l, rotulo, lista, base, cargando, final, ...resto }: { p: Partido; l: Lado; rotulo: string; lista: AlertaRara[]; base: number; cargando: boolean; final: boolean; enlace?: EnlaceJugador; onIr?: (bloque: string) => void; conVideo: boolean }) {
  const [todas, setTodas] = useState(false);
  const vistas = todas ? lista : lista.slice(0, A_LA_VISTA);
  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-2xl p-3" style={{ background: S.panel, border: `1px solid ${S.borde}` }} aria-label={`Alertas: ${rotulo}`}>
      <h2 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[clamp(13px,0.85vw+0.35vh,20px)] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
        <span>{rotulo}</span>
        <NombreEquipo p={p} l={l} lado={18} className="normal-case tracking-normal" />
        <span className="font-mono normal-case tracking-normal tabular-nums" style={{ color: S.tenue }}>
          · {lista.length} {lista.length === 1 ? "alerta" : "alertas"}
        </span>
        <span className="w-full text-[clamp(11px,0.6vw+0.3vh,15px)] font-semibold normal-case tracking-normal" style={{ color: S.tenue }}>
          {base ? `frente a sus ${base} últimos partidos${final ? "" : ", llevado al minuto"}` : cargando ? "cargando sus últimos partidos…" : "sin partidos previos: sólo los avisos de la sala"}
        </span>
      </h2>
      {lista.length === 0 ? (
        <p className="mt-2 text-[clamp(14px,0.8vw+0.4vh,20px)]" style={{ color: S.tenue }}>
          {cargando ? "Cargando…" : final ? "Nada se salió de lo normal." : "Nada se sale de lo normal por ahora."}
        </p>
      ) : (
        <ol className="mt-[0.8vh] grid min-h-0 content-start gap-[0.8vh] md:overflow-y-auto md:pr-1">
          {vistas.map((a) => (
            <TarjetaAlerta key={a.clave} a={a} p={p} {...resto} />
          ))}
          {lista.length > A_LA_VISTA && (
            <li>
              <button type="button" onClick={() => setTodas((x) => !x)} className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[clamp(13px,0.75vw+0.3vh,18px)] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
                {todas ? "Ver menos" : `Ver ${lista.length - A_LA_VISTA} más`}
              </button>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  EL DÍA DE PARTIDO DEL CASTILLA                                     */
/* ------------------------------------------------------------------ */

/** El partido de hoy del Castilla (del calendario, como la tarjeta «Hoy» de la sala) y su plan. */
export type HoyBanquillo = {
  dia: string;
  rival: string;
  hora?: string | null;
  casa: boolean;
  jornada?: string | number | null;
  enJuego: boolean;
  /** El ID del rival en la hoja (del plan de partido), si lo hay. */
  planId?: string;
  claves: string[];
};

type Cumple = "si" | "no" | null;

/** Las claves del plan en grande, cada una con «se cumple / no se cumple» de un toque, guardado en el aparato por partido. */
function HoyCastilla({ hoy }: { hoy: HoyBanquillo }) {
  const clave = `sala-hoy-plan:${hoy.dia}:${hoy.rival}`;
  const [marca, setMarca] = useState<Cumple[]>([]);
  useEffect(() => {
    let leido: Cumple[] = [];
    try {
      const v = JSON.parse(localStorage.getItem(clave) ?? "[]");
      if (Array.isArray(v)) leido = v.map((x) => (x === "si" || x === "no" ? x : null));
    } catch {
      /* sin almacenamiento o dañado: vacío */
    }
    void Promise.resolve().then(() => setMarca(leido));
  }, [clave]);
  const pon = (i: number, v: Cumple) =>
    setMarca((m) => {
      const n = [...m];
      while (n.length <= i) n.push(null);
      n[i] = n[i] === v ? null : v;
      try {
        localStorage.setItem(clave, JSON.stringify(n));
      } catch {
        /* se ve igual, aunque no se guarde */
      }
      return n;
    });
  const eq = encodeURIComponent(hoy.rival);
  const corto = nombreLista(hoy.rival);
  const enlaces = [
    hoy.planId ? { href: `/match-preparation?rival=${encodeURIComponent(hoy.planId)}`, texto: "Plan de partido" } : null,
    { href: `/scout-rival-abp?equipo=${eq}`, texto: `ABP de ${corto}` },
    hoy.planId ? { href: `/abp-pizarra?rival=${encodeURIComponent(hoy.planId)}`, texto: "Marcas en córner" } : null,
    { href: `/duelos?equipo=${eq}`, texto: "Duelos" },
    { href: urlGolesDelEquipo(hoy.rival), texto: `Goles de ${corto}` },
  ].filter((x): x is { href: string; texto: string } => x !== null);
  const toque = (activo: boolean, color: string) => ({ border: `2px solid ${activo ? color : S.borde}`, background: activo ? `${color}2E` : "transparent", color: activo ? S.texto : S.suave });
  return (
    /* 02/01/2027 (el analista: en el iPad los enlaces salían como píldoras gigantes): sin claves del plan, la fila que estira no existe; y los enlaces nunca se estiran. */
    <div className={`grid min-h-0 min-w-0 content-start gap-[1.4vh] md:flex-1 ${hoy.claves.length > 0 ? "md:grid-rows-[minmax(0,1fr)_auto]" : ""}`}>
      {hoy.claves.length > 0 && (
        <section className="flex min-h-0 min-w-0 flex-col rounded-2xl p-3 sm:p-4" style={{ background: S.panel, border: `1px solid ${S.borde}` }} aria-label="Las claves del plan">
          <h2 className="flex items-center gap-1.5 text-[clamp(13px,0.85vw+0.35vh,20px)] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
            Las claves del plan
            <InfoTip etiqueta="Cómo se usan las claves">
              Las claves del plan de partido de este rival (hoja de rivales: «Claves del partido» o, si no, el plan). Un toque en «Se cumple» o «No se cumple» la marca; otro toque la quita. Se guarda en este aparato, para este partido, y sirve para el descanso. Opta publica el detalle de la 1.ª RFEF al acabar, así que hoy no hay cifras en juego.
            </InfoTip>
          </h2>
          <ol className="mt-[1vh] grid min-h-0 gap-[1.2vh] md:overflow-y-auto">
            {hoy.claves.map((c, i) => {
              const m = marca[i] ?? null;
              return (
                <li key={i} className="min-w-0 rounded-2xl px-4 py-[1.2vh]" style={{ background: "rgba(233,196,106,0.06)", borderLeft: `5px solid ${m === "si" ? S.favor : m === "no" ? S.aviso : S.oro}` }}>
                  <p className="text-[clamp(20px,1.5vw+0.8vh,40px)] font-bold leading-tight [overflow-wrap:anywhere]">
                    <span className="mr-2 tabular-nums" style={{ color: S.oro }}>{i + 1}</span>
                    {c}
                  </p>
                  <div className="mt-[0.8vh] flex flex-wrap gap-2" role="group" aria-label={`¿Se cumple la clave ${i + 1}?`}>
                    <button type="button" onClick={() => pon(i, "si")} aria-pressed={m === "si"} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[clamp(14px,0.8vw+0.4vh,20px)] font-bold" style={toque(m === "si", S.favor)}>
                      <Check size={16} aria-hidden /> Se cumple
                    </button>
                    <button type="button" onClick={() => pon(i, "no")} aria-pressed={m === "no"} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[clamp(14px,0.8vw+0.4vh,20px)] font-bold" style={toque(m === "no", S.aviso)}>
                      <X size={16} aria-hidden /> No se cumple
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <nav aria-label="Para el partido de hoy" className="flex h-fit min-w-0 flex-wrap content-start items-start gap-2 self-start">
        {enlaces.map((x) => (
          <Link key={x.href} href={x.href} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[clamp(14px,0.8vw+0.4vh,20px)] font-semibold" style={{ border: "1px solid rgba(233,196,106,0.55)", color: S.texto, background: "rgba(233,196,106,0.1)" }}>
            <ArrowUpRight size={16} aria-hidden style={{ color: S.oro }} /> {x.texto}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA VISTA                                                           */
/* ------------------------------------------------------------------ */

const fechaCorta = (f?: string) => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "") : "");

export function Banquillo({
  p,
  t,
  c,
  enDirecto,
  siguiendo = true,
  onDirecto,
  esUltimo = false,
  hoy,
  rivalId,
  enlacesSemana = false,
  planProximo,
  titular,
  alertas,
  tocar,
  mirada,
  ventanaTocar,
  enlace,
  onCierra,
  onDescanso,
  estadoDato,
  novedad,
  onNovedad,
  previos,
  equiposOpta,
  onIr,
}: {
  p: Partido;
  t: number;
  c: { L: Cifras; V: Cifras };
  enDirecto: boolean;
  /** Si se sigue el directo (las flechas o la barra lo paran): parado, la cabecera no parece en directo. */
  siguiendo?: boolean;
  /** Volver al directo (el botón «Al directo»). */
  onDirecto?: () => void;
  /** Acabado y es el último partido del equipo: «Último partido · 20 dic» (si no, «Final · 20 dic»). */
  esUltimo?: boolean;
  /** El día de partido del Castilla sin datos de Opta en juego: las claves del plan y los enlaces de hoy. */
  hoy?: HoyBanquillo | null;
  /** El ID del rival en la hoja (para «Marcas en córner» en la orden del córner). */
  rivalId?: string;
  /** 3.ª ronda (28/12/2026, análisis): acabado, la fila de enlaces bajo «Para la semana» (sólo partidos del Castilla). */
  enlacesSemana?: boolean;
  /** La fila del plan con la fecha siguiente a este partido (la misma de «Plan del próximo partido» de la sala). */
  planProximo?: { id: string; equipo: string } | null;
  /** 4.ª ronda (marketing): el titular de la sala («Castilla ganó 3-1 y lo merece · xG…»), bajo el marcador cuando acaba. */
  titular?: string;
  alertas: Alerta[];
  tocar: Consigna[];
  mirada: Conclusion[];
  /** El tramo del que sale «Qué tocar» si se ha elegido uno (si no, 1.ª parte en el descanso o todo el partido). */
  ventanaTocar?: string;
  enlace?: EnlaceJugador;
  onCierra: () => void;
  onDescanso: () => void;
  /** La pastilla del estado del dato de la sala (leído hace…, sin conexión…), si la hay. */
  estadoDato?: ReactNode;
  /** Lo nuevo del directo (gol, roja, aviso), el mismo de la barra de la sala; SalaPartido lo quita a los 10 s. */
  novedad?: Novedad | null;
  /** Ir al bloque de la novedad (cierra el banquillo: el bloque está en todo el análisis). */
  onNovedad?: (n: Novedad) => void;
  /** 30/12/2026: los resúmenes de los últimos partidos de los dos (usePrevios); null mientras se cargan. */
  previos?: ResumenPartido[] | null;
  /** Los nombres de Opta de cada lado (los de los resúmenes). */
  equiposOpta?: Record<Lado, string>;
  /** Ir a un bloque de la sala (cierra el banquillo). */
  onIr?: (bloque: string) => void;
}) {
  /* Un solo minuto para el marcador, las alertas y las órdenes. */
  const tm = minutoSala(p, t);
  const descanso = enDescanso(p, tm);
  const parte = parteEn(p, tm);
  const final = p.acabado && t >= p.ultimo - 0.01;
  const vivo = enDirecto && siguiendo;
  const fecha = fechaCorta(p.fecha);
  const estado = final ? `${esUltimo ? "Último partido" : "Final"}${fecha ? ` · ${fecha}` : ""}` : enDirecto && !siguiendo ? `Parado en el ${relojEn(p, tm)}` : `${descanso ? "Descanso" : parte >= 2 ? "2.ª parte" : "1.ª parte"}${p.acabado && fecha ? ` · ${fecha}` : ""}`;
  const ordenes = useMemo(() => ordenesBanquillo(p, alertas, tocar, mirada, ventanaTocar ?? (descanso ? "1.ª parte" : `hasta el ${relojEn(p, tm)}`), final), [p, alertas, tocar, mirada, ventanaTocar, descanso, tm, final]);
  /* 30/12/2026 (el analista): lo que se sale de lo normal, frente a sus últimos partidos y a lo que concede el otro. */
  const eqL = equiposOpta?.L ?? p.local.nombre, eqV = equiposOpta?.V ?? p.visitante.nombre;
  const equipos = useMemo(() => ({ L: eqL, V: eqV }), [eqL, eqV]);
  const rarezas = useMemo(() => fueraDeLoNormal(p, tm, { equipos, previos: previos ?? [], sala: alertas, final }), [p, tm, equipos, previos, alertas, final]);
  const base = useMemo(() => baseDe({ equipos, previos: previos ?? [] }), [equipos, previos]);
  const [filtro, setFiltro] = useState<FiltroAlertas>("todo");
  const pasa = (a: AlertaRara) => filtro === "todo" || (filtro === "jugador" ? a.ambito === "jugador" : a.ambito !== "jugador");
  const ladoA: Lado = p.nuestro ?? "L";
  const ladoB: Lado = ladoA === "L" ? "V" : "L";
  const corner = final ? (planProximo?.id ? { id: planProximo.id, texto: `Marcas en córner${planProximo.equipo ? `: ${nombreEquipoCorto(planProximo.equipo)}` : ""}` } : null) : rivalId ? { id: rivalId, texto: "Marcas en córner" } : null;
  /*
   * 3.ª ronda (28/12/2026, análisis): acabado, bajo «Para la semana», los enlaces del partido con el rival
   * ya elegido (los mismos de la fila de la sala): el plan del próximo, el análisis de éste y sus goles.
   */
  const enlacesFinal = useMemo(() => {
    if (!final || !enlacesSemana || !p.nuestro) return [];
    const rival = (p.nuestro === "L" ? p.visitante : p.local).nombre;
    return [
      planProximo ? { href: `/match-preparation?rival=${encodeURIComponent(planProximo.id)}`, texto: `Plan del próximo partido${planProximo.equipo ? `: ${nombreEquipoCorto(planProximo.equipo)}` : ""}` } : null,
      p.fecha ? { href: urlPostDelPartido(p.fecha, rival), texto: "Análisis del partido" } : null,
      { href: urlGolesDelEquipo(rival), texto: `Goles de ${nombreLista(rival)} en vídeo` },
    ].filter((x): x is { href: string; texto: string } => x !== null);
  }, [final, enlacesSemana, p, planProximo]);
  /* El día de partido del Castilla se abre en lo de hoy; el último partido, a un toque. */
  const [verUltimo, setVerUltimo] = useState(false);
  const deHoy = !!hoy && !verUltimo;
  /* Sin desplazar: la página de debajo no se mueve mientras está abierto. */
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const boton = "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 sm:px-4 text-[clamp(13px,0.8vw+0.3vh,19px)] font-semibold";
  const cerrar = (
    <button type="button" onClick={onCierra} className={boton} style={{ border: `1px solid ${S.borde}`, color: S.texto, background: "rgba(255,255,255,0.05)" }} title="Volver a todo el análisis (B)">
      <LayoutGrid size={16} aria-hidden /> <span className="sm:hidden">Análisis</span>
      <span className="hidden sm:inline">Todo el análisis</span>
      <X size={16} aria-hidden className="sm:hidden" />
    </button>
  );
  const marcoClase = "siempre-oscuro fixed inset-0 z-[70] flex flex-col gap-[1.2vh] overflow-y-auto p-[1.2vh] sm:px-[1.4vw]";
  const marcoEstilo = { background: `radial-gradient(1200px 600px at 50% -10%, rgba(30,70,150,0.35), transparent), ${S.fondo}`, color: S.texto };

  if (deHoy && hoy) {
    const corto = nombreLista(hoy.rival);
    return (
      <div className={marcoClase} style={marcoEstilo} role="dialog" aria-modal="true" aria-label="Vista de banquillo: el partido de hoy">
        <header className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-[2vw] gap-y-1 rounded-2xl px-4 py-[0.8vh]" style={{ background: S.panel, border: `1px solid ${hoy.enJuego ? "rgba(255,90,120,0.6)" : S.borde}` }}>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 text-[clamp(11px,0.65vw+0.3vh,16px)] font-bold uppercase tracking-[0.12em]" style={{ color: hoy.enJuego ? "#FF6B86" : S.oro }}>
              {hoy.enJuego && <Radio size={14} className="sala-latido" aria-hidden />}
              {hoy.enJuego ? "Jugándose ahora" : "Día de partido"}
              {hoy.jornada ? <span style={{ color: S.tenue }}>· jornada {hoy.jornada}</span> : null}
            </p>
            <h1 className="text-[clamp(20px,1.5vw+0.7vh,38px)] font-bold leading-tight [overflow-wrap:anywhere]">
              Hoy: {hoy.casa ? "Castilla" : corto} – {hoy.casa ? corto : "Castilla"}
              {hoy.hora ? `, ${hoy.hora}` : ""}
            </h1>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setVerUltimo(true)} className={boton} style={{ border: `1px solid ${S.borde}`, color: S.suave }} title="El último partido con acciones de Opta">
              Último partido{fecha ? ` · ${fecha}` : ""}
            </button>
            {cerrar}
          </div>
        </header>
        <HoyCastilla hoy={hoy} />
      </div>
    );
  }

  return (
    <div className={marcoClase} style={marcoEstilo} role="dialog" aria-modal="true" aria-label="Vista de banquillo">
      {/* MARCADOR Y RELOJ, compactos. */}
      <header className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-[2vw] gap-y-1 rounded-2xl px-4 py-[0.8vh]" style={{ background: S.panel, border: `1px solid ${S.borde}` }}>
        <div className="flex min-w-0 items-center gap-3 text-[clamp(18px,1.3vw+0.6vh,34px)] font-bold">
          <NombreEquipo p={p} l="L" lado={30} className="flex-row-reverse" />
          <span className="whitespace-nowrap font-mono text-[clamp(26px,2.2vw+0.8vh,56px)] font-black tabular-nums" aria-label="Resultado">
            {c.L.goles}-{c.V.goles}
          </span>
          <NombreEquipo p={p} l="V" lado={30} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[clamp(22px,1.8vw+0.6vh,46px)] font-black tabular-nums" aria-label="Minuto">{relojEn(p, tm)}</span>
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[clamp(12px,0.75vw+0.3vh,18px)] font-bold uppercase tracking-[0.1em]" style={{ color: vivo ? "#FF6B86" : enDirecto ? S.aviso : S.suave, border: `1px solid ${vivo ? "rgba(255,80,110,0.5)" : enDirecto ? "rgba(255,138,61,0.55)" : S.borde}` }}>
            {vivo && <Radio size={14} className="sala-latido" aria-hidden />}
            {estado}
          </span>
          {enDirecto && !siguiendo && onDirecto && (
            <button type="button" onClick={onDirecto} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[clamp(13px,0.8vw+0.3vh,19px)] font-bold" style={{ background: "rgba(255,60,90,0.18)", color: "#FF6B86", border: "1px solid rgba(255,80,110,0.5)" }} title="Volver al directo (D)">
              <SkipForward size={16} aria-hidden /> Al directo
            </button>
          )}
        </div>
        {/* 4.ª ronda (marketing): acabado, el titular («Castilla ganó 3-1 y lo merece · xG…») a la vista, también a 390 px. */}
        {final && titular ? (
          <p className="order-last w-full text-[clamp(14px,0.9vw+0.4vh,22px)] font-semibold leading-snug md:order-none md:w-auto" style={{ color: S.suave }}>
            {titular}
          </p>
        ) : (
          <span className="hidden whitespace-nowrap text-[clamp(13px,0.8vw+0.3vh,20px)] md:inline" style={{ color: S.tenue }}>
            xG {dos(c.L.xg)} – {dos(c.V.xg)} · remates {c.L.tiros} – {c.V.tiros}
          </span>
        )}
        {estadoDato}
        {novedad && (
          <AvisoNovedad
            n={novedad}
            onIr={
              onNovedad
                ? (n) => {
                    onCierra();
                    onNovedad(n);
                  }
                : undefined
            }
          />
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {hoy && (
            <button type="button" onClick={() => setVerUltimo(false)} className={boton} style={{ border: "1px solid rgba(233,196,106,0.6)", color: S.oro }}>
              Hoy: {nombreLista(hoy.rival)}
            </button>
          )}
          <button type="button" onClick={onDescanso} className={boton} style={{ border: `1px solid rgba(233,196,106,0.6)`, color: S.oro }} title={final ? "Resumen del partido para la tele (T)" : "Modo descanso para la tele (T)"}>
            {/* 4.ª ronda (marketing, 390 px): rótulos cortos para que los botones quepan en una fila. */}
            <Tv size={16} aria-hidden /> {final ? (
              <>
                <span className="sm:hidden">Tele</span>
                <span className="hidden sm:inline">Resumen en la tele</span>
              </>
            ) : (
              "Descanso"
            )}
          </button>
          {cerrar}
        </div>
      </header>

      {/*
        30/12/2026 (el analista): el banquillo es un panel de alertas de lo que se sale de lo normal. Desde md, dos
        columnas (nosotros | rival; sin el Castilla, local | visitante), cada una con su lista por fuerza y su propio
        desplazamiento; a 390 px, una debajo de otra. Debajo, en una fila, las órdenes (o «Para la semana»).
      */}
      <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-1.5 text-[clamp(13px,0.85vw+0.35vh,20px)] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
          {final ? "Lo que se salió de lo normal" : "Lo que se sale de lo normal"}
          <InfoTip etiqueta="Cómo se calculan las alertas">
            Cada cifra de hoy (hasta el minuto que se ve; acabado, el partido entero) contra lo que se sabía antes: la media de sus 5 últimos partidos y lo que suele conceder el otro en los suyos, llevadas al minuto; y cada jugador contra su ritmo por 90′ en esos partidos (con 20′ o más en cada uno, 2 partidos y 150′ como mínimo; hoy, 20′ jugados). Se alerta desde 2 desviaciones típicas (2,2 en el jugador), con una diferencia mínima en su unidad y 1,35 veces la media (1,5 en el jugador); desde 4, «muy raro». Las líneas, desde 5 m y el 30′. «Desde el 35′» = desde ahí se mantiene. Arriba, lo más raro; de lo que cuenta lo mismo (remates, xG y toques en el área), sólo la más fuerte. También entran los avisos de la sala (quién manda, merece más, por dónde llega…). Verde, bueno para nosotros; naranja, malo; azul, ni bueno ni malo.
          </InfoTip>
        </h2>
        <Segmentos<FiltroAlertas>
          valor={filtro}
          onCambia={setFiltro}
          etiqueta="Qué alertas"
          opciones={[
            { k: "todo", t: "Todo", n: rarezas.length },
            { k: "equipo", t: "Colectivo", n: rarezas.filter((a) => a.ambito !== "jugador").length },
            { k: "jugador", t: "Individual", n: rarezas.filter((a) => a.ambito === "jugador").length },
          ]}
        />
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-[1.2vh] sm:gap-[1vw] md:min-h-0 md:flex-1 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)]">
        {([ladoA, ladoB] as Lado[]).map((l) => (
          <ColumnaAlertas
            key={l}
            p={p}
            l={l}
            rotulo={p.nuestro ? (l === p.nuestro ? "Nosotros" : "Rival") : l === "L" ? "Local" : "Visitante"}
            lista={rarezas.filter((a) => a.lado === l && pasa(a))}
            base={base[l]}
            cargando={previos == null}
            final={final}
            enlace={enlace}
            onIr={onIr}
            conVideo={enlacesSemana}
          />
        ))}
      </div>

      {/* Lo que daba antes el banquillo, en una fila: las órdenes en juego o «Para la semana» acabado, y sus enlaces. */}
      {(ordenes.length > 0 || enlacesFinal.length > 0) && (
        <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-3 py-[0.6vh]" style={{ background: "rgba(255,138,61,0.06)", border: `1px solid ${S.borde}` }}>
          {ordenes.length > 0 && (
            <>
              <span className="text-[clamp(11px,0.6vw+0.3vh,16px)] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
                {final ? "Para la semana" : "Órdenes"}
              </span>
              <ol className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1" aria-label={final ? "Para la semana" : "Órdenes para el banquillo"}>
                {ordenes.map((o, i) => (
                  <li key={o.clave} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[clamp(13px,0.75vw+0.35vh,20px)] font-semibold" title={[o.conclusion, o.orden, o.cifra, o.base].filter(Boolean).join(" · ")}>
                    <span className="font-mono tabular-nums" style={{ color: S.oro }}>{i + 1}</span>
                    <span style={{ color: o.tendencia ? S.suave : S.texto }}>{o.corta}</span>
                    {o.gol && p.fecha && (
                      <BotonGolesEnVideo
                        equipo={(o.gol.lado === "L" ? p.local : p.visitante).nombre}
                        lado="favor"
                        partido={p.id}
                        fecha={p.fecha.slice(0, 10)}
                        className="inline-flex min-h-[32px] items-center whitespace-nowrap font-semibold underline decoration-dotted underline-offset-2 pointer-coarse:min-h-[44px]"
                        title={`Los goles del partido en vídeo, con el de ${o.gol.goleador} (${reloj(o.gol.reloj, o.gol.parte)})`}
                      >
                        <span style={{ color: S.oro }}>▶ Ver el gol</span>
                      </BotonGolesEnVideo>
                    )}
                    {o.tema === "corner" && corner && (
                      <Link href={`/abp-pizarra?rival=${encodeURIComponent(corner.id)}`} className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap underline decoration-dotted underline-offset-2 pointer-coarse:min-h-[44px]" style={{ color: S.oro }}>
                        {corner.texto} <ArrowUpRight size={14} aria-hidden />
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
          {enlacesFinal.length > 0 && (
            <nav aria-label="Enlaces del partido" className="flex min-w-0 flex-wrap gap-2 md:ml-auto">
              {enlacesFinal.map((x) => (
                <Link key={x.href} href={x.href} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-[clamp(12px,0.7vw+0.3vh,18px)] font-semibold pointer-coarse:min-h-[44px]" style={{ border: "1px solid rgba(233,196,106,0.55)", color: S.texto, background: "rgba(233,196,106,0.1)" }}>
                  <ArrowUpRight size={15} aria-hidden style={{ color: S.oro }} /> {x.texto}
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
