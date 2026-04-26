/**
 * 解析器调度器测试
 */

import { describe, it, expect } from 'vitest';
import {
  detectFileType,
  createParser,
  parseFileWithErrorHandling,
  validateScheduleData,
} from './index.js';
import { ScheduleEntry } from '../models/types.js';

describe('detectFileType', () => {
  it('should detect CSV files', () => {
    expect(detectFileType('schedule.csv')).toBe('csv');
    expect(detectFileType('data/SCHEDULE.CSV')).toBe('csv');
    expect(detectFileType('/path/to/file.csv')).toBe('csv');
  });

  it('should detect Excel files', () => {
    expect(detectFileType('schedule.xlsx')).toBe('excel');
    expect(detectFileType('schedule.xls')).toBe('excel');
    expect(detectFileType('DATA/SCHEDULE.XLSX')).toBe('excel');
    expect(detectFileType('/path/to/file.xls')).toBe('excel');
  });

  it('should return unknown for unsupported files', () => {
    expect(detectFileType('schedule.json')).toBe('unknown');
    expect(detectFileType('schedule.txt')).toBe('unknown');
    expect(detectFileType('schedule')).toBe('unknown');
    expect(detectFileType('')).toBe('unknown');
    expect(detectFileType(null as unknown as string)).toBe('unknown');
    expect(detectFileType(undefined as unknown as string)).toBe('unknown');
  });
});

describe('createParser', () => {
  it('should return CSV parser for .csv files', () => {
    const parser = createParser('test.csv');
    expect(typeof parser).toBe('function');
  });

  it('should return Excel parser for .xlsx files', () => {
    const parser = createParser('test.xlsx');
    expect(typeof parser).toBe('function');
  });

  it('should return Excel parser for .xls files', () => {
    const parser = createParser('test.xls');
    expect(typeof parser).toBe('function');
  });

  it('should throw error for unsupported file types', () => {
    expect(() => createParser('test.json')).toThrow('不支持的文件类型');
    expect(() => createParser('test.txt')).toThrow('不支持的文件类型');
  });
});

describe('parseFileWithErrorHandling', () => {
  it('should return error for unsupported file types', () => {
    const result = parseFileWithErrorHandling('test.json');
    expect(result.entries).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toContain('不支持的文件类型');
  });

  it('should return error for non-existent files', () => {
    const result = parseFileWithErrorHandling('non-existent-file.csv');
    expect(result.entries).toEqual([]);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toContain('文件不存在');
  });
});

describe('validateScheduleData', () => {
  it('should return valid for empty entries', () => {
    const result = validateScheduleData([]);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('should return valid for single entry', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('should detect overlap on same day with different shifts', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '夜班',
        shiftType: 'night',
        date: '2026-04-01',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].type).toBe('overlap');
    expect(result.errors[0].message).toContain('D001');
    expect(result.errors[0].message).toContain('2026-04-01');
  });

  it('should allow same person on different days', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '夜班',
        shiftType: 'night',
        date: '2026-04-02',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('should allow same shift type on same day for different people', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
      {
        staffId: 'D002',
        staffName: '李四',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('should detect multiple entries for same person on same day with multiple shift types', () => {
    const entries: ScheduleEntry[] = [
      {
        id: 'entry1',
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
      {
        id: 'entry2',
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '急诊',
        shiftType: 'emergency',
        date: '2026-04-01',
      },
      {
        id: 'entry3',
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '门诊',
        shiftType: 'outpatient',
        date: '2026-04-01',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0].type).toBe('overlap');
    expect(result.errors[0].entryIds).toContain('entry1');
    expect(result.errors[0].entryIds).toContain('entry2');
    expect(result.errors[0].entryIds).toContain('entry3');
  });

  it('should skip entries without staffId', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '2026-04-01',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(true);
  });

  it('should skip entries without date', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: 'D001',
        staffName: '张三',
        department: '内科',
        shiftName: '白班',
        shiftType: 'day',
        date: '',
      },
    ];
    const result = validateScheduleData(entries);
    expect(result.valid).toBe(true);
  });
});