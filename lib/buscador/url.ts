/*
| EL BUSCADOR EN LA DIRECCIÓN (04/12/2026): lo que se ha pedido va a la URL
| con parámetros cortos, para compartirlo con un enlace; al abrirlo se
| restaura. Sólo se escribe lo que no es de serie.
|   m=e (equipos) · l=ligas · r=puesto («-» = todos) · e1/e2 edad · mi minutos
|   p=z|d pie · a altura · w pesos (k:0.5,…) · x exige (k:70,…) · aj=0 sin
|   ajuste · pe perfil de equipo · n nombre · c parecidos a (id) · s elegido
|   (id) · o orden («-» delante = de menor a mayor)
*/

import { LIGAS_JUGADORES, META, PEDIDO_BASE, ROLES, type Pedido, type Rol } from "@/lib/buscador/modelo";

/* Revisión 04/12: un enlace viejo o tocado a mano no deja la lista vacía ni pesos fuera de 0-1. */
const LIGAS_VALIDAS = new Set([...LIGAS_JUGADORES.map((l) => l.slug), "laliga", "premier-league", "serie-a", "primera-rfef-g1", "primera-rfef-g2"]);
const entre01 = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.max(0, Math.min(1, v))]));
import { ORDEN_BASE, type Orden } from "@/lib/buscador/orden";

export type EstadoUrl = { pedido: Pedido; sel: string | null; orden: Orden };

const pares = (o: Record<string, number>) =>
  Object.entries(o)
    .map(([k, v]) => `${k}:${Math.round(v * 100) / 100}`)
    .join(",");
const dePares = (t: string | null) => {
  const out: Record<string, number> = {};
  for (const par of (t ?? "").split(",")) {
    const [k, v] = par.split(":");
    const n = Number(v);
    if (k && Number.isFinite(n)) out[k] = n;
  }
  return out;
};
const entero = (t: string | null, a: number, b: number) => {
  const n = Number(t);
  return t != null && t !== "" && Number.isFinite(n) && n >= a && n <= b ? Math.round(n) : null;
};

export function aUrl({ pedido: p, sel, orden }: EstadoUrl): string {
  const q = new URLSearchParams();
  if (p.modo === "equipos") q.set("m", "e");
  if (p.ligas.length) q.set("l", p.ligas.join(","));
  if (p.modo === "jugadores") {
    if (p.rol !== PEDIDO_BASE.rol) q.set("r", p.rol ?? "-");
    if (p.edadMin != null) q.set("e1", String(p.edadMin));
    if (p.edadMax != null) q.set("e2", String(p.edadMax));
    if (p.minutos !== PEDIDO_BASE.minutos) q.set("mi", String(p.minutos));
    if (p.pie) q.set("p", p.pie === "izquierdo" ? "z" : "d");
    if (p.alturaMin != null) q.set("a", String(p.alturaMin));
    if (Object.keys(p.pesos).length) q.set("w", pares(p.pesos));
    if (p.exige.length) q.set("x", p.exige.map((e) => `${e.k}:${e.p}`).join(","));
    if (p.parecidoA) q.set("c", p.parecidoA);
  } else if (JSON.stringify(p.perfilEquipo) !== JSON.stringify(PEDIDO_BASE.perfilEquipo)) q.set("pe", pares(p.perfilEquipo));
  if (!p.ajusteLiga) q.set("aj", "0");
  if (p.nombre) q.set("n", p.nombre);
  if (p.n !== PEDIDO_BASE.n) q.set("k", String(p.n));
  if (sel) q.set("s", sel);
  if (orden.k !== ORDEN_BASE.k || orden.asc !== ORDEN_BASE.asc) q.set("o", `${orden.asc ? "-" : ""}${orden.k}`);
  return q.toString();
}

/** Lo que trae la dirección (null si no trae nada del buscador). */
export function deUrl(busqueda: string): EstadoUrl | null {
  const q = new URLSearchParams(busqueda);
  const conocidas = ["m", "l", "r", "e1", "e2", "mi", "p", "a", "w", "x", "c", "aj", "pe", "n", "k", "s", "o"];
  if (!conocidas.some((k) => q.has(k))) return null;
  const modo = q.get("m") === "e" ? "equipos" : "jugadores";
  const r = q.get("r");
  const rol: Rol | null = r == null ? PEDIDO_BASE.rol : r === "-" ? null : ROLES.find((x) => x.k === r)?.k ?? PEDIDO_BASE.rol;
  const pie = q.get("p") === "z" ? "izquierdo" : q.get("p") === "d" ? "derecho" : "";
  const exige = Object.entries(dePares(q.get("x"))).filter(([k]) => META.has(k)).map(([k, p]) => ({ k, p: Math.max(0, Math.min(99, Math.round(p))) }));
  const pe = entre01(dePares(q.get("pe")));
  const pedido: Pedido = {
    ...PEDIDO_BASE,
    modo,
    ligas: (q.get("l") ?? "").split(",").filter((l) => LIGAS_VALIDAS.has(l)),
    rol: modo === "jugadores" ? rol : PEDIDO_BASE.rol,
    edadMin: entero(q.get("e1"), 15, 45),
    edadMax: entero(q.get("e2"), 15, 45),
    minutos: entero(q.get("mi"), 0, 5000) ?? PEDIDO_BASE.minutos,
    pie,
    alturaMin: entero(q.get("a"), 150, 210),
    pesos: entre01(dePares(q.get("w"))),
    exige,
    ajusteLiga: q.get("aj") !== "0",
    perfilEquipo: Object.keys(pe).length ? pe : PEDIDO_BASE.perfilEquipo,
    nombre: (q.get("n") ?? "").slice(0, 60),
    n: entero(q.get("k"), 3, 200) ?? PEDIDO_BASE.n,
    parecidoA: q.get("c") || null,
  };
  const o = q.get("o");
  const orden: Orden = o ? { k: o.replace(/^-/, ""), asc: o.startsWith("-") } : ORDEN_BASE;
  return { pedido, sel: q.get("s") || null, orden };
}

/** Lo lee una vez, al montar (la pantalla sólo se pinta en el cliente, tras bajar los datos). */
export function leeUrl(): EstadoUrl | null {
  return typeof window === "undefined" ? null : deUrl(window.location.search);
}

/** Cambia la dirección sin recargar ni añadir historial (history.replaceState, que el router de Next sigue). */
export function escribeUrl(e: EstadoUrl) {
  if (typeof window === "undefined") return;
  const qs = aUrl(e);
  const nueva = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
  if (nueva !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", nueva);
}
