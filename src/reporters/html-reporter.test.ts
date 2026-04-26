/**
 * HTML 报告生成器测试
 */

import { describe, it, expect } from 'vitest';
import { HtmlReporter, generateHtmlReport } from './html-reporter.js';
import type { ConflictReport, RuleViolation, AdjustmentSuggestion } from '../models/types.js';

describe('HtmlReporter', () => {
  // 创建模拟数据
  const createMockReport = (violations: RuleViolation[] = []): ConflictReport => ({
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    startDate: '2026-04-01',
    endDate: '2026-04-30',
    violations,
    summary: {
      total: violations.length,
      bySeverity: {
        error: violations.filter(v => v.severity === 'error').length,
        warn: violations.filter(v => v.severity === 'warn').length,
        info: violations.filter(v => v.severity === 'info').length
      },
      byRule: violations.reduce((acc, v) => {
        acc[v.ruleId] = (acc[v.ruleId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byDepartment: violations.reduce((acc, v) => {
        const dept = v.department || '未知';
        acc[dept] = (acc[dept] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byStaff: violations.reduce((acc, v) => {
        acc[v.staffId] = (acc[v.staffId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      byMonth: {}
    },
    totalEntries: 100,
    totalStaff: 10,
    totalDepartments: 3
  });

  const createMockViolation = (overrides: Partial<RuleViolation> = {}): RuleViolation => ({
    ruleId: 'rule-001',
    ruleName: '连续值班超限',
    entryId: 'entry-001',
    date: '2026-04-15',
    staffId: 'staff-001',
    staffName: '张三',
    department: '内科',
    message: '连续值班超过24小时',
    severity: 'error',
    details: { shiftType: 'night' },
    ...overrides
  });

  const createMockSuggestion = (overrides: Partial<AdjustmentSuggestion> = {}): AdjustmentSuggestion => ({
    id: 'suggestion-001',
    violationId: 'violation-001',
    type: 'swap',
    priority: 1,
    message: '建议与李四对调班次',
    action: '将张三的4月15日夜班与李四的4月15日白班对调',
    impact: '不会引入新冲突',
    validated: true,
    ...overrides
  });

  describe('generateHtml', () => {
    it('应生成包含基本结构的 HTML', () => {
      const report = createMockReport([]);
      const reporter = new HtmlReporter();
      const html = reporter.generateHtml(report, []);

      expect(html).toBeTruthy();
      expect(html).toContain('排班冲突自动检测报告');
      expect(html).toContain('generatedAt');
    });

    it('应正确处理无冲突的报告', () => {
      const report = createMockReport([]);
      const html = generateHtmlReport(report, []);

      expect(html).toContain('无冲突');
      expect(html).toContain('总排班记录');
      expect(html).toContain('100'); // totalEntries
    });

    it('应正确渲染违规列表', () => {
      const violations = [
        createMockViolation(),
        createMockViolation({
          ruleId: 'rule-002',
          ruleName: '夜班后休息不足',
          severity: 'warn',
          staffId: 'staff-002',
          staffName: '李四',
          department: '外科'
        })
      ];
      const report = createMockReport(violations);
      const html = generateHtmlReport(report, []);

      expect(html).toContain('总冲突数');
      expect(html).toContain('2');
      expect(html).toContain('张三');
      expect(html).toContain('李四');
      expect(html).toContain('内科');
      expect(html).toContain('外科');
    });

    it('应正确渲染汇总卡片', () => {
      const violations = [
        createMockViolation({ severity: 'error' }),
        createMockViolation({ severity: 'error' }),
        createMockViolation({ severity: 'warn' })
      ];
      const report = createMockReport(violations);
      const html = generateHtmlReport(report, []);

      expect(html).toContain('严重错误');
      expect(html).toContain('2'); // error count
      expect(html).toContain('警告');
      expect(html).toContain('1'); // warn count
    });

    it('应正确渲染建议列表', () => {
      const violations = [createMockViolation()];
      const suggestions = [
        createMockSuggestion(),
        createMockSuggestion({
          id: 'suggestion-002',
          priority: 2,
          type: 'extend_rest',
          validated: false
        })
      ];
      const report = createMockReport(violations);
      const html = generateHtmlReport(report, suggestions);

      expect(html).toContain('调整建议');
      expect(html).toContain('对调班次');
      expect(html).toContain('延长休息');
      expect(html).toContain('高');
      expect(html).toContain('中');
    });

    it('应转义 HTML 特殊字符', () => {
      const violations = [
        createMockViolation({
          staffName: '<script>alert("XSS")</script>',
          message: '测试 & "引号" <tag>'
        })
      ];
      const report = createMockReport(violations);
      const html = generateHtmlReport(report, []);

      // 不应包含未转义的脚本标签
      expect(html).not.toContain('<script>alert');
      // 应该包含转义后的内容
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('&amp;');
      expect(html).toContain('&quot;');
      expect(html).toContain('&lt;tag&gt;');
    });

    it('应包含交互脚本', () => {
      const report = createMockReport([]);
      const html = generateHtmlReport(report, []);

      // 应该包含可折叠面板的交互逻辑
      expect(html).toContain('collapsed');
      expect(html).toContain('DOMContentLoaded');
    });
  });

  describe('saveHtml', () => {
    it('应能保存 HTML 到文件', () => {
      const reporter = new HtmlReporter();
      const html = reporter.generateHtml(createMockReport([]), []);

      // 使用临时路径测试
      const tempPath = '/tmp/test-report.html';
      reporter.saveHtml(tempPath, html);

      // 验证文件内容
      const { readFileSync } = require('fs');
      const content = readFileSync(tempPath, 'utf-8');
      expect(content).toBe(html);
    });
  });
});