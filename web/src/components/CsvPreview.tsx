import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  CSV_DEFAULT_MAX_COLUMNS,
  CSV_DEFAULT_MAX_ROWS,
  isAbortError,
  parseCsv,
  type CsvParseResult
} from '../utils/csvUtils';

interface CsvPreviewProps {
  content: string;
  filePath: string;
}

const ROW_HEIGHT = 28;
const OVERSCAN = 8;
const SAMPLE_ROWS = 200;
const MIN_COLUMN_WIDTH = 64;
const MAX_COLUMN_WIDTH = 360;
const MAX_MEASURE_CHARS = 40;
const MAX_TITLE_LENGTH = 300;

function cellMeasureWidth(text: string): number {
  let width = 0;
  for (let i = 0; i < text.length && width < MAX_MEASURE_CHARS; i++) {
    const code = text.charCodeAt(i);
    width += code >= 0x2e80 ? 2 : 1;
  }
  return Math.min(width, MAX_MEASURE_CHARS);
}

function getCellTitle(value: string): string | undefined {
  if (!value) return undefined;
  return value.length > MAX_TITLE_LENGTH ? `${value.slice(0, MAX_TITLE_LENGTH)}…` : value;
}

function formatDelimiter(delimiter: string): string {
  if (delimiter === ',') return '逗号';
  if (delimiter === ';') return '分号';
  if (delimiter === '\t') return 'Tab';
  return delimiter;
}

export const CsvPreview = memo(function CsvPreview({ content, filePath }: CsvPreviewProps) {
  const deferredContent = useDeferredValue(content);
  const isTsv = filePath.toLowerCase().endsWith('.tsv');
  const [result, setResult] = useState<CsvParseResult | null>(null);
  const [parsing, setParsing] = useState(true);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(400);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setParsing(true);
    setProgress(0);
    setError(null);

    const timer = window.setTimeout(() => {
      parseCsv(deferredContent, {
        delimiter: isTsv ? '\t' : undefined,
        signal: controller.signal,
        onProgress: setProgress
      })
        .then((parsed) => {
          if (controller.signal.aborted) return;
          setResult(parsed);
          setParsing(false);
        })
        .catch((parseError: unknown) => {
          if (controller.signal.aborted || isAbortError(parseError)) return;
          setError(parseError instanceof Error ? parseError.message : 'CSV 解析失败');
          setParsing(false);
        });
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [deferredContent, isTsv]);

  const hasRows = Boolean(result && result.rows.length > 0);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const update = () => setViewportHeight(element.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasRows]);

  const columnWidths = useMemo(() => {
    if (!result || result.rows.length === 0 || result.columnCount === 0) return [];
    const widths = new Array<number>(result.columnCount).fill(0);
    const sampleCount = Math.min(result.rows.length, SAMPLE_ROWS);
    for (let r = 0; r < sampleCount; r++) {
      const row = result.rows[r];
      const limit = Math.min(row.length, result.columnCount);
      for (let c = 0; c < limit; c++) {
        const width = cellMeasureWidth(row[c]);
        if (width > widths[c]) widths[c] = width;
      }
    }
    return widths.map((chars) =>
      Math.max(MIN_COLUMN_WIDTH, Math.min(MAX_COLUMN_WIDTH, Math.round(chars * 7.5 + 20)))
    );
  }, [result]);

  const dataRowCount = hasRows && result ? result.rows.length - 1 : 0;
  const rowIndexWidth = Math.max(48, String(Math.max(1, dataRowCount)).length * 8 + 20);
  const totalWidth = useMemo(
    () => rowIndexWidth + columnWidths.reduce((sum, width) => sum + width, 0),
    [rowIndexWidth, columnWidths]
  );

  if (!result) {
    return (
      <div className="csv-preview">
        <div className={error ? 'csv-preview-state csv-preview-state-error' : 'csv-preview-state'}>
          {error ?? `正在解析 CSV…${progress > 0 ? ` ${progress.toLocaleString()} 行` : ''}`}
        </div>
      </div>
    );
  }

  if (result.rows.length === 0) {
    return (
      <div className="csv-preview">
        <div className="csv-preview-state">空文件</div>
      </div>
    );
  }

  const headerRow = result.rows[0];
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(
    dataRowCount,
    Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN
  );
  const visibleRows: number[] = [];
  for (let i = startIndex; i < endIndex; i++) {
    visibleRows.push(i);
  }

  return (
    <div className="csv-preview">
      <div className="csv-preview-info">
        <span>
          {dataRowCount.toLocaleString()} 行 × {result.columnCount} 列
        </span>
        <span>分隔符：{formatDelimiter(result.delimiter)}</span>
        {parsing && <span>正在解析… {progress.toLocaleString()} 行</span>}
        {error && <span className="csv-preview-warning">{error}</span>}
        {result.truncatedRows && (
          <span className="csv-preview-warning">
            仅显示前 {CSV_DEFAULT_MAX_ROWS.toLocaleString()} 行
          </span>
        )}
        {result.truncatedColumns && (
          <span className="csv-preview-warning">
            仅显示前 {CSV_DEFAULT_MAX_COLUMNS} 列
          </span>
        )}
      </div>
      <div
        className="csv-preview-scroll"
        ref={scrollRef}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      >
        <div className="csv-preview-grid" style={{ width: totalWidth }}>
          <div className="csv-preview-header" style={{ height: ROW_HEIGHT, width: totalWidth }}>
            <div className="csv-cell csv-row-index" style={{ width: rowIndexWidth }}>
              #
            </div>
            {columnWidths.map((width, col) => {
              const value = headerRow[col] ?? '';
              return (
                <div key={col} className="csv-cell" style={{ width }} title={getCellTitle(value)}>
                  {value}
                </div>
              );
            })}
          </div>
          <div
            className="csv-preview-body"
            style={{ height: dataRowCount * ROW_HEIGHT, width: totalWidth }}
          >
            {visibleRows.map((rowIndex) => {
              const row = result.rows[rowIndex + 1];
              return (
                <div
                  key={rowIndex}
                  className="csv-row"
                  style={{
                    top: rowIndex * ROW_HEIGHT,
                    height: ROW_HEIGHT,
                    width: totalWidth
                  }}
                >
                  <div className="csv-cell csv-row-index" style={{ width: rowIndexWidth }}>
                    {rowIndex + 1}
                  </div>
                  {columnWidths.map((width, col) => {
                    const value = row[col] ?? '';
                    return (
                      <div
                        key={col}
                        className="csv-cell"
                        style={{ width }}
                        title={getCellTitle(value)}
                      >
                        {value}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
