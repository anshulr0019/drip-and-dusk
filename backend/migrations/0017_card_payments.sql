-- Additive. Credit-card payments go through the card partner's UPI QR and are verified like Direct UPI (payment_method stays 'manual_upi').
-- The order records which way the customer paid and the card fee included in total_paise. Existing orders are UPI with no fee.
ALTER TABLE orders ADD COLUMN pay_channel TEXT NOT NULL DEFAULT 'upi' CHECK(pay_channel IN('upi','card'));
ALTER TABLE orders ADD COLUMN card_fee_paise INTEGER NOT NULL DEFAULT 0 CHECK(card_fee_paise>=0);
