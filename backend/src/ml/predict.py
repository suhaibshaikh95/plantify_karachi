"""
XGBoost worker: loads the model once and returns probabilities for batches of feature rows.

    python predict.py <model_path> [--serve]

If plantify_model.json (XGBoost's own format, written by booster.save_model in train.py) sits next to
the .joblib file, it is loaded instead: it works on any XGBoost version without the pickle version
warning, and it does not need scikit-learn, so it starts faster. Otherwise the .joblib is used.
"""
import os
import sys
import json
import numpy as np


class JsonBooster:
    """predict_proba() on a raw XGBoost booster loaded from JSON."""

    def __init__(self, path):
        import xgboost as xgb

        self.xgb = xgb
        self.booster = xgb.Booster()
        self.booster.load_model(path)

    def predict_proba(self, X):
        p = self.booster.predict(self.xgb.DMatrix(X, feature_names=self.booster.feature_names))
        return np.column_stack([1 - p, p])


def load_model(model_path):
    json_path = os.path.splitext(model_path)[0] + ".json"
    if os.path.exists(json_path):
        return JsonBooster(json_path)
    import joblib

    return joblib.load(model_path)


def main():
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: predict.py <model_path> [--serve]\n")
        sys.exit(1)

    model_path = sys.argv[1]
    serve_mode = "--serve" in sys.argv[2:]
    model = load_model(model_path)

    if serve_mode:
        # Signal readiness to Node.js parent process
        sys.stdout.write(json.dumps({"ready": True}) + "\n")
        sys.stdout.flush()

        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue
            try:
                payload = json.loads(line)
                rows = payload.get("rows", [])
                if not rows:
                    probs = []
                else:
                    X = np.asarray(rows, dtype=np.float32)
                    probs = [float(p) for p in model.predict_proba(X)[:, 1]]
                sys.stdout.write(json.dumps({"probabilities": probs}) + "\n")
                sys.stdout.flush()
            except Exception as exc:
                sys.stdout.write(json.dumps({"error": str(exc)}) + "\n")
                sys.stdout.flush()
    else:
        payload = json.load(sys.stdin)
        rows = payload.get("rows", [])
        if not rows:
            probs = []
        else:
            X = np.asarray(rows, dtype=np.float32)
            probs = [float(p) for p in model.predict_proba(X)[:, 1]]
        sys.stdout.write(json.dumps({"probabilities": probs}))


if __name__ == "__main__":
    main()

