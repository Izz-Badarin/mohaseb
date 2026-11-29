import React, { useState } from 'react';
import { MaintenanceTicket } from '../types';
import { Wrench, Plus, Phone, Calendar, UserCheck, ShieldCheck, X, CheckCircle2, AlertTriangle } from 'lucide-react';

interface MaintenanceViewProps {
  tickets: MaintenanceTicket[];
  onAddTicket: (ticket: MaintenanceTicket) => void;
  onUpdateStatus: (ticketId: string, status: MaintenanceTicket['status']) => void;
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({ tickets, onAddTicket, onUpdateStatus }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [newTkt, setNewTkt] = useState({
    clientName: '',
    clientPhone: '',
    systemInfo: '',
    issueDescription: '',
    priority: 'normal' as 'normal' | 'urgent',
    technician: 'م. مالك حريبات'
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tkt: MaintenanceTicket = {
      id: `tkt-${Date.now()}`,
      clientName: newTkt.clientName,
      clientPhone: newTkt.clientPhone,
      systemInfo: newTkt.systemInfo,
      issueDescription: newTkt.issueDescription,
      status: 'open',
      priority: newTkt.priority,
      date: new Date().toISOString().split('T')[0],
      technician: newTkt.technician
    };
    onAddTicket(tkt);
    setIsModalOpen(false);
    setNewTkt({
      clientName: '',
      clientPhone: '',
      systemInfo: '',
      issueDescription: '',
      priority: 'normal',
      technician: 'م. مالك حريبات'
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Wrench className="w-6 h-6 text-amber-400" />
            نظام الصيانة الدورية وتذاكر الأعطال (Maintenance & Support Tickets)
          </h2>
          <p className="text-xs text-slate-400 mt-1">متابعة بلاغات الصيانة، ضمانات المنظومات المركبة، وجدولة زيارات الفنيين الدورية للعملاء.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          فتح تذكرة صيانة جديدة
        </button>
      </div>

      {/* Tickets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {tickets.map(tkt => {
          const isUrgent = tkt.priority === 'urgent';
          const statusBadge = 
            tkt.status === 'resolved' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
            tkt.status === 'in_progress' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
            'bg-blue-500/20 text-blue-400 border-blue-500/30';

          const statusLabel = 
            tkt.status === 'resolved' ? 'تمت الصيانة والحل' :
            tkt.status === 'in_progress' ? 'قيد المعالجة' : 'تذكرة جديدة مفتوحة';

          return (
            <div key={tkt.id} className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col justify-between hover:border-amber-500/40 transition">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <span className={`text-xs px-2.5 py-1 rounded-full border ${statusBadge}`}>
                    {statusLabel}
                  </span>
                  {isUrgent && (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> عاجل
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="font-bold text-white text-base">{tkt.clientName}</h3>
                  <p className="text-xs text-amber-400 font-medium mt-0.5">{tkt.systemInfo}</p>
                </div>

                <p className="text-xs text-slate-300 bg-slate-950/60 p-3 rounded-xl border border-slate-800 leading-relaxed">
                  {tkt.issueDescription}
                </p>

                <div className="space-y-1.5 text-xs text-slate-400 pt-2 border-t border-slate-800">
                  <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-amber-400" /> {tkt.clientPhone}</p>
                  <p className="flex items-center gap-1.5"><UserCheck className="w-3.5 h-3.5 text-amber-400" /> الفني المسؤول: {tkt.technician}</p>
                  <p className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-amber-400" /> التاريخ: {tkt.date}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">تحديث الحالة:</span>
                <select
                  value={tkt.status}
                  onChange={(e) => onUpdateStatus(tkt.id, e.target.value as any)}
                  className="bg-slate-800 text-white text-xs rounded px-2.5 py-1.5 border border-slate-700 focus:outline-none"
                >
                  <option value="open">مفتوحة</option>
                  <option value="in_progress">قيد المعالجة</option>
                  <option value="resolved">تمت الصيانة</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Ticket Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">فتح تذكرة صيانة أو دعم فني</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">اسم العميل</label>
                  <input
                    type="text"
                    required
                    value={newTkt.clientName}
                    onChange={(e) => setNewTkt({ ...newTkt, clientName: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                    placeholder="اسم العميل"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    required
                    value={newTkt.clientPhone}
                    onChange={(e) => setNewTkt({ ...newTkt, clientPhone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                    placeholder="059xxxxxxx"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">معلومات المنظومة</label>
                <input
                  type="text"
                  required
                  value={newTkt.systemInfo}
                  onChange={(e) => setNewTkt({ ...newTkt, systemInfo: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: منظومة 12kW - Deye + Jinko 720W"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">وصف العطل أو طلب الصيانة</label>
                <textarea
                  rows={3}
                  required
                  value={newTkt.issueDescription}
                  onChange={(e) => setNewTkt({ ...newTkt, issueDescription: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="وصف تفصيلي للمشكلة..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الأولوية</label>
                  <select
                    value={newTkt.priority}
                    onChange={(e) => setNewTkt({ ...newTkt, priority: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="normal">عادية</option>
                    <option value="urgent">عاجلة جداً</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الفني المسؤول</label>
                  <input
                    type="text"
                    required
                    value={newTkt.technician}
                    onChange={(e) => setNewTkt({ ...newTkt, technician: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  فتح وتوثيق التذكرة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
