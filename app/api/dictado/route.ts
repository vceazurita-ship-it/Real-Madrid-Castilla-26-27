import { GoogleGenAI } from "@google/genai";
import { NextResponse, type NextRequest } from "next/server";

import { CABECERA_INTERNA, COOKIE_ADMIN, COOKIE_JUGADOR, COOKIE_QUINIELA, esInterna, rolDe } from "@/lib/acceso/sesion";

/**
 * DICTADO POR VOZ DONDE EL NAVEGADOR NO SABE (26/12/2026).
 *
 * Chrome, Edge y Safari dictan solos (components/ui/DictadoGlobal.tsx) y
 * entonces aquí no llega nada. Firefox y algunas vistas web de iPhone no
 * traen reconocimiento de voz: graban un clip corto y lo transcribe Gemini.
 *
 *   GET  → { ok, servidor }: si hay clave para transcribir (sin ella, el micro
 *          no sale en esos navegadores).
 *   POST { audio: base64, mimeType } → { ok, texto }. Sólo con sesión
 *          (staff o jugador), ≤ 60 s y ≤ 5 MB de audio.
 */

export const dynamic = "force-dynamic";

const MODELO = "gemini-2.5-flash";
/** 5 MB de audio son ~6,7 M caracteres en base64. */
const MAX_BASE64 = Math.ceil((5 * 1024 * 1024 * 4) / 3);
const TIPOS = /^audio\/(wav|x-wav|webm|ogg|mp4|mpeg|aac|m4a|x-m4a)$/;

const INSTRUCCIONES = `Transcribe literalmente este audio en español de España.
Es un analista o entrenador de fútbol dictando una nota.
- Devuelve SOLO el texto dictado, sin comillas, sin comentarios ni resumen.
- Si dicta signos («coma», «punto», «punto y aparte», «nueva línea»), escribe el signo o el salto de línea.
- Respeta nombres de jugadores, equipos y términos de fútbol tal y como suenan.
- Si no se oye nada inteligible, devuelve una cadena vacía.`;

/** Tope del cuerpo entero (base64 + JSON): se corta al leer, antes de analizarlo. */
const MAX_CUERPO = 7 * 1024 * 1024;

/* Tope de clips por sesión (o IP): 20 por minuto y 200 al día, en memoria del proceso. */
const POR_MINUTO = 20;
const POR_DIA = 200;
const usos = new Map<string, number[]>();

function quienPide(request: NextRequest) {
  const galleta = request.cookies.get(COOKIE_ADMIN)?.value || request.cookies.get(COOKIE_QUINIELA)?.value || request.cookies.get(COOKIE_JUGADOR)?.value;
  if (galleta) return `s:${galleta.slice(-24)}`;
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "?";
  return `ip:${ip}`;
}

/** true si aún cabe otro clip (y lo apunta). */
function cabeOtro(clave: string) {
  const ahora = Date.now();
  const lista = (usos.get(clave) ?? []).filter((t) => ahora - t < 86_400_000);
  if (lista.length >= POR_DIA || lista.filter((t) => ahora - t < 60_000).length >= POR_MINUTO) {
    usos.set(clave, lista);
    return false;
  }
  lista.push(ahora);
  usos.set(clave, lista);
  if (usos.size > 5_000) {
    for (const [k, v] of usos) if (!v.some((t) => ahora - t < 86_400_000)) usos.delete(k);
  }
  return true;
}

/** Lee el cuerpo con tope: null si pasa de `max` bytes (se corta sin leer el resto). */
async function leeConTope(request: NextRequest, max: number): Promise<string | null> {
  const lector = request.body?.getReader();
  if (!lector) return "";
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await lector.cancel().catch(() => {});
      return null;
    }
    trozos.push(value);
  }
  return Buffer.concat(trozos).toString("utf8");
}

function conSesion(request: NextRequest) {
  return esInterna(request.headers.get(CABECERA_INTERNA)) || rolDe(request.cookies) !== null;
}

export async function GET(request: NextRequest) {
  if (!conSesion(request)) return NextResponse.json({ ok: false, servidor: false }, { status: 401 });
  return NextResponse.json({ ok: true, servidor: Boolean(process.env.GEMINI_API_KEY) });
}

export async function POST(request: NextRequest) {
  if (!conSesion(request)) return NextResponse.json({ ok: false, error: "Hay que entrar en la plataforma." }, { status: 401 });

  const clave = process.env.GEMINI_API_KEY;
  if (!clave) return NextResponse.json({ ok: false, error: "El dictado por servidor no está configurado." }, { status: 503 });

  const cabecera = request.headers.get("content-length");
  if (cabecera === null || !/^\d+$/.test(cabecera)) return NextResponse.json({ ok: false, error: "Falta el tamaño de la petición." }, { status: 411 });
  if (Number(cabecera) > Math.min(MAX_BASE64 + 2_000, MAX_CUERPO)) return NextResponse.json({ ok: false, error: "El audio es demasiado largo (máx. 60 s)." }, { status: 413 });

  if (!cabeOtro(quienPide(request))) return NextResponse.json({ ok: false, error: "Demasiados dictados seguidos. Espera un minuto." }, { status: 429 });

  let cuerpo: { audio?: unknown; mimeType?: unknown; segundos?: unknown };
  try {
    const crudo = await leeConTope(request, MAX_CUERPO);
    if (crudo === null) return NextResponse.json({ ok: false, error: "El audio es demasiado largo (máx. 60 s)." }, { status: 413 });
    cuerpo = JSON.parse(crudo);
    if (!cuerpo || typeof cuerpo !== "object") throw new Error("no es un objeto");
  } catch {
    return NextResponse.json({ ok: false, error: "Petición mal formada." }, { status: 400 });
  }

  const audio = typeof cuerpo.audio === "string" ? cuerpo.audio : "";
  const mimeType = typeof cuerpo.mimeType === "string" ? cuerpo.mimeType.split(";")[0].trim().toLowerCase() : "audio/wav";
  const segundos = Number(cuerpo.segundos ?? 0);

  if (!audio || !/^[A-Za-z0-9+/=]+$/.test(audio.slice(0, 200))) return NextResponse.json({ ok: false, error: "No ha llegado audio." }, { status: 400 });
  if (audio.length > MAX_BASE64) return NextResponse.json({ ok: false, error: "El audio es demasiado largo (máx. 60 s)." }, { status: 413 });
  if (segundos > 65) return NextResponse.json({ ok: false, error: "El audio es demasiado largo (máx. 60 s)." }, { status: 413 });
  if (!TIPOS.test(mimeType)) return NextResponse.json({ ok: false, error: "Formato de audio no admitido." }, { status: 415 });

  const ai = new GoogleGenAI({ apiKey: clave });
  let ultimoError: unknown;
  for (let intento = 0; intento < 2; intento += 1) {
    try {
      const r = await ai.models.generateContent({
        model: MODELO,
        contents: [{ role: "user", parts: [{ text: INSTRUCCIONES }, { inlineData: { mimeType, data: audio } }] }],
        config: { temperature: 0, maxOutputTokens: 2048, thinkingConfig: { thinkingBudget: 0 } },
      });
      const texto = (r.text ?? "").trim().replace(/^["«]|["»]$/g, "");
      return NextResponse.json({ ok: true, texto });
    } catch (error) {
      ultimoError = error;
      await new Promise((ok) => setTimeout(ok, 700));
    }
  }
  console.error("[dictado] Gemini no transcribe", ultimoError);
  return NextResponse.json({ ok: false, error: "No se ha podido transcribir. Inténtalo otra vez." }, { status: 502 });
}
