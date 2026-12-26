/**
 * EL CREADOR DE TAREAS APRENDE DE LA CASA (26/12/2026).
 *
 * Con el Excel de contenidos semanales ya volcado en el registro de tareas,
 * la hoja dice cómo trabaja de verdad este cuerpo técnico: qué tipos usa en
 * cada MD, cuánto dura una tarea (de mediana 12-14′, no los 25′ que salían
 * del manual), qué formatos y con qué palabras escribe los contenidos. Esto
 * es lo puro (sin pantalla), lo usan la página y el hook:
 *
 * - `perfilesPorMd`: por MD, sesiones, tareas por sesión, minutos por sesión,
 *   la duración típica de UNA tarea (mediana y cuartiles), los tipos con su
 *   duración, los formatos y los contenidos más escritos.
 * - `tiposDeLaHoja`: los tipos con el nombre exacto de la hoja, por uso.
 * - `parecidasDelRegistro` / `delRegistroParaPedido`: «como la que hicisteis
 *   el 23/11», con su enlace a /microcycles?micro=N&md=MD-x.
 * - `encajeEnElDia`: si la tarea cuadra con el día (m²/jugador, intensidad,
 *   duración de la casa) y con lo ya planeado hoy (tipo repetido, sesión que
 *   se pasa de minutos).
 * - `tareaAlMicro`: la tarea con las columnas del editor del microciclo, para
 *   «Añadir al microciclo de hoy» (como borrador: nunca escribe en la hoja).
 */

import {
  MDS,
  deCampo,
  m2PorJugadorPro,
  minutosDeTrabajo,
  minutosTexto,
  tipoDeLaCasa,
  type HoyCasa,
  type PerfilMdCasa,
  type TareaPro,
} from "./tareas-pro";
import type { TareaAlMicro } from "./pendientes-micro";

/** Lo que se lee de cada fila del registro (`RegistroTarea` lo cumple). */
export type FilaCasa = {
  temporada: string;
  micro: number;
  rival: string;
  md: string;
  fecha: string;
  tarea: string;
  tipoTarea: string;
  fase: string;
  formato: string;
  contenidoPrincipal: string;
  contenidoSecundario: string;
  tiempo: number;
  intensidad: number;
  evaluacion?: number;
  analisisPost?: string;
};

const llano = (s: string) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const claveMd = (md: string) => String(md ?? "").trim().toUpperCase().replace(/\s+/g, "");
const esPartido = (f: Pick<FilaCasa, "tarea" | "tipoTarea" | "fase">) => /-COMP$/i.test(f.tarea) || /competici/i.test(f.tipoTarea) || /competici/i.test(f.fase);
const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};
const cuantil = (v: number[], q: number) => {
  if (!v.length) return 0;
  const o = [...v].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.max(0, Math.round(q * (o.length - 1))))];
};
const masUsados = (v: string[], tope: number) => {
  const n = new Map<string, { t: string; n: number }>();
  for (const x of v) {
    const t = x.trim();
    if (!t) continue;
    const k = llano(t);
    const e = n.get(k) ?? { t, n: 0 };
    e.n += 1;
    n.set(k, e);
  }
  return [...n.values()].sort((a, b) => b.n - a.n).slice(0, tope);
};

/** «20/08/2026» o «2026-08-20» → «2026-08-20». */
export function fechaIso(f: string) {
  const t = String(f ?? "").trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const b = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  return b ? `${b[3]}-${b[2].padStart(2, "0")}-${b[1].padStart(2, "0")}` : "";
}
/** «2026-11-23» → «23/11». */
export const fechaCortaCasa = (iso: string) => (iso ? `${Number(iso.slice(8, 10))}/${iso.slice(5, 7)}` : "");

/* ------------------------------------------------------------------ */
/*  PERFIL POR MD                                                      */
/* ------------------------------------------------------------------ */

/** Cómo trabaja la casa en cada MD (sólo tareas de entreno con tiempo escrito). */
export function perfilesPorMd(filas: FilaCasa[]): Record<string, PerfilMdCasa> {
  const porMd = new Map<string, FilaCasa[]>();
  for (const f of filas) {
    const md = claveMd(f.md);
    if (!md || esPartido(f) || !(f.tiempo > 0) || f.tiempo > 60) continue;
    porMd.set(md, [...(porMd.get(md) ?? []), f]);
  }
  const salida: Record<string, PerfilMdCasa> = {};
  for (const [md, lista] of porMd) {
    if (lista.length < 4) continue;
    const sesiones = new Map<string, { n: number; min: number }>();
    for (const f of lista) {
      const k = `${f.temporada}|${f.micro}|${f.fecha}`;
      const s = sesiones.get(k) ?? { n: 0, min: 0 };
      s.n += 1;
      s.min += f.tiempo;
      sesiones.set(k, s);
    }
    const ses = [...sesiones.values()];
    const tiempos = lista.map((f) => f.tiempo);
    const porTipo = new Map<string, number[]>();
    for (const f of lista) {
      const t = tipoDeLaCasa(f.tipoTarea);
      if (!t) continue;
      porTipo.set(t, [...(porTipo.get(t) ?? []), f.tiempo]);
    }
    salida[md] = {
      md,
      sesiones: ses.length,
      tareas: lista.length,
      tareasSesion: Math.round((lista.length / Math.max(1, ses.length)) * 10) / 10,
      minutosSesion: Math.round(mediana(ses.map((s) => s.min))),
      minutosTarea: Math.round(mediana(tiempos)),
      rango: [Math.round(cuantil(tiempos, 0.25)), Math.round(cuantil(tiempos, 0.75))],
      tipos: [...porTipo.entries()]
        .map(([tipo, v]) => ({ tipo, n: v.length, minutos: Math.round(mediana(v)) }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 8),
      formatos: masUsados(
        lista.map((f) => f.formato),
        10,
      ).map((x) => x.t),
      contenidos: masUsados(
        lista.map((f) => f.contenidoPrincipal),
        10,
      ).map((x) => x.t),
    };
  }
  return salida;
}

/** Los tipos de tarea con el nombre de la hoja, del más usado al menos (sin el partido). */
export function tiposDeLaHoja(filas: FilaCasa[]) {
  return masUsados(
    filas.filter((f) => !esPartido(f)).map((f) => tipoDeLaCasa(f.tipoTarea)),
    20,
  )
    .filter((x) => x.n >= 2)
    .map((x) => x.t);
}

/* ------------------------------------------------------------------ */
/*  TAREAS PARECIDAS DEL REGISTRO                                      */
/* ------------------------------------------------------------------ */

const VACIAS = new Set(
  "quiero trabajar tarea tareas para como entre desde hacia hasta sobre tras todo todos toda muy mas menos donde cuando porque sobre nuestro nuestra nuestros equipo juego jugar balon partido campo zona zonas espacio dentro fuera antes despues vamos hacer cada".split(" "),
);
/** Raíces de las palabras con sentido (5 letras: «presión»/«presionar» → «presi»), con los sinónimos de la casa. */
function raices(s: string) {
  const t = llano(s)
    .replace(/\b3(er|º|o)?\b/g, "tercer")
    .replace(/\btad\b/g, "transicion ataque defensa")
    .replace(/\bpress\b/g, "presion")
    .replace(/\babp\b/g, "balon parado")
    .replace(/\bcp\b/g, "posicional")
    .replace(/\bcr\b/g, "rapido");
  return new Set(
    t
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length > 3 && !VACIAS.has(p))
      .map((p) => p.slice(0, 5)),
  );
}

const jugadoresDeFormato = (f: string) => {
  const m = String(f ?? "").match(/(\d+)\s*v\s*(\d+)(?:\s*\+\s*(\d+))?/i);
  return m ? Number(m[1]) + Number(m[2]) + Number(m[3] ?? 0) : 0;
};

export type Parecida = {
  fecha: string;
  md: string;
  micro: number;
  rival: string;
  tipo: string;
  formato: string;
  contenido: string;
  secundario: string;
  tiempo: number;
  valoracion: number;
  analisis: string;
  /** Al microciclo en /microcycles. */
  href: string;
  /** Por qué se parece («mismo tipo», «Último tercio»…). */
  por: string[];
  puntos: number;
};

function aParecida(f: FilaCasa, puntos: number, por: string[]): Parecida {
  const md = claveMd(f.md);
  return {
    fecha: fechaIso(f.fecha),
    md,
    micro: f.micro,
    rival: f.rival,
    tipo: tipoDeLaCasa(f.tipoTarea),
    formato: f.formato,
    contenido: f.contenidoPrincipal,
    secundario: f.contenidoSecundario,
    tiempo: f.tiempo,
    valoracion: f.evaluacion ?? 0,
    analisis: f.analisisPost ?? "",
    href: f.micro > 0 ? `/microcycles?micro=${f.micro}${md ? `&md=${encodeURIComponent(md)}` : ""}` : "/microcycles",
    por,
    puntos,
  };
}

function mejores(cands: Parecida[], tope: number) {
  const vistas = new Set<string>();
  const out: Parecida[] = [];
  for (const c of cands.sort((a, b) => b.puntos - a.puntos || b.fecha.localeCompare(a.fecha))) {
    const k = llano(`${c.tipo}|${c.formato}|${c.contenido}|${c.secundario}`);
    if (vistas.has(k)) continue;
    vistas.add(k);
    out.push(c);
    if (out.length >= tope) break;
  }
  return out;
}

/** Las tareas del registro que más se parecen a una propuesta (tipo, contenido, formato, fase y MD). */
export function parecidasDelRegistro(t: Pick<TareaPro, "tipo" | "fase" | "md" | "titulo" | "objetivoPrincipal" | "objetivosSecundarios" | "jugadores">, filas: FilaCasa[], tope = 2): Parecida[] {
  const tipo = llano(tipoDeLaCasa(t.tipo));
  const quiero = raices(`${t.objetivoPrincipal} ${t.objetivosSecundarios.join(" ")} ${t.titulo}`);
  const n = deCampo(t).length;
  const cands: Parecida[] = [];
  for (const f of filas) {
    if (esPartido(f) || !f.tipoTarea || !(f.contenidoPrincipal || f.contenidoSecundario)) continue;
    const por: string[] = [];
    let s = 0;
    const mismoTipo = llano(tipoDeLaCasa(f.tipoTarea)) === tipo;
    if (mismoTipo) {
      s += 4;
      por.push("mismo tipo");
    }
    const suyas = raices(`${f.contenidoPrincipal} ${f.contenidoSecundario}`);
    let comunes = 0;
    for (const r of quiero) if (suyas.has(r)) comunes += 1;
    s += Math.min(6, comunes * 2);
    if (comunes) por.push(f.contenidoPrincipal || f.contenidoSecundario);
    if (f.fase && llano(f.fase) === llano(t.fase)) s += 1.5;
    const nf = jugadoresDeFormato(f.formato);
    if (nf && n && Math.abs(nf - n) <= 2) {
      s += 1.5;
      por.push(f.formato);
    }
    if (t.md && claveMd(f.md) === t.md) s += 1;
    if ((f.evaluacion ?? 0) >= 8) s += 0.5;
    if (s >= 6.5 && (comunes > 0 || mismoTipo)) cands.push(aParecida(f, s, por));
  }
  return mejores(cands, tope);
}

/** Al escribir el pedido: lo que ya se ha hecho en la casa para eso (sale al momento, sin IA). */
export function delRegistroParaPedido(filas: FilaCasa[], pedido: string, md: string, tope = 3): Parecida[] {
  const quiero = raices(pedido);
  if (!quiero.size) return [];
  const cands: Parecida[] = [];
  for (const f of filas) {
    if (esPartido(f) || !f.tipoTarea || !(f.contenidoPrincipal || f.contenidoSecundario)) continue;
    const suyas = raices(`${f.contenidoPrincipal} ${f.contenidoSecundario} ${f.fase}`);
    let comunes = 0;
    for (const r of quiero) if (suyas.has(r)) comunes += 1;
    if (!comunes) continue;
    let s = comunes * 3;
    if (md && claveMd(f.md) === md) s += 2;
    if ((f.evaluacion ?? 0) >= 8) s += 1;
    if (f.tiempo > 0) s += 0.5;
    if (f.formato) s += 0.5;
    cands.push(aParecida(f, s, []));
  }
  /* Exige que case al menos la mitad de lo pedido si se pidió más de una cosa. */
  const minimo = quiero.size >= 3 ? 6 : 3;
  return mejores(
    cands.filter((c) => c.puntos >= minimo),
    tope,
  );
}

/* ------------------------------------------------------------------ */
/*  ENCAJE EN EL DÍA                                                   */
/* ------------------------------------------------------------------ */

/** Lo que pide cada día (periodización táctica de la casa: `MDS`). */
export const OBJETIVO_MD: Record<string, { m2: [number, number]; intensidad: [number, number] }> = {
  "MD+1": { m2: [90, 300], intensidad: [3, 6] },
  "MD-5": { m2: [70, 220], intensidad: [5, 7] },
  "MD-4": { m2: [40, 90], intensidad: [7, 9] },
  "MD-3": { m2: [120, 250], intensidad: [7, 9] },
  "MD-2": { m2: [110, 320], intensidad: [6, 8] },
  "MD-1": { m2: [40, 250], intensidad: [3, 6] },
};

export type Encaje = { nivel: "bien" | "ojo" | "choca"; texto: string };

/**
 * ¿Cuadra con el día? Espacio por jugador e intensidad contra el perfil del
 * MD, la duración contra la de la casa, y lo ya planeado hoy (mismo tipo,
 * mismo contenido, minutos de la sesión).
 */
export function encajeEnElDia(t: TareaPro, md: string, perfil: PerfilMdCasa | null | undefined, hoy: HoyCasa | null | undefined): Encaje[] {
  const out: Encaje[] = [];
  const obj = OBJETIVO_MD[md];
  const m2 = m2PorJugadorPro(t);
  if (obj && m2 > 0) {
    if (m2 < obj.m2[0] * 0.8 || m2 > obj.m2[1] * 1.25) out.push({ nivel: "ojo", texto: `${m2} m²/j: en ${md} se buscan ${obj.m2[0]}-${obj.m2[1]}` });
    else out.push({ nivel: "bien", texto: `${m2} m²/j, de ${md}` });
  }
  if (obj) {
    const [a, b] = obj.intensidad;
    if ((md === "MD-1" || md === "MD+1") && t.intensidad >= 8) out.push({ nivel: "choca", texto: `Intensidad ${t.intensidad}: demasiado para un ${md}` });
    else if ((md === "MD-4" || md === "MD-3") && t.intensidad <= 4) out.push({ nivel: "choca", texto: `Intensidad ${t.intensidad}: se queda corta para un ${md}` });
    else if (t.intensidad < a - 1 || t.intensidad > b + 1) out.push({ nivel: "ojo", texto: `Intensidad ${t.intensidad}: en ${md}, ${a}-${b}` });
  }
  const min = minutosDeTrabajo(t);
  if (perfil && perfil.md === md) {
    const delTipo = perfil.tipos.find((x) => llano(x.tipo) === llano(t.tipo));
    const ref = delTipo && delTipo.n >= 3 ? delTipo.minutos : perfil.minutosTarea;
    const base = delTipo && delTipo.n >= 3 ? `un ${t.tipo} en ${md}` : `una tarea en ${md}`;
    if (min > Math.max(ref * 1.5, perfil.rango[1] * 1.3)) out.push({ nivel: "ojo", texto: `${minutosTexto(min)} de trabajo: en la casa ${base} dura ~${ref}′` });
    else if (min < Math.min(ref * 0.5, perfil.rango[0] * 0.7)) out.push({ nivel: "ojo", texto: `${minutosTexto(min)}: corta para ${base} (~${ref}′)` });
    else out.push({ nivel: "bien", texto: `${minutosTexto(min)}, lo de la casa (~${ref}′)` });
  }
  if (hoy && hoy.md === md && hoy.tareas.length) {
    const mio = raices(`${t.objetivoPrincipal} ${t.objetivosSecundarios.join(" ")}`);
    const repetida = hoy.tareas.find((h) => {
      if (llano(tipoDeLaCasa(h.tipo)) !== llano(t.tipo)) return false;
      const suyas = raices(h.contenido);
      for (const r of mio) if (suyas.has(r)) return true;
      return false;
    });
    const mismoTipo = hoy.tareas.find((h) => llano(tipoDeLaCasa(h.tipo)) === llano(t.tipo));
    if (repetida) out.push({ nivel: "choca", texto: `Repite lo de hoy: ${repetida.tipo}${repetida.contenido ? ` · ${repetida.contenido}` : ""}` });
    else if (mismoTipo) out.push({ nivel: "ojo", texto: `Hoy ya hay un ${mismoTipo.tipo}${mismoTipo.tiempo ? ` (${mismoTipo.tiempo}′)` : ""}` });
    const yaMin = hoy.tareas.reduce((s, h) => s + (h.tiempo ?? 0), 0);
    const total = Math.round(yaMin + min);
    if (perfil && perfil.md === md && yaMin > 0 && total > perfil.minutosSesion * 1.25) out.push({ nivel: "ojo", texto: `La sesión pasaría a ${total}′ (lo habitual en ${md}: ${perfil.minutosSesion}′)` });
  }
  return out;
}

/** Lo peor del encaje (para la pastilla de la tarjeta). */
export const nivelDeEncaje = (e: Encaje[]): Encaje["nivel"] => (e.some((x) => x.nivel === "choca") ? "choca" : e.some((x) => x.nivel === "ojo") ? "ojo" : "bien");

/** El pedido de cambio que arregla lo que no encaja (un toque). */
export function pedidoParaEncajar(t: TareaPro, md: string, e: Encaje[], perfil: PerfilMdCasa | null | undefined) {
  const malos = e.filter((x) => x.nivel !== "bien").map((x) => x.texto);
  if (!malos.length) return "";
  const foco = MDS.find((m) => m.k === md)?.foco ?? "";
  return `Encájala en el ${md} de la casa${perfil?.md === md ? ` (una tarea dura ~${perfil.minutosTarea}′ de trabajo)` : ""}: ${malos.join("; ")}. ${foco ? `Perfil del día: ${foco}.` : ""} Cambia lo justo (series, minutos, espacio, intensidad o tipo) y mantén la idea.`;
}

/* ------------------------------------------------------------------ */
/*  AL MICROCICLO (BORRADOR)                                           */
/* ------------------------------------------------------------------ */

/** El formato como lo escribe la hoja: «8v8+2» (sin porteros). */
export function formatoDeHoja(t: Pick<TareaPro, "jugadores">) {
  const de = (eq: string) => t.jugadores.filter((j) => j.equipo === eq && !j.portero).length;
  const c = de("C");
  return `${de("A")}v${de("B")}${c ? `+${c}` : ""}`;
}

/** Lo que pide el editor del microciclo, con las columnas de la hoja (`TareaNueva` parcial). */
export function tareaAlMicro(t: TareaPro): TareaAlMicro {
  return {
    tipoTarea: tipoDeLaCasa(t.tipo),
    fase: t.fase,
    formato: formatoDeHoja(t),
    jugadores: t.jugadores.length,
    nJug: t.jugadores.length,
    nComodines: t.jugadores.filter((j) => j.equipo === "C").length,
    contenidoPrincipal: t.objetivoPrincipal,
    contenidoSecundario: t.objetivosSecundarios[0] ?? "",
    tiempo: Math.round(minutosDeTrabajo(t)),
    intensidad: t.intensidad,
    observaciones: `${t.titulo}. ${t.series}x${minutosTexto(t.minutos)}, pausa ${minutosTexto(t.pausa)}. ${t.reglas.slice(0, 3).join(" · ")}`.replace(/[\t\n]+/g, " ").slice(0, 480),
    extra: { Espacio: `${t.espacio.largo}x${t.espacio.ancho}` },
  };
}

export { CLAVE_PENDIENTES_MICRO, guardaPendientesMicro, leePendientesMicro, type PendienteMicro } from "./pendientes-micro";
