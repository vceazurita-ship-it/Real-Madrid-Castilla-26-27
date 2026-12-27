"use client";

/**
 * AVISO DIARIO DEL ADMINISTRADOR: PLATAFORMAS Y PENDIENTES.
 *
 * 14/11/2026: nació como recordatorio de la base de datos (Supabase cortado,
 * plan B en un Postgres gratis de Render que caduca el 14/12/2026).
 * 15/11/2026: enseña además cómo van las tres plataformas con límite gratis
 * (Render, la base de datos y Backblaze B2) y lo que queda por cerrar a mano
 * (hoy, el alta en la API de BeSoccer). Los datos los deja cada día el
 * ordenador del club en el documento `salud:plataformas`
 * (scripts/salud-datos.mjs, lanzado por el vigía), junto con la copia de la
 * base. Sale SÓLO al administrador, la primera vez que entra cada día; se
 * cierra hasta mañana (recordado en este aparato).
 */

import { useEffect, useState } from "react";
import { Database, X } from "lucide-react";

import { useAdmin } from "@/hooks/useAdmin";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { version as VERSION_NEXT } from "next/package.json";

const CLAVE = "rmcf:aviso-base-datos";

type Estado = {
  comprobadoEn?: string;
  base?: { bytes: number; caduca?: string; dias?: number };
  b2?: { bytes: number; ficheros: number; tope: number };
  render?: { publicacionesMes: number; minutosEstimados: number; tope: number; porBuild?: number; estimado?: boolean; incluyeArranque?: boolean };
  supabase?: string;
  copia?: { dia: string; bytes: number };
  avisos?: string[];
  pendientes?: { id: string; titulo: string; texto: string }[];
};

const hoy = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);
/** «2027-01-08» → «08/01/2027». */
const fechaCorta = (iso: string) => iso.split("-").reverse().join("/");
/** Lo de Render tal cual es: publicaciones de este mes por los minutos que se suponen a cada una. */
const textoRender = (r: NonNullable<Estado["render"]>) =>
  r.estimado
    ? `${r.publicacionesMes} publicaciones este mes × unos ${r.porBuild ?? 4} min ≈ ${r.minutosEstimados} de ${r.tope} min. Es una estimación: la cifra exacta llega con la clave de la API de Render; Render además avisa por correo al 70 %.`
    : r.incluyeArranque
      ? `${r.minutosEstimados} de ${r.tope} min este mes en ${r.publicacionesMes} despliegues (sin los cancelados): tiempo de despliegue de la API de Render, incluye el arranque, así que la compilación sola es algo menos.`
      : `${r.minutosEstimados} de ${r.tope} min de compilación este mes, en ${r.publicacionesMes} compilaciones sin las canceladas (dato de la API de Render).`;
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace(".", ",")} GB` : `${Math.round(b / 1e6)} MB`);

function Barra({ nombre, uso, detalle, estimado = false }: { nombre: string; uso: number; detalle: string; estimado?: boolean }) {
  /* El % que se lee es el real (puede pasar de 100); la barra se corta en su ancho. */
  const pct = Math.max(0, Math.round(uso * 100));
  const ancho = Math.min(100, pct);
  /* 26/12/2026: una estimación nunca sale en rojo (el analista: «el dato es falso»); como mucho, ámbar. */
  const color = pct >= 85 && !estimado ? "#ef4444" : pct >= 70 ? "#f59e0b" : "#22c55e";
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold text-white">{nombre}</span>
        <span className="tabular-nums text-white/70">
          {estimado ? "≈ " : ""}
          {pct} %{estimado ? " (estimación)" : ""}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${ancho}%`, background: color }} />
      </div>
      <p className="mt-1 text-xs text-white/60">{detalle}</p>
    </li>
  );
}

export function AvisoBaseDatos() {
  const { admin } = useAdmin();
  /* Lo de este aparato y la cuenta de días, al montar (no en cada pintado: regla de pureza). */
  const [vistoHoy, setVistoHoy] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return localStorage.getItem(CLAVE) === hoy();
    } catch {
      return false;
    }
  });
  const [estado, setEstado] = useState<Estado | null>(null);
  const abierto = admin === true && !vistoHoy;

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    fetch("/api/docs?key=salud%3Aplataformas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (vivo && j?.data) setEstado(j.data as Estado);
      })
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [abierto]);

  const cierra = () => {
    try {
      localStorage.setItem(CLAVE, hoy());
    } catch {
      /* nada */
    }
    setVistoHoy(true);
  };

  if (!abierto) return null;

  const pendientes = estado?.pendientes ?? [];
  /*
  | 25/12/2026 (el analista: «avisos de caducidad que ya no tienen sentido»):
  | el aviso sólo se abre si hay algo que hacer (un aviso del parte o un
  | pendiente). Todo en orden = no se interrumpe; las barras siguen en
  | Ajustes → Poner al día (PanelPlataformas).
  */
  if (!estado || ((estado.avisos?.length ?? 0) === 0 && pendientes.length === 0)) return null;

  return (
    <div className="modal-veil fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="aviso-bd-titulo">
      <div className="siempre-oscuro max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-500/50 bg-[#141414] p-5 text-white shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          {/* text-white propio (18/11/2026): heredado, en modo día salía casi negro sobre el fondo oscuro. */}
          <p id="aviso-bd-titulo" className="flex items-center gap-2 text-base font-semibold text-white">
            <Database size={18} className="text-amber-400" aria-hidden />
            Plataformas y pendientes
          </p>
          <button type="button" onClick={cierra} aria-label="Cerrar" className="rounded-lg p-1 text-white/60 hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 text-sm text-white/80">
          {(estado?.avisos?.length ?? 0) > 0 && (
            <ul className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
              {estado!.avisos!.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}

          {/* 25/12/2026: la fecha sólo se recuerda cuando de verdad aprieta (10 días o menos); el resto del tiempo va en el panel de Ajustes. */}
          {estado?.base?.caduca && estado.base.dias != null && estado.base.dias >= 0 && estado.base.dias <= 10 && (
            <p className="font-semibold text-amber-300">
              La base de datos gratis de Render caduca el {fechaCorta(estado.base.caduca)} (quedan {estado.base.dias} días).
            </p>
          )}

          {estado ? (
            <ul className="space-y-3">
              {estado.render && (
                <Barra
                  nombre="Render · minutos de compilación"
                  uso={estado.render.minutosEstimados / estado.render.tope}
                  detalle={textoRender(estado.render)}
                  estimado={estado.render.estimado}
                />
              )}
              {estado.base && <Barra nombre="Base de datos" uso={estado.base.bytes / 1e9} detalle={`${mb(estado.base.bytes)} de 1 GB.`} />}
              {estado.b2 && (
                <Barra nombre="Vídeos, fotos y copias (Backblaze)" uso={estado.b2.bytes / estado.b2.tope} detalle={`${mb(estado.b2.bytes)} de 10 GB · ${estado.b2.ficheros} ficheros.`} />
              )}
              {estado.copia && <li className="text-xs text-white/60">Última copia de la base: {estado.copia.dia} ({mb(estado.copia.bytes)}), en el ordenador del club y en Backblaze.</li>}
            </ul>
          ) : (
            <p className="text-xs text-white/50">Todavía no ha llegado la comprobación de hoy del ordenador del club.</p>
          )}

          {pendientes.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/50">Pendiente de cerrar</p>
              <ul className="mt-1.5 space-y-2">
                {pendientes.map((p) => (
                  <li key={p.id} className="rounded-xl border border-white/10 p-3">
                    <p className="font-semibold text-white">{p.titulo}</p>
                    <p className="mt-0.5 text-xs text-white/70">{p.texto}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-white/50">Sólo lo ves tú (administrador), una vez al día. Si algo pasa del 70 %, llega además un correo sólo si «Límites de las plataformas» está activo en Ajustes → Correos automáticos.</p>
        </div>

        <button type="button" onClick={cierra} className="mt-4 min-h-[44px] w-full rounded-xl bg-amber-500 px-4 text-sm font-bold text-black hover:brightness-110">
          Entendido, hoy no más
        </button>
      </div>
    </div>
  );
}

/**
 * Lo mismo que el aviso, como panel fijo de Ajustes (18/11/2026): dónde está
 * de verdad cada límite gratis hoy (Render, la base y Backblaze), sin esperar
 * al aviso del día. Mismo documento `salud:plataformas`.
 *
 * 25/12/2026 (Ajustes en pestañas): la lectura va en `useSaludPlataformas`,
 * que hace la página una sola vez para el Resumen y para la pestaña
 * «Plataformas y almacén»; el panel pasa al kit (titular con lo más lleno).
 */
export type SaludPlataformas = Estado;

/** undefined = leyendo; null = no ha llegado o no se ha podido leer. */
export function useSaludPlataformas(activo = true) {
  const [estado, setEstado] = useState<Estado | null | undefined>(undefined);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    fetch("/api/docs?key=salud%3Aplataformas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && setEstado((j?.data as Estado) ?? null))
      .catch(() => vivo && setEstado(null));
    return () => {
      vivo = false;
    };
  }, [activo]);

  return estado;
}

/**
 * Cada plataforma con su % de uso, para el titular y el Resumen. 25/12/2026
 * (repaso de los expertos): el % es el real, sin tope en 100 (Render con 528
 * de 500 minutos es un 106 %); la barra sí se corta en su ancho.
 */
export type UsoPlataforma = { clave: string; nombre: string; pct: number; detalle: string; usado?: number; tope?: number; estimado?: boolean };

export function usosPlataformas(estado: Estado | null | undefined): UsoPlataforma[] {
  if (!estado) return [];
  const pct = (u: number) => Math.max(0, Math.round(u * 100));
  const lista: UsoPlataforma[] = [];
  if (estado.render)
    lista.push({
      clave: "render",
      nombre: "Render · compilación",
      pct: pct(estado.render.minutosEstimados / estado.render.tope),
      detalle: textoRender(estado.render),
      usado: estado.render.minutosEstimados,
      tope: estado.render.tope,
      estimado: estado.render.estimado,
    });
  if (estado.base)
    lista.push({
      clave: "base",
      nombre: "Base de datos",
      pct: pct(estado.base.bytes / 1e9),
      detalle: `${mb(estado.base.bytes)} de 1 GB${estado.base.caduca && estado.base.dias != null && estado.base.dias >= 0 ? ` · la de Render gratis caduca el ${fechaCorta(estado.base.caduca)} (${estado.base.dias} días)` : ""}.`,
    });
  if (estado.b2) lista.push({ clave: "b2", nombre: "Vídeos y copias (Backblaze)", pct: pct(estado.b2.bytes / estado.b2.tope), detalle: `${mb(estado.b2.bytes)} de 10 GB · ${estado.b2.ficheros} ficheros.` });
  return lista;
}

export function PanelPlataformas({ estado }: { estado: Estado | null | undefined }) {
  const usos = usosPlataformas(estado);
  const mayor = usos.reduce<(typeof usos)[number] | null>((m, u) => (!m || u.pct > m.pct ? u : m), null);
  const pendientes = estado?.pendientes ?? [];
  const comprobado = estado?.comprobadoEn
    ? new Date(estado.comprobadoEn).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";
  const frase =
    estado === undefined
      ? "Leyendo la comprobación de hoy…"
      : !estado || !mayor
        ? "Todavía no ha llegado la comprobación de hoy"
        : mayor.pct >= 100
          ? mayor.estimado
            ? `${mayor.nombre} ≈ ${mayor.pct} % (estimación): conviene juntar publicaciones`
            : `${mayor.nombre} al ${mayor.pct} %: pasado el tope gratis`
          : mayor.pct >= 70
          ? `${mayor.nombre} ${mayor.estimado ? `≈ ${mayor.pct} % (estimación)` : `al ${mayor.pct} %`}: conviene liberar`
          : `Todo por debajo del 70 % · lo más lleno, ${mayor.nombre.split(" ·")[0].split(" (")[0]} (${mayor.pct} %)`;
  const caduca = estado?.base?.caduca && estado.base.dias != null && estado.base.dias >= 0 ? estado.base : null;

  return (
    <Bloque
      id="limites"
      titulo="Límites gratis de hoy"
      frase={frase}
      info={
        <>
          Donde vive todo ahora: la web en Render, los datos en su base y los vídeos y copias en Backblaze, frente a su tope gratis. Lo
          deja cada día el ordenador del club (scripts/salud-datos.mjs, documento salud:plataformas). Lo de Render, con la clave de su API, es
          el dato real del mes sin los despliegues cancelados (si la API no separa la compilación, es tiempo de despliegue e incluye el
          arranque); sin clave, una estimación: publicaciones de este mes × unos 4 minutos, que nunca sale en rojo. Por encima del 70 % llega un correo sólo si «Límites de las plataformas» está activo
          en Correos automáticos.
        </>
      }
      accion={comprobado ? <span className="font-mono text-[11px] tabular-nums text-white/50">Comprobado {comprobado}</span> : undefined}
    >
      {estado === undefined ? (
        <div className="grid gap-3 sm:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-white/[0.05]" />
          ))}
        </div>
      ) : usos.length ? (
        <ul className="grid gap-4 sm:grid-cols-3">
          {usos.map((u) => (
            <Barra key={u.clave} nombre={u.nombre} uso={u.pct / 100} detalle={u.detalle} estimado={u.estimado} />
          ))}
        </ul>
      ) : (
        <p className="text-[12px] text-white/55">El ordenador del club la deja cada día; si está apagado, no llega.</p>
      )}
      {caduca && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-white/65">
          <Pastilla color={caduca.dias! <= 10 ? ESTADO.mal : ESTADO.neutro}>Base: caduca el {fechaCorta(caduca.caduca!)}</Pastilla>
          <span>Quedan {caduca.dias} días.</span>
        </p>
      )}
      {/* 27/12/2026 (radar semanal h1): la versión de Next.js con la que está compilada esta web. */}
      <p id="nextjs" className="mt-2 flex scroll-mt-28 flex-wrap items-center gap-2 text-[12px] text-white/65">
        <Pastilla color={ESTADO.bien}>Next.js {VERSION_NEXT}</Pastilla>
        <span className="min-w-0">Con los arreglos de seguridad de diciembre de 2026 (desde la 16.5.2); antes, 16.2.6. Lo propuso el radar semanal y se publicó el 26/12. Desde el 27/12, además, cada ruta de datos comprueba la sesión por sí misma (no sólo la puerta de entrada) y las de vídeo y fotos contestan a HEAD sin servir nada.</span>
      </p>
      {estado?.copia && <p className="mt-2 text-[12px] text-white/55">Última copia de la base: {estado.copia.dia} ({mb(estado.copia.bytes)}), en el ordenador del club y en Backblaze.</p>}
      {pendientes.length > 0 && (
        <div className="mt-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Pendiente de cerrar</p>
          <ul className="mt-1.5 space-y-1.5">
            {pendientes.map((p) => (
              <li key={p.id} className="flex min-w-0 flex-wrap items-start gap-2 text-[12px] text-white/65">
                <Pastilla color={ESTADO.medio}>{p.titulo}</Pastilla>
                <span className="min-w-0">{p.texto}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Bloque>
  );
}
