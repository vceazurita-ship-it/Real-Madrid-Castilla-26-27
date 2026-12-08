"use client";

/**
 * LLEVAR AL PUNTO DE LA PANTALLA (08/12/2026, buscador del menú).
 *
 * Petición del analista: que lo que se busca en Ctrl+K «me lleve a ese punto
 * de esa página». No todos los bloques tienen `id`, así que no se busca por
 * id: se busca por su TÍTULO, tal y como sale en pantalla.
 *
 * La dirección lo pide en el ancla, que no llega al servidor ni toca la
 * consulta de la pantalla (`?vista=`, `?equipo=`):
 *
 *   /setpieces#ir=Córner
 *   /analisis-goles?equipo=Real%20Jaén#ir=en%20vídeo&ir=vídeo
 *   /condicional#pulsa=Ver%20a%20carvajal&pulsa=Sus%20rupturas%20en%20vídeo
 *
 * - `ir` (uno o varios, por orden de preferencia): baja al primer título que
 *   lo contenga —sin acentos ni mayúsculas— y lo resalta un momento con el
 *   oro del club. Primero los títulos (h1–h6, `summary`, cabeceras de tabla,
 *   rótulos); si ninguno, el texto corto que lo lleve.
 * - `pulsa` (antes que `ir`): pulsa, uno tras otro, el botón o enlace cuyo
 *   texto o `title` lleve esas palabras («Ver a carvajal» abre su vista).
 *
 * Las pantallas cargan sus datos después: se reintenta cada 350 ms hasta 15 s.
 * Si no aparece, no se hace nada (la pantalla ya está abierta). Si el bloque
 * está dentro de un `<details>` cerrado, se abre. El ancla se quita de la
 * dirección en cuanto se lee: recargar no vuelve a bajar, y las pantallas que
 * leen su propio ancla (/ratings) no la ven.
 *
 * Se monta UNA vez en el layout, como la paleta. La paleta, además, lo avisa
 * con `encargaIrAlPunto` antes de navegar: así vale aunque la pantalla
 * reescriba su dirección al cargar.
 */

import { useEffect } from "react";

const PLAZO_MS = 15_000;
const PASO_MS = 350;
const TRAS_PULSAR_MS = 600;
const RESALTE_MS = 2_800;
const MIRA_MS = 500;

type Encargo = { camino: string; ir: string[]; pulsa: string[]; firma: string };

let pendiente: Encargo | null = null;

const pliega = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

/** Lee `#ir=…&pulsa=…` de un ancla (con o sin «#»); null si no es de las nuestras. */
function encargoDe(camino: string, hash: string): Encargo | null {
  const h = hash.replace(/^#/, "");
  if (!/^(ir|pulsa)=/.test(h)) return null;
  const q = new URLSearchParams(h);
  const ir = q.getAll("ir").filter(Boolean);
  const pulsa = q.getAll("pulsa").filter(Boolean);
  if (!ir.length && !pulsa.length) return null;
  return { camino, ir, pulsa, firma: `${camino}#${h}` };
}

/** Lo llama la paleta justo antes de navegar a `href`. */
export function encargaIrAlPunto(href: string) {
  try {
    const url = new URL(href, window.location.origin);
    pendiente = encargoDe(url.pathname, url.hash);
  } catch {
    pendiente = null;
  }
}

/* ------------------------------------------------------------------ */
/*  BUSCAR EN LA PÁGINA                                                */
/* ------------------------------------------------------------------ */

const TITULOS = "h1,h2,h3,h4,h5,h6,[role=heading],summary,legend,caption,th,dt,[data-titulo]";
const PULSABLES = "button,[role=button],[role=tab],a[href],summary,[role=option]";

/** Fuera: el menú lateral, la cabecera de navegación y los diálogos de la propia app que no son la pantalla. */
const fuera = (el: Element) => !!el.closest("aside, nav, [data-export-hide][role=dialog], .modal-veil");

/** Se ve, o está en un `<details>` cerrado (que se abrirá). */
function visible(el: HTMLElement) {
  if (el.getClientRects().length > 0) return true;
  const d = el.closest("details");
  return !!d && !d.open && (d.querySelector("summary")?.getClientRects().length ?? 0) > 0;
}

function nota(texto: string, buscado: string) {
  if (!texto || texto.length > 200) return 0;
  if (texto === buscado) return 100;
  if (texto.startsWith(buscado)) return 80;
  if (texto.includes(buscado)) return 60;
  const ws = buscado.split(" ");
  const tiene = new Set(texto.split(" "));
  return ws.length > 1 && ws.every((w) => tiene.has(w)) ? 40 : 0;
}

function buscaTitulo(buscado: string): HTMLElement | null {
  const b = pliega(buscado);
  if (b.length < 2) return null;
  let mejor: { el: HTMLElement; n: number; largo: number } | null = null;

  for (const el of document.querySelectorAll<HTMLElement>(TITULOS)) {
    if (fuera(el) || !visible(el)) continue;
    const t = pliega(el.textContent ?? "");
    const n = nota(t, b);
    if (n && (!mejor || n > mejor.n || (n === mejor.n && t.length < mejor.largo))) mejor = { el, n, largo: t.length };
  }
  if (mejor) return mejor.el;

  /* Sin título que lo lleve: el texto corto que lo diga (un rótulo, una pestaña). */
  const raiz = document.querySelector("main") ?? document.body;
  const paseo = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let nodo = paseo.nextNode(); nodo; nodo = paseo.nextNode()) {
    const padre = nodo.parentElement;
    if (!padre || padre.closest("script,style,svg title") || fuera(padre)) continue;
    if (!pliega(nodo.textContent ?? "").includes(b)) continue;
    const t = pliega(padre.textContent ?? "");
    if (t.length > 160 || !visible(padre)) continue;
    const n = nota(t, b);
    if (n && (!mejor || n > mejor.n || (n === mejor.n && t.length < mejor.largo))) mejor = { el: padre, n, largo: t.length };
  }
  return mejor?.el ?? null;
}

function buscaPulsable(buscado: string): HTMLElement | null {
  const ws = pliega(buscado).split(" ").filter(Boolean);
  if (!ws.length) return null;
  let mejor: { el: HTMLElement; largo: number } | null = null;
  for (const el of document.querySelectorAll<HTMLElement>(PULSABLES)) {
    if (fuera(el) || !visible(el)) continue;
    const t = pliega(`${el.getAttribute("title") ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.textContent ?? ""}`);
    const tiene = new Set(t.split(" "));
    if (!ws.every((w) => tiene.has(w))) continue;
    if (!mejor || t.length < mejor.largo) mejor = { el, largo: t.length };
  }
  return mejor?.el ?? null;
}

/** El trozo que se resalta: el bloque del título si cabe en la pantalla; si no, el propio título. */
function marcoDe(el: HTMLElement): HTMLElement {
  const bloque = el.closest<HTMLElement>("section, article, details, [data-bloque]");
  if (bloque && bloque !== document.body && bloque.getBoundingClientRect().height <= window.innerHeight * 0.9) return bloque;
  return el;
}

/* ------------------------------------------------------------------ */
/*  EL COMPONENTE                                                      */
/* ------------------------------------------------------------------ */

export function IrAlPunto() {
  useEffect(() => {
    let reloj: number | undefined;
    let quitaMarco: (() => void) | null = null;
    let enCurso = "";

    const corta = () => {
      window.clearTimeout(reloj);
      quitaMarco?.();
      quitaMarco = null;
    };

    const resalta = (el: HTMLElement) => {
      for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) if (!d.open) d.open = true;

      const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "center" });

      const marco = marcoDe(el);
      const antes = { outline: marco.style.outline, offset: marco.style.outlineOffset, transition: marco.style.transition, radius: marco.style.borderRadius };
      marco.style.transition = "outline-color 0.6s ease";
      marco.style.outline = "3px solid var(--rmcf-gold-ink, #C8A96B)";
      marco.style.outlineOffset = "4px";
      if (!antes.radius) marco.style.borderRadius = "12px";

      quitaMarco = () => {
        marco.style.outline = antes.outline;
        marco.style.outlineOffset = antes.offset;
        marco.style.transition = antes.transition;
        marco.style.borderRadius = antes.radius;
      };
      reloj = window.setTimeout(() => {
        quitaMarco?.();
        quitaMarco = null;
      }, RESALTE_MS);

      /* 08/12/2026: la pantalla sigue cargando bloques por encima tras el salto (la ficha del
         rival) y el destino se quedaba abajo. Durante 3 s se vuelve a centrar si se ha movido,
         salvo que quien mira ya haya tocado la página (rueda, dedo o teclado). */
      let tocado = false;
      const toca = () => { tocado = true; };
      const opciones = { passive: true, once: true } as const;
      window.addEventListener("wheel", toca, opciones);
      window.addEventListener("touchstart", toca, opciones);
      window.addEventListener("keydown", toca, opciones);
      for (const ms of [700, 1500, 2300, 3100]) {
        window.setTimeout(() => {
          if (tocado || !el.isConnected) return;
          const r = el.getBoundingClientRect();
          const centro = window.innerHeight / 2;
          if (Math.abs(r.top + r.height / 2 - centro) > 160) el.scrollIntoView({ behavior: "auto", block: "center" });
        }, ms);
      }
      window.setTimeout(() => {
        window.removeEventListener("wheel", toca);
        window.removeEventListener("touchstart", toca);
        window.removeEventListener("keydown", toca);
      }, 3500);
    };

    const empieza = (encargo: Encargo) => {
      corta();
      enCurso = encargo.firma;
      const desde = Date.now();
      const pulsa = [...encargo.pulsa];
      const firma = encargo.firma;

      const paso = () => {
        if (enCurso !== firma || window.location.pathname !== encargo.camino) return;
        const aTiempo = Date.now() - desde < PLAZO_MS;

        /* Primero, lo que hay que pulsar (abrir la vista de un jugador…), por orden. */
        if (pulsa.length) {
          const boton = buscaPulsable(pulsa[0]);
          if (boton) {
            pulsa.shift();
            boton.click();
            reloj = window.setTimeout(paso, TRAS_PULSAR_MS);
            return;
          }
          if (aTiempo) {
            reloj = window.setTimeout(paso, PASO_MS);
            return;
          }
          /* No apareció: se sigue con el título, si lo hay. */
          pulsa.length = 0;
        }

        if (!encargo.ir.length) return;
        for (const texto of encargo.ir) {
          const el = buscaTitulo(texto);
          if (el) {
            resalta(el);
            return;
          }
        }
        if (Date.now() - desde < PLAZO_MS) reloj = window.setTimeout(paso, PASO_MS);
      };

      paso();
    };

    const mira = () => {
      const { pathname, search, hash } = window.location;
      const delAncla = encargoDe(pathname, hash);

      if (delAncla) {
        /* Se quita de la dirección (conservando el estado del router). */
        try {
          window.history.replaceState(window.history.state, "", `${pathname}${search}`);
        } catch {
          /* Sin dirección que tocar: se sigue igual. */
        }
        if (pendiente?.firma === delAncla.firma) pendiente = null;
        empieza(delAncla);
        return;
      }

      if (pendiente && pendiente.camino === pathname) {
        const encargo = pendiente;
        pendiente = null;
        empieza(encargo);
      }
    };

    mira();
    const vigia = window.setInterval(mira, MIRA_MS);
    window.addEventListener("hashchange", mira);

    return () => {
      window.clearInterval(vigia);
      window.removeEventListener("hashchange", mira);
      enCurso = "";
      corta();
    };
  }, []);

  return null;
}
