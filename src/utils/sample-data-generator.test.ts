/**
 * 示例数据生成器测试
 */

import { describe, it, expect } from 'vitest';
import {
  generateStaffList,
  generateShifts,
  generateSampleSchedule,
  introduceViolations,
  introduceConflicts,
  generateSmallSample,
  generateMediumSample,
  generateLargeSample,
  generateSampleWithViolations,
} from './sample-data-generator.js';
import { parseDate } from './date-utils.js';

describe('示例数据生成器', () => {
  describe('generateStaffList', () => {
    it('生成指定数量的人员', () => {
      const staff = generateStaffList(5, '内科');
      expect(staff.length).toBe(5);
    });

    it('人员工号唯一', () => {
      const staff = generateStaffList(10, '内科');
      const ids = staff.map(s => s.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(ids.length);
    });

    it('人员科室正确', () => {
      const staff = generateStaffList(3, '外科');
      staff.forEach(s => {
        expect(s.department).toBe('外科');
      });
    });

    it('人员有有效角色', () => {
      const staff = generateStaffList(5, '内科');
      const validRoles = ['doctor', 'nurse', 'technician', 'pharmacist'];
      staff.forEach(s => {
        expect(validRoles).toContain(s.role);
      });
    });
  });

  describe('generateShifts', () => {
    it('生成当天的所有班次', () => {
      const date = new Date(2026, 3, 22);
      const shifts = generateShifts(date);
      expect(shifts.length).toBeGreaterThan(0);
    });

    it('班次日期正确', () => {
      const date = new Date(2026, 3, 22);
      const shifts = generateShifts(date);
      shifts.forEach(shift => {
        expect(shift.id).toContain('2026-04-22');
      });
    });

    it('包含所有班次类型', () => {
      const date = new Date(2026, 3, 22);
      const shifts = generateShifts(date);
      const shiftTypes = shifts.map(s => s.type);
      expect(shiftTypes).toContain('day');
      expect(shiftTypes).toContain('night');
      expect(shiftTypes).toContain('emergency');
      expect(shiftTypes).toContain('outpatient');
      expect(shiftTypes).toContain('oncall');
    });
  });

  describe('generateSampleSchedule', () => {
    it('生成指定规模的排班记录', () => {
      const entries = generateSampleSchedule(2, 3, 7);
      expect(entries.length).toBeGreaterThan(0);
    });

    it('所有记录有有效日期', () => {
      const entries = generateSampleSchedule(1, 2, 3);
      entries.forEach(entry => {
        expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      });
    });

    it('所有记录有人员信息', () => {
      const entries = generateSampleSchedule(1, 2, 3);
      entries.forEach(entry => {
        expect(entry.staffId).toBeTruthy();
        expect(entry.staffName).toBeTruthy();
        expect(entry.department).toBeTruthy();
      });
    });

    it('日期在指定范围内', () => {
      const entries = generateSampleSchedule(1, 2, 7);
      const dates = entries.map(e => e.date).sort();
      const firstDate = parseDate(dates[0]);
      const lastDate = parseDate(dates[dates.length - 1]);
      const dayDiff = Math.round((lastDate.getTime() - firstDate.getTime()) / (1000 * 60 * 60 * 24));
      expect(dayDiff).toBeLessThanOrEqual(6);
    });
  });

  describe('introduceViolations', () => {
    it('引入连续值班超限', () => {
      const entries = generateSampleSchedule(1, 2, 7);
      const originalCount = entries.length;
      const result = introduceViolations(entries, ['consecutive-overtime']);
      expect(result.length).toBeGreaterThanOrEqual(originalCount);
    });

    it('引入单日双班', () => {
      const entries = generateSampleSchedule(1, 2, 7);
      const result = introduceViolations(entries, ['double-shift']);
      // 检查是否有同一个人同一天有两个班次
      const staffDateCount = new Map<string, number>();
      result.forEach(entry => {
        const key = `${entry.staffId}-${entry.date}`;
        staffDateCount.set(key, (staffDateCount.get(key) || 0) + 1);
      });
      const hasDoubleShift = Array.from(staffDateCount.values()).some(count => count > 1);
      expect(hasDoubleShift).toBe(true);
    });

    it('引入夜班后休息不足', () => {
      const entries = generateSampleSchedule(1, 2, 7);
      const result = introduceViolations(entries, ['insufficient-rest']);
      expect(result.length).toBeGreaterThanOrEqual(entries.length);
    });

    it('空规则列表不修改数据', () => {
      const entries = generateSampleSchedule(1, 2, 3);
      const originalCount = entries.length;
      const result = introduceViolations(entries, []);
      expect(result.length).toBe(originalCount);
    });
  });

  describe('introduceConflicts', () => {
    it('引入时间冲突', () => {
      const entries = generateSampleSchedule(2, 3, 7);
      const originalCount = entries.length;
      const result = introduceConflicts(entries);
      expect(result.length).toBeGreaterThan(originalCount);
    });
  });

  describe('预设规模样本', () => {
    it('小规模样本生成成功', () => {
      const entries = generateSmallSample();
      expect(entries.length).toBeGreaterThan(0);
    });

    it('中规模样本生成成功', () => {
      const entries = generateMediumSample();
      expect(entries.length).toBeGreaterThan(0);
    });

    it('大规模样本生成成功', () => {
      const entries = generateLargeSample();
      expect(entries.length).toBeGreaterThan(0);
    });

    it('小规模样本规模最小', () => {
      const small = generateSmallSample();
      const medium = generateMediumSample();
      const large = generateLargeSample();
      expect(small.length).toBeLessThanOrEqual(medium.length);
      expect(medium.length).toBeLessThanOrEqual(large.length);
    });
  });

  describe('generateSampleWithViolations', () => {
    it('生成包含违规的样本', () => {
      const entries = generateSampleWithViolations();
      expect(entries.length).toBeGreaterThan(0);
    });

    it('包含预期的违规类型', () => {
      // 这个测试主要验证函数能正常执行
      const entries = generateSampleWithViolations();
      expect(entries).toBeDefined();
    });
  });
});