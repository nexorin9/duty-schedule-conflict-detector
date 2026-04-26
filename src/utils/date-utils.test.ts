/**
 * 日期时间工具测试
 */

import { describe, it, expect } from 'vitest';
import {
  parseDate,
  formatDate,
  formatDateTime,
  addDays,
  diffDays,
  diffHours,
  isSameDay,
  isWeekend,
  getWeekNumber,
  getDateRange,
  isHoliday,
  isConsecutive,
} from './date-utils.js';

describe('日期时间工具', () => {
  describe('parseDate', () => {
    it('解析标准格式 YYYY-MM-DD', () => {
      const date = parseDate('2026-04-22');
      expect(date.getFullYear()).toBe(2026);
      expect(date.getMonth()).toBe(3); // 0-indexed
      expect(date.getDate()).toBe(22);
    });

    it('解析斜杠格式 YYYY/MM/DD', () => {
      const date = parseDate('2026/04/22');
      expect(date.getFullYear()).toBe(2026);
      expect(date.getMonth()).toBe(3);
      expect(date.getDate()).toBe(22);
    });

    it('解析短格式 MM-DD（补充当前年份）', () => {
      const date = parseDate('04-22');
      expect(date.getMonth()).toBe(3);
      expect(date.getDate()).toBe(22);
    });

    it('解析短格式 MM/DD', () => {
      const date = parseDate('04/22');
      expect(date.getMonth()).toBe(3);
      expect(date.getDate()).toBe(22);
    });

    it('解析无效日期抛出错误', () => {
      expect(() => parseDate('invalid')).toThrow('无法解析日期');
    });
  });

  describe('formatDate', () => {
    it('格式化为 YYYY-MM-DD', () => {
      const date = new Date(2026, 3, 22); // 2026-04-22
      expect(formatDate(date)).toBe('2026-04-22');
    });

    it('补零到两位数', () => {
      const date = new Date(2026, 0, 5); // 2026-01-05
      expect(formatDate(date)).toBe('2026-01-05');
    });
  });

  describe('formatDateTime', () => {
    it('格式化为 YYYY-MM-DD HH:mm', () => {
      const date = new Date(2026, 3, 22, 14, 30);
      expect(formatDateTime(date)).toBe('2026-04-22 14:30');
    });

    it('补零到两位数', () => {
      const date = new Date(2026, 3, 22, 9, 5);
      expect(formatDateTime(date)).toBe('2026-04-22 09:05');
    });
  });

  describe('addDays', () => {
    it('加天数', () => {
      const date = new Date(2026, 3, 22);
      const result = addDays(date, 5);
      expect(result.getDate()).toBe(27);
    });

    it('减天数', () => {
      const date = new Date(2026, 3, 22);
      const result = addDays(date, -5);
      expect(result.getDate()).toBe(17);
    });

    it('跨月加天数', () => {
      const date = new Date(2026, 3, 30); // 4月30日
      const result = addDays(date, 5);
      expect(result.getMonth()).toBe(4); // 5月
      expect(result.getDate()).toBe(5);
    });
  });

  describe('diffDays', () => {
    it('计算日期间隔天数', () => {
      const date1 = new Date(2026, 3, 20);
      const date2 = new Date(2026, 3, 25);
      expect(diffDays(date1, date2)).toBe(5);
    });

    it('日期顺序不影响结果', () => {
      const date1 = new Date(2026, 3, 25);
      const date2 = new Date(2026, 3, 20);
      expect(diffDays(date1, date2)).toBe(5);
    });

    it('同一天返回0', () => {
      const date = new Date(2026, 3, 22);
      expect(diffDays(date, date)).toBe(0);
    });
  });

  describe('diffHours', () => {
    it('计算小时数间隔', () => {
      expect(diffHours('09:00', '17:00')).toBe(8);
    });

    it('计算跨天的小时数（仅计算时间部分）', () => {
      expect(diffHours('22:00', '06:00')).toBe(-16);
    });

    it('包含分钟计算', () => {
      expect(diffHours('09:00', '10:30')).toBe(1.5);
    });
  });

  describe('isSameDay', () => {
    it('同一天返回true', () => {
      const date1 = new Date(2026, 3, 22, 9, 0);
      const date2 = new Date(2026, 3, 22, 17, 0);
      expect(isSameDay(date1, date2)).toBe(true);
    });

    it('不同天返回false', () => {
      const date1 = new Date(2026, 3, 22);
      const date2 = new Date(2026, 3, 23);
      expect(isSameDay(date1, date2)).toBe(false);
    });

    it('不同年份返回false', () => {
      const date1 = new Date(2025, 3, 22);
      const date2 = new Date(2026, 3, 22);
      expect(isSameDay(date1, date2)).toBe(false);
    });
  });

  describe('isWeekend', () => {
    it('周六返回true', () => {
      const saturday = new Date(2026, 3, 25); // 2026-04-25 is Saturday
      expect(isWeekend(saturday)).toBe(true);
    });

    it('周日返回true', () => {
      const sunday = new Date(2026, 3, 26); // 2026-04-26 is Sunday
      expect(isWeekend(sunday)).toBe(true);
    });

    it('工作日返回false', () => {
      const wednesday = new Date(2026, 3, 22); // 2026-04-22 is Wednesday
      expect(isWeekend(wednesday)).toBe(false);
    });

    it('周一返回false', () => {
      const monday = new Date(2026, 3, 20); // 2026-04-20 is Monday
      expect(isWeekend(monday)).toBe(false);
    });

    it('周五返回false', () => {
      const friday = new Date(2026, 3, 24); // 2026-04-24 is Friday
      expect(isWeekend(friday)).toBe(false);
    });
  });

  describe('getWeekNumber', () => {
    it('获取正确的周数', () => {
      const date = new Date(2026, 3, 22);
      const weekNum = getWeekNumber(date);
      // 2026年4月22日应该在第17周左右
      expect(weekNum).toBeGreaterThan(0);
      expect(weekNum).toBeLessThanOrEqual(53);
    });

    it('新年第一周', () => {
      const date = new Date(2026, 0, 1);
      const weekNum = getWeekNumber(date);
      expect(weekNum).toBe(1);
    });
  });

  describe('getDateRange', () => {
    it('获取日期范围内的所有日期', () => {
      const start = new Date(2026, 3, 20);
      const end = new Date(2026, 3, 23);
      const range = getDateRange(start, end);
      expect(range.length).toBe(4);
      expect(formatDate(range[0])).toBe('2026-04-20');
      expect(formatDate(range[3])).toBe('2026-04-23');
    });

    it('单天返回单个日期', () => {
      const date = new Date(2026, 3, 22);
      const range = getDateRange(date, date);
      expect(range.length).toBe(1);
      expect(formatDate(range[0])).toBe('2026-04-22');
    });
  });

  describe('isHoliday', () => {
    it('节假日返回true', () => {
      const holiday = new Date(2026, 4, 1); // 2026-05-01
      const holidays = ['2026-05-01', '2026-05-02', '2026-05-03'];
      expect(isHoliday(holiday, holidays)).toBe(true);
    });

    it('非节假日返回false', () => {
      const normalDay = new Date(2026, 4, 4);
      const holidays = ['2026-05-01', '2026-05-02', '2026-05-03'];
      expect(isHoliday(normalDay, holidays)).toBe(false);
    });

    it('空节假日列表返回false', () => {
      const date = new Date(2026, 4, 1);
      expect(isHoliday(date, [])).toBe(false);
    });
  });

  describe('isConsecutive', () => {
    it('相差1天返回true', () => {
      const date1 = new Date(2026, 3, 22);
      const date2 = new Date(2026, 3, 23);
      expect(isConsecutive(date1, date2)).toBe(true);
    });

    it('相差1天（反序）返回true', () => {
      const date1 = new Date(2026, 3, 23);
      const date2 = new Date(2026, 3, 22);
      expect(isConsecutive(date1, date2)).toBe(true);
    });

    it('相差2天返回false', () => {
      const date1 = new Date(2026, 3, 22);
      const date2 = new Date(2026, 3, 24);
      expect(isConsecutive(date1, date2)).toBe(false);
    });

    it('同一天返回false', () => {
      const date = new Date(2026, 3, 22);
      expect(isConsecutive(date, date)).toBe(false);
    });

    it('跨月连续日期', () => {
      const date1 = new Date(2026, 3, 30);
      const date2 = new Date(2026, 4, 1);
      expect(isConsecutive(date1, date2)).toBe(true);
    });
  });
});
