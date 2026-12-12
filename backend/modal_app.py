import atexit
import os
import runpy
import sys
from pathlib import Path

import modal

app = modal.App("behavioural-recommendation")
BACKEND_DIR = Path(__file__).resolve().parent

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install_from_requirements(str(BACKEND_DIR / "requirements.txt"))
    .add_local_dir(
        str(BACKEND_DIR / "app"),
        remote_path="/root/app",
        copy=True,
        ignore=["**/__pycache__", "*.pyc"],
    )
    .add_local_dir(str(BACKEND_DIR / "alembic"), remote_path="/root/alembic", copy=True)
    .add_local_file(str(BACKEND_DIR / "alembic.ini"), remote_path="/root/alembic.ini", copy=True)
    .add_local_dir(
        str(BACKEND_DIR / "scripts"),
        remote_path="/root/scripts",
        copy=True,
        ignore=["**/__pycache__", "*.pyc"],
    )
)

secret = modal.Secret.from_name("behavioural-recommendation")
fastembed_cache = modal.Volume.from_name(
    "behavioural-recommendation-fastembed",
    create_if_missing=True,
    version=2,
)
data_volume = modal.Volume.from_name(
    "behavioural-recommendation-data",
    create_if_missing=True,
    version=2,
)

runtime_env = {
    "APP_ENV": "production",
    "APP_PUBLIC_URL": "https://rishil-cloud-mail--behavioural-recommendation-web.us-east.modal.run",
    "ALLOWED_HOSTS": "*.modal.run",
    "COOKIE_SECURE": "true",
    "COOKIE_SAMESITE": "none",
    "FRONTEND_ORIGINS": "http://127.0.0.1:8080,http://localhost:8080,http://127.0.0.1:5500,http://localhost:5500,https://behavioural-recommendation.pages.dev,https://analysis.wishingto.org",
    "DATABASE_URL": "sqlite:////data/behavioural_recommendation.db",
    "QDRANT_URL": "",
    "QDRANT_API_KEY": "",
    "QDRANT_PATH": "/data/qdrant",
    "FASTEMBED_CACHE_PATH": "/cache/fastembed",
    "SCHEDULER_ENABLED": "true",
}
runtime_volumes = {
    "/cache/fastembed": fastembed_cache,
    "/data": data_volume,
}


def _commit_volumes() -> None:
    for volume in (data_volume, fastembed_cache):
        try:
            volume.commit()
        except Exception as exc:
            print(f"volume commit failed: {type(exc).__name__}: {exc}")


def _register_volume_commit() -> None:
    atexit.register(_commit_volumes)


@app.function(
    image=image,
    secrets=[secret],
    volumes=runtime_volumes,
    env=runtime_env,
    memory=2048,
    cpu=1,
    max_containers=1,
    timeout=600,
)
@modal.concurrent(max_inputs=100)
@modal.asgi_app()
def web():
    _register_volume_commit()
    from app.main import app as fastapi_app

    return fastapi_app


@app.function(image=image, secrets=[secret], volumes=runtime_volumes, env=runtime_env, memory=2048, timeout=600)
def migrate():
    from alembic.config import main as alembic_main

    alembic_main(argv=["upgrade", "head"])
    _commit_volumes()


@app.function(image=image, secrets=[secret], volumes=runtime_volumes, env=runtime_env, memory=2048, timeout=900)
def seed_demo():
    os.chdir("/root")
    sys.argv = ["seed_demo.py"]
    admin_password = os.environ.get("DEMO_ADMIN_PASSWORD")
    if admin_password:
        sys.argv.extend(["--admin-password", admin_password])
    runpy.run_path("/root/scripts/seed_demo.py", run_name="__main__")
    _commit_volumes()
