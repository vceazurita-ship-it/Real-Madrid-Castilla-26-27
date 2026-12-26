import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { cambiaDoc, readDoc, writeDoc } from "@/lib/docStore";
import { objetivosEnTexto, proponePorReglas } from "@/lib/laboratorio/tareas-ia";
import {
  CAMBIO_PRO_SCHEMA,
  HUECOS_PROPUESTA,
  PLAN_SCHEMA,
  TAREA_PRO_SCHEMA,
  deTareaVieja,
  encargoCambio,
  encargoPlan,
  encargoPropuesta,
  huecoDeIdea,
  validaPlan,
  validaTareaPro,
  type PlanPropuesta,
  type ContextoCasa,
  type ObjetivosPro,
  type TareaPro,
} from "@/lib/laboratorio/tareas-pro";

/**
 * CREADOR DE TAREAS (24/12/2026, segunda vuelta). SÓLO EL ADMINISTRADOR:
 * sin la cookie `admin_sesion`, 403 en todo.
 *
 * El motor es Claude Opus en el PC del club (suscripción del analista, 0 €).
 * La web no puede llamarlo: deja el pedido en `tareas-ia:pedido:<id>` y su id
 * en `tareas-ia:cola`; el vigía lo recoge en segundos y lanza
 * scripts/tareas-ia-opus.mjs, que escribe el progreso y el resultado en el
 * mismo pedido. La pantalla lo sigue con GET ?id=.
 *
 * - Si el PC no ha dado señales en `tareas-ia:vigia` (latido de cada minuto),
 *   contesta Gemini 2.5 Flash al momento y lo dice.
 * - Si el PC está vivo pero no lo recoge en ~20 s, la pantalla pide
 *   `respaldo`: el pedido se anula (el script ya no lo coge) y contesta Gemini.
 * - Si Gemini tampoco puede (cuota gratis agotada), las tres tareas salen del
 *   generador por reglas, sólo como último recurso.
 *
 * La biblioteca del analista es el documento `tareas-ia:biblioteca`
 * (26/12/2026: cada tarea con `favorita` y `etiquetas`; `marcar` las cambia).
 * Las propuestas anteriores, `tareas-ia:historial` (las últimas 36 tareas,
 * con el pedido que las trajo): se leen sólo al abrir esa pestaña.
 * `/api/docs` no sirve ninguna clave `tareas-ia:` (ver app/api/docs).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const COLA = "tareas-ia:cola";
const LATIDO = "tareas-ia:vigia";
/** Alguien tiene la pantalla abierta (lo mira el vigía: scripts/tareas-ia-vigia.cjs). */
const PAGINA = "tareas-ia:pagina";
const BIBLIOTECA = "tareas-ia:biblioteca";
const HISTORIAL = "tareas-ia:historial";
/**
 * 26/12/2026 («si me logo en otro dispositivo que pueda ver las tareas
 * solicitadas»): los últimos pedidos al PC del club, con su texto, para que
 * cualquier aparato con la sesión de administrador los vea y abra su resultado.
 * Los pedidos viven 3 días (limpiaViejos de tareas-ia-opus.mjs).
 */
const MIS_PEDIDOS = "tareas-ia:mis-pedidos";
const TOPE_MIS_PEDIDOS = 12;
type MiPedido = { id: string; pedidoEn: string; accion: "proponer" | "cambiar"; texto: string; md?: string; calidad?: string };
const TOPE_HISTORIAL = 36;
/** Etiquetas: cortas, sin repetir, como mucho 8. */
const limpiaEtiquetas = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean))].slice(0, 8);
const clavePedido = (id: string) => `tareas-ia:pedido:${id}`;
/** El PC atiende si ha latido en el último minuto y medio. */
const VIVO_MS = 100_000;
const TOPE_ENTRADA = 160_000;
const MODEL = "gemini-2.5-flash";
const TOPE_GEMINI_MS = 75_000;

type Respuesta = { tareas?: TareaPro[]; tarea?: TareaPro; cambio?: string; porque?: string; modelo?: string; plan?: PlanPropuesta; diagnostico?: string };

type Pedido = {
  id: string;
  accion: "proponer" | "cambiar";
  pedidoEn: string;
  estado: "pedido" | "en-marcha" | "hecho" | "fallido" | "anulado";
  /* calidad «elaborada»: todo con Fable (~3 min); sin ella, Sonnet redacta las fichas (~1,5 min). */
  entrada: { objetivos?: ObjetivosPro; contexto?: ContextoCasa | null; tarea?: unknown; pedido?: string; conversacion?: { quien: string; texto: string }[]; calidad?: "elaborada" };
  empezadoEn?: string;
  hechoEn?: string;
  etapa?: number;
  etapas?: string[];
  pct?: number;
  detalle?: string;
  modelo?: string;
  parciales?: unknown[];
  resultado?: Respuesta & { motor?: string; segundos?: number; aviso?: string };
  error?: string;
};

const noEsAdmin = () => NextResponse.json({ error: "Sólo para el administrador." }, { status: 403 });

/* ------------------------------------------------------------------ */
/*  GEMINI (la reserva)                                                */
/* ------------------------------------------------------------------ */

function motivoDe(error: unknown) {
  const e = error as { status?: number; message?: string };
  const texto = `${e?.status ?? ""} ${e?.message ?? ""}`;
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(texto)) return "la cuota gratis de Gemini está agotada ahora mismo";
  if (/503|UNAVAILABLE|overloaded/i.test(texto)) return "Gemini está saturado";
  if (/tiempo/i.test(texto)) return "Gemini ha tardado demasiado";
  if (/no válid/i.test(texto)) return "la respuesta de Gemini no era una tarea válida";
  if (/clave/i.test(texto)) return "no hay clave de Gemini";
  return "Gemini no ha contestado";
}

/**
 * `hasta` (epoch ms): tope absoluto para todos los intentos, para que la ruta
 * no pase de maxDuration (120 s) aunque Gemini vaya lento y haya reintento.
 */
async function pideAGemini(texto: string, esquema: object, tope = TOPE_GEMINI_MS, intentos = 2, hasta = Infinity): Promise<unknown> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) throw new Error("Sin clave de Gemini");
  const ai = new GoogleGenAI({ apiKey: clave });
  let ultimo: unknown = new Error("Se agotó el tiempo");
  for (let intento = 0; intento < intentos; intento++) {
    const queda = Math.min(tope, hasta - Date.now());
    if (queda < 5_000) break;
    try {
      const respuesta = await Promise.race([
        ai.models.generateContent({
          model: MODEL,
          contents: [{ role: "user", parts: [{ text: texto }] }],
          config: { temperature: 0.6, responseMimeType: "application/json", responseJsonSchema: esquema, thinkingConfig: { thinkingBudget: 0 } },
        }),
        new Promise<never>((_, rechaza) => setTimeout(() => rechaza(new Error("Se agotó el tiempo")), queda)),
      ]);
      return JSON.parse(respuesta.text ?? "");
    } catch (error) {
      ultimo = error;
      if (!/503|UNAVAILABLE|overloaded/i.test(`${(error as { status?: number })?.status ?? ""} ${(error as Error)?.message ?? ""}`)) break;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  throw ultimo;
}

/** Margen bajo maxDuration (120 s) para validar, rellenar y contestar. */
const PRESUPUESTO_RUTA_MS = 108_000;

const contextoVacio = (o: ObjetivosPro): ContextoCasa => ({ md: o.md || "MD-3", campo: o.campo || 18, porteros: o.porteros ?? 2, plantilla: [], ejemplos: [], referenciaMd: [], modelo: [] });

/**
 * Tres tareas: Gemini (25/12/2026: primero los tres caminos, como Claude;
 * después una llamada por camino, en paralelo) y lo que falte, del generador
 * por reglas.
 */
async function proponeSinOpus(entrada: Pedido["entrada"], tanda = 0): Promise<{ via: "gemini" | "reglas"; resultado: Respuesta; aviso: string }> {
  const objetivos = entrada.objetivos ?? {};
  const contexto = entrada.contexto ?? contextoVacio(objetivos);
  const lineas = objetivosEnTexto(objetivos);
  const sello = Date.now().toString(36);
  /* Todo (plan + tres tareas con su reintento) cabe en PRESUPUESTO_RUTA_MS: la ruta tiene 120 s. */
  const hasta = Date.now() + PRESUPUESTO_RUTA_MS;
  /* El plan, con tope corto: si no llega en 20 s, los huecos de siempre. */
  const plan = await pideAGemini(encargoPlan(objetivos, contexto, lineas), PLAN_SCHEMA, 20_000, 1)
    .then(validaPlan)
    .catch(() => null);
  const conPlan = plan ? { plan, diagnostico: plan.diagnostico } : {};
  const salen = await Promise.allSettled(
    HUECOS_PROPUESTA.map(async (hueco, i) => {
      const crudo = await pideAGemini(encargoPropuesta(objetivos, contexto, lineas, plan ? huecoDeIdea(plan, i) : hueco), TAREA_PRO_SCHEMA, plan ? 45_000 : TOPE_GEMINI_MS, 2, hasta);
      const t = validaTareaPro(crudo, "gemini", `gemini-${sello}-${i}`);
      if (!t) throw new Error("Respuesta no válida");
      t.id = `gemini-${sello}-${i}`;
      if (!t.md) t.md = contexto.md;
      if (plan && !t.porque) t.porque = plan.ideas[i].porque;
      return t;
    }),
  );
  const buenas = salen.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  const fallo = salen.find((s): s is PromiseRejectedResult => s.status === "rejected")?.reason;
  if (buenas.length === 3) return { via: "gemini", resultado: { tareas: buenas, modelo: "Gemini 2.5 Flash", ...conPlan }, aviso: "" };
  const relleno = proponePorReglas(objetivos, tanda)
    .slice(0, 3 - buenas.length)
    .map((v, i) => ({ ...deTareaVieja(v, contexto.md), id: `reglas-${sello}-${i}` }));
  if (!buenas.length) return { via: "reglas", resultado: { tareas: relleno, modelo: "Generador propio" }, aviso: `Hechas con el generador propio: ${motivoDe(fallo)}.` };
  return { via: "gemini", resultado: { tareas: [...buenas, ...relleno], modelo: "Gemini 2.5 Flash", ...conPlan }, aviso: `Gemini dio ${buenas.length} válida${buenas.length > 1 ? "s" : ""}; el resto, del generador propio.` };
}

async function cambiaSinOpus(entrada: Pedido["entrada"]): Promise<{ via: "gemini" | "reglas"; resultado: Respuesta; aviso: string }> {
  const actual = validaTareaPro(entrada.tarea, "gemini", "tarea");
  const pedido = String(entrada.pedido ?? "").trim();
  if (!actual || !pedido) throw new Error("Falta la tarea o el cambio.");
  try {
    const crudo = (await pideAGemini(encargoCambio(actual, pedido, entrada.conversacion ?? [], entrada.contexto ?? null), CAMBIO_PRO_SCHEMA, TOPE_GEMINI_MS, 2, Date.now() + PRESUPUESTO_RUTA_MS)) as { tarea?: unknown; cambio?: unknown; porque?: unknown };
    const tarea = validaTareaPro(crudo?.tarea, "gemini", actual.id);
    if (!tarea) throw new Error("Respuesta no válida");
    tarea.id = actual.id;
    return { via: "gemini", resultado: { tarea, cambio: String(crudo.cambio ?? "").slice(0, 300), porque: String(crudo.porque ?? "").slice(0, 300), modelo: "Gemini 2.5 Flash" }, aviso: "" };
  } catch (error) {
    return { via: "reglas", resultado: { tarea: { ...actual, motor: actual.motor }, cambio: "", porque: "", modelo: "" }, aviso: `No se ha podido aplicar el cambio: ni el PC del club ni Gemini (${motivoDe(error)}). La tarea sigue igual.` };
  }
}

/* ------------------------------------------------------------------ */
/*  LECTURA                                                            */
/* ------------------------------------------------------------------ */

async function pcVivo() {
  const latido = await readDoc<{ vistoEn?: string; equipo?: string }>(LATIDO).catch(() => null);
  const visto = Date.parse(latido?.data?.vistoEn ?? "");
  return { vivo: Number.isFinite(visto) && Date.now() - visto < VIVO_MS, vistoEn: latido?.data?.vistoEn ?? null, equipo: latido?.data?.equipo ?? null };
}

export async function GET(req: NextRequest) {
  if (!esAdmin(req.cookies.get(COOKIE_ADMIN)?.value)) return noEsAdmin();
  const p = req.nextUrl.searchParams;

  const id = p.get("id");
  if (id) {
    if (!/^[a-z0-9-]{6,40}$/i.test(id)) return NextResponse.json({ error: "Id no válido." }, { status: 400 });
    const doc = (await readDoc<Pedido>(clavePedido(id))).data;
    if (!doc) return NextResponse.json({ error: "No existe ese pedido." }, { status: 404 });
    const { entrada: _entrada, ...resto } = doc;
    void _entrada;
    return NextResponse.json(resto, { headers: { "Cache-Control": "no-store" } });
  }

  if (p.get("biblioteca")) {
    const doc = (await readDoc<{ tareas?: unknown[] }>(BIBLIOTECA)).data;
    const tareas = (doc?.tareas ?? []).flatMap((t) => {
      const v = validaTareaPro(t, ((t as { motor?: string })?.motor as TareaPro["motor"]) ?? "opus");
      const g = t as { guardadaEn?: string; favorita?: boolean; etiquetas?: unknown };
      return v ? [{ ...v, guardadaEn: String(g.guardadaEn ?? ""), favorita: g.favorita === true, etiquetas: limpiaEtiquetas(g.etiquetas) }] : [];
    });
    return NextResponse.json({ tareas }, { headers: { "Cache-Control": "no-store" } });
  }

  /* 26/12/2026: las propuestas anteriores (sólo al abrir su pestaña). */
  if (p.get("historial")) {
    const doc = (await readDoc<{ tareas?: unknown[] }>(HISTORIAL)).data;
    const tareas = (doc?.tareas ?? []).flatMap((t) => {
      const v = validaTareaPro(t, ((t as { motor?: string })?.motor as TareaPro["motor"]) ?? "opus");
      const h = t as { propuestaEn?: string; pedido?: string };
      return v ? [{ ...v, propuestaEn: String(h.propuestaEn ?? ""), pedido: String(h.pedido ?? "").slice(0, 200) }] : [];
    });
    return NextResponse.json({ tareas }, { headers: { "Cache-Control": "no-store" } });
  }

  /* 26/12/2026: los pedidos de cualquier aparato, con su estado y, si están hechos, su resultado. */
  if (p.get("pedidos")) {
    const lista = ((await readDoc<{ pedidos?: MiPedido[] }>(MIS_PEDIDOS)).data?.pedidos ?? []).filter((x) => Date.now() - Date.parse(x?.pedidoEn ?? "") < 3 * 86_400_000);
    const docs = await Promise.all(lista.map((x) => readDoc<Pedido>(clavePedido(x.id)).then((r) => r.data).catch(() => null)));
    const pedidos = lista.flatMap((x, i) => {
      const d = docs[i];
      if (!d) return [];
      return [{ ...x, estado: d.estado, pct: d.pct ?? 0, detalle: d.detalle ?? "", hechoEn: d.hechoEn ?? null, error: d.error ?? null, modelo: d.modelo ?? d.resultado?.motor ?? null, resultado: d.estado === "hecho" ? (d.resultado ?? null) : null }];
    });
    return NextResponse.json({ pedidos }, { headers: { "Cache-Control": "no-store" } });
  }

  /* 25/12/2026: la pantalla pregunta esto al abrir y cada minuto; de paso deja
     la señal `tareas-ia:pagina` para que el vigía mire la cola cada 3 s sólo
     mientras alguien la tiene abierta (si no, cada 30 s). */
  await writeDoc(PAGINA, "tareas-ia", { vistoEn: new Date().toISOString() }).catch(() => undefined);
  return NextResponse.json(await pcVivo(), { headers: { "Cache-Control": "no-store" } });
}

/* ------------------------------------------------------------------ */
/*  PEDIDOS, RESPALDO Y BIBLIOTECA                                     */
/* ------------------------------------------------------------------ */

type Cuerpo = {
  accion?: string;
  tipo?: "proponer" | "cambiar";
  objetivos?: ObjetivosPro;
  contexto?: ContextoCasa;
  tarea?: unknown;
  pedido?: string;
  conversacion?: { quien: string; texto: string }[];
  tanda?: number;
  forzar?: "gemini";
  id?: string;
  calidad?: string;
};

function entradaDe(c: Cuerpo): Pedido["entrada"] {
  const objetivos: ObjetivosPro = typeof c.objetivos === "object" && c.objetivos ? { ...c.objetivos } : {};
  if (objetivos.texto) objetivos.texto = String(objetivos.texto).slice(0, 400);
  return {
    objetivos,
    contexto: typeof c.contexto === "object" && c.contexto ? c.contexto : null,
    ...(c.calidad === "elaborada" ? { calidad: "elaborada" as const } : {}),
    ...(c.tipo === "cambiar"
      ? {
          tarea: c.tarea,
          pedido: String(c.pedido ?? "").trim().slice(0, 500),
          conversacion: (Array.isArray(c.conversacion) ? c.conversacion : []).slice(-6).map((m) => ({ quien: m?.quien === "yo" ? "yo" : "ia", texto: String(m?.texto ?? "").slice(0, 400) })),
        }
      : {}),
  };
}

const respondeSinOpus = (tipo: "proponer" | "cambiar", entrada: Pedido["entrada"], tanda = 0) => (tipo === "cambiar" ? cambiaSinOpus(entrada) : proponeSinOpus(entrada, tanda));

export async function POST(req: NextRequest) {
  if (!esAdmin(req.cookies.get(COOKIE_ADMIN)?.value)) return noEsAdmin();

  const texto = await req.text();
  if (texto.length > TOPE_ENTRADA) return NextResponse.json({ error: "La petición es demasiado grande." }, { status: 413 });
  let c: Cuerpo;
  try {
    c = JSON.parse(texto) as Cuerpo;
  } catch {
    return NextResponse.json({ error: "Petición sin JSON." }, { status: 400 });
  }

  /* ---------------- Pedir a Opus (o contestar ya con Gemini) ---------------- */
  if (c.accion === "pedir") {
    const tipo = c.tipo === "cambiar" ? "cambiar" : "proponer";
    const entrada = entradaDe({ ...c, tipo });
    if (tipo === "cambiar" && (!validaTareaPro(entrada.tarea, "opus") || !entrada.pedido)) return NextResponse.json({ error: "Falta la tarea o el cambio." }, { status: 400 });

    const pc = c.forzar === "gemini" ? { vivo: false } : await pcVivo();
    if (!pc.vivo) {
      const r = await respondeSinOpus(tipo, entrada, Number(c.tanda) || 0);
      const porque = c.forzar === "gemini" ? "Pedido a Gemini a mano" : "El PC del club no está atendiendo (apagado o sin conexión)";
      return NextResponse.json({ via: r.via, resultado: r.resultado, aviso: [porque, r.aviso].filter(Boolean).join(". ") + "." });
    }

    const pedidoEn = new Date().toISOString();
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const pedido: Pedido = { id, accion: tipo, pedidoEn, estado: "pedido", entrada, etapa: 0, pct: 1, detalle: "Esperando a que el PC del club lo recoja" };
    await writeDoc(clavePedido(id), "tareas-ia", pedido);
    await cambiaDoc(COLA, "tareas-ia", (actual) => {
      const previos = Array.isArray((actual as { pedidos?: unknown[] } | null)?.pedidos) ? ((actual as { pedidos: { id: string; pedidoEn: string; accion: string }[] }).pedidos ?? []) : [];
      const recientes = previos.filter((p) => Date.now() - Date.parse(p?.pedidoEn ?? "") < 15 * 60_000).slice(-20);
      return { pedidos: [...recientes, { id, pedidoEn, accion: tipo }] };
    });
    const texto = (tipo === "cambiar" ? String(entrada.pedido ?? "") : [entrada.objetivos?.texto, ...Object.entries(entrada.objetivos ?? {}).filter(([k, v]) => typeof v === "string" && !["texto", "md"].includes(k)).map(([, v]) => v)].filter(Boolean).join(" · ")).slice(0, 200);
    const mio: MiPedido = { id, pedidoEn, accion: tipo, texto: texto || (tipo === "cambiar" ? "Cambio de una tarea" : "Tres tareas"), ...(entrada.objetivos?.md ? { md: String(entrada.objetivos.md) } : {}), ...(entrada.calidad ? { calidad: entrada.calidad } : {}) };
    await cambiaDoc(MIS_PEDIDOS, "tareas-ia", (actual) => ({ pedidos: [mio, ...((actual as { pedidos?: MiPedido[] } | null)?.pedidos ?? [])].slice(0, TOPE_MIS_PEDIDOS) })).catch(() => undefined);
    return NextResponse.json({ via: "opus", id });
  }

  /* ---------------- Respaldo: el PC no lo recoge o ha fallado ---------------- */
  if (c.accion === "respaldo") {
    const id = String(c.id ?? "");
    if (!/^[a-z0-9-]{6,40}$/i.test(id)) return NextResponse.json({ error: "Id no válido." }, { status: 400 });
    if (!(await readDoc<Pedido>(clavePedido(id))).data) return NextResponse.json({ error: "No existe ese pedido." }, { status: 404 });
    let antes: Pedido | null = null;
    await cambiaDoc(clavePedido(id), "tareas-ia", (actual) => {
      antes = actual as Pedido | null;
      if (!antes) return actual;
      return antes.estado === "pedido" ? { ...antes, estado: "anulado", hechoEn: new Date().toISOString(), detalle: "Contestado por Gemini: el PC no lo recogió a tiempo" } : antes;
    });
    const previo = antes as Pedido | null;
    if (!previo) return NextResponse.json({ error: "No existe ese pedido." }, { status: 404 });
    /* Ya lo está haciendo Opus: se sigue esperando. */
    if (previo.estado === "en-marcha" || previo.estado === "hecho") return NextResponse.json({ sigue: true, estado: previo.estado });
    await cambiaDoc(COLA, "tareas-ia", (actual) => ({ pedidos: ((actual as { pedidos?: { id: string }[] } | null)?.pedidos ?? []).filter((p) => p?.id !== id) })).catch(() => undefined);
    const porque = previo.estado === "fallido" ? `Opus ha fallado en el PC del club (${previo.error ?? "sin detalle"})` : "El PC del club no lo ha recogido a tiempo";
    const r = await respondeSinOpus(previo.accion, previo.entrada);
    return NextResponse.json({ via: r.via, resultado: r.resultado, aviso: [porque, r.aviso].filter(Boolean).join(". ") + "." });
  }

  /* ---------------- Biblioteca ---------------- */
  if (c.accion === "guardar") {
    const t = validaTareaPro(c.tarea, ((c.tarea as { motor?: string })?.motor as TareaPro["motor"]) ?? "opus");
    if (!t) return NextResponse.json({ error: "No es una tarea válida." }, { status: 400 });
    const guardadaEn = new Date().toISOString();
    const etiquetas = limpiaEtiquetas((c as { etiquetas?: unknown }).etiquetas);
    await cambiaDoc(BIBLIOTECA, "tareas-ia", (actual) => {
      const todas = (actual as { tareas?: { id?: string; favorita?: boolean; etiquetas?: string[] }[] } | null)?.tareas ?? [];
      const previa = todas.find((x) => x?.id === t.id);
      const lista = todas.filter((x) => x?.id !== t.id);
      return { tareas: [{ ...t, guardadaEn, favorita: previa?.favorita === true, etiquetas: etiquetas.length ? etiquetas : limpiaEtiquetas(previa?.etiquetas) }, ...lista].slice(0, 150) };
    });
    return NextResponse.json({ ok: true, guardadaEn });
  }

  /* 26/12/2026: favorita y etiquetas de una guardada. */
  if (c.accion === "marcar") {
    const id = String(c.id ?? "");
    const m = c as { favorita?: unknown; etiquetas?: unknown };
    let hay = false;
    await cambiaDoc(BIBLIOTECA, "tareas-ia", (actual) => ({
      tareas: ((actual as { tareas?: { id?: string }[] } | null)?.tareas ?? []).map((x) => {
        if (x?.id !== id) return x;
        hay = true;
        return { ...x, ...(typeof m.favorita === "boolean" ? { favorita: m.favorita } : {}), ...(Array.isArray(m.etiquetas) ? { etiquetas: limpiaEtiquetas(m.etiquetas) } : {}) };
      }),
    }));
    return hay ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "No está en la biblioteca." }, { status: 404 });
  }

  /* 26/12/2026: cada propuesta que llega se apunta (las últimas 36 tareas). */
  if (c.accion === "historial") {
    const pedido = String(c.pedido ?? "").slice(0, 200);
    const propuestaEn = new Date().toISOString();
    const nuevas = (Array.isArray((c as { tareas?: unknown[] }).tareas) ? (c as { tareas: unknown[] }).tareas : []).slice(0, 3).flatMap((x) => {
      const v = validaTareaPro(x, ((x as { motor?: string })?.motor as TareaPro["motor"]) ?? "opus");
      return v ? [{ ...v, propuestaEn, pedido }] : [];
    });
    if (!nuevas.length) return NextResponse.json({ error: "No hay tareas válidas." }, { status: 400 });
    await cambiaDoc(HISTORIAL, "tareas-ia", (actual) => {
      const ids = new Set(nuevas.map((n) => n.id));
      const previas = ((actual as { tareas?: { id?: string }[] } | null)?.tareas ?? []).filter((x) => !ids.has(String(x?.id ?? "")));
      return { tareas: [...nuevas, ...previas].slice(0, TOPE_HISTORIAL) };
    });
    return NextResponse.json({ ok: true });
  }

  if (c.accion === "borrar") {
    const id = String(c.id ?? "");
    await cambiaDoc(BIBLIOTECA, "tareas-ia", (actual) => ({ tareas: ((actual as { tareas?: { id?: string }[] } | null)?.tareas ?? []).filter((x) => x?.id !== id) }));
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}
