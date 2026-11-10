import logging
import time
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.staticfiles import StaticFiles

from app.api import router
from app.core.config import get_settings
from app.db.session import check_database_connection, close_database_connection

logger = logging.getLogger("mistridesk")


class BodyLimit:
    def __init__(self, app, limit):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        parts, size = [], 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            size += len(message.get("body", b""))
            if size > self.limit:
                return await JSONResponse(
                    {
                        "error": {
                            "code": "payload_too_large",
                            "message": "Request body exceeds upload limit",
                        }
                    },
                    status_code=413,
                )(scope, receive, send)
            parts.append(message)
            if not message.get("more_body"):
                break

        async def buffered():
            return parts.pop(0) if parts else await receive()

        await self.app(scope, buffered, send)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logging.basicConfig(level=settings.LOG_LEVEL)
    async with httpx.AsyncClient(
        timeout=settings.GNANI_REQUEST_TIMEOUT,
        follow_redirects=False,
        limits=httpx.Limits(max_connections=20, max_keepalive_connections=10),
    ) as client:
        app.state.http = client
        yield
    await close_database_connection()


def create_app() -> FastAPI:
    settings = get_settings()
    production = settings.ENVIRONMENT == "production"
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        lifespan=lifespan,
        docs_url=None if production else "/docs",
        redoc_url=None,
        openapi_url=None if production else "/openapi.json",
    )
    app.include_router(router)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = uuid4().hex
        request.state.request_id = request_id
        start = time.monotonic()
        try:
            response = await call_next(request)
        except Exception:
            logger.error("request_failed request_id=%s", request_id)
            response = JSONResponse(
                {
                    "error": {"code": "internal_error", "message": "Internal server error"},
                    "request_id": request_id,
                },
                status_code=500,
            )
        response.headers.update(
            {
                "X-Request-ID": request_id,
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "Cache-Control": "no-store",
                "X-Frame-Options": "DENY",
            }
        )
        if production:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
            if settings.FRONTEND_DIST:
                response.headers["Content-Security-Policy"] = (
                    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                    "img-src 'self' data:; media-src 'self' blob:; connect-src 'self' blob:; "
                    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
                )
        route = request.scope.get("route")
        logger.info(
            "request route=%s status=%s duration_ms=%.1f request_id=%s",
            getattr(route, "path", "unmatched"),
            response.status_code,
            (time.monotonic() - start) * 1000,
            request_id,
        )
        return response

    async def error(request, status, message, code):
        return JSONResponse(
            {
                "error": {"code": code, "message": message},
                "request_id": getattr(request.state, "request_id", None),
            },
            status_code=status,
        )

    @app.exception_handler(HTTPException)
    async def http_error(request, exc):
        response = await error(request, exc.status_code, exc.detail, f"http_{exc.status_code}")
        response.headers.update(exc.headers or {})
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_error(request, exc):
        fields = [".".join(str(x) for x in e["loc"]) for e in exc.errors()]
        return await error(request, 422, "Invalid fields: " + ", ".join(fields), "validation_error")

    @app.exception_handler(IntegrityError)
    async def integrity_error(request, exc):
        return await error(request, 409, "Record conflicts with existing data", "data_conflict")

    @app.exception_handler(StaleDataError)
    async def stale_error(request, exc):
        return await error(
            request, 409, "Record changed; refresh before retrying", "version_conflict"
        )

    @app.get("/health")
    async def health():
        return {"status": "healthy"}

    @app.get("/ready")
    async def ready():
        if not await check_database_connection():
            raise HTTPException(503, "Service is not ready")
        return {"status": "ready"}

    @app.get("/api/v1/status")
    async def status():
        return {"application": "MistriDesk", "version": settings.APP_VERSION}

    if settings.FRONTEND_DIST:
        app.mount("/", StaticFiles(directory=settings.FRONTEND_DIST, html=True), name="frontend")
    else:
        app.add_api_route("/", status, methods=["GET"])

    app.add_middleware(BodyLimit, limit=settings.MAX_AUDIO_SIZE_MB * 1024 * 1024 + 65536)
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.TRUSTED_HOSTS)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Accept", "X-CSRF-Token"],
        expose_headers=["X-Request-ID"],
    )
    return app


app = create_app()
