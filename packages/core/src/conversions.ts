export type SourceFormat = 'csv' | 'json' | 'xlsx';

export interface ConversionSpec {
  id: string;
  from: SourceFormat;
  to: string;
  slug: string;
  title: string;
  fromLabel: string;
  toLabel: string;
  query: string;
  binary: boolean;
  extension: string;
  mimeType: string;
  sourceAccept: string;
  sourceBinary: boolean;
}

const TEXT_CSV = { sourceAccept: '.csv,text/csv,text/plain', sourceBinary: false };
const TEXT_JSON = { sourceAccept: '.json,application/json,text/plain', sourceBinary: false };
const BIN_XLSX = {
  sourceAccept: '.xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  sourceBinary: true,
};

export const CONVERSIONS: ConversionSpec[] = [
  {
    id: 'csv-to-excel', from: 'csv', to: 'xlsx', slug: 'csv-to-excel',
    title: 'CSV to Excel', fromLabel: 'CSV', toLabel: 'Excel', query: 'csv to excel',
    binary: true, extension: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ...TEXT_CSV,
  },
  {
    id: 'csv-to-pdf', from: 'csv', to: 'pdf', slug: 'csv-to-pdf',
    title: 'CSV to PDF', fromLabel: 'CSV', toLabel: 'PDF', query: 'csv to pdf',
    binary: true, extension: 'pdf', mimeType: 'application/pdf',
    ...TEXT_CSV,
  },
  {
    id: 'csv-to-json', from: 'csv', to: 'json', slug: 'csv-to-json',
    title: 'CSV to JSON', fromLabel: 'CSV', toLabel: 'JSON', query: 'csv to json',
    binary: false, extension: 'json', mimeType: 'application/json',
    ...TEXT_CSV,
  },
  {
    id: 'json-to-csv', from: 'json', to: 'csv', slug: 'json-to-csv',
    title: 'JSON to CSV', fromLabel: 'JSON', toLabel: 'CSV', query: 'json to csv',
    binary: false, extension: 'csv', mimeType: 'text/csv',
    ...TEXT_JSON,
  },
  {
    id: 'excel-to-csv', from: 'xlsx', to: 'csv', slug: 'excel-to-csv',
    title: 'Excel to CSV', fromLabel: 'Excel', toLabel: 'CSV', query: 'excel to csv',
    binary: false, extension: 'csv', mimeType: 'text/csv',
    ...BIN_XLSX,
  },
  {
    id: 'csv-to-xml', from: 'csv', to: 'xml', slug: 'csv-to-xml',
    title: 'CSV to XML', fromLabel: 'CSV', toLabel: 'XML', query: 'csv to xml',
    binary: false, extension: 'xml', mimeType: 'application/xml',
    ...TEXT_CSV,
  },
  {
    id: 'csv-to-sql', from: 'csv', to: 'sql', slug: 'csv-to-sql',
    title: 'CSV to SQL', fromLabel: 'CSV', toLabel: 'SQL', query: 'csv to sql',
    binary: false, extension: 'sql', mimeType: 'application/sql',
    ...TEXT_CSV,
  },
  {
    id: 'csv-to-markdown', from: 'csv', to: 'markdown', slug: 'csv-to-markdown',
    title: 'CSV to Markdown Table', fromLabel: 'CSV', toLabel: 'Markdown',
    query: 'csv to markdown table',
    binary: false, extension: 'md', mimeType: 'text/markdown',
    ...TEXT_CSV,
  },
];

export function getConversion(id: string): ConversionSpec | undefined {
  return CONVERSIONS.find((conversion) => conversion.id === id);
}
