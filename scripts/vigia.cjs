/**
 * EL VIGÍA: LOS BOTONES DE AJUSTES, ATENDIDOS AL MOMENTO.
 *
 * Los botones de `/ajustes` dejan un encargo en Supabase porque el servidor no
 * puede hacer el trabajo: BeSoccer le contesta con páginas vacías y Wyscout
 * sólo se baja manejando un Chrome con la sesión del club. Hasta el 19/09/2026
 * ese encargo lo recogía la tarea nocturna, que se despierta cada dos horas:
 * se pulsaba el botón y pasaba una hora sin que ocurriera nada.
 *
 * Esto se queda despierto en el ordenador del club y mira cada diez segundos:
 *
 *   - `quiniela` → `quiniela-resultados.cjs`. Segundos.
 *   - `rivales`  → lanza la tarea programada de la jornada nocturna. Unos
 *                  cuarenta minutos. Se lanza **la tarea** y no el .cmd a pelo
 *                  para que nunca corran dos pasadas a la vez: el Programador
 *                  no arranca una segunda (`IgnoreNew`). El .cmd apunta él mismo
 *                  cuándo empieza y cómo acaba.
 *   - `wyscout`  → `wyscout-semanal.cmd --forzar`: baja los equipos y los
 *                  jugadores, relee la carpeta, toma la foto de la jornada y
 *                  publica. Unos diez minutos, con un Chrome que se mueve solo.
 *   - `partido`  → `analisis-partido.cjs`: el análisis entero del último
 *                  partido (Wyscout, Hudl, cámara táctica) en todas las
 *                  secciones. Horas. Va contando el paso en el encargo.
 *                  Comparte el Chrome de Wyscout: nunca corren a la vez.
 *
 * Y cada medio minuto deja un latido (`mantenimiento:vigia`), para que la
 * pantalla sepa si hay alguien escuchando o si el ordenador está apagado.
 *
 *   node scripts/vigia.cjs             → se queda escuchando
 *   node scripts/vigia.cjs --una       → mira una vez, hace lo que haya y sale
 *   node scripts/vigia.cjs --reiniciar → pide al vigía en marcha que se
 *                                        reinicie EN CUANTO no haya nada en
 *                                        marcha (25/12/2026): nunca a medias
 *
 * Lo arranca `scripts/instalar-vigia.ps1` al entrar en Windows, sin ventana.
 * El registro queda en `.cache/vigia/`.
 */

const { execFile, execFileSync, spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("path");

const RAIZ = path.join(__dirname, "..");

require(path.join(RAIZ, "scripts/cargador-ts.cjs"));

const { createClient } = require(path.join(RAIZ, "lib/datos/cliente.cjs")); /* con reserva */

const {
  CLAVE_MANTENIMIENTO,
  CLAVE_VIGIA,
  estadoEncargo,
  normalizaMantenimiento,
} = require(path.join(RAIZ, "lib/mantenimiento.ts"));

const { entorno } = require(path.join(RAIZ, "scripts/supabase-local.cjs"));
const { ETAPAS, Seguimiento, recorridoCortado } = require(path.join(RAIZ, "lib/progreso.ts"));

const TAREA_NOCTURNA = "RMCF Castilla - Jornada nocturna";

/* Un puerto sólo para saber si ya hay otro vigía: si está cogido, sobra éste. */
const PUERTO_TESTIGO = 47831;

const CADA_MS = 10_000;

const LATIDO_MS = 30_000;

const REGISTRO = path.join(RAIZ, ".cache", "vigia");

fs.mkdirSync(REGISTRO, { recursive: true });

const soloUna = process.argv.includes("--una");

/*
| REINICIAR SIN CORTAR NADA (25/12/2026). `--reiniciar` sólo deja el pedido
| en .cache/vigia/reiniciar.pedido: el vigía en marcha lo ve en su ronda y, en
| cuanto no hay ningún trabajo (ni hijo, ni Opus del creador de tareas, ni
| subida a GitHub), sale y vuelve a lanzar su tarea programada. Así el código
| nuevo entra sin cortar a nadie a medias.
*/
const FICHERO_REINICIO = path.join(REGISTRO, "reiniciar.pedido");

if (process.argv.includes("--reiniciar")) {
  fs.writeFileSync(FICHERO_REINICIO, new Date().toISOString());
  console.log("Pedido: el vigía se reiniciará en cuanto no tenga nada en marcha (míralo en .cache/vigia/vigia.log).");
  process.exit(0);
}

/* ------------------------------------------------------------------ */
/*  REGISTRO                                                           */
/* ------------------------------------------------------------------ */

const FICHERO_LOG = path.join(REGISTRO, "vigia.log");

function apunta(texto) {
  const linea = `${new Date().toLocaleString("es-ES")} · ${texto}`;

  console.log(linea);

  try {
    /* Que no crezca sin fin: pasado un mega, se empieza otro. */
    if (fs.existsSync(FICHERO_LOG) && fs.statSync(FICHERO_LOG).size > 1_000_000) {
      fs.renameSync(FICHERO_LOG, path.join(REGISTRO, "vigia.anterior.log"));
    }

    fs.appendFileSync(FICHERO_LOG, `${linea}\n`);
  } catch {
    /* sin registro se sigue igual */
  }
}

/* ------------------------------------------------------------------ */
/*  SUPABASE                                                           */
/* ------------------------------------------------------------------ */

const env = entorno();

if (!env) {
  apunta("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.local.");

  process.exit(1);
}

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

/*
| 25/11/2026 — Supabase cortó por bajada de datos (5,58 de 5,5 GB): leer el
| documento entero (~10 KB) dos veces cada 10 s eran ~170 MB al día, casi
| todo el gasto diario. Ahora se pregunta sólo su `updated_at` (unos bytes) y
| el documento se baja únicamente si ha cambiado. Copia por llamada: quien la
| reciba puede tocarla sin estropear la guardada.
*/
let encargosVistos = null;

async function leeEncargos() {
  const { data: sello, error: errorSello } = await supabase
    .from("app_documents")
    .select("updated_at")
    .eq("key", CLAVE_MANTENIMIENTO)
    .maybeSingle();

  if (errorSello) throw new Error(claro(errorSello.message));

  if (encargosVistos && sello?.updated_at && sello.updated_at === encargosVistos.updated_at) {
    return structuredClone(encargosVistos.valor);
  }

  const { data, error } = await supabase
    .from("app_documents")
    .select("data, updated_at")
    .eq("key", CLAVE_MANTENIMIENTO)
    .maybeSingle();

  if (error) throw new Error(claro(error.message));

  const valor = normalizaMantenimiento(data?.data);
  encargosVistos = data?.updated_at ? { updated_at: data.updated_at, valor } : null;

  return structuredClone(valor);
}

/**
 * Cambia el trozo de una tarea, releyendo justo antes.
 *
 * El documento lo escribe también la app cuando alguien pulsa un botón: con
 * una copia de hace diez segundos se podría llevar por delante ese pedido.
 */
/*
| En fila (09/10/2026). Quiniela, carpeta, Wyscout y el partido corren a la
| vez y cada uno releía y reescribía el documento entero: el «empieza» de uno
| podía llevarse el «hecho» que otro acababa de escribir, y ese encargo se
| quedaba «en marcha» hasta agotar su plazo. Dentro de este vigía, una
| escritura detrás de otra.
*/
let colaDeEscrituras = Promise.resolve();

/** Un error de Supabase legible: un 5xx de Cloudflare llega como una página HTML entera. */
function claro(mensaje) {
  const texto = String(mensaje ?? "").trim();

  if (texto.startsWith("<")) return "Supabase no contesta (error del servidor)";

  return texto.slice(0, 200);
}

function marca(tarea, cambio) {
  /* Escritura condicional (09/10/2026): sólo entra si `updated_at` sigue
     siendo el leído. Si la app ha apuntado un pedido en medio, se relee y se
     vuelve a aplicar el cambio en vez de pisarlo. */
  const escribe = async () => {
    for (let intento = 0; intento < 6; intento++) {
      const { data: fila, error: errorLectura } = await supabase
        .from("app_documents")
        .select("data, updated_at")
        .eq("key", CLAVE_MANTENIMIENTO)
        .maybeSingle();

      if (errorLectura) throw new Error(claro(errorLectura.message));

      const estado = normalizaMantenimiento(fila?.data);

      const data = { ...estado, [tarea]: { ...estado[tarea], ...cambio } };

      const updated_at = new Date().toISOString();

      if (!fila) {
        const { error } = await supabase.from("app_documents").insert({ key: CLAVE_MANTENIMIENTO, kind: "mantenimiento", data, updated_at });

        if (!error) return;

        if (error.code !== "23505") throw new Error(claro(error.message));

        continue;
      }

      const { data: filas, error } = await supabase
        .from("app_documents")
        .update({ data, updated_at })
        .eq("key", CLAVE_MANTENIMIENTO)
        .eq("updated_at", fila.updated_at)
        .select("key");

      if (error) throw new Error(claro(error.message));

      if (filas?.length) return;

      await new Promise((r) => setTimeout(r, 150 + Math.random() * 350));
    }

    throw new Error("el documento de encargos cambia sin parar");
  };

  const turno = colaDeEscrituras.then(escribe, escribe);

  colaDeEscrituras = turno.catch(() => {});

  return turno;
}

const empieza = (tarea) => marca(tarea, { empezadoEn: new Date().toISOString() });

/*
| El final, sin rendirse (09/10/2026). Si al acabar no había red —el vigía
| apunta «fetch failed» casi a diario—, el «hecho» se perdía: el encargo se
| quedaba «en marcha» hasta su plazo (doce horas en el partido) y, si la red
| volvía justo en el segundo intento, salía «se ha roto» aunque el trabajo
| hubiera ido bien. Ahora se reintenta con esperas crecientes hasta que
| entra, y la pantalla sabe además cuándo fue la última buena (`bienEn`).
*/
/*
| Pausar, cancelar o reiniciar desde Ajustes (09/11/2026). La ronda ve la
| orden, corta el árbol de procesos de la tarea y la apunta aquí; `acaba`
| cambia entonces el «ha fallado (código 1)» por lo que de verdad pasó y, al
| reiniciar, vuelve a dejarla pedida. Mientras la orden está puesta, `ejecuta`
| no lanza el paso siguiente de esa tarea.
*/
const cortadoPorOrden = new Map();
const ordenesAtendidas = new Set();

const TEXTO_ORDEN = {
  cancelar: "cancelado desde Ajustes",
  pausar: "en pausa desde Ajustes: «Reanudar» sigue desde donde iba",
  reiniciar: "cortado para reiniciar desde Ajustes; vuelve a empezar",
};

async function acaba(tarea, ok, resultado, extra = {}) {
  const orden = cortadoPorOrden.get(tarea);

  if (orden) {
    cortadoPorOrden.delete(tarea);
    ok = false;
    resultado = TEXTO_ORDEN[orden];
    extra = { ...extra, pausado: orden === "pausar" ? true : undefined };
  }

  const hechoEn = new Date().toISOString();

  const cambio = { hechoEn, ok, resultado, ...extra, ...(ok ? { bienEn: hechoEn } : {}), ...cierraSeguimiento(tarea, ok) };

  for (let intento = 0; ; intento++) {
    try {
      await marca(tarea, cambio);

      /* Un segundo después del «hecho», para que cuente como pedido nuevo. */
      if (orden === "reiniciar") {
        await marca(tarea, { pedidoEn: new Date(Date.now() + 1000).toISOString(), pedidoPor: "reiniciado desde Ajustes", pausado: undefined });
        apunta(`${tarea}: reiniciado desde Ajustes; vuelve a la cola.`);
      }

      return;
    } catch (error) {
      if (intento === 0) apunta(`${tarea}: no se puede apuntar cómo acabó (${claro(error.message)}); se reintenta hasta que haya red.`);

      await new Promise((r) => setTimeout(r, Math.min(60_000, 5_000 * 2 ** intento)));
    }
  }
}

/* ------------------------------------------------------------------ */
/*  EL PROGRESO                                                        */
/* ------------------------------------------------------------------ */

/*
| Por dónde va cada trabajo (04/10/2026): etapa, cuenta («60/532») y lo que
| queda, para que Ajustes enseñe un porcentaje y no sólo «en marcha». Las reglas
| están en `lib/progreso.ts`; aquí sólo se le pasan las líneas de cada script y
| se publica en el latido, como mucho cada pocos segundos.
|
| Lo que tarda cada etapa se aprende de las pasadas que fueron bien
| (`.cache/vigia/duraciones.json`, la mediana de las cinco últimas), así que
| el «quedan X min» se ajusta a ESTE ordenador y a ESTA red.
*/
const seguimientos = new Map();

let progresoCambiado = false;

const FICHERO_DURACIONES = path.join(REGISTRO, "duraciones.json");

function leeDuraciones() {
  try {
    return JSON.parse(fs.readFileSync(FICHERO_DURACIONES, "utf8"));
  } catch {
    return {};
  }
}

function esperadoDe(tarea) {
  const historia = leeDuraciones()[tarea];

  if (!Array.isArray(historia) || !historia.length) return undefined;

  const columnas = Math.max(...historia.map((fila) => fila.length));

  return Array.from({ length: columnas }, (_, i) => {
    const vistas = historia
      .map((fila) => fila[i])
      .filter((x) => typeof x === "number" && x > 0)
      .sort((a, b) => a - b);

    return vistas.length ? vistas[Math.floor(vistas.length / 2)] : 0;
  });
}

function sigue(tarea, plan) {
  const seguimiento = new Seguimiento(tarea, esperadoDe(tarea), Date.now(), plan);

  seguimientos.set(tarea, seguimiento);
  progresoCambiado = true;

  return (linea) => {
    if (seguimiento.linea(linea)) progresoCambiado = true;
  };
}

/** Al acabar: el recorrido para el encargo, y lo aprendido al fichero. */
function cierraSeguimiento(tarea, ok) {
  const seguimiento = seguimientos.get(tarea);

  if (!seguimiento) return {};

  seguimientos.delete(tarea);
  progresoCambiado = true;

  olvidaEnCurso(tarea);

  const { recorrido, duraciones } = seguimiento.cierra(ok);

  if (ok && duraciones.some((d) => d !== null)) {
    try {
      const todas = leeDuraciones();

      todas[tarea] = [...(todas[tarea] ?? []), duraciones].slice(-5);

      fs.writeFileSync(FICHERO_DURACIONES, JSON.stringify(todas));
    } catch {
      /* sin lo aprendido, valen los minutos de partida */
    }
  }

  return { recorrido };
}

/*
| Lo que va, también en disco (04/10/2026). Si el ordenador se apaga a media
| pasada, el encargo se quedaba «en marcha» hasta agotar su plazo y se perdía
| por dónde iba. Al volver, el vigía lo lee de aquí, apunta en el encargo en
| qué etapa se cortó y la pantalla propone seguir desde ahí.
*/
const FICHERO_EN_CURSO = path.join(REGISTRO, "en-curso.json");

function leeEnCurso() {
  try {
    return JSON.parse(fs.readFileSync(FICHERO_EN_CURSO, "utf8"));
  } catch {
    return {};
  }
}

function guardaEnCurso() {
  try {
    const todo = leeEnCurso();

    for (const [tarea, sg] of seguimientos) todo[tarea] = sg.estado();

    fs.writeFileSync(FICHERO_EN_CURSO, JSON.stringify(todo));
  } catch {
    /* sin copia en disco, un corte se ve como «cortado» y ya */
  }
}

function olvidaEnCurso(tarea) {
  try {
    const todo = leeEnCurso();

    delete todo[tarea];

    fs.writeFileSync(FICHERO_EN_CURSO, JSON.stringify(todo));
  } catch {
    /* nada */
  }
}

/** Las pasadas que se cortaron sin acabar: se cierran con lo que se sabía de ellas. */
async function cierraCortadas(estados) {
  const todo = leeEnCurso();

  for (const [tarea, vivo] of Object.entries(todo)) {
    if (!ETAPAS[tarea] || !vivo || enMarcha.has(tarea) || seguimientos.has(tarea)) continue;

    if (tarea === "rivales" && nocturnaCorriendo) continue;

    /* Sólo si el encargo sigue sin cerrar: si ya tiene su final, sobra. */
    if (estados[tarea] !== "en-marcha" && estados[tarea] !== "cortado") {
      olvidaEnCurso(tarea);
      continue;
    }

    const recorrido = recorridoCortado(tarea, vivo);

    const donde = recorrido.find((r) => r.estado === "fallo")?.nombre ?? "";

    await marca(tarea, {
      hechoEn: new Date().toISOString(),
      ok: false,
      resultado: `se cortó${donde ? ` en «${donde}»` : ""} (se apagó o se cerró el ordenador del club); se puede seguir desde ahí`,
      recorrido,
      paso: "",
    });

    olvidaEnCurso(tarea);

    apunta(`${tarea}: la pasada anterior se cortó${donde ? ` en «${donde}»` : ""}; queda apuntado.`);
  }
}

/** El plan de la pasada que se pide (las etapas a hacer), o nada si es entera. */
const planDe = (encargo) => (Array.isArray(encargo?.plan) && encargo.plan.length ? encargo.plan.map(Number) : undefined);

/**
 * Lee lo que va escribiendo un registro que no es nuestro.
 *
 * Wyscout y la jornada nocturna son `.cmd` que mandan su salida a su propio
 * fichero (`.cache/wyscout`, `.cache/jornada-nocturna`), no a nosotros. Se
 * coge el más nuevo que se haya tocado desde que empezó el trabajo y se le va
 * leyendo lo que crece.
 */
function sigueRegistro(carpeta, desde, alLinea) {
  let fichero = "";
  let leido = 0;
  let resto = "";

  const esRegistro = (f) => /^\d{4}-\d{2}-\d{2}_\d{4}\.log$/.test(f);

  /*
  | Lo que ya había al empezar a mirar (04/10/2026).
  |
  | Antes valía cualquier registro tocado en el último minuto, y el .cmd tarda
  | unos segundos en crear el suyo (dos PowerShell para la fecha): pulsando
  | «Repetir» justo después de un fallo se cogía el registro de la pasada
  | ANTERIOR, se releía entero —con su FALLO— y la nueva no se seguía. Y como
  | el nombre va por minuto, dos pasadas en el mismo minuto comparten fichero.
  |
  | Ahora un registro que ya existía sólo vale si se ha escrito después de
  | `desde` (la jornada nocturna se empieza a seguir con la pasada ya en
  | marcha: su registro se lee desde el principio) o, si no, cuando crece, y
  | entonces sólo lo nuevo.
  */
  const alEmpezar = new Map();

  try {
    for (const f of fs.readdirSync(carpeta).filter(esRegistro)) {
      const datos = fs.statSync(path.join(carpeta, f));

      alEmpezar.set(f, { tamano: datos.size, reciente: datos.mtimeMs >= desde - 2_000 });
    }
  } catch {
    /* la carpeta todavía no existe */
  }

  const mira = () => {
    try {
      if (!fichero) {
        const candidatos = fs
          .readdirSync(carpeta)
          .filter(esRegistro)
          .map((f) => {
            const datos = fs.statSync(path.join(carpeta, f));

            const antes = alEmpezar.get(f);

            /* Desde dónde se lee: todo, salvo lo que ya traía uno viejo. */
            const inicio = !antes || antes.reciente ? 0 : antes.tamano;

            const vale = !antes || antes.reciente || datos.size > antes.tamano;

            return { f, t: datos.mtimeMs, inicio, vale };
          })
          .filter((x) => x.vale && x.t >= desde - 2_000)
          .sort((a, b) => b.t - a.t);

        if (!candidatos.length) return;

        fichero = path.join(carpeta, candidatos[0].f);

        leido = candidatos[0].inicio;
      }

      const tamano = fs.statSync(fichero).size;

      if (tamano <= leido) return;

      const trozo = Buffer.alloc(tamano - leido);
      const fd = fs.openSync(fichero, "r");

      fs.readSync(fd, trozo, 0, trozo.length, leido);
      fs.closeSync(fd);

      leido = tamano;

      const lineas = (resto + trozo.toString("utf8")).split(/\r?\n/);

      resto = lineas.pop() ?? "";

      for (const linea of lineas) alLinea(linea);
    } catch {
      /* el fichero aún no está, o lo están rotando: a la siguiente */
    }
  };

  const reloj = setInterval(mira, 3_000);

  return () => {
    mira();
    clearInterval(reloj);
  };
}

/* La jornada nocturna corre fuera del vigía: se sigue mientras dure. */
let dejaDeSeguirNocturna = null;

/* ------------------------------------------------------------------ */
/*  LOS TRABAJOS                                                       */
/* ------------------------------------------------------------------ */

/** Lo que está corriendo desde este vigía. */
const enMarcha = new Set();

/**
 * El calendario del Castilla, que no es un encargo de nadie.
 *
 * Lo necesita el microciclo para saber cuándo se juega el próximo partido, y
 * cambia poco: se refresca al arrancar y cada seis horas. Es **una** página de
 * BeSoccer, así que no molesta a nada.
 */
let calendarioEn = 0;

const CALENDARIO_CADA_MS = 6 * 3_600_000;

async function refrescaCalendario() {
  calendarioEn = Date.now();

  /* 25/12/2026: sólo vive de BeSoccer. Con su página antirrobots (lo mira una vez
     al día opta-directo-vigia.cjs con besoccer-abierto.cjs) no se le pide nada:
     los marcadores los pone Opta (calendarioConOpta) y las horas, la RFEF. */
  try {
    const sabido = JSON.parse(fs.readFileSync(path.join(RAIZ, ".cache", "opta-directo-vigia", "besoccer.json"), "utf8"));

    if (sabido?.abierto === false && Date.now() - (sabido.miradoEn ?? 0) < 26 * 3_600_000) return;
  } catch {
    /* sin saberlo, se intenta */
  }

  const { codigo, texto } = await ejecuta("calendario", process.execPath, [
    path.join(RAIZ, "scripts/castilla-calendario.cjs"),
  ]);

  apunta(`Calendario: ${resumen(texto) || (codigo === 0 ? "al día" : `no ha salido (${codigo})`)}.`);
}

/*
| LA CONEXIÓN CON GOOGLE, VIGILADA (02/11/2026).
|
| El correo del club y YouTube cuelgan del mismo permiso de Google, y cuando
| caducaba sólo se sabía al mandar un informe. Cada tres horas (y al arrancar)
| `google-salud.mjs` canjea el token sin mandar nada; si ha caído, manda él el
| aviso por SMTP con el enlace para reconectar (una vez al caer y, si sigue,
| una al día). Usarlo a menudo además evita que Google lo dé por abandonado.
*/
let googleEn = 0;

const GOOGLE_CADA_MS = 3 * 3_600_000;

async function miraGoogle() {
  googleEn = Date.now();

  const { codigo, texto } = await ejecuta("google", process.execPath, [path.join(RAIZ, "scripts/google-salud.mjs")]);

  /* Sólo se apunta cuando hay algo que contar: si va bien, cada tres horas es ruido. */
  if (codigo !== 0) apunta(`Google: ${resumen(texto) || `no se ha podido comprobar (${codigo})`}.`);
}

/*
| COPIA DE LA BASE Y LÍMITES, UNA VEZ AL DÍA (15/11/2026).
|
| `salud-datos.mjs` copia las tablas a .cache/copias y a Backblaze, mide la
| base, B2 y los días que le quedan a la base gratis de Render, y si algo se
| acerca al límite manda un correo (uno al día). Al arrancar y cada 24 h.
*/
let datosEn = 0;

const DATOS_CADA_MS = 24 * 3_600_000;

async function miraDatos() {
  datosEn = Date.now();

  const { codigo, texto } = await ejecuta("datos", process.execPath, [path.join(RAIZ, "scripts/salud-datos.mjs")]);

  if (codigo !== 0) apunta(`Copia y límites: ${resumen(texto) || `código ${codigo}`}.`);
}

/*
| WYSCOUT SIN QUE NADIE LO PIDA (09/10/2026).
|
| La tarea semanal de Wyscout no estaba instalada en el ordenador del club,
| así que los datos sólo llegaban si alguien pulsaba el botón, y Wyscout
| publica el partido uno o dos días después: había que acordarse de volver.
| Ahora, desde el día siguiente a cada partido del Castilla y durante una
| semana, si `public/data/analisis.json` sigue sin ese partido, el vigía deja
| él mismo el pedido (como el botón: se ve en Ajustes, con su resultado). Como
| mucho uno cada seis horas, de 9:00 a 22:00, y nunca con otro pedido o con el
| análisis del partido en marcha.
*/
const WYSCOUT_SOLO_MIRA_MS = 30 * 60_000;

const WYSCOUT_SOLO_CADA_MS = 6 * 3_600_000;

let wyscoutSoloMirado = 0;
const wyscoutSoloTopeDicho = new Set();

const { alrededorDe } = require(path.join(RAIZ, "lib/castilla/calendario.ts"));

function horaDeMadrid() {
  return Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }));
}

async function wyscoutSolo(encargos, estados) {
  if (Date.now() - wyscoutSoloMirado < WYSCOUT_SOLO_MIRA_MS) return;

  wyscoutSoloMirado = Date.now();

  if (estados.wyscout !== "libre" || enMarcha.has("wyscout") || enMarcha.has("partido") || estados.partido === "pedido") return;

  const hora = horaDeMadrid();

  if (hora < 9 || hora >= 22) return;

  const suyo = encargos.wyscout ?? {};

  const ultimo = Math.max(Date.parse(suyo.pedidoEn ?? "") || 0, Date.parse(suyo.hechoEn ?? "") || 0);

  if (Date.now() - ultimo < WYSCOUT_SOLO_CADA_MS) return;

  const { data, error } = await supabase.from("app_documents").select("data").eq("key", "castilla:calendario").maybeSingle();

  if (error) return;

  const { anterior } = alrededorDe(data?.data?.partidos ?? [], Date.now());

  if (!anterior?.cuando) return;

  const desde = Date.now() - Date.parse(anterior.cuando);

  if (!(desde > 20 * 3_600_000 && desde < 8 * 86_400_000)) return;

  const fecha = anterior.cuando.slice(0, 10);

  /* ±1 día: la fecha de Wyscout y la de BeSoccer pueden no coincidir por el huso. */
  const cerca = (otra) => Math.abs(Date.parse(otra) - Date.parse(fecha)) <= 86_400_000;

  try {
    const indice = JSON.parse(fs.readFileSync(path.join(RAIZ, "public", "data", "analisis.json"), "utf8"));

    const esta = (indice.partidos ?? []).some((p) => /castilla/i.test(p.equipo ?? "") && p.fecha && cerca(p.fecha));

    if (esta) return;
  } catch {
    /* sin índice, con más razón */
  }

  /*
  | TOPE DE INTENTOS (29/12/2026, revisión de procesos): el partido de Huesca
  | se pidió solo seis días seguidos (17-44 min de descarga cada vez). Como
  | mucho tres pasadas automáticas por partido; luego, sólo a mano en Ajustes.
  */
  const FICHERO_INTENTOS = path.join(RAIZ, ".cache", "wyscout", "solo-intentos.json");
  let intentos = {};
  try {
    intentos = JSON.parse(fs.readFileSync(FICHERO_INTENTOS, "utf8"));
  } catch {
    /* primera vez */
  }
  if ((intentos[fecha] ?? 0) >= 3) {
    if (!wyscoutSoloTopeDicho.has(fecha)) apunta(`Wyscout: el partido contra ${anterior.rival} del ${fecha} sigue sin salir tras 3 pasadas solas; ya sólo se pide a mano.`);
    wyscoutSoloTopeDicho.add(fecha);
    return;
  }
  intentos[fecha] = (intentos[fecha] ?? 0) + 1;
  try {
    fs.mkdirSync(path.dirname(FICHERO_INTENTOS), { recursive: true });
    fs.writeFileSync(`${FICHERO_INTENTOS}.tmp`, JSON.stringify(intentos));
    fs.renameSync(`${FICHERO_INTENTOS}.tmp`, FICHERO_INTENTOS);
  } catch {
    /* sin fichero, se pide igual */
  }

  await marca("wyscout", {
    pedidoEn: new Date().toISOString(),
    pedidoPor: `el ordenador del club, solo: falta el partido contra ${anterior.rival} (${fecha}, intento ${intentos[fecha]} de 3)`,
    plan: [],
  });

  apunta(`Wyscout: pedido solo, falta el partido contra ${anterior.rival} del ${fecha}.`);
}

/*
|--------------------------------------------------------------------------
| EL ANÁLISIS DEL PARTIDO, SOLO (29/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «deja ese proceso automático que se lance cada 6 horas tras
| cada partido nuestro para no tener que estar preocupado yo». La copia de
| Wyscout ya llega sola a Hudl (scripts/wyscout-a-hudl.mjs, tarea «Clips 6h»)
| y apunta en .cache/wyscout/a-hudl.json cuándo Hudl la enseña con timeline.
| Con eso, y si aún no hay carpeta «Jnn …» en PARTIDOS/ANALISIS, se pide aquí
| el encargo `partido` de esa jornada, una sola vez por partido
| (apuntado en a-hudl-pedidos.json, aparte del estado del script). De 8 a 21 h: la jornada nocturna usa el mismo Chrome.
*/
const A_HUDL = path.join(RAIZ, ".cache", "wyscout", "a-hudl.json");

/* Lo que ya se ha pedido va aparte: a-hudl.json lo escribe wyscout-a-hudl.mjs. */
const A_HUDL_PEDIDOS = path.join(RAIZ, ".cache", "wyscout", "a-hudl-pedidos.json");

const CARPETAS_ANALISIS = path.join(RAIZ, "..", "..", "PARTIDOS", "ANALISIS");

let partidoSoloMirado = 0;

async function partidoSolo(encargos, estados) {
  if (Date.now() - partidoSoloMirado < WYSCOUT_SOLO_MIRA_MS) return;

  partidoSoloMirado = Date.now();

  if (estados.partido !== "libre" || enMarcha.has("partido") || enMarcha.has("wyscout") || estados.wyscout === "pedido") return;

  const hora = horaDeMadrid();

  if (hora < 8 || hora >= 21) return;

  let estado;

  try {
    estado = JSON.parse(fs.readFileSync(A_HUDL, "utf8"));
  } catch {
    return;
  }

  const hechas = (() => {
    try {
      return fs.readdirSync(CARPETAS_ANALISIS);
    } catch {
      return null;
    }
  })();

  if (!hechas) return;

  let pedidos = {};

  try {
    pedidos = JSON.parse(fs.readFileSync(A_HUDL_PEDIDOS, "utf8"));
  } catch {
    /* ninguno todavía */
  }

  const listo = Object.entries(estado.partidos ?? {})
    .filter(([fecha, p]) => p.hecho && p.jornada && !p.partidoPedidoEn && !pedidos[fecha] && Date.now() - Date.parse(fecha) < 10 * 86_400_000)
    .find(([, p]) => !hechas.some((c) => new RegExp(`^J0?${p.jornada} `).test(c)));

  if (!listo) return;

  const [fecha, p] = listo;

  await marca("partido", {
    pedidoEn: new Date().toISOString(),
    pedidoPor: `el ordenador del club, solo: J${p.jornada} ${p.rival ?? ""} ya está en Hudl con timeline`,
    jornada: p.jornada,
    plan: [],
  });

  pedidos[fecha] = { jornada: p.jornada, pedidoEn: new Date().toISOString() };
  fs.writeFileSync(`${A_HUDL_PEDIDOS}.tmp`, JSON.stringify(pedidos, null, 2), "utf8");
  fs.renameSync(`${A_HUDL_PEDIDOS}.tmp`, A_HUDL_PEDIDOS);

  apunta(`Partido: pedido solo el análisis de la J${p.jornada} (${p.rival ?? fecha}), ya en Hudl con timeline.`);
}

/*
|--------------------------------------------------------------------------
| LA REVISIÓN DIARIA DE LOS PARTIDOS QUE FALTAN EN WYSCOUT (11/10/2026)
|--------------------------------------------------------------------------
|
| Un aplazado (el Algeciras - Villarreal B de la J2, el Nàstic - Sant Andreu
| de la J5) deja una jornada incompleta semanas, y nadie se enteraba de cuándo
| entraba. Cada mañana, a partir de las diez, `scripts/partidos-pendientes.cjs`
| dice qué falta; si falta algo y Wyscout no se ha bajado en las últimas doce
| horas, se pide una pasada —como las que el vigía pide solo tras cada
| partido— y el correo sale cuando termina. Si no falta nada, el correo sale
| directamente (y sólo si hay algo que contar: el script no repite el aviso
| el mismo día ni avisa de nada cuando todo está al día).
*/
const REVISION_DESDE_HORA = 10;

let revisionHechaEl = "";

/** La pasada de Wyscout la pidió la revisión: al acabar, el correo. */
let correoTrasWyscout = false;

const SCRIPT_PENDIENTES = path.join(RAIZ, "scripts", "partidos-pendientes.cjs");

async function revisionDiaria(encargos, estados) {
  const hoyMadrid = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

  if (revisionHechaEl === hoyMadrid) return;

  const hora = horaDeMadrid();

  if (hora < REVISION_DESDE_HORA || hora >= 22) return;

  if (estados.wyscout !== "libre" || enMarcha.has("wyscout") || enMarcha.has("partido") || estados.partido === "pedido") return;

  revisionHechaEl = hoyMadrid;

  const { texto } = await ejecuta("pendientes", process.execPath, [SCRIPT_PENDIENTES, "--json"]);

  let pendientes = [];

  try {
    pendientes = JSON.parse(texto.match(/^JSON: (.*)$/m)?.[1] ?? "[]");
  } catch {
    pendientes = [];
  }

  if (pendientes.length) {
    const suyo = encargos.wyscout ?? {};

    const ultimo = Math.max(Date.parse(suyo.pedidoEn ?? "") || 0, Date.parse(suyo.hechoEn ?? "") || 0);

    if (Date.now() - ultimo > 12 * 3_600_000) {
      correoTrasWyscout = true;

      await marca("wyscout", {
        pedidoEn: new Date().toISOString(),
        pedidoPor: `el ordenador del club, solo: revisión diaria, falta ${pendientes.join(" · ")}`,
        plan: [],
      });

      apunta(`Revisión diaria: falta ${pendientes.join(" · ")}; se pide Wyscout y el correo sale al terminar.`);

      return;
    }
  }

  const { texto: dicho } = await ejecuta("pendientes", process.execPath, [SCRIPT_PENDIENTES, "--correo"]);

  apunta(`Revisión diaria: ${dicho.match(/^RESUMEN: (.*)$/m)?.[1] ?? "hecha"}.`);
}

/** Cuándo se lanzó por última vez la tarea nocturna, para no insistir. */
let tareaLanzadaEn = 0;

let nocturnaCorriendo = false;

/*
| Los procesos que el vigía tiene en marcha, por tarea, para poder cortarlos.
|
| Hizo falta el 10/10/2026: el vigía pidió Wyscout por su cuenta (faltaba el
| partido del Ibiza), su Chrome se colgó y la pasada siguió fallando equipo a
| equipo media hora; mientras, el análisis del partido que pidió el usuario
| desde Ajustes esperaba en cola —los dos comparten el Chrome— sin que la
| pantalla dijera por qué. El análisis del partido vuelve a bajar Wyscout él
| mismo, así que una pasada automática no tiene por qué cerrarle el paso.
*/
const hijos = new Map();

let wyscoutCortadoPorPartido = false;

function corta(tarea) {
  const hijo = hijos.get(tarea);

  if (!hijo || !hijo.pid) return false;

  try {
    execFileSync("taskkill", ["/PID", String(hijo.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {
    /* Ya había terminado. */
  }

  return true;
}

/**
 * Ejecuta algo sin ventana y devuelve su código y lo que escribió.
 *
 * La salida va también a un fichero por pasada, que es lo que se mira cuando
 * la pantalla dice que algo ha fallado.
 */
function ejecuta(tarea, orden, args, alLinea, variables) {
  return new Promise((resolve) => {
    /* Cortada desde Ajustes: no se lanza el paso siguiente. */
    if (cortadoPorOrden.has(tarea)) {
      resolve({ codigo: -2, texto: TEXTO_ORDEN[cortadoPorOrden.get(tarea)] });

      return;
    }

    /* Con segundos: dos pasadas de la misma tarea dentro del mismo minuto
       compartían fichero y la segunda borraba el registro de la primera, que
       es justo el que se va a mirar cuando algo falle. */
    const sello = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");

    const fichero = path.join(REGISTRO, `${tarea}-${sello}.log`);

    const salida = fs.createWriteStream(fichero);

    let texto = "";

    const hijo = spawn(orden, args, { cwd: RAIZ, windowsHide: true, ...(variables ? { env: { ...process.env, ...variables } } : {}) });

    hijos.set(tarea, hijo);

    let resto = "";

    const recoge = (trozo) => {
      salida.write(trozo);

      texto = (texto + trozo.toString()).slice(-20_000);

      if (!alLinea) return;

      const lineas = (resto + trozo.toString()).split(/\r?\n/);

      resto = lineas.pop() ?? "";

      for (const linea of lineas) alLinea(linea);
    };

    hijo.stdout.on("data", recoge);
    hijo.stderr.on("data", recoge);

    hijo.on("error", (error) => {
      salida.end();
      hijos.delete(tarea);

      resolve({ codigo: -1, texto: error.message });
    });

    hijo.on("close", (codigo) => {
      salida.end();
      hijos.delete(tarea);

      resolve({ codigo: codigo ?? -1, texto });
    });
  });
}

/** La última línea «RESUMEN: …» que haya escrito el script. */
function resumen(texto) {
  const lineas = texto
    .split(/\r?\n/)
    .map((linea) => linea.match(/RESUMEN:\s*(.+)$/)?.[1]?.trim())
    .filter(Boolean);

  return lineas[lineas.length - 1] ?? "";
}

/** Las últimas líneas con algo (sin la pila de llamadas), en una: para decir por qué ha fallado. */
function colaDeTexto(texto, lineas = 2) {
  return String(texto ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^at |^node:internal|^\^+$/.test(l))
    .slice(-lineas)
    .join(" · ")
    .slice(0, 300);
}

/** Limpia los registros de pasada: se guardan los cuarenta últimos. */
function limpiaRegistros() {
  try {
    const viejos = fs
      .readdirSync(REGISTRO)
      .filter((f) => /^(quiniela|wyscout|calendario|rivales|carpeta|partido|pendientes|entreno|videojug|agentes|opta|x|x-idea|hudl-clips|clips-video|datos)-\d+\.log$/.test(f))
      .sort()
      .reverse()
      .slice(40);

    /* Los de Google van aparte (ocho al día): en el cupo común echarían a los que importan. */
    const deGoogle = fs
      .readdirSync(REGISTRO)
      .filter((f) => /^google-\d+\.log$/.test(f))
      .sort()
      .reverse()
      .slice(10);

    for (const f of [...viejos, ...deGoogle]) fs.rmSync(path.join(REGISTRO, f), { force: true });
  } catch {
    /* nada */
  }
}

/**
 * Opta (09/11/2026): `opta-liga.mjs` baja la categoría entera de Opta
 * ProVision con la sesión del Chrome propio (perfil rmcf-opta, puerto 9335)
 * y la sube a Supabase. No comparte Chrome con Wyscout ni con el partido.
 */
async function haceOpta() {
  await empieza("opta");

  apunta("Opta: bajando Primera RFEF…");
  const progreso = sigue("opta");
  /* `opta-liga.mjs` avisa si una consulta llega justo a su LIMIT: Opta corta sin decirlo. */
  let topes = 0;
  const { codigo, texto } = await ejecuta(
    "opta",
    process.execPath,
    [path.join(RAIZ, "scripts/opta-liga.mjs")],
    (linea) => {
      if (/^AVISO: .*LIMIT/.test(linea)) topes += 1;
      progreso(linea);
    },
  );

  /*
  | 14/12/2026: con la misma sesión, las acciones por fase y en qué terminan de
  | toda la liga (opta:fases-liga, Análisis de datos → «Acciones por fase»).
  | Sólo pide los partidos nuevos; si falla, la descarga de Opta vale igual.
  */
  if (codigo === 0) {
    apunta("Opta: acciones por fase de la liga…");
    const fases = await ejecuta("opta", process.execPath, [path.join(RAIZ, "scripts/opta-fases-liga.mjs")], progreso);
    if (fases.codigo !== 0) apunta(`Opta: acciones por fase sin poner al día (código ${fases.codigo}).`);

    /* 24/12/2026: los tres filtros del equipo relacionista (opta:relacionista), con los
       eventos de pase de opta:directo:<partido>; sólo relee los partidos nuevos. */
    apunta("Opta: filtros del equipo relacionista…");
    const rel = await ejecuta("opta", process.execPath, [path.join(RAIZ, "scripts/opta-relacionista.mjs")], progreso);
    if (rel.codigo !== 0) apunta(`Opta: filtros relacionistas sin poner al día (código ${rel.codigo}).`);
  }

  if (codigo === 0) {
    await acaba(
      "opta",
      true,
      topes ? `datos de Opta al día, pero ${topes} consulta(s) llegaron a su tope de filas: puede faltar algo (mira el registro)` : "datos de Opta al día",
    );
    apunta("Opta: hecho.");
  } else {
    const ultima = texto.trim().split(/\r?\n/).pop() ?? "";
    await acaba("opta", false, ultima.slice(0, 200) || `ha fallado (código ${codigo})`);
    apunta(`Opta: FALLO (código ${codigo}).`);
  }
}

async function haceQuiniela() {
  await empieza("quiniela");

  apunta("Quiniela: mirando Opta (y BeSoccer si falta algo)…");
  const { codigo, texto } = await ejecuta(
    "quiniela",
    process.execPath,
    [path.join(RAIZ, "scripts/quiniela-resultados.cjs")],
    sigue("quiniela"),
  );

  const dice = resumen(texto);

  if (codigo === 0) {
    await acaba("quiniela", true, dice || "hecho");

    apunta(`Quiniela: ${dice || "hecho"}.`);
  } else {
    /* 25/12/2026: con lo último que escribió (su stderr va en el mismo texto): antes sólo quedaba el código. */
    const cola = colaDeTexto(texto);

    await acaba("quiniela", false, dice || (cola ? `ha fallado (código ${codigo}): ${cola}` : `ha fallado (código ${codigo})`));

    apunta(`Quiniela: FALLO (código ${codigo})${cola ? `: ${cola}` : ""}.`);
  }
}

const MOTIVO_WYSCOUT = {
  0: [true, "publicado: la plataforma lo tiene en un par de minutos"],
  3: [true, "bajado, pero no había nada nuevo que publicar"],
  2: [false, "la sesión de Wyscout ha caducado y no ha podido entrar sola: guarda una vez la cuenta del Castilla con doble clic en scripts\\guardar-clave-wys.cmd (o, si ya está, ha cambiado la contraseña) y vuelve a pedirlo"],
  4: [false, "bajado y guardado, pero la subida (git push) ha fallado: queda sin publicar"],
  5: [false, "bajado, pero no se ha podido releer la carpeta: no se publica"],
  7: [false, "el Chrome de Wyscout se quedó colgado incluso tras reiniciarlo, o lo tenía ocupado el análisis del partido (el ordenador del club, bloqueado o sin red): no se ha bajado nada; vuelve a pedirlo"],
  6: [false, "Wyscout está abierto con una cuenta que no deja bajar todas las columnas: no se ha bajado nada. Cambia de cuenta con doble clic en scripts\\cambiar-cuenta-wys.cmd"],
  8: [false, "bajado y publicado A MEDIAS: faltan equipos o jugadores (lo que falta conserva lo de la semana pasada). Vuelve a pedirlo: sólo intentará lo que falta"],
  10: [false, "la cuenta de Wyscout está abierta en otro aparato y no se ha forzado (para no echar a quien la usa): no se ha bajado nada; se reintenta sola en la siguiente pasada"],
  9: [false, "bajado y guardado, pero en el ordenador del club hay commits sin subir que no son de datos: no se ha publicado nada. Un «git push» a mano lo publica todo cuando se haya mirado"],
};

/*
| Sólo lo nuevo y dónde se quedó (04/11/2026). El .cmd baja con --incremental
| salvo que el pedido diga `completo` (botón «Bajar todo desde cero») y deja
| en `.cache/wyscout/punto-de-control.json` cómo fue cada paso y cómo quedan
| los datos. De ahí sale el resultado (qué paso falló, por qué y qué hacer, en
| claro: lib/data-analisis/wyscout-al-dia.ts) y el bloque `datosWyscout` que
| enseña Ajustes.
*/
const PUNTO_WYSCOUT = require(path.join(RAIZ, "scripts", "wyscout-punto.cjs"));

const { resultadoWyscout } = require(path.join(RAIZ, "lib", "data-analisis", "wyscout-al-dia.ts"));

async function haceWyscout() {
  const encargo = (await leeEncargos()).wyscout;

  const plan = planDe(encargo);

  await empieza("wyscout");

  /* Es una cadena: se empieza en la primera etapa marcada y se sigue hasta el
     final. El .cmd salta hasta ella con RMCF_DESDE. */
  const desde = plan ? Math.min(...plan) : 0;

  const completo = encargo?.completo === true && desde < 2;

  apunta(
    desde >= 2
      ? `Wyscout: sin volver a bajar, desde «${ETAPAS.wyscout[desde].nombre}»…`
      : completo
        ? "Wyscout: bajando la liga entera, desde cero (se abre un Chrome que se mueve solo)…"
        : "Wyscout: bajando sólo lo nuevo desde la última vez…",
  );

  const deja = sigueRegistro(path.join(RAIZ, ".cache", "wyscout"), Date.now(), sigue("wyscout", plan));

  const { codigo } = await ejecuta(
    "wyscout",
    "cmd.exe",
    ["/d", "/c", path.join(RAIZ, "scripts", "wyscout-semanal.cmd"), "--forzar"],
    undefined,
    { RMCF_DESDE: String(desde), RMCF_COMPLETO: completo ? "1" : "" },
  ).finally(deja);

  /* Cortada desde fuera (el análisis del partido, un cierre): el .cmd no ha
     llegado a cerrar la pasada. Se cierra aquí para que Ajustes diga dónde se
     quedó y no lo de la vez anterior. */
  try {
    const abierta = PUNTO_WYSCOUT.lee()?.pasada;

    if (abierta && !abierta.terminadaEn) {
      execFileSync(process.execPath, [path.join(RAIZ, "scripts", "wyscout-al-dia.cjs"), "--cierra", `--codigo=${codigo === 0 || codigo === 3 ? 1 : codigo}`], {
        cwd: RAIZ,
        stdio: "ignore",
        timeout: 120_000,
        windowsHide: true,
      });
    }
  } catch {
    /* sin cierre, queda lo que hay */
  }

  const punto = PUNTO_WYSCOUT.lee();

  /* El resultado en claro sale del punto de control; si no lo hay (un .cmd
     viejo), la tabla de siempre. */
  const claro = punto?.pasada ? resultadoWyscout(codigo, punto) : null;

  const [ok, dice] = wyscoutCortadoPorPartido
    ? [false, "cortada por el vigía para dar paso al análisis del partido, que baja Wyscout él mismo. La próxima pasada sigue desde lo que faltaba"]
    : claro
      ? [claro.ok, claro.texto]
      : (MOTIVO_WYSCOUT[codigo] ?? [false, `la descarga se ha cortado (código ${codigo}). Vuelve a pedirlo: sigue desde lo que faltaba`]);

  wyscoutCortadoPorPartido = false;

  await acaba("wyscout", ok, dice, punto?.estado ? { datosWyscout: punto.estado } : {});

  apunta(`Wyscout: ${dice}.`);

  /* La pasada la pidió la revisión diaria: ahora, el correo de lo que falta o ya está. */
  if (correoTrasWyscout) {
    correoTrasWyscout = false;

    const { texto } = await ejecuta("pendientes", process.execPath, [SCRIPT_PENDIENTES, "--correo"]);

    apunta(`Revisión diaria: ${texto.match(/^RESUMEN: (.*)$/m)?.[1] ?? "hecha"}.`);
  }
}

/**
 * La carpeta de análisis de una jornada: vídeos de ABP y de centros y los PDF.
 *
 * La ruta es del disco de ESTE ordenador —la pega alguien en «ABP del Rival» o
 * en «Área del Rival»—, que es el único sitio donde se puede leer.
 */
async function haceCarpeta() {
  const encargos = await leeEncargos();

  const datos = encargos.carpeta?.datos;

  await empieza("carpeta");

  if (!datos?.ruta || !datos?.equipo) {
    await acaba("carpeta", false, "el encargo no traía la ruta o el rival");

    return;
  }

  apunta(`Carpeta: ${datos.equipo} · ${datos.ruta}`);

  const args = [
    path.join(RAIZ, "scripts/rival-carpeta.cjs"),
    "--ruta",
    datos.ruta,
    "--equipo",
    datos.equipo,
    ...(datos.jornada ? ["--jornada", datos.jornada] : []),
  ];

  const { codigo, texto } = await ejecuta("carpeta", process.execPath, args, sigue("carpeta"));

  const dice = resumen(texto) || (codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);

  await acaba("carpeta", codigo === 0, dice);

  apunta(`Carpeta: ${dice}.`);
}

/**
 * El análisis de un entrenamiento por objetivos (16/10/2026, en obras):
 * `scripts/entreno/analiza-entreno.mjs`. Usa el Chrome de Hudl si no hay
 * cámara táctica, así que no arranca mientras Wyscout o el partido lo tienen.
 */
async function haceEntreno() {
  const encargos = await leeEncargos();
  const fecha = encargos.entreno?.datos?.fecha;

  await empieza("entreno");

  if (!fecha) {
    await acaba("entreno", false, "el encargo no traía la fecha");

    return;
  }

  apunta(`Entreno: ${fecha}`);

  const { codigo, texto } = await ejecuta("entreno", process.execPath, [path.join(RAIZ, "scripts/entreno/analiza-entreno.mjs"), "--fecha", fecha], sigue("entreno"));
  const dice = resumen(texto) || (codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);

  await acaba("entreno", codigo === 0, dice);

  apunta(`Entreno: ${dice}.`);
}

/*
| IDEAS DESDE X (12/11/2026). `x`: leer las publicaciones nuevas de
| @fernandosb9 con el Chrome de X (perfil rmcf-x, puerto 9336, no lo comparte
| con nadie) y sacar ideas para la app. Lo pide cada mañana la tarea «RMCF
| Castilla - Ideas desde X» o «Leer ahora» en Ajustes. Códigos de
| x-ideas.mjs: 0 bien, 3 falta la sesión de X, 4 X pide comprobación.
*/
async function haceX() {
  await empieza("x");

  apunta("X: leyendo @fernandosb9…");
  const { codigo, texto } = await ejecuta("x", process.execPath, [path.join(RAIZ, "scripts/x-ideas.mjs")], sigue("x"));
  const dice =
    resumen(texto) ||
    (codigo === 3 ? "falta iniciar sesión en X (scripts\\x-sesion.cmd)" : codigo === 4 ? "X pide comprobación: no se insiste" : codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);

  await acaba("x", codigo === 0, dice);
  apunta(`X: ${dice}.`);
}

/*
| «Añadir» o «Deshacer» una idea de X (12/11/2026): x-idea-aplica.mjs atiende
| la primera de la cola de `x:ideas` en una copia aparte del repo, la comprueba
| (tsc, eslint, next build) y sólo entonces la publica. Una por pasada: si
| quedan más («QUEDAN: n»), se vuelve a pedir al acabar. Código 2 = la idea no
| salió (apuntado en ella, no se publicó nada).
*/
/*
| SU TURNO (25/12/2026): programar una idea lleva Claude Code, tsc, eslint y
| un `next build`. No empieza con Wyscout, ABP, clips, el partido, el entreno
| o la jornada en marcha (aquí o en cualquier proceso del ordenador, mirado
| con Win32_Process cada dos minutos como mucho), ni con menos de 3,5 GB libres
| (IDEAS_RAM_MINIMA_GB). Se dice una vez por motivo, no en cada ronda.
*/
/* 27/12/2026: 3,5 GB (como x-idea-aplica.mjs); con 5 no había turno en todo el día. */
const IDEAS_RAM_MINIMA = (Number(process.env.IDEAS_RAM_MINIMA_GB) || 3.5) * 1024 ** 3;
const PESADOS = /wyscout|\babp-|clips-al-dia|clips-montaje|hudl-clips|hudl-partido|next[\\/]dist[\\/]bin[\\/]next"?\s+build|\bnext"?\s+build\b/i;
let ideaTurno = { en: 0, motivo: "" };
let ideaEsperaDicha = "";
/** El motivo sin cifras: «2,1 GB» y «2,3 GB» son el mismo motivo y no se repite en el registro. */
const claseDeMotivo = (m) => String(m).replace(/[\d.,]+/g, "#");

/** Los trabajos pesados del ordenador (cmd y node), por su orden de arranque. Si no se puede mirar, ninguno. */
function trabajosPesados() {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='cmd.exe'\" | ForEach-Object { [string]$_.ProcessId + ' ' + $_.CommandLine }"],
      { encoding: "utf8", windowsHide: true, timeout: 30_000, maxBuffer: 8 * 1024 * 1024 },
      (error, salida) => {
        if (error && !salida) return resolve([]);
        const nombres = new Set();
        for (const linea of String(salida).split(/\r?\n/)) {
          const pid = Number(linea.trim().split(" ")[0]);
          if (!pid || pid === process.pid || /x-idea-aplica|vigia\.cjs/.test(linea) || !PESADOS.test(linea)) continue;
          nombres.add(/\bnext"?\s+build\b/i.test(linea) ? "next build" : (linea.match(/[\w-]+\.(?:cmd|mjs|cjs)/i)?.[0] ?? "otro trabajo"));
        }
        resolve([...nombres]);
      },
    );
  });
}

/** Por qué una idea no puede empezar ahora ("" si puede). */
async function motivoEsperaIdea() {
  const aqui = ["wyscout", "partido", "entreno", "hudl-clips", "clips-video", "rivales"].filter((t) => enMarcha.has(t));
  if (nocturnaCorriendo && !aqui.includes("rivales")) aqui.push("rivales");
  if (aqui.length) return `el ordenador está con ${aqui.join(", ")}`;

  const libre = os.freemem();
  if (libre < IDEAS_RAM_MINIMA) return `sólo hay ${(libre / 1024 ** 3).toFixed(1)} GB de memoria libre (hacen falta ${(IDEAS_RAM_MINIMA / 1024 ** 3).toFixed(1)})`;

  if (Date.now() - ideaTurno.en < 2 * 60_000) return ideaTurno.motivo;

  const pesados = await trabajosPesados();
  ideaTurno = { en: Date.now(), motivo: pesados.length ? `el ordenador está con ${pesados.slice(0, 3).join(", ")}` : "" };
  return ideaTurno.motivo;
}

/** Cuándo se miró por última vez si hay ideas en cola sin encargo. */
let colaXMirada = 0;
let colaXSinCola = null;

async function sueltaIdeaX(motivo) {
  const X = require(path.join(RAIZ, "lib/x-ideas.ts"));

  for (let intento = 0; intento < 6; intento++) {
    const { data: fila, error } = await supabase.from("app_documents").select("data, updated_at").eq("key", X.CLAVE_X_IDEAS).maybeSingle();

    if (error) throw new Error(claro(error.message));

    const doc = X.normalizaIdeas(fila?.data);
    const idea = X.siguienteEnCola(doc);

    if (!fila || !idea) return;

    const en = new Date().toISOString();
    const deshacer = idea.estado === "deshaciendo";
    const suelta = X.anota({ ...idea, estado: deshacer ? "añadida" : "fallida", pedido: undefined, fallo: `${motivo}; no se ha publicado nada` }, `Cortada: ${motivo}`, en);
    const data = { ideas: doc.ideas.map((i) => (i.id === idea.id ? suelta : i)) };

    const { data: filas, error: e2 } = await supabase.from("app_documents").update({ data, updated_at: en }).eq("key", X.CLAVE_X_IDEAS).eq("updated_at", fila.updated_at).select("key");

    if (e2) throw new Error(claro(e2.message));
    if (filas?.length) return;

    await new Promise((r) => setTimeout(r, 200 + Math.random() * 400));
  }
}

async function haceXIdea() {
  await empieza("x-idea");

  apunta("Idea de X: empieza…");
  const { codigo, texto } = await ejecuta("x-idea", process.execPath, [path.join(RAIZ, "scripts/x-idea-aplica.mjs")], sigue("x-idea"));

  /* 25/12/2026: código 3 = espera su turno (otro trabajo pesado o poca memoria). No se ha tocado
     ninguna idea: vuelve a quedar pedido y el vigía no lo intenta hasta dentro de dos minutos. */
  if (codigo === 3 && !cortadoPorOrden.has("x-idea")) {
    const motivo = texto.match(/^ESPERA: (.+)$/m)?.[1]?.trim() || "espera su turno";
    ideaTurno = { en: Date.now(), motivo };
    /* Sin barra de progreso colgada: no ha empezado nada. */
    seguimientos.delete("x-idea");
    olvidaEnCurso("x-idea");
    progresoCambiado = true;
    await marca("x-idea", { pedidoEn: new Date(Date.now() + 1000).toISOString(), pedidoPor: `el ordenador del club: la idea espera su turno (${motivo})` });
    if (claseDeMotivo(motivo) !== ideaEsperaDicha) apunta(`Idea de X: espera su turno (${motivo}).`);
    ideaEsperaDicha = claseDeMotivo(motivo);
    return;
  }

  const dice = resumen(texto) || (codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);

  /* `acaba` se come la orden: se mira antes. */
  const orden = cortadoPorOrden.get("x-idea");

  /* 22/11/2026: el aviso de «hecho» lleva a ver lo nuevo, no a Ajustes. */
  const enlace = codigo === 0 ? require(path.join(RAIZ, "lib/x-ideas.ts")).enlaceSeguro(texto.match(/^ENLACE: (\S+)$/m)?.[1]) : null;

  await acaba("x-idea", codigo === 0, dice, { enlace: enlace ?? undefined });
  apunta(`Idea de X: ${dice}.`);

  /* Cancelada o en pausa a medias: la idea sale de la cola (no se publicó nada); al reiniciar sigue en ella. */
  if (orden === "cancelar" || orden === "pausar") await sueltaIdeaX(TEXTO_ORDEN[orden]).catch((error) => apunta(`Idea de X: no se ha podido soltar (${claro(error.message)}).`));

  const quedan = Number(texto.match(/^QUEDAN: (\d+)$/m)?.[1] ?? 0);

  if (quedan > 0 && !orden) {
    await marca("x-idea", { pedidoEn: new Date(Date.now() + 1000).toISOString(), pedidoPor: "el ordenador del club: la siguiente idea en cola" });
    apunta(`Idea de X: quedan ${quedan} en cola; se pide la siguiente.`);
  }
}

/*
| CLIPS DE HUDL DE LOS RIVALES (17/11/2026). «Pedir a Hudl» en Scout
| individual o en Plantillas rivales: hudl-clips-rival.mjs baja a B2 lo nuevo
| de las listas «RIVAL - JUGADOR» de la biblioteca. Usa el Chrome del Wyscout
| (por turnos: lo espera solo). Códigos: 0 bien, 8 el Chrome ocupado o Hudl
| sin sesión (no es un fallo: sigue en la próxima pasada), 1 fallo.
*/
async function haceHudlClips() {
  await empieza("hudl-clips");

  apunta("Clips de Hudl: mirando las listas de los rivales…");
  const { codigo, texto } = await ejecuta("hudl-clips", process.execPath, [path.join(RAIZ, "scripts/hudl-clips-rival.mjs")], sigue("hudl-clips"));
  const dice = resumen(texto) || (codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);

  /* El código 8 (sesión de Hudl caducada o nada que bajar) no es un fallo. */
  await acaba("hudl-clips", codigo === 0 || codigo === 8, dice);
  apunta(`Clips de Hudl: ${dice}.`);
}

/*
| VÍDEOS EDITADOS DEL LABORATORIO (29/11/2026). «Volver a montar» en Jugadores
| rivales en vídeo o en Clips de los nuestros: clips-montaje.mjs monta lo
| editado a mano (clips quitados, alargados, añadidos y el jugador marcado por
| el analista). Usa el Chrome de Opta (9335) sólo para los clips que hay que
| volver a pedir. Códigos: 0 bien, 8 sin Chrome de Opta o su sesión (queda
| pedido para la próxima), 1 fallo.
*/
async function haceClipsVideo() {
  await empieza("clips-video");

  apunta("Vídeos editados: montando lo pedido…");
  const { codigo, texto } = await ejecuta("clips-video", process.execPath, [path.join(RAIZ, "scripts/clips-montaje.mjs")], sigue("clips-video"));
  const dice = resumen(texto) || (codigo === 0 ? "hecho" : `ha fallado (código ${codigo})`);
  const enlace = texto.match(/^ENLACE: (\/\S+)$/m)?.[1];

  await acaba("clips-video", codigo === 0, dice, enlace ? { enlace } : {});
  apunta(`Vídeos editados: ${dice}.`);
}

/**
 * El análisis del último partido, de principio a fin.
 *
 * Tarda horas (mirar en vídeo cada jugada a balón parado), así que va dejando
 * en el encargo por dónde va: el script escribe «PASO: …» y se copia aquí, sin
 * escribir más de una vez cada veinte segundos.
 */
/**
 * Por dónde va el análisis del partido. Viaja en el LATIDO, no en el
 * documento de encargos: reescribir ése cada pocos segundos durante horas
 * ensanchaba la carrera con los botones de Ajustes —un pedido que entrara
 * entre la lectura y la escritura se perdía—. El latido es sólo del vigía.
 */
let pasoPartido = "";

async function haceAnalisisPartido() {
  /* Al empezar se limpian las secciones de la pasada anterior: si ésta se
     rompe, la pantalla no puede enseñar las ✓ de la otra. */
  await marca("partido", { empezadoEn: new Date().toISOString(), secciones: [], paso: "" });

  apunta("Partido: empieza el análisis del último partido…");

  pasoPartido = "empezando";
  const encargoPartido = (await leeEncargos()).partido;
  const plan = planDe(encargoPartido);
  /* El partido elegido en Ajustes (12/10/2026); sin él, el último jugado. */
  const jornadaElegida = Number(encargoPartido?.jornada) || 0;
  if (jornadaElegida) apunta(`Partido: la jornada ${jornadaElegida}, elegida en Ajustes.`);
  if (plan) apunta(`Partido: sólo ${plan.map((i) => ETAPAS.partido[i]?.nombre).join(", ")}; lo demás, de la pasada anterior.`);
  const alSeguimiento = sigue("partido", plan);
  const { codigo, texto } = await ejecuta(
    "partido",
    process.execPath,
    [path.join(RAIZ, "scripts/analisis-partido.cjs"), ...(jornadaElegida ? ["--jornada", String(jornadaElegida)] : []), ...(plan ? ["--solo", plan.map((i) => i + 1).join(",")] : [])],
    (linea) => {
      alSeguimiento(linea);
      const paso = linea.match(/^PASO:\s*(.+)$/)?.[1];
      if (paso) pasoPartido = paso.trim();
    },
  ).finally(() => {
    pasoPartido = "";
  });

  let secciones = null;

  try {
    const lineas = texto.match(/SECCIONES:\s*(\[.*\])/g) ?? [];

    secciones = JSON.parse(lineas[lineas.length - 1].replace(/^SECCIONES:\s*/, ""));
  } catch {
    /* sin el desglose, queda el resumen */
  }

  const dice =
    resumen(texto) ||
    (codigo === 0 ? "hecho" : codigo === 3 ? "el partido aún no está en Hudl" : `ha fallado (código ${codigo})`);

  await acaba("partido", codigo === 0, dice, { paso: "", secciones: secciones ?? [] });
  apunta(`Partido: ${dice}.`);
}

/** ¿Está corriendo la tarea programada de la jornada? */
function estadoTareaNocturna() {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `(Get-ScheduledTask -TaskName '${TAREA_NOCTURNA}' -ErrorAction SilentlyContinue).State`,
      ],
      { windowsHide: true, timeout: 30_000 },
      /* «?» si PowerShell falla o tarda: no es lo mismo que «no instalada»
         (vacío), y tomarlo por eso lanzaba el .cmd a pelo con la tarea
         quizá corriendo: dos pasadas sobre las mismas hojas (09/10/2026). */
      (error, salida) => resolve(error ? "?" : String(salida).trim()),
    );
  });
}

/**
 * Las secciones de la jornada que hay que hacer, para el .cmd: la tarea
 * programada no recibe argumentos, así que van en `.cache/jornada-nocturna/solo.txt`
 * («HACER_2=1», una por línea). El .cmd lo lee y lo borra; sin él, todas.
 */
function dejaPlanRivales(plan) {
  const fichero = path.join(RAIZ, ".cache", "jornada-nocturna", "solo.txt");

  try {
    if (!plan) {
      fs.rmSync(fichero, { force: true });

      return;
    }

    fs.mkdirSync(path.dirname(fichero), { recursive: true });
    fs.writeFileSync(fichero, `${plan.map((i) => `HACER_${i}=1`).join("\r\n")}\r\n`);
  } catch (error) {
    apunta(`Rivales: no se ha podido dejar qué secciones repetir (${error.message}); se hace entera.`);
  }
}

async function lanzaRivales(plan) {
  const estado = await estadoTareaNocturna();

  if (estado === "Running" || estado === "?") {
    /* Ya hay una pasada (o no se ha podido saber: se mira en la siguiente
       ronda). Si empezó antes del pedido no lo contesta, y en cuanto acabe
       este vigía lanzará otra. */
    return;
  }

  tareaLanzadaEn = Date.now();
  dejaPlanRivales(plan);
  if (estado) {
    apunta(plan ? `Rivales: lanzando sólo ${plan.map((i) => ETAPAS.rivales[i]?.nombre).join(", ")}…` : "Rivales: lanzando la tarea de la jornada nocturna…");

    execFile("schtasks.exe", ["/Run", "/TN", TAREA_NOCTURNA], { windowsHide: true }, (error) => {
      if (error) {
        /* Si no arrancó, se quita la espera de cinco minutos: lo que toca es
           volver a intentarlo, no quedarse esperando a algo que no salió. */
        tareaLanzadaEn = 0;

        apunta(`Rivales: no se ha podido lanzar la tarea (${error.message}).`);
      }
    });

    return;
  }

  /* Sin la tarea instalada, a pelo. El .cmd apunta él mismo el encargo. */
  apunta("Rivales: la tarea programada no está instalada; se lanza el .cmd directamente.");

  enMarcha.add("rivales");

  ejecuta("rivales", "cmd.exe", ["/d", "/c", path.join(RAIZ, "scripts", "jornada-nocturna.cmd")])
    .catch(() => {})
    .finally(() => enMarcha.delete("rivales"));
}

/*
| LA RED DE AGENTES, SOLA (19/10/2026, lo pidió el usuario). Ver
| agentes/README.md. Nadie la pide: el vigía la lanza con el calendario.
|
|   - POST: desde 12 h después de cada partido y durante 4 días; se mira cada 3 h.
|   - PREVIA: los 4 días y medio antes del siguiente partido; se mira cada 6 h.
|   - MANTENIMIENTO: una vez cada mañana.
|
| LO QUE CUESTA (25/12/2026): la «previa J17» se lanzó 11 veces (~37 $) y el
| «post J16» 14 (~21 $) con el mismo contenido: el paquete lleva las fechas de
| guardado de cada documento y cada pasada parecía nueva. Ahora:
|   - Antes de lanzar post o previa se arma el paquete (scripts/agentes/
|     paquete.mjs, sólo lee, sin modelos) y se saca su HUELLA de lo que de
|     verdad entra —el partido, Wyscout, goles, el rival, el plan, el
|     microciclo, las hojas de ABP—, sin frescura.json ni índice ni fechas de
|     guardado. Si es la misma que la de la última pasada, no se lanza.
|   - Tope de gasto diario: AGENTES_TOPE_DIA_USD (6 $ por defecto). Llegado,
|     nada más hasta mañana (se dice una vez).
|   - Mantenimiento: una vez al día (ahora sobrevive a reinicios) y el correo
|     sólo si los problemas no son los mismos que los del último aviso.
|   Todo se guarda en .cache/vigia/agentes-estado.json: un reinicio no repite.
|
| De 8:00 a 22:00 y nunca a la vez que Wyscout, el análisis del partido o el
| del entreno: comparten la poca memoria del ordenador. Nada de esto llega a
| nadie más que al analista: los informes se mandan desde la plataforma.
*/
const AGENTES_MIRA_MS = 20 * 60_000;
const AGENTES_CADA_MS = { post: 3 * 3_600_000, previa: 6 * 3_600_000 };
const AGENTES_TOPE_DIA_USD = Number(process.env.AGENTES_TOPE_DIA_USD) || 6;
const AVISO_AGENTES = process.env.AVISO_AGENTES || "v.ceazurita@gmail.com";
const FICHERO_AGENTES = path.join(REGISTRO, "agentes-estado.json");
let agentesMirado = 0;
let topeAgentesDichoEl = "";

function leeEstadoAgentes() {
  let e = {};
  try {
    e = JSON.parse(fs.readFileSync(FICHERO_AGENTES, "utf8")) ?? {};
  } catch {
    /* primera vez */
  }
  return { post: e.post ?? {}, previa: e.previa ?? {}, gasto: e.gasto ?? { dia: "", usd: 0 }, mantenimiento: e.mantenimiento ?? { dia: "", huellaAviso: "" }, ultimoCoste: e.ultimoCoste ?? {} };
}

function guardaEstadoAgentes(e) {
  try {
    fs.writeFileSync(FICHERO_AGENTES, JSON.stringify(e, null, 1));
  } catch {
    /* sin estado, como mucho se repite una pasada */
  }
}

/*
| La huella del paquete: los ficheros de datos tal cual, salvo frescura.json e
| indice.json (fechas de guardado y tamaños) y sin las claves de «cuándo se
| guardó» ni las marcas de tiempo con milisegundos, que cambian sin que cambie
| el dato.
*/
function huellaPaquete(jornada) {
  const carpeta = path.join(RAIZ, ".cache", "agentes", `j${String(jornada).padStart(2, "0")}`);
  const indice = JSON.parse(fs.readFileSync(path.join(carpeta, "indice.json"), "utf8"));
  const h = crypto.createHash("sha1").update(`${indice.tipo}|${indice.rival}`);

  for (const { fichero } of [...(indice.ficheros ?? [])].sort((a, b) => a.fichero.localeCompare(b.fichero))) {
    if (fichero === "frescura.json" || fichero === "indice.json") continue;
    const texto = fs
      .readFileSync(path.join(carpeta, fichero), "utf8")
      .replace(/"(actualizado|actualizadoEn|updated_at|updatedAt|leidoEn|leido|generado|generadoEn|hechoEn|vistoEn|guardadoEn|bajadoEn)"\s*:\s*("[^"]*"|\d+|null)/gi, "")
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, "")
      .replace(/\r\n/g, "\n");
    h.update(`|#|${fichero}|${texto}`);
  }

  return h.digest("hex").slice(0, 16);
}

/** El gasto que dice el RESUMEN de red.mjs («… · 2.17 $»). */
const gastoDe = (dice) => Number(String(dice).match(/·\s*([\d.]+)\s*\$\s*$/)?.[1] ?? 0) || 0;

/*
| El correo del mantenimiento, desde aquí (red.mjs va sin --avisar): sólo si
| hay problemas y no son los mismos que los del último aviso. «Los mismos» es
| por DÓNDE (sin cifras ni fechas, que el mantenedor reescribe cada día).
*/
async function avisoMantenimiento(estado) {
  let d = null;
  try {
    d = JSON.parse(fs.readFileSync(path.join(RAIZ, ".cache", "agentes", "diagnostico.json"), "utf8"))?.resultado ?? null;
  } catch {
    return;
  }

  const problemas = Array.isArray(d?.problemas) ? d.problemas : [];

  if (!d || d.estado === "ok" || !problemas.length) {
    estado.mantenimiento.huellaAviso = "";
    return;
  }

  const plano = (t) =>
    String(t ?? "")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(/[\d/:.,]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const huella = crypto.createHash("sha1").update(problemas.map((p) => plano(p.donde)).sort().join("|")).digest("hex").slice(0, 16);

  if (huella === estado.mantenimiento.huellaAviso) {
    apunta(`Agentes (mantenimiento): los mismos ${problemas.length} problemas que en el último aviso; no se repite el correo.`);
    return;
  }

  const asunto = `El ordenador del club: ${problemas.length} ${problemas.length === 1 ? "cosa que mirar" : "cosas que mirar"}`;
  const cuerpo = [
    ...problemas.map((p) => `- ${p.donde}: ${p.sintoma}\n  Qué hacer: ${p.arreglo_propuesto}${p.requiere_humano ? " (te toca a ti)" : ""}`),
    "",
    "(La red de agentes, desde el ordenador del club. Los ficheros están en .cache/agentes/. Si mañana siguen los mismos problemas, no se repite este correo.)",
  ].join("\n");

  const { codigo, texto } = await ejecuta("agentes", process.execPath, [path.join(RAIZ, "scripts", "aviso-correo.mjs"), "--tipo", "agentes", AVISO_AGENTES, asunto, cuerpo]);

  if (codigo === 0) estado.mantenimiento.huellaAviso = huella;
  else apunta(`Agentes (mantenimiento): el correo no ha salido (${colaDeTexto(texto, 1) || `código ${codigo}`}).`);
}

async function miraAgentes(estados) {
  if (enMarcha.has("agentes") || Date.now() - agentesMirado < AGENTES_MIRA_MS) return;

  agentesMirado = Date.now();

  const hora = horaDeMadrid();

  if (hora < 8 || hora >= 22) return;
  if (["wyscout", "partido", "entreno", "rivales"].some((t) => enMarcha.has(t)) || estados.partido === "pedido" || estados.wyscout === "pedido") return;

  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const estado = leeEstadoAgentes();

  if (estado.gasto.dia !== hoy) estado.gasto = { dia: hoy, usd: 0 };

  if (estado.gasto.usd >= AGENTES_TOPE_DIA_USD) {
    if (topeAgentesDichoEl !== hoy) apunta(`Agentes: hoy ya van ${estado.gasto.usd.toFixed(2)} $ (tope ${AGENTES_TOPE_DIA_USD} $, AGENTES_TOPE_DIA_USD): nada más hasta mañana.`);
    topeAgentesDichoEl = hoy;
    return;
  }

  let orden = null;
  let jornada = null;

  if (estado.mantenimiento.dia !== hoy) {
    orden = "mantenimiento";
  } else {
    const { data, error } = await supabase.from("app_documents").select("data").eq("key", "castilla:calendario").maybeSingle();

    if (error) return;

    const { anterior, proximo } = alrededorDe(data?.data?.partidos ?? [], Date.now());
    /* Cada cuánto se MIRA (armar el paquete es gratis); lanzar, sólo si la huella ha cambiado. */
    const toca = (tipo, partido) => partido?.jornada && Date.now() - (estado[tipo][partido.jornada]?.miradoEn ?? 0) > AGENTES_CADA_MS[tipo];

    const desde = anterior?.cuando ? Date.now() - Date.parse(anterior.cuando) : -1;
    const faltan = proximo?.cuando ? Date.parse(proximo.cuando) - Date.now() : -1;

    if (desde > 12 * 3_600_000 && desde < 4 * 86_400_000 && toca("post", anterior)) {
      orden = "post";
      jornada = anterior.jornada;
    } else if (faltan > 0 && faltan < 4.5 * 86_400_000 && toca("previa", proximo)) {
      orden = "previa";
      jornada = proximo.jornada;
    }
  }

  if (!orden) return;

  /*
  | 29/12/2026 (revisión de procesos): el tope se miraba sólo antes de empezar
  | y una previa de 8,49 $ lo dejaba en 9,35 $ con tope de 6. Si lo que costó
  | la última vez lo pasaría y ya se ha gastado algo hoy (más de 1 $, o sea
  | más que el mantenimiento), se espera a mañana: la primera del día sale siempre.
  */
  const previsto = estado.ultimoCoste?.[orden] ?? 0;
  if (orden !== "mantenimiento" && estado.gasto.usd > 1 && estado.gasto.usd + previsto > AGENTES_TOPE_DIA_USD) {
    if (topeAgentesDichoEl !== hoy) apunta(`Agentes (${orden}): la última costó ${previsto.toFixed(2)} $ y hoy van ${estado.gasto.usd.toFixed(2)} $ (tope ${AGENTES_TOPE_DIA_USD} $): se deja para mañana.`);
    topeAgentesDichoEl = hoy;
    return;
  }

  enMarcha.add("agentes");

  const nombre = `${orden}${jornada ? ` J${jornada}` : ""}`;

  (async () => {
    let huella = "";

    if (orden === "mantenimiento") {
      estado.mantenimiento.dia = hoy;
    } else {
      const previo = estado[orden][jornada] ?? {};
      estado[orden][jornada] = { ...previo, miradoEn: Date.now() };
      guardaEstadoAgentes(estado);

      const pq = await ejecuta("agentes", process.execPath, [path.join(RAIZ, "scripts", "agentes", "paquete.mjs"), "--jornada", String(jornada)]);

      if (pq.codigo !== 0) {
        apunta(`Agentes (${nombre}): el paquete no ha salido (${resumen(pq.texto) || colaDeTexto(pq.texto, 1) || `código ${pq.codigo}`}); se vuelve a mirar más tarde.`);
        return;
      }

      try {
        huella = huellaPaquete(jornada);
      } catch (error) {
        apunta(`Agentes (${nombre}): no se ha podido sacar la huella del paquete (${claro(error.message)}).`);
        return;
      }

      /* Lo mismo que la última vez que se escribió: no se gasta nada. */
      if (previo.huella === huella) return;
    }

    guardaEstadoAgentes(estado);

    const args = [path.join(RAIZ, "scripts", "agentes", "red.mjs"), orden, ...(jornada ? ["--jornada", String(jornada)] : []), ...(orden === "mantenimiento" ? [] : ["--avisar", AVISO_AGENTES])];
    const { codigo, texto } = await ejecuta("agentes", process.execPath, args);
    const dice = resumen(texto);

    /* Se relee: mientras corría, nadie más lo toca, pero así no se pisa nada. */
    const despues = leeEstadoAgentes();
    if (despues.gasto.dia !== hoy) despues.gasto = { dia: hoy, usd: 0 };
    despues.gasto.usd = +(despues.gasto.usd + gastoDe(dice)).toFixed(2);
    /* Lo que costó esta vez, para no lanzar la siguiente si se pasaría del tope (29/12/2026). */
    if (gastoDe(dice) > 0) despues.ultimoCoste = { ...(despues.ultimoCoste ?? {}), [orden]: gastoDe(dice) };
    if (orden === "mantenimiento") despues.mantenimiento.dia = hoy;

    if (codigo !== 0) {
      apunta(`Agentes (${nombre}): ha fallado (${dice || colaDeTexto(texto, 1) || `código ${codigo}`}).`);
    } else {
      if (dice && !/sin cambios/.test(dice)) apunta(`Agentes (${nombre}): ${dice}.`);
      if (orden === "mantenimiento") await avisoMantenimiento(despues);
      else despues[orden][jornada] = { ...(despues[orden][jornada] ?? {}), huella, hechoEn: new Date().toISOString(), miradoEn: Date.now() };
    }

    guardaEstadoAgentes(despues);
  })()
    .catch((error) => apunta(`Agentes (${nombre}): se ha roto (${claro(error.message)}).`))
    .finally(() => {
      enMarcha.delete("agentes");
      limpiaRegistros();
    });
}

/*
| NUESTRO VÍDEO DE ABP DE LA JORNADA (17/10/2026): la carpeta
| `ABP\VIDEO - JUGADORES` se mira cada dos minutos (sólo nombres, tamaños y
| fechas, que es gratis) y, si ha cambiado, `scripts/abp/video-jugadores.cjs`
| comprime y sube lo nuevo para el informe de ABP. No es un encargo: nadie lo
| pide, basta con dejar el vídeo en la carpeta. Si falla, se reintenta a los
| diez minutos.
*/
const CARPETA_VIDEO_JUGADORES = "C:\\Users\\Usuario\\Downloads\\RMCF CASTILLA\\ABP\\VIDEO - JUGADORES";
let firmaVideoJugadores = "";
let videoJugadoresMirado = 0;
let videoJugadoresCorriendo = false;

function miraVideoJugadores() {
  if (videoJugadoresCorriendo || Date.now() - videoJugadoresMirado < 120_000) return;

  videoJugadoresMirado = Date.now();

  let firma = "";

  try {
    firma = fs
      .readdirSync(CARPETA_VIDEO_JUGADORES)
      .filter((f) => /\.(mp4|mov|m4v|avi|mkv)$/i.test(f))
      .sort()
      .map((f) => {
        const st = fs.statSync(path.join(CARPETA_VIDEO_JUGADORES, f));

        return `${f}:${st.size}:${Math.round(st.mtimeMs)}`;
      })
      .join("|");
  } catch {
    return;
  }

  if (!firma || firma === firmaVideoJugadores) return;

  videoJugadoresCorriendo = true;

  ejecuta("videojug", process.execPath, [path.join(RAIZ, "scripts/abp/video-jugadores.cjs")])
    .then(({ codigo, texto }) => {
      const dice = resumen(texto);

      /* Lo que aún se estaba copiando se vuelve a mirar en la vuelta siguiente; un fallo, a los diez minutos. */
      if (codigo === 0 && !/copiándose/.test(dice)) firmaVideoJugadores = firma;
      if (codigo !== 0) videoJugadoresMirado = Date.now() + 8 * 60_000;
      if (dice && dice !== "nada nuevo en la carpeta") apunta(`Vídeo de ABP para jugadores: ${dice}.`);
    })
    .catch(() => {})
    .finally(() => {
      videoJugadoresCorriendo = false;
      limpiaRegistros();
    });
}

/*
| LOS DATOS EN COLA PARA GITHUB (25/12/2026). scripts/git-publica.cjs no
| empuja mientras Render compila una publicación: lo deja en
| .cache/git-publica/cola.json. Aquí se reintenta cada dos minutos (cada diez
| si ha fallado); git-publica mira él mismo si Render ya ha acabado. Sólo se
| apunta cuando sube algo o cuando falla.
*/
const MODULO_GIT_PUBLICA = path.join(RAIZ, "scripts", "git-publica.cjs");
const FICHERO_COLA_GIT = path.join(RAIZ, ".cache", "git-publica", "cola.json");
let colaGitMirada = 0;
let colaGitCorriendo = false;
let colaGitFallos = 0;

function miraColaGit() {
  if (colaGitCorriendo || Date.now() - colaGitMirada < (colaGitFallos ? 10 : 2) * 60_000) return;

  colaGitMirada = Date.now();

  if (!fs.existsSync(FICHERO_COLA_GIT)) return;

  colaGitCorriendo = true;

  execFile(process.execPath, [MODULO_GIT_PUBLICA, "--cola"], { cwd: RAIZ, windowsHide: true, timeout: 40 * 60_000, maxBuffer: 8 * 1024 * 1024 }, (fallo, salida, errores) => {
    colaGitCorriendo = false;

    const dice = resumen(String(salida ?? ""));

    if (fallo) {
      colaGitFallos += 1;
      if (colaGitFallos === 1 || colaGitFallos % 6 === 0) apunta(`Datos en cola para GitHub: ${dice || colaDeTexto(errores, 1) || "ha fallado"}.`);
      return;
    }

    if (colaGitFallos || /^subido/.test(dice)) apunta(`Datos en cola para GitHub: ${dice || "hecho"}.`);
    colaGitFallos = 0;
  });
}

/** Arranca un trabajo sin esperarlo: la quiniela no tiene por qué esperar a Wyscout. */
function arranca(tarea, trabajo) {
  enMarcha.add(tarea);
  cortadoPorOrden.delete(tarea);

  trabajo()
    .catch(async (error) => {
      apunta(`${tarea}: se ha roto (${claro(error.message)}).`);

      await acaba(tarea, false, `se ha roto: ${claro(error.message)}`).catch(() => {});
    })
    .finally(() => {
      enMarcha.delete(tarea);

      limpiaRegistros();
    });
}

/* ------------------------------------------------------------------ */
/*  LA RONDA                                                           */
/* ------------------------------------------------------------------ */

let ultimoLatido = 0;

async function latido() {
  const ocupado = [...enMarcha];

  if (nocturnaCorriendo && !ocupado.includes("rivales")) ocupado.push("rivales");

  const { error } = await supabase.from("app_documents").upsert(
    {
      key: CLAVE_VIGIA,
      kind: "mantenimiento",
      data: {
        vistoEn: new Date().toISOString(),
        equipo: os.hostname(),
        ocupado,
        ...(pasoPartido ? { paso: pasoPartido } : {}),
        ...(seguimientos.size ? { progreso: Object.fromEntries([...seguimientos].map(([tarea, sg]) => [tarea, sg.estado()])) } : {}),
      },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );

  if (error) throw new Error(error.message);
  ultimoLatido = Date.now();
  progresoCambiado = false;
}

/* Mientras algo avanza, el latido sale antes: la barra de Ajustes se mueve
   cada pocos segundos y no cada medio minuto. */
setInterval(() => {
  if (progresoCambiado && Date.now() - ultimoLatido > 4_000) {
    guardaEnCurso();
    latido().catch(() => {});
  }
}, 2_000).unref();

/**
 * Las órdenes de Ajustes sobre lo que está en marcha o en cola (09/11/2026).
 * Vale la orden posterior al arranque (o al pedido, si aún no ha empezado).
 */
async function atiendeOrdenes(encargos) {
  for (const [tarea, encargo] of Object.entries(encargos)) {
    const orden = encargo?.orden;

    if (!orden?.en || !TEXTO_ORDEN[orden.que]) continue;

    const clave = `${tarea}:${orden.en}`;

    if (ordenesAtendidas.has(clave)) continue;

    const en = Date.parse(orden.en);

    if (enMarcha.has(tarea)) {
      if (!(en > Date.parse(encargo.empezadoEn ?? "") || !encargo.empezadoEn)) continue;

      ordenesAtendidas.add(clave);
      cortadoPorOrden.set(tarea, orden.que);
      apunta(`${tarea}: «${orden.que}» desde Ajustes; se corta la pasada.`);
      corta(tarea);
      continue;
    }

    /* Pedido y sin empezar: cancelar o pausar lo saca de la cola. */
    if (estadoEncargo(tarea, encargo) === "pedido" && en > Date.parse(encargo.pedidoEn ?? "") && orden.que !== "reiniciar") {
      ordenesAtendidas.add(clave);
      await marca(tarea, { hechoEn: new Date().toISOString(), ok: false, resultado: orden.que === "pausar" ? "en pausa antes de empezar" : "cancelado antes de empezar", pausado: orden.que === "pausar" ? true : undefined });
      apunta(`${tarea}: «${orden.que}» antes de empezar; sale de la cola.`);
      continue;
    }

    ordenesAtendidas.add(clave);
  }
}

async function ronda() {
  let encargos = await leeEncargos();

  try {
    await atiendeOrdenes(encargos);
    encargos = await leeEncargos();
  } catch (error) {
    apunta(`Órdenes de Ajustes: ${claro(error.message)}`);
  }

  const estados = {
    quiniela: estadoEncargo("quiniela", encargos.quiniela),
    rivales: estadoEncargo("rivales", encargos.rivales),
    wyscout: estadoEncargo("wyscout", encargos.wyscout),
    carpeta: estadoEncargo("carpeta", encargos.carpeta),
    partido: estadoEncargo("partido", encargos.partido),
    entreno: estadoEncargo("entreno", encargos.entreno),
    opta: estadoEncargo("opta", encargos.opta),
    x: estadoEncargo("x", encargos.x),
    "x-idea": estadoEncargo("x-idea", encargos["x-idea"]),
    "hudl-clips": estadoEncargo("hudl-clips", encargos["hudl-clips"]),
    "clips-video": estadoEncargo("clips-video", encargos["clips-video"]),
  };

  /* Vídeos editados del Laboratorio (29/11/2026): el Chrome de Opta; no a la vez que la descarga de Opta. */
  if (estados["clips-video"] === "pedido" && !enMarcha.has("clips-video") && !enMarcha.has("opta")) {
    arranca("clips-video", haceClipsVideo);
  }

  /* Clips de Hudl (17/11/2026): el Chrome del Wyscout; no a la vez que Wyscout ni que el partido. */
  if (estados["hudl-clips"] === "pedido" && !enMarcha.has("hudl-clips") && !enMarcha.has("wyscout") && !enMarcha.has("partido")) {
    arranca("hudl-clips", haceHudlClips);
  }

  /* Ideas desde X (12/11/2026): su propio Chrome, así que no espera a nadie. */
  if (estados.x === "pedido" && !enMarcha.has("x")) {
    arranca("x", haceX);
  }

  /* Una idea en cola sin encargo (el ordenador se apagó entre dos, o se perdió
     el pedido): cada cinco minutos se mira y se vuelve a pedir. */
  if (estados["x-idea"] === "libre" && !enMarcha.has("x-idea") && Date.now() - colaXMirada > 5 * 60_000) {
    colaXMirada = Date.now();

    try {
      const X = require(path.join(RAIZ, "lib/x-ideas.ts"));
      /* 25/11/2026: primero el sello (unos bytes); las ideas (~115 KB) sólo si han cambiado desde la última vez sin cola. */
      const { data: sello } = await supabase.from("app_documents").select("updated_at").eq("key", X.CLAVE_X_IDEAS).maybeSingle();
      const cambiado = !sello?.updated_at || sello.updated_at !== colaXSinCola;
      const { data } = cambiado ? await supabase.from("app_documents").select("data, updated_at").eq("key", X.CLAVE_X_IDEAS).maybeSingle() : { data: null };
      const hayCola = cambiado && X.enCola(X.normalizaIdeas(data?.data)) > 0;
      if (cambiado && !hayCola) colaXSinCola = data?.updated_at ?? null;

      if (hayCola) {
        await marca("x-idea", { pedidoEn: new Date().toISOString(), pedidoPor: "el ordenador del club: ideas en cola sin atender" });
        estados["x-idea"] = "pedido";
        apunta("Idea de X: había ideas en cola sin encargo; se piden.");
      }
    } catch (error) {
      apunta(`Idea de X: no se ha podido mirar la cola (${claro(error.message)}).`);
    }
  }

  /* Programar una idea lleva un `next build` (25/12/2026): espera su turno
     (ver motivoEsperaIdea) y, si hay varias en cola, x-idea-aplica.mjs las
     hace en lote: un build y un push. */
  if (estados["x-idea"] === "pedido" && !enMarcha.has("x-idea")) {
    const espera = await motivoEsperaIdea().catch(() => "");

    if (!espera) {
      ideaEsperaDicha = "";
      arranca("x-idea", haceXIdea);
    } else if (claseDeMotivo(espera) !== ideaEsperaDicha) {
      ideaEsperaDicha = claseDeMotivo(espera);
      apunta(`Idea de X: espera su turno (${espera}).`);
    }
  }

  if (estados.entreno === "pedido" && !enMarcha.has("entreno") && !enMarcha.has("wyscout") && !enMarcha.has("partido")) {
    arranca("entreno", haceEntreno);
  }

  if (estados.carpeta === "pedido" && !enMarcha.has("carpeta")) {
    arranca("carpeta", haceCarpeta);
  }

  /* Opta pedido «de la nube» (10/11/2026) lo hace GitHub: aquí no se toca. */
  if (estados.opta === "pedido" && !enMarcha.has("opta") && !enMarcha.has("clips-video") && encargos.opta?.pedidoPor !== "nube") {
    arranca("opta", haceOpta);
  }

  if (estados.quiniela === "pedido" && !enMarcha.has("quiniela")) {
    arranca("quiniela", haceQuiniela);
  }

  /* Wyscout y el análisis del partido manejan el mismo Chrome (perfil y
     puerto): el segundo espera, pedido, a que acabe el primero. */
  if (estados.wyscout === "pedido" && !enMarcha.has("wyscout") && !enMarcha.has("partido")) {
    arranca("wyscout", haceWyscout);
  }

  /*
  | El partido manda sobre la pasada de Wyscout que el vigía pidió POR SU
  | CUENTA (10/10/2026): se corta y el partido arranca en la ronda siguiente,
  | que él vuelve a bajar Wyscout. Si la pasada la pidió alguien desde
  | Ajustes, se respeta y el partido espera, pero diciéndolo en la pantalla:
  | antes quedaba «pedido» media hora sin explicación.
  */
  if (estados.partido === "pedido" && !enMarcha.has("partido") && enMarcha.has("wyscout")) {
    const automatica = /^el ordenador del club, solo/.test(encargos.wyscout?.pedidoPor ?? "");

    if (automatica && !wyscoutCortadoPorPartido && hijos.has("wyscout")) {
      wyscoutCortadoPorPartido = true;

      apunta("Partido: se corta la pasada de Wyscout que el vigía había pedido por su cuenta; el análisis del partido la incluye.");

      corta("wyscout");
    }

    /* Con el «1/7» delante para que Ajustes lo pinte como la primera etapa
       y enseñe el detalle (ver `progresoDePaso` en lib/progreso.ts). */
    pasoPartido = automatica
      ? "1/8 · cortando la pasada automática de Wyscout para empezar"
      : "1/8 · esperando a que termine Wyscout, que comparte el Chrome";
  } else if (!enMarcha.has("partido") && /^1\/7 · (esperando|cortando)/.test(pasoPartido)) {
    pasoPartido = "";
  }

  if (estados.partido === "pedido" && !enMarcha.has("partido") && !enMarcha.has("wyscout")) {
    arranca("partido", haceAnalisisPartido);
  }

  /* Y Wyscout por su cuenta tras cada partido, si nadie lo ha pedido. */
  await wyscoutSolo(encargos, estados).catch((error) => apunta(`Wyscout solo: no se ha podido mirar (${claro(error.message)}).`));

  /* Y el análisis del partido en cuanto la copia de Wyscout está en Hudl con timeline. */
  await partidoSolo(encargos, estados).catch((error) => apunta(`Partido solo: no se ha podido mirar (${claro(error.message)}).`));

  /* Y una vez al día, qué partidos faltan en Wyscout, con su correo. */
  await revisionDiaria(encargos, estados).catch((error) => apunta(`Revisión diaria: no se ha podido hacer (${claro(error.message)}).`));

  /* Los rivales: se mira la tarea sólo cuando hay algo que mirar, que cada
     consulta es un PowerShell. */
  /* «Cortado» también se mira: si la pasada sigue corriendo de verdad, el
     latido tiene que seguir diciéndolo en vez de dejar el botón suelto. */
  if (
    estados.rivales === "pedido" ||
    estados.rivales === "en-marcha" ||
    estados.rivales === "cortado"
  ) {
    nocturnaCorriendo = (await estadoTareaNocturna()) === "Running";

    if ((nocturnaCorriendo || enMarcha.has("rivales")) && !dejaDeSeguirNocturna) {
      const desde = Date.parse(encargos.rivales?.empezadoEn ?? "") || Date.now();

      dejaDeSeguirNocturna = sigueRegistro(path.join(RAIZ, ".cache", "jornada-nocturna"), desde, sigue("rivales", planDe(encargos.rivales)));
    }

    const reciente = Date.now() - tareaLanzadaEn < 5 * 60_000;

    if (estados.rivales === "pedido" && !nocturnaCorriendo && !reciente && !enMarcha.has("rivales")) {
      await lanzaRivales(planDe(encargos.rivales));
    }
  } else {
    nocturnaCorriendo = false;
  }

  /* La pasada de la jornada ha acabado (el .cmd ya apuntó cómo): se deja de
     leer su registro y se guarda el recorrido en el encargo. */
  if (dejaDeSeguirNocturna && !nocturnaCorriendo && !enMarcha.has("rivales") && estados.rivales !== "en-marcha") {
    dejaDeSeguirNocturna();
    dejaDeSeguirNocturna = null;

    const fin = await leeEncargos();

    const cierre = cierraSeguimiento("rivales", fin.rivales?.ok !== false);

    if (cierre.recorrido) await marca("rivales", cierre).catch(() => {});
  }

  await cierraCortadas(estados).catch((error) => apunta(`No se han podido cerrar las pasadas cortadas: ${error.message}`));

  miraVideoJugadores();

  miraColaGit();

  await miraAgentes(estados).catch((error) => apunta(`Agentes: no se ha podido mirar (${claro(error.message)}).`));

  if (Date.now() - calendarioEn > CALENDARIO_CADA_MS && !enMarcha.has("calendario")) {
    enMarcha.add("calendario");

    refrescaCalendario()
      .catch((error) => apunta(`Calendario: se ha roto (${error.message}).`))
      .finally(() => enMarcha.delete("calendario"));
  }

  if (Date.now() - googleEn > GOOGLE_CADA_MS && !enMarcha.has("google")) {
    enMarcha.add("google");

    miraGoogle()
      .catch((error) => apunta(`Google: se ha roto la comprobación (${error.message}).`))
      .finally(() => enMarcha.delete("google"));
  }

  if (Date.now() - datosEn > DATOS_CADA_MS && !enMarcha.has("datos")) {
    enMarcha.add("datos");

    miraDatos()
      .catch((error) => apunta(`Copia y límites: se ha roto (${error.message}).`))
      .finally(() => enMarcha.delete("datos"));
  }

  /* Fuera de enMarcha: no es una tarea de Ajustes y no debe salir en «ocupado». */
  if (Date.now() - directoMirado > 60_000 && !directoMirando) {
    directoMirado = Date.now();
    directoMirando = true;

    miraDirecto()
      .catch((error) => apunta(`Directo de Opta: se ha roto (${error.message}).`))
      .finally(() => {
        directoMirando = false;
      });
  }

  if (Date.now() - ultimoLatido > LATIDO_MS) await latido();
}

/*
| EL DIRECTO DE OPTA, LANZADO ANTES DE CADA PARTIDO (21/11/2026).
|
| El `schedule` del workflow no se cumple (el 20/11, Castilla a las 21:15 sin
| directo). Cada minuto se mira el calendario y, diez minutos antes de cada
| partido del grupo, se lanza el workflow una vez: ver
| scripts/opta-directo-vigia.cjs. Se vuelve a cargar cuando cambia el fichero
| para que un arreglo entre sin reiniciar el vigía, pero NUNCA con algo suyo
| en marcha (la quiniela o el informe con Opta): espera a que acabe (25/12/2026).
*/
let directoMirado = 0;

let directoVersion = 0;

let directoMirando = false;

const MODULO_DIRECTO = path.join(RAIZ, "scripts", "opta-directo-vigia.cjs");

/** ¿Tiene el módulo del directo algo en marcha? (también con una versión vieja cargada, que no tiene `ocupado`) */
function directoOcupado(cargado) {
  if (typeof cargado?.ocupado === "function") return cargado.ocupado();
  return Boolean(globalThis[Symbol.for("rmcf.quinielaOpta.v2")]?.enMarcha || globalThis[Symbol.for("rmcf.informeOpta.v1")]?.enMarcha);
}

async function miraDirecto() {
  const version = fs.statSync(MODULO_DIRECTO).mtimeMs;

  if (version !== directoVersion) {
    const resuelto = require.resolve(MODULO_DIRECTO);
    const cargado = require.cache[resuelto]?.exports;

    if (!cargado || !directoOcupado(cargado)) {
      delete require.cache[resuelto];
      directoVersion = version;
    }
  }

  await require(MODULO_DIRECTO).miraDirectoOpta({ supabase, apunta });
}

/*
| CREADOR DE TAREAS CON OPUS (24/12/2026). La pantalla /laboratorio/tareas-ia
| deja pedidos en `tareas-ia:cola`; se mira sólo su `updated_at` (cada 3 s
| con la pantalla abierta o un pedido reciente, cada 30 s si no: lo decide el
| módulo) y se lanza scripts/tareas-ia-opus.mjs por pedido. La lógica vive en
| scripts/tareas-ia-vigia.cjs y se vuelve a cargar si cambia el fichero, pero
| sólo sin un Opus en marcha (25/12/2026): un arreglo allí entra sin reiniciar
| el vigía y sin cortar a nadie.
*/
const MODULO_TAREAS_IA = path.join(RAIZ, "scripts", "tareas-ia-vigia.cjs");

let tareasIaVersion = 0;

/** ¿Hay un Opus del creador de tareas en marcha? (el estado vive fuera del módulo) */
function tareasIaOcupado() {
  const e = globalThis.__rmcfTareasIa;
  return Boolean(e && (e.mirando || [...(e.lanzados?.values?.() ?? [])].some((l) => l?.vivo)));
}

async function miraTareasIa() {
  const version = fs.statSync(MODULO_TAREAS_IA).mtimeMs;

  if (version !== tareasIaVersion && !tareasIaOcupado()) {
    delete require.cache[require.resolve(MODULO_TAREAS_IA)];
    tareasIaVersion = version;
  }

  await require(MODULO_TAREAS_IA).miraTareasIa({ supabase, apunta, RAIZ });
}

/* ------------------------------------------------------------------ */
/*  ARRANQUE                                                           */
/* ------------------------------------------------------------------ */

/** Lo que hay en marcha ahora mismo (vacío = se puede reiniciar sin cortar nada). */
function enMarchaAhora() {
  const lista = new Set([...enMarcha, ...hijos.keys()]);
  if (nocturnaCorriendo) lista.add("rivales");
  if (videoJugadoresCorriendo) lista.add("vídeo de ABP");
  if (colaGitCorriendo) lista.add("subida a GitHub");
  if (directoMirando) lista.add("directo de Opta");
  if (tareasIaOcupado()) lista.add("creador de tareas");
  try {
    if (directoOcupado(require.cache[require.resolve(MODULO_DIRECTO)]?.exports)) lista.add("quiniela o informe con Opta");
  } catch {
    /* sin módulo cargado */
  }
  return [...lista];
}

let reinicioDicho = "";
let reinicioDichoEn = 0;

/** Si hay un reinicio pedido y nada en marcha: sale y vuelve a lanzar la tarea programada. */
async function miraReinicio() {
  if (!fs.existsSync(FICHERO_REINICIO)) return;

  const ocupado = enMarchaAhora();

  if (ocupado.length) {
    const texto = ocupado.join(", ");
    /* 29/12/2026: el directo de Opta entra y sale cada pocos segundos y cada
       cambio era una línea (350 por hora): como mucho una cada 5 minutos. */
    if (texto !== reinicioDicho && Date.now() - reinicioDichoEn > 5 * 60_000) {
      apunta(`Reinicio pedido: espera a que acabe ${texto}.`);
      reinicioDicho = texto;
      reinicioDichoEn = Date.now();
    }
    return;
  }

  apunta("Reinicio pedido: no hay nada en marcha; el vigía se reinicia ahora.");
  fs.rmSync(FICHERO_REINICIO, { force: true });
  await latido().catch(() => {});

  /* La tarea sigue «en ejecución» hasta que este node sale (vigia.vbs espera): se relanza a los pocos segundos. */
  spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", `Start-Sleep -Seconds 8; Start-ScheduledTask -TaskName '${"RMCF Castilla - Vigia"}'`], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  }).unref();

  setTimeout(() => process.exit(0), 500);
}

function soyElUnico() {
  return new Promise((resolve) => {
    const testigo = net.createServer();

    testigo.once("error", () => resolve(false));

    testigo.listen(PUERTO_TESTIGO, "127.0.0.1", () => {
      testigo.unref();

      resolve(true);
    });
  });
}

async function principal() {
  if (soloUna) {
    await ronda();

    /* Espera a lo que haya arrancado. */
    while (enMarcha.size > 0) await new Promise((r) => setTimeout(r, 1000));

    await latido();

    process.exitCode = 0;

    setTimeout(() => process.exit(0), 150).unref();

    return;
  }

  if (!(await soyElUnico())) {
    console.log("Ya hay un vigía escuchando en este ordenador.");

    return;
  }

  apunta(`Vigía en marcha en ${os.hostname()}: mira los encargos cada ${CADA_MS / 1000} s.`);

  /* 31/10/2026: el botón «Grabación táctica» de Vídeo Análisis de Partidos
     abre aquí el vídeo del partido (scripts/grabacion-tactica.cjs). Si falla,
     el vigía sigue a lo suyo. */
  try {
    require(path.join(RAIZ, "scripts/grabacion-tactica.cjs")).sirveGrabaciones(apunta);
  } catch (error) {
    apunta(`Grabación táctica: no arranca (${error.message}).`);
  }

  /* El creador de tareas no espera a la ronda de 10 s: se le llama cada 3 s y él decide si toca mirar (3 s o 30 s). */
  let tareasIaFallo = "";

  setInterval(() => {
    miraTareasIa()
      .then(() => {
        tareasIaFallo = "";
      })
      .catch((error) => {
        const motivo = claro(error.message);

        if (motivo !== tareasIaFallo) apunta(`Creador de tareas: ${motivo}`);
        tareasIaFallo = motivo;
      });
  }, 3_000).unref();

  let fallosSeguidos = 0;

  for (;;) {
    try {
      await ronda();

      await miraReinicio();

      if (fallosSeguidos > 0) apunta("Vuelve a haber conexión.");

      fallosSeguidos = 0;
    } catch (error) {
      /* Sin red (el portal cautivo de la wifi del club, el portátil
         suspendido): se apunta la primera vez y se sigue intentando. */
      if (fallosSeguidos === 0) apunta(`No se puede mirar: ${error.message}`);

      fallosSeguidos += 1;
    }

    await new Promise((r) => setTimeout(r, CADA_MS));
  }
}

principal();
