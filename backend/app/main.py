"""ISLOMBEK STUDIOS API — FastAPI app. Run: uvicorn app.main:app --host 127.0.0.1 --port 8000"""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import __version__, broadcast, migrate
from .config import get_settings
from .routers import admin as admin_router
from .routers import public as public_router
from .security import ScrubFilter, limiter

log = logging.getLogger("app")


def _setup_logging() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s")
    for h in logging.getLogger().handlers:
        h.addFilter(ScrubFilter())  # token / initData hash never reach logs
    logging.getLogger("uvicorn.access").addFilter(ScrubFilter())


@asynccontextmanager
async def lifespan(app: FastAPI):
    _setup_logging()
    s = get_settings()
    report = await asyncio.to_thread(migrate.migrate)
    log.info("DB: %s | migration: %s", s.db_path.name, report)
    await broadcast.mark_interrupted_on_startup()
    yield


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="ISLOMBEK STUDIOS API", version=__version__, lifespan=lifespan,
                  docs_url="/api/docs" if s.is_dev else None, redoc_url=None,
                  openapi_url="/api/openapi.json" if s.is_dev else None)

    if s.allowed_origins:
        app.add_middleware(CORSMiddleware, allow_origins=list(s.allowed_origins), allow_credentials=False,
                           allow_methods=["GET", "POST", "DELETE"], allow_headers=["Authorization", "Content-Type"], max_age=600)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        path = request.url.path
        if path.startswith("/api") and not path.endswith("/stream"):  # video seeks are limited per token instead
            host = request.client.host if request.client else "?"
            ip = request.headers.get("x-real-ip", host) if host in ("127.0.0.1", "::1") else host
            if not limiter.allow(f"ip:{ip}", s.rate_limit_per_min):
                return JSONResponse({"error": {"code": "rate_limited", "message": "Too many requests"}}, status_code=429,
                                    headers={"Retry-After": "30"})
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        if path.startswith("/api") and not path.endswith("/stream"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.exception_handler(StarletteHTTPException)
    async def http_exc(request: Request, exc: StarletteHTTPException):
        detail = exc.detail if isinstance(exc.detail, dict) else {"code": f"http_{exc.status_code}", "message": str(exc.detail)}
        return JSONResponse({"error": detail}, status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def validation_exc(request: Request, exc: RequestValidationError):
        fields = [".".join(str(p) for p in e.get("loc", ())[1:]) for e in exc.errors()][:5]
        return JSONResponse({"error": {"code": "validation_error", "message": "Invalid input", "fields": fields}}, status_code=422)

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("Unhandled error on %s", request.url.path)  # scrubbed by ScrubFilter
        return JSONResponse({"error": {"code": "internal_error", "message": "Server xatosi"}}, status_code=500)

    app.include_router(public_router.router)
    app.include_router(admin_router.router)
    return app


app = create_app()
