import React, { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ClipboardList, Eye, Plus, Trash2, AlertCircle, FileDown } from 'lucide-react';
import { format } from 'date-fns';
import { DashboardLayout } from '../components/templates/DashboardLayout';
import { LoadingSpinner } from '../components/molecules/LoadingSpinner';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Select } from '../components/atoms/Select';
import { useAuth } from '../context/AuthContext';
import { useActs, useDeleteAct } from '../hooks/useActs';
import { actTitle, actTypeLabel } from '../constants/equipmentActs';
import { downloadActPdf, downloadBlankDeliveryPdf } from '../utils/downloadActPdf';

const formatDay = (value?: string): string => {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : format(parsed, 'dd/MM/yyyy');
};

export const ActsPage: React.FC = () => {
  const { state } = useAuth();
  const role = state.user?.role;
  const [actType, setActType] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [clientInput, setClientInput] = useState('');
  const [pin, setPin] = useState('');
  const [client, setClient] = useState('');
  const [createdOn, setCreatedOn] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pdfId, setPdfId] = useState<string | null>(null);
  const [blankLoading, setBlankLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPin(pinInput.trim());
      setClient(clientInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [pinInput, clientInput]);

  const { data, isLoading, error } = useActs({
    act_type: actType || undefined,
    pin: pin || undefined,
    client: client || undefined,
    created_on: createdOn || undefined,
    page: 1,
    limit: 50,
  });
  const hasFilters = Boolean(actType || pin || client || createdOn);
  const deleteMutation = useDeleteAct();

  if (role === 'viewer') {
    return <Navigate to="/dashboard" replace />;
  }

  if (isLoading && !data) {
    return (
      <DashboardLayout>
        <div className="flex min-h-96 items-center justify-center">
          <LoadingSpinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Actas de equipo</h1>
            <p className="text-sm text-slate-600">Entrada y salida — personal interno</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/acts/new?type=entry">
              <Button type="button">
                <Plus className="mr-2 h-4 w-4" /> Acta de Entrada
              </Button>
            </Link>
            <Link to="/acts/new?type=exit">
              <Button type="button" variant="outline">
                <Plus className="mr-2 h-4 w-4" /> Acta de Salida
              </Button>
            </Link>
            <Link to="/acts/new?type=delivery">
              <Button type="button" variant="outline">
                <Plus className="mr-2 h-4 w-4" /> Acta de Entrega
              </Button>
            </Link>
            <Button
              type="button"
              variant="secondary"
              isLoading={blankLoading}
              onClick={async () => {
                setPdfError(null);
                setBlankLoading(true);
                try {
                  await downloadBlankDeliveryPdf();
                } catch (err) {
                  setPdfError(err instanceof Error ? err.message : 'No se pudo descargar el formato en blanco');
                } finally {
                  setBlankLoading(false);
                }
              }}
            >
              <FileDown className="mr-2 h-4 w-4" /> Formato en blanco
            </Button>
          </div>
        </div>

        {pdfError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{pdfError}</div>
        )}

        <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
          <Select
            label="Filtrar tipo"
            value={actType}
            onChange={(e) => setActType(e.target.value)}
            options={[
              { value: '', label: 'Todas' },
              { value: 'entry', label: 'Entrada' },
              { value: 'exit', label: 'Salida' },
              { value: 'delivery', label: 'Entrega' },
            ]}
          />
          <Input
            label="PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="PIN / serie de chasis"
          />
          <Input
            label="Cliente"
            value={clientInput}
            onChange={(e) => setClientInput(e.target.value)}
            placeholder="Nombre de la empresa"
          />
          <Input
            label="Fecha de creación"
            type="date"
            value={createdOn}
            onChange={(e) => setCreatedOn(e.target.value)}
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            No se pudieron cargar las actas.
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3">Tipo</th>
                <th className="px-4 py-3">Lugar</th>
                <th className="px-4 py-3">Equipo</th>
                <th className="px-4 py-3">PIN / Código</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">OTT</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Creada</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items || []).map((act) => (
                <tr key={act.id} className="border-t border-slate-100">
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-xs font-semibold text-brand-red">
                      <ClipboardList className="h-3.5 w-3.5" />
                      {actTypeLabel(act.act_type)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{act.location}</td>
                  <td className="px-4 py-3 text-slate-700">
                    {act.model_type || act.equipment_type || '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {act.pin_serial || act.internal_code || '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{act.client_name || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{act.ott || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDay(act.act_date)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDay(act.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/acts/${act.id}/html`} target="_blank" rel="noreferrer">
                        <Button type="button" size="sm" variant="outline">
                          <Eye className="mr-1 h-3.5 w-3.5" /> HTML
                        </Button>
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        isLoading={pdfId === act.id}
                        onClick={async () => {
                          setPdfError(null);
                          setPdfId(act.id);
                          try {
                            const code = act.internal_code || act.pin_serial || act.id.slice(0, 8);
                            await downloadActPdf(act.id, `${actTitle(act.act_type)}_${code}`);
                          } catch (err) {
                            setPdfError(err instanceof Error ? err.message : 'No se pudo descargar el PDF');
                          } finally {
                            setPdfId(null);
                          }
                        }}
                      >
                        <FileDown className="mr-1 h-3.5 w-3.5" /> PDF
                      </Button>
                      <Link to={`/acts/${act.id}/edit`}>
                        <Button type="button" size="sm" variant="secondary">
                          Editar
                        </Button>
                      </Link>
                      {confirmId === act.id ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => deleteMutation.mutate(act.id, { onSuccess: () => setConfirmId(null) })}
                          >
                            Confirmar
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                            Cancelar
                          </Button>
                        </>
                      ) : (
                        <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmId(act.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {(data?.items || []).length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                    {hasFilters ? 'No hay actas con esos filtros' : 'No hay actas registradas'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};
