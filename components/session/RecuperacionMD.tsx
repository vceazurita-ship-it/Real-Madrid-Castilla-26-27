"use client";

/*
| MD+1 Y MD+2: QUIÉN RECUPERA Y QUIÉN COMPENSA (02/01/2027, idea de X
| 2126262767661289537-1). Bloque de /training que sólo sale cuando la fecha
| de la sesión es MD+1 o MD+2. La regla y los datos, en
| lib/training/recuperacion.ts; lo movido a mano se guarda en el documento
| `training:recuperacion` (useRemoteDoc) y «Llevar a Jugadores sesión» deja
| el reparto en ese mismo documento y abre /jugadores-sesion?fecha=…&reparto=md,
| que ofrece crear la tarea con los tres equipos.
*/

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Hand } from "lucide-react";

import { SaveState } from "@/components/abp/ui";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useCalendario } from "@/hooks/useCalendario";
import { useRatingsSeason } from "@/hooks/useRatings";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { aviso } from "@/lib/avisos";
import { soloDia, type PartidoCastilla } from "@/lib/castilla/calendario";
import type { RatingsSeason } from "@/lib/ratings/types";
import { puestoDePosicion } from "@/lib/sesion-equipos/modelo";
import {
  CLAVE_DOC_RECUPERACION,
  DOC_RECUPERACION_VACIO,
  GRUPOS,
  PARTIDOS_ACUMULADO,
  UMBRAL_ACUMULADO,
  UMBRAL_COMPENSA,
  UMBRAL_RECUPERA,
  esDiaDeRecuperar,
  mdDeLaSesion,
  partidosAntesDe,
  podaDias,
  propone,
  siguienteSitio,
  type DocRecuperacion,
  type EnvioReparto,
  type Grupo,
  type Sitio,
} from "@/lib/training/recuperacion";

export type JugadorRecuperacion = { id: string; nombre: string; apodo: string; posicion: string };

type Fila = JugadorRecuperacion & { sitio: Sitio; auto: Sitio; motivo: string; aMano: boolean; ultimo: number; acumulado: number };

const fechaCorta = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

export const ID_IDEA_RECUPERACION = "x-idea-2126262767661289537-1";

export function RecuperacionMD({ fecha, jugadores, estados }: { fecha: string; jugadores: JugadorRecuperacion[]; estados: Record<string, string> }) {
  const { season, loading } = useRatingsSeason();
  const { partidos: calendario } = useCalendario();

  const fechasPartido = useMemo(() => {
    const deValoraciones = Object.values(season.matches).map((r) => r?.match?.date ?? "");
    return [...calendario.map((p) => soloDia(p.cuando)), ...deValoraciones].filter(Boolean);
  }, [calendario, season]);

  const md = mdDeLaSesion(fecha, fechasPartido);

  /* Fuera de MD+1 y MD+2 no se pide ni el documento. */
  if (!esDiaDeRecuperar(md) || loading) return null;

  return <RepartoMD fecha={fecha} md={md} jugadores={jugadores} estados={estados} season={season} calendario={calendario} />;
}

function RepartoMD({ fecha, md, jugadores, estados, season, calendario }: { fecha: string; md: string; jugadores: JugadorRecuperacion[]; estados: Record<string, string>; season: RatingsSeason; calendario: PartidoCastilla[] }) {
  const router = useRouter();

  const { value: doc, setValue: setDoc, status, localOnly, lastSavedAt, sinGuardar, guardaYa } = useRemoteDoc<DocRecuperacion>({
    key: CLAVE_DOC_RECUPERACION,
    kind: "training-recuperacion",
    fallback: DOC_RECUPERACION_VACIO,
  });

  const partidos = useMemo(() => partidosAntesDe(season, fecha), [season, fecha]);
  const ultimo = partidos[0] ?? null;

  /* El último partido del calendario antes de la sesión: si no tiene minutos en Valoraciones, se dice. */
  const ultimoCalendario = useMemo(() => {
    const previas = calendario.map((p) => soloDia(p.cuando)).filter((f) => f && f < fecha).sort();
    return previas.at(-1) ?? null;
  }, [calendario, fecha]);
  const faltanMinutos = Boolean(ultimoCalendario && (!ultimo || ultimo.fecha < ultimoCalendario));

  const cambios = useMemo(() => doc.dias?.[fecha]?.cambios ?? {}, [doc, fecha]);
  const envio = doc.dias?.[fecha]?.envio;

  const filas: Fila[] = useMemo(
    () =>
      jugadores
        .filter((j) => {
          const e = estados[j.id] ?? "NO CONVOCADO";
          return e !== "NO CONVOCADO" && e !== "PRIMER EQUIPO" && e !== "SELECCIÓN" && e !== "OTROS";
        })
        .map((j) => {
          const p = propone(j.id, estados[j.id] ?? "", puestoDePosicion(j.posicion) === "POR", partidos);
          const mano = cambios[j.id];
          return { ...j, auto: p.sitio, sitio: mano ?? p.sitio, aMano: mano != null && mano !== p.sitio, motivo: p.motivo, ultimo: p.ultimo, acumulado: p.acumulado };
        })
        .sort((a, b) => b.ultimo - a.ultimo || b.acumulado - a.acumulado || (a.apodo || a.nombre).localeCompare(b.apodo || b.nombre, "es")),
    [jugadores, estados, partidos, cambios],
  );

  const porGrupo = useMemo(() => {
    const m: Record<Sitio, Fila[]> = { recupera: [], completa: [], compensa: [], fuera: [] };
    for (const f of filas) m[f.sitio].push(f);
    return m;
  }, [filas]);

  const enReparto = porGrupo.recupera.length + porGrupo.completa.length + porGrupo.compensa.length;

  const mueve = (f: Fila) => {
    const nuevo = siguienteSitio(f.sitio, f.auto);
    setDoc((actual) => {
      const dia = actual.dias?.[fecha] ?? { cambios: {} };
      const suyos = { ...dia.cambios };
      if (nuevo === f.auto) delete suyos[f.id];
      else suyos[f.id] = nuevo;
      return { ...actual, dias: podaDias({ ...(actual.dias ?? {}), [fecha]: { ...dia, cambios: suyos } }, fecha) };
    });
  };

  const vuelveALaRegla = () =>
    setDoc((actual) => {
      const dia = actual.dias?.[fecha];
      if (!dia) return actual;
      return { ...actual, dias: { ...actual.dias, [fecha]: { ...dia, cambios: {} } } };
    });

  const lleva = async () => {
    const grupos = Object.fromEntries(
      GRUPOS.map((g) => [g.k, porGrupo[g.k].map((f) => ({ nombre: f.nombre, ...(f.apodo ? { apodo: f.apodo } : {}), motivo: f.motivo }))]),
    ) as EnvioReparto["grupos"];
    const nuevo: EnvioReparto = { en: new Date().toISOString(), md, grupos };
    setDoc((actual) => {
      const dia = actual.dias?.[fecha] ?? { cambios: {} };
      return { ...actual, dias: podaDias({ ...(actual.dias ?? {}), [fecha]: { ...dia, envio: nuevo } }, fecha) };
    });
    /* Que llegue antes de irse: la otra pantalla lo lee del servidor. */
    const ok = await guardaYa();
    if (!ok) {
      aviso.error("No se ha podido guardar el reparto", "Se reintenta solo; vuelve a pulsar cuando salga «Reparto guardado».");
      return;
    }
    router.push(`/jugadores-sesion?fecha=${fecha}&reparto=md`);
  };

  const aManoN = filas.filter((f) => f.aMano).length;
  const tras = ultimo ? ` tras ${ultimo.rival || "el partido"} (${fechaCorta(ultimo.fecha)})` : "";

  return (
    <Bloque
      id={ID_IDEA_RECUPERACION}
      titulo={`${md} · Recupera y compensa`}
      frase={
        <>
          <span className="font-mono tabular-nums">{porGrupo.recupera.length}</span> recuperan, <span className="font-mono tabular-nums">{porGrupo.completa.length}</span> completa y{" "}
          <span className="font-mono tabular-nums">{porGrupo.compensa.length}</span> compensan{tras}
        </>
      }
      info={
        <>
          <b>Regla</b>: {UMBRAL_RECUPERA}′ o más en el último partido, recupera; menos de {UMBRAL_COMPENSA}′, compensa; entre medias, recupera si suma {UMBRAL_ACUMULADO}′ o más en los {PARTIDOS_ACUMULADO} últimos (dos completos de tres) y si no, sesión completa. «Seguido completo» = 85′ o más.
          <br />
          <b>Minutos</b>: Valoraciones, que rellena Opta cada noche (BeSoccer de reserva). <b>Estado</b>: manda el de esta pantalla; sólo Óptimo y Sancionado entran solos; tocados, lesionados, reincorporación y control de carga, y los porteros, quedan fuera del reparto automático.
          <br />
          Un toque en un jugador lo pasa al grupo siguiente (se guarda solo). «Llevar a Jugadores sesión» crea allí una tarea con los tres grupos.
        </>
      }
      accion={<SaveState status={status} localOnly={localOnly} savedAt={lastSavedAt} sinGuardar={sinGuardar} onGuardar={() => void guardaYa()} rotulo="Reparto guardado" />}
    >
      {faltanMinutos && ultimoCalendario && (
        <p className="mb-3">
          <Pastilla color={ESTADO.medio}>Sin minutos del {fechaCorta(ultimoCalendario)} en Valoraciones: cuenta el anterior</Pastilla>
        </p>
      )}

      {/* El gráfico del bloque: cómo queda partida la plantilla. */}
      {enReparto > 0 && (
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={GRUPOS.map((g) => `${g.nombre}: ${porGrupo[g.k].length}`).join(", ")}>
          {GRUPOS.map((g) => (porGrupo[g.k].length ? <span key={g.k} style={{ width: `${(porGrupo[g.k].length / enReparto) * 100}%`, background: g.color }} /> : null))}
        </div>
      )}

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-3">
        {GRUPOS.map((g) => (
          <div key={g.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <Pastilla color={g.color} fuerte>
                {g.nombre}
              </Pastilla>
              <span className="font-mono text-sm font-bold tabular-nums text-white/80">{porGrupo[g.k].length}</span>
            </div>
            {porGrupo[g.k].length === 0 ? (
              <p className="px-1 py-2 text-xs text-white/40">Nadie</p>
            ) : (
              <ul className="space-y-1.5">
                {porGrupo[g.k].map((f) => (
                  <li key={f.id}>
                    <FichaJugador fila={f} onToque={() => mueve(f)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {porGrupo.fuera.length > 0 && (
        <div className="mt-3 min-w-0">
          <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Fuera del reparto · {porGrupo.fuera.length}</p>
          <ul className="grid min-w-0 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {porGrupo.fuera.map((f) => (
              <li key={f.id}>
                <FichaJugador fila={f} onToque={() => mueve(f)} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void lleva()}
          disabled={enReparto === 0}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#C8A96B] px-4 text-sm font-semibold text-[#0B0F14] transition hover:bg-[#d8bd85] disabled:opacity-40"
        >
          Llevar a Jugadores sesión
          <ArrowRight size={15} aria-hidden />
        </button>
        {aManoN > 0 && (
          <button type="button" onClick={vuelveALaRegla} className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 px-3 text-xs font-semibold text-white/70 transition hover:text-white">
            Volver a la regla ({aManoN} a mano)
          </button>
        )}
        {envio && <span className="text-[11px] text-white/50">Llevado a Jugadores sesión a las {new Date(envio.en).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>}
      </div>
    </Bloque>
  );
}

function FichaJugador({ fila, onToque }: { fila: Fila; onToque: () => void }) {
  const siguiente = siguienteSitio(fila.sitio, fila.auto);
  const nombreSiguiente = siguiente === "fuera" ? "fuera del reparto" : GRUPOS.find((g) => g.k === (siguiente as Grupo))?.nombre.toLowerCase();
  return (
    <button
      type="button"
      onClick={onToque}
      title={`Tocar: pasar a ${nombreSiguiente}`}
      className="flex w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left transition hover:border-[#C8A96B]/40"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white">{fila.apodo || fila.nombre}</span>
        <span className="block truncate text-[11px] text-white/55">{fila.motivo}</span>
      </span>
      {fila.aMano && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-white/55" title="Movido a mano">
          <Hand size={11} aria-hidden /> a mano
        </span>
      )}
      <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-white/75">{fila.ultimo}′</span>
    </button>
  );
}
