"use client";

/**
 * LO QUE SE HACE SOLO (Ajustes → Automático y correos, 25/12/2026).
 *
 * Sustituye al aviso «Lo que sigue haciéndose solo» del pie de Ajustes: el
 * mismo catálogo de lib/actualizaciones.ts, visto por DÓNDE corre cada cosa
 * (el ordenador del club o la nube de GitHub) y por cuándo. Lo que va «en la
 * nube» sale de su `cuando` en el catálogo; si el PC lo repite de respaldo,
 * se marca «nube + PC». Las de «Cuando se pide» no cuentan: no van solas.
 */

import { ACTUALIZACIONES, GRUPOS, type Actualizacion } from "@/lib/actualizaciones";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { EstadoVigia } from "@/components/ajustes/encargos";
import type { Vigia } from "@/lib/mantenimiento";

type Donde = "pc" | "nube" | "ambos";

export function dondeCorre(a: Actualizacion): Donde {
  const nube = /nube/i.test(a.cuando);
  if (!nube) return "pc";
  return /\bPC\b|ordenador del club/i.test(a.cuando) ? "ambos" : "nube";
}

const COLOR: Record<Donde, string> = { pc: ORO_CP, nube: ESTADO.bajo, ambos: ESTADO.bien };
const TEXTO: Record<Donde, string> = { pc: "Ordenador del club", nube: "Nube (GitHub)", ambos: "Nube + respaldo en el PC" };

export function LoQueVaSolo({ vigia, ahora }: { vigia: Vigia | null; ahora: number }) {
  const solas = ACTUALIZACIONES.filter((a) => a.grupo !== "mano");
  const cuenta = solas.reduce(
    (c, a) => {
      c[dondeCorre(a)] += 1;
      return c;
    },
    { pc: 0, nube: 0, ambos: 0 } as Record<Donde, number>,
  );
  const enNube = cuenta.nube + cuenta.ambos;

  return (
    <Bloque
      id="solo"
      titulo="Lo que se hace solo"
      frase={`${solas.length} procesos sin pulsar · ${cuenta.pc} en el ordenador del club · ${enNube} en la nube`}
      info={
        <>
          Lo que corre sin pedirlo, según el catálogo de actualizaciones. Lo del ordenador del club espera si está apagado; lo de la nube
          (GitHub) no lo necesita. Entre otros: la jornada de BeSoccer y los resultados cada noche desde el ordenador del club, con
          reintentos cada dos horas; la foto semanal de Wyscout al bajar los datos (lo que permite ver lo que hizo cada uno en una jornada
          suelta); y el correo de la quiniela de los viernes a las 9:00, sólo si está activo en Correos automáticos. La fecha del último
          dato de cada uno está en Datos y actualizaciones.
        </>
      }
    >
      <EstadoVigia vigia={vigia} ahora={ahora} />

      {/* Reparto de un vistazo: una barra apilada PC / nube. */}
      <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${cuenta.pc} en el ordenador del club, ${cuenta.nube} en la nube y ${cuenta.ambos} en la nube con respaldo en el PC`}>
        {(["pc", "ambos", "nube"] as Donde[]).map((d) =>
          cuenta[d] ? <div key={d} style={{ width: `${(cuenta[d] / solas.length) * 100}%`, background: COLOR[d] }} title={`${TEXTO[d]}: ${cuenta[d]}`} /> : null,
        )}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/60">
        {(["pc", "ambos", "nube"] as Donde[]).map((d) => (
          <span key={d} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: COLOR[d] }} aria-hidden />
            {TEXTO[d]} <span className="font-mono tabular-nums text-white/45">{cuenta[d]}</span>
          </span>
        ))}
      </p>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        {GRUPOS.filter((g) => g.grupo !== "mano").map((g) => {
          const lista = solas.filter((a) => a.grupo === g.grupo);
          if (!lista.length) return null;
          return (
            <section key={g.grupo} className="min-w-0" aria-label={g.titulo}>
              <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
                {g.titulo} <span className="font-mono text-[11px] font-normal tabular-nums text-white/50">{lista.length}</span>
              </h4>
              <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
                {lista.map((a) => (
                  <li key={a.clave} className="min-w-0 max-w-full">
                    <Pastilla color={COLOR[dondeCorre(a)]} titulo={`${a.cuando} · ${TEXTO[dondeCorre(a)]}`}>
                      {a.nombre}
                    </Pastilla>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Bloque>
  );
}
