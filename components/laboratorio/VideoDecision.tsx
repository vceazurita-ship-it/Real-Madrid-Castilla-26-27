"use client";

/**
 * EL PASE EN EL VÍDEO, CON EL DIBUJO ENCIMA (30/12/2026).
 *
 * El analista, al ver el hilo de @carzo4: «es mucho mejor porque va asociado y
 * pintando vídeo a la vez». Sobre el corte de Opta de ese pase
 * (scripts/decisiones-video.mjs) se dibuja, con lo que el motor de visión ha
 * leído de la imagen (jugadores en metros a 10 Hz y la homografía metros →
 * píxeles de cada muestra, `imagen.hv`):
 *  - a cada jugador, con su estela del último segundo (los nuestros en blanco,
 *    el rival en rojo);
 *  - en el pase, la línea del que pasa a cada compañero con lo que suele salir
 *    ese pase desde ahí (el % de acierto de la pareja de zonas de nuestro
 *    modelo) y, en verde, la que más valor suele dar; el pase que dio, en
 *    blanco discontinuo;
 *  - el rival más cercano al que pasa: a cuántos metros está, a qué velocidad
 *    se acerca y cuánto tardaría en llegar.
 * El vídeo se para 2,5 s en el pase para leerlo (se puede quitar).
 *
 * Lo que no sabe, y se dice: el motor ve lo que enseña la cámara de la tele (un
 * compañero fuera de plano no tiene línea) y el sitio de cada uno tiene un
 * error de 2-4 m.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import { Pastilla, Segmentos } from "@/components/ui/kit";

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));

type JugadorV = { eq: string | null; por: boolean; id: string | null; nombre: string; dorsal: string; pos: string; est: string; vel?: (number | null)[] };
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
  pase: { jugador: string; nombre: string; receptor: string | null; parte: number; segundo: number; x: number; y: number; fx: number; fy: number; ok: boolean; t: number | null; clase: string; decision: number; traslada?: boolean };
};
/** Lo que suele salir y valer un pase de (x, y) a (fx, fy) en Opta 0-100 (del modelo de la pantalla). */
export type Probabilidad = (x: number, y: number, fx: number, fy: number) => { pOk: number; ev: number };

const decodifica = (txt: string) => {
  const out: ([number, number] | null)[] = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const v = (IDX.get(txt[k]) ?? 0) * 4096 + (IDX.get(txt[k + 1]) ?? 0) * 64 + (IDX.get(txt[k + 2]) ?? 0);
    out.push([Math.floor(v / 320) / 4 - 5, (v % 320) / 4 - 5]);
  }
  return out;
};

const proyecta = (h: number[], x: number, y: number): [number, number] => {
  const w = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};

const CLASES: Record<string, string> = {
  conservador: "Acertado pero conservador",
  traslada: "Traslada el problema",
  mejor: "Buena decisión",
};

const PAUSA_MS = 2500;

export function VideoDecision({ doc, probabilidad, alCerrar }: { doc: DocDecisionVideo; probabilidad: Probabilidad; alCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [pausaEnPase, setPausaEnPase] = useState<"si" | "no">("si");
  const yaParo = useRef(false);

  const L = doc.campo.largo, W = doc.campo.ancho;
  const tPase = doc.pase.segundo - doc.t0;
  const jugadores = useMemo(() => doc.jugadores.filter((j) => j.eq && j.eq !== "arb").map((j) => ({ ...j, p: decodifica(j.pos) })), [doc]);
  const hv = doc.imagen?.hv ?? [];
  const ancho = doc.imagen?.ancho ?? 1280, alto = doc.imagen?.alto ?? 720;

  /* El reloj del vídeo, a cada fotograma que pinta; y la pausa en el pase. */
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let id = 0;
    const paso = () => {
      /* Sólo si ha cambiado: en pausa no se repinta el dibujo en cada fotograma. */
      setT((antes) => (antes === v.currentTime ? antes : v.currentTime));
      if (pausaEnPase === "si" && !yaParo.current && !v.paused && v.currentTime >= tPase) {
        yaParo.current = true;
        v.pause();
        window.setTimeout(() => void v.play().catch(() => undefined), PAUSA_MS);
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    const vuelve = () => {
      if (v.currentTime < tPase - 0.3) yaParo.current = false;
    };
    v.addEventListener("seeked", vuelve);
    return () => {
      cancelAnimationFrame(id);
      v.removeEventListener("seeked", vuelve);
    };
  }, [pausaEnPase, tPase]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);

  const k = Math.max(0, Math.min(doc.n - 1, Math.round(t * doc.hz)));
  const h = hv[k];
  const enPase = t >= tPase - 1.2 && t <= tPase + 0.6;

  /* Opta (hacia la portería del que pasa; el Castilla ataca a la derecha en el clip) ↔ metros. */
  const aOpta = (x: number, y: number) => [(x * 100) / L, 100 * (1 - y / W)] as const;
  const deOpta = (x: number, y: number) => [(x * L) / 100, W * (1 - y / 100)] as const;

  const nuestros = jugadores.filter((j) => j.eq === doc.ataca);
  const suyos = jugadores.filter((j) => j.eq !== doc.ataca);
  const kp = Math.max(0, Math.min(doc.n - 1, Math.round(tPase * doc.hz)));
  const kv = enPase ? Math.min(k, kp) : k;
  /* El que pasa: por su id si el motor lo ha reconocido; si no, el nuestro más cerca de donde Opta pone el pase. */
  const origen = deOpta(doc.pase.x, doc.pase.y);
  const pasador =
    nuestros.find((j) => j.id === doc.pase.jugador && j.p[kv]) ??
    [...nuestros].filter((j) => j.p[kv]).sort((a, b) => Math.hypot(a.p[kv]![0] - origen[0], a.p[kv]![1] - origen[1]) - Math.hypot(b.p[kv]![0] - origen[0], b.p[kv]![1] - origen[1]))[0];
  const pp = pasador?.p[kv] ?? null;

  const opciones =
    enPase && pp
      ? nuestros
          .filter((j) => j !== pasador && !j.por && j.p[kv])
          .map((j) => {
            const q = j.p[kv]!;
            const [ox, oy] = aOpta(pp[0], pp[1]);
            const [dx, dy] = aOpta(q[0], q[1]);
            return { j, q, ...probabilidad(ox, oy, dx, dy) };
          })
      : [];
  /* ev ya es la media del xPV de los buenos y los fallados: la que más suele valer. */
  const mejor = opciones.length ? opciones.reduce((a, b) => (b.ev > a.ev ? b : a)) : null;
  const receptor = opciones.find((o) => o.j.id && o.j.id === doc.pase.receptor) ?? null;

  /* El rival más cercano al que pasa y cómo se acerca (medio segundo antes). */
  let presion: { q: [number, number]; d: number; v: number; llega: number | null } | null = null;
  if (enPase && pp) {
    const k0 = Math.max(0, kv - Math.round(doc.hz / 2));
    const p0 = pasador?.p[k0] ?? pp;
    for (const r of suyos) {
      const q = r.p[kv];
      if (!q) continue;
      const d = Math.hypot(q[0] - pp[0], q[1] - pp[1]);
      if (presion && d >= presion.d) continue;
      const q0 = r.p[k0];
      const d0 = q0 ? Math.hypot(q0[0] - p0[0], q0[1] - p0[1]) : d;
      const v = (d0 - d) / ((kv - k0) / doc.hz || 1);
      presion = { q, d, v, llega: v > 0.5 ? d / v : null };
    }
  }

  const P = (x: number, y: number) => (h ? proyecta(h, x, y) : [0, 0]);
  const color = (pOk: number) => (pOk >= 0.8 ? "#22c55e" : pOk >= 0.6 ? "#f59e0b" : "#ef4444");
  const fmt = (n: number, d = 1) => n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-2 sm:p-6" role="dialog" aria-modal="true" onClick={alCerrar}>
      <div className="siempre-oscuro w-full max-w-5xl min-w-0 rounded-2xl bg-[#0b1020] p-3 sm:p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Pastilla color={doc.pase.clase === "mejor" ? "#22c55e" : doc.pase.clase === "traslada" ? "#f59e0b" : "#60a5fa"}>{CLASES[doc.pase.clase] ?? doc.pase.clase}</Pastilla>
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
            {doc.pase.nombre} · {Math.floor(doc.pase.segundo / 60)}′{doc.pase.t != null ? ` · ${fmt(doc.pase.t)} s con balón` : ""}
          </p>
          <Segmentos
            etiqueta="Reproducción"
            pequeño
            valor={pausaEnPase}
            opciones={[
              { k: "si", t: "Pausa en el pase" },
              { k: "no", t: "Seguido" },
            ]}
            onCambia={setPausaEnPase}
          />
          <button type="button" onClick={alCerrar} className="rounded-lg p-1.5 text-white/70 hover:bg-white/10" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="relative w-full overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${ancho} / ${alto}` }}>
          <video ref={video} src={doc.video} controls autoPlay muted playsInline preload="auto" className="absolute inset-0 h-full w-full" />
          {h ? (
            <svg viewBox={`0 0 ${ancho} ${alto}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
              {/* Estelas y jugadores */}
              {jugadores.map((j, i) => {
                const q = j.p[k];
                if (!q) return null;
                const mio = j.eq === doc.ataca;
                const estela = [];
                for (let s = Math.max(0, k - doc.hz); s <= k; s++) if (j.p[s]) estela.push(P(j.p[s]![0], j.p[s]![1]).join(","));
                const [u, v] = P(q[0], q[1]);
                return (
                  <g key={i}>
                    {estela.length > 1 ? <polyline points={estela.join(" ")} fill="none" stroke={mio ? "#ffffff" : "#f87171"} strokeOpacity={0.55} strokeWidth={3} /> : null}
                    <ellipse cx={u} cy={v} rx={13} ry={5} fill="none" stroke={mio ? "#ffffff" : "#f87171"} strokeWidth={2.5} />
                  </g>
                );
              })}
              {/* Las opciones de pase */}
              {pp
                ? opciones.map((o, i) => {
                    const [a, b] = P(pp[0], pp[1]);
                    const [c, d] = P(o.q[0], o.q[1]);
                    const esMejor = o === mejor;
                    return (
                      <g key={`o${i}`}>
                        <line x1={a} y1={b} x2={c} y2={d} stroke={esMejor ? "#22c55e" : color(o.pOk)} strokeWidth={esMejor ? 5 : 3} strokeOpacity={0.9} />
                        <rect x={c - 26} y={d - 38} width={52} height={22} rx={5} fill="#0b1020" fillOpacity={0.85} stroke={esMejor ? "#22c55e" : color(o.pOk)} />
                        <text x={c} y={d - 22} textAnchor="middle" fontSize={15} fontWeight={700} fill="#ffffff">
                          {Math.round(o.pOk * 100)}%
                        </text>
                      </g>
                    );
                  })
                : null}
              {/* El pase que dio */}
              {pp && enPase ? (
                (() => {
                  const [a, b] = P(pp[0], pp[1]);
                  const fin = receptor ? receptor.q : deOpta(doc.pase.fx, doc.pase.fy);
                  const [c, d] = P(fin[0], fin[1]);
                  return <line x1={a} y1={b} x2={c} y2={d} stroke="#ffffff" strokeWidth={4} strokeDasharray="14 9" />;
                })()
              ) : null}
              {/* El que pasa y el rival que llega */}
              {pp ? <circle cx={P(pp[0], pp[1])[0]} cy={P(pp[0], pp[1])[1]} r={16} fill="none" stroke="#fbbf24" strokeWidth={3} /> : null}
              {presion ? (
                (() => {
                  const [u, v] = P(presion.q[0], presion.q[1]);
                  const txt = `Rival a ${fmt(presion.d)} m${presion.v > 0.5 ? ` · se acerca a ${fmt(presion.v)} m/s · llega en ${fmt(presion.llega ?? 0)} s` : " · no se acerca"}`;
                  const w = txt.length * 8.2 + 16;
                  return (
                    <g>
                      <circle cx={u} cy={v} r={14} fill="none" stroke="#f87171" strokeWidth={3} />
                      <rect x={Math.min(ancho - w - 4, Math.max(4, u - w / 2))} y={Math.min(alto - 34, v + 14)} width={w} height={26} rx={6} fill="#0b1020" fillOpacity={0.88} stroke="#f87171" />
                      <text x={Math.min(ancho - w - 4, Math.max(4, u - w / 2)) + 8} y={Math.min(alto - 34, v + 14) + 18} fontSize={15} fill="#ffffff">
                        {txt}
                      </text>
                    </g>
                  );
                })()
              ) : null}
            </svg>
          ) : null}
          {!h && t > 0 ? <p className="absolute left-2 top-2 rounded bg-black/70 px-2 py-1 text-xs text-white/80">Otra cámara: sin dibujo en este tramo</p> : null}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-white/70">
          {mejor && pasador
            ? `En el pase: ${opciones.length} compañeros a la vista. La línea verde es la opción que más suele dar desde ahí (${mejor.j.nombre || "un compañero"}, ${Math.round(mejor.pOk * 100)} % de acierto habitual)${receptor && receptor !== mejor ? `; dio a ${receptor.j.nombre || "otro"} (${Math.round(receptor.pOk * 100)} %).` : receptor ? ", y es la que eligió." : "."} `
            : "Las líneas salen en el momento del pase. "}
          El % es lo que suele salir ese pase por zonas (nuestro modelo), no la lectura de esa jugada; el motor ve lo que enseña la cámara y el sitio de cada uno tiene 2-4 m de error.
          {doc.calidad?.estado === "estimada" ? " Lectura estimada (sin GPS para comprobarla)." : ""}
        </p>
      </div>
    </div>
  );
}
