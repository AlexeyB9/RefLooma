import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")

DB_PATH = Path(os.environ.get("SVOD_DB_PATH", ROOT / "data" / "svod.sqlite3"))
MODEL_DIR = Path(os.environ.get("SVOD_MODEL_DIR", ROOT / ".models"))
LLAMA_URL = os.environ.get("SVOD_LLAMA_URL", "http://127.0.0.1:8898").rstrip("/")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_PUBLISHABLE_KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()
