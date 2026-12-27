/**
 * Atar las listas de reproducción del canal con los rivales y sus jugadores.
 *
 * En el canal hay **una lista por equipo rival**, y dentro los cortes que se
 * han ido montando en el coding. El scouting individual necesita dos cosas de
 * ahí, y ninguna viene dada:
 *
 * 1. **Qué lista es la de este rival.** Nadie va a mantener a mano una tabla de
 *    equivalencias, así que se empareja por el nombre —«Águilas FC» con
 *    «ÁGUILAS FC 26/27», con «Aguilas», con «CD Águilas»— y lo que no case se
 *    elige una vez y se recuerda.
 * 2. **De qué jugador habla cada vídeo.** Los títulos los escribe quien monta
 *    el corte, así que lo único fiable es buscar en el título los nombres de la
 *    plantilla que ya tenemos en la hoja. El que aparezca, gana; y si no
 *    aparece ninguno, el vídeo es del equipo y no de nadie en particular, que
 *    también es una respuesta.
 *
 * Todo lo de aquí es texto: no toca red ni almacenamiento, para poder probarlo
 * sin navegador.
 */

/** Sin tildes, sin mayúsculas y sin puntuación: el nombre desnudo. */
export function desnuda(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/*
| Lo que se dice del equipo pero no lo identifica: la forma jurídica, la
| temporada y las palabras con las que se bautiza una lista.
|
| Se quitan para comparar, **nunca para enseñar**: la lista sigue llamándose
| como la llamó quien la creó.
*/
const RUIDO = new Set([
  "cf",
  "fc",
  "cd",
  "ud",
  "sd",
  "ad",
  "sad",
  "club",
  "deportivo",
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "atletico",
  "balompie",
  "b",
  "real",
  "individual",
  "sad",
  "rival",
  "rivales",
  "scouting",
  "scout",
  "analisis",
  "videos",
  "video",
  "cortes",
  "temporada",
  "2026",
  "2027",
  "26",
  "27",
  "26 27",
]);

/** Las palabras del nombre que de verdad dicen de quién se habla. */
export function palabrasClave(nombre: string) {
  return desnuda(nombre)
    .split(" ")
    .filter((palabra) => palabra.length > 1 && !RUIDO.has(palabra));
}

export type ListaCanal = { id: string; nombre: string; cuenta: number };

/**
 * Cuánto se parecen el nombre de una lista y el de un equipo, de 0 a 1.
 *
 * No es una distancia de edición: con nombres de club lo que funciona es mirar
 * si las palabras que identifican al equipo están en la lista. «Águilas FC» y
 * «ÁGUILAS 26/27 · cortes» comparten la única palabra que importa.
 */
/*
| Apodos con los que se bautizan las listas y que no comparten ninguna palabra
| con el nombre oficial (10/11/2026, jueces): la lista de la J12 se llama
| «Nastic» y el rival es el «Gimnàstic de Tarragona», así que la pantalla decía
| que no tenía lista teniéndola en el desplegable. El apodo se cambia por las
| palabras del nombre oficial antes de comparar.
*/
const APODOS: Record<string, string[]> = {
  nastic: ["gimnastic", "tarragona"],
  gimnastic: ["gimnastic", "tarragona"],
  maja: ["rayo", "majadahonda"],
  majadahonda: ["rayo", "majadahonda"],
  ibicenco: ["ibiza"],
  blanquiazul: ["hercules"],
  hercules: ["hercules"],
  cartagenero: ["cartagena"],
  /* 28/11/2026: la lista se llama «Atlético de Madrid B» y el rival, «Atlético Madrileño». */
  madrileno: ["atletico", "madrid"],
};

const conApodos = (palabras: string[]) => [...new Set(palabras.flatMap((palabra) => APODOS[palabra] ?? [palabra]))];

export function parecido(nombreLista: string, equipo: string) {
  const dela = conApodos(palabrasClave(nombreLista));
  const del = conApodos(palabrasClave(equipo));

  if (dela.length === 0 || del.length === 0) return 0;

  const enLaLista = new Set(dela);

  const aciertos = del.filter((palabra) => enLaLista.has(palabra)).length;

  if (aciertos === 0) {
    /* Último intento: «torremolinos» dentro de «juventuddetorremolinos». */
    const pegado = dela.join("");

    const sueltos = del.filter(
      (palabra) => palabra.length >= 5 && pegado.includes(palabra),
    ).length;

    if (sueltos) return (sueltos / del.length) * 0.7;

    /* 27/12/2026: y al revés, «nastic» dentro de «gimnastic». */
    const delPegado = del.join("");
    const alReves = dela.filter((palabra) => palabra.length >= 5 && delPegado.includes(palabra)).length;

    return alReves ? 0.7 : 0;
  }

  return aciertos / del.length;
}

/**
 * La lista de este equipo, o `null` si ninguna se le parece lo bastante.
 *
 * El listón está alto a propósito: enseñar los vídeos del Alcorcón en la ficha
 * del Águilas es peor que no enseñar ninguno, porque nadie lo comprobaría.
 */
export function buscaLista(listas: ListaCanal[], equipo: string, jornadasDelEquipo: number[] = []) {
  let mejor: { lista: ListaCanal; punto: number } | null = null;

  /*
  | Por la jornada (10/11/2026): las listas se llaman «J12 · …», y la J12 de
  | nuestro calendario es contra este rival. Si el número casa, vale como si casara el
  | nombre: así se elige sola aunque el apodo no esté en la tabla.
  */
  const suyas = new Set(jornadasDelEquipo);

  for (const lista of listas) {
    const porNombre = parecido(lista.nombre, equipo);
    /*
    | 27/12/2026: la jornada sólo vale si el nombre no dice OTRO equipo. «J17
    | Huesca» se daba por la lista del CE Europa porque su J17 casaba, y la
    | ficha enseñaba a los del Huesca con nombres del Europa (casados por dorsal).
    */
    const otroEquipo = porNombre === 0 && palabrasClave(lista.nombre.replace(/\bJ(?:ORNADA)?\s*\d{1,2}\b/gi, " ")).length > 0;
    const porJornada = suyas.has(jornadaDeLista(lista.nombre)) && !otroEquipo ? 0.6 : 0;
    const punto = Math.max(porNombre, porJornada);

    /* A igual parecido gana la de la jornada más reciente: «J10 Cartagena»
       antes que «J3 Cartagena» o que una suelta sin jornada (29/10/2026). */
    if (
      punto >= 0.6 &&
      (!mejor || punto > mejor.punto || (punto === mejor.punto && jornadaDeLista(lista.nombre) > jornadaDeLista(mejor.lista.nombre)))
    ) {
      mejor = { lista, punto };
    }
  }

  return mejor?.lista ?? null;
}

/** El número de jornada del nombre de una lista («J10 Cartagena» → 10); 0 si no lo dice. */
export function jornadaDeLista(nombre: string) {
  const casa = /\bJ(?:ORNADA)?\s*(\d{1,2})\b/i.exec(nombre);

  return casa ? Number(casa[1]) : 0;
}

/* ------------------------------------------------------------------ */
/*  DE QUÉ JUGADOR HABLA UN VÍDEO                                      */
/* ------------------------------------------------------------------ */

export type JugadorPlantilla = {
  nombre: string;
  /** El nombre tal y como lo escribe la hoja, si `nombre` es el de pantalla: con él se apuntan los visionados. */
  hoja?: string;
  dorsal?: string;
  /** Su puesto en la hoja, para decirlo bajo el nombre (23/10/2026). */
  puesto?: string;
  /** Sus etiquetas de la ficha (campo IMPACTO): lo que hay que mirar de él. */
  etiquetas?: string[];
  /** Está en el once probable marcado: sus cortes salen primero. */
  titular?: boolean;
  /** Su temporada en curso: partidos jugados, de titular y minutos. */
  partidos?: number;
  titularidades?: number;
  minutos?: number;
  /** Su clave de jugador (la de Plantillas rivales): la ficha de /rivals se abre con ella. */
  clave?: string;
  /** BeSoccer, temporada en curso: las cifras que sostienen las etiquetas (16/11/2026). */
  amarillas?: number;
  goles?: number;
  asistencias?: number;
  /** 1 o 2 cifras de Wyscout contra su puesto, ya escritas («Duelos ganados 68 % · P85 de 40 laterales · 1.020′»). */
  cifras?: string[];
  /** Su ▲ y su ▼ de Wyscout, cortos para la tarjeta y con la base aparte (17/11/2026, ronda 21). */
  rasgos?: RasgoCorto[];
  /** Contra quién se le compara, con el motivo si no es su puesto de la hoja: «pivote en su once, comparado con 123 medios». */
  poblacion?: string;
  /** Su puesto como en Plantillas y Duelos: «pivote en su once (mediapunta de origen)». */
  rol?: string;
  /** Sus minutos en Wyscout: con menos de 450′ su fila lleva «tendencia» (18/11/2026, ronda 23). */
  minutosWyscout?: number;
  /** De dónde salen partidos, titularidades y minutos: «Opta» (como /rivals) o «BeSoccer» de reserva (17/12/2026). Se dice una vez, en el ⓘ. */
  fuenteTemporada?: string;
  /** Sin percentil de Wyscout, su cifra de Opta en una línea: «21 % de los goles esperados de su equipo · 1.133′ (Opta)» (27/12/2026). */
  cifraOpta?: string;
};

/** Una cifra de Wyscout lista para la tarjeta: «Acciones de ataque exitosas 2,7 · P91», con la base entera aparte. */
export type RasgoCorto = {
  signo: "▲" | "▼";
  /** «Acciones de ataque exitosas 2,7». */
  corta: string;
  /** «· mejor que 9 de cada 10» o «· peor que 7 de cada 10», como /rivals (18/11/2026, ronda 22); con su separador delante. */
  marca: string;
  /** 0-100, ya en el sentido «más es mejor». */
  percentil: number;
  /** «2,7 · mejor que 9 de cada 10 de su puesto»; contra cuántos y los minutos van en la población del jugador. */
  base: string;
  /** Por piezas, para el titular de la radiografía (18/11/2026, ronda 23): «duelos aéreos ganados», «27,8 %», «por alto», «medios». */
  nombre?: string;
  cifra?: string;
  enQue?: string;
  contra?: string;
};

/*
|--------------------------------------------------------------------------
| LAS ETIQUETAS, EN LENGUAJE DE CASETA (16/11/2026, jueces)
|--------------------------------------------------------------------------
| «Hace bien: El duro» y «Explotable: Tarjeteable» eran etiquetas en bruto.
| Cada una pasa a lo que hace en el campo y, si BeSoccer tiene la cifra que la
| sostiene, se dice con su base («se carga de amarillas: 4 en 12 partidos,
| BeSoccer»). La que no está en el diccionario sale como viene.
*/
const EN_CASETA: Record<string, string> = {
  "el duro": "va fuerte al duelo",
  "el fuerte": "gana por fuerza en el choque",
  "el rapido": "rápido al espacio",
  "el alto": "manda por arriba",
  "el regateador": "busca el uno contra uno",
  "el desequilibrante": "rompe por fuera con regate",
  "el cerebro": "ordena el juego",
  "el tecnico": "limpio con el balón",
  "el motor": "llega a todo, de área a área",
  "el presionador": "aprieta la salida",
  "el lider": "manda en el equipo",
  anticipa: "sale a anticipar",
  "sube la banda": "se suma al ataque por su banda",
  "buen centrador": "centra bien desde fuera",
  "corrige en velocidad": "corrige a la espalda en carrera",
  "cambia el juego": "cambia de orientación en largo",
  "llega desde atras": "llega al área desde segunda línea",
  recuperador: "roba mucho en medio",
  "juega entre lineas": "recibe entre líneas",
  "tira de lejos": "dispara desde fuera del área",
  "desmarque de ruptura": "ataca la espalda con desmarque de ruptura",
  "juega de espaldas": "aguanta de espaldas",
  "cae a banda": "cae a banda a recibir",
  "remata de primeras": "remata de primeras",
  "saca el balon jugado": "saca el balón jugado",
  "perdedor de duelos": "pierde duelos: búscale el uno contra uno",
  lento: "le cuesta en carrera: atácale la espalda",
  "comete errores no forzados": "regala balones sin presión",
  "flojo por alto": "flojo por arriba: búscale con balón aéreo",
  "solo una pierna": "sólo usa una pierna: llévalo a la otra",
  "sufre la presion": "sufre si se le presiona",
  "no repliega": "no vuelve tras pérdida: atacar su espalda",
  "se cae fisicamente": "baja en la segunda parte",
  "se descentra": "se descentra si se le provoca",
  "inseguro con los pies": "inseguro con el balón en los pies",
  "se tira al suelo": "va al suelo para robar: amagar y salir",
  "no salta al hombre": "no salta al hombre: recibir a su altura",
  "tarda en soltarla": "tarda en soltarla: presión tras su control",
  "no se gira con el balon": "no se gira: presionarle de espaldas",
  "no cierra el pasillo interior": "deja el pasillo interior",
  "deja centrar": "deja centrar",
  "cae en fuera de juego": "cae mucho en fuera de juego",
  "falla ocasiones claras": "falla ocasiones claras",
};

type ConTarjetas = Pick<JugadorPlantilla, "amarillas" | "goles" | "asistencias" | "partidos" | "puesto">;

/*
| «SE CARGA DE AMARILLAS» CON LA CIFRA DETRÁS (20/11/2026, ronda 5, fútbol):
| Óscar Gil salía con «se carga de amarillas: 1 amarilla en 7 partidos» y la
| cifra desmentía la etiqueta. Sólo sale si sus amarillas por partido pasan de
| la mediana de los de su puesto en su plantilla (BeSoccer, con 3 partidos o
| más); con menos de 3 de su puesto, de la plantilla entera. Sin cifra, como
| viene la etiqueta.
*/
function pasaDeLaMediana(jugador: ConTarjetas, plantilla: ConTarjetas[]): boolean {
  const ritmo = (j: ConTarjetas) => (j.amarillas ?? 0) / (j.partidos || 1);
  const conPartidos = plantilla.filter((j) => (j.partidos ?? 0) >= 3 && j.amarillas != null);
  const puesto = desnuda(jugador.puesto ?? "");
  const delPuesto = puesto ? conPartidos.filter((j) => desnuda(j.puesto ?? "") === puesto) : [];
  const grupo = (delPuesto.length >= 3 ? delPuesto : conPartidos).map(ritmo).sort((a, b) => a - b);
  if (grupo.length < 3) return true;
  const medio = Math.floor(grupo.length / 2);
  const mediana = grupo.length % 2 ? grupo[medio] : (grupo[medio - 1] + grupo[medio]) / 2;
  return ritmo(jugador) > mediana;
}

/** Vacío si la cifra la desmiente (ver `pasaDeLaMediana`): quien llama no la pinta. */
export function etiquetaEnCaseta(etiqueta: string, jugador: ConTarjetas | null, plantilla: ConTarjetas[] = []) {
  const clave = desnuda(etiqueta);
  const partidos = jugador?.partidos ?? 0;
  const base = (n: number | undefined, que: string) =>
    n != null && partidos > 0 ? `: ${n} ${que} en ${partidos} ${partidos === 1 ? "partido" : "partidos"} (BeSoccer)` : "";

  if (clave === "tarjeteable" && jugador && jugador.amarillas != null && (jugador.partidos ?? 0) > 0 && !pasaDeLaMediana(jugador, plantilla)) return "";
  if (clave === "tarjeteable") return `se carga de amarillas${base(jugador?.amarillas, jugador?.amarillas === 1 ? "amarilla" : "amarillas")}`;
  if (clave === "el goleador") return `llega al gol${base(jugador?.goles, jugador?.goles === 1 ? "gol" : "goles")}`;
  if (clave === "el asistente") return `da el último pase${base(jugador?.asistencias, jugador?.asistencias === 1 ? "asistencia" : "asistencias")}`;

  return EN_CASETA[clave] ?? etiqueta;
}

/*
| ¿La etiqueta es de las que podemos explotar?
|
| Las etiquetas del campo IMPACTO se definen en `app/rivals/page.tsx`: las
| fortalezas por un lado y `DEBILIDADES` («Por dónde se le gana») por otro.
| La ficha de vídeo las pinta con el color de la leyenda —verde lo que hace
| bien, naranja lo que podemos explotar— y antes lo adivinaba con seis
| palabras sueltas: «Perdedor de duelos», «No repliega» o «Deja centrar»
| salían en verde (29/10/2026). Aquí van las etiquetas de `DEBILIDADES` y sus
| alias, desnudos; si se añade una allí, se añade aquí. Lo escrito a mano que
| no esté en la lista se juzga por cómo suena.
*/
const DEBILIDADES_IMPACTO = new Set(
  [
    "perdedor de duelos", "perdedor de duelo", "pierde duelos", "pierde los duelos", "flojo en el duelo", "debil en el duelo",
    "lento", "lentitud", "poca velocidad", "falta de ritmo", "le ganan la espalda",
    "comete errores no forzados", "errores no forzados", "errores", "impreciso", "regala balones", "perdidas",
    "lesionado", "lesion", "baja", "de baja", "no disponible",
    "tocado", "con molestias", "molestias", "entre algodones", "duda fisica",
    "tarjeteable", "apercibido", "amonestado", "tarjetas", "ve muchas tarjetas",
    "flojo por alto", "flojo de cabeza", "no gana por alto", "debil en el juego aereo", "bajo",
    "solo una pierna", "solo un perfil", "perfil unico", "no usa la otra pierna", "monopierna",
    "sufre la presion", "presionable", "se le presiona bien", "no sale bajo presion", "se atasca con presion",
    "no repliega", "no vuelve", "no defiende", "deja la espalda", "poco trabajo defensivo",
    "se cae fisicamente", "se cae", "baja el ritmo", "le falta fondo", "poco fondo",
    "se descentra", "nervioso", "se calienta", "pierde la cabeza", "reactivo",
    "inseguro con los pies", "malo con los pies", "no sale jugando", "se le presiona la salida",
    "no sale de la linea", "no sale a los centros", "se queda en la linea", "no domina el area",
    "se le cuela a su palo", "flojo a su palo", "su palo", "primer palo",
    "suelta rechaces", "rechaces", "no bloca", "escupe balones",
    "deja centrar", "no tapa el centro", "le centran facil",
    "se tira al suelo", "va al suelo", "entra a destiempo", "se precipita",
    "descoordina el fuera de juego", "mal el fuera de juego", "rompe la linea", "no sube la linea",
    "no salta al hombre", "no salta", "espera atras", "no aprieta",
    "tarda en soltarla", "tarda", "se duerme", "juega lento",
    "no se gira con el balon", "no se gira", "siempre juega hacia atras",
    "no ayuda al pivote", "no ayuda", "deja solo al pivote",
    "no cierra el pasillo interior", "no cierra por dentro", "deja el pasillo",
    "cae en fuera de juego", "se pasa de largo", "muchos fueras de juego",
    "no participa en el juego", "no participa", "desaparece", "se pierde",
    "falla ocasiones claras", "falla mucho", "poco acierto", "mal definidor",
    "no ataca el area", "no pisa area", "se queda fuera del area",
  ].map(desnuda),
);

/** Cómo suena una debilidad escrita a mano que no está en la lista. */
const SUENA_A_DEBILIDAD =
  /^no\s|\bpierde|\bperdedor|\blent[oa]\b|\bfloj|\bdebil|\bfalla|\bsufre|\btarda|\bdeja\b|\bse tira\b|\bse cae\b|\berror|\binsegur|\bsuelta\b|\bdescoordin|\blesion|\btocad|\btarjete|\bmal[oa]?\b|\bimprecis|\bnervios|\bregala|\bpresionable|\bdespist|\bblando/;

/** `true` si la etiqueta de la ficha es de las que podemos explotar (naranja). */
export function esEtiquetaDebil(etiqueta: string) {
  const limpia = desnuda(etiqueta);

  return DEBILIDADES_IMPACTO.has(limpia) || SUENA_A_DEBILIDAD.test(limpia);
}

/**
 * `true` si el título del vídeo no dice más que quién es: «8 BLASSIS»,
 * «24 LUCA», «FC CARTAGENA Nº 20 RUBÉN». Quitados el nombre, el dorsal, el
 * equipo y el «Nº», no queda nada que leer, y en la ficha sólo repetiría lo
 * que ya pone encima.
 */
export function tituloSoloRepite(titulo: string, jugador: string, equipo = "") {
  const fuera = new Set([...desnuda(jugador).split(" "), ...desnuda(equipo).split(" "), "n", "no", "num"]);

  const resto = desnuda(titulo)
    .split(" ")
    .filter((palabra) => palabra.length >= 3 && /[a-z]/.test(palabra) && !fuera.has(palabra) && !RUIDO.has(palabra));

  /* «24 LUCA», «8 BLASSIS»: el dorsal y un apodo o una errata del nombre también es repetir (29/10/2026). */
  return resto.length === 0 || (resto.length === 1 && dorsalDelTitulo(titulo) !== "");
}

/** «titular en 5 de 8 · 540 min». Vacío si no ha jugado: no se nombra lo que no hay. */
export function resumenDeTemporada(jugador: (Pick<JugadorPlantilla, "partidos" | "titularidades" | "minutos"> & { poblacion?: string }) | null) {
  if (!jugador?.partidos) return "";

  /*
  | UNA SOLA FUENTE DE MINUTOS (10/12/2026, fútbol): Rubo salía con 1201′ de
  | Wyscout en la radiografía y 1150′ de BeSoccer en su tarjeta. Si ya tiene
  | los minutos de Wyscout (su «Ver base»), aquí sólo van las titularidades,
  | con su fuente.
  */
  const conWyscout = /wyscout/i.test(jugador.poblacion ?? "");

  /* Muestra corta (16/11/2026, análisis): con menos de 10 partidos se dice. */
  /* 17/12/2026 (2.ª vuelta del estilo común, fútbol): la fuente (Opta, o BeSoccer de reserva) va una vez, en el ⓘ de las fichas; aquí sólo la cifra. */
  const partes = [`titular en ${jugador.titularidades ?? 0} de ${jugador.partidos}${jugador.partidos < 10 ? " (muestra corta)" : ""}`];

  if (jugador.minutos && !conWyscout) partes.push(`${jugador.minutos.toLocaleString("es-ES")}′`);

  return partes.join(" · ");
}

/**
 * El dorsal que escribe el título: «ALGECIRAS CF Nº 19», «Nº7», «#18» o un
 * número delante de todo («8 IVAN TRUJILLO», «3 JOSECA»). Vacío si no hay.
 */
export function dorsalDelTitulo(titulo: string) {
  const marcado = /(?:\bn\s*[º°]\.?\s*|\bn\.\s*º\s*|#\s*)(\d{1,2})(?!\d)/i.exec(titulo);

  if (marcado) return String(Number(marcado[1]));

  const delante = /^\s*(\d{1,2})(?=\s|$)/.exec(titulo);

  if (delante) return String(Number(delante[1]));

  /* 28/11/2026: «MAJADAHONDA - 10 YEREMY»: el equipo, un guion y el dorsal. */
  const trasGuion = /^[^\d]{2,40}?\s[-–·]\s*(\d{1,2})(?=\s)/.exec(titulo);

  return trasGuion ? String(Number(trasGuion[1])) : "";
}

/* Distancia de edición, con tope: ¿se escriben igual salvo una letra? («diaz» / «diez», «yeremy» / «jeremy»). */
function casiIgual(a: string, b: string) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;

  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;

  /* Una sustitución, una letra de más o una de menos, a partir de la primera diferencia. */
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

/*
| El nombre con una letra cambiada (28/11/2026). «3 ALE DIAZ» es Ale Díez y
| «10 YEREMY» es Jeremy José: el título se escribe a mano y la hoja también.
| Sólo cuando el nombre exacto no ha dado con nadie, y con condiciones: el
| nombre (o el de la hoja) entero y en orden, cada palabra igual o con una
| letra de diferencia (las de menos de 4 letras, iguales), y un único jugador.
*/
function casiDelTitulo(titulo: string, plantilla: JugadorPlantilla[]) {
  const palabras = desnuda(titulo).split(" ").filter(Boolean);
  const hallados = new Set<JugadorPlantilla>();

  for (const jugador of plantilla) {
    for (const nombre of [jugador.nombre, jugador.hoja]) {
      const suyas = desnuda(nombre ?? "").split(" ").filter(Boolean);

      if (!suyas.length) continue;
      /* Un nombre de una sola palabra sólo con 5 letras o más («Yeremy» sí; «Pau» no). */
      if (suyas.length === 1 && suyas[0].length < 5) continue;

      for (let i = 0; i + suyas.length <= palabras.length; i++) {
        if (suyas.every((p, k) => casiIgual(p, palabras[i + k]))) {
          hallados.add(jugador);
          break;
        }
      }
    }
  }

  return hallados.size === 1 ? [...hallados][0] : null;
}

/* Lo que puede seguir al dorsal sin ser un nombre: «8 · gol», «Nº 9 ABP». */
const TRAS_DORSAL_NO_NOMBRE = new Set([
  "gol", "goles", "abp", "corner", "corners", "falta", "faltas", "penalti", "penaltis", "banda", "saque", "remate", "remates",
  "centro", "centros", "pase", "pases", "duelo", "duelos", "robo", "robos", "perdida", "perdidas", "presion", "salida",
  "ataque", "defensa", "transicion", "parte", "jornada", "resumen", "clip", "clips", "corte", "cortes", "vs", "contra",
]);

/**
 * ¿El nombre que sigue al dorsal en el título es de otro? (27/12/2026)
 *
 * Las palabras justo detrás del número —«3 IVAN RGUEZ», «HUESCA 8 DOUGLAS»,
 * «Nº19 DIEGO I.»— son el nombre de quien lleva ese dorsal en el vídeo. Si
 * ninguna de ellas es (o casi es) una palabra del nombre del jugador que lleva
 * ese número en nuestra plantilla, el número es de otro equipo o de otro
 * jugador y no vale para asignar. Sin nada detrás («ALGECIRAS CF Nº 19»), o
 * con un tema («8 · gol»), no contradice.
 */
function nombreTrasDorsalContradice(titulo: string, dorsal: string, jugador: JugadorPlantilla) {
  const tras = new RegExp(`(?:^|\\D)0*${dorsal}(?!\\d)\\s*([^·|:(),/\\-–\\d]*)`).exec(titulo)?.[1] ?? "";
  const palabras = desnuda(tras)
    .split(" ")
    .filter((p) => p.length >= 3 && !TRAS_DORSAL_NO_NOMBRE.has(p))
    .slice(0, 2);

  if (!palabras.length) return false;

  const suyas = [jugador.nombre, jugador.hoja].flatMap((n) => desnuda(n ?? "").split(" ")).filter((p) => p.length >= 3);

  if (!suyas.length) return false;

  return !palabras.some((p) => suyas.some((s) => casiIgual(p, s) || (p.length >= 4 && s.startsWith(p)) || (s.length >= 4 && p.startsWith(s))));
}

/**
 * Busca en el título a alguno de los jugadores de la plantilla.
 *
 * Tres reglas, y las tres salieron de equivocarse:
 *
 * 1. **Gana el nombre más largo que aparezca.** Con «Alex» y «Alex Revuelta» en
 *    la misma plantilla, un vídeo que diga «Alex Revuelta» es del segundo.
 * 2. **El nombre entero gana al trozo.** Si el título sólo dice «ALEX», es de
 *    quien se llama Alex, no del trozo del nombre de otro.
 * 3. **Si sigue habiendo empate, no se elige.** Dos jugadores que comparten el
 *    nombre de pila y un título que sólo lo dice es un vídeo sin dueño claro:
 *    colgárselo a uno de los dos es peor que dejarlo en el montón del equipo,
 *    porque nadie va a ir a comprobarlo.
 *
 * Se exige además que el nombre encaje entre separadores —«Ander» no puede
 * salir de «Santander»— y no se arriesga con menos de cuatro letras, que son
 * las que más falsos positivos dan.
 */
export function jugadorDelTitulo(
  titulo: string,
  plantilla: JugadorPlantilla[],
) {
  const limpio = ` ${desnuda(titulo)} `;

  const encontrados: {
    jugador: JugadorPlantilla;
    texto: string;
    completo: boolean;
  }[] = [];

  /*
  | 28/11/2026: primero el nombre de pantalla; sólo si con él no sale nadie, el
  | de la hoja («ALEJANDRO DÍEZ SALOMÓN»). Juntos, «Ribeiro» lo llevaban dos
  | (Iban Ribeiro y Marcelo, que en la hoja es «Marcelo Ribeiro») y el vídeo
  | «10 RIBEIRO» se quedaba sin dueño.
  */
  for (const deLaHoja of [false, true]) {
    if (deLaHoja && encontrados.length) break;

  for (const jugador of plantilla) {
    const nombres = [desnuda((deLaHoja ? jugador.hoja : jugador.nombre) ?? "")].filter(Boolean);

    if (!nombres.length) continue;

    /* El nombre entero, y si no, cada palabra suya que sea distintiva. */
    const candidatos = nombres.flatMap((nombre) => {
      const partes = nombre.split(" ").filter(Boolean);

      return [
        { texto: nombre, completo: true },
        ...partes.map((parte) => ({ texto: parte, completo: partes.length === 1 })),
      ];
    });

    let mejor: { texto: string; completo: boolean } | null = null;

    for (const candidato of candidatos) {
      /* Menos de 4 letras, sólo si es su nombre entero (el jugador se llama «Pau» en la hoja): un trozo corto da falsos positivos. */
      if (candidato.texto.length < 4 && !(candidato.completo && candidato.texto.length === 3)) continue;

      if (!limpio.includes(` ${candidato.texto} `)) continue;

      if (
        !mejor ||
        candidato.texto.length > mejor.texto.length ||
        (candidato.texto.length === mejor.texto.length && candidato.completo)
      ) {
        mejor = candidato;
      }
    }

    if (mejor) encontrados.push({ jugador, ...mejor });
  }
  }

  /*
  | El dorsal (23/10/2026): «Nº 18», «Nº19 DIEGO I.», «8 IVAN…». Sólo vale si lo
  | lleva UN jugador de la plantilla. Sin nombre en el título decide solo; y
  | desde el 24/10 manda también cuando el nombre no decide: un empate («Diego»
  | y «Diego I.») o un apellido mal escrito («Trujillo» por Turrillo).
  */
  const dorsal = dorsalDelTitulo(titulo);

  const delDorsal = dorsal
    ? plantilla.filter((jugador) => jugador.dorsal && String(Number(jugador.dorsal)) === dorsal)
    : [];

  const delNumero = delDorsal.length === 1 ? delDorsal[0] : null;

  /*
  | 27/12/2026 (los tres jueces): el dorsal SOLO no decide si el título trae
  | detrás un nombre que no es el suyo. «3 IVAN RGUEZ» (del Huesca) salía como
  | Marcel Sgró del CE Europa porque los dos llevan el 3. Si el nombre que sigue
  | al número no casa con el dueño de ese dorsal, el corte no se asigna por
  | dorsal: o lo reclama un nombre entero, o se queda sin dueño.
  */
  const contradice = delNumero ? nombreTrasDorsalContradice(titulo, dorsal, delNumero) : false;
  const porDorsal = contradice ? null : delNumero;

  if (encontrados.length === 0) {
    /* 28/11/2026: sin nombre exacto, el nombre con una letra cambiada; si no, el dorsal. Con el dorsal repetido en la hoja (el 3 de Sotillos y Ale Díez), decide el nombre. */
    const casi = casiDelTitulo(titulo, plantilla);

    if (casi && (!porDorsal || casi === porDorsal || delDorsal.length !== 1)) return casi;

    return porDorsal ?? casi;
  }

  if (porDorsal) {
    const esDelDorsal = encontrados.some((item) => item.jugador === porDorsal);
    const hayOtroEntero = encontrados.some((item) => item.jugador !== porDorsal && item.completo && item.texto.includes(" "));

    /* Un nombre y apellido enteros de OTRO jugador siguen mandando sobre el dorsal. */
    if (esDelDorsal || !hayOtroEntero) return porDorsal;
  }

  /* El dorsal dice uno y el nombre no es el suyo: sólo un nombre y apellido enteros deciden; un trozo, no. */
  if (contradice && !encontrados.some((item) => item.completo && item.texto.includes(" "))) return null;

  encontrados.sort(
    (a, b) =>
      b.texto.length - a.texto.length ||
      Number(b.completo) - Number(a.completo),
  );

  const ganador = encontrados[0];

  /* Empate a trozo de nombre entre dos jugadores distintos: no se decide. */
  const empatan = encontrados.filter(
    (item) => item.texto === ganador.texto && item.completo === ganador.completo,
  );

  if (!ganador.completo && empatan.length > 1) return null;

  return ganador.jugador;
}

/**
 * Lo que queda del título al quitarle el nombre del jugador.
 *
 * El título de un corte suele ser «Yasser · pérdidas en salida», y una vez
 * agrupado por jugador repetir su nombre en cada ficha es ruido. Se queda lo
 * que describe el corte, que es lo que se lee.
 */
export function temaDelTitulo(titulo: string, jugador: JugadorPlantilla | null) {
  if (!jugador) return titulo.trim();

  const fuera = new RegExp(
    jugador.nombre
      .split(/\s+/)
      .filter(Boolean)
      .map((parte) => parte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|"),
    "gi",
  );

  const resto = titulo
    .replace(fuera, " ")
    .replace(/[·—–-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return resto || titulo.trim();
}

/* ------------------------------------------------------------------ */
/*  ENLACES                                                            */
/* ------------------------------------------------------------------ */

export const enlaceVideo = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const enlaceLista = (id: string) =>
  `https://www.youtube.com/playlist?list=${id}`;

/** El reproductor incrustado. `nocookie` para no plantar publicidad ni rastro. */
export const enlaceIncrustado = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;

/** Documento donde se recuerda la lista elegida a mano para cada equipo. */
export const CLAVE_LISTAS = "youtube-listas-rivales";

export type ListasRivales = { porEquipo: Record<string, string> };

export const LISTAS_VACIAS: ListasRivales = { porEquipo: {} };
