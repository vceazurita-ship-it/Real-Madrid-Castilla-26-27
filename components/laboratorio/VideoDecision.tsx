"use client";

/**
 * DECISIONES EN VÍDEO, A MODO RÉPLICA (30/12/2026).
 *
 * El analista: «la parte vídeo sería chulo que fuera a modo réplica de partido;
 * lo de ahora (botones y un pop-up) es un desastre y poco funcional». Así que
 * es un escenario fijo dentro de la página, como la réplica:
 *  - arriba, las jornadas con pases en vídeo y el filtro por clase;
 *  - el vídeo de Opta con el dibujo encima (estelas; en el pase, la línea a cada
 *    compañero con su % habitual, la mejor en verde, la que dio en blanco y el
 *    rival que llega), una barra con la marca del pase y mandos grandes;
 *  - al lado, la decisión (cifras, frase, campo 2D con la foto del pase y las
 *    opciones ordenadas por lo que valen);
 *  - abajo, la tira de pases del partido. Teclas: ← → pase, espacio, R repetir.
 *
 * El dibujo sale de lo que el motor de visión ha leído del vídeo
 * (scripts/decisiones-video.mjs: jugadores en metros a 10 Hz y la homografía
 * metros → píxeles de cada instante, `imagen.hv`). El % de cada línea es el del
 * modelo por zonas (lib/laboratorio/decisiones.ts, `opcion`), no una lectura de
 * esa jugada; el sitio de cada uno tiene 2-4 m de error.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";

import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import type { Vista } from "@/lib/laboratorio/decisiones";

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));

type JugadorV = {
  eq: string | null;
  por: boolean;
  id: string | null;
  nombre: string;
  dorsal: string;
  pos: string;
  est: string;
  vel?: (number | null)[];
};
export type DocDecisionVideo = {
  hz: number;
  n: number;
  t0: number;
  campo: { largo: number; ancho: number };
  ataca: string;
  imagen?: { ancho: number; alto: number; hv: (number[] | null)[] };
  jugadores: JugadorV[];
  balon?: { pos: string; est: string };
  video: string;
  calidad?: { estado: string; motivo: string };
  pase: {
    jugador: string;
    nombre: string;
    receptor: string | null;
    parte: number;
    segundo: number;
    x: number;
    y: number;
    fx: number;
    fy: number;
    ok: boolean;
    t: number | null;
    clase: string;
    decision: number;
    traslada?: boolean;
  };
};
/** Lo que suele salir y valer un pase de (x, y) a (fx, fy) en Opta 0-100 (del modelo de la pantalla). */
/** Acierto y valor de un pase de (x, y) a (fx, fy) en Opta 0-100 con lo que se ve en la imagen (lib/laboratorio/decisiones.ts, opcionVista). */
export type Probabilidad = (
  x: number,
  y: number,
  fx: number,
  fy: number,
  vista: Vista,
) => { pOk: number; ev: number; pZona?: number };
export type LineaIndice = {
  estado: string;
  clase?: string;
  jugador?: string;
  nombre?: string;
  segundo?: number;
  parte?: number;
  video?: string | null;
  hecho?: string;
};
export type PartidoRotulo = { id: string; fecha: string; rival: string };

type Pos = [number, number];
const decodifica = (txt: string) => {
  const out: (Pos | null)[] = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const v =
      (IDX.get(txt[k]) ?? 0) * 4096 +
      (IDX.get(txt[k + 1]) ?? 0) * 64 +
      (IDX.get(txt[k + 2]) ?? 0);
    out.push([Math.floor(v / 320) / 4 - 5, (v % 320) / 4 - 5]);
  }
  return out;
};
const proyecta = (h: number[], x: number, y: number): Pos => {
  const w = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};
const fmt = (n: number, d = 1) =>
  n.toLocaleString("es-ES", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
const mil = (v: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v * 1000).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
const colorPct = (pOk: number) =>
  pOk >= 0.8 ? "#22c55e" : pOk >= 0.6 ? "#f59e0b" : "#ef4444";

type ClaseK = "todas" | "conservador" | "traslada" | "mejor";
const CLASES: { k: ClaseK; t: string; color: string }[] = [
  { k: "todas", t: "Todas", color: "#9ca3af" },
  { k: "conservador", t: "Conservadores", color: "#60a5fa" },
  { k: "traslada", t: "Trasladan el problema", color: "#f59e0b" },
  { k: "mejor", t: "Buenas decisiones", color: "#22c55e" },
];
const claseDe = (k?: string) => CLASES.find((c) => c.k === k);

/* ------------------------------------------------------------------ */
/*  LA LECTURA DE UN INSTANTE (pura)                                   */
/* ------------------------------------------------------------------ */

type Vivo = JugadorV & { p: (Pos | null)[] };
type Opcion = {
  j: Vivo;
  q: Pos;
  pOk: number;
  ev: number;
  pZona?: number;
  linea: number | null;
  marca: number | null;
  largo: number;
  etiqueta: string;
};
type Presion = { q: Pos; d: number; v: number; llega: number | null };
type Lectura = {
  pasador: Vivo | null;
  pp: Pos | null;
  opciones: Opcion[];
  mejor: Opcion | null;
  receptor: Opcion | null;
  presion: Presion | null;
};

function leeInstante(
  doc: DocDecisionVideo,
  jugadores: Vivo[],
  k: number,
  probabilidad: Probabilidad,
  nombreDe: (id: string | null) => string,
): Lectura {
  const L = doc.campo.largo,
    W = doc.campo.ancho;
  const aOpta = (x: number, y: number) =>
    [(x * 100) / L, 100 * (1 - y / W)] as const;
  const origen: Pos = [(doc.pase.x * L) / 100, W * (1 - doc.pase.y / 100)];
  const nuestros = jugadores.filter((j) => j.eq === doc.ataca && j.p[k]);
  const suyos = jugadores.filter((j) => j.eq !== doc.ataca && j.p[k]);
  const dist = (j: Vivo) =>
    Math.hypot(j.p[k]![0] - origen[0], j.p[k]![1] - origen[1]);
  const pasador =
    nuestros.find((j) => j.id === doc.pase.jugador) ??
    [...nuestros].sort((a, b) => dist(a) - dist(b))[0] ??
    null;
  const pp = pasador?.p[k] ?? null;
  if (!pasador || !pp)
    return {
      pasador: null,
      pp: null,
      opciones: [],
      mejor: null,
      receptor: null,
      presion: null,
    };
  const [ox, oy] = aOpta(pp[0], pp[1]);
  const rivales = suyos.map((r) => r.p[k]!);
  const opciones: Opcion[] = nuestros
    .filter((j) => j !== pasador && !j.por)
    .map((j) => {
      const q = j.p[k]!;
      const [dx, dy] = aOpta(q[0], q[1]);
      const vx = q[0] - pp[0],
        vy = q[1] - pp[1];
      const largo = Math.hypot(vx, vy) || 0.01;
      /* El rival más cerca de la línea de pase (sólo entre los dos) y el más cerca del compañero. */
      let linea: number | null = null,
        marca: number | null = null;
      for (const r of rivales) {
        const t = ((r[0] - pp[0]) * vx + (r[1] - pp[1]) * vy) / (largo * largo);
        if (t > 0.1 && t < 0.95) {
          const d = Math.abs((r[0] - pp[0]) * vy - (r[1] - pp[1]) * vx) / largo;
          if (linea == null || d < linea) linea = d;
        }
        const dm = Math.hypot(r[0] - q[0], r[1] - q[1]);
        if (marca == null || dm < marca) marca = dm;
      }
      const etiqueta = j.nombre || nombreDe(j.id) || sitioDe(vx, vy, largo);
      return {
        j,
        q,
        linea,
        marca,
        largo,
        etiqueta,
        ...probabilidad(ox, oy, dx, dy, { linea, marca, largo }),
      };
    })
    .sort((a, b) => b.ev - a.ev);
  const mejor = opciones[0] ?? null;
  /* El que recibe: por su id de Opta o, si el motor no lo identificó, el compañero más cerca de donde acaba el pase (≤ 8 m). */
  const fin: Pos = [(doc.pase.fx * L) / 100, W * (1 - doc.pase.fy / 100)];
  let receptor =
    opciones.find((o) => o.j.id && o.j.id === doc.pase.receptor) ?? null;
  if (!receptor && doc.pase.ok) {
    const cerca = [...opciones].sort(
      (a, b) =>
        Math.hypot(a.q[0] - fin[0], a.q[1] - fin[1]) -
        Math.hypot(b.q[0] - fin[0], b.q[1] - fin[1]),
    )[0];
    if (cerca && Math.hypot(cerca.q[0] - fin[0], cerca.q[1] - fin[1]) <= 8)
      receptor = cerca;
  }
  if (receptor && doc.pase.receptor && !receptor.j.nombre) {
    const n = nombreDe(doc.pase.receptor);
    if (n) receptor.etiqueta = n;
  }
  const k0 = Math.max(0, k - Math.round(doc.hz / 2));
  const p0 = pasador.p[k0] ?? pp;
  const dt = (k - k0) / doc.hz;
  let presion: Presion | null = null;
  for (const r of suyos) {
    const q = r.p[k]!;
    const d = Math.hypot(q[0] - pp[0], q[1] - pp[1]);
    if (presion && d >= presion.d) continue;
    const q0 = r.p[k0];
    const d0 = q0 ? Math.hypot(q0[0] - p0[0], q0[1] - p0[1]) : d;
    const v = dt > 0 ? (d0 - d) / dt : 0;
    presion = { q, d, v, llega: v > 0.5 ? d / v : null };
  }
  return { pasador, pp, opciones, mejor, receptor, presion };
}

/* ------------------------------------------------------------------ */
/*  LA SECCIÓN                                                          */
/* ------------------------------------------------------------------ */

type Corte = LineaIndice & { clave: string; partido: string };

export function SalaDecisiones({
  indice,
  partidos,
  probabilidad,
  nombreDe,
  jugador,
}: {
  indice: Record<string, LineaIndice>;
  partidos: PartidoRotulo[];
  probabilidad: Probabilidad;
  /** Nombre de un jugador por su id de Opta ("" si no se conoce). */
  nombreDe: (id: string | null) => string;
  /** El jugador elegido en el mapa (sólo sus pases), o null (todos). */
  jugador: { id: string; nombre: string } | null;
}) {
  const todos = useMemo<Corte[]>(
    () =>
      Object.entries(indice)
        .filter(
          ([, c]) =>
            c.video && c.estado !== "descartada" && c.estado !== "sin vídeo",
        )
        .map(([clave, c]) => ({ ...c, clave, partido: clave.split("|")[0] }))
        .filter((c) => !jugador || c.jugador === jugador.id),
    [indice, jugador],
  );
  /* Las jornadas: las de la pantalla que tienen pases y, por si acaso, las que no reconoce. */
  const jornadas = useMemo<PartidoRotulo[]>(() => {
    const out = partidos.filter((p) => todos.some((c) => c.partido === p.id));
    for (const c of todos)
      if (!out.some((p) => p.id === c.partido))
        out.push({ id: c.partido, fecha: "", rival: "Partido" });
    return out;
  }, [partidos, todos]);
  const [partidoElegido, setPartido] = useState<string | null>(null);
  const partido =
    jornadas.find((p) => p.id === partidoElegido) ?? jornadas[0] ?? null;
  const [clase, setClase] = useState<ClaseK>("todas");
  const delPartido = useMemo(
    () =>
      todos
        .filter((c) => c.partido === partido?.id)
        .sort(
          (a, b) =>
            (a.parte ?? 0) - (b.parte ?? 0) ||
            (a.segundo ?? 0) - (b.segundo ?? 0),
        ),
    [todos, partido],
  );
  const lista = useMemo(
    () => delPartido.filter((c) => clase === "todas" || c.clase === clase),
    [delPartido, clase],
  );
  const [claveElegida, setClave] = useState<string | null>(null);
  const actual =
    lista.find((c) => c.clave === claveElegida) ?? lista[0] ?? null;
  const pos = actual ? lista.indexOf(actual) : -1;

  const [docs, setDocs] = useState<Record<string, DocDecisionVideo | "error">>(
    {},
  );
  const pedidos = useRef(new Set<string>());
  const trae = useCallback((clave: string) => {
    if (pedidos.current.has(clave)) return;
    pedidos.current.add(clave);
    void fetch(
      `/api/docs?key=${encodeURIComponent(`decisiones-video:${clave.split("|").join(":")}`)}`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j) =>
        setDocs((x) => ({
          ...x,
          [clave]: j?.data?.video ? (j.data as DocDecisionVideo) : "error",
        })),
      )
      .catch(() => setDocs((x) => ({ ...x, [clave]: "error" })));
  }, []);
  /* El actual y el siguiente, para que «siguiente» sea inmediato. */
  const claveActual = actual?.clave ?? null;
  const claveSiguiente = lista[pos + 1]?.clave ?? null;
  useEffect(() => {
    if (claveActual) trae(claveActual);
    if (claveSiguiente) trae(claveSiguiente);
  }, [claveActual, claveSiguiente, trae]);

  const ve = useCallback(
    (delta: number) => {
      const sig = lista[pos + delta];
      if (sig) setClave(sig.clave);
    },
    [lista, pos],
  );

  if (!todos.length)
    return (
      <p className="text-sm text-white/60">
        {jugador
          ? `Aún no hay pases de ${jugador.nombre} en vídeo.`
          : "Los pases en vídeo los prepara el ordenador del club cada noche (unos 5 min por pase)."}
      </p>
    );

  const doc = actual ? docs[actual.clave] : undefined;
  /* La tira de pases del partido: debajo del vídeo (llena el hueco de esa columna). */
  const tira = (
    <div
      className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-none sm:flex-wrap sm:overflow-visible"
      aria-label="Pases de este partido"
    >
      {lista.map((c) => {
        const on = c.clave === actual?.clave;
        return (
          <button
            key={c.clave}
            type="button"
            onClick={() => setClave(c.clave)}
            aria-current={on ? "true" : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left ${on ? "border-white/60 bg-white/15" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.08]"}`}
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: claseDe(c.clase)?.color ?? "#9ca3af" }}
              aria-hidden
            />
            <span className="font-mono text-xs tabular-nums text-white/60">
              {Math.floor((c.segundo ?? 0) / 60)}′
            </span>
            <span className="max-w-[9rem] truncate text-xs font-semibold text-white">
              {c.nombre ?? "?"}
            </span>
            {c.estado === "estimada" ? (
              <span className="text-[10px] text-white/40">est.</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="siempre-oscuro grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-2xl bg-[#0b1020] p-2 sm:p-4">
      {/* Jornadas y filtro */}
      <div className="grid min-w-0 gap-2">
        <div className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-none">
          {jornadas.map((p) => {
            const on = p.id === partido?.id;
            const n = todos.filter((c) => c.partido === p.id).length;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPartido(p.id);
                  setClave(null);
                }}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-[#C8A96B] bg-[#C8A96B] text-[#0b1020]" : "border-white/15 text-white/75 hover:bg-white/10"}`}
              >
                {p.rival}
                {p.fecha
                  ? ` · ${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}`
                  : ""}{" "}
                <span className="opacity-70">({n})</span>
              </button>
            );
          })}
        </div>
        <div className="min-w-0 overflow-x-auto scrollbar-none">
          <Segmentos
            etiqueta="Qué pases"
            pequeño
            valor={clase}
            onCambia={(v) => {
              setClase(v);
              setClave(null);
            }}
            opciones={CLASES.map((c) => ({
              k: c.k,
              t: c.t,
              n:
                c.k === "todas"
                  ? delPartido.length
                  : delPartido.filter((x) => x.clase === c.k).length,
              off: c.k !== "todas" && !delPartido.some((x) => x.clase === c.k),
            }))}
          />
        </div>
      </div>

      {actual ? (
        doc && doc !== "error" ? (
          <Escenario
            key={actual.clave}
            doc={doc}
            probabilidad={probabilidad}
            nombreDe={nombreDe}
            pos={pos}
            total={lista.length}
            ve={ve}
            tira={tira}
          />
        ) : (
          <>
            <div className="grid aspect-video w-full place-items-center rounded-xl bg-black/60 text-sm text-white/60">
              {doc === "error"
                ? "No se ha podido leer este pase."
                : "Cargando el pase…"}
            </div>
            {tira}
          </>
        )
      ) : (
        <>
          <p className="text-sm text-white/60">
            Ningún pase de esa clase en este partido.
          </p>
          {tira}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EL ESCENARIO DE UN PASE                                             */
/* ------------------------------------------------------------------ */

const PAUSA_MS = 2500;

function Escenario({
  doc,
  probabilidad,
  nombreDe,
  pos,
  total,
  ve,
  tira,
}: {
  doc: DocDecisionVideo;
  probabilidad: Probabilidad;
  nombreDe: (id: string | null) => string;
  pos: number;
  total: number;
  ve: (d: number) => void;
  tira: ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [corre, setCorre] = useState(false);
  const [pausaEnPase, setPausaEnPase] = useState<"si" | "no">("si");
  const [seguido, setSeguido] = useState<"si" | "no">("no");
  const [velocidad, setVelocidad] = useState<"1" | "0.5">("1");
  const yaParo = useRef(false);
  const reanuda = useRef<number | null>(null);
  /* Rótulos legibles en pantallas pequeñas: el dibujo va en píxeles del vídeo (1280), así que se agranda si el vídeo se ve estrecho. */
  const caja = useRef<HTMLDivElement>(null);
  const [kR, setKR] = useState(1);
  useEffect(() => {
    const el = caja.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width || 1;
      setKR(Math.min(2.6, Math.max(1, (doc.imagen?.ancho ?? 1280) / (w * 1.5))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc]);

  const tPase = doc.pase.segundo - doc.t0;
  const jugadores = useMemo<Vivo[]>(
    () =>
      doc.jugadores
        .filter((j) => j.eq && j.eq !== "arb")
        .map((j) => ({ ...j, p: decodifica(j.pos) })),
    [doc],
  );
  const hv = doc.imagen?.hv ?? [];
  const ancho = doc.imagen?.ancho ?? 1280,
    alto = doc.imagen?.alto ?? 720;
  const kp = Math.max(0, Math.min(doc.n - 1, Math.round(tPase * doc.hz)));
  /* La foto del pase (panel y campo 2D): siempre en el instante del pase. */
  const foto = useMemo(
    () => leeInstante(doc, jugadores, kp, probabilidad, nombreDe),
    [doc, jugadores, kp, probabilidad, nombreDe],
  );
  /* 30/12/2026: el campo 2D, como en la tele: si en la imagen atacamos a la izquierda, gira 180°. */
  const espejo = useMemo(() => ladoEnTele(doc) === "izq", [doc]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = Number(velocidad);
  }, [velocidad]);

  /* El reloj del vídeo y la pausa en el pase. */
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let id = 0;
    const paso = () => {
      setT((antes) => (antes === v.currentTime ? antes : v.currentTime));
      if (
        pausaEnPase === "si" &&
        !yaParo.current &&
        !v.paused &&
        v.currentTime >= tPase
      ) {
        yaParo.current = true;
        v.pause();
        reanuda.current = window.setTimeout(
          () => void v.play().catch(() => undefined),
          PAUSA_MS,
        );
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [pausaEnPase, tPase]);
  /* El temporizador de la pausa sólo se olvida al salir (cambiar «En el pase» en plena pausa no deja el vídeo parado). */
  useEffect(
    () => () => {
      if (reanuda.current) window.clearTimeout(reanuda.current);
    },
    [],
  );

  const repite = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (reanuda.current) window.clearTimeout(reanuda.current);
    yaParo.current = false;
    v.currentTime = Math.max(0, tPase - 2.5);
    void v.play().catch(() => undefined);
  }, [tPase]);
  const alterna = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (reanuda.current) window.clearTimeout(reanuda.current);
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }, []);

  /* Teclas: ← → pase, espacio, R. No con el foco en un campo de texto. */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName))
      )
        return;
      if (e.key === "ArrowRight") ve(1);
      else if (e.key === "ArrowLeft") ve(-1);
      else if (e.key === " ") alterna();
      else if (e.key.toLowerCase() === "r") repite();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ve, alterna, repite]);

  const k = Math.max(0, Math.min(doc.n - 1, Math.round(t * doc.hz)));
  const h = hv[k];
  const enPase = t >= tPase - 1.2 && t <= tPase + 0.6;
  const vivo = enPase
    ? leeInstante(doc, jugadores, Math.min(k, kp), probabilidad, nombreDe)
    : null;
  const P = (x: number, y: number): Pos => (h ? proyecta(h, x, y) : [0, 0]);
  const deOpta = (x: number, y: number): Pos => [
    (x * doc.campo.largo) / 100,
    doc.campo.ancho * (1 - y / 100),
  ];
  const cl = claseDe(doc.pase.clase);

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
      {/* Vídeo, barra y mandos */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2">
        <div
          ref={caja}
          className="relative w-full overflow-hidden rounded-xl bg-black"
          style={{ aspectRatio: `${ancho} / ${alto}` }}
        >
          <video
            ref={video}
            src={doc.video}
            autoPlay
            muted
            playsInline
            preload="auto"
            className="absolute inset-0 h-full w-full"
            onPlay={() => setCorre(true)}
            onPause={() => setCorre(false)}
            onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
            onEnded={() => {
              if (seguido === "si" && pos < total - 1)
                window.setTimeout(() => ve(1), 1200);
            }}
            onClick={alterna}
          />
          {h ? (
            <svg
              viewBox={`0 0 ${ancho} ${alto}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {jugadores.map((j, i) => {
                const q = j.p[k];
                if (!q) return null;
                const mio = j.eq === doc.ataca;
                const estela: string[] = [];
                for (let s = Math.max(0, k - doc.hz); s <= k; s++)
                  if (j.p[s]) estela.push(P(j.p[s]![0], j.p[s]![1]).join(","));
                const [u, v] = P(q[0], q[1]);
                return (
                  <g key={i}>
                    {estela.length > 1 ? (
                      <polyline
                        points={estela.join(" ")}
                        fill="none"
                        stroke={mio ? "#ffffff" : "#f87171"}
                        strokeOpacity={0.5}
                        strokeWidth={3}
                      />
                    ) : null}
                    <ellipse
                      cx={u}
                      cy={v}
                      rx={13}
                      ry={5}
                      fill="none"
                      stroke={mio ? "#ffffff" : "#f87171"}
                      strokeWidth={2.5}
                    />
                  </g>
                );
              })}
              {vivo?.pp
                ? vivo.opciones.map((o, i) => {
                    const [a, b] = P(vivo.pp![0], vivo.pp![1]);
                    const [c, d] = P(o.q[0], o.q[1]);
                    const esMejor = o === vivo.mejor;
                    const col = esMejor ? "#22c55e" : colorPct(o.pOk);
                    return (
                      <g key={`o${i}`}>
                        <line
                          x1={a}
                          y1={b}
                          x2={c}
                          y2={d}
                          stroke={col}
                          strokeWidth={esMejor ? 6 : 3}
                          strokeOpacity={0.9}
                        />
                        <rect
                          x={c - 27 * kR}
                          y={d - 16 - 24 * kR}
                          width={54 * kR}
                          height={24 * kR}
                          rx={6 * kR}
                          fill="#0b1020"
                          fillOpacity={0.88}
                          stroke={col}
                        />
                        <text
                          x={c}
                          y={d - 16 - 6 * kR}
                          textAnchor="middle"
                          fontSize={16 * kR}
                          fontWeight={700}
                          fill="#ffffff"
                        >
                          {Math.round(o.pOk * 100)}%
                        </text>
                      </g>
                    );
                  })
                : null}
              {vivo?.pp
                ? (() => {
                    const [a, b] = P(vivo.pp[0], vivo.pp[1]);
                    const fin = vivo.receptor
                      ? vivo.receptor.q
                      : deOpta(doc.pase.fx, doc.pase.fy);
                    const [c, d] = P(fin[0], fin[1]);
                    return (
                      <g>
                        <line
                          x1={a}
                          y1={b}
                          x2={c}
                          y2={d}
                          stroke="#ffffff"
                          strokeWidth={4}
                          strokeDasharray="14 9"
                        />
                        <circle
                          cx={a}
                          cy={b}
                          r={17}
                          fill="none"
                          stroke="#fbbf24"
                          strokeWidth={3.5}
                        />
                      </g>
                    );
                  })()
                : null}
              {vivo?.presion
                ? (() => {
                    const pr = vivo.presion;
                    const [u, v] = P(pr.q[0], pr.q[1]);
                    const txt = `Rival a ${fmt(pr.d)} m${pr.llega != null ? ` · se acerca a ${fmt(pr.v)} m/s · llega en ${fmt(pr.llega)} s` : " · no se acerca"}`;
                    const w = (txt.length * 8.4 + 18) * kR;
                    const x = Math.min(ancho - w - 6, Math.max(6, u - w / 2));
                    const y = Math.min(alto - 8 - 28 * kR, v + 16);
                    return (
                      <g>
                        <circle
                          cx={u}
                          cy={v}
                          r={15}
                          fill="none"
                          stroke="#f87171"
                          strokeWidth={3}
                        />
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={28 * kR}
                          rx={7 * kR}
                          fill="#0b1020"
                          fillOpacity={0.9}
                          stroke="#f87171"
                        />
                        <text x={x + 9 * kR} y={y + 19 * kR} fontSize={16 * kR} fill="#ffffff">
                          {txt}
                        </text>
                      </g>
                    );
                  })()
                : null}
            </svg>
          ) : null}
          {!h && t > 0.2 ? (
            <p className="absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-xs text-white/80">
              Otra cámara: sin dibujo en este tramo
            </p>
          ) : null}
          <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 font-mono text-xs text-white/80">
            {pos + 1}/{total}
          </span>
        </div>

        {/* Barra con la marca del pase */}
        <div
          className="relative h-3 w-full cursor-pointer rounded-full bg-white/10"
          role="slider"
          aria-label="Momento del corte"
          aria-valuemin={0}
          aria-valuemax={Math.round(dur)}
          aria-valuenow={Math.round(t)}
          tabIndex={-1}
          onClick={(e) => {
            const v = video.current;
            if (!v || !dur) return;
            const r = e.currentTarget.getBoundingClientRect();
            v.currentTime = Math.max(
              0,
              Math.min(dur, ((e.clientX - r.left) / r.width) * dur),
            );
            yaParo.current = v.currentTime > tPase;
          }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/40"
            style={{ width: `${dur ? Math.min(100, (t / dur) * 100) : 0}%` }}
          />
          {dur ? (
            <div
              className="absolute -top-1 h-5 w-1 rounded bg-[#fbbf24]"
              style={{
                left: `calc(${Math.min(100, (tPase / dur) * 100)}% - 2px)`,
              }}
              title="El pase"
            />
          ) : null}
        </div>

        {/* Mandos */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => ve(-1)}
            disabled={pos <= 0}
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white disabled:opacity-30"
            aria-label="Pase anterior (←)"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={alterna}
            className="grid h-10 w-12 place-items-center rounded-xl bg-[#C8A96B] text-[#0b1020]"
            aria-label={corre ? "Pausa (espacio)" : "Reproducir (espacio)"}
          >
            {corre ? (
              <Pause className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5" />
            )}
          </button>
          <button
            type="button"
            onClick={repite}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-semibold text-white"
            aria-label="Repetir el pase (R)"
          >
            <RotateCcw className="h-4 w-4" /> Repetir
          </button>
          <button
            type="button"
            onClick={() => ve(1)}
            disabled={pos >= total - 1}
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white disabled:opacity-30"
            aria-label="Pase siguiente (→)"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:ml-auto">
            <Segmentos
              etiqueta="Velocidad"
              pequeño
              valor={velocidad}
              onCambia={setVelocidad}
              opciones={[
                { k: "1", t: "1×" },
                { k: "0.5", t: "½×" },
              ]}
            />
            <Segmentos
              etiqueta="En el pase"
              pequeño
              valor={pausaEnPase}
              onCambia={setPausaEnPase}
              opciones={[
                { k: "si", t: "Se para" },
                { k: "no", t: "Sigue" },
              ]}
            />
            <Segmentos
              etiqueta="Al acabar"
              pequeño
              valor={seguido}
              onCambia={setSeguido}
              opciones={[
                { k: "no", t: "Uno" },
                { k: "si", t: "Seguido" },
              ]}
            />
          </div>
        </div>
        <p className="hidden text-[11px] text-white/45 sm:block">
          Teclas: ← → cambia de pase · espacio pausa · R repite el pase · clic
          en el vídeo pausa
        </p>
        <div className="mt-1 min-w-0">{tira}</div>
      </div>

      {/* La decisión: cifras, frase, campo 2D y opciones */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Pastilla color={cl?.color ?? "#9ca3af"}>
            {cl?.t ?? doc.pase.clase}
          </Pastilla>
          {doc.calidad?.estado === "estimada" ? (
            <Pastilla color="#9CA3AF">lectura estimada</Pastilla>
          ) : null}
          <InfoTip>
            El % de cada línea es lo que suele salir ese pase desde esa zona del
            campo hacia la del compañero (nuestro modelo por zonas), no la
            lectura de esa jugada; la verde es la opción que más suele valer.
            Los jugadores y su sitio los lee del vídeo el motor de visión del
            ordenador del club, con 2-4 m de error; quien está fuera de plano no
            tiene línea. {doc.calidad?.motivo ?? ""}
          </InfoTip>
        </div>
        <div>
          <p className="text-lg font-bold leading-tight text-white">
            {doc.pase.nombre}
          </p>
          <p className="text-xs text-white/60">
            {doc.pase.parte}.ª parte · {Math.floor(doc.pase.segundo / 60)}′
            {doc.pase.t != null ? ` · ${fmt(doc.pase.t)} s con balón` : ""} ·{" "}
            {doc.pase.ok ? "pase bueno" : "pase fallado"}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Cifra
            t="Decisión"
            v={`${(doc.pase.decision * 1000).toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" })} ‰`}
            pie="frente a lo habitual"
          />
          <Cifra
            t="Opciones"
            v={String(foto.opciones.length)}
            pie={foto.mejor ? `mejor: ${foto.mejor.etiqueta}` : "a la vista"}
          />
          <Cifra
            t="Presión"
            v={foto.presion ? `${fmt(foto.presion.d)} m` : "—"}
            pie={
              foto.presion?.llega != null
                ? `llega en ${fmt(foto.presion.llega)} s`
                : "nadie se acerca"
            }
          />
        </div>
        <p className="text-sm leading-snug text-white/85">{frase(doc, foto)}</p>
        <Campo2D
          doc={doc}
          jugadores={jugadores}
          k={kp}
          foto={foto}
          espejo={espejo}
        />
        {foto.opciones.length ? (
          <ol className="grid gap-1">
            {foto.opciones.slice(0, 6).map((o, i) => (
              <li
                key={i}
                className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-xs ${o === foto.receptor ? "bg-white/10" : ""}`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: i === 0 ? "#22c55e" : colorPct(o.pOk) }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-white">
                  {o.j.dorsal ? `${o.j.dorsal} · ` : ""}
                  {o.etiqueta}
                  {o === foto.receptor ? (
                    <span className="text-white/55"> · la que dio</span>
                  ) : null}
                </span>
                <span
                  className="hidden font-mono text-[10px] tabular-nums text-white/45 sm:inline"
                  title="Rival más cerca de la línea de pase · rival más cerca del compañero"
                >
                  {o.linea != null
                    ? `línea ${fmt(o.linea, 0)} m`
                    : "línea libre"}{" "}
                  · {o.marca != null ? `marca ${fmt(o.marca, 0)} m` : "libre"}
                </span>
                <span className="font-mono tabular-nums text-white/70">
                  {Math.round(o.pOk * 100)} %
                </span>
                <span className="w-14 text-right font-mono tabular-nums text-white/45">
                  {mil(o.ev)}‰
                </span>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    </div>
  );
}

/** Hacia dónde ataca el Castilla en la imagen de este corte (de la homografía metros → píxeles). */
export function ladoEnTele(doc: DocDecisionVideo): "der" | "izq" | null {
  const L = doc.campo.largo,
    W = doc.campo.ancho;
  const hv = doc.imagen?.hv ?? [];
  const k0 = Math.round((doc.pase.segundo - doc.t0) * doc.hz);
  let votos = 0;
  for (let k = 0; k < hv.length; k++) {
    const h = hv[k];
    if (!h) continue;
    const a = proyecta(h, L * 0.4, W / 2),
      b = proyecta(h, L * 0.6, W / 2);
    if (!Number.isFinite(a[0]) || !Number.isFinite(b[0])) continue;
    votos += (b[0] > a[0] ? 1 : -1) * (Math.abs(k - k0) < doc.hz ? 3 : 1);
  }
  return votos > 0 ? "der" : votos < 0 ? "izq" : null;
}

function Cifra({ t, v, pie }: { t: string; v: string; pie: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-white/[0.05] px-2.5 py-2">
      <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-white/50">
        {t}
      </p>
      <p className="truncate font-mono text-base font-bold tabular-nums text-white sm:text-lg">
        {v}
      </p>
      <p className="truncate text-[10px] text-white/50">{pie}</p>
    </div>
  );
}

/** Un compañero sin identificar, por su sitio respecto al que pasa (el Castilla ataca hacia +x; +y es su banda derecha). */
function sitioDe(vx: number, vy: number, largo: number) {
  const fondo = vx > 4 ? "por delante" : vx < -4 ? "por detrás" : "a su altura";
  const banda = vy > 6 ? ", a la derecha" : vy < -6 ? ", a la izquierda" : "";
  return `a ${Math.round(largo)} m, ${fondo}${banda}`;
}

function frase(doc: DocDecisionVideo, f: Lectura) {
  const quien = doc.pase.nombre;
  if (!f.mejor)
    return `${quien} pasa; el motor no ve a sus compañeros en ese instante.`;
  const nombre = (o: Opcion) => o.etiqueta;
  const dio = f.receptor;
  const porque = (o: Opcion) =>
    o.linea != null && o.linea < 1.5
      ? "con un rival en la línea de pase"
      : o.marca != null && o.marca < 1.5
        ? "con el compañero marcado"
        : o.marca != null && o.marca > 5
          ? "con el compañero libre"
          : "";
  if (dio && dio === f.mejor)
    return `${quien} elige la opción que más vale con lo que se ve: ${nombre(dio)} (${Math.round(dio.pOk * 100)} % de acierto${porque(dio) ? `, ${porque(dio)}` : ""}).`;
  const base = dio
    ? `${quien} da a ${nombre(dio)} (${Math.round(dio.pOk * 100)} %)`
    : `${quien} pasa`;
  const pres =
    f.presion?.llega != null && f.presion.llega < 1.5
      ? ` con un rival llegando en ${fmt(f.presion.llega)} s`
      : f.presion && f.presion.d > 6
        ? ` sin nadie encima (rival a ${fmt(f.presion.d)} m)`
        : "";
  const trasl = doc.pase.traslada
    ? " El compañero la pierde enseguida: traslada el problema."
    : "";
  const malDio = dio && porque(dio) ? `, ${porque(dio)}` : "";
  return `${base}${malDio}${pres}; la que más valía era ${nombre(f.mejor)} (${Math.round(f.mejor.pOk * 100)} %, ${mil(f.mejor.ev)}‰${porque(f.mejor) ? `, ${porque(f.mejor)}` : ""}).${trasl}`;
}

/* La foto del pase vista desde arriba (el Castilla ataca a la derecha). */
function Campo2D({
  doc,
  jugadores,
  k,
  foto,
  espejo,
}: {
  doc: DocDecisionVideo;
  jugadores: Vivo[];
  k: number;
  foto: Lectura;
  espejo: boolean;
}) {
  const L = doc.campo.largo,
    W = doc.campo.ancho,
    E = 10;
  /* +y (la banda derecha del Castilla) abajo, como la banda cercana a la cámara en la tele (30/12/2026: estaba al revés). */
  const X = (x: number) => x * E,
    Y = (y: number) => y * E;
  const fin: Pos = foto.receptor
    ? foto.receptor.q
    : [(doc.pase.fx * L) / 100, W * (1 - doc.pase.fy / 100)];
  return (
    <svg
      viewBox={`-8 -8 ${L * E + 16} ${W * E + 16}`}
      className="block h-auto w-full rounded-xl"
      role="img"
      aria-label="El pase visto desde arriba"
    >
      <rect
        x={-8}
        y={-8}
        width={L * E + 16}
        height={W * E + 16}
        fill="#0d3b2a"
      />
      <g fill="none" stroke="#ffffff" strokeOpacity={0.3} strokeWidth={3}>
        <rect x={0} y={0} width={L * E} height={W * E} />
        <line x1={(L * E) / 2} y1={0} x2={(L * E) / 2} y2={W * E} />
        <circle cx={(L * E) / 2} cy={(W * E) / 2} r={91.5} />
        <rect x={0} y={(W * E) / 2 - 201.6} width={165} height={403.2} />
        <rect
          x={L * E - 165}
          y={(W * E) / 2 - 201.6}
          width={165}
          height={403.2}
        />
      </g>
      <g
        transform={
          espejo ? `rotate(180 ${(L * E) / 2} ${(W * E) / 2})` : undefined
        }
        className={espejo ? "cesped-espejo" : undefined}
      >
        {foto.pp
          ? foto.opciones.map((o, i) => (
              <line
                key={i}
                x1={X(foto.pp![0])}
                y1={Y(foto.pp![1])}
                x2={X(o.q[0])}
                y2={Y(o.q[1])}
                stroke={o === foto.mejor ? "#22c55e" : colorPct(o.pOk)}
                strokeOpacity={o === foto.mejor ? 1 : 0.55}
                strokeWidth={o === foto.mejor ? 7 : 3}
              />
            ))
          : null}
        {foto.pp ? (
          <line
            x1={X(foto.pp[0])}
            y1={Y(foto.pp[1])}
            x2={X(fin[0])}
            y2={Y(fin[1])}
            stroke="#ffffff"
            strokeWidth={5}
            strokeDasharray="16 10"
          />
        ) : null}
        {jugadores.map((j, i) => {
          const q = j.p[k];
          if (!q) return null;
          const mio = j.eq === doc.ataca;
          const esPasador = j === foto.pasador;
          return (
            <g key={i}>
              <circle
                cx={X(q[0])}
                cy={Y(q[1])}
                r={esPasador ? 15 : 11}
                fill={mio ? "#ffffff" : "#f87171"}
                stroke={esPasador ? "#fbbf24" : "#0b1020"}
                strokeWidth={esPasador ? 5 : 2}
              />
              {mio && j.dorsal ? (
                <text
                  x={X(q[0])}
                  y={Y(q[1]) + 5}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={700}
                  fill="#0b1020"
                >
                  {j.dorsal}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
      <text
        x={espejo ? 10 : L * E - 10}
        y={W * E - 12}
        textAnchor={espejo ? "start" : "end"}
        fontSize={22}
        fill="#ffffff"
        fillOpacity={0.55}
      >
        {espejo ? "← ataca, como en la tele" : "ataca →"}
      </text>
    </svg>
  );
}
