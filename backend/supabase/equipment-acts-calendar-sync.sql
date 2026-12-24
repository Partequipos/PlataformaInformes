-- OTT del acta de entrada + estado de sincronización con Calendario de Servicios.
ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS ott VARCHAR(255);

ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS calendar_service_id UUID;

ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS calendar_sync_status VARCHAR(20);

ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS calendar_sync_error TEXT;

ALTER TABLE equipment_acts
  ADD COLUMN IF NOT EXISTS calendar_synced_at TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_equipment_acts_ott ON equipment_acts (ott);
CREATE INDEX IF NOT EXISTS idx_equipment_acts_calendar_sync_status
  ON equipment_acts (calendar_sync_status);
