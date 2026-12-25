/**
 * LA JUGADA QUE ROMPE (Laboratorio, sólo admin, 15/12/2026).
 *
 * Inspirado en los rótulos «Astra» de LaLiga TV: la estela amarilla de la
 * conducción del jugador y la tarjeta con «rivales superados», «desde medio
 * campo» y el remate. Aquí, sin tracking: sólo el evento a evento de Opta
 * (`opta:directo:<partido>`), así que la trayectoria entre eventos es
 * aproximada y cada rótulo que se estima lo dice («est.» o «≈»).
 *
 * Definiciones (propuesta de los expertos de fútbol y de análisis):
 *
 * - Secuencia de posesión: eventos seguidos de un equipo en la misma parte.
 *   La corta una acción del rival que gana o toca el balón (pase,
 *   recuperación, intercepción, despeje, blocaje…), una falta, un córner o
 *   una falta señalada, un saque de banda, un hueco de más de 20 s o un
 *   remate (que entra y la cierra). No la cortan los intentos del rival que
 *   no se quedan el balón (entrada fallida, duelo aéreo perdido, pase
 *   bloqueado).
 * - ABP: la secuencia que empieza en un córner, una falta (o penalti) o un
 *   saque de banda; o la que acaba en un remate que Opta marca de jugada a
 *   balón parado. No entra.
 * - La jugada del jugador: desde que le llega el balón (el final del pase de
 *   un compañero, o su primera acción) hasta que acaba la secuencia.
 * - Conducción: como en `lib/rivals/amenaza-xt.ts` (de dónde le llega el
 *   balón a dónde hace su siguiente acción, 10 s como mucho y 5 m o más).
 * - Entra si tiene ≥ 3 eventos propios o una conducción, y gana ≥ 20 m o
 *   entra en el área. La mejor: mayor ΣΔxT; si dos están a ±0,02, la de más
 *   metros.
 * - Metros ganados: Δx hacia portería × 1,05 (m), del punto donde recibe al
 *   punto donde deja el balón (fin de su último pase acertado, su remate o
 *   su última acción).
 * - Líneas superadas (est.): la altura de la defensa y del medio del rival
 *   en ese partido es la mediana de la x de sus acciones defensivas por
 *   línea (puesto de Opta); superada si empieza detrás y termina delante.
 * - Rivales dejados atrás: regates ganados + duelos aéreos ganados en su
 *   jugada (nunca «rivales superados»: no sabemos dónde estaban los demás).
 * - Desde medio campo (≈ s): del momento en que el balón pasa la mitad
 *   (interpolado entre eventos) al remate o a la entrada en el área. Si la
 *   jugada ya empieza en campo rival, desde su primer evento.
 * - xT: ΣΔxT de pases acertados en juego y conducciones de la jugada, con la
 *   rejilla de Karun Singh de `lib/rivals/amenaza-xt.ts`.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { CONDUCCION_MAX_S, CONDUCCION_MIN_M, amenazaDelPartido, xtEn } from "@/lib/rivals/amenaza-xt";
import { enArea } from "@/lib/opta-eventos";
import { CASTILLA_OPTA, aObjetos, num, type TablaOpta } from "@/lib/opta";
import { esPaseEnJuego, esToque, leeEventos, leeJugadores, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";

/** El evento del directo con lo que `leeEventos` no lee: si el remate fue bloqueado y la marca de ABP del remate. */
export type EventoJQR = EventoDirecto & { bloqueado: boolean; jugada: string };

/** Como `leeEventos` (mismas filas, mismo orden: las que traen x e y) y con `bloqueado` y `jugada`. */
export function leeEventosJQR(t: TablaOpta | null | undefined): EventoJQR[] {
  const base = leeEventos(t);
  if (!t || !base.length) return [];
  const c = (n: string) => t.cols.indexOf(n);
  const [iX, iY, iB, iJ] = ["x", "y", "bloqueado", "jugada"].map(c);
  const salida: EventoJQR[] = [];
  let k = 0;
  for (const f of t.filas) {
    if (num(f[iX]) == null || num(f[iY]) == null) continue;
    const e = base[k++];
    if (!e) break;
    salida.push({ ...e, bloqueado: iB >= 0 && num(f[iB]) === 1, jugada: iJ >= 0 ? String(f[iJ] ?? "") : "" });
  }
  return salida;
}

/** Lo que se mira de cada uno. */
export const MIN_METROS = 20;
export const MIN_EVENTOS_PROPIOS = 3;
export const EMPATE_XT = 0.02;
export const PARTIDOS_RIVAL = 5;
export const JUGADORES_RIVAL = 3;
export const JUGADAS_POR_JUGADOR = 5;
/** Hueco que corta una secuencia aunque no haya evento del rival (balón fuera sin registrar). */
const HUECO_MAX_S = 20;
/** Acciones defensivas mínimas de una línea para dar su altura. */
const MIN_ACCIONES_LINEA = 5;

const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);
/** Del rival, no cortan nuestra posesión (no se quedan el balón). */
const RIVAL_NO_CORTA = new Set(["Challenge", "AttemptedTackle", "BlockedPass", "Card", "SubstitutionOn", "SubstitutionOff"]);
/** Reanudaciones de balón parado (las marca Opta para los dos equipos). */
const MARCA_ABP = new Set(["Corner", "FreeKick"]);
/** Lo que no cuenta como evento propio con balón (como en amenaza-xt). */
const NO_TOCA = new Set(["Foul", "Challenge", "AttemptedTackle", "Card", "SubstitutionOn", "SubstitutionOff", "Clearance"]);
const DEFENSIVAS = new Set(["Tackle", "Interception", "BallRecovery", "Clearance", "Aerial", "BlockedPass", "Challenge"]);

const metrosEntre = (x1: number, y1: number, x2: number, y2: number) => Math.hypot(((x2 - x1) / 100) * 105, ((y2 - y1) / 100) * 68);
const mediana = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export type PartidoJQR = {
  partido: string;
  /** AAAA-MM-DD. */
  fecha: string;
  /** El equipo cuyas jugadas se buscan. */
  teamId: string;
  equipo: string;
  rivalId: string;
  rival: string;
  eventos: EventoJQR[];
  jugadores: JugadorDirecto[];
};

export type TramoJQR = {
  tipo: "conduccion" | "pase" | "remate";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Del jugador (estela amarilla) o de un compañero. */
  suyo: boolean;
  ok: boolean;
  /** xT que suma (0 si no cuenta). */
  xt: number;
  /** Segundo de partido (reloj de Opta) en que empieza y acaba el tramo. */
  t1: number;
  t2: number;
};

/**
 * Lo que va pasando en la jugada, con su segundo (15/12/2026): el vídeo y el
 * campo lo van poniendo a la vez («que vaya poniendo los datos»).
 */
export type HitoJQR = {
  t: number;
  tipo: "arranca" | "medio" | "linea" | "regate" | "duelo" | "area" | "remate" | "final";
  texto: string;
};

export type FinalJQR =
  | {
      remate: true;
      tipo: string;
      resultado: string;
      gol: boolean;
      /** Del rematador: puede no ser el jugador de la jugada. */
      rematadorId: string;
      rematador: string;
      dePrimeras: boolean;
      xG: number | null;
      parte: number;
      segundo: number;
    }
  | { remate: false; texto: string };

export type Jugada = {
  id: string;
  partido: string;
  fecha: string;
  equipo: string;
  rival: string;
  jugadorId: string;
  jugador: string;
  dorsal: string;
  parte: number;
  /** Segundo de partido del primer evento de la jugada (reloj de Opta). */
  segundo: number;
  minuto: number;
  metros: number;
  entraArea: boolean;
  /** null si no hay acciones suficientes del rival para estimar sus líneas. */
  lineas: number | null;
  alturas: { defensa: number | null; medio: number | null };
  regates: number;
  duelos: number;
  desde: { s: number; desdeMedio: boolean; hasta: "remate" | "área" } | null;
  final: FinalJQR;
  xt: number;
  xtSuyo: number;
  propios: number;
  conducciones: number;
  tramos: TramoJQR[];
  inicio: { x: number; y: number };
  fin: { x: number; y: number };
  /** Segundo en que le llega el balón, en que deja el balón (su última acción) y en que acaba la jugada. */
  t0: number;
  tSuyo: number;
  tFin: number;
  /** El balón, punto a punto con su segundo (interpolado entre eventos). */
  trayecto: { t: number; x: number; y: number }[];
  hitos: HitoJQR[];
  /** Cómo le llega (15/12/2026, experto de fútbol): tras un robo de su equipo (≤ 10 s), de un pase o la gana él. */
  gatillo: { tipo: "robo" | "pase" | "propia"; texto: string; deId?: string; de?: string };
  /** Con quién conecta: el que remata si no es él, o el que recibe su último pase acertado. */
  socio: { id: string; nombre: string; como: "remata" | "recibe" } | null;
  /** Carril donde arranca y zona donde deja el balón (5 carriles de Opta). */
  carrilInicio: Carril;
  carrilFin: Carril;
  finEnArea: boolean;
  /** ≈ km/h del avance hacia portería mientras la lleva él (metros / segundos × 3,6); null con menos de 1 s. */
  ritmo: number | null;
};

/** Los cinco carriles (y de Opta, desde el que ataca: 0 = su derecha). */
export type Carril = "banda derecha" | "carril interior derecho" | "carril central" | "carril interior izquierdo" | "banda izquierda";
export const carrilDe = (y: number): Carril => (y < 21.1 ? "banda derecha" : y < 36.8 ? "carril interior derecho" : y <= 63.2 ? "carril central" : y <= 78.9 ? "carril interior izquierdo" : "banda izquierda");

type Cadena = { teamId: string; abp: boolean; evs: EventoJQR[] };

/** Las secuencias de posesión de los dos equipos, en orden. */
export function secuencias(eventos: EventoJQR[]): Cadena[] {
  const ev = eventos.map((e, i) => ({ e, i })).sort((a, b) => a.e.parte - b.e.parte || a.e.segundo - b.e.segundo || a.i - b.i).map((v) => v.e);
  const salida: Cadena[] = [];
  /* En un objeto: TypeScript no sigue los cambios hechos dentro de `cierra`. */
  const h: { actual: Cadena | null } = { actual: null };
  /* Marca de ABP pendiente: el siguiente evento de ese equipo abre una secuencia a balón parado. */
  let abpPara: string | null = null;
  const cierra = () => {
    if (h.actual?.evs.length) salida.push(h.actual);
    h.actual = null;
  };
  for (const e of ev) {
    if (!e.teamId) continue;
    if (MARCA_ABP.has(e.tipo)) {
      cierra();
      if (e.ok) abpPara = e.teamId;
      continue;
    }
    if (e.tipo === "Foul") {
      cierra();
      continue;
    }
    const cur = h.actual;
    if (cur) {
      const previo = cur.evs[cur.evs.length - 1];
      if (cur.teamId !== e.teamId || e.parte !== previo.parte) {
        /* Del rival: corta si se queda o toca el balón. */
        const noCorta = cur.teamId !== e.teamId && e.parte === previo.parte && (RIVAL_NO_CORTA.has(e.tipo) || ((e.tipo === "Aerial" || e.tipo === "Tackle") && !e.ok));
        if (noCorta) continue;
        cierra();
      } else if (e.segundo - previo.segundo > HUECO_MAX_S) cierra();
    }
    /* Sin sitio (0,0): no abre ni alarga. */
    if (e.x === 0 && e.y === 0) continue;
    const banda = e.tipo === "Pass" && e.saque === "banda";
    if (banda || e.saque === "puerta") cierra();
    let abierta = h.actual;
    if (!abierta) {
      abierta = h.actual = { teamId: e.teamId, abp: banda || abpPara === e.teamId, evs: [] };
      abpPara = null;
    }
    abierta.evs.push(e);
    if (TIROS.has(e.tipo)) cierra();
  }
  cierra();
  return salida;
}

/** Altura (en el sentido del que ataca, 0-100) de la defensa y el medio del equipo `defiende`. */
export function alturasRival(p: Pick<PartidoJQR, "eventos" | "jugadores">, defiende: string): { defensa: number | null; medio: number | null } {
  const puesto = new Map(p.jugadores.filter((j) => j.teamId === defiende).map((j) => [j.id, j.puesto]));
  const def: number[] = [];
  const med: number[] = [];
  for (const e of p.eventos) {
    if (e.teamId !== defiende || !DEFENSIVAS.has(e.tipo) || (e.x === 0 && e.y === 0)) continue;
    const pu = puesto.get(e.jugadorId);
    /* La x de Opta va desde quien hace la acción: para el que ataca es 100 − x. */
    if (pu === "Defender") def.push(100 - e.x);
    else if (pu === "Midfielder") med.push(100 - e.x);
  }
  return { defensa: def.length >= MIN_ACCIONES_LINEA ? mediana(def) : null, medio: med.length >= MIN_ACCIONES_LINEA ? mediana(med) : null };
}

const RESULTADO: Record<string, string> = { Goal: "Gol", Miss: "Fuera", Post: "Al palo", AttemptSaved: "Parado" };
const TIPO_FIN: Record<string, string> = { Dispossessed: "pierde el balón", TakeOn: "regate que no sale", BallTouch: "control que se va", OffsidePass: "fuera de juego" };

function finalDe(evs: EventoJQR[], nombre: (id: string) => string, entraArea: boolean): FinalJQR {
  const u = evs[evs.length - 1];
  if (TIROS.has(u.tipo)) {
    const prev = evs[evs.length - 2];
    /* «De primeras»: Opta no da el cualificador en el directo; regla: el pase acertado al rematador justo antes, sin toque propio entre medias (mismo sitio, ≤ 2 s). */
    const dePrimeras = Boolean(
      prev && prev.tipo === "Pass" && prev.ok && prev.receptorId === u.jugadorId && prev.finX != null && prev.finY != null && u.segundo - prev.segundo <= 2 && metrosEntre(prev.finX, prev.finY, u.x, u.y) < 4,
    );
    const bloqueado = u.tipo === "AttemptSaved" && u.bloqueado;
    return {
      remate: true,
      tipo: u.tipo,
      resultado: bloqueado ? "Bloqueado" : (RESULTADO[u.tipo] ?? u.tipo),
      gol: u.tipo === "Goal",
      rematadorId: u.jugadorId,
      rematador: nombre(u.jugadorId),
      dePrimeras,
      xG: u.xG,
      parte: u.parte,
      segundo: u.segundo,
    };
  }
  if (u.tipo === "Pass" && !u.ok) return { remate: false, texto: entraArea ? "Pisa el área; el último pase no llega" : "Sin remate: el último pase no llega" };
  const t = TIPO_FIN[u.tipo];
  if (t) return { remate: false, texto: entraArea ? `Pisa el área; ${t}` : `Sin remate: ${t}` };
  return { remate: false, texto: entraArea ? "Pisa el área sin rematar" : "Sin remate" };
}

/** Todas las jugadas que entran de `p.teamId` en un partido. */
export function jugadasDelPartido(p: PartidoJQR): Jugada[] {
  const nombres = new Map(p.jugadores.map((j) => [j.id, j]));
  const nombre = (id: string) => nombres.get(id)?.nombre || "—";
  const alturas = alturasRival(p, p.rivalId);
  const salida: Jugada[] = [];

  for (const c of secuencias(p.eventos)) {
    if (c.teamId !== p.teamId || c.abp) continue;
    const evs = c.evs;
    const ultimo = evs[evs.length - 1];
    if (TIROS.has(ultimo.tipo) && ultimo.jugada) continue;

    /* Las conducciones y los pases de toda la secuencia (de quien sean). */
    const conduccion: ({ x: number; y: number } | null)[] = evs.map((e, k) => {
      const prev = evs[k - 1];
      if (!prev || e.segundo - prev.segundo > CONDUCCION_MAX_S || !esToque(e) || NO_TOCA.has(e.tipo) || e.saque) return null;
      let o: { x: number; y: number } | null = null;
      if (prev.tipo === "Pass" && prev.ok && prev.receptorId === e.jugadorId && prev.finX != null && prev.finY != null) o = { x: prev.finX, y: prev.finY };
      else if (prev.jugadorId === e.jugadorId && prev.tipo !== "Pass" && esToque(prev) && !NO_TOCA.has(prev.tipo)) o = { x: prev.x, y: prev.y };
      return o && metrosEntre(o.x, o.y, e.x, e.y) >= CONDUCCION_MIN_M ? o : null;
    });

    const quienes = new Set(evs.filter((e) => e.jugadorId && !NO_TOCA.has(e.tipo)).map((e) => e.jugadorId));
    for (const pid of quienes) {
      const primero = evs.findIndex((e) => e.jugadorId === pid && !NO_TOCA.has(e.tipo));
      let ultimoSuyo = -1;
      for (let k = evs.length - 1; k >= 0; k--)
        if (evs[k].jugadorId === pid && !NO_TOCA.has(evs[k].tipo)) {
          ultimoSuyo = k;
          break;
        }
      const prePase = evs[primero - 1];
      const recibe = prePase && prePase.tipo === "Pass" && prePase.ok && prePase.receptorId === pid && prePase.finX != null && prePase.finY != null;
      const inicio = recibe ? { x: prePase.finX!, y: prePase.finY! } : { x: evs[primero].x, y: evs[primero].y };
      const tInicio = recibe ? Math.min(evs[primero].segundo, prePase.segundo + 1) : evs[primero].segundo;

      const tramos: TramoJQR[] = [];
      let propios = 0;
      let conducciones = 0;
      let regates = 0;
      let duelos = 0;
      let entraArea = false;
      for (let k = primero; k < evs.length; k++) {
        const e = evs[k];
        const suyo = e.jugadorId === pid;
        const o = conduccion[k];
        const tPrev = k === primero && recibe ? tInicio : Math.min(e.segundo, (evs[k - 1]?.segundo ?? e.segundo) + (evs[k - 1]?.tipo === "Pass" ? 1 : 0));
        if (o && (k > primero || recibe || !suyo)) {
          const xt = xtEn(e.x, e.y) - xtEn(o.x, o.y);
          tramos.push({ tipo: "conduccion", x1: o.x, y1: o.y, x2: e.x, y2: e.y, suyo, ok: true, xt, t1: tPrev, t2: Math.max(tPrev + 0.5, e.segundo) });
          if (suyo) {
            conducciones++;
            if (enArea(e.x, e.y)) entraArea = true;
          }
        }
        if (suyo && !NO_TOCA.has(e.tipo)) {
          propios++;
          if (enArea(e.x, e.y)) entraArea = true;
          if (e.tipo === "TakeOn" && e.ok) regates++;
          if (e.tipo === "Aerial" && e.ok) duelos++;
        }
        if (esPaseEnJuego(e) && e.finX != null && e.finY != null) {
          const xt = e.ok ? xtEn(e.finX, e.finY) - xtEn(e.x, e.y) : 0;
          const llega = Math.max(e.segundo + 0.6, Math.min(evs[k + 1]?.segundo ?? e.segundo + 1, e.segundo + 4));
          tramos.push({ tipo: "pase", x1: e.x, y1: e.y, x2: e.finX, y2: e.finY, suyo, ok: e.ok, xt, t1: e.segundo, t2: llega });
          if (suyo && e.ok && enArea(e.finX, e.finY)) entraArea = true;
        }
        if (TIROS.has(e.tipo)) tramos.push({ tipo: "remate", x1: e.x, y1: e.y, x2: 100, y2: 50, suyo, ok: e.tipo === "Goal", xt: 0, t1: e.segundo, t2: e.segundo + 0.8 });
      }

      /* Dónde deja el balón: su último pase acertado, su remate o su última acción. */
      const u = evs[ultimoSuyo];
      const fin = u.tipo === "Pass" && u.ok && u.finX != null && u.finY != null ? { x: u.finX, y: u.finY } : { x: u.x, y: u.y };
      const metros = ((fin.x - inicio.x) / 100) * 105;

      if (!(propios >= MIN_EVENTOS_PROPIOS || conducciones > 0)) continue;
      if (!(metros >= MIN_METROS || entraArea)) continue;

      const xt = tramos.reduce((s, t) => s + t.xt, 0);
      const xtSuyo = tramos.filter((t) => t.suyo).reduce((s, t) => s + t.xt, 0);

      let lineas: number | null = null;
      if (alturas.defensa != null || alturas.medio != null) {
        lineas = 0;
        for (const h of [alturas.defensa, alturas.medio]) if (h != null && inicio.x < h && fin.x > h) lineas++;
      }

      /* El reloj del balón: cada evento en su segundo y cada pase acertado llega al segundo del siguiente. */
      const reloj: { t: number; x: number; y: number }[] = [{ t: tInicio, ...inicio }];
      for (let k = primero; k < evs.length; k++) {
        const e = evs[k];
        reloj.push({ t: e.segundo, x: e.x, y: e.y });
        if (e.tipo === "Pass" && e.ok && e.finX != null && e.finY != null) reloj.push({ t: evs[k + 1]?.segundo ?? e.segundo + 1, x: e.finX, y: e.finY });
      }
      let tMedio: number | null = null;
      let desdeMedio = false;
      if (reloj[0].x >= 50) tMedio = reloj[0].t;
      else
        for (let k = 1; k < reloj.length; k++) {
          const a = reloj[k - 1];
          const b = reloj[k];
          if (a.x < 50 && b.x >= 50) {
            tMedio = a.t + ((50 - a.x) / (b.x - a.x)) * (b.t - a.t);
            desdeMedio = true;
            break;
          }
        }
      let tFin: number | null = null;
      let hasta: "remate" | "área" = "área";
      if (TIROS.has(ultimo.tipo)) {
        tFin = ultimo.segundo;
        hasta = "remate";
      } else {
        const enLaCaja = reloj.find((r) => enArea(r.x, r.y));
        if (enLaCaja) tFin = enLaCaja.t;
      }
      const desde = tMedio != null && tFin != null && tFin >= tMedio ? { s: Math.round(tFin - tMedio), desdeMedio, hasta } : null;

      /* Cómo le llega: un robo de su equipo que abre la secuencia (≤ 10 s antes), el pase de un compañero o la gana él. */
      const ROBO = new Set(["BallRecovery", "Interception", "Tackle"]);
      const abre = evs[0];
      let gatillo: Jugada["gatillo"];
      if (ROBO.has(abre.tipo) && abre.ok !== false && evs[primero].segundo - abre.segundo <= 10)
        gatillo = { tipo: "robo", texto: abre.jugadorId === pid ? "Roba él y arranca" : `Tras robo de ${nombre(abre.jugadorId)}`, deId: abre.jugadorId, de: nombre(abre.jugadorId) };
      else if (recibe) gatillo = { tipo: "pase", texto: `Le llega de ${nombre(prePase.jugadorId)}`, deId: prePase.jugadorId, de: nombre(prePase.jugadorId) };
      else gatillo = { tipo: "propia", texto: "La gana él" };

      /* Con quién conecta. */
      let socio: Jugada["socio"] = null;
      if (TIROS.has(ultimo.tipo) && ultimo.jugadorId !== pid) socio = { id: ultimo.jugadorId, nombre: nombre(ultimo.jugadorId), como: "remata" };
      else {
        const suPase = [...evs.slice(primero)].reverse().find((e) => e.jugadorId === pid && e.tipo === "Pass" && e.ok && e.receptorId && e.receptorId !== pid);
        if (suPase?.receptorId) socio = { id: suPase.receptorId, nombre: nombre(suPase.receptorId), como: "recibe" };
      }
      const dt = evs[ultimoSuyo].segundo - tInicio;
      const ritmo = dt >= 1 && metros > 0 ? (metros / dt) * 3.6 : null;

      /* Los hitos, en orden: lo que el vídeo y el campo van poniendo. */
      const hitos: HitoJQR[] = [{ t: tInicio, tipo: "arranca", texto: recibe ? "Le llega el balón" : "Arranca la jugada" }];
      if (desde && desde.desdeMedio && tMedio != null) hitos.push({ t: tMedio, tipo: "medio", texto: "Pasa el medio campo · corre el reloj" });
      const cruce = (h: number) => {
        for (let k = 1; k < reloj.length; k++) {
          const a = reloj[k - 1];
          const b = reloj[k];
          if (a.x < h && b.x >= h) return a.t + ((h - a.x) / (b.x - a.x || 1)) * (b.t - a.t);
        }
        return null;
      };
      for (const [h, nombreLinea] of [
        [alturas.medio, "la línea del medio"],
        [alturas.defensa, "la línea defensiva"],
      ] as [number | null, string][]) {
        if (h == null || !(inicio.x < h && fin.x > h)) continue;
        const t = cruce(h);
        if (t != null) hitos.push({ t, tipo: "linea", texto: `El balón cruza ${nombreLinea} (est.)` });
      }
      for (let k = primero; k < evs.length; k++) {
        const e = evs[k];
        if (e.jugadorId !== pid || !e.ok) continue;
        if (e.tipo === "TakeOn") hitos.push({ t: e.segundo, tipo: "regate", texto: "Regate ganado · deja atrás a su par" });
        if (e.tipo === "Aerial") hitos.push({ t: e.segundo, tipo: "duelo", texto: "Duelo aéreo ganado" });
      }
      const caja = reloj.find((r) => enArea(r.x, r.y));
      if (caja) hitos.push({ t: caja.t, tipo: "area", texto: "Pisa el área" });
      const fn = finalDe(evs, nombre, entraArea);
      if (fn.remate) hitos.push({ t: fn.segundo, tipo: "remate", texto: `${fn.dePrimeras ? "Remate de primeras" : "Remate"}${fn.rematadorId !== pid ? ` de ${fn.rematador}` : ""} · ${fn.resultado}` });
      else hitos.push({ t: ultimo.segundo + 0.5, tipo: "final", texto: fn.texto });
      hitos.sort((a, b) => a.t - b.t);

      const j = nombres.get(pid);
      salida.push({
        id: `${p.partido}:${pid}:${evs[primero].parte}:${evs[primero].segundo}`,
        partido: p.partido,
        fecha: p.fecha,
        equipo: p.equipo,
        rival: p.rival,
        jugadorId: pid,
        jugador: j?.nombre || "—",
        dorsal: j?.dorsal ?? "",
        parte: evs[primero].parte,
        segundo: evs[primero].segundo,
        minuto: Math.floor(evs[primero].segundo / 60) + 1,
        metros,
        entraArea,
        lineas,
        alturas,
        regates,
        duelos,
        desde,
        final: fn,
        xt,
        xtSuyo,
        propios,
        conducciones,
        tramos,
        inicio,
        fin,
        t0: tInicio,
        tSuyo: evs[ultimoSuyo].segundo,
        tFin: ultimo.segundo,
        trayecto: reloj,
        hitos,
        gatillo,
        socio,
        carrilInicio: carrilDe(inicio.y),
        carrilFin: carrilDe(fin.y),
        finEnArea: enArea(fin.x, fin.y),
        ritmo,
      });
    }
  }
  return salida;
}

/**
 * Mejor primero: más xT SUYO (15/12/2026, jueces: el de la jugada entera
 * sumaba lo de los compañeros y no casaba con la lista); a ±0,02, más metros.
 */
export const ordenJugadas = (a: Jugada, b: Jugada) => (Math.abs(a.xtSuyo - b.xtSuyo) > EMPATE_XT ? b.xtSuyo - a.xtSuyo : b.metros - a.metros);

export type JugadorJQR = {
  jugadorId: string;
  jugador: string;
  dorsal: string;
  equipo: string;
  total: number;
  jugadas: Jugada[];
  /** Todas las suyas que entran, de mejor a peor: para su huella. */
  todas: Jugada[];
  /**
   * xT de TODOS sus pases y conducciones en los partidos leídos: con él se
   * eligen los 3 (no es el de sus rupturas; 25/12/2026, ronda 3 de los jueces).
   */
  xtPartidos: number | null;
  /** xT suyo sumado sólo en las jugadas que entran (sus rupturas). */
  xtRupturas: number;
  partidos: number;
};

const sumaXt = (l: Jugada[]) => l.reduce((s, j) => s + j.xtSuyo, 0);

/**
 * Próximo rival: sus `JUGADORES_RIVAL` con más xT (pases y conducciones) en
 * los partidos leídos y, de cada uno, sus mejores jugadas. Con `todas`, las
 * jugadas que entran de TODO su equipo (para contar las de cualquiera).
 */
export function seleccionRivalCompleta(partidos: PartidoJQR[]): { grupos: JugadorJQR[]; todas: Jugada[] } {
  const xt = new Map<string, number>();
  for (const p of partidos)
    for (const [id, a] of amenazaDelPartido({ partido: p.partido, eventos: p.eventos, jugadores: p.jugadores }, p.teamId)) xt.set(id, (xt.get(id) ?? 0) + a.pases + a.conducciones);
  const top = [...xt.entries()].sort((a, b) => b[1] - a[1]).slice(0, JUGADORES_RIVAL);
  const todas = partidos.flatMap(jugadasDelPartido);
  const grupos = top.map(([id, v]) => {
    const suyas = todas.filter((j) => j.jugadorId === id).sort(ordenJugadas);
    const ficha = partidos.flatMap((p) => p.jugadores).find((j) => j.id === id);
    return {
      jugadorId: id,
      jugador: ficha?.nombre || suyas[0]?.jugador || "—",
      dorsal: ficha?.dorsal ?? "",
      equipo: partidos[0]?.equipo ?? "",
      total: suyas.length,
      jugadas: suyas.slice(0, JUGADAS_POR_JUGADOR),
      todas: suyas,
      xtPartidos: v,
      xtRupturas: sumaXt(suyas),
      partidos: partidos.length,
    };
  });
  return { grupos, todas };
}

export function seleccionRival(partidos: PartidoJQR[]): JugadorJQR[] {
  return seleccionRivalCompleta(partidos).grupos;
}

/**
 * Un jugador concreto del rival aunque no esté entre los 3 de más xT
 * (25/12/2026, Clips del rival enlaza «Ver jugadas» de cualquiera del once):
 * el grupo con todas las suyas. null si no sale en esos partidos.
 */
export function grupoDelJugador(partidos: PartidoJQR[], jugadorId: string): JugadorJQR | null {
  const ficha = partidos.flatMap((p) => p.jugadores).find((j) => j.id === jugadorId);
  if (!ficha) return null;
  let xt = 0;
  for (const p of partidos) {
    const a = amenazaDelPartido({ partido: p.partido, eventos: p.eventos, jugadores: p.jugadores }, p.teamId).get(jugadorId);
    if (a) xt += a.pases + a.conducciones;
  }
  const suyas = partidos.flatMap(jugadasDelPartido).filter((j) => j.jugadorId === jugadorId).sort(ordenJugadas);
  return {
    jugadorId,
    jugador: ficha.nombre || suyas[0]?.jugador || "—",
    dorsal: ficha.dorsal ?? "",
    equipo: partidos[0]?.equipo ?? "",
    total: suyas.length,
    jugadas: suyas.slice(0, JUGADAS_POR_JUGADOR),
    todas: suyas,
    xtPartidos: xt,
    xtRupturas: sumaXt(suyas),
    partidos: partidos.length,
  };
}

/** Nosotros: la mejor jugada de cada jugador en el partido. */
export function seleccionNuestra(p: PartidoJQR): JugadorJQR[] {
  const porJugador = new Map<string, Jugada[]>();
  for (const j of jugadasDelPartido(p)) {
    const l = porJugador.get(j.jugadorId) ?? [];
    l.push(j);
    porJugador.set(j.jugadorId, l);
  }
  return [...porJugador.entries()]
    .map(([id, l]) => {
      l.sort(ordenJugadas);
      return { jugadorId: id, jugador: l[0].jugador, dorsal: l[0].dorsal, equipo: p.equipo, total: l.length, jugadas: [l[0]], todas: l, xtPartidos: null, xtRupturas: sumaXt(l), partidos: 1 };
    })
    /* Entre jugadores, por su xT (el desempate por metros es para elegir la de cada uno). */
    .sort((a, b) => b.jugadas[0].xtSuyo - a.jugadas[0].xtSuyo);
}

/* ---------------- LA BASE Y LA HUELLA (15/12/2026) ---------------- */

/**
 * Todas las jugadas que entran de LOS DOS equipos en los partidos leídos: la
 * base del percentil (experto de análisis: «43 m no significa nada sin
 * referencia»). Se dice siempre cuántas son y de cuántos partidos.
 */
export function baseDeJugadas(partidos: PartidoJQR[]): Jugada[] {
  const salida: Jugada[] = [];
  for (const p of partidos) {
    salida.push(...jugadasDelPartido(p));
    salida.push(...jugadasDelPartido({ ...p, teamId: p.rivalId, equipo: p.rival, rivalId: p.teamId, rival: p.equipo }));
  }
  return salida;
}

/** Percentil (0-100) de `v` en `base`: (menores + ½ iguales) / n. */
export function percentil(v: number, base: number[]): number | null {
  if (!base.length) return null;
  let menores = 0;
  let iguales = 0;
  for (const b of base) {
    if (b < v - 1e-9) menores++;
    else if (Math.abs(b - v) <= 1e-9) iguales++;
  }
  return Math.round((100 * (menores + 0.5 * iguales)) / base.length);
}

export type HuellaJQR = {
  n: number;
  /** El carril donde más arranca y en cuántas. */
  arranque: { carril: Carril; veces: number } | null;
  /** Dónde deja el balón: en el área o el carril donde más. */
  llegada: { donde: string; veces: number } | null;
  gatillo: { robo: number; pase: number; propia: number };
  /** El que más le da el balón y el socio con el que más conecta. */
  leDa: { nombre: string; veces: number } | null;
  socio: { nombre: string; veces: number } | null;
  metrosMediana: number | null;
  ritmoMediana: number | null;
};

const masVeces = <K extends string>(l: K[]) => {
  const c = new Map<K, number>();
  for (const k of l) c.set(k, (c.get(k) ?? 0) + 1);
  const top = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? { clave: top[0], veces: top[1] } : null;
};

/** La huella de un jugador: por dónde arranca, dónde la deja, cómo le llega y con quién (experto de fútbol). */
export function huellaDe(jugadas: Jugada[]): HuellaJQR {
  const n = jugadas.length;
  const arr = masVeces(jugadas.map((j) => j.carrilInicio));
  const enArea = jugadas.filter((j) => j.finEnArea).length;
  const fuera = masVeces(jugadas.filter((j) => !j.finEnArea).map((j) => j.carrilFin));
  const llegada = enArea && (!fuera || enArea >= fuera.veces) ? { donde: "el área", veces: enArea } : fuera ? { donde: `el ${fuera.clave}`.replace("el banda", "la banda"), veces: fuera.veces } : null;
  const leDa = masVeces(jugadas.filter((j) => j.gatillo.de && j.gatillo.tipo === "pase").map((j) => j.gatillo.de!));
  const socio = masVeces(jugadas.filter((j) => j.socio).map((j) => j.socio!.nombre));
  const ritmos = jugadas.map((j) => j.ritmo).filter((r): r is number => r != null);
  return {
    n,
    arranque: arr ? { carril: arr.clave, veces: arr.veces } : null,
    llegada,
    gatillo: {
      robo: jugadas.filter((j) => j.gatillo.tipo === "robo").length,
      pase: jugadas.filter((j) => j.gatillo.tipo === "pase").length,
      propia: jugadas.filter((j) => j.gatillo.tipo === "propia").length,
    },
    leDa: leDa ? { nombre: leDa.clave, veces: leDa.veces } : null,
    socio: socio ? { nombre: socio.clave, veces: socio.veces } : null,
    metrosMediana: mediana(jugadas.map((j) => j.metros)),
    ritmoMediana: mediana(ritmos),
  };
}

/* ---------------- QUIÉN AMENAZA DEL RIVAL: UNA SOLA FUENTE (25/12/2026) ---------------- */
/*
| Ronda 3 de los jueces: Rompe líneas decía Ribeiro (21 rupturas), Coding
| mandaba cortar a Mascaró por minutos y Clips del rival dejaba a Gori sin
| tarjeta. Desde aquí salen los mismos jugadores, las mismas cifras y la misma
| base de partidos para las tres pantallas. El resumen pesa unos cientos de
| bytes: Rompe líneas lo guarda en el aparato al calcularlo y Coding y Clips
| del rival lo leen de ahí (hooks/useAmenazasRival.ts).
*/

/** El índice del evento a evento (`opta:directo:archivo`), lo que se usa. */
export type PartidoArchivoJQR = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
/** Cómo sale el Castilla en el índice del directo. */
export const NOMBRE_CASTILLA_DIRECTO = "Real Madrid II";
export const terminadoJQR = (p: PartidoArchivoJQR) => /played|full/i.test(String(p.estado ?? ""));

/** Los partidos acabados del índice con dos equipos. */
export const partidosDelArchivo = (archivo: { partidos?: PartidoArchivoJQR[] } | null | undefined) =>
  (archivo?.partidos ?? []).filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminadoJQR(p));

/** Los últimos de un equipo (por su nombre en el índice), del más reciente al más antiguo. */
export const recientesDe = (partidos: PartidoArchivoJQR[], nombre: string, n = PARTIDOS_RIVAL) =>
  partidos
    .filter((p) => (p.equipos ?? []).includes(nombre))
    .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
    .slice(0, n);

/** Un documento `opta:directo:<partido>` como partido de Rompe líneas (del Castilla o del equipo nombrado). */
export function partidoJQRDe(
  d: { fecha?: string; equipos?: TablaOpta; eventos?: TablaOpta; jugadores?: TablaOpta } | null | undefined,
  partido: string,
  fecha: string,
  quien: { castilla: true } | { equipo: string },
): PartidoJQR | null {
  if (!d) return null;
  const eqs = aObjetos(d.equipos ?? null).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
  const suyo = "castilla" in quien ? eqs.find((e) => e.teamId === CASTILLA_OPTA) : eqs.find((e) => e.equipo === quien.equipo);
  const otro = eqs.find((e) => e.teamId && e.teamId !== suyo?.teamId);
  if (!suyo || !otro) return null;
  return {
    partido,
    fecha: String(fecha || d.fecha || "").slice(0, 10),
    teamId: suyo.teamId,
    equipo: suyo.equipo,
    rivalId: otro.teamId,
    rival: otro.equipo,
    eventos: leeEventosJQR(d.eventos),
    jugadores: leeJugadores(d.jugadores),
  };
}

/** En cuántos partidos distintos tiene jugadas que entran. */
export const partidosConJugadas = (g: Pick<JugadorJQR, "todas">) => new Set(g.todas.map((j) => j.partido)).size;

/**
 * LA base de partidos, una sola fórmula para el titular, la lista y el pie
 * del vídeo: «en 4 de sus últimos 5 partidos» (o «en sus últimos 5» si sale
 * en todos).
 */
export function basePartidos(con: number, leidos: number): string {
  if (leidos <= 1) return "en su último partido";
  if (con >= leidos) return `en sus últimos ${leidos} partidos`;
  return `en ${con} de sus últimos ${leidos} partidos`;
}

/** «21 rupturas» / «1 ruptura». */
export const rupturasTexto = (n: number) => `${n} ${n === 1 ? "ruptura" : "rupturas"}`;

/**
 * La orden para los nuestros según el carril por el que arranca el jugador
 * rival (carriles desde el que ataca: su izquierda es nuestra derecha).
 */
export function ordenContra(c: string) {
  switch (c) {
    case "banda izquierda":
      return "ayuda fija a nuestro lateral derecho";
    case "banda derecha":
      return "ayuda fija a nuestro lateral izquierdo";
    case "carril interior izquierdo":
      return "el mediocentro cierra nuestro pasillo interior derecho";
    case "carril interior derecho":
      return "el mediocentro cierra nuestro pasillo interior izquierdo";
    default:
      return "el mediocentro le sigue y los centrales no saltan sin cobertura";
  }
}
/** «la banda izquierda», «el carril central». */
export const carrilTexto = (c: string) => c.replace(/^banda/, "la banda").replace(/^carril/, "el carril");

/** Lo que se sabe de una amenaza del rival, en pequeño (lo que se guarda en el aparato). */
export type AmenazaRival = {
  jugadorId: string;
  jugador: string;
  dorsal: string;
  /** Jugadas que entran (sus rupturas) en los partidos leídos. */
  rupturas: number;
  /** En cuántos de los partidos leídos tiene alguna. */
  partidosCon: number;
  /** El carril donde más arranca. */
  arranque: { carril: Carril; veces: number } | null;
  /** Cuántas acaban con el balón en el área, cuántas nacen tras robo y cuántas acaban en remate. */
  enArea: number;
  trasRobo: number;
  conRemate: number;
  /** xT suyo de sus rupturas y xT de todos sus pases y conducciones (con el que se le elige). */
  xtRupturas: number;
  xtTodo: number | null;
};

export type ResumenAmenazas = {
  v: 1;
  /** El nombre del rival en el índice del evento a evento. */
  equipo: string;
  /** Los partidos leídos (ids de Opta), del más reciente al más antiguo. */
  ids: string[];
  /**
   * Los partidos que se pidieron (los del índice, tengan o no evento a evento).
   * Con esto se compara la copia: `ids` sólo lleva los que traían eventos y
   * nunca casaba con el índice, así que se volvían a bajar los 5 documentos
   * en cada visita (25/12/2026).
   */
  pedidos?: string[];
  partidos: number;
  /** Fecha (AAAA-MM-DD) del último partido leído. */
  hasta: string;
  /** Los 3 de Rompe líneas, en su orden. */
  amenazas: AmenazaRival[];
  /** Las rupturas de cada jugador del rival que tiene alguna (para «Ver jugadas · N»). */
  jugadas: { id: string; nombre: string; dorsal: string; total: number }[];
};

export function amenazaDe(g: JugadorJQR): AmenazaRival {
  const h = huellaDe(g.todas);
  return {
    jugadorId: g.jugadorId,
    jugador: g.jugador,
    dorsal: g.dorsal,
    rupturas: g.total,
    partidosCon: partidosConJugadas(g),
    arranque: h.arranque,
    enArea: g.todas.filter((j) => j.finEnArea).length,
    trasRobo: h.gatillo.robo,
    conRemate: g.todas.filter((j) => j.final.remate).length,
    xtRupturas: g.xtRupturas,
    xtTodo: g.xtPartidos,
  };
}

/** El resumen que comparten Rompe líneas, Coding y Clips del rival. */
export function resumenAmenazas(partidos: PartidoJQR[], sel?: { grupos: JugadorJQR[]; todas: Jugada[] }): ResumenAmenazas {
  const s = sel ?? seleccionRivalCompleta(partidos);
  const ordenados = [...partidos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const porJugador = new Map<string, { id: string; nombre: string; dorsal: string; total: number }>();
  for (const j of s.todas) {
    const uno = porJugador.get(j.jugadorId) ?? { id: j.jugadorId, nombre: j.jugador, dorsal: j.dorsal, total: 0 };
    uno.total++;
    porJugador.set(j.jugadorId, uno);
  }
  return {
    v: 1,
    equipo: partidos[0]?.equipo ?? "",
    ids: ordenados.map((p) => p.partido),
    partidos: partidos.length,
    hasta: ordenados[0]?.fecha ?? "",
    amenazas: s.grupos.slice(0, JUGADORES_RIVAL).map(amenazaDe),
    jugadas: [...porJugador.values()].sort((a, b) => b.total - a.total),
  };
}

/** El apellido (lo que se dice en el vestuario). */
export const apellido = (n: string) => n.split(/\s+/).slice(-1)[0] || n;
/** «F. Ribeiro»: inicial y apellido. */
export const nombreCorto = (n: string) => {
  const p = n.trim().split(/\s+/);
  return p.length > 1 ? `${p[0][0]}. ${p[p.length - 1]}` : n;
};

/**
 * La frase de la amenaza (titular de Rompe líneas, encargo de Coding): «21
 * rupturas en 4 de sus últimos 5 partidos, 12 por la banda izquierda».
 */
export function fraseAmenaza(a: AmenazaRival, partidos: number): string {
  return `${rupturasTexto(a.rupturas)} ${basePartidos(a.partidosCon, partidos)}${a.arranque ? `, ${a.arranque.veces} por ${carrilTexto(a.arranque.carril)}` : ""}`;
}

/**
 * La orden completa con lo que se sabe (ronda 3, experto de fútbol): «12 de
 * 21 acaban en el área y 9 nacen tras robo → vigilarle antes de perderla».
 * Sólo lo que pesa (un tercio o más); null si nada pesa.
 */
export function ordenCompleta(a: AmenazaRival): { hechos: string; orden: string } | null {
  if (a.rupturas < 3) return null;
  const pesa = (n: number) => n > 0 && n / a.rupturas >= 1 / 3;
  const hechos: string[] = [];
  const ordenes: string[] = [];
  if (pesa(a.enArea)) {
    hechos.push(`${a.enArea} de ${a.rupturas} acaban en el área`);
    ordenes.push("no dejarle llegar de cara al área");
  }
  if (pesa(a.trasRobo)) {
    hechos.push(`${a.trasRobo} nacen tras robo`);
    ordenes.push("vigilarle antes de perderla");
  }
  if (!hechos.length) return null;
  return { hechos: hechos.join(" y "), orden: ordenes.reverse().join(" y ") };
}
