/**
 * PRUEBA DE lib/acceso/guardia.ts (27/12/2026): `node scripts/prueba-guardia.mjs`.
 *
 * Firma las cookies como scripts/agentes/captura-areas.cjs (admin) y como
 * lib/quiniela/sesion.ts (cuerpo técnico), con secretos INVENTADOS puestos en
 * este proceso. No toca ninguna base: `@/lib/docStore` se cambia por uno de
 * mentira (en la carpeta temporal) que contesta `secreto:acceso` con la versión
 * v1 del código de jugadores y se niega a escribir. OJO: sin ese cambio,
 * lib/datos/cliente.cjs busca DATOS_PG_URL en .env.local y lee la base de verdad.
 */
import { createHmac } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createJiti } from "jiti";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-de-prueba";
process.env.QUINIELA_SECRET = "secreto-de-prueba";
const falso = path.join(mkdtempSync(path.join(tmpdir(), "guardia-")), "docStore.mjs");
writeFileSync(
  falso,
  `export async function readDoc(key) { if (key !== "secreto:acceso") throw new Error("prueba: " + key); return { data: { jugadores: { version: "v1" } }, updatedAt: null }; }
export async function writeDoc() { throw new Error("prueba: no se escribe"); }
`,
);

const jiti = createJiti(import.meta.url, { alias: { "@/lib/docStore": falso, "@": RAIZ } });
const { sesionDe, exigeSesion } = await jiti.import(path.join(RAIZ, "lib/acceso/guardia.ts"));
const { creaSesionJugador, firmaInterna } = await jiti.import(path.join(RAIZ, "lib/acceso/sesion.ts"));
const { NextRequest } = await jiti.import("next/server");

const env = process.env;
/* Igual que captura-areas.cjs. */
const admin = (caduca = Date.now() + 6 * 3_600_000) => {
  const cuerpo = `admin.${caduca}`;
  return `${cuerpo}.${createHmac("sha256", `admin:${env.QUINIELA_SECRET ?? env.SUPABASE_SERVICE_ROLE_KEY}`).update(cuerpo).digest("base64url")}`;
};
/* Igual que lib/quiniela/sesion.ts con QUINIELA_SECRET. */
const quiniela = () => {
  const cuerpo = `victor.${Date.now() + 86_400_000}`;
  return `${cuerpo}.${createHmac("sha256", env.QUINIELA_SECRET).update(cuerpo).digest("base64url")}`;
};

const pide = (ruta, { metodo = "GET", cookie, cabeceras = {}, plano = false } = {}) => {
  const init = { method: metodo, headers: { ...(cookie ? { cookie } : {}), ...cabeceras } };
  const url = `http://localhost:3000${ruta}`;
  return plano ? new Request(url, init) : new NextRequest(url, init);
};
const estado = async (req, opciones) => (await exigeSesion(req, opciones))?.status ?? "pasa";

let fallos = 0;
const espera = (nombre, real, esperado) => {
  const bien = real === esperado;
  if (!bien) fallos += 1;
  console.log(`${bien ? "ok   " : "FALLA"} ${nombre}: ${real}${bien ? "" : ` (esperaba ${esperado})`}`);
};

const jugador = creaSesionJugador("v1");

espera("sin cookie, escribir valoraciones", await estado(pide("/api/ratings/save", { metodo: "POST" })), 401);
espera("admin firmado como captura-areas", (await sesionDe(pide("/api/ratings/load", { cookie: `admin_sesion=${admin()}` })))?.tipo, "admin");
espera("admin pasa", await estado(pide("/api/ratings/save", { metodo: "POST", cookie: `admin_sesion=${admin()}` })), "pasa");
espera("admin con la firma tocada", await estado(pide("/api/ratings/load", { cookie: `admin_sesion=${admin()}x` })), 401);
espera("admin caducado", await estado(pide("/api/ratings/load", { cookie: `admin_sesion=${admin(Date.now() - 1000)}` })), 401);
espera("cuerpo técnico (quiniela)", (await sesionDe(pide("/api/docs?key=tactics", { cookie: `quiniela_sesion=${quiniela()}` })))?.tipo, "staff");
espera("jugador lee rivales", await estado(pide("/api/rivals", { cookie: `jugador_sesion=${jugador}` })), "pasa");
espera("jugador lee valoraciones", await estado(pide("/api/ratings/load", { cookie: `jugador_sesion=${jugador}` })), 403);
espera("jugador lee un doc vetado", await estado(pide("/api/docs?key=tactics", { cookie: `jugador_sesion=${jugador}` })), 403);
espera("jugador escribe un doc", await estado(pide("/api/docs", { metodo: "POST", cookie: `jugador_sesion=${jugador}` })), 403);
espera("jugador con un código viejo (v0)", await estado(pide("/api/rivals", { cookie: `jugador_sesion=${creaSesionJugador("v0")}` })), 401);
espera("jugador con { jugador: false }", await estado(pide("/api/rivals", { cookie: `jugador_sesion=${jugador}` }), { jugador: false }), 403);
espera("staff y jugador a la vez: manda el staff", (await sesionDe(pide("/api/ratings/load", { cookie: `jugador_sesion=${jugador}; quiniela_sesion=${quiniela()}` })))?.tipo, "staff");
espera("máquina con x-plataforma-interna", (await sesionDe(pide("/api/docs", { metodo: "POST", cabeceras: { "x-plataforma-interna": firmaInterna() } })))?.tipo, "interna");
espera("cabecera interna falsa", await estado(pide("/api/docs", { metodo: "POST", cabeceras: { "x-plataforma-interna": "falsa" } })), 401);
espera("ruta pública (calendario) sin cookie", await estado(pide("/api/docs?key=castilla:calendario")), "pasa");
espera("Request plano con cookie admin", await estado(pide("/api/alertas", { metodo: "POST", cookie: `otra=1; admin_sesion=${admin()}`, plano: true })), "pasa");
espera("Request plano sin cookie", await estado(pide("/api/alertas", { metodo: "POST", plano: true })), 401);

console.log(fallos ? `\n${fallos} fallo(s).` : "\nTodo bien.");
process.exit(fallos ? 1 : 0);
