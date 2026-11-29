import React, { useState } from 'react';
import { Client, Invoice } from '../types';
import { Users, Plus, Phone, Mail, MapPin, Edit3, X, FileText, Printer } from 'lucide-react';
import { useAppSettings } from '../contexts/SettingsContext';

interface ClientsViewProps {
  clients: Client[];
  invoices: Invoice[];
  onAddClient: (client: Client) => void;
  onUpdateClient: (client: Client) => void;
}

export const ClientsView: React.FC<ClientsViewProps> = ({ clients, invoices, onAddClient, onUpdateClient }) => {
  const { currencySymbol, formatMoney, convertFromIls, convertToIls } = useAppSettings();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [statementClient, setStatementClient] = useState<Client | null>(null);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    balance: 0,
    clientType: 'commercial' as Client['clientType']
  });

  const handleOpenAdd = () => {
    setEditingClient(null);
    setFormData({ name: '', phone: '', email: '', address: '', balance: 0, clientType: 'commercial' });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (client: Client) => {
    setEditingClient(client);
    setFormData({
      name: client.name,
      phone: client.phone,
      email: client.email,
      address: client.address,
      balance: convertFromIls(client.balance),
      clientType: client.clientType
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const balanceIls = convertToIls(Number(formData.balance) || 0);
    if (editingClient) {
      onUpdateClient({
        ...editingClient,
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        address: formData.address,
        balance: balanceIls,
        clientType: formData.clientType
      });
    } else {
      const newClient: Client = {
        id: `cli-${Date.now()}`,
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        address: formData.address,
        balance: balanceIls,
        clientType: formData.clientType
      };
      onAddClient(newClient);
    }
    setIsModalOpen(false);
  };

  // Filter invoices for statement of account
  const getClientInvoices = (clientName: string) => {
    return invoices.filter(inv => inv.clientName.toLowerCase() === clientName.toLowerCase());
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-amber-400" />
            إدارة الزبائن وكشوفات الحسابات (Clients & Statement of Accounts)
          </h2>
          <p className="text-xs text-slate-400 mt-1">إضافة وتعديل الزبائن، تتبع الديون والذمم، واستخراج كشف حساب تفصيلي لكل عميل.</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          إضافة زبون جديد
        </button>
      </div>

      {/* Clients Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {clients.map(client => {
          const isDebt = client.balance > 0;
          const isCredit = client.balance < 0;

          return (
            <div key={client.id} className="bg-slate-900/90 rounded-2xl border border-slate-800 p-5 shadow-lg flex flex-col justify-between hover:border-amber-500/40 transition">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-800 text-amber-400 border border-slate-700 font-medium">
                      {client.clientType === 'commercial' ? 'تجاري' : client.clientType === 'residential' ? 'سكني' : 'صناعي / زراعي'}
                    </span>
                    <h3 className="font-bold text-white text-base mt-2">{client.name}</h3>
                  </div>
                  <button
                    onClick={() => handleOpenEdit(client)}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
                    title="تعديل بيانات الزبون"
                  >
                    <Edit3 className="w-4 h-4 text-amber-400" />
                  </button>
                </div>

                <div className="space-y-1.5 text-xs text-slate-300 pt-2 border-t border-slate-800">
                  <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-amber-400" /> {client.phone}</p>
                  <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-amber-400" /> {client.email}</p>
                  <p className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-amber-400" /> {client.address}</p>
                </div>

                {/* Balance status */}
                <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                  isDebt ? 'bg-red-950/30 border-red-500/30 text-red-400' :
                  isCredit ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400' :
                  'bg-slate-950/50 border-slate-800 text-slate-400'
                }`}>
                  <span>حالة الرصيد:</span>
                  <span className="font-bold font-mono text-sm">
                    {isDebt ? `عليه دين: ${formatMoney(client.balance)}` :
                     isCredit ? `له رصيد (دائن): ${formatMoney(Math.abs(client.balance))}` :
                     'الحساب خالص (صفر)'}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => setStatementClient(client)}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-amber-400 hover:bg-slate-700 text-xs font-medium transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" /> استخراج كشف حساب (Statement)
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Statement of Account Modal */}
      {statementClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-6">
            
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="text-xs text-amber-400 font-semibold uppercase tracking-wider">كشف حساب معتمد (Statement of Account)</span>
                <h3 className="text-xl font-bold text-white">{statementClient.name}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{statementClient.address} • هاتف: {statementClient.phone}</p>
              </div>
              <button onClick={() => setStatementClient(null)} className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current Balance Summary Box */}
            <div className="bg-slate-950/80 p-4 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-400 block">إجمالي الذمم والديون الجارية:</span>
                <span className="text-lg font-black font-mono text-amber-400">{formatMoney(statementClient.balance)}</span>
              </div>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> طباعة كشف الحساب
              </button>
            </div>

            {/* Invoices & Transactions Table */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white">فواتير ومعاملات العميل المسجلة</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase">
                    <tr>
                      <th className="p-3">رقم الفاتورة</th>
                      <th className="p-3">التاريخ</th>
                      <th className="p-3">الحالة</th>
                      <th className="p-3 text-left">المبلغ ({currencySymbol})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {getClientInvoices(statementClient.name).length > 0 ? (
                      getClientInvoices(statementClient.name).map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-800/40">
                          <td className="p-3 font-mono text-amber-400 font-bold">{inv.invoiceNumber}</td>
                          <td className="p-3 text-slate-400 font-mono">{inv.issueDate}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[11px]">
                              {inv.status === 'paid' ? 'مدفوعة' : 'معلقة'}
                            </span>
                          </td>
                          <td className="p-3 text-left font-mono font-bold text-white">{formatMoney(inv.totalAmount)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="text-center py-6 text-slate-400">لا توجد فواتير مباشرة مسجلة لهذا العميل حتى الآن.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setStatementClient(null)}
                className="px-5 py-2 rounded-xl bg-slate-800 text-white text-xs font-medium"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {editingClient ? 'تعديل بيانات الزبون' : 'إضافة زبون جديد'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 font-medium mb-1">اسم الزبون / الشركة</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="اسم الزبون"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                    placeholder="059xxxxxxx"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">تصنيف الزبون</label>
                  <select
                    value={formData.clientType}
                    onChange={(e) => setFormData({ ...formData, clientType: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="commercial">تجاري</option>
                    <option value="residential">سكني</option>
                    <option value="industrial">صناعي / زراعي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">الرصيد / الدين ({currencySymbol})</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formData.balance}
                    onChange={(e) => setFormData({ ...formData, balance: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                    placeholder="موجب (عليه) أو سالب (له)"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">الموجب = دين عليه، السالب = رصيد له (دفعة مقدمة).</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">العنوان والمدينة</label>
                <input
                  type="text"
                  required
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="المدينة - الحي"
                />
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
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
