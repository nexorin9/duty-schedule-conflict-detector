/**
 * JSON 报告导出器测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { JsonReporter, generateJsonReport, saveJsonReport } from './json-reporter.js';
import type { ConflictReport, RuleViolation, AdjustmentSuggestion, ViolationSummary } from '../models/types.js';
import { unlinkSync, existsSync } from 'fs';
import path from 'path';

describe('JsonReporter', () => {
  let reporter: JsonReporter;
  let mockReport: ConflictReport;
  let mockSuggestions: AdjustmentSuggestion[];

  beforeEach(() => {
    reporter = new JsonReporter();

    const summary: ViolationSummary = {
      total: 3,
      bySeverity: { error: 1, warn: 2, info: 0 },
      byRule: { 'rule-1': 2, 'rule-2': 1 },
      byDepartment: { '内科': 2, '外科': 1 },
      byStaff: { 'S001': 1, 'S002': 2 },
      byMonth: { '2026-04': 3 }
    };

    mockReport = {
      version: '1.0.0',
      generatedAt: '2026-04-22T10:00:00.000Z',
      startDate: '2026-04-01',
      endDate: '2026-04-30',
      violations: [
        {
          id: 'V001',
          ruleId: 'rule-1',
          ruleName: '连续值班超限',
          entryId: 'E001',
          date: '2026-04-15',
          staffId: 'S001',
          staffName: '张三',
          department: '内科',
          message: '连续值班超过24小时',
          severity: 'error',
          details: { shiftType: 'night' },
          suggestion: '建议安排休息'
        },
        {
          id: 'V002',
          ruleId: 'rule-1',
          ruleName: '连续值班超限',
          entryId: 'E002',
          date: '2026-04-16',
          staffId: 'S002',
          staffName: '李四',
          department: '内科',
          message: '连续值班超过24小时',
          severity: 'warn',
          details: { shiftType: 'night' }
        },
        {
          id: 'V003',
          ruleId: 'rule-2',
          ruleName: '急诊-门诊相连',
          entryId: 'E003',
          date: '2026-04-17',
          staffId: 'S003',
          staffName: '王五',
          department: '外科',
          message: '急诊班后8小时内接门诊班',
          severity: 'warn',
          details: { shiftType: 'emergency' }
        }
      ],
      summary,
      totalEntries: 100,
      totalStaff: 20,
      totalDepartments: 5
    };

    mockSuggestions = [
      {
        id: 'S001',
        violationId: 'V001',
        type: 'swap',
        priority: 1,
        message: '建议与同时段其他科室人员对调班次',
        action: '将张三的夜班与李四的白班对调',
        impact: '可解决连续值班问题',
        validated: true
      },
      {
        id: 'S002',
        violationId: 'V002',
        type: 'extend_rest',
        priority: 2,
        message: '建议延长休息时间',
        action: '在4月16日之后安排2天休息',
        impact: '符合劳动法规',
        validated: true
      }
    ];
  });

  describe('serializeViolation', () => {
    it('should serialize violation correctly', () => {
      const violation = mockReport.violations[0];
      const serialized = reporter.serializeViolation(violation) as Record<string, unknown>;

      expect(serialized.id).toBe('V001');
      expect(serialized.ruleId).toBe('rule-1');
      expect(serialized.ruleName).toBe('连续值班超限');
      expect(serialized.entryId).toBe('E001');
      expect(serialized.date).toBe('2026-04-15');
      expect(serialized.staffId).toBe('S001');
      expect(serialized.staffName).toBe('张三');
      expect(serialized.department).toBe('内科');
      expect(serialized.message).toBe('连续值班超过24小时');
      expect(serialized.severity).toBe('error');
      expect(serialized.details).toEqual({ shiftType: 'night' });
      expect(serialized.suggestion).toBe('建议安排休息');
    });

    it('should handle null optional fields', () => {
      const violation: RuleViolation = {
        ruleId: 'rule-1',
        ruleName: '测试规则',
        entryId: 'E001',
        date: '2026-04-15',
        staffId: 'S001',
        message: '测试消息',
        severity: 'warn'
      };
      const serialized = reporter.serializeViolation(violation) as Record<string, unknown>;

      expect(serialized.id).toBeNull();
      expect(serialized.staffName).toBeNull();
      expect(serialized.department).toBeNull();
      expect(serialized.details).toBeNull();
      expect(serialized.suggestion).toBeNull();
    });
  });

  describe('serializeSummary', () => {
    it('should serialize summary correctly', () => {
      const serialized = reporter.serializeSummary(mockReport.summary) as Record<string, unknown>;
      const bySeverity = serialized.bySeverity as Record<string, number>;

      expect(serialized.total).toBe(3);
      expect(bySeverity.error).toBe(1);
      expect(bySeverity.warn).toBe(2);
      expect(bySeverity.info).toBe(0);
    });

    it('should handle missing severity counts', () => {
      const incompleteSummary: ViolationSummary = {
        total: 0,
        bySeverity: { error: 0, warn: 0, info: 0 },
        byRule: {},
        byDepartment: {},
        byStaff: {},
        byMonth: {}
      };
      const serialized = reporter.serializeSummary(incompleteSummary) as Record<string, unknown>;
      const bySeverity = serialized.bySeverity as Record<string, number>;

      expect(bySeverity.error).toBe(0);
      expect(bySeverity.warn).toBe(0);
      expect(bySeverity.info).toBe(0);
    });
  });

  describe('serializeSuggestion', () => {
    it('should serialize suggestion correctly', () => {
      const suggestion = mockSuggestions[0];
      const serialized = reporter.serializeSuggestion(suggestion) as Record<string, unknown>;

      expect(serialized.id).toBe('S001');
      expect(serialized.violationId).toBe('V001');
      expect(serialized.type).toBe('swap');
      expect(serialized.priority).toBe(1);
      expect(serialized.message).toBe('建议与同时段其他科室人员对调班次');
      expect(serialized.action).toBe('将张三的夜班与李四的白班对调');
      expect(serialized.impact).toBe('可解决连续值班问题');
      expect(serialized.validated).toBe(true);
    });

    it('should handle null impact', () => {
      const suggestion: AdjustmentSuggestion = {
        id: 'S003',
        violationId: 'V003',
        type: 'remove',
        priority: 1,
        message: '建议取消该班次',
        action: '取消张三的夜班',
        validated: false
      };
      const serialized = reporter.serializeSuggestion(suggestion) as Record<string, unknown>;

      expect(serialized.impact).toBeNull();
    });
  });

  describe('serializeReport', () => {
    it('should serialize report correctly', () => {
      const serialized = reporter.serializeReport(mockReport) as Record<string, unknown>;

      expect(serialized.version).toBe('1.0.0');
      expect(serialized.generatedAt).toBe('2026-04-22T10:00:00.000Z');
      expect(serialized.startDate).toBe('2026-04-01');
      expect(serialized.endDate).toBe('2026-04-30');
      expect(serialized.totalEntries).toBe(100);
      expect(serialized.totalStaff).toBe(20);
      expect(serialized.totalDepartments).toBe(5);
      expect((serialized.violations as RuleViolation[]).length).toBe(3);
    });
  });

  describe('generateSummaryStats', () => {
    it('should generate summary stats correctly', () => {
      const stats = reporter.generateSummaryStats(mockReport) as Record<string, unknown>;

      expect(stats.total).toBe(3);
      expect(stats.errorCount).toBe(1);
      expect(stats.warnCount).toBe(2);
      expect(stats.infoCount).toBe(0);
      expect(stats.affectedStaff).toBe(2);
      expect(stats.affectedDepartments).toBe(2);
    });
  });

  describe('generateJsonReport', () => {
    it('should generate JSON report string', () => {
      const json = generateJsonReport(mockReport, mockSuggestions);

      expect(typeof json).toBe('string');
      const parsed = JSON.parse(json);
      expect(parsed.version).toBe('1.0.0');
      expect(parsed.violations.length).toBe(3);
      expect(parsed.suggestions.length).toBe(2);
    });

    it('should generate JSON report without suggestions', () => {
      const json = generateJsonReport(mockReport);

      const parsed = JSON.parse(json);
      expect(parsed.violations.length).toBe(3);
      expect(parsed.suggestions).toBeUndefined();
    });

    it('should respect pretty parameter', () => {
      const prettyJson = generateJsonReport(mockReport, [], true);
      const compactJson = generateJsonReport(mockReport, [], false);

      expect(prettyJson).toContain('\n');
      expect(compactJson).not.toContain('\n');
    });
  });

  describe('saveJson and loadJson', () => {
    const testFilePath = path.join(process.cwd(), 'test-report.json');

    afterEach(() => {
      if (existsSync(testFilePath)) {
        unlinkSync(testFilePath);
      }
    });

    it('should save and load JSON report correctly', () => {
      saveJsonReport(testFilePath, mockReport, mockSuggestions);

      const { report, suggestions } = reporter.loadJson(testFilePath);

      expect(report.version).toBe('1.0.0');
      expect(report.violations.length).toBe(3);
      expect(suggestions).toBeDefined();
      expect(suggestions!.length).toBe(2);
    });

    it('should save and load JSON report without suggestions', () => {
      saveJsonReport(testFilePath, mockReport);

      const { report, suggestions } = reporter.loadJson(testFilePath);

      expect(report.version).toBe('1.0.0');
      expect(suggestions).toBeUndefined();
    });
  });

  describe('prettyPrint', () => {
    it('should format JSON with 2-space indentation', () => {
      const obj = { name: 'test', value: 123 };
      const pretty = reporter.prettyPrint(obj);

      expect(pretty).toBe('{\n  "name": "test",\n  "value": 123\n}');
    });
  });
});
