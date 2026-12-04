/**
 * SUBIR LOS VÍDEOS DEL CODING AL CANAL DEL CLUB.
 *
 * Un vídeo unificado se descarga al ordenador del analista, pero el sitio
 * donde acaba —el móvil del jugador, el grupo del cuerpo técnico, la sala—
 * casi siempre es un enlace. Aquí se sube al canal de YouTube de la cuenta que
 * se configure, **en oculto** por defecto: cualquiera con el enlace lo ve, y
 * nadie lo encuentra buscando. Un análisis individual no puede salir en el
 * canal público del club, y un vídeo privado no se lo puede ver el jugador.
 *
 * **Esto es sólo de servidor**: usa `docStore`, que va con la clave de
 * servicio de Supabase. Lo que toca el navegador está en
 * `lib/coding/youtube-cliente.ts`.
 *
 * Tres decisiones que valen para todo el módulo:
 *
 * 1. **Los bytes no pasan por aquí.** El servidor sólo pide la sesión de
 *    subida y devuelve su URL; los gigas van del navegador a Google
 *    directamente. Es lo mismo que ya obliga a montar el vídeo en el
 *    navegador: con la app desplegada, el cuerpo de una petición no llega a
 *    4,5 MB y una función se corta a los 300 s. Ver `coding/navegador.ts`.
 * 2. **El `refresh_token` no sale de aquí.** Vive en `app_documents` bajo una
 *    clave `secreto:` —que `/api/docs` no sirve— y el navegador nunca ve ni
 *    él ni el `access_token`: la URL de subida que se le entrega ya viene
 *    autorizada por Google y caduca sola.
 * 3. **Sin credenciales, la pantalla lo dice.** `YOUTUBE_CLIENT_ID` y
 *    `YOUTUBE_CLIENT_SECRET` los da la consola de Google, y hasta que estén
 *    el panel explica qué falta en vez de fallar al pulsar.
 */

import { readDoc, writeDoc } from "@/lib/docStore";
import { urlPublica } from "@/lib/origen";
import {
  PLANTILLA_DESCRIPCION,
  PLANTILLA_TITULO,
} from "@/lib/coding/youtube-plantillas";

/* ------------------------------------------------------------------ */
/*  LO QUE SE GUARDA                                                   */
/* ------------------------------------------------------------------ */

/**
 * La clave lleva `secreto:` a propósito.
 *
 * `/api/docs` sirve cualquier documento por su clave al primero que la pida
 * desde el navegador. Guardar aquí el `refresh_token` con una clave normal
 * —`coding:youtube`— sería publicarlo. El prefijo está vetado en esa ruta.
 */
export const CLAVE_YOUTUBE = "secreto:youtube";

/** Quién puede ver el vídeo recién subido. */
export type PrivacidadYoutube = "unlisted" | "private" | "public";

export type AjustesYoutube = {
  /** Lo único que no se enseña nunca al navegador. */
  refreshToken: string;
  canalId: string;
  canalTitulo: string;
  /** Por defecto **oculto**: con enlace se ve, buscando no aparece. */
  privacidad: PrivacidadYoutube;
  /** La lista de reproducción donde cae el vídeo, o vacío para ninguna. */
  listaId: string;
  listaNombre: string;
  /** Subir al terminar cada montaje sin tener que pedirlo. */
  subeSiempre: boolean;
  /** Cómo se llama el vídeo en el canal, con los huecos de `youtube-plantillas`. */
  tituloPlantilla: string;
  /** Lo que va debajo del vídeo, con esos mismos huecos. */
  descripcionPlantilla: string;
  /** Enseñar nombre y descripción antes de subir, para poder retocarlos. */
  preguntaAntes: boolean;
  /** Cuándo se conectó la cuenta, para poder decirlo en la pantalla. */
  conectadoEn: string;
};

/** Lo que sí puede ver el navegador: todo menos el `refresh_token`. */
export type EstadoYoutube = {
  /** Hay `YOUTUBE_CLIENT_ID` y `YOUTUBE_CLIENT_SECRET` en el entorno. */
  configurado: boolean;
  conectado: boolean;
  canalTitulo: string;
  privacidad: PrivacidadYoutube;
  listaId: string;
  listaNombre: string;
  subeSiempre: boolean;
  tituloPlantilla: string;
  descripcionPlantilla: string;
  preguntaAntes: boolean;
  conectadoEn: string;
  /** Las listas del canal, para poder elegir. Vacío si no se han podido leer. */
  listas: { id: string; nombre: string; cuenta: number }[];
  /** Qué ha fallado al leer el canal, si es que ha fallado. */
  aviso?: string;
  /**
   * Los permisos de YouTube que el token conectado NO tiene (04/12/2026).
   * Sin `.../auth/youtube` se sube pero no se pueden crear listas ni meter el
   * vídeo en una: hay que volver a conectar la cuenta.
   */
  faltanPermisos?: string[];
};

const POR_DEFECTO: AjustesYoutube = {
  refreshToken: "",
  canalId: "",
  canalTitulo: "",
  privacidad: "unlisted",
  listaId: "",
  listaNombre: "",
  subeSiempre: true,
  tituloPlantilla: PLANTILLA_TITULO,
  descripcionPlantilla: PLANTILLA_DESCRIPCION,
  preguntaAntes: true,
  conectadoEn: "",
};

/** Lo guardado, con los huecos rellenos: un documento viejo no puede romper nada. */
export async function leeAjustes(): Promise<AjustesYoutube> {
  const { data } = await readDoc<Partial<AjustesYoutube>>(CLAVE_YOUTUBE);

  if (!data || typeof data !== "object") return POR_DEFECTO;

  return {
    refreshToken: String(data.refreshToken ?? ""),
    canalId: String(data.canalId ?? ""),
    canalTitulo: String(data.canalTitulo ?? ""),
    privacidad: esPrivacidad(data.privacidad) ? data.privacidad : "unlisted",
    listaId: String(data.listaId ?? ""),
    listaNombre: String(data.listaNombre ?? ""),
    subeSiempre: data.subeSiempre !== false,
    /*
    | Un documento guardado antes de que esto existiera no trae plantilla, y
    | una plantilla vacía es un vídeo sin título en el canal. Vale igual para
    | la que alguien ha borrado entera desde el panel: se vuelve a la de casa.
    */
    tituloPlantilla: String(data.tituloPlantilla ?? "").trim() || PLANTILLA_TITULO,
    descripcionPlantilla:
      typeof data.descripcionPlantilla === "string"
        ? data.descripcionPlantilla
        : PLANTILLA_DESCRIPCION,
    preguntaAntes: data.preguntaAntes !== false,
    conectadoEn: String(data.conectadoEn ?? ""),
  };
}

export async function guardaAjustes(ajustes: AjustesYoutube) {
  await writeDoc(CLAVE_YOUTUBE, "coding", ajustes);
}

export function esPrivacidad(valor: unknown): valor is PrivacidadYoutube {
  return valor === "unlisted" || valor === "private" || valor === "public";
}

/* ------------------------------------------------------------------ */
/*  LAS CREDENCIALES                                                   */
/* ------------------------------------------------------------------ */

/**
 * Los permisos que se le piden a Google, y por qué son dos.
 *
 * `youtube.upload` sube el vídeo y no puede hacer nada más —ni leer, ni
 * borrar—, pero **no** basta para meterlo en una lista de reproducción: eso lo
 * hace `playlistItems.insert`, y ése exige `youtube`. Como el cuerpo técnico
 * quiere los vídeos ordenados por partido en su lista, hacen falta los dos.
 */
export const PERMISOS = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube",
  /*
  | Y desde el 16/09/2026, mandar correo con esta misma cuenta.
  |
  | El informe de balón parado del microciclo sale **del club**, no de una
  | cuenta de servicio con otro nombre (`lib/correo/gmail.ts`). `gmail.send`
  | sólo permite enviar: no puede leer el buzón ni borrar nada.
  |
  | `userinfo.email` es para poder decir en pantalla desde qué dirección va a
  | salir antes de mandarlo.
  |
  | **Una cuenta conectada antes de esto no tiene estos permisos** y Google
  | contestará 403 al enviar: hay que volver a conectarla desde el panel del
  | coding, que es donde se conecta.
  */
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

export function credenciales() {
  const id = process.env.YOUTUBE_CLIENT_ID ?? "";
  const secreto = process.env.YOUTUBE_CLIENT_SECRET ?? "";

  return { id, secreto, hay: Boolean(id && secreto) };
}

/**
 * A dónde vuelve Google después de que el analista diga que sí.
 *
 * Se saca del origen de la petición y no de una variable: la app corre en el
 * portátil (`http://localhost:3001`), en la máquina de la sala y desplegada, y
 * pedir una variable por sitio era la forma segura de que la mitad de las
 * veces la URL no coincidiera con la registrada y Google contestara
 * `redirect_uri_mismatch` sin decir cuál esperaba.
 *
 * Ojo: la que salga de aquí es **exactamente** la que hay que dar de alta en
 * la consola de Google. El panel la enseña para poder copiarla.
 */
export function urlDeVuelta(peticion: Request) {
  return urlPublica("/api/youtube/callback", peticion).toString();
}

/* ------------------------------------------------------------------ */
/*  HABLAR CON GOOGLE                                                  */
/* ------------------------------------------------------------------ */

/**
 * Un `access_token` fresco a partir del `refresh_token`.
 *
 * No se guarda en ningún sitio: dura una hora, pedirlo cuesta una llamada y
 * guardarlo obligaría a llevar la cuenta de cuándo caduca en un documento que
 * se escribe desde varias pestañas a la vez.
 */
export async function dameAcceso(ajustes: AjustesYoutube) {
  return (await dameAccesoConPermisos(ajustes)).acceso;
}

/**
 * Un fallo al pedir acceso, con su porqué en una palabra.
 *
 * Lo lee la vigilancia (`lib/correo/salud-google.ts`) para distinguir el
 * permiso caducado —que sólo se arregla reconectando— de un corte de red.
 */
export class ErrorGoogle extends Error {
  codigo: "sin-credenciales" | "sin-conectar" | "caducado" | "fallo";

  constructor(codigo: ErrorGoogle["codigo"], mensaje: string) {
    super(mensaje);
    this.name = "ErrorGoogle";
    this.codigo = codigo;
  }
}

/** Los permisos sin los que algo de la app deja de ir (correo o YouTube). */
export const PERMISOS_IMPRESCINDIBLES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/gmail.send",
];

/** Los imprescindibles que no están en la lista de permisos que devuelve Google. */
export function permisosQueFaltan(concedidos: string) {
  const lista = String(concedidos ?? "").split(/\s+/);

  return PERMISOS_IMPRESCINDIBLES.filter((uno) => !lista.includes(uno));
}

/**
 * Como `dameAcceso`, y además los permisos que tiene de verdad ese acceso.
 *
 * Google los devuelve en la misma respuesta (`scope`), así que saberlos no
 * cuesta otra llamada: es lo que dice si el mismo token vale para el correo y
 * para YouTube.
 */
export async function dameAccesoConPermisos(ajustes: AjustesYoutube) {
  const { id, secreto, hay } = credenciales();

  if (!hay) throw new ErrorGoogle("sin-credenciales", "Faltan las credenciales de Google en el servidor.");
  if (!ajustes.refreshToken) throw new ErrorGoogle("sin-conectar", "No hay ninguna cuenta de YouTube conectada.");

  const respuesta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secreto,
      refresh_token: ajustes.refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const datos = (await respuesta.json().catch(() => null)) as {
    access_token?: string;
    scope?: string;
    error?: string;
    error_description?: string;
  } | null;

  if (!respuesta.ok || !datos?.access_token) {
    /*
    | `invalid_grant` es el permiso retirado, no un fallo pasajero.
    |
    | Pasa cuando alguien quita el acceso desde su cuenta de Google, cuando se
    | cambia la contraseña o cuando el proyecto sigue «en pruebas» y los siete
    | días de gracia se han cumplido. Reintentar no arregla ninguna: hay que
    | volver a conectar, y eso es lo que tiene que decir la pantalla.
    */
    throw datos?.error === "invalid_grant"
      ? new ErrorGoogle("caducado", "Google ha caducado el permiso. Vuelve a conectar la cuenta de YouTube.")
      : new ErrorGoogle("fallo", datos?.error_description ?? "Google no ha dado acceso a la cuenta.");
  }

  return { acceso: datos.access_token, permisos: String(datos.scope ?? "") };
}

/** Una llamada a la API de YouTube con el error ya traducido. */
async function llamaApi<T>(
  acceso: string,
  ruta: string,
  opciones: RequestInit = {},
): Promise<T> {
  const respuesta = await fetch(`https://www.googleapis.com/youtube/v3/${ruta}`, {
    ...opciones,
    headers: {
      Authorization: `Bearer ${acceso}`,
      ...(opciones.body ? { "Content-Type": "application/json" } : {}),
      ...opciones.headers,
    },
  });

  const datos = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    const mensaje =
      (datos as { error?: { message?: string } } | null)?.error?.message ??
      `YouTube respondió ${respuesta.status}`;

    throw new Error(mensaje);
  }

  return datos as T;
}

/** El canal de la cuenta conectada. */
export async function dameCanal(acceso: string) {
  const datos = await llamaApi<{
    items?: { id: string; snippet?: { title?: string } }[];
  }>(acceso, "channels?part=snippet&mine=true");

  const canal = datos.items?.[0];

  if (!canal) {
    throw new Error(
      "Esa cuenta de Google no tiene canal de YouTube. Crea el canal y vuelve a conectar.",
    );
  }

  return { id: canal.id, titulo: canal.snippet?.title ?? "Canal sin nombre" };
}

/** Las listas de reproducción del canal, para poder elegir dónde caen los vídeos. */
export async function dameListas(acceso: string) {
  /*
  | TODAS, NO LAS 50 PRIMERAS (04/12/2026): con una lista por rival y otra por
  | jornada el canal pasa de 50 en media temporada, y la del rival que quedaba
  | fuera no se ofrecía al subir. Se encadena por `pageToken` (1 punto de
  | cuota por página), con tope de 10 páginas.
  */
  const listas: { id: string; nombre: string; cuenta: number }[] = [];
  let pagina: string | undefined;
  let vueltas = 0;

  do {
    const datos = await llamaApi<{
      nextPageToken?: string;
      items?: {
        id: string;
        snippet?: { title?: string };
        contentDetails?: { itemCount?: number };
      }[];
    }>(acceso, `playlists?part=snippet,contentDetails&mine=true&maxResults=50${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ""}`);

    for (const lista of datos.items ?? []) {
      listas.push({
        id: lista.id,
        nombre: lista.snippet?.title ?? "Lista sin nombre",
        cuenta: lista.contentDetails?.itemCount ?? 0,
      });
    }

    pagina = datos.nextPageToken;
    vueltas++;
  } while (pagina && vueltas < 10);

  return listas;
}

/** Un vídeo dentro de una lista de reproducción del canal. */
export type VideoDeLista = {
  /** El id del vídeo, no el de su fila en la lista. */
  id: string;
  titulo: string;
  descripcion: string;
  miniatura: string;
  /** ISO. Es cuando se subió, no cuando se jugó el partido. */
  publicado: string;
  /** Su sitio en la lista, por si alguien la ha ordenado a mano. */
  posicion: number;
  /** Lo que dura, en segundos (16/11/2026): el pie de la ficha dice «0:42» en vez de «corte 4». */
  duracion?: number;
};

/** «PT1M5S» → 65. Lo que no se entiende, null. */
function segundosIso(iso: string | undefined): number | null {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");

  if (!m) return null;

  const [, d, h, min, s] = m.map((v) => Number(v ?? 0));
  const total = d * 86400 + h * 3600 + min * 60 + s;

  return total > 0 ? total : null;
}

/**
 * Los vídeos de una lista, de la primera página a la última.
 *
 * La API devuelve de cincuenta en cincuenta y una lista de rival de media
 * temporada pasa de eso de largo, así que se encadena por `pageToken`. El tope
 * está para que una lista mal montada —el canal entero dentro— no deje la
 * pantalla pidiendo páginas un minuto.
 *
 * Se piden **las dos partes**: `snippet` trae título, miniatura y descripción,
 * y `contentDetails` el `videoId` de verdad. El `id` que viene suelto es el de
 * la *fila* de la lista, no el del vídeo, y montar un enlace con él lleva a un
 * 404 silencioso.
 */
export async function dameVideosDeLista(
  acceso: string,
  listaId: string,
  tope = 200,
): Promise<VideoDeLista[]> {
  const videos: VideoDeLista[] = [];

  let pagina: string | undefined;

  do {
    const datos = await llamaApi<{
      nextPageToken?: string;
      items?: {
        snippet?: {
          title?: string;
          description?: string;
          position?: number;
          publishedAt?: string;
          thumbnails?: Record<string, { url?: string }>;
        };
        contentDetails?: { videoId?: string; videoPublishedAt?: string };
      }[];
    }>(
      acceso,
      `playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${encodeURIComponent(
        listaId,
      )}${pagina ? `&pageToken=${pagina}` : ""}`,
    );

    for (const item of datos.items ?? []) {
      const id = item.contentDetails?.videoId;

      if (!id) continue;

      const miniaturas = item.snippet?.thumbnails ?? {};

      videos.push({
        id,
        titulo: item.snippet?.title ?? "Sin título",
        descripcion: item.snippet?.description ?? "",
        miniatura:
          miniaturas.medium?.url ??
          miniaturas.high?.url ??
          miniaturas.default?.url ??
          "",
        publicado:
          item.contentDetails?.videoPublishedAt ??
          item.snippet?.publishedAt ??
          "",
        posicion: item.snippet?.position ?? videos.length,
      });
    }

    pagina = datos.nextPageToken;
  } while (pagina && videos.length < tope);

  /*
  | LA DURACIÓN DE CADA CORTE (16/11/2026, jueces del scout individual): la
  | lista no la trae; `videos?part=contentDetails` sí, de 50 en 50 y a un punto
  | de cuota por llamada. Si falla, los vídeos salen igual, sin duración.
  */
  try {
    for (let i = 0; i < videos.length; i += 50) {
      const tanda = videos.slice(i, i + 50);
      const datos = await llamaApi<{ items?: { id?: string; contentDetails?: { duration?: string } }[] }>(
        acceso,
        `videos?part=contentDetails&maxResults=50&id=${tanda.map((v) => encodeURIComponent(v.id)).join(",")}`,
      );
      const porId = new Map((datos.items ?? []).map((item) => [item.id ?? "", segundosIso(item.contentDetails?.duration)]));

      for (const video of tanda) {
        const segundos = porId.get(video.id);

        if (segundos) video.duracion = segundos;
      }
    }
  } catch (error) {
    console.warn("[youtube] sin duraciones", error);
  }

  /*
  | Los vídeos borrados o puestos en privado siguen en la lista con el título
  | «Deleted video» o «Private video» y sin miniatura: no se pueden ver y sólo
  | ensucian la cuenta de la pantalla.
  */
  return videos.filter(
    (video) =>
      !/^(deleted|private) video$/i.test(video.titulo.trim()) && video.miniatura,
  );
}

/**
 * Abre la subida y devuelve la URL a la que el navegador manda los bytes.
 *
 * Google contesta con una `Location` que ya lleva la autorización dentro y
 * caduca sola, así que se le puede dar al navegador sin enseñarle ningún
 * token. A partir de ahí es un `PUT` con el fichero y nada más.
 *
 * **`origen` no es un adorno.** La sesión hereda el permiso de origen cruzado
 * de la petición que la abre, y ésta la abre el servidor, donde no hay ningún
 * `Origin`. Sin decírselo, Google devuelve una URL que el navegador no puede
 * usar: el `PUT` se queda sin cabeceras CORS, se cae antes de mandar un byte y
 * lo único que se ve es un «se ha cortado la conexión» que no se arregla
 * reintentando.
 */
export async function abreSubida(opciones: {
  acceso: string;
  titulo: string;
  descripcion: string;
  privacidad: PrivacidadYoutube;
  bytes: number;
  tipo: string;
  /** El origen del navegador que va a mandar los bytes. */
  origen?: string;
}) {
  const respuesta = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opciones.acceso}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(opciones.bytes),
        "X-Upload-Content-Type": opciones.tipo,
        ...(opciones.origen ? { Origin: opciones.origen } : {}),
      },
      body: JSON.stringify({
        snippet: {
          /* YouTube corta el título en 100 caracteres y rechaza `<` y `>`. */
          title: limpiaTexto(opciones.titulo).slice(0, 100) || "Vídeo del coding",
          description: limpiaTexto(opciones.descripcion).slice(0, 5000),
        },
        status: {
          privacyStatus: opciones.privacidad,
          selfDeclaredMadeForKids: false,
        },
      }),
    },
  );

  if (!respuesta.ok) {
    const datos = (await respuesta.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    throw new Error(
      datos?.error?.message ?? `YouTube respondió ${respuesta.status} al abrir la subida.`,
    );
  }

  const destino = respuesta.headers.get("location");

  if (!destino) throw new Error("YouTube no ha dado dónde subir el vídeo.");

  return destino;
}

/**
 * La lista con ese nombre, y si no existe se crea (29/11/2026: el vídeo de un
 * jugador rival va a la lista «<EQUIPO> INDIVIDUAL» de su equipo). Se busca
 * por nombre exacto, sin mayúsculas ni espacios de más; se crea con la
 * privacidad de los ajustes del canal.
 */
export async function aseguraLista(acceso: string, nombre: string, privacidad: PrivacidadYoutube) {
  const limpio = limpiaTexto(nombre).slice(0, 150);
  if (!limpio) throw new Error("La lista no tiene nombre.");
  const igual = (a: string) => a.trim().toLowerCase().replace(/\s+/g, " ") === limpio.trim().toLowerCase().replace(/\s+/g, " ");
  const ya = (await dameListas(acceso)).find((l) => igual(l.nombre));
  if (ya) return { id: ya.id, nombre: ya.nombre, creada: false };
  const creada = await llamaApi<{ id: string; snippet?: { title?: string } }>(acceso, "playlists?part=snippet,status", {
    method: "POST",
    body: JSON.stringify({ snippet: { title: limpio }, status: { privacyStatus: privacidad } }),
  });
  return { id: creada.id, nombre: creada.snippet?.title ?? limpio, creada: true };
}

/** Mete el vídeo ya subido en la lista de reproducción elegida. */
export async function meteEnLista(acceso: string, listaId: string, videoId: string) {
  await llamaApi(acceso, "playlistItems?part=snippet", {
    method: "POST",
    body: JSON.stringify({
      snippet: {
        playlistId: listaId,
        resourceId: { kind: "youtube#video", videoId },
      },
    }),
  });
}

/*
| VÍDEOS QUE ESPERAN SU LISTA (11/11/2026)
|
| La cuota diaria de la API es del proyecto de Google y la gastan sobre todo
| las subidas (unificado + cortes sueltos). Cuando se acaba, el vídeo YA está
| subido (oculto, con su enlace) pero `playlistItems.insert` falla con
| «exceeded your quota». No se pierde: queda apuntado aquí y se mete en su
| lista en cuanto vuelve a haber cuota (Google la renueva a medianoche del
| Pacífico, las 9:00 en Madrid). Lo intentan el panel del coding al abrirse y
| los visionados (cada 10 min desde la web despierta), como mucho cada 30 min.
*/
export const CLAVE_PENDIENTES_LISTA = "secreto:youtube-pendientes-lista";

type PendienteLista = { videoId: string; listaId: string; listaNombre: string; en: string };
type DocPendientes = { pendientes: PendienteLista[]; ultimoIntento?: string };

export const esCuotaAgotada = (mensaje: string) => /quota/i.test(mensaje);

/** Apunta un vídeo ya subido que no ha podido entrar en su lista. */
export async function apuntaPendienteLista(p: Omit<PendienteLista, "en">) {
  const { data } = await readDoc<DocPendientes>(CLAVE_PENDIENTES_LISTA);
  const pendientes = (data?.pendientes ?? []).filter((x) => x.videoId !== p.videoId || x.listaId !== p.listaId);

  pendientes.push({ ...p, en: new Date().toISOString() });
  await writeDoc(CLAVE_PENDIENTES_LISTA, "coding", { ...(data ?? {}), pendientes });
}

/** Mete en su lista los que esperan; para en cuanto la cuota vuelve a faltar. Devuelve cuántos entraron. */
export async function vaciaPendientesLista(ajustes: AjustesYoutube) {
  const { data } = await readDoc<DocPendientes>(CLAVE_PENDIENTES_LISTA);
  const pendientes = data?.pendientes ?? [];

  if (!pendientes.length || !ajustes.refreshToken) return 0;

  const ahora = Date.now();

  if (data?.ultimoIntento && ahora - Date.parse(data.ultimoIntento) < 30 * 60 * 1000) return 0;

  const acceso = await dameAcceso(ajustes);
  const quedan: PendienteLista[] = [];
  let metidos = 0;
  let sinCuota = false;

  for (const p of pendientes) {
    if (sinCuota) {
      quedan.push(p);
      continue;
    }

    try {
      await meteEnLista(acceso, p.listaId, p.videoId);
      metidos += 1;
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "";

      if (esCuotaAgotada(mensaje)) {
        sinCuota = true;
        quedan.push(p);
      } else if (!/not.?found|no encontrado|duplicate/i.test(mensaje)) {
        /* Otro fallo: se reintenta la próxima vez; un vídeo o una lista borrados se olvidan. */
        quedan.push(p);
      }
    }
  }

  await writeDoc(CLAVE_PENDIENTES_LISTA, "coding", { pendientes: quedan, ultimoIntento: new Date(ahora).toISOString() });

  return metidos;
}

/**
 * Quita lo que YouTube no admite en un título ni en una descripción.
 *
 * `<` y `>` hacen que la API rechace el vídeo entero con un error que no
 * explica nada, y un salto de línea en el título lo corta por ahí.
 */
function limpiaTexto(valor: string) {
  return valor.replace(/[<>]/g, "").trim();
}

/**
 * Las vistas de cada vídeo (06/11/2026), de cincuenta en cincuenta. YouTube da
 * cuántas veces se ha visto, nunca quién: eso no lo da ni al dueño del canal.
 */
export async function dameEstadisticas(acceso: string, ids: string[]) {
  const vistas = new Map<string, { vistas: number; meGusta: number; comentarios: number }>();
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50);
    const datos = await llamaApi<{ items?: { id: string; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[] }>(
      acceso,
      `videos?part=statistics&id=${lote.join(",")}`,
    );
    for (const v of datos.items ?? []) {
      vistas.set(v.id, { vistas: Number(v.statistics?.viewCount ?? 0), meGusta: Number(v.statistics?.likeCount ?? 0), comentarios: Number(v.statistics?.commentCount ?? 0) });
    }
  }
  return vistas;
}
