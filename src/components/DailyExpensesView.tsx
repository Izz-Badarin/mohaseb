import React, { useState } from 'react';
import { ExpenseRecord } from '../types';
import { initialExpenses } from '../mockData';
import { ReceiptText, Plus, Calendar, DollarSign, Tag, UserCheck, X } from 'lucide-react';

interface DailyExpensesViewProps {
  expenses: ExpenseRecord[];
  onAddExpense: (exp: ExpenseRecord) => void;
}

export const DailyExpensesView: React.FC<DailyExpensesViewProps> = ({ expenses, onAddExpense }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [newExp, setNewExp] = useState({
    date: new Date().toISOString().split('T')[0],
    category: 'transport' as ExpenseRecord['category'],
    amount: 100,
    description: '',
    paymentMethod: 'cash' as 'cash' | 'bank_transfer',
    recordedBy: 'م. عبدالله الروافد'
  });

  const categories = [
    { id: 'all', label: 'جميع المصاريف' },
    { id: 'transport', label: 'نقل وشحن' },
    { id: 'tools', label: 'أدوات ومعدات تركيب' },
    { id: 'fuel', label: 'وقود وسيارات' },
    { id: 'salaries', label: 'أجور وروزنامة عمال' },
    { id: 'office', label: 'مصاريف مكتبية وضيافة' },
    { id: 'maintenance', label: 'صيانة أدوات' },
  ];

  const filteredExpenses = expenses.filter(e => selectedCategory === 'all' || e.category === selectedCategory);
  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const record: ExpenseRecord = {
      id: `exp-${Date.now()}`,
      date: newExp.date,
      category: newExp.category,
      amount: Number(newExp.amount),
      description: newExp.description,
      paymentMethod: newExp.paymentMethod,
      recordedBy: newExp.recordedBy
    };
    onAddExpense(record);
    setIsModalOpen(false);
    setNewExp({
      date: new Date().toISOString().split('T')[0],
      category: 'transport',
      amount: 100,
      description: '',
      paymentMethod: 'cash',
      recordedBy: 'م. عبدالله الروافد'
    });
  };

  const categoryLabels: Record<string, string> = {
    transport: 'نقل وشحن',
    tools: 'أدوات ومعدات',
    fuel: 'وقود وسيارات',
    salaries: 'أجور وروزنامة',
    office: 'مكتبية وضيافة',
    maintenance: 'صيانة',
    other: 'أخرى'
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <ReceiptText className="w-6 h-6 text-amber-400" />
            دفتر اليومية والمصاريف اليومية (Daily Expenses & Journal)
          </h2>
          <p className="text-xs text-slate-400 mt-1">تسجيل ومتابعة المصاريف التشغيلية اليومية للمشاريع، النقل، الوقود، والمستلزمات لحظياً.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          تسجيل مصروف جديد اليوم
        </button>
      </div>

      {/* Summary card & filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 rounded-2xl p-5 border border-slate-800 shadow-lg col-span-1 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400">إجمالي المصاريف المعروضة</span>
            <h3 className="text-2xl font-black text-amber-400 font-mono mt-1">${totalExpenses.toLocaleString()}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-slate-900/80 rounded-2xl p-4 border border-slate-800 col-span-3 flex flex-wrap gap-2 items-center">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-slate-900/90 rounded-2xl border border-slate-800 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm text-slate-300">
            <thead className="text-xs text-slate-400 bg-slate-950/50 uppercase border-b border-slate-800">
              <tr>
                <th className="px-5 py-3.5">التاريخ</th>
                <th className="px-5 py-3.5">التصنيف</th>
                <th className="px-5 py-3.5">وصف المصروف والبيان</th>
                <th className="px-5 py-3.5">طريقة الدفع</th>
                <th className="px-5 py-3.5">المسؤول عن التسجيل</th>
                <th className="px-5 py-3.5 text-left">المبلغ ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredExpenses.map(exp => (
                <tr key={exp.id} className="hover:bg-slate-800/40 transition">
                  <td className="px-5 py-4 text-xs font-mono text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-amber-400" /> {exp.date}
                  </td>
                  <td className="px-5 py-4 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-amber-400 font-medium border border-slate-700">
                      {categoryLabels[exp.category] || exp.category}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-white font-medium">{exp.description}</td>
                  <td className="px-5 py-4 text-xs text-slate-300">
                    <span className={`px-2 py-0.5 rounded text-[11px] ${exp.paymentMethod === 'cash' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400'}`}>
                      {exp.paymentMethod === 'cash' ? 'نقداً (الصندوق)' : 'تحويل بنكي'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-amber-400" /> {exp.recordedBy}
                  </td>
                  <td className="px-5 py-4 text-left text-sm font-bold font-mono text-amber-400">
                    ${exp.amount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl max-w-md w-full shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-white">تسجيل مصروف يومي جديد</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">التاريخ</label>
                  <input
                    type="date"
                    required
                    value={newExp.date}
                    onChange={(e) => setNewExp({ ...newExp, date: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">التصنيف</label>
                  <select
                    value={newExp.category}
                    onChange={(e) => setNewExp({ ...newExp, category: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="transport">نقل وشحن</option>
                    <option value="tools">أدوات ومعدات تركيب</option>
                    <option value="fuel">وقود وسيارات</option>
                    <option value="salaries">أجور وروزنامة عمال</option>
                    <option value="office">مصاريف مكتبية وضيافة</option>
                    <option value="maintenance">صيانة</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-medium mb-1">المبلغ ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newExp.amount}
                    onChange={(e) => setNewExp({ ...newExp, amount: Number(e.target.value) })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-medium mb-1">طريقة الدفع</label>
                  <select
                    value={newExp.paymentMethod}
                    onChange={(e) => setNewExp({ ...newExp, paymentMethod: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="cash">نقداً (الصندوق)</option>
                    <option value="bank_transfer">تحويل بنكي</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">وصف المصروف والبيان</label>
                <input
                  type="text"
                  required
                  value={newExp.description}
                  onChange={(e) => setNewExp({ ...newExp, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  placeholder="مثال: شراء أجنحة تثبيت ألواح إضافية"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">المسؤول عن التسجيل</label>
                <input
                  type="text"
                  required
                  value={newExp.recordedBy}
                  onChange={(e) => setNewExp({ ...newExp, recordedBy: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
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
                  حفظ وتسجيل المصروف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
