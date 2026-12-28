"""Local test adapter for the Android CarVision contract, using real bundled weights."""
import base64
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
import onnxruntime as ort

LABELS = ("trunk wheel hood front_bumper front_door headlight windshield fender "
          "back_bumper back_door tail_light back_windshield quarter_panel grille "
          "rocker_panel license_plate roof mirror side_window").split()
options = ort.SessionOptions()
options.intra_op_num_threads = 3
model = Path(__file__).parent / "app/src/main/assets/car-parts.onnx"
session = ort.InferenceSession(str(model), options, providers=["CPUExecutionProvider"])


def predict(image):
    rgb = np.asarray(image.convert("RGB").resize((384, 384), Image.Resampling.BILINEAR))
    pixels = (rgb / 255. - [.485, .456, .406]) / [.229, .224, .225]
    batch = pixels.transpose(2, 0, 1).astype("float32")[None]
    boxes, logits, masks = session.run(["boxes", "logits", "masks"], {"images": batch})
    scores = 1 / (1 + np.exp(-logits[0, :, :len(LABELS)]))
    parts = []
    for i in np.argsort(-scores.max(axis=1))[:32]:
        label = scores[i].argmax()
        score = float(scores[i, label])
        if score < .32:
            break
        mask = (masks[0, i] > 0).astype("uint8").tobytes()
        parts.append(dict(label=LABELS[label], score=score, box=boxes[0, i].tolist(),
                          mask=base64.b64encode(mask).decode("ascii")))
    return dict(size=masks.shape[-1], parts=parts)


if __name__ == "__main__":
    for line in sys.stdin:
        data = base64.b64decode(line.split(",", 1)[1])
        print(json.dumps(predict(Image.open(io.BytesIO(data)))), flush=True)
