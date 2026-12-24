import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DashboardLayout } from '../components/templates/DashboardLayout';
import { LoadingSpinner } from '../components/molecules/LoadingSpinner';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Select } from '../components/atoms/Select';
import { PhotoUpload } from '../components/molecules/PhotoUpload';
import { VideoUpload } from '../components/molecules/VideoUpload';
import { SignaturePad } from '../components/molecules/SignaturePad';
import { RichTextArea } from '../components/molecules/RichTextArea';
import { useAuth } from '../context/AuthContext';
import { useTypes } from '../context/TypesContext';
import { useAct, useSaveAct } from '../hooks/useActs';
import { apiService } from '../services/api';
import { resolveModelOptions } from '../constants/reportModels';
import { compressImageFiles } from '../utils/compressImage';
import { compressVideoFiles } from '../utils/compressVideo';
import {
  ACT_LOCATIONS,
  DEFAULT_LUBRICATION,
  DEFAULT_MECHANICAL_STATE,
  DEFAULT_OPERATION_TEST,
  DELIVERY_INSPECTION_SECTIONS,
  INSPECTION_RATING_OPTIONS,
  SPARE_PARTS_DECLINE_POLICY,
  SPARE_PARTS_RESIDUE_NOTICE,
  SPARE_PARTS_STATUS_OPTIONS,
  actSupportsSpareParts,
  actTitle,
  emptyInspection,
  emptySparePartsDelivery,
  normalizeSparePartsDelivery,
  validateSparePartsDelivery,
  type ActType,
  type EquipmentAct,
  type InspectionValues,
  type SparePartsDelivery,
  type SparePartsDispositionStatus,
} from '../constants/equipmentActs';

const PHOTO_BATCH_SIZE = 2;
const MEDIA_ONLY_ACT_DATA = '{}';

type PhotoItem = File | { id: string; url: string; filename: string; photo_name?: string };
type VideoItem = File | { id: string; url: string; filename: string };
type AttachmentItem = File | { id: string; url: string; filename: string; original_name?: string };

type FormState = {
  act_type: ActType;
  location: string;
  act_date: string;
  status: 'draft' | 'completed';
  client_name: string;
  ott: string;
  equipment_type: string;
  brand: string;
  line_series: string;
  model_type: string;
  pin_serial: string;
  engine_number: string;
  internal_code: string;
  manufacture_date: string;
  hourmeter: string;
  gps_serial: string;
  gps_install_date: string;
  motive: string;
  works: string;
  mechanical_state: string;
  lubrication: string;
  operation_test: string;
  deliverer_name: string;
  deliverer_cc: string;
  deliverer_signature: string;
  receiver_name: string;
  receiver_cc: string;
  receiver_signature: string;
  inspection: InspectionValues;
  spare_parts_delivery: SparePartsDelivery;
};

const emptyForm = (type: ActType): FormState => ({
  act_type: type,
  location: ACT_LOCATIONS[0],
  act_date: new Date().toISOString().slice(0, 10),
  status: 'draft',
  client_name: '',
  ott: '',
  equipment_type: '',
  brand: '',
  line_series: '',
  model_type: '',
  pin_serial: '',
  engine_number: '',
  internal_code: '',
  manufacture_date: '',
  hourmeter: '',
  gps_serial: '',
  gps_install_date: '',
  motive: '',
  works: '',
  mechanical_state: DEFAULT_MECHANICAL_STATE,
  lubrication: DEFAULT_LUBRICATION,
  operation_test: DEFAULT_OPERATION_TEST,
  deliverer_name: '',
  deliverer_cc: '',
  deliverer_signature: '',
  receiver_name: '',
  receiver_cc: '',
  receiver_signature: '',
  inspection: emptyInspection(),
  spare_parts_delivery: emptySparePartsDelivery(),
});

const mapActToForm = (act: EquipmentAct): FormState => ({
  act_type: act.act_type,
  location: act.location || ACT_LOCATIONS[0],
  act_date: act.act_date ? String(act.act_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
  status: act.status || 'draft',
  client_name: act.client_name || '',
  ott: act.ott || '',
  equipment_type: act.equipment_type || '',
  brand: act.brand || '',
  line_series: act.line_series || '',
  model_type: act.model_type || '',
  pin_serial: act.pin_serial || '',
  engine_number: act.engine_number || '',
  internal_code: act.internal_code || '',
  manufacture_date: act.manufacture_date || '',
  hourmeter: act.hourmeter == null || act.hourmeter === '' ? '' : String(act.hourmeter),
  gps_serial: act.gps_serial || '',
  gps_install_date: act.gps_install_date || '',
  motive: act.motive || '',
  works: act.works || '',
  mechanical_state: act.mechanical_state || DEFAULT_MECHANICAL_STATE,
  lubrication: act.lubrication || DEFAULT_LUBRICATION,
  operation_test: act.operation_test || DEFAULT_OPERATION_TEST,
  deliverer_name: act.deliverer_name || '',
  deliverer_cc: act.deliverer_cc || '',
  deliverer_signature: act.deliverer_signature || '',
  receiver_name: act.receiver_name || '',
  receiver_cc: act.receiver_cc || '',
  receiver_signature: act.receiver_signature || '',
  inspection: mergeInspection(act.inspection),
  spare_parts_delivery: normalizeSparePartsDelivery(act.spare_parts_delivery),
});

const mergeInspection = (saved?: InspectionValues): InspectionValues => {
  const base = emptyInspection();
  if (!saved) return base;
  for (const section of DELIVERY_INSPECTION_SECTIONS) {
    base[section.id] = { ...base[section.id], ...(saved[section.id] || {}) };
  }
  return base;
};

const sectionClass = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4';
const sectionTitle = 'font-display text-lg font-bold text-brand-red border-b border-slate-100 pb-2';

export const ActFormPage: React.FC = () => {
  const { state: auth } = useAuth();
  const role = auth.user?.role;
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const initialType = (
    searchParams.get('type') === 'exit'
      ? 'exit'
      : searchParams.get('type') === 'delivery'
        ? 'delivery'
        : 'entry'
  ) as ActType;
  const isEdit = Boolean(id);
  const { machineTypes, machineModels } = useTypes();

  const machineTypeOptions = useMemo(
    () =>
      machineTypes
        .map((mt) => ({ value: mt.name, label: mt.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [machineTypes]
  );

  const { data: existing, isLoading } = useAct(id);
  const saveMutation = useSaveAct();

  const [form, setForm] = useState<FormState>(() => emptyForm(initialType));
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setForm(mapActToForm(existing));
    setPhotos(
      (existing.photos || []).map((p) => ({
        id: p.id,
        url: p.file_path,
        filename: p.original_name || p.filename,
        photo_name: p.photo_name,
      }))
    );
    setVideos(
      (existing.videos || []).map((v) => ({
        id: v.id,
        url: v.file_path,
        filename: v.original_name || v.filename,
      }))
    );
    setAttachments(
      (existing.attachments || []).map((a) => ({
        id: a.id,
        url: a.file_path,
        filename: a.original_name || a.filename,
        original_name: a.original_name,
      }))
    );
  }, [existing]);

  const title = useMemo(() => actTitle(form.act_type), [form.act_type]);

  if (role === 'viewer') {
    return <Navigate to="/dashboard" replace />;
  }

  if (isEdit && isLoading) {
    return (
      <DashboardLayout>
        <div className="flex min-h-96 items-center justify-center">
          <LoadingSpinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const setInspectionValue = (sectionId: string, key: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      inspection: {
        ...prev.inspection,
        [sectionId]: {
          ...(prev.inspection[sectionId] || {}),
          [key]: value,
        },
      },
    }));
  };

  const setSparePartsField = <K extends keyof SparePartsDelivery>(
    key: K,
    value: SparePartsDelivery[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      spare_parts_delivery: {
        ...prev.spare_parts_delivery,
        [key]: value,
      },
    }));
  };

  const setSparePartsStatus = (status: SparePartsDispositionStatus) => {
    setForm((prev) => {
      const next = {
        ...prev.spare_parts_delivery,
        disposition_status: status,
      };
      if (status === 'none') {
        next.parts_checklist = '';
        next.client_declines_policy = false;
        next.final_disposition = '';
      } else if (status === 'delivered_to_client') {
        next.client_declines_policy = false;
        next.final_disposition = '';
      }
      return { ...prev, spare_parts_delivery: next };
    });
  };

  const buildMetaFormData = (): FormData => {
    const raw = form.hourmeter.trim().replace(',', '.');
    const hourmeter = raw === '' ? null : Number(raw);
    const spare_parts_delivery = actSupportsSpareParts(form.act_type)
      ? form.spare_parts_delivery
      : emptySparePartsDelivery();
    const fd = new FormData();
    fd.append('actData', JSON.stringify({ ...form, hourmeter, spare_parts_delivery }));
    return fd;
  };

  const buildMediaFormData = (files: File[], fieldPrefix: 'photos' | 'videos' | 'attachments'): FormData => {
    const fd = new FormData();
    fd.append('actData', MEDIA_ONLY_ACT_DATA);
    files.forEach((file, index) => {
      fd.append(`${fieldPrefix}_${index}`, file, file.name);
    });
    return fd;
  };

  const uploadMediaInBatches = async (actId: string) => {
    const newPhotos = photos.filter((p): p is File => typeof File !== 'undefined' && p instanceof File);
    const newVideos = videos.filter((v): v is File => typeof File !== 'undefined' && v instanceof File);
    const newPdfs = attachments.filter((a): a is File => typeof File !== 'undefined' && a instanceof File);

    if (newPhotos.length > 0) {
      const compressed = await compressImageFiles(newPhotos);
      for (let offset = 0; offset < compressed.length; offset += PHOTO_BATCH_SIZE) {
        const batch = compressed.slice(offset, offset + PHOTO_BATCH_SIZE);
        await apiService.updateAct(actId, buildMediaFormData(batch, 'photos'));
      }
    }

    if (newVideos.length > 0) {
      const compressedVideos = await compressVideoFiles(newVideos);
      for (const video of compressedVideos) {
        await apiService.updateAct(actId, buildMediaFormData([video], 'videos'));
      }
    }

    for (const pdf of newPdfs) {
      await apiService.updateAct(actId, buildMediaFormData([pdf], 'attachments'));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!form.location.trim()) {
      setError('Seleccione el lugar');
      return;
    }
    if (form.act_type === 'entry') {
      if (!form.ott.trim()) {
        setError('OTT es requerido para el acta de entrada');
        return;
      }
      if (!form.client_name.trim()) {
        setError('Cliente es requerido para el acta de entrada');
        return;
      }
    }
    if (!form.equipment_type?.trim()) {
      setError('Tipo de máquina es requerido');
      return;
    }
    if (!form.model_type?.trim()) {
      setError('Modelo es requerido');
      return;
    }
    const hourmeterRaw = form.hourmeter.trim().replace(',', '.');
    if (hourmeterRaw !== '' && (!Number.isFinite(Number(hourmeterRaw)) || Number(hourmeterRaw) < 0)) {
      setError('Horómetro debe ser un número');
      return;
    }
    if (actSupportsSpareParts(form.act_type)) {
      const sparePartsError = validateSparePartsDelivery(form.spare_parts_delivery);
      if (sparePartsError) {
        setError(sparePartsError);
        return;
      }
    }
    setIsSaving(true);
    try {
      // 1) Save text + signatures first (no binary media) to avoid Vercel 413
      const saved = await saveMutation.mutateAsync({ id, formData: buildMetaFormData() });
      // 2) Upload compressed media in small batches
      await uploadMediaInBatches(saved.id);
      navigate(`/acts/${saved.id}/html`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al guardar';
      if (message.includes('413') || /too large/i.test(message)) {
        setError(
          'Request too large. Photos/videos are uploaded in small batches — try again or use fewer/smaller files.'
        );
        return;
      }
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DashboardLayout>
      <form onSubmit={handleSubmit} className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-600">Diligenciamiento interno Partequipos</p>
          </div>
          <div className="flex gap-2">
            <Link to="/acts">
              <Button type="button" variant="ghost">
                Volver
              </Button>
            </Link>
            <Button type="submit" isLoading={isSaving || saveMutation.isPending}>
              Guardar acta
            </Button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className={sectionClass}>
          <h2 className={sectionTitle}>Encabezado</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="Tipo de acta"
              required
              value={form.act_type}
              onChange={(e) => setField('act_type', e.target.value as ActType)}
              options={[
                { value: 'entry', label: 'Acta de Entrada' },
                { value: 'exit', label: 'Acta de Salida' },
                { value: 'delivery', label: 'Acta de Entrega' },
              ]}
            />
            <Select
              label="Lugar"
              required
              value={form.location}
              onChange={(e) => setField('location', e.target.value)}
              options={ACT_LOCATIONS.map((loc) => ({ value: loc, label: loc }))}
            />
            <Input
              label="Fecha"
              type="date"
              required
              value={form.act_date}
              onChange={(e) => setField('act_date', e.target.value)}
            />
            <Input
              label="Cliente"
              required={form.act_type === 'entry'}
              value={form.client_name}
              onChange={(e) => setField('client_name', e.target.value)}
              placeholder="Nombre de la empresa"
            />
            {form.act_type === 'entry' && (
              <Input
                label="OTT"
                required
                value={form.ott}
                onChange={(e) => setField('ott', e.target.value)}
                placeholder="Número de orden de trabajo"
              />
            )}
          </div>
        </section>

        <section className={sectionClass}>
          <h2 className={sectionTitle}>I. Datos de identificación del equipo (encabezado)</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="Tipo de máquina"
              required
              value={form.equipment_type}
              onChange={(e) => setField('equipment_type', e.target.value)}
              options={machineTypeOptions}
              placeholder="Seleccione tipo de máquina"
            />
            <Select
              label="Modelo"
              required
              value={form.model_type}
              onChange={(e) => setField('model_type', e.target.value)}
              options={resolveModelOptions(machineModels, form.model_type)}
              placeholder="Seleccione modelo"
            />
            <Input label="Línea / Serie" value={form.line_series} onChange={(e) => setField('line_series', e.target.value)} />
            <Input label="PIN / N° Serie Máquina (Chasis)" value={form.pin_serial} onChange={(e) => setField('pin_serial', e.target.value)} />
            <Input label="Número de Motor" value={form.engine_number} onChange={(e) => setField('engine_number', e.target.value)} />
            <Input label="Código / Identificación Interna" value={form.internal_code} onChange={(e) => setField('internal_code', e.target.value)} />
            <Input label="Año / Mes de Fabricación" value={form.manufacture_date} onChange={(e) => setField('manufacture_date', e.target.value)} placeholder="2018-06" />
            <Input
              label="Horómetro"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={form.hourmeter}
              onChange={(e) => setField('hourmeter', e.target.value)}
              placeholder="0"
            />
            <Input label="Serial GPS (Rastrack S.A.S.)" value={form.gps_serial} onChange={(e) => setField('gps_serial', e.target.value)} />
            <Input label="Fecha Instalación GPS" value={form.gps_install_date} onChange={(e) => setField('gps_install_date', e.target.value)} placeholder="15 / 12 / 2025" />
          </div>
        </section>

        {form.act_type !== 'delivery' && (
        <section className={sectionClass}>
          <h2 className={sectionTitle}>
            {form.act_type === 'entry'
              ? 'II. Motivo de ingreso y trabajos a realizar'
              : 'II. Motivo de salida y trabajos realizados'}
          </h2>
          <RichTextArea
            label={form.act_type === 'entry' ? 'Motivo de ingreso' : 'Motivo de salida'}
            value={form.motive}
            onChange={(next) => setField('motive', next)}
            minHeightClassName="min-h-[90px]"
          />
          <RichTextArea
            label={form.act_type === 'entry' ? 'Trabajos a realizar' : 'Trabajos efectuados'}
            value={form.works}
            onChange={(next) => setField('works', next)}
            placeholder={'Diagnóstico especializado…\nMantenimiento correctivo…'}
            minHeightClassName="min-h-[110px]"
          />
        </section>
        )}

        {form.act_type !== 'delivery' && (
        <section className={sectionClass}>
          <h2 className={sectionTitle}>
            {form.act_type === 'entry'
              ? 'III. Estado del equipo y condiciones de entrada'
              : 'III. Estado del equipo y condiciones de salida'}
          </h2>
          <RichTextArea
            label="1. Estado mecánico y operativo"
            value={form.mechanical_state}
            onChange={(next) => setField('mechanical_state', next)}
            minHeightClassName="min-h-[80px]"
          />
          <RichTextArea
            label="2. Lubricación"
            value={form.lubrication}
            onChange={(next) => setField('lubrication', next)}
            minHeightClassName="min-h-[70px]"
          />
          <RichTextArea
            label="3. Prueba de operación"
            value={form.operation_test}
            onChange={(next) => setField('operation_test', next)}
            minHeightClassName="min-h-[80px]"
          />
        </section>
        )}

        {form.act_type === 'delivery' &&
          DELIVERY_INSPECTION_SECTIONS.map((section) => (
            <section key={section.id} className={sectionClass}>
              <h2 className={sectionTitle}>{section.title}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {section.items.map((item) => (
                  <Select
                    key={item.key}
                    label={item.label}
                    value={form.inspection[section.id]?.[item.key] || ''}
                    onChange={(e) => setInspectionValue(section.id, item.key, e.target.value)}
                    options={INSPECTION_RATING_OPTIONS}
                  />
                ))}
              </div>
              <RichTextArea
                label="Comentarios"
                value={form.inspection[section.id]?.comentarios || ''}
                onChange={(next) => setInspectionValue(section.id, 'comentarios', next)}
                minHeightClassName="min-h-[80px]"
              />
            </section>
          ))}

        {actSupportsSpareParts(form.act_type) && (
          <section className={sectionClass}>
            <h2 className={sectionTitle}>Repuestos dañados o removidos</h2>
            <p className="mb-4 text-sm text-slate-600">
              Especifique si se entregan repuestos dañados o removidos durante la operación de reparación.
            </p>
            <div className="space-y-4">
              <Select
                label="¿Se entregan repuestos dañados o removidos?"
                required
                value={form.spare_parts_delivery.disposition_status}
                onChange={(e) =>
                  setSparePartsStatus(e.target.value as SparePartsDispositionStatus)
                }
                options={SPARE_PARTS_STATUS_OPTIONS}
              />

              {(form.spare_parts_delivery.disposition_status === 'delivered_to_client' ||
                form.spare_parts_delivery.disposition_status === 'left_by_client') && (
                <RichTextArea
                  label="Verificación / listado de repuestos"
                  value={form.spare_parts_delivery.parts_checklist}
                  onChange={(next) => setSparePartsField('parts_checklist', next)}
                  minHeightClassName="min-h-[90px]"
                  placeholder="Detalle los repuestos dañados, removidos o sobrantes verificados"
                />
              )}

              {form.spare_parts_delivery.disposition_status === 'left_by_client' && (
                <>
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 accent-brand-red"
                      checked={form.spare_parts_delivery.client_declines_policy}
                      onChange={(e) =>
                        setSparePartsField('client_declines_policy', e.target.checked)
                      }
                    />
                    <span>
                      <span className="font-semibold text-slate-900">Política del cliente: </span>
                      {SPARE_PARTS_DECLINE_POLICY}
                    </span>
                  </label>

                  <RichTextArea
                    label="Disposición final de repuestos"
                    value={form.spare_parts_delivery.final_disposition}
                    onChange={(next) => setSparePartsField('final_disposition', next)}
                    minHeightClassName="min-h-[80px]"
                    placeholder="Indique la disposición final de los repuestos no entregados al cliente"
                  />

                  <div
                    role="status"
                    className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
                  >
                    {SPARE_PARTS_RESIDUE_NOTICE}
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        <section className={sectionClass}>
          <h2 className={sectionTitle}>Imágenes y videos</h2>
          <PhotoUpload
            photos={photos}
            onPhotosChange={setPhotos}
            maxPhotos={30}
            label="Imágenes del acta"
            onDeleteExistingPhoto={async (photoId) => {
              await apiService.deleteActPhoto(photoId);
              setPhotos((prev) => prev.filter((p) => !(!(p instanceof File) && p.id === photoId)));
            }}
          />
          <VideoUpload
            videos={videos}
            onVideosChange={setVideos}
            maxVideos={10}
            onDeleteExistingVideo={async (videoId) => {
              await apiService.deleteActVideo(videoId);
              setVideos((prev) => prev.filter((v) => !(!(v instanceof File) && v.id === videoId)));
            }}
          />
        </section>

        <section className={sectionClass}>
          <h2 className={sectionTitle}>V. Constancia de firmas y conformidad</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-800">ENTREGA</h3>
              <Input label="Nombre" value={form.deliverer_name} onChange={(e) => setField('deliverer_name', e.target.value)} />
              <Input label="C.C." value={form.deliverer_cc} onChange={(e) => setField('deliverer_cc', e.target.value)} />
              <SignaturePad
                label="Firma digital entrega"
                value={form.deliverer_signature}
                onChange={(v) => setField('deliverer_signature', v)}
              />
            </div>
            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <h3 className="font-semibold text-slate-800">RECIBE</h3>
              <Input label="Nombre" value={form.receiver_name} onChange={(e) => setField('receiver_name', e.target.value)} />
              <Input label="C.C." value={form.receiver_cc} onChange={(e) => setField('receiver_cc', e.target.value)} />
              <SignaturePad
                label="Firma digital recibe"
                value={form.receiver_signature}
                onChange={(v) => setField('receiver_signature', v)}
              />
            </div>
          </div>
        </section>

        <section className={sectionClass}>
          <h2 className={sectionTitle}>VI. Adjuntos PDF (SAMM / informes)</h2>
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length === 0) return;
              setAttachments((prev) => [...prev, ...files]);
              e.target.value = '';
            }}
          />
          <ul className="space-y-2 text-sm text-slate-700">
            {attachments.map((item, index) => {
              const key = item instanceof File ? `f-${index}-${item.name}` : item.id;
              const name = item instanceof File ? item.name : item.original_name || item.filename;
              return (
                <li key={key} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2">
                  <span className="truncate">{name}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!(item instanceof File)) {
                        await apiService.deleteActAttachment(item.id);
                      }
                      setAttachments((prev) => prev.filter((_, i) => i !== index));
                    }}
                  >
                    Quitar
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="flex justify-end gap-2 pb-8">
          <Select
            label="Estado"
            value={form.status}
            onChange={(e) => setField('status', e.target.value as 'draft' | 'completed')}
            options={[
              { value: 'draft', label: 'Borrador' },
              { value: 'completed', label: 'Completada' },
            ]}
          />
          <Button type="submit" isLoading={isSaving || saveMutation.isPending}>
            Guardar y ver HTML
          </Button>
        </div>
      </form>
    </DashboardLayout>
  );
};
