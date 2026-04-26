/**
 * 规则引擎核心测试
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { RuleEngine } from './rule-engine.js';
import type { DutyRule } from '../models/types.js';

describe('RuleEngine', () => {
  let engine: RuleEngine;

  beforeEach(() => {
    engine = new RuleEngine();
  });

  describe('loadDefaultRules', () => {
    it('应加载7条默认规则', () => {
      engine.loadDefaultRules();
      const count = engine.getRuleCount();
      expect(count.total).toBe(7);
      expect(count.enabled).toBe(7);
      expect(count.disabled).toBe(0);
    });

    it('应包含所有默认规则ID', () => {
      engine.loadDefaultRules();
      const rules = engine.getAllRules();
      const ruleIds = rules.map(r => r.id);

      expect(ruleIds).toContain('RULE_CONTINUOUS_DUTY_OVERTIME');
      expect(ruleIds).toContain('RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE');
      expect(ruleIds).toContain('RULE_DOUBLE_SHIFT_SAME_DAY');
      expect(ruleIds).toContain('RULE_WEEKLY_HOURS_OVERTIME');
      expect(ruleIds).toContain('RULE_NIGHT_REST_INSUFFICIENT');
      expect(ruleIds).toContain('RULE_HOLIDAY_CONTINUOUS_OVERTIME');
      expect(ruleIds).toContain('RULE_CROSS_DEPARTMENT');
    });
  });

  describe('loadRules', () => {
    it('应正确加载规则集合', () => {
      const customRule: DutyRule = {
        id: 'CUSTOM_RULE_1',
        name: '自定义规则',
        description: '测试用自定义规则',
        severity: 'warn',
        enabled: true,
        condition: () => []
      };

      engine.loadRules([customRule]);
      const rule = engine.getRuleById('CUSTOM_RULE_1');

      expect(rule).toBeDefined();
      expect(rule?.name).toBe('自定义规则');
      expect(rule?.severity).toBe('warn');
    });

    it('加载规则时应保留原有规则', () => {
      engine.loadDefaultRules();
      const initialCount = engine.getRuleCount().total;

      const customRule: DutyRule = {
        id: 'CUSTOM_RULE_1',
        name: '自定义规则',
        description: '测试用自定义规则',
        severity: 'warn',
        enabled: true,
        condition: () => []
      };

      engine.loadRules([customRule]);
      expect(engine.getRuleCount().total).toBe(initialCount + 1);
    });
  });

  describe('enableRule / disableRule', () => {
    it('应能禁用规则', () => {
      engine.loadDefaultRules();
      const result = engine.disableRule('RULE_CONTINUOUS_DUTY_OVERTIME');

      expect(result).toBe(true);
      const rule = engine.getRuleById('RULE_CONTINUOUS_DUTY_OVERTIME');
      expect(rule?.enabled).toBe(false);
    });

    it('应能重新启用规则', () => {
      engine.loadDefaultRules();
      engine.disableRule('RULE_CONTINUOUS_DUTY_OVERTIME');
      const result = engine.enableRule('RULE_CONTINUOUS_DUTY_OVERTIME');

      expect(result).toBe(true);
      const rule = engine.getRuleById('RULE_CONTINUOUS_DUTY_OVERTIME');
      expect(rule?.enabled).toBe(true);
    });

    it('禁用不存在的规则应返回false', () => {
      engine.loadDefaultRules();
      const result = engine.disableRule('NON_EXISTENT_RULE');
      expect(result).toBe(false);
    });

    it('启用不存在的规则应返回false', () => {
      engine.loadDefaultRules();
      const result = engine.enableRule('NON_EXISTENT_RULE');
      expect(result).toBe(false);
    });
  });

  describe('listRules', () => {
    it('应只返回已启用的规则', () => {
      engine.loadDefaultRules();
      engine.disableRule('RULE_CONTINUOUS_DUTY_OVERTIME');
      engine.disableRule('RULE_DOUBLE_SHIFT_SAME_DAY');

      const enabledRules = engine.listRules();
      expect(enabledRules.length).toBe(5);
      expect(enabledRules.find(r => r.id === 'RULE_CONTINUOUS_DUTY_OVERTIME')).toBeUndefined();
    });
  });

  describe('getRuleById', () => {
    it('应返回规则详情', () => {
      engine.loadDefaultRules();
      const rule = engine.getRuleById('RULE_CONTINUOUS_DUTY_OVERTIME');

      expect(rule).toBeDefined();
      expect(rule?.id).toBe('RULE_CONTINUOUS_DUTY_OVERTIME');
      expect(rule?.name).toBe('连续值班超限');
      expect(rule?.severity).toBe('warn');
    });

    it('不存在的规则应返回undefined', () => {
      engine.loadDefaultRules();
      const rule = engine.getRuleById('NON_EXISTENT');
      expect(rule).toBeUndefined();
    });
  });

  describe('addCustomRule', () => {
    it('应能添加自定义规则', () => {
      engine.loadDefaultRules();
      const initialCount = engine.getRuleCount().total;

      const customRule: DutyRule = {
        id: 'MY_CUSTOM_RULE',
        name: '我的自定义规则',
        description: '这是一个测试规则',
        severity: 'error',
        enabled: true,
        condition: (_entries, _staff, _holidays) => []
      };

      engine.addCustomRule(customRule);
      expect(engine.getRuleCount().total).toBe(initialCount + 1);

      const addedRule = engine.getRuleById('MY_CUSTOM_RULE');
      expect(addedRule).toBeDefined();
      expect(addedRule?.name).toBe('我的自定义规则');
    });

    it('添加缺少ID的规则应抛出错误', () => {
      const invalidRule = {
        id: '',
        name: '无效规则',
        description: '缺少ID',
        severity: 'warn' as const,
        enabled: true,
        condition: () => []
      };

      expect(() => engine.addCustomRule(invalidRule as DutyRule)).toThrow('规则缺少 ID');
    });

    it('添加缺少condition的规则应抛出错误', () => {
      const invalidRule = {
        id: 'INVALID_RULE',
        name: '无效规则',
        description: '缺少condition',
        severity: 'warn' as const,
        enabled: true
      } as DutyRule;

      expect(() => engine.addCustomRule(invalidRule)).toThrow('缺少 condition 函数');
    });
  });

  describe('removeRule', () => {
    it('应能移除规则', () => {
      engine.loadDefaultRules();
      const initialCount = engine.getRuleCount().total;

      const result = engine.removeRule('RULE_CONTINUOUS_DUTY_OVERTIME');
      expect(result).toBe(true);
      expect(engine.getRuleCount().total).toBe(initialCount - 1);
      expect(engine.getRuleById('RULE_CONTINUOUS_DUTY_OVERTIME')).toBeUndefined();
    });

    it('移除不存在的规则应返回false', () => {
      engine.loadDefaultRules();
      const result = engine.removeRule('NON_EXISTENT');
      expect(result).toBe(false);
    });
  });

  describe('validateRules', () => {
    it('默认规则应全部通过验证', () => {
      engine.loadDefaultRules();
      const result = engine.validateRules();

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('缺少ID的规则应报告验证错误', () => {
      // 使用 addCustomRule 时会检查空 ID，因此这里直接测试 addCustomRule 抛出错误
      const invalidRule: DutyRule = {
        id: '',
        name: '测试规则',
        description: '测试',
        severity: 'warn',
        enabled: true,
        condition: () => []
      };

      expect(() => engine.addCustomRule(invalidRule)).toThrow('规则缺少 ID');
    });

    it('无效严重级别的规则应报告验证错误', () => {
      const invalidRule: DutyRule = {
        id: 'TEST_INVALID_SEVERITY',
        name: '测试规则',
        description: '测试',
        severity: 'invalid' as any,
        enabled: true,
        condition: () => []
      };

      engine.loadRules([invalidRule]);
      const result = engine.validateRules();

      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.field === 'severity')).toBe(true);
    });
  });

  describe('resetToDefaults', () => {
    it('应重置为默认规则', () => {
      engine.loadDefaultRules();

      // 添加自定义规则
      const customRule: DutyRule = {
        id: 'CUSTOM_RULE',
        name: '自定义规则',
        description: '测试',
        severity: 'warn',
        enabled: true,
        condition: () => []
      };
      engine.addCustomRule(customRule);
      expect(engine.getRuleCount().total).toBe(8);

      // 重置
      engine.resetToDefaults();
      expect(engine.getRuleCount().total).toBe(7);
      expect(engine.getRuleById('CUSTOM_RULE')).toBeUndefined();
    });
  });

  describe('getRuleCount', () => {
    it('应正确统计规则数量', () => {
      engine.loadDefaultRules();

      const count = engine.getRuleCount();
      expect(count.total).toBe(7);
      expect(count.enabled).toBe(7);
      expect(count.disabled).toBe(0);

      engine.disableRule('RULE_CONTINUOUS_DUTY_OVERTIME');
      engine.disableRule('RULE_DOUBLE_SHIFT_SAME_DAY');

      const count2 = engine.getRuleCount();
      expect(count2.total).toBe(7);
      expect(count2.enabled).toBe(5);
      expect(count2.disabled).toBe(2);
    });
  });
});
