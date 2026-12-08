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
 * - `elige` (08/12/2026): elige en el siguiente desplegable aún no usado la
 *   opción con esas palabras; va en orden con los `pulsa`
 *   (/condicional?vista=comparar#elige=carvajal&pulsa=Otro%20jugador&elige=ciria).
 * - Al llegar, el título queda justo debajo de la cabecera y las tiras pegadas
 *   (midiéndolas), no a media pantalla.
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

/** `pasos`, en orden: pulsar un botón o elegir en un desplegable (08/12/2026: «comparar Carvajal con Ciria»). */
type Paso = { tipo: "pulsa" | "elige"; texto: string };
type Encargo = { camino: string; ir: string[]; pasos: Paso[]; firma: string };

let pendiente: Encargo | null = null;

const pliega = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

/** Lee `#ir=…&pulsa=…&elige=…` de un ancla (con o sin «#»), en su orden; null si no es de las nuestras. */
function encargoDe(camino: string, hash: string): Encargo | null {
  const h = hash.replace(/^#/, "");
  if (!/^(ir|pulsa|elige)=/.test(h)) return null;
  const q = new URLSearchParams(h);
  const ir = q.getAll("ir").filter(Boolean);
  const pasos: Paso[] = [...q.entries()].filter(([k, v]) => (k === "pulsa" || k === "elige") && v).map(([k, v]) => ({ tipo: k as Paso["tipo"], texto: v }));
  if (!ir.length && !pasos.length) return null;
  return { camino, ir, pasos, firma: `${camino}#${h}` };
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

/**
 * Elige en un desplegable aún no usado la opción que lleve esas palabras
 * («Carvajal» en «Jugador A», luego «Ciria» en «Jugador B»). Con el `value`
 * nativo y el aviso `change`, que es lo que escucha React.
 */
function elige(buscado: string, usados: Set<HTMLSelectElement>): boolean {
  const ws = pliega(buscado).split(" ").filter(Boolean);
  if (!ws.length) return false;
  for (const sel of document.querySelectorAll<HTMLSelectElement>("select")) {
    if (usados.has(sel) || sel.disabled || fuera(sel) || !visible(sel)) continue;
    const opcion = [...sel.options].find((o) => {
      const tiene = new Set(pliega(o.textContent ?? "").split(" "));
      return ws.every((w) => tiene.has(w));
    });
    if (!opcion) continue;
    usados.add(sel);
    if (sel.value !== opcion.value) {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(sel, opcion.value);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    return true;
  }
  return false;
}

/**
 * Lo que tapan arriba la cabecera y las tiras pegadas (fijas o `sticky`),
 * apiladas (08/12/2026, jueces: el título quedaba debajo de la cabecera).
 */
function alturaCabecera(): number {
  const x = Math.round(window.innerWidth / 2);
  let y = 0;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    let tope = y;
    for (const el of document.elementsFromPoint(x, y + 2)) {
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const pos = getComputedStyle(a).position;
        if (pos !== "fixed" && pos !== "sticky") continue;
        const r = a.getBoundingClientRect();
        if (r.top <= y + 2 && r.bottom > tope && r.height < window.innerHeight * 0.4) tope = r.bottom;
        break;
      }
    }
    if (tope <= y) break;
    y = tope;
  }
  return Math.min(y, window.innerHeight * 0.4);
}

/** El título justo debajo de la cabecera, con un respiro de 12 px. */
function alinea(el: HTMLElement, suave: boolean) {
  const margen = Math.round(alturaCabecera() + 12);
  el.style.scrollMarginTop = `${margen}px`;
  el.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
  return margen;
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
      /* 08/12/2026 (jueces): el título bajo la cabecera fija, no a media pantalla. */
      alinea(el, !quieto);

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
          /* Ya bajo la cabecera (08/12/2026): se vuelve a colocar si se ha movido o si al bajar se pegó otra tira arriba. */
          const r = el.getBoundingClientRect();
          const objetivo = alturaCabecera() + 12;
          if (Math.abs(r.top - objetivo) > 40) alinea(el, false);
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
      const pasos = [...encargo.pasos];
      const usados = new Set<HTMLSelectElement>();
      const firma = encargo.firma;

      const paso = () => {
        if (enCurso !== firma || window.location.pathname !== encargo.camino) return;
        const aTiempo = Date.now() - desde < PLAZO_MS;

        /* Primero, lo que hay que pulsar o elegir (abrir la vista de un jugador, el jugador B…), por orden. */
        if (pasos.length) {
          const p = pasos[0];
          let hecho = false;
          if (p.tipo === "elige") hecho = elige(p.texto, usados);
          else {
            const boton = buscaPulsable(p.texto);
            if (boton) {
              boton.click();
              hecho = true;
            }
          }
          if (hecho) {
            pasos.shift();
            reloj = window.setTimeout(paso, TRAS_PULSAR_MS);
            return;
          }
          if (aTiempo) {
            reloj = window.setTimeout(paso, PASO_MS);
            return;
          }
          /* No apareció: se sigue con el título, si lo hay. */
          pasos.length = 0;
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
