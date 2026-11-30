-- Additive. Back-in-stock requests: one row per product and phone. The cron deletes rows 30 days after the owner marks them messaged, and unanswered ones after 180 days.
CREATE TABLE stock_alerts(id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id), phone TEXT NOT NULL, created_at INTEGER NOT NULL, notified_at INTEGER, UNIQUE(product_id,phone));
CREATE INDEX stock_alerts_product ON stock_alerts(product_id,notified_at);
