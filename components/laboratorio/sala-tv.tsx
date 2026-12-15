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

import { useEffect, useRef, useState } from "react";

import { traeOpta } from "@/lib/opta";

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
};

export type FuenteVideo = { listo: boolean; url: string | null; desde: number };

/** El HLS de esa parte, leído una vez con la forma de useRemoteDoc (efecto con bandera). */
export function useVideoDeLaParte(partido: string, parte: number): FuenteVideo {
  const [estado, setEstado] = useState<FuenteVideo>({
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
            listo: true,
            url: vigente ? v!.url : null,
            desde: v?.desde ?? (parte === 2 ? 45 * 60 : 0),
          });
      })
      .catch(() => {
        if (vivo) setEstado({ listo: true, url: null, desde: 0 });
      });
    return () => {
      vivo = false;
    };
  }, [partido, parte]);
  return estado;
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

/**
 * El vídeo de Opta siguiendo un reloj de fuera. `s` = segundo de partido que
 * toca; `enMarcha` lo reproduce a `ritmo` (×0,4 a ×4; más rápido, se queda
 * parado y salta al soltar). Devuelve null si no hay vídeo vigente.
 */
export function VideoEsclavo({
  fuente,
  s,
  enMarcha,
  ritmo = 1,
  sonido = false,
  ajuste,
  className = "absolute inset-0 h-full w-full object-contain",
  onFallo,
}: {
  fuente: FuenteVideo;
  s: number;
  enMarcha: boolean;
  ritmo?: number;
  sonido?: boolean;
  ajuste: number;
  className?: string;
  onFallo?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const sRef = useRef(s);
  const ajusteRef = useRef(ajuste);
  const falloRef = useRef(onFallo);
  /* Lo último que pidió el reloj, para cuando el vídeo acabe de cargar. */
  useEffect(() => {
    sRef.current = s;
    ajusteRef.current = ajuste;
    falloRef.current = onFallo;
  });

  useEffect(() => {
    const v = ref.current;
    if (!v || !fuente.url) return;
    let vivo = true;
    let hls: { destroy: () => void } | null = null;
    const alListo = () => {
      v.currentTime = Math.max(
        0,
        sRef.current - fuente.desde + ajusteRef.current,
      );
      v.muted = true;
    };
    (async () => {
      /* 15/12/2026: hls.js si el navegador puede (el HLS nativo de Chrome falló con
         una parte); el nativo, sólo donde no hay MSE (Safari del iPhone). */
      const { default: Hls } = await import("hls.js");
      if (!vivo) return;
      if (!Hls.isSupported()) {
        if (v.canPlayType("application/vnd.apple.mpegurl")) {
          v.src = fuente.url!;
          v.addEventListener("loadedmetadata", alListo, { once: true });
        } else falloRef.current?.();
        return;
      }
      const h = new Hls({
        startPosition: Math.max(
          0,
          sRef.current - fuente.desde + ajusteRef.current,
        ),
      });
      hls = h;
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (d.fatal && vivo) falloRef.current?.();
      });
      h.loadSource(fuente.url!);
      h.attachMedia(v);
      h.on(Hls.Events.MANIFEST_PARSED, alListo);
    })();
    return () => {
      vivo = false;
      hls?.destroy();
    };
  }, [fuente.url, fuente.desde]);

  /* Sigue al reloj: con margen al reproducir (no saltar a cada paso), exacto parado. */
  useEffect(() => {
    const v = ref.current;
    if (!v || v.readyState < 1) return;
    const rapido = ritmo > 4;
    const corre = enMarcha && !rapido;
    const objetivo = Math.max(0, s - fuente.desde + ajuste);
    const margen = corre ? 0.8 : 0.12;
    if (!(enMarcha && rapido) && Math.abs(v.currentTime - objetivo) > margen)
      v.currentTime = objetivo;
    v.playbackRate = clamp(ritmo, 0.25, 4);
    if (corre && v.paused) void v.play().catch(() => {});
    if (!corre && !v.paused) v.pause();
  }, [s, enMarcha, ritmo, ajuste, fuente.desde]);

  useEffect(() => {
    if (ref.current) ref.current.muted = !sonido;
  }, [sonido]);

  if (!fuente.url) return null;
  return (
    <video
      ref={ref}
      playsInline
      muted
      preload="auto"
      className={className}
      onError={() => falloRef.current?.()}
    />
  );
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
