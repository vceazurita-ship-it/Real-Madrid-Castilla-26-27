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

module.exports = { banderasVentana, vistaFija, colocaVentana, sitioVentana, VISTA };
