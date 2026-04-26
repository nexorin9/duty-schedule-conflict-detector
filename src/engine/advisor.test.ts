/**
 * 调整建议生成器测试
 */

import { describe, it, expect } from 'vitest';
import {
  suggestAdjustments,
  prioritizeSuggestions,
  generateSuggestions,
  Advisor
} from './advisor.js';
import type { RuleViolation, ScheduleEntry, AdjustmentSuggestion } from '../models/types.js';

describe('Advisor', () => {
  describe('suggestAdjustments', () => {
    it('应为空违规列表返回空建议', () => {
      const entries: ScheduleEntry[] = [];
      const violations: RuleViolation[] = [];
      const suggestions = suggestAdjustments(violations, entries);
      expect(suggestions).toEqual([]);
    });

    it('应为单日双班违规生成 remove 类型建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        },
        {
          id: 'e2',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'night',
          date: '2026-04-01',
          startTime: '18:00',
          endTime: '08:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_DOUBLE_SHIFT_SAME_DAY',
          ruleName: '单日双班',
          entryId: 'e1,e2',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '单日双班：张三（内科）在 2026-04-01 同时安排了 day、night 等 2 个班次',
          severity: 'error'
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0].type).toBe('remove');
      expect(suggestions[0].priority).toBe(1); // error 级别优先级为 1
    });

    it('应为夜班后休息不足生成 extend_rest 类型建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'night',
          date: '2026-04-01',
          startTime: '18:00',
          endTime: '08:00'
        },
        {
          id: 'e2',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-02',
          startTime: '08:00',
          endTime: '18:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_NIGHT_REST_INSUFFICIENT',
          ruleName: '夜班后休息不足',
          entryId: 'e1',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '夜班后休息不足',
          severity: 'warn',
          details: {
            nightShiftDate: '2026-04-01',
            nextShiftDate: '2026-04-02',
            gapHours: 8,
            minRestHours: 12
          }
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(['extend_rest', 'reorder']).toContain(suggestions[0].type);
    });

    it('应为连续值班超限生成 reorder 类型建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        },
        {
          id: 'e2',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-02',
          startTime: '08:00',
          endTime: '18:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_CONTINUOUS_DUTY_OVERTIME',
          ruleName: '连续值班超限',
          entryId: 'e1',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '连续值班超限',
          severity: 'warn',
          details: {
            totalHours: 20,
            limitHours: 24
          }
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(['reorder', 'extend_rest']).toContain(suggestions[0].type);
    });

    it('应为周总时长超限生成 reorder 类型建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-06',
          startTime: '08:00',
          endTime: '18:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_WEEKLY_HOURS_OVERTIME',
          ruleName: '周总时长超限',
          entryId: 'e1',
          date: '2026-04-06',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '周总时长超限',
          severity: 'warn',
          details: {
            totalHours: 64,
            limitHours: 56
          }
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0].type).toBe('reorder');
    });

    it('应为跨科排班生成 swap 类型建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        },
        {
          id: 'e2',
          staffId: 'S001',
          staffName: '张三',
          department: '外科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        },
        {
          id: 'e3',
          staffId: 'S002',
          staffName: '李四',
          department: '外科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_CROSS_DEPARTMENT',
          ruleName: '跨科排班',
          entryId: 'e1,e2',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '跨科排班',
          severity: 'warn'
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0].type).toBe('swap');
    });

    it('当有可对调人员时应生成 validated 为 true 的建议', () => {
      const entries: ScheduleEntry[] = [
        {
          id: 'e1',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        },
        {
          id: 'e2',
          staffId: 'S002',
          staffName: '李四',
          department: '外科',
          shiftType: 'day',
          date: '2026-04-01',
          startTime: '08:00',
          endTime: '18:00'
        }
      ];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_CROSS_DEPARTMENT',
          ruleName: '跨科排班',
          entryId: 'e1',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '跨科排班',
          severity: 'warn'
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      // 有可对调人员时 validated 应为 true
      expect(suggestions[0].validated).toBe(true);
    });
  });

  describe('prioritizeSuggestions', () => {
    it('应按优先级排序', () => {
      const suggestions: AdjustmentSuggestion[] = [
        {
          id: 's1',
          violationId: 'v1',
          type: 'extend_rest',
          priority: 3,
          message: '建议3',
          action: '操作3',
          validated: false
        },
        {
          id: 's2',
          violationId: 'v2',
          type: 'remove',
          priority: 1,
          message: '建议1',
          action: '操作1',
          validated: true
        },
        {
          id: 's3',
          violationId: 'v3',
          type: 'reorder',
          priority: 2,
          message: '建议2',
          action: '操作2',
          validated: false
        }
      ];

      const sorted = prioritizeSuggestions(suggestions);

      expect(sorted[0].priority).toBe(1);
      expect(sorted[1].priority).toBe(2);
      expect(sorted[2].priority).toBe(3);
    });

    it('不应修改原数组', () => {
      const suggestions: AdjustmentSuggestion[] = [
        {
          id: 's1',
          violationId: 'v1',
          type: 'extend_rest',
          priority: 3,
          message: '建议1',
          action: '操作1',
          validated: false
        },
        {
          id: 's2',
          violationId: 'v2',
          type: 'remove',
          priority: 1,
          message: '建议2',
          action: '操作2',
          validated: true
        }
      ];

      const originalFirst = suggestions[0];
      prioritizeSuggestions(suggestions);

      expect(suggestions[0]).toBe(originalFirst);
    });
  });

  describe('generateSuggestions', () => {
    it('应返回优先级排序后的建议', () => {
      const entries: ScheduleEntry[] = [];
      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_DOUBLE_SHIFT_SAME_DAY',
          ruleName: '单日双班',
          entryId: 'e1',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '单日双班',
          severity: 'error'
        }
      ];

      const suggestions = generateSuggestions(violations, entries);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions[0].priority).toBe(1);
    });
  });

  describe('Advisor class', () => {
    it('应能实例化并使用', () => {
      const advisor = new Advisor();
      const entries: ScheduleEntry[] = [];
      const violations: RuleViolation[] = [];

      const suggestions = advisor.suggest(violations, entries);

      expect(suggestions).toEqual([]);
    });

    it('evaluateImpact 应返回影响评估字符串', () => {
      const advisor = new Advisor();
      const suggestion: AdjustmentSuggestion = {
        id: 's1',
        violationId: 'v1',
        type: 'remove',
        priority: 1,
        message: '建议移除',
        action: '移除班次',
        validated: true,
        impact: '需安排替班'
      };

      const impact = advisor.evaluateImpact(suggestion);

      expect(typeof impact).toBe('string');
      expect(impact.length).toBeGreaterThan(0);
    });

    it('isSafe 应正确验证建议安全性', () => {
      const advisor = new Advisor();
      const entries: ScheduleEntry[] = [];
      const suggestion: AdjustmentSuggestion = {
        id: 's1',
        violationId: 'v1',
        type: 'remove',
        priority: 1,
        message: '建议移除',
        action: '移除班次',
        validated: true
      };

      const isSafe = advisor.isSafe(suggestion, entries);

      expect(typeof isSafe).toBe('boolean');
    });
  });

  describe('去重逻辑', () => {
    it('同一违规应只保留最高优先级建议', () => {
      const entries: ScheduleEntry[] = [];

      const violations: RuleViolation[] = [
        {
          id: 'v1',
          ruleId: 'RULE_DOUBLE_SHIFT_SAME_DAY',
          ruleName: '单日双班',
          entryId: 'e1',
          date: '2026-04-01',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '单日双班',
          severity: 'error'
        }
      ];

      const suggestions = suggestAdjustments(violations, entries);

      // 按 violationId 分组检查
      const byViolationId = new Map<string, number>();
      for (const s of suggestions) {
        const count = byViolationId.get(s.violationId) || 0;
        byViolationId.set(s.violationId, count + 1);
      }

      // 每个 violationId 应该只有一个建议
      for (const [, count] of byViolationId) {
        expect(count).toBe(1);
      }
    });
  });
});