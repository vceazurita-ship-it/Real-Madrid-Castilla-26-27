"use client";

/*
|--------------------------------------------------------------------------
| SALA DE PARTIDO (24/11/2026) — /directo
|--------------------------------------------------------------------------
|
| El directo de Opta como una sala de control: marcador con la probabilidad
| en vivo, el pulso del partido, la carrera de xG, el campo con los remates,
| el territorio o la red de pases, lo que está pasando contra lo que suele
| hacer cada equipo (la previa), el cara a cara y quién está marcando el
| partido. Con REPETICIÓN: cualquier partido ya jugado se puede ver minuto a
| minuto (×30, ×60, ×120, ×300) o saltar al minuto que se quiera.
|
| Dos fuentes: el Castilla (opta:directo, el directo de la categoría) y el
| primer equipo (opta:rm, scripts/opta-directo-rm.cmd). Juvenil A y RM C no
| están en Opta ProVision. Mientras el partido no ha acabado, se relee cada
| 30 s. Cuentas en lib/sala/modelo.ts; piezas en components/sala/piezas.tsx.
*/

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronLeft, Maximize2, Minimize2, Pause, Play, Radio, SkipForward, SlidersHorizontal } from "lucide-react";

import { useAdmin } from "@/hooks/useAdmin";
import { alertas, calibracion, cifrasHasta, esAcabado, consignasDeGoles, fichasDeGol, queTocar, hitos as hitosDe, inicioSegunda, nombreEquipoCorto, parteEn, partidoDe, probabilidad, relojEn, resultadoJusto, titular, tramoDe, type DocPartido, type Partido, type TramoClave } from "@/lib/sala/modelo";
import { traeJson } from "@/lib/hojaCsv";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { urlPostDelPartido } from "@/lib/post-partido";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { Pases } from "@/components/sala/Pases";
import { DuelosVivo, EnUnaMirada, TendenciaPanel, conclusiones, duelosCruzados, tendencia } from "@/components/sala/Contexto";
import { useDuelosPrevistos, usePrevios } from "@/components/sala/useContexto";
import { ID_ROBOS, RobosTramos } from "@/components/sala/RobosTramos";
import { LineasBloque } from "@/components/sala/LineasBloque";
import { FilaDesliza } from "@/components/sala/FilaDesliza";
import { habitual } from "@/lib/sala/historial";
import { sueleLineas } from "@/lib/sala/lineas";
import { EnDirecto, type Vivo } from "@/components/sala/EnDirecto";
import { filaDelPlan, planEnElCampo, rumbo, type FilaPlan } from "@/lib/sala/rumbo";
import { AvisoDominio, useTemporadaDescanso } from "./AvisoDominio";
import { dominioSinPremio } from "@/lib/sala/dominio";
import { CASTILLA_EN_OPTA, estructuraLiga, nombreLista, type EntradaLiga, type Liga } from "@/lib/sala/liga";
import { AbpTransiciones, Alertas, Campo, type ApoyoTocar, Duelo, EscudosSala, HaciaDonde, NombreEquipo, PlanEnCampo, Jugadores, Lectura, Linea, Marcador, Probabilidad, Pulso, QueTocamos, S, SelectorTramo, SinAcciones, Tramos, type Capa, type EnlaceJugador } from "./piezas";
import { SelectorModoEquipo, useEscudoDe } from "@/components/data/visual/EtiquetaEquipo";

/* 29/11/2026: «elite» = el Como, el PSG y el Arsenal (el analista: «sólo para mi usuario»; la API sólo se lo da al administrador). */
type Fuente = "castilla" | "rm" | "elite";
/** Sólo del administrador. */
const DEL_ADMIN = (f: Fuente) => f === "rm" || f === "elite";
type EntradaArchivo = EntradaLiga;
type Indice = { actualizado?: string; partidos?: (EntradaArchivo & { conDatos?: boolean })[] };
/* 28/11/2026 (el analista: «cualquier partido de Primera RFEF»): qué partidos se ofrecen. */
type ModoLista = "castilla" | "jornada" | "equipo";
/** La pestaña del bloque de lectura (29/11/2026). */
type Columna = "avisos" | "rumbo" | "lectura";

const FUENTES: Record<Fuente, { nombre: string; indices: string[]; archivo: string; prefijo: string }> = {
  /* 29/11/2026 (fútbol): «1.ª RFEF» y no «Castilla», que se repetía en la fila de debajo (Castilla / Jornada / Equipo). */
  castilla: { nombre: "1.ª RFEF", indices: ["opta:directo"], archivo: "opta:directo:archivo", prefijo: "opta:directo:" },
  rm: { nombre: "Primer equipo", indices: ["opta:rm"], archivo: "opta:rm:archivo", prefijo: "opta:rm:" },
  /* Cada equipo deja su índice del día (PSG y Arsenal pueden jugar a la vez en Champions). */
  elite: { nombre: "Como · PSG · Arsenal", indices: ["opta:elite:como", "opta:elite:psg", "opta:elite:arsenal"], archivo: "opta:elite:archivo", prefijo: "opta:elite:" },
};

const VELOCIDADES = [30, 60, 120, 300];
const RELEE_MS = 30_000;

/*
| 28/11/2026: cada documento espera como mucho 12 s y, si no llega, se pide una
| vez más. La primera petición tras despertar el servidor tardaba y la sala se
| quedaba en «Abriendo la sala…».
*/
async function docConSello<T>(clave: string, intentos = 2): Promise<{ data: T | null; sello: string | null } | null> {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`/api/docs?key=${encodeURIComponent(clave)}`, { cache: "no-store", signal: AbortSignal.timeout(12_000) });
      if (!r.ok) return null;
      const j = await r.json();
      return { data: (j?.data ?? null) as T | null, sello: typeof j?.updatedAt === "string" ? j.updatedAt : null };
    } catch {
      /* Plazo agotado o sin red: otra vez (y, a la segunda, nada). */
    }
  }
  return null;
}
async function doc<T>(clave: string, intentos = 2): Promise<T | null> {
  return (await docConSello<T>(clave, intentos))?.data ?? null;
}
/** Un directo que nadie ha tocado en 3 h se quedó a medias (la misma regla que la tira «En directo»). */
const FRESCO_MS = 3 * 3_600_000;

const fechaCorta = (f?: string) => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "");
const leeUrl = () => {
  if (typeof window === "undefined") return { fuente: null as Fuente | null, partido: "", tv: false, equipo: "", jornada: 0 };
  const q = new URLSearchParams(window.location.search);
  const f = q.get("fuente");
  return { fuente: f === "rm" || f === "castilla" || f === "elite" ? (f as Fuente) : null, partido: q.get("partido") ?? "", tv: q.get("tv") === "1", equipo: q.get("equipo") ?? "", jornada: Number(q.get("jornada")) || 0 };
};
const porFecha = (a: EntradaArchivo, b: EntradaArchivo) => String(b.fecha).localeCompare(String(a.fecha));
/** Los partidos que se ofrecen en el desplegable, según el modo. */
function filtraLista(todas: EntradaArchivo[], fuente: Fuente, modo: ModoLista, liga: Liga, jornada: number, equipo: string): EntradaArchivo[] {
  if (fuente !== "castilla") return [...todas].sort(porFecha);
  if (modo === "castilla") return todas.filter((x) => (x.equipos ?? []).includes(CASTILLA_EN_OPTA)).sort(porFecha);
  if (modo === "equipo") return todas.filter((x) => (x.equipos ?? []).includes(equipo)).sort(porFecha);
  /* Por jornada: primero el grupo del Castilla. */
  const g = (x: EntradaArchivo) => liga.grupoDe.get(x.equipos?.[0] ?? "") ?? 0;
  return todas.filter((x) => liga.jornadaDe.get(x.partido) === jornada).sort((a, b) => g(a) - g(b) || String(a.fecha).localeCompare(String(b.fecha)));
}

export function SalaPartido() {
  const [fuente, setFuente] = useState<Fuente>("castilla");
  /* Todo el archivo de la fuente (los dos grupos de Primera RFEF) y lo que se ofrece de él. */
  const [todas, setTodas] = useState<EntradaArchivo[]>([]);
  const [modoLista, setModoLista] = useState<ModoLista>("castilla");
  const [jornadaSel, setJornadaSel] = useState(0);
  const [equipoSel, setEquipoSel] = useState("");
  const [vivos, setVivos] = useState<Set<string>>(new Set());
  const [elegido, setElegido] = useState("");
  /*
   * PARTIDOS SIN ACCIONES (30/11/2026, jueces): los que, al abrirlos, no traen el
   * evento a evento. El archivo no lo dice (y bajar cada documento para saberlo
   * gastaría la cuota de Supabase), así que se aprende al abrirlos: se marcan en
   * el desplegable y, si lo abrió la sala sola, se salta al siguiente.
   */
  const [sinAcciones, setSinAcciones] = useState<Set<string>>(new Set());
  /** ¿El partido abierto lo eligió la sala (al entrar, al cambiar de lista)? Entonces, si viene vacío, se salta. */
  const autoSalta = useRef(true);
  const saltos = useRef(0);
  const eligeSolo = () => {
    autoSalta.current = true;
    saltos.current = 0;
  };
  const [partido, setPartido] = useState<Partido | null>(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [t, setT] = useState(0);
  const [siguiendo, setSiguiendo] = useState(true);
  const [reproduce, setReproduce] = useState(false);
  const [velocidad, setVelocidad] = useState(60);
  const [capa, setCapa] = useState<Capa>("remates");
  const [pantalla, setPantalla] = useState(false);
  const [tramo, setTramo] = useState<TramoClave>("todo");
  const [columna, setColumna] = useState<Columna>("avisos");
  /* El bloque que se está viendo (29/11/2026, jueces: «Ir a» pegada arriba y con el activo resaltado). */
  const [bloqueVisto, setBloqueVisto] = useState("");
  /* Modo TV (26/11/2026): pantalla completa o ?tv=1. La barra se esconde tras 3 s sin mover el ratón. */
  const [quieta, setQuieta] = useState(false);
  const [tvUrl, setTvUrl] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  /* El primer equipo, de momento sólo para el administrador (27/11/2026; la API tampoco lo sirve a nadie más). */
  const { admin } = useAdmin();
  /*
   * Los escudos (30/11/2026): los de BeSoccer de Primera RFEF. Sólo en esa
   * fuente: en el primer equipo y en Como/PSG/Arsenal el cruce de nombres daba
   * escudos de otro (el del Castilla al Real Madrid, el del Celta Fortuna al
   * Celta), así que ahí va el nombre.
   */
  const escudoCategoria = useEscudoDe();
  const escudoSala = useCallback((nombre: string) => (fuente === "castilla" ? escudoCategoria(nombre) : null), [fuente, escudoCategoria]);
  const fuentes = (Object.keys(FUENTES) as Fuente[]).filter((f) => !DEL_ADMIN(f) || admin);
  const inicial = useRef(leeUrl());
  /* «Ajustes de la sala» (05/12/2026, fútbol): en el móvil, escudo/nombre y Castilla/Jornada/Equipo van plegados. */
  const [ajustes, setAjustes] = useState(false);
  const liga = useMemo(() => estructuraLiga(todas), [todas]);
  const lista = useMemo(() => filtraLista(todas, fuente, modoLista, liga, jornadaSel, equipoSel), [todas, fuente, modoLista, liga, jornadaSel, equipoSel]);
  /* Cambiar de modo, jornada o equipo: si el partido abierto sigue en la lista, se queda; si no, el primero. */
  const cambiaLista = (modo: ModoLista, jornada: number, equipo: string) => {
    setModoLista(modo);
    setJornadaSel(jornada);
    setEquipoSel(equipo);
    const nueva = filtraLista(todas, fuente, modo, liga, jornada, equipo);
    if (!nueva.some((x) => x.partido === elegido)) {
      autoSalta.current = true;
      saltos.current = 0;
      setPartido(null);
      setElegido((nueva.find((x) => !sinAcciones.has(x.partido)) ?? nueva[0])?.partido ?? "");
    }
  };
  /* ¿Es del grupo del Castilla? (su plantilla está en /rivals). Con el nombre de Opta. */
  const delGrupo = (nombre: string) => {
    const n = nombre === "Real Madrid Castilla" ? CASTILLA_EN_OPTA : nombre;
    return fuente === "castilla" && (liga.grupoDe.get(n) ?? -1) === 0;
  };

  /* La fuente pedida en el enlace, una vez. */
  useEffect(() => {
    const f = inicial.current.fuente;
    if (f === "castilla") void Promise.resolve().then(() => setFuente(f));
    if (inicial.current.tv) void Promise.resolve().then(() => setTvUrl(true));
  }, []);
  /* «?fuente=rm» sólo vale con la sesión de administrador (se sabe un poco después). */
  useEffect(() => {
    const pedida = inicial.current.fuente;
    if (admin && pedida && DEL_ADMIN(pedida)) {
      inicial.current.fuente = null;
      void Promise.resolve().then(() => setFuente(pedida));
    }
  }, [admin]);

  /* La lista: los de hoy (índice) y el archivo. En el Castilla, sólo sus partidos. */
  useEffect(() => {
    let vivo = true;
    const F = FUENTES[fuente];
    void (async () => {
      const [indices, archivo] = await Promise.all([Promise.all(F.indices.map((k) => doc<Indice>(k))), doc<{ partidos?: EntradaArchivo[] }>(F.archivo)]);
      const indice: Indice = { partidos: indices.flatMap((x) => x?.partidos ?? []) };
      if (!vivo) return;
      const delDia = (indice?.partidos ?? []).filter((x) => x.conDatos);
      const todos = new Map<string, EntradaArchivo>();
      for (const x of [...delDia, ...(archivo?.partidos ?? [])]) if (!todos.has(x.partido)) todos.set(x.partido, x);
      const lasTodas = [...todos.values()];
      setTodas(lasTodas);
      /* La misma regla de «acabado» que la sala (antes «Finished» salía como en directo). */
      const enJuego = new Set(delDia.filter((x) => !esAcabado(String(x.estado ?? ""))).map((x) => x.partido));
      setVivos(enJuego);
      /*
       * Lo que se abre (28/11/2026): el Castilla por defecto; con ?partido= de
       * otro equipo, su jornada; con ?equipo=, sus partidos; con ?jornada=, esa.
       */
      const L = estructuraLiga(lasTodas);
      const pedido = inicial.current.partido;
      const pedidoEquipo = inicial.current.equipo;
      const pedidaJornada = inicial.current.jornada;
      inicial.current.partido = "";
      inicial.current.equipo = "";
      inicial.current.jornada = 0;
      const entradaPedida = pedido ? todos.get(pedido) : undefined;
      const equipoPedido = pedidoEquipo ? L.equipos.find((e) => e === pedidoEquipo || mismoClub(e, pedidoEquipo)) ?? "" : "";
      let modo: ModoLista = "castilla";
      let jornada = L.jornadas[0] ?? 0;
      let equipo = "";
      if (fuente === "castilla") {
        if (entradaPedida && !(entradaPedida.equipos ?? []).includes(CASTILLA_EN_OPTA)) {
          modo = "jornada";
          jornada = L.jornadaDe.get(entradaPedida.partido) ?? jornada;
        } else if (equipoPedido && equipoPedido !== CASTILLA_EN_OPTA) {
          modo = "equipo";
          equipo = equipoPedido;
        } else if (pedidaJornada && L.jornadas.includes(pedidaJornada)) {
          modo = "jornada";
          jornada = pedidaJornada;
        }
      }
      setModoLista(modo);
      setJornadaSel(jornada);
      setEquipoSel(equipo);
      const entradas = filtraLista(lasTodas, fuente, modo, L, jornada, equipo);
      /* Lo pedido en el enlace se abre aunque venga vacío; lo que elige la sala, no. */
      autoSalta.current = !entradaPedida;
      saltos.current = 0;
      setElegido((antes) => (entradaPedida ? entradaPedida.partido : antes && entradas.some((x) => x.partido === antes) ? antes : (entradas.find((x) => enJuego.has(x.partido)) ?? entradas[0])?.partido ?? ""));
      setCargando(false);
    })();
    return () => {
      vivo = false;
    };
  }, [fuente]);

  /*
   * El partido: se lee y, si no ha acabado, se relee cada 30 s.
   * Revisión 30/11/2026 (regla de la bajada de datos):
   * - con la pestaña escondida no se pide nada (se mira al volver);
   * - si el sello `updatedAt` es el mismo, no se vuelve a montar el partido
   *   (antes se recalculaba toda la sala cada 30 s aunque nada cambiara);
   * - un partido sin acabar que ya no está en el índice del día y lleva más de
   *   3 h sin tocarse (un directo que se quedó a medias) se lee una vez y no
   *   se sondea para siempre;
   * - una primera lectura fallida se reintenta como mucho 10 veces (5 min).
   */
  const vivosRef = useRef(vivos);
  useEffect(() => {
    vivosRef.current = vivos;
  }, [vivos]);
  useEffect(() => {
    if (!elegido) return;
    let vivo = true;
    let reloj: number | undefined;
    let sello: string | null = null;
    let fallos = 0;
    let conPartido = false;
    const sigue = (p: Partido) => !p.acabado && (vivosRef.current.has(p.id) || (!!p.actualizado && Date.now() - Date.parse(p.actualizado) < FRESCO_MS));
    const programa = () => {
      reloj = window.setTimeout(() => void lee(), RELEE_MS);
    };
    const lee = async () => {
      if (conPartido && document.hidden) return programa();
      const r = await docConSello<DocPartido>(`${FUENTES[fuente].prefijo}${elegido}`);
      if (!vivo) return;
      if (conPartido && r?.sello && r.sello === sello) return programa();
      const p = r?.data ? partidoDe(r.data) : null;
      if (!p) {
        /* Revisión 24/11/2026: una lectura fallida en pleno directo no borra la pantalla ni para el sondeo. */
        if (!conPartido) {
          fallos++;
          setPartido(null);
          setError(fallos < 10 ? "No se ha podido leer el partido. Se vuelve a intentar en 30 s." : "No se ha podido leer el partido. Prueba a elegirlo otra vez dentro de un rato.");
          if (fallos < 10) programa();
        } else programa();
        return;
      }
      sello = r?.sello ?? null;
      setPartido(p);
      setError("");
      if (!conPartido) {
        conPartido = true;
        /* Acabado: se abre en el final (y se puede repetir). En juego: siguiendo el directo. */
        setT(p.ultimo);
        setSiguiendo(true);
        setReproduce(false);
      }
      if (sigue(p)) programa();
    };
    void lee();
    return () => {
      vivo = false;
      window.clearTimeout(reloj);
    };
  }, [elegido, fuente]);

  /*
   * Un partido sin acciones (30/11/2026): se apunta como tal y, si lo eligió la
   * sala (no el usuario ni el enlace) y no se está jugando, se pasa al siguiente
   * de la lista que no se sepa vacío. Como mucho 6 saltos: cada uno es un
   * documento que se baja.
   */
  const vacioVisto = useRef("");
  useEffect(() => {
    if (!partido) return;
    /* Le han llegado las acciones (se relee en directo): deja de estar marcado. */
    if (partido.eventos.length) {
      const id = partido.id;
      if (sinAcciones.has(id)) void Promise.resolve().then(() => setSinAcciones((s) => { const n = new Set(s); n.delete(id); return n; }));
      return;
    }
    if (vacioVisto.current === partido.id) return;
    const id = partido.id;
    vacioVisto.current = id;
    const vacios = new Set(sinAcciones).add(id);
    let siguiente = "";
    if (autoSalta.current && !vivosRef.current.has(id) && saltos.current < 6) {
      const i = lista.findIndex((x) => x.partido === id);
      const orden = i < 0 ? lista : [...lista.slice(i + 1), ...lista.slice(0, i)];
      siguiente = orden.find((x) => !vacios.has(x.partido))?.partido ?? "";
      if (siguiente) saltos.current++;
    }
    void Promise.resolve().then(() => {
      setSinAcciones((s) => (s.has(id) ? s : new Set(s).add(id)));
      if (siguiente) {
        setPartido(null);
        setElegido(siguiente);
      }
    });
  }, [partido, lista, sinAcciones]);
  /* «Ver el último partido con acciones»: el más reciente de la lista que no se sepa vacío (si también lo está, sigue saltando). */
  const ultimoConAcciones = useMemo(() => {
    if (!partido) return "";
    return [...lista].sort(porFecha).find((x) => x.partido !== partido.id && !sinAcciones.has(x.partido))?.partido ?? "";
  }, [lista, partido, sinAcciones]);

  /* Siguiendo el directo: el minuto va con lo último que ha llegado. */
  useEffect(() => {
    if (siguiendo && partido && !reproduce) void Promise.resolve().then(() => setT(partido.ultimo));
  }, [partido, siguiendo, reproduce]);

  /* La repetición: un minuto de partido cada 60/velocidad segundos. */
  useEffect(() => {
    if (!reproduce || !partido) return;
    let antes = performance.now();
    let id = 0;
    const paso = (ahora: number) => {
      const dt = (ahora - antes) / 1000;
      antes = ahora;
      setT((x) => {
        const n = x + (dt * velocidad) / 60;
        if (n >= partido.ultimo) {
          setReproduce(false);
          return partido.ultimo;
        }
        return n;
      });
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [reproduce, velocidad, partido]);

  const alterna = useCallback(() => {
    if (!partido) return;
    setSiguiendo(false);
    setReproduce((r) => {
      if (!r && t >= partido.ultimo - 0.5) setT(0);
      return !r;
    });
  }, [partido, t]);

  const completa = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await raiz.current?.requestFullscreen();
    } catch {
      /* el navegador no deja */
    }
  }, []);

  /* Teclado: espacio repite o para, flechas ±1′, F pantalla completa. */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      /* Ctrl/Cmd+F sigue siendo «buscar» del navegador; y en un botón, el espacio es del botón. */
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!partido || (e.target as HTMLElement)?.closest("input, select, textarea, button, a")) return;
      if (e.code === "Space") {
        e.preventDefault();
        alterna();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        setSiguiendo(false);
        setReproduce(false);
        setT((x) => Math.max(0, Math.min(partido.ultimo, x + (e.key === "ArrowRight" ? 1 : -1))));
      } else if (e.key.toLowerCase() === "f") void completa();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [partido, alterna, completa]);

  useEffect(() => {
    const cambia = () => setPantalla(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", cambia);
    return () => document.removeEventListener("fullscreenchange", cambia);
  }, []);

  /*
   * EN DIRECTO AHORA (29/11/2026, el analista: «si se entra en la sala, lo
   * primero que ofrezca sea el partido en directo del Castilla y, si no, los
   * partidos en directo para elegir cuál ver»). Los índices del día de las dos
   * fuentes (el primer equipo, sólo el administrador), cada 2 minutos.
   */
  const [vivosTodos, setVivosTodos] = useState<Vivo[]>([]);
  useEffect(() => {
    let vivo = true;
    let leido = false;
    const lee = async () => {
      /* 30/11/2026: con la pestaña escondida no se piden los índices (se miran al volver, en la vuelta siguiente). */
      if (leido && document.hidden) return;
      leido = true;
      const una = async (f: Fuente): Promise<Indice> => {
        const lista = await Promise.all(FUENTES[f].indices.map((k) => doc<Indice>(k)));
        const frescos = lista.filter((x) => x && (!x.actualizado || Date.now() - Date.parse(x.actualizado) < 3 * 3_600_000));
        return { partidos: frescos.flatMap((x) => x?.partidos ?? []) };
      };
      const [cas, rm, elite] = await Promise.all([una("castilla"), admin ? una("rm") : Promise.resolve(null), admin ? una("elite") : Promise.resolve(null)]);
      if (!vivo) return;
      /* Revisión 29/11: un índice que nadie ha tocado en 3 h es de un directo que se quedó a medias. */
      const fresco = (ind: Indice | null) => !ind?.actualizado || Date.now() - Date.parse(ind.actualizado) < 3 * 3_600_000;
      const de = (ind: Indice | null, f: Fuente): Vivo[] =>
        (fresco(ind) ? (ind?.partidos ?? []) : [])
          .filter((x) => x.conDatos && !esAcabado(String(x.estado ?? "")))
          .map((x) => ({ fuente: f, partido: x.partido, equipos: x.equipos ?? [], goles: x.goles ?? [], estado: String(x.estado ?? ""), grupo: f === "castilla" ? (liga.grupoDe.get(x.equipos?.[0] ?? "") ?? null) : null }));
      /* El mismo partido en dos índices (PSG-Arsenal), una vez. */
      const todos = [...de(cas, "castilla"), ...de(rm, "rm"), ...de(elite, "elite")];
      setVivosTodos(todos.filter((v, i) => todos.findIndex((w) => w.partido === v.partido) === i));
    };
    void lee();
    const id = window.setInterval(() => void lee(), 120_000);
    return () => {
      vivo = false;
      window.clearInterval(id);
    };
  }, [admin, liga]);
  /*
   * 05/12/2026 (los tres expertos: «el 80 % del lienzo vacío»): si el Castilla
   * no juega, ya no se tapa la sala con las tarjetas para elegir. Se abre su
   * último partido con acciones (lo que la sala ya elegía) y los directos van en
   * la tira de arriba. Las tarjetas grandes, sólo si del Castilla no hay ningún
   * partido con acciones que enseñar.
   */
  const castillaEnJuego = vivosTodos.some((v) => v.equipos.includes(CASTILLA_EN_OPTA));
  const delCastilla = fuente === "castilla" && modoLista === "castilla";
  const eligiendo = !cargando && delCastilla && !castillaEnJuego && vivosTodos.length > 0 && lista.every((x) => sinAcciones.has(x.partido));
  /* El último partido jugado del Castilla (con resultado y ya no en juego) y el último de ésos con acciones. */
  const jugadosCastilla = useMemo(() => todas.filter((x) => (x.equipos ?? []).includes(CASTILLA_EN_OPTA) && x.goles?.length === 2 && x.goles.every((g) => g != null) && !vivos.has(x.partido)).sort(porFecha), [todas, vivos]);
  const ultimoJugado = jugadosCastilla[0]?.partido ?? "";
  const ultimoConAccionesCastilla = jugadosCastilla.find((x) => !sinAcciones.has(x.partido))?.partido ?? "";
  const eligeVivo = (v: Vivo) => {
    autoSalta.current = false;
    if (v.fuente !== fuente) {
      inicial.current.partido = v.partido;
      setError("");
      setCargando(true);
      setPartido(null);
      setElegido("");
      setFuente(v.fuente);
      return;
    }
    if (v.partido === elegido) return;
    if (fuente === "castilla" && !lista.some((x) => x.partido === v.partido)) {
      const enCastilla = v.equipos.includes(CASTILLA_EN_OPTA);
      cambiaLista(enCastilla ? "castilla" : "jornada", liga.jornadaDe.get(v.partido) ?? jornadaSel, equipoSel);
    }
    setPartido(null);
    setElegido(v.partido);
  };

  const k = useMemo(() => (partido ? calibracion(partido) : null), [partido]);
  /* El plan de partido (hoja de rivales, la copia del aparato): sólo en partidos del Castilla. */
  const [filasPlan, setFilasPlan] = useState<FilaPlan[]>([]);
  const conPlan = fuente === "castilla" && !!partido?.nuestro;
  useEffect(() => {
    if (!conPlan) return;
    let vivo = true;
    traeJson<unknown>("/api/rivals?action=rivales&rancia=1", { alRenovar: (d) => vivo && Array.isArray(d) && setFilasPlan(d as FilaPlan[]) })
      .then((d) => vivo && Array.isArray(d) && setFilasPlan(d as FilaPlan[]))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [conPlan]);
  /*
   * El minuto de los paneles (26/11/2026, «hay bugs en la sala»): en la
   * repetición se recalculaba todo en cada fotograma y en el móvil iba a 6
   * imágenes por segundo (tareas de 400 ms). Ahora los paneles van por minuto
   * entero mientras se repite (el reloj ya se pinta por minuto) y en segundo
   * plano (useDeferredValue): la barra y el reloj siguen fluidos.
   */
  const tVista = useDeferredValue(reproduce ? Math.floor(t) : t);

  const enDirecto = !!partido && !partido.acabado && vivos.has(partido.id);
  /** Sin evento a evento (aún no ha empezado o Opta no lo ha publicado): ni reloj, ni barra, ni bloques. */
  const sinEventos = !!partido && partido.eventos.length === 0;
  const modo: "vivo" | "repeticion" | "final" = enDirecto && siguiendo ? "vivo" : partido?.acabado && t >= partido.ultimo - 0.01 && !reproduce ? "final" : "repeticion";

  const calculo = useMemo(() => {
    if (!partido || !k) return null;
    /*
     * UNA SOLA CIFRA DE xG (30/11/2026): antes el marcador ponía el ExpG oficial
     * de Opta con lo último leído (1,02 en Rayo-Castilla) y las frases sumaban
     * remate a remate (1,06): Opta junta el rechace con el remate que lo deja.
     * Ahora el evento a evento lo junta igual (`xgSuma` en lib/sala/modelo.ts,
     * cuadra con Opta en 27 de 28 equipos) y todo lee esta misma suma.
     */
    const c = cifrasHasta(partido, tVista);
    return {
      c,
      prob: probabilidad(partido, tVista, c.L.goles, c.V.goles, c.L.xg, c.V.xg),
      justo: resultadoJusto(c.tiros),
      titular: titular(partido, tVista, c, modo === "final"),
      alertas: alertas(partido, tVista, k),
      hitos: hitosDe(partido, tVista),
      hitosTodos: hitosDe(partido, partido.ultimo),
      parte: parteEn(partido, tVista),
      fichas: fichasDeGol(partido, tVista),
    };
  }, [partido, tVista, k, modo]);
  /* Dominamos en xG y el marcador no lo refleja (27/11/2026): el aviso y, al lado, la temporada en esa situación al descanso. */
  const dominio = useMemo(() => (partido && calculo ? dominioSinPremio(partido, tVista, calculo.c) : null), [partido, calculo, tVista]);
  const idsTemporada = useMemo(
    () => (partido ? lista.filter((x) => x.partido !== partido.id && x.goles?.length === 2 && x.goles.every((g) => g != null) && (!partido.fecha || String(x.fecha ?? "").slice(0, 10) < String(partido.fecha).slice(0, 10))).map((x) => x.partido) : []),
    [lista, partido],
  );
  const temporada = useTemporadaDescanso(FUENTES[fuente].prefijo, idsTemporada, !!dominio);
  const avisoDominio = useMemo(
    () => (dominio && partido?.nuestro ? <AvisoDominio dxg={dominio.dxg} dg={dominio.dg} nuestro={nombreEquipoCorto((partido.nuestro === "L" ? partido.local : partido.visitante).nombre)} lista={temporada.lista} sinPartidos={temporada.sinPartidos} /> : null),
    [dominio, partido, temporada.lista, temporada.sinPartidos],
  );
  const haciaDonde = useMemo(() => (partido ? rumbo(partido, tVista) : null), [partido, tVista]);
  /*
   * EL PARTIDO DEL CASTILLA CRUZADO (28/11/2026, el analista: «cruzado con el
   * plan de partido y duelos y tendencia y comportamientos de partidos
   * previos»): los 5 últimos partidos de cada uno (resumidos en el aparato) y
   * los duelos de /duelos, una vez por partido.
   */
  const rivalOpta = useMemo(() => (partido?.nuestro ? ((todas.find((x) => x.partido === partido.id)?.equipos ?? []).find((e) => e !== CASTILLA_EN_OPTA) ?? (partido.nuestro === "L" ? partido.visitante : partido.local).nombre) : ""), [partido, todas]);
  const previos = usePrevios(FUENTES[fuente].prefijo, todas, rivalOpta ? [CASTILLA_EN_OPTA, rivalOpta] : [], partido?.fecha ?? "", conPlan && !!rivalOpta);
  const habYo = useMemo(() => (previos.lista ? habitual(CASTILLA_EN_OPTA, previos.lista) : null), [previos.lista]);
  const habEl = useMemo(() => (previos.lista && rivalOpta ? habitual(rivalOpta, previos.lista) : null), [previos.lista, rivalOpta]);
  const habituales = useMemo(() => (partido?.nuestro ? (partido.nuestro === "L" ? { L: habYo, V: habEl } : { L: habEl, V: habYo }) : undefined), [partido, habYo, habEl]);
  /* Las líneas que suele cada uno (los mismos resúmenes de sus 5 previos, guardados en el aparato). */
  const sueleLin = useMemo(() => {
    if (!partido?.nuestro || !previos.lista) return undefined;
    const yo = sueleLineas(CASTILLA_EN_OPTA, previos.lista);
    const el = rivalOpta ? sueleLineas(rivalOpta, previos.lista) : null;
    return partido.nuestro === "L" ? { L: yo, V: el } : { L: el, V: yo };
  }, [partido, previos.lista, rivalOpta]);
  const hayAcciones = !!partido?.eventos.length;
  const previstos = useDuelosPrevistos(rivalOpta, partido?.fecha ?? "", conPlan && !!rivalOpta);
  const plan = useMemo(() => {
    if (!partido || !conPlan || !filasPlan.length) return null;
    const fila = filaDelPlan(filasPlan, partido, mismoClub);
    return fila ? { cruces: planEnElCampo(partido, fila, tVista, { yo: habYo, el: habEl }), jornada: fila.JORNADA ? `jornada ${String(fila.JORNADA)}` : "", id: fila.ID ? String(fila.ID) : "" } : null;
  }, [partido, conPlan, filasPlan, tVista, habYo, habEl]);
  /*
   * EL PLAN DEL PRÓXIMO PARTIDO (27/12/2026, jueces: acabado el partido, «Abrir el plan de partido» llevaba
   * al del rival ya jugado). La fila del plan con la fecha siguiente a este partido; el del jugado sigue en
   * la fila de enlaces de arriba.
   */
  const planProximo = useMemo(() => {
    if (!partido?.nuestro || !filasPlan.length) return null;
    const dia = Date.parse(`${partido.fecha.slice(0, 10)}T12:00:00Z`);
    if (!Number.isFinite(dia)) return null;
    let mejor: { id: string; equipo: string; d: number } | null = null;
    for (const f of filasPlan) {
      const fe = Date.parse(`${String(f.FECHA ?? "").slice(0, 10)}T12:00:00Z`);
      if (!Number.isFinite(fe) || fe <= dia + 864e5 || !f.ID) continue;
      if (!mejor || fe < mejor.d) mejor = { id: String(f.ID), equipo: String(f.EQUIPO ?? ""), d: fe };
    }
    return mejor;
  }, [partido, filasPlan]);
  const cruce = useMemo(() => {
    if (!partido?.nuestro || !conPlan) return null;
    const duelos = duelosCruzados(partido, tVista, habYo, habEl, previstos.duelos);
    const tend = habYo || habEl ? tendencia(partido, tVista, habYo, habEl) : null;
    return { duelos, tend, mirada: conclusiones(partido, tVista, plan?.cruces ?? [], duelos, tend, Math.min(habYo?.n ?? 99, habEl?.n ?? 99) < 99 ? Math.min(habYo?.n ?? 99, habEl?.n ?? 99) : undefined) };
  }, [partido, conPlan, tVista, habYo, habEl, previstos.duelos, plan]);

  /* La fila «Ir a»: los bloques que hay (Duelos, Tendencia y Plan sólo en partidos del Castilla, y cuando llegan sus datos). */
  const hayTend = !!cruce?.tend;
  const hayPlan = !!plan && plan.cruces.length > 0;
  const irA = useMemo(
    () =>
      [
        ["sala-campo", "Campo"],
        ["sala-pases", "Pases"],
        ...(hayAcciones ? [["sala-lineas", "Líneas"], [ID_ROBOS, "Robos"]] : []),
        ...(cruce ? [["sala-duelos", "Duelos"], ...(hayTend ? [["sala-tendencia", "Tendencia"]] : [])] : []),
        ...(hayPlan ? [["sala-plan", "Plan"]] : []),
        ["sala-cara", "Cara a cara"],
        ["sala-jugadores", "Jugadores"],
        ["sala-xg", "xG y probabilidad"],
      ] as [string, string][],
    [cruce, hayTend, hayPlan, hayAcciones],
  );
  const clavesIr = irA.map(([id]) => id).join("|");
  /*
   * El bloque que se ve, resaltado en «Ir a» (revisión 30/11/2026): antes sólo
   * se vigilaban los bloques que ya estaban a los 800 ms, así que Duelos,
   * Tendencia y Plan (llegan después, con sus datos) no se encendían nunca; y
   * se elegía entre los que acababan de cambiar, no entre todos los visibles.
   */
  useEffect(() => {
    if (!partido?.id || eligiendo || typeof IntersectionObserver === "undefined") return;
    const ids = clavesIr.split("|");
    const vistos = new Set<string>();
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) vistos.add(e.target.id);
          else vistos.delete(e.target.id);
        }
        /* El primero en el orden de la página de los que se ven; si no se ve ninguno, se queda el último. */
        const primero = ids.find((id) => vistos.has(id));
        if (primero) setBloqueVisto(primero);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    const vigila = window.setTimeout(() => ids.forEach((id) => { const el = document.getElementById(id); if (el) obs.observe(el); }), 300);
    return () => {
      window.clearTimeout(vigila);
      obs.disconnect();
    };
  }, [partido?.id, eligiendo, clavesIr]);
  /*
   * A un toque desde cada nombre (28/11/2026, los tres jueces): los del Castilla
   * a su ficha en /individual (por nombre, no por JUG-XX) y a su seguimiento;
   * los de un equipo del grupo, a su ficha en /rivals. Del otro grupo o del
   * primer equipo, nada (no hay ficha que abrir).
   */
  const enlaceJugador = useMemo<EnlaceJugador | undefined>(() => {
    if (fuente !== "castilla" || !partido) return undefined;
    const grupo0 = (n: string) => (liga.grupoDe.get(n === "Real Madrid Castilla" ? CASTILLA_EN_OPTA : n) ?? -1) === 0;
    return (l, nombre) => {
      const equipo = (l === "L" ? partido.local : partido.visitante).nombre;
      if (!nombre) return null;
      if (equipo === "Real Madrid Castilla") return { ficha: `/individual?nombre=${encodeURIComponent(nombre)}`, seguimiento: `/individual?nombre=${encodeURIComponent(nombre)}&pestana=seguimiento` };
      if (grupo0(equipo)) return { ficha: `/rivals?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(nombre)}` };
      return null;
    };
  }, [fuente, partido, liga]);
  /* Lo que ya dicen los avisos no se repite en la lectura (experto de análisis). */
  const omitirBase = useMemo(() => (calculo?.alertas ?? []).map((a) => a.clave), [calculo]);
  const tocar = useMemo(() => {
    if (!partido || !k || !calculo) return [];
    const p1 = tramoDe(partido, "p1", tVista);
    const enDescanso = parteEn(partido, tVista) === 1 && tVista >= 44;
    const v = tramo !== "todo" ? tramoDe(partido, tramo, tVista) : enDescanso ? p1 : null;
    const w = v ?? tramoDe(partido, "todo", tVista);
    const base = w && tVista >= 15 ? queTocar(partido, w.desde, w.hasta, w.parte, k) : [];
    if (modo !== "final" || tramo !== "todo") return base;
    /*
     * 27/12/2026 (juez de fútbol): con el partido acabado, también los goles que encajamos con su origen (dos
     * como mucho) y, hasta llegar a tres consignas, las tarjetas «a corregir» de En una mirada con muestra.
     */
    const goles = consignasDeGoles(partido, calculo.fichas).slice(0, 2);
    const mirada = (cruce?.mirada ?? []).filter((c) => c.tono === "mal" && !c.poca && c.orden).map((c, i) => ({ clave: `mirada-${i}`, texto: `${c.texto}: ${c.orden}.` }));
    const con = [...base, ...goles];
    return [...con, ...mirada.slice(0, Math.max(0, 3 - con.length))];
  }, [partido, k, calculo, tramo, tVista, modo, cruce]);
  const clavesTocar = useMemo(() => new Set(tocar.map((x) => x.clave)), [tocar]);
  /*
   * 14/12/2026 (3.ª vuelta, análisis y marketing): la métrica que sostiene cada orden de «Qué tocamos»,
   * con su «suele» y su base; el objetivo, en la misma unidad, de lo que concede el rival (o lo que solemos).
   * Sólo la del ataque tiene hoy media de Opta; las demás no llevan cifra de objetivo.
   */
  const apoyoTocar = useMemo(() => {
    const out: Record<string, ApoyoTocar> = {};
    const f = cruce?.tend?.nuestras.find((x) => x.clave === "sec");
    if (!f || !partido?.nuestro || !tocar.some((x) => x.clave === "tocar-ataque")) return out;
    const rivalN = nombreEquipoCorto((partido.nuestro === "L" ? partido.visitante : partido.local).nombre);
    const nYo = habYo?.n, nEl = habEl?.n;
    out["tocar-ataque"] = {
      metrica: `${f.que}: ${f.texto(f.hoy)}${f.hab != null ? ` · suele ${f.texto(f.hab)}${nYo ? ` (media de sus ${nYo} últimos partidos de Opta, a este minuto)` : ""}` : ""}`,
      objetivo:
        f.concede != null && nEl
          ? `${f.texto(f.concede)} ${f.que.toLowerCase()}, lo que suele conceder ${rivalN} (${nEl} últimos de Opta)`
          : f.hab != null && nYo
            ? `${f.texto(f.hab)} ${f.que.toLowerCase()}, lo que solemos (${nYo} últimos de Opta)`
            : undefined,
    };
    return out;
  }, [cruce, partido, tocar, habYo, habEl]);
  const omitir = useMemo(() => new Set([...omitirBase, ...clavesTocar]), [omitirBase, clavesTocar]);
  /* Los avisos que «Qué tocar» ya convierte en consigna no se repiten arriba (experto de análisis). */
  const avisos = useMemo(() => (calculo?.alertas ?? []).filter((a) => !clavesTocar.has(a.clave)), [calculo, clavesTocar]);

  /* El tramo que se mira: si el elegido aún no existe (2.ª parte en el minuto 20), todo el partido. */
  const disponibles = useMemo(() => {
    const d: Record<TramoClave, boolean> = { todo: true, p1: true, p2: false, u15: false, cambio: false };
    if (!partido) return d;
    d.p2 = !!tramoDe(partido, "p2", tVista);
    d.u15 = tVista >= 16;
    d.cambio = !!tramoDe(partido, "cambio", tVista);
    return d;
  }, [partido, tVista]);
  const ventana = useMemo(() => (partido ? ((disponibles[tramo] ? tramoDe(partido, tramo, tVista) : null) ?? tramoDe(partido, "todo", tVista)) : null), [partido, tramo, tVista, disponibles]);
  /* La lectura: en el descanso, de la 1.ª parte; al final, del partido; si se elige un tramo, de ese tramo. */
  const lectura = useMemo(() => {
    if (!partido || !ventana) return null;
    const enDescanso = parteEn(partido, tVista) === 1 && tVista >= 44;
    if (tramo !== "todo" && disponibles[tramo]) return { v: ventana, titulo: `Lectura · ${ventana.nombre}` };
    if (modo === "final") return { v: ventana, titulo: "Lo que dejó el partido" };
    const p1 = tramoDe(partido, "p1", tVista);
    if (enDescanso && p1) return { v: p1, titulo: "Para el descanso" };
    if (tVista >= inicioSegunda(partido) + 1 && tVista < inicioSegunda(partido) + 15 && p1) return { v: p1, titulo: "Lo que dejó la 1.ª parte" };
    return tVista >= 15 ? { v: ventana, titulo: `Lectura hasta el ${relojEn(partido, tVista)}` } : null;
  }, [partido, ventana, tramo, modo, tVista, disponibles]);

  /*
   * Los paneles, memorizados: en la repetición el minuto cambia en cada
   * fotograma y, sin esto, se volvían a pintar todos los SVG aunque sus datos
   * (tVista) fueran los mismos. Sólo la barra se repinta a cada fotograma.
   */
  const paneles = useMemo(
    () =>
      partido && calculo && k && ventana ? {
        /* 28/11/2026 (marketing): en el móvil el marcador iba tras cinco filas de mandos; ahora va antes que la barra de repetición. */
        cabeza: <Marcador p={partido} t={tVista} c={calculo.c} modo={modo} parte={calculo.parte} prob={calculo.prob} justo={calculo.justo} titular={calculo.titular} hitos={calculo.hitos} fichas={calculo.fichas} k={k} aviso={avisoDominio} enlace={enlaceJugador} conVideo={fuente === "castilla"} />,
        cuerpo: (
          <div className="mt-4 grid gap-4">
            {/* 29/11/2026 (jueces): acabado, «Qué tocamos esta semana» primero; en juego, «En una mirada» primero y «Qué tocar ahora» bajo el campo. */}
            {/* 29/11/2026 (análisis y marketing, segunda vuelta): «Qué tocamos» va siempre bajo el campo; arriba, el partido. */}

            {/* EN UNA MIRADA (28/11/2026): lo que más se separa de lo previsto, cruzando plan, duelos y partidos previos. Sólo con el Castilla. */}
            {cruce && <EnUnaMirada lista={cruce.mirada} cargando={tVista >= 15 && (previos.lista == null || previstos.cargando)} planHref={plan?.id ? `/match-preparation?rival=${encodeURIComponent(plan.id)}` : ""} rival={partido.nuestro === "L" ? partido.visitante.nombre : partido.nuestro === "V" ? partido.local.nombre : ""} partido={partido.id} enlace={enlaceJugador} golesRivalHref={fuente === "castilla" && partido.nuestro ? urlGolesDelEquipo(partido.nuestro === "L" ? partido.visitante.nombre : partido.local.nombre) : ""} />}

            {/* 28/11/2026 (jueces de estilo): «Mirar» sube bajo el marcador, a todo el ancho: manda en
                todo lo de debajo (campo, cara a cara, lectura) y en el móvil quedaba tras la lectura. */}
            <SelectorTramo valor={disponibles[tramo] ? tramo : "todo"} onCambia={setTramo} disponibles={disponibles} />


            {/* En el móvil, los avisos van justo después del marcador (el experto de fútbol: es lo primero que se lee en el banquillo).
                28/11/2026 (jueces de estilo): y el campo, justo después de los avisos; «Hacia dónde va» y la lectura, detrás
                (la columna derecha se deshace en el móvil con `contents` y cada pieza lleva su orden). */}
            <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {/* 29/11/2026 (los tres jueces: «cuatro bloques cuentan lo mismo»): lo que pasa, hacia dónde va y la lectura, en un solo bloque con pestañas. */}
              <div className="order-1 grid min-w-0 content-start gap-2 xl:order-none xl:col-start-2 xl:row-start-1">
                {(haciaDonde || lectura) && (
                  <div className="sala-desliza flex min-w-0 flex-nowrap gap-1.5 overflow-x-auto" role="tablist" aria-label="Lectura del partido">
                    {(
                      [
                        ["avisos", modo === "final" ? "Lo que pasó" : "Lo que pasa"],
                        ...(haciaDonde ? [["rumbo", modo === "final" ? "Cómo se movió" : "Hacia dónde va"]] : []),
                        ...(lectura ? [["lectura", "Lectura"]] : []),
                      ] as [Columna, string][]
                    ).map(([k2, texto]) => (
                      <button key={k2} type="button" role="tab" aria-selected={columna === k2} onClick={() => setColumna(k2)} className="min-h-[34px] shrink-0 whitespace-nowrap rounded-full px-3.5 py-1 text-[14px] font-semibold" style={{ background: columna === k2 ? "rgba(120,190,255,0.22)" : "rgba(255,255,255,0.04)", color: columna === k2 ? S.texto : S.suave, border: `1px solid ${columna === k2 ? "rgba(120,190,255,0.65)" : S.borde}` }}>
                        {texto}
                      </button>
                    ))}
                  </div>
                )}
                {(columna === "avisos" || (columna === "rumbo" && !haciaDonde) || (columna === "lectura" && !lectura)) && <Alertas lista={avisos} p={partido} final={modo === "final"} />}
                {columna === "rumbo" && haciaDonde && <HaciaDonde p={partido} r={haciaDonde} final={modo === "final"} />}
                {columna === "lectura" && lectura && <Lectura p={partido} v={lectura.v} titulo={lectura.titulo} omitir={omitir} />}
              </div>
              <div id="sala-campo" className="order-2 grid min-w-0 scroll-mt-28 content-start gap-3 xl:order-none xl:col-start-1 xl:row-start-1">
                <Campo p={partido} t={tVista} v={ventana} capa={capa} setCapa={setCapa} />
              </div>
            </div>

            {tocar.length > 0 &&
              (modo === "final" ? (
                <QueTocamos lista={tocar} final apoyo={apoyoTocar} p={partido} planHref={planProximo ? `/match-preparation?rival=${encodeURIComponent(planProximo.id)}` : ""} planTexto={planProximo ? `Plan del próximo partido${planProximo.equipo ? `: ${nombreEquipoCorto(planProximo.equipo)}` : ""} →` : undefined} />
              ) : (
                /* 29/11/2026 (análisis): en juego, la consigna semanal no compite con el partido: plegada. */
                <details className="rounded-2xl" style={{ border: "1px solid rgba(233,196,106,0.45)" }}>
                  <summary className="cursor-pointer px-4 py-3 text-[15px] font-bold" style={{ color: S.oro }}>
                    Qué tocar ahora · {tocar.length} {tocar.length === 1 ? "consigna" : "consignas"}
                  </summary>
                  <QueTocamos lista={tocar} final={false} apoyo={apoyoTocar} p={partido} planHref={plan?.id ? `/match-preparation?rival=${encodeURIComponent(plan.id)}` : ""} />
                </details>
              ))}

            {/* 28/11/2026 (David, analista): mapa y matriz de pases, reproductor y secuencias al último cuarto; con el Castilla, con lo que suele cada uno. */}
            <Pases p={partido} t={tVista} v={ventana} habituales={habituales} enlace={enlaceJugador} />

            {/* 30/11/2026 (el analista: «¿tenemos las distancias de líneas?»): altura y metros entre líneas, aproximado desde el evento a evento. */}
            <LineasBloque p={partido} t={tVista} v={ventana} suele={sueleLin} />

            {/* 12/12/2026 (idea de X): dónde roba cada uno por tramos de 15′ contra su media; en rojo, el rival robándonos alto. */}
            <RobosTramos p={partido} t={tVista} habituales={habituales} cargando={!!partido.nuestro && previos.lista == null} />

            {cruce && <DuelosVivo p={partido} lista={cruce.duelos} cargando={previstos.cargando} fallo={previstos.fallo} fuenteSuya={previstos.duelos?.fuenteSuya} href={`/duelos?equipo=${encodeURIComponent(rivalOpta)}`} cargandoPrevios={previos.lista == null} />}
            {cruce?.tend && <TendenciaPanel p={partido} t={tVista} tend={cruce.tend} yo={habYo} el={habEl} cargando={previos.lista == null} />}

            {plan && plan.cruces.length > 0 && (
              <div id="sala-plan" className="scroll-mt-28">
                <PlanEnCampo cruces={plan.cruces} jornada={plan.jornada} />
              </div>
            )}

            <div id="sala-cara" className="grid min-w-0 scroll-mt-28 gap-4 lg:grid-cols-2">
              <Duelo p={partido} v={ventana} k={k} />
              <div className="grid min-w-0 content-start gap-4">
                <AbpTransiciones
                  p={partido}
                  v={ventana}
                  enlace={enlaceJugador}
                  abpHref={fuente === "castilla" && partido.nuestro ? `/scout-rival-abp?equipo=${encodeURIComponent(partido.nuestro === "L" ? partido.visitante.nombre : partido.local.nombre)}` : undefined}
                  abpTexto={partido.nuestro ? `ABP de ${nombreEquipoCorto(partido.nuestro === "L" ? partido.visitante.nombre : partido.local.nombre)}` : undefined}
                />
                <Tramos p={partido} t={tVista} />
              </div>
            </div>

            <div id="sala-jugadores" className="scroll-mt-28">
              <Jugadores p={partido} v={ventana} enlace={enlaceJugador} />
            </div>

            {/* 28/11/2026 (David: «veo demasiado xG»): el pulso y la probabilidad, al final y plegados. */}
            <details id="sala-xg" className="scroll-mt-28 rounded-2xl" style={{ border: `1px solid ${S.borde}` }}>
              <summary className="cursor-pointer px-4 py-3 text-[14px] font-bold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
                xG y probabilidad minuto a minuto <span className="text-[12px] font-normal normal-case tracking-normal" style={{ color: S.tenue }}>· el pulso, la carrera de xG y la probabilidad de cada resultado</span>
              </summary>
              <div className="grid min-w-0 gap-4 p-2 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Pulso p={partido} t={tVista} hitos={calculo.hitos} />
                <Probabilidad p={partido} t={tVista} hitos={calculo.hitos} />
              </div>
            </details>

            <p className="text-center text-[12px]" style={{ color: S.tenue }}>
              Opta ProVision · {partido.liga || (fuente === "castilla" ? "Primera RFEF" : "")} · todo se cuenta desde el evento a evento hasta el minuto que se ve
              {partido.actualizado ? ` · leído ${new Date(partido.actualizado).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
            </p>
          </div>
        ),
      } : null,
    [partido, calculo, k, ventana, tVista, modo, avisoDominio, avisos, lectura, omitir, tocar, apoyoTocar, disponibles, tramo, capa, fuente, haciaDonde, plan, planProximo, enlaceJugador, cruce, habituales, previos.lista, previstos, habYo, habEl, columna, rivalOpta, sueleLin],
  );

  const tv = pantalla || tvUrl;
  useEffect(() => {
    if (!tv) return;
    let espera = window.setTimeout(() => setQuieta(true), 3000);
    const mueve = () => {
      setQuieta(false);
      window.clearTimeout(espera);
      espera = window.setTimeout(() => setQuieta(true), 3000);
    };
    window.addEventListener("pointermove", mueve);
    window.addEventListener("keydown", mueve);
    return () => {
      window.clearTimeout(espera);
      window.removeEventListener("pointermove", mueve);
      window.removeEventListener("keydown", mueve);
    };
  }, [tv]);

  return (
    <EscudosSala value={escudoSala}>
    {/* `--rmcf-ink-rgb` claro dentro de la sala (30/11/2026): con la web en modo día, el mando de escudo/nombre y las etiquetas compartidas salían en tinta oscura sobre el fondo oscuro. */}
    <div ref={raiz} className={`sala-raiz siempre-oscuro min-h-screen ${pantalla ? "overflow-y-auto" : ""} ${tv ? "sala-tv" : ""} ${tv && quieta ? "sala-quieta" : ""}`} style={{ background: `radial-gradient(1200px 600px at 50% -10%, rgba(30,70,150,0.35), transparent), radial-gradient(900px 500px at 100% 100%, rgba(20,120,110,0.12), transparent), ${S.fondo}`, color: S.texto, ["--rmcf-ink-rgb" as string]: "245 247 250" } as CSSProperties}>
      {/* Rejilla tenue de fondo: la sala. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 opacity-[0.07]" style={{ backgroundImage: "linear-gradient(rgba(140,190,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(140,190,255,1) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />

      <div className={`sala-contenido relative mx-auto px-3 pb-16 pt-3 sm:px-6 ${tv ? "max-w-[1920px]" : "max-w-[1600px]"}`}>
        <header className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          {!pantalla && (
            <Link href="/data-analisis?area=directo" className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
              <ChevronLeft size={14} aria-hidden /> Volver
            </Link>
          )}
          <p className="flex items-center gap-2 fuente-club text-[18px] uppercase tracking-[0.2em] sm:text-[20px] sm:tracking-[0.24em]">
            <Radio size={18} style={{ color: enDirecto ? "#FF4D6D" : S.info }} className={enDirecto ? "sala-latido" : ""} aria-hidden />
            Sala de partido
          </p>
          {/* 29/11/2026 (los tres jueces): fuera el rótulo «en oscuro a propósito»; la sala sigue siempre en oscuro. */}
          <div className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
            {fuentes.length > 1 && <div className="flex rounded-full p-0.5" style={{ border: `1px solid ${S.borde}`, background: "rgba(255,255,255,0.03)" }}>
              {fuentes.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    /* La fuente que ya está: nada (antes se quedaba en «Abriendo la sala…»). */
                    if (f === fuente) return;
                    setError("");
                    setCargando(true);
                    setPartido(null);
                    setElegido("");
                    setFuente(f);
                  }}
                  aria-pressed={fuente === f}
                  className="min-h-[32px] rounded-full px-3 py-1 text-[12px] font-semibold"
                  style={{ background: fuente === f ? "rgba(120,190,255,0.22)" : "transparent", color: fuente === f ? S.texto : S.suave }}
                >
                  {FUENTES[f].nombre}
                </button>
              ))}
            </div>}
            {/* 30/11/2026 (el analista): escudo, nombre o los dos en toda la sala (la misma preferencia que el resto de gráficos de la web).
                05/12/2026: en el móvil va dentro de «Ajustes de la sala». */}
            <span className="hidden sm:contents">
              <SelectorModoEquipo />
            </span>
            {/* En el móvil, sólo el icono (los jueces: cinco filas de mandos antes del marcador). */}
            <button type="button" onClick={() => void completa()} className="hidden min-h-[32px] items-center gap-1 sm:inline-flex rounded-full px-3 py-1.5 text-[12px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave }} title="Pantalla completa (F)" aria-label={pantalla ? "Salir de pantalla completa" : "Pantalla completa"}>
              {pantalla ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
              <span className="hidden sm:inline">{pantalla ? "Salir" : "Pantalla completa"}</span>
            </button>
          </div>
        </header>

        {/* En directo ahora (29/11/2026). 05/12/2026 (los tres expertos): la tira fina va arriba, antes de los mandos; las tarjetas grandes, sólo si del Castilla no hay nada con acciones. */}
        <EnDirecto lista={vivosTodos} actual={elegido} grande={eligiendo} onElige={eligeVivo} escudoDe={escudoCategoria} relojActual={partido && !partido.acabado && partido.eventos.length ? relojEn(partido, partido.ultimo) : undefined} />

        {/*
          QUÉ PARTIDO (28/11/2026, el analista: «cualquier partido de Primera RFEF»): los del Castilla (lo que abre),
          los de una jornada (los dos grupos, el del Castilla primero) o los de un equipo. Sale del mismo archivo de
          siempre: nada que bajar de más.
        */}
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
          {/* 05/12/2026 (fútbol, 390 px: cinco filas de mandos antes del contenido): en el móvil, un solo botón que despliega escudo/nombre y Castilla/Jornada/Equipo. */}
          <button type="button" onClick={() => setAjustes((a) => !a)} aria-expanded={ajustes} aria-controls="sala-ajustes" className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold sm:hidden" style={{ border: `1px solid ${ajustes ? "rgba(120,190,255,0.65)" : S.borde}`, color: ajustes ? S.texto : S.suave, background: ajustes ? "rgba(120,190,255,0.16)" : "rgba(255,255,255,0.03)" }}>
            <SlidersHorizontal size={13} aria-hidden /> Ajustes de la sala
            {fuente === "castilla" && <span style={{ color: S.tenue }}>· {modoLista === "castilla" ? "Castilla" : modoLista === "jornada" ? "Jornada" : "Equipo"}</span>}
          </button>
          <div id="sala-ajustes" className={`${ajustes ? "flex" : "hidden"} w-full min-w-0 flex-wrap items-center gap-2 sm:flex sm:w-auto`}>
          <span className="contents sm:hidden">
            <SelectorModoEquipo />
          </span>
          {fuente === "castilla" && (
            <div className="flex shrink-0 rounded-full p-0.5" role="group" aria-label="Qué partidos" style={{ border: `1px solid ${S.borde}`, background: "rgba(255,255,255,0.03)" }}>
              {(
                [
                  ["castilla", "Castilla"],
                  ["jornada", "Jornada"],
                  ["equipo", "Equipo"],
                ] as [ModoLista, string][]
              ).map(([m, t]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={modoLista === m}
                  onClick={() => {
                    if (m === modoLista) return;
                    const jorn = m === "jornada" ? (liga.jornadaDe.get(elegido) ?? (jornadaSel || liga.jornadas[0] || 0)) : jornadaSel;
                    const delPartido = (todas.find((x) => x.partido === elegido)?.equipos ?? []).find((e) => e !== CASTILLA_EN_OPTA) ?? "";
                    const eq = m === "equipo" ? equipoSel || delPartido || liga.equipos.find((e) => e !== CASTILLA_EN_OPTA) || "" : equipoSel;
                    cambiaLista(m, jorn, eq);
                  }}
                  className="min-h-[32px] rounded-full px-3 py-1 text-[12px] font-semibold"
                  style={{ background: modoLista === m ? "rgba(120,190,255,0.22)" : "transparent", color: modoLista === m ? S.texto : S.suave }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          </div>
          {fuente === "castilla" && modoLista === "jornada" && liga.jornadas.length > 0 && (
            <>
              <label className="sr-only" htmlFor="sala-jornada">
                Jornada
              </label>
              <select id="sala-jornada" value={jornadaSel} onChange={(e) => cambiaLista("jornada", Number(e.target.value), equipoSel)} className="min-h-[32px] rounded-full px-3 py-1.5 text-[12px] font-semibold" style={{ background: "#0A1730", color: S.texto, border: `1px solid ${S.borde}` }}>
                {liga.jornadas.map((j) => (
                  <option key={j} value={j}>
                    Jornada {j}
                  </option>
                ))}
              </select>
            </>
          )}
          {fuente === "castilla" && modoLista === "equipo" && liga.equipos.length > 0 && (
            <>
              <label className="sr-only" htmlFor="sala-equipo">
                Equipo
              </label>
              <select id="sala-equipo" value={equipoSel} onChange={(e) => cambiaLista("equipo", jornadaSel, e.target.value)} className="min-h-[32px] max-w-[min(16rem,60vw)] rounded-full px-3 py-1.5 text-[12px] font-semibold" style={{ background: "#0A1730", color: S.texto, border: `1px solid ${S.borde}` }}>
                {(liga.dosGrupos ? [0, 1] : [0]).map((g) => {
                  const suyos = liga.equipos.filter((e) => (liga.grupoDe.get(e) ?? 0) === g);
                  const opciones = suyos.map((e) => (
                    <option key={e} value={e}>
                      {nombreLista(e)}
                    </option>
                  ));
                  return liga.dosGrupos ? (
                    <optgroup key={g} label={g === 0 ? "Grupo del Castilla" : "El otro grupo"}>
                      {opciones}
                    </optgroup>
                  ) : (
                    opciones
                  );
                })}
              </select>
            </>
          )}
          <label className="sr-only" htmlFor="sala-partido">
            Partido
          </label>
          <select
            id="sala-partido"
            value={elegido}
            onChange={(e) => {
              /* Lo elegido a mano se abre aunque no tenga acciones. */
              autoSalta.current = false;
              setPartido(null);
              setElegido(e.target.value);
            }}
            /* 30/11/2026 (jueces a 390 px: «29 nov · Rayo Maj…» cortado): en el móvil, su propia fila a todo el ancho. */
            className="min-h-[32px] min-w-0 max-w-full flex-1 basis-full rounded-full px-3 py-1.5 text-[13px] font-semibold sm:max-w-[26rem] sm:flex-none sm:basis-auto"
            style={{ background: "#0A1730", color: S.texto, border: `1px solid ${S.borde}` }}
          >
            {(() => {
              /* 30/11/2026: los que ya se sabe que no traen acciones, atenuados y con «· sin acciones». */
              const opcion = (x: EntradaArchivo) => (
                <option key={x.partido} value={x.partido} style={sinAcciones.has(x.partido) ? { color: "rgba(214,228,255,0.5)" } : undefined}>
                  {vivos.has(x.partido) ? "● EN DIRECTO · " : ""}
                  {fechaCorta(x.fecha)} · {(x.equipos ?? []).map(nombreLista).join(" – ")}
                  {x.goles?.length === 2 && x.goles.every((g) => g != null) ? `  ${x.goles.join("-")}` : ""}
                  {sinAcciones.has(x.partido) ? " · sin acciones" : ""}
                </option>
              );
              if (fuente !== "castilla" || modoLista !== "jornada" || !liga.dosGrupos) return lista.map(opcion);
              return [0, 1].map((g) => {
                const suyos = lista.filter((x) => (liga.grupoDe.get(x.equipos?.[0] ?? "") ?? 0) === g);
                return suyos.length ? (
                  <optgroup key={g} label={g === 0 ? "Grupo del Castilla" : "El otro grupo"}>
                    {suyos.map(opcion)}
                  </optgroup>
                ) : null;
              });
            })()}
          </select>
        </div>

        {/*
          A UN TOQUE, con el partido ya elegido (28/11/2026, jueces de estilo). En el móvil, una sola fila que se
          desplaza (antes, tres filas que empujaban el marcador). Del Castilla: análisis, plan, informe, coding,
          goles y ABP del rival. De otros dos equipos del grupo: la plantilla y los goles de cada uno. Del otro
          grupo o del primer equipo, nada: no hay pantalla nuestra que abrir.
        */}
        {partido && fuente === "castilla" && !pantalla && (() => {
          type Enlace = { href: string; texto: string };
          let enlaces: Enlace[] = [];
          if (partido.nuestro) {
            const rivalNombre = partido.nuestro === "L" ? partido.visitante.nombre : partido.local.nombre;
            const corto = nombreLista(rivalNombre);
            /*
             * 05/12/2026 (los tres expertos): cada enlace con el rival ya elegido, con la llave que lee cada
             * pantalla (?rival=ID de la hoja en plan y scout colectivo; ?equipo=NOMBRE en plantillas, coding, ABP
             * y duelos). Microciclos no lee rival: su informe post sólo se pide si éste es el último partido jugado.
             */
            const eq = encodeURIComponent(rivalNombre);
            enlaces = [
              partido.fecha ? { href: urlPostDelPartido(partido.fecha, rivalNombre), texto: "Análisis del partido" } : null,
              plan?.id ? { href: `/match-preparation?rival=${encodeURIComponent(plan.id)}`, texto: "Plan de partido" } : null,
              { href: `/rivals?equipo=${eq}`, texto: `Ficha de ${corto}` },
              plan?.id ? { href: `/scout-rival-collective?rival=${encodeURIComponent(plan.id)}`, texto: `Cómo juega ${corto}` } : null,
              partido.acabado && partido.id === ultimoJugado ? { href: "/microcycles?informe=post", texto: "Informe post" } : { href: "/microcycles", texto: "Microciclos" },
              { href: `/coding?equipo=${eq}`, texto: "Coding" },
              { href: urlGolesDelEquipo(rivalNombre), texto: `Goles de ${corto} en vídeo` },
              { href: `/scout-rival-abp?equipo=${eq}`, texto: `ABP de ${corto}` },
            ].filter((x): x is Enlace => x !== null);
          } else {
            for (const e of [partido.local.nombre, partido.visitante.nombre]) {
              if (!delGrupo(e)) continue;
              enlaces.push({ href: `/rivals?equipo=${encodeURIComponent(e)}`, texto: `Plantilla de ${nombreLista(e)}` }, { href: urlGolesDelEquipo(e), texto: `Goles de ${nombreLista(e)} en vídeo` });
            }
          }
          if (!enlaces.length) return null;
          return (
            /*
             * 11/12/2026 (análisis y marketing: «ocho enlaces en dos filas antes del marcador», «se cortan con
             * una flecha»): cuatro a la vista (análisis, plan, ficha, ABP) y el resto en «Más», todo partido en
             * líneas, sin desplazamiento lateral.
             */
            (() => {
              const primero = (x: Enlace) => /^(Análisis del partido|Plan de partido|Ficha de |ABP de |Plantilla de )/.test(x.texto);
              const vista = [...enlaces.filter(primero), ...enlaces.filter((x) => !primero(x))].slice(0, 4);
              const mas = enlaces.filter((x) => !vista.includes(x));
              const pastilla = (x: Enlace) => (
                <Link key={x.href} href={x.href} className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave, background: "rgba(255,255,255,0.03)" }}>
                  <ArrowUpRight size={13} aria-hidden style={{ color: S.oro }} /> {x.texto}
                </Link>
              );
              return (
                <>
                {/* 14/12/2026 (3.ª vuelta, análisis a 390 px): en el móvil, todos en una sola fila que se desliza, para que el marcador suba. */}
                <nav aria-label="A un toque" className="sala-desliza mt-2 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 pr-10 sm:hidden">
                  {[...vista, ...mas].map(pastilla)}
                </nav>
                <nav aria-label="A un toque" className="mt-2 hidden min-w-0 flex-wrap items-center gap-1.5 sm:flex">
                  {vista.map(pastilla)}
                  {mas.length > 0 && (
                    <details className="group min-w-0 open:w-full">
                      <summary className="inline-flex min-h-[32px] cursor-pointer list-none items-center gap-1 rounded-full px-3 py-1 text-[12px] font-semibold [&::-webkit-details-marker]:hidden" style={{ border: `1px solid ${S.borde}`, color: S.texto, background: "rgba(255,255,255,0.06)" }}>
                        Más ({mas.length}) <span aria-hidden className="transition group-open:rotate-90">›</span>
                      </summary>
                      <span className="mt-1.5 flex w-full flex-wrap gap-1.5">{mas.map(pastilla)}</span>
                    </details>
                  )}
                </nav>
                </>
              );
            })()
          );
        })()}

        {/* El marcador, antes que la barra de la repetición (28/11/2026, marketing: en el móvil se veía tras cinco filas de mandos). */}
        {/* 30/11/2026 (jueces): sin acciones, sólo el marcador oficial y una tarjeta clara; nada de reloj, xG ni barras a cero. */}
        {/* 05/12/2026 (los tres expertos): sin el Castilla en juego, la sala abre su último partido con acciones y lo dice. */}
        {fuente === "castilla" && partido?.nuestro && partido.acabado && !castillaEnJuego && partido.id === ultimoConAccionesCastilla && (
          <p className="mt-3 text-[12px] font-bold uppercase tracking-[0.12em] [overflow-wrap:anywhere]" style={{ color: S.suave }}>
            El Castilla no juega ahora · su último partido{partido.id !== ultimoJugado ? " con acciones de Opta" : ""}{partido.fecha ? `, ${fechaCorta(partido.fecha)}` : ""}
            {/* 14/12/2026 (3.ª vuelta, marketing): la base de «suele» en la misma línea. */}
            {habYo?.n ? <span className="font-semibold normal-case tracking-normal" style={{ color: S.tenue }}> · «suele» = media de sus {Math.min(habYo.n, habEl?.n ?? habYo.n)} últimos partidos de Opta</span> : null}
            {vivosTodos.length > 0 && <span className="font-semibold normal-case tracking-normal" style={{ color: S.tenue }}> · arriba, los partidos en directo</span>}
          </p>
        )}
        {sinEventos && partido && (
          <div className="mt-3">
            <SinAcciones
              p={partido}
              enJuego={enDirecto}
              analisisHref={fuente === "castilla" && partido.nuestro && partido.fecha ? urlPostDelPartido(partido.fecha, partido.nuestro === "L" ? partido.visitante.nombre : partido.local.nombre) : undefined}
              onUltimo={
                ultimoConAcciones
                  ? () => {
                      eligeSolo();
                      setPartido(null);
                      setElegido(ultimoConAcciones);
                    }
                  : undefined
              }
            />
          </div>
        )}
        {!eligiendo && !sinEventos && paneles?.cabeza && <div className="mt-3">{paneles.cabeza}</div>}

        {/* LA BARRA DE LA REPETICIÓN (28/11/2026, jueces de estilo): antes iba fija al pie de la ventana y tapaba
            la parte alta del campo (escritorio) y el rótulo del resultado justo (móvil). Ahora tiene su hueco en el
            flujo, bajo el marcador, y se queda pegada arriba al bajar: no se monta sobre nada. */}
        {!eligiendo && partido && calculo && !sinEventos && (
          <div className="sala-barra sticky top-0 z-30 -mx-3 mt-3 sm:-mx-6" style={{ background: "linear-gradient(180deg, #030812 78%, rgba(3,8,18,0.92))", borderBottom: "1px solid rgba(120,170,255,0.14)" }}>
            {/* En el móvil, dos filas: la línea del tiempo a todo el ancho arriba y los mandos debajo. */}
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-0.5 px-3 pb-2 pt-1 sm:flex-nowrap sm:gap-y-0 sm:px-6 sm:py-2">
              <button type="button" onClick={alterna} className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: "linear-gradient(135deg, #3D8BFF, #2BE3A0)", color: "#031020", boxShadow: "0 0 24px rgba(80,170,255,0.6)" }} aria-label={reproduce ? "Pausa" : "Repetir"} title="Espacio">
                {reproduce ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <select value={velocidad} onChange={(e) => setVelocidad(Number(e.target.value))} aria-label="Velocidad de la repetición" className="min-h-[32px] rounded-full px-2 py-1 font-mono text-[12px]" style={{ background: "#0A1730", color: S.texto, border: `1px solid ${S.borde}` }}>
                {VELOCIDADES.map((v) => (
                  <option key={v} value={v}>
                    ×{v}
                  </option>
                ))}
              </select>
              {/* 28/11/2026 (análisis): qué es cada marca de la línea del tiempo (arriba el local, abajo el visitante). */}
              <span className="flex min-w-0 shrink items-center gap-x-2 text-[11px] leading-tight sm:order-last" style={{ color: S.tenue }} aria-label="Leyenda de la línea del tiempo">
                <span className="whitespace-nowrap">⚽ gol</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="inline-block h-2.5 w-1.5 rounded-[1px]" style={{ background: "#F5D547" }} />tarjeta</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap"><span className="inline-block h-2.5 w-1.5 rounded-[1px]" style={{ background: "rgba(255,255,255,0.7)" }} />cambio</span>
                {/* 30/11/2026: arriba el local y abajo el visitante, cada uno con su escudo y/o nombre. */}
                <span className="hidden items-center gap-1 whitespace-nowrap lg:inline-flex">· arriba <NombreEquipo p={partido} l="L" lado={13} /> · abajo <NombreEquipo p={partido} l="V" lado={13} /></span>
              </span>
              <div className="order-first w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
                <Linea
                  p={partido}
                  t={t}
                  max={Math.max(partido.ultimo, 1)}
                  hitos={calculo.hitosTodos}
                  final={modo === "final"}
                  enlace={enlaceJugador}
                  onCambia={(m) => {
                    setSiguiendo(false);
                    setReproduce(false);
                    setT(m);
                  }}
                />
              </div>
              {/* 29/11/2026 (marketing): el resultado, siempre a la vista al bajar (la barra va pegada arriba). */}
              <span className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[15px] font-bold tabular-nums sm:inline-flex" style={{ color: S.texto }} aria-label="Resultado">
                <NombreEquipo p={partido} l="L" lado={18} className="flex-row-reverse font-sans" /> {calculo.c.L.goles}-{calculo.c.V.goles} <NombreEquipo p={partido} l="V" lado={18} className="font-sans" />
              </span>
              {/* El mismo reloj que el marcador («45+2′», «90+3′»). */}
              <span className="ml-auto w-16 text-right font-mono text-[14px] font-bold tabular-nums sm:ml-0">{relojEn(partido, Math.min(t, partido.ultimo - 0.01))}</span>
              {enDirecto && !siguiendo && (
                <button
                  type="button"
                  onClick={() => {
                    setReproduce(false);
                    setSiguiendo(true);
                  }}
                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-bold"
                  style={{ background: "rgba(255,60,90,0.18)", color: "#FF6B86", border: "1px solid rgba(255,80,110,0.5)" }}
                >
                  <SkipForward size={13} aria-hidden /> Al directo
                </button>
              )}
            </div>
            {/* 29/11/2026 (los tres jueces): «Ir a» pegada con la barra, deslizable en el móvil y con el bloque que se ve resaltado. */}
            {paneles && (
              /* 30/11/2026 (jueces a 390 px): el «⋮» flotante (abajo a la derecha) tapaba el último bloque; en el móvil la fila deja su hueco a la derecha. */
              /* 07/12/2026 (jueces a 390 px: «se corta sin aviso»): flecha en el borde mientras quede algo y la pestaña vista, siempre a la vista. */
              /* 11/12/2026 (jueces a 390 px: «la barra de pestañas queda recortada»): en el móvil se partía en líneas. 27/12/2026 (marketing: «tres filas a 390 px»): una sola fila deslizable con su flecha y fundido (FilaDesliza). */
              <FilaDesliza etiqueta="Ir a" fuera="mx-auto max-w-[1600px]" derecha={40} activo={bloqueVisto} className="flex min-w-0 flex-nowrap items-center gap-1 overflow-x-auto pb-2 pl-3 pr-12 [scrollbar-width:none] sm:gap-1.5 sm:px-6">
                {irA.map(([id, texto]) => {
                  const activo = bloqueVisto === id;
                  return (
                    <a
                      key={id}
                      href={`#${id}`}
                      aria-current={activo ? "true" : undefined}
                      /* 30/11/2026: «xG y probabilidad» va plegado; saltar a él lo abre (antes se llegaba a un título cerrado). */
                      onClick={() => {
                        const el = document.getElementById(id);
                        if (el instanceof HTMLDetailsElement) el.open = true;
                      }} className="inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-semibold sm:px-3.5 sm:text-[14px]" style={{ border: `1px solid ${activo ? "rgba(233,196,106,0.8)" : S.borde}`, color: activo ? S.texto : S.suave, background: activo ? "rgba(233,196,106,0.16)" : "rgba(255,255,255,0.03)" }}>
                      {texto}
                    </a>
                  );
                })}
                {/* 01/12/2026 (S23): fuera la «›» pegada a 48 px del borde, que caía entre dos bloques («Líneas › Duelos»); avisa el fundido de .sala-desliza y, desde el 07/12, la flecha de FilaDesliza (en el borde, sobre el difuminado). */}
              </FilaDesliza>
            )}
          </div>
        )}

        {cargando && <p className="py-24 text-center text-[14px]" style={{ color: S.tenue }}>Abriendo la sala…</p>}
        {!cargando && !lista.length && (
          <p className="py-24 text-center text-[14px]" style={{ color: S.tenue }}>
            {/* 30/11/2026: sin pasar a minúsculas («de 1.ª rfef»). */}
            {modoLista === "castilla" || fuente !== "castilla" ? `Todavía no hay partidos guardados en «${FUENTES[fuente].nombre}».` : "En el archivo de Opta no hay partidos con esta elección: prueba otra jornada u otro equipo."}
          </p>
        )}
        {!cargando && lista.length > 0 && !partido && <p className="py-24 text-center text-[14px]" style={{ color: S.tenue }}>{error || "Cargando el partido…"}</p>}

        {/* 30/11/2026: un partido sin ningún evento todavía (recién empezado o sin publicar) no enseña paneles vacíos: lo dice la tarjeta de arriba. */}
        {!eligiendo && !sinEventos && paneles?.cuerpo}
      </div>

    </div>
    </EscudosSala>
  );
}
