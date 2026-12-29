"use client";

/*
| LA SALA DE TELE, COMPARTIDA (15/12/2026). Nació en «Ruptura» y la usan
| también «Gol explicado» y la «Réplica del partido»:
|
| - useVideoDeLaParte: el HLS de la parte entera que el ordenador del club
|   pide a Opta cada 6 h (`opta:video-partes`, firma de 24 h).
| - VideoEsclavo: ese vídeo siguiendo un reloj de fuera (segundos de partido),
|   para las pantallas que ya tienen el suyo (el 2D de la réplica, el relato
|   con voz del gol). Corrige la deriva saltando; parado, va al segundo exacto.
| - useSincronia: el desfase del reloj de Opta con el vídeo (1-2 s), el mismo
|   valor guardado en el aparato para las tres pantallas.
| - PortadaTV, Destello y CurvaTV: la portada de entrada, el borde que brilla
|   en un hito y la curva que va sumando con el cursor del vídeo.
*/

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import { traeOpta } from "@/lib/opta";
import { ALTA, ESCALA_VEL, SPRINT, colorVel, type MomentoTV } from "@/lib/laboratorio/gps-sala";

export const AMARILLO = "#FFD84D";
export const CLAVE_AJUSTE = "jqr:sincronia";
/** Medido el 15/12/2026: el vídeo va 1-2 s por delante del reloj de Opta. */
export const AJUSTE_DE_SALIDA = 1.5;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export type Partes = {
  partidos?: Record<
    string,
    {
      partes?: Record<
        string,
        { url: string; desde: number; duracion?: number; caduca?: number }
      >;
    }
  >;
  /** Partidos de los que Opta no tiene vídeo (500 en las dos partes): id → fecha. */
  sinVideo?: Record<string, string>;
};

/** `sinVideoOpta`: Opta no tiene vídeo de ese partido (no es que esté caducado). */
export type FuenteVideo = { listo: boolean; url: string | null; desde: number; sinVideoOpta?: boolean };

/** El HLS de esa parte, leído una vez con la forma de useRemoteDoc (efecto con bandera). */
const SIN_FUENTE: FuenteVideo = { listo: false, url: null, desde: 0 };
export function useVideoDeLaParte(partido: string, parte: number): FuenteVideo {
  /* Con su clave: al cambiar de parte no se sirve un instante el vídeo de la anterior. */
  const clave = `${partido}-${parte}`;
  const [estado, setEstado] = useState<FuenteVideo & { clave: string }>({
    clave: "",
    listo: false,
    url: null,
    desde: 0,
  });
  useEffect(() => {
    let vivo = true;
    void traeOpta<Partes>("opta:video-partes")
      .then((d) => {
        const v = d?.partidos?.[partido]?.partes?.[String(parte)];
        /* La firma vale 24 h: caducada, sin vídeo (la pantalla sigue con el campo). */
        const vigente =
          Boolean(v?.url) && (!v?.caduca || v.caduca > Date.now() + 60_000);
        if (vivo)
          setEstado({
            clave: `${partido}-${parte}`,
            listo: true,
            url: vigente ? v!.url : null,
            desde: v?.desde ?? (parte === 2 ? 45 * 60 : 0),
            sinVideoOpta: !vigente && Boolean(d?.sinVideo?.[partido]),
          });
      })
      .catch(() => {
        if (vivo)
          setEstado({
            clave: `${partido}-${parte}`,
            listo: true,
            url: null,
            desde: 0,
          });
      });
    return () => {
      vivo = false;
    };
  }, [partido, parte]);
  return estado.clave === clave
    ? { listo: estado.listo, url: estado.url, desde: estado.desde, sinVideoOpta: estado.sinVideoOpta }
    : SIN_FUENTE;
}

/** El desfase Opta ↔ vídeo, recordado en el aparato (el mismo en las tres pantallas). */
export function useSincronia(): [number, (d: number) => void] {
  const [ajuste, setAjuste] = useState(AJUSTE_DE_SALIDA);
  useEffect(() => {
    let vivo = true;
    void Promise.resolve().then(() => {
      const guardado = window.localStorage.getItem(CLAVE_AJUSTE);
      const g = guardado == null ? NaN : Number(guardado);
      if (vivo && Number.isFinite(g)) setAjuste(clamp(g, -8, 8));
    });
    return () => {
      vivo = false;
    };
  }, []);
  const cambia = (d: number) => {
    setAjuste((a) => {
      const n = clamp(a + d, -8, 8);
      try {
        window.localStorage.setItem(CLAVE_AJUSTE, String(n));
      } catch {
        /* sin almacenamiento: se queda en esta visita */
      }
      return n;
    });
  };
  return [ajuste, cambia];
}

/*
| EL RELOJ DE LA SALA (15/12/2026, 2.ª vuelta: «se ve a trompicones»).
| El experto de vídeo: un solo reloj maestro. Con vídeo manda el vídeo (su
| currentTime, leído en cada fotograma); sin él, un reloj continuo con el
| tiempo real del navegador (nunca un setInterval a 5 Hz). Pausar (la voz
| de Gol explicado, la tecla espacio) para el vídeo SIN saltar; sólo se salta
| cuando lo pide el usuario (barra, hito, «otra vez»). A más de ×4 el vídeo
| no da abasto: el reloj corre solo y el vídeo se coloca al parar.
*/
export type RelojSala = {
  /** Segundo de partido ahora mismo (se publica a ~30 por segundo). */
  t: number;
  enMarcha: boolean;
  setEnMarcha: (v: boolean | ((x: boolean) => boolean)) => void;
  /** Salta a un segundo de partido (y sigue como estaba, o arranca si `arranca`). */
  salta: (s: number, arranca?: boolean) => void;
  /** El <video> se engancha con esta función (ref de callback). */
  enganchaVideo: (el: HTMLVideoElement | null) => void;
  /** Hay vídeo vigente y no ha fallado. */
  conVideo: boolean;
  fallo: boolean;
  /** Cuántas veces se ha vuelto al principio (para reanimar la portada). */
  vuelta: number;
  otraVez: () => void;
  acabada: boolean;
};

export function useRelojSala({
  fuente,
  usarVideo = true,
  desde,
  hasta,
  ajuste,
  ritmo = 1,
  sonido = false,
  arrancaSolo = true,
  inicio,
  marcha,
  onFin,
}: {
  fuente: FuenteVideo;
  /** false: el vídeo no se pinta (vista sólo 2D) y manda el reloj propio. */
  usarVideo?: boolean;
  desde: number;
  hasta: number;
  ajuste: number;
  ritmo?: number;
  sonido?: boolean;
  arrancaSolo?: boolean;
  /** Dónde empieza (por defecto, `desde`). */
  inicio?: number;
  /** Si se da, la marcha la manda quien llama (p. ej. parada mientras habla la voz). */
  marcha?: boolean;
  /** Al llegar al final con la marcha de fuera. */
  onFin?: () => void;
}): RelojSala {
  /* El <video>, en una ref; `montado` cuenta cuándo cambia para volver a cargar. */
  const elRef = useRef<HTMLVideoElement | null>(null);
  const [montado, setMontado] = useState(0);
  const enganchaVideo = useCallback((v: HTMLVideoElement | null) => {
    if (elRef.current === v) return;
    elRef.current = v;
    setMontado((x) => x + 1);
  }, []);
  const [t, setT] = useState(inicio ?? desde);
  const [enMarchaPropia, setEnMarcha] = useState(arrancaSolo);
  const enMarcha = marcha ?? enMarchaPropia;
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const tRef = useRef(inicio ?? desde);
  const salto = useRef<number | null>(null);
  const listo = useRef(false);
  const conVideo = usarVideo && fuente.listo && Boolean(fuente.url) && !fallo;
  /* Lo que el bucle necesita sin reiniciarse. */
  /* Esperando al vídeo (aún se busca o aún carga): el reloj no corre, para que los rótulos no se adelanten. */
  const esperaVideo =
    usarVideo && !fallo && (!fuente.listo || Boolean(fuente.url));
  const vivoRef = useRef({
    enMarcha,
    ritmo,
    ajuste,
    desde,
    hasta,
    conVideo,
    esperaVideo,
    fuenteDesde: fuente.desde,
    onFin,
  });
  useEffect(() => {
    vivoRef.current = {
      enMarcha,
      ritmo,
      ajuste,
      desde,
      hasta,
      conVideo,
      esperaVideo,
      fuenteDesde: fuente.desde,
      onFin,
    };
  });

  /* Cargar el HLS cuando el <video> está montado. */
  useEffect(() => {
    const el = elRef.current;
    if (!el || !conVideo || !fuente.url) return;
    let vivo = true;
    listo.current = false;
    let hls: { destroy: () => void } | null = null;
    let nativo: (() => void) | null = null;
    const inicio = () =>
      Math.max(0, tRef.current - fuente.desde + vivoRef.current.ajuste);
    const alListo = () => {
      el.currentTime = inicio();
      el.muted = true;
      listo.current = true;
    };
    (async () => {
      /* hls.js si el navegador puede (el HLS nativo de Chrome falló con una parte); el nativo, sólo sin MSE (iPhone). */
      const { default: Hls } = await import("hls.js");
      if (!vivo) return;
      if (!Hls.isSupported()) {
        if (el.canPlayType("application/vnd.apple.mpegurl")) {
          el.src = fuente.url!;
          nativo = alListo;
          el.addEventListener("loadedmetadata", alListo, { once: true });
        } else setFallo(true);
        return;
      }
      const h = new Hls({ startPosition: inicio(), maxBufferLength: 20 });
      hls = h;
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (d.fatal && vivo) setFallo(true);
      });
      h.loadSource(fuente.url!);
      h.attachMedia(el);
      h.on(Hls.Events.MANIFEST_PARSED, alListo);
    })();
    const error = () => {
      if (vivo) setFallo(true);
    };
    el.addEventListener("error", error);
    return () => {
      vivo = false;
      listo.current = false;
      el.removeEventListener("error", error);
      if (nativo) el.removeEventListener("loadedmetadata", nativo);
      hls?.destroy();
    };
  }, [montado, conVideo, fuente.url, fuente.desde]);

  useEffect(() => {
    const el = elRef.current;
    if (el) el.muted = !sonido;
  }, [montado, sonido]);

  /* El bucle: un único requestAnimationFrame para toda la vida de la sala. */
  useEffect(() => {
    let id = 0;
    let previo: number | null = null;
    let publicado = 0;
    let ultimoT = NaN;
    let ritmoPuesto = NaN;
    let eraLento = false;
    let finAvisado = false;
    const paso = (ahora: number) => {
      const V = vivoRef.current;
      const dt = previo == null ? 0 : Math.min(0.25, (ahora - previo) / 1000);
      previo = ahora;
      const lento = V.ritmo > 4;
      const v = V.conVideo && listo.current ? elRef.current : null;
      if (salto.current != null) {
        tRef.current = Math.min(V.hasta, Math.max(V.desde, salto.current));
        salto.current = null;
        if (v)
          v.currentTime = Math.max(0, tRef.current - V.fuenteDesde + V.ajuste);
      }
      /* De más de ×4 a ritmo normal: el vídeo se había quedado atrás; se le pone donde va el reloj y ese fotograma no se lee. */
      let recienColocado = false;
      if (v && !lento && eraLento) {
        v.currentTime = Math.max(0, tRef.current - V.fuenteDesde + V.ajuste);
        recienColocado = true;
      }
      eraLento = lento;
      if (v && !lento) {
        if (ritmoPuesto !== V.ritmo) {
          v.playbackRate = Math.min(4, Math.max(0.25, V.ritmo));
          ritmoPuesto = V.ritmo;
        }
        if (V.enMarcha && v.paused && v.readyState >= 2)
          void v.play().catch(() => {});
        if (!V.enMarcha && !v.paused) v.pause();
        /* El vídeo manda; mientras busca, el reloj se queda donde estaba. */
        if (!recienColocado && !v.seeking && v.readyState >= 2) {
          const s = v.currentTime + V.fuenteDesde - V.ajuste;
          if (s >= V.desde - 2) tRef.current = s;
        }
      } else if (V.esperaVideo && !listo.current && !lento) {
        /* El vídeo aún no está: quieto. */
      } else {
        if (v && !v.paused) v.pause();
        if (V.enMarcha) tRef.current += dt * V.ritmo;
        /* A más de ×4, el vídeo espera y se coloca al parar. */
        if (
          v &&
          !V.enMarcha &&
          Math.abs(v.currentTime - (tRef.current - V.fuenteDesde + V.ajuste)) >
            0.3
        )
          v.currentTime = Math.max(0, tRef.current - V.fuenteDesde + V.ajuste);
      }
      if (tRef.current >= V.hasta) {
        tRef.current = V.hasta;
        /* Una sola vez por llegada al final (con la marcha de fuera, el padre tarda un render en pararla). */
        if (V.enMarcha && !finAvisado) {
          finAvisado = true;
          setEnMarcha(false);
          V.onFin?.();
        }
      } else finAvisado = false;
      /* Publicar a ~30 por segundo (y siempre que cambie estando parado). */
      if (ahora - publicado > 33 && tRef.current !== ultimoT) {
        publicado = ahora;
        ultimoT = tRef.current;
        setT(tRef.current);
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, []);

  const salta = (s: number, arranca?: boolean) => {
    salto.current = s;
    if (arranca) setEnMarcha(true);
  };
  const otraVez = () => {
    salto.current = desde;
    setVuelta((n) => n + 1);
    setEnMarcha(true);
  };
  const acabada = t >= hasta - 0.05;
  return {
    t,
    enMarcha,
    setEnMarcha: (x) => {
      /* Acabada, «ver» vuelve a empezar. */
      const nuevo = typeof x === "function" ? x(enMarcha) : x;
      if (nuevo && tRef.current >= hasta - 0.05) {
        salto.current = desde;
        setVuelta((n) => n + 1);
      }
      setEnMarcha(nuevo);
    },
    salta,
    enganchaVideo,
    conVideo,
    fallo,
    vuelta,
    otraVez,
    acabada,
  };
}

/** Atajos de teclado de la sala (fuera de los campos de texto). */
export function useTeclasSala(
  mapa: Record<string, (e: KeyboardEvent) => void>,
) {
  const ref = useRef(mapa);
  useEffect(() => {
    ref.current = mapa;
  });
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const d = e.target as HTMLElement | null;
      if (
        d &&
        (d.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(d.tagName))
      )
        return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      /* Espacio sobre un botón con foco ya lo pulsa el navegador: no hacer las dos cosas. */
      if (e.key === " " && d && d !== document.body && d.closest("button, a, [role=button], summary")) return;
      const k =
        e.key === " "
          ? "Espacio"
          : e.key.length === 1
            ? e.key.toLowerCase()
            : e.key;
      const h = ref.current[k];
      if (h) {
        e.preventDefault();
        h(e);
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
}

/** La chuleta de teclas, pequeña, debajo del reproductor. */
/*
| 16/12/2026 (expertos, contraste 1,07:1 en la Réplica): la chuleta iba en
| blanco al 45 % fijo y, fuera de la sala oscura, en el modo día quedaba
| blanco sobre blanco. Ahora con clases del tema: en la sala (siempre-oscuro)
| sigue clara; fuera, el modo día la pasa a tinta legible.
*/
export function ChuletaTeclas({ teclas }: { teclas: [string, string][] }) {
  return (
    <p className="hidden flex-wrap gap-x-3 gap-y-1 px-3 pb-2 text-[11px] text-white/70 sm:flex">
      {teclas.map(([k, q]) => (
        <span key={k}>
          <kbd className="rounded border border-white/25 px-1 font-mono text-[10px] text-white/85">
            {k}
          </kbd>{" "}
          {q}
        </span>
      ))}
    </p>
  );
}

/** La posición a mitad de dos muestras (2D fluido aunque las posiciones vayan a 2 o 5 por segundo). */
export function enMedio(
  ps: ([number, number] | null)[],
  f: number,
): [number, number] | null {
  const a = ps[Math.floor(f)];
  const b = ps[Math.ceil(f)];
  if (!a) return b ?? null;
  if (!b) return a;
  const k = f - Math.floor(f);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** El borde que brilla un instante (se monta con una `key` nueva en cada hito). */
export function Destello() {
  return (
    <div
      className="jqr-destello pointer-events-none absolute inset-0"
      style={{
        boxShadow: `inset 0 0 0 4px ${AMARILLO}, inset 0 0 70px rgba(255,216,77,.35)`,
      }}
    />
  );
}

/** La portada de entrada: dorsal grande, antetítulo, nombre y tres cifras; se funde sola. */
export function PortadaTV({
  antetitulo,
  dorsal,
  nombre,
  cifras,
}: {
  antetitulo: string;
  dorsal: string;
  nombre: string;
  cifras: [string, string][];
}) {
  return (
    <div
      className="jqr-portada pointer-events-none absolute inset-0 flex items-center justify-center"
      style={{
        background:
          "linear-gradient(90deg, rgba(5,8,11,.92) 0%, rgba(5,8,11,.72) 60%, rgba(5,8,11,.35) 100%)",
        color: "#FFFFFF",
      }}
    >
      <div className="flex w-[88%] items-center gap-3 sm:gap-6">
        <div
          className="fuente-club text-6xl font-black leading-none tabular-nums sm:text-[150px]"
          style={{ color: AMARILLO }}
        >
          {dorsal || "—"}
        </div>
        <div className="min-w-0">
          <p
            className="text-[9px] font-bold uppercase tracking-[0.3em] sm:text-xs"
            style={{ color: AMARILLO }}
          >
            {antetitulo}
          </p>
          <p className="fuente-club truncate text-2xl font-black uppercase leading-none sm:text-6xl">
            {nombre}
          </p>
          <div className="mt-2 flex gap-3 sm:mt-4 sm:gap-6">
            {cifras.map(([k, v]) => (
              <div key={k}>
                <p className="fuente-club text-lg font-bold tabular-nums leading-none sm:text-4xl">
                  {v}
                </p>
                <p
                  className="text-[8px] uppercase tracking-[0.2em] sm:text-[11px]"
                  style={{ color: "rgba(255,255,255,.6)" }}
                >
                  {k}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** El aviso grande de un hito, encima del vídeo o del campo (colores de tele, fijos). */
export function AvisoTV({
  texto,
  color = AMARILLO,
}: {
  texto: string;
  color?: string;
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[17%] flex justify-center px-3">
      <div
        className="jqr-hito fuente-club max-w-full rounded-md px-3 py-1 text-sm font-bold uppercase tracking-wide sm:px-5 sm:py-2 sm:text-2xl"
        style={{
          background: "rgba(5,8,11,.82)",
          color: "#FFFFFF",
          borderLeft: `4px solid ${color}`,
        }}
      >
        {texto}
      </div>
    </div>
  );
}

/**
 * La curva que va sumando con el cursor del vídeo, los hitos en raya y el
 * área ya recorrida en amarillo. Se pincha para saltar. Con `invertida`, los
 * valores pequeños se dibujan arriba (p. ej. metros a portería).
 */
export function CurvaTV({
  titulo,
  valor,
  puntos,
  t,
  desde,
  hasta,
  marcas,
  salta,
  etiqueta,
  invertida = false,
}: {
  titulo: string;
  valor: string;
  puntos: [number, number][];
  t: number;
  desde: number;
  hasta: number;
  marcas: { t: number; color: string }[];
  salta: (s: number) => void;
  etiqueta: string;
  invertida?: boolean;
}) {
  const W = 1000;
  const H = 80;
  const vs = puntos.map((p) => p[1]);
  const min = invertida ? Math.min(...vs, 0) : 0;
  const max = Math.max(0.01, ...vs.map((v) => Math.abs(v)));
  const X = (s: number) => ((s - desde) / Math.max(1, hasta - desde)) * W;
  const Y = (v: number) => {
    const f = invertida
      ? (max - v) / Math.max(0.01, max - min)
      : Math.max(0, v) / max;
    return H - 10 - f * (H - 22);
  };
  const camino = (ps: [number, number][]) =>
    ps
      .map(
        ([s, v], i) => `${i ? "L" : "M"}${X(s).toFixed(1)},${Y(v).toFixed(1)}`,
      )
      .join(" ");
  const hecho = puntos.filter((p) => p[0] <= t);
  const area =
    hecho.length > 1
      ? `${camino(hecho)} L${X(hecho[hecho.length - 1][0]).toFixed(1)},${H - 10} L${X(desde)},${H - 10} Z`
      : "";
  return (
    <div className="px-3 pt-3">
      <div
        className="flex items-baseline justify-between text-[10px] uppercase tracking-[0.16em]"
        style={{ color: "rgba(255,255,255,.55)" }}
      >
        <span>{titulo}</span>
        <span
          className="fuente-club text-base font-bold normal-case tracking-normal tabular-nums"
          style={{ color: AMARILLO }}
        >
          {valor}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-16 w-full cursor-pointer sm:h-20"
        preserveAspectRatio="none"
        role="img"
        aria-label={etiqueta}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          salta(desde + ((e.clientX - r.left) / r.width) * (hasta - desde));
        }}
      >
        <line
          x1={0}
          x2={W}
          y1={H - 10}
          y2={H - 10}
          stroke="rgba(255,255,255,.15)"
        />
        {area && <path d={area} fill="rgba(255,216,77,.18)" />}
        <path
          d={camino(puntos)}
          fill="none"
          stroke="rgba(255,255,255,.28)"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
        {hecho.length > 1 && (
          <path
            d={camino(hecho)}
            fill="none"
            stroke={AMARILLO}
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {marcas.map((m, i) => (
          <line
            key={i}
            x1={X(m.t)}
            x2={X(m.t)}
            y1={4}
            y2={H - 10}
            stroke={m.color}
            strokeOpacity={t >= m.t ? 0.7 : 0.25}
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <line
          x1={X(t)}
          x2={X(t)}
          y1={0}
          y2={H}
          stroke="#FFFFFF"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

/** La voz del navegador: dice un texto (cancelando el anterior). Un borrador; la buena es la del entrenador. */
export function di(texto: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(texto);
  u.lang = "es-ES";
  u.rate = 1.05;
  const es = window.speechSynthesis
    .getVoices()
    .find((v) => v.lang?.startsWith("es"));
  if (es) u.voice = es;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/*
| LOS DATOS DEL GPS SOBRE EL VÍDEO (15/12/2026, editor de vídeo y expertos).
| Sin seguimiento en la imagen no se señala a nadie en el vídeo: el dato va
| por identidad (dorsal + apellido + cifra) en la zona libre de la derecha
| (ni el marcador de la tele, arriba a la izquierda, ni el logo, ni el
| centro, donde suele ir el balón). Uno a la vez (cola en gps-sala.ts).
*/
/** El acabado común de los rótulos sobre el vídeo (16/12/2026): cristal oscuro, borde fino y sombra. */
export const PANEL_TV: CSSProperties = {
  background: "linear-gradient(180deg, rgba(18,24,31,.92) 0%, rgba(6,9,12,.9) 100%)",
  border: "1px solid rgba(255,255,255,.09)",
  boxShadow: "0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.06)",
  backdropFilter: "blur(6px)",
  WebkitBackdropFilter: "blur(6px)",
};

export function FichaDatoTV({ m }: { m: MomentoTV }) {
  const acento = m.acento ?? AMARILLO;
  return (
    <div className="pointer-events-none absolute right-[3%] top-[22%] flex max-w-[42%] justify-end" style={{ color: "#FFFFFF" }}>
      <div key={`${m.t}-${m.nombre ?? ""}`} className="relative flex items-stretch overflow-hidden rounded-lg" style={PANEL_TV}>
        <span className="sala-ficha-barra w-1 shrink-0" style={{ background: acento }} />
        <div className="sala-ficha flex items-center gap-2 px-2.5 py-1.5 sm:gap-3 sm:px-3.5 sm:py-2">
          {m.dorsal && (
            <span className="fuente-club grid h-7 min-w-7 place-items-center rounded px-1 text-base font-black tabular-nums sm:h-10 sm:min-w-10 sm:text-2xl" style={{ background: AMARILLO, color: "#0B0F14" }}>
              {m.dorsal}
            </span>
          )}
          <div className="min-w-0">
            {m.nombre && <p className="fuente-club truncate text-[11px] font-bold uppercase leading-tight tracking-wide sm:text-lg">{m.nombre}</p>}
            <p className="fuente-club flex items-baseline gap-1.5 leading-none">
              <span className="text-xl font-black tabular-nums sm:text-[32px]" style={{ color: acento === AMARILLO ? AMARILLO : "#FFFFFF" }}>
                {m.cifra}
              </span>
              {m.unidad && <span className="text-[10px] font-bold uppercase tracking-[0.12em] sm:text-xs" style={{ color: "rgba(255,255,255,.7)" }}>{m.unidad}</span>}
            </p>
            {m.nota && <p className="mt-0.5 truncate text-[10px] sm:text-xs" style={{ color: "rgba(255,255,255,.72)" }}>{m.nota}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Velocímetro en barra (más legible en el móvil que un arco): 0-36 km/h, con alta intensidad y sprint marcados y su punta. */
export function VelocimetroTV({ v, punta, dorsal, nombre, donde = "bottom-[8%] right-[3%]", enLinea = false }: { v: number | null; punta?: number | null; dorsal?: string; nombre?: string; donde?: string; enLinea?: boolean }) {
  const pc = (x: number) => `${(Math.max(0, Math.min(36, x)) / 36) * 100}%`;
  return (
    <div className={`pointer-events-none ${enLinea ? "relative w-full" : `absolute ${donde} w-[34%]`} min-w-[130px] rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-2`} style={{ ...PANEL_TV, color: "#FFFFFF" }}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="fuente-club truncate text-[10px] font-bold uppercase tracking-wide sm:text-xs">
          {dorsal ? `${dorsal} · ` : ""}
          {nombre}
        </span>
        <span className="fuente-club text-lg font-black tabular-nums leading-none sm:text-2xl" style={{ color: colorVel(v) }}>
          {v == null ? "—" : Math.round(v)}
          <span className="ml-1 text-[9px] font-bold tracking-[0.12em] text-white/70 sm:text-[10px]">KM/H</span>
        </span>
      </div>
      <div className="relative mt-1 h-2 rounded-full" style={{ background: "rgba(255,255,255,.12)" }}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: v == null ? 0 : pc(v), background: colorVel(v), transition: "width 120ms linear" }} />
        {[ALTA, SPRINT].map((u) => (
          <span key={u} className="absolute -top-0.5 h-3 w-px" style={{ left: pc(u), background: "rgba(255,255,255,.55)" }} />
        ))}
        {punta != null && <span className="absolute -top-1 h-4 w-0.5" style={{ left: pc(punta), background: AMARILLO }} title="Su punta en la jugada" />}
      </div>
      <p className="mt-0.5 text-[9px] sm:text-[10px]" style={{ color: "rgba(255,255,255,.6)" }}>
        estimado por GPS · rayas: {ALTA} y {SPRINT} km/h
      </p>
    </div>
  );
}

/** La estela de un jugador en el 2D, por tramos del color de su velocidad. Puntos ya en coordenadas del SVG. */
export function EstelaVel({ pts, vs, ancho = 4 }: { pts: [number, number][]; vs: (number | null)[]; ancho?: number }) {
  return (
    <g>
      {pts.slice(1).map((p, i) => (
        <line key={i} x1={pts[i][0]} y1={pts[i][1]} x2={p[0]} y2={p[1]} stroke={colorVel(vs[i + 1] ?? null)} strokeOpacity={0.35 + (0.55 * (i + 1)) / pts.length} strokeWidth={ancho} strokeLinecap="round" />
      ))}
    </g>
  );
}

/** La leyenda de la escala de velocidad (la misma en las tres pantallas). */
export function LeyendaVel({ estimada = false }: { estimada?: boolean }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: "rgba(255,255,255,.6)" }}>
      <span className="uppercase tracking-[0.14em]">Estela por velocidad{estimada ? " (estimada)" : ""}</span>
      {ESCALA_VEL.map((z, i) => (
        <span key={z.nombre} className="inline-flex items-center gap-1">
          <span className="inline-block h-1.5 w-4 rounded-full" style={{ background: z.color }} />
          {z.nombre}
          {i === 1 ? ` (7-${ALTA})` : i === 2 ? ` (${ALTA}-${SPRINT})` : i === 3 ? ` (+${SPRINT})` : ""}
        </span>
      ))}
    </p>
  );
}

/** La franja de cifras común: etiqueta pequeña, valor grande, contexto debajo. */
/** Una cifra de la franja: `sentido` es la lectura de la escala («↓ menos es mejor»), en su propia línea. */
export type CifraFranja = { etiqueta: string; valor: string; nota?: string; sentido?: string };

export function FranjaCifras({ cifras, cuatro = false }: { cifras: CifraFranja[]; /** Rejilla fija de 4 columnas (4 + 4, sin huérfanas; Réplica 16/12/2026). */ cuatro?: boolean }) {
  if (!cifras.length) return null;
  return (
    <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl ${cuatro ? "lg:grid-cols-4" : "sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]"}`} style={{ background: "rgba(255,255,255,.08)" }}>
      {cifras.map((c) => (
        <div key={c.etiqueta} className="min-w-0 px-3 py-2.5" style={{ background: "#0B0F14", color: "#FFFFFF" }}>
          <p className="line-clamp-2 text-[10px] font-bold uppercase leading-tight tracking-[0.14em]" style={{ color: "rgba(255,255,255,.55)" }}>
            {c.etiqueta}
          </p>
          <p className="fuente-club mt-0.5 text-2xl font-black tabular-nums leading-none sm:text-[28px]">{c.valor}</p>
          {c.nota && <p className={`mt-1 text-[11px] leading-snug ${cuatro ? "" : "line-clamp-2"}`} style={{ color: "rgba(255,255,255,.62)" }}>{c.nota}</p>}
          {c.sentido && <p className="mt-1 text-[11px] font-semibold leading-snug" style={{ color: "rgba(255,255,255,.8)" }}>{c.sentido}</p>}
        </div>
      ))}
    </div>
  );
}
