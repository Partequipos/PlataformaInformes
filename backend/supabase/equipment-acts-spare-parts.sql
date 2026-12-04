-- Repuestos dañados/removidos en actas de entrega (JSON estructurado).
ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS spare_parts_delivery JSONB DEFAULT '{}'::jsonb;
