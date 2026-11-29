"use client";

/**
 * «SUBIR A YOUTUBE» DEL VÍDEO DE UN JUGADOR RIVAL (29/11/2026) · sólo administrador.
 *
 * El analista: «que lo pueda subir directamente a nuestro canal de YouTube, a
 * la lista de reproducción de ese rival, con el formato nombre equipo rival
 * "-" dorsal y nombre del jugador, y se conecte directamente a la ficha
 * individual de Plantillas rivales del jugador en el enlace de YouTube».
 *
 * 1. La ficha del jugador en la hoja de plantillas rivales (por equipo y
 *    nombre: lib/clips-youtube.ts); si no casa sola, se elige a mano.
 * 2. Título «<Equipo> - <dorsal> <Nombre>» y la lista: la casada a mano en
 *    Scout individual, la que se parezca por nombre o una nueva
 *    «<EQUIPO> INDIVIDUAL». Se enseña todo y se confirma antes de subir.
 * 3. El navegador baja el mp4 de /api/video y lo sube a YouTube con el flujo
 *    de siempre (lib/coding/youtube-cliente.ts: PUT a la sesión de Google,
 *    reanudable; sin cuota, se guarda y sube solo a las 9:00).
 * 4. El enlace va al campo VIDEO de su ficha (el «Vídeo de YouTube» de
 *    /rivals) por la cola de guardado de la ficha (guardarRivalJugador).
 */

import { useState } from "react";
import { Loader2, SquarePlay as Youtube, X } from "lucide-react";

import { aviso, confirmar, enPalabras } from "@/lib/avisos";
import { traeJson } from "@/lib/hojaCsv";
import { enApp } from "@/lib/opta-clips-castilla";
import { subeAYoutube, SUBIDA_CANCELADA } from "@/lib/coding/youtube-cliente";
import { casaFichaRival, descripcionYoutube, eligeLista, equipoDeHoja, equiposDeHoja, filaConVideo, plantillaDe, tituloYoutube, type FichaRival, type FilaRival } from "@/lib/clips-youtube";
import { CLAVE_LISTAS, type ListaCanal, type ListasRivales } from "@/lib/rivals/youtube-listas";
import type { SubidaYoutube } from "@/lib/clips-edicion";

type Props = {
  /** El jugador de Opta. */
  nombre: string;
  equipo: string;
  /** Su vídeo en B2 (privado/opta-jugador/…). */
  ruta: string;
  segundos?: number;
  /** La última subida (para enseñar el enlace). */
  subido?: SubidaYoutube;
  onSubido: (s: Omit<SubidaYoutube, "en">) => void;
};

export function SubirYoutubeRival({ nombre, equipo, ruta, segundos, subido, onSubido }: Props) {
  const [estado, setEstado] = useState<"" | "preparando" | "subiendo" | "ficha">("");
  const [progreso, setProgreso] = useState(0);
  const [eligiendo, setEligiendo] = useState<{ filas: FilaRival[]; equipo: string } | null>(null);
  const [control, setControl] = useState<AbortController | null>(null);

  const empieza = async () => {
    setEstado("preparando");
    try {
      const filas = (await traeJson<FilaRival[]>("/api/rivals?action=rivalesPlantillas")) ?? [];
      const ficha = casaFichaRival(nombre, equipo, Array.isArray(filas) ? filas : []);
      if (!ficha) {
        /* No casa solo: se elige a mano (mejor que colgar el vídeo en la ficha de otro). */
        setEligiendo({ filas: Array.isArray(filas) ? filas : [], equipo: equipoDeHoja(equipo, Array.isArray(filas) ? filas : []) ?? "" });
        setEstado("");
        return;
      }
      await sube(ficha);
    } catch (error) {
      aviso.error("No se ha podido preparar la subida", enPalabras(error));
      setEstado("");
    }
  };

  const sube = async (ficha: FichaRival) => {
    setEstado("preparando");
    try {
      const yt = (await fetch("/api/youtube", { cache: "no-store" }).then((r) => r.json())) as { ok?: boolean; estado?: { conectado?: boolean; listas?: ListaCanal[]; aviso?: string } };
      if (!yt?.estado?.conectado) {
        aviso.error("La cuenta de YouTube no está conectada", yt?.estado?.aviso ?? "Conéctala en Coding (panel de YouTube) y vuelve a probar.");
        setEstado("");
        return;
      }
      const casadas = (await fetch(`/api/docs?key=${encodeURIComponent(CLAVE_LISTAS)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j: { data?: ListasRivales }) => j?.data ?? null)
        .catch(() => null)) as ListasRivales | null;
      const lista = eligeLista(yt.estado.listas ?? [], ficha.equipo, casadas);
      const titulo = tituloYoutube(ficha);
      const nombreLista = "crear" in lista ? lista.crear : lista.nombre;
      const ok = await confirmar({
        titulo: "Subir a YouTube",
        texto: `«${titulo}» a la lista «${nombreLista}»${"crear" in lista ? " (no existe: se crea)" : lista.como === "a-mano" ? " (la casada en Scout individual)" : ""}. Al acabar, el enlace queda en la ficha de ${ficha.nombre} en Plantillas rivales.`,
        aceptar: "Subir",
      });
      if (!ok) {
        setEstado("");
        return;
      }

      let destino = "crear" in lista ? null : { id: lista.id, nombre: lista.nombre };
      if (!destino) {
        const r = await fetch("/api/youtube", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "lista", nombre: nombreLista }) });
        const j = (await r.json().catch(() => null)) as { ok?: boolean; id?: string; nombre?: string; error?: string } | null;
        if (!r.ok || !j?.ok || !j.id) throw new Error(j?.error ?? "No se ha podido crear la lista");
        destino = { id: j.id, nombre: j.nombre ?? nombreLista };
      }

      /* Los bytes: de /api/video (B2) al navegador y de ahí a Google. */
      setEstado("subiendo");
      setProgreso(0);
      const respuesta = await fetch(enApp(ruta));
      if (!respuesta.ok) throw new Error(`No se ha podido bajar el vídeo (${respuesta.status})`);
      const bruto = await respuesta.blob();
      const blob = bruto.type ? bruto : new Blob([bruto], { type: "video/mp4" });
      const senal = new AbortController();
      setControl(senal);
      const res = await subeAYoutube({
        blob,
        titulo,
        descripcion: descripcionYoutube(ficha, segundos),
        onProgreso: setProgreso,
        senal: senal.signal,
        ficha: { jugadorId: ficha.id, nombre: ficha.nombre },
        lista: destino,
      });
      setControl(null);

      if (res.aplazado) {
        onSubido({ url: "", titulo, lista: destino.nombre, aplazado: true });
        aviso.info("YouTube no admite más subidas hoy", res.aviso ?? "El vídeo está guardado y se sube solo a partir de las 9:00, con su lista y el enlace en la ficha.");
        setEstado("");
        return;
      }

      /* El enlace en su ficha: se relee la fila (fresca) y se guarda con la cola de la ficha. */
      setEstado("ficha");
      const fila = (await fetch(`/api/rivals?action=rivalesPlantillas&jugador=${encodeURIComponent(ficha.id)}&fresco=1`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))) as FilaRival | null;
      let enFicha = false;
      if (fila && typeof fila === "object" && !Array.isArray(fila)) {
        const g = (await fetch("/api/rivals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "guardarRivalJugador", player: filaConVideo(fila, res.url) }),
        }).then((r) => r.json().catch(() => null))) as { success?: boolean; error?: string } | null;
        enFicha = Boolean(g?.success);
      }
      onSubido({ url: res.url, titulo, lista: res.enLista ? destino.nombre : "" });
      if (enFicha) aviso.exito(`Subido: ${titulo}`, `En la lista «${destino.nombre}»${res.aviso ? ` (${res.aviso})` : ""} y con el enlace en su ficha de Plantillas rivales.`);
      else aviso.aviso(`Subido: ${titulo}`, `No se ha podido poner el enlace en su ficha: pégalo a mano en «Vídeo de YouTube» (${res.url}).`);
    } catch (error) {
      const texto = error instanceof Error ? error.message : "";
      if (texto === SUBIDA_CANCELADA) aviso.info("Subida cancelada");
      else aviso.error("No se ha podido subir a YouTube", enPalabras(error));
    } finally {
      setControl(null);
      setEstado("");
    }
  };

  const ocupado = estado !== "";

  return (
    <>
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => (control ? control.abort() : void empieza())}
          disabled={ocupado && !control}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/20 px-3 text-[12.5px] font-semibold text-white/85 hover:text-white disabled:opacity-50"
          title={control ? "Cancelar la subida" : "Subir este vídeo a nuestro canal, a la lista del rival"}
        >
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Youtube className="h-4 w-4" />}
          {estado === "subiendo" ? `Subiendo ${Math.round(progreso * 100)} % · cancelar` : estado === "ficha" ? "Poniendo el enlace en su ficha…" : estado === "preparando" ? "Preparando…" : "Subir a YouTube"}
        </button>
        {subido?.url ? (
          <a href={subido.url} target="_blank" rel="noopener noreferrer" className="text-[11.5px] font-semibold text-[#E2CB94] underline-offset-2 hover:underline">
            En YouTube ↗
          </a>
        ) : subido?.aplazado ? (
          <span className="text-[11px] text-white/45">esperando cuota de YouTube</span>
        ) : null}
      </span>

      {eligiendo && (
        <EligeFicha
          filas={eligiendo.filas}
          equipoInicial={eligiendo.equipo}
          nombre={nombre}
          onCerrar={() => setEligiendo(null)}
          onElige={(ficha) => {
            setEligiendo(null);
            void sube(ficha);
          }}
        />
      )}
    </>
  );
}

/** Cuando el jugador de Opta no casa solo con la hoja: equipo y jugador a mano. */
function EligeFicha({ filas, equipoInicial, nombre, onCerrar, onElige }: { filas: FilaRival[]; equipoInicial: string; nombre: string; onCerrar: () => void; onElige: (f: FichaRival) => void }) {
  const [equipo, setEquipo] = useState(equipoInicial);
  const equipos = equiposDeHoja(filas).sort((a, b) => a.localeCompare(b, "es"));
  const jugadores = equipo ? plantillaDe(equipo, filas) : [];
  return (
    <div className="modal-veil fixed inset-0 z-[95] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Elegir su ficha">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-2xl border border-white/10 bg-[#0B0F14] text-white shadow-2xl sm:rounded-2xl">
        <header className="flex items-start gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-black">¿Cuál es {nombre} en Plantillas rivales?</h3>
            <p className="text-[12px] text-white/55">No casa solo con la hoja. Elige su ficha: de ella salen el dorsal y el nombre del título, y ahí va el enlace.</p>
          </div>
          <button type="button" onClick={onCerrar} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/70" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="px-4 pt-3">
          <select value={equipo} onChange={(e) => setEquipo(e.target.value)} className="min-h-10 w-full rounded-lg border border-white/15 bg-[#0B0F14] px-2 text-sm">
            <option value="">Elige el equipo…</option>
            {equipos.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-4">
          {jugadores.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => onElige(f)} className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-white/10 px-3 text-left text-sm hover:border-[#C8A96B]/60">
                <span className="w-7 text-right tabular-nums text-white/50">{f.dorsal}</span>
                <span className="font-semibold">{f.nombre}</span>
              </button>
            </li>
          ))}
          {equipo && !jugadores.length && <li className="text-[13px] text-white/50">Ese equipo no tiene jugadores en la hoja.</li>}
        </ul>
      </div>
    </div>
  );
}
