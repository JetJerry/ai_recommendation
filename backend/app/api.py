import hashlib
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.dependencies import COOKIE_NAME, LEGACY_COOKIE_NAME, require_admin, require_user, resolve_session, validate_csrf
from app.models import (
    ActivityEvent,
    AuthAttempt,
    AuditLog,
    BehavioralSignal,
    CatalogOutbox,
    Delivery,
    DeliveryAttempt,
    Product,
    ProductVectorState,
    Recommendation,
    RecommendationExposure,
    RecommendationItem,
    RecommendationRun,
    ServiceInvocation,
    User,
    UserInterestProfile,
    utcnow,
)
from app.schemas import DigestEmailInput, ProductInput, RegisterInput
from app.security import create_session, hash_password, verify_password
from app.services.catalog import archive_product, create_product, update_product
from app.services.delivery import MAX_DAILY_DIGESTS, configured_digest_time_gmt, dispatch_due_deliveries, schedule_admin_digest_slot, schedule_due_digests
from app.services.mesh import mesh_gateway
from app.services.recommendation import current_cart_product_ids
from app.services.vector_store import sync_pending_catalog


router = APIRouter(prefix="/api")


class LoginInput(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=200)


class ApiRegisterInput(BaseModel):
    email_local: str = Field(min_length=1, max_length=64)
    display_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=10, max_length=200)


class PreferencesInput(BaseModel):
    personalization_enabled: bool
    digest_enabled: bool = False


class ProfileUpdateInput(BaseModel):
    email_local: str = Field(min_length=1, max_length=64)
    digest_email: str = Field(default="", max_length=320)
    current_password: str = Field(min_length=1, max_length=200)


class DeleteHistoryInput(BaseModel):
    confirmation: str = Field(min_length=1, max_length=20)


class DeliveryScheduleInput(BaseModel):
    digest_time_gmt: str = Field(min_length=5, max_length=5)


def iso_utc(value: datetime | None) -> str | None:
    if value is None:
        return None
    aware = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return aware.astimezone(timezone.utc).isoformat()


def set_session_cookies(response: Response, raw_token: str, max_age: int) -> None:
    settings = get_settings()
    response.set_cookie(COOKIE_NAME, raw_token, httponly=True, samesite=settings.cookie_samesite.lower(), secure=settings.cookie_secure, max_age=max_age)
    response.set_cookie(LEGACY_COOKIE_NAME, raw_token, httponly=True, samesite=settings.cookie_samesite.lower(), secure=settings.cookie_secure, max_age=max_age)


def delete_session_cookies(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME)
    response.delete_cookie(LEGACY_COOKIE_NAME)


def user_json(user: User) -> dict:
    email_local, email_domain = user.email.rsplit("@", 1)
    return {
        "id": user.id,
        "email": user.email,
        "email_local": email_local,
        "email_domain": email_domain,
        "digest_email": user.digest_email,
        "display_name": user.display_name,
        "role": user.role,
        "timezone": user.timezone,
        "personalization_enabled": user.personalization_enabled,
        "digest_enabled": user.digest_enabled,
        "digest_time_gmt": user.digest_time_gmt,
        "is_active": user.is_active,
        "created_at": iso_utc(user.created_at),
    }


def auth_payload(user: User, session) -> dict:
    return {"authenticated": True, "user": user_json(user), "csrf_token": session.csrf_token}


def product_json(product: Product) -> dict:
    return {
        "id": product.id,
        "slug": product.slug,
        "title": product.title,
        "description": product.description,
        "category": product.category,
        "level": product.level,
        "skills": product.skills or [],
        "outcomes": product.outcomes or [],
        "price": float(product.price),
        "currency": product.currency,
        "duration_minutes": product.duration_minutes,
        "rating": product.rating,
        "popularity": product.popularity,
        "status": product.status,
        "version": product.version,
        "created_at": iso_utc(product.created_at),
        "updated_at": iso_utc(product.updated_at),
    }


def event_json(db: Session, event: ActivityEvent) -> dict:
    user = db.get(User, event.user_id)
    product = db.get(Product, event.product_id) if event.product_id else None
    return {
        "id": event.id,
        "event_type": event.event_type,
        "user_id": event.user_id,
        "user_name": user.display_name if user else "Unknown user",
        "product_id": event.product_id,
        "product_title": product.title if product else None,
        "category": event.category,
        "search_query": event.search_query,
        "duration_ms": event.duration_ms,
        "page_path": event.page_path,
        "occurred_at": iso_utc(event.occurred_at),
        "received_at": iso_utc(event.received_at),
    }


def signal_json(db: Session, signal: BehavioralSignal) -> dict:
    user = db.get(User, signal.user_id)
    return {
        "id": signal.id,
        "user_id": signal.user_id,
        "user_name": user.display_name if user else "Unknown user",
        "signal_type": signal.signal_type,
        "topic": signal.topic,
        "strength": signal.strength,
        "confidence": signal.confidence,
        "reason": signal.reason,
        "last_observed_at": iso_utc(signal.last_observed_at),
    }


def profile_json(db: Session, profile: UserInterestProfile) -> dict:
    user = db.get(User, profile.user_id)
    return {
        "user_id": profile.user_id,
        "user_name": user.display_name if user else "Unknown user",
        "profile_version": profile.profile_version,
        "primary_intent": profile.primary_intent,
        "journey_stage": profile.journey_stage,
        "confidence": profile.confidence,
        "trigger_score": profile.trigger_score,
        "updated_at": iso_utc(profile.updated_at),
    }


def run_json(db: Session, run: RecommendationRun) -> dict:
    user = db.get(User, run.user_id)
    product = db.get(Product, run.context_product_id) if run.context_product_id else None
    return {
        "id": run.id,
        "user_id": run.user_id,
        "user_name": user.display_name if user else "Unknown learner",
        "scope": "Course detail" if run.context_product_id else "Overall interests",
        "context_product_id": run.context_product_id,
        "context_product_title": product.title if product else None,
        "trigger_reason": run.trigger_reason,
        "status": run.status,
        "current_node": run.current_node,
        "model": run.model,
        "tokens": run.input_tokens + run.output_tokens,
        "error_code": run.error_code,
        "error_detail": run.error_detail,
        "created_at": iso_utc(run.created_at),
    }


def login_rate_limited(db: Session, request: Request, email: str) -> bool:
    settings = get_settings()
    ip_address = request.client.host if request.client else "unknown"
    cutoff = utcnow() - timedelta(minutes=settings.login_window_minutes)
    last_success = db.scalar(
        select(func.max(AuthAttempt.attempted_at)).where(
            AuthAttempt.succeeded.is_(True), or_(AuthAttempt.email == email, AuthAttempt.ip_address == ip_address)
        )
    )
    if last_success:
        if last_success.tzinfo is None:
            last_success = last_success.replace(tzinfo=timezone.utc)
        cutoff = max(cutoff, last_success)
    failures = db.scalar(
        select(func.count(AuthAttempt.id)).where(
            AuthAttempt.succeeded.is_(False), AuthAttempt.attempted_at >= cutoff,
            or_(AuthAttempt.email == email, AuthAttempt.ip_address == ip_address),
        )
    ) or 0
    return failures >= settings.login_max_attempts


def create_authenticated_session(response: Response, db: Session, user: User) -> dict:
    session, raw_token = create_session(user)
    db.add(session)
    db.commit()
    set_session_cookies(response, raw_token, max_age=get_settings().session_ttl_hours * 3600)
    return auth_payload(user, session)


@router.get("/public/config")
def public_config():
    return {"registration_email_domain": get_settings().registration_email_domain}


@router.get("/auth/me")
def auth_me(request: Request, db: Session = Depends(get_db)):
    user, session = resolve_session(request, db)
    if not user or not session:
        return {"authenticated": False, "user": None, "csrf_token": None}
    return auth_payload(user, session)


@router.post("/auth/login")
def api_login(payload: LoginInput, request: Request, response: Response, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    if login_rate_limited(db, request, normalized_email):
        raise HTTPException(429, "Too many sign-in attempts. Please wait and try again.")
    ip_address = request.client.host if request.client else "unknown"
    user = db.scalar(select(User).where(User.email == normalized_email, User.is_active.is_(True)))
    if not user or not verify_password(user.password_hash, payload.password):
        db.add(AuthAttempt(email=normalized_email, ip_address=ip_address, succeeded=False))
        db.commit()
        raise HTTPException(400, "Email or password is incorrect")
    db.add(AuthAttempt(email=normalized_email, ip_address=ip_address, succeeded=True))
    return create_authenticated_session(response, db, user)


@router.post("/auth/register", status_code=201)
def api_register(payload: ApiRegisterInput, response: Response, db: Session = Depends(get_db)):
    local_part = payload.email_local.strip().lower()
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?", local_part) or ".." in local_part:
        raise HTTPException(400, "Invalid account name")
    try:
        data = RegisterInput(
            email=f"{local_part}@{get_settings().registration_email_domain}",
            display_name=payload.display_name,
            password=payload.password,
        )
    except ValueError as exc:
        raise HTTPException(400, "Invalid registration details") from exc
    user = User(email=str(data.email).lower(), display_name=data.display_name, password_hash=hash_password(data.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(400, "That account name is unavailable") from exc
    db.add(UserInterestProfile(user_id=user.id, profile_version=0, journey_stage="exploration"))
    db.add(AuditLog(actor_user_id=user.id, action="user.registered", object_type="user", object_id=user.id))
    return create_authenticated_session(response, db, user)


@router.post("/auth/logout")
def api_logout(request: Request, response: Response, db: Session = Depends(get_db)):
    _user, session = require_user(request, db)
    validate_csrf(request, session, None)
    session.revoked_at = utcnow()
    db.commit()
    delete_session_cookies(response)
    return {"ok": True}


@router.get("/catalog/products")
def catalog_products(request: Request, q: str | None = None, category: str | None = None, db: Session = Depends(get_db)):
    stmt = select(Product).where(Product.status == "active")
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Product.title.ilike(like), Product.description.ilike(like), Product.category.ilike(like)))
    if category:
        stmt = stmt.where(Product.category == category)
    products = list(db.scalars(stmt.order_by(Product.popularity.desc(), Product.created_at.desc())).all())
    categories = list(db.scalars(select(Product.category).where(Product.status == "active").distinct().order_by(Product.category)).all())
    user, _session = resolve_session(request, db)
    cart_ids = current_cart_product_ids(user.id) if user and user.role == "user" else set()
    return {
        "products": [{**product_json(product), "in_cart": product.id in cart_ids} for product in products],
        "categories": categories,
        "count": len(products),
        "q": q or "",
        "selected_category": category,
    }


@router.get("/catalog/products/{slug}")
def catalog_product_detail(slug: str, request: Request, db: Session = Depends(get_db)):
    product = db.scalar(select(Product).where(Product.slug == slug, Product.status == "active"))
    if not product:
        raise HTTPException(404, "Product not found")
    user, _session = resolve_session(request, db)
    return {
        "product": product_json(product),
        "is_in_cart": bool(user and user.role == "user" and product.id in current_cart_product_ids(user.id)),
    }


@router.get("/cart")
def api_cart(request: Request, db: Session = Depends(get_db)):
    user, _session = require_user(request, db)
    cart_ids = current_cart_product_ids(user.id)
    products = list(
        db.scalars(select(Product).where(Product.id.in_(cart_ids), Product.status == "active").order_by(Product.title)).all()
    ) if cart_ids else []
    return {"items": [product_json(product) for product in products], "count": len(products)}


@router.get("/account/preferences")
def api_preferences(request: Request, db: Session = Depends(get_db)):
    user, _session = require_user(request, db)
    return {"user": user_json(user)}


@router.put("/account/preferences")
def api_update_preferences(payload: PreferencesInput, request: Request, db: Session = Depends(get_db)):
    user, session = require_user(request, db)
    validate_csrf(request, session, None)
    user.personalization_enabled = payload.personalization_enabled
    user.digest_enabled = payload.personalization_enabled and payload.digest_enabled
    db.add(AuditLog(actor_user_id=user.id, action="preferences.update", object_type="user", object_id=user.id, audit_metadata={"personalization": user.personalization_enabled, "digest": user.digest_enabled}))
    db.commit()
    return {"ok": True, "user": user_json(user)}


@router.get("/account/profile")
def api_profile(request: Request, db: Session = Depends(get_db)):
    user, _session = require_user(request, db)
    return {"user": user_json(user), "digest_time_gmt": configured_digest_time_gmt(db)}


@router.put("/account/profile")
def api_update_profile(payload: ProfileUpdateInput, request: Request, db: Session = Depends(get_db)):
    user, session = require_user(request, db)
    validate_csrf(request, session, None)
    if not verify_password(user.password_hash, payload.current_password):
        raise HTTPException(400, "Current password is incorrect")
    local_part = payload.email_local.strip().lower()
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?", local_part) or ".." in local_part:
        raise HTTPException(400, "Enter a valid email account name")
    current_email = user.email.lower()
    email_domain = current_email.rsplit("@", 1)[1]
    updated_email = f"{local_part}@{email_domain}"
    digest_email_value = payload.digest_email.strip()
    try:
        updated_digest_email = str(DigestEmailInput(email=digest_email_value).email).lower() if digest_email_value else None
    except ValueError as exc:
        raise HTTPException(400, "Enter a valid daily digest email address") from exc
    duplicate = db.scalar(select(User.id).where(User.email == updated_email, User.id != user.id))
    if duplicate:
        raise HTTPException(400, "That email account name is already in use")
    email_changed = updated_email != current_email
    digest_email_changed = updated_digest_email != user.digest_email
    if email_changed or digest_email_changed:
        previous_digest_email = user.digest_email
        user.email = updated_email
        user.digest_email = updated_digest_email
        db.add(AuditLog(
            actor_user_id=user.id,
            action="user.email.updated" if email_changed else "user.digest_email.updated",
            object_type="user",
            object_id=user.id,
            audit_metadata={
                "old_email_hash": hashlib.sha256(current_email.encode()).hexdigest(),
                "new_email_hash": hashlib.sha256(updated_email.encode()).hexdigest(),
                "domain": email_domain,
                "digest_email_changed": digest_email_changed,
                "old_digest_email_hash": hashlib.sha256(previous_digest_email.encode()).hexdigest() if previous_digest_email else None,
                "new_digest_email_hash": hashlib.sha256(updated_digest_email.encode()).hexdigest() if updated_digest_email else None,
                "digest_email_configured": bool(updated_digest_email),
            },
        ))
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(400, "That email account name is already in use") from exc
    return {"ok": True, "user": user_json(user)}


@router.post("/account/personalization-history/delete")
def api_delete_personalization_history(payload: DeleteHistoryInput, request: Request, db: Session = Depends(get_db)):
    user, session = require_user(request, db)
    validate_csrf(request, session, None)
    if payload.confirmation.strip().upper() != "DELETE":
        raise HTTPException(400, "Type DELETE to confirm the personalization history reset")
    recommendation_ids = list(db.scalars(select(Recommendation.id).where(Recommendation.user_id == user.id)).all())
    if recommendation_ids:
        delivery_ids = list(db.scalars(select(Delivery.id).where(Delivery.recommendation_id.in_(recommendation_ids))).all())
        if delivery_ids:
            db.execute(delete(DeliveryAttempt).where(DeliveryAttempt.delivery_id.in_(delivery_ids)))
            db.execute(delete(Delivery).where(Delivery.id.in_(delivery_ids)))
        db.execute(delete(RecommendationExposure).where(RecommendationExposure.recommendation_id.in_(recommendation_ids)))
        db.execute(delete(RecommendationItem).where(RecommendationItem.recommendation_id.in_(recommendation_ids)))
        db.execute(delete(Recommendation).where(Recommendation.id.in_(recommendation_ids)))
    db.execute(delete(ServiceInvocation).where(ServiceInvocation.user_id == user.id))
    db.execute(delete(RecommendationRun).where(RecommendationRun.user_id == user.id))
    db.execute(delete(BehavioralSignal).where(BehavioralSignal.user_id == user.id))
    db.execute(delete(ActivityEvent).where(ActivityEvent.user_id == user.id))
    db.execute(delete(UserInterestProfile).where(UserInterestProfile.user_id == user.id))
    db.add(UserInterestProfile(user_id=user.id, profile_version=0, journey_stage="exploration"))
    db.add(AuditLog(actor_user_id=user.id, action="personalization.history_deleted", object_type="user", object_id=user.id, audit_metadata={"scope": "events_signals_profiles_recommendations_runs_telemetry_deliveries"}))
    db.commit()
    return {"ok": True}


@router.get("/admin/dashboard")
def api_admin_dashboard(request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    recommendation_impressions = db.scalar(select(func.count(ActivityEvent.id)).where(ActivityEvent.event_type == "recommendation_impression")) or 0
    recommendation_clicks = db.scalar(select(func.count(ActivityEvent.id)).where(ActivityEvent.event_type == "recommendation_clicked")) or 0
    purchases = db.scalar(select(func.count(ActivityEvent.id)).where(ActivityEvent.event_type == "purchase_completed")) or 0
    metrics = {
        "users": db.scalar(select(func.count(User.id))) or 0,
        "events": db.scalar(select(func.count(ActivityEvent.id))) or 0,
        "signals": db.scalar(select(func.count(BehavioralSignal.id))) or 0,
        "runs": db.scalar(select(func.count(RecommendationRun.id))) or 0,
        "failed_runs": db.scalar(select(func.count(RecommendationRun.id)).where(RecommendationRun.status == "failed")) or 0,
        "pending_sync": db.scalar(select(func.count(CatalogOutbox.id)).where(CatalogOutbox.status.in_(["pending", "failed"]))) or 0,
        "recommendation_ctr": f"{(recommendation_clicks / recommendation_impressions * 100) if recommendation_impressions else 0:.1f}%",
        "purchases": purchases,
        "delivery_failures": db.scalar(select(func.count(Delivery.id)).where(Delivery.status.in_(["failed", "overdue"]))) or 0,
    }
    recent_events = list(db.scalars(select(ActivityEvent).order_by(ActivityEvent.id.desc()).limit(12)).all())
    recent_runs = list(db.scalars(select(RecommendationRun).order_by(RecommendationRun.created_at.desc()).limit(8)).all())
    return {
        "metrics": metrics,
        "recent_events": [event_json(db, event) for event in recent_events],
        "recent_runs": [run_json(db, run) for run in recent_runs],
        "mesh_enabled": mesh_gateway.enabled,
    }


@router.get("/admin/activity/snapshot")
def api_admin_activity_snapshot(request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    events = list(db.scalars(select(ActivityEvent).order_by(ActivityEvent.id.desc()).limit(40)).all())
    signals = list(db.scalars(select(BehavioralSignal).order_by(BehavioralSignal.last_observed_at.desc()).limit(40)).all())
    profiles = list(db.scalars(select(UserInterestProfile).order_by(UserInterestProfile.updated_at.desc()).limit(20)).all())
    return {
        "events": [event_json(db, event) for event in events],
        "signals": [signal_json(db, signal) for signal in signals],
        "profiles": [profile_json(db, profile) for profile in profiles],
        "latest_event_id": events[0].id if events else 0,
    }


@router.get("/admin/products")
def api_admin_products(request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    products = list(db.scalars(select(Product).order_by(Product.updated_at.desc())).all())
    states = {state.product_id: state for state in db.scalars(select(ProductVectorState)).all()}
    return {
        "items": [
            {
                **product_json(product),
                "vector_state": {
                    "status": states[product.id].status,
                    "embedding_model": states[product.id].embedding_model,
                    "synced_at": iso_utc(states[product.id].synced_at),
                    "last_error": states[product.id].last_error,
                } if product.id in states else None,
            }
            for product in products
        ]
    }


@router.post("/admin/products", status_code=201)
def api_admin_product_create(payload: ProductInput, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    admin, session = require_admin(request, db)
    validate_csrf(request, session, None)
    product = create_product(db, payload)
    db.add(AuditLog(actor_user_id=admin.id, action="product.create", object_type="product", object_id=product.id))
    db.commit()
    background.add_task(sync_pending_catalog)
    return {"ok": True, "product": product_json(product)}


@router.get("/admin/products/{product_id}")
def api_admin_product_detail(product_id: str, request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(404, "Product not found")
    return {"product": product_json(product)}


@router.put("/admin/products/{product_id}")
def api_admin_product_update(product_id: str, payload: ProductInput, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    admin, session = require_admin(request, db)
    validate_csrf(request, session, None)
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(404, "Product not found")
    update_product(db, product, payload)
    db.add(AuditLog(actor_user_id=admin.id, action="product.update", object_type="product", object_id=product.id, audit_metadata={"version": product.version}))
    db.commit()
    background.add_task(sync_pending_catalog)
    return {"ok": True, "product": product_json(product)}


@router.post("/admin/products/{product_id}/archive")
def api_admin_product_archive(product_id: str, request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    admin, session = require_admin(request, db)
    validate_csrf(request, session, None)
    product = db.get(Product, product_id)
    if not product:
        raise HTTPException(404, "Product not found")
    if product.status != "archived":
        archive_product(db, product)
        db.add(AuditLog(actor_user_id=admin.id, action="product.archive", object_type="product", object_id=product.id, audit_metadata={"version": product.version}))
        db.commit()
        background.add_task(sync_pending_catalog)
    return {"ok": True, "product": product_json(product)}


def admin_schedule_changes_today(db: Session, now: datetime | None = None) -> int:
    now = (now or utcnow()).astimezone(timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end = day_start + timedelta(days=1)
    return db.scalar(
        select(func.count(AuditLog.id)).where(
            AuditLog.action == "delivery.schedule.updated",
            AuditLog.created_at >= day_start,
            AuditLog.created_at < day_end,
        )
    ) or 0


@router.get("/admin/deliveries")
def api_admin_deliveries(request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    deliveries = list(db.scalars(select(Delivery).order_by(Delivery.scheduled_for.desc()).limit(100)).all())
    rows = []
    for delivery in deliveries:
        user = db.get(User, delivery.user_id)
        attempts = list(db.scalars(select(DeliveryAttempt).where(DeliveryAttempt.delivery_id == delivery.id).order_by(DeliveryAttempt.attempt_number)).all())
        rows.append({
            "id": delivery.id,
            "user_id": delivery.user_id,
            "user_name": user.display_name if user else "Unknown user",
            "recommendation_id": delivery.recommendation_id,
            "channel": delivery.channel,
            "scheduled_for": iso_utc(delivery.scheduled_for),
            "status": delivery.status,
            "digest_email": user.digest_email if user else None,
            "provider_receipt": delivery.provider_receipt,
            "sent_at": iso_utc(delivery.sent_at),
            "attempts": [{"attempt_number": attempt.attempt_number, "status": attempt.status, "error_detail": attempt.error_detail, "next_retry_at": iso_utc(attempt.next_retry_at), "created_at": iso_utc(attempt.created_at)} for attempt in attempts],
        })
    changes_used = admin_schedule_changes_today(db)
    return {
        "items": rows,
        "digest_time_gmt": configured_digest_time_gmt(db),
        "schedule_changes_used": changes_used,
        "schedule_changes_remaining": max(0, MAX_DAILY_DIGESTS - changes_used),
        "max_daily_digests": MAX_DAILY_DIGESTS,
    }


@router.post("/admin/deliveries/schedule-time")
def api_admin_delivery_schedule_time(payload: DeliveryScheduleInput, request: Request, db: Session = Depends(get_db)):
    admin, session = require_admin(request, db)
    validate_csrf(request, session, None)
    normalized = payload.digest_time_gmt.strip()
    if not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", normalized):
        raise HTTPException(400, "Digest time must use 24-hour HH:MM format in GMT")
    if normalized == configured_digest_time_gmt(db):
        return {"ok": True, "unchanged": True, "deliveries_created": 0, "digest_time_gmt": normalized}
    if admin_schedule_changes_today(db) >= MAX_DAILY_DIGESTS:
        raise HTTPException(429, "Daily digest schedule change limit reached")
    admins = db.scalars(select(User).where(User.role == "admin")).all()
    for admin_user in admins:
        admin_user.digest_time_gmt = normalized
    audit = AuditLog(actor_user_id=admin.id, action="delivery.schedule.updated", object_type="delivery", audit_metadata={"digest_time_gmt": normalized, "timezone": "GMT", "daily_limit": MAX_DAILY_DIGESTS})
    db.add(audit)
    db.flush()
    slot_key = audit.id
    db.commit()
    result = schedule_admin_digest_slot(normalized, slot_key)
    return {"ok": True, "unchanged": False, "deliveries_created": result["created"], "digest_time_gmt": normalized}


@router.post("/admin/deliveries/run")
def api_admin_deliveries_run(request: Request, background: BackgroundTasks, db: Session = Depends(get_db)):
    admin, session = require_admin(request, db)
    validate_csrf(request, session, None)
    db.add(AuditLog(actor_user_id=admin.id, action="delivery.dispatch.requested", object_type="delivery"))
    db.commit()
    background.add_task(schedule_due_digests)
    background.add_task(dispatch_due_deliveries)
    return {"ok": True}


@router.get("/admin/model-lab/options")
def api_admin_model_lab_options(request: Request, db: Session = Depends(get_db)):
    require_admin(request, db)
    users = list(db.scalars(select(User).where(User.role == "user").order_by(User.created_at.desc())).all())
    return {
        "users": [{"id": user.id, "display_name": user.display_name, "email": user.email} for user in users],
        "model_options": [
            {"id": get_settings().mesh_free_model, "tier": "Free", "default": True},
            {"id": get_settings().mesh_paid_model, "tier": "Paid", "default": False},
            {"id": get_settings().mesh_premium_model, "tier": "Premium", "default": False},
        ],
        "mesh_enabled": mesh_gateway.enabled,
    }
