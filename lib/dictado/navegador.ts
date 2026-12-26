/**
 * El reconocimiento de voz del propio navegador (Web Speech API) para el
 * dictado de toda la app (components/ui/DictadoGlobal.tsx). Chrome y Edge
 * (escritorio y Android) y Safari de iPhone/iPad 14.5+ lo traen; Firefox no.
 * Gratis y sin clave: el audio NO pasa por nuestro servidor (Chrome usa el
 * servicio de Google, que es lo normal del navegador).
 *
 * A diferencia del de Ctrl+K (lib/busqueda/dictado.ts), éste escucha en
 * continuo y va soltando frase a frase, para notas largas.
 */

type Resultado = { isFinal: boolean; 0: { transcript: string } };
type EventoVoz = { resultIndex: number; results: ArrayLike<Resultado> };
type Reconocedor = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: EventoVoz) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function constructor(): (new () => Reconocedor) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function hayReconocimiento(): boolean {
  return constructor() !== null;
}

/** Errores tras los que conviene probar la otra vía (grabar y transcribir en el servidor). */
export const ERRORES_DE_MOTOR = new Set(["service-not-allowed", "network", "language-not-supported"]);

export const MOTIVO_ERROR: Record<string, string> = {
  "not-allowed": "El navegador no deja usar el micrófono: dale permiso en el candado de la barra de direcciones.",
  "service-not-allowed": "Este navegador no deja dictar aquí.",
  "audio-capture": "No se encuentra ningún micrófono.",
  network: "El dictado necesita conexión a internet.",
  "language-not-supported": "Este navegador no dicta en español.",
};

export type SesionVoz = { para: () => void; aborta: () => void };

/**
 * Empieza a escuchar. `alParcial` recibe lo que se va oyendo de la frase en
 * curso (para enseñarlo); `alFinal`, cada frase cerrada (para escribirla);
 * `alAcabar` se llama una sola vez, con el código de error si lo hubo.
 */
export function escucha({
  alParcial,
  alFinal,
  alAcabar,
}: {
  alParcial: (texto: string) => void;
  alFinal: (texto: string) => void;
  alAcabar: (error?: string) => void;
}): SesionVoz {
  const C = constructor();
  if (!C) {
    queueMicrotask(() => alAcabar("service-not-allowed"));
    return { para: () => {}, aborta: () => {} };
  }
  const r = new C();
  r.lang = "es-ES";
  r.interimResults = true;
  r.continuous = true;
  r.maxAlternatives = 1;

  /* Chrome de Android (y a veces Safari del iPhone), en continuo, repite cada frase final con lo anterior
     delante («hola», «hola qué tal»): se escribe sólo lo nuevo. */
  const android = typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const hechos = new Set<number>();
  let ultimoFinal = "";
  let error: string | undefined;
  let acabado = false;

  r.onresult = (e) => {
    let parcial = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const texto = res[0]?.transcript ?? "";
      if (!res.isFinal) {
        parcial += texto;
        continue;
      }
      if (hechos.has(i)) continue;
      hechos.add(i);
      let nuevo = texto.trim();
      if (android && ultimoFinal && nuevo.toLowerCase().startsWith(ultimoFinal.toLowerCase())) {
        nuevo = nuevo.slice(ultimoFinal.length).trim();
        ultimoFinal = texto.trim();
      } else {
        ultimoFinal = nuevo;
      }
      if (nuevo) alFinal(nuevo);
    }
    alParcial(parcial.trim());
  };
  r.onerror = (e) => {
    if (e.error !== "aborted" && e.error !== "no-speech") error = e.error;
  };
  r.onend = () => {
    if (acabado) return;
    acabado = true;
    alAcabar(error);
  };
  try {
    r.start();
  } catch {
    acabado = true;
    queueMicrotask(() => alAcabar("audio-capture"));
  }
  return {
    para: () => {
      try {
        r.stop();
      } catch {
        /* ya parado */
      }
    },
    aborta: () => {
      try {
        r.abort();
      } catch {
        /* ya parado */
      }
    },
  };
}

/* ¿Puede el servidor transcribir (hay clave)? Se pregunta una vez y sólo en
   los navegadores que no dictan solos. Sólo se recuerda un «sí»: un 401 (sin
   sesión todavía), un error o un «no» se vuelven a preguntar la próxima vez,
   así el micro aparece tras entrar o al poner la clave sin recargar. */
let servidor: Promise<boolean> | null = null;

export function consultaServidor(): Promise<boolean> {
  if (servidor) return servidor;
  const pregunta: Promise<boolean> = fetch("/api/dictado", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { servidor: false }))
    .then((j: { servidor?: boolean }) => Boolean(j.servidor))
    .catch(() => false)
    .then((si) => {
      if (!si && servidor === pregunta) servidor = null;
      return si;
    });
  servidor = pregunta;
  return pregunta;
}

/** Manda el clip grabado a transcribir. Devuelve el texto (puede ser vacío). */
export async function transcribe(clip: { data: string; mimeType: string; seconds: number }): Promise<string> {
  const r = await fetch("/api/dictado", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio: clip.data, mimeType: clip.mimeType, segundos: clip.seconds }),
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; texto?: string; error?: string };
  if (!r.ok || !j.ok) throw new Error(j.error || "No se ha podido transcribir. Inténtalo otra vez.");
  return j.texto ?? "";
}
