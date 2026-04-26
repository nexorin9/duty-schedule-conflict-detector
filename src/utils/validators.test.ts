/**
 * 数据验证工具测试
 */

import { describe, it, expect } from 'vitest';
import {
  validateStaffId,
  validateDateRange,
  validateShiftOverlap,
  validateDepartmentConsistency,
  validateShiftTime,
  validateNoOrphanEntries,
  validateAll,
  formatValidationResults,
  getValidationStats,
  ValidationResult,
} from './validators.js';
import type { ScheduleEntry, Shift } from '../models/types.js';

describe('validateStaffId', () => {
  it('应通过有效的纯数字工号', () => {
    const result = validateStaffId('123456');
    expect(result.passed).toBe(true);
    expect(result.field).toBe('staffId');
  });

  it('应通过有效的字母数字工号', () => {
    const result = validateStaffId('A12345');
    expect(result.passed).toBe(true);
  });

  it('应拒绝空工号', () => {
    const result = validateStaffId('');
    expect(result.passed).toBe(false);
    expect(result.message).toContain('不能为空');
  });

  it('应拒绝超长工号', () => {
    const result = validateStaffId('123456789012345678');
    expect(result.passed).toBe(false);
    expect(result.severity).toBe('warn');
  });

  it('应处理带空格的工号', () => {
    const result = validateStaffId('  12345  ');
    expect(result.passed).toBe(true);
  });
});

describe('validateDateRange', () => {
  it('应通过正常的日期范围', () => {
    const dates = ['2026-04-01', '2026-04-02', '2026-04-03'];
    const results = validateDateRange(dates);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(true);
  });

  it('应拒绝空日期列表', () => {
    const results = validateDateRange([]);
    expect(results[0].passed).toBe(false);
    expect(results[0].message).toContain('为空');
  });

  it('应标记过大的日期间隔', () => {
    const dates = ['2026-01-01', '2026-04-01'];
    const results = validateDateRange(dates);
    const hasWarning = results.some(r => !r.passed && r.message.includes('断档'));
    expect(hasWarning).toBe(true);
  });

  it('应拒绝无效日期格式', () => {
    const dates = ['2026-04-01', 'invalid-date'];
    const results = validateDateRange(dates);
    const hasError = results.some(r => !r.passed && r.message.includes('无效'));
    expect(hasError).toBe(true);
  });
});

describe('validateShiftOverlap', () => {
  it('应检测到重叠的班次', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        startTime: '08:00',
        endTime: '12:00',
        shiftName: '上午班',
      },
      {
        staffId: '001',
        date: '2026-04-01',
        startTime: '11:00',
        endTime: '17:00',
        shiftName: '下午班',
      },
    ];
    const results = validateShiftOverlap(entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(false);
    expect(results[0].message).toContain('重叠');
  });

  it('应允许不重叠的班次', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        startTime: '08:00',
        endTime: '12:00',
        shiftName: '上午班',
      },
      {
        staffId: '001',
        date: '2026-04-01',
        startTime: '14:00',
        endTime: '18:00',
        shiftName: '下午班',
      },
    ];
    const results = validateShiftOverlap(entries);
    expect(results.length).toBe(0);
  });

  it('应处理跨天班次', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        startTime: '22:00',
        endTime: '06:00',
        shiftName: '夜班',
      },
    ];
    const results = validateShiftOverlap(entries);
    expect(results.length).toBe(0);
  });

  it('应处理空列表', () => {
    const results = validateShiftOverlap([]);
    expect(results.length).toBe(0);
  });
});

describe('validateDepartmentConsistency', () => {
  it('应检测到同一人员不同科室', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        department: '内科',
        shiftName: '白班',
      },
      {
        staffId: '001',
        date: '2026-04-02',
        department: '外科',
        shiftName: '白班',
      },
    ];
    const results = validateDepartmentConsistency(entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(false);
    expect(results[0].message).toContain('不同科室');
  });

  it('应允许同一科室', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        department: '内科',
        shiftName: '白班',
      },
      {
        staffId: '001',
        date: '2026-04-02',
        department: '内科',
        shiftName: '白班',
      },
    ];
    const results = validateDepartmentConsistency(entries);
    expect(results.length).toBe(0);
  });

  it('应处理缺失科室信息', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        department: '内科',
        shiftName: '白班',
      },
      {
        staffId: '001',
        date: '2026-04-02',
        shiftName: '白班',
      },
    ];
    const results = validateDepartmentConsistency(entries);
    expect(results.length).toBeGreaterThan(0);
  });
});

describe('validateShiftTime', () => {
  it('应通过正常的班次时间', () => {
    const shift: Shift = {
      id: '1',
      name: '白班',
      startTime: '08:00',
      endTime: '17:00',
      type: 'day',
    };
    const result = validateShiftTime(shift);
    expect(result.passed).toBe(true);
  });

  it('应允许跨天班次', () => {
    const shift: Shift = {
      id: '1',
      name: '夜班',
      startTime: '22:00',
      endTime: '06:00',
      type: 'night',
    };
    const result = validateShiftTime(shift);
    expect(result.passed).toBe(true);
  });

  it('应拒绝缺少时间的班次', () => {
    const shift: Shift = {
      id: '1',
      name: '白班',
      startTime: '',
      endTime: '17:00',
      type: 'day',
    };
    const result = validateShiftTime(shift);
    expect(result.passed).toBe(false);
  });

  it('应拒绝无效时间格式', () => {
    const shift: Shift = {
      id: '1',
      name: '白班',
      startTime: '25:00',
      endTime: '17:00',
      type: 'day',
    };
    const result = validateShiftTime(shift);
    expect(result.passed).toBe(false);
  });

  it('应拒绝开始时间等于结束时间', () => {
    const shift: Shift = {
      id: '1',
      name: '白班',
      startTime: '08:00',
      endTime: '08:00',
      type: 'day',
    };
    const result = validateShiftTime(shift);
    expect(result.passed).toBe(false);
  });
});

describe('validateNoOrphanEntries', () => {
  it('应检测到缺失人员ID的记录', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '',
        date: '2026-04-01',
        shiftName: '白班',
      },
    ];
    const results = validateNoOrphanEntries(entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(false);
  });

  it('应检测到缺失日期的记录', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '',
        shiftName: '白班',
      },
    ];
    const results = validateNoOrphanEntries(entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(false);
  });

  it('应检测到缺失班次信息的记录', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
      },
    ];
    const results = validateNoOrphanEntries(entries);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].passed).toBe(false);
  });

  it('应通过完整记录', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        shiftName: '白班',
        shiftType: 'day',
      },
    ];
    const results = validateNoOrphanEntries(entries);
    expect(results.length).toBe(0);
  });
});

describe('validateAll', () => {
  it('应运行所有验证', () => {
    const entries: ScheduleEntry[] = [
      {
        staffId: '001',
        date: '2026-04-01',
        shiftName: '白班',
        department: '内科',
        startTime: '08:00',
        endTime: '17:00',
      },
    ];
    const results = validateAll(entries);
    expect(results.length).toBeGreaterThan(0);
  });

  it('应拒绝空记录列表', () => {
    const results = validateAll([]);
    expect(results.length).toBe(1);
    expect(results[0].message).toContain('为空');
  });
});

describe('formatValidationResults', () => {
  it('应格式化验证结果', () => {
    const results = [
      new ValidationResult(false, 'staffId', '工号为空', 'error'),
      new ValidationResult(false, 'dateRange', '日期格式错误', 'warn'),
      new ValidationResult(true, 'shiftTime', '时间正确', 'info'),
    ];
    const formatted = formatValidationResults(results);
    expect(formatted).toContain('数据验证报告');
    expect(formatted).toContain('错误');
    expect(formatted).toContain('警告');
    expect(formatted).toContain('工号为空');
    expect(formatted).toContain('日期格式错误');
  });

  it('应处理空结果', () => {
    const formatted = formatValidationResults([]);
    expect(formatted).toContain('验证通过');
  });
});

describe('getValidationStats', () => {
  it('应正确统计验证结果', () => {
    const results = [
      new ValidationResult(false, 'field1', 'msg', 'error'),
      new ValidationResult(false, 'field2', 'msg', 'error'),
      new ValidationResult(false, 'field3', 'msg', 'warn'),
      new ValidationResult(true, 'field4', 'msg', 'info'),
    ];
    const stats = getValidationStats(results);
    expect(stats.total).toBe(4);
    expect(stats.errors).toBe(2);
    expect(stats.warnings).toBe(1);
    expect(stats.infos).toBe(1);
    expect(stats.passed).toBe(1);
  });

  it('应处理空列表', () => {
    const stats = getValidationStats([]);
    expect(stats.total).toBe(0);
    expect(stats.errors).toBe(0);
  });
});
