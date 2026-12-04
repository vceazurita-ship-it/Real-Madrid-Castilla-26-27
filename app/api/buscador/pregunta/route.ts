/*
| LA PREGUNTA DEL BUSCADOR (04/12/2026)
|
| Traduce lo que escribe el analista («los mejores 6 zurdos sub-23 de las
| grandes ligas», «equipos que presionan alto en Primera RFEF») a un `Pedido`:
| lo mismo que ponen los filtros de /buscador. No busca: la búsqueda la hace la
| pantalla con los datos que ya tiene, así que aquí no viaja ningún dato.
|
| Motor: Gemini 2.5 Flash (y el Lite si el Flash no da), sin coste en el plan
| gratuito, como /api/voice. Si no contesta o falta la clave, el intérprete
| propio (lib/buscador/modelo.ts → interpretaLocal) y se dice.
| Lo que devuelve el modelo se limpia contra el catálogo: nada fuera de él entra.
*/
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

import { puedeMandar } from "@/lib/correo/peticionInforme";
import { LIGAS_JUGADORES, META, METRICAS_JUGADOR, PEDIDO_BASE, PERFILES, PERFILES_EQUIPO, ROLES, interpretaLocal, type Pedido, type Rol } from "@/lib/buscador/modelo";

export const runtime = "nodejs";
export const maxDuration = 30;

const MODELOS = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
const LIGAS_EQUIPO = ["laliga", "premier-league", "serie-a", "primera-rfef-g1", "primera-rfef-g2"];
const ESQUEMA = {
  type: "object",
  properties: {
    modo: { type: "string", enum: ["jugadores", "equipos"] },
    ligas: { type: "array", items: { type: "string" } },
    rol: { type: "string" },
    edadMin: { type: "integer" },
    edadMax: { type: "integer" },
    minutos: { type: "integer" },
    pie: { type: "string", enum: ["", "izquierdo", "derecho"] },
    alturaMin: { type: "integer" },
    exige: { type: "array", items: { type: "object", properties: { k: { type: "string" }, p: { type: "integer" } }, required: ["k", "p"] } },
    pesos: { type: "array", items: { type: "object", properties: { k: { type: "string" }, w: { type: "number" } }, required: ["k", "w"] } },
    perfilEquipo: { type: "array", items: { type: "object", properties: { k: { type: "string" }, w: { type: "number" } }, required: ["k", "w"] } },
    nombre: { type: "string" },
    n: { type: "integer" },
    respuesta: { type: "string" },
  },
  required: ["modo", "respuesta"],
};

type Crudo = Partial<{ modo: string; ligas: string[]; rol: string; edadMin: number; edadMax: number; minutos: number; pie: string; alturaMin: number; exige: { k: string; p: number }[]; pesos: { k: string; w: number }[]; perfilEquipo: { k: string; w: number }[]; nombre: string; n: number; respuesta: string }>;

/** Sólo lo que existe en el catálogo, y en rangos con sentido. */
function limpia(c: Crudo): Pedido {
  const modo = c.modo === "equipos" ? "equipos" : "jugadores";
  const ligasValidas = modo === "equipos" ? LIGAS_EQUIPO : LIGAS_JUGADORES.map((l) => l.slug);
  const rol = ROLES.find((r) => r.k === c.rol)?.k ?? null;
  const bloques = new Set(rol ? PERFILES[rol as Rol].map((b) => b.k) : []);
  const entero = (x: unknown, a: number, b: number) => (typeof x === "number" && Number.isFinite(x) && x >= a && x <= b ? Math.round(x) : null);
  const perfil = Object.fromEntries((c.perfilEquipo ?? []).filter((x) => PERFILES_EQUIPO.some((p) => p.k === x.k) && x.w > 0).map((x) => [x.k, Math.min(1, x.w)]));
  return {
    ...PEDIDO_BASE,
    modo,
    ligas: (c.ligas ?? []).filter((l) => ligasValidas.includes(l)),
    rol: modo === "jugadores" ? rol : null,
    edadMin: entero(c.edadMin, 15, 45),
    edadMax: entero(c.edadMax, 15, 45),
    minutos: entero(c.minutos, 0, 4000) ?? PEDIDO_BASE.minutos,
    pie: c.pie === "izquierdo" || c.pie === "derecho" ? c.pie : "",
    alturaMin: entero(c.alturaMin, 150, 210),
    exige: (c.exige ?? []).filter((e) => META.has(e.k)).map((e) => ({ k: e.k, p: Math.max(0, Math.min(99, Math.round(e.p))) })).slice(0, 4),
    pesos: Object.fromEntries((c.pesos ?? []).filter((x) => bloques.has(x.k) && x.w >= 0).map((x) => [x.k, Math.min(1, x.w)])),
    perfilEquipo: Object.keys(perfil).length ? perfil : { equilibrio: 1 },
    nombre: typeof c.nombre === "string" ? c.nombre.slice(0, 40) : "",
    n: entero(c.n, 3, 50) ?? PEDIDO_BASE.n,
  };
}

export async function POST(request: NextRequest) {
  if (!puedeMandar(request)) return NextResponse.json({ ok: false, error: "Hace falta sesión del cuerpo técnico." }, { status: 401 });
  let texto = "";
  try {
    texto = String((await request.json())?.texto ?? "").slice(0, 400).trim();
  } catch {
    return NextResponse.json({ ok: false, error: "Cuerpo ilegible." }, { status: 400 });
  }
  if (!texto) return NextResponse.json({ ok: false, error: "Escribe qué buscas." }, { status: 400 });

  const local = () => {
    const { pedido, entendido } = interpretaLocal(texto);
    return NextResponse.json({ ok: true, motor: "local", pedido, respuesta: entendido.length ? `Entendido: ${entendido.join(" · ")}.` : "No he reconocido filtros concretos: te enseño lo mejor de todas las ligas." });
  };
  if (!process.env.GEMINI_API_KEY) return local();

  const prompt = [
    "Eres el analista de datos del Real Madrid Castilla. Traduces lo que pide el cuerpo técnico a filtros de un buscador de jugadores o de equipos (datos de Wyscout de esta temporada).",
    "Devuelve SÓLO el JSON del esquema. Usa únicamente los valores de estas listas; si algo no se pide, no lo pongas.",
    `modo: «jugadores» o «equipos».`,
    `ligas de jugadores (slug): ${LIGAS_JUGADORES.map((l) => `${l.slug} = ${l.nombre}`).join("; ")}. «Las grandes ligas» o «la élite» = premier-league, laliga, serie-a, ligue-1. «Nuestra liga» o «la categoría» = primera-rfef-g2.`,
    `ligas de equipos (slug): laliga, premier-league, serie-a, primera-rfef-g1 (Primera RFEF grupo 1), primera-rfef-g2 (Primera RFEF grupo 2, la nuestra).`,
    `rol (jugadores): ${ROLES.map((r) => `${r.k} = ${r.nombre} (${r.dice.slice(0, 4).join(", ")})`).join("; ")}. «El 6» = pivote, «el 8» = interior, «el 10» = mediapunta, «el 9» = delantero, «el 4/5» = central, «el 2/3» = lateral, «el 7/11» = extremo.`,
    `pesos (jugadores): pesos de 0 a 1 de los bloques del perfil del puesto, sólo si piden algo de un bloque: ${Object.entries(PERFILES).map(([r, bs]) => `${r}: ${bs.map((b) => `${b.k} (${b.nombre})`).join(", ")}`).join(" | ")}.`,
    `exige (jugadores): métricas que tienen que estar altas, con percentil mínimo en su liga (70 si dicen «que destaque», 85 si dicen «de élite» o «muy»): ${METRICAS_JUGADOR.map((m) => `${m.k} = ${m.nombre}`).join("; ")}.`,
    `perfilEquipo (equipos): pesos de 0 a 1 de estos perfiles: ${PERFILES_EQUIPO.map((p) => `${p.k} = ${p.nombre}`).join("; ")}.`,
    "edadMin/edadMax en años («sub-21» = edadMax 21; «jóvenes» = edadMax 23). minutos = mínimo de minutos jugados (600 por defecto; «con muchos minutos» = 900). pie: «izquierdo» (zurdo) o «derecho». alturaMin en cm («alto» = 186). n = cuántos resultados (por defecto 25; si dicen «dame 6», 6). nombre = sólo si buscan a un jugador o equipo concreto.",
    "Traduce lo cualitativo SIEMPRE a pesos y exigencias: «que roben mucho / recuperen» = pesos del bloque de defensa 1 y exige accDef e interc 70; «que progrese / rompa líneas» = bloque de progresión 1 y exige progresivos 70; «buen pase / seguro» = seguridad 1 y exige pasesPct 70; «goleador» = gol 1 y exige goles_np 70; «regateador / desborde» = desborde 1 y exige regates 70; «fuerte por arriba» = exige aereosPct 70; «creativo» = creacion 1 y exige xa 70. Los bloques que no se piden, 0.4.",
    "respuesta: una o dos frases en castellano de España, como un analista de un cuerpo técnico, diciendo qué vas a buscar y con qué criterio (sin inventar nombres ni cifras: los resultados los saca la pantalla).",
    `Lo que pide: «${texto}»`,
  ].join("\n");

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    for (const model of MODELOS) {
      try {
        const r = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: { temperature: 0.1, responseMimeType: "application/json", responseJsonSchema: ESQUEMA },
        });
        const crudo = JSON.parse(r.text ?? "{}") as Crudo;
        return NextResponse.json({ ok: true, motor: model, pedido: limpia(crudo), respuesta: String(crudo.respuesta ?? "").slice(0, 400) });
      } catch (error) {
        console.warn(`[buscador] ${model} no ha contestado`, (error as { status?: number })?.status ?? error);
      }
    }
  } catch (error) {
    console.warn("[buscador] Gemini no ha contestado", error);
  }
  return local();
}
