"use client";

/**
 * El catálogo de actualizaciones de Ajustes (09/11/2026; desde el 25/12/2026,
 * bloque de la pestaña «Datos y actualizaciones», con las ideas de X aparte
 * en «Acceso y preferencias»): todo lo que se pone al
 * día solo, agrupado por cuándo se hace, con la fecha del último dato de
 * verdad y si va al día. Los que se pueden pedir a mano llevan su botón (el
 * mismo encargo de siempre). Catálogo en `lib/actualizaciones.ts`.
 */

import Link from "next/link";
import { ArrowUpRight, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { PUNTO, usePlegado, type Tono } from "@/components/ajustes/Plegable";
import { Bloque, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { cuentaFrescura, type FechasActualizaciones } from "@/components/ajustes/useFechasActualizaciones";

import { ACTUALIZACIONES, GRUPOS, frescura, type EstadoFrescura } from "@/lib/actualizaciones";
import { estadoEncargo, type Mantenimiento, type Tarea } from "@/lib/mantenimiento";

const SE_PIDE_AQUI: Tarea[] = ["quiniela", "rivales", "wyscout", "opta", "x", "hudl-clips"];

function hace(iso: string, ahora: number) {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60_000));

  if (min < 2) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;

  const h = Math.round(min / 60);

  if (h < 36) return `hace ${h} h`;

  const d = Math.round(h / 24);

  return `hace ${d} ${d === 1 ? "día" : "días"}`;
}

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

/* 25/12/2026: estados con <Pastilla> del kit (punto de color + texto en tinta, legible en modo día). */
const MARCA: Record<EstadoFrescura, { texto: string; color: string }> = {
  "al-dia": { texto: "Al día", color: ESTADO.bien },
  atrasada: { texto: "Atrasada", color: ESTADO.alto },
  "sin-dato": { texto: "Sin fecha", color: ESTADO.neutro },
};

export function Actualizaciones({
  estado,
  ahora,
  pide,
  f,
}: {
  /** Los encargos de siempre (para «en marcha» y el botón). */
  estado: Mantenimiento;
  ahora: number;
  pide: (tarea: Tarea) => void;
  /** Las fechas, leídas una vez en la página (25/12/2026): las comparte con el Resumen. */
  f: FechasActualizaciones;
}) {
  const { fechas, ultimoPartido, error, recarga } = f;
  const cuenta = cuentaFrescura(f, ahora);
  const total = ACTUALIZACIONES.length;

  const frase = cuenta
    ? `${cuenta["al-dia"]} de ${total} al día${cuenta.atrasada ? ` · ${cuenta.atrasada} atrasada${cuenta.atrasada === 1 ? "" : "s"}` : ""}${cuenta["sin-dato"] ? ` · ${cuenta["sin-dato"]} sin fecha` : ""}`
    : error
      ? "No se han podido leer las fechas"
      : "Leyendo de cuándo es cada dato…";

  return (
    <Bloque
      id="catalogo"
      titulo="Catálogo de actualizaciones"
      frase={frase}
      info={
        <>
          Lo que se pone al día solo, cuándo se hace y de cuándo es el último dato de verdad (no la última pasada). «Atrasada» quiere
          decir que lleva más del doble de lo normal sin moverse: mira en su pantalla o pídela. Lo que sólo cambia cuando hay partido
          no sale atrasado en un parón. Lo atrasado o sin fecha va primero y abierto; lo que está al día, en una línea.
        </>
      }
      accion={
        <button
          type="button"
          onClick={recarga}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[12px] text-white/75 transition hover:bg-white/5 hover:text-white"
        >
          <RefreshCw size={13} aria-hidden /> Mirar otra vez
        </button>
      }
    >
      {error && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-white/70">
          <Pastilla color={ESTADO.alto}>Sin fechas</Pastilla>
          No se han podido leer. Vuelve a intentarlo en un momento.
        </p>
      )}

      <div className="min-w-0 space-y-6">
        {GRUPOS.map(({ grupo, titulo, texto }) => {
          const PESO = { atrasada: 0, "sin-dato": 1, "al-dia": 2 } as const;
          const lista = ACTUALIZACIONES.filter((a) => a.grupo === grupo).sort((x, y) =>
            fechas ? PESO[frescura(x, fechas[x.clave] ?? null, ahora, ultimoPartido)] - PESO[frescura(y, fechas[y.clave] ?? null, ahora, ultimoPartido)] : 0,
          );

          if (!lista.length) return null;

          const tarde = fechas ? lista.filter((a) => frescura(a, fechas[a.clave] ?? null, ahora, ultimoPartido) === "atrasada").length : 0;

          return (
            <section key={grupo} className="min-w-0" aria-label={titulo}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h4 className="text-sm font-semibold text-white">{titulo}</h4>
                <span className="font-mono text-[11px] tabular-nums text-white/50">{lista.length}</span>
                <InfoTip etiqueta={`Cuándo: ${titulo}`}>{texto}</InfoTip>
                {tarde > 0 && <Pastilla color={ESTADO.alto}>{tarde} atrasada{tarde === 1 ? "" : "s"}</Pastilla>}
              </div>

              <ul className="mt-2 grid min-w-0 items-start gap-2.5 lg:grid-cols-2">
                {lista.map((a) => {
                  const fecha = fechas ? (fechas[a.clave] ?? null) : undefined;
                  const marca = fecha === undefined ? null : MARCA[frescura(a, fecha, ahora, ultimoPartido)];
                  const encargo = a.encargo ? estadoEncargo(a.encargo, estado[a.encargo], ahora) : "libre";
                  const enMarcha = encargo === "pedido" || encargo === "en-marcha";
                  const sePide = Boolean(a.encargo && SE_PIDE_AQUI.includes(a.encargo));
                  const tono: Tono = enMarcha ? "marcha" : fecha === undefined ? "neutro" : frescura(a, fecha, ahora, ultimoPartido) === "al-dia" ? "ok" : frescura(a, fecha, ahora, ultimoPartido) === "atrasada" ? "aviso" : "neutro";

                  return (
                    <Fila key={a.clave} id={`act:${a.clave}`} tono={tono} a={a} fecha={fecha} marca={marca} encargo={encargo} enMarcha={enMarcha} sePide={sePide} pide={pide} ahora={ahora} />
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </Bloque>
  );
}

/* Una actualización (15/11/2026): al día va plegada en una línea; atrasada,
   sin fecha o en marcha, abierta. Lo que se abre a mano se recuerda. */
function Fila({
  id,
  tono,
  a,
  fecha,
  marca,
  encargo,
  enMarcha,
  sePide,
  pide,
  ahora,
}: {
  id: string;
  tono: Tono;
  a: (typeof ACTUALIZACIONES)[number];
  fecha: string | null | undefined;
  marca: (typeof MARCA)[EstadoFrescura] | null;
  encargo: string;
  enMarcha: boolean;
  sePide: boolean;
  pide: (tarea: Tarea) => void;
  ahora: number;
}) {
  const plegable = tono === "ok" || tono === "neutro";
  const { abierto: abiertoGuardado, cambia } = usePlegado(id, tono);
  const abierto = !plegable || abiertoGuardado;

  return (
    <li className={`flex min-w-0 flex-col gap-3 rounded-2xl border bg-white/[0.03] ${abierto ? "p-4" : "px-4 py-2.5"} ${tono === "aviso" ? "border-amber-400/40" : tono === "marcha" ? "border-[#C8A96B]/40" : "border-white/10"}`}>
      <button
        type="button"
        onClick={plegable ? cambia : undefined}
        aria-expanded={plegable ? abierto : undefined}
        disabled={!plegable}
        className="flex min-w-0 items-center justify-between gap-3 text-left disabled:cursor-default"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${PUNTO[tono].clase}`} aria-hidden />
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold text-white">{a.nombre}</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-white/55">
              {abierto ? a.alimenta : fecha ? `Último dato ${hace(fecha, ahora)}` : a.cuando}
            </span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2">
          {marca ? (
            <Pastilla color={marca.color}>{marca.texto}</Pastilla>
          ) : (
            <span className="h-6 w-16 animate-pulse rounded-full bg-white/10" aria-hidden />
          )}
          {plegable && <ChevronDown size={16} aria-hidden className={`text-white/45 transition-transform ${abierto ? "rotate-180" : ""}`} />}
        </span>
      </button>

      {abierto && (
        <>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12px] sm:gap-x-4">
            <dt className="text-white/45">Último dato</dt>
            <dd className="min-w-0 text-white/80">
              {fecha === undefined ? "…" : fecha ? `${hace(fecha, ahora)} · ${fechaCorta(fecha)}` : "No hay fecha guardada"}
            </dd>
            <dt className="text-white/45">Cuándo</dt>
            <dd className="min-w-0 text-white/80">{a.cuando}</dd>
            <dt className="text-white/45">De dónde</dt>
            <dd className="min-w-0 text-white/80">{a.fuente}</dd>
          </dl>

          <div className="mt-auto flex flex-wrap items-center gap-2">
            {enMarcha && (
              <span className="inline-flex items-center gap-1.5 text-[12px] text-[#C8A96B]">
                <Loader2 size={13} className="animate-spin" /> {encargo === "pedido" ? "Pedida, esperando al ordenador del club" : "Actualizándose ahora"}
              </span>
            )}

            {sePide && !enMarcha && (
              <button
                type="button"
                onClick={() => pide(a.encargo!)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
              >
                <RefreshCw size={13} /> Actualizar ahora
              </button>
            )}

            {a.enlace &&
              /* Un enlace a otra pestaña de Ajustes va con navegación entera: la página lee ?pestana= al cargar. */
              (a.enlace.startsWith("/ajustes") ? (
                <a href={a.enlace} className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2 text-[12px] text-white/65 transition hover:text-white">
                  Ver dónde se usa <ArrowUpRight size={13} />
                </a>
              ) : (
                <Link
                  href={a.enlace}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-2 text-[12px] text-white/65 transition hover:text-white"
                >
                  Ver dónde se usa <ArrowUpRight size={13} />
                </Link>
              ))}
          </div>
        </>
      )}
    </li>
  );
}
