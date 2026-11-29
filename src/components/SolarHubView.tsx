import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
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
      <div className="no-print flex flex-wrap gap-1.5 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800 shadow-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('systems')}
          style={subTab === 'systems' ? { color: 'var(--t-on-accent)' } : undefined}
          className={`relative px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap ${
            subTab === 'systems' ? '' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          {subTab === 'systems' && (
            <motion.span
              layoutId="solar-subtab-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-amber-500 shadow-md"
            />
          )}
          <Sun className="relative z-10 w-4 h-4" />
          <span className="relative z-10 tabular-nums">باقات الأنظمة والأسعار ({systems.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('calculator')}
          style={subTab === 'calculator' ? { color: 'var(--t-on-accent)' } : undefined}
          className={`relative px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 whitespace-nowrap ${
            subTab === 'calculator' ? '' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          {subTab === 'calculator' && (
            <motion.span
              layoutId="solar-subtab-pill"
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="absolute inset-0 rounded-xl bg-amber-500 shadow-md"
            />
          )}
          <Calculator className="relative z-10 w-4 h-4" />
          <span className="relative z-10">الحاسبة الهندسية الذكية</span>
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
