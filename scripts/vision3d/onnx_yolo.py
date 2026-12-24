"""YOLO exportado a ONNX, sin ultralytics ni pickle: letterbox, decodificado y NMS."""

from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort


class YoloOnnx:
    def __init__(self, ruta: Path, hilos: int = 4, tam: int | None = None):
        opciones = ort.SessionOptions()
        opciones.intra_op_num_threads = hilos
        opciones.inter_op_num_threads = 1
        opciones.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.sesion = ort.InferenceSession(str(ruta), sess_options=opciones, providers=["CPUExecutionProvider"])
        entrada = self.sesion.get_inputs()[0]
        self.nombre = entrada.name
        fijo = entrada.shape[2]
        self.fijo = isinstance(fijo, int)
        self.tam = int(fijo) if self.fijo else int(tam or 640)

    def _prepara(self, img: np.ndarray):
        h, w = img.shape[:2]
        tw = self.tam
        # Rectangular si el modelo es dinámico: 16:9 sin rellenar media imagen de gris.
        th = self.tam if self.fijo else int(np.ceil(self.tam * h / w / 32) * 32)
        r = min(th / h, tw / w)
        nh, nw = int(round(h * r)), int(round(w * r))
        lienzo = np.full((th, tw, 3), 114, np.uint8)
        dy, dx = (th - nh) // 2, (tw - nw) // 2
        lienzo[dy : dy + nh, dx : dx + nw] = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA if r < 1 else cv2.INTER_LINEAR)
        x = lienzo[:, :, ::-1].transpose(2, 0, 1)[None].astype(np.float32) / 255.0
        return np.ascontiguousarray(x), r, dx, dy

    def crudo(self, img: np.ndarray):
        x, r, dx, dy = self._prepara(img)
        salida = self.sesion.run(None, {self.nombre: x})[0][0].T  # (N, C)
        return salida, r, dx, dy

    def detecta(self, img: np.ndarray, umbral: float = 0.2, iou: float = 0.5, clases: list[int] | None = None):
        """[(x1, y1, x2, y2, conf, clase)] en píxeles de la imagen."""
        p, r, dx, dy = self.crudo(img)
        puntos = p[:, 4:]
        if clases is not None:
            mascara = np.full(puntos.shape[1], -np.inf)
            mascara[clases] = 0
            puntos = puntos + mascara
        clase = puntos.argmax(1)
        conf = puntos[np.arange(len(p)), clase]
        sel = conf >= umbral
        if not sel.any():
            return np.zeros((0, 6), np.float32)
        p, conf, clase = p[sel], conf[sel], clase[sel]
        cx, cy, w, h = p[:, 0], p[:, 1], p[:, 2], p[:, 3]
        cajas = np.stack([(cx - w / 2 - dx) / r, (cy - h / 2 - dy) / r, (cx + w / 2 - dx) / r, (cy + h / 2 - dy) / r], 1)
        salida = []
        for c in np.unique(clase):
            k = np.where(clase == c)[0]
            b = cajas[k]
            idx = cv2.dnn.NMSBoxes([[float(q[0]), float(q[1]), float(q[2] - q[0]), float(q[3] - q[1])] for q in b], conf[k].tolist(), umbral, iou)
            for i in np.array(idx).reshape(-1):
                salida.append([*cajas[k[i]], conf[k[i]], c])
        return np.array(salida, np.float32).reshape(-1, 6)

    def puntos_clave(self, img: np.ndarray, umbral: float = 0.3):
        """La mejor detección de pose: (conf, [(x, y, conf)] × K) en píxeles de la imagen."""
        p, r, dx, dy = self.crudo(img)
        conf = p[:, 4]
        i = int(conf.argmax())
        if conf[i] < umbral:
            return 0.0, None
        k = p[i, 5:].reshape(-1, 3).copy()
        k[:, 0] = (k[:, 0] - dx) / r
        k[:, 1] = (k[:, 1] - dy) / r
        return float(conf[i]), k
