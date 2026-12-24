"""
PASO A DE LA JUGADA EN 3D: lo que cuesta CPU (24/12/2026).

    python -I scripts/vision3d/inferencia.py <clip.mp4> <salida.npz>

Lee el clip de la tele (720p, 25 fps) y guarda, sin interpretar nada:
  · el movimiento de cámara entre cada fotograma y el anterior (homografía de
    imagen a imagen con flujo óptico Lucas-Kanade, sin el marcador ni los
    jugadores), a 25 fps;
  · los 32 puntos clave del campo (football-pitch-detection, YOLOv8x-pose de
    Roboflow, 640) cada 6 fotogramas;
  · jugadores, porteros, árbitros y balón (football-player-detection, YOLOv8x de
    Roboflow, 960) cada 3 fotogramas (8,3 Hz), con el color del torso de cada uno;
  · el salto de imagen entre fotogramas (cortes de plano y repeticiones).

Todo va por ONNX (onnxruntime): aquí no se carga ningún pickle. El paso B
(scripts/vision3d/analisis.py) lo convierte en metros, equipos y jugadores.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import cv2
import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
from onnx_yolo import YoloOnnx  # noqa: E402

RAIZ = AQUI.parents[1]
MODELOS = RAIZ / ".cache" / "vision" / "modelos"

CADA_DET = 3
CADA_KP = 6
TAM_DET = 960
TAM_KP = 640
FLUJO_ANCHO = 640


def comprueba_modelos() -> None:
    """El motor sólo usa .onnx cuyo hash coincide con el apuntado al bajarlos (modelos.py)."""
    import hashlib

    registro = json.loads((MODELOS / "modelos.json").read_text("utf8"))
    for nombre in ("football-player-detection", "football-pitch-detection"):
        f = MODELOS / nombre / f"{nombre}.onnx"
        h = hashlib.sha256(f.read_bytes()).hexdigest()
        if h != registro[nombre].get("onnx_sha256"):
            raise SystemExit(f"el modelo {nombre}.onnx no es el apuntado (hash distinto); se para")


def color_torso(img: np.ndarray, caja) -> np.ndarray:
    """16 cifras del color de la camiseta: Lab medio, tono por saturación (8) y luz, sin el verde del césped."""
    x1, y1, x2, y2 = caja
    w, h = x2 - x1, y2 - y1
    a = img[int(max(0, y1 + 0.15 * h)) : int(max(0, y1 + 0.5 * h)), int(max(0, x1 + 0.25 * w)) : int(max(0, x1 + 0.75 * w))]
    salida = np.zeros(16, np.float32)
    if a.size < 12:
        return salida
    hsv = cv2.cvtColor(a, cv2.COLOR_BGR2HSV).reshape(-1, 3).astype(np.float32)
    lab = cv2.cvtColor(a, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    verde = (hsv[:, 0] > 32) & (hsv[:, 0] < 88) & (hsv[:, 1] > 50)
    if (~verde).sum() >= 6:
        hsv, lab = hsv[~verde], lab[~verde]
    salida[0:3] = lab.mean(0) / 255.0
    pesos = hsv[:, 1] / 255.0
    hist, _ = np.histogram(hsv[:, 0], bins=8, range=(0, 180), weights=pesos)
    salida[3:11] = hist / max(1.0, len(hsv))
    salida[11] = (hsv[:, 2] > 170).mean()  # blanco/claro
    salida[12] = (hsv[:, 2] < 70).mean()  # oscuro
    salida[13] = (hsv[:, 1] > 110).mean()  # saturado
    salida[14] = hsv[:, 1].mean() / 255.0
    salida[15] = hsv[:, 2].mean() / 255.0
    return salida


def main() -> int:
    clip, salida = Path(sys.argv[1]), Path(sys.argv[2])
    comprueba_modelos()
    det = YoloOnnx(MODELOS / "football-player-detection" / "football-player-detection.onnx", hilos=6, tam=TAM_DET)
    kp = YoloOnnx(MODELOS / "football-pitch-detection" / "football-pitch-detection.onnx", hilos=6, tam=TAM_KP)

    cap = cv2.VideoCapture(str(clip))
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    W = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    H = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    esc = FLUJO_ANCHO / W
    fh = int(round(H * esc))

    # Máscara del flujo: fuera el marcador (arriba a la izquierda) y los bordes.
    mascara_base = np.full((fh, FLUJO_ANCHO), 255, np.uint8)
    mascara_base[: int(0.13 * fh), : int(0.45 * FLUJO_ANCHO)] = 0
    mascara_base[:4, :] = 0
    mascara_base[-4:, :] = 0

    flujo: list[np.ndarray] = []  # homografía fotograma t → t-1, en píxeles del original
    flujo_ok: list[float] = []
    salto: list[float] = []
    dets_f, dets_caja, dets_conf, dets_clase, dets_color = [], [], [], [], []
    kp_f, kp_pts, kp_conf = [], [], []

    previo = None
    hist_previo = None
    ultimas_cajas = np.zeros((0, 4))
    f = 0
    t0 = time.time()
    S = np.diag([1 / esc, 1 / esc, 1.0])
    Si = np.diag([esc, esc, 1.0])
    while True:
        ok, img = cap.read()
        if not ok:
            break
        gris = cv2.cvtColor(cv2.resize(img, (FLUJO_ANCHO, fh), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
        hist = cv2.calcHist([cv2.cvtColor(cv2.resize(img, (160, 90)), cv2.COLOR_BGR2HSV)], [0, 1], None, [16, 8], [0, 180, 0, 256])
        hist = cv2.normalize(hist, None).flatten()
        salto.append(0.0 if hist_previo is None else float(cv2.compareHist(hist_previo, hist, cv2.HISTCMP_BHATTACHARYYA)))
        hist_previo = hist

        if f % CADA_DET == 0:
            d = det.detecta(img, umbral=0.1, iou=0.5)
            cajas = d[:, :4]
            for fila in d:
                dets_f.append(f)
                dets_caja.append(fila[:4])
                dets_conf.append(fila[4])
                dets_clase.append(int(fila[5]))
                dets_color.append(color_torso(img, fila[:4]) if int(fila[5]) != 0 else np.zeros(16, np.float32))
            ultimas_cajas = cajas[d[:, 5] != 0] if len(d) else np.zeros((0, 4))
        if f % CADA_KP == 0:
            c, k = kp.puntos_clave(img, umbral=0.25)
            if k is not None:
                kp_f.append(f)
                kp_pts.append(k)
                kp_conf.append(c)

        # Movimiento de cámara respecto al fotograma anterior.
        Hf = np.eye(3)
        calidad = 0.0
        if previo is not None:
            m = mascara_base.copy()
            for x1, y1, x2, y2 in ultimas_cajas * esc:
                m[max(0, int(y1) - 3) : int(y2) + 3, max(0, int(x1) - 3) : int(x2) + 3] = 0
            p0 = cv2.goodFeaturesToTrack(previo, maxCorners=400, qualityLevel=0.01, minDistance=8, mask=m)
            if p0 is not None and len(p0) >= 12:
                p1, st, _ = cv2.calcOpticalFlowPyrLK(previo, gris, p0, None, winSize=(21, 21), maxLevel=3)
                buenos = st.reshape(-1) == 1
                if buenos.sum() >= 10:
                    A = p1.reshape(-1, 2)[buenos]
                    B = p0.reshape(-1, 2)[buenos]
                    G, inl = cv2.findHomography(A, B, cv2.RANSAC, 1.5)
                    if G is not None:
                        Hf = S @ G @ Si
                        calidad = float(inl.sum()) / max(1, len(A))
        flujo.append(Hf)
        flujo_ok.append(calidad)
        previo = gris
        f += 1

    np.savez_compressed(
        salida,
        fps=fps,
        tam=np.array([W, H]),
        n=f,
        flujo=np.array(flujo, np.float64).reshape(-1, 3, 3),
        flujo_ok=np.array(flujo_ok, np.float32),
        salto=np.array(salto, np.float32),
        det_f=np.array(dets_f, np.int32),
        det_caja=np.array(dets_caja, np.float32).reshape(-1, 4),
        det_conf=np.array(dets_conf, np.float32),
        det_clase=np.array(dets_clase, np.int32),
        det_color=np.array(dets_color, np.float32).reshape(-1, 16),
        kp_f=np.array(kp_f, np.int32),
        kp_pts=np.array(kp_pts, np.float32).reshape(-1, 32, 3),
        kp_conf=np.array(kp_conf, np.float32),
    )
    print(json.dumps({"fotogramas": f, "segundos": round(time.time() - t0, 1), "detecciones": len(dets_f), "puntos_clave": len(kp_f)}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
