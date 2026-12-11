import React, { useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import type { SalaryConfig, ShiftEntry } from '../types';
import { calculateMonthSalary } from '../services/salaryEngine';

Chart.register(...registerables, ChartDataLabels);

interface SalaryChartsProps {
  currentYearMonth: string;
  shifts: ShiftEntry[];
  salaryConfig: SalaryConfig;
  isDarkMode: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export const SalaryCharts: React.FC<SalaryChartsProps> = ({
  currentYearMonth,
  shifts,
  salaryConfig,
  isDarkMode,
}) => {
  const year = parseInt(currentYearMonth.split('-')[0], 10);
  const hoursRef = useRef<HTMLCanvasElement | null>(null);
  const salaryRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const monthly = Array.from({ length: 12 }, (_, i) => calculateMonthSalary(year, i + 1, shifts, salaryConfig));
    const textColor = isDarkMode ? '#cbd5e1' : '#334155';
    const gridColor = isDarkMode ? 'rgba(148, 163, 184, 0.14)' : 'rgba(148, 163, 184, 0.25)';

    let hoursChart: Chart | null = null;
    let salaryChart: Chart | null = null;

    if (hoursRef.current) {
      hoursChart = new Chart(hoursRef.current, {
        type: 'bar',
        data: {
          labels: MONTHS,
          datasets: [
            {
              label: 'Arbeitsstunden',
              data: monthly.map((m) => Number(m.gesamtDezimal.toFixed(2))),
              backgroundColor: 'rgba(33, 159, 168, 0.8)',
              borderRadius: 8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            datalabels: {
              color: textColor,
              anchor: 'end',
              align: 'top',
              font: { size: 10, weight: 'bold' },
              formatter: (v: number) => (v > 0 ? `${v.toFixed(1)}h` : ''),
            },
          },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } },
          },
        },
      });
    }

    if (salaryRef.current) {
      salaryChart = new Chart(salaryRef.current, {
        type: 'bar',
        data: {
          labels: MONTHS,
          datasets: [
            {
              label: 'Grundlohn / Mehrstd.',
              data: monthly.map((m) => Number((m.basisLohn - m.vblAbzug).toFixed(2))),
              backgroundColor: 'rgba(28, 128, 141, 0.85)',
              borderRadius: 6,
            },
            {
              label: 'Zuschläge (So/Sa/Nacht)',
              data: monthly.map((m) => Number((m.sonntagLohn + m.samstagLohn + m.nachtLohn).toFixed(2))),
              backgroundColor: 'rgba(16, 185, 129, 0.85)',
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: textColor } },
            datalabels: {
              color: textColor,
              anchor: 'end',
              align: 'top',
              font: { size: 9, weight: 'bold' },
              formatter: (_v: number, ctx) => {
                if (ctx.datasetIndex !== 1) return '';
                const m = monthly[ctx.dataIndex];
                return m.erwartetesNetto > 0 ? `${Math.round(m.erwartetesNetto)}€` : '';
              },
            },
          },
          scales: {
            x: { stacked: true, ticks: { color: textColor }, grid: { display: false } },
            y: { stacked: true, beginAtZero: true, ticks: { color: textColor }, grid: { color: gridColor } },
          },
        },
      });
    }

    return () => {
      hoursChart?.destroy();
      salaryChart?.destroy();
    };
  }, [year, shifts, salaryConfig, isDarkMode]);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="card p-5">
        <h3 className="mb-3 font-bold text-slate-900 dark:text-slate-100">Arbeitsstunden {year}</h3>
        <div className="h-72"><canvas ref={hoursRef} /></div>
      </div>
      <div className="card p-5">
        <h3 className="mb-3 font-bold text-slate-900 dark:text-slate-100">Netto-Leistungswert {year} (€)</h3>
        <div className="h-72"><canvas ref={salaryRef} /></div>
      </div>
    </div>
  );
};
