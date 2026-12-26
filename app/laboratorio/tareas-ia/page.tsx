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
 *
 * 25/12/2026, tercera vuelta («mucho mejor aún, top top», con el asistente
 * del Athletic de referencia):
 * - Pedidos rápidos por momento del juego, micrófono, comodines internos y
 *   exteriores y medidas fijadas (vacío = las decide la IA).
 * - Contexto con datos: disponibles según el estado de la plantilla (los
 *   lesionados, primer equipo, selección y sancionados no entran) y el
 *   scouting del próximo rival de la hoja RIVALES, que se activa solo en la
 *   semana del partido.
 * - Claude piensa primero TRES CAMINOS distintos (con diagnóstico y «Por
 *   qué»), que se ven al momento como tarjetas, y luego diseña cada tarea
 *   sabiendo cuáles son las otras dos.
 * - Tarjetas «PROPUESTA n» con el campo animado al pasar el ratón, resumen y
 *   «Por qué»; ajustes en un toque (jugadores, espacio, tiempo, intensidad,
 *   condicionantes); chips de fases bajo el campo.
 * - Exportar: PDF, compartir el PDF (WhatsApp/correo desde el móvil) y la
 *   tarea en texto para pegar.
 *
 * 26/12/2026, cuarta vuelta (con el Excel de contenidos semanales ya en el
 * registro): aprende de la casa y encaja en la semana.
 * - El MD sale del microciclo de HOY (borrador del editor o la hoja) antes
 *   que del calendario, y se ve lo ya planeado hoy y el objetivo del día
 *   (m²/j, intensidad y la duración real de una tarea en la casa).
 * - Al escribir el pedido, «Ya lo habéis trabajado»: tareas del registro que
 *   casan, al momento y sin IA, con enlace a su microciclo.
 * - Claude y Gemini reciben el perfil del MD de la casa (tipos con su
 *   duración, formatos, contenidos), los tipos con su nombre de la hoja y lo
 *   planeado hoy. Cada propuesta dice si encaja en el día (y si choca con lo
 *   de hoy) y «como la del 23/11» si hay una parecida en el registro.
 * - «Añadir al microciclo de hoy»: la deja como borrador para el editor del
 *   microciclo (nunca escribe en la hoja); «Encájala en el día» la ajusta en
 *   un toque.
 * - Ficha con «Qué corregir» (3 consignas), variantes por número y portero;
 *   la tarea en UNA hoja vertical en PNG o PDF.
 * - Biblioteca con favoritas, etiquetas, buscador, filtro por fase y las
 *   propuestas anteriores.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookmarkPlus, CalendarPlus, ChevronDown, ClipboardCopy, FileDown, FileImage, LayoutDashboard, MessageSquareText, Send, Share2, SlidersHorizontal, Sparkles, Undo2, Wand2, Zap } from "lucide-react";
import { toast } from "sonner";

import { AbpHeader, Button } from "@/components/abp/ui";
import { BibliotecaTareas, etiquetasSolas, type Anterior, type Guardada } from "@/components/laboratorio/tareas/Biblioteca";
import { ComoLaDel, DelRegistro, PanelHoy, PastillasEncaje } from "@/components/laboratorio/tareas/Casa";
import { FichaTarea, HOJA_PDF, HOJA_UNICA, HojaUnicaTarea, HojasPdfTarea } from "@/components/laboratorio/tareas/FichaTarea";
import { AJUSTES_RAPIDOS, BotonDictado, PEDIDOS_RAPIDOS, TarjetaCamino, TarjetaPropuesta } from "@/components/laboratorio/tareas/Propuestas";
import { VisorTarea } from "@/components/laboratorio/tareas/VisorTarea";
import { MisPedidos, type PedidoRemoto } from "@/components/laboratorio/tareas/MisPedidos";
import { Bloque, Desplegable, ESTADO, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useContextoTareas } from "@/hooks/useContextoTareas";
import { avisaTareas, useEncargoTareas, type Progreso, type Resultado, type ViaRespuesta } from "@/hooks/useEncargoTareas";
import { confirmar } from "@/lib/avisos";
import { capturaNodo } from "@/lib/export/captura";
import { descargaDataUrl } from "@/lib/export/lienzos";
import { fechaCortaCasa, guardaPendientesMicro, leePendientesMicro, nivelDeEncaje, pedidoParaEncajar, tareaAlMicro } from "@/lib/laboratorio/tareas-casa";
import { GRUPOS_OBJETIVO, type ClaveGrupo } from "@/lib/laboratorio/tareas-ia";
import {
  MDS,
  aDocPizarra,
  filaRegistroPro,
  formatoPro,
  minutosTexto,
  textoParaCompartir,
  tiempoTotalPro,
  validaTareaPro,
  type MotorPro,
  type ObjetivosPro,
  type PlanPropuesta,
  type TareaPro,
} from "@/lib/laboratorio/tareas-pro";

/** Lo que la pizarra táctica recoge al abrir `?desdeTarea=1`. */
const CLAVE_A_PIZARRA = "rmcf-tarea-a-pizarra";

const NOMBRE_MOTOR: Record<MotorPro, string> = { opus: "Claude Fable 5.2 · PC del club", gemini: "Gemini 2.5 Flash · respaldo", reglas: "Generador propio · último recurso" };
const COLOR_MOTOR: Record<MotorPro, string> = { opus: ORO_CP, gemini: "#60A5FA", reglas: ESTADO.neutro };

type Mensaje = { quien: "yo" | "ia"; texto: string; porque?: string; motor?: MotorPro };
type EstadoPc = { vivo: boolean; vistoEn: string | null; equipo: string | null } | null;
/** Dos hojas apaisadas (descargar o compartir) o UNA hoja vertical (PDF o PNG). */
type ModoExporta = "descargar" | "compartir" | "hoja-pdf" | "hoja-png";
const post = (cuerpo: Record<string, unknown>) => fetch("/api/laboratorio/tareas-ia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);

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
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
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
  /* De campo y porteros: si no se tocan, los disponibles según la plantilla. */
  const [campoElegido, setCampo] = useState<number | null>(null);
  const campo = campoElegido ?? (casa.disponibles?.campo ? Math.max(4, Math.min(26, casa.disponibles.campo)) : 18);
  const [porterosElegidos, setPorteros] = useState<"0" | "1" | "2" | null>(null);
  /* 26/12/2026 («tarda demasiado»): rápido = Fable piensa los caminos y Sonnet redacta (~1,5 min); elaborada = todo Fable (~3 min). */
  const [calidad, setCalidad] = useState<"rapida" | "elaborada">("rapida");
  const porteros: "0" | "1" | "2" = porterosElegidos ?? (casa.disponibles ? (String(Math.min(2, casa.disponibles.porteros)) as "0" | "1" | "2") : "2");
  /* Contra el próximo rival: solo en su semana (≤ 5 días) si no se toca. */
  const [usarRivalElegido, setUsarRival] = useState<boolean | null>(null);
  const usarRival = usarRivalElegido ?? (!!casa.proximo && casa.proximo.dias <= 5 && !!casa.rival);
  const [comInt, setComInt] = useState(0);
  const [comExt, setComExt] = useState(0);
  const [largo, setLargo] = useState("");
  const [ancho, setAncho] = useState("");
  const [tanda, setTanda] = useState(0);
  const [plan, setPlan] = useState<PlanPropuesta | null>(null);

  /* Lo propuesto y lo elegido */
  const [propuestas, setPropuestas] = useState<TareaPro[]>([]);
  const [viaPropuestas, setViaPropuestas] = useState<ViaRespuesta | null>(null);
  /* Tus pedidos desde cualquier aparato (26/12/2026). */
  const [pedidoAbierto, setPedidoAbierto] = useState<string | null>(null);
  const [refrescoPedidos, setRefrescoPedidos] = useState(0);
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
  const [anteriores, setAnteriores] = useState<Anterior[] | null>(null);
  const [pdf, setPdf] = useState<{ tarea: TareaPro; modo: ModoExporta } | null>(null);
  const hojasRef = useRef<HTMLDivElement>(null);

  const trabajando = progreso !== null;

  /* La tarea que se ve ahora, para no pisarla con un cambio que llega tarde (25/12/2026). */
  const tareaRef = useRef<TareaPro | null>(tarea);
  useEffect(() => {
    tareaRef.current = tarea;
  }, [tarea]);

  /* Las tareas que ya han salido, validadas una vez por cada cambio de parciales (no en cada segundo del reloj). */
  const parciales = progreso?.parciales;
  const parcialesValidas = useMemo(() => [0, 1, 2].map((i) => (parciales ? validaTareaPro(parciales[i], "opus", `parcial-${i}`) : null)), [parciales]);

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
    const objetivos: ObjetivosPro = {
      ...chips,
      texto: frase.trim() || undefined,
      md,
      campo,
      porteros: nPorteros,
      rival: usarRival,
      ...(comInt ? { comodinesInt: comInt } : {}),
      ...(comExt ? { comodinesExt: comExt } : {}),
      ...(Number(largo) >= 6 ? { largo: Math.min(105, Math.round(Number(largo))) } : {}),
      ...(Number(ancho) >= 6 ? { ancho: Math.min(68, Math.round(Number(ancho))) } : {}),
    };
    const pedidoTexto = [frase, ...Object.values(chips)].filter(Boolean).join(" ");
    const contexto = casa.contextoPara({ md, campo, porteros: nPorteros, usarRival, pedido: pedidoTexto });
    setAviso("");
    setAhora(Date.now());
    try {
      const { via, resultado, aviso: nota } = await pide({ tipo: "proponer", objetivos, contexto, tanda: siguiente, calidad });
      const tareas = (resultado.tareas ?? []).map((t, i) => validaTareaPro(t, via === "opus" ? "opus" : via, `t${siguiente}-${i}`)).filter((t): t is TareaPro => t !== null);
      if (!tareas.length) throw new Error(nota || "No ha llegado ninguna tarea válida");
      const sello = Date.now().toString(36);
      const conId = tareas.map((t, i) => ({ ...t, id: `${sello}-${i}` }));
      setPropuestas(conId);
      setPlan(resultado.plan ?? null);
      setViaPropuestas(via);
      setAviso(nota);
      setTanda(siguiente);
      setTarea(conId[0]);
      setVersion((v) => v + 1);
      setHistorial([]);
      setConversacion([]);
      setFaseVisor(0);
      avisaTareas(true, via === "opus" ? "Claude ha diseñado tres tareas" : "Tres tareas listas", conId.map((t) => t.titulo).join(" · "));
      /* Se apuntan en «Propuestas anteriores» (sin esperar). */
      const pedidoCorto = pedidoTexto.slice(0, 200);
      void post({ accion: "historial", tareas: conId, pedido: pedidoCorto });
      setPedidoAbierto(null);
      setRefrescoPedidos((n) => n + 1);
      setAnteriores((a) => (a ? [...conId.map((t) => ({ ...t, propuestaEn: new Date().toISOString(), pedido: pedidoCorto })), ...a].slice(0, 36) : a));
    } catch (error) {
      setAviso(`No se han podido proponer tareas: ${(error as Error).message}`);
      avisaTareas(false, "No han salido las tareas", (error as Error).message);
    }
  };

  /* Abrir un pedido hecho (quizá en otro aparato): sus tres tareas o la tarea cambiada. */
  const abrePedido = (p: PedidoRemoto) => {
    if (trabajando) {
      toast("Espera a que termine", { description: "Cuando acabe lo que está en marcha podrás abrir otro pedido." });
      return;
    }
    if (p.accion === "cambiar") {
      const t = validaTareaPro(p.resultado?.tarea, "opus", `pedido-${p.id}`);
      if (!t) return void toast.error("Ese cambio no trae una tarea válida");
      setTarea(t);
    } else {
      const tareas = (p.resultado?.tareas ?? []).map((t, i) => validaTareaPro(t, "opus", `${p.id}-${i}`)).filter((t): t is TareaPro => t !== null);
      if (!tareas.length) return void toast.error("Ese pedido no trae tareas válidas");
      setPropuestas(tareas);
      setPlan((p.resultado?.plan as PlanPropuesta | undefined) ?? null);
      setViaPropuestas("opus");
      setTarea(tareas[0]);
    }
    setPedidoAbierto(p.id);
    setVersion((v) => v + 1);
    setHistorial([]);
    setConversacion([]);
    setFaseVisor(0);
    setAviso("");
  };

  const elige = (t: TareaPro) => {
    if (t === tarea) return;
    if (trabajando) {
      toast("Espera a que termine", { description: "Cuando acabe el cambio en curso podrás elegir otra tarea." });
      return;
    }
    setTarea(t);
    setVersion((v) => v + 1);
    setHistorial([]);
    setConversacion([]);
    setFaseVisor(0);
    document.getElementById("tarea-elegida")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* ---------------- Conversar ---------------- */
  const aplicaCambio = async (rapido?: string) => {
    const texto = (rapido ?? pedido).trim();
    if (!texto || trabajando || !tarea) return;
    const antes = tarea;
    setConversacion((c) => [...c, { quien: "yo", texto }]);
    if (!rapido) setPedido("");
    setAhora(Date.now());
    try {
      const contexto = casa.contextoPara({ md: antes.md || md, campo, porteros: Number(porteros), usarRival, pedido: texto });
      const { via, resultado, aviso: nota } = await pide({
        tipo: "cambiar",
        tarea: antes,
        pedido: texto,
        conversacion: conversacion.map((m) => ({ quien: m.quien, texto: m.texto })),
        contexto: { ...contexto, ejemplos: contexto.ejemplos.slice(0, 6) },
        calidad,
      });
      const nueva = validaTareaPro((resultado as Resultado).tarea, via === "opus" ? "opus" : via, antes.id);
      const cambiada = nueva && JSON.stringify({ ...nueva, motor: "" }) !== JSON.stringify({ ...antes, motor: "" });
      if (nueva && cambiada) {
        nueva.id = antes.id;
        setPropuestas((ps) => ps.map((p) => (p.id === antes.id ? nueva : p)));
        /* Sólo se pinta si sigue a la vista la tarea que se pidió cambiar. */
        if (tareaRef.current?.id === antes.id) {
          setHistorial((h) => [...h, antes].slice(-20));
          setTarea(nueva);
          setVersion((v) => v + 1);
        }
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
  const guarda = async (t: TareaPro | null = tarea) => {
    if (!t) return;
    const r = await post({ accion: "guardar", tarea: t });
    if (r?.ok) {
      toast.success("Guardada en la biblioteca", { description: `${t.titulo} · ${etiquetasSolas(t).slice(0, 2).join(" · ")}` });
      void cargaBiblioteca();
    } else toast.error("No se ha podido guardar en la biblioteca");
  };

  /* Favorita o etiquetas: se pinta ya y, si la base no lo guarda, se vuelve atrás. */
  const marca = async (g: Guardada, cambio: { favorita?: boolean; etiquetas?: string[] }) => {
    setBiblioteca((b) => (b ?? []).map((x) => (x.id === g.id ? { ...x, ...cambio } : x)));
    const r = await post({ accion: "marcar", id: g.id, ...cambio });
    if (!r?.ok) {
      setBiblioteca((b) => (b ?? []).map((x) => (x.id === g.id ? g : x)));
      toast.error("No se ha podido guardar el cambio en la biblioteca");
    }
  };

  const cargaAnteriores = async () => {
    const r = await fetch("/api/laboratorio/tareas-ia?historial=1", { cache: "no-store" }).catch(() => null);
    const d = r?.ok ? ((await r.json()) as { tareas?: Anterior[] }) : null;
    setAnteriores(d?.tareas ?? []);
  };

  /* ---------------- Al microciclo de hoy (borrador, nunca la hoja) ---------------- */
  const alMicro = async () => {
    if (!tarea) return;
    const hoyIso = new Date().toLocaleDateString("sv-SE");
    const lista = leePendientesMicro();
    if (lista.some((x) => x.id === tarea.id && x.fecha === hoyIso)) {
      toast("Ya está mandada al microciclo de hoy", { description: "Se añade al abrir el editor del microciclo." });
      return;
    }
    const mdTarea = tarea.md || md;
    const enc = casa.encaje(tarea, mdTarea);
    if (nivelDeEncaje(enc) === "choca" && !(await confirmar({ titulo: "Choca con el día", texto: enc.filter((x) => x.nivel === "choca").map((x) => x.texto).join(" · "), aceptar: "Añadir igualmente" }))) return;
    guardaPendientesMicro([...lista, { id: tarea.id, fecha: hoyIso, md: casa.hoy?.md ?? mdTarea, titulo: tarea.titulo, creadaEn: new Date().toISOString(), tarea: tareaAlMicro(tarea) }]);
    casa.releeHoy();
    const href = casa.hoy?.fuente === "hoja" && casa.hoy.micro ? `/laboratorio/microciclo?micro=${casa.hoy.micro}` : "/laboratorio/microciclo";
    toast.success("Añadida al microciclo de hoy, como borrador", {
      description: "Entra en el día de hoy al abrir el editor; a la hoja sólo pasa con «Escribir en la hoja».",
      action: { label: "Abrir el editor", onClick: () => router.push(href) },
    });
  };

  const borra = async (g: Guardada) => {
    if (!(await confirmar({ titulo: "¿Borrar la tarea de la biblioteca?", texto: g.titulo, peligro: true }))) return;
    const r = await post({ accion: "borrar", id: g.id });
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

  const exportaPdf = (modo: ModoExporta = "descargar") => {
    if (!tarea || pdf) return;
    setPdf({ tarea, modo });
  };

  const copiaTexto = async () => {
    if (!tarea) return;
    try {
      await navigator.clipboard.writeText(textoParaCompartir(tarea));
      toast.success("Tarea copiada en texto", { description: "Lista para pegar en WhatsApp o en un correo." });
    } catch {
      toast.error("No se ha podido copiar al portapapeles");
    }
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
        /* 26/12/2026: UNA hoja vertical, en PNG o en PDF. */
        if (pdf.modo === "hoja-png" || pdf.modo === "hoja-pdf") {
          const png = pdf.modo === "hoja-png";
          const { dataUrl } = await capturaNodo(hojas[0], { pixelRatio: 2, backgroundColor: "#FFFFFF", width: HOJA_UNICA.ancho, height: HOJA_UNICA.alto, formato: png ? "png" : "jpeg", quality: 0.92 });
          const base = `tarea-${nombreArchivo(pdf.tarea.titulo)}`;
          if (png) await descargaDataUrl(dataUrl, `${base}.png`);
          else {
            const { jsPDF } = await import("jspdf");
            const doc1 = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
            doc1.addImage(dataUrl, "JPEG", 0, 0, doc1.internal.pageSize.getWidth(), doc1.internal.pageSize.getHeight(), undefined, "FAST");
            doc1.save(`${base}-1-hoja.pdf`);
          }
          toast.success(png ? "Imagen descargada" : "PDF de una hoja descargado", { id: espera });
          return;
        }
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
        const nombre = `tarea-${nombreArchivo(pdf.tarea.titulo)}.pdf`;
        /* Compartir (móvil: WhatsApp, correo…): si el navegador no puede o ya no deja (el gesto caducó mientras se hacía), se descarga. */
        if (pdf.modo === "compartir") {
          const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
          const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
          if (nav.canShare?.({ files: [archivo] })) {
            try {
              await nav.share({ files: [archivo], title: pdf.tarea.titulo, text: pdf.tarea.porque || pdf.tarea.objetivoPrincipal });
              toast.success("PDF compartido", { id: espera });
              return;
            } catch (e) {
              if ((e as Error)?.name === "AbortError") {
                toast.dismiss(espera);
                return;
              }
            }
          }
        }
        doc.save(nombre);
        toast.success(pdf.modo === "compartir" ? "Este navegador no comparte archivos: PDF descargado" : "PDF descargado", { id: espera });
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
  /* De dónde sale el MD (26/12/2026): el microciclo de hoy manda sobre el calendario. */
  const fuenteMd =
    mdElegido && mdElegido !== casa.mdSugerido
      ? "elegido a mano"
      : casa.hoy && casa.hoy.md === md
        ? `según el microciclo${casa.hoy.fuente === "microciclo" ? " (borrador de este aparato)" : " (hoja)"}${casa.hoy.rival ? ` · ${casa.hoy.rival}` : ""}`
        : casa.proximo
          ? `por el calendario: ${casa.proximo.rival} en ${casa.proximo.dias} día${casa.proximo.dias === 1 ? "" : "s"}`
          : "sin partido a la vista";
  const { delRegistro: buscaRegistro, encaje: encajeDe, parecidas: parecidasDe } = casa;
  const delRegistro = useMemo(() => (frase.trim().length >= 4 ? buscaRegistro(frase, md) : []), [buscaRegistro, frase, md]);
  const mdTarea = tarea ? tarea.md || md : md;
  const encajeTarea = useMemo(() => (tarea ? encajeDe(tarea, tarea.md || md) : []), [encajeDe, tarea, md]);
  const parecidaTarea = useMemo(() => (tarea ? parecidasDe(tarea)[0] : undefined), [parecidasDe, tarea]);
  /* Encaje y parecida de cada propuesta, una vez por tanda (no en cada segundo del reloj). */
  const extrasPropuestas = useMemo(() => propuestas.map((t) => ({ encaje: encajeDe(t, t.md || md), parecida: parecidasDe(t)[0] })), [propuestas, encajeDe, parecidasDe, md]);
  const pedidoEncaje = tarea ? pedidoParaEncajar(tarea, mdTarea, encajeTarea, casa.perfiles[mdTarea]) : "";
  /* Para «Partir de ésta»: lo del registro se suma al pedido. */
  const partirDe = (x: { tipo: string; formato: string; contenido: string; secundario: string; fecha: string }) =>
    setFrase((f) => `${f.trim() ? `${f.trim()}. ` : ""}Partiendo de la del ${fechaCortaCasa(x.fecha)}: ${x.tipo}${x.formato ? ` ${x.formato}` : ""}, ${[x.contenido, x.secundario].filter(Boolean).join(" / ")}`.slice(0, 380));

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
                    Las diseña Claude Fable 5.2, el modelo más capaz de Anthropic (Opus 5.6 de respaldo), en el PC del club con la suscripción (0 €), leyendo antes lo de la casa: las tareas reales del registro (sobre todo las del mismo MD y las mejor valoradas), la plantilla con dorsales, puestos y focos individuales, los principios del modelo de juego y el próximo partido. En «Rápida» (por defecto) Fable piensa los tres caminos y Claude Sonnet 5.6 redacta las fichas: ~1,5 min; «Más elaborada» lo hace todo con Fable, con fichas algo más ricas: ~3 min. Se ve el avance real y cada tarea aparece en cuanto está; avisa al acabar. Si el PC no lo recoge en 20 s contesta Gemini 2.5 Flash, y si tampoco, el generador propio; la pastilla dice siempre quién ha hecho lo que se ve. La carga es una estimación por formato, espacio y duración, no un dato de GPS.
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
                  El MD sale del microciclo de hoy (el borrador del editor en este aparato o la hoja de registro) y, si no hay, del calendario (próximo partido); fija el perfil de carga: {focoMd || "elige uno"}. Claude recibe además cómo trabaja la casa ese día (duración de una tarea por tipo, formatos y contenidos del registro) y lo ya planeado hoy, para no repetirlo. Jugadores de campo y porteros son los disponibles: las tareas se diseñan para esa cifra exacta. «Contra el próximo rival» hace que Claude piense en su forma de defender o atacar. Los chips son opcionales y afinan el contenido.
                </>
              }
            >
              <div className="mb-3 flex min-w-0 flex-col gap-2">
                {PEDIDOS_RAPIDOS.map((g) => (
                  <div key={g.momento} className="flex min-w-0 items-center gap-2">
                    <span className="w-24 shrink-0 font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.12em] text-white/55 sm:w-36">{g.momento}</span>
                    <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
                      {g.frases.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFrase(f)}
                          aria-pressed={frase === f}
                          className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[12px] transition ${frase === f ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 font-semibold text-[#E9C46A]" : "border-white/12 text-white/70 hover:border-white/25 hover:text-white"}`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex min-w-0 items-start gap-2">
              <label className="block min-w-0 flex-1">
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
              <BotonDictado etiqueta="Dictar qué quieres trabajar" alTexto={(t) => setFrase(t)} />
              </div>
              <DelRegistro lista={delRegistro} onUsar={partirDe} />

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
                    title={casa.disponibles ? `Disponibles hoy según la plantilla: ${casa.disponibles.campo} de campo y ${casa.disponibles.porteros} porteros` : undefined}
                    className="h-9 w-20 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-center font-mono text-sm tabular-nums text-white focus:border-[#C8A96B]/60 focus:outline-none"
                  />
                </label>
                <div className="min-w-0">
                  <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">Porteros</span>
                  <Segmentos etiqueta="Porteros" pequeño valor={porteros} onCambia={setPorteros} opciones={[{ k: "0", t: "0" }, { k: "1", t: "1" }, { k: "2", t: "2" }]} />
                </div>
                {(
                  [
                    ["Com. int.", comInt, setComInt, "Comodines internos: juegan dentro con el que tiene el balón"],
                    ["Com. ext.", comExt, setComExt, "Comodines exteriores: por fuera, en bandas o fondos"],
                  ] as const
                ).map(([t, v, set, titulo]) => (
                  <label key={t} className="min-w-0" title={titulo}>
                    <span className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">{t}</span>
                    <input
                      type="number"
                      min={0}
                      max={6}
                      value={v || ""}
                      placeholder="IA"
                      onChange={(e) => set(Math.max(0, Math.min(6, Number(e.target.value) || 0)))}
                      className="h-9 w-16 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-center font-mono text-sm tabular-nums text-white placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none"
                    />
                  </label>
                ))}
                {casa.proximo && (
                  <button
                    type="button"
                    aria-pressed={usarRival}
                    onClick={() => setUsarRival(!usarRival)}
                    title={casa.rival ? `${casa.rival.campos.length} apuntes del scouting de ${casa.rival.equipo} (hoja RIVALES)` : "Sin scouting escrito de este rival: sólo se le dice quién es"}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[12.5px] font-semibold transition ${usarRival ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-[#E9C46A]" : "border-white/12 text-white/60 hover:text-white"}`}
                  >
                    Contra {casa.proximo.rival}
                  </button>
                )}
                <button type="button" onClick={() => setVerChips((v) => !v)} aria-expanded={verChips} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/12 px-3 text-[12.5px] text-white/65 transition hover:text-white">
                  <SlidersHorizontal size={14} aria-hidden /> Afinar{nChips ? ` (${nChips})` : ""} <ChevronDown size={13} className={verChips ? "rotate-180" : ""} aria-hidden />
                </button>
              </div>

              {!casa.cargando && <PanelHoy md={md} hoy={casa.hoy} perfil={casa.perfiles[md]} fuenteMd={fuenteMd} />}

              {verChips && (
                <div className="mt-3 grid min-w-0 gap-x-5 gap-y-2.5 lg:grid-cols-2">
                  <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-28 shrink-0 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">Espacio (m)</span>
                    <div className="flex min-w-0 items-center gap-1.5">
                      <input aria-label="Largo en metros" inputMode="numeric" value={largo} placeholder="Largo · IA" onChange={(e) => setLargo(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))} className="h-9 w-24 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-center font-mono text-sm tabular-nums text-white placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none" />
                      <span className="text-white/50">×</span>
                      <input aria-label="Ancho en metros" inputMode="numeric" value={ancho} placeholder="Ancho · IA" onChange={(e) => setAncho(e.target.value.replace(/[^0-9]/g, "").slice(0, 2))} className="h-9 w-24 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-center font-mono text-sm tabular-nums text-white placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none" />
                    </div>
                  </div>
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
                <Segmentos<"rapida" | "elaborada">
                  etiqueta="Velocidad"
                  pequeño
                  valor={calidad}
                  onCambia={setCalidad}
                  opciones={[
                    { k: "rapida", t: "Rápida · ~1,5 min" },
                    { k: "elaborada", t: "Más elaborada · ~3 min" },
                  ]}
                />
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
                    : `Contexto: ${casa.cuentas.registro.toLocaleString("es-ES")} tareas del registro · ${casa.cuentas.plantilla} disponibles${casa.ausentes.length ? ` (${casa.ausentes.length} fuera)` : ""} · ${casa.cuentas.modelo} principios${casa.rival && usarRival ? ` · scouting de ${casa.rival.equipo} (${casa.cuentas.rival})` : ""}`}
                </span>
              </div>
            </Bloque>

            {progreso && <PanelProgreso p={progreso} ahora={Math.max(ahora, progreso.desde)} aGemini={aGemini} />}
            {aviso && !progreso && <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/70">{aviso}</p>}

            {/* 2a. Mientras Claude diseña: los tres caminos ya decididos y las tareas según salen */}
            <MisPedidos abiertoId={pedidoAbierto} onAbrir={abrePedido} refresco={refrescoPedidos + (trabajando ? 1000 : 0)} />

            {progreso?.tipo === "proponer" && (progreso.plan || progreso.parciales.some(Boolean)) && (
              <Bloque titulo="Tres propuestas" frase={progreso.plan ? progreso.plan.ideas.map((x) => x.titulo).join(" · ") : "Saliendo…"} info="Claude decide primero tres caminos distintos para lo que pides y luego dibuja cada tarea sabiendo cuáles son las otras dos. Cada tarjeta se completa cuando su tarea está lista.">
                {progreso.plan?.diagnostico && <p className="mb-3 max-w-4xl text-[14px] leading-relaxed text-white/80">{progreso.plan.diagnostico}</p>}
                <div className="grid min-w-0 gap-3 md:grid-cols-3">
                  {[0, 1, 2].map((i) => {
                    const lista = parcialesValidas[i];
                    return lista ? <TarjetaPropuesta key={i} t={lista} i={i} activa={false} onElige={() => toast("Espera a que estén las tres", { description: "En cuanto acaben podrás elegirla y ajustarla." })} fotos={casa.fotos} /> : <TarjetaCamino key={i} i={i} idea={progreso.plan?.ideas[i]} />;
                  })}
                </div>
              </Bloque>
            )}

            {/* 2b. Las tres propuestas */}
            {propuestas.length > 0 && viaPropuestas && progreso?.tipo !== "proponer" && (
              <Bloque
                titulo="Tres propuestas"
                frase={propuestas.map((p) => formatoPro(p)).join(" · ")}
                info="Tres caminos distintos para lo mismo, de menos a más parecido al partido. Cada tarjeta dice el formato, el espacio, la regla que la define y por qué; el campo se anima al pasar el ratón (y en la elegida). «Elegir y ajustar» la abre entera abajo."
                accion={<Pastilla color={COLOR_MOTOR[viaPropuestas === "opus" ? "opus" : viaPropuestas]}>{NOMBRE_MOTOR[viaPropuestas === "opus" ? "opus" : viaPropuestas]}</Pastilla>}
              >
                {plan?.diagnostico && <p className="mb-3 max-w-4xl text-[14px] leading-relaxed text-white/80">{plan.diagnostico}</p>}
                <div className="grid min-w-0 gap-3 md:grid-cols-3">
                  {propuestas.map((p, i) => (
                    <TarjetaPropuesta
                      key={p.id}
                      t={p}
                      i={i}
                      activa={p.id === tarea?.id}
                      onElige={() => elige(p)}
                      fotos={casa.fotos}
                      pie={
                        <span className="flex min-w-0 flex-col gap-1">
                          <PastillasEncaje items={extrasPropuestas[i]?.encaje ?? []} compacto />
                          {extrasPropuestas[i]?.parecida && <ComoLaDel p={extrasPropuestas[i].parecida!} />}
                        </span>
                      }
                    />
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
                    <Button tone="primary" icon={CalendarPlus} onClick={() => void alMicro()} disabled={trabajando} title="La deja como borrador en el día de hoy del editor del microciclo; a la hoja sólo pasa con «Escribir en la hoja»">
                      Añadir al microciclo de hoy
                    </Button>
                    <Button icon={LayoutDashboard} onClick={aPizarra}>
                      Pizarra táctica
                    </Button>
                    <Button icon={BookmarkPlus} onClick={() => void guarda()}>
                      Guardar
                    </Button>
                    <Button icon={Share2} onClick={() => exportaPdf("compartir")} disabled={pdf !== null} title="El PDF a WhatsApp, correo… (en el móvil o la tableta; si el navegador no comparte archivos, se descarga)">
                      {pdf?.modo === "compartir" ? "Preparando…" : "Compartir"}
                    </Button>
                    <Desplegable
                      etiqueta="Exportar la tarea"
                      ancho={300}
                      boton={
                        <span className="inline-flex items-center gap-1.5 px-1">
                          <FileDown size={14} aria-hidden /> {pdf ? "Preparando…" : "Exportar"} <ChevronDown size={13} aria-hidden />
                        </span>
                      }
                    >
                      {(cierra) =>
                        (
                          [
                            [FileImage, "Una hoja · PNG", "Vertical, para WhatsApp o el vestuario", () => exportaPdf("hoja-png")],
                            [FileDown, "Una hoja · PDF", "A4 vertical, lista para imprimir", () => exportaPdf("hoja-pdf")],
                            [FileDown, "Ficha completa · PDF", "Dos hojas apaisadas con todas las fases", () => exportaPdf("descargar")],
                            [MessageSquareText, "Texto", "Con negritas de WhatsApp", () => void copiaTexto()],
                            [ClipboardCopy, "Fila del registro", "Columnas de la hoja de registro, con tabuladores", () => void copiaFila()],
                          ] as const
                        ).map(([Icono, t, d, hacer]) => (
                          <button
                            key={t}
                            type="button"
                            role="menuitem"
                            disabled={pdf !== null && t !== "Texto" && t !== "Fila del registro"}
                            onClick={() => {
                              cierra();
                              hacer();
                            }}
                            className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/[0.06] disabled:opacity-40"
                          >
                            <Icono size={15} className="mt-0.5 shrink-0 text-[#C8A96B]" aria-hidden />
                            <span className="min-w-0">
                              <span className="block text-[13px] font-semibold text-white">{t}</span>
                              <span className="block text-[11.5px] text-white/55">{d}</span>
                            </span>
                          </button>
                        ))
                      }
                    </Desplegable>
                  </div>

                  {/* 26/12/2026: encaje en el día y parecida del registro */}
                  {(encajeTarea.length > 0 || parecidaTarea) && (
                    <div className="mb-3 flex min-w-0 flex-col gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Encaje en {mdTarea}</span>
                        <PastillasEncaje items={encajeTarea} />
                        {pedidoEncaje && (
                          <button
                            type="button"
                            disabled={trabajando}
                            onClick={() => void aplicaCambio(pedidoEncaje)}
                            title={pedidoEncaje}
                            className="rounded-full border border-[#C8A96B]/60 px-2.5 py-0.5 text-[12px] font-semibold text-[#E9C46A] transition hover:bg-[#C8A96B]/10 disabled:opacity-40"
                          >
                            Encájala en el día
                          </button>
                        )}
                        <InfoTip etiqueta="Cómo se mide">
                          m²/jugador e intensidad contra el perfil del día; minutos de trabajo (series × minutos) contra la mediana de ese tipo de tarea en ese MD en vuestro registro (o la de todas las tareas del MD si hay menos de 3 de ese tipo); y lo ya planeado hoy: mismo tipo, mismo tipo y contenido (choca) y minutos de la sesión frente a lo habitual del MD. «Encájala en el día» pide a Claude el cambio justo.
                        </InfoTip>
                      </div>
                      {parecidaTarea && <ComoLaDel p={parecidaTarea} />}
                    </div>
                  )}

                  {(tarea.resumen || tarea.porque) && (
                    <div className="mb-3 max-w-4xl space-y-1 text-[14px] leading-snug">
                      {tarea.resumen && <p className="text-white/85">{tarea.resumen}</p>}
                      {tarea.porque && (
                        <p className="text-white/70">
                          <b className="font-semibold text-[#C8A96B]">Por qué: </b>
                          {tarea.porque}
                        </p>
                      )}
                    </div>
                  )}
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
                      <div className="mt-3 flex min-w-0 flex-wrap gap-1.5" aria-label="Ajustes en un toque">
                        {AJUSTES_RAPIDOS.map((a) => (
                          <button
                            key={a.t}
                            type="button"
                            disabled={trabajando}
                            onClick={() => void aplicaCambio(a.pedido)}
                            title={`${a.grupo}: ${a.pedido}`}
                            className="rounded-full border border-white/12 px-2.5 py-1 text-[12px] text-white/75 transition hover:border-[#C8A96B]/60 hover:text-white disabled:opacity-40"
                          >
                            {a.t}
                          </button>
                        ))}
                      </div>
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
                        <BotonDictado etiqueta="Dictar el cambio" alTexto={(t) => setPedido(t)} />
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
              frase={biblioteca === null ? "Cargando…" : biblioteca.length ? `${biblioteca.length} guardada${biblioteca.length > 1 ? "s" : ""} · ${biblioteca.filter((g) => g.favorita).length} favorita${biblioteca.filter((g) => g.favorita).length === 1 ? "" : "s"}` : "Aún no hay tareas guardadas"}
              info="Guardadas en la base de la plataforma (sólo las ve el administrador), hasta 150; la estrella las marca como favoritas y cada una lleva sus etiquetas (fase, contenido, tipo y MD salen solas; «etiqueta» añade una propia). «Propuestas anteriores» son las últimas 36 tareas que ha propuesto el creador, con el pedido que las trajo. El buscador mira título, contenidos, tipo, fase, MD, etiquetas y pedido."
              accion={
                <Link href="/laboratorio/microciclo" className="text-[12px] text-white/60 underline-offset-2 hover:text-white hover:underline">
                  Editor del microciclo
                </Link>
              }
            >
              <BibliotecaTareas guardadas={biblioteca} anteriores={anteriores} onPideAnteriores={() => void cargaAnteriores()} onAbrir={elige} onBorrar={(g) => void borra(g)} onMarcar={(g, c) => void marca(g, c)} onGuardar={(t) => void guarda(t)} />
            </Bloque>
          </div>
        </section>
      </div>
      {pdf && (pdf.modo === "hoja-png" || pdf.modo === "hoja-pdf" ? <HojaUnicaTarea ref={hojasRef} tarea={pdf.tarea} fotos={casa.fotos} pie={pdf.tarea.md ? `${pdf.tarea.md} · ${formatoPro(pdf.tarea)} · ${minutosTexto(tiempoTotalPro(pdf.tarea))} en total` : undefined} /> : <HojasPdfTarea ref={hojasRef} tarea={pdf.tarea} fotos={casa.fotos} />)}
    </main>
  );
}
