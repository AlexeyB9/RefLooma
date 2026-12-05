"""Install the pinned local inference runtime and weights for RefLooma."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import shutil
from urllib.request import Request, urlopen
from zipfile import ZipFile


FILES = (
    (".models/model_quantized.onnx",
     "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/onnx/model_quantized.onnx",
     "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"),
    (".models/tokenizer.json",
     "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/tokenizer.json",
     "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"),
    (".models/qwen-1.5b-q4.gguf",
     "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf",
     "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"),
    (".runtime/llama.zip",
     "https://github.com/ggml-org/llama.cpp/releases/download/b12708/llama-b12708-bin-win-cpu-x64.zip",
     "254cd841e581e43b2c0020d35af5658ec73019de8f3cc1a77c2ecd04763b2c2c"),
)


def install(root, spec):
    relative, url, expected = spec
    target = root / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.is_file():
        with target.open("rb") as source:
            if hashlib.file_digest(source, "sha256").hexdigest() == expected:
                print("Verified", relative, flush=True)
                return

    pending = target.with_suffix(target.suffix + ".part")
    if pending.is_file():
        with pending.open("rb") as source:
            if hashlib.file_digest(source, "sha256").hexdigest() == expected:
                pending.replace(target)
                return
    print("Downloading", relative, flush=True)
    offset = pending.stat().st_size if pending.exists() else 0
    headers = {"User-Agent": "RefLooma-setup/1.0"}
    if offset:
        headers["Range"] = f"bytes={offset}-"
    with urlopen(Request(url, headers=headers), timeout=90) as response:
        resume = offset and response.status == 206
        if resume and not response.headers.get("Content-Range", "").startswith(f"bytes {offset}-"):
            raise RuntimeError(f"Unexpected byte range for {relative}")
        with pending.open("ab" if resume else "wb") as file:
            shutil.copyfileobj(response, file, length=1024 * 1024)
    with pending.open("rb") as source:
        valid = hashlib.file_digest(source, "sha256").hexdigest() == expected
    if not valid:
        pending.unlink()
        raise RuntimeError(f"Unexpected checksum for {relative}")
    pending.replace(target)
    print("Ready", relative, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    root = parser.parse_args().root.resolve()
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda spec: install(root, spec), FILES))
    runtime = root / ".runtime" / "llama"
    runtime.mkdir(exist_ok=True)
    with ZipFile(root / ".runtime" / "llama.zip") as archive:
        for entry in archive.infolist():
            path = (runtime / entry.filename).resolve()
            if not path.is_relative_to(runtime):
                raise RuntimeError("Unexpected archive member")
            if entry.is_dir():
                path.mkdir(parents=True, exist_ok=True)
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(entry) as source, path.open("wb") as file:
                    shutil.copyfileobj(source, file)
    print("Both models and llama.cpp are ready.", flush=True)


if __name__ == "__main__":
    main()
