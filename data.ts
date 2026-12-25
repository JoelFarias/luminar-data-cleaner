import Papa from 'papaparse';

type Cell = string | number | boolean;

export interface Sheet {
  name: string;
  headers: string[];
  rows: Cell[][];
}

export interface Options {
  trim: boolean;
  empty: boolean;
  duplicates: boolean;
  missing: 'keep' | 'remove' | 'mean' | 'custom';
  value: string;
}

export const defaults: Options = {
  trim: true,
  empty: true,
  duplicates: true,
  missing: 'keep',
  value: '',
};

export const blank = (cell: Cell) => typeof cell === 'string' && !cell.trim();
const numeric = (value: Cell) => Number(String(value).trim().replace(',', '.'));

export async function readFile(file: File): Promise<Sheet> {
  let matrix: Cell[][];
  if (/\.csv$/i.test(file.name)) {
    const text = await file.text();
    // Ignore empty records only for delimiter detection, then keep them for the cleaning rules.
    const sample = Papa.parse(text, { preview: 10, skipEmptyLines: true });
    // A final line terminator ends a record, without adding another empty one.
    const parsed = Papa.parse<string[]>(text.replace(/(?:\r\n|\n|\r)$/, ''), {
      delimiter: sample.meta.delimiter,
    });
    if (parsed.errors.some((error) => error.code !== 'UndetectableDelimiter')) {
      throw new Error('Confira as aspas e os separadores do CSV e tente novamente.');
    }
    matrix = parsed.data;
  } else if (/\.xlsx?$/i.test(file.name)) {
    try {
      const module = await import('xlsx');
      const XLSX = 'default' in module ? (module.default as typeof module) : module;
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellNF: true });
      const sheet = book.Sheets[book.SheetNames[0]];
      const date1904 = book.Workbook?.WBProps?.date1904;
      // Format only temporal cells. Keep raw numbers for statistics and typed deduplication.
      for (const address of Object.keys(sheet)) {
        if (address.startsWith('!')) continue;
        const cell = sheet[address];
        if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
          const tokens = cell.z.replace(/"[^"]*"|\\.|_.|\*./g, '');
          const duration = /\[[hms]+\]/i.test(tokens);
          // A calendar format can hide the day, year or time. In clock formats m means minutes.
          const fields = tokens.replace(/\[[^\]]*\]/g, '');
          const calendar = /[dy]|mmm/i.test(fields) || (/m/i.test(fields) && !/[hs]/i.test(fields));
          let format = cell.z;
          if (!duration && calendar) {
            format = cell.v % 1 ? 'yyyy-mm-dd hh:mm:ss.000' : 'yyyy-mm-dd';
          }
          // Round the entire serial before SSF formats seconds, carrying into the next minute.
          const millisecondsPerDay = 86_400_000;
          const serial = Math.round(cell.v * millisecondsPerDay) / millisecondsPerDay;
          cell.v = XLSX.SSF.format(format, serial, { date1904: date1904 && !duration });
          cell.t = 's';
        }
      }
      const rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
        header: 1,
        defval: '',
        raw: true,
      });
      matrix = rows.map((row) => row.map((cell) => cell ?? ''));
      let width = matrix[0]?.length ?? 0;
      while (width && matrix.every((row) => blank(row[width - 1] ?? ''))) width--;
      for (const row of matrix) row.length = width;
    } catch {
      throw new Error('Não foi possível ler a primeira aba. Confira o arquivo Excel.');
    }
  } else {
    throw new Error('Formato incompatível. Selecione um arquivo CSV, XLS ou XLSX.');
  }
  const headers = matrix[0]?.map((cell) => String(cell).trim());
  if (!headers?.length || !matrix.slice(1).some((row) => row.some((cell) => !blank(cell)))) {
    throw new Error('Inclua uma linha de cabeçalho e pelo menos uma linha de dados.');
  }
  if (headers.some(blank) || new Set(headers).size !== headers.length) {
    throw new Error('Dê um nome único a cada coluna na primeira linha do arquivo.');
  }
  const rows = matrix.slice(1).map((row, index) => {
    if (row.length > headers.length) {
      throw new Error(
        `O registro ${index + 1} tem mais campos que o cabeçalho. Confira os separadores.`,
      );
    }
    while (row.length < headers.length) row.push('');
    return row;
  });
  return { name: file.name, headers, rows };
}

function unique(rows: Cell[][]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function meanFill(rows: Cell[][], column: number) {
  const values = rows.map((row) => row[column]).filter((value) => !blank(value));
  if (!values.length) return '';
  const sum = values.reduce<number>((total, value) => total + numeric(value), 0);
  if (!Number.isFinite(sum)) return '';
  const mean = (sum / values.length).toFixed(2);
  return values.some((value) => String(value).includes(',')) ? mean.replace('.', ',') : mean;
}

export function clean(sheet: Sheet, options: Options) {
  let rows = sheet.rows;
  if (options.trim)
    rows = rows.map((row) => row.map((cell) => (typeof cell === 'string' ? cell.trim() : cell)));
  if (options.empty) rows = rows.filter((row) => !row.every(blank));
  if (options.missing === 'remove') rows = rows.filter((row) => !row.some(blank));
  if (options.duplicates) rows = unique(rows);
  if (options.missing === 'mean' || options.missing === 'custom') {
    const fills = sheet.headers.map((_, index) =>
      options.missing === 'mean' ? meanFill(rows, index) : options.value,
    );
    rows = rows.map((row) =>
      row.map((cell, index) => (blank(cell) && fills[index] ? fills[index] : cell)),
    );
    if (options.duplicates) rows = unique(rows);
  }
  return { ...sheet, rows };
}

export function csv(sheet: Sheet) {
  return (
    '\uFEFF' +
    Papa.unparse([sheet.headers, ...sheet.rows], {
      quotes: sheet.headers.length === 1,
      // Preserve signed numeric values while exporting formula-like text as literals.
      escapeFormulae: /^(?![+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$)(?:[\t\r\n]|\s*[=+@-])/u,
    })
  );
}

export function stats({ headers, rows }: Sheet) {
  const types = headers.map((_, index) => {
    const values = rows.map((row) => row[index]).filter((value) => !blank(value));
    if (!values.length) return 'Vazio';
    if (values.every((value) => Number.isFinite(numeric(value)))) return 'Número';
    if (values.every((value) => /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/.test(String(value)))) return 'Data';
    return 'Texto';
  });
  return {
    types,
    duplicates: rows.length - unique(rows).length,
    missing: rows.reduce((total, row) => total + row.filter(blank).length, 0),
  };
}

export function distribution(rows: Cell[][], column: number, type: string) {
  const values = rows.map((row) => String(row[column])).filter((value) => !blank(value));
  const frequencies = new Map<string, number>();
  for (const value of values) frequencies.set(value, (frequencies.get(value) ?? 0) + 1);
  const details = {
    Preenchidos: values.length,
    Vazios: rows.length - values.length,
    'Valores únicos': frequencies.size,
  };
  if (type !== 'Número' || !values.length) {
    const top = [...frequencies].sort((a, b) => b[1] - a[1]).slice(0, 10);
    return { details, labels: top.map((entry) => entry[0]), counts: top.map((entry) => entry[1]) };
  }
  const sorted = values.map(numeric).sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const mean = sorted.reduce((a, b) => a + b, 0) / count;
  const variance = sorted.reduce((sum, x) => sum + (x - mean) ** 2, 0) / count;
  const quantile = (fraction: number) => {
    const position = (count - 1) * fraction;
    const left = sorted[Math.floor(position)];
    return left + (sorted[Math.ceil(position)] - left) * (position % 1);
  };
  const q1 = quantile(0.25);
  const q3 = quantile(0.75);
  const iqr = q3 - q1;
  const outliers = sorted.filter((x) => x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr).length;
  const width = (max - min) / 10;
  const counts = Array<number>(width ? 10 : 1).fill(0);
  for (const x of sorted) counts[width ? Math.min(9, Math.floor((x - min) / width)) : 0]++;
  const labels = counts.map((_, i) =>
    width ? `${(min + i * width).toFixed(2)} – ${(min + (i + 1) * width).toFixed(2)}` : String(min),
  );
  return {
    labels,
    counts,
    details: {
      ...details,
      Média: mean,
      Mediana: quantile(0.5),
      'Desvio padrão': Math.sqrt(variance),
      Mínimo: min,
      Máximo: max,
      Q1: q1,
      Q3: q3,
      IQR: iqr,
      'Possíveis outliers': outliers,
      'Outliers (%)': (100 * outliers) / count,
    },
  };
}
