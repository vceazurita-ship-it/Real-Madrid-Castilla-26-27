/**
 * Dictar la búsqueda (12/12/2026, el analista: «que el buscador se pueda usar
 * con el móvil, la tableta o el portátil con micrófono»).
 *
 * Usa el reconocimiento de voz del propio navegador (Chrome, Edge, Safari de
 * iPhone/iPad; Firefox no lo trae y entonces el botón no sale). Gratis, sin
 * clave: el navegador hace el trabajo. En español de España.
 */

type Resultado = { isFinal: boolean; 0: { transcript: string } };
type EventoVoz = { resultIndex: number; results: ArrayLike<Resultado> };
type ErrorVoz = { error: string };
type Reconocedor = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: EventoVoz) => void) | null;
  onerror: ((e: ErrorVoz) => void) | null;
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

export function hayDictado(): boolean {
  return constructor() !== null;
}

const MOTIVO: Record<string, string> = {
  "not-allowed": "El navegador no deja usar el micrófono: dale permiso en el candado de la barra de direcciones.",
  "service-not-allowed": "El navegador no deja usar el micrófono: dale permiso en el candado de la barra de direcciones.",
  "audio-capture": "No se encuentra ningún micrófono.",
  network: "El dictado necesita conexión a internet.",
  "no-speech": "No se ha oído nada. Vuelve a pulsar el micrófono y habla.",
};

/**
 * Empieza a escuchar. `alTexto` recibe lo que se va oyendo (y `final` cuando
 * termina la frase); `alAcabar` siempre se llama una vez, con el motivo si falló.
 * Devuelve la función para pararlo.
 */
export function dicta(alTexto: (texto: string, final: boolean) => void, alAcabar: (error?: string) => void): () => void {
  const C = constructor();
  if (!C) {
    alAcabar("Este navegador no sabe dictar. Prueba con Chrome, Edge o Safari.");
    return () => {};
  }
  const r = new C();
  r.lang = "es-ES";
  r.interimResults = true;
  r.continuous = false;
  r.maxAlternatives = 1;
  let error: string | undefined;
  let acabado = false;
  r.onresult = (e) => {
    let texto = "";
    let final = false;
    for (let i = 0; i < e.results.length; i++) {
      texto += e.results[i][0].transcript;
      if (e.results[i].isFinal) final = true;
    }
    alTexto(texto.trim().replace(/[.。]$/, ""), final);
  };
  r.onerror = (e) => {
    if (e.error !== "aborted") error = MOTIVO[e.error] ?? "No se ha podido dictar. Inténtalo otra vez.";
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
    /* Después de devolver: quien llama ya ha guardado la función de parar y aquí la suelta. */
    queueMicrotask(() => alAcabar("No se ha podido abrir el micrófono. Vuelve a pulsarlo."));
  }
  return () => {
    try {
      r.stop();
    } catch {
      /* ya parado */
    }
  };
}
