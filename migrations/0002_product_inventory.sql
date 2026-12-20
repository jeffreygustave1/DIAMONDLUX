-- DiamondLux inventory tracking.
-- NULL stock_quantity means the product is not yet stock-tracked.
CREATE TABLE IF NOT EXISTS product_inventory (
  product_id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  updated_at TEXT NOT NULL
);

INSERT INTO product_inventory (product_id, product_name, stock_quantity, is_active, updated_at) VALUES
  ('suit', 'Signature Suit', NULL, 1, datetime('now')),
  ('shirt', 'Office Shirt', NULL, 1, datetime('now')),
  ('shoes', 'Smart & Church Shoes', NULL, 1, datetime('now')),
  ('shorts', 'Women''s Legging Shorts', NULL, 1, datetime('now')),
  ('eyewear', 'Aviator Eyewear', NULL, 1, datetime('now'))
ON CONFLICT(product_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS order_inventory (
  order_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  restocked INTEGER NOT NULL DEFAULT 0 CHECK (restocked IN (0,1)),
  PRIMARY KEY (order_id, product_id)
);

-- This trigger is the final guard against overselling if two orders arrive together.
CREATE TRIGGER IF NOT EXISTS orders_inventory_guard
BEFORE INSERT ON orders
WHEN EXISTS (
  SELECT 1
  FROM (
    SELECT json_extract(value, '$.id') AS product_id,
           SUM(CAST(json_extract(value, '$.quantity') AS INTEGER)) AS requested
    FROM json_each(NEW.items_json)
    GROUP BY json_extract(value, '$.id')
  ) AS requested_items
  LEFT JOIN product_inventory AS inventory ON inventory.product_id = requested_items.product_id
  WHERE inventory.product_id IS NULL
     OR inventory.is_active = 0
     OR (inventory.stock_quantity IS NOT NULL AND inventory.stock_quantity < requested_items.requested)
)
BEGIN
  SELECT RAISE(ABORT, 'PRODUCT_UNAVAILABLE');
END;

CREATE TRIGGER IF NOT EXISTS orders_inventory_decrement
AFTER INSERT ON orders
BEGIN
  INSERT INTO order_inventory (order_id,product_id,quantity)
  SELECT NEW.id, json_extract(value, '$.id'),
         SUM(CAST(json_extract(value, '$.quantity') AS INTEGER))
  FROM json_each(NEW.items_json)
  JOIN product_inventory ON product_inventory.product_id=json_extract(value, '$.id')
  WHERE product_inventory.stock_quantity IS NOT NULL
  GROUP BY json_extract(value, '$.id');

  UPDATE product_inventory
  SET stock_quantity = stock_quantity - (
    SELECT SUM(CAST(json_extract(value, '$.quantity') AS INTEGER))
    FROM json_each(NEW.items_json)
    WHERE json_extract(value, '$.id') = product_inventory.product_id
  ),
  updated_at = datetime('now')
  WHERE stock_quantity IS NOT NULL
    AND product_id IN (SELECT json_extract(value, '$.id') FROM json_each(NEW.items_json));
END;

-- Return only the units that were actually deducted when an order is cancelled.
-- The restocked flag prevents repeated cancellation updates from adding stock twice.
CREATE TRIGGER IF NOT EXISTS orders_cancel_inventory_restock
AFTER UPDATE OF order_status ON orders
WHEN NEW.order_status='cancelled' AND OLD.order_status<>'cancelled'
BEGIN
  UPDATE product_inventory
  SET stock_quantity = stock_quantity + (
    SELECT quantity FROM order_inventory
    WHERE order_id=NEW.id AND product_id=product_inventory.product_id AND restocked=0
  ),
  updated_at = datetime('now')
  WHERE stock_quantity IS NOT NULL
    AND product_id IN (SELECT product_id FROM order_inventory WHERE order_id=NEW.id AND restocked=0);

  UPDATE order_inventory SET restocked=1 WHERE order_id=NEW.id AND restocked=0;
END;
