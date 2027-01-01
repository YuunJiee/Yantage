from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

import logging
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configure logging
_log_level = getattr(logging, os.getenv("LOG_LEVEL", "INFO").upper(), logging.INFO)
logging.basicConfig(
    level=_log_level,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler()
    ]
)

logger = logging.getLogger(__name__)

# ── App Lifespan ──────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Replaces deprecated @app.on_event('startup'/'shutdown')."""
    logger.info("Starting Yantage backend…")

    # Apply all pending Alembic migrations (creates tables on first run,
    # applies incremental changes on subsequent runs).
    from alembic import command as alembic_command
    from alembic.config import Config
    import os
    alembic_cfg = Config(os.path.join(os.path.dirname(__file__), "alembic.ini"))
    alembic_command.upgrade(alembic_cfg, "head")

    # Start background scheduler
    from . import scheduler as sched_module
    sched_module.start_scheduler()

    yield  # ← application runs here

    # Graceful shutdown
    sched_module.shutdown_scheduler()
    logger.info("Yantage backend shut down.")


# ── FastAPI App ───────────────────────────────────────────────────────────────

app = FastAPI(title="Personal Asset Dashboard API", lifespan=lifespan)

# Trust Cloudflare Tunnel / Nginx Headers
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
app.add_middleware(ProxyHeadersMiddleware, trusted_hosts=["*"])

# CORS setup
ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://localhost:3001"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Centralized error handling ──────────────────────────────────────────────
# Routers don't need their own try/except→500 boilerplate for unexpected
# failures — these two handlers catch anything that reaches them, log it,
# and return a uniform response instead of a raw traceback.

@app.exception_handler(SQLAlchemyError)
async def db_exception_handler(request: Request, exc: SQLAlchemyError):
    logger.exception(f"Database error on {request.method} {request.url.path}")
    return JSONResponse(status_code=500, content={"detail": "Database error"})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled error on {request.method} {request.url.path}")
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


from .routers import market, notifications, recurring_charges, dashboard, assets, stats, goals, budgets, settings, system, integrations, income, subscriptions, spending

app.include_router(dashboard.router)
app.include_router(assets.router)
app.include_router(goals.router)
app.include_router(stats.router)
app.include_router(budgets.router)
app.include_router(income.router)
app.include_router(settings.router)
app.include_router(system.router)
app.include_router(integrations.router)
app.include_router(subscriptions.router)
app.include_router(spending.router)
app.include_router(recurring_charges.router)
app.include_router(notifications.router)
app.include_router(market.router)


@app.get("/")
def read_root():
    return {"message": "Welcome to Personal Asset Dash API"}
