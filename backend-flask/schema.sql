-- Smart Canteen Pre-Order System — MySQL 8+ Schema
-- InnoDB is required for ACID transactions and SELECT ... FOR UPDATE row-level locks.

CREATE DATABASE IF NOT EXISTS smart_canteen
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_canteen;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  roll_number VARCHAR(40) NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_items (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category ENUM('VEG', 'NON-VEG', 'SNACKS', 'BEVERAGES') NOT NULL,
  description VARCHAR(300) NOT NULL,
  price DECIMAL(10, 2) NOT NULL CHECK (price > 0),
  prep_minutes INT NOT NULL DEFAULT 6 CHECK (prep_minutes >= 1 AND prep_minutes <= 90),
  is_veg TINYINT(1) NOT NULL DEFAULT 1,
  available TINYINT(1) NOT NULL DEFAULT 1,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  total_stock INT NOT NULL DEFAULT 0 CHECK (total_stock >= 0),
  confirmed_stock INT NOT NULL DEFAULT 0 CHECK (confirmed_stock >= 0),
  image_url VARCHAR(500) NULL,
  accent_tone VARCHAR(32) NULL,
  spice_level ENUM('Mild', 'Medium', 'Spicy') NOT NULL DEFAULT 'Medium',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CHECK (confirmed_stock <= total_stock),
  INDEX idx_menu_category (category),
  INDEX idx_menu_featured (featured)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) PRIMARY KEY,
  token_number VARCHAR(32) NOT NULL UNIQUE,
  user_id VARCHAR(64) NOT NULL,
  user_name VARCHAR(100) NOT NULL,
  user_email VARCHAR(160) NOT NULL,
  roll_number VARCHAR(40) NULL,
  total_amount DECIMAL(10, 2) NOT NULL CHECK (total_amount >= 0),
  pickup_slot VARCHAR(40) NOT NULL,
  payment_channel ENUM('UPI', 'Google Pay', 'PhonePe', 'Paytm', 'Debit Card', 'Credit Card') NOT NULL DEFAULT 'UPI',
  payment_status ENUM('pending', 'paid', 'failed', 'expired', 'refunded') NOT NULL DEFAULT 'pending',
  payment_transaction_id VARCHAR(120) NULL,
  gateway_order_id VARCHAR(120) NULL,
  gateway_mode ENUM('razorpay', 'sandbox') NOT NULL DEFAULT 'sandbox',
  status ENUM(
    'awaiting_payment',
    'confirmed',
    'accepted',
    'preparing',
    'ready',
    'completed',
    'payment_failed',
    'expired',
    'cancelled'
  ) NOT NULL DEFAULT 'awaiting_payment',
  note VARCHAR(300) NULL,
  idempotency_key VARCHAR(128) NULL,
  reserved_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  reservation_expires_at DATETIME(3) NULL,
  paid_at DATETIME(3) NULL,
  refunded_at DATETIME(3) NULL,
  refund_transaction_id VARCHAR(120) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_user_idempotency (user_id, idempotency_key),
  INDEX idx_orders_user (user_id),
  INDEX idx_orders_status (status),
  INDEX idx_orders_payment_status (payment_status),
  INDEX idx_orders_expires (status, reservation_expires_at),
  INDEX idx_orders_slot (pickup_slot, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  menu_item_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INT NOT NULL CHECK (quantity > 0),
  line_total DECIMAL(10, 2) NOT NULL CHECK (line_total >= 0),
  is_veg TINYINT(1) NOT NULL DEFAULT 1,
  category ENUM('VEG', 'NON-VEG', 'SNACKS', 'BEVERAGES') NOT NULL DEFAULT 'VEG',
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_menu (menu_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_logs (
  id VARCHAR(64) PRIMARY KEY,
  menu_item_id VARCHAR(64) NOT NULL,
  item_name VARCHAR(100) NOT NULL,
  event_type ENUM(
    'RESERVE',
    'CONFIRM_SALE',
    'RELEASE_FAIL',
    'RELEASE_EXPIRED',
    'REFUND_RELEASE',
    'ADMIN_RESTOCK',
    'ADMIN_ADJUST'
  ) NOT NULL,
  quantity_delta INT NOT NULL,
  resulting_available INT NOT NULL,
  order_id VARCHAR(64) NULL,
  token_number VARCHAR(32) NULL,
  actor_email VARCHAR(160) NOT NULL,
  note VARCHAR(300) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_inventory_logs_created (created_at),
  INDEX idx_inventory_logs_item (menu_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS processed_webhook_events (
  event_id VARCHAR(128) PRIMARY KEY,
  processed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_meta (
  meta_key VARCHAR(64) PRIMARY KEY,
  meta_value VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO app_meta (meta_key, meta_value) VALUES
  ('next_token_number', '101'),
  ('admin_claimed', '0'),
  ('menu_version', '3')
ON DUPLICATE KEY UPDATE meta_value = meta_value;
