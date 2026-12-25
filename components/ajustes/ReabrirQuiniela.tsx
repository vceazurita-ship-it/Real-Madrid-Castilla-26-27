"use client";

/**
 * REABRIR LA QUINIELA (02/10/2026; sacado de app/ajustes/page.tsx y pasado al
 * kit el 25/12/2026). Deja apostar, pasado el cierre del viernes, a quien no
 * lo hizo. Sólo salen los que no tienen la apuesta completa; mientras tienen
 * la prórroga ven la jornada como abierta (sin las apuestas de los demás).
 * La regla única está en `estadoPara()` de lib/quiniela/cierre.ts.
 */

import { useEffect, useState } from "react";
import { Loader2, Lock, Unlock } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/abp/ui";
import { Bloque, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";

type JornadaProrroga = {
  jornada: number;
  viernes: string | null;
  cerrada: boolean;
  partidos: number;
  jugadores: { slug: string; nombre: string; puestos: number; conProrroga: boolean }[];
  prorroga: { para: string[]; hasta: string } | null;
};

const HORAS_PRORROGA = [1, 2, 4, 8, 24, 48];

const horaMadrid = (iso: string) =>
  new Date(iso).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    weekday: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function ReabrirQuiniela() {
  const [jornadas, setJornadas] = useState<JornadaProrroga[] | null>(null);
  const [error, setError] = useState(false);
  const [elegida, setElegida] = useState<number | null>(null);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [horas, setHoras] = useState(2);
  const [guardando, setGuardando] = useState(false);
  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/quiniela/prorroga", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ ok?: boolean; jornadas?: JornadaProrroga[] }>)
      .then((datos) => {
        if (cancelado) return;

        const lista = datos.jornadas ?? [];

        setJornadas(lista);
        setError(datos.ok === false);

        /* Por defecto, la última que ya se ha cerrado: es la que se reabre. */
        setElegida((actual) => actual ?? [...lista].reverse().find((j) => j.cerrada)?.jornada ?? lista[0]?.jornada ?? null);
      })
      .catch(() => {
        if (cancelado) return;
        setJornadas([]);
        setError(true);
      });

    return () => {
      cancelado = true;
    };
  }, [testigo]);

  const jornada = jornadas?.find((j) => j.jornada === elegida) ?? null;

  const sinApostar = jornada?.jugadores.filter((p) => p.puestos < jornada.partidos) ?? [];

  const manda = async (cuerpo: Record<string, unknown>, bien: string) => {
    setGuardando(true);

    try {
      const respuesta = await fetch("/api/quiniela/prorroga", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpo),
      });

      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      toast.success(bien);

      setMarcados([]);
      setTestigo((n) => n + 1);
    } catch (error) {
      toast.error("No se ha podido", { description: error instanceof Error ? error.message : "" });
    } finally {
      setGuardando(false);
    }
  };

  const frase = !jornadas
    ? "Mirando la quiniela…"
    : !jornada
      ? error
        ? "No se ha podido leer la quiniela"
        : "No hay ninguna jornada reciente"
      : jornada.prorroga
        ? `J${jornada.jornada} reabierta para ${jornada.prorroga.para.length} hasta el ${horaMadrid(jornada.prorroga.hasta)}`
        : !jornada.cerrada
          ? `J${jornada.jornada} abierta para todos: no hace falta reabrirla`
          : sinApostar.length === 0
            ? `J${jornada.jornada}: han apostado todos`
            : `J${jornada.jornada}: ${sinApostar.length} sin la apuesta completa`;

  return (
    <Bloque
      id="reabrir-quiniela"
      titulo="Reabrir la quiniela"
      frase={frase}
      info={
        <>
          Para quien no apostó antes del cierre del viernes a las 12:00. Sólo salen los que no tienen la apuesta completa. Mientras la
          tienen reabierta ven la jornada como abierta, sin las apuestas de los demás. Volver a reabrir sustituye a la anterior; «Cerrar
          ya» la cierra.
        </>
      }
      accion={
        jornada ? (
          <Pastilla color={jornada.prorroga ? ESTADO.bien : jornada.cerrada ? ESTADO.neutro : ESTADO.bajo}>
            {jornada.prorroga ? "Reabierta" : jornada.cerrada ? "Cerrada" : "Abierta"}
          </Pastilla>
        ) : undefined
      }
    >
      {!jornadas ? (
        <p className="flex items-center gap-2 text-[12px] text-white/55">
          <Loader2 size={12} className="animate-spin" aria-hidden /> Leyendo las jornadas…
        </p>
      ) : !jornada ? (
        error ? (
          <button
            type="button"
            onClick={() => setTestigo((n) => n + 1)}
            className="min-h-[36px] rounded-lg border border-white/10 px-3 text-[12px] text-white/75 hover:bg-white/5"
          >
            Volver a intentarlo
          </button>
        ) : null
      ) : (
        <div className="min-w-0 space-y-4">
          <Segmentos
            etiqueta="Jornada"
            valor={String(jornada.jornada)}
            onCambia={(v) => {
              setElegida(Number(v));
              setMarcados([]);
            }}
            opciones={jornadas.map((j) => ({
              k: String(j.jornada),
              t: (
                <>
                  J{j.jornada}
                  <span className="text-[10px] font-normal text-white/45">{j.cerrada ? "cerrada" : "abierta"}</span>
                </>
              ),
            }))}
          />

          {jornada.prorroga && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12px] text-white/75">
              <span className="min-w-0">
                Reabierta para{" "}
                <strong className="text-white">
                  {jornada.jugadores
                    .filter((p) => jornada.prorroga?.para.includes(p.slug))
                    .map((p) => p.nombre)
                    .join(", ")}
                </strong>{" "}
                hasta el {horaMadrid(jornada.prorroga.hasta)}.
              </span>
              <Button
                tone="danger"
                icon={Lock}
                disabled={guardando}
                onClick={() => void manda({ jornada: jornada.jornada, cerrar: true }, `J${jornada.jornada} cerrada otra vez`)}
              >
                Cerrar ya
              </Button>
            </div>
          )}

          {jornada.cerrada && sinApostar.length > 0 && (
            <>
              <div>
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">Sin la apuesta completa · elige a quién dejar</p>
                <div className="flex flex-wrap gap-1.5">
                  {sinApostar.map((p) => {
                    const si = marcados.includes(p.slug);

                    return (
                      <button
                        key={p.slug}
                        type="button"
                        aria-pressed={si}
                        onClick={() => setMarcados((m) => (si ? m.filter((x) => x !== p.slug) : [...m, p.slug]))}
                        className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-[12px] transition ${
                          si ? "border-[#C8A96B] bg-[#C8A96B]/20 text-white" : "border-white/10 text-white/65 hover:border-white/25"
                        }`}
                      >
                        {p.nombre}
                        <span className="ml-1.5 font-mono text-[10px] tabular-nums text-white/45">
                          {p.puestos ? `${p.puestos}/${jornada.partidos}` : "nada"}
                          {p.conProrroga ? " · ya reabierta" : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">Durante</span>
                <Segmentos
                  etiqueta="Horas de prórroga"
                  pequeño
                  valor={String(horas)}
                  onCambia={(v) => setHoras(Number(v))}
                  opciones={HORAS_PRORROGA.map((h) => ({ k: String(h), t: `${h} h` }))}
                />

                <span className="flex-1" />

                <Button
                  tone="primary"
                  icon={Unlock}
                  disabled={guardando || marcados.length === 0}
                  onClick={() =>
                    void manda({ jornada: jornada.jornada, para: marcados, horas }, `J${jornada.jornada} reabierta ${horas} h para ${marcados.length} persona(s)`)
                  }
                >
                  {marcados.length ? `Reabrir para ${marcados.length}` : "Reabrir"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </Bloque>
  );
}
