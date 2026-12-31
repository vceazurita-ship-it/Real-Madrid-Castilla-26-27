"use client";

/**
 * ¿CAMBIA SU SISTEMA SEGÚN EL RIVAL? ESQUEMA DE INICIO FRENTE AL ADVERSARIO
 * (Scout colectivo, 30/11/2026, idea de X). Una fila por partido de liga de
 * esta temporada: su sistema, el del adversario, si este jugó con una o con
 * dos puntas y el resultado. Debajo, la frase «contra dos puntas sale con
 * línea de 5 en X de Y». Los partidos contra un dibujo parecido al nuestro
 * (el once de la pizarra táctica) van marcados: es el once que le espera al
 * Castilla.
 *
 * Datos: `/api/data-analisis` (Wyscout, el mismo pedido que «Línea de 5 o
 * línea de 4») y el tablero de los onces (sólo lectura). Cuentas en
 * `lib/rivals/esquema-adversario.ts`. Nada se pide hasta que asoma.
 */

import { recortaFilas, useRecorte, useTramo } from "@/lib/rivals/recorte-partidos";
import { useEffect, useMemo, useState } from "react";

import { MEJOR, PEOR } from "@/components/data/graficas";
import { useAsoma } from "@/hooks/useAsoma";
import { competicionPrincipal } from "@/lib/data-analisis/equipo";
import type { FilaPartido } from "@/lib/data-analisis/leer";
import { temporadaDe } from "@/lib/data-analisis/metricas";
import { traeJson } from "@/lib/hojaCsv";
import { mismoClub } from "@/lib/rivals/mismoClub";
import {
  dibujoDeFichas,
  esParecido,
  masRepetido,
  partidosConAdversario,
  resumenPorPuntas,
  type PorPuntas,
} from "@/lib/rivals/esquema-adversario";
import { leeTableroDeOnces, TABLERO_DE_ONCES } from "@/lib/tactics/onceDeLaPizarra";

const ID = "x-idea-2126980389797306873-1";

const fecha = (f: string) => {
  const [, m, d] = f.split("-");
  return d && m ? `${d}/${m}` : f;
};

const PUNTAS = { 1: "una punta", 2: "dos puntas" } as const;

/** «contra dos puntas sale con línea de 5 en 4 de 6 partidos» */
function fraseDe(g: PorPuntas) {
  const con5 = g.con5 >= g.con4;
  const x = con5 ? g.con5 : g.con4;
  return `contra ${PUNTAS[g.puntas]} sale con línea de ${con5 ? 5 : 4} en ${x} de ${g.partidos} ${g.partidos === 1 ? "partido" : "partidos"}`;
}

export function EsquemaAdversario({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Bloque equipo={equipo} />}</div>;
}

function useLiga() {
  const [filas, setFilas] = useState<FilaPartido[] | null>(null);
  useEffect(() => {
    let vivo = true;
    traeJson<{ ok?: boolean; partidos?: FilaPartido[] }>("/api/data-analisis")
      .then((r) => {
        if (!vivo) return;
        const partidos = r?.ok ? r.partidos ?? [] : [];
        const actual = [...new Set(partidos.map((p) => temporadaDe(p.fecha)))].filter(Boolean).sort().reverse()[0] ?? "";
        setFilas(partidos.filter((p) => temporadaDe(p.fecha) === actual));
      })
      .catch(() => {
        if (vivo) setFilas([]);
      });
    return () => {
      vivo = false;
    };
  }, []);
  /* Cómo juega «desde el cambio de entrenador» (30/12/2026). */
  const recorte = useRecorte();
  return useMemo(() => (filas ? recortaFilas(recorte, filas) : filas), [recorte, filas]);
}

/** Nuestro dibujo, de las fichas del tablero de los onces; si no se lee, el del nombre del tablero. */
function useNuestroDibujo() {
  const [dibujo, setDibujo] = useState<{ sistema: string; deFichas: boolean } | null>(null);
  useEffect(() => {
    let vivo = true;
    const porNombre = /\d(?:-\d)+/.exec(TABLERO_DE_ONCES)?.[0] ?? "4-2-3-1";
    leeTableroDeOnces()
      .then((t) => {
        if (!vivo) return;
        const propio = dibujoDeFichas((t?.escena.tokens ?? []).filter((k) => k.kind === "home"));
        setDibujo(propio ? { sistema: propio, deFichas: true } : { sistema: porNombre, deFichas: false });
      })
      .catch(() => {
        if (vivo) setDibujo({ sistema: porNombre, deFichas: false });
      });
    return () => {
      vivo = false;
    };
  }, []);
  return dibujo;
}

function Bloque({ equipo }: { equipo: string }) {
  const tramo = useTramo();
  const filas = useLiga();
  const nuestro = useNuestroDibujo();

  const partidos = useMemo(() => {
    if (!filas?.length) return null;
    const nombres = [...new Set(filas.map((f) => f.equipo))];
    const wys = nombres.find((e) => e === equipo) ?? nombres.find((e) => mismoClub(e, equipo));
    if (!wys) return null;
    const lista = partidosConAdversario(filas, wys, competicionPrincipal(filas.filter((f) => f.equipo === wys)));
    return lista.length ? lista : null;
  }, [filas, equipo]);

  if (filas === null) {
    return (
      <section id={ID} aria-label="Su sistema frente al del adversario" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">¿Cambia su sistema según el rival?</p>
        <p className="mt-1 text-sm text-white/60">Leyendo sus partidos en Wyscout…</p>
      </section>
    );
  }
  if (!partidos) return null;

  const grupos = resumenPorPuntas(partidos).filter((g) => g.partidos > 0);
  const lineas = new Set(partidos.map((p) => p.linea));
  const sistemas = new Set(partidos.map((p) => p.sistema));
  const dominante = (g: PorPuntas) => (g.con5 >= g.con4 ? "5" : "4");
  const adapta = grupos.length === 2 && grupos.every((g) => g.partidos >= 2) && dominante(grupos[0]) !== dominante(grupos[1]);

  const titular = adapta
    ? "Adapta su línea de atrás al adversario"
    : lineas.size === 1
      ? sistemas.size === 1
        ? `No cambia: ${[...sistemas][0]} contra todos`
        : `Siempre con línea de ${[...lineas][0] === "3" ? 5 : 4}, contra quien sea`
      : "Cambia de dibujo, pero no por las puntas del adversario";

  const frase = grupos.map(fraseDe).join("; ");
  const fraseMayus = frase ? frase.charAt(0).toUpperCase() + frase.slice(1) + "." : "";

  const parecidos = nuestro ? partidos.filter((p) => p.sistemaRival && esParecido(p.sistemaRival, nuestro.sistema)) : [];
  const espera = masRepetido(parecidos);
  const pocos = parecidos.length > 0 && parecidos.length < 3;

  return (
    <section id={ID} aria-label="Su sistema frente al del adversario" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        ¿Cambia su sistema según el rival?
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          dato · Wyscout, {partidos.length} partidos de liga {tramo.esta}
        </span>
      </p>
      <h3 className="fuente-club mt-1.5 text-[24px] font-bold uppercase leading-[1.05] text-white sm:text-[30px]">{titular}</h3>
      {fraseMayus && <p className="mt-1 text-sm leading-6 text-white/70">{fraseMayus}</p>}
      {nuestro && espera && (
        <p className="mt-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-2 text-sm leading-6 text-white/85">
          Contra dibujos como el nuestro ({nuestro.sistema}, {nuestro.deFichas ? "el once de la pizarra táctica" : "el tablero de la pizarra táctica"}) salió con{" "}
          <strong className="text-white">{espera.sistema}</strong> en {espera.veces} de {parecidos.length} {parecidos.length === 1 ? "partido" : "partidos"}: es el once que le espera al Castilla
          {pocos ? " (tendencia, pocos partidos)" : ""}.
        </p>
      )}

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[30rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">
              <th scope="col" className="px-2 py-2 text-left">Partido</th>
              <th scope="col" className="px-2 py-2 text-left">Adversario</th>
              <th scope="col" className="px-2 py-2 text-left">Su sistema</th>
              <th scope="col" className="px-2 py-2 text-left">Sistema del adversario</th>
              <th scope="col" className="px-2 py-2 text-left">Puntas</th>
              <th scope="col" className="px-2 py-2 text-right">Resultado</th>
            </tr>
          </thead>
          <tbody>
            {[...partidos].reverse().map((p) => {
              const marca = parecidos.includes(p);
              return (
                <tr key={`${p.fecha}-${p.rival}`} className={marca ? "bg-[#C8A96B]/[0.08]" : ""}>
                  <td className={`border-t border-white/10 px-2 py-2 tabular-nums text-white/65 ${marca ? "border-l-2 border-l-[#C8A96B]" : ""}`}>
                    {p.orden}.º · {fecha(p.fecha)}
                  </td>
                  <td className="border-t border-white/10 px-2 py-2 font-semibold text-white/85">
                    {p.rival}
                    {marca && <span className="ml-1.5 rounded-full border border-[#C8A96B]/50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#C8A96B]">como el nuestro</span>}
                  </td>
                  <td className="border-t border-white/10 px-2 py-2 font-bold tabular-nums text-white">
                    {p.sistema}
                    <span className="ml-1 text-[11px] font-normal text-white/50">· línea de {p.linea === "3" ? 5 : 4}</span>
                  </td>
                  <td className="border-t border-white/10 px-2 py-2 tabular-nums text-white/80">{p.sistemaRival || "—"}</td>
                  <td className="border-t border-white/10 px-2 py-2 text-white/70">{p.puntasRival ? PUNTAS[p.puntasRival] : "—"}</td>
                  <td className="border-t border-white/10 px-2 py-2 text-right tabular-nums">
                    <span
                      className="mr-1.5 inline-block w-5 rounded text-center text-[11px] font-bold"
                      style={{ color: p.resultado === "G" ? MEJOR : p.resultado === "P" ? PEOR : undefined }}
                    >
                      {p.resultado}
                    </span>
                    <span className="font-semibold text-white/85">{p.marcador}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        El sistema de cada equipo en cada partido es el de más tiempo según Wyscout («Seleccionar esquema»); el del adversario sale de su fila del mismo partido.
        Línea de 5: su dibujo empieza por 3 o por 5. Puntas del adversario: el último número del dibujo (2 → dos puntas; 1 o un tridente → una).
        «Como el nuestro»: misma línea de atrás y mismas puntas que {nuestro?.deFichas ? "el dibujo de nuestras fichas" : "el dibujo"} del tablero «{TABLERO_DE_ONCES}» de la pizarra táctica. Lo más reciente, arriba.
      </p>
    </section>
  );
}
