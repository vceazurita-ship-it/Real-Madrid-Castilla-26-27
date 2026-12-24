"""
CALIBRACIÓN DE LA CÁMARA CON LAS LÍNEAS DEL CAMPO (24/12/2026).

El detector de puntos clave de Roboflow acierta la zona pero en los campos de
Primera RFEF (plano más bajo, cámaras de esquina, rayas gastadas) confunde la
etiqueta de varios puntos: una homografía sacada sólo de ellos se va metros.
Aquí los puntos clave sólo PROPONEN hipótesis y deciden las rayas blancas:

  · máscara de las rayas blancas de cada fotograma (crestas finas más claras
    que el césped por los dos lados, dentro de la mancha de césped más grande,
    sin jugadores ni marcador) y su transformada de distancia;
  · cada hipótesis (4 puntos clave al azar, también con el campo dado la
    vuelta, o la homografía del fotograma anterior movida con el flujo
    óptico) se puntúa en los dos sentidos: rayas del modelo → raya vista
    (chamfer) y raya vista → raya del modelo, más el acuerdo del césped;
  · la mejor se afina con Levenberg-Marquardt (8 parámetros) sobre lo mismo.

Las cuentas van en una imagen de 640 × 360.
"""

from __future__ import annotations

import cv2
import numpy as np

ANCHO = 640
TOPE = 8.0  # píxeles: más lejos de una raya cuenta igual


def cesped_grande(img: np.ndarray) -> np.ndarray:
    """El césped del campo (0/255) a la resolución de la imagen: la mancha verde más grande, con los jugadores rellenos."""
    h, w = img.shape[:2]
    p = cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    hsv = cv2.cvtColor(p, cv2.COLOR_BGR2HSV)
    verde = cv2.inRange(hsv, (33, 45, 35), (90, 255, 255))
    verde = cv2.morphologyEx(verde, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, et, st, _ = cv2.connectedComponentsWithStats(verde, connectivity=8)
    if n <= 1:
        return np.zeros((h, w), np.uint8)
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    m = np.where(et == k, 255, 0).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    # Agujeros (jugadores, rayas): todo lo encerrado por el césped es césped.
    relleno = m.copy()
    borde = np.zeros((m.shape[0] + 2, m.shape[1] + 2), np.uint8)
    cv2.floodFill(relleno, borde, (0, 0), 255) if m[0, 0] == 0 else None
    m = m | (255 - relleno) if m[0, 0] == 0 else m
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_NEAREST)


def mascara_lineas(img: np.ndarray, cajas: np.ndarray | None = None, campo: np.ndarray | None = None) -> np.ndarray:
    """Rayas blancas del césped (uint8 0/255) a 640 px de ancho.

    A resolución completa: una raya es una cresta fina más clara que el césped
    de los dos lados (una sombra sólo lo es por uno), poco saturada y alargada;
    los jugadores son manchas compactas y se tiran por su grosor. Sólo dentro
    del césped del campo (la grada y las vallas quedan fuera).
    """
    h, w = img.shape[:2]
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    if campo is None:
        campo = cesped_grande(img)
    campo = cv2.dilate(campo, np.ones((7, 7), np.uint8))
    luz = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2LAB)[:, :, 0].astype(np.float32), (3, 3), 0)
    k = 4
    arriba = np.roll(luz, k, axis=0)
    abajo = np.roll(luz, -k, axis=0)
    izq = np.roll(luz, k, axis=1)
    der = np.roll(luz, -k, axis=1)
    cresta = np.maximum(np.minimum(luz - arriba, luz - abajo), np.minimum(luz - izq, luz - der))
    m = ((cresta > 7) & (campo > 0) & (hsv[:, :, 1] < 120)).astype(np.uint8) * 255
    m[: int(0.12 * h), : int(0.45 * w)] = 0  # marcador
    if cajas is not None:
        for x1, y1, x2, y2 in cajas:
            m[max(0, int(y1) - 3) : int(y2) + 4, max(0, int(x1) - 3) : int(x2) + 4] = 0
    n, et, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    largo = np.maximum(st[:, cv2.CC_STAT_WIDTH], st[:, cv2.CC_STAT_HEIGHT]).astype(np.float32)
    grosor = st[:, cv2.CC_STAT_AREA] / np.maximum(1.0, largo)
    vale = (largo >= 20) & (grosor <= 4.0)
    vale[0] = False
    m = np.where(vale[et], 255, 0).astype(np.uint8)
    esc = ANCHO / w
    p = cv2.resize(cv2.dilate(m, np.ones((2, 2), np.uint8)), (ANCHO, int(round(h * esc))), interpolation=cv2.INTER_AREA)
    return np.where(p > 40, 255, 0).astype(np.uint8)


def mascara_cesped(img: np.ndarray, campo: np.ndarray | None = None) -> np.ndarray:
    """El césped del campo (0/1) a 640 px."""
    h, w = img.shape[:2]
    if campo is None:
        campo = cesped_grande(img)
    return (cv2.resize(campo, (ANCHO, int(round(h * ANCHO / w))), interpolation=cv2.INTER_NEAREST) > 0).astype(np.uint8)


def segmentos(L: float, W: float):
    """Rayas rectas del campo (pares de puntos) y círculos/arcos (centro, radio, signo del arco: 0 entero, +1/-1 arco del área)."""
    pa, pw, ga, gw, cr = 16.5, 40.32, 5.5, 18.32, 9.15
    m = W / 2
    rectas = np.array(
        [
            ((0, 0), (L, 0)), ((0, W), (L, W)), ((0, 0), (0, W)), ((L, 0), (L, W)), ((L / 2, 0), (L / 2, W)),
            ((0, m - pw / 2), (pa, m - pw / 2)), ((pa, m - pw / 2), (pa, m + pw / 2)), ((0, m + pw / 2), (pa, m + pw / 2)),
            ((L, m - pw / 2), (L - pa, m - pw / 2)), ((L - pa, m - pw / 2), (L - pa, m + pw / 2)), ((L, m + pw / 2), (L - pa, m + pw / 2)),
            ((0, m - gw / 2), (ga, m - gw / 2)), ((ga, m - gw / 2), (ga, m + gw / 2)), ((0, m + gw / 2), (ga, m + gw / 2)),
            ((L, m - gw / 2), (L - ga, m - gw / 2)), ((L - ga, m - gw / 2), (L - ga, m + gw / 2)), ((L, m + gw / 2), (L - ga, m + gw / 2)),
        ],
        np.float64,
    )
    circulos = [((L / 2, m), cr, 0), ((11.0, m), cr, 1), ((L - 11.0, m), cr, -1)]
    return rectas, circulos


def distancia_a_rayas(p: np.ndarray, rectas: np.ndarray, circulos) -> np.ndarray:
    """Metros de cada punto del campo a la raya más cercana."""
    a = rectas[:, 0][None]
    b = rectas[:, 1][None]
    ab = b - a
    t = np.clip(np.sum((p[:, None] - a) * ab, axis=2) / np.maximum(1e-9, np.sum(ab * ab, axis=2)), 0, 1)
    d = np.linalg.norm(p[:, None] - (a + t[..., None] * ab), axis=2).min(axis=1)
    for (cx, cy), r, arco in circulos:
        dc = np.abs(np.hypot(p[:, 0] - cx, p[:, 1] - cy) - r)
        if arco:
            # Sólo la parte del arco fuera del área (x más allá de 16,5 m de la línea de gol).
            fuera = (p[:, 0] - cx) * arco > 9.15 * 0.6
            dc = np.where(fuera, dc, 99.0)
        d = np.minimum(d, dc)
    return d


def puntos_lineas(L: float, W: float, paso: float = 0.5) -> np.ndarray:
    """Las rayas del campo de verdad, muestreadas cada `paso` metros (x a lo largo, y desde la banda de arriba)."""
    pa, pw, ga, gw, cr = 16.5, 40.32, 5.5, 18.32, 9.15
    m = W / 2
    segs = [
        ((0, 0), (L, 0)), ((0, W), (L, W)), ((0, 0), (0, W)), ((L, 0), (L, W)), ((L / 2, 0), (L / 2, W)),
        ((0, m - pw / 2), (pa, m - pw / 2)), ((pa, m - pw / 2), (pa, m + pw / 2)), ((0, m + pw / 2), (pa, m + pw / 2)),
        ((L, m - pw / 2), (L - pa, m - pw / 2)), ((L - pa, m - pw / 2), (L - pa, m + pw / 2)), ((L, m + pw / 2), (L - pa, m + pw / 2)),
        ((0, m - gw / 2), (ga, m - gw / 2)), ((ga, m - gw / 2), (ga, m + gw / 2)), ((0, m + gw / 2), (ga, m + gw / 2)),
        ((L, m - gw / 2), (L - ga, m - gw / 2)), ((L - ga, m - gw / 2), (L - ga, m + gw / 2)), ((L, m + gw / 2), (L - ga, m + gw / 2)),
    ]
    pts = []
    for (x1, y1), (x2, y2) in segs:
        n = max(2, int(np.hypot(x2 - x1, y2 - y1) / paso))
        pts.append(np.c_[np.linspace(x1, x2, n), np.linspace(y1, y2, n)])
    a = np.linspace(0, 2 * np.pi, int(2 * np.pi * cr / paso))
    pts.append(np.c_[L / 2 + cr * np.cos(a), m + cr * np.sin(a)])
    # Los arcos del área (la parte fuera del área: |ángulo| < 53°).
    a = np.linspace(-0.927, 0.927, 24)
    pts.append(np.c_[11 + cr * np.cos(a), m + cr * np.sin(a)])
    pts.append(np.c_[L - 11 - cr * np.cos(a), m + cr * np.sin(a)])
    return np.vstack(pts)


def proyecta(G: np.ndarray, pts: np.ndarray):
    """Campo → imagen (640 px) con la homografía G; devuelve puntos y si están delante de la cámara."""
    q = np.c_[pts, np.ones(len(pts))] @ G.T
    delante = q[:, 2] > 1e-6
    return q[:, :2] / np.where(np.abs(q[:, 2:3]) < 1e-9, 1e-9, q[:, 2:3]), delante


# ---------------------------------------------------------------------------
# El modelo de rayas y cómo casa con una imagen
# ---------------------------------------------------------------------------


class ModeloRayas:
    """Las rayas del campo (muestras cada 0,5 m) y cómo se miden contra una imagen de 640 px."""

    def __init__(self, L: float, W: float):
        self.L, self.W = L, W
        self.modelo = puntos_lineas(L, W)
        gx, gy = np.meshgrid(np.linspace(8, ANCHO - 8, 48), np.linspace(70, 352, 27))
        self.rejilla = np.c_[gx.ravel(), gy.ravel()]
        self.rectas, self.circulos = segmentos(L, W)
        self.rng = np.random.default_rng(7)

    def pixeles(self, mascara: np.ndarray, maximo: int = 350) -> np.ndarray:
        """Una muestra de los píxeles de raya (640 px)."""
        ys, xs = np.nonzero(mascara)
        if len(xs) > maximo:
            k = self.rng.choice(len(xs), maximo, replace=False)
            xs, ys = xs[k], ys[k]
        return np.c_[xs, ys].astype(np.float64)

    def a_rayas(self, G: np.ndarray, px: np.ndarray) -> np.ndarray:
        """De cada píxel de raya visto, a cuántos píxeles queda la raya del modelo más cercana (tope TOPE), medido en el campo."""
        if not len(px):
            return np.zeros(0)
        try:
            Gi = np.linalg.inv(G)
        except np.linalg.LinAlgError:
            return np.full(len(px), TOPE)

        def campo(pp):
            q = np.c_[pp, np.ones(len(pp))] @ Gi.T
            ok = q[:, 2] > 1e-9
            return q[:, :2] / np.where(ok, q[:, 2], 1)[:, None], ok

        p, ok = campo(px)
        px_x, _ = campo(px + [1.0, 0])
        px_y, _ = campo(px + [0, 1.0])
        # Metros por píxel en ese sitio (media de las dos direcciones).
        mpp = 0.5 * (np.linalg.norm(px_x - p, axis=1) + np.linalg.norm(px_y - p, axis=1))
        d = distancia_a_rayas(p, self.rectas, self.circulos) / np.maximum(mpp, 1e-3)
        return np.where(ok & (mpp < 5), np.minimum(d, TOPE), TOPE)

    # --- puntuación -------------------------------------------------------
    def chamfer(self, G: np.ndarray, dist: np.ndarray):
        q, delante = proyecta(G, self.modelo)
        h, w = dist.shape
        dentro = delante & (q[:, 0] >= 0) & (q[:, 0] < w - 1) & (q[:, 1] >= 0) & (q[:, 1] < h - 1)
        n = int(dentro.sum())
        if n < 30:
            return TOPE, n
        qi = q[dentro].astype(np.float32)
        d = cv2.remap(dist, qi[:, 0:1], qi[:, 1:2], cv2.INTER_LINEAR).reshape(-1)
        return float(np.mean(np.minimum(d, TOPE))), n

    def cesped(self, G: np.ndarray, verde: np.ndarray) -> float:
        """Acuerdo entre «dentro del campo (+4 m)» y «hay hierba» en una rejilla de la imagen."""
        try:
            Gi = np.linalg.inv(G)
        except np.linalg.LinAlgError:
            return 0.0
        q = np.c_[self.rejilla, np.ones(len(self.rejilla))] @ Gi.T
        ok = q[:, 2] > 0
        x = q[:, 0] / np.where(ok, q[:, 2], 1)
        y = q[:, 1] / np.where(ok, q[:, 2], 1)
        dentro = ok & (x > -4) & (x < self.L + 4) & (y > -3) & (y < self.W + 5)
        h, w = verde.shape
        g = verde[np.clip((self.rejilla[:, 1] * h / 360).astype(int), 0, h - 1), np.clip((self.rejilla[:, 0] * w / ANCHO).astype(int), 0, w - 1)] > 0
        return float(np.mean(dentro == g))


# ---------------------------------------------------------------------------


class Rayas:
    """Las rayas de UN fotograma: distancia, césped y píxeles, y cómo puntúa una homografía campo → imagen (640 px)."""

    def __init__(self, cam: "ModeloRayas", mascara: np.ndarray, verde: np.ndarray):
        self.cam = cam
        self.dist = cv2.distanceTransform(255 - mascara, cv2.DIST_L2, 3)
        self.verde = verde
        self.px = cam.pixeles(mascara)
        self.hay = len(self.px)

    def coste(self, G: np.ndarray) -> float:
        ch, n = self.cam.chamfer(G, self.dist)
        ce = self.cam.cesped(G, self.verde)
        ar = self.cam.a_rayas(G, self.px)
        c = (float(np.mean(ar)) if len(ar) else TOPE) / TOPE + 0.5 * ch / TOPE + 1.5 * (1 - ce) + (0.3 if n < 120 else 0.0)
        return c if np.isfinite(c) else 99.0

    def residuos(self, G: np.ndarray, sub: np.ndarray) -> np.ndarray:
        q, delante = proyecta(G, sub)
        h, w = self.dist.shape
        q = np.clip(np.where(delante[:, None], q, -10), 0, [w - 1.001, h - 1.001]).astype(np.float32)
        d = np.minimum(cv2.remap(self.dist, q[:, 0:1], q[:, 1:2], cv2.INTER_LINEAR).reshape(-1), TOPE) / TOPE * 0.7
        ar = self.cam.a_rayas(G, self.px) / TOPE * np.sqrt(len(d) / max(1, len(self.px)))
        return np.r_[d, ar]

    def afina(self, G: np.ndarray, iters: int = 8):
        """LM sobre los 8 parámetros con las DOS distancias (modelo → rayas y rayas → modelo): no se puede encoger."""
        G = G / G[2, 2]
        p = G.reshape(-1)[:8].copy()
        H = lambda pp: np.append(pp, 1.0).reshape(3, 3)  # noqa: E731
        mejor = self.coste(H(p))
        lam = 1e-2
        esc = np.abs(p) * 1e-4 + 1e-7
        for _ in range(iters):
            q, delante = proyecta(H(p), self.cam.modelo)
            h, w = self.dist.shape
            dentro = delante & (q[:, 0] >= 0) & (q[:, 0] < w - 1) & (q[:, 1] >= 0) & (q[:, 1] < h - 1)
            sub = self.cam.modelo[dentro]
            if len(sub) < 40:
                break
            r = self.residuos(H(p), sub)
            J = np.empty((len(r), 8))
            for k in range(8):
                dp = np.zeros(8)
                dp[k] = esc[k]
                J[:, k] = (self.residuos(H(p + dp), sub) - r) / esc[k]
            A = J.T @ J
            g = J.T @ r
            mejora = False
            while lam < 1e6:
                try:
                    paso = np.linalg.solve(A + lam * (np.diag(np.diag(A)) + 1e-9 * np.eye(8)), -g)
                except np.linalg.LinAlgError:
                    lam *= 10
                    continue
                c = self.coste(H(p + paso))
                if c < mejor:
                    p, mejor, lam, mejora = p + paso, c, max(1e-7, lam / 3), True
                    break
                lam *= 4
            if not mejora:
                break
        return H(p), mejor


def plausible_640(G: np.ndarray, L: float, W: float) -> bool:
    """Sin espejo, la banda de cerca más abajo que la de lejos y el campo delante de la cámara en la parte de abajo de la imagen."""
    try:
        Gi = np.linalg.inv(G)
    except np.linalg.LinAlgError:
        return False
    abajo = np.array([[ANCHO / 2, 340.0, 1.0], [80, 340.0, 1.0], [560, 340.0, 1.0]]) @ Gi.T
    if np.any(abajo[:, 2] <= 0):
        return False
    pts = abajo[:, :2] / abajo[:, 2:3]
    if not np.all((pts[:, 0] > -40) & (pts[:, 0] < L + 40) & (pts[:, 1] > -10) & (pts[:, 1] < W + 40)):
        return False
    # Orientación: en el punto del campo bajo el centro, +x va a la derecha y +y hacia abajo en la imagen.
    c = pts[0]
    q, d = proyecta(G, np.array([c, c + [1, 0], c + [0, 1]]))
    if not d.all():
        return False
    ex, ey = q[1] - q[0], q[2] - q[0]
    return bool(ex[0] * ey[1] - ex[1] * ey[0] > 0 and ey[1] > 0)


def hipotesis_de_puntos(kp: np.ndarray, modelo_kp: np.ndarray, rng: np.random.Generator, maximo: int = 220, umbral: float = 0.35):
    """Homografías campo → imagen (640 px) de 4 puntos clave al azar (y de todos los fiables con RANSAC)."""
    sel = np.where(kp[:, 2] >= umbral)[0]
    salida = []
    if len(sel) < 4:
        return salida
    img = kp[:, :2] * (ANCHO / 1280.0)
    G, _ = cv2.findHomography(modelo_kp[sel], img[sel], cv2.RANSAC, 6.0)
    if G is not None:
        salida.append(G)
    import itertools

    combos = list(itertools.combinations(sel.tolist(), 4))
    if len(combos) > maximo:
        idx = rng.choice(len(combos), maximo, replace=False)
        combos = [combos[i] for i in idx]
    for c in combos:
        c = list(c)
        G, _ = cv2.findHomography(modelo_kp[c], img[c], 0)
        if G is not None and np.all(np.isfinite(G)):
            salida.append(G)
    return salida
