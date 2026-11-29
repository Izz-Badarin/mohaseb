import React, { useState, useEffect } from 'react';
import { Product, Project, SolarSystemPackage } from '../types';
import { SolarSystemsView } from './SolarSystemsView';
import { CalculatorView } from './CalculatorView';
import { Sun, Calculator } from 'lucide-react';

export type SolarSubTab = 'systems' | 'calculator';

interface SolarHubViewProps {
  systems: SolarSystemPackage[];
  products: Product[];
  onAddSystem: (sys: SolarSystemPackage) => void;
  onUpdateSystem: (sys: SolarSystemPackage) => void;
  onAddProject: (proj: Project) => void;
  initialSubTab?: SolarSubTab;
  navNonce?: number;
}

export const SolarHubView: React.FC<SolarHubViewProps> = ({
  systems,
  products,
  onAddSystem,
  onUpdateSystem,
  onAddProject,
  initialSubTab = 'systems',
  navNonce = 0,
}) => {
  const [subTab, setSubTab] = useState<SolarSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, navNonce]);

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap gap-2 bg-slate-900/90 p-2 rounded-2xl border border-slate-800 shadow-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('systems')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            subTab === 'systems'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Sun className="w-4 h-4" />
          باقات الأنظمة والأسعار ({systems.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('calculator')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
            subTab === 'calculator'
              ? 'bg-amber-500 text-slate-950 shadow-md'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Calculator className="w-4 h-4" />
          الحاسبة الهندسية الذكية
        </button>
      </div>

      {subTab === 'systems' ? (
        <SolarSystemsView systems={systems} onAddSystem={onAddSystem} onUpdateSystem={onUpdateSystem} />
      ) : (
        <CalculatorView products={products} onAddProject={onAddProject} />
      )}
    </div>
  );
};
