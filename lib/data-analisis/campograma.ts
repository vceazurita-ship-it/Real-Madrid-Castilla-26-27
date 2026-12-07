import type { FilaPartido } from "./leer";
import {
  METRICA_POR_KEY,
  formatea,
  valorEnGrupo,
  valorEnPartido,
} from "./metricas";

/**
 * EL PARTIDO, PINTADO EN UN CAMPO.
 *
 * Una tabla de cincuenta y siete métricas es exacta y no se lee. Un cuerpo
 * técnico no piensa en columnas: piensa en **momentos** —con balón, sin balón,
 * las dos transiciones, el balón parado— y en **zonas del campo**. Así que
 * aquí cada cifra se coloca donde ocurre: las recuperaciones altas cerca del
 * área contraria, las pérdidas en campo propio cerca de la nuestra, los
 * remates dentro del área.
 *
 * Y siempre en pareja: **el partido a la izquierda y lo que llevamos de
 * temporada a la derecha**. Un 62 % de posesión no dice nada solo; al lado de
 * nuestro 64 % de media sí dice algo.
 *
 * El campo se dibuja siempre **atacando hacia la derecha**, también en los
 * momentos defensivos: cambiar la orientación según el momento obliga a
 * reorientarse en cada pestaña y es justo lo que se quería evitar.
 */

export type MomentoJuego = "con" | "sin" | "trOf" | "trDef" | "abp" | "faltas";

export const MOMENTOS_CAMPO: {
  key: MomentoJuego;
  label: string;
  corto: string;
  pregunta: string;
  /** Lo que hay que advertir de ese momento antes de leer el dibujo. */
  aviso?: string;
}[] = [
  {
    key: "con",
    label: "Con balón",
    corto: "Con balón",
    pregunta: "¿Dónde tuvimos el balón y en qué lo convertimos?",
  },
  {
    key: "sin",
    label: "Sin balón",
    corto: "Sin balón",
    pregunta: "¿Dónde defendimos y cuánto concedimos?",
  },
  {
    key: "trOf",
    label: "Transición ofensiva",
    corto: "Tr. ofensiva",
    pregunta: "¿Qué pasó en los segundos siguientes a robar?",
  },
  {
    key: "trDef",
    label: "Transición defensiva",
    corto: "Tr. defensiva",
    pregunta: "¿Qué pasó en los segundos siguientes a perderlo?",
  },
  {
    key: "abp",
    label: "Balón parado",
    corto: "Balón parado",
    pregunta: "¿Qué dio la estrategia, a favor y en contra?",
  },
  {
    key: "faltas",
    label: "Faltas y tarjetas",
    corto: "Faltas",
    pregunta: "¿Cómo usamos la falta, y cuánto nos cuesta?",
    aviso:
      "El informe dice cuántas faltas hay, no en qué zona se hacen. Aquí van colocadas por sentido —lo que hacemos, en nuestro campo; lo que nos hacen, en el suyo—, no por dónde ocurrieron. Para saber dónde, «Nuestro balón parado» guarda el tipo de cada falta en contra, que sí lo registra el cuerpo técnico.",
  },
];

/**
 * Una cifra colocada en el campo.
 *
 * `x` e `y` van en tanto por ciento del campo, con el ataque hacia la derecha:
 * `x: 10` es nuestra área, `x: 90` la del rival, `y: 50` el centro.
 */
export type FichaCampo = {
  metrica: string;
  /** Un nombre corto: en el campo no cabe «Recuperaciones altas %». */
  rotulo: string;
  x: number;
  y: number;
  /** Cuando el valor es el del rival: «remates en contra» son los suyos. */
  contra?: boolean;
  /** Lo que hay que saber de esa cifra, al pasar por encima. */
  nota: string;
};

export const FICHAS: Record<MomentoJuego, FichaCampo[]> = {
  /* ---------------------------- CON BALÓN -------------------------- */
  con: [
    {
      metrica: "posesion",
      rotulo: "Posesión",
      x: 50,
      y: 50,
      nota: "Cuánto tiempo fue nuestro el balón. Sola no dice nada: hay que ver en qué se convirtió.",
    },
    {
      metrica: "pasesProgresivos",
      rotulo: "Pases progresivos",
      x: 33,
      y: 22,
      nota: "Los pases que avanzan de verdad hacia la portería contraria.",
    },
    {
      metrica: "cuotaUltimoTercio",
      rotulo: "Juego en el último tercio",
      x: 72,
      y: 18,
      nota: "Qué parte del juego se hizo en el tercio de ataque. Con posesión alta y esto bajo, la posesión se queda en el medio.",
    },
    {
      metrica: "centros",
      rotulo: "Centros",
      x: 76,
      y: 86,
      nota: "La vía del centro lateral. Es una decisión, no una virtud.",
    },
    {
      metrica: "entradasArea",
      rotulo: "Entradas al área",
      x: 80,
      y: 50,
      nota: "Llegar dentro conduciendo, no sólo rematar desde fuera.",
    },
    {
      metrica: "toquesArea",
      rotulo: "Toques en el área",
      x: 91,
      y: 35,
      nota: "Sin gente dentro no hay toques: es la medida indirecta de cuánta gente ocupa el área.",
    },
    {
      metrica: "xg",
      rotulo: "xG a favor",
      x: 91,
      y: 65,
      nota: "Lo que valían las ocasiones creadas, al margen de si entraron.",
    },
  ],

  /* ---------------------------- SIN BALÓN -------------------------- */
  sin: [
    {
      metrica: "ppda",
      rotulo: "PPDA",
      x: 62,
      y: 50,
      nota: "Pases que se le dejan dar al rival antes de una acción defensiva. Bajo es presionar mucho.",
    },
    {
      metrica: "recuperacionesAltas",
      rotulo: "Recuperaciones altas",
      x: 78,
      y: 22,
      nota: "Qué parte de los robos se hace en campo contrario. Es la medida de presionar arriba.",
    },
    {
      metrica: "duelosDefensivos",
      rotulo: "Duelos def. ganados",
      x: 38,
      y: 22,
      nota: "La primera línea de todo lo demás: lo que se gana defendiendo el uno contra uno.",
    },
    {
      metrica: "duelosAereos",
      rotulo: "Aéreos ganados",
      x: 18,
      y: 78,
      nota: "El duelo que decide centros y córners.",
    },
    {
      metrica: "interceptaciones",
      rotulo: "Interceptaciones",
      x: 42,
      y: 78,
      nota: "Cortar por lectura, sin entrar. Va con la posición, no con el físico.",
    },
    {
      metrica: "despejes",
      rotulo: "Despejes",
      x: 13,
      y: 50,
      nota: "Alejar sin control. Muchos no son buena defensa: son mucho tiempo dentro del área propia.",
    },
    {
      metrica: "tirosContra",
      rotulo: "Remates en contra",
      x: 9,
      y: 35,
      nota: "Lo que de verdad se concede, al final de todo lo demás.",
    },
    {
      /*
      | Pegado a los remates en contra, y no por sitio: es su lectura.
      |
      | Wyscout no da esta columna —su informe de equipo sólo trae el xG
      | propio— así que se deduce del xG del rival en ese mismo partido
      | (`conXgEnContra`, en `leer.ts`). Faltaba, y sin ella «remates en
      | contra» no distingue diez disparos de fuera del área de tres mano a
      | mano.
      */
      metrica: "xgContra",
      rotulo: "xG en contra",
      x: 9,
      y: 65,
      nota: "Lo que valían esas ocasiones. Es la medida honesta de lo que se concede.",
    },
  ],

  /* ----------------------- TRANSICIÓN OFENSIVA --------------------- */
  trOf: [
    {
      metrica: "recuperacionesAltas",
      rotulo: "Robos en campo rival",
      x: 66,
      y: 20,
      nota: "Donde empieza la transición buena: robar lejos de la propia portería.",
    },
    {
      metrica: "contras",
      rotulo: "Contraataques",
      x: 55,
      y: 50,
      nota: "Cuántas veces se salió corriendo al robar.",
    },
    {
      metrica: "contrasRemate",
      rotulo: "Contras con remate",
      x: 80,
      y: 62,
      nota: "Correr mucho sin rematar es correr para nada.",
    },
    {
      metrica: "minutosPorOcasion",
      rotulo: "Minutos por ocasión",
      x: 33,
      y: 62,
      nota: "Cuánto tiempo con balón hace falta para fabricar una ocasión. Menos es más vertical.",
    },
    {
      metrica: "pasesPorOcasion",
      rotulo: "Pases por ocasión",
      x: 33,
      y: 38,
      nota: "Cuántos pases cuesta llegar una vez.",
    },
    {
      metrica: "ataquesPos",
      rotulo: "Ataques posicionales",
      x: 55,
      y: 80,
      nota: "La otra vía: recomponer y empezar de nuevo. Los equipos completos tienen las dos.",
    },
  ],

  /* ---------------------- TRANSICIÓN DEFENSIVA --------------------- */
  trDef: [
    {
      metrica: "perdidas",
      rotulo: "Pérdidas",
      x: 50,
      y: 50,
      nota: "Todas las veces que se entregó el balón.",
    },
    {
      metrica: "perdidasBajas",
      rotulo: "Pérdidas en campo propio",
      x: 22,
      y: 28,
      nota: "Las caras: cada una es una transición del rival cerca de nuestra área.",
    },
    {
      metrica: "faltas",
      rotulo: "Faltas cometidas",
      x: 38,
      y: 76,
      nota: "Cortar la contra con falta frena al rival pero le regala la jugada ensayada.",
    },
    {
      metrica: "recuperacionesAltas",
      rotulo: "Presión tras pérdida",
      x: 70,
      y: 28,
      nota: "Robos en campo contrario: es lo que convierte una pérdida arriba en un intercambio que sale a cuenta.",
    },
    {
      metrica: "tirosContra",
      rotulo: "Remates en contra",
      x: 10,
      y: 52,
      nota: "La factura de la transición defensiva, cuando el repliegue no llega.",
    },
  ],

  /* -------------------------- BALÓN PARADO ------------------------- */
  abp: [
    {
      metrica: "corners",
      rotulo: "Córners a favor",
      x: 88,
      y: 12,
      nota: "El volumen de la estrategia ofensiva. Sin él no hay nada que rentabilizar.",
    },
    {
      metrica: "cornersRemate",
      rotulo: "Córners con remate",
      x: 88,
      y: 88,
      nota: "Lo que de verdad se entrena: que el córner acabe en cabeza.",
    },
    {
      metrica: "abp",
      rotulo: "Jugadas de ABP",
      x: 68,
      y: 50,
      nota: "Todas las jugadas paradas, no sólo los córners.",
    },
    {
      metrica: "abpRemate",
      rotulo: "ABP con remate",
      x: 82,
      y: 34,
      nota: "Qué parte de la estrategia termina en disparo.",
    },
    {
      metrica: "corners",
      rotulo: "Córners en contra",
      x: 12,
      y: 12,
      contra: true,
      nota: "Los que concede el equipo. Salen de la fila del rival en el mismo informe.",
    },
    {
      metrica: "cornersRemate",
      rotulo: "Córners en contra rematados",
      x: 12,
      y: 88,
      contra: true,
      nota: "De los córners que se conceden, cuántos acaban en remate suyo.",
    },
  ],

  /* --------------------------- LA FALTA ---------------------------- */
  /*
  | Aquí el campo es un reparto, no un mapa.
  |
  | Wyscout cuenta las faltas pero no dice en qué zona se hacen, así que lo
  | que se coloca es **de quién es cada cifra**: lo que hacemos, de mitad para
  | atrás; lo que nos hacen, de mitad para adelante; y los penaltis, cada uno
  | en su área. El aviso del momento lo dice con todas las letras: pintar esto
  | como si fueran zonas sería inventarse el dato.
  |
  | La falta es de las pocas acciones que se usan **a propósito** —cortar una
  | contra, parar el juego, romper un ritmo—, y por eso interesa el precio:
  | cuántas caben en cada amarilla y cuántas acaban siendo estrategia rival.
  */
  faltas: [
    {
      metrica: "faltas",
      rotulo: "Faltas cometidas",
      x: 38,
      y: 50,
      nota: "Las que hacemos. Solas no dicen nada: muchas con PPDA baja son la factura de presionar; muchas con PPDA alta es llegar tarde.",
    },
    {
      metrica: "faltas",
      rotulo: "Faltas recibidas",
      x: 66,
      y: 50,
      contra: true,
      nota: "Las que nos hacen, que salen de la fila del rival. Cuando se llega mucho, al contrario no le queda otra que infringir.",
    },
    {
      metrica: "faltasPorAmarilla",
      rotulo: "Faltas por amarilla",
      x: 50,
      y: 20,
      nota: "Cuántas faltas cuesta cada amonestación. Alto es infringir barato; bajo es que cada falta se paga y llegan las sanciones.",
    },
    {
      metrica: "amarillas",
      rotulo: "Tarjetas amarillas",
      x: 30,
      y: 24,
      nota: "Amonestaciones por partido. Con el calendario al lado avisa de los ciclos de sanción antes de que lleguen.",
    },
    {
      metrica: "rojas",
      rotulo: "Tarjetas rojas",
      x: 30,
      y: 78,
      nota: "Expulsiones por partido. Con pocos partidos una sola lo tiñe todo: se mira el número, no el promedio.",
    },
    {
      metrica: "faltasTiro",
      rotulo: "Faltas que nos lanzan",
      x: 14,
      y: 34,
      contra: true,
      nota: "De todo lo que se infringe, lo que acaba siendo un lanzamiento del rival: es la parte cara de la falta.",
    },
    {
      metrica: "penaltis",
      rotulo: "Penaltis en contra",
      x: 9,
      y: 60,
      contra: true,
      nota: "Los que concede el equipo. En una muestra corta es ruido, pero es la falta más cara que existe.",
    },
    {
      metrica: "penaltis",
      rotulo: "Penaltis a favor",
      x: 91,
      y: 50,
      nota: "Los que se consiguen. Van casi siempre con entrar mucho al área, no con el acierto en el área.",
    },
  ],
};

/* ------------------------------------------------------------------ */
/*  EL CÁLCULO                                                         */
/* ------------------------------------------------------------------ */

export type ValorFicha = {
  ficha: FichaCampo;
  nombre: string;
  unidad: "entero" | "decimal" | "porcentaje" | "minutos";
  mejorAlto: boolean | null;
  /** Lo del partido elegido. */
  partido: number | null;
  /** La referencia: nuestra media de la temporada o la de la categoría. */
  media: number | null;
  /**
   * Lo que cambia la cifra, en tanto por ciento y **tal cual**: 13 remates en
   * contra sobre una media de 8,33 son un +56 %, se mire como se mire.
   *
   * Es lo que se enseña. Antes se enseñaba `diferencia` —el mismo número con
   * el sentido de la métrica puesto— y ese +56 % salía en pantalla como
   * «−56 %» al lado de las dos cifras que lo desmentían: quien lo leía hacía
   * la división de cabeza y no le cuadraba. El juicio lo da el color, que para
   * eso está.
   */
  cambio: number | null;
  /**
   * El mismo cambio con el sentido de la métrica puesto: positivo es siempre
   * «mejor», también en PPDA o en remates en contra.
   *
   * **No se enseña como número**: se usa para el color, para ordenar y para
   * escribir la lectura de debajo.
   */
  diferencia: number | null;
  /**
   * 07/12/2026 (jueces): la cifra de un tramo con menos de 15 acciones de base
   * (`BASE_TRAMO`): su diferencia se pinta atenuada y con «tendencia».
   */
  tendencia?: boolean;
};

/**
 * CONTRA QUÉ SE COMPARA EL SEGUNDO CAMPO.
 *
 * Son dos preguntas distintas y las dos se hacen el lunes:
 *
 * - **`nuestra`** · ¿esto fue cosa de este partido o es lo que somos? La
 *   referencia es nuestra propia media de la temporada.
 * - **`liga`** · ¿y lo que somos, es mucho o poco? La referencia es lo que
 *   hace un equipo medio de la categoría, con todas las filas de todos los
 *   equipos juntas.
 *
 * Con tres jornadas la primera se mueve entera con un partido y la segunda no:
 * sesenta informes no los cambia nadie. Por eso conviene mirar las dos.
 */
export type ReferenciaCampo = "nuestra" | "liga" | "equipo";

/**
 * Las filas de un equipo concreto de la categoría, para la referencia
 * `equipo`: las suyas y las de quien le jugó, igual que las nuestras.
 */
export type OtroEquipo = { nombre: string; suyos: FilaPartido[]; contra: FilaPartido[] };

export const REFERENCIAS_CAMPO: {
  key: ReferenciaCampo;
  label: string;
  corto: string;
  explica: string;
}[] = [
  {
    key: "nuestra",
    label: "Nuestra media",
    corto: "Nuestra media",
    explica: "Lo que llevamos de temporada: ¿fue cosa de este partido o es lo que somos?",
  },
  {
    key: "liga",
    label: "La media de la liga",
    corto: "Media de la liga",
    explica: "Lo que hace un equipo medio de la categoría: ¿y lo que somos, es mucho o poco?",
  },
];

/**
 * Las cifras de un momento, para un partido y para la referencia.
 *
 * `nuestros` son nuestras filas de la temporada y `contrarios` las de quien nos
 * jugó, que hacen falta para las fichas marcadas «en contra» —los córners que
 * concedemos no son una columna: son los que sacó el rival—.
 *
 * Con `referencia: "liga"` el segundo campo deja de ser el nuestro y pasa a ser
 * el de un equipo medio de la categoría: `liga` son **todas** las filas de la
 * temporada, de todos los equipos. Ahí la distinción entre lo propio y lo del
 * rival se cae sola —cada partido está dos veces, una por equipo—, así que las
 * fichas «en contra» usan el mismo grupo: lo que saca un equipo medio es lo que
 * concede un equipo medio.
 */
export function fichasDe(
  momento: MomentoJuego,
  delPartido: FilaPartido | null,
  contraDelPartido: FilaPartido | null,
  nuestros: FilaPartido[],
  contrarios: FilaPartido[],
  referencia: ReferenciaCampo = "nuestra",
  liga: FilaPartido[] = [],
  otro: OtroEquipo | null = null,
): ValorFicha[] {
  /* Sin filas de la categoría no hay media de la categoría: manda la nuestra. */
  const contraLaLiga = referencia === "liga" && liga.length > 0;
  /* Y contra un equipo concreto, sus filas: lo suyo y lo que le hicieron. */
  const contraOtro = referencia === "equipo" && !!otro && otro.suyos.length > 0;

  /*
  | Sin partido elegido, a la izquierda va **nuestra temporada entera**.
  |
  | Es la tercera pregunta del área: no «cómo fue este partido» sino «cómo
  | somos nosotros comparados con la categoría». El dibujo es el mismo y la
  | cuenta también; lo único que cambia es que el lado izquierdo deja de ser un
  | partido y pasa a ser la media de todos los nuestros.
  */
  const nosotrosEnteros = delPartido === null;

  /*
  | 07/12/2026 (jueces, fútbol): contra nuestra media, el partido mirado NO
  | entra en ella («los otros 14»), como en Opta. Antes la J15 se comparaba con
  | una media que ya la llevaba dentro.
  */
  const mismo = (a: FilaPartido, b: FilaPartido | null) => !!b && a.fecha === b.fecha && a.partido === b.partido;
  const sinEste = (filas: FilaPartido[], este: FilaPartido | null) => {
    if (nosotrosEnteros || !este) return filas;
    const resto = filas.filter((p) => !mismo(p, este));
    return resto.length ? resto : filas;
  };
  const nuestrosRef = sinEste(nuestros, delPartido);
  const contrariosRef = sinEste(contrarios, contraDelPartido);

  return FICHAS[momento]
    .map((ficha) => {
      const met = METRICA_POR_KEY.get(ficha.metrica);

      if (!met) return null;

      const fila = ficha.contra ? contraDelPartido : delPartido;

      const grupo = contraOtro
        ? ficha.contra
          ? otro!.contra
          : otro!.suyos
        : contraLaLiga
          ? liga
          : ficha.contra
            ? contrariosRef
            : nuestrosRef;

      const partido = nosotrosEnteros
        ? valorEnGrupo(met, ficha.contra ? contrarios : nuestros)
        : fila
          ? valorEnPartido(met, fila)
          : null;

      const media = valorEnGrupo(met, grupo);

      /*
      | El sentido, una sola vez y al final.
      |
      | Dos cosas lo giran y hay que aplicarlas juntas, no una detrás de otra:
      | que la métrica sea de las de «menos es mejor» —PPDA, pérdidas— y que la
      | ficha mire al rival, donde más suyo es peor para nosotros. Calcularlo
      | por separado las cancelaba entre sí en los córners concedidos.
      */
      const mejorAlto =
        met.mejorAlto === null
          ? null
          : ficha.contra
            ? !met.mejorAlto
            : met.mejorAlto;

      const bruta =
        partido === null || media === null || media === 0
          ? null
          : ((partido - media) / Math.abs(media)) * 100;

      return {
        ficha,
        nombre: met.nombre,
        unidad: met.unidad,
        mejorAlto,
        partido,
        media,
        cambio: bruta,
        diferencia:
          bruta === null ? null : mejorAlto === false ? -bruta : bruta,
      };
    })
    .filter((v): v is ValorFicha => v !== null);
}

/** Los partidos del Castilla, del más reciente al más viejo. */
export const partidosDe = (nuestros: FilaPartido[]) =>
  [...nuestros].sort((a, b) => b.fecha.localeCompare(a.fecha));

/**
 * La frase que resume un momento en un partido.
 *
 * Sale de las mismas fichas del dibujo: lo que más se separó de la referencia
 * por arriba y por abajo, con el sentido de cada métrica ya puesto. Y dice
 * **contra qué** se ha comparado, que es la mitad de la frase: «por encima de
 * nuestra media» y «por encima de la categoría» no significan lo mismo.
 */
export function lecturaDeMomento(
  fichas: ValorFicha[],
  rival: string,
  referencia: ReferenciaCampo = "nuestra",
  otro = "",
  /** 07/12/2026: cómo se nombra la referencia si no es ninguna de las de siempre («nuestra media en Opta»). */
  contraTexto?: string,
) {
  const contra = contraTexto
    ? contraTexto
    :
    referencia === "liga"
      ? "la media de la categoría"
      : referencia === "equipo"
        ? `la media de ${otro}`
        : "nuestra media";

  const utiles = fichas.filter(
    (f): f is ValorFicha & { diferencia: number } =>
      f.diferencia !== null && f.mejorAlto !== null,
  );

  if (utiles.length === 0) {
    return "No hay bastantes cifras de este partido para compararlo con la media.";
  }

  const orden = [...utiles].sort((a, b) => b.diferencia - a.diferencia);

  /*
  | 07/12/2026 (jueces, fútbol): «lo mejor» y «lo peor» sólo con más de un 5 %
  | de diferencia sobre la referencia. Antes salía de lo mejor «juego en el
  | último tercio, +1 %», que es la media. Si nada mejora más de un 5 %, la
  | frase dice sólo lo peor; si nada se separa, lo dice.
  */
  const UMBRAL = 5;
  const mejor = orden[0].diferencia > UMBRAL ? orden[0] : null;
  const ultimo = orden[orden.length - 1];
  const peor = ultimo.diferencia < -UMBRAL && ultimo !== mejor ? ultimo : null;

  const porEncima = utiles.filter((f) => f.diferencia > 0).length;

  /*
  | Las dos cifras y el «más» o «menos», nunca un porcentaje con signo.
  |
  | «Remates en contra (−56 %)» era verdad y no se entendía: son 13 contra una
  | media de 8,33, o sea un 56 % **más**. Diciendo las dos cifras no hay manera
  | de leerlo al revés.
  */
  const cuenta = (f: ValorFicha) => {
    const cambio = f.cambio;

    const cuanto =
      cambio === null
        ? ""
        : `, un ${Math.abs(cambio).toFixed(0)} % ${cambio >= 0 ? "más" : "menos"}`;

    /* En minúscula salvo las siglas (19/11/2026): «xG a favor», no «xg a favor». */
    const rotulo = f.ficha.rotulo.replace(/\S+/g, (p) => (/[A-Z].*[A-Z]|^x[A-Z]/.test(p) ? p : p.toLowerCase()));

    return `${rotulo} (${formatea(f.partido, f.unidad)} frente a ${formatea(f.media, f.unidad)}${cuanto})`;
  };

  /* Sin rival no se está mirando un partido: somos nosotros de cuerpo entero. */
  const quien = rival ? `Contra ${rival}` : "Lo que llevamos de temporada";

  /*
  | 07/12/2026 (2.ª ronda, marketing): «quedaron 1 mejor» no decía cuál. Si
  | son pocas (hasta tres), se nombran con su cambio («juego en el último
  | tercio, +1 %»), y la frase no repite después que ninguna mejora mucho.
  */
  const mejores = orden.filter((f) => f.diferencia > 0);
  const nombraMejores =
    mejores.length > 0 && mejores.length <= 3
      ? ` (${mejores
          .map((f) => `${f.ficha.rotulo.replace(/\S+/g, (p) => (/[A-Z].*[A-Z]|^x[A-Z]/.test(p) ? p : p.toLowerCase()))}, ${f.cambio == null ? "" : `${f.cambio >= 0 ? "+" : "−"}${Math.abs(f.cambio).toFixed(0)} %`}`)
          .join("; ")})`
      : "";
  const cierre =
    mejor && peor
      ? `Lo mejor, ${cuenta(mejor)}; lo peor, ${cuenta(peor)}.`
      : peor
        ? `Lo peor, ${cuenta(peor)}.`
        : mejor
          ? `Lo mejor, ${cuenta(mejor)}.`
          : `Ninguna se separa más de un ${UMBRAL} % de ${contra}.`;

  return `${quien}, de ${utiles.length} cifras con un sentido claro quedaron ${porEncima} mejor que ${contra}${nombraMejores}. ${cierre}`;
}
