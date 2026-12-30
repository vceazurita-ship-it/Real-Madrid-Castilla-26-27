/*
  LA VENTANA DE LOS CHROME DEL CLUB (29/12/2026).

  El analista: «que si necesitan abrir ventanas las abran mínimas en tamaño y
  vayan abriendo más pestañas sobre la misma ventana».

  Todos los Chrome con ventana de los scripts (Wyscout/Hudl 9333, Opta 9335,
  X) arrancan con estas banderas: una ventana pequeña y sin que Chrome frene
  la página por no estar delante. Y, como es un proceso automático («que salga
  pequeña y en la esquina inferior derecha, que no se vea ni qué página se
  abre»), casi entera fuera de la pantalla: sólo asoma un pico de ~60×24 px en
  la esquina de abajo a la derecha, encima de la barra de tareas. Cada
  perfil es UNA ventana; lo demás se abre como pestaña nueva en ella
  (`/json/new`), nunca otra ventana.

  La página no se pinta al tamaño de esa ventana: quien hace clics o lee la
  pantalla (Wyscout, Hudl, X) fija la vista con `vistaFija(manda)` nada más
  conectar, y la web se sigue viendo como en un 1600×1000. Los de Opta sólo
  piden datos desde la página y no lo necesitan.

  Para verlo grande (entrar a mano, mirar qué hace): RMCF_VENTANA=grande.
*/

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const GRANDE = /^grande$/i.test(process.env.RMCF_VENTANA ?? "");

const VENTANA = { ancho: 480, alto: 300, asoma: { ancho: 60, alto: 24 } };

/* El área útil de la pantalla principal (sin la barra de tareas), guardada un día. */
function areaUtil() {
  const fichero = path.join(__dirname, "..", ".cache", "pantalla.json");

  try {
    const g = JSON.parse(fs.readFileSync(fichero, "utf8"));

    if (Date.now() - g.en < 86_400_000 && g.derecha > 0) return g;
  } catch {
    /* se mide */
  }

  try {
    const salida = execFileSync(
      "powershell",
      ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $a=[System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; \"$($a.Right) $($a.Bottom)\""],
      { encoding: "utf8", timeout: 15_000, windowsHide: true },
    );
    const [derecha, abajo] = salida.trim().split(/\s+/).map(Number);

    if (derecha > 0 && abajo > 0) {
      const g = { derecha, abajo, en: Date.now() };

      try {
        fs.mkdirSync(path.dirname(fichero), { recursive: true });
        fs.writeFileSync(fichero, JSON.stringify(g));
      } catch {
        /* sin caché, la próxima vez se vuelve a medir */
      }

      return g;
    }
  } catch {
    /* fuera de Windows o sin PowerShell */
  }

  return { derecha: 1920, abajo: 1032 };
}

/** Dónde va la ventana: casi fuera, asomando sólo en la esquina de abajo a la derecha. */
function sitioVentana() {
  const { derecha, abajo } = areaUtil();

  return { left: derecha - VENTANA.asoma.ancho, top: abajo - VENTANA.asoma.alto, width: VENTANA.ancho, height: VENTANA.alto };
}

const VISTA = { ancho: 1600, alto: 1000 };

/** Banderas de arranque: ventana mínima (o la de siempre con RMCF_VENTANA=grande). */
function banderasVentana(grande = `${VISTA.ancho},${VISTA.alto}`) {
  return [
    ...(GRANDE
      ? [`--window-size=${grande}`]
      : (() => {
          const v = sitioVentana();

          return [`--window-size=${v.width},${v.height}`, `--window-position=${v.left},${v.top}`];
        })()),
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
  ];
}

/**
 * La página se pinta a `ancho`×`alto` aunque la ventana sea pequeña, y cuenta
 * como visible y con el foco. Vale mientras dure la conexión con la pestaña.
 * `manda(metodo, params)` es el CDP de cada script.
 */
async function vistaFija(manda, { ancho = VISTA.ancho, alto = VISTA.alto } = {}) {
  if (GRANDE) return;

  /* Por si Chrome ya estaba abierto (o restauró su sitio de antes): a la esquina. */
  await colocaVentana(manda);

  try {
    await manda("Emulation.setDeviceMetricsOverride", { width: ancho, height: alto, deviceScaleFactor: 1, mobile: false });
  } catch {
    /* una pestaña que no lo admite sigue con el tamaño de la ventana */
  }

  try {
    await manda("Emulation.setFocusEmulationEnabled", { enabled: true });
  } catch {
    /* nada */
  }
}

/** Lleva la ventana de la pestaña conectada a su sitio (pequeña, casi fuera, abajo a la derecha). */
async function colocaVentana(manda) {
  if (GRANDE) return;

  try {
    const { windowId } = await manda("Browser.getWindowForTarget", {});

    await manda("Browser.setWindowBounds", { windowId, bounds: { windowState: "normal" } });
    await manda("Browser.setWindowBounds", { windowId, bounds: sitioVentana() });
  } catch {
    /* sin permiso para mover la ventana, se queda donde la abrieron las banderas */
  }
}

/*
  RECOGER AL TERMINAR (30/12/2026). El analista: «que los navegadores que abres
  por cualquier proceso, cuando termines, cierres esa pestaña o ventana».

  Cada script que se conecta a un Chrome del club por su puerto llama a
  `usaChrome(puerto)`: deja un testigo con su pid en .cache/chrome-uso. Si fue
  él quien arrancó ese Chrome, `marcaLanzado(puerto)`; si sólo le abrió una
  pestaña, `apuntaPestana(puerto, id)`. Al salir el proceso (también con
  process.exit) queda un recogedor suelto que, a los pocos segundos y sólo si
  ningún otro proceso vivo sigue usando ese puerto:
   - si el Chrome lo arrancó un script, lo cierra entero (Browser.close: la
     sesión de Opta, X… vive en el perfil y sobrevive, comprobado el 30/12);
   - si lo abrió el analista a mano, cierra sólo las pestañas que abrimos.
  Un Chrome abierto a mano nunca se cierra.
*/
const { spawn } = require("child_process");

const USO = path.join(__dirname, "..", ".cache", "chrome-uso");
const apuntes = new Map(); // puerto → Set de ids de pestaña
let recogedor = false;

const pidVivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
};

function usaChrome(puerto) {
  puerto = Number(puerto);
  if (!puerto) return;
  try {
    fs.mkdirSync(USO, { recursive: true });
    fs.writeFileSync(path.join(USO, `${puerto}-${process.pid}.pid`), String(Date.now()));
  } catch {
    /* sin testigo: el recogedor de otro proceso podría cerrarlo antes; no rompe nada */
  }
  if (!apuntes.has(puerto)) apuntes.set(puerto, new Set());
  if (recogedor) return;
  recogedor = true;
  process.on("exit", () => {
    for (const [p, ids] of apuntes) {
      try {
        fs.rmSync(path.join(USO, `${p}-${process.pid}.pid`), { force: true });
      } catch {
        /* nada */
      }
      if (process.env.RMCF_CHROME_ABIERTO === "1") {
        fs.rmSync(path.join(USO, `${p}.lanzado`), { force: true });
        continue;
      }
      try {
        spawn(process.execPath, [__filename, "--recoge", String(p), ...ids], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      } catch {
        /* sin recogedor, se queda abierto como antes */
      }
    }
  });
}

function marcaLanzado(puerto) {
  try {
    fs.mkdirSync(USO, { recursive: true });
    fs.writeFileSync(path.join(USO, `${Number(puerto)}.lanzado`), new Date().toISOString());
  } catch {
    /* nada */
  }
}

function apuntaPestana(puerto, id) {
  if (!id) return;
  usaChrome(puerto);
  apuntes.get(Number(puerto))?.add(String(id));
}

/** ¿Otro proceso vivo usa este puerto? Borra los testigos de procesos muertos. */
function otrosUsando(puerto, yo) {
  let hay = false;
  let nombres = [];
  try {
    nombres = fs.readdirSync(USO);
  } catch {
    return false;
  }
  for (const n of nombres) {
    const m = n.match(/^(\d+)-(\d+)\.pid$/);
    if (!m || Number(m[1]) !== puerto || Number(m[2]) === yo) continue;
    if (pidVivo(Number(m[2]))) hay = true;
    else fs.rmSync(path.join(USO, n), { force: true });
  }
  return hay;
}

async function recoge(puerto, ids) {
  await new Promise((ok) => setTimeout(ok, 6000));
  if (otrosUsando(puerto, process.pid)) return;
  const base = `http://127.0.0.1:${puerto}`;
  const marca = path.join(USO, `${puerto}.lanzado`);
  /* La marca vale si es reciente de verdad: recién puesta (< 90 s) el Chrome aún
     espera a quien lo abrió (el directo tarda en conectar) y no se cierra; con
     más de 12 h es de un arranque que no se recogió y no manda (no se cierra un
     Chrome que el analista haya abierto a mano después). */
  let edad = null;
  try {
    edad = Date.now() - fs.statSync(marca).mtimeMs;
  } catch {
    /* sin marca */
  }
  if (edad != null && edad < 90_000) {
    await new Promise((ok) => setTimeout(ok, 90_000 - edad + 2000));
    if (otrosUsando(puerto, process.pid)) return;
    edad = 90_000;
  }
  if (edad != null && edad > 12 * 3_600_000) {
    fs.rmSync(marca, { force: true });
    edad = null;
  }
  if (edad != null) {
    try {
      const v = await (await fetch(`${base}/json/version`, { signal: AbortSignal.timeout(5000) })).json();
      const ws = new WebSocket(v.webSocketDebuggerUrl);
      await new Promise((ok, mal) => {
        ws.onopen = ok;
        ws.onerror = mal;
        setTimeout(mal, 5000);
      });
      ws.send(JSON.stringify({ id: 1, method: "Browser.close" }));
      await new Promise((ok) => setTimeout(ok, 1500));
    } catch {
      /* ya estaba cerrado */
    }
    fs.rmSync(marca, { force: true });
    return;
  }
  for (const id of ids) await fetch(`${base}/json/close/${id}`, { signal: AbortSignal.timeout(5000) }).catch(() => null);
}

if (require.main === module && process.argv[2] === "--recoge") {
  recoge(Number(process.argv[3]), process.argv.slice(4)).finally(() => process.exit(0));
}

module.exports = { banderasVentana, vistaFija, colocaVentana, sitioVentana, VISTA, usaChrome, marcaLanzado, apuntaPestana };
