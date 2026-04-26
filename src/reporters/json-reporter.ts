/**
 * JSON 报告导出
 * 支持将冲突报告导出为 JSON 格式，便于后续处理或集成
 */

import type {
  ConflictReport,
  RuleViolation,
  AdjustmentSuggestion,
  ViolationSummary
} from '../models/types.js';
import { writeFileSync, readFileSync } from 'fs';

/**
 * JSON 报告导出器类
 */
export class JsonReporter {
  /**
   * 将报告序列化为 JSON（保留日期格式为字符串）
   */
  serializeReport(report: ConflictReport): object {
    return {
      version: report.version,
      generatedAt: report.generatedAt,
      startDate: report.startDate || null,
      endDate: report.endDate || null,
      summary: this.serializeSummary(report.summary),
      violations: report.violations.map(v => this.serializeViolation(v)),
      totalEntries: report.totalEntries,
      totalStaff: report.totalStaff,
      totalDepartments: report.totalDepartments
    };
  }

  /**
   * 序列化违规记录
   */
  serializeViolation(violation: RuleViolation): object {
    return {
      id: violation.id || null,
      ruleId: violation.ruleId,
      ruleName: violation.ruleName,
      entryId: violation.entryId,
      date: violation.date,
      staffId: violation.staffId,
      staffName: violation.staffName || null,
      department: violation.department || null,
      message: violation.message,
      severity: violation.severity,
      details: violation.details || null,
      suggestion: violation.suggestion || null
    };
  }

  /**
   * 序列化汇总统计
   */
  serializeSummary(summary: ViolationSummary): object {
    return {
      total: summary.total,
      bySeverity: {
        error: summary.bySeverity.error || 0,
        warn: summary.bySeverity.warn || 0,
        info: summary.bySeverity.info || 0
      },
      byRule: summary.byRule || {},
      byDepartment: summary.byDepartment || {},
      byStaff: summary.byStaff || {},
      byMonth: summary.byMonth || {}
    };
  }

  /**
   * 序列化建议
   */
  serializeSuggestion(suggestion: AdjustmentSuggestion): object {
    return {
      id: suggestion.id,
      violationId: suggestion.violationId,
      type: suggestion.type,
      priority: suggestion.priority,
      message: suggestion.message,
      action: suggestion.action,
      impact: suggestion.impact || null,
      validated: suggestion.validated
    };
  }

  /**
   * 保存 JSON 到文件
   */
  saveJson(filePath: string, report: ConflictReport, suggestions?: AdjustmentSuggestion[]): void {
    const output: Record<string, unknown> = {
      ...this.serializeReport(report)
    };

    if (suggestions && suggestions.length > 0) {
      output.suggestions = suggestions.map(s => this.serializeSuggestion(s));
    }

    const jsonStr = this.prettyPrint(output);
    writeFileSync(filePath, jsonStr, 'utf-8');
  }

  /**
   * 从 JSON 文件加载报告
   */
  loadJson(filePath: string): { report: ConflictReport; suggestions?: AdjustmentSuggestion[] } {
    const content = readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);

    const report: ConflictReport = {
      version: data.version,
      generatedAt: data.generatedAt,
      startDate: data.startDate,
      endDate: data.endDate,
      summary: data.summary as ViolationSummary,
      violations: (data.violations || []).map((v: RuleViolation) => ({
        id: v.id,
        ruleId: v.ruleId,
        ruleName: v.ruleName,
        entryId: v.entryId,
        date: v.date,
        staffId: v.staffId,
        staffName: v.staffName,
        department: v.department,
        message: v.message,
        severity: v.severity,
        details: v.details,
        suggestion: v.suggestion
      })),
      totalEntries: data.totalEntries,
      totalStaff: data.totalStaff,
      totalDepartments: data.totalDepartments
    };

    let suggestions: AdjustmentSuggestion[] | undefined;
    if (data.suggestions && Array.isArray(data.suggestions)) {
      suggestions = data.suggestions.map((s: AdjustmentSuggestion) => ({
        id: s.id,
        violationId: s.violationId,
        type: s.type,
        priority: s.priority,
        message: s.message,
        action: s.action,
        impact: s.impact,
        validated: s.validated
      }));
    }

    return { report, suggestions };
  }

  /**
   * 美化 JSON 输出（缩进 2 空格）
   */
  prettyPrint(obj: Record<string, unknown>): string {
    return JSON.stringify(obj, null, 2);
  }

  /**
   * 生成汇总统计数据（JSON 专用）
   */
  generateSummaryStats(report: ConflictReport): object {
    const summary = report.summary;

    return {
      total: summary.total,
      errorCount: summary.bySeverity.error || 0,
      warnCount: summary.bySeverity.warn || 0,
      infoCount: summary.bySeverity.info || 0,
      affectedStaff: Object.keys(summary.byStaff).length,
      affectedDepartments: Object.keys(summary.byDepartment).length,
      ruleBreakdown: Object.entries(summary.byRule).map(([ruleId, count]) => ({
        ruleId,
        count
      })),
      topAffectedStaff: Object.entries(summary.byStaff)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([staffId, count]) => ({ staffId, count })),
      topAffectedDepartments: Object.entries(summary.byDepartment)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([department, count]) => ({ department, count }))
    };
  }
}

/**
 * 生成 JSON 报告字符串
 */
export function generateJsonReport(
  report: ConflictReport,
  suggestions?: AdjustmentSuggestion[],
  pretty: boolean = true
): string {
  const reporter = new JsonReporter();
  const output: Record<string, unknown> = {
    ...reporter.serializeReport(report)
  };

  if (suggestions && suggestions.length > 0) {
    output.suggestions = suggestions.map(s => reporter.serializeSuggestion(s));
  }

  if (pretty) {
    return reporter.prettyPrint(output);
  }
  return JSON.stringify(output);
}

/**
 * 保存 JSON 报告到文件
 */
export function saveJsonReport(
  filePath: string,
  report: ConflictReport,
  suggestions?: AdjustmentSuggestion[]
): void {
  const reporter = new JsonReporter();
  reporter.saveJson(filePath, report, suggestions);
}
