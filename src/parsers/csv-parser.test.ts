/**
 * CSV 解析器测试
 */

import { describe, it, expect } from 'vitest';
import {
  autoDetectColumns,
  parseDate,
  parseShiftType,
  parseShiftTime,
  validateEntries,
  parseCsvFileSync,
} from './csv-parser.js';
import { ScheduleEntry } from '../models/types.js';

describe('autoDetectColumns', () => {
  it('should detect Chinese column names', () => {
    const headers = ['工号', '姓名', '科室', '班次', '日期'];
    const mapping = autoDetectColumns(headers);

    expect(mapping.staffId).toBe('工号');
    expect(mapping.staffName).toBe('姓名');
    expect(mapping.department).toBe('科室');
    expect(mapping.shiftName).toBe('班次');
    expect(mapping.date).toBe('日期');
  });

  it('should detect English column names', () => {
    const headers = ['staff_id', 'name', 'department', 'shift', 'date'];
    const mapping = autoDetectColumns(headers);

    expect(mapping.staffId).toBe('staff_id');
    expect(mapping.staffName).toBe('name');
    expect(mapping.department).toBe('department');
    expect(mapping.shiftName).toBe('shift');
    expect(mapping.date).toBe('date');
  });

  it('should detect mixed column names', () => {
    const headers = ['工号', 'name', 'dept', '班次', 'shift_date'];
    const mapping = autoDetectColumns(headers);

    expect(mapping.staffId).toBe('工号');
    expect(mapping.staffName).toBe('name');
    expect(mapping.department).toBe('dept');
    expect(mapping.shiftName).toBe('班次');
    expect(mapping.date).toBe('shift_date');
  });

  it('should handle missing columns', () => {
    const headers = ['工号', '姓名'];
    const mapping = autoDetectColumns(headers);

    expect(mapping.staffId).toBe('工号');
    expect(mapping.staffName).toBe('姓名');
    expect(mapping.department).toBeNull();
    expect(mapping.shiftName).toBeNull();
    expect(mapping.date).toBeNull();
  });
});

describe('parseDate', () => {
  it('should parse YYYY-MM-DD format', () => {
    expect(parseDate('2026-04-22')).toBe('2026-04-22');
  });

  it('should parse YYYY/MM/DD format', () => {
    expect(parseDate('2026/04/22')).toBe('2026-04-22');
  });

  it('should parse MM-DD format with current year', () => {
    const result = parseDate('04-22');
    expect(result).toMatch(/^\d{4}-04-22$/);
  });

  it('should parse MM/DD format with current year', () => {
    const result = parseDate('04/22');
    expect(result).toMatch(/^\d{4}-04-22$/);
  });

  it('should parse YYYYMMDD compact format', () => {
    expect(parseDate('20260422')).toBe('2026-04-22');
  });

  it('should return null for invalid date', () => {
    expect(parseDate('')).toBeNull();
    expect(parseDate('invalid')).toBeNull();
    expect(parseDate('2026-13-01')).toBeNull(); // invalid month
  });
});

describe('parseShiftType', () => {
  it('should detect night shift', () => {
    expect(parseShiftType('夜班')).toBe('night');
    expect(parseShiftType('夜班(大)')).toBe('night');
    expect(parseShiftType('Night')).toBe('night');
  });

  it('should detect emergency shift', () => {
    expect(parseShiftType('急诊')).toBe('emergency');
    expect(parseShiftType('急诊班')).toBe('emergency');
  });

  it('should detect outpatient shift', () => {
    expect(parseShiftType('门诊')).toBe('outpatient');
    expect(parseShiftType('门诊班')).toBe('outpatient');
  });

  it('should detect oncall shift', () => {
    expect(parseShiftType('值班')).toBe('oncall');
    expect(parseShiftType('oncall')).toBe('oncall');
  });

  it('should detect rest', () => {
    expect(parseShiftType('休息')).toBe('rest');
    expect(parseShiftType('休')).toBe('rest');
  });

  it('should default to day shift', () => {
    expect(parseShiftType('白班')).toBe('day');
    expect(parseShiftType('正常班')).toBe('day');
    expect(parseShiftType('')).toBe('day');
  });
});

describe('parseShiftTime', () => {
  it('should parse time range with dash', () => {
    const result = parseShiftTime('08:00-17:00');
    expect(result).toEqual({ start: '08:00', end: '17:00' });
  });

  it('should parse time range with Chinese separator', () => {
    const result = parseShiftTime('08:00至17:00');
    expect(result).toEqual({ start: '08:00', end: '17:00' });
  });

  it('should parse single time', () => {
    const result = parseShiftTime('08:00');
    expect(result).toEqual({ start: '08:00', end: '' });
  });

  it('should return null for invalid format', () => {
    expect(parseShiftTime('')).toBeNull();
    expect(parseShiftTime('invalid')).toBeNull();
  });
});

describe('validateEntries', () => {
  it('should validate correct entries', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-22',
      },
    ];

    const { validEntries, errors } = validateEntries(entries, []);
    expect(validEntries.length).toBe(1);
    expect(errors.length).toBe(0);
  });

  it('should reject entries without staffId', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '',
        staffName: '张三',
        shiftName: '白班',
        date: '2026-04-22',
      },
    ];

    const { validEntries, errors } = validateEntries(entries, []);
    expect(validEntries.length).toBe(0);
    expect(errors.length).toBe(1);
    expect(errors[0].column).toBe('staffId');
  });

  it('should reject entries without date', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        shiftName: '白班',
        date: '',
      },
    ];

    const { validEntries, errors } = validateEntries(entries, []);
    expect(validEntries.length).toBe(0);
    expect(errors.length).toBe(1);
    expect(errors[0].column).toBe('date');
  });

  it('should normalize date format', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        shiftName: '白班',
        date: '2026/04/22',
      },
    ];

    const { validEntries, errors } = validateEntries(entries, []);
    expect(validEntries.length).toBe(1);
    expect(validEntries[0].date).toBe('2026-04-22');
    expect(errors.length).toBe(0);
  });
});

describe('parseCsvFileSync', () => {
  it('should return error for non-existent file', () => {
    const result = parseCsvFileSync('/non/existent/file.csv');
    expect(result.data.length).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toContain('文件不存在');
  });

  it('should parse CSV with standard format', () => {
    // Create a temporary CSV for testing
    const csv = `工号,姓名,科室,班次,日期
D001,张三,内科,白班,2026-04-22
D002,李四,外科,夜班,2026-04-22`;

    // Write to temp file using fs
    const fs = require('fs');
    const path = require('path');
    const os = require('os');
    const tempFile = path.join(os.tmpdir(), 'test-schedule.csv');

    try {
      fs.writeFileSync(tempFile, '\ufeff' + csv, 'utf8'); // With BOM
      const result = parseCsvFileSync(tempFile);

      expect(result.data.length).toBe(2);
      expect(result.errors.length).toBe(0);
      expect(result.data[0].staffId).toBe('D001');
      expect(result.data[0].staffName).toBe('张三');
      expect(result.data[0].shiftType).toBe('day');
      expect(result.data[1].shiftType).toBe('night');
    } finally {
      fs.unlinkSync(tempFile);
    }
  });

  it('should handle missing optional columns', () => {
    const csv = `工号,班次,日期
D001,白班,2026-04-22`;

    const fs = require('fs');
    const path = require('path');
    const os = require('os');
    const tempFile = path.join(os.tmpdir(), 'test-schedule-minimal.csv');

    try {
      fs.writeFileSync(tempFile, csv, 'utf8');
      const result = parseCsvFileSync(tempFile);

      expect(result.data.length).toBe(1);
      expect(result.data[0].staffName).toBeUndefined();
      expect(result.data[0].department).toBeUndefined();
    } finally {
      fs.unlinkSync(tempFile);
    }
  });
});
