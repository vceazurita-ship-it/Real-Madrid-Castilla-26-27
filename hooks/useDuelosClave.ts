"use client";

import { useEffect, useState } from "react";

import { cargaPlantilla } from "@/hooks/usePlayers";
import { traeJson } from "@/lib/hojaCsv";
import { MUESTRA_CORTA_DUELO, UMBRAL_DUELO, consignaDelDuelo, normalizaDuelos, referenciasPorPuesto, sentidoDeLaConsigna } from "@/lib/duelos";
import { MINUTOS_MINIMOS, puestoDe } from "@/lib/data-analisis/individual";
import { dibujoDeWyscout, duelosDelPartido } from "@/lib/duelos-onces";
import { huecosDelUltimoOnce } from "@/lib/tactics/ultimoOnce";
import { huecosDeLaPizarra } from "@/lib/tactics/huecosDeLaPizarra";
import { leeTableroDeOnces } from "@/lib/tactics/onceDeLaPizarra";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { slugClave } from "@/lib/rivals/media";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { normalizarOnce, rivalOnceKey } from "@/lib/rivals/once";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { RatingsSeason } from "@/lib/ratings/types";
import { puestoEnPalabras } from "@/lib/posiciones";

/* El mismo apellido que /duelos (app/duelos/page.tsx). */
const apellido = (nombre: string) => {
  const t = nombre.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : nombre;
};

/*
|--------------------------------------------------------------------------
| LOS DUELOS CLAVE DEL PARTIDO (23/10/2026)
|--------------------------------------------------------------------------
|
| Los dos duelos de más ventaja y los dos de más riesgo que calcula /duelos,
| con jugador y cifra, para el Plan de partido. Es la misma cuenta que la
| pantalla de Duelos y el informe del partido (`duelosDelPartido`), con el
| mismo punto de partida para nuestro once (el de la pizarra táctica y, si no
| es de este rival, el último de Valoraciones), así
| que no pueden discrepar.
|
| Nunca lanza: si falta Wyscout, la plantilla del rival o lo que sea, devuelve
| `null` y el plan no pinta nada de esto.
*/

export type DueloClave = {
  clave: string;
  titulo: string;
  nuestros: string[];
  suyos: string[];
  valor: number;
  /**
   * Los minutos que pide la referencia del percentil (los de su puesto en la
   * categoría con al menos esos minutos, `referenciasPorPuesto`). 0 si nadie del
   * cruce tiene fila de Wyscout. Antes eran los minutos del que menos tenía del
   * cruce, que no es contra lo que se mide (29/10/2026).
   */
  minutos: number;
  /** Cuántos jugadores tiene esa referencia: uno si todos los del cruce comparten puesto, el menor y el mayor si no. Vacío si no consta. */
  muestra: number[];
  /** «Base: 709′ los nuestros · 578′ los suyos», como en /duelos. Vacío si ninguno tiene minutos de Wyscout. */
  base: string;
  /** Las dos cifras del cruce (30/10/2026): con nuestro balón y con el suyo. */
  conBalon: number | null;
  sinBalon: number | null;
  /** «Qué le decimos» (16/11/2026): la consigna de vestuario del momento que más pesa, con su métrica. Vacía si nada se despega. */
  consigna: string;
  /** Los nuestros del hueco sin minutos en Wyscout (no entran en la media), con su nombre corto. */
  sinMinutosNuestros: string[];
  /** 15/12/2026 (jueces): los nuestros como los nombra /duelos («Joan y Mario Rivas») y su minutaje («Joan 1085′ y Mario Rivas 1027′ frente a Collado 574′ (Wyscout)»). */
  quienes?: string;
  minutaje?: string;
};

export type DuelosClave = {
  ventaja: DueloClave[];
  riesgo: DueloClave[];
  /** Cuántos duelos, de todos los medidos, caen de cada lado (con balón nuestro / con balón suyo). */
  conVentajaNuestra: number;
  conVentajaSuya: number;
  /** Duelos con dato en los dos lados: sobre ellos se cuentan los dos números de arriba. */
  medidos: number;
  /** Cuántos de ellos salen en los dos lados (ventaja con nuestro balón y riesgo con el suyo). */
  enLosDos: number;
  /*
  | Los medidos, repartidos sin pisarse (30/10/2026): un duelo que ganamos con
  | balón y perdemos sin él va UNA vez, en «doble cara», y no en «Para buscar»
  | y otra vez en «Para vigilar». Los parejos también, para pintarlos plegados.
  */
  grupos: {
    buscar: DueloClave[];
    doble: DueloClave[];
    vigilar: DueloClave[];
    parejos: DueloClave[];
    /** A favor o en contra, pero con menos de 450′ de Wyscout en un lado: tendencia, fuera del resumen (10/11/2026, regla 11). */
    tendencia: DueloClave[];
  };
  /** 14/12/2026 (2.ª vuelta, fútbol): su once probable, el mismo de Duelos (nombre de la hoja y de Wyscout). Opcional. */
  titularesSuyos?: { nombre: string; wyscout: string | null; puesto: string }[];
};

type Fila = Record<string, unknown>;

async function leeDoc<T>(key: string): Promise<T | null> {
  try {
    const r = await fetch(`/api/docs?key=${encodeURIComponent(key)}`, { cache: "no-store" });
    const j = (await r.json()) as { data?: T | null };

    return j?.data ?? null;
  } catch {
    return null;
  }
}

/** Con el estado de carga: `listo` es true cuando ya se sabe si hay duelos (16/11/2026: en el móvil la pestaña «Duelos» no salía mientras cargaba). */
export function useDuelosClaveConEstado(equipo: string) {
  const [estado, setEstado] = useState<{ equipo: string; datos: DuelosClave | null }>({ equipo: "", datos: null });

  useEffect(() => {
    if (!equipo) return;

    let vivo = true;

    (async () => {
      try {
        const [wy, filas, fichas, informes, ratings, tablero] = await Promise.all([
          traeJson<{ ok?: boolean; jugadores?: FilaJugador[] }>("/api/data-analisis"),
          traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas"),
          cargaPlantilla(),
          leeDoc<InformeDoc>("rivals:informe"),
          traeJson<{ success?: boolean; season?: RatingsSeason }>("/api/ratings/load").catch(() => null),
          leeTableroDeOnces().catch(() => null),
        ]);

        const hoja = Array.isArray(filas) ? filas : [];
        const jugadores = wy?.jugadores ?? [];

        const equipoHoja = String(hoja.find((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), equipo))?.NOMBRE_EQUIPO ?? "").trim();

        if (!equipoHoja || jugadores.length === 0) {
          if (vivo) setEstado({ equipo, datos: null });

          return;
        }

        /*
        | 27/12/2026 (los tres jueces): el Plan decía 5 duelos y «el que decide»
        | Aguado contra Ribeiro; Duelos, 4 y Cestero. Faltaba su sistema de
        | Wyscout: sin él, su once caía en otro dibujo y Ribeiro cambiaba de banda.
        | La misma petición que /duelos (`useRivalPerfiles`, misma caché) y el mismo
        | `dibujoDeWyscout`: un solo once, unos mismos duelos.
        */
        const [onceDoc, manual, perfiles] = await Promise.all([
          leeDoc<unknown>(rivalOnceKey(equipoHoja)),
          leeDoc<unknown>(`duelos:${slugClave(equipoHoja)}`),
          traeJson<{ ok?: boolean; sistemas?: { partidos: number; lista: { sistema: string }[] } }>(
            `/api/data-analisis?perfiles=${encodeURIComponent(equipoHoja)}&v=6`,
          ).catch(() => null),
        ]);

        /* Nuestro once: el de la pizarra táctica si es de este rival (02/11/2026), como en /duelos; si no, el último de Valoraciones. */
        const dePizarra = huecosDeLaPizarra(tablero, fichas, equipoHoja);
        const reparto = !dePizarra && ratings?.success && ratings.season ? huecosDelUltimoOnce(ratings.season, fichas) : null;

        const { duelos, suyosDelOnce } = duelosDelPartido({
          jugadores,
          fichas: fichas.map((f) => ({ id: f.id, nombre: f.nombre, apodo: f.apodo, foto: f.foto, posicion: f.posicion })),
          filasHoja: hoja,
          equipo: equipoHoja,
          marcados: normalizarOnce(onceDoc).titulares,
          puestosPlantillas: normalizarOnce(onceDoc).puestos,
          dibujoPlantillas: normalizarOnce(onceDoc).dibujo,
          informe: findInforme(informes, equipoHoja),
          aMano: normalizaDuelos(manual),
          baseNuestra: dePizarra ? dePizarra.huecos : reparto?.ultimo ? Object.fromEntries(Object.entries(reparto.huecos).filter(([, id]) => id)) : null,
          sistemaWyscout: dibujoDeWyscout(perfiles?.ok ? perfiles.sistemas : null),
        });

        /*
        | El nombre: el corto de la plantilla para los nuestros (el mismo que la
        | pizarra, 16/11/2026) y el de su plantilla para los suyos. Si aun así dos
        | jugadores distintos salen igual, se les pone el puesto.
        */
        const nuestrasClaves = new Set(duelos.flatMap((d) => d.nuestros.map((j) => j.clave)));
        const todos = duelos.flatMap((d) => [...d.nuestros, ...d.suyos]);
        const visible = (j: (typeof todos)[number]) => (nuestrasClaves.has(j.clave) ? (j.corto ?? j.nombre) : j.nombre);
        const porVisible = new Map<string, Set<string>>();

        todos.forEach((j) => {
          const a = visible(j).toLowerCase();
          if (!porVisible.has(a)) porVisible.set(a, new Set());
          porVisible.get(a)!.add(j.clave);
        });

        const rotulo = (j: (typeof todos)[number]) => {
          if ((porVisible.get(visible(j).toLowerCase())?.size ?? 0) < 2) return visible(j);

          /* El de la hoja antes que el de Wyscout, como /duelos y Plantillas (07/11/2026). */
          const puesto = j.puestoHoja || puestoEnPalabras(j.posicion.split(",")[0]?.trim() ?? "") || j.dorsal || "";

          return puesto ? `${visible(j)} (${puesto})` : visible(j);
        };

        /* La misma referencia con la que `duelosDelPartido` saca los percentiles. */
        const referencias = referenciasPorPuesto(jugadores);

        const aDuelo = (d: (typeof duelos)[number], valor: number): DueloClave => {
          const tamanos = [...d.nuestros, ...d.suyos]
            .filter((j) => j.wyscout && j.wyscout.minutos >= MINUTOS_MINIMOS)
            .map((j) => referencias.get(puestoDe(j.wyscout!.posicion))?.length ?? 0)
            .filter((n) => n > 0);
          const menor = tamanos.length ? Math.min(...tamanos) : 0;
          const mayor = tamanos.length ? Math.max(...tamanos) : 0;

          /* Los minutos de quien menos ha jugado de cada lado, sólo entre los cruzados con Wyscout (como /duelos). */
          const minLado = (l: (typeof d.nuestros)) => {
            const con = l.filter((j) => j.wyscout);

            return con.length ? Math.min(...con.map((j) => j.minutos || 0)) : 0;
          };
          const mn = minLado(d.nuestros);
          const ms = minLado(d.suyos);
          const trozos = [mn > 0 ? `${mn}′ los nuestros` : "", ms > 0 ? `${ms}′ los suyos` : ""].filter(Boolean);

          return {
            clave: d.def.clave,
            base: trozos.length
              ? `Base, minutos en Wyscout: ${trozos.join(" · ")}${
                  (mn > 0 && mn < MUESTRA_CORTA_DUELO) || (ms > 0 && ms < MUESTRA_CORTA_DUELO)
                    ? ` · muestra corta: menos de ${MUESTRA_CORTA_DUELO}′`
                    : ""
                }`
              : "",
            conBalon: d.conBalon ?? null,
            sinBalon: d.sinBalon ?? null,
            consigna: consignaDelDuelo(d, sentidoDeLaConsigna(d)),
            quienes: d.nuestros.map((j) => j.corto ?? apellido(j.nombre)).join(" y "),
            minutaje: `${d.nuestros.map((j) => `${j.corto ?? apellido(j.nombre)} ${j.minutos}′`).join(" y ")} frente a ${d.suyos.map((j) => `${j.corto ?? apellido(j.nombre)} ${j.minutos}′`).join(" y ")} (Wyscout)`,
            /* Los nuestros llevan ficha de la plantilla; los suyos, no. */
            sinMinutosNuestros: (d.sinMinutos ?? []).filter((j) => j.fichaId).map((j) => j.corto ?? j.nombre),
            titulo: d.def.titulo,
            nuestros: d.nuestros.map(rotulo),
            /* Si su puesto en la hoja es del otro lado que el hueco («su extremo izquierdo» con Narro, extremo derecho), se dice (08/11/2026, jueces). */
            suyos: d.suyos.map((j) => {
              const base = rotulo(j);
              const hoja = j.puestoHoja ?? "";
              const izquierdo = d.def.suyos.some((h) => h.endsWith("-i"));
              const derecho = d.def.suyos.some((h) => h.endsWith("-d"));
              const otroLado = (izquierdo && /derech/.test(hoja)) || (derecho && /izquierd/.test(hoja));

              return otroLado && !base.includes("(") ? `${base} (${hoja} en su plantilla, cambiado de banda)` : base;
            }),
            valor,
            minutos: tamanos.length ? MINUTOS_MINIMOS : 0,
            muestra: !tamanos.length ? [] : menor === mayor ? [menor] : [menor, mayor],
          };
        };

        /*
        | Muestra corta (10/11/2026, jueces, regla 11): con menos de 450′ en un
        | lado —o sin minutos—, el duelo es tendencia. No cuenta como «buscar» ni
        | «vigilar», igual que en /duelos, y va aparte.
        */
        const corto = (d: (typeof duelos)[number]) => {
          const minLado = (l: (typeof d.nuestros)) => {
            const con = l.filter((j) => j.wyscout);
            return con.length ? Math.min(...con.map((j) => j.minutos || 0)) : 0;
          };
          const mn = minLado(d.nuestros);
          const ms = minLado(d.suyos);
          return mn < MUESTRA_CORTA_DUELO || ms < MUESTRA_CORTA_DUELO;
        };
        const ventaja = duelos
          .filter((d) => !corto(d))
          .filter((d) => (d.conBalon ?? 0) >= UMBRAL_DUELO)
          .sort((a, b) => (b.conBalon ?? 0) - (a.conBalon ?? 0))
          .slice(0, 2)
          .map((d) => aDuelo(d, d.conBalon ?? 0));

        const riesgo = duelos
          .filter((d) => !corto(d))
          .filter((d) => (d.sinBalon ?? 0) <= -UMBRAL_DUELO)
          .sort((a, b) => (a.sinBalon ?? 0) - (b.sinBalon ?? 0))
          .slice(0, 2)
          .map((d) => aDuelo(d, d.sinBalon ?? 0));

        const conVentajaNuestra = duelos.filter((d) => !corto(d) && (d.conBalon ?? 0) >= UMBRAL_DUELO).length;
        const conVentajaSuya = duelos.filter((d) => !corto(d) && (d.sinBalon ?? 0) <= -UMBRAL_DUELO).length;
        const medidos = duelos.filter((d) => d.veredicto !== "sin-datos").length;
        const enLosDos = duelos.filter(
          (d) => !corto(d) && (d.conBalon ?? 0) >= UMBRAL_DUELO && (d.sinBalon ?? 0) <= -UMBRAL_DUELO,
        ).length;

        const medidosTodos = duelos.filter((d) => d.veredicto !== "sin-datos");
        const aFavor = (d: (typeof duelos)[number]) => !corto(d) && (d.conBalon ?? 0) >= UMBRAL_DUELO;
        const enContra = (d: (typeof duelos)[number]) => !corto(d) && (d.sinBalon ?? 0) <= -UMBRAL_DUELO;
        const tiraA = (d: (typeof duelos)[number]) => corto(d) && ((d.conBalon ?? 0) >= UMBRAL_DUELO || (d.sinBalon ?? 0) <= -UMBRAL_DUELO);
        const grupos = {
          buscar: medidosTodos
            .filter((d) => aFavor(d) && !enContra(d))
            .sort((a, b) => (b.conBalon ?? 0) - (a.conBalon ?? 0))
            .map((d) => aDuelo(d, d.conBalon ?? 0)),
          doble: medidosTodos
            .filter((d) => aFavor(d) && enContra(d))
            .sort((a, b) => (b.conBalon ?? 0) - (b.sinBalon ?? 0) - ((a.conBalon ?? 0) - (a.sinBalon ?? 0)))
            .map((d) => aDuelo(d, d.conBalon ?? 0)),
          vigilar: medidosTodos
            .filter((d) => enContra(d) && !aFavor(d))
            .sort((a, b) => (a.sinBalon ?? 0) - (b.sinBalon ?? 0))
            .map((d) => aDuelo(d, d.sinBalon ?? 0)),
          parejos: medidosTodos
            .filter((d) => !aFavor(d) && !enContra(d) && !tiraA(d))
            .map((d) => aDuelo(d, d.conBalon ?? 0)),
          tendencia: medidosTodos
            .filter(tiraA)
            .map((d) => aDuelo(d, (d.conBalon ?? 0) >= UMBRAL_DUELO ? (d.conBalon ?? 0) : (d.sinBalon ?? 0))),
        };

        if (vivo) {
          setEstado({
            equipo,
            datos: ventaja.length || riesgo.length || grupos.tendencia.length ? { ventaja, riesgo, conVentajaNuestra, conVentajaSuya, medidos, enLosDos, grupos, titularesSuyos: suyosDelOnce } : null,
          });
        }
      } catch (error) {
        console.error("[plan] duelos clave", error);

        if (vivo) setEstado({ equipo, datos: null });
      }
    })();

    return () => {
      vivo = false;
    };
  }, [equipo]);

  /* Lo de otro rival no se enseña mientras llega lo de éste. */
  return { datos: estado.equipo === equipo ? estado.datos : null, listo: estado.equipo === equipo };
}

export function useDuelosClave(equipo: string) {
  return useDuelosClaveConEstado(equipo).datos;
}

export default useDuelosClave;
