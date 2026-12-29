import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from sqlalchemy.exc import SQLAlchemyError
from app.config import settings
from app.push_worker import run_worker
from app.demo_offers import run_demo_offer_worker
from app.missed_orders import run_missed_order_worker
from fastapi.middleware.cors import CORSMiddleware

from app.database import test_database_connection

from app.routers.businesses import router as businesses_router
from app.routers.branches import router as branches_router
from app.routers.business_subscriptions import (
    router as business_subscriptions_router,
)
from app.routers.categories import router as categories_router
from app.routers.notifications import router as notifications_router
from app.routers.push import router as push_router
from app.routers.products import router as products_router
from app.routers.offers import router as offers_router
from app.routers.orders import router as orders_router
from app.routers.users import router as users_router
from app.routers.admin import router as admin_router
from app.routers.auth import router as auth_router
from app.routers.business_auth import (router as business_auth_router,)
from app.routers.business_orders import (router as business_orders_router,)
from app.routers.favorites import router as favorites_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = asyncio.Event()
    tasks = []
    if settings.push_worker_enabled:
        tasks.append(asyncio.create_task(run_worker(stop)))
    if settings.demo_offers_auto_renew:
        tasks.append(asyncio.create_task(run_demo_offer_worker(stop)))
    if settings.missed_orders_worker_enabled:
        tasks.append(asyncio.create_task(run_missed_order_worker(stop)))
    try:
        yield
    finally:
        stop.set()
        for task in tasks:
            await task


app = FastAPI(
    title="SAVEAT API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(businesses_router)
app.include_router(branches_router)
app.include_router(products_router)
app.include_router(offers_router)
app.include_router(users_router)
app.include_router(orders_router)
app.include_router(auth_router)
app.include_router(business_auth_router)
app.include_router(business_orders_router)
app.include_router(favorites_router)
app.include_router(categories_router)
app.include_router(business_subscriptions_router)
app.include_router(notifications_router)
app.include_router(push_router)
app.include_router(admin_router)

@app.get("/")
def root():
    return {
        "name": "SAVEAT API",
        "status": "running",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
    }


@app.get("/health/database")
def database_health():
    try:
        result = test_database_connection()
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable") from None

    return {
        "database": "connected",
        "result": result,
    }
