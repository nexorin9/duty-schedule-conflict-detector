/**
 * 控制台报告生成器
 * 实现 CLI 控制台彩色输出报告
 */

import pc from 'picocolors';
import type {
  ConflictReport,
  RuleViolation,
  AdjustmentSuggestion
} from '../models/types.js';

// 班次类型中文映射
const SHIFT_TYPE_NAMES: Record<string, string> = {
  day: '白班',
  night: '夜班',
  emergency: '急诊',
  outpatient: '门诊',
  oncall: '值班',
  rest: '休息'
};

// 严重级别中文和颜色映射
const SEVERITY_CONFIG: Record<string, { label: string; color: (s: string) => string }> = {
  error: { label: '错误', color: (s: string) => pc.bgRed(pc.white(s)) },
  warn: { label: '警告', color: (s: string) => pc.bgYellow(pc.black(s)) },
  info: { label: '提示', color: (s: string) => pc.bgBlue(pc.white(s)) }
};

/**
 * 控制台报告生成器类
 */
export class ConsoleReporter {
  constructor() {
    // 预留：后续可用于 verbose 模式输出更多细节
  }

  /**
   * 打印工具 banner 和执行时间
   */
  printBanner(report: ConflictReport): void {
    console.log(pc.bold(pc.cyan('╔══════════════════════════════════════════════════════════╗')));
    console.log(pc.bold(pc.cyan('║        排班冲突自动检测与优化系统 - 冲突报告           ║')));
    console.log(pc.bold(pc.cyan('╚══════════════════════════════════════════════════════════╝')));
    console.log();
    console.log(`生成时间: ${pc.dim(formatDateTime(new Date(report.generatedAt)))}`);
    if (report.startDate && report.endDate) {
      console.log(`报告区间: ${report.startDate} ~ ${report.endDate}`);
    }
    console.log(`涉及人员: ${pc.green(String(report.totalStaff))} 人`);
    console.log(`涉及科室: ${pc.green(String(report.totalDepartments))} 个`);
    console.log(`排班记录: ${pc.green(String(report.totalEntries))} 条`);
    console.log();
    console.log(pc.dim('─'.repeat(60)));
  }

  /**
   * 打印汇总统计
   */
  printSummary(report: ConflictReport): void {
    const summary = report.summary;
    const total = summary.total;

    console.log(pc.bold('\n📊 冲突汇总'));
    console.log(pc.dim('─'.repeat(60)));

    if (total === 0) {
      console.log(pc.green('✅ 未检测到排班冲突！'));
      return;
    }

    console.log(pc.bold(`总计冲突: ${pc.red(String(total))} 项`));

    // 按严重级别统计
    const bySeverity = summary.bySeverity;
    console.log('\n按严重级别:');
    if (bySeverity.error > 0) {
      console.log(`  ${SEVERITY_CONFIG.error.color(' 错误 ')} ${bySeverity.error} 项`);
    }
    if (bySeverity.warn > 0) {
      console.log(`  ${SEVERITY_CONFIG.warn.color(' 警告 ')} ${bySeverity.warn} 项`);
    }
    if (bySeverity.info > 0) {
      console.log(`  ${SEVERITY_CONFIG.info.color(' 提示 ')} ${bySeverity.info} 项`);
    }

    // 按规则类型统计
    if (Object.keys(summary.byRule).length > 0) {
      console.log('\n按规则类型:');
      for (const [ruleId, count] of Object.entries(summary.byRule)) {
        console.log(`  ${pc.yellow(ruleId)}: ${count} 项`);
      }
    }

    // 按科室统计
    if (Object.keys(summary.byDepartment).length > 0) {
      console.log('\n按科室统计:');
      const sortedDepts = Object.entries(summary.byDepartment)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);
      for (const [dept, count] of sortedDepts) {
        console.log(`  ${pc.blue(dept)}: ${count} 项`);
      }
    }

    // 按人员统计
    if (Object.keys(summary.byStaff).length > 0) {
      console.log('\n涉及人员 (前10):');
      const sortedStaff = Object.entries(summary.byStaff)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);
      for (const [staffId, count] of sortedStaff) {
        console.log(`  ${pc.cyan(staffId)}: ${count} 项冲突`);
      }
    }
  }

  /**
   * 打印违规列表表格
   */
  printViolationsTable(violations: RuleViolation[]): void {
    if (violations.length === 0) return;

    console.log(pc.bold('\n📋 冲突详情'));
    console.log(pc.dim('─'.repeat(60)));

    // 表头
    const header = [
      pc.bold('严重'),
      pc.bold('规则'),
      pc.bold('人员'),
      pc.bold('科室'),
      pc.bold('日期'),
      pc.bold('说明')
    ];
    console.log(header.map(h => h.padEnd(12)).join(''));
    console.log(pc.dim('-'.repeat(72)));

    // 数据行
    for (const v of violations) {
      const severityTag = SEVERITY_CONFIG[v.severity]?.color(
        v.severity.toUpperCase().padStart(4)
      ) || v.severity;
      const ruleName = v.ruleName.substring(0, 10).padEnd(12);
      const staffName = (v.staffName || v.staffId).substring(0, 8).padEnd(10);
      const dept = (v.department || '-').substring(0, 8).padEnd(10);
      const date = v.date;
      const msg = v.message.substring(0, 20);

      console.log(
        `${severityTag} ${pc.yellow(ruleName)} ${pc.cyan(staffName)} ${pc.blue(dept)} ${pc.dim(date)} ${msg}`
      );
    }
  }

  /**
   * 按人员分组打印违规
   */
  printGroupedByStaff(violations: RuleViolation[]): void {
    if (violations.length === 0) return;

    // 按人员分组
    const grouped = new Map<string, RuleViolation[]>();
    for (const v of violations) {
      const staffId = v.staffId;
      const list = grouped.get(staffId) || [];
      list.push(v);
      grouped.set(staffId, list);
    }

    console.log(pc.bold('\n👤 按人员分组'));
    console.log(pc.dim('─'.repeat(60)));

    for (const [staffId, staffViolations] of grouped) {
      const firstV = staffViolations[0];
      const staffName = firstV.staffName || staffId;
      const dept = firstV.department || '未知科室';

      console.log(pc.bold(`\n${pc.cyan(staffName)} (${pc.blue(dept)}) - ${pc.red(String(staffViolations.length))} 项冲突`));

      for (const v of staffViolations) {
        const severityTag = SEVERITY_CONFIG[v.severity]?.color(v.severity.toUpperCase());
        const shiftType = v.details?.shiftType
          ? SHIFT_TYPE_NAMES[v.details.shiftType as string] || v.details.shiftType as string
          : '';
        console.log(
          `  ${severityTag} ${pc.dim(v.date)} ${shiftType ? pc.dim(`[${shiftType}]`) : ''} ${v.message}`
        );
      }
    }
  }

  /**
   * 按规则类型分组打印违规
   */
  printGroupedByRule(violations: RuleViolation[]): void {
    if (violations.length === 0) return;

    // 按规则分组
    const grouped = new Map<string, RuleViolation[]>();
    for (const v of violations) {
      const ruleId = v.ruleId;
      const list = grouped.get(ruleId) || [];
      list.push(v);
      grouped.set(ruleId, list);
    }

    console.log(pc.bold('\n📌 按规则类型分组'));
    console.log(pc.dim('─'.repeat(60)));

    for (const [ruleId, ruleViolations] of grouped) {
      const firstV = ruleViolations[0];
      const ruleName = firstV.ruleName;
      const severity = firstV.severity;
      const severityTag = SEVERITY_CONFIG[severity]?.color(severity.toUpperCase());

      console.log(pc.bold(`\n${severityTag} ${pc.yellow(ruleName)} (${ruleId}) - ${pc.red(String(ruleViolations.length))} 项`));
      console.log(pc.dim(`  说明: ${firstV.message}`));

      // 显示前3条示例
      const examples = ruleViolations.slice(0, 3);
      for (const v of examples) {
        const staffName = v.staffName || v.staffId;
        console.log(pc.dim(`    • ${v.date} ${staffName}`));
      }
      if (ruleViolations.length > 3) {
        console.log(pc.dim(`    ... 还有 ${ruleViolations.length - 3} 项`));
      }
    }
  }

  /**
   * 打印调整建议列表
   */
  printSuggestions(suggestions: AdjustmentSuggestion[]): void {
    if (suggestions.length === 0) return;

    console.log(pc.bold('\n💡 调整建议'));
    console.log(pc.dim('─'.repeat(60)));

    const typeNames: Record<string, string> = {
      swap: '🔄 对调',
      remove: '❌ 取消',
      extend_rest: '⏰ 延长休息',
      replace: '🔁 替换',
      reorder: '📋 重排'
    };

    for (let i = 0; i < suggestions.length; i++) {
      const s = suggestions[i];
      const typeName = typeNames[s.type] || s.type;
      const priorityLabel = s.priority === 1 ? pc.red('【高】') : s.priority === 2 ? pc.yellow('【中】') : pc.green('【低】');

      console.log(pc.bold(`\n${i + 1}. ${typeName} ${priorityLabel}`));
      console.log(`   ${s.message}`);
      console.log(pc.dim(`   操作: ${s.action}`));
      if (s.validated) {
        console.log(pc.green(`   ✅ ${s.impact || '已验证可行'}`));
      } else {
        console.log(pc.yellow(`   ⚠️  ${s.impact || '需进一步验证'}`));
      }
    }
  }

  /**
   * 打印警告信息
   */
  printWarning(message: string): void {
    console.log(pc.yellow(`⚠️  ${message}`));
  }

  /**
   * 打印错误信息
   */
  printError(message: string): void {
    console.log(pc.red(`❌ 错误: ${message}`));
  }

  /**
   * 打印成功信息
   */
  printSuccess(message: string): void {
    console.log(pc.green(`✅ ${message}`));
  }

  /**
   * 打印信息
   */
  printInfo(message: string): void {
    console.log(pc.blue(`ℹ️  ${message}`));
  }

  /**
   * 打印分隔线
   */
  printSeparator(): void {
    console.log(pc.dim('─'.repeat(60)));
  }

  /**
   * 生成完整报告并打印到控制台
   */
  printReport(report: ConflictReport, suggestions: AdjustmentSuggestion[]): void {
    this.printBanner(report);
    this.printSummary(report);
    this.printViolationsTable(report.violations);
    this.printGroupedByStaff(report.violations);
    this.printGroupedByRule(report.violations);
    this.printSuggestions(suggestions);
    this.printSeparator();
    console.log();
  }
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 格式化日期时间为 YYYY-MM-DD HH:mm
 */
export function formatDateTime(date: Date): string {
  const dateStr = formatDate(date);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${dateStr} ${hours}:${minutes}`;
}

/**
 * 快捷函数：打印报告到控制台
 */
export function printConsoleReport(
  report: ConflictReport,
  suggestions: AdjustmentSuggestion[],
  _verbose: boolean = false
): void {
  const reporter = new ConsoleReporter();
  reporter.printReport(report, suggestions);
}
