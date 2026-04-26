/**
 * 控制台报告生成器测试
 */

import { describe, it, expect } from 'vitest';
import type { ConflictReport, RuleViolation, AdjustmentSuggestion } from '../models/types.js';
import { printConsoleReport, ConsoleReporter } from './console-reporter.js';

describe('ConsoleReporter', () => {
  const mockViolations: RuleViolation[] = [
    {
      id: 'v1',
      ruleId: 'RULE_CONTINUOUS_DUTY_OVERTIME',
      ruleName: '连续值班超限',
      entryId: 'e1',
      date: '2026-04-15',
      staffId: 'S001',
      staffName: '张三',
      department: '内科',
      message: '连续值班超过24小时',
      severity: 'error',
      details: { totalHours: 26 }
    },
    {
      id: 'v2',
      ruleId: 'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE',
      ruleName: '急诊-门诊相连',
      entryId: 'e2',
      date: '2026-04-16',
      staffId: 'S001',
      staffName: '张三',
      department: '内科',
      message: '急诊班后8小时内接门诊班',
      severity: 'warn'
    }
  ];

  const mockSuggestions: AdjustmentSuggestion[] = [
    {
      id: 's1',
      violationId: 'v1',
      type: 'reorder',
      priority: 1,
      message: '建议将张三在2026-04-15的班次缩短',
      action: '将其中一个班次缩短或将白班调整为半班',
      validated: false,
      impact: '需评估缩短班次对工作的影响'
    }
  ];

  const mockReport: ConflictReport = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    startDate: '2026-04-01',
    endDate: '2026-04-30',
    violations: mockViolations,
    summary: {
      total: 2,
      bySeverity: { error: 1, warn: 1, info: 0 },
      byRule: {
        'RULE_CONTINUOUS_DUTY_OVERTIME': 1,
        'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE': 1
      },
      byDepartment: { '内科': 2 },
      byStaff: { 'S001': 2 },
      byMonth: { '2026-04': 2 }
    },
    totalEntries: 50,
    totalStaff: 10,
    totalDepartments: 5
  };

  describe('printReport', () => {
    it('should not throw when printing a valid report', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printReport(mockReport, mockSuggestions)).not.toThrow();
    });
  });

  describe('printConsoleReport', () => {
    it('should not throw when printing a valid report', () => {
      expect(() => printConsoleReport(mockReport, mockSuggestions)).not.toThrow();
    });

    it('should handle empty violations', () => {
      const emptyReport = { ...mockReport, violations: [], summary: { ...mockReport.summary, total: 0, bySeverity: { error: 0, warn: 0, info: 0 }, byRule: {}, byDepartment: {}, byStaff: {}, byMonth: {} } };
      expect(() => printConsoleReport(emptyReport, [])).not.toThrow();
    });

    it('should handle empty suggestions', () => {
      expect(() => printConsoleReport(mockReport, [])).not.toThrow();
    });
  });

  describe('printSummary', () => {
    it('should not throw when printing summary', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printSummary(mockReport)).not.toThrow();
    });
  });

  describe('printViolationsTable', () => {
    it('should not throw when printing violations table', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printViolationsTable(mockViolations)).not.toThrow();
    });

    it('should handle empty violations array', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printViolationsTable([])).not.toThrow();
    });
  });

  describe('printGroupedByStaff', () => {
    it('should not throw when printing grouped by staff', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printGroupedByStaff(mockViolations)).not.toThrow();
    });

    it('should handle empty violations array', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printGroupedByStaff([])).not.toThrow();
    });
  });

  describe('printGroupedByRule', () => {
    it('should not throw when printing grouped by rule', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printGroupedByRule(mockViolations)).not.toThrow();
    });

    it('should handle empty violations array', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printGroupedByRule([])).not.toThrow();
    });
  });

  describe('printSuggestions', () => {
    it('should not throw when printing suggestions', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printSuggestions(mockSuggestions)).not.toThrow();
    });

    it('should handle empty suggestions array', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printSuggestions([])).not.toThrow();
    });
  });

  describe('helper methods', () => {
    it('should not throw for printWarning', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printWarning('test warning')).not.toThrow();
    });

    it('should not throw for printError', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printError('test error')).not.toThrow();
    });

    it('should not throw for printSuccess', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printSuccess('test success')).not.toThrow();
    });

    it('should not throw for printInfo', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printInfo('test info')).not.toThrow();
    });

    it('should not throw for printSeparator', () => {
      const reporter = new ConsoleReporter();
      expect(() => reporter.printSeparator()).not.toThrow();
    });
  });
});
