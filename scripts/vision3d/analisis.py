"""
PASO B DE LA JUGADA EN 3D: de píxeles a metros, equipos y jugadores (24/12/2026).

    python -I scripts/vision3d/analisis.py <crudo.npz> <entrada.json> <salida.json>

Entrada (la arma scripts/vision3d.mjs): el campo (largo × ancho), el reloj del
clip, los eventos de Opta de esos segundos, los jugadores de Opta y, si es un
partido del Castilla con GPS, la posición de los nuestros.

Lo que hace, en orden:
  1. HOMOGRAFÍA por fotograma. En los fotogramas con puntos clave (cada 6),
     los puntos (con las medidas de verdad: área 16,5 × 40,32, área pequeña
     5,5 × 18,32, penalti a 11 m, círculo de 9,15, y el largo/ancho del
     partido) sólo PROPONEN homografías; elige y afina la que casa con las
     rayas blancas vistas (calibra.py, máscara de lineas.py). Las que no casan
     (planos cortos, otras cámaras) se tiran. Entre medias se encadena el
     movimiento de la cámara del flujo óptico: «campo ← imagen 0» debería ser
     fijo en un plano; se toma la mediana robusta de las vecinas y se reparte
     el arrastre.
  2. SEGUIMIENTO en METROS (no en píxeles): así el barrido de la cámara no
     mueve a nadie. Asignación húngara por distancia y color de camiseta, en
     dos pasadas como ByteTrack (seguras y dudosas), y después se cosen los
     trozos del mismo jugador (mismo equipo, distancia alcanzable a 8 m/s).
  3. EQUIPOS por el color del torso (k-medias de 2 sobre cada trozo, sin el
     verde del césped); porteros y árbitros por la clase del modelo.
  4. RELOJ, SENTIDO Y EQUIPO: se prueba el desfase del clip (de −4,5 a
     +1,5 s; el corte suele arrancar 1,5 s antes), el sentido (el campo girado
     180°) y qué grupo de color es cada equipo. Con GPS manda el GPS (los
     nuestros vistos más cerca de su GPS); sin GPS, Opta (cada jugador de una
     acción más cerca de un jugador de su equipo en ese segundo).
  5. QUIÉN ES QUIÉN: con GPS, emparejado húngaro con el GPS de los nuestros;
     sin GPS (y para el rival), votos de los eventos de Opta (el que toca el
     balón en el sitio y el segundo de la acción).
  6. CALIDAD frente al GPS: distancia entre lo visto en el vídeo y el GPS del
     mismo jugador en el mismo instante, mediana y p90 por jugador y del clip;
     y, para saber cuánto se fía uno de los clips sin GPS, lo mismo con el
     reloj y el sentido que habría dado Opta (calidad.gps.sin_gps).
  7. SALIDA a 10 Hz: posición vista, estimada (hueco corto entre dos vistas, o
     la última posición antes de salir de cámara durante 2 s, que el visor
     desvanece) o sin dato; velocidad (suavizada 1 s, tope 34 km/h; la de los nuestros con GPS, del GPS), metros,
     metros a más de 19,8 km/h y sprints (> 25,2 km/h ≥ 1 s), como el
     Condicional.
"""

from __future__ import annotations

import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import cv2
import lap
import numpy as np

from calibra import ANCHO as ANCHO_CAL  # noqa: E402
from calibra import ModeloRayas, Rayas, hipotesis_de_puntos, plausible_640  # noqa: E402

HZ = 10
UMBRAL_RAYAS = 1.0
CLASE_BALON, CLASE_PORTERO, CLASE_JUGADOR, CLASE_ARBITRO = 0, 1, 2, 3
ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
ON_BALL = {
    "Pass", "TakeOn", "Goal", "AttemptSaved", "Miss", "Post", "Tackle", "Interception", "BallRecovery", "Clearance",
    "BallTouch", "Dispossessed", "Save", "BlockedPass", "OffsidePass", "KeeperPickup", "Claim", "Punch", "Smother",
}


# ---------------------------------------------------------------------------
# 1. El campo y la homografía
# ---------------------------------------------------------------------------


def puntos_campo(L: float, W: float) -> np.ndarray:
    """Los 32 puntos del modelo de Roboflow, en metros de verdad (x a lo largo, y de la banda de arriba a la de abajo)."""
    pa, pw, ga, gw, pen, cr = 16.5, 40.32, 5.5, 18.32, 11.0, 9.15
    m = W / 2
    return np.array(
        [
            (0, 0), (0, m - pw / 2), (0, m - gw / 2), (0, m + gw / 2), (0, m + pw / 2), (0, W),
            (ga, m - gw / 2), (ga, m + gw / 2), (pen, m),
            (pa, m - pw / 2), (pa, m - gw / 2), (pa, m + gw / 2), (pa, m + pw / 2),
            (L / 2, 0), (L / 2, m - cr), (L / 2, m + cr), (L / 2, W),
            (L - pa, m - pw / 2), (L - pa, m - gw / 2), (L - pa, m + gw / 2), (L - pa, m + pw / 2),
            (L - pen, m), (L - ga, m - gw / 2), (L - ga, m + gw / 2),
            (L, 0), (L, m - pw / 2), (L, m - gw / 2), (L, m + gw / 2), (L, m + pw / 2), (L, W),
            (L / 2 - cr, m), (L / 2 + cr, m),
        ],
        np.float64,
    )


def aplica(H: np.ndarray, pts: np.ndarray) -> np.ndarray:
    p = np.asarray(pts, np.float64).reshape(-1, 2)
    q = np.c_[p, np.ones(len(p))] @ H.T
    return q[:, :2] / q[:, 2:3]


def sin_nan(o):
    """JSON válido: un NaN o infinito pasa a null."""
    if isinstance(o, float):
        return o if math.isfinite(o) else None
    if isinstance(o, dict):
        return {k: sin_nan(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [sin_nan(v) for v in o]
    return o


def plausible(H: np.ndarray, ancho: int, alto: int, L: float, W: float) -> bool:
    """La cámara de la tele: el centro de abajo de la imagen cae cerca del campo y la imagen no se da la vuelta."""
    if H is None or not np.all(np.isfinite(H)):
        return False
    esquinas = np.array([[0, alto * 0.25], [ancho, alto * 0.25], [ancho, alto], [0, alto]], np.float64)
    q = aplica(H, esquinas)
    if not np.all(np.isfinite(q)):
        return False
    abajo = aplica(H, [[ancho / 2, alto * 0.95]])[0]
    if not (-25 < abajo[0] < L + 25 and -15 < abajo[1] < W + 25):
        return False
    # El horizonte no puede quedar por debajo de la mitad de la imagen (denominador > 0 en toda la parte baja).
    den = np.c_[esquinas, np.ones(4)] @ H[2]
    return bool(np.all(den > 0) or np.all(den < 0))


def homografias(cr: dict, lin: dict | None, L: float, W: float):
    """Una homografía imagen → metros por fotograma (None si el plano no es del campo)."""
    n = int(cr["n"])
    ancho, alto = (int(v) for v in cr["tam"])
    modelo = puntos_campo(L, W)
    flujo = cr["flujo"]
    flujo_ok = cr["flujo_ok"]
    salto = cr["salto"]

    # Tramos sin corte de plano: el flujo encadena dentro de cada uno.
    corte = np.zeros(n, bool)
    corte[0] = True
    for f in range(1, n):
        if salto[f] > 0.45 or flujo_ok[f] < 0.25:
            corte[f] = True
    tramo = np.cumsum(corte) - 1

    # P[f]: imagen f → imagen del primer fotograma de su tramo.
    P = np.zeros((n, 3, 3))
    for f in range(n):
        if corte[f]:
            P[f] = np.eye(3)
        else:
            P[f] = P[f - 1] @ flujo[f]
            P[f] /= P[f][2, 2]

    # Cada fotograma con puntos clave: hipótesis de los puntos clave (y la del anterior, movida con el
    # flujo), elegida y afinada con las rayas blancas (calibra.py). Da «metros ← imagen 0 del tramo».
    kf = cr["kp_f"]
    cam = ModeloRayas(L, W)
    espejo_x = np.c_[L - modelo[:, 0], modelo[:, 1]]
    espejo_y = np.c_[modelo[:, 0], W - modelo[:, 1]]
    S = np.diag([ANCHO_CAL / ancho, ANCHO_CAL / ancho, 1.0])
    Si = np.linalg.inv(S)
    rng = np.random.default_rng(11)
    lin_idx = {int(f): j for j, f in enumerate(lin["lin_f"])} if lin is not None else {}
    forma = tuple(int(v) for v in lin["lin_forma"]) if lin is not None else (360, 640)
    candidatos = []
    costes = []
    previo = None  # (f, G640) del último aceptado
    for i, f in enumerate(kf):
        f = int(f)
        j = lin_idx.get(f)
        if j is None:
            continue
        mascara = np.unpackbits(lin["lin_m"][j])[: forma[0] * forma[1]].reshape(forma) * 255
        verde = np.unpackbits(lin["lin_v"][j])[: forma[0] * forma[1]].reshape(forma)
        ray = Rayas(cam, mascara.astype(np.uint8), verde)
        # Los puntos clave a veces confunden una portería con la otra (cámara girada hacia la izquierda):
        # también se prueban con el campo dado la vuelta a lo largo y a lo ancho.
        hips = hipotesis_de_puntos(cr["kp_pts"][i], modelo, rng, maximo=120)
        hips += hipotesis_de_puntos(cr["kp_pts"][i], espejo_x, rng, maximo=120)
        hips += hipotesis_de_puntos(cr["kp_pts"][i], espejo_y, rng, maximo=60)
        if previo is not None and tramo[previo[0]] == tramo[f]:
            hips.append(S @ np.linalg.inv(P[f]) @ P[previo[0]] @ Si @ previo[1])
        puntuadas = []
        for G in hips:
            if abs(G[2, 2]) < 1e-12 or not np.all(np.isfinite(G)):
                continue
            G = G / G[2, 2]
            if not plausible_640(G, L, W):
                continue
            puntuadas.append((ray.coste(G), G))
        if not puntuadas:
            costes.append(None)
            continue
        puntuadas.sort(key=lambda z: z[0])
        mejor = None
        for c, G in puntuadas[:3]:
            G2, c2 = ray.afina(G)
            if plausible_640(G2, L, W) and (mejor is None or c2 < mejor[0]):
                mejor = (c2, G2)
        if mejor is None:
            costes.append(None)
            continue
        costes.append(round(mejor[0], 3))
        if mejor[0] > UMBRAL_RAYAS:
            continue
        previo = (f, mejor[1])
        H = np.linalg.inv(mejor[1]) @ S
        H /= H[2, 2]
        candidatos.append((f, H, mejor[0]))

    # Juntar vecinos: los puntos de los fotogramas de al lado, llevados por el flujo, al mismo ajuste.
    por_f = {f: (H, c) for f, H, c in candidatos}
    M = {}
    for f, H, c in candidatos:
        M[f] = H @ np.linalg.inv(P[f])
        M[f] /= M[f][2, 2]

    # Limpieza: en una rejilla de la imagen, cada M contra la mediana de sus vecinas del mismo tramo.
    rejilla = np.array([[x, y] for x in np.linspace(0.1 * ancho, 0.9 * ancho, 5) for y in np.linspace(0.4 * alto, 0.95 * alto, 4)])
    buenas = {}
    for f in M:
        vecinas = [g for g in M if tramo[g] == tramo[f] and abs(g - f) <= 36]
        if len(vecinas) < 2:
            buenas[f] = M[f]
            continue
        mia = aplica(M[f], aplica(P[f], rejilla))
        otras = np.stack([aplica(M[g], aplica(P[f], rejilla)) for g in vecinas])
        med = np.median(otras, axis=0)
        if np.median(np.linalg.norm(mia - med, axis=1)) <= 2.0:
            buenas[f] = M[f]

    Hs: list[np.ndarray | None] = [None] * n
    fuente = np.zeros(n, np.int8)  # 0 nada, 1 puntos clave del propio fotograma, 2 flujo desde los vecinos
    claves = sorted(buenas)
    for f in range(n):
        mismas = [g for g in claves if tramo[g] == tramo[f]]
        if not mismas:
            continue
        # Las dos más cercanas (antes y después), mezcladas por cercanía; a más de 3 s, nada.
        antes = [g for g in mismas if g <= f]
        despues = [g for g in mismas if g >= f]
        elegidas = []
        if antes:
            elegidas.append(antes[-1])
        if despues and (not antes or despues[0] != antes[-1]):
            elegidas.append(despues[0])
        elegidas = [g for g in elegidas if abs(g - f) <= 75]
        if not elegidas:
            continue
        pi = aplica(P[f], rejilla)
        if len(elegidas) == 1:
            q = aplica(buenas[elegidas[0]], pi)
        else:
            a, b = elegidas
            w = (f - a) / max(1, b - a)
            q = (1 - w) * aplica(buenas[a], pi) + w * aplica(buenas[b], pi)
        Hf, _ = cv2.findHomography(rejilla, q, 0)
        if Hf is None or not plausible(Hf, ancho, alto, L, W):
            continue
        Hs[f] = Hf
        fuente[f] = 1 if f in buenas else 2
    residuos = [por_f[f][1] for f in buenas if f in por_f]
    info = {
        "fotogramas": n,
        "con_campo": int(sum(h is not None for h in Hs)),
        "puntos_clave": int(len(kf)),
        "puntos_validos": int(len(buenas)),
        "coste_rayas": round(float(np.median(residuos)), 3) if residuos else None,
        "costes": costes,
        "tramos": int(tramo[-1] + 1) if n else 0,
    }
    return Hs, info


# ---------------------------------------------------------------------------
# 2. Seguimiento en metros
# ---------------------------------------------------------------------------


class Trozo:
    __slots__ = ("id", "f", "p", "conf", "clase", "color", "vel")

    def __init__(self, i: int):
        self.id = i
        self.f: list[int] = []
        self.p: list[np.ndarray] = []
        self.conf: list[float] = []
        self.clase: list[int] = []
        self.color: list[np.ndarray] = []
        self.vel = np.zeros(2)

    def pon(self, f, p, conf, clase, color):
        if self.f:
            dt = max(1, f - self.f[-1]) / 25.0
            v = (p - self.p[-1]) / dt
            n = float(np.linalg.norm(v))
            if n > 10:
                v *= 10 / n
            self.vel = 0.6 * self.vel + 0.4 * v if len(self.f) > 1 else v * 0.5
        self.f.append(f)
        self.p.append(p)
        self.conf.append(conf)
        self.clase.append(clase)
        self.color.append(color)

    def predice(self, f):
        dt = (f - self.f[-1]) / 25.0
        return self.p[-1] + self.vel * min(dt, 0.6)

    def color_medio(self):
        return np.mean(self.color, axis=0) if self.color else np.zeros(16)

    def clase_mayor(self):
        return Counter(self.clase).most_common(1)[0][0]


def sigue(cr: dict, Hs, L: float, W: float):
    """Trozos de trayectoria en metros (imagen → campo por fotograma) y el balón visto."""
    det_f, caja, conf, clase, color = cr["det_f"], cr["det_caja"], cr["det_conf"], cr["det_clase"], cr["det_color"]
    escala = np.std(color[clase != CLASE_BALON], axis=0) + 1e-3 if (clase != CLASE_BALON).any() else np.ones(16)
    vivos: list[Trozo] = []
    todos: list[Trozo] = []
    balon = []
    siguiente = 0
    for f in np.unique(det_f):
        H = Hs[int(f)]
        if H is None:
            continue
        k = np.where(det_f == f)[0]
        # El balón: el centro de la caja, a ras de suelo (si va por el aire el sitio no vale; se filtra luego).
        kb = [i for i in k if clase[i] == CLASE_BALON and conf[i] >= 0.2]
        if kb:
            i = max(kb, key=lambda j: conf[j])
            x1, y1, x2, y2 = caja[i]
            balon.append((int(f), *aplica(H, [[(x1 + x2) / 2, y2]])[0], float(conf[i])))
        kp = [i for i in k if clase[i] != CLASE_BALON]
        if not kp:
            continue
        pies = aplica(H, np.c_[(caja[kp, 0] + caja[kp, 2]) / 2, caja[kp, 3]])
        dentro = (pies[:, 0] > -3) & (pies[:, 0] < L + 3) & (pies[:, 1] > -3) & (pies[:, 1] < W + 3)
        kp = [kp[j] for j in range(len(kp)) if dentro[j]]
        pies = pies[dentro]
        if not kp:
            continue

        # Dos pasadas como ByteTrack: primero las seguras, luego las dudosas contra lo que quede.
        libres_t = [t for t in vivos if f - t.f[-1] <= 30]
        asignadas = set()
        for alta in (True, False):
            idx = [j for j in range(len(kp)) if (conf[kp[j]] >= 0.4) == alta and j not in asignadas]
            if not idx or not libres_t:
                continue
            C = np.full((len(libres_t), len(idx)), 1e6)
            for a, t in enumerate(libres_t):
                pred = t.predice(f)
                gap = (f - t.f[-1]) / 25.0
                puerta = min(4.5, 1.3 + 8.0 * gap)
                cm = t.color_medio()
                for b, j in enumerate(idx):
                    d = float(np.linalg.norm(pies[j] - pred))
                    if d > puerta:
                        continue
                    dc = float(np.linalg.norm((color[kp[j]] - cm) / escala)) / 4.0
                    C[a, b] = d + 0.8 * min(dc, 3.0)
            _, x, _ = lap.lapjv(C, extend_cost=True, cost_limit=1e5)
            usados = []
            for a, b in enumerate(x):
                if b < 0 or C[a, b] >= 1e5:
                    continue
                j = idx[b]
                libres_t[a].pon(int(f), pies[j], float(conf[kp[j]]), int(clase[kp[j]]), color[kp[j]])
                asignadas.add(j)
                usados.append(libres_t[a])
            libres_t = [t for t in libres_t if t not in usados]
        for j in range(len(kp)):
            if j in asignadas or conf[kp[j]] < 0.35:
                continue
            t = Trozo(siguiente)
            siguiente += 1
            t.pon(int(f), pies[j], float(conf[kp[j]]), int(clase[kp[j]]), color[kp[j]])
            vivos.append(t)
            todos.append(t)
        vivos = [t for t in vivos if f - t.f[-1] <= 30]
    # Fuera los trozos de 1-2 apariciones (falsos: público, sombras).
    todos = [t for t in todos if len(t.f) >= 3]
    return todos, np.array(balon, np.float64).reshape(-1, 4), escala


def cose(trozos: list[Trozo], grupo: dict[int, int]) -> list[list[Trozo]]:
    """Une trozos del mismo jugador: mismo grupo, el segundo empieza después y está a distancia alcanzable."""
    orden = sorted(trozos, key=lambda t: t.f[0])
    cadenas: list[list[Trozo]] = []
    abiertas: list[list[Trozo]] = []
    for t in orden:
        mejor, coste = None, 1e9
        for c in abiertas:
            u = c[-1]
            if grupo.get(u.id) != grupo.get(t.id):
                continue
            gap = (t.f[0] - u.f[-1]) / 25.0
            if gap <= 0 or gap > 6:
                continue
            d = float(np.linalg.norm(t.p[0] - u.p[-1]))
            if d > 1.5 + 7.0 * gap:
                continue
            s = d / (1.5 + 7.0 * gap) + gap / 6
            if s < coste:
                mejor, coste = c, s
        if mejor is not None:
            mejor.append(t)
        else:
            c = [t]
            cadenas.append(c)
            abiertas.append(c)
    return cadenas


# ---------------------------------------------------------------------------
# 3. Equipos por el color
# ---------------------------------------------------------------------------


def equipos(trozos: list[Trozo], escala: np.ndarray):
    """grupo por trozo: 0/1 (camisetas), 2 portero, 3 árbitro."""
    grupo: dict[int, int] = {}
    jug = [t for t in trozos if t.clase_mayor() == CLASE_JUGADOR and len(t.f) >= 3]
    if len(jug) >= 2:
        X = np.array([t.color_medio() / escala for t in jug], np.float32)
        pesos = np.array([len(t.f) for t in jug])
        crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-4)
        # k-medias ponderado a lo bruto: cada trozo repetido según su largo (tope 8).
        rep = np.repeat(X, np.minimum(8, np.maximum(1, pesos // 3)), axis=0)
        _, _, centros = cv2.kmeans(rep, 2, None, crit, 8, cv2.KMEANS_PP_CENTERS)
        for t, x in zip(jug, X):
            d = np.linalg.norm(centros - x, axis=1)
            grupo[t.id] = int(np.argmin(d))
    for t in trozos:
        if t.id in grupo:
            continue
        c = t.clase_mayor()
        grupo[t.id] = 2 if c == CLASE_PORTERO else 3 if c == CLASE_ARBITRO else (grupo.get(t.id, 3))
    return grupo


# ---------------------------------------------------------------------------
# Utilidades de tiempo
# ---------------------------------------------------------------------------


def posicion_en(c: list[Trozo], f: float, max_hueco: float = 12):
    """Posición de una cadena en el fotograma f si hay detección a menos de max_hueco fotogramas (interpolada)."""
    for t in c:
        if t.f[0] - max_hueco <= f <= t.f[-1] + max_hueco:
            fs = t.f
            i = int(np.searchsorted(fs, f))
            if i < len(fs) and fs[i] == f:
                return t.p[i]
            if 0 < i < len(fs):
                a, b = fs[i - 1], fs[i]
                if b - a <= 2 * max_hueco:
                    w = (f - a) / (b - a)
                    return t.p[i - 1] * (1 - w) + t.p[i] * w
            if i == 0 and fs[0] - f <= max_hueco:
                return t.p[0]
            if i == len(fs) and f - fs[-1] <= max_hueco:
                return t.p[-1]
    return None


def gira(p, L, W, r):
    return p if not r else np.array([L - p[0], W - p[1]])


def opta_a_metros(x, y, ataca_derecha: bool, L, W):
    """Opta (0-100 hacia la portería del que hace la acción, y=0 su banda derecha) → metros del marco del clip."""
    if ataca_derecha:
        return np.array([x * L / 100, W * (1 - y / 100)])
    return np.array([L - x * L / 100, W * y / 100])


# ---------------------------------------------------------------------------
# Principal
# ---------------------------------------------------------------------------


def main() -> int:
    cr = dict(np.load(sys.argv[1]))
    ent = json.loads(Path(sys.argv[2]).read_text("utf8"))
    salida = Path(sys.argv[3])
    L, W = float(ent["campo"]["largo"]), float(ent["campo"]["ancho"])
    fps = float(cr["fps"])
    n = int(cr["n"])

    flin = Path(sys.argv[1].replace(".npz", "-lineas.npz"))
    lin = dict(np.load(flin)) if flin.exists() else ({k: cr[k] for k in ("lin_f", "lin_m", "lin_v", "lin_forma")} if "lin_f" in cr else None)
    Hs, info_h = homografias(cr, lin, L, W)
    trozos, balon_v, escala = sigue(cr, Hs, L, W)
    grupo = equipos(trozos, escala)
    cadenas = cose(trozos, grupo)
    gcad = [grupo[c[0].id] for c in cadenas]

    # ---------------- 4. reloj, sentido y equipos con Opta ----------------
    ataca = ent["ataca"]  # el equipo que remata: ataca hacia la derecha en el marco de salida
    inicio_nominal = float(ent["segundo"]) - float(ent.get("antes", 10))
    eventos = [e for e in ent["eventos"] if e.get("x") is not None and e["tipo"] in ON_BALL]
    portero_de = {}
    for pid, j in ent["jugadores"].items():
        if (j.get("puesto") or "").lower().startswith("goal"):
            portero_de.setdefault(j["equipo"], pid)
    equipos_ids = sorted({j["equipo"] for j in ent["jugadores"].values()})
    otro = next((e for e in equipos_ids if e != ataca), None)

    def coste(desfase, r, mapa):
        """Mediana de la distancia de cada evento de Opta al jugador más cercano de su equipo (vídeo)."""
        ds = []
        for e in eventos:
            f = (e["t"] - (inicio_nominal + desfase)) * fps
            if f < 0 or f >= n:
                continue
            obj = opta_a_metros(e["x"], e["y"], e["equipo"] == ataca, L, W)
            g = mapa.get(e["equipo"])
            mejor = 99.0
            for c, gc in zip(cadenas, gcad):
                if gc != g and not (gc == 2):
                    continue
                p = posicion_en(c, f, 6)
                if p is None:
                    continue
                mejor = min(mejor, float(np.linalg.norm(gira(p, L, W, r) - obj)))
            if mejor < 99:
                ds.append(min(mejor, 15.0))
        return (float(np.mean(ds)) if len(ds) >= 3 else 99.0), len(ds)

    # El corte de ProVision empieza en el principio de un trozo de HLS: suele arrancar 1-2 s antes de lo pedido.
    PREVIO = -1.5
    REJILLA = np.arange(-4.5, 1.51, 0.25)
    mejor = (99.0, 0, PREVIO, 0, {})
    if eventos and otro:
        for r in (0, 1):
            for m in (0, 1):
                mapa = {ataca: m, otro: 1 - m}
                for desfase in REJILLA:
                    c, k = coste(desfase, r, mapa)
                    c += 0.25 * abs(desfase - PREVIO)
                    if c < mejor[0]:
                        mejor = (c, k, float(desfase), r, mapa)
    coste_opta, ev_usados, desfase_opta, giro_opta, mapa_opta = mejor
    if not mapa_opta and otro:
        mapa_opta = {ataca: 0, otro: 1}

    # ---------------- GPS: la verdad de los nuestros ----------------
    gps = ent.get("gps")
    nuestro = ent.get("castilla")
    gps_j = {}
    if gps:
        for pid, g in gps["jugadores"].items():
            arr = np.array([[np.nan, np.nan] if q is None else q for q in g["pos"]], np.float64)
            # Opta-GPS (0-100, el Castilla hacia la derecha) → metros del marco del clip.
            m = np.c_[arr[:, 0] * L / 100, W * (1 - arr[:, 1] / 100)]
            if nuestro != ataca:
                m = np.c_[L - m[:, 0], W - m[:, 1]]
            gps_j[pid] = m

    def gps_en(pid, t_opta):
        g = gps_j[pid]
        u = (t_opta - gps["ini"]) * gps["hz"]
        i = int(math.floor(u))
        if i < 0 or i + 1 >= len(g):
            return None
        a, b = g[i], g[i + 1]
        if np.isnan(a).any() or np.isnan(b).any():
            return None
        w = u - i
        return a * (1 - w) + b * w

    def error_nn(desfase, r, gn, paso=6):
        """Sin saber quién es quién: de cada nuestro con GPS, el visto de su equipo más cercano (tope 12 m)."""
        ds = []
        for f in range(0, n, paso):
            t_o = inicio_nominal + desfase + f / fps
            vis = [gira(p, L, W, r) for c, gc in zip(cadenas, gcad) if gc in (gn, 2) for p in [posicion_en(c, f, 3)] if p is not None]
            if not vis:
                continue
            V = np.array(vis)
            for pid in gps_j:
                q = gps_en(pid, t_o)
                if q is None:
                    continue
                dmin = float(np.min(np.linalg.norm(V - q, axis=1)))
                if dmin < 12:
                    ds.append(dmin)
        return ds

    # Con GPS, el reloj, el sentido y qué color es el Castilla salen del GPS (es la verdad del partido, ya
    # cuadrada con Opta a ±1 s); el de Opta se calcula igual y se compara: es lo que vale en los clips sin GPS.
    desfase_gps, giro_gps, mapa_gps, err_reloj = None, None, None, None
    if gps_j and otro and nuestro:
        mejor_g = (99.0, None, None, None)
        for r in (0, 1):
            for m in (0, 1):
                mapa = {ataca: m, otro: 1 - m}
                for desfase in REJILLA:
                    ds = error_nn(desfase, r, mapa[nuestro])
                    if len(ds) >= 20:
                        # Mismo empuje hacia el arranque habitual del corte que en Opta: el GPS está cuadrado con
                        # Opta al segundo, así que un desfase lejos del habitual sólo gana si encaja claramente mejor.
                        c = float(np.median(ds)) + 0.25 * abs(desfase - PREVIO)
                        if c < mejor_g[0]:
                            mejor_g = (c, float(desfase), r, mapa)
        if mejor_g[1] is not None:
            _, desfase_gps, giro_gps, mapa_gps = mejor_g
            err_reloj = abs(desfase_gps - desfase_opta)
    if mapa_gps is not None:
        desfase, giro, mapa = desfase_gps, giro_gps, mapa_gps
    else:
        desfase, giro, mapa = desfase_opta, giro_opta, mapa_opta
    grupo_de_equipo = mapa
    equipo_de_grupo = {v: k for k, v in mapa.items()}
    # Lo que habría salido sin GPS (reloj, sentido y colores de Opta), medido contra el GPS.
    nn_con_gps = error_nn(desfase, giro, mapa[nuestro], 3) if mapa_gps is not None else []
    nn_sin_gps = error_nn(desfase_opta, giro_opta, mapa_opta[nuestro], 3) if (mapa_gps is not None and nuestro in mapa_opta) else []

    inicio = inicio_nominal + desfase  # segundo de Opta del fotograma 0

    # ---------------- 5. quién es quién ----------------
    ident: dict[int, dict] = {}
    # a) GPS para los nuestros: coste = distancia media en los instantes comunes.
    errores_gps = defaultdict(list)
    if gps_j and nuestro in grupo_de_equipo:
        gn = grupo_de_equipo[nuestro]
        idx_c = [i for i, g in enumerate(gcad) if g in (gn, 2)]
        pids = list(gps_j)
        pares = []
        for i in idx_c:
            for pid in pids:
                ds = []
                for f in range(0, n, 3):
                    p = posicion_en(cadenas[i], f, 3)
                    if p is None:
                        continue
                    q = gps_en(pid, inicio + f / fps)
                    if q is None:
                        continue
                    ds.append(float(np.linalg.norm(gira(p, L, W, giro) - q)))
                if len(ds) >= 6:
                    pares.append((float(np.median(ds)), i, pid, len(ds)))
        pares.sort()
        ocupado: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for d, i, pid, k in pares:
            if d > 7 or i in ident:
                continue
            ini_f = cadenas[i][0].f[0]
            fin_f = cadenas[i][-1].f[-1]
            if any(not (fin_f < a or ini_f > b) for a, b in ocupado[pid]):
                continue
            ocupado[pid].append((ini_f, fin_f))
            ident[i] = {"id": pid, "fuente": "gps"}
        # Error frente al GPS, por jugador y muestra (con el reloj de Opta).
        for i, v in ident.items():
            pid = v["id"]
            for f in range(0, n, 5):
                p = posicion_en(cadenas[i], f, 3)
                if p is None:
                    continue
                q = gps_en(pid, inicio + f / fps)
                if q is None:
                    continue
                errores_gps[pid].append(float(np.linalg.norm(gira(p, L, W, giro) - q)))

    # b) Opta: el que hace la acción, en su sitio y su segundo (votos).
    votos: dict[int, Counter] = defaultdict(Counter)
    for e in eventos:
        f = (e["t"] - inicio) * fps
        if f < 0 or f >= n or not e.get("jugador"):
            continue
        obj = opta_a_metros(e["x"], e["y"], e["equipo"] == ataca, L, W)
        g = grupo_de_equipo.get(e["equipo"])
        cerca = []
        for i, (c, gc) in enumerate(zip(cadenas, gcad)):
            if gc not in (g, 2):
                continue
            p = posicion_en(c, f, 6)
            if p is None:
                continue
            d = float(np.linalg.norm(gira(p, L, W, giro) - obj))
            if d <= 5:
                cerca.append((d, i))
        if cerca:
            cerca.sort()
            votos[cerca[0][1]][e["jugador"]] += 1
    usados = {v["id"] for v in ident.values()}
    for i, cnt in sorted(votos.items(), key=lambda kv: -max(kv[1].values())):
        if i in ident:
            continue
        pid, k = cnt.most_common(1)[0]
        if pid in usados:
            continue
        ident[i] = {"id": pid, "fuente": "opta"}
        usados.add(pid)
    # c) Porteros: el del equipo que defiende esa portería.
    for i, (c, gc) in enumerate(zip(cadenas, gcad)):
        if gc != 2 or i in ident:
            continue
        x = float(np.median([gira(p, L, W, giro)[0] for t in c for p in t.p]))
        eq = otro if x > L / 2 else ataca  # el que ataca a la derecha defiende la de la izquierda
        pid = portero_de.get(eq)
        if pid and pid not in usados:
            ident[i] = {"id": pid, "fuente": "opta"}
            usados.add(pid)

    # ---------------- 7. salida a 10 Hz ----------------
    dur = n / fps
    ns = int(math.floor(dur * HZ))
    tiempos = np.arange(ns) / HZ
    jugadores_out = []

    def codifica(x, y):
        xq = int(round((min(max(x, -5), 115) + 5) * 4))
        yq = int(round((min(max(y, -5), 75) + 5) * 4))
        v = xq * 320 + yq
        return ALFA[v // 4096] + ALFA[(v // 64) % 64] + ALFA[v % 64]

    def serie(c: list[Trozo]):
        fs = np.concatenate([np.array(t.f) for t in c]).astype(float)
        ps = np.concatenate([np.array(t.p) for t in c])
        ps = np.array([gira(p, L, W, giro) for p in ps])
        orden = np.argsort(fs)
        fs, ps = fs[orden], ps[orden]
        ts = fs / fps
        pos = np.full((ns, 2), np.nan)
        est = ["~"] * ns
        for k, t in enumerate(tiempos):
            i = int(np.searchsorted(ts, t))
            if i < len(ts) and abs(ts[i] - t) < 1e-6:
                pos[k], est[k] = ps[i], "v"
                continue
            if 0 < i < len(ts):
                a, b = ts[i - 1], ts[i]
                w = (t - a) / (b - a)
                pos[k] = ps[i - 1] * (1 - w) + ps[i] * w
                est[k] = "v" if b - a <= 0.5 else "e"
            elif i == len(ts) and t - ts[-1] <= 2.0:
                pos[k], est[k] = ps[-1], "e"
            elif i == 0 and ts[0] - t <= 1.0:
                pos[k], est[k] = ps[0], "e"
        # Suavizado 0,5 s en lo visto (los pies saltan medio metro de un fotograma a otro).
        lisa = pos.copy()
        for k in range(ns):
            if est[k] != "v":
                continue
            ven = [j for j in range(max(0, k - 2), min(ns, k + 3)) if est[j] == "v"]
            lisa[k] = np.mean(pos[ven], axis=0)
        return lisa, est

    def cifras(pos, est, valen=("v",)):
        """Velocidad, metros, HSR y sprints de una serie de 10 Hz.

        El sitio del vídeo tiembla ±0,5 m de un fotograma a otro (la caja del
        detector y la calibración): derivado en 0,2 s daba 30 km/h a gente
        parada. Se suaviza 1 s (media centrada sólo con muestras de verdad) y
        la velocidad se mide sobre 1 s; tope 34 km/h.
        """
        ok = np.array([e in valen for e in est]) & ~np.isnan(pos).any(axis=1)
        w = HZ // 2
        suave = np.full_like(pos, np.nan)
        for k in range(ns):
            a, b = max(0, k - w), min(ns, k + w + 1)
            if ok[k] and ok[a:b].sum() >= (b - a) * 0.8:
                suave[k] = pos[a:b][ok[a:b]].mean(axis=0)
        v = np.full(ns, np.nan)
        for k in range(w, ns - w):
            p0, p1 = suave[k - w], suave[k + w]
            if not (np.isnan(p0).any() or np.isnan(p1).any()):
                v[k] = float(np.linalg.norm(p1 - p0)) / (2 * w / HZ) * 3.6
        v = np.where(v > 34, np.nan, v)
        metros = 0.0
        hsr = 0.0
        for k in range(1, ns):
            if not np.isnan(suave[k]).any() and not np.isnan(suave[k - 1]).any():
                d = float(np.linalg.norm(suave[k] - suave[k - 1]))
                if d < 1.0:
                    metros += d
                    if not np.isnan(v[k]) and v[k] > 19.8:
                        hsr += d
        sprints = []
        k = 0
        while k < ns:
            if not np.isnan(v[k]) and v[k] > 25.2:
                j = k
                while j + 1 < ns and not np.isnan(v[j + 1]) and v[j + 1] > 25.2:
                    j += 1
                if (j - k + 1) / HZ >= 1.0:
                    sprints.append([round(k / HZ, 1), round(j / HZ, 1), round(float(np.nanmax(v[k : j + 1])), 1)])
                k = j + 1
            else:
                k += 1
        visto = sum(1 for e in est if e == "v") / HZ
        vmax = float(np.nanmax(v)) if np.isfinite(v).any() else None
        return v, round(metros, 1), round(hsr, 1), sprints, round(visto, 1), (round(vmax, 1) if vmax else None)

    def serie_gps(pid):
        """El GPS de uno de los nuestros a 10 Hz en el tiempo del clip (para sus cifras: es la medida buena)."""
        g = np.full((ns, 2), np.nan)
        for k in range(ns):
            q = gps_en(pid, inicio + tiempos[k])
            if q is not None:
                g[k] = q
        return g, ["g" if not np.isnan(g[k]).any() else "~" for k in range(ns)]

    # Juntar las cadenas del mismo jugador identificado.
    por_id: dict[str, list[int]] = defaultdict(list)
    sueltas = []
    for i in range(len(cadenas)):
        if i in ident:
            por_id[ident[i]["id"]].append(i)
        else:
            sueltas.append(i)
    grupos_finales = [(pid, idxs) for pid, idxs in por_id.items()] + [(None, [i]) for i in sueltas]

    for pid, idxs in grupos_finales:
        c = [t for i in idxs for t in cadenas[i]]
        pos, est = serie(c)
        v, metros, hsr, sprints, visto, vmax = cifras(pos, est)
        de_cifras = "video"
        if pid and pid in gps_j:
            gpos, gest = serie_gps(pid)
            if gest.count("g") >= HZ * 2:
                v, metros, hsr, sprints, _, vmax = cifras(gpos, gest, ("g",))
                de_cifras = "gps"
        if visto < 1.0:
            continue
        g = Counter(gcad[i] for i in idxs).most_common(1)[0][0]
        if pid:
            info = ent["jugadores"].get(pid, {})
            eq = info.get("equipo") or equipo_de_grupo.get(g)
        else:
            info = {}
            eq = equipo_de_grupo.get(g) if g in (0, 1) else ("arb" if g == 3 else None)
            if g == 2:
                x = float(np.nanmedian(pos[:, 0]))
                eq = otro if x > L / 2 else ataca
        err = errores_gps.get(pid) if pid else None
        jugadores_out.append(
            {
                "eq": eq,
                "por": bool(g == 2 or (info.get("puesto") or "").lower().startswith("goal")),
                "id": pid,
                "nombre": info.get("nombre", ""),
                "dorsal": str(info.get("dorsal") or ""),
                "fuente": ident[idxs[0]]["fuente"] if pid else "",
                "pos": "".join("~~~" if est[k] == "~" or np.isnan(pos[k]).any() else codifica(*pos[k]) for k in range(ns)),
                "est": "".join(est),
                "vel": [None if np.isnan(x) else round(float(x), 1) for x in v],
                "cifras": de_cifras,
                "vmax": vmax,
                "metros": metros,
                "hsr": hsr,
                "sprints": sprints,
                "visto": visto,
                "error": round(float(np.median(err)), 2) if err else None,
            }
        )

    # Los nuestros que el GPS tiene y el vídeo no ve: su GPS, marcado como tal.
    vistos_ids = {j["id"] for j in jugadores_out if j["id"]}
    for pid in gps_j:
        if pid in vistos_ids:
            continue
        info = ent["jugadores"].get(pid, {})
        txt, est = [], []
        for k in range(ns):
            q = gps_en(pid, inicio + tiempos[k])
            if q is None:
                txt.append("~~~")
                est.append("~")
            else:
                txt.append(codifica(*q))
                est.append("g")
        if all(e == "~" for e in est):
            continue
        gpos, gest = serie_gps(pid)
        v, metros, hsr, sprints, _, vmax = cifras(gpos, gest, ("g",))
        jugadores_out.append({"eq": nuestro, "por": (info.get("puesto") or "").lower().startswith("goal"), "id": pid, "nombre": info.get("nombre", ""), "dorsal": str(info.get("dorsal") or ""), "fuente": "gps", "pos": "".join(txt), "est": "".join(est), "vel": [None if np.isnan(x) else round(float(x), 1) for x in v], "cifras": "gps", "vmax": vmax, "metros": metros, "hsr": hsr, "sprints": sprints, "visto": 0, "error": None})

    # ---------------- el balón ----------------
    # Vídeo: a ras de suelo (si va alto el sitio proyectado se aleja: se tira lo que salta > 35 m/s).
    claves_b = []
    ult = None
    for f, x, y, cf in balon_v:
        p = gira(np.array([x, y]), L, W, giro)
        if not (-2 < p[0] < L + 2 and -2 < p[1] < W + 2):
            continue
        if ult is not None:
            dt = (f - ult[0]) / fps
            if dt > 0 and np.linalg.norm(p - ult[1]) / dt > 35 and cf < 0.5:
                continue
        claves_b.append((f / fps, p, "v"))
        ult = (f, p)
    for e in eventos:
        t = e["t"] - inicio
        if 0 <= t <= dur:
            claves_b.append((t, opta_a_metros(e["x"], e["y"], e["equipo"] == ataca, L, W), "o"))
    claves_b.sort(key=lambda z: z[0])
    bpos, best = [], []
    for t in tiempos:
        cerca = [z for z in claves_b if abs(z[0] - t) <= 0.06]
        if cerca:
            z = min(cerca, key=lambda z: (z[2] != "o", abs(z[0] - t)))
            bpos.append(codifica(*z[1]))
            best.append(z[2])
            continue
        antes = [z for z in claves_b if z[0] < t]
        despues = [z for z in claves_b if z[0] > t]
        if antes and despues and despues[0][0] - antes[-1][0] <= 3:
            a, b = antes[-1], despues[0]
            w = (t - a[0]) / (b[0] - a[0])
            q = a[1] * (1 - w) + b[1] * w
            bpos.append(codifica(*q))
            best.append("e")
        else:
            bpos.append("~~~")
            best.append("~")

    # ---------------- 6. calidad ----------------
    todos_err = [d for v in errores_gps.values() for d in v]
    cal_gps = None
    if todos_err:
        por_j = {pid: round(float(np.median(v)), 2) for pid, v in errores_gps.items() if len(v) >= 4}
        cal_gps = {
            "mediana": round(float(np.median(todos_err)), 2),
            "p90": round(float(np.percentile(todos_err, 90)), 2),
            "muestras": len(todos_err),
            "jugadores": len(por_j),
            "por_jugador": por_j,
            "cercano": round(float(np.median(nn_con_gps)), 2) if nn_con_gps else None,
            "sin_gps": {
                "cercano": round(float(np.median(nn_sin_gps)), 2) if nn_sin_gps else None,
                "p90": round(float(np.percentile(nn_sin_gps, 90)), 2) if nn_sin_gps else None,
                "mismo_sentido": bool(giro_opta == giro_gps and mapa_opta == mapa_gps),
            },
            "reloj_gps": desfase_gps,
        }
    con_campo = info_h["con_campo"] / max(1, n)
    vistos = [j for j in jugadores_out if j["visto"] >= 1]
    if cal_gps:
        if cal_gps["mediana"] <= 3.0 and cal_gps["p90"] <= 6.5 and cal_gps["jugadores"] >= 4:
            estado = "verificada"
        elif cal_gps["mediana"] <= 4.5 and cal_gps["p90"] <= 9.0 and cal_gps["jugadores"] >= 4:
            estado = "estimada"
        else:
            estado = "descartada"
        motivo = f"mediana {cal_gps['mediana']} m y p90 {cal_gps['p90']} m frente al GPS de {cal_gps['jugadores']} de los nuestros"
    else:
        ok = con_campo >= 0.6 and coste_opta <= 4.5 and ev_usados >= 3 and len(vistos) >= 8
        estado = "estimada" if ok else "descartada"
        motivo = f"campo reconocido en el {round(con_campo * 100)} % de los fotogramas; cada acción de Opta a {coste_opta:.1f} m (media) del jugador visto más cercano de su equipo, en {ev_usados} acciones"

    # Metros → píxeles por muestra (30/12/2026, Decisiones con balón en vídeo):
    # la inversa de «campo ← imagen» de ese fotograma, en el marco de salida
    # (girado si hace falta), normalizada a h33 = 1; None si el plano no es del campo.
    G = np.array([[-1.0, 0, L], [0, -1.0, W], [0, 0, 1.0]]) if giro else np.eye(3)
    hv = []
    for k in range(ns):
        f = min(n - 1, int(round(k / HZ * fps)))
        Hf = Hs[f]
        if Hf is None:
            hv.append(None)
            continue
        try:
            Hi = np.linalg.inv(G @ Hf)
        except np.linalg.LinAlgError:
            hv.append(None)
            continue
        if abs(Hi[2, 2]) < 1e-9:
            hv.append(None)
            continue
        Hi = Hi / Hi[2, 2]
        hv.append([round(float(v), 6) for v in Hi.flatten()[:8]])
    ancho_img, alto_img = (int(v) for v in cr["tam"])

    doc = {
        "v": 1,
        "hz": HZ,
        "imagen": {"ancho": ancho_img, "alto": alto_img, "hv": hv},
        "n": ns,
        "t0": round(inicio, 2),
        "video0": 0.0,
        "campo": {"largo": L, "ancho": W},
        "ataca": ataca,
        "codigo": "3 letras por punto: n = xq*320 + yq en base 64 (ALFA), xq = (x+5)*4, yq = (y+5)*4 en metros; ~~~ sin dato. est: v vista, e estimada, g GPS, ~ nada",
        "jugadores": jugadores_out,
        "balon": {"pos": "".join(bpos), "est": "".join(best)},
        "calidad": {
            "estado": estado,
            "motivo": motivo,
            "gps": cal_gps,
            "opta": {"distancia_media": round(coste_opta, 2) if coste_opta < 99 else None, "acciones": ev_usados, "desfase": desfase_opta},
            "reloj": {"usado": "gps" if mapa_gps is not None else "opta", "opta": desfase_opta, "gps": desfase_gps, "diferencia": err_reloj},
            "campo": {**info_h, "cobertura": round(con_campo, 3)},
            "vistos": len(vistos),
        },
    }
    doc = sin_nan(doc)
    salida.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), "utf8")
    resumen = {"estado": estado, "motivo": motivo, "vistos": len(vistos), "cobertura": round(con_campo, 2), "reloj": doc["calidad"]["reloj"], "giro": giro, "bytes": salida.stat().st_size}
    if cal_gps:
        resumen["gps"] = {k: cal_gps[k] for k in ("mediana", "p90", "jugadores", "muestras", "cercano", "sin_gps")}
    print(json.dumps(sin_nan(resumen), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
