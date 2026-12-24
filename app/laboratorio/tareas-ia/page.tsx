"use client";

/**
 * CREADOR DE TAREAS (24/12/2026, segunda versión; sólo el administrador).
 *
 * El analista pidió «algo muy top, no esto tan cutre», con Opus. El recorrido:
 *
 * 1. Se dice qué se quiere trabajar (una frase, el MD, los jugadores de campo,
 *    los porteros y, si se quiere, contra el próximo rival; los chips afinan).
 * 2. El navegador junta el contexto de la casa (registro de tareas, plantilla
 *    con dorsales y focos, modelo de juego, próximo partido) y lo deja como
 *    pedido. El vigía del PC del club lo recoge y lanza Claude Opus con la
 *    suscripción (0 €): tres tareas a la vez, con su progreso real.
 *    Si el PC no lo recoge en 20 s, contesta Gemini y una pastilla lo dice;
 *    el generador propio sólo si tampoco hay Gemini.
 * 3. La elegida se ve con la cámara de la pizarra táctica, animada por fases,
 *    con su ficha UEFA Pro (objetivos, espacio y m²/jugador, series, reglas,
 *    puntuación, progresión, claves por puesto, errores, carga estimada).
 * 4. Conversación: se le pide un cambio, Opus devuelve la tarea cambiada y
 *    una frase de qué y por qué; se puede deshacer.
 * 5. Biblioteca en la base (sólo admin), PDF de dos hojas y «Abrir en la
 *    pizarra táctica» (tablero NUEVO, no pisa ninguno).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookmarkPlus, ChevronDown, ClipboardCopy, FileDown, LayoutDashboard, Send, SlidersHorizontal, Sparkles, Trash2, Undo2, Wand2, Zap } from "lucide-react";
import { toast } from "sonner";

import { AbpHeader, Button } from "@/components/abp/ui";
import { CampoTarea, encuadreDe } from "@/components/laboratorio/tareas/CampoTarea";
import { FichaTarea, HOJA_PDF, HojasPdfTarea } from "@/components/laboratorio/tareas/FichaTarea";
import { VisorTarea } from "@/components/laboratorio/tareas/VisorTarea";
import { Bloque, ESTADO, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useContextoTareas } from "@/hooks/useContextoTareas";
import { avisaTareas, useEncargoTareas, type Progreso, type Resultado, type ViaRespuesta } from "@/hooks/useEncargoTareas";
import { confirmar } from "@/lib/avisos";
import { capturaNodo } from "@/lib/export/captura";
import { GRUPOS_OBJETIVO, type ClaveGrupo } from "@/lib/laboratorio/tareas-ia";
import {
  MDS,
  aDocPizarra,
  filaRegistroPro,
  formatoPro,
  m2PorJugadorPro,
  minutosTexto,
  preparaFases,
  tiempoTotalPro,
  validaTareaPro,
  type MotorPro,
  type ObjetivosPro,
  type TareaPro,
} from "@/lib/laboratorio/tareas-pro";

/** Lo que la pizarra táctica recoge al abrir `?desdeTarea=1`. */
const CLAVE_A_PIZARRA = "rmcf-tarea-a-pizarra";

const NOMBRE_MOTOR: Record<MotorPro, string> = { opus: "Claude Fable 5.2 · PC del club", gemini: "Gemini 2.5 Flash · respaldo", reglas: "Generador propio · último recurso" };
const COLOR_MOTOR: Record<MotorPro, string> = { opus: ORO_CP, gemini: "#60A5FA", reglas: ESTADO.neutro };

type Mensaje = { quien: "yo" | "ia"; texto: string; porque?: string; motor?: MotorPro };
type Guardada = TareaPro & { guardadaEn: string };
type EstadoPc = { vivo: boolean; vistoEn: string | null; equipo: string | null } | null;

const fechaCorta = (iso: string) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "");
const nombreArchivo = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);

/* ------------------------------------------------------------------ */
/*  Progreso                                                           */
/* ------------------------------------------------------------------ */

function PanelProgreso({ p, ahora, aGemini }: { p: Progreso; ahora: number; aGemini: () => void }) {
  const segundos = Math.max(0, Math.round((ahora - p.desde) / 1000));
  const motor = p.via === "gemini" ? "gemini" : p.via === "reglas" ? "reglas" : "opus";
  return (
    <div role="status" aria-live="polite" className="rounded-2xl border border-[#C8A96B]/40 bg-[#C8A96B]/[0.06] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pastilla color={COLOR_MOTOR[motor]} fuerte>
          {p.via === "esperando" ? "Esperando al PC del club" : p.modelo && motor === "opus" ? `${p.modelo} · PC del club` : NOMBRE_MOTOR[motor]}
        </Pastilla>
        <span className="font-mono text-sm tabular-nums text-white/80">
          {p.pct} % · {segundos} s
        </span>
        {p.via !== "gemini" && (
          <button type="button" onClick={aGemini} className="ml-auto rounded-lg border border-white/12 px-2.5 py-1 text-[12px] text-white/65 transition hover:border-white/25 hover:text-white">
            Que conteste Gemini ya
          </button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-[#C8A96B] transition-[width] duration-700" style={{ width: `${Math.max(2, p.pct)}%` }} />
      </div>
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-5">
        {p.etapas.map((e, i) => {
          const hecha = i < p.etapa;
          const ahoraEs = i === p.etapa;
          return (
            <li key={e} className={`flex items-center gap-1.5 text-[12px] ${hecha ? "text-white/80" : ahoraEs ? "font-semibold text-[#E9C46A]" : "text-white/40"}`}>
              <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] ${hecha ? "border-[#C8A96B] bg-[#C8A96B] text-black" : ahoraEs ? "animate-pulse border-[#C8A96B]" : "border-white/20"}`}>{hecha ? "✓" : i + 1}</span>
              <span className="min-w-0 truncate">{e}</span>
            </li>
          );
        })}
      </ol>
      {p.detalle && <p className="mt-2 text-[13px] text-white/70">{p.detalle}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tarjeta de propuesta                                               */
/* ------------------------------------------------------------------ */

function TarjetaPropuesta({ t, i, activa, onElige, fotos }: { t: TareaPro; i: number; activa: boolean; onElige: () => void; fotos: Record<string, string> }) {
  const calc = useMemo(() => preparaFases(t), [t]);
  const encuadre = useMemo(() => encuadreDe(t), [t]);
  return (
    <button
      type="button"
      onClick={onElige}
      aria-pressed={activa}
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border text-left transition ${activa ? "border-[#C8A96B]/80 bg-[#C8A96B]/10 shadow-[0_0_0_1px_rgba(200,169,107,0.4)]" : "border-white/10 bg-white/[0.02] hover:border-white/25"}`}
    >
      <div className="w-full bg-[#123A25]" style={{ aspectRatio: `${encuadre.w} / ${encuadre.h}`, maxHeight: 220 }}>
        <CampoTarea tarea={t} calc={calc} fase={0} t={0} modo="pizarra" encuadre={encuadre} fotos={fotos} nombres={false} className="h-full w-full" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
          {i + 1} · {t.tipo} · {t.fase}
        </span>
        <span className="text-[15px] font-semibold leading-snug text-white">{t.titulo}</span>
        <span className="flex flex-wrap gap-x-1.5 font-mono text-[11px] tabular-nums text-white/70">
          <span>{formatoPro(t)}</span>·<span>{t.espacio.largo}×{t.espacio.ancho} m</span>·<span>{m2PorJugadorPro(t)} m²/j</span>·
          <span>
            {t.series}×{minutosTexto(t.minutos)}
          </span>
          ·<span>int. {t.intensidad}</span>
        </span>
        <span className="line-clamp-3 text-[12.5px] leading-snug text-white/65">{t.objetivoPrincipal}</span>
      </div>
    </button>
  );
}

/* ------------------------------------------------------------------ */

export default function CreadorTareasPage() {
  const router = useRouter();
  const casa = useContextoTareas();
  const { progreso, pide, aGemini } = useEncargoTareas();

  /* Lo pedido */
  const [frase, setFrase] = useState("");
  const [chips, setChips] = useState<Partial<Record<ClaveGrupo, string>>>({});
  const [verChips, setVerChips] = useState(false);
  const [mdElegido, setMd] = useState<string | null>(null);
  const md = mdElegido ?? casa.mdSugerido;
  const [campo, setCampo] = useState(18);
  const [porteros, setPorteros] = useState<"0" | "1" | "2">("2");
  const [usarRival, setUsarRival] = useState(false);
  const [tanda, setTanda] = useState(0);

  /* Lo propuesto y lo elegido */
  const [propuestas, setPropuestas] = useState<TareaPro[]>([]);
  const [viaPropuestas, setViaPropuestas] = useState<ViaRespuesta | null>(null);
  const [aviso, setAviso] = useState("");
  const [tarea, setTarea] = useState<TareaPro | null>(null);
  const [version, setVersion] = useState(0);
  const [historial, setHistorial] = useState<TareaPro[]>([]);
  const [conversacion, setConversacion] = useState<Mensaje[]>([]);
  const [pedido, setPedido] = useState("");
  const [faseVisor, setFaseVisor] = useState(0);

  /* Biblioteca y PC */
  const [biblioteca, setBiblioteca] = useState<Guardada[] | null>(null);
  const [pc, setPc] = useState<EstadoPc>(null);
  const [ahora, setAhora] = useState(0);
  const [pdf, setPdf] = useState<TareaPro | null>(null);
  const hojasRef = useRef<HTMLDivElement>(null);

  const trabajando = progreso !== null;

  /* Estado del PC del club y biblioteca, al entrar. */
  const cargaBiblioteca = useCallback(async () => {
    const r = await fetch("/api/laboratorio/tareas-ia?biblioteca=1", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? ((await r.json()) as { tareas?: Guardada[] }) : null;
    setBiblioteca(d?.tareas ?? []);
  }, []);

  useEffect(() => {
    let vivo = true;
    const miraPc = () =>
      fetch("/api/laboratorio/tareas-ia", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<EstadoPc>) : null))
        .then((d) => vivo && setPc(d))
        .catch(() => undefined);
    void miraPc();
    void fetch("/api/laboratorio/tareas-ia?biblioteca=1", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ tareas?: Guardada[] }>) : null))
      .then((d) => vivo && setBiblioteca(d?.tareas ?? []))
      .catch(() => vivo && setBiblioteca([]));
    const id = setInterval(miraPc, 60_000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, []);

  /* El reloj del panel de progreso (sólo mientras se trabaja). */
  useEffect(() => {
    if (!trabajando) return;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [trabajando]);

  /* ---------------- Proponer ---------------- */
  const proponer = async (otra: boolean) => {
    if (trabajando) return;
    const siguiente = otra ? tanda + 1 : 0;
    const nPorteros = Number(porteros);
    const objetivos: ObjetivosPro = { ...chips, texto: frase.trim() || undefined, md, campo, porteros: nPorteros, rival: usarRival };
    const pedidoTexto = [frase, ...Object.values(chips)].filter(Boolean).join(" ");
    const contexto = casa.contextoPara({ md, campo, porteros: nPorteros, usarRival, pedido: pedidoTexto });
    setAviso("");
    setAhora(Date.now());
    try {
      const { via, resultado, aviso: nota } = await pide({ tipo: "proponer", objetivos, contexto, tanda: siguiente });
      const tareas = (resultado.tareas ?? []).map((t, i) => validaTareaPro(t, via === "opus" ? "opus" : via, `t${siguiente}-${i}`)).filter((t): t is TareaPro => t !== null);
      if (!tareas.length) throw new Error(nota || "No ha llegado ninguna tarea válida");
      const sello = Date.now().toString(36);
      const conId = tareas.map((t, i) => ({ ...t, id: `${sello}-${i}` }));
      setPropuestas(conId);
      setViaPropuestas(via);
      setAviso(nota);
      setTanda(siguiente);
      setTarea(conId[0]);
      setVersion((v) => v + 1);
      setHistorial([]);
      setConversacion([]);
      setFaseVisor(0);
      avisaTareas(true, via === "opus" ? "Claude ha diseñado tres tareas" : "Tres tareas listas", conId.map((t) => t.titulo).join(" · "));
    } catch (error) {
      setAviso(`No se han podido proponer tareas: ${(error as Error).message}`);
      avisaTareas(false, "No han salido las tareas", (error as Error).message);
    }
  };

  const elige = (t: TareaPro) => {
    if (t === tarea) return;
    setTarea(t);
    setVersion((v) => v + 1);
    setHistorial([]);
    setConversacion([]);
    setFaseVisor(0);
    document.getElementById("tarea-elegida")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* ---------------- Conversar ---------------- */
  const aplicaCambio = async () => {
    const texto = pedido.trim();
    if (!texto || trabajando || !tarea) return;
    const antes = tarea;
    setConversacion((c) => [...c, { quien: "yo", texto }]);
    setPedido("");
    setAhora(Date.now());
    try {
      const contexto = casa.contextoPara({ md: antes.md || md, campo, porteros: Number(porteros), usarRival, pedido: texto });
      const { via, resultado, aviso: nota } = await pide({
        tipo: "cambiar",
        tarea: antes,
        pedido: texto,
        conversacion: conversacion.map((m) => ({ quien: m.quien, texto: m.texto })),
        contexto: { ...contexto, ejemplos: contexto.ejemplos.slice(0, 6) },
      });
      const nueva = validaTareaPro((resultado as Resultado).tarea, via === "opus" ? "opus" : via, antes.id);
      const cambiada = nueva && JSON.stringify({ ...nueva, motor: "" }) !== JSON.stringify({ ...antes, motor: "" });
      if (nueva && cambiada) {
        nueva.id = antes.id;
        setHistorial((h) => [...h, antes].slice(-20));
        setTarea(nueva);
        setPropuestas((ps) => ps.map((p) => (p.id === antes.id ? nueva : p)));
        setVersion((v) => v + 1);
      }
      setConversacion((c) => [
        ...c,
        {
          quien: "ia",
          motor: via,
          texto: cambiada ? resultado.cambio || "Hecho." : nota || "No ha cambiado nada: la tarea sigue igual.",
          porque: cambiada ? [resultado.porque, nota].filter(Boolean).join(" ") : undefined,
        },
      ]);
      avisaTareas(Boolean(cambiada), cambiada ? "Tarea cambiada" : "La tarea sigue igual", cambiada ? resultado.cambio || antes.titulo : nota);
    } catch (error) {
      setConversacion((c) => [...c, { quien: "ia", texto: `No se ha podido aplicar: ${(error as Error).message}` }]);
    }
  };

  const deshacer = () => {
    const previa = historial[historial.length - 1];
    if (!previa) return;
    setTarea(previa);
    setPropuestas((ps) => ps.map((p) => (p.id === previa.id ? previa : p)));
    setHistorial((h) => h.slice(0, -1));
    setVersion((v) => v + 1);
    setConversacion((c) => [...c, { quien: "ia", texto: "Deshecho el último cambio." }]);
  };

  /* ---------------- Biblioteca ---------------- */
  const guarda = async () => {
    if (!tarea) return;
    const r = await fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "guardar", tarea }) }).catch(() => null);
    if (r?.ok) {
      toast.success("Guardada en la biblioteca", { description: tarea.titulo });
      void cargaBiblioteca();
    } else toast.error("No se ha podido guardar en la biblioteca");
  };

  const borra = async (g: Guardada) => {
    if (!(await confirmar({ titulo: "¿Borrar la tarea de la biblioteca?", texto: g.titulo, peligro: true }))) return;
    const r = await fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "borrar", id: g.id }) }).catch(() => null);
    if (r?.ok) setBiblioteca((b) => (b ?? []).filter((x) => x.id !== g.id));
    else toast.error("No se ha podido borrar");
  };

  /* ---------------- Exportar ---------------- */
  const copiaFila = async () => {
    if (!tarea) return;
    try {
      await navigator.clipboard.writeText(filaRegistroPro(tarea));
      toast.success("Fila copiada", { description: "Pégala en la hoja de registro o en el editor del microciclo." });
    } catch {
      toast.error("No se ha podido copiar al portapapeles");
    }
  };

  const aPizarra = () => {
    if (!tarea) return;
    try {
      sessionStorage.setItem(CLAVE_A_PIZARRA, JSON.stringify({ nombre: tarea.titulo, doc: aDocPizarra(tarea) }));
      router.push("/pizarra-tactica?desdeTarea=1");
    } catch {
      toast.error("No se ha podido pasar la tarea a la pizarra");
    }
  };

  const exportaPdf = () => {
    if (!tarea || pdf) return;
    setPdf(tarea);
  };

  /* Cuando las hojas están montadas, se capturan y se arma el PDF. */
  useEffect(() => {
    if (!pdf) return;
    let vivo = true;
    const espera = toast.loading("Preparando el PDF…");
    void (async () => {
      try {
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const hojas = Array.from(hojasRef.current?.querySelectorAll<HTMLElement>("[data-hoja-pdf]") ?? []);
        if (!hojas.length) throw new Error("no hay hojas");
        const { jsPDF } = await import("jspdf");
        const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
        const W = doc.internal.pageSize.getWidth();
        const H = doc.internal.pageSize.getHeight();
        for (let i = 0; i < hojas.length; i++) {
          const { dataUrl } = await capturaNodo(hojas[i], { pixelRatio: 2, backgroundColor: "#FFFFFF", width: HOJA_PDF.ancho, height: HOJA_PDF.alto, formato: "jpeg", quality: 0.9 });
          if (i) doc.addPage();
          /* JPEG: en PNG las dos hojas pasaban de 20 MB. */
          doc.addImage(dataUrl, "JPEG", 0, 0, W, H, undefined, "FAST");
        }
        doc.save(`tarea-${nombreArchivo(pdf.titulo)}.pdf`);
        toast.success("PDF descargado", { id: espera });
      } catch (error) {
        toast.error("No se ha podido hacer el PDF", { id: espera, description: (error as Error)?.message });
      } finally {
        if (vivo) setPdf(null);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [pdf]);

  const cambiaChip = (clave: ClaveGrupo, valor: string) => setChips((o) => ({ ...o, [clave]: valor || undefined }));
  const nChips = Object.values(chips).filter(Boolean).length;
  const motorTarea: MotorPro | null = tarea?.motor ?? null;
  const focoMd = MDS.find((m) => m.k === md)?.foco ?? "";

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div id="x-idea-tareas-ia" className="min-w-0 space-y-5 pb-24 pl-4 pr-9 pt-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="Laboratorio · Sólo administrador"
              title="Creador de tareas"
              lead={
                <span className="inline-flex flex-wrap items-center gap-2">
                  <span>
                    {propuestas.length ? `${propuestas.length} tareas · ${md}` : `Tres tareas a medida · ${md}`}
                    {casa.proximo ? ` · ${casa.proximo.rival} en ${casa.proximo.dias} día${casa.proximo.dias === 1 ? "" : "s"}` : ""}
                  </span>
                  <InfoTip etiqueta="Cómo funciona">
                    Las diseña Claude Fable 5.2, el modelo más capaz de Anthropic (Opus 5.6 de respaldo), en el PC del club con la suscripción (0 €), leyendo antes lo de la casa: las tareas reales del registro (sobre todo las del mismo MD y las mejor valoradas), la plantilla con dorsales, puestos y focos individuales, los principios del modelo de juego y el próximo partido. Tarda un par de minutos: se ve el avance real y avisa al acabar. Si el PC no lo recoge en 20 s contesta Gemini 2.5 Flash, y si tampoco, el generador propio; la pastilla dice siempre quién ha hecho lo que se ve. La carga es una estimación por formato, espacio y duración, no un dato de GPS.
                  </InfoTip>
                </span>
              }
              aside={
                pc ? (
                  <Pastilla color={pc.vivo ? ESTADO.bien : ESTADO.mal} titulo={pc.vistoEn ? `Último latido: ${new Date(pc.vistoEn).toLocaleString("es-ES")}` : undefined}>
                    {pc.vivo ? "PC del club atendiendo" : "PC apagado: responde Gemini"}
                  </Pastilla>
                ) : undefined
              }
            />

            {/* 1. Qué trabajar */}
            <Bloque
              titulo="Qué quieres trabajar"
              frase={focoMd ? `${md}: ${focoMd.split(":")[0]}` : "Una frase y el día del microciclo"}
              info={
                <>
                  El MD sale solo del calendario (próximo partido) y fija el perfil de carga: {focoMd || "elige uno"}. Jugadores de campo y porteros son los disponibles: las tareas se diseñan para esa cifra exacta. «Contra el próximo rival» hace que Claude piense en su forma de defender o atacar. Los chips son opcionales y afinan el contenido.
                </>
              }
            >
              <label className="block min-w-0">
                <span className="sr-only">Qué quieres trabajar, en una frase</span>
                <textarea
                  value={frase}
                  rows={2}
                  onChange={(e) => setFrase(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void proponer(false);
                    }
                  }}
                  placeholder="Quiero atacar un bloque bajo, con llegadas de segunda línea…"
                  className="w-full min-w-0 resize-y rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[15px] text-white placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none"
                />
              </label>

              <div className="mt-3 flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3">
                <div className="min-w-0">
                  <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">Día</span>
                  <Segmentos etiqueta="Día del microciclo" pequeño valor={md} onCambia={(v) => setMd(v)} opciones={MDS.map((m) => ({ k: m.k, t: m.t }))} />
                </div>
                <label className="min-w-0">
                  <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">De campo</span>
                  <input
                    type="number"
                    min={4}
                    max={26}
                    value={campo}
                    onChange={(e) => setCampo(Math.max(4, Math.min(26, Number(e.target.value) || 4)))}
                    className="h-9 w-20 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-center font-mono text-sm tabular-nums text-white focus:border-[#C8A96B]/60 focus:outline-none"
                  />
                </label>
                <div className="min-w-0">
                  <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">Porteros</span>
                  <Segmentos etiqueta="Porteros" pequeño valor={porteros} onCambia={setPorteros} opciones={[{ k: "0", t: "0" }, { k: "1", t: "1" }, { k: "2", t: "2" }]} />
                </div>
                {casa.proximo && (
                  <button
                    type="button"
                    aria-pressed={usarRival}
                    onClick={() => setUsarRival((u) => !u)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-semibold transition ${usarRival ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-[#E9C46A]" : "border-white/12 text-white/60 hover:text-white"}`}
                  >
                    Contra {casa.proximo.rival}
                  </button>
                )}
                <button type="button" onClick={() => setVerChips((v) => !v)} aria-expanded={verChips} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-3 text-[12.5px] text-white/65 transition hover:text-white">
                  <SlidersHorizontal size={14} aria-hidden /> Afinar{nChips ? ` (${nChips})` : ""} <ChevronDown size={13} className={verChips ? "rotate-180" : ""} aria-hidden />
                </button>
              </div>

              {verChips && (
                <div className="mt-3 grid min-w-0 gap-x-5 gap-y-2.5 lg:grid-cols-2">
                  {GRUPOS_OBJETIVO.map((g) => (
                    <div key={g.clave} className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                      <span className="w-28 shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">{g.nombre}</span>
                      <div className="min-w-0">
                        <Segmentos<string> etiqueta={g.nombre} pequeño valor={chips[g.clave] ?? ""} onCambia={(v) => cambiaChip(g.clave, v)} opciones={[{ k: "", t: "Libre" }, ...g.opciones.map((o) => ({ k: o.k, t: o.t }))]} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button tone="primary" icon={Sparkles} onClick={() => void proponer(false)} disabled={trabajando || casa.cargando}>
                  {casa.cargando ? "Leyendo la casa…" : "Diseñar 3 tareas"}
                </Button>
                {propuestas.length > 0 && (
                  <Button icon={Wand2} onClick={() => void proponer(true)} disabled={trabajando} title="Otras tres para lo mismo">
                    Otras tres
                  </Button>
                )}
                <span className="text-[12px] text-white/50">
                  {casa.cargando
                    ? "Cargando registro, plantilla y modelo de juego…"
                    : `Contexto: ${casa.cuentas.registro.toLocaleString("es-ES")} tareas del registro · ${casa.cuentas.plantilla} jugadores · ${casa.cuentas.modelo} principios`}
                </span>
              </div>
            </Bloque>

            {progreso && <PanelProgreso p={progreso} ahora={Math.max(ahora, progreso.desde)} aGemini={aGemini} />}
            {aviso && !progreso && <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/70">{aviso}</p>}

            {/* 2. Las tres propuestas */}
            {propuestas.length > 0 && viaPropuestas && (
              <Bloque
                titulo="Tres propuestas"
                frase={propuestas.map((p) => formatoPro(p)).join(" · ")}
                info="Tres caminos distintos para lo mismo: de menor complejidad, la situación de juego y la de mayor transferencia al partido. El campo enseña la primera fase; al elegir una se ve entera abajo."
                accion={<Pastilla color={COLOR_MOTOR[viaPropuestas === "opus" ? "opus" : viaPropuestas]}>{NOMBRE_MOTOR[viaPropuestas === "opus" ? "opus" : viaPropuestas]}</Pastilla>}
              >
                <div className="grid min-w-0 gap-3 md:grid-cols-3">
                  {propuestas.map((p, i) => (
                    <TarjetaPropuesta key={p.id} t={p} i={i} activa={p.id === tarea?.id} onElige={() => elige(p)} fotos={casa.fotos} />
                  ))}
                </div>
              </Bloque>
            )}

            {/* 3. La tarea elegida */}
            {tarea ? (
              <div id="tarea-elegida" className="scroll-mt-28">
                <Bloque
                  titulo={tarea.titulo}
                  frase={`${formatoPro(tarea)} · ${tarea.espacio.largo}×${tarea.espacio.ancho} m · ${tarea.series}×${minutosTexto(tarea.minutos)} · ${minutosTexto(tiempoTotalPro(tarea))} en total`}
                  info="Medidas en metros sobre un campo de 105 × 68; el equipo blanco ataca hacia la derecha. m²/jugador = largo × ancho entre los jugadores de campo (sin porteros). Tiempo total = series × minutos + pausas. La animación es orientativa: enseña la intención de cada fase."
                  accion={motorTarea ? <Pastilla color={COLOR_MOTOR[motorTarea]}>{NOMBRE_MOTOR[motorTarea]}</Pastilla> : undefined}
                >
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Button tone="primary" icon={LayoutDashboard} onClick={aPizarra}>
                      Abrir en la pizarra táctica
                    </Button>
                    <Button icon={BookmarkPlus} onClick={() => void guarda()}>
                      Guardar en la biblioteca
                    </Button>
                    <Button icon={FileDown} onClick={exportaPdf} disabled={pdf !== null}>
                      {pdf ? "Haciendo el PDF…" : "PDF"}
                    </Button>
                    <Button icon={ClipboardCopy} onClick={() => void copiaFila()} title="Fila con las columnas del registro del microciclo">
                      Fila del registro
                    </Button>
                  </div>

                  <div className="grid min-w-0 gap-4 xl:grid-cols-12">
                    <div className="min-w-0 xl:col-span-8">
                      <VisorTarea key={`${tarea.id}-${version}-${faseVisor}`} tarea={tarea} fotos={casa.fotos} faseInicial={faseVisor} />
                    </div>

                    {/* 4. Conversar con la tarea */}
                    <div className="flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-3 xl:col-span-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Habla con la tarea</h4>
                        <InfoTip etiqueta="Qué se puede pedir">
                          Cualquier cosa en palabras: «que los centrales salgan con balón», «hazla más corta para MD-1», «añade un comodín interno», «mete una regla para que los laterales lleguen al área». Claude devuelve la tarea cambiada (ficha, campo y fases) y una frase de qué ha cambiado y por qué. Deshacer vuelve a la versión anterior (hasta 20).
                        </InfoTip>
                        <div className="ml-auto">
                          <Button icon={Undo2} onClick={deshacer} disabled={!historial.length || trabajando}>
                            Deshacer{historial.length ? ` (${historial.length})` : ""}
                          </Button>
                        </div>
                      </div>
                      <ul className="mt-3 max-h-[420px] min-h-[80px] flex-1 space-y-2 overflow-y-auto pr-1">
                        {conversacion.length === 0 && <li className="text-[13px] text-white/50">Pide un cambio y la tarea se rehace entera.</li>}
                        {conversacion.map((m, i) => (
                          <li key={i} className={`flex ${m.quien === "yo" ? "justify-end" : "justify-start"}`}>
                            <div className={`max-w-[90%] rounded-xl px-3 py-2 text-[13px] leading-snug ${m.quien === "yo" ? "bg-[#C8A96B]/15 text-white" : "border border-white/10 bg-white/[0.04] text-white/90"}`}>
                              {m.motor && (
                                <span className="mb-0.5 block font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: COLOR_MOTOR[m.motor] }}>
                                  {m.motor === "opus" ? "Claude" : m.motor === "gemini" ? "Gemini" : "Generador"}
                                </span>
                              )}
                              {m.texto}
                              {m.porque && <span className="mt-1 block text-[12px] text-white/60">{m.porque}</span>}
                            </div>
                          </li>
                        ))}
                      </ul>
                      <form
                        className="mt-3 flex min-w-0 gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void aplicaCambio();
                        }}
                      >
                        <input
                          value={pedido}
                          onChange={(e) => setPedido(e.target.value)}
                          placeholder="Que los laterales lleguen al área…"
                          aria-label="Cambio que quieres en la tarea"
                          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none"
                        />
                        <Button type="submit" icon={Send} disabled={!pedido.trim() || trabajando} aria-label="Aplicar el cambio">
                          {progreso?.tipo === "cambiar" ? "…" : "Aplicar"}
                        </Button>
                      </form>
                    </div>
                  </div>

                  <div className="mt-5">
                    <FichaTarea
                      tarea={tarea}
                      fotos={casa.fotos}
                      alElegirFase={(n) => {
                        setFaseVisor(n);
                        document.getElementById("tarea-elegida")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                    />
                  </div>
                </Bloque>
              </div>
            ) : (
              !progreso && (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-10 text-center">
                  <Zap size={22} className="text-[#C8A96B]" aria-hidden />
                  <p className="text-[15px] font-semibold text-white">Escribe qué quieres trabajar y pulsa «Diseñar 3 tareas»</p>
                  <p className="max-w-xl text-[13px] text-white/60">
                    Cada tarea sale con su ficha completa (objetivos, espacio, series, reglas, puntuación, progresión, claves por puesto, carga estimada) y animada por fases en el campo. También puedes abrir una de tu biblioteca.
                  </p>
                </div>
              )
            )}

            {/* 5. Biblioteca */}
            <Bloque
              titulo="Biblioteca"
              frase={biblioteca === null ? "Cargando…" : biblioteca.length ? `${biblioteca.length} tarea${biblioteca.length > 1 ? "s" : ""} guardada${biblioteca.length > 1 ? "s" : ""}` : "Aún no hay tareas guardadas"}
              info="Se guardan en la base de la plataforma (sólo las ve el administrador), hasta 150. Para llevar una al microciclo: «Fila del registro» y pegarla en la hoja o en el editor del microciclo."
              accion={
                <Link href="/laboratorio/microciclo" className="text-[12px] text-white/60 underline-offset-2 hover:text-white hover:underline">
                  Editor del microciclo
                </Link>
              }
            >
              {biblioteca && biblioteca.length > 0 && (
                <ul className="grid min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {biblioteca.map((g) => (
                    <li key={g.id} className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => elige(g)} title="Abrir esta tarea">
                        <span className="block truncate text-sm font-semibold text-white">{g.titulo}</span>
                        <span className="block truncate font-mono text-[11px] tabular-nums text-white/55">
                          {g.md ? `${g.md} · ` : ""}
                          {formatoPro(g)} · {g.espacio.largo}×{g.espacio.ancho} m · {g.series}×{minutosTexto(g.minutos)} · {fechaCorta(g.guardadaEn)}
                        </span>
                      </button>
                      <button type="button" onClick={() => void borra(g)} aria-label={`Borrar ${g.titulo}`} className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Bloque>
          </div>
        </section>
      </div>
      {pdf && <HojasPdfTarea ref={hojasRef} tarea={pdf} fotos={casa.fotos} />}
    </main>
  );
}
