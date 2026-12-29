/*
  Perfiles de los Chrome sin ventana de las capturas (29/12/2026).

  Cada pasada usa `perfil-chrome-<puerto>` (el puerto sale del pid, para poder
  ir varias a la vez) y nunca se borraba: en .cache/expertos se juntaron 115.
  Al arrancar se quitan los de más de 6 horas (ya no los usa nadie: una
  captura no dura tanto) y, al salir, el propio, una vez cerrado su Chrome.
*/
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

function preparaPerfil(perfil) {
  const carpeta = path.dirname(perfil);

  try {
    for (const nombre of fs.readdirSync(carpeta)) {
      if (!/^perfil-chrome-\d+$/.test(nombre)) continue;

      const ruta = path.join(carpeta, nombre);

      try {
        if (Date.now() - fs.statSync(ruta).mtimeMs > 6 * 3_600_000) fs.rmSync(ruta, { recursive: true, force: true });
      } catch {
        /* en uso o sin permiso: la próxima vez */
      }
    }
  } catch {
    /* sin carpeta todavía */
  }

  /* Al salir (también con process.exit en medio): su Chrome fuera y su perfil borrado. */
  let chromePid = null;

  process.on("exit", () => {
    if (chromePid) {
      try {
        execFileSync("taskkill", ["/T", "/F", "/PID", String(chromePid)], { stdio: "ignore", windowsHide: true });
      } catch {
        /* ya se había ido */
      }
    }

    try {
      fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    } catch {
      /* lo quita la siguiente pasada */
    }
  });

  return { apuntaChrome: (hijo) => (chromePid = hijo?.pid ?? null) };
}

module.exports = { preparaPerfil };
