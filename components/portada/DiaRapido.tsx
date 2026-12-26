"use client";

/*
|--------------------------------------------------------------------------
| EL DÍA DE LA SEMANA, A UN CLIC DESDE LA PORTADA (13/10/2026)
|--------------------------------------------------------------------------
|
| Al pinchar un día de la tira de la portada se abre esto, con dos pestañas:
|
|   - SESIÓN: las tareas de ese día en la hoja de registro, con lo que se
|     rellena después —tiempo, intensidad, evaluación y análisis post— para
|     ponerlo rápido. Se guarda reescribiendo el microciclo entero por el
|     mismo camino que el editor (`/api/registro`, `filasDelMicro`): editar
|     una fila suelta no existe en el script, y el micro se lee en vivo
|     justo antes, así que no se pisa nada. Para cambiar las tareas en sí,
|     «Editar la sesión completa» abre el editor con ese micro.
|   - SEGUIMIENTO: individual o grupal (varios jugadores, la misma fila en
|     cada uno), con la fecha del día puesta.
|
| Un día sin tareas abre en Seguimiento y ofrece crear el microciclo.
*/

import Link from "next/link";
import { CalendarDays, ClipboardList, ExternalLink, Loader2, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Dialog } from "@/components/abp/ui";
import { ValoracionTarea } from "@/components/registro/ValoracionTarea";
import { CamposCognitivos } from "@/components/registro/CamposCognitivos";
import { aplicaPropuesta, propuestaCognitiva } from "@/lib/registro/propuesta";
import type { RegistroTarea } from "@/lib/abp/registro";
import { SeguimientoRapido } from "@/components/seguimiento/SeguimientoRapido";
import { usePlayers } from "@/hooks/usePlayers";
import { esDeSeguimiento } from "@/lib/seguimiento";
import { filasPublicadasDelMicro, loadRegistro } from "@/lib/abp/registro";
import { fechaIsoDeHoja, filasDelMicro, microDeFilas, revisaMicro, tareaEnBlanco, type MicroNuevo, type TareaNueva } from "@/lib/registro/hoja";
import { catalogoDeEjercicios, minutosHabituales } from "@/lib/registro/rellenar";

type Pestana = "sesion" | "seguimiento";

type Estado =
  | { fase: "cargando" }
  | { fase: "sin-sesion" }
  | { fase: "error"; mensaje: string }
  | { fase: "lista"; micro: MicroNuevo; numero: number; enVivo?: boolean };

const CAMPO_NUM = "w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-center text-sm tabular-nums text-white outline-none focus:border-[#C8A96B]/50";

export function DiaRapido({ fecha, titulo, rotulo, onClose }: { fecha: string; titulo: string; rotulo: string; onClose: () => void }) {
  const [pestana, setPestana] = useState<Pestana>("sesion");
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });
  const [cambiado, setCambiado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  /* Las tareas de la hoja: de ellas sale la propuesta de la demanda cognitiva. */
  const [historico, setHistorico] = useState<RegistroTarea[]>([]);
  /* Si se ha tocado algo con la copia publicada, lo que llega en vivo no lo pisa. */
  const tocado = useRef(false);
  /* Para «Volver a leer» tras un fallo: el efecto de carga lo lleva en sus dependencias. */
  const [intento, setIntento] = useState(0);
  const { players } = usePlayers();

  const jugadores = useMemo(
    () =>
      players
        /* 16/11/2026: sin porteros, que llevan su registro aparte (`esDeSeguimiento`). */
        .filter((p) => esDeSeguimiento(p) && p.activo !== false)
        .map((p) => ({ id: p.id, nombre: p.apodo || p.nombre, foto: p.foto, posicion: p.posicion }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    [players],
  );

  /* Qué micro tiene tareas ese día (CSV, con copia) y, si hay, el micro entero en vivo. */
  useEffect(() => {
    let vivo = true;

    (async () => {
      try {
        const registro = await loadRegistro();

        if (vivo) setHistorico(registro.tareas);

        const delDia = registro.tareas.filter((t) => fechaIsoDeHoja(t.fecha) === fecha);

        if (!delDia.length) {
          if (vivo) {
            setEstado({ fase: "sin-sesion" });
            setPestana("seguimiento");
          }

          return;
        }

        const { micro: numero, temporada, rival } = delDia[0];

        /* Al momento, con la copia publicada (06/11/2026): antes no se veía nada hasta que contestaba el Apps Script. */
        try {
          const publicadas = await filasPublicadasDelMicro(numero, temporada);
          if (vivo && publicadas.length) setEstado({ fase: "lista", numero, micro: microDeFilas(publicadas, { temporada, micro: numero, rival }), enVivo: false });
        } catch {
          /* sin copia: se espera a la hoja */
        }

        const r = await fetch("/api/registro", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accion: "filas", micro: numero, temporada }),
        });
        const datos = (await r.json()) as { ok?: boolean; error?: string; filas?: Record<string, unknown>[] };

        if (!r.ok || !datos.ok || !Array.isArray(datos.filas) || !datos.filas.length) throw new Error(datos.error ?? "La hoja no ha devuelto el microciclo.");

        if (vivo) {
          const deVerdad = microDeFilas(datos.filas, { temporada, micro: numero, rival });
          setEstado((previo) => (previo.fase === "lista" && tocado.current ? { ...previo, enVivo: true } : { fase: "lista", numero, micro: deVerdad, enVivo: true }));
        }
      } catch (error) {
        if (vivo) setEstado({ fase: "error", mensaje: error instanceof Error ? error.message : "No se ha podido leer la hoja." });
      }
    })();

    return () => {
      vivo = false;
    };
  }, [fecha, intento]);

  const sesion = estado.fase === "lista" ? estado.micro.sesiones.find((s) => s.fecha === fecha) ?? null : null;

  /* La propuesta de cada tarea del día, según lo que la define (formato, tipo, contenidos, fase). */
  const rasgos = (sesion?.tareas ?? []).map((t) => [t.formato, t.tipoTarea, t.contenidoPrincipal, t.contenidoSecundario, t.fase].join("|")).join("~");
  const propuestas = useMemo(
    () => (sesion?.tareas ?? []).map((t) => (historico.length ? propuestaCognitiva(t, historico) : null)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se rehace cuando cambian los rasgos, no con cada número
    [rasgos, historico],
  );

  /*
  | LO HABITUAL A UN TOQUE (26/12/2026, el analista: «sesión de hoy debería
  | ser mucho más fácil de rellenar»). Lo que suele durar cada ejercicio (la
  | última vez que se hizo, o la mediana de su tipo) y su intensidad: sale de
  | pista en cada casilla vacía y un botón lo pone en todas las que falten. Lo
  | escrito a mano no se toca; después sólo queda confirmar o retocar.
  */
  const catalogo = useMemo(() => catalogoDeEjercicios(historico), [historico]);
  const habituales = (sesion?.tareas ?? []).map((t) => (/-COMP$/i.test(t.tarea) || tareaEnBlanco(t) ? null : minutosHabituales(t, catalogo)));
  const huecos = (sesion?.tareas ?? [])
    .map((t, i) => {
      const h = habituales[i];
      const cambio: Partial<TareaNueva> = {};

      if (h && !(t.tiempo > 0) && h.tiempo > 0) cambio.tiempo = h.tiempo;
      if (h && !(t.intensidad > 0) && h.intensidad > 0) cambio.intensidad = Math.min(10, h.intensidad);

      return { i, cambio };
    })
    .filter(({ cambio }) => Object.keys(cambio).length > 0);

  const cambiaTarea = (indice: number, cambio: Partial<TareaNueva>) => {
    tocado.current = true;
    if (estado.fase !== "lista") return;

    setCambiado(true);
    /* Sobre el estado de ese momento: «Usar la propuesta en todas» cambia varias tareas seguidas. */
    setEstado((actual) =>
      actual.fase !== "lista"
        ? actual
        : {
            ...actual,
            micro: {
              ...actual.micro,
              sesiones: actual.micro.sesiones.map((s) => (s.fecha !== fecha ? s : { ...s, tareas: s.tareas.map((t, i) => (i === indice ? { ...t, ...cambio } : t)) })),
            },
          },
    );
  };

  const ponHabituales = () => {
    for (const { i, cambio } of huecos) cambiaTarea(i, cambio);

    toast.success(`Lo habitual en ${huecos.length} ${huecos.length === 1 ? "tarea" : "tareas"}`, {
      description: "Minutos e intensidad de la última vez que se hizo cada ejercicio (o de su tipo). Retoca lo que no vaya y guarda.",
    });
  };

  const guarda = async () => {
    if (estado.fase !== "lista") return;

    const problemas = revisaMicro(estado.micro, { permitirRepetidas: true });

    if (problemas.length) return void toast.error("No se puede guardar", { description: problemas.join(" ") });

    setGuardando(true);

    const aviso = toast.loading("Guardando la sesión en la hoja…");

    try {
      const r = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ temporada: estado.micro.temporada, micro: estado.micro.micro, rival: estado.micro.rival, reemplazar: true, filas: filasDelMicro(estado.micro) }),
      });
      const datos = (await r.json()) as { ok?: boolean; error?: string; escritas?: number };

      if (!r.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${r.status}`);

      setCambiado(false);
      toast.success("Sesión guardada", { id: aviso, description: "La hoja tarda unos minutos en refrescar lo que leen las pantallas." });
    } catch (error) {
      toast.error("No se ha podido guardar", { id: aviso, description: error instanceof Error ? error.message : "Inténtalo otra vez" });
    } finally {
      setGuardando(false);
    }
  };

  const pie =
    pestana === "sesion" && estado.fase === "lista" ? (
      <>
        <Link href={`/laboratorio/microciclo?micro=${estado.numero}`} className="mr-auto inline-flex items-center gap-1.5 text-xs text-white/55 hover:text-[#C8A96B]">
          <ExternalLink size={13} aria-hidden /> Editar la sesión completa
        </Link>
        <button
          type="button"
          onClick={guarda}
          disabled={!cambiado || guardando || (estado.fase === "lista" && estado.enVivo === false)}
          title={estado.fase === "lista" && estado.enVivo === false ? "Comprobando la hoja en vivo antes de guardar…" : undefined}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-[#0B0F14] transition disabled:opacity-50"
          style={{ background: "#C8A96B" }}
        >
          {guardando ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null}
          {cambiado ? "Guardar la sesión" : "Sin cambios"}
        </button>
      </>
    ) : undefined;

  return (
    <>
    {/* Sugerencias: lo que ya se ha escrito en la hoja. */}
    {(["contenidoPrincipal", "contenidoSecundario", "fase"] as const).map((campo) => (
      <datalist key={campo} id={campo === "contenidoPrincipal" ? "dr-cp" : campo === "contenidoSecundario" ? "dr-cs" : "dr-fase"}>
        {[...new Set(historico.map((h) => String(h[campo] ?? "").trim()).filter(Boolean))].sort().map((v) => <option key={v} value={v} />)}
      </datalist>
    ))}
    <Dialog title={titulo} subtitle={`${rotulo}${estado.fase === "lista" ? ` · microciclo ${estado.numero}` : ""}`} onClose={onClose} footer={pie} sinGuardar={cambiado}>
      <div className="mb-4 flex gap-1 rounded-xl border border-white/10 p-1 text-sm" role="tablist">
        {(
          [
            ["sesion", "Sesión", ClipboardList],
            ["seguimiento", "Seguimiento", Users],
          ] as const
        ).map(([clave, texto, Icono]) => (
          <button
            key={clave}
            type="button"
            role="tab"
            aria-selected={pestana === clave}
            onClick={() => setPestana(clave)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 transition ${pestana === clave ? "bg-[#C8A96B]/20 font-semibold text-[#C8A96B]" : "text-white/55 hover:text-white"}`}
          >
            <Icono size={14} aria-hidden /> {texto}
          </button>
        ))}
      </div>

      {pestana === "seguimiento" ? (
        <SeguimientoRapido fecha={fecha} jugadores={jugadores} />
      ) : estado.fase === "cargando" ? (
        <p className="flex items-center gap-2 py-8 text-sm text-white/55">
          <Loader2 size={15} className="animate-spin" aria-hidden /> Leyendo la sesión de la hoja…
        </p>
      ) : estado.fase === "error" ? (
        <div className="py-6 text-sm">
          <p className="text-rose-300">No se ha podido leer la sesión: {estado.mensaje}</p>
          {/* La hoja de Google falla a ratos y a la segunda suele ir. */}
          <button
            type="button"
            onClick={() => {
              setEstado({ fase: "cargando" });
              setIntento((n) => n + 1);
            }}
            className="mt-3 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-sm text-white/85 transition hover:border-white/30"
          >
            Volver a leer
          </button>
        </div>
      ) : estado.fase === "sin-sesion" || !sesion || !sesion.tareas.length ? (
        <div className="py-6 text-sm text-white/60">
          <p className="flex items-center gap-2">
            <CalendarDays size={15} aria-hidden /> Ese día no tiene tareas en la hoja de registro.
          </p>
          <Link href="/laboratorio/microciclo" className="mt-3 inline-flex items-center gap-1.5 text-[#C8A96B] hover:underline">
            <ExternalLink size={13} aria-hidden /> Crear o editar el microciclo
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {(propuestas.some(Boolean) || huecos.length > 0) && (
            <div className="flex flex-wrap justify-end gap-2">
              {huecos.length > 0 && (
                <button
                  type="button"
                  onClick={ponHabituales}
                  className="rounded-full border border-[#C8A96B]/60 bg-[#C8A96B]/10 px-3 py-1 text-[11px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/20"
                  title="Pone en las casillas vacías los minutos e intensidad de la última vez que se hizo cada ejercicio (o los de su tipo)"
                >
                  {`Poner lo habitual (${huecos.length} ${huecos.length === 1 ? "tarea" : "tareas"})`}
                </button>
              )}
              {propuestas.some(Boolean) && (
              <button
                type="button"
                onClick={() => sesion.tareas.forEach((t, i) => propuestas[i] && !/-COMP$/i.test(t.tarea) && cambiaTarea(i, aplicaPropuesta(t, propuestas[i]!)))}
                className="rounded-full border border-[#C8A96B]/40 px-3 py-1 text-[11px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15"
                title="Rellena con la propuesta los campos de demanda cognitiva que estén vacíos, en todas las tareas del día"
              >
                Usar la propuesta en todas
              </button>
              )}
            </div>
          )}
          {sesion.tareas.map((t, i) =>
            /-COMP$/i.test(t.tarea) ? null : (
              <div key={`${t.tarea}-${i}`} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="text-xs font-semibold text-[#C8A96B]">{t.tarea}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-white/85">
                    {t.tipoTarea || "Sin tipo"}
                    {t.contenidoPrincipal ? <span className="text-white/45"> · {t.contenidoPrincipal}</span> : null}
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-white/60">
                    Minutos
                    <input type="number" inputMode="numeric" min={0} value={t.tiempo || ""} placeholder={habituales[i]?.tiempo ? String(habituales[i]?.tiempo) : undefined} onChange={(e) => cambiaTarea(i, { tiempo: Math.max(0, Math.round(Number(e.target.value) || 0)) })} className={CAMPO_NUM} />
                  </label>
                  {/* Con el nombre entero y su escala. La columna de la hoja
                      se llama «Intensidad (1-5)», pero lo que de verdad se
                      apunta va del 1 al 10 (medido en la hoja el 19/10/2026:
                      17 tareas a 10, 39 entre 8 y 9): se acota a 10, que es
                      lo que antes no hacía. */}
                  <label className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-white/60" title="Intensidad de la tarea, del 1 al 10">
                    Intensidad 1-10
                    <input type="number" inputMode="numeric" min={0} max={10} value={t.intensidad || ""} placeholder={habituales[i]?.intensidad ? String(habituales[i]?.intensidad) : undefined} onChange={(e) => cambiaTarea(i, { intensidad: Math.min(10, Math.max(0, Math.round(Number(e.target.value) || 0))) })} className={CAMPO_NUM} />
                  </label>
                </div>
                {/* Contenidos y fase, editables (06/11/2026), con lo ya usado en la hoja como sugerencia. */}
                <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                  {([
                    ["contenidoPrincipal", "Contenido principal", "dr-cp"],
                    ["contenidoSecundario", "Contenido secundario", "dr-cs"],
                    ["fase", "Fase del juego", "dr-fase"],
                  ] as const).map(([campo, rotulo, lista]) => (
                    <label key={campo} className="block text-[11px] uppercase tracking-[0.12em] text-white/50">
                      {rotulo}
                      <input list={lista} value={String(t[campo] ?? "")} onChange={(e) => cambiaTarea(i, { [campo]: e.target.value } as Partial<TareaNueva>)} className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[13px] normal-case tracking-normal text-white outline-none focus:border-[#C8A96B]/60" />
                    </label>
                  ))}
                </div>
                <div className="mt-2.5">
                  <CamposCognitivos tarea={t} propuesta={propuestas[i] ?? null} onCambia={(cambio) => cambiaTarea(i, cambio)} />
                </div>
                <div className="mt-2.5">
                  <ValoracionTarea extra={t.extra} onCambia={(extra) => cambiaTarea(i, { extra })} />
                </div>
              </div>
            ),
          )}
        </div>
      )}
    </Dialog>
    </>
  );
}
