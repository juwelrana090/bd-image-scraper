# Face Dataset Builder

## Quick start

### Step 1 — Download raw images (Node.js)

```bash
npm run build
node dist/index.js dataset --limit 200
# Downloads to ./dataset/raw/
```

### Step 2 — Install Python deps (once)

```bash
pip install -r scripts/requirements.txt
```

### Step 3 — Extract faces (Python + InsightFace)

```bash
python scripts/build_dataset.py \
  --input  ./dataset/raw \
  --output ./dataset/faces
```

### Or run both steps together

```bash
node dist/index.js dataset --limit 200 --process
```

## Output structure

```
dataset/
├── raw/              ← downloaded originals (Node.js)
│   ├── Openverse/
│   ├── Pixabay/
│   └── Wikimedia_Commons/
├── faces/            ← 112×112 aligned face images (Python)
│   ├── img001_abc_f00.jpg
│   ├── img001_abc_f01.jpg   ← multiple faces per image
│   └── ...
├── metadata.jsonl    ← one face per line (JSON)
└── stats.json        ← pipeline stats
```

## metadata.jsonl format (per face)

```json
{
  "filename": "img001_abc123_f00.jpg",
  "source_img": "original_image.jpg",
  "face_idx": 0,
  "confidence": 0.9823,
  "sharpness": 312.4,
  "bbox": [120, 45, 280, 250],
  "face_size": [160, 205],
  "output_size": [112, 112],
  "saved_at": "2026-07-16T10:30:00"
}
```

## Quality filters applied

- Detection confidence ≥ 0.50
- Face bounding box ≥ 60×60 pixels
- Pose yaw ≤ ±40° (rejects extreme side profiles)
- Pose pitch ≤ ±35° (rejects extreme up/down)
- Laplacian sharpness ≥ 50 (rejects blurry faces)
- Face not clipped at image border

## For InsightFace fine-tuning

The 112×112 images in `dataset/faces/` are ready to use
directly as training data. The ArcFace alignment is identical
to what InsightFace buffalo_l expects.

Typical dataset for learning: 5,000–20,000 face images.
Run `node dist/index.js dataset --limit 500` across all
free sources to build this quickly.