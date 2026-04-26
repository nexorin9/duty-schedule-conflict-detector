/**
 * Excel 解析器测试
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as XLSX from 'xlsx';
import { unlinkSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import {
  parseExcelFileSync,
  parseDateFromCell,
  detectHeaderRow,
} from './excel-parser.js';

describe('parseDateFromCell', () => {
  it('should parse Excel date serial number', () => {
    // Excel 序列号 45385 corresponds to some valid date in 2024
    const result = parseDateFromCell(45385);
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('should parse string date', () => {
    expect(parseDateFromCell('2026-04-22')).toBe('2026-04-22');
    expect(parseDateFromCell('2026/04/22')).toBe('2026-04-22');
  });

  it('should return null for empty value', () => {
    expect(parseDateFromCell(null)).toBeNull();
    expect(parseDateFromCell(undefined)).toBeNull();
    expect(parseDateFromCell('')).toBeNull();
  });

  it('should return null for invalid date string', () => {
    expect(parseDateFromCell('invalid')).toBeNull();
  });
});

describe('detectHeaderRow', () => {
  it('should detect header row with Chinese columns', () => {
    const sheetData = [
      ['序号', '标题', '内容'],
      ['工号', '姓名', '科室', '班次', '日期'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
    ];
    const result = detectHeaderRow(sheetData.map(row => row.map(String)));
    expect(result).not.toBeNull();
    expect(result!.headerRow).toBe(1);
    expect(result!.mapping.staffId).toBe('工号');
    expect(result!.mapping.staffName).toBe('姓名');
    expect(result!.mapping.department).toBe('科室');
    expect(result!.mapping.shiftName).toBe('班次');
    expect(result!.mapping.date).toBe('日期');
  });

  it('should detect header row with English columns', () => {
    const sheetData = [
      ['ID', 'Name', 'Dept'],
      ['staff_id', 'name', 'department', 'shift', 'date'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
    ];
    const result = detectHeaderRow(sheetData.map(row => row.map(String)));
    expect(result).not.toBeNull();
    expect(result!.headerRow).toBe(1);
  });

  it('should return first row if no better match found', () => {
    const sheetData = [
      ['col1', 'col2', 'col3'],
      ['D001', '张三', '内科'],
    ];
    const result = detectHeaderRow(sheetData.map(row => row.map(String)));
    expect(result).not.toBeNull();
    expect(result!.headerRow).toBe(0);
  });

  it('should return null for empty sheet', () => {
    const result = detectHeaderRow([]);
    expect(result).toBeNull();
  });
});

describe('parseExcelFileSync', () => {
  const testDir = join(process.cwd(), 'data', 'test');

  beforeAll(() => {
    if (!existsSync(testDir)) {
      mkdirSync(testDir, { recursive: true });
    }
  });

  afterAll(() => {
    // Clean up test files
    const testFiles = [
      join(testDir, 'test-schedule.xlsx'),
      join(testDir, 'test-schedule.xls'),
      join(testDir, 'test-multi-sheet.xlsx'),
    ];
    for (const file of testFiles) {
      if (existsSync(file)) {
        try {
          unlinkSync(file);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  });

  it('should return error for non-existent file', () => {
    const result = parseExcelFileSync('/non/existent/file.xlsx');
    expect(result.data.length).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toContain('文件不存在');
  });

  it('should parse Excel with standard format', () => {
    // Create test Excel file
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ['工号', '姓名', '科室', '班次', '日期'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
      ['D002', '李四', '外科', '夜班', '2026-04-22'],
      ['D003', '王五', '儿科', '急诊', '2026-04-22'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');
    const filePath = join(testDir, 'test-schedule.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    expect(result.data.length).toBe(3);
    expect(result.errors.length).toBe(0);
    expect(result.data[0].staffId).toBe('D001');
    expect(result.data[0].staffName).toBe('张三');
    expect(result.data[0].department).toBe('内科');
    expect(result.data[0].shiftType).toBe('day');
    expect(result.data[1].shiftType).toBe('night');
    expect(result.data[2].shiftType).toBe('emergency');
  });

  it('should handle header row not in first row', () => {
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ['这是一个标题行'],
      ['副标题'],
      ['工号', '姓名', '科室', '班次', '日期'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');
    const filePath = join(testDir, 'test-header-offset.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    expect(result.data.length).toBe(1);
    expect(result.data[0].staffId).toBe('D001');
    expect(result.errors.filter(e => e.message.includes('无法自动识别'))).toHaveLength(0);

    // Clean up
    unlinkSync(filePath);
  });

  it('should handle missing optional columns', () => {
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ['工号', '班次', '日期'],
      ['D001', '白班', '2026-04-22'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');
    const filePath = join(testDir, 'test-minimal.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    expect(result.data.length).toBe(1);
    expect(result.data[0].staffName).toBeUndefined();
    expect(result.data[0].department).toBeUndefined();

    // Clean up
    unlinkSync(filePath);
  });

  it('should handle empty rows in data', () => {
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ['工号', '姓名', '科室', '班次', '日期'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
      [],  // empty row
      ['', '', '', '', ''],  // another empty row
      ['D002', '李四', '外科', '夜班', '2026-04-22'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');
    const filePath = join(testDir, 'test-empty-rows.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    expect(result.data.length).toBe(2);
    expect(result.errors.filter(e => e.message.includes('空行'))).toHaveLength(0);

    // Clean up
    unlinkSync(filePath);
  });

  it('should select preferred sheet when multiple sheets exist', () => {
    const workbook = XLSX.utils.book_new();

    // Empty first sheet
    const sheet1 = XLSX.utils.aoa_to_sheet([[]]);
    XLSX.utils.book_append_sheet(workbook, sheet1, '说明');

    // Data in second sheet
    const worksheetData = [
      ['工号', '姓名', '科室', '班次', '日期'],
      ['D001', '张三', '内科', '白班', '2026-04-22'],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班');

    const filePath = join(testDir, 'test-multi-sheet.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    expect(result.data.length).toBe(1);
    expect(result.data[0].staffId).toBe('D001');
  });

  it('should reject entries without required fields', () => {
    const workbook = XLSX.utils.book_new();
    const worksheetData = [
      ['工号', '姓名', '科室', '班次', '日期'],
      ['', '张三', '内科', '白班', '2026-04-22'],  // missing staffId
      ['D002', '李四', '外科', '', '2026-04-22'],  // missing shiftName
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');
    const filePath = join(testDir, 'test-invalid.xlsx');
    XLSX.writeFile(workbook, filePath);

    const result = parseExcelFileSync(filePath);

    // Both invalid entries should be filtered out
    expect(result.data.length).toBe(0);
    expect(result.errors.some(e => e.column === 'staffId')).toBe(true);

    // Clean up
    unlinkSync(filePath);
  });
});