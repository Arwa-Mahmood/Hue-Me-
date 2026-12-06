import sys
import threading
from pathlib import Path
from dotenv import load_dotenv
# backend/.env holds DATABASE_URL (Railway), JWT_SECRET and email settings. Never commit it.
# Auth, profile and admin all use the same DATABASE_URL.
load_dotenv(Path(__file__).resolve().parent / ".env")

# Repo root on the path so the backend can use Arwa's colour module (cv/color.py)
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from auth.store import init_db
from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from auth.router import router as auth_router
from auth.seed import seed_admin
from auth.deps import require_admin
from admin_backend.main import app as admin_app
from admin_backend.product_manage import router as product_manage_router
from auth.admin_router import router as user_admin_router
from profiles.router import router as profile_router
from profiles.store import init_profiles
from accessibility.router import router as accessibility_router
from accessibility.store import init_accessibility
from wardrobe.router import router as wardrobe_router
from wardrobe.store import init_wardrobe
from history.router import router as history_router
from history.store import init_history
from activity.router import router as activity_router
from activity.store import init_activity
from preferences.router import router as preferences_router
from preferences.store import init_preferences
from preview.router import router as preview_router
from analysis.router import router as analysis_router #sprint 2
from analysis.store import init_analysis

import os

# Sites allowed to call this API: the local Next.js dev server, plus the deployed
# frontend(s) from FRONTEND_URL (comma-separated, e.g. https://hue-me.vercel.app)
ALLOWED_ORIGINS = ["http://localhost:3000"] + [
    url.strip().rstrip("/") for url in os.getenv("FRONTEND_URL", "").split(",") if url.strip()
]

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    # Quick check that the deployed backend is up
    return {"status": "ok"}

app.include_router(auth_router)
app.include_router(profile_router)
app.include_router(accessibility_router)
app.include_router(wardrobe_router)
app.include_router(history_router)
app.include_router(activity_router)
app.include_router(preferences_router)
app.include_router(preview_router)
app.include_router(analysis_router)
app.include_router(product_manage_router, dependencies=[Depends(require_admin)])
app.include_router(user_admin_router)

# Ayesha's admin API (backend/admin_backend) served from this same app,
# so the frontend talks to one backend. Only its API routes are added (not its /docs),
# and every admin route needs a logged-in admin (JWT with role "admin").
admin_router = APIRouter()
for route in admin_app.routes:
    if isinstance(route, APIRoute) and route.path != "/":
        admin_router.routes.append(route)
app.include_router(admin_router, dependencies=[Depends(require_admin)])

@app.on_event("startup")
def startup():
    init_db()
    init_profiles()
    init_accessibility()
    init_wardrobe()
    init_history()
    init_activity()
    init_preferences()
    seed_admin()
    init_analysis()
    # Load the photo models in the background, so the first selfie after a deploy or restart
    # doesn't wait for them (the first load is slow on a small server).
    threading.Thread(target=_warm_models, daemon=True).start()


def _warm_models():
    from cv import photo
    from preview import face
    for load in (photo._get_landmarker, face._get_segmenter):
        try:
            load()
        except Exception as err:  # a missing model only matters when someone uploads a photo
            print(f"Model warm-up skipped: {err}")
