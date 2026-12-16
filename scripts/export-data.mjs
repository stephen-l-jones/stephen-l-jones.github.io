// Exports the sheets of content/site-data.xlsx to the CSV files the site reads.
// Usage: npm run export-data
//
// Each sheet listed in SHEETS becomes one CSV. Row 1 holds the column names;
// every later row with any content becomes a CSV row. Line breaks at the start
// or end of a cell are dropped. The CSVs use Windows
// line endings with no trailing newline, matching the files Google Sheets wrote.

import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKBOOK = path.join(root, 'content', 'site-data.xlsx');

// Sheet name in the workbook -> CSV file it is exported to.
const SHEETS = {
	'case-sources': 'src/lib/case-sources.csv',
	'site-pages': 'src/lib/site-pages.csv'
};

const pad = (n) => String(n).padStart(2, '0');

function cellToString(value, address) {
	if (value === null || value === undefined) return '';
	if (typeof value === 'string') return value;
	if (typeof value === 'number') return String(value);
	if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
	if (value instanceof Date) {
		// Excel stores dates without a time zone; exceljs reads them as UTC.
		const date = `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
		const hasTime = value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds();
		return hasTime
			? `${date} ${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`
			: date;
	}
	if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join('');
	if ('hyperlink' in value) return cellToString(value.text, address);
	if ('formula' in value || 'sharedFormula' in value) return cellToString(value.result, address);
	if ('error' in value) throw new Error(`Cell ${address} contains the error ${value.error}`);
	throw new Error(`Cell ${address} has a value this script cannot read: ${JSON.stringify(value)}`);
}

function csvField(text) {
	return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function sheetToCsv(sheet) {
	const header = sheet.getRow(1);
	let columnCount = 0;
	header.eachCell((cell, col) => {
		if (cellToString(cell.value, cell.address) !== '') columnCount = col;
	});
	if (columnCount === 0) throw new Error(`Sheet "${sheet.name}" has no column names in row 1`);

	const lines = [];
	for (let r = 1; r <= sheet.rowCount; r++) {
		const row = sheet.getRow(r);
		const fields = [];
		for (let c = 1; c <= columnCount; c++) {
			const cell = row.getCell(c);
			// Line breaks at the ends of a cell are paste leftovers and never meant.
			fields.push(cellToString(cell.value, cell.address).replace(/^[\r\n]+|[\r\n]+$/g, ''));
		}
		if (fields.every((f) => f === '')) continue;
		lines.push(fields.map(csvField).join(','));
	}
	return { csv: lines.join('\r\n'), rows: lines.length - 1 };
}

if (!fs.existsSync(WORKBOOK)) {
	console.error(`Workbook not found: ${path.relative(root, WORKBOOK)}`);
	process.exit(1);
}

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile(WORKBOOK);

let failed = false;
for (const [sheetName, csvPath] of Object.entries(SHEETS)) {
	const sheet = workbook.getWorksheet(sheetName);
	if (!sheet) {
		console.error(`Sheet "${sheetName}" not found. Sheets in the workbook: ${workbook.worksheets.map((s) => s.name).join(', ')}`);
		failed = true;
		continue;
	}
	try {
		const { csv, rows } = sheetToCsv(sheet);
		const target = path.join(root, csvPath);
		const old = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
		if (old === csv) {
			console.log(`${csvPath}: unchanged (${rows} rows)`);
		} else {
			fs.writeFileSync(target, csv, 'utf8');
			console.log(`${csvPath}: updated (${rows} rows)`);
		}
	} catch (err) {
		console.error(`${sheetName}: ${err.message}`);
		failed = true;
	}
}
process.exit(failed ? 1 : 0);
