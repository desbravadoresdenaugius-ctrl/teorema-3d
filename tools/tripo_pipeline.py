#!/usr/bin/env python3
"""
Tripo 3D API v3 automated pipeline for Teorema 3D.

Uses official Tripo API v3 endpoints (https://openapi.tripo3d.ai/v3):
  - POST /files                        -> upload concept art -> file_token
  - POST /generation/image-to-model    -> generate .glb (P Series low-poly or H Series)
  - POST /generation/text-to-model     -> generate .glb from prompt
  - POST /animations/rig               -> optional auto-rig
  - GET  /tasks/{task_id}              -> poll status & output.model_url

Security: Reads TRIPO_API_KEY strictly from environment and never prints or logs it.
Outputs:
  - Assets/Models3D/Tripo/<id>.glb
  - web/public/models/<id>.glb
  - SharedData/tripo_manifest.json
"""

import argparse
import datetime
import json
import mimetypes
import os
import shutil
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

BASE_URL = "https://openapi.tripo3d.ai/v3"
REPO_ROOT = Path(__file__).resolve().parent.parent
UNITY_MODELS_DIR = REPO_ROOT / "Assets" / "Models3D" / "Tripo"
WEB_MODELS_DIR = REPO_ROOT / "web" / "public" / "models"
MANIFEST_PATH = REPO_ROOT / "SharedData" / "tripo_manifest.json"


def get_api_key() -> str:
    key = os.environ.get("TRIPO_API_KEY", "").strip()
    if not key:
        raise RuntimeError("Environment variable TRIPO_API_KEY is not set.")
    return key


def _http_json(
    method: str,
    url: str,
    headers: Dict[str, str],
    body: Optional[bytes] = None,
    timeout: int = 60,
) -> Tuple[int, Dict[str, Any]]:
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw_error": raw[:600]}
        return e.code, parsed


def _build_multipart_file(field_name: str, file_path: Path) -> Tuple[bytes, str]:
    boundary = f"----TripoBoundary{uuid.uuid4().hex}"
    mime_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
    file_bytes = file_path.read_bytes()
    filename = file_path.name
    parts = [
        f"--{boundary}\r\n".encode("utf-8"),
        (
            f'Content-Disposition: form-data; name="{field_name}"; '
            f'filename="{filename}"\r\n'
        ).encode("utf-8"),
        f"Content-Type: {mime_type}\r\n\r\n".encode("utf-8"),
        file_bytes,
        f"\r\n--{boundary}--\r\n".encode("utf-8"),
    ]
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def upload_file(api_key: str, file_path: Path) -> str:
    body, content_type = _build_multipart_file("file", file_path)
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": content_type,
        "User-Agent": "Teorema3D-TripoPipeline/2.0",
    }
    status, data = _http_json("POST", f"{BASE_URL}/files", headers, body=body, timeout=90)
    if status >= 400 or data.get("code", 0) != 0:
        raise RuntimeError(f"Upload failed (HTTP {status}): {json.dumps(data)}")
    token = data.get("data", {}).get("file_token")
    if not token:
        raise RuntimeError(f"Upload succeeded without file_token: {json.dumps(data)}")
    return token


def create_v3_task(api_key: str, endpoint: str, payload: Dict[str, Any]) -> str:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "User-Agent": "Teorema3D-TripoPipeline/2.0",
    }
    body = json.dumps(payload).encode("utf-8")
    status, data = _http_json("POST", f"{BASE_URL}{endpoint}", headers, body=body, timeout=60)
    if status >= 400 or data.get("code", 0) != 0:
        raise RuntimeError(f"Create task {endpoint} failed (HTTP {status}): {json.dumps(data)}")
    task_id = data.get("data", {}).get("task_id")
    if not task_id:
        raise RuntimeError(f"Task {endpoint} created without task_id: {json.dumps(data)}")
    return task_id


def poll_task(api_key: str, task_id: str, timeout_sec: int = 180, interval_sec: float = 4.0) -> Dict[str, Any]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "User-Agent": "Teorema3D-TripoPipeline/2.0",
    }
    deadline = time.time() + timeout_sec
    last_state = None
    while time.time() < deadline:
        status_code, data = _http_json("GET", f"{BASE_URL}/tasks/{task_id}", headers, timeout=45)
        if status_code >= 400 or data.get("code", 0) != 0:
            raise RuntimeError(f"Polling failed (HTTP {status_code}): {json.dumps(data)}")
        task_data = data.get("data", {})
        st = task_data.get("status")
        progress = task_data.get("progress", 0)
        state_key = (st, progress // 20)
        if state_key != last_state:
            print(f"[Tripo] task={task_id} status={st} progress={progress}%", flush=True)
            last_state = state_key
        if st == "success":
            return task_data
        if st in ("failed", "cancelled", "banned", "expired"):
            raise RuntimeError(f"Tripo task ended with status={st}: {json.dumps(task_data)}")
        time.sleep(interval_sec)
    raise TimeoutError(f"Tripo task {task_id} timed out after {timeout_sec}s.")


def download_file(url: str, out_path: Path, timeout: int = 120) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Teorema3D-TripoPipeline/2.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content = resp.read()
    out_path.write_bytes(content)
    return len(content)


def extract_glb_url(task_data: Dict[str, Any]) -> Optional[str]:
    output = task_data.get("output") or {}
    for key in ("model_url", "pbr_model", "model", "base_model", "glb"):
        val = output.get(key)
        if isinstance(val, str) and val.startswith("http"):
            return val
        if isinstance(val, dict) and isinstance(val.get("url"), str):
            return val["url"]
    return None


def update_manifest(asset_id: str, entry: Dict[str, Any]) -> None:
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    else:
        manifest = {"schemaVersion": "1.0.0", "models": {}}
    manifest["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    manifest.setdefault("models", {})[asset_id] = entry
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Teorema 3D — Tripo 3D API v3 Pipeline")
    sub = parser.add_subparsers(dest="mode", required=True)

    p_img = sub.add_parser("image", help="Generate GLB from concept art image")
    p_img.add_argument("--id", required=True, help="Asset ID (e.g., grace, barbarof)")
    p_img.add_argument("--image", required=True, help="Path to concept art PNG/JPG")
    p_img.add_argument("--model", default="P1-20260311", help="Tripo v3 model (P1-20260311, P2-20260801, v3.5-20261108)")
    p_img.add_argument("--face-limit", type=int, default=8000)
    p_img.add_argument("--rig", action="store_true", help="Attempt POST /animations/rig after generation")
    p_img.add_argument("--timeout", type=int, default=180)

    p_txt = sub.add_parser("text", help="Generate GLB from text prompt")
    p_txt.add_argument("--id", required=True, help="Asset ID (e.g., escama_draconica)")
    p_txt.add_argument("--prompt", required=True, help="Text prompt")
    p_txt.add_argument("--model", default="P1-20260311", help="Tripo v3 model (P1-20260311, P2-20260801, v3.5-20261108)")
    p_txt.add_argument("--face-limit", type=int, default=8000)
    p_txt.add_argument("--rig", action="store_true", help="Attempt POST /animations/rig after generation")
    p_txt.add_argument("--timeout", type=int, default=180)

    sub.add_parser("balance", help="Check Tripo account info")

    args = parser.parse_args()
    api_key = get_api_key()

    if args.mode == "balance":
        headers = {
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "Teorema3D-TripoPipeline/2.0",
        }
        status, data = _http_json("GET", f"{BASE_URL}/account/balance", headers, timeout=30)
        print(f"HTTP {status}: {json.dumps(data, indent=2)}")
        return 0 if status < 400 else 1

    asset_id = args.id
    unity_out = UNITY_MODELS_DIR / f"{asset_id}.glb"
    web_out = WEB_MODELS_DIR / f"{asset_id}.glb"
    started = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    try:
        if args.mode == "image":
            img_path = Path(args.image)
            if not img_path.is_absolute():
                img_path = REPO_ROOT / img_path
            if not img_path.exists():
                raise FileNotFoundError(f"Concept art not found: {img_path}")
            print(f"[Tripo v3] Uploading {img_path.name} for '{asset_id}'...", flush=True)
            file_token = upload_file(api_key, img_path)
            endpoint = "/generation/image-to-model"
            payload: Dict[str, Any] = {
                "input": file_token,
                "model": args.model,
                "face_limit": args.face_limit,
                "texture": True,
                "pbr": True,
                "auto_size": True,
            }
            source_ref = str(img_path.relative_to(REPO_ROOT)) if img_path.is_relative_to(REPO_ROOT) else str(img_path)
        else:
            endpoint = "/generation/text-to-model"
            payload = {
                "prompt": args.prompt,
                "model": args.model,
                "face_limit": args.face_limit,
                "texture": True,
                "pbr": True,
                "auto_size": True,
            }
            source_ref = args.prompt

        print(f"[Tripo v3] Creating {endpoint} task (model={args.model}) for '{asset_id}'...", flush=True)
        task_id = create_v3_task(api_key, endpoint, payload)
        print(f"[Tripo v3] Created task_id={task_id}", flush=True)
        task_data = poll_task(api_key, task_id, timeout_sec=args.timeout)

        rigged = False
        rig_task_id = None
        final_task_data = task_data

        if args.rig:
            try:
                print(f"[Tripo v3] Requesting /animations/rig for task_id={task_id}...", flush=True)
                rig_task_id = create_v3_task(api_key, "/animations/rig", {"input": task_id})
                final_task_data = poll_task(api_key, rig_task_id, timeout_sec=args.timeout)
                rigged = True
            except Exception as rig_err:
                print(f"[Tripo v3] auto-rig skipped/failed (using unrigged GLB): {rig_err}", flush=True)

        glb_url = extract_glb_url(final_task_data) or extract_glb_url(task_data)
        if not glb_url:
            raise RuntimeError(f"No model_url found in task output: {json.dumps(final_task_data)}")

        print(f"[Tripo v3] Downloading GLB for '{asset_id}'...", flush=True)
        size_bytes = download_file(glb_url, unity_out)
        WEB_MODELS_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(unity_out, web_out)

        entry = {
            "id": asset_id,
            "status": "ready",
            "mode": args.mode,
            "source": source_ref,
            "model": args.model,
            "taskId": task_id,
            "rigTaskId": rig_task_id,
            "rigged": rigged,
            "creditsConsumed": final_task_data.get("credits_consumed", task_data.get("credits_consumed")),
            "bytes": size_bytes,
            "unityPath": str(unity_out.relative_to(REPO_ROOT)),
            "webPath": f"models/{asset_id}.glb",
            "updatedAt": started,
        }
        update_manifest(asset_id, entry)
        print(f"[Tripo v3] SUCCESS '{asset_id}' -> {unity_out} ({size_bytes} bytes, rigged={rigged})")
        return 0

    except Exception as exc:
        err_msg = str(exc)
        print(f"[Tripo v3] ERROR for '{asset_id}': {err_msg}", file=sys.stderr, flush=True)
        update_manifest(
            asset_id,
            {
                "id": asset_id,
                "status": "failed",
                "mode": args.mode,
                "model": args.model,
                "error": err_msg[:500],
                "updatedAt": started,
            },
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
