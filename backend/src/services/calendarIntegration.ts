import pool from '../config/database';

const SOURCE_SYSTEM = 'plataforma-informes';
const DEFAULT_CALENDAR_URL =
  'https://calendarioservicios.vercel.app/api/integrations/service-entries';
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_OTT_LENGTH = 200;
const MAX_NOTAS_LENGTH = 4000;

const LOCATION_TO_SEDE: Record<string, string> = {
  'Partequipos Maquinaria Bogotá Fontibón': 'BOG',
  'Partequipos Maquinaria Guarne': 'GUARNE',
  'Partequipos Maquinaria Barranquilla': 'BAQ',
  'Partequipos Maquinaria Cali': 'CALI',
};

export type CalendarSyncStatus = 'pending' | 'synced' | 'failed' | 'skipped';

type EntryActRecord = {
  id: string;
  act_type: string;
  location?: string | null;
  act_date?: string | Date | null;
  client_name?: string | null;
  ott?: string | null;
  equipment_type?: string | null;
  brand?: string | null;
  model_type?: string | null;
  pin_serial?: string | null;
  motive?: string | null;
  works?: string | null;
  deliverer_name?: string | null;
  receiver_name?: string | null;
  calendar_sync_status?: string | null;
};

type CalendarApiResponse = {
  success?: boolean;
  error?: string;
  data?: {
    id?: string;
    ott?: string;
    alreadyExists?: boolean;
  };
};

const trimText = (value?: string | null): string => (value ?? '').trim();

export const normalizeOtt = (value: unknown): string => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).trim().slice(0, MAX_OTT_LENGTH);
};

const stripHtml = (value?: string | null): string =>
  trimText(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

const resolveSedeCodigo = (location?: string | null): string | null => {
  const key = trimText(location);
  return LOCATION_TO_SEDE[key] ?? null;
};

const publicActUrl = (actId: string): string => {
  const base = (
    process.env.INFORMES_PUBLIC_URL ||
    process.env.CORS_ORIGIN ||
    'https://plataforma-informes.vercel.app'
  )
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');
  return `${base}/acts/${actId}/html`;
};

const buildEquipmentLabel = (act: EntryActRecord): string | null => {
  const parts = [act.equipment_type, act.brand, act.model_type, act.pin_serial]
    .map((part) => trimText(part))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' / ').slice(0, 4000) : null;
};

const buildNotas = (act: EntryActRecord): string | null => {
  const chunks = [
    act.act_date ? `Fecha acta: ${String(act.act_date).slice(0, 10)}` : '',
    stripHtml(act.motive) ? `Motivo: ${stripHtml(act.motive)}` : '',
    stripHtml(act.works) ? `Trabajos: ${stripHtml(act.works)}` : '',
  ].filter(Boolean);
  if (chunks.length === 0) return null;
  return chunks.join('\n').slice(0, MAX_NOTAS_LENGTH);
};

const resolveAdvisor = (act: EntryActRecord, fallbackName?: string | null): string => {
  return (
    trimText(act.deliverer_name) ||
    trimText(act.receiver_name) ||
    trimText(fallbackName) ||
    'Partequipos'
  ).slice(0, 200);
};

async function markSyncState(
  actId: string,
  status: CalendarSyncStatus,
  extras?: { serviceId?: string | null; error?: string | null }
): Promise<void> {
  try {
    await pool.query(
      `UPDATE equipment_acts
       SET calendar_sync_status = $2::varchar,
           calendar_service_id = COALESCE($3::uuid, calendar_service_id),
           calendar_sync_error = $4,
           calendar_synced_at = CASE WHEN $2::varchar = 'synced' THEN CURRENT_TIMESTAMP ELSE calendar_synced_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1::uuid`,
      [actId, status, extras?.serviceId ?? null, extras?.error ?? null]
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo guardar el estado de sincronización';
    console.error('calendar sync state error:', { actId, message });
  }
}

async function postCalendarService(payload: Record<string, unknown>): Promise<{
  ok: boolean;
  status: number;
  body: CalendarApiResponse;
}> {
  const apiKey = trimText(process.env.INTEGRATION_API_KEY);
  const url = trimText(process.env.CALENDAR_INTEGRATION_URL) || DEFAULT_CALENDAR_URL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => ({}))) as CalendarApiResponse;
    return { ok: response.ok, status: response.status, body };
  } finally {
    clearTimeout(timer);
  }
}

export async function syncEntryActToCalendar(
  act: EntryActRecord,
  advisorFallback?: string | null
): Promise<void> {
  if (act.act_type !== 'entry') return;
  if (act.calendar_sync_status === 'synced') return;

  const apiKey = trimText(process.env.INTEGRATION_API_KEY);
  if (!apiKey) {
    await markSyncState(act.id, 'skipped', {
      error: 'INTEGRATION_API_KEY no configurada en el backend de Informes',
    });
    return;
  }

  const ott = normalizeOtt(act.ott);
  const client = trimText(act.client_name);
  const sedeCodigo = resolveSedeCodigo(act.location);

  if (!ott || !client || !sedeCodigo) {
    const missing = [
      !ott ? 'OTT' : '',
      !client ? 'cliente' : '',
      !sedeCodigo ? 'sede compatible con el calendario' : '',
    ]
      .filter(Boolean)
      .join(', ');
    await markSyncState(act.id, 'failed', {
      error: `No se pudo sincronizar: falta ${missing}`,
    });
    return;
  }

  await markSyncState(act.id, 'pending');

  try {
    const result = await postCalendarService({
      source_system: SOURCE_SYSTEM,
      source_act_id: act.id,
      source_act_url: publicActUrl(act.id),
      ott,
      client: client.slice(0, 200),
      advisor: resolveAdvisor(act, advisorFallback),
      type: 'Reception',
      equipment_state: 'Used',
      equipment: buildEquipmentLabel(act),
      sede_codigo: sedeCodigo,
      notas: buildNotas(act),
      priority: null,
    });

    if ((result.status === 200 || result.status === 201) && result.body.success && result.body.data?.id) {
      await markSyncState(act.id, 'synced', {
        serviceId: result.body.data.id,
        error: null,
      });
      return;
    }

    const message =
      trimText(result.body.error) || `El calendario respondió HTTP ${result.status}`;
    await markSyncState(act.id, 'failed', { error: message.slice(0, 500) });
  } catch (error) {
    const message =
      error instanceof Error && error.name === 'AbortError'
        ? 'Tiempo de espera agotado al contactar el calendario'
        : error instanceof Error
          ? error.message
          : 'Error al contactar el calendario';
    console.error('calendar sync error:', { actId: act.id, message });
    await markSyncState(act.id, 'failed', { error: message.slice(0, 500) });
  }
}
