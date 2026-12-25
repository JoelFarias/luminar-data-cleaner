import React, { useMemo, useState } from 'react';
import { Chart, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { distribution, type Sheet } from './data';

Chart.register(BarElement, CategoryScale, LinearScale, Tooltip);

export default function Analysis({ sheet, types }: { sheet: Sheet; types: string[] }) {
  const [column, setColumn] = useState(0);
  const { details, labels, counts } = useMemo(
    () => distribution(sheet.rows, column, types[column]),
    [sheet, column, types],
  );
  const total = new Map<string, number>();
  for (const type of types) total.set(type, (total.get(type) ?? 0) + 1);
  return (
    <div className="analysis">
      <p>Tipos de coluna · {[...total].map(([type, n]) => type + ' (' + n + ')').join(' · ')}</p>
      <label className="field">
        Analisar coluna
        <select value={column} onChange={(event) => setColumn(Number(event.target.value))}>
          {sheet.headers.map((header, i) => (
            <option key={i} value={i}>
              {header} · {types[i]}
            </option>
          ))}
        </select>
      </label>
      <dl>
        {Object.entries(details).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</dd>
          </div>
        ))}
      </dl>
      {labels.length > 0 && (
        <>
          <h2>{types[column] === 'Número' ? 'Distribuição por faixa' : 'Valores mais frequentes'}</h2>
          <div className="chart">
            <Bar
              aria-label="Distribuição por valor"
              data={{
                labels,
                datasets: [
                  {
                    label: 'Registros',
                    data: counts,
                    backgroundColor: '#6476ed',
                    borderRadius: 5,
                  },
                ],
              }}
              options={{
                maintainAspectRatio: false,
                scales: {
                  x: { ticks: { color: '#8993ab' } },
                  y: { ticks: { precision: 0, color: '#8993ab' } },
                },
              }}
            />
          </div>
          <details>
            <summary>Ver frequências</summary>
            {labels.map((label, i) => (
              <p key={i}>
                {label} · {counts[i]} ({((counts[i] * 100) / details.Preenchidos).toFixed(1)}%)
              </p>
            ))}
          </details>
        </>
      )}
    </div>
  );
}
