/**
 * 冲突检测器
 * 核心冲突检测逻辑，检测排班表中的规则违反
 */

import type {
  ScheduleEntry,
  RuleViolation,
  DutyRule,
  ViolationSummary,
  ConflictReport,
  Severity
} from '../models/types.js';
import { parseDate } from '../utils/date-utils.js';

/**
 * 冲突检测器类
 */
export class ConflictDetector {
  /**
   * 对排班条目运行所有规则，返回违规记录列表
   */
  detect(entries: ScheduleEntry[], rules: DutyRule[]): RuleViolation[] {
    const violations: RuleViolation[] = [];
    const holidays: string[] = []; // 节假日列表由外部传入

    // 按人员分组排班记录
    const staffEntries = this.groupEntriesByStaff(entries);

    for (const rule of rules) {
      if (!rule.enabled) continue;

      for (const [staffId, staffEntryList] of staffEntries) {
        // 获取人员信息（从排班记录中提取）
        const staff = this.extractStaffFromEntries(staffId, staffEntryList);

        try {
          // 运行规则条件函数
          const ruleViolations = rule.condition(staffEntryList, staff, holidays);
          violations.push(...ruleViolations);
        } catch (error) {
          // 规则执行出错，记录但不中断其他规则
          console.warn(`规则 ${rule.id} 执行出错:`, error);
        }
      }
    }

    return violations;
  }

  /**
   * 按日期范围检测
   */
  detectByDateRange(
    entries: ScheduleEntry[],
    rules: DutyRule[],
    startDate: string,
    endDate: string
  ): RuleViolation[] {
    const start = parseDate(startDate);
    const end = parseDate(endDate);

    // 过滤日期范围内的条目
    const filteredEntries = entries.filter(entry => {
      const entryDate = parseDate(entry.date);
      return entryDate >= start && entryDate <= end;
    });

    return this.detect(filteredEntries, rules);
  }

  /**
   * 按人员分组违规记录
   */
  groupByStaff(violations: RuleViolation[]): Map<string, RuleViolation[]> {
    const grouped = new Map<string, RuleViolation[]>();

    for (const violation of violations) {
      const staffId = violation.staffId;
      const list = grouped.get(staffId) || [];
      list.push(violation);
      grouped.set(staffId, list);
    }

    return grouped;
  }

  /**
   * 按规则类型分组违规记录
   */
  groupByRule(violations: RuleViolation[]): Map<string, RuleViolation[]> {
    const grouped = new Map<string, RuleViolation[]>();

    for (const violation of violations) {
      const ruleId = violation.ruleId;
      const list = grouped.get(ruleId) || [];
      list.push(violation);
      grouped.set(ruleId, list);
    }

    return grouped;
  }

  /**
   * 按日期分组违规记录
   */
  groupByDate(violations: RuleViolation[]): Map<string, RuleViolation[]> {
    const grouped = new Map<string, RuleViolation[]>();

    for (const violation of violations) {
      const date = violation.date;
      const list = grouped.get(date) || [];
      list.push(violation);
      grouped.set(date, list);
    }

    return grouped;
  }

  /**
   * 按严重级别过滤
   */
  filterBySeverity(violations: RuleViolation[], severity: Severity): RuleViolation[] {
    return violations.filter(v => v.severity === severity);
  }

  /**
   * 违规记录按严重程度排序（error > warn > info）
   */
  sortBySeverity(violations: RuleViolation[]): RuleViolation[] {
    const severityOrder: Record<Severity, number> = {
      'error': 0,
      'warn': 1,
      'info': 2
    };

    return [...violations].sort((a, b) => {
      return severityOrder[a.severity] - severityOrder[b.severity];
    });
  }

  /**
   * 合并相邻日期同一人员的连续违规（避免重复报告）
   */
  mergeAdjacentViolations(violations: RuleViolation[]): RuleViolation[] {
    if (violations.length === 0) return [];

    // 按人员、规则、日期排序
    const sorted = [...violations].sort((a, b) => {
      if (a.staffId !== b.staffId) return a.staffId.localeCompare(b.staffId);
      if (a.ruleId !== b.ruleId) return a.ruleId.localeCompare(b.ruleId);
      return a.date.localeCompare(b.date);
    });

    const merged: RuleViolation[] = [];
    let current: RuleViolation | null = null;

    for (const violation of sorted) {
      if (!current) {
        current = { ...violation };
        merged.push(current);
        continue;
      }

      // 检查是否应该合并
      const isSameStaff = current.staffId === violation.staffId;
      const isSameRule = current.ruleId === violation.ruleId;
      const isConsecutiveDay = this.isConsecutiveDay(current.date, violation.date);

      if (isSameStaff && isSameRule && isConsecutiveDay) {
        // 合并：将两个违规合并为一个（保留第一个的ID，但更新message和details）
        current.message = `${current.message}；另在 ${violation.date} 也有类似违规`;
        current.details = {
          ...current.details,
          mergedCount: ((current.details?.mergedCount as number) || 1) + 1,
          mergedDates: [...((current.details?.mergedDates as string[]) || [current.date]), violation.date]
        };
      } else {
        // 不合并，开始新的违规记录
        merged.push(violation);
        current = violation;
      }
    }

    return merged;
  }

  /**
   * 生成汇总统计
   */
  getViolationSummary(violations: RuleViolation[]): ViolationSummary {
    const summary: ViolationSummary = {
      total: violations.length,
      bySeverity: { info: 0, warn: 0, error: 0 },
      byRule: {},
      byDepartment: {},
      byStaff: {},
      byMonth: {}
    };

    for (const violation of violations) {
      // 按严重级别统计
      summary.bySeverity[violation.severity]++;

      // 按规则类型统计
      summary.byRule[violation.ruleId] = (summary.byRule[violation.ruleId] || 0) + 1;

      // 按科室统计
      if (violation.department) {
        summary.byDepartment[violation.department] = (summary.byDepartment[violation.department] || 0) + 1;
      }

      // 按人员统计
      summary.byStaff[violation.staffId] = (summary.byStaff[violation.staffId] || 0) + 1;

      // 按月份统计
      const month = violation.date.substring(0, 7); // YYYY-MM
      summary.byMonth[month] = (summary.byMonth[month] || 0) + 1;
    }

    return summary;
  }

  /**
   * 生成完整冲突报告
   */
  generateReport(
    entries: ScheduleEntry[],
    violations: RuleViolation[],
    options?: {
      startDate?: string;
      endDate?: string;
    }
  ): ConflictReport {
    // 汇总统计
    const summary = this.getViolationSummary(violations);

    // 获取唯一人员数和科室数
    const uniqueStaff = new Set(entries.map(e => e.staffId));
    const uniqueDepartments = new Set(entries.map(e => e.department).filter(Boolean));

    return {
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      startDate: options?.startDate,
      endDate: options?.endDate,
      violations: this.sortBySeverity(this.mergeAdjacentViolations(violations)),
      summary,
      totalEntries: entries.length,
      totalStaff: uniqueStaff.size,
      totalDepartments: uniqueDepartments.size
    };
  }

  /**
   * 按人员分组排班记录
   */
  private groupEntriesByStaff(entries: ScheduleEntry[]): Map<string, ScheduleEntry[]> {
    const grouped = new Map<string, ScheduleEntry[]>();

    for (const entry of entries) {
      const staffId = entry.staffId;
      const list = grouped.get(staffId) || [];
      list.push(entry);
      grouped.set(staffId, list);
    }

    return grouped;
  }

  /**
   * 从排班记录中提取人员信息
   */
  private extractStaffFromEntries(staffId: string, entries: ScheduleEntry[]) {
    // 使用第一条记录中的信息构建人员对象
    const firstEntry = entries[0];

    return {
      id: staffId,
      name: firstEntry.staffName || staffId,
      department: firstEntry.department || '未知科室',
      role: 'other' as const,
      qualifications: []
    };
  }

  /**
   * 判断两个日期是否相差1天
   */
  private isConsecutiveDay(date1: string, date2: string): boolean {
    const d1 = parseDate(date1);
    const d2 = parseDate(date2);
    const diffMs = Math.abs(d2.getTime() - d1.getTime());
    const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));
    return diffDays === 1;
  }
}

/**
 * 快捷函数：对排班条目运行冲突检测
 */
export function detectConflicts(entries: ScheduleEntry[], rules: DutyRule[]): RuleViolation[] {
  const detector = new ConflictDetector();
  return detector.detect(entries, rules);
}
