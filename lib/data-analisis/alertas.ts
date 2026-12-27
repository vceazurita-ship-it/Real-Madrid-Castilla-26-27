import type { FilaJugador, FilaPartido } from "./leer";
import {
  METRICAS,
  cocienteEnGrupo,
  formatea,
  percentil,
  temporadaDe,
  valorEnGrupo,
} from "./metricas";
import {
  ASPECTOS,
  UMBRAL_EQUIPO,
  destacadosDeEquipo,
} from "./destacados";
import {
  METRICAS_JUGADOR,
  VOLUMEN_DEL_PORCENTAJE,
  esNuestro,
  metricasDe,
  percentilEnPlantilla,
  puestoDe,
  universoDe,
  valorDe,
} from "./individual";

/**
 * LO QUE HAY QUE MIRAR HOY, SIN ABRIR NADA.
 *
 * La plataforma tiene cuarenta pantallas y ninguna avisa: hay que entrar a
 * buscar. Esto le da la vuelta —**el dato viene a por ti**— y se pone en la
 * portada: lo que se sale de lo normal, para bien y para mal, con el enlace a
 * la pantalla donde se mira entero.
 *
 * Tres reglas al escribir una alerta, que son las que impiden que esto se
 * convierta en ruido:
 *
 * - **Sólo lo que se sale.** Un percentil 55 no es noticia. Cada regla lleva
 *   su listón —±20 puntos en un aspecto, p85 en una métrica— y por debajo no
 *   aparece nada. Vale más una portada sin alertas que una con seis inventadas.
 * - **Las buenas también.** Un panel que sólo avisa de lo malo se lee como una
 *   bronca y se deja de mirar. Lo que el equipo hace mejor que nadie es tan
 *   accionable como lo que hace peor: se sostiene, se explota, se enseña.
 * - **Con su sitio.** Cada alerta dice a qué pantalla lleva y qué mirar al
 *   llegar. Una alerta sin destino es una preocupación, no una herramienta.
 *
 * Todo lo de aquí sale del dataset que ya está abierto en el servidor: ni una
 * lectura más, ni una hoja, ni una petición. Las alertas de otras áreas —los
 * seguimientos, por ejemplo— las arma quien tiene esos datos a mano.
 */

export type Alerta = {
  clave: string;
  tono: "buena" | "mala";
  /** De dónde sale: «Data · contra la liga». */
  area: string;
  titulo: string;
  /** Qué significa, en una línea. */
  detalle: string;
  /** La cifra que la dispara, ya escrita. */
  cifra: string;
  /**
   * La cifra principal sola («69,9», «97,3 %») y el titular sin ella
   * (30/10/2026): la tarjeta de la portada pinta la cifra en grande y la base
   * debajo, en vez de todo en la misma frase. Opcionales: las que no los
   * traen se pintan como siempre.
   */
  valor?: string;
  rotulo?: string;
  /**
   * Cuánto se sale de lo normal, de 0 a 100.
   *
   * Es lo único que ordena la lista: sin una medida común, un percentil 92 y
   * un aspecto a +40 no se pueden poner uno encima del otro.
   */
  fuerza: number;
  enlace: string;
  /** Qué mirar al llegar. */
  mira: string;
  /** Un segundo destino (17/11/2026, ronda 20): la ficha de Individual del jugador. */
  otro?: { href: string; texto: string };
};

/** Por debajo de estas acciones, un porcentaje se lee como tendencia (17/11/2026, ronda 20). */
const MUESTRA_CORTA = 15;

/** Cómo se llama el Castilla en los informes de Wyscout. */
const NOSOTROS = "Real Madrid Castilla";

/* A partir de aquí una métrica suelta deja de ser vaivén. */
const PERCENTIL_ALTO = 85;
const PERCENTIL_BAJO = 15;

/** Cuántos goles por partido de desvío sobre el xG ya son noticia. */
const DESVIO_GOL = 0.4;

/** Lo que se le pide a un jugador para juzgarle: los mismos minutos que en el resto de la app. */
const CUOTA_MINUTOS = 0.6;

/**
 * LOS EQUIPOS DEL GRUPO, NO TODOS LOS DE LA DESCARGA (25/12/2026, análisis:
 * «32 equipos del grupo» cuando el resto de la portada dice 20). La descarga
 * de Wyscout de la temporada trae también a los rivales de un amistoso o de
 * la Copa (Osasuna, Barcelona, Elche…) con uno o dos partidos. Del grupo son
 * los que llevan al menos el 40 % de los partidos del que más tiene (y tres
 * como mínimo); el resto no entra en ninguna comparación.
 */
export function soloDelGrupo<T extends { equipo: string }>(filas: T[]): T[] {
  const cuenta = new Map<string, number>();
  for (const f of filas) cuenta.set(f.equipo, (cuenta.get(f.equipo) ?? 0) + 1);
  const tope = Math.max(0, ...cuenta.values());
  const minimo = Math.max(3, Math.floor(tope * 0.4));
  return filas.filter((f) => (cuenta.get(f.equipo) ?? 0) >= minimo);
}

export function alertasDeData(
  partidos: FilaPartido[],
  jugadores: FilaJugador[],
): Alerta[] {
  const temporadas = [...new Set(partidos.map((p) => temporadaDe(p.fecha)))]
    .filter(Boolean)
    .sort();

  const actual = temporadas[temporadas.length - 1] ?? "";

  const liga = soloDelGrupo(partidos.filter((p) => temporadaDe(p.fecha) === actual));

  const equipos = [...new Set(liga.map((p) => p.equipo))];

  const nuestros = liga.filter((p) => p.equipo === NOSOTROS);

  if (nuestros.length === 0 || equipos.length < 5) return [];

  const alertas: Alerta[] = [];

  /* ---------------------------------------------------------------- */
  /*  1 · LOS ASPECTOS EN LOS QUE NOS SALIMOS                          */
  /* ---------------------------------------------------------------- */

  const aspectos = destacadosDeEquipo(NOSOTROS, liga, equipos, ASPECTOS);

  /* Las métricas que ya cuenta un aspecto no vuelven a salir sueltas. */
  const contadas = new Set<string>();

  for (const uno of aspectos) {
    if (Math.abs(uno.desviacion) < UMBRAL_EQUIPO) continue;

    for (const fila of uno.filas) contadas.add(fila.metrica.key);

    const arriba = uno.desviacion > 0;

    /*
    | 17/11/2026 (ronda 20, los tres jueces): el aspecto era el único
    | destacado sin cifra ni base. Ahora lleva la métrica que más lo empuja
    | (la más extrema del aspecto), con su valor por partido, su puesto, la
    | mediana del grupo, los partidos y la fuente. Sin esa métrica con valor,
    | el destacado no sale.
    */
    const guia = [...uno.filas].sort((a, b) => Math.abs(b.percentil - 50) - Math.abs(a.percentil - 50))[0];

    if (!guia || !Number.isFinite(guia.valor)) continue;

    const enTexto = (v: number) =>
      guia.metrica.unidad === "decimal" ? v.toFixed(1).replace(".", ",") : formatea(v, guia.metrica.unidad);

    const nombreGuia = guia.metrica.acumulable && guia.metrica.unidad === "decimal" ? `${guia.metrica.nombre} por partido` : guia.metrica.nombre;

    const valorGuia = enTexto(guia.valor);

    alertas.push({
      clave: `aspecto-${uno.aspecto.key}`,
      tono: arriba ? "buena" : "mala",
      area: "Data · los más destacados",
      titulo: arriba
        ? `${uno.aspecto.label}: de lo mejor de la categoría`
        : `${uno.aspecto.label}: de lo peor de la categoría`,
      /*
      | 05/12/2026 (jueces de la portada): «de lo peor del grupo» encima de un
      | «15º de 22» se contradecía (empates a 0,0 % que dejan el puesto a media
      | tabla). El titular sólo dice «de lo mejor / de lo peor» si la métrica
      | que lo empuja está en el quinto de arriba o de abajo; si no, «por encima
      | / por debajo del grupo», que es lo que dice el aspecto entero.
      */
      rotulo: `${uno.aspecto.label}, ${
        guia.puesto && guia.de && (arriba ? guia.puesto > Math.ceil(guia.de / 5) : guia.puesto <= guia.de - Math.ceil(guia.de / 5))
          ? `por ${arriba ? "encima" : "debajo"} del grupo`
          : `de lo ${arriba ? "mejor" : "peor"} del grupo`
      } · ${nombreGuia.replace(/\s*%\s*$/, "").toLowerCase().replace(/\bxg\b/g, "xG")}`,
      valor: valorGuia,
      detalle: `${uno.aspecto.explica}. Lo dicen ${uno.filas.length} métricas a la vez, no una suelta.`,
      cifra: [
        guia.puesto && guia.de
          ? `${guia.puesto}º de los ${guia.de} equipos del grupo${
              guia.metrica.mejorAlto === null
                ? ""
                : ` (${(uno.aspecto.key === "abpDef" || uno.aspecto.key === "centrosDef") !== (guia.metrica.mejorAlto === false) ? "menos es mejor" : "más es mejor"})`
            }`
          : "",
        Number.isFinite(guia.mediana) ? `mediana ${enTexto(guia.mediana)}` : "",
        `${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"} del Castilla`,
        "Wyscout",
      ]
        .filter(Boolean)
        .join(" · "),
      fuerza: Math.min(100, Math.abs(uno.desviacion) * 2),
      enlace: "/data-analisis?area=destacados",
      mira: "Ver el aspecto métrica a métrica y qué equipos se le parecen",
    });
  }

  /* ---------------------------------------------------------------- */
  /*  2 · LAS MÉTRICAS SUELTAS QUE SE DISPARAN                         */
  /* ---------------------------------------------------------------- */

  for (const metrica of METRICAS) {
    /* Las de estilo no se juzgan: tener muchos centros no es bueno ni malo. */
    if (metrica.mejorAlto === null) continue;

    if (contadas.has(metrica.key)) continue;

    const nuestro = valorEnGrupo(metrica, nuestros);

    if (nuestro === null) continue;

    const todos = equipos
      .map((e) => valorEnGrupo(metrica, liga.filter((p) => p.equipo === e)))
      .filter((v): v is number => v !== null);

    const p = percentil(nuestro, todos, metrica.mejorAlto);

    if (p === null || (p < PERCENTIL_ALTO && p > PERCENTIL_BAJO)) continue;

    const arriba = p >= PERCENTIL_ALTO;

    const puesto = arriba
      ? todos.filter((v) => (metrica.mejorAlto ? v > nuestro : v < nuestro)).length + 1
      : todos.filter((v) => (metrica.mejorAlto ? v < nuestro : v > nuestro)).length + 1;

    /* Un decimal y coma: con dos, 69,88 parece una precisión que no hay. */
    const valor =
      metrica.unidad === "decimal"
        ? nuestro.toFixed(1).replace(".", ",")
        : formatea(nuestro, metrica.unidad);

    /* El nombre ya trae «%» y el valor también: se dice una vez. */
    const nombreMetrica = valor.includes("%")
      ? metrica.nombre.replace(/\s*%\s*$/, "")
      : metrica.nombre;

    /* Un total de Wyscout es por partido: sin decirlo, «69,9 recuperaciones»
       parece el total de la temporada. */
    const nombreTitulo =
      metrica.acumulable && metrica.unidad === "decimal"
        ? `${nombreMetrica} por partido`
        : nombreMetrica;

    /*
    | 30/10/2026: un solo término para el conjunto —«los 20 equipos del
    | grupo», como la tarjeta de goles esperados— y el sentido («más es
    | mejor») una sola vez. La fuente al pie, como en las de jugadores.
    */
    const lugar = arriba
      ? puesto === 1
        ? "la mejor"
        : `${puesto}º`
      : puesto === 1
        ? "la más baja"
        : `${puesto}º por la cola`;

    /* La referencia: la mediana del grupo, con el mismo formato que la cifra. */
    const orden = [...todos].sort((a, b) => a - b);
    const mitad = Math.floor(orden.length / 2);
    const mediana = orden.length % 2 ? orden[mitad] : (orden[mitad - 1] + orden[mitad]) / 2;
    const med =
      metrica.unidad === "decimal"
        ? mediana.toFixed(1).replace(".", ",")
        : formatea(mediana, metrica.unidad);

    /*
    | 10/11/2026 (marketing): en el extremo de recuperaciones el titular dice
    | la lectura, no la métrica: «Somos los que menos recuperamos: 71,0 por
    | partido frente a una mediana de 77,9».
    */
    const lectura =
      metrica.key === "recuperaciones" && puesto === 1
        ? `Somos los que ${arriba ? "más" : "menos"} recuperamos`
        : null;

    alertas.push({
      clave: `metrica-${metrica.key}`,
      tono: arriba ? "buena" : "mala",
      area: "Data · contra el grupo",
      titulo: lectura
        ? `${lectura}: ${valor} por partido frente a una mediana de ${med}`
        : `${nombreTitulo}: ${valor}, ${lugar} de los ${todos.length} equipos del grupo`,
      rotulo: lectura ? `${lectura} · por partido` : nombreTitulo,
      valor,
      detalle: metrica.comoLeer,
      /* 25/12/2026 (análisis): un porcentaje con su base delante, «34 de 154 córners con remate». */
      cifra: `${baseDelPorcentaje(metrica, nuestros)}${lugar} de los ${todos.length} equipos del grupo (${metrica.mejorAlto ? "más es mejor" : "menos es mejor"}) · mediana ${med} · ${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"} del Castilla · Wyscout`,
      fuerza: Math.min(100, Math.abs(p - 50) * 2),
      enlace: metrica.key === "recuperaciones" ? "/laboratorio/transiciones" : "/data-analisis?area=liga",
      /* Todas con la misma forma, «Ver …», como las de jugadores. */
      mira:
        metrica.key === "recuperaciones"
          ? "Ver a qué altura robamos, para llevarlo a la tarea"
          : "Ver la métrica contra el grupo en Data análisis",
    });
  }

  /* ---------------------------------------------------------------- */
  /*  3 · LO QUE SE MARCA POR ENCIMA O POR DEBAJO DE LO QUE SE GENERA  */
  /* ---------------------------------------------------------------- */

  const metDif = METRICAS.find((m) => m.key === "golesMenosXg");

  const dif = metDif ? valorEnGrupo(metDif, nuestros) : null;

  if (dif !== null && Math.abs(dif) >= DESVIO_GOL) {
    const arriba = dif > 0;

    alertas.push({
      clave: "goles-menos-xg",
      tono: arriba ? "buena" : "mala",
      area: "Data · nuestra historia",
      titulo: arriba
        ? "Se marca por encima de lo que valen las ocasiones"
        : "Se marca por debajo de lo que valen las ocasiones",
      detalle: arriba
        ? "Acierto por delante de lo generado. Sostenido es un buen delantero; en tres partidos, casi siempre vuelve a su sitio."
        : "Se generan ocasiones que no se terminan. Si el xG sostiene, es cuestión de tiempo; si no, el problema está antes del remate.",
      /* Coma decimal y signo «−» como en la portada; con la base de partidos. */
      cifra: `${dif >= 0 ? "+" : "−"}${Math.abs(dif).toFixed(2).replace(".", ",")} goles por partido sobre el xG · en ${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"}`,
      fuerza: Math.min(100, Math.abs(dif) * 60),
      enlace: "/data-analisis?area=historia",
      mira: "La serie por temporadas y el partido a partido de este curso.",
    });
  }

  /* ---------------------------------------------------------------- */
  /*  4 · LOS NUESTROS, CONTRA LOS DE SU PUESTO EN LA CATEGORÍA        */
  /* ---------------------------------------------------------------- */

  const deEsteAno = jugadores.filter((j) => j.temporada === "actual");

  const plantilla = deEsteAno.filter((j) => esNuestro(j));

  const jornadas = Math.max(...deEsteAno.map((j) => j.partidos), 1);

  const posibles = Math.max(
    jornadas * 90,
    ...plantilla.map((j) => j.minutos),
    1,
  );

  const universo = universoDe(jugadores, "liga");

  for (const jugador of plantilla) {
    if (jugador.minutos / posibles < CUOTA_MINUTOS) continue;

    const puesto = puestoDe(jugador.posicion);

    const iguales = universo.filter((j) => puestoDe(j.posicion) === puesto);

    if (iguales.length < 8) continue;

    let mejor: {
      nombre: string;
      percentil: number;
      valor: number;
      unidad: string;
      /** ¿Es un «/90»? Entonces la cifra lleva «por 90′» y su total aproximado (11/12/2026, fútbol). */
      por90: boolean;
      /** De cuántas acciones sale el porcentaje, si lo es (30/10/2026). */
      intentos: number | null;
    } | null = null;

    let flojas = 0;

    for (const metrica of metricasDe(puesto)) {
      if (metrica.mejorAlto === null) continue;

      const valor = valorDe(jugador, metrica.columna);

      if (valor === null) continue;

      const p = percentilEnPlantilla(
        valor,
        iguales
          .map((c) => valorDe(c, metrica.columna))
          .filter((v): v is number => v !== null),
        metrica.mejorAlto,
      );

      if (p === null) continue;

      if (p <= 10) flojas += 1;

      /* Un penalti acertado de un solo lanzado da un 100 % que no es dato: sin
         el número de casos detrás, no se destaca. */
      if (/penalt/i.test(metrica.nombre)) continue;

      /* Lo mismo con las faltas directas a portería (29/10/2026, fútbol): un 100 % de 2 de 2
         no es dato, y la alerta no lleva el número de intentos. */
      if (/falta.*directa|directa.*portería/i.test(metrica.nombre)) continue;

      /*
      | El porcentaje, con sus acciones detrás (30/10/2026, análisis): «97,3 %»
      | sale de N pases, y N se saca del volumen por 90 y de los minutos. Por
      | debajo del mínimo de `VOLUMEN_DEL_PORCENTAJE` —el mismo que usa la
      | ficha del jugador— no se destaca: es muestra corta.
      */
      const volumen = VOLUMEN_DEL_PORCENTAJE[metrica.columna];
      const porNoventa = volumen ? valorDe(jugador, volumen.columna) : null;

      if (volumen && (porNoventa === null || porNoventa < volumen.minimo)) continue;

      const intentos = porNoventa !== null ? Math.round((porNoventa * jugador.minutos) / 90) : null;

      if (p >= 95 && (!mejor || p > mejor.percentil)) {
        mejor = {
          nombre: metrica.nombre,
          percentil: p,
          valor,
          unidad: metrica.unidad,
          por90: /\/90\s*$/.test(metrica.columna),
          intentos,
        };
      }
    }

    if (mejor) {
      /*
      | Titular y base, sin repetir la cifra (30/10/2026): «Jorge Cestero ·
      | acierto en el pase corto 97,3 %» y debajo «percentil 97 entre 120
      | jugadores de su puesto · 709′ · Wyscout». Fuera el vago «está entre
      | los mejores de su puesto».
      */
      /* 11/12/2026 (fútbol: «un 1,6 suelto»): un «/90» lleva su unidad y el total que suma en sus minutos. */
      const v = `${formatea(mejor.valor, mejor.unidad as never)}${mejor.por90 ? " por 90′" : ""}`;
      /* «Acierto en corto % 97,6 %» llevaba el símbolo dos veces. */
      const nombreMetrica = v.includes("%") ? mejor.nombre.replace(/\s*%\s*$/, "") : mejor.nombre;

      const corta = Boolean(mejor.intentos && mejor.unidad === "porcentaje" && mejor.intentos < MUESTRA_CORTA);

      const deCuantos =
        mejor.intentos && mejor.unidad === "porcentaje"
          ? `${corta ? "tendencia, muestra corta: " : ""}${Math.round((mejor.valor / 100) * mejor.intentos)} de ${mejor.intentos} · `
          : mejor.por90
            ? `≈ ${Math.round((mejor.valor * jugador.minutos) / 90)} en total · `
            : "";

      alertas.push({
        clave: `jugador-bien-${jugador.jugador}`,
        tono: "buena",
        area: "Data · jugador a jugador",
        titulo: `${jugador.jugador} · ${nombreMetrica.charAt(0).toLowerCase()}${nombreMetrica.slice(1)} ${v}`,
        rotulo: `${jugador.jugador} · ${nombreMetrica.charAt(0).toLowerCase()}${nombreMetrica.slice(1)}`,
        valor: v,
        detalle: `Con ${jugador.minutos}′ jugados no es una casualidad de un rato.`,
        /* Misma base en todas (10/11/2026): percentil · muestra · partidos · minutos · fuente. */
        cifra: `${deCuantos}percentil ${mejor.percentil} entre ${iguales.length} jugadores de su puesto · ${jugador.partidos} ${jugador.partidos === 1 ? "partido" : "partidos"} · ${jugador.minutos}′ · Wyscout`,
        /* Con muestra corta pesa la mitad: no le quita el sitio a una cifra con base. */
        fuerza: Math.min(100, (mejor.percentil - 50) * 2) * (corta ? 0.5 : 1),
        enlace: `/data-analisis?area=individual&jugador=${encodeURIComponent(jugador.jugador)}`,
        /* Una acción concreta y no el pie genérico (29/10/2026, fútbol). */
        mira: "Sus datos en Data análisis",
        otro: { href: `/individual?nombre=${encodeURIComponent(jugador.jugador)}`, texto: "Su ficha y seguimiento" },
      });
    }

    /*
    | Tres cosas en el percentil 10 no es «una métrica mala»: es que en algo
    | del juego se le está pidiendo lo que no da, y con esos minutos encima.
    */
    if (flojas >= 3) {
      alertas.push({
        clave: `jugador-flojo-${jugador.jugador}`,
        tono: "mala",
        area: "Data · jugador a jugador",
        titulo: `${jugador.jugador} juega mucho y va por detrás de los de su puesto`,
        detalle: `${flojas} métricas en el percentil 10 o por debajo, contra los ${iguales.length} de su puesto de la categoría. O es el rol o es la forma: las dos cosas se trabajan.`,
        cifra: `${Math.round((jugador.minutos / posibles) * 100)} % de los minutos`,
        fuerza: Math.min(100, 40 + flojas * 8),
        enlace: "/data-analisis?area=individual",
        mira: "Dónde le falta, y si el trabajo individual va de eso.",
      });
    }
  }

  return alertas.sort((a, b) => b.fuerza - a.fuerza);
}

/* ------------------------------------------------------------------ */
/*  LO QUE DE VERDAD SALE A LA PORTADA                                 */
/* ------------------------------------------------------------------ */

/**
 * De treinta y cinco avisos a una docena.
 *
 * Las reglas de arriba disparan mucho —hay cincuenta y siete métricas y
 * veintitantos jugadores— y una portada con treinta alertas no avisa de nada:
 * se lee como una lista y se deja de mirar a la semana.
 *
 * Tres cortes, en este orden:
 *
 * - **Uno por jugador.** Alguien puede estar en el percentil 97 en una cosa y
 *   en el 8 en tres: las dos son verdad, pero en la portada ocupa una línea,
 *   la más fuerte.
 * - **Cupo por familia.** Sin él, seis «está entre los mejores de su puesto»
 *   seguidos tapan el aspecto colectivo que hay debajo.
 * - **Las dos caras.** Si tras los cortes sólo quedan buenas —o sólo malas—,
 *   se rescata lo más fuerte del otro lado. Un panel de una sola cara miente
 *   por omisión.
 */
export function seleccionaAlertas(alertas: Alerta[], tope = 12): Alerta[] {
  const porJugador = new Map<string, Alerta>();

  const resto: Alerta[] = [];

  for (const a of alertas) {
    const jugador = /^jugador-(?:bien|flojo)-(.+)$/.exec(a.clave)?.[1];

    if (!jugador) {
      resto.push(a);
      continue;
    }

    const puesta = porJugador.get(jugador);

    if (!puesta || a.fuerza > puesta.fuerza) porJugador.set(jugador, a);
  }

  const CUPOS: Record<string, number> = {
    aspecto: 3,
    metrica: 3,
    jugador: 3,
    otra: 2,
  };

  const familia = (a: Alerta) =>
    a.clave.startsWith("aspecto-")
      ? "aspecto"
      : a.clave.startsWith("metrica-")
        ? "metrica"
        : a.clave.startsWith("jugador-")
          ? "jugador"
          : "otra";

  const puestas: Alerta[] = [];
  const cuenta: Record<string, number> = {};

  const candidatas = [...resto, ...porJugador.values()].sort(
    (a, b) => b.fuerza - a.fuerza,
  );

  for (const a of candidatas) {
    const f = familia(a);

    if ((cuenta[f] ?? 0) >= CUPOS[f]) continue;

    cuenta[f] = (cuenta[f] ?? 0) + 1;

    puestas.push(a);

    if (puestas.length >= tope) break;
  }

  /* Y que se vean las dos caras, aunque una sea más floja. */
  for (const tono of ["buena", "mala"] as const) {
    if (puestas.some((a) => a.tono === tono)) continue;

    const rescatada = candidatas.find((a) => a.tono === tono);

    if (rescatada) puestas.push(rescatada);
  }

  return puestas.sort((a, b) => b.fuerza - a.fuerza);
}

/** Para que quien la pinte no tenga que saber cuántas métricas hay. */
export const METRICAS_MIRADAS = METRICAS.filter((m) => m.mejorAlto !== null).length;

export const METRICAS_JUGADOR_MIRADAS = METRICAS_JUGADOR.length;

/** «34 de 154 córners con remate · »: la base de un porcentaje que es un cociente; "" si no lo es. */
function baseDelPorcentaje(metrica: (typeof METRICAS)[number], filas: FilaPartido[]): string {
  const c = cocienteEnGrupo(metrica, filas);
  if (!c) return "";
  const nombre = metrica.nombre.replace(/\s*%\s*$/, "").toLowerCase();
  return `${Math.round(c.arriba)} de ${Math.round(c.abajo)} ${nombre} · `;
}
