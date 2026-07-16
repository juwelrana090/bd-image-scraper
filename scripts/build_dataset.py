#!/usr/bin/env python3
"""
BD NID Face Dataset Builder
Uses InsightFace buffalo_l (same model as NanoLoan KYC pipeline)
Output: 112×112 aligned face images for ArcFace/InsightFace fine-tuning
"""

import os
import sys
import json
import argparse
import hashlib
import logging
from pathlib import Path
from datetime import datetime

import cv2
import numpy as np

# ── InsightFace ────────────────────────────────────────────────────────────────
try:
    from insightface.app import FaceAnalysis
    from insightface.utils import face_align
except ImportError:
    print("ERROR: InsightFace not installed.")
    print("Run:  pip install insightface onnxruntime-cpu")
    sys.exit(1)

# ── Config ─────────────────────────────────────────────────────────────────────
IMG_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}
OUTPUT_SIZE    = 112          # ArcFace standard: 112×112
MIN_FACE_PX    = 60           # minimum face bounding box side (pixels)
MIN_CONF       = 0.5          # InsightFace detection confidence
MAX_POSE_YAW   = 40           # degrees — skip extreme side profiles
MAX_POSE_PITCH = 35           # degrees — skip extreme up/down tilts

# ── Setup logging ──────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s  %(levelname)-8s  %(message)s',
    datefmt='%H:%M:%S',
)
log = logging.getLogger(__name__)


def init_model() -> FaceAnalysis:
    """Load InsightFace buffalo_l — same model used in NanoLoan KYC."""
    log.info("Loading InsightFace buffalo_l model...")
    app = FaceAnalysis(
        name='buffalo_l',
        providers=['CUDAExecutionProvider', 'CPUExecutionProvider'],
    )
    app.prepare(ctx_id=0, det_size=(640, 640))
    log.info("Model ready.")
    return app


def sharpness_score(img_gray: np.ndarray) -> float:
    """Laplacian variance — higher = sharper image."""
    return float(cv2.Laplacian(img_gray, cv2.CV_64F).var())


def is_quality_face(face, img_shape: tuple) -> tuple:
    """
    Returns (passes: bool, reason: str).
    Filters out: low confidence, too small, extreme pose, blurry.
    """
    # Detection confidence
    if face.det_score < MIN_CONF:
        return False, f"low_confidence:{face.det_score:.2f}"

    # Face bounding box size
    x1, y1, x2, y2 = face.bbox.astype(int)
    w, h = x2 - x1, y2 - y1
    if w < MIN_FACE_PX or h < MIN_FACE_PX:
        return False, f"too_small:{w}x{h}"

    # Face too close to image border (likely partial face)
    img_h, img_w = img_shape[:2]
    margin = 5
    if x1 < margin or y1 < margin or x2 > img_w - margin or y2 > img_h - margin:
        return False, "near_border"

    # Pose angle (if available from 3D model)
    if hasattr(face, 'pose') and face.pose is not None:
        yaw, pitch, roll = face.pose
        if abs(yaw) > MAX_POSE_YAW:
            return False, f"extreme_yaw:{yaw:.0f}"
        if abs(pitch) > MAX_POSE_PITCH:
            return False, f"extreme_pitch:{pitch:.0f}"

    return True, "ok"


def process_image(
    img_path: Path,
    app: FaceAnalysis,
    out_dir: Path,
    stats: dict,
) -> list:
    """Detect, filter, align and save all quality faces from one image."""
    results = []

    # Load image
    img_bgr = cv2.imread(str(img_path))
    if img_bgr is None:
        stats['load_error'] += 1
        return results

    # Detect faces
    try:
        faces = app.get(img_bgr)
    except Exception as e:
        log.debug(f"Detection failed on {img_path.name}: {e}")
        stats['detect_error'] += 1
        return results

    if not faces:
        stats['no_face'] += 1
        return results

    stats['images_with_faces'] += 1

    for face_idx, face in enumerate(faces):
        passes, reason = is_quality_face(face, img_bgr.shape)
        if not passes:
            stats['filtered'] += 1
            log.debug(f"  face {face_idx} filtered: {reason}")
            continue

        # ArcFace alignment → 112×112
        try:
            aligned = face_align.norm_crop(
                img_bgr,
                landmark=face.kps,
                image_size=OUTPUT_SIZE,
            )
        except Exception as e:
            log.debug(f"  alignment failed: {e}")
            stats['align_error'] += 1
            continue

        # Sharpness check on aligned face
        gray    = cv2.cvtColor(aligned, cv2.COLOR_BGR2GRAY)
        sharpness = sharpness_score(gray)
        if sharpness < 50:
            stats['blurry'] += 1
            log.debug(f"  face {face_idx} blurry: sharpness={sharpness:.1f}")
            continue

        # Build output filename
        src_hash  = hashlib.md5(img_path.name.encode()).hexdigest()[:8]
        out_name  = f"{img_path.stem}_{src_hash}_f{face_idx:02d}.jpg"
        out_path  = out_dir / out_name

        # Save aligned face
        cv2.imwrite(str(out_path), aligned, [cv2.IMWRITE_JPEG_QUALITY, 95])

        stats['saved'] += 1

        # Bounding box for metadata
        x1, y1, x2, y2 = face.bbox.astype(int)

        results.append({
            'filename':   out_name,
            'source_img': img_path.name,
            'face_idx':   face_idx,
            'confidence': round(float(face.det_score), 4),
            'sharpness':  round(sharpness, 2),
            'bbox':       [int(x1), int(y1), int(x2), int(y2)],
            'face_size':  [int(x2 - x1), int(y2 - y1)],
            'output_size': [OUTPUT_SIZE, OUTPUT_SIZE],
            'saved_at':   datetime.utcnow().isoformat(),
        })
        log.debug(f"  ✓ saved {out_name}  conf={face.det_score:.2f}  sharp={sharpness:.0f}")

    return results


def build_dataset(input_dir: Path, output_dir: Path):
    """Main pipeline: scan input dir → detect faces → save dataset."""

    output_dir.mkdir(parents=True, exist_ok=True)
    meta_path = output_dir.parent / 'metadata.jsonl'

    # Collect all images
    all_images = [
        p for p in sorted(input_dir.rglob('*'))
        if p.suffix.lower() in IMG_EXTENSIONS
    ]
    log.info(f"Found {len(all_images)} images in {input_dir}")

    if not all_images:
        log.error("No images found. Run the Node.js scraper first:")
        log.error("  npm run build && node dist/index.js dataset")
        return

    app = init_model()

    stats = {
        'total': len(all_images),
        'load_error': 0,
        'detect_error': 0,
        'no_face': 0,
        'images_with_faces': 0,
        'filtered': 0,
        'align_error': 0,
        'blurry': 0,
        'saved': 0,
    }

    all_meta = []

    for i, img_path in enumerate(all_images, 1):
        if i % 50 == 0 or i == len(all_images):
            pct = i / len(all_images) * 100
            log.info(
                f"[{i}/{len(all_images)}] {pct:.0f}%  "
                f"saved={stats['saved']}  no_face={stats['no_face']}  "
                f"filtered={stats['filtered']}"
            )

        results = process_image(img_path, app, output_dir, stats)
        all_meta.extend(results)

    # Save metadata (JSONL — one face per line, easy for ML training loops)
    with open(meta_path, 'w', encoding='utf-8') as f:
        for entry in all_meta:
            f.write(json.dumps(entry, ensure_ascii=False) + '\n')

    # Save stats summary
    stats_path = output_dir.parent / 'stats.json'
    with open(stats_path, 'w') as f:
        json.dump(stats, f, indent=2)

    # Print summary
    print('\n' + '─' * 50)
    print('🇧🇩  Face Dataset Build Complete')
    print('─' * 50)
    print(f"  Input images    : {stats['total']}")
    print(f"  Images w/ faces : {stats['images_with_faces']}")
    print(f"  No face found   : {stats['no_face']}")
    print(f"  Filtered (pose/size/blur) : {stats['filtered'] + stats['blurry']}")
    print(f"  ✓ Faces saved   : {stats['saved']}")
    print(f"  Output dir      : {output_dir}")
    print(f"  Metadata        : {meta_path}")
    print(f"  Stats           : {stats_path}")
    print('─' * 50)


def main():
    parser = argparse.ArgumentParser(
        description='Build 112×112 aligned face dataset using InsightFace buffalo_l'
    )
    parser.add_argument(
        '--input',  '-i',
        type=Path,
        default=Path('./dataset/raw'),
        help='Directory of raw downloaded images',
    )
    parser.add_argument(
        '--output', '-o',
        type=Path,
        default=Path('./dataset/faces'),
        help='Output directory for 112×112 aligned face images',
    )
    args = parser.parse_args()

    if not args.input.exists():
        print(f"ERROR: input dir not found: {args.input}")
        print("Run the Node.js scraper first:")
        print("  npm run build && node dist/index.js dataset -o ./dataset/raw")
        sys.exit(1)

    build_dataset(args.input, args.output)


if __name__ == '__main__':
    main()