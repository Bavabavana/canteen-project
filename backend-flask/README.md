# Smart Canteen — Python Flask + MySQL Backend

This folder contains a complete, API-compatible **Python Flask + MySQL 8+** backend for the Smart Canteen React frontend.

## 1. Set Up MySQL Database

```bash
mysql -u root -p < backend-flask/schema.sql
mysql -u root -p < backend-flask/seed.sql
```

This creates the `smart_canteen` database with InnoDB tables (`users`, `menu_items`, `orders`, `order_items`, `inventory_logs`, `processed_webhook_events`, `app_meta`) and seeds all 39 exact food items (`VEG`, `NON-VEG`, `SNACKS`, `BEVERAGES`, including Idly at ₹20 with stock 50).

## 2. Configure & Run Flask Server

```bash
cd backend-flask
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your MySQL credentials (and optional Razorpay keys)
python app.py
```

The Flask API runs on `http://localhost:5000` (with real-time SSE at `/api/events`).

## 3. Connect the Existing React Frontend

In the project root `.env` (or before starting Vite), set:

```env
VITE_API_BASE_URL=http://localhost:5000
```

Then start the frontend:

```bash
npm run dev
```

All frontend features — student registration/login, menu browsing & search, real-time stock updates, 5-minute FCFS reservations, online payment verification, live order tracking, order history, and the full admin dashboard (add/edit/delete dishes, order management, refunds, inventory logs, and daily/weekly/monthly sales reports) — work directly against Flask + MySQL with no code changes.

## Security Notes

- Passwords are hashed with `scrypt` + random per-user salt and verified in constant time.
- All SQL queries use parameterized `%s` placeholders (zero string interpolation).
- Concurrent orders use InnoDB `SELECT ... FOR UPDATE` row-level locks to prevent overselling.
- Razorpay signatures and webhooks are verified using HMAC-SHA256.
- CORS is restricted to `FRONTEND_ORIGIN`.
