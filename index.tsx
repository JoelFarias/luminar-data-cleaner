import React, { useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FileSpreadsheet,
  HelpCircle,
  Moon,
  Sun,
  ShieldCheck,
  UploadCloud,
  X,
  AlertCircle,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { blank, clean, csv, defaults, readFile, stats, type Sheet, type Options } from './data';

const Analysis = React.lazy(() => import('./Analysis'));
const steps = ['Importar', 'Limpar', 'Exportar'];

function Header() {
  const help = useRef<HTMLDialogElement>(null);
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  function toggle() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    setDark(!dark);
    localStorage.setItem('theme', theme);
  }
  return (
    <header>
      <div className="brand">
        <span className="logo" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        Luminar <small>Data Cleaner</small>
      </div>
      <button className="help" onClick={() => help.current?.showModal()} aria-label="Como funciona">
        <HelpCircle size={18} />
        <span>Como funciona</span>
      </button>
      <button
        className="icon"
        onClick={toggle}
        aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <dialog ref={help} aria-labelledby="help-title">
        <button className="icon close" aria-label="Fechar" onClick={() => help.current?.close()}>
          <X />
        </button>
        <h2 id="help-title">Como funciona</h2>
        <p>
          1. Selecione um CSV ou uma planilha Excel com os nomes das colunas na primeira linha. O Luminar
          lê a primeira aba.
        </p>
        <p>
          2. Escolha as regras de limpeza. Compare a prévia com o original e consulte a análise por
          coluna.
        </p>
        <p>
          3. Revise e baixe o resultado em CSV. Cada ajuste parte do arquivo original, que fica intacto
          no seu dispositivo.
        </p>
      </dialog>
    </header>
  );
}

function Import({ onLoad }: { onLoad: (sheet: Sheet) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      onLoad(await readFile(file));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Erro de leitura. Tente outro arquivo.');
    } finally {
      setBusy(false);
    }
  }
  function example() {
    load(
      new File(
        [
          `Cliente;Cidade;Pedidos;Total (R$)
Ana Silva;Recife;3;280
Bruno Lima;Salvador;2;150
Carla Souza;Curitiba;;320
 Ana Silva ;Recife;3;280
Daniel Alves;;1;90
Eva Santos;Natal;4;450
Eva Santos;Natal;4;450
;;;
Felipe Dias;Recife;2;160
Gabriela Melo;Olinda;5;510`,
        ],
        'vendas-exemplo.csv',
      ),
    );
  }
  return (
    <section className="import">
      <h1>Importar dados</h1>
      <p>Selecione uma planilha para começar a limpeza dos seus dados.</p>
      <input
        hidden
        ref={input}
        type="file"
        accept=".csv,.xlsx,.xls"
        onChange={(event) => {
          load(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <button
        className={'drop' + (drag ? ' drag' : '')}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          load(event.dataTransfer.files[0]);
        }}
      >
        <span className="art" aria-hidden="true">
          <span className="paper back">
            <b>CSV</b>
          </span>
          <span className="paper front">
            <b>XLS</b>
          </span>
          <i>✦</i>
          <i>✦</i>
          <i>✦</i>
        </span>
        <strong>
          {busy ? 'Lendo arquivo…' : drag ? 'Solte para importar' : 'Arraste e solte seu arquivo aqui'}
        </strong>
        <span>Formatos aceitos · CSV, XLS e XLSX</span>
        <span className="primary">
          <UploadCloud size={20} />
          Selecionar arquivo
        </span>
      </button>
      {error && (
        <p className="error" role="alert">
          <AlertCircle />
          {error}
        </p>
      )}
      <button className="example panel" disabled={busy} onClick={example}>
        <span className="tile">
          <FileSpreadsheet />
        </span>
        <span>
          <strong>Sem uma planilha em mãos?</strong>Experimente com dados de vendas fictícios.
        </span>
        <span className="link">
          Usar exemplo <ArrowRight size={17} />
        </span>
      </button>
    </section>
  );
}

function Rules({ options, update }: { options: Options; update: (options: Options) => void }) {
  return (
    <section className="panel rules">
      <h2>Regras de limpeza</h2>
      {(
        [
          ['trim', 'Remover espaços nas extremidades'],
          ['empty', 'Excluir linhas vazias'],
          ['duplicates', 'Remover linhas duplicadas'],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={options[key]}
            onChange={(e) => update({ ...options, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <label className="field">
        Campos vazios
        <select
          value={options.missing}
          onChange={(e) => update({ ...options, missing: e.target.value as Options['missing'] })}
        >
          <option value="keep">Manter em branco</option>
          <option value="remove">Excluir linhas incompletas</option>
          <option value="mean">Usar média da coluna numérica</option>
          <option value="custom">Preencher com outro valor</option>
        </select>
      </label>
      {options.missing === 'custom' && (
        <input
          type="text"
          placeholder="Digite um valor"
          aria-label="Valor de preenchimento"
          value={options.value}
          onChange={(e) => update({ ...options, value: e.target.value })}
        />
      )}
    </section>
  );
}

function Preview({ sheet, original }: { sheet: Sheet; original?: Sheet }) {
  const [view, setView] = useState(original ? 'Prévia' : 'Resultado');
  const [page, setPage] = useState(0);
  const current = view === 'Original' && original ? original : sheet;
  const summary = useMemo(() => stats(current), [current]);
  const { rows, headers } = current;
  const start = page * 10;
  return (
    <section className="panel preview">
      <nav aria-label="Visualização">
        {(original ? ['Prévia', 'Original', 'Análise'] : ['Resultado', 'Análise']).map((tab) => (
          <button
            key={tab}
            aria-pressed={view === tab}
            onClick={() => {
              setView(tab);
              setPage(0);
            }}
          >
            {tab}
          </button>
        ))}
      </nav>
      <div className="metrics">
        {Object.entries({
          Linhas: rows.length,
          Colunas: headers.length,
          'Campos vazios': summary.missing,
          Duplicadas: summary.duplicates,
        }).map(([key, value]) => (
          <span key={key}>
            {key}
            <strong>{value.toLocaleString('pt-BR')}</strong>
          </span>
        ))}
      </div>
      {view === 'Análise' ? (
        <React.Suspense fallback="Carregando análise…">
          <Analysis sheet={sheet} types={summary.types} />
        </React.Suspense>
      ) : (
        <>
          <div className="scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(start, start + 10).map((row, i) => (
                  <tr key={start + i}>
                    {row.map((cell, j) => (
                      <td key={j}>{blank(cell) ? <em>Vazio</em> : cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 0 && (
            <div className="pager">
              {start + 1}–{Math.min(start + 10, rows.length)} de {rows.length}
              <button
                className="icon"
                disabled={!page}
                onClick={() => setPage(page - 1)}
                aria-label="Página anterior"
              >
                <ChevronLeft />
              </button>
              <button
                className="icon"
                disabled={start + 10 >= rows.length}
                onClick={() => setPage(page + 1)}
                aria-label="Próxima página"
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function download(sheet: Sheet) {
  const url = URL.createObjectURL(new Blob([csv(sheet)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = sheet.name.replace(/\.[^.]+$/, '') + '_cleaned.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function App() {
  const [source, setSource] = useState<Sheet>();
  const [options, setOptions] = useState(defaults);
  const [ready, setReady] = useState(false);
  const result = useMemo(() => source && clean(source, options), [source, options]);
  const step = !source ? 0 : ready ? 2 : 1;
  function move(exporting: boolean) {
    setReady(exporting);
    window.scrollTo(0, 0);
  }
  const invalid = options.missing === 'custom' && blank(options.value);
  return (
    <>
      <Header />
      <main className={source ? 'wide' : ''}>
        <ol>
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={step === i ? 'step' : undefined}
              className={step >= i ? 'active' : ''}
            >
              <span>{step > i ? <Check size={16} /> : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
        {source && result ? (
          <>
            <div className="heading">
              <div>
                <h1>{ready ? 'Exportar dados' : 'Limpar dados'}</h1>
                <p>
                  {source.name}
                  {/\.xlsx?$/i.test(source.name) && ' · Primeira aba'}
                </p>
              </div>
              <button
                className="link"
                onClick={() => {
                  setSource(undefined);
                  setOptions(defaults);
                  move(false);
                }}
              >
                Trocar arquivo
              </button>
            </div>
            <div className="workspace">
              <aside>
                {!ready && <Rules options={options} update={setOptions} />}
                <p role="status">
                  {invalid
                    ? 'Digite um valor para preencher os campos vazios.'
                    : !result.rows.length
                      ? 'Todas as linhas seriam excluídas. Ajuste as regras para continuar.'
                      : `${result.rows.length} de ${source.rows.length} linhas no resultado.`}
                </p>
                {ready ? (
                  <>
                    <button className="primary" onClick={() => download(result)}>
                      <Download size={18} />
                      Baixar CSV
                    </button>
                    <button className="link" onClick={() => move(false)}>
                      <ArrowLeft size={18} />
                      Ajustar regras
                    </button>
                  </>
                ) : (
                  <button
                    className="primary"
                    disabled={invalid || !result.rows.length}
                    onClick={() => move(true)}
                  >
                    <Sparkles size={18} />
                    Aplicar limpeza
                  </button>
                )}
              </aside>
              <Preview
                key={JSON.stringify([
                  ready,
                  options.trim,
                  options.empty,
                  options.duplicates,
                  options.missing,
                  options.value,
                ])}
                sheet={result}
                original={ready ? undefined : source}
              />
            </div>
          </>
        ) : (
          <Import onLoad={setSource} />
        )}
        <footer>
          <ShieldCheck size={17} />
          Seus dados são processados apenas neste navegador.
        </footer>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
