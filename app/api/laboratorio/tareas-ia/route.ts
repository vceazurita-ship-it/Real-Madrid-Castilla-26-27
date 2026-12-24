import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

import {
  CAMBIO_SCHEMA,
  PROPUESTAS_SCHEMA,
  aplicaCambioPorReglas,
  instruccionesCambio,
  instruccionesPropuesta,
  proponePorReglas,
  validaTarea,
  type Objetivos,
  type Tarea,
} from "@/lib/laboratorio/tareas-ia";

/**
 * Creador de tareas con IA (24/12/2026).
 *
 * Dos acciones, y ninguna escribe en ningún sitio:
 *
 * - `proponer`: tres tareas para los objetivos elegidos.
 * - `cambiar`: la tarea con el cambio que pide el entrenador.
 *
 * Primero Gemini (`gemini-2.5-flash`, la misma clave que el dictado y la
 * importación del entreno). La cuota gratis a veces da 429, la clave puede no
 * estar o la respuesta puede venir mal: entonces NO se falla, contesta el
 * generador por reglas de `lib/laboratorio/tareas-ia.ts` y se dice en
 * `motor` y `aviso`. La salida de la IA se valida siempre (forma y rangos).
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MODEL = "gemini-2.5-flash";
const TOPE_MS = 45_000;

type Peticion =
  | { accion: "proponer"; objetivos?: Objetivos; tanda?: number }
  | { accion: "cambiar"; tarea?: unknown; pedido?: string };

function motivoDe(error: unknown) {
  const e = error as { status?: number; message?: string };
  const texto = `${e?.status ?? ""} ${e?.message ?? ""}`;
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(texto)) return "la cuota gratis de Gemini está agotada ahora mismo (429)";
  if (/503|UNAVAILABLE|overloaded/i.test(texto)) return "Gemini está saturado (503)";
  if (/tiempo/i.test(texto)) return "Gemini ha tardado demasiado";
  if (/no válid/i.test(texto)) return "la respuesta de Gemini no era una tarea válida";
  return "Gemini no ha contestado";
}

async function pideAGemini(texto: string, esquema: object): Promise<unknown> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) throw new Error("Sin clave de Gemini");
  const ai = new GoogleGenAI({ apiKey: clave });

  let ultimo: unknown = null;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const respuesta = await Promise.race([
        ai.models.generateContent({
          model: MODEL,
          contents: [{ role: "user", parts: [{ text: texto }] }],
          config: {
            temperature: 0.7,
            responseMimeType: "application/json",
            responseJsonSchema: esquema,
            /* Sin «pensar»: la tarea es de forma, no de razonamiento, y así contesta en segundos. */
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        new Promise<never>((_, rechaza) => setTimeout(() => rechaza(new Error("Se agotó el tiempo")), TOPE_MS)),
      ]);
      return JSON.parse(respuesta.text ?? "");
    } catch (error) {
      ultimo = error;
      /* Sólo se reintenta si está saturado; un 429 no se arregla en un segundo. */
      if (!/503|UNAVAILABLE|overloaded/i.test(`${(error as { status?: number })?.status ?? ""} ${(error as Error)?.message ?? ""}`)) break;
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
  throw ultimo;
}

export async function POST(req: NextRequest) {
  let cuerpo: Peticion;
  try {
    cuerpo = (await req.json()) as Peticion;
  } catch {
    return NextResponse.json({ error: "Petición sin JSON." }, { status: 400 });
  }

  if (cuerpo.accion === "proponer") {
    const objetivos: Objetivos = typeof cuerpo.objetivos === "object" && cuerpo.objetivos ? cuerpo.objetivos : {};
    if (objetivos.texto) objetivos.texto = String(objetivos.texto).slice(0, 300);
    const tanda = Number.isFinite(cuerpo.tanda) ? Number(cuerpo.tanda) : 0;

    try {
      const crudo = (await pideAGemini(instruccionesPropuesta(objetivos), PROPUESTAS_SCHEMA)) as { tareas?: unknown[] };
      const sello = Date.now().toString(36);
      const tareas = (Array.isArray(crudo?.tareas) ? crudo.tareas : [])
        .map((t, i) => validaTarea(t, "gemini", `ia-${sello}-${i}`))
        .filter((t): t is Tarea => t !== null)
        .slice(0, 3);
      if (tareas.length < 3) {
        /* Las que valgan, y el resto del generador propio. */
        if (!tareas.length) throw new Error("Respuesta no válida");
        const relleno = proponePorReglas(objetivos, tanda).slice(0, 3 - tareas.length);
        return NextResponse.json({ tareas: [...tareas, ...relleno], motor: "gemini", aviso: `Gemini dio ${tareas.length} válida${tareas.length > 1 ? "s" : ""}; el resto, del generador propio.` });
      }
      return NextResponse.json({ tareas, motor: "gemini" });
    } catch (error) {
      console.warn("[tareas-ia] propuesta por reglas:", (error as Error)?.message);
      return NextResponse.json({ tareas: proponePorReglas(objetivos, tanda), motor: "reglas", aviso: `Hechas con el generador propio: ${motivoDe(error)}.` });
    }
  }

  if (cuerpo.accion === "cambiar") {
    const actual = validaTarea(cuerpo.tarea, "reglas");
    const pedido = String(cuerpo.pedido ?? "").trim().slice(0, 400);
    if (!actual || !pedido) return NextResponse.json({ error: "Falta la tarea o el cambio." }, { status: 400 });

    try {
      const crudo = (await pideAGemini(instruccionesCambio(actual, pedido), CAMBIO_SCHEMA)) as { tarea?: unknown; cambios?: unknown };
      const tarea = validaTarea(crudo?.tarea, "gemini", actual.id);
      if (!tarea) throw new Error("Respuesta no válida");
      const hechos = (Array.isArray(crudo.cambios) ? crudo.cambios : []).map((c) => String(c).slice(0, 160)).filter(Boolean).slice(0, 6);
      return NextResponse.json({ tarea, hechos, motor: "gemini" });
    } catch (error) {
      console.warn("[tareas-ia] cambio por reglas:", (error as Error)?.message);
      const { tarea, hechos } = aplicaCambioPorReglas(actual, pedido);
      return NextResponse.json({ tarea: { ...tarea, motor: "reglas" }, hechos, motor: "reglas", aviso: `Cambio hecho con el generador propio: ${motivoDe(error)}.` });
    }
  }

  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}
