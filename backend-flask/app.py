"""
Smart Canteen Pre-Order System — Python Flask + MySQL Backend
=============================================================
API-compatible drop-in backend for the existing React frontend.

Features:
- Student registration & login (scrypt password hashing + HMAC Bearer tokens)
- One-time admin claim or env-configured ADMIN_PASSCODE
- Full menu CRUD (VEG, NON-VEG, SNACKS, BEVERAGES) with real-time stock tracking
- ACID MySQL InnoDB transactions (SELECT ... FOR UPDATE) for FCFS ordering
- 5-minute temporary stock reservations with automatic background expiry release
- Mandatory online payment (Razorpay HMAC-SHA256 + signed sandbox test mode)
- Verified idempotent Razorpay webhook (/api/payments/webhook)
- Order history, payment status, refunds with stock restoration
- Live order tracking & inventory sync over Server-Sent Events (/api/events)
- Admin inventory logs & daily / weekly / monthly sales reports
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import queue
import re
import secrets
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from functools import wraps
from typing import Any

import pymysql
import requests
from dotenv import load_dotenv
from flask import Flask, Response, g, jsonify, request
from flask_cors import CORS
from pymysql.cursors import DictCursor

load_dotenv()

# ---- Configuration ----

PORT = int(os.getenv("PORT", "5000"))
FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").strip()

MYSQL_HOST = os.getenv("MYSQL_HOST", "127.0.0.1").strip()
MYSQL_PORT = int(os.getenv("MYSQL_PORT", "3306"))
MYSQL_USER = os.getenv("MYSQL_USER", "root").strip()
MYSQL_PASSWORD = os.getenv("MYSQL_PASSWORD", "")
MYSQL_DATABASE = os.getenv("MYSQL_DATABASE", "smart_canteen").strip()

_raw_session_secret = os.getenv("SESSION_SECRET", "").strip()
SESSION_SECRET = (
    _raw_session_secret if len(_raw_session_secret) >= 16 else secrets.token_hex(32)
)
SANDBOX_PAYMENT_SECRET = secrets.token_hex(32)

ENV_ADMIN_PASSCODE = os.getenv("ADMIN_PASSCODE", "").strip()
ENV_ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@smartcanteen.local").strip().lower()

RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "").strip()
RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
RAZORPAY_WEBHOOK_SECRET = os.getenv("RAZORPAY_WEBHOOK_SECRET", "").strip()
RAZORPAY_CONFIGURED = bool(RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)

RESERVATION_HOLD_SECONDS = 5 * 60
TOKEN_TTL_SECONDS = 24 * 60 * 60  # 24 hours

VALID_CATEGORIES = ("VEG", "NON-VEG", "SNACKS", "BEVERAGES")
VALID_PAYMENT_CHANNELS = (
    "UPI",
    "Google Pay",
    "PhonePe",
    "Paytm",
    "Debit Card",
    "Credit Card",
)
VALID_SPICE_LEVELS = ("Mild", "Medium", "Spicy")

PICKUP_SLOT_TEMPLATES = [
    {"id": "slot-1", "label": "09:30 AM", "window": "Morning Break (09:30 – 10:00)", "capacity": 50},
    {"id": "slot-2", "label": "12:45 PM", "window": "Lunch Break (12:45 – 01:30)", "capacity": 70},
    {"id": "slot-3", "label": "03:30 PM", "window": "Evening Break (03:30 – 04:00)", "capacity": 50},
]

ALLOWED_STATUS_TRANSITIONS: dict[str, list[str]] = {
    "awaiting_payment": [],
    "confirmed": ["accepted", "preparing", "cancelled"],
    "accepted": ["preparing", "cancelled"],
    "preparing": ["ready", "cancelled"],
    "ready": ["completed"],
    "completed": [],
    "payment_failed": [],
    "expired": [],
    "cancelled": [],
}

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SLUG_RE = re.compile(r"[^a-z0-9]+")

# ---- Flask App & Restricted CORS ----

app = Flask(__name__)
allowed_origins = [o.strip() for o in FRONTEND_ORIGIN.split(",") if o.strip()]
CORS(
    app,
    resources={r"/api/*": {"origins": allowed_origins}},
    supports_credentials=False,
    allow_headers=["Content-Type", "Authorization", "X-Razorpay-Signature", "X-Razorpay-Event-Id"],
    methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
)

# ---- Real-Time SSE Hub ----

_sse_lock = threading.Lock()
_sse_clients: list[queue.Queue[str]] = []


def broadcast_event(event_name: str, data: dict[str, Any]) -> None:
    payload = f"event: {event_name}\ndata: {json.dumps(data, default=str)}\n\n"
    with _sse_lock:
        dead: list[queue.Queue[str]] = []
        for q in _sse_clients:
            try:
                q.put_nowait(payload)
            except queue.Full:
                dead.append(q)
        for q in dead:
            if q in _sse_clients:
                _sse_clients.remove(q)


# ---- MySQL Helper ----


def get_db() -> pymysql.connections.Connection:
    return pymysql.connect(
        host=MYSQL_HOST,
        port=MYSQL_PORT,
        user=MYSQL_USER,
        password=MYSQL_PASSWORD,
        database=MYSQL_DATABASE,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=False,
    )


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_iso(dt: datetime | str | None) -> str | None:
    if dt is None:
        return None
    if isinstance(dt, str):
        return dt if dt.endswith("Z") else f"{dt}Z"
    return dt.isoformat(timespec="milliseconds") + "Z"


def to_float(val: Any) -> float:
    if isinstance(val, Decimal):
        return float(val)
    return float(val or 0)


# ---- Password Hashing & Token Helpers ----


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=64)
    return f"{salt.hex()}:{derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    parts = stored_hash.split(":")
    if len(parts) != 2:
        return False
    salt_hex, key_hex = parts
    try:
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(key_hex)
    except ValueError:
        return False
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=len(expected))
    return hmac.compare_digest(derived, expected)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64url_decode(encoded: str) -> bytes:
    padding = "=" * (-len(encoded) % 4)
    return base64.urlsafe_b64decode(encoded + padding)


def create_token(user: dict[str, Any]) -> str:
    payload = {
        "sub": user["id"],
        "email": user["email"],
        "role": user["role"],
        "name": user["name"],
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    body = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(SESSION_SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64url_encode(sig)}"


def verify_token(token: str) -> dict[str, Any] | None:
    parts = token.split(".")
    if len(parts) != 2:
        return None
    body, sig_b64 = parts
    expected_sig = _b64url_encode(
        hmac.new(SESSION_SECRET.encode("utf-8"), body.encode("ascii"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig_b64, expected_sig):
        return None
    try:
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
    except (ValueError, json.JSONDecodeError):
        return None
    if int(payload.get("exp", 0)) < int(time.time()):
        return None
    return payload


def sanitize_image_url(raw: Any) -> str | None:
    if not isinstance(raw, str):
        return None
    url = raw.strip()
    if not url:
        return None
    if url.startswith("/") and not url.startswith("//"):
        return url
    if url.lower().startswith(("http://", "https://")):
        return url
    return None


def compute_sandbox_signature(order_id: str, gateway_order_id: str) -> str:
    msg = f"{order_id}|{gateway_order_id}".encode("utf-8")
    return hmac.new(SANDBOX_PAYMENT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()


# ---- Simple Per-IP Auth Rate Limiter ----

_rate_lock = threading.Lock()
_rate_buckets: dict[str, list[float]] = {}


def check_auth_rate_limit(max_requests: int = 30, window_seconds: int = 60) -> bool:
    ip = request.headers.get("X-Forwarded-For", request.remote_addr or "local").split(",")[0].strip()
    now = time.time()
    cutoff = now - window_seconds
    with _rate_lock:
        timestamps = [t for t in _rate_buckets.get(ip, []) if t > cutoff]
        if len(timestamps) >= max_requests:
            _rate_buckets[ip] = timestamps
            return False
        timestamps.append(now)
        _rate_buckets[ip] = timestamps
    return True


# ---- Auth Decorators ----


def _extract_user_from_header() -> dict[str, Any] | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:].strip()
    payload = verify_token(token)
    if not payload:
        return None

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, name, email, roll_number, role, created_at FROM users WHERE id = %s",
                (payload["sub"],),
            )
            row = cur.fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "rollNumber": row["roll_number"],
            "role": row["role"],
            "createdAt": to_iso(row["created_at"]),
        }
    finally:
        conn.close()


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _extract_user_from_header()
        if not user:
            return jsonify({"error": "Please sign in to continue."}), 401
        g.user = user
        return fn(*args, **kwargs)

    return wrapper


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _extract_user_from_header()
        if not user:
            return jsonify({"error": "Please sign in to continue."}), 401
        if user["role"] != "admin":
            return jsonify({"error": "Administrator access is required."}), 403
        g.user = user
        return fn(*args, **kwargs)

    return wrapper


# ---- Serializers & Inventory Helpers ----


def serialize_menu_row(row: dict[str, Any], reserved_map: dict[str, int]) -> dict[str, Any]:
    total_stock = max(0, int(row["total_stock"]))
    confirmed_stock = max(0, min(total_stock, int(row["confirmed_stock"])))
    reserved_stock = max(0, int(reserved_map.get(row["id"], 0)))
    available_stock = max(0, total_stock - confirmed_stock - reserved_stock)
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "description": row["description"],
        "price": to_float(row["price"]),
        "prepMinutes": int(row["prep_minutes"]),
        "isVeg": bool(row["is_veg"]),
        "available": bool(row["available"]),
        "featured": bool(row["featured"]),
        "totalStock": total_stock,
        "confirmedStock": confirmed_stock,
        "reservedStock": reserved_stock,
        "availableStock": available_stock,
        "imageUrl": row["image_url"] or None,
        "accentTone": row["accent_tone"] or None,
        "spiceLevel": row["spice_level"] or "Medium",
        "createdAt": to_iso(row["created_at"]),
        "updatedAt": to_iso(row["updated_at"]),
    }


def get_reserved_stock_map(cur: DictCursor, now: datetime | None = None) -> dict[str, int]:
    now_dt = now or utc_now()
    cur.execute(
        """
        SELECT oi.menu_item_id, COALESCE(SUM(oi.quantity), 0) AS qty
        FROM order_items oi
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.status = 'awaiting_payment'
          AND o.reservation_expires_at IS NOT NULL
          AND o.reservation_expires_at > %s
        GROUP BY oi.menu_item_id
        """,
        (now_dt,),
    )
    return {r["menu_item_id"]: int(r["qty"]) for r in cur.fetchall()}


def fetch_public_menu(cur: DictCursor) -> list[dict[str, Any]]:
    reserved_map = get_reserved_stock_map(cur)
    cur.execute("SELECT * FROM menu_items ORDER BY created_at ASC, name ASC")
    return [serialize_menu_row(r, reserved_map) for r in cur.fetchall()]


def fetch_orders_with_items(cur: DictCursor, where_sql: str = "", params: tuple[Any, ...] = ()) -> list[dict[str, Any]]:
    cur.execute(f"SELECT * FROM orders {where_sql} ORDER BY created_at DESC", params)
    rows = cur.fetchall()
    if not rows:
        return []
    order_ids = [r["id"] for r in rows]
    placeholders = ",".join(["%s"] * len(order_ids))
    cur.execute(
        f"SELECT * FROM order_items WHERE order_id IN ({placeholders}) ORDER BY id ASC",
        tuple(order_ids),
    )
    items_by_order: dict[str, list[dict[str, Any]]] = {oid: [] for oid in order_ids}
    for it in cur.fetchall():
        items_by_order[it["order_id"]].append(
            {
                "menuItemId": it["menu_item_id"],
                "name": it["name"],
                "price": to_float(it["unit_price"]),
                "quantity": int(it["quantity"]),
                "lineTotal": to_float(it["line_total"]),
                "isVeg": bool(it["is_veg"]),
            }
        )
    result = []
    for r in rows:
        result.append(
            {
                "id": r["id"],
                "tokenNumber": r["token_number"],
                "userId": r["user_id"],
                "userName": r["user_name"],
                "userEmail": r["user_email"],
                "rollNumber": r["roll_number"] or None,
                "items": items_by_order.get(r["id"], []),
                "totalAmount": to_float(r["total_amount"]),
                "pickupSlot": r["pickup_slot"],
                "paymentChannel": r["payment_channel"],
                "paymentStatus": r["payment_status"],
                "paymentTransactionId": r["payment_transaction_id"] or None,
                "gatewayOrderId": r["gateway_order_id"] or None,
                "gatewayMode": r["gateway_mode"],
                "status": r["status"],
                "note": r["note"] or None,
                "reservedAt": to_iso(r["reserved_at"]),
                "reservationExpiresAt": to_iso(r["reservation_expires_at"]),
                "paidAt": to_iso(r["paid_at"]),
                "refundedAt": to_iso(r["refunded_at"]),
                "refundTransactionId": r["refund_transaction_id"] or None,
                "createdAt": to_iso(r["created_at"]),
                "updatedAt": to_iso(r["updated_at"]),
            }
        )
    return result


def append_inventory_log(
    cur: DictCursor,
    *,
    menu_item_id: str,
    item_name: str,
    event_type: str,
    quantity_delta: int,
    resulting_available: int,
    actor_email: str,
    note: str,
    order_id: str | None = None,
    token_number: str | None = None,
) -> None:
    cur.execute(
        """
        INSERT INTO inventory_logs (
          id, menu_item_id, item_name, event_type, quantity_delta,
          resulting_available, order_id, token_number, actor_email, note
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """,
        (
            f"inv_{uuid.uuid4()}",
            menu_item_id,
            item_name,
            event_type,
            quantity_delta,
            max(0, resulting_available),
            order_id,
            token_number,
            actor_email,
            note[:300],
        ),
    )


def release_expired_reservations(cur: DictCursor) -> list[dict[str, Any]]:
    now = utc_now()
    cur.execute(
        """
        SELECT id, token_number
        FROM orders
        WHERE status = 'awaiting_payment'
          AND reservation_expires_at IS NOT NULL
          AND reservation_expires_at <= %s
        FOR UPDATE
        """,
        (now,),
    )
    expired = cur.fetchall()
    if not expired:
        return []

    expired_ids = [r["id"] for r in expired]
    placeholders = ",".join(["%s"] * len(expired_ids))
    cur.execute(
        f"""
        UPDATE orders
        SET status = 'expired', payment_status = 'expired', updated_at = %s
        WHERE id IN ({placeholders})
        """,
        (now, *expired_ids),
    )
    reserved_after = get_reserved_stock_map(cur, now)
    for row in expired:
        cur.execute("SELECT menu_item_id, name, quantity FROM order_items WHERE order_id = %s", (row["id"],))
        for it in cur.fetchall():
            cur.execute("SELECT total_stock, confirmed_stock FROM menu_items WHERE id = %s", (it["menu_item_id"],))
            m = cur.fetchone()
            avail = (
                max(0, int(m["total_stock"]) - int(m["confirmed_stock"]) - reserved_after.get(it["menu_item_id"], 0))
                if m
                else 0
            )
            append_inventory_log(
                cur,
                menu_item_id=it["menu_item_id"],
                item_name=it["name"],
                event_type="RELEASE_EXPIRED",
                quantity_delta=int(it["quantity"]),
                resulting_available=avail,
                order_id=row["id"],
                token_number=row["token_number"],
                actor_email="system@smartcanteen",
                note=f"5-minute payment window expired — released {it['quantity']} unit(s)",
            )
    return expired


def compute_pickup_slots(cur: DictCursor) -> list[dict[str, Any]]:
    cur.execute(
        """
        SELECT pickup_slot, COUNT(*) AS active_count
        FROM orders
        WHERE status IN ('awaiting_payment', 'confirmed', 'accepted', 'preparing', 'ready')
        GROUP BY pickup_slot
        """
    )
    counts = {r["pickup_slot"]: int(r["active_count"]) for r in cur.fetchall()}
    return [
        {
            "label": s["label"],
            "window": s["window"],
            "capacity": s["capacity"],
            "activeOrders": counts.get(s["label"], 0),
        }
        for s in PICKUP_SLOT_TEMPLATES
    ]


def _confirm_order_payment(
    cur: DictCursor,
    order_id: str,
    payment_txn_id: str,
    actor_email: str,
    note: str,
) -> dict[str, Any] | None:
    cur.execute("SELECT * FROM orders WHERE id = %s FOR UPDATE", (order_id,))
    order = cur.fetchone()
    if not order:
        return None
    if order["payment_status"] == "paid":
        return fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]
    if order["status"] != "awaiting_payment":
        return None

    now = utc_now()
    cur.execute("SELECT menu_item_id, name, quantity FROM order_items WHERE order_id = %s", (order_id,))
    items = cur.fetchall()
    for it in items:
        cur.execute(
            "SELECT id, name, total_stock, confirmed_stock FROM menu_items WHERE id = %s FOR UPDATE",
            (it["menu_item_id"],),
        )
        m = cur.fetchone()
        if m:
            new_confirmed = min(int(m["total_stock"]), int(m["confirmed_stock"]) + int(it["quantity"]))
            cur.execute(
                "UPDATE menu_items SET confirmed_stock = %s, updated_at = %s WHERE id = %s",
                (new_confirmed, now, m["id"]),
            )

    cur.execute(
        """
        UPDATE orders
        SET status = 'confirmed',
            payment_status = 'paid',
            payment_transaction_id = %s,
            paid_at = %s,
            updated_at = %s
        WHERE id = %s
        """,
        (payment_txn_id, now, now, order_id),
    )

    reserved_after = get_reserved_stock_map(cur, now)
    for it in items:
        cur.execute("SELECT total_stock, confirmed_stock FROM menu_items WHERE id = %s", (it["menu_item_id"],))
        m = cur.fetchone()
        avail = (
            max(0, int(m["total_stock"]) - int(m["confirmed_stock"]) - reserved_after.get(it["menu_item_id"], 0))
            if m
            else 0
        )
        append_inventory_log(
            cur,
            menu_item_id=it["menu_item_id"],
            item_name=it["name"],
            event_type="CONFIRM_SALE",
            quantity_delta=0,
            resulting_available=avail,
            order_id=order_id,
            token_number=order["token_number"],
            actor_email=actor_email,
            note=note,
        )

    return fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]


def _release_reservation_order(
    cur: DictCursor,
    order_id: str,
    actor_email: str,
    reason: str,
) -> dict[str, Any] | None:
    cur.execute("SELECT * FROM orders WHERE id = %s FOR UPDATE", (order_id,))
    order = cur.fetchone()
    if not order:
        return None
    if order["status"] != "awaiting_payment":
        return fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]

    now = utc_now()
    cur.execute(
        """
        UPDATE orders
        SET status = 'payment_failed', payment_status = 'failed', updated_at = %s
        WHERE id = %s
        """,
        (now, order_id),
    )
    reserved_after = get_reserved_stock_map(cur, now)
    cur.execute("SELECT menu_item_id, name, quantity FROM order_items WHERE order_id = %s", (order_id,))
    for it in cur.fetchall():
        cur.execute("SELECT total_stock, confirmed_stock FROM menu_items WHERE id = %s", (it["menu_item_id"],))
        m = cur.fetchone()
        avail = (
            max(0, int(m["total_stock"]) - int(m["confirmed_stock"]) - reserved_after.get(it["menu_item_id"], 0))
            if m
            else 0
        )
        append_inventory_log(
            cur,
            menu_item_id=it["menu_item_id"],
            item_name=it["name"],
            event_type="RELEASE_FAIL",
            quantity_delta=int(it["quantity"]),
            resulting_available=avail,
            order_id=order_id,
            token_number=order["token_number"],
            actor_email=actor_email,
            note=reason,
        )
    return fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]


# ---- Background Expiry Sweeper ----


def _expiry_sweeper_loop() -> None:
    while True:
        time.sleep(5)
        try:
            conn = get_db()
            try:
                conn.begin()
                with conn.cursor() as cur:
                    expired = release_expired_reservations(cur)
                    if expired:
                        menu_snapshot = fetch_public_menu(cur)
                conn.commit()
                if expired:
                    for row in expired:
                        broadcast_event(
                            "order:update",
                            {"orderId": row["id"], "status": "expired", "paymentStatus": "expired"},
                        )
                    broadcast_event(
                        "inventory:update",
                        {"items": menu_snapshot, "serverNow": to_iso(utc_now())},
                    )
            except Exception:
                conn.rollback()
            finally:
                conn.close()
        except Exception:
            # Keep background thread alive if MySQL restarts temporarily
            pass


# ---- Health & Real-Time Events ----


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "backend": "python-flask-mysql"})


@app.get("/api/events")
def sse_events():
    client_queue: queue.Queue[str] = queue.Queue(maxsize=100)
    with _sse_lock:
        _sse_clients.append(client_queue)

    # Send initial live inventory snapshot on connect
    try:
        conn = get_db()
        try:
            with conn.cursor() as cur:
                items = fetch_public_menu(cur)
            initial = json.dumps({"items": items, "serverNow": to_iso(utc_now())}, default=str)
            client_queue.put_nowait(f"event: inventory:update\ndata: {initial}\n\n")
        finally:
            conn.close()
    except Exception:
        pass

    def stream():
        try:
            while True:
                try:
                    msg = client_queue.get(timeout=25)
                    yield msg
                except queue.Empty:
                    yield ": keep-alive\n\n"
        finally:
            with _sse_lock:
                if client_queue in _sse_clients:
                    _sse_clients.remove(client_queue)

    return Response(
        stream(),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---- Auth Endpoints ----


@app.get("/api/auth/setup-status")
def setup_status():
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
            admin_count = int(cur.fetchone()["cnt"])
            cur.execute("SELECT meta_value FROM app_meta WHERE meta_key = 'admin_claimed'")
            meta_row = cur.fetchone()
            claimed = bool(meta_row and meta_row["meta_value"] == "1")
        return jsonify(
            {
                "adminSetupRequired": not ENV_ADMIN_PASSCODE and admin_count == 0 and not claimed,
                "envAdminConfigured": bool(ENV_ADMIN_PASSCODE),
                "razorpayConfigured": RAZORPAY_CONFIGURED,
            }
        )
    finally:
        conn.close()


@app.post("/api/auth/claim-admin")
def claim_admin():
    if not check_auth_rate_limit():
        return jsonify({"error": "Too many attempts. Please wait a minute."}), 429
    if ENV_ADMIN_PASSCODE:
        return jsonify({"error": "Admin passcode is already managed via server environment."}), 409

    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if len(name) < 2 or len(name) > 80:
        return jsonify({"error": "Name must be between 2 and 80 characters."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify({"error": "Admin password must be at least 8 characters."}), 400

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' FOR UPDATE")
            if int(cur.fetchone()["cnt"]) > 0:
                conn.rollback()
                return jsonify({"error": "An administrator account already exists."}), 409

            user_id = f"usr_{uuid.uuid4()}"
            pw_hash = hash_password(password)
            cur.execute(
                """
                INSERT INTO users (id, name, email, role, password_hash)
                VALUES (%s, %s, %s, 'admin', %s)
                """,
                (user_id, name, email, pw_hash),
            )
            cur.execute(
                """
                INSERT INTO app_meta (meta_key, meta_value) VALUES ('admin_claimed', '1')
                ON DUPLICATE KEY UPDATE meta_value = '1'
                """
            )
            cur.execute("SELECT id, name, email, roll_number, role, created_at FROM users WHERE id = %s", (user_id,))
            row = cur.fetchone()
        conn.commit()
        user_obj = {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "rollNumber": row["roll_number"],
            "role": row["role"],
            "createdAt": to_iso(row["created_at"]),
        }
        return jsonify({"token": create_token(user_obj), "user": user_obj}), 201
    except pymysql.IntegrityError:
        conn.rollback()
        return jsonify({"error": "An account with this email already exists."}), 409
    finally:
        conn.close()


@app.post("/api/auth/register")
def register():
    if not check_auth_rate_limit():
        return jsonify({"error": "Too many attempts. Please wait a minute."}), 429

    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    roll_number = str(data.get("rollNumber", "")).strip()[:40] or None
    password = str(data.get("password", ""))

    if len(name) < 2 or len(name) > 80:
        return jsonify({"error": "Please enter your full name (2–80 characters)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid college email address."}), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM users WHERE email = %s", (email,))
            if cur.fetchone():
                conn.rollback()
                return jsonify({"error": "An account with this email already exists."}), 409

            user_id = f"usr_{uuid.uuid4()}"
            cur.execute(
                """
                INSERT INTO users (id, name, email, roll_number, role, password_hash)
                VALUES (%s, %s, %s, %s, 'student', %s)
                """,
                (user_id, name, email, roll_number, hash_password(password)),
            )
            cur.execute("SELECT id, name, email, roll_number, role, created_at FROM users WHERE id = %s", (user_id,))
            row = cur.fetchone()
        conn.commit()
        user_obj = {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "rollNumber": row["roll_number"],
            "role": row["role"],
            "createdAt": to_iso(row["created_at"]),
        }
        return jsonify({"token": create_token(user_obj), "user": user_obj}), 201
    except pymysql.IntegrityError:
        conn.rollback()
        return jsonify({"error": "An account with this email already exists."}), 409
    finally:
        conn.close()


@app.post("/api/auth/login")
def login():
    if not check_auth_rate_limit():
        return jsonify({"error": "Too many attempts. Please wait a minute."}), 429

    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Please enter both email and password."}), 400

    conn = get_db()
    try:
        with conn.cursor() as cur:
            # Env-configured admin passcode always takes precedence
            if ENV_ADMIN_PASSCODE and email == ENV_ADMIN_EMAIL and hmac.compare_digest(password, ENV_ADMIN_PASSCODE):
                cur.execute("SELECT id, name, email, roll_number, role, created_at FROM users WHERE email = %s", (email,))
                admin_row = cur.fetchone()
                if not admin_row:
                    conn.begin()
                    admin_id = f"usr_{uuid.uuid4()}"
                    cur.execute(
                        """
                        INSERT INTO users (id, name, email, role, password_hash)
                        VALUES (%s, 'Canteen Admin', %s, 'admin', %s)
                        """,
                        (admin_id, email, hash_password(ENV_ADMIN_PASSCODE)),
                    )
                    cur.execute("SELECT id, name, email, roll_number, role, created_at FROM users WHERE id = %s", (admin_id,))
                    admin_row = cur.fetchone()
                    conn.commit()
                user_obj = {
                    "id": admin_row["id"],
                    "name": admin_row["name"],
                    "email": admin_row["email"],
                    "rollNumber": admin_row["roll_number"],
                    "role": "admin",
                    "createdAt": to_iso(admin_row["created_at"]),
                }
                return jsonify({"token": create_token(user_obj), "user": user_obj})

            cur.execute("SELECT * FROM users WHERE email = %s", (email,))
            row = cur.fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return jsonify({"error": "Invalid email or password."}), 401

        user_obj = {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "rollNumber": row["roll_number"],
            "role": row["role"],
            "createdAt": to_iso(row["created_at"]),
        }
        return jsonify({"token": create_token(user_obj), "user": user_obj})
    finally:
        conn.close()


@app.get("/api/auth/me")
@require_auth
def auth_me():
    return jsonify({"user": g.user})


# ---- Public Menu & Pickup Slots ----


@app.get("/api/menu")
def get_menu():
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)
            items = fetch_public_menu(cur)
        conn.commit()
        return jsonify({"items": items, "serverNow": to_iso(utc_now())})
    finally:
        conn.close()


@app.get("/api/pickup-slots")
def get_pickup_slots():
    conn = get_db()
    try:
        with conn.cursor() as cur:
            slots = compute_pickup_slots(cur)
        return jsonify({"slots": slots})
    finally:
        conn.close()


# ---- Atomic FCFS Reservations & Mandatory Online Payment ----


@app.post("/api/reservations")
@require_auth
def create_reservation():
    data = request.get_json(silent=True) or {}
    raw_items = data.get("items")
    pickup_slot = str(data.get("pickupSlot", "")).strip()
    payment_channel = str(data.get("paymentChannel", "")).strip()
    idempotency_key = str(data.get("idempotencyKey", "")).strip()[:128]
    note = str(data.get("note", "")).strip()[:240] or None

    if payment_channel not in VALID_PAYMENT_CHANNELS:
        return (
            jsonify({"error": "Online payment is mandatory. Please select UPI, Google Pay, PhonePe, Paytm, or Card."}),
            400,
        )
    if not isinstance(raw_items, list) or len(raw_items) == 0 or len(raw_items) > 30:
        return jsonify({"error": "Your cart is empty or contains too many line items."}), 400
    if not idempotency_key:
        return jsonify({"error": "Missing idempotency key for safe checkout."}), 400

    # Aggregate requested quantities per item
    req_qty: dict[str, int] = {}
    for entry in raw_items:
        if not isinstance(entry, dict):
            return jsonify({"error": "Invalid cart item format."}), 400
        menu_id = str(entry.get("menuItemId", "")).strip()
        try:
            qty = int(entry.get("quantity", 0))
        except (TypeError, ValueError):
            return jsonify({"error": "Quantity must be an integer between 1 and 20."}), 400
        if not menu_id or qty < 1 or qty > 20:
            return jsonify({"error": "Each item quantity must be between 1 and 20."}), 400
        req_qty[menu_id] = req_qty.get(menu_id, 0) + qty

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)

            # Idempotency check
            cur.execute(
                "SELECT id, gateway_order_id, gateway_mode, total_amount FROM orders WHERE user_id = %s AND idempotency_key = %s",
                (g.user["id"], idempotency_key),
            )
            existing = cur.fetchone()
            if existing:
                order_obj = fetch_orders_with_items(cur, "WHERE id = %s", (existing["id"],))[0]
                conn.commit()
                amount_paise = int(round(order_obj["totalAmount"] * 100))
                payment_session: dict[str, Any] = {
                    "mode": order_obj["gatewayMode"],
                    "gatewayOrderId": order_obj["gatewayOrderId"],
                    "amountPaise": amount_paise,
                    "currency": "INR",
                }
                if order_obj["gatewayMode"] == "razorpay":
                    payment_session["razorpayKeyId"] = RAZORPAY_KEY_ID
                else:
                    payment_session["sandboxSignature"] = compute_sandbox_signature(
                        order_obj["id"], order_obj["gatewayOrderId"]
                    )
                return jsonify(
                    {
                        "order": order_obj,
                        "serverNow": to_iso(utc_now()),
                        "paymentSession": payment_session,
                    }
                )

            slots = compute_pickup_slots(cur)
            slot_info = next((s for s in slots if s["label"] == pickup_slot), None)
            if not slot_info:
                conn.rollback()
                return jsonify({"error": "Please select a valid pickup time slot."}), 400
            if slot_info["activeOrders"] >= slot_info["capacity"]:
                conn.rollback()
                return jsonify({"error": f"The {pickup_slot} pickup slot is currently full. Please choose another time slot."}), 409

            # Lock requested menu items in deterministic order to avoid deadlocks
            sorted_ids = sorted(req_qty.keys())
            placeholders = ",".join(["%s"] * len(sorted_ids))
            cur.execute(
                f"SELECT * FROM menu_items WHERE id IN ({placeholders}) FOR UPDATE",
                tuple(sorted_ids),
            )
            menu_rows = {r["id"]: r for r in cur.fetchall()}
            reserved_map = get_reserved_stock_map(cur)

            line_items = []
            total_amount = Decimal("0.00")
            for mid in sorted_ids:
                m = menu_rows.get(mid)
                if not m or not bool(m["available"]):
                    conn.rollback()
                    item_name = m["name"] if m else "This item"
                    return jsonify({"error": f"Sorry! {item_name} is currently unavailable."}), 409

                available = max(
                    0,
                    int(m["total_stock"]) - int(m["confirmed_stock"]) - reserved_map.get(mid, 0),
                )
                qty = req_qty[mid]
                if available < qty:
                    conn.rollback()
                    if available == 0:
                        return jsonify({"error": f"Sorry! {m['name']} is currently unavailable."}), 409
                    return jsonify({"error": f"Only {available} of {m['name']} left right now. Please adjust quantity."}), 409

                unit_price = Decimal(str(m["price"]))
                line_total = unit_price * qty
                total_amount += line_total
                line_items.append(
                    {
                        "menu_item_id": m["id"],
                        "name": m["name"],
                        "unit_price": unit_price,
                        "quantity": qty,
                        "line_total": line_total,
                        "is_veg": int(bool(m["is_veg"])),
                        "category": m["category"],
                        "avail_after": available - qty,
                    }
                )

            # Atomic token sequence
            cur.execute("SELECT meta_value FROM app_meta WHERE meta_key = 'next_token_number' FOR UPDATE")
            tok_row = cur.fetchone()
            next_tok = int(tok_row["meta_value"]) if tok_row else 101
            cur.execute(
                "INSERT INTO app_meta (meta_key, meta_value) VALUES ('next_token_number', %s) ON DUPLICATE KEY UPDATE meta_value = %s",
                (str(next_tok + 1), str(next_tok + 1)),
            )

            now = utc_now()
            expires_at = now + timedelta(seconds=RESERVATION_HOLD_SECONDS)
            order_id = f"ORD-{next_tok}-{secrets.token_hex(2).upper()}"
            token_number = f"SC-{next_tok}"
            amount_paise = int(round(float(total_amount) * 100))

            gateway_mode = "sandbox"
            gateway_order_id = f"sbx_{secrets.token_hex(6)}"
            if RAZORPAY_CONFIGURED:
                rp_res = requests.post(
                    "https://api.razorpay.com/v1/orders",
                    auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET),
                    json={"amount": amount_paise, "currency": "INR", "receipt": order_id},
                    timeout=10,
                )
                if not rp_res.ok:
                    conn.rollback()
                    return jsonify({"error": "Payment gateway could not initialize. Please try again."}), 502
                gateway_mode = "razorpay"
                gateway_order_id = rp_res.json().get("id", gateway_order_id)

            cur.execute(
                """
                INSERT INTO orders (
                  id, token_number, user_id, user_name, user_email, roll_number,
                  total_amount, pickup_slot, payment_channel, payment_status,
                  gateway_order_id, gateway_mode, status, note, idempotency_key,
                  reserved_at, reservation_expires_at, created_at, updated_at
                ) VALUES (
                  %s, %s, %s, %s, %s, %s,
                  %s, %s, %s, 'pending',
                  %s, %s, 'awaiting_payment', %s, %s,
                  %s, %s, %s, %s
                )
                """,
                (
                    order_id,
                    token_number,
                    g.user["id"],
                    g.user["name"],
                    g.user["email"],
                    g.user.get("rollNumber"),
                    total_amount,
                    pickup_slot,
                    payment_channel,
                    gateway_order_id,
                    gateway_mode,
                    note,
                    idempotency_key,
                    now,
                    expires_at,
                    now,
                    now,
                ),
            )
            for li in line_items:
                cur.execute(
                    """
                    INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, line_total, is_veg, category)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        order_id,
                        li["menu_item_id"],
                        li["name"],
                        li["unit_price"],
                        li["quantity"],
                        li["line_total"],
                        li["is_veg"],
                        li["category"],
                    ),
                )
                append_inventory_log(
                    cur,
                    menu_item_id=li["menu_item_id"],
                    item_name=li["name"],
                    event_type="RESERVE",
                    quantity_delta=-li["quantity"],
                    resulting_available=li["avail_after"],
                    order_id=order_id,
                    token_number=token_number,
                    actor_email=g.user["email"],
                    note=f"Reserved {li['quantity']} unit(s) for 5-minute online payment",
                )

            order_obj = fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()

        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(now)})
        broadcast_event(
            "order:update",
            {"orderId": order_id, "status": "awaiting_payment", "paymentStatus": "pending"},
        )

        payment_session = {
            "mode": gateway_mode,
            "gatewayOrderId": gateway_order_id,
            "amountPaise": amount_paise,
            "currency": "INR",
        }
        if gateway_mode == "razorpay":
            payment_session["razorpayKeyId"] = RAZORPAY_KEY_ID
        else:
            payment_session["sandboxSignature"] = compute_sandbox_signature(order_id, gateway_order_id)

        return (
            jsonify(
                {
                    "order": order_obj,
                    "serverNow": to_iso(now),
                    "paymentSession": payment_session,
                }
            ),
            201,
        )
    except Exception:
        conn.rollback()
        return jsonify({"error": "Unable to reserve stock right now. Please try again."}), 500
    finally:
        conn.close()


@app.post("/api/payments/verify")
@require_auth
def verify_payment():
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    gateway_order_id = str(data.get("gatewayOrderId", "")).strip()
    payment_id = str(data.get("paymentId", "")).strip() or f"TXN-{secrets.token_hex(5).upper()}"
    signature = str(data.get("signature", "")).strip()

    if not order_id or not gateway_order_id or not signature:
        return jsonify({"error": "Missing payment verification fields."}), 400

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)
            cur.execute("SELECT * FROM orders WHERE id = %s FOR UPDATE", (order_id,))
            order = cur.fetchone()
            if not order or order["user_id"] != g.user["id"]:
                conn.rollback()
                return jsonify({"error": "Order not found."}), 404
            if order["payment_status"] == "paid":
                obj = fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]
                conn.commit()
                return jsonify({"order": obj})
            if order["status"] != "awaiting_payment":
                conn.rollback()
                return jsonify({"error": "Reservation expired or was cancelled. Please reorder."}), 409
            if order["gateway_order_id"] != gateway_order_id:
                conn.rollback()
                return jsonify({"error": "Payment gateway order mismatch."}), 400

            if order["gateway_mode"] == "razorpay":
                expected = hmac.new(
                    RAZORPAY_KEY_SECRET.encode("utf-8"),
                    f"{gateway_order_id}|{payment_id}".encode("utf-8"),
                    hashlib.sha256,
                ).hexdigest()
                if not hmac.compare_digest(signature, expected):
                    conn.rollback()
                    return jsonify({"error": "Payment signature verification failed."}), 400
            else:
                expected = compute_sandbox_signature(order_id, gateway_order_id)
                if not hmac.compare_digest(signature, expected):
                    conn.rollback()
                    return jsonify({"error": "Payment verification token mismatch."}), 400

            confirmed = _confirm_order_payment(
                cur,
                order_id,
                payment_id,
                g.user["email"],
                f"Payment verified via {order['payment_channel']} ({payment_id})",
            )
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()

        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        broadcast_event(
            "order:update",
            {"orderId": order_id, "status": confirmed["status"], "paymentStatus": confirmed["paymentStatus"]},
        )
        return jsonify({"order": confirmed})
    except Exception:
        conn.rollback()
        return jsonify({"error": "Unable to verify payment right now."}), 500
    finally:
        conn.close()


@app.post("/api/payments/fail")
@require_auth
def fail_payment():
    data = request.get_json(silent=True) or {}
    order_id = str(data.get("orderId", "")).strip()
    reason = "cancelled" if data.get("reason") == "cancelled" else "failed"

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("SELECT user_id FROM orders WHERE id = %s FOR UPDATE", (order_id,))
            row = cur.fetchone()
            if not row or row["user_id"] != g.user["id"]:
                conn.rollback()
                return jsonify({"error": "Order not found."}), 404
            updated = _release_reservation_order(
                cur,
                order_id,
                g.user["email"],
                f"Stock released — payment {reason} by customer",
            )
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        broadcast_event(
            "order:update",
            {"orderId": order_id, "status": updated["status"], "paymentStatus": updated["paymentStatus"]},
        )
        return jsonify({"order": updated})
    finally:
        conn.close()


@app.post("/api/payments/webhook")
def payment_webhook():
    if not RAZORPAY_WEBHOOK_SECRET:
        return jsonify({"error": "Webhook secret not configured."}), 503

    raw_body = request.get_data()
    sig = request.headers.get("X-Razorpay-Signature", "")
    expected = hmac.new(
        RAZORPAY_WEBHOOK_SECRET.encode("utf-8"), raw_body, hashlib.sha256
    ).hexdigest()
    if not sig or not hmac.compare_digest(sig, expected):
        return jsonify({"error": "Invalid webhook signature."}), 401

    payload = request.get_json(silent=True) or {}
    event_id = request.headers.get("X-Razorpay-Event-Id", "").strip()
    event_type = payload.get("event", "")
    entity = (payload.get("payload") or {}).get("payment", {}).get("entity") or {}
    gw_order_id = entity.get("order_id")
    gw_payment_id = entity.get("id") or f"wh_{secrets.token_hex(4)}"

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            if event_id:
                cur.execute("SELECT event_id FROM processed_webhook_events WHERE event_id = %s", (event_id,))
                if cur.fetchone():
                    conn.commit()
                    return jsonify({"received": True, "duplicate": True})
                cur.execute("INSERT INTO processed_webhook_events (event_id) VALUES (%s)", (event_id,))

            if gw_order_id:
                cur.execute("SELECT id FROM orders WHERE gateway_order_id = %s FOR UPDATE", (gw_order_id,))
                row = cur.fetchone()
                if row:
                    if event_type in ("payment.captured", "order.paid"):
                        _confirm_order_payment(
                            cur,
                            row["id"],
                            gw_payment_id,
                            "webhook@razorpay",
                            "Confirmed via verified Razorpay webhook",
                        )
                    elif event_type == "payment.failed":
                        _release_reservation_order(
                            cur,
                            row["id"],
                            "webhook@razorpay",
                            "Payment failed via verified Razorpay webhook",
                        )
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        return jsonify({"received": True})
    except Exception:
        conn.rollback()
        return jsonify({"error": "Webhook processing error."}), 500
    finally:
        conn.close()


# ---- Customer Orders ----


@app.get("/api/orders/mine")
@require_auth
def my_orders():
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)
            orders = fetch_orders_with_items(cur, "WHERE user_id = %s", (g.user["id"],))
        conn.commit()
        return jsonify({"orders": orders, "serverNow": to_iso(utc_now())})
    finally:
        conn.close()


# ---- Admin Menu Management ----


@app.post("/api/menu")
@require_admin
def create_menu_item():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    description = str(data.get("description", "")).strip()
    category = str(data.get("category", "")).strip()
    try:
        price = float(data.get("price", 0))
        prep_minutes = int(data.get("prepMinutes", 6))
        total_stock = int(data.get("totalStock", 30))
    except (TypeError, ValueError):
        return jsonify({"error": "Price, prep time, and stock must be valid numbers."}), 400

    is_veg = bool(data.get("isVeg")) if "isVeg" in data else category != "NON-VEG"
    available = bool(data.get("available", True))
    featured = bool(data.get("featured", False))
    spice_level = data.get("spiceLevel") if data.get("spiceLevel") in VALID_SPICE_LEVELS else "Medium"
    accent_tone = str(data.get("accentTone", "")).strip() or (
        "forest" if category == "VEG" else "chili" if category == "NON-VEG" else "saffron" if category == "SNACKS" else "espresso"
    )
    image_url = sanitize_image_url(data.get("imageUrl"))

    if len(name) < 2 or len(name) > 80:
        return jsonify({"error": "Dish name must be between 2 and 80 characters."}), 400
    if category not in VALID_CATEGORIES:
        return jsonify({"error": "Select VEG, NON-VEG, SNACKS, or BEVERAGES."}), 400
    if len(description) < 5 or len(description) > 260:
        return jsonify({"error": "Description must be between 5 and 260 characters."}), 400
    if price <= 0 or price > 2000:
        return jsonify({"error": "Price must be between ₹1 and ₹2,000."}), 400
    if prep_minutes < 1 or prep_minutes > 90:
        return jsonify({"error": "Prep time must be between 1 and 90 minutes."}), 400
    if total_stock < 0 or total_stock > 5000:
        return jsonify({"error": "Stock quantity must be between 0 and 5000."}), 400

    slug = SLUG_RE.sub("-", name.lower()).strip("-")[:32] or "dish"
    item_id = f"{slug}-{secrets.token_hex(3)}"

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO menu_items (
                  id, name, category, description, price, prep_minutes, is_veg,
                  available, featured, total_stock, confirmed_stock, image_url,
                  accent_tone, spice_level
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 0, %s, %s, %s)
                """,
                (
                    item_id,
                    name,
                    category,
                    description,
                    round(price, 2),
                    prep_minutes,
                    int(is_veg),
                    int(available),
                    int(featured),
                    total_stock,
                    image_url,
                    accent_tone,
                    spice_level,
                ),
            )
            append_inventory_log(
                cur,
                menu_item_id=item_id,
                item_name=name,
                event_type="ADMIN_RESTOCK",
                quantity_delta=total_stock,
                resulting_available=total_stock,
                actor_email=g.user["email"],
                note=f"New item created with initial stock of {total_stock}",
            )
            cur.execute("SELECT * FROM menu_items WHERE id = %s", (item_id,))
            item_obj = serialize_menu_row(cur.fetchone(), get_reserved_stock_map(cur))
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        return jsonify({"item": item_obj}), 201
    finally:
        conn.close()


@app.patch("/api/menu/<item_id>")
@require_admin
def update_menu_item(item_id: str):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)
            cur.execute("SELECT * FROM menu_items WHERE id = %s FOR UPDATE", (item_id,))
            item = cur.fetchone()
            if not item:
                conn.rollback()
                return jsonify({"error": "Menu item not found."}), 404

            name = str(data["name"]).strip() if "name" in data else item["name"]
            description = str(data["description"]).strip() if "description" in data else item["description"]
            category = str(data["category"]).strip() if "category" in data else item["category"]
            price = float(data["price"]) if "price" in data else to_float(item["price"])
            prep_minutes = int(data["prepMinutes"]) if "prepMinutes" in data else int(item["prep_minutes"])
            is_veg = bool(data["isVeg"]) if "isVeg" in data else bool(item["is_veg"])
            available = bool(data["available"]) if "available" in data else bool(item["available"])
            featured = bool(data["featured"]) if "featured" in data else bool(item["featured"])
            total_stock = int(item["total_stock"])
            confirmed_stock = int(item["confirmed_stock"])

            if len(name) < 2 or len(name) > 80:
                conn.rollback()
                return jsonify({"error": "Dish name must be between 2 and 80 characters."}), 400
            if category not in VALID_CATEGORIES:
                conn.rollback()
                return jsonify({"error": "Invalid category."}), 400
            if price <= 0 or price > 2000:
                conn.rollback()
                return jsonify({"error": "Price must be between ₹1 and ₹2,000."}), 400

            reserved_map = get_reserved_stock_map(cur)
            currently_reserved = reserved_map.get(item_id, 0)

            if "addStock" in data:
                delta = int(data["addStock"])
                if delta <= 0 or delta > 2000:
                    conn.rollback()
                    return jsonify({"error": "Restock quantity must be a positive integer."}), 400
                total_stock += delta
                new_avail = max(0, total_stock - confirmed_stock - currently_reserved)
                append_inventory_log(
                    cur,
                    menu_item_id=item_id,
                    item_name=name,
                    event_type="ADMIN_RESTOCK",
                    quantity_delta=delta,
                    resulting_available=new_avail,
                    actor_email=g.user["email"],
                    note=f"Admin added +{delta} stock (Total now {total_stock})",
                )
            elif "setAvailableStock" in data:
                target = int(data["setAvailableStock"])
                if target < 0 or target > 5000:
                    conn.rollback()
                    return jsonify({"error": "Available stock must be a non-negative integer."}), 400
                prev_avail = max(0, total_stock - confirmed_stock - currently_reserved)
                total_stock = confirmed_stock + currently_reserved + target
                append_inventory_log(
                    cur,
                    menu_item_id=item_id,
                    item_name=name,
                    event_type="ADMIN_ADJUST",
                    quantity_delta=target - prev_avail,
                    resulting_available=target,
                    actor_email=g.user["email"],
                    note=f"Admin adjusted available stock from {prev_avail} to {target}",
                )

            cur.execute(
                """
                UPDATE menu_items
                SET name=%s, description=%s, category=%s, price=%s, prep_minutes=%s,
                    is_veg=%s, available=%s, featured=%s, total_stock=%s
                WHERE id=%s
                """,
                (name, description, category, round(price, 2), prep_minutes, int(is_veg), int(available), int(featured), total_stock, item_id),
            )
            cur.execute("SELECT * FROM menu_items WHERE id = %s", (item_id,))
            item_obj = serialize_menu_row(cur.fetchone(), reserved_map)
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        return jsonify({"item": item_obj})
    except (TypeError, ValueError):
        conn.rollback()
        return jsonify({"error": "Invalid numeric value provided."}), 400
    finally:
        conn.close()


@app.delete("/api/menu/<item_id>")
@require_admin
def delete_menu_item(item_id: str):
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("DELETE FROM menu_items WHERE id = %s", (item_id,))
            if cur.rowcount == 0:
                conn.rollback()
                return jsonify({"error": "Menu item not found."}), 404
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(utc_now())})
        return jsonify({"deleted": True})
    finally:
        conn.close()


# ---- Admin Orders, Refunds, Logs & Sales Reports ----


@app.get("/api/admin/orders")
@require_admin
def admin_orders():
    status_filter = request.args.get("status", "all")
    payment_filter = request.args.get("payment", "all")
    clauses: list[str] = []
    params: list[Any] = []
    if status_filter != "all":
        clauses.append("status = %s")
        params.append(status_filter)
    if payment_filter != "all":
        clauses.append("payment_status = %s")
        params.append(payment_filter)
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            release_expired_reservations(cur)
            orders = fetch_orders_with_items(cur, where_sql, tuple(params))
        conn.commit()
        return jsonify({"orders": orders})
    finally:
        conn.close()


@app.patch("/api/admin/orders/<order_id>/status")
@require_admin
def admin_update_order_status(order_id: str):
    data = request.get_json(silent=True) or {}
    next_status = str(data.get("status", "")).strip()
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("SELECT status FROM orders WHERE id = %s FOR UPDATE", (order_id,))
            row = cur.fetchone()
            if not row:
                conn.rollback()
                return jsonify({"error": "Order not found."}), 404
            if next_status not in ALLOWED_STATUS_TRANSITIONS.get(row["status"], []):
                conn.rollback()
                return jsonify({"error": f"Cannot move order from \"{row['status']}\" to \"{next_status}\"."}), 409
            cur.execute("UPDATE orders SET status = %s, updated_at = %s WHERE id = %s", (next_status, utc_now(), order_id))
            updated = fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]
        conn.commit()
        broadcast_event(
            "order:update",
            {"orderId": order_id, "status": updated["status"], "paymentStatus": updated["paymentStatus"]},
        )
        return jsonify({"order": updated})
    finally:
        conn.close()


@app.post("/api/admin/orders/<order_id>/refund")
@require_admin
def admin_refund_order(order_id: str):
    data = request.get_json(silent=True) or {}
    restore_stock = data.get("restoreStock", True) is not False
    conn = get_db()
    try:
        conn.begin()
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM orders WHERE id = %s FOR UPDATE", (order_id,))
            order = cur.fetchone()
            if not order:
                conn.rollback()
                return jsonify({"error": "Order not found."}), 404
            if order["payment_status"] != "paid":
                conn.rollback()
                return jsonify({"error": "Only paid orders can be refunded."}), 409
            if order["status"] == "completed":
                conn.rollback()
                return jsonify({"error": "Completed orders cannot be cancelled and refunded."}), 409

            now = utc_now()
            refund_txn = f"RFND-{secrets.token_hex(5).upper()}"
            cur.execute(
                """
                UPDATE orders
                SET status = 'cancelled', payment_status = 'refunded',
                    refunded_at = %s, refund_transaction_id = %s, updated_at = %s
                WHERE id = %s
                """,
                (now, refund_txn, now, order_id),
            )
            if restore_stock:
                cur.execute("SELECT menu_item_id, name, quantity FROM order_items WHERE order_id = %s", (order_id,))
                items = cur.fetchall()
                reserved_after = get_reserved_stock_map(cur, now)
                for it in items:
                    cur.execute(
                        "SELECT total_stock, confirmed_stock FROM menu_items WHERE id = %s FOR UPDATE",
                        (it["menu_item_id"],),
                    )
                    m = cur.fetchone()
                    if m:
                        new_conf = max(0, int(m["confirmed_stock"]) - int(it["quantity"]))
                        cur.execute(
                            "UPDATE menu_items SET confirmed_stock = %s WHERE id = %s",
                            (new_conf, it["menu_item_id"]),
                        )
                        avail = max(0, int(m["total_stock"]) - new_conf - reserved_after.get(it["menu_item_id"], 0))
                        append_inventory_log(
                            cur,
                            menu_item_id=it["menu_item_id"],
                            item_name=it["name"],
                            event_type="REFUND_RELEASE",
                            quantity_delta=int(it["quantity"]),
                            resulting_available=avail,
                            order_id=order_id,
                            token_number=order["token_number"],
                            actor_email=g.user["email"],
                            note=f"Order refunded ({refund_txn}) — stock restored",
                        )

            updated = fetch_orders_with_items(cur, "WHERE id = %s", (order_id,))[0]
            menu_snapshot = fetch_public_menu(cur)
        conn.commit()
        broadcast_event("inventory:update", {"items": menu_snapshot, "serverNow": to_iso(now)})
        broadcast_event(
            "order:update",
            {"orderId": order_id, "status": updated["status"], "paymentStatus": updated["paymentStatus"]},
        )
        return jsonify({"order": updated})
    finally:
        conn.close()


@app.get("/api/admin/inventory-logs")
@require_admin
def admin_inventory_logs():
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM inventory_logs ORDER BY created_at DESC LIMIT 120")
            logs = [
                {
                    "id": r["id"],
                    "menuItemId": r["menu_item_id"],
                    "itemName": r["item_name"],
                    "type": r["event_type"],
                    "quantityDelta": int(r["quantity_delta"]),
                    "resultingAvailable": int(r["resulting_available"]),
                    "orderId": r["order_id"] or None,
                    "tokenNumber": r["token_number"] or None,
                    "actorEmail": r["actor_email"],
                    "note": r["note"],
                    "timestamp": to_iso(r["created_at"]),
                }
                for r in cur.fetchall()
            ]
        return jsonify({"logs": logs})
    finally:
        conn.close()


@app.get("/api/admin/reports")
@require_admin
def admin_reports():
    now = utc_now()
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = now - timedelta(days=7)
    month_start = now - timedelta(days=30)

    conn = get_db()
    try:
        with conn.cursor() as cur:
            orders = fetch_orders_with_items(cur)
            cur.execute("SELECT id, category FROM menu_items")
            cat_by_item = {r["id"]: r["category"] for r in cur.fetchall()}

        paid = [o for o in orders if o["paymentStatus"] == "paid"]
        failed = [o for o in orders if o["paymentStatus"] in ("failed", "expired")]
        refunded = [o for o in orders if o["paymentStatus"] == "refunded"]
        active = [o for o in paid if o["status"] in ("confirmed", "accepted", "preparing", "ready")]
        completed = [o for o in paid if o["status"] == "completed"]

        def _parse_iso(ts: str | None) -> datetime:
            if not ts:
                return datetime.min
            return datetime.fromisoformat(ts.replace("Z", ""))

        daily = [o for o in paid if _parse_iso(o["paidAt"] or o["createdAt"]) >= day_start]
        weekly = [o for o in paid if _parse_iso(o["paidAt"] or o["createdAt"]) >= week_start]
        monthly = [o for o in paid if _parse_iso(o["paidAt"] or o["createdAt"]) >= month_start]

        cat_stats = {c: {"revenue": 0.0, "unitsSold": 0} for c in VALID_CATEGORIES}
        item_stats: dict[str, dict[str, Any]] = {}
        slot_stats: dict[str, dict[str, Any]] = {}

        for o in paid:
            slot_entry = slot_stats.setdefault(o["pickupSlot"], {"pickupSlot": o["pickupSlot"], "orders": 0, "revenue": 0.0})
            slot_entry["orders"] += 1
            slot_entry["revenue"] += o["totalAmount"]
            for it in o["items"]:
                cat = cat_by_item.get(it["menuItemId"], "VEG" if it["isVeg"] else "NON-VEG")
                cat_stats[cat]["revenue"] += it["lineTotal"]
                cat_stats[cat]["unitsSold"] += it["quantity"]
                entry = item_stats.setdefault(
                    it["menuItemId"],
                    {
                        "menuItemId": it["menuItemId"],
                        "name": it["name"],
                        "category": cat,
                        "ordersCount": 0,
                        "unitsSold": 0,
                        "revenue": 0.0,
                    },
                )
                entry["ordersCount"] += 1
                entry["unitsSold"] += it["quantity"]
                entry["revenue"] += it["lineTotal"]

        total_rev = sum(o["totalAmount"] for o in paid)
        daily_buckets = [
            {"hour": 8, "label": "8 AM", "revenue": 0.0, "orders": 0},
            {"hour": 10, "label": "10 AM", "revenue": 0.0, "orders": 0},
            {"hour": 12, "label": "12 PM", "revenue": 0.0, "orders": 0},
            {"hour": 14, "label": "2 PM", "revenue": 0.0, "orders": 0},
            {"hour": 16, "label": "4 PM", "revenue": 0.0, "orders": 0},
            {"hour": 18, "label": "6 PM", "revenue": 0.0, "orders": 0},
        ]
        for o in daily:
            h = _parse_iso(o["paidAt"] or o["createdAt"]).hour
            idx = 5 if h >= 18 else 4 if h >= 16 else 3 if h >= 14 else 2 if h >= 12 else 1 if h >= 10 else 0
            daily_buckets[idx]["revenue"] = round(daily_buckets[idx]["revenue"] + o["totalAmount"], 2)
            daily_buckets[idx]["orders"] += 1

        weekly_series = []
        for i in range(6, -1, -1):
            d = (now - timedelta(days=i)).date()
            matching = [o for o in paid if _parse_iso(o["paidAt"] or o["createdAt"]).date() == d]
            weekly_series.append(
                {
                    "label": d.strftime("%a"),
                    "revenue": round(sum(o["totalAmount"] for o in matching), 2),
                    "orders": len(matching),
                }
            )

        monthly_series = []
        for w in range(3, -1, -1):
            end_dt = now - timedelta(days=w * 7)
            start_dt = end_dt - timedelta(days=7)
            matching = [o for o in paid if start_dt < _parse_iso(o["paidAt"] or o["createdAt"]) <= end_dt]
            monthly_series.append(
                {
                    "label": "This Week" if w == 0 else f"{w}w Ago",
                    "revenue": round(sum(o["totalAmount"] for o in matching), 2),
                    "orders": len(matching),
                }
            )

        pending_count = len(
            [o for o in orders if o["status"] in ("awaiting_payment", "confirmed", "accepted", "preparing", "ready")]
        )

        report = {
            "dailyRevenue": round(sum(o["totalAmount"] for o in daily), 2),
            "dailyOrders": len(daily),
            "weeklyRevenue": round(sum(o["totalAmount"] for o in weekly), 2),
            "weeklyOrders": len(weekly),
            "monthlyRevenue": round(sum(o["totalAmount"] for o in monthly), 2),
            "monthlyOrders": len(monthly),
            "totalRevenue": round(total_rev, 2),
            "successfulPayments": len(paid),
            "failedPayments": len(failed),
            "refundedPayments": len(refunded),
            "refundedAmount": round(sum(o["totalAmount"] for o in refunded), 2),
            "activeOrders": len(active),
            "pendingOrdersCount": pending_count,
            "completedOrders": len(completed),
            "averageOrderValue": round(total_rev / len(paid), 2) if paid else 0.0,
            "dailySeries": [
                {"label": b["label"], "revenue": b["revenue"], "orders": b["orders"]} for b in daily_buckets
            ],
            "weeklySeries": weekly_series,
            "monthlySeries": monthly_series,
            "categoryBreakdown": [
                {
                    "category": c,
                    "revenue": round(cat_stats[c]["revenue"], 2),
                    "unitsSold": cat_stats[c]["unitsSold"],
                }
                for c in VALID_CATEGORIES
            ],
            "itemOrderCounts": sorted(item_stats.values(), key=lambda x: x["unitsSold"], reverse=True),
            "slotDemand": sorted(slot_stats.values(), key=lambda x: x["orders"], reverse=True),
        }
        return jsonify({"report": report})
    finally:
        conn.close()


@app.get("/api/admin/customers")
@require_admin
def admin_customers():
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, name, email, roll_number, created_at FROM users WHERE role = 'student' ORDER BY created_at DESC"
            )
            students = cur.fetchall()
            all_orders = fetch_orders_with_items(cur)
        by_user: dict[str, list[dict[str, Any]]] = {}
        for o in all_orders:
            by_user.setdefault(o["userId"], []).append(o)
        customers = []
        for s in students:
            s_orders = by_user.get(s["id"], [])
            paid_orders = [o for o in s_orders if o["paymentStatus"] == "paid"]
            customers.append(
                {
                    "id": s["id"],
                    "name": s["name"],
                    "email": s["email"],
                    "rollNumber": s["roll_number"],
                    "createdAt": to_iso(s["created_at"]),
                    "totalOrders": len(s_orders),
                    "successfulOrders": len(paid_orders),
                    "totalSpent": round(sum(o["totalAmount"] for o in paid_orders), 2),
                    "lastOrderAt": s_orders[0]["createdAt"] if s_orders else None,
                    "orders": s_orders,
                }
            )
        customers.sort(key=lambda c: (c["totalSpent"], c["totalOrders"]), reverse=True)
        return jsonify({"customers": customers})
    finally:
        conn.close()


if __name__ == "__main__":
    sweeper = threading.Thread(target=_expiry_sweeper_loop, daemon=True)
    sweeper.start()
    app.run(host="0.0.0.0", port=PORT, threaded=True)
