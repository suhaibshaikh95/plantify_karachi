"""
Lightweight ONNX retrieval worker for Render Free (512 MB RAM) using fastembed.
Drop-in replacement for backend/src/ml/rag_worker.py with identical CLI/stdin/stdout protocol
and ranking boosts for the prebuilt BAAI/bge-small-en-v1.5 FAISS index.
"""
import os

# Keep OpenBLAS / ONNX threads bounded so RSS stays comfortably inside 512 MB.
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import json
import re
import sys
from pathlib import Path

MODEL_NAME = "BAAI/bge-small-en-v1.5"
QUERY_INSTRUCTION = "Represent this sentence for searching relevant passages: "
PLANT_BOOST = 0.05
SITE_BOOST = 0.05
NAME_BOOST = 0.06
MAX_OTHER_SITES = 1
MAX_PLANTS = 4
MAX_K = 20


def log(msg):
    sys.stderr.write(f"[rag_worker] {msg}\n")
    sys.stderr.flush()


def send(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


class Retriever:
    def __init__(self, knowledge_dir):
        import faiss
        from fastembed import TextEmbedding

        kdir = Path(knowledge_dir)
        self.passages = [
            json.loads(line)
            for line in (kdir / "passages.jsonl").read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
        self.index = faiss.read_index(str(kdir / "index.faiss"))
        if self.index.ntotal != len(self.passages):
            raise RuntimeError(
                f"index.faiss has {self.index.ntotal} vectors but passages.jsonl has {len(self.passages)} lines"
            )

        cache_dir = os.environ.get("FASTEMBED_CACHE_PATH") or None
        self.model = TextEmbedding(model_name=MODEL_NAME, threads=1, cache_dir=cache_dir)
        self.plant_names = self._plant_names()

    def _plant_names(self):
        generic = {"tree", "trees", "palm", "shrub", "plant", "common", "true", "wild", "fig", "the", "etc"}
        names = set()
        for p in self.passages:
            if p["source_type"] != "plant":
                continue
            title = p["title"][len("Plant: "):]
            common = title[: title.rfind(" (")]
            names.add(p["scientific_name"].lower())
            names.add(p["scientific_name"].split()[0].lower())
            for part in re.split(r"[/(),]", common):
                part = part.strip().lower()
                if len(part) >= 3 and part not in generic:
                    names.add(part)
        return sorted(names, key=len, reverse=True)

    def names_in(self, question):
        q = " " + re.sub(r"[^a-z0-9 ]", " ", question.lower()) + " "
        return [n for n in self.plant_names if f" {n} " in q]

    def search(self, question, k=6, plants=None, site_id=None):
        import numpy as np

        k = max(1, min(int(k or 6), MAX_K))
        plants = set(plants or [])
        named = self.names_in(question)

        vec = next(iter(self.model.embed([QUERY_INSTRUCTION + question])))
        vec = np.asarray(vec, dtype="float32")
        norm = float(np.linalg.norm(vec))
        if norm > 0:
            vec = vec / norm
        q = vec[None, :]

        sims, ids = self.index.search(q, self.index.ntotal)
        results = []
        for sim, idx in zip(sims[0].tolist(), ids[0].tolist()):
            if idx < 0:
                continue
            p = self.passages[idx]
            score = sim
            if p.get("scientific_name") and p["scientific_name"] in plants:
                score += PLANT_BOOST
            if site_id is not None and p.get("site_id") is not None and int(p["site_id"]) == int(site_id):
                score += SITE_BOOST
            if named:
                text = (p["title"] + " " + p["text"]).lower()
                if any(n in text for n in named):
                    score += NAME_BOOST
            results.append({
                "id": p["id"],
                "source_type": p["source_type"],
                "title": p["title"],
                "text": p["text"],
                "scientific_name": p.get("scientific_name"),
                "site_id": p.get("site_id"),
                "similarity": round(float(sim), 4),
                "score": round(float(score), 4),
            })

        results.sort(key=lambda r: r["score"], reverse=True)
        picked, other_sites, plant_count = [], 0, 0
        for r in results:
            if r["source_type"] == "site" and (site_id is None or int(r["site_id"]) != int(site_id)):
                if other_sites >= MAX_OTHER_SITES:
                    continue
                other_sites += 1
            if r["source_type"] == "plant":
                if plant_count >= MAX_PLANTS:
                    continue
                plant_count += 1
            picked.append(r)
            if len(picked) == k:
                break
        return picked


def main():
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: rag_worker.py <knowledge_dir> [--serve]\n")
        sys.exit(1)
    knowledge_dir = sys.argv[1]
    serve = "--serve" in sys.argv[2:]

    try:
        retriever = Retriever(knowledge_dir)
    except Exception as exc:
        log(f"startup failed: {exc}")
        if serve:
            send({"ready": False, "error": str(exc)})
        sys.exit(2)

    if not serve:
        req = json.load(sys.stdin)
        send({"passages": retriever.search(req.get("question", ""), req.get("k"), req.get("plants"), req.get("site_id"))})
        return

    send({"ready": True, "passages": len(retriever.passages)})
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            question = str(req.get("question") or "").strip()
            if not question:
                send({"passages": []})
                continue
            send({"passages": retriever.search(question, req.get("k"), req.get("plants"), req.get("site_id"))})
        except Exception as exc:
            send({"error": str(exc)})


if __name__ == "__main__":
    main()
