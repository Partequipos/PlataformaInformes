import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useReports } from '../hooks/useReports';
import { DashboardLayout } from '../components/templates/DashboardLayout';

import { LoadingSpinner } from '../components/molecules/LoadingSpinner';
import { Button } from '../components/atoms/Button';
import { Input } from '../components/atoms/Input';
import { Select } from '../components/atoms/Select';
import { 
  Plus, 
  Search, 
  FileText, 
  Calendar, 
  Wrench,
  AlertCircle,
  Clock,
  Filter
} from 'lucide-react';
import { format } from 'date-fns';
import { ReportFilters, MachineType, ReportStatus, Report } from '../types';
import { apiService } from '../services/api';

export const DashboardPage: React.FC = () => {
  const [filters, setFilters] = useState<ReportFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [clientNameInput, setClientNameInput] = useState('');
  const [pendingClientName, setPendingClientName] = useState('');
  const [serialNumberInput, setSerialNumberInput] = useState('');
  const [ottInput, setOttInput] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const {
    data: reportsData,
    isLoading,
    isFetching,
    error,
  } = useReports({ ...filters, page: currentPage, limit: pageSize });
  const [users, setUsers] = useState<{ id: string; full_name: string }[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [machineTypes, setMachineTypes] = useState<{ value: string; label: string }[]>([]);
  const [statusGeneral, setStatusGeneral] = useState('');
  const isInitialLoading = isLoading && !reportsData;

  useEffect(() => {
    apiService.getAllUsers().then(res => {
      if (res.success && Array.isArray(res.data)) {
        setUsers(res.data);
      }
    });
    // Obtener tipos de máquina dinámicamente
    apiService.getMachineTypes().then(res => {
      if (res.success && Array.isArray(res.data)) {
        const options = res.data.map((mt: any) => ({ value: mt.name.toUpperCase(), label: mt.name.charAt(0).toUpperCase() + mt.name.slice(1).toLowerCase() }));
        setMachineTypes([{ value: '', label: 'All Machine Types' }, ...options]);
      }
    });
  }, []);

  const handleFilterChange = (key: keyof ReportFilters, value: string) => {
    setFilters(prev => ({
      ...prev,
      [key]: value || undefined,
    }));
  };

  const handleSearch = () => {
    setFilters(prev => ({
      ...prev,
      clientName: pendingClientName || undefined,
      serialNumber: serialNumberInput || undefined,
      ott: ottInput.trim() || undefined,
    }));
    setClientNameInput(pendingClientName);
    setCurrentPage(1);
  };

  const handleUserFilterChange = (userId: string) => {
    setSelectedUserId(userId);
    const user = users.find(u => u.id === userId);
    setFilters(prev => ({ ...prev, userFullName: user ? user.full_name : undefined }));
  };

  const clearFilters = () => {
    setFilters({});
    setClientNameInput('');
    setPendingClientName('');
    setSerialNumberInput('');
    setOttInput('');
    setSelectedUserId('');
    setStatusGeneral('');
    setCurrentPage(1);
  };



  const getPriorityCount = (reports: Report[]) => {
    const stats = { total: 0, high: 0, medium: 0 };
    
    reports.forEach(report => {
      stats.total++;
      if (report.components?.some(comp => comp.priority === 'HIGH')) {
        stats.high++;
      }
      if (report.components?.some(comp => comp.priority === 'MEDIUM')) {
        stats.medium++;
      }
    });
    
    return stats;
  };

  if (isInitialLoading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-96">
          <LoadingSpinner size="lg" />
        </div>
      </DashboardLayout>
    );
  }

  if (error && !reportsData) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-96">
          <div className="text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Error Loading Reports</h3>
            <p className="text-slate-600">Please try refreshing the page.</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const reports = reportsData?.data || [];
  const priorityStats = getPriorityCount(reports);
  const isRefreshing = isFetching && !isInitialLoading;

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-red mb-1">
              Overview
            </p>
            <h1 className="text-3xl font-display font-bold text-slate-900">Dashboard</h1>
            <p className="text-slate-600 mt-1">Manage your technical reports and inspections</p>
          </div>
          <div className="mt-2 sm:mt-0">
            <Link to="/reports/new">
              <Button>
                <Plus className="w-4 h-4 mr-2" />
                New Report
              </Button>
            </Link>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-panel hover:shadow-brand transition-shadow duration-300">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-600">Total Reports</p>
                <p className="text-3xl font-display font-bold text-slate-900">{priorityStats.total}</p>
              </div>
              <div className="w-12 h-12 bg-brand-soft rounded-lg flex items-center justify-center ring-1 ring-brand-red/15">
                <FileText className="w-6 h-6 text-brand-red" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-panel hover:shadow-brand transition-shadow duration-300">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-600">High Priority</p>
                <p className="text-3xl font-display font-bold text-brand-red">{priorityStats.high}</p>
              </div>
              <div className="w-12 h-12 bg-brand-soft rounded-lg flex items-center justify-center ring-1 ring-brand-red/15">
                <AlertCircle className="w-6 h-6 text-brand-red" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-panel hover:shadow-brand transition-shadow duration-300">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-600">Medium Priority</p>
                <p className="text-3xl font-display font-bold text-slate-700">{priorityStats.medium}</p>
              </div>
              <div className="w-12 h-12 bg-slate-100 rounded-lg flex items-center justify-center ring-1 ring-slate-300/60">
                <Clock className="w-6 h-6 text-slate-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-panel hover:shadow-brand transition-shadow duration-300">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-600">This Month</p>
                <p className="text-3xl font-display font-bold text-slate-900">
                  {reports.filter(r => new Date(r.report_date).getMonth() === new Date().getMonth()).length}
                </p>
              </div>
              <div className="w-12 h-12 bg-slate-100 rounded-lg flex items-center justify-center ring-1 ring-slate-300/60">
                <Calendar className="w-6 h-6 text-slate-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-panel">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-display font-semibold text-slate-900">Reports</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="w-4 h-4 mr-2" />
              Filters
            </Button>
          </div>

          {showFilters && (
            <div className="mb-6 space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Input
                  label="Cliente"
                  placeholder="Search client name..."
                  value={pendingClientName}
                  onChange={(e) => setPendingClientName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearch();
                  }}
                />
                <Input
                  label="Serie"
                  placeholder="Buscar por serie..."
                  value={serialNumberInput}
                  onChange={(e) => setSerialNumberInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearch();
                  }}
                />
                <Input
                  label="OTT"
                  placeholder="Buscar por OTT..."
                  value={ottInput}
                  onChange={(e) => setOttInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearch();
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <Select
                  options={machineTypes}
                  value={filters.machineType || ''}
                  onChange={(e) => handleFilterChange('machineType', e.target.value)}
                  placeholder="Select machine type"
                />
                <Select
                  options={[
                    { value: '', label: 'All Statuses' },
                    { value: 'PENDING', label: 'Pending' },
                    { value: 'CLOSED', label: 'Closed' },
                  ]}
                  value={statusGeneral}
                  onChange={(e) => {
                    setStatusGeneral(e.target.value);
                    setFilters((prev) => ({
                      ...prev,
                      general_status: e.target.value as 'PENDING' | 'CLOSED' | undefined,
                    }));
                  }}
                  placeholder="Filter by status"
                />
                <Select
                  options={[
                    { value: '', label: 'All users' },
                    ...users.map((u) => ({ value: u.id, label: u.full_name })),
                  ]}
                  value={selectedUserId}
                  onChange={(e) => handleUserFilterChange(e.target.value)}
                  placeholder="Filter by user"
                />
                <Select
                  options={[
                    { value: '10', label: '10 per page' },
                    { value: '20', label: '20 per page' },
                    { value: '50', label: '50 per page' },
                    { value: '100', label: '100 per page' },
                  ]}
                  value={pageSize.toString()}
                  onChange={(e) => {
                    setPageSize(parseInt(e.target.value, 10));
                    setCurrentPage(1);
                  }}
                  placeholder="Page size"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button variant="outline" size="sm" onClick={clearFilters} disabled={isRefreshing}>
                  Clear Filters
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSearch}
                  isLoading={isRefreshing}
                >
                  <Search className="mr-2 h-4 w-4" />
                  Buscar
                </Button>
              </div>
            </div>
          )}

          {/* Reports Table */}
          <div className={`relative overflow-x-auto ${isRefreshing ? 'opacity-70' : ''}`}>
            {isRefreshing && (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center pt-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-brand-red/20 bg-white px-3 py-1 text-xs font-medium text-brand-red shadow-sm">
                  <LoadingSpinner size="sm" />
                  Actualizando resultados...
                </span>
              </div>
            )}
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Client</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Machine</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Serie</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">OTT</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Date</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">User</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Status</th>
                  <th className="text-left py-3 px-4 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => {
                  return (
                    <tr key={report.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-4 px-4">
                        <div>
                          <p className="font-medium text-slate-900">{report.client_name || 'No Client'}</p>
                          <p className="text-sm text-slate-600">{report.serial_number || 'N/A'}</p>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div>
                          <p className="font-medium text-slate-900">{report.machine_type || 'N/A'}</p>
                          <p className="text-sm text-slate-600">{report.model || 'N/A'}</p>
                        </div>
                      </td>
                      <td className="py-4 px-4">{report.serial_number || 'N/A'}</td>
                      <td className="py-4 px-4">{report.ott || 'N/A'}</td>
                      <td className="py-4 px-4">
                        <p className="text-slate-900">{report.report_date ? format(new Date(report.report_date), 'MMM dd, yyyy') : 'No Date'}</p>
                      </td>
                      <td className="py-4 px-4">{report.user_full_name || 'N/A'}</td>
                      <td className="py-4 px-4">
                        <span className={`px-2 py-1 rounded text-xs font-semibold ml-2 ${
                          report.general_status === 'CLOSED'
                            ? 'bg-red-100 text-red-700 border border-red-200'
                            : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                        }`}>
                          {report.general_status === 'CLOSED' ? 'CLOSED' : 'PENDING'}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center space-x-2">
                          <Link to={`/reports/${report.id}`}>
                            <Button variant="outline" size="sm">
                              View
                            </Button>
                          </Link>
                          <Link to={`/reports/${report.id}/edit`}>
                            <Button variant="ghost" size="sm">
                              <Wrench className="w-3 h-3" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            {reportsData && reportsData.totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-200">
                <div className="text-sm text-slate-600">
                  Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, reportsData.total)} of {reportsData.total} reports
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                  >
                    Previous
                  </Button>
                  <div className="flex items-center space-x-1">
                    {(() => {
                      const totalPages = reportsData.totalPages;
                      const current = currentPage;
                      const pages = [];
                      
                      // Calcular rango de páginas a mostrar
                      let startPage = Math.max(1, current - 2);
                      let endPage = Math.min(totalPages, current + 2);
                      
                      // Ajustar si estamos cerca del inicio o final
                      if (endPage - startPage < 4) {
                        if (startPage === 1) {
                          endPage = Math.min(totalPages, startPage + 4);
                        } else {
                          startPage = Math.max(1, endPage - 4);
                        }
                      }
                      
                      // Generar números de página únicos
                      for (let i = startPage; i <= endPage; i++) {
                        pages.push(i);
                      }
                      
                      return pages.map(pageNum => (
                        <Button
                          key={pageNum}
                          variant={currentPage === pageNum ? "primary" : "outline"}
                          size="sm"
                          onClick={() => setCurrentPage(pageNum)}
                          className="w-10 h-8"
                        >
                          {pageNum}
                        </Button>
                      ));
                    })()}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(prev => Math.min(reportsData.totalPages, prev + 1))}
                    disabled={currentPage === reportsData.totalPages}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}

            {reports.length === 0 && (
              <div className="text-center py-12">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-slate-900 mb-2">No reports found</h3>
                <p className="text-slate-600 mb-4">Get started by creating your first report.</p>
                <Link to="/reports/new">
                  <Button>
                    <Plus className="w-4 h-4 mr-2" />
                    Create Report
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};