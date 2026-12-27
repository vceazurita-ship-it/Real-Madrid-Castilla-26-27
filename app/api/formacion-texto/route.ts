import { exigeSesion } from "@/lib/acceso/guardia";
import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";

/**
 * EL SISTEMA DESCRITO CON PALABRAS, cuando las reglas no bastan (24/12/2026).
 *
 * La pizarra táctica lee primero el texto con sus reglas
 * (`lib/tactics/formacionTexto.ts`). Si queda algo que no entienden, pregunta
 * aquí: Gemini 2.5 Flash (plan gratuito) devuelve los once sitios de cada
 * escena en metros y la pantalla los valida (`planDeIa`) antes de mover nada.
 * Aquí no se escribe nada.
 *
 * Un 429 (cupo gratuito agotado) NO se reintenta: se contesta 429 con
 * `saturado: true` y la pantalla se queda con lo de las reglas y lo dice.
 */

export const dynamic = "force-dynamic";

const MODEL = "gemini-2.5-flash";

const PUESTO = {
  type: "object",
  properties: {
    rol: { type: "string", enum: ["POR", "LI", "LD", "CAI", "CAD", "DFC", "MCD", "MC", "MI", "MD", "MCO", "EI", "ED", "DC"] },
    x: { type: "number" },
    y: { type: "number" },
  },
  required: ["rol", "x", "y"],
};

const SCHEMA = {
  type: "object",
  properties: {
    escenas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          nombre: { type: "string" },
          equipo: { type: "string", enum: ["propio", "rival"] },
          dibujo: { type: "string" },
          fase: { type: "string", enum: ["con", "sin"] },
          altura: { type: "string", enum: ["alto", "medio", "bajo"] },
          explicacion: { type: "string" },
          puestos: { type: "array", items: PUESTO },
        },
        required: ["nombre", "equipo", "dibujo", "fase", "altura", "puestos"],
      },
    },
  },
  required: ["escenas"],
};

const PROMPT = `Eres el asistente de una pizarra táctica de fútbol de un club profesional (Real Madrid Castilla).
El entrenador describe con palabras uno o varios sistemas y tú devuelves dónde se coloca cada uno de los 11 jugadores.

Coordenadas en METROS, desde el punto de vista del equipo descrito, atacando hacia la derecha:
- x: de 0 (su propia línea de gol) a 105 (la portería contraria).
- y: de 0 (su banda IZQUIERDA) a 68 (su banda DERECHA).
Referencias: área grande hasta x = 16,5; medio campo x = 52,5. Línea defensiva sin balón: bloque alto ≈ 45 m,
medio ≈ 35 m, bajo ≈ 22 m; con balón unos 8 m más arriba. Sin balón el bloque mide ~30 m de largo y es estrecho;
con balón ~42 m y abierto a todo el ancho. Separa a los compañeros al menos 6 m.

Reglas:
- Cada escena trae EXACTAMENTE 11 puestos y uno es el portero (rol POR), el más retrasado.
- Una escena por cada momento descrito («3-2-5 en ataque, 4-4-2 sin balón» son dos escenas, en ese orden).
- equipo: «rival» sólo si el texto habla del rival/contrario; si no, «propio».
- Aplica los matices: lateral alto o por dentro, pivote entre centrales en salida, extremos abiertos o por dentro,
  falso nueve, interiores entre líneas, carrileros altos, etc.
- nombre: corto, en español de España (p. ej. «4-3-3 · salida de tres»).
- explicacion: una frase de qué has colocado y por qué.`;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function estadoDe(error: unknown): number | null {
  const status = (error as { status?: number })?.status;
  if (typeof status === "number") return status;
  const m = String(error).match(/\b(429|500|502|503|504)\b/);
  return m ? Number(m[1]) : null;
}

export async function POST(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ success: false, error: "Falta la clave GEMINI_API_KEY." }, { status: 500 });
  }

  let texto = "";
  let contexto: unknown = {};
  try {
    const body = await request.json();
    texto = String(body?.texto ?? "").trim().slice(0, 1200);
    contexto = body?.contexto ?? {};
  } catch {
    return NextResponse.json({ success: false, error: "Petición no válida." }, { status: 400 });
  }

  if (!texto) return NextResponse.json({ success: false, error: "No hay texto." }, { status: 400 });

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let ultimo: unknown = null;

  /* Un 503 (saturado un momento) se reintenta dos veces; el 429 (cupo) no. */
  for (let intento = 0; intento < 3; intento += 1) {
    try {
      const respuesta = await ai.models.generateContent({
        model: MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: [
                  PROMPT,
                  `Quién hay en la pizarra (para nombrar bien a los jugadores si hace falta): ${JSON.stringify(contexto).slice(0, 3000)}`,
                  `Texto del entrenador:\n${texto}`,
                  "Responde sólo con el JSON del esquema.",
                ].join("\n\n"),
              },
            ],
          },
        ],
        config: { temperature: 0.2, responseMimeType: "application/json", responseJsonSchema: SCHEMA },
      });

      const crudo = respuesta.text?.trim();
      if (!crudo) throw new Error("Respuesta vacía del modelo");

      return NextResponse.json({ success: true, result: JSON.parse(crudo) });
    } catch (error) {
      ultimo = error;
      const estado = estadoDe(error);
      if (estado === 429) {
        return NextResponse.json({ success: false, saturado: true, error: "La IA gratuita ha llegado a su cupo." }, { status: 429 });
      }
      if (estado == null || estado < 500 || intento === 2) break;
      await wait(800 * (intento + 1));
    }
  }

  console.error("[formacion-texto] no se pudo interpretar:", ultimo);
  return NextResponse.json({ success: false, error: "La IA no ha podido leer el texto." }, { status: 502 });
}
