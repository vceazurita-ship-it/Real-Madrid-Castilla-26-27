/**
 * RMCF Castilla · Tareas con alerta por correo
 * ============================================
 *
 * Este archivo va DENTRO del proyecto de Apps Script de la hoja, no en la app.
 * Instrucciones de instalación en `scripts/apps-script/README.md`.
 *
 * Qué hace:
 *   - guarda las tareas con alerta en la pestaña `ALERTAS`;
 *   - envía el correo con MailApp, con los adjuntos como enlace;
 *   - adjunta la cita del calendario (`.ics`) para que el móvil suene;
 *   - aprende los correos usados en la pestaña `AGENDA`;
 *   - un disparador horario (`revisarAlertas`) manda lo que toque cada 15 min,
 *     esté la app abierta o cerrada.
 *
 * Por qué el calendario vive aquí y no en Supabase: es lo único de todo el
 * montaje que se despierta solo. Ver `lib/alertas/modelo.ts` en la app.
 */

const HOJA_ALERTAS = 'ALERTAS';
const HOJA_AGENDA = 'AGENDA';

const COLUMNAS_ALERTAS = [
  'ID',
  'TITULO',
  'MENSAJE',
  'DESTINATARIOS',
  'ADJUNTOS',
  'PROXIMO_ENVIO',
  'REPETICION',
  'INTERVALO_DIAS',
  'ACTIVA',
  'CREADA',
  'ULTIMO_ENVIO',
  'ENVIOS',
  /*
  | Minutos de antelación de cada campanada del calendario, separados por
  | comas: `0,60,1440` es «a la hora, una hora antes y el día antes». Vacío =
  | correo pelado, sin cita adjunta.
  |
  | Va la ÚLTIMA a propósito. Las hojas que ya existen tienen doce columnas y
  | filas escritas; añadirla al final deja todo lo demás en su sitio y las
  | alertas viejas se leen como «sin alarma» en vez de descolocarse enteras.
  */
  'AVISOS',
  /*
  | Cuántos días antes del partido avisa, con `REPETICION = partido`.
  |
  | También la ÚLTIMA, y por lo mismo que `AVISOS`: las hojas en marcha tienen
  | trece columnas y añadirla al final las deja en su sitio. `hojaDe_` reescribe
  | la cabecera cuando le falta, así que la columna aparece sola.
  |
  | Sin ella el campo se guardaba desde la app, la hoja lo tiraba en silencio y
  | la alerta volvía siempre como MD-2, que es el valor por defecto: se
  | guardaba bien y se leía mal, que es la peor forma de fallar.
  */
  'DIAS_PARTIDO',
];

const COLUMNAS_AGENDA = ['EMAIL', 'NOMBRE', 'USOS', 'ULTIMO_USO'];

/* Remite el aviso desde la propia cuenta que abrió el script. */
const NOMBRE_REMITENTE = 'RMCF Castilla';

/*
| El permiso de enviar correo se acepta aparte del de la hoja, y hasta que
| alguien lo acepta MailApp contesta siempre lo mismo. El texto se escribe una
| vez aquí porque sale por tres sitios: el envío a mano, el repaso del
| disparador y la comprobación del editor.
|
| El 28/08/2026 el culpable resultó ser el manifiesto: este proyecto lleva la
| lista `oauthScopes` escrita a mano en `appsscript.json`, y con esa lista
| puesta Apps Script pide **sólo** esos permisos en vez de deducirlos del
| código. Por eso ejecutar la función no enseñaba ninguna pantalla que aceptar
| —no había nada que pedir— y el error salía dentro. Se nota en el registro:
| si falla sin haberte preguntado nada, el problema es la lista, no tú.
*/
const AVISO_SIN_PERMISO_DE_CORREO =
  'Nadie ha aceptado todavía el permiso de enviar correo. En el editor de ' +
  'Apps Script ejecuta autorizarCorreo y acepta lo que pida. Si al ejecutarlo ' +
  'NO sale ninguna pantalla de permisos y vuelve a fallar, el proyecto los ' +
  'lleva fijados a mano: en Configuración del proyecto marca «Mostrar el ' +
  'archivo de manifiesto appsscript.json» y añade a oauthScopes ' +
  'https://www.googleapis.com/auth/script.send_mail (y .../script.scriptapp, ' +
  'que es el que necesita el disparador). Después publica una versión nueva y ' +
  'comprueba que la implementación esté como «Ejecutar como: yo».';

/**
 * Libro donde viven `ALERTAS` y `AGENDA`.
 *
 * El proyecto de Apps Script de la casa es **independiente**: no cuelga de
 * ninguna hoja, por eso todo `Code.gs` abre los libros con `openById`. En un
 * proyecto así `getActiveSpreadsheet()` devuelve `null`, y la primera versión
 * de este archivo moría con «Cannot read properties of null (reading
 * 'getSheetByName')» en cuanto la app pedía listar alertas.
 *
 * Es el mismo identificador que `SPREADSHEET_ID` de `Code.gs`; se repite aquí
 * a propósito para que este archivo siga valiendo suelto.
 */
const LIBRO_ALERTAS_ID = '1FoRyvIy6brqsPVGHh66XaHcjVaOaPKcqRuQXcIHO9B4';

/*
| CORREOS AUTOMÁTICOS (25/12/2026). El analista: «que desde Ajustes pueda
| definir qué mails llegan automáticamente y por defecto ahora ninguno».
|
| El repaso de cada 15 minutos sólo manda si «Tareas con alerta» está
| encendido en la plataforma (Ajustes → Correos automáticos). Este script
| vive en Google y no lee la base, así que lo pregunta a la web:
|
|   GET <URL_APP>/api/correos/permitido?tipo=alertas-tareas → { permitido }
|
| Seguro por defecto: si la web no contesta, contesta otra cosa o falta el
| permiso de UrlFetchApp, NO se manda (y se apunta en el registro). Sólo se
| pregunta cuando hay alguna alerta a la que le toca: así no se despierta la
| web cada 15 minutos para nada. «Enviar ahora» no pregunta: lo pulsa una
| persona.
|
| Pide el permiso https://www.googleapis.com/auth/script.external_request:
| si `appsscript.json` lleva `oauthScopes` escritos a mano, hay que añadirlo
| ahí y aceptar el permiso nuevo (ejecutar `comprobarCorreoAutomatico` desde
| el editor). La dirección de la web se puede cambiar con la propiedad del
| script URL_APP.
*/
const URL_APP_POR_DEFECTO = 'https://rmcf-castilla.onrender.com';
const TIPO_CORREO_ALERTAS = 'alertas-tareas';

/**
 * true = encendido, false = apagado en Ajustes (la web lo dice expresamente),
 * null = no se sabe (fallo de red, 503 porque la web no pudo leer la base,
 * u otro código distinto de 200). Con null el repaso no toca nada y lo
 * reintenta la siguiente pasada.
 */
function correoAutomaticoPermitido_() {
  try {
    const propia = PropertiesService.getScriptProperties().getProperty('URL_APP');
    const base = String(propia || URL_APP_POR_DEFECTO).replace(/\/+$/, '');

    const respuesta = UrlFetchApp.fetch(
      base + '/api/correos/permitido?tipo=' + encodeURIComponent(TIPO_CORREO_ALERTAS),
      { muteHttpExceptions: true, followRedirects: false },
    );

    const codigo = respuesta.getResponseCode();

    if (codigo !== 200) {
      console.error('[alertas] la web contesta ' + codigo + ' al preguntar por el correo: se reintenta en la siguiente pasada');
      return null;
    }

    const permitido = JSON.parse(respuesta.getContentText()).permitido;

    if (permitido === true) return true;
    if (permitido === false) return false;

    console.error('[alertas] respuesta sin «permitido» claro: se reintenta en la siguiente pasada');
    return null;
  } catch (error) {
    console.error('[alertas] no se ha podido preguntar a la web por el correo (' + String((error && error.message) || error) + '): se reintenta en la siguiente pasada');
    return null;
  }
}

/** Para el editor: dice si el correo automático de las alertas está encendido (y pide el permiso de UrlFetchApp). */
function comprobarCorreoAutomatico() {
  const si = correoAutomaticoPermitido_();
  Logger.log(si === true ? 'ENCENDIDO: las alertas salen solas.' : si === false ? 'APAGADO: el repaso no manda nada. Se enciende en Ajustes → Correos automáticos.' : 'LA WEB NO CONTESTA: el repaso no toca nada y lo reintenta cada 15 minutos.');
  return si;
}

/* ================================================================== */
/*  ENTRADA DESDE LA APP                                               */
/* ================================================================== */

/**
 * Engancha las acciones de alertas al `doPost` que ya tiene el proyecto.
 *
 * **Se le pasa el evento entero, no lo que el `doPost` haya parseado.** La
 * primera versión pedía escribir `manejaAlertas(datos.action, datos)`, y eso
 * obligaba a que la variable del `doPost` de la hoja se llamase justo `datos`:
 * cuando no se llamaba así —que es lo corriente— el script moría con
 * «ReferenceError: datos is not defined» y la app decía que el motor de envío
 * no responde. Ahora la línea que hay que pegar es una sola y no depende de
 * cómo esté escrito el resto del proyecto:
 *
 *     const deAlertas = manejaAlertas(e);
 *     if (deAlertas) return deAlertas;
 *
 * Devuelve `null` cuando la acción no es de este archivo, para que el `doPost`
 * siga con su cadena de siempre, y un `TextOutput` ya listo para devolver
 * cuando sí lo es.
 */
function manejaAlertas(evento, datosSueltos) {
  const datos = entradaDeAlertas_(evento, datosSueltos);

  if (!datos || !datos.action) return null;

  var resultado;

  try {
    resultado = despachaAlertas_(datos.action, datos);
  } catch (error) {
    /*
    | Sin esto, un fallo aquí dentro sale como la página HTML de error de
    | Google: la app no puede leerla y sólo sabe decir que la hoja no contesta.
    | Así llega el motivo escrito hasta la pantalla.
    */
    resultado = { ok: false, error: String((error && error.message) || error) };
  }

  if (resultado === null) return null;

  /*
  | Quien llame a la manera antigua —`manejaAlertas(datos.action, datos)`—
  | espera el objeto pelado, porque su `doPost` lo envuelve él mismo. Se le
  | devuelve tal cual para no romper las hojas que ya lo tengan pegado así.
  */
  if (typeof evento === 'string') return resultado;

  return ContentService
    .createTextOutput(JSON.stringify(resultado))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Saca `{ action, ... }` de lo que sea que le hayan pasado.
 *
 * Admite tres formas porque las tres se han visto en hojas de la casa: el
 * evento del `doPost` —lo normal—, un objeto ya parseado, y la pareja
 * `(accion, datos)` de la primera versión de estas instrucciones, para que a
 * quien la tenga pegada le siga funcionando.
 */
function entradaDeAlertas_(evento, datosSueltos) {
  if (!evento) return null;

  if (typeof evento === 'string') {
    return Object.assign({}, datosSueltos || {}, { action: evento });
  }

  if (evento.action) return evento;

  if (evento.postData && evento.postData.contents) {
    try {
      return JSON.parse(evento.postData.contents);
    } catch (error) {
      /* Cae al formulario de abajo: puede venir url-encoded. */
    }
  }

  /* `fetch` con `Content-Type: application/x-www-form-urlencoded`. */
  if (evento.parameter && evento.parameter.action) return evento.parameter;

  return null;
}

/** El reparto por acción. Devuelve `null` si la acción no es de aquí. */
function despachaAlertas_(accion, datos) {
  switch (accion) {
    case 'listarAlertas':
      return listarAlertas_();
    case 'guardarAlerta':
      return guardarAlerta_(datos.alerta);
    case 'borrarAlerta':
      return borrarAlerta_(datos.id);
    case 'enviarAlertaAhora':
      return enviarAlertaAhora_(datos.id);
    default:
      return null;
  }
}

/**
 * El `doPost` entero, para las hojas que todavía no tienen ninguno.
 *
 * No se llama `doPost` a propósito: si este archivo declarase un `doPost` y el
 * proyecto ya tuviera el suyo, Apps Script se quedaría con **el último que
 * lee** y el resto de la hoja dejaría de funcionar sin avisar. Quien no tenga
 * `doPost` sólo tiene que crear uno de una línea que llame a esto.
 */
function doPostDeAlertas(e) {
  const respuesta = manejaAlertas(e);

  if (respuesta) return respuesta;

  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, error: 'Acción desconocida' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Comprobación desde el propio editor: dice si el archivo está bien pegado.
 *
 * Se ejecuta con el botón **Ejecutar** y escribe el resultado en el registro,
 * así se sabe si el problema está en el script o en el enganche del `doPost`
 * sin tener que probar desde la app.
 */
function comprobarAlertas() {
  const respuesta = manejaAlertas({
    postData: { contents: JSON.stringify({ action: 'listarAlertas' }) },
  });

  if (!respuesta) {
    Logger.log('MAL: manejaAlertas no ha reconocido la acción listarAlertas.');
    return 'MAL';
  }

  const texto = respuesta.getContent();

  Logger.log('Respuesta de listarAlertas: ' + texto);

  const leido = JSON.parse(texto);

  if (leido.ok === false) {
    Logger.log('MAL: ' + leido.error);
    return 'MAL';
  }

  const disparador = hayDisparador_();
  const correo = permisoDeCorreo_();

  /*
  | Antes esto decía BIEN sin mirar el correo, y ése es justo el caso que peor
  | se nota: listar y guardar no necesitan el permiso de MailApp, así que la
  | comprobación daba el visto bueno y el fallo no aparecía hasta que alguien
  | pulsaba «Enviar ahora».
  */
  Logger.log(
    !correo.ok
      ? 'A MEDIAS: ' + correo.error
      : !disparador
        ? 'A MEDIAS: el archivo responde, pero falta ejecutar ' +
            'instalarDisparadorDeAlertas.'
        : 'BIEN: el archivo responde, el disparador está puesto y el correo ' +
            'está autorizado (quedan ' + correo.cupo + ' envíos hoy).',
  );

  return disparador && correo.ok ? 'BIEN' : 'A MEDIAS';
}

/**
 * Aceptar el permiso de correo sin mandarle nada a nadie.
 *
 * Se ejecuta desde el editor cuando la app dice que faltan permisos: al tocar
 * MailApp, Google enseña la pantalla de consentimiento, y una vez aceptada
 * vale para el disparador y para la app. Si sale BIEN y la app sigue quejándose,
 * lo que falta es publicar una versión nueva de la implementación.
 */
function autorizarCorreo() {
  const correo = permisoDeCorreo_();

  Logger.log(
    correo.ok
      ? 'BIEN: el permiso de correo está aceptado. Quedan ' + correo.cupo +
          ' envíos hoy.'
      : 'MAL: ' + correo.error,
  );

  return correo.ok ? 'BIEN' : 'MAL';
}

/* ================================================================== */
/*  PESTAÑAS                                                           */
/* ================================================================== */

/**
 * El libro de las alertas.
 *
 * Se prueba primero el libro activo para que el archivo siga funcionando si
 * algún día se pega en un proyecto atado a una hoja; si no lo hay —el caso de
 * la casa—, se abre por identificador. El disparador horario tampoco tiene
 * libro activo, así que esto hace falta también para que las alarmas suenen
 * con la app cerrada.
 */
function libroDeAlertas_() {
  const activo = SpreadsheetApp.getActiveSpreadsheet();

  if (activo) return activo;

  return SpreadsheetApp.openById(LIBRO_ALERTAS_ID);
}

/**
 * Devuelve la pestaña, creándola con sus cabeceras si aún no existe.
 *
 * Las columnas de fecha se dejan en formato TEXTO a propósito: si no, la hoja
 * convierte los ISO en objetos Date con su propia zona y al releerlos la hora
 * aparece corrida.
 */
function hojaDe_(nombre, columnas) {
  const libro = libroDeAlertas_();

  let hoja = libro.getSheetByName(nombre);

  if (!hoja) {
    hoja = libro.insertSheet(nombre);

    hoja.getRange(1, 1, 1, columnas.length).setValues([columnas]);
    hoja.setFrozenRows(1);
    hoja.getRange(2, 1, hoja.getMaxRows() - 1, columnas.length)
      .setNumberFormat('@');

    return hoja;
  }

  /*
  | La pestaña ya existía, y puede tener menos columnas de las que este archivo
  | conoce: `AVISOS` se añadió cuando ya había hojas en marcha. Los datos no
  | sufren —`filasDe_` va por posición, no por nombre, y una columna de más se
  | lee vacía—, pero sin escribir la cabecera quien abra la hoja se encuentra
  | una columna sin nombre y no sabe qué es ni si puede tocarla.
  |
  | Se reescribe la fila entera y no sólo lo que falta: es la misma operación,
  | y de paso devuelve a su sitio un título que alguien haya cambiado a mano.
  */
  const cabecera = hoja.getRange(1, 1, 1, columnas.length).getValues()[0];

  const desajustada = columnas.some(function (titulo, posicion) {
    return String(cabecera[posicion] || '').trim() !== titulo;
  });

  if (desajustada) {
    hoja.getRange(1, 1, 1, columnas.length).setValues([columnas]);
  }

  return hoja;
}

function filasDe_(hoja, columnas) {
  const ultima = hoja.getLastRow();

  if (ultima < 2) return [];

  const valores = hoja
    .getRange(2, 1, ultima - 1, columnas.length)
    .getValues();

  return valores
    .map(function (fila, indice) {
      const registro = { _fila: indice + 2 };

      columnas.forEach(function (columna, posicion) {
        registro[columna] = fila[posicion];
      });

      return registro;
    })
    .filter(function (registro) {
      return String(registro[columnas[0]] || '').trim() !== '';
    });
}

/* ================================================================== */
/*  CONVERSIONES                                                       */
/* ================================================================== */

/** La celda puede venir como texto ISO o como Date si alguien la reformateó. */
function aIso_(valor) {
  if (!valor) return '';

  if (valor instanceof Date) return valor.toISOString();

  const texto = String(valor).trim();

  if (!texto) return '';

  const fecha = new Date(texto);

  return isNaN(fecha.getTime()) ? '' : fecha.toISOString();
}

function aLista_(valor) {
  return String(valor || '')
    .split(/[,;\s]+/)
    .map(function (parte) {
      return parte.trim().toLowerCase();
    })
    .filter(Boolean);
}

function aAdjuntos_(valor) {
  const texto = String(valor || '').trim();

  if (!texto) return [];

  try {
    const lista = JSON.parse(texto);

    return Array.isArray(lista) ? lista : [];
  } catch (error) {
    /* Una celda a medio editar a mano no debe tumbar el envío. */
    return [];
  }
}

/**
 * `0,60,1440` -> `[0, 60, 1440]`, ordenado y sin repetidos.
 *
 * La celda puede venir de la app —siempre bien escrita—, de una hoja vieja
 * —vacía, y entonces la alerta no lleva alarma— o de alguien editando a mano.
 * Lo que no se entiende se tira: una campanada de menos es un correo normal,
 * pero un `.ics` con basura dentro no lo abre ningún calendario.
 */
function aAvisos_(valor) {
  const texto = String(valor === 0 ? '0' : valor || '').trim();

  if (!texto) return [];

  const vistos = {};
  const limpios = [];

  texto.split(/[,;\s]+/).forEach(function (parte) {
    if (!parte) return;

    const minutos = Math.round(Number(parte));

    if (!isFinite(minutos) || minutos < 0) return;
    if (vistos[minutos]) return;

    vistos[minutos] = true;
    limpios.push(minutos);
  });

  return limpios.sort(function (a, b) {
    return a - b;
  });
}

/** Fila de la hoja -> objeto que entiende la app. */
function aAlerta_(fila) {
  return {
    id: String(fila.ID || ''),
    titulo: String(fila.TITULO || ''),
    mensaje: String(fila.MENSAJE || ''),
    destinatarios: aLista_(fila.DESTINATARIOS),
    adjuntos: aAdjuntos_(fila.ADJUNTOS),
    proximoEnvio: aIso_(fila.PROXIMO_ENVIO),
    repeticion: String(fila.REPETICION || 'una-vez'),
    intervaloDias: Number(fila.INTERVALO_DIAS) || 7,
    activa: String(fila.ACTIVA).toUpperCase() !== 'NO',
    creada: aIso_(fila.CREADA),
    ultimoEnvio: aIso_(fila.ULTIMO_ENVIO) || null,
    envios: Number(fila.ENVIOS) || 0,
    avisos: aAvisos_(fila.AVISOS),
    diasAntesDelPartido:
      fila.DIAS_PARTIDO === "" || fila.DIAS_PARTIDO === undefined
        ? undefined
        : Math.max(0, Number(fila.DIAS_PARTIDO) || 0),
    _fila: fila._fila,
  };
}

/** Objeto de la app -> fila de la hoja, en el orden de `COLUMNAS_ALERTAS`. */
function aFila_(alerta) {
  return [
    alerta.id,
    alerta.titulo || '',
    alerta.mensaje || '',
    (alerta.destinatarios || []).join(', '),
    JSON.stringify(alerta.adjuntos || []),
    alerta.proximoEnvio || '',
    alerta.repeticion || 'una-vez',
    String(alerta.intervaloDias || 7),
    alerta.activa === false ? 'NO' : 'SI',
    alerta.creada || new Date().toISOString(),
    alerta.ultimoEnvio || '',
    String(alerta.envios || 0),
    aAvisos_((alerta.avisos || []).join(',')).join(','),
    alerta.diasAntesDelPartido === undefined || alerta.diasAntesDelPartido === null
      ? ''
      : String(Math.max(0, Number(alerta.diasAntesDelPartido) || 0)),
  ];
}

/* ================================================================== */
/*  ACCIONES                                                           */
/* ================================================================== */

function listarAlertas_() {
  const hoja = hojaDe_(HOJA_ALERTAS, COLUMNAS_ALERTAS);

  const alertas = filasDe_(hoja, COLUMNAS_ALERTAS).map(aAlerta_);

  alertas.forEach(function (alerta) {
    delete alerta._fila;
  });

  return {
    ok: true,
    alertas: alertas,
    agenda: leeAgenda_(),
    disparador: hayDisparador_(),
  };
}

/**
 * ¿Está puesto el disparador que despierta al script?
 *
 * Es la mitad del montaje que **no se nota que falta**: con el archivo pegado y
 * el `doPost` enganchado, la pantalla guarda, lista y hasta manda un «enviar
 * ahora» sin una sola queja, pero sin disparador nadie repasa el calendario y
 * las alarmas programadas no suenan jamás. Se dice en cada lectura para que la
 * app pueda avisar en vez de aparentar que todo va bien.
 *
 * Devuelve `null` —«no se sabe»— si no hay permiso para mirar los
 * disparadores: eso no es motivo para tumbar la lista de tareas.
 */
/**
 * ¿Está aceptado el permiso de enviar correo?
 *
 * La hoja se puede leer y escribir sin él, así que todo aparenta ir bien hasta
 * que alguien pulsa «Enviar ahora» y Google contesta «You do not have
 * permission to call MailApp.sendEmail». Preguntar por el cupo revienta igual
 * que un envío, pero sin mandarle nada a nadie.
 */
function permisoDeCorreo_() {
  try {
    return { ok: true, cupo: MailApp.getRemainingDailyQuota() };
  } catch (error) {
    return {
      ok: false,
      cupo: 0,
      error:
        AVISO_SIN_PERMISO_DE_CORREO +
        ' (' + String((error && error.message) || error) + ')',
    };
  }
}

function hayDisparador_() {
  try {
    return ScriptApp.getProjectTriggers().some(function (uno) {
      return uno.getHandlerFunction() === 'revisarAlertas';
    });
  } catch (error) {
    return null;
  }
}

function guardarAlerta_(alerta) {
  if (!alerta || !alerta.id) {
    return { ok: false, error: 'La alerta no trae identificador' };
  }

  const hoja = hojaDe_(HOJA_ALERTAS, COLUMNAS_ALERTAS);

  const existentes = filasDe_(hoja, COLUMNAS_ALERTAS).map(aAlerta_);

  const previa = existentes.filter(function (candidata) {
    return candidata.id === alerta.id;
  })[0];

  const fila = aFila_(alerta);

  if (previa) {
    /*
    | La hoja manda sobre el historial y sobre lo ya cumplido.
    |
    | La pantalla guarda la alerta ENTERA con la copia que leyó al abrirse. Si
    | entre medias ha pasado el disparador —manda el aviso, suma un envío y
    | adelanta PROXIMO_ENVIO—, escribir esa copia tal cual borra el envío y
    | devuelve la fecha al pasado: el repaso siguiente vuelve a mandar el mismo
    | correo. Silenciar una tarea, o corregirle una coma, no puede hacer que
    | llegue dos veces.
    |
    | ENVIOS y ULTIMO_ENVIO no se editan en ninguna pantalla, así que son
    | siempre de la hoja. De PROXIMO_ENVIO sólo se rechaza lo que ya está
    | cumplido —una fecha anterior al último envío—, porque adelantar la
    | próxima alarma sí es algo que se hace a mano. Para repetir un aviso ya
    | mandado está el botón de «enviar ahora».
    */
    fila[COLUMNAS_ALERTAS.indexOf('ULTIMO_ENVIO')] = previa.ultimoEnvio || '';
    fila[COLUMNAS_ALERTAS.indexOf('ENVIOS')] = String(previa.envios || 0);

    const entrante = new Date(alerta.proximoEnvio || 0);
    const ultimo = previa.ultimoEnvio ? new Date(previa.ultimoEnvio) : null;

    const caducada =
      ultimo &&
      !isNaN(ultimo.getTime()) &&
      !isNaN(entrante.getTime()) &&
      entrante <= ultimo;

    if (caducada) {
      fila[COLUMNAS_ALERTAS.indexOf('PROXIMO_ENVIO')] = previa.proximoEnvio || '';
    }

    hoja.getRange(previa._fila, 1, 1, COLUMNAS_ALERTAS.length)
      .setValues([fila]);
  } else {
    hoja.appendRow(fila);

    /* `appendRow` no hereda el formato de texto de las filas de arriba. */
    hoja.getRange(hoja.getLastRow(), 1, 1, COLUMNAS_ALERTAS.length)
      .setNumberFormat('@');
  }

  /*
  | La agenda aprende al guardar, no solo al enviar: así la dirección que
  | acabas de escribir ya se ofrece en la siguiente tarea aunque el aviso sea
  | para dentro de un mes.
  */
  aprendeCorreos_(alerta.destinatarios, 0);

  return { ok: true, alerta: alerta, agenda: leeAgenda_() };
}

function borrarAlerta_(id) {
  const hoja = hojaDe_(HOJA_ALERTAS, COLUMNAS_ALERTAS);

  const alertas = filasDe_(hoja, COLUMNAS_ALERTAS).map(aAlerta_);

  const objetivo = alertas.filter(function (alerta) {
    return alerta.id === id;
  })[0];

  if (!objetivo) return { ok: false, error: 'Esa alerta ya no está' };

  hoja.deleteRow(objetivo._fila);

  return { ok: true, id: id };
}

function enviarAlertaAhora_(id) {
  const hoja = hojaDe_(HOJA_ALERTAS, COLUMNAS_ALERTAS);

  const alertas = filasDe_(hoja, COLUMNAS_ALERTAS).map(aAlerta_);

  const alerta = alertas.filter(function (candidata) {
    return candidata.id === id;
  })[0];

  if (!alerta) return { ok: false, error: 'Esa alerta ya no está' };

  const resultado = enviaCorreo_(alerta);

  if (!resultado.ok) return resultado;

  /*
  | Se apunta el envío, pero NO se toca PROXIMO_ENVIO: "enviar ahora" es una
  | prueba o un aviso suelto, y adelantar el calendario por probarlo sería
  | justo lo contrario de lo que espera quien pulsa el botón.
  */
  anotaEnvio_(hoja, alerta, null);

  return { ok: true, enviados: resultado.enviados };
}

/* ================================================================== */
/*  ENVÍO                                                              */
/* ================================================================== */

function escapaHtml_(texto) {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function familiaDe_(adjunto) {
  const tipo = String(adjunto.tipo || '').toLowerCase();

  if (tipo.indexOf('image/') === 0) return 'foto';
  if (tipo.indexOf('video/') === 0) return 'video';
  if (tipo.indexOf('audio/') === 0) return 'audio';

  return 'documento';
}

/**
 * El cuerpo del correo.
 *
 * Los adjuntos van como ENLACE, nunca pegados: Gmail corta en 25 MB y casi
 * cualquier vídeo de entrenamiento lo pasa. Las fotos, además, se muestran
 * incrustadas —la URL del bucket es pública—, así que se ven sin salir de la
 * bandeja aunque el fichero pese.
 */
function cuerpoHtml_(alerta) {
  const partes = [];

  partes.push(
    '<div style="font-family:Helvetica,Arial,sans-serif;max-width:640px;' +
      'margin:0 auto;padding:24px;color:#111">',
  );

  partes.push(
    '<p style="margin:0 0 4px;font-size:11px;letter-spacing:.14em;' +
      'text-transform:uppercase;color:#8a6d3b">RMCF Castilla</p>',
  );

  partes.push(
    '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25">' +
      escapaHtml_(alerta.titulo) +
      '</h1>',
  );

  if (alerta.mensaje) {
    partes.push(
      '<div style="font-size:15px;line-height:1.6;white-space:pre-wrap">' +
        escapaHtml_(alerta.mensaje) +
        '</div>',
    );
  }

  const adjuntos = alerta.adjuntos || [];

  if (adjuntos.length) {
    partes.push(
      '<hr style="margin:24px 0;border:0;border-top:1px solid #e2e2e2">',
    );

    adjuntos.forEach(function (adjunto) {
      const familia = familiaDe_(adjunto);
      const url = escapaHtml_(adjunto.url);
      const nombre = escapaHtml_(adjunto.nombre);

      if (familia === 'foto') {
        partes.push(
          '<p style="margin:0 0 12px"><img src="' +
            url +
            '" alt="' +
            nombre +
            '" style="max-width:100%;border-radius:10px"></p>',
        );
      }

      const etiqueta =
        familia === 'video'
          ? '▶ Ver el vídeo'
          : familia === 'audio'
            ? '♫ Escuchar'
            : familia === 'foto'
              ? '↓ Descargar la foto'
              : '↓ Abrir el documento';

      partes.push(
        '<p style="margin:0 0 10px;font-size:14px">' +
          '<a href="' +
          url +
          '" style="color:#8a6d3b;font-weight:600;text-decoration:none">' +
          etiqueta +
          '</a> <span style="color:#777">· ' +
          nombre +
          '</span></p>',
      );
    });
  }

  /*
  | La invitación a poner la alarma en el móvil.
  |
  | El adjunto solo sirve si alguien lo abre, y un `.ics` suelto al pie de un
  | correo no dice nada por sí mismo: aquí se cuenta con palabras qué es y qué
  | va a sonar.
  */
  if (aAvisos_((alerta.avisos || []).join(',')).length) {
    partes.push(
      '<p style="margin:26px 0 0;border-radius:14px;background:#f7f3ec;' +
        'padding:14px 16px;font-size:13px;line-height:1.5;color:#5b4a2f">' +
        '<b>Ponte la alarma:</b> este correo lleva la cita adjunta. ' +
        'Ábrela y añádela al calendario, y el móvil avisa ' +
        escapaHtml_(describeAvisos_(alerta)) +
        '.</p>',
    );
  }

  partes.push(
    '<p style="margin:28px 0 0;font-size:12px;color:#999">' +
      'Aviso automático de la plataforma del Real Madrid CF Castilla.</p>',
  );

  partes.push('</div>');

  return partes.join('');
}

/* ================================================================== */
/*  LA CITA DEL CALENDARIO                                             */
/* ================================================================== */

/*
| Por qué el correo lleva un `.ics` adjunto.
|
| Un correo no despierta a nadie: entra en la bandeja sin hacer ruido y se lee
| cuando alguien mira. Lo que sí suena en el bolsillo es el calendario del
| teléfono, así que el aviso viaja además como cita: quien la acepta —un toque
| en «Añadir al calendario»— tiene la alarma en el móvil, con sus campanadas y
| con la serie entera si la tarea se repite.
|
| No hace falta ningún permiso nuevo: `MailApp.sendEmail` ya admite adjuntos y
| `Utilities.newBlob` no pide nada. Con el historial de esta hoja —donde cada
| permiso nuevo es una lista escrita a mano en el manifiesto y una tarde
| perdida— eso no es un detalle menor, es la razón de haber elegido este camino
| y no `CalendarApp`.
|
| **Un aviso «el día antes» no puede sonar en la primera vez de una tarea de
| una sola vez**: el correo sale a la hora, y para entonces ese momento ya
| pasó. En las que se repiten sí vale, porque la cita lleva la serie completa y
| el calendario avisa de las siguientes. El formulario lo dice en pantalla.
*/

/** Cuánto dura la cita en el calendario ajeno. Es un recordatorio, no un acto. */
const DURACION_CITA_MINUTOS = 30;

/** `2026-08-29T07:00:00.000Z` -> `20260829T070000Z`. */
function fechaIcs_(fecha) {
  return fecha
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
}

/**
 * Los caracteres que en un `.ics` significan otra cosa.
 *
 * La coma y el punto y coma separan valores, y una línea partida a lo bruto
 * rompe el archivo entero: el calendario no enseña la cita a medias, no la
 * enseña. Por eso van escapados y no simplemente quitados.
 */
function escapaIcs_(texto) {
  return String(texto || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;') 
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Parte las líneas largas como manda el formato (máximo 75, continúa con un
 * espacio delante).
 *
 * Un mensaje de tres líneas se va de largo enseguida, y hay calendarios que
 * con una línea sin plegar descartan la cita sin decir nada.
 */
function plegaIcs_(linea) {
  const texto = String(linea);

  if (texto.length <= 72) return texto;

  const trozos = [];

  let resto = texto;
  let primero = true;

  while (resto.length > 72) {
    let corte = primero ? 72 : 71;

    /* Nunca por la mitad de un emoji: son dos unidades y sueltas no valen. */
    const anterior = resto.charCodeAt(corte - 1);

    if (anterior >= 0xd800 && anterior <= 0xdbff) corte -= 1;

    trozos.push((primero ? '' : ' ') + resto.slice(0, corte));

    resto = resto.slice(corte);
    primero = false;
  }

  trozos.push(' ' + resto);

  return trozos.join('\r\n');
}

/** Minutos de antelación -> `TRIGGER` del formato: `-PT30M`, `-P1D`, `PT0S`. */
function anticipacionIcs_(minutos) {
  if (!minutos) return 'PT0S';

  if (minutos % 1440 === 0) return '-P' + minutos / 1440 + 'D';

  if (minutos % 60 === 0) return '-PT' + minutos / 60 + 'H';

  return '-PT' + minutos + 'M';
}

/** La repetición de la app -> `RRULE`. Vacío cuando es de una sola vez. */
function repeticionIcs_(alerta) {
  switch (alerta.repeticion) {
    case 'diaria':
      return 'FREQ=DAILY';
    case 'semanal':
      return 'FREQ=WEEKLY';
    case 'mensual':
      return 'FREQ=MONTHLY';
    case 'personalizada':
      return 'FREQ=DAILY;INTERVAL=' + Math.max(1, alerta.intervaloDias || 1);
    default:
      return '';
  }
}

/**
 * La cita entera. Devuelve `''` cuando la alerta no lleva ninguna campanada:
 * entonces el correo sale pelado, como antes de que existiera este campo.
 */
function citaIcs_(alerta) {
  const avisos = aAvisos_((alerta.avisos || []).join(','));

  if (!avisos.length) return '';

  const inicio = new Date(alerta.proximoEnvio);

  if (isNaN(inicio.getTime())) return '';

  const fin = new Date(inicio.getTime() + DURACION_CITA_MINUTOS * 60000);

  const titulo = alerta.titulo || 'Aviso RMCF Castilla';

  /* El cuerpo del aviso y, debajo, los enlaces: la cita tiene que valerse sola. */
  const descripcion = [alerta.mensaje || ''];

  (alerta.adjuntos || []).forEach(function (adjunto) {
    descripcion.push((adjunto.nombre || 'Archivo') + ': ' + adjunto.url);
  });

  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RMCF Castilla//Alertas//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    /*
    | El identificador es el de la alerta, siempre el mismo. Así el segundo
    | correo de una tarea que se repite ACTUALIZA la cita que ya está en el
    | calendario en vez de dejar otra encima; `SEQUENCE` con el número de
    | envíos es lo que le dice al calendario cuál de las dos es la buena.
    */
    'UID:' + escapaIcs_(alerta.id || 'ALE') + '@rmcf-castilla',
    'SEQUENCE:' + (Number(alerta.envios) || 0),
    'DTSTAMP:' + fechaIcs_(new Date()),
    'DTSTART:' + fechaIcs_(inicio),
    'DTEND:' + fechaIcs_(fin),
    'SUMMARY:' + escapaIcs_(titulo),
    'STATUS:CONFIRMED',
    /* Un recordatorio no ocupa la agenda: nadie está reunido por esto. */
    'TRANSP:TRANSPARENT',
  ];

  const repeticion = repeticionIcs_(alerta);

  if (repeticion) lineas.push('RRULE:' + repeticion);

  const texto = descripcion
    .filter(Boolean)
    .join('\n')
    .trim();

  if (texto) lineas.push('DESCRIPTION:' + escapaIcs_(texto));

  avisos.forEach(function (minutos) {
    lineas.push('BEGIN:VALARM');
    lineas.push('ACTION:DISPLAY');
    lineas.push('TRIGGER:' + anticipacionIcs_(minutos));
    lineas.push('DESCRIPTION:' + escapaIcs_(titulo));
    lineas.push('END:VALARM');
  });

  lineas.push('END:VEVENT');
  lineas.push('END:VCALENDAR');

  /* El formato exige fin de línea de Windows; con `\n` a secas hay lectores
     que se atragantan. */
  return lineas.map(plegaIcs_).join('\r\n') + '\r\n';
}

/** Misma tabla que `describeAviso` en `lib/alertas/modelo.ts`. */
function describeAviso_(minutos) {
  if (!minutos) return 'a la hora';

  if (minutos < 60) return minutos + ' min antes';

  if (minutos % 1440 === 0) {
    const dias = minutos / 1440;

    return dias === 1 ? 'el día antes' : dias + ' días antes';
  }

  const horas = Math.round(minutos / 60);

  return horas === 1 ? '1 hora antes' : horas + ' horas antes';
}

/** "a la hora y el día antes", para contarlo dentro del correo. */
function describeAvisos_(alerta) {
  const avisos = aAvisos_((alerta.avisos || []).join(',')).map(describeAviso_);

  if (avisos.length < 2) return avisos.join('');

  return avisos.slice(0, -1).join(', ') + ' y ' + avisos[avisos.length - 1];
}

/** Nombre del adjunto: el título de la tarea, sin lo que moleste a un fichero. */
function nombreIcs_(alerta) {
  const limpio = String(alerta.titulo || '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .trim()
    .slice(0, 60);

  return (limpio || 'aviso') + '.ics';
}

function enviaCorreo_(alerta) {
  const destinatarios = (alerta.destinatarios || []).filter(Boolean);

  if (!destinatarios.length) {
    return { ok: false, error: 'La alerta no tiene destinatarios' };
  }

  /*
  | Gmail gratuito da 100 destinatarios al día y Workspace 1.500. Si no queda
  | cupo hay que decirlo, no fallar en silencio: la alarma se reintentará en la
  | siguiente pasada del disparador.
  |
  | La misma pregunta sirve de aviso de permisos: sin el consentimiento de
  | MailApp, el cupo ya revienta aquí, antes de intentar el envío, y así el
  | motivo se cuenta con palabras en vez de con el error de Google.
  */
  const correo = permisoDeCorreo_();

  if (!correo.ok) {
    return { ok: false, error: correo.error };
  }

  if (correo.cupo < destinatarios.length) {
    return { ok: false, error: 'Se ha agotado el cupo diario de correos' };
  }

  /*
  | Todo el mundo en copia oculta.
  |
  | Una tarea con aviso suele ir a varias personas, y en `to` cada una se
  | llevaba las direcciones de las demás. Los destinatarios pasan a `bcc` y en
  | `to` va la cuenta que manda: un correo sin `to` lo tratan peor los filtros,
  | y así queda copia en el buzón del club. `getEffectiveUser` es quien ejecuta
  | el script, que con la implementación «ejecutar como: yo» es la cuenta del
  | club.
  */
  const mensaje = {
    to: Session.getEffectiveUser().getEmail(),
    bcc: destinatarios.join(','),
    subject: alerta.titulo || 'Aviso RMCF Castilla',
    htmlBody: cuerpoHtml_(alerta),
    name: NOMBRE_REMITENTE,
  };

  /*
  | La cita va como adjunto de verdad y no como enlace: así Gmail enseña el
  | botón de «Añadir al calendario» dentro del propio correo y en el móvil se
  | acepta de un toque. `method=PUBLISH` en el tipo de contenido es lo que
  | hace que lo reconozca como calendario y no como un fichero cualquiera.
  */
  const cita = citaIcs_(alerta);

  if (cita) {
    mensaje.attachments = [
      Utilities.newBlob(
        cita,
        'text/calendar; charset=UTF-8; method=PUBLISH',
        nombreIcs_(alerta),
      ),
    ];
  }

  try {
    MailApp.sendEmail(mensaje);
  } catch (error) {
    const motivo = String((error && error.message) || error);

    if (/permission|authoriz|autoriza/i.test(motivo)) {
      return { ok: false, error: AVISO_SIN_PERMISO_DE_CORREO + ' (' + motivo + ')' };
    }

    return { ok: false, error: 'No se ha podido enviar: ' + motivo };
  }

  aprendeCorreos_(destinatarios, 1);

  return { ok: true, enviados: destinatarios.length };
}

/** Escribe en la fila el envío recién hecho y, si toca, la próxima fecha. */
function anotaEnvio_(hoja, alerta, proximoEnvio) {
  const ahora = new Date().toISOString();

  const columnaUltimo = COLUMNAS_ALERTAS.indexOf('ULTIMO_ENVIO') + 1;
  const columnaEnvios = COLUMNAS_ALERTAS.indexOf('ENVIOS') + 1;
  const columnaProximo = COLUMNAS_ALERTAS.indexOf('PROXIMO_ENVIO') + 1;
  const columnaActiva = COLUMNAS_ALERTAS.indexOf('ACTIVA') + 1;

  hoja.getRange(alerta._fila, columnaUltimo).setValue(ahora);
  hoja.getRange(alerta._fila, columnaEnvios).setValue(String(alerta.envios + 1));

  if (proximoEnvio) {
    hoja.getRange(alerta._fila, columnaProximo).setValue(proximoEnvio);
  } else if (proximoEnvio === '') {
    /* Una alerta de una sola vez ya ha cumplido: se apaga sola. */
    hoja.getRange(alerta._fila, columnaActiva).setValue('NO');
  }
}

/** Correo automático apagado: se adelanta PROXIMO_ENVIO sin mandar ni contar el envío. */
function saltaEnvio_(hoja, alerta, toca, ahora) {
  let proximo = siguienteEnvio_(alerta, toca);

  while (proximo && proximo <= ahora) {
    proximo = siguienteEnvio_(alerta, proximo);
  }

  if (proximo) {
    hoja.getRange(alerta._fila, COLUMNAS_ALERTAS.indexOf('PROXIMO_ENVIO') + 1).setValue(proximo.toISOString());
  } else {
    hoja.getRange(alerta._fila, COLUMNAS_ALERTAS.indexOf('ACTIVA') + 1).setValue('NO');
  }

  console.log('[alertas] ' + alerta.id + ': correo automático apagado en Ajustes, no se manda');
}

/* ================================================================== */
/*  CALENDARIO                                                         */
/* ================================================================== */

/** Misma cuenta que `siguienteEnvio` en `lib/alertas/modelo.ts`. */
function siguienteEnvio_(alerta, desde) {
  const fecha = new Date(desde.getTime());

  switch (alerta.repeticion) {
    case 'diaria':
      fecha.setDate(fecha.getDate() + 1);
      return fecha;
    case 'semanal':
      fecha.setDate(fecha.getDate() + 7);
      return fecha;
    case 'mensual':
      fecha.setMonth(fecha.getMonth() + 1);
      return fecha;
    case 'personalizada':
      fecha.setDate(fecha.getDate() + Math.max(1, alerta.intervaloDias));
      return fecha;
    default:
      return null;
  }
}

/**
 * El disparador. Manda lo que ya toca y reprograma lo que se repite.
 *
 * Lo llama un disparador horario cada 15 minutos; también se puede ejecutar a
 * mano desde el editor para probar.
 */
function revisarAlertas() {
  /*
  | Un candado antes de mirar nada.
  |
  | El disparador de los 15 minutos y una ejecución a mano desde el editor
  | pueden solaparse, y las dos leerían la misma fila todavía sin marcar: el
  | mismo aviso saldría dos veces. Si el candado está cogido no se espera ni se
  | reintenta —lo que quede pendiente lo recoge la pasada siguiente—, porque un
  | correo repetido molesta más que un aviso quince minutos tarde.
  */
  const candado = LockService.getScriptLock();

  if (!candado.tryLock(30 * 1000)) return 0;

  try {
    return repasaAlertas_();
  } finally {
    candado.releaseLock();
  }
}

/** El repaso en sí, ya con el candado cogido. */
function repasaAlertas_() {
  const hoja = hojaDe_(HOJA_ALERTAS, COLUMNAS_ALERTAS);

  const alertas = filasDe_(hoja, COLUMNAS_ALERTAS).map(aAlerta_);

  const ahora = new Date();

  let enviadas = 0;

  /* 25/12/2026: se pregunta una vez por repaso, y sólo si a alguna le toca. */
  let preguntado = false;
  let permitido = null;

  alertas.forEach(function (alerta) {
    if (!alerta.activa || !alerta.proximoEnvio) return;

    const toca = new Date(alerta.proximoEnvio);

    if (isNaN(toca.getTime()) || toca > ahora) return;

    if (!preguntado) {
      permitido = correoAutomaticoPermitido_();
      preguntado = true;
    }

    /* La web no contesta (red, 503…): no se toca ninguna fila; se reintenta en la siguiente pasada. */
    if (permitido === null) return;

    if (permitido === false) {
      /*
      | Apagado en Ajustes: este envío se salta, pero el calendario sigue. Así,
      | al encenderlo, no salen de golpe todos los avisos atrasados, y una alerta
      | de una sola vez no se queda preguntando a la web cada 15 minutos.
      */
      saltaEnvio_(hoja, alerta, toca, ahora);
      return;
    }

    const resultado = enviaCorreo_(alerta);

    if (!resultado.ok) {
      /* Se deja la fecha como estaba: lo reintenta la siguiente pasada. */
      console.error('[alertas] ' + alerta.id + ': ' + resultado.error);
      return;
    }

    enviadas += 1;

    let proximo = siguienteEnvio_(alerta, toca);

    /*
    | Si el script ha estado parado varios días, `proximo` puede seguir en el
    | pasado. Se adelanta hasta pasar de hoy en lugar de mandar un correo por
    | cada hueco: nadie quiere doce avisos de golpe al volver de vacaciones.
    */
    while (proximo && proximo <= ahora) {
      proximo = siguienteEnvio_(alerta, proximo);
    }

    anotaEnvio_(hoja, alerta, proximo ? proximo.toISOString() : '');
  });

  return enviadas;
}

/**
 * Deja instalado el disparador de 15 minutos. Ejecutar UNA vez desde el editor.
 *
 * Borra antes el que hubiera para no acabar con dos disparadores mandando el
 * mismo aviso por duplicado.
 */
function instalarDisparadorDeAlertas() {
  ScriptApp.getProjectTriggers().forEach(function (disparador) {
    if (disparador.getHandlerFunction() === 'revisarAlertas') {
      ScriptApp.deleteTrigger(disparador);
    }
  });

  ScriptApp.newTrigger('revisarAlertas')
    .timeBased()
    .everyMinutes(15)
    .create();

  return 'Disparador instalado: revisarAlertas cada 15 minutos.';
}

/* ================================================================== */
/*  AGENDA — LO QUE LA APP APRENDE                                     */
/* ================================================================== */

function leeAgenda_() {
  const hoja = hojaDe_(HOJA_AGENDA, COLUMNAS_AGENDA);

  const contactos = filasDe_(hoja, COLUMNAS_AGENDA).map(function (fila) {
    return {
      email: String(fila.EMAIL || '').toLowerCase(),
      nombre: String(fila.NOMBRE || ''),
      usos: Number(fila.USOS) || 0,
      ultimoUso: aIso_(fila.ULTIMO_USO),
    };
  });

  /* Primero los más usados; a igualdad, el más reciente. */
  contactos.sort(function (a, b) {
    if (b.usos !== a.usos) return b.usos - a.usos;

    return String(b.ultimoUso).localeCompare(String(a.ultimoUso));
  });

  return contactos;
}

/**
 * Apunta las direcciones usadas para poder ofrecerlas en la siguiente tarea.
 *
 * `incremento` es 0 al guardar (solo queremos que la dirección exista) y 1 al
 * enviar de verdad, que es lo que la sube en el ranking.
 */
function aprendeCorreos_(destinatarios, incremento) {
  const lista = (destinatarios || [])
    .map(function (email) {
      return String(email || '').trim().toLowerCase();
    })
    .filter(Boolean);

  if (!lista.length) return;

  const hoja = hojaDe_(HOJA_AGENDA, COLUMNAS_AGENDA);

  const existentes = filasDe_(hoja, COLUMNAS_AGENDA);

  const porEmail = {};

  existentes.forEach(function (fila) {
    porEmail[String(fila.EMAIL || '').toLowerCase()] = fila;
  });

  const ahora = new Date().toISOString();

  const columnaUsos = COLUMNAS_AGENDA.indexOf('USOS') + 1;
  const columnaUltimo = COLUMNAS_AGENDA.indexOf('ULTIMO_USO') + 1;

  lista.forEach(function (email) {
    const fila = porEmail[email];

    if (fila) {
      if (incremento > 0) {
        const usos = (Number(fila.USOS) || 0) + incremento;

        hoja.getRange(fila._fila, columnaUsos).setValue(String(usos));
        hoja.getRange(fila._fila, columnaUltimo).setValue(ahora);
      }

      return;
    }

    hoja.appendRow([email, '', String(incremento), ahora]);

    hoja.getRange(hoja.getLastRow(), 1, 1, COLUMNAS_AGENDA.length)
      .setNumberFormat('@');

    /* Que las siguientes direcciones del mismo lote no la den de alta otra vez. */
    porEmail[email] = { _fila: hoja.getLastRow(), EMAIL: email, USOS: incremento };
  });
}
