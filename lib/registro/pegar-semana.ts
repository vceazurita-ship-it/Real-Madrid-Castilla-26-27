/**
 * PEGAR LA HOJA DE LA SEMANA DEL CUERPO TÉCNICO (29/11/2026).
 *
 * El analista: «hagamos algo en editar microciclo para poder copiar
 * directamente yo cosas así y directamente lo actualice (las fases, contenido
 * principal y secundario)». «Así» es la hoja semanal del cuerpo técnico:
 *
 *   MESOCICLO  NOVIEMBRE  20  SEMANA  23-Nov
 *              LUNES  MARTES  MIERCOLES  JUEVES  VIERNES  SÁBADO  DOMINGO
 *   COMPORTAMIENTO / CONDUCTA  …por día…
 *   CONTENIDO                  …
 *   TAREA                      …
 *   TIEMPO                     …
 *   (hasta cuatro bloques de esas cuatro filas)
 *   COMPLEMENTARIO             …
 *   COMPORTAMIENTOS MACRO - MESO …  (no se usa)
 *
 * Lo que se cambia en cada tarea del registro: Fase, Contenido Principal
 * (CONTENIDO) y Contenido Secundario (COMPORTAMIENTO / CONDUCTA). El tipo,
 * los tiempos y las cargas no se tocan: lo que está en el registro es lo que
 * se hizo.
 *
 * TRES COSAS DE LA HOJA:
 * - El número de la hoja («20») NO es el del registro (allí la semana del
 *   23-Nov es el micro 23): se casa por fecha, con «SEMANA 23-Nov» (lunes).
 * - DESCANSO y el partido son celdas combinadas hacia abajo. Copiadas, sus
 *   filas de debajo pueden traer la celda vacía o no traerla: si una fila
 *   trae menos celdas que días, se reparten entre los días «abiertos».
 * - Copiado de una hoja, va con tabuladores; pegado en un chat, con cuatro
 *   espacios. Se aceptan los dos. Una celda con salto de línea
 *   («Centrales, laterales↵Ext + Mps y Dc») se junta con su fila.
 *
 * CASAR BLOQUE ↔ TAREA (el orden de la hoja no siempre es el del registro):
 *   1) mismo contenido (el principal de la tarea igual al CONTENIDO o al
 *      COMPORTAMIENTO del bloque), 2) mismo tipo de tarea, 3) orden. El
 *   COMPLEMENTARIO va a la tarea «Específico».
 *
 * Puro: sin React ni red.
 */

import type { MicroNuevo, TareaNueva } from "@/lib/registro/hoja";

export const DIAS_HOJA = ["LUNES", "MARTES", "MIERCOLES", "JUEVES", "VIERNES", "SABADO", "DOMINGO"] as const;
const LETRA = ["L", "M", "X", "J", "V", "S", "D"];
const MESES: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12, dec: 12, jan: 1, apr: 4 };

export type BloqueHoja = { comportamiento: string; contenido: string; tarea: string; tiempo: number | null };
export type DiaHoja = {
  dia: (typeof DIAS_HOJA)[number];
  letra: string;
  /** AAAA-MM-DD. */
  fecha: string;
  descanso: boolean;
  /** El partido, si ese día lo hay («RAYO MAJADAHONDA - RM CASTILLA»). */
  partido: string;
  bloques: BloqueHoja[];
  complementario: string;
};
export type HojaSemana = { numero: number | null; lunes: string; dias: DiaHoja[]; avisos: string[] };

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
const llano = (t: string) => sinTildes(String(t ?? "")).toLowerCase().replace(/\s+/g, " ").trim();
const limpia = (t: string) => String(t ?? "").replace(/\s+/g, " ").trim().replace(/[,;]+$/, "").trim();

const etiquetaDe = (celda: string) => {
  const c = llano(celda);
  if (c.startsWith("comportamientos macro")) return "MACRO";
  if (c.startsWith("comportamiento")) return "COMPORTAMIENTO";
  if (c === "contenido") return "CONTENIDO";
  if (c === "tarea") return "TAREA";
  if (c === "tiempo") return "TIEMPO";
  if (c.startsWith("complementario")) return "COMPLEMENTARIO";
  if (c.startsWith("mesociclo")) return "MESOCICLO";
  return "";
};

/** Las filas en celdas: tabuladores (con comillas de hoja de cálculo) o, si no hay, bloques de 4 espacios. */
export function celdasDe(texto: string): string[][] {
  const t = String(texto ?? "").replace(/\r\n?/g, "\n");
  if (t.includes("\t")) {
    const filas: string[][] = [];
    let fila: string[] = [];
    let celda = "";
    let comillas = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (comillas) {
        if (ch === '"' && t[i + 1] === '"') { celda += '"'; i++; }
        else if (ch === '"') comillas = false;
        else celda += ch;
      } else if (ch === '"' && celda === "") comillas = true;
      else if (ch === "\t") { fila.push(celda); celda = ""; }
      else if (ch === "\n") { fila.push(celda); filas.push(fila); fila = []; celda = ""; }
      else celda += ch;
    }
    fila.push(celda);
    filas.push(fila);
    return filas;
  }
  /* Sin tabuladores (pegado desde un chat): cada 4 espacios, una celda. Una línea que no empieza por etiqueta sigue la celda de la anterior. */
  const filas: string[][] = [];
  for (const linea of t.split("\n")) {
    const partes = linea.split(/ {4}/);
    const primera = partes[0].trim();
    const conEtiqueta = !!etiquetaDe(primera) || /^\s*(lunes|mesociclo)/i.test(linea) || /^\s{4,}lunes/i.test(linea);
    const anterior = filas[filas.length - 1];
    if (!conEtiqueta && anterior && etiquetaDe(anterior[0]) === "COMPLEMENTARIO" && primera) {
      /* Continuación de una celda con salto de línea: va con la última celda con texto. */
      let k = anterior.length - 1;
      while (k > 1 && !anterior[k].trim()) k--;
      anterior[k] = `${anterior[k]} ${primera}`;
      anterior.push(...partes.slice(1));
      continue;
    }
    filas.push(partes);
  }
  return filas;
}

/** «23-Nov» → AAAA-MM-DD, en la temporada (de julio a junio) que empieza en `inicioTemporada`. */
export function fechaDeSemana(texto: string, inicioTemporada: number): string | null {
  /* Revisión 29/11: el número pegado a un mes conocido («SEMANA 23-Nov» en una sola celda, o tras «20 SEMANA»). */
  const m = /(\d{1,2})\s*[-/ ]\s*(ene|feb|mar|abr|may|jun|jul|ago|aug|sept?|oct|nov|dic|dec|jan|apr)[a-zá-ú]*/i.exec(sinTildes(texto)) ?? null;
  const n = /(\d{1,2})\s*[-/]\s*(\d{1,2})/.exec(texto);
  let dia: number, mes: number;
  if (m && MESES[llano(m[2]).slice(0, 4)] != null) { dia = Number(m[1]); mes = MESES[llano(m[2]).slice(0, 4)]; }
  else if (m && MESES[llano(m[2]).slice(0, 3)] != null) { dia = Number(m[1]); mes = MESES[llano(m[2]).slice(0, 3)]; }
  else if (n) { dia = Number(n[1]); mes = Number(n[2]); }
  else return null;
  const anio = mes >= 7 ? inicioTemporada : inicioTemporada + 1;
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}
const masDias = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const esPartido = (t: string) => / - |–/.test(t) && /castilla|rmcf|rm /i.test(t);

/** Lee la hoja pegada. `inicioTemporada` = el año en que empieza (2026 para la 26/27). */
export function leeHojaSemana(texto: string, inicioTemporada: number): HojaSemana {
  const filas = celdasDe(texto);
  const avisos: string[] = [];
  let numero: number | null = null;
  let lunes = "";
  for (const f of filas) {
    if (etiquetaDe(f[0] ?? "") === "MESOCICLO") {
      const resto = f.slice(1).map(limpia).filter(Boolean);
      const num = resto.find((x) => /^\d{1,2}$/.test(x));
      numero = num ? Number(num) : null;
      const i = resto.findIndex((x) => llano(x) === "semana");
      lunes = fechaDeSemana(i >= 0 ? (resto[i + 1] ?? "") : resto.join(" "), inicioTemporada) ?? "";
    }
  }
  if (!lunes) avisos.push("No encuentro «SEMANA dd-mes» en lo pegado: no sé qué semana es.");
  const dias: DiaHoja[] = DIAS_HOJA.map((dia, i) => ({ dia, letra: LETRA[i], fecha: lunes ? masDias(lunes, i) : "", descanso: false, partido: "", bloques: [], complementario: "" }));

  /* Desde la fila de COMPORTAMIENTO, las celdas van por día: la 0 es la etiqueta. */
  let bloque: Partial<BloqueHoja> | null = null;
  let abiertos: number[] = [0, 1, 2, 3, 4, 5, 6];
  let primerBloque = true;
  const reparte = (celdas: string[]) => {
    const valores = celdas.slice(1).map(limpia);
    while (valores.length && !valores[valores.length - 1]) valores.pop();
    if (valores.length >= 7 || valores.length > abiertos.length) return valores.slice(0, 7).map((v, i) => ({ i, v }));
    return valores.map((v, k) => ({ i: abiertos[k], v }));
  };
  const porDia = Array.from({ length: 7 }, () => [] as Partial<BloqueHoja>[]);
  let nBloque = -1;
  for (const f of filas) {
    const et = etiquetaDe(f[0] ?? "");
    if (et === "MACRO") break;
    if (et === "COMPORTAMIENTO") {
      nBloque++;
      const valores = f.slice(1).map(limpia);
      if (primerBloque) {
        /* La primera fila dice qué días son descanso o partido (celdas combinadas hacia abajo). */
        valores.slice(0, 7).forEach((v, i) => {
          if (/^descanso$/i.test(llano(v))) dias[i].descanso = true;
          else if (esPartido(v)) dias[i].partido = v.replace(/H\d+$/i, "").trim();
        });
        abiertos = [0, 1, 2, 3, 4, 5, 6].filter((i) => !dias[i].descanso && !dias[i].partido);
        primerBloque = false;
        valores.slice(0, 7).forEach((v, i) => {
          if (!dias[i].descanso && !dias[i].partido) (porDia[i][nBloque] ??= {}).comportamiento = v;
        });
      } else {
        for (const { i, v } of reparte(f)) (porDia[i][nBloque] ??= {}).comportamiento = v;
      }
      bloque = {};
      continue;
    }
    if (!bloque) continue;
    if (et === "CONTENIDO" || et === "TAREA" || et === "TIEMPO") {
      for (const { i, v } of reparte(f)) {
        const b = (porDia[i][nBloque] ??= {});
        if (et === "CONTENIDO") b.contenido = v;
        else if (et === "TAREA") b.tarea = v;
        else b.tiempo = Number.isFinite(Number(v.replace(",", "."))) && v ? Number(v.replace(",", ".")) : null;
      }
    } else if (et === "COMPLEMENTARIO") {
      for (const { i, v } of reparte(f)) if (v) dias[i].complementario = v;
    }
  }
  porDia.forEach((lista, i) => {
    dias[i].bloques = lista
      .map((b) => ({ comportamiento: limpia(b?.comportamiento ?? ""), contenido: limpia(b?.contenido ?? ""), tarea: limpia(b?.tarea ?? ""), tiempo: b?.tiempo ?? null }))
      .filter((b) => b.comportamiento || b.contenido || b.tarea);
  });
  if (!dias.some((d) => d.bloques.length)) avisos.push("No encuentro ninguna tarea en lo pegado (filas COMPORTAMIENTO / CONTENIDO / TAREA).");
  return { numero, lunes, dias, avisos };
}

/* ------------------------------------------------------------------ */
/*  LA FASE                                                            */
/* ------------------------------------------------------------------ */

/** La fase del registro que corresponde a un bloque; null si no se puede decir (entonces no se toca). */
export function faseDe(contenido: string, comportamiento: string): string | null {
  const c = llano(contenido), b = llano(comportamiento);
  if (/c[oó]rner|corner|\bfaltas?\b|saque de puerta|saque de banda|penalti|\babp\b/.test(c) || /c[oó]rner|corner|saque de puerta|penalti|\babp\b/.test(b)) {
    /* Ofensivo o defensivo, sólo si lo dice el contenido («Corner ofensivo»): el comportamiento mezcla las dos cosas. */
    if (/defens/.test(c)) return "ABP Defensivo";
    if (/ofens/.test(c)) return "ABP Ofensivo";
    return "ABP Global";
  }
  if (c === "global") return "Global";
  if (/ritmo de juego/.test(c)) return "Global";
  if (/^tad$|transicion defensiva|tras perdida|press(ion)? (tras )?perdida/.test(c)) return "Tr Defensiva";
  if (/^tda$|transicion ofensiva|tras robo/.test(c)) return "Tr Ofensiva";
  /* Revisión 29/11: lo defensivo primero («presión a la salida de balón», «defensa del ataque posicional»). */
  if (/duelo|defens|bloque|marcaje|compactar|presion|pressing/.test(c)) return "Defensiva";
  if (/ultimo tercio|inicio|construcci|progresi|finaliz|ataque|salida de balon/.test(c)) return "Ofensiva";
  if (/tad|transici/.test(c)) return "Global";
  return null;
}

/* ------------------------------------------------------------------ */
/*  CASAR CON EL MICRO                                                 */
/* ------------------------------------------------------------------ */

/** El tipo de tarea de la hoja, en el vocabulario del registro (para casar, no se escribe). */
export function tipoDeHoja(t: string): string {
  const x = llano(t).replace(/\./g, "");
  if (/^(j|juego) de posesion/.test(x)) return "juego de posesion";
  if (/^(j|juego) de posicion/.test(x)) return "juego de posicion";
  if (/^p(artido)? reducid/.test(x)) return "partido reducido";
  if (/^partido condicionado/.test(x)) return "partido condicionado";
  if (/^partido libre/.test(x)) return "partido libre";
  if (/^situacion de juego/.test(x)) return "situacion de juego";
  if (/^finaliza/.test(x)) return "finalizaciones";
  if (/^rondo complejo/.test(x)) return "rondo complejo";
  if (/^rondo/.test(x)) return "rondo";
  if (/^rueda/.test(x)) return "rueda de pases";
  if (/^oleada/.test(x)) return "oleadas";
  if (/^ataque/.test(x)) return "ataque - defensa";
  if (/^especif/.test(x)) return "especifico";
  return x;
}

export type CambioTarea = {
  fecha: string;
  letra: string;
  tarea: string;
  tipo: string;
  /** De qué bloque de la hoja sale («bloque 2», «complementario»). */
  origen: string;
  /** Cómo se casó: por contenido, por tipo o por orden. */
  como: "contenido" | "tipo" | "orden" | "especifico";
  campos: { campo: "fase" | "contenidoPrincipal" | "contenidoSecundario"; antes: string; despues: string }[];
};
export type ResultadoPegado = {
  micro: MicroNuevo;
  cambios: CambioTarea[];
  /** Bloques de la hoja sin tarea en el registro ese día (no se crean). */
  sinTarea: { fecha: string; letra: string; bloque: BloqueHoja | { complementario: string } }[];
  /** Días de la hoja con tareas que no están en este micro (son de otro). */
  otrosDias: { fecha: string; letra: string; bloques: number }[];
  avisos: string[];
};

/** Aplica la hoja al micro. `quita` = claves «fecha|tarea» que el analista ha desmarcado en la vista previa. */
export function aplicaHojaSemana(micro: MicroNuevo, hoja: HojaSemana, quita: Set<string> = new Set()): ResultadoPegado {
  const cambios: CambioTarea[] = [];
  const sinTarea: ResultadoPegado["sinTarea"] = [];
  const otrosDias: ResultadoPegado["otrosDias"] = [];
  const avisos = [...hoja.avisos];
  const sesiones = micro.sesiones.map((s) => ({ ...s, tareas: s.tareas.map((t) => ({ ...t })) }));

  for (const d of hoja.dias) {
    if (!d.bloques.length && !d.complementario) continue;
    const s = sesiones.find((x) => x.fecha === d.fecha);
    if (!s) {
      otrosDias.push({ fecha: d.fecha, letra: d.letra, bloques: d.bloques.length + (d.complementario ? 1 : 0) });
      continue;
    }
    const libres = s.tareas.filter((t) => !/comp/i.test(t.tarea) && llano(t.tipoTarea) !== "competicion");
    const usadas = new Set<TareaNueva>();
    const casa: (TareaNueva | null)[] = d.bloques.map(() => null);
    const como: CambioTarea["como"][] = d.bloques.map(() => "orden");
    const noEsp = (t: TareaNueva) => tipoDeHoja(t.tipoTarea) !== "especifico";
    /* 1) por contenido */
    d.bloques.forEach((b, k) => {
      const t = libres.find((x) => !usadas.has(x) && noEsp(x) && llano(x.contenidoPrincipal) && (llano(x.contenidoPrincipal) === llano(b.contenido) || llano(x.contenidoPrincipal) === llano(b.comportamiento)));
      if (t) { casa[k] = t; usadas.add(t); como[k] = "contenido"; }
    });
    /* 2) por tipo */
    d.bloques.forEach((b, k) => {
      if (casa[k] || !b.tarea) return;
      const t = libres.find((x) => !usadas.has(x) && noEsp(x) && tipoDeHoja(x.tipoTarea) === tipoDeHoja(b.tarea));
      /* Revisión 29/11: con dos del mismo tipo ese día no se sabe cuál es cuál: sólo rellena lo vacío. */
      const dudoso = libres.filter((x) => noEsp(x) && tipoDeHoja(x.tipoTarea) === tipoDeHoja(b.tarea)).length > 1 || d.bloques.filter((y) => tipoDeHoja(y.tarea) === tipoDeHoja(b.tarea)).length > 1;
      if (t) { casa[k] = t; usadas.add(t); como[k] = dudoso ? "orden" : "tipo"; }
    });
    /* 3) por orden, entre las que quedan (sin las específicas) */
    const resto = libres.filter((x) => !usadas.has(x) && noEsp(x));
    d.bloques.forEach((b, k) => {
      if (casa[k]) return;
      const t = resto.shift();
      if (t) { casa[k] = t; usadas.add(t); como[k] = "orden"; }
      else sinTarea.push({ fecha: d.fecha, letra: d.letra, bloque: b });
    });
    const cambia = (t: TareaNueva, origen: string, c: CambioTarea["como"], nuevos: Partial<Record<"fase" | "contenidoPrincipal" | "contenidoSecundario", string>>) => {
      const campos: CambioTarea["campos"] = [];
      /* Casado sólo por su posición (o el complementario): rellena lo vacío, no pisa lo que ya hay (29/11, en seco pisaba «Ataque CP» con otro bloque). */
      const soloVacio = c === "orden" || c === "especifico";
      for (const campo of ["fase", "contenidoPrincipal", "contenidoSecundario"] as const) {
        const v = nuevos[campo];
        if (!v || limpia(v) === limpia(t[campo])) continue;
        if (soloVacio && limpia(t[campo])) continue;
        /* Lo que ya hay y es más completo se queda («Saque de puerta ofensivo y penaltis»). */
        if (campo !== "fase" && llano(t[campo]).includes(llano(v))) continue;
        campos.push({ campo, antes: t[campo], despues: v });
      }
      if (!campos.length) return;
      const clave = `${d.fecha}|${t.tarea}`;
      cambios.push({ fecha: d.fecha, letra: d.letra, tarea: t.tarea, tipo: t.tipoTarea, origen, como: c, campos });
      if (quita.has(clave)) return;
      for (const x of campos) t[x.campo] = x.despues;
    };
    d.bloques.forEach((b, k) => {
      const t = casa[k];
      if (!t) return;
      cambia(t, `bloque ${k + 1}`, como[k], { fase: faseDe(b.contenido, b.comportamiento) ?? undefined, contenidoPrincipal: b.contenido || undefined, contenidoSecundario: b.comportamiento || undefined });
    });
    if (d.complementario) {
      const esp = s.tareas.find((x) => !usadas.has(x) && tipoDeHoja(x.tipoTarea) === "especifico");
      if (esp) {
        usadas.add(esp);
        cambia(esp, "complementario", "especifico", { contenidoPrincipal: d.complementario });
      } else sinTarea.push({ fecha: d.fecha, letra: d.letra, bloque: { complementario: d.complementario } });
    }
  }
  return { micro: { ...micro, sesiones }, cambios, sinTarea, otrosDias, avisos };
}

export const NOMBRE_CAMPO: Record<CambioTarea["campos"][number]["campo"], string> = { fase: "Fase", contenidoPrincipal: "Contenido principal", contenidoSecundario: "Contenido secundario" };
