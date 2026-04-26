/**
 * HTML 报告生成器
 * 生成带交互的 HTML 冲突报告（可在大屏/浏览器查看）
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import type {
  ConflictReport,
  RuleViolation,
  AdjustmentSuggestion
} from '../models/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 班次类型中文映射
const SHIFT_TYPE_NAMES: Record<string, string> = {
  day: '白班',
  night: '夜班',
  emergency: '急诊',
  outpatient: '门诊',
  oncall: '值班',
  rest: '休息'
};

// 严重级别配置
const SEVERITY_CONFIG: Record<string, { label: string; class: string }> = {
  error: { label: '错误', class: 'error' },
  warn: { label: '警告', class: 'warn' },
  info: { label: '提示', class: 'info' }
};

// 建议类型中文映射
const SUGGESTION_TYPE_NAMES: Record<string, { label: string; icon: string }> = {
  swap: { label: '对调班次', icon: '🔄' },
  remove: { label: '取消班次', icon: '❌' },
  extend_rest: { label: '延长休息', icon: '⏰' },
  replace: { label: '替换人员', icon: '🔁' },
  reorder: { label: '重新排序', icon: '📋' }
};

/**
 * HTML 报告生成器类
 */
export class HtmlReporter {
  private templatePath: string;

  constructor() {
    // 模板路径：优先使用 templates/ 目录，否则使用内联模板
    this.templatePath = path.resolve(__dirname, '../../templates/report-template.html');
  }

  /**
   * 渲染报告头部
   */
  renderHeader(report: ConflictReport): string {
    const dateRange = report.startDate && report.endDate
      ? `${report.startDate} ~ ${report.endDate}`
      : '未指定';

    return `
    <div class="header">
      <h1>🏥 排班冲突自动检测报告</h1>
      <div class="header-meta">
        <span>📅 生成时间: <span id="generatedAt">${this.formatDateTime(new Date(report.generatedAt))}</span></span>
        <span>📆 报告区间: <span id="dateRange">${dateRange}</span></span>
        <span>👥 涉及人员: <span id="totalStaff">${report.totalStaff}</span> 人</span>
        <span>🏢 涉及科室: <span id="totalDepartments">${report.totalDepartments}</span> 个</span>
        <span>📋 排班记录: <span id="totalEntries">${report.totalEntries}</span> 条</span>
      </div>
    </div>`;
  }

  /**
   * 渲染汇总卡片
   */
  renderSummaryCards(report: ConflictReport): string {
    const summary = report.summary;
    const total = summary.total;

    if (total === 0) {
      return `
    <div class="summary-grid">
      <div class="summary-card success">
        <div class="label">检测结果</div>
        <div class="value">✅ 无冲突</div>
      </div>
      <div class="summary-card info">
        <div class="label">总排班记录</div>
        <div class="value">${report.totalEntries}</div>
      </div>
      <div class="summary-card info">
        <div class="label">涉及人员</div>
        <div class="value">${report.totalStaff}</div>
      </div>
      <div class="summary-card info">
        <div class="label">涉及科室</div>
        <div class="value">${report.totalDepartments}</div>
      </div>
    </div>`;
    }

    return `
    <div class="summary-grid">
      <div class="summary-card error">
        <div class="label">总冲突数</div>
        <div class="value">${total}</div>
      </div>
      <div class="summary-card error">
        <div class="label">严重错误</div>
        <div class="value">${summary.bySeverity.error}</div>
      </div>
      <div class="summary-card warn">
        <div class="label">警告</div>
        <div class="value">${summary.bySeverity.warn}</div>
      </div>
      <div class="summary-card info">
        <div class="label">提示</div>
        <div class="value">${summary.bySeverity.info}</div>
      </div>
    </div>`;
  }

  /**
   * 渲染违规分布图表
   */
  renderSummaryChart(violations: RuleViolation[]): string {
    if (violations.length === 0) {
      return '';
    }

    // 按规则类型统计
    const byRule: Record<string, number> = {};
    const byDept: Record<string, number> = {};

    for (const v of violations) {
      byRule[v.ruleId] = (byRule[v.ruleId] || 0) + 1;
      if (v.department) {
        byDept[v.department] = (byDept[v.department] || 0) + 1;
      }
    }

    // 排序并取前5
    const topRules = Object.entries(byRule)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topDepts = Object.entries(byDept)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const maxRuleCount = topRules.length > 0 ? topRules[0][1] : 1;
    const maxDeptCount = topDepts.length > 0 ? topDepts[0][1] : 1;

    const rulesBars = topRules.map(([ruleId, count]) => {
      const width = Math.round((count / maxRuleCount) * 100);
      const violation = violations.find(v => v.ruleId === ruleId);
      const ruleName = violation?.ruleName || ruleId;
      const severity = violation?.severity || 'info';
      return `
        <div class="bar-item">
          <span class="bar-label" title="${ruleId}">${this.escapeHtml(ruleName.substring(0, 15))}</span>
          <div class="bar-container">
            <div class="bar-fill ${severity}" style="width: ${width}%"></div>
          </div>
          <span class="bar-value">${count}</span>
        </div>`;
    }).join('');

    const deptsBars = topDepts.map(([dept, count]) => {
      const width = Math.round((count / maxDeptCount) * 100);
      return `
        <div class="bar-item">
          <span class="bar-label" title="${dept}">${this.escapeHtml(dept.substring(0, 10))}</span>
          <div class="bar-container">
            <div class="bar-fill info" style="width: ${width}%"></div>
          </div>
          <span class="bar-value">${count}</span>
        </div>`;
    }).join('');

    return `
    <div class="charts-section" id="chartsSection">
      <div class="chart-card">
        <h3>📊 按规则类型分布</h3>
        <div class="bar-chart">
          ${rulesBars || '<p style="color: var(--text-secondary);">暂无数据</p>'}
        </div>
      </div>
      <div class="chart-card">
        <h3>🏢 按科室分布</h3>
        <div class="bar-chart">
          ${deptsBars || '<p style="color: var(--text-secondary);">暂无数据</p>'}
        </div>
      </div>
    </div>`;
  }

  /**
   * 渲染违规列表表格
   */
  renderViolationsTable(violations: RuleViolation[]): string {
    if (violations.length === 0) {
      return `
    <div class="panel">
      <div class="panel-header">
        <span class="panel-title">📋 冲突详情</span>
      </div>
      <div class="panel-content">
        <div class="empty-state">
          <div class="empty-state-icon">✅</div>
          <p>未检测到排班冲突</p>
        </div>
      </div>
    </div>`;
    }

    const rows = violations.map(v => {
      const severity = SEVERITY_CONFIG[v.severity] || SEVERITY_CONFIG.info;
      const staffName = this.escapeHtml(v.staffName || v.staffId);
      const dept = this.escapeHtml(v.department || '-');
      const shiftType = v.details?.shiftType
        ? SHIFT_TYPE_NAMES[v.details.shiftType as string] || v.details.shiftType as string
        : '';

      return `
        <tr>
          <td><span class="badge badge-${severity.class}">${severity.label}</span></td>
          <td>${this.escapeHtml(v.ruleName)}</td>
          <td>${staffName}</td>
          <td>${dept}</td>
          <td>${v.date}${shiftType ? ` [${shiftType}]` : ''}</td>
          <td>${this.escapeHtml(v.message.substring(0, 50))}${v.message.length > 50 ? '...' : ''}</td>
        </tr>`;
    }).join('');

    return `
    <div class="panel">
      <div class="panel-header collapsed">
        <span class="panel-title">📋 冲突详情 (${violations.length} 项)</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-content">
        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th data-sort="severity">严重</th>
                <th data-sort="rule">规则</th>
                <th data-sort="staff">人员</th>
                <th data-sort="dept">科室</th>
                <th data-sort="date">日期</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  }

  /**
   * 按人员分组渲染违规
   */
  renderStaffList(violations: RuleViolation[]): string {
    if (violations.length === 0) {
      return '';
    }

    // 按人员分组
    const grouped = new Map<string, RuleViolation[]>();
    for (const v of violations) {
      const staffId = v.staffId;
      const list = grouped.get(staffId) || [];
      list.push(v);
      grouped.set(staffId, list);
    }

    // 按冲突数量排序
    const sortedStaff = Array.from(grouped.entries())
      .sort((a, b) => b[1].length - a[1].length);

    const staffPanels = sortedStaff.map(([staffId, staffViolations]) => {
      const firstV = staffViolations[0];
      const staffName = this.escapeHtml(firstV.staffName || staffId);
      const dept = this.escapeHtml(firstV.department || '未知科室');

      const rows = staffViolations.map(v => {
        const severity = SEVERITY_CONFIG[v.severity] || SEVERITY_CONFIG.info;
        const shiftType = v.details?.shiftType
          ? SHIFT_TYPE_NAMES[v.details.shiftType as string] || v.details.shiftType as string
          : '';

        return `
          <tr>
            <td><span class="badge badge-${severity.class}">${severity.label}</span></td>
            <td>${v.date}${shiftType ? ` [${shiftType}]` : ''}</td>
            <td>${this.escapeHtml(v.ruleName)}</td>
            <td>${this.escapeHtml(v.message.substring(0, 40))}${v.message.length > 40 ? '...' : ''}</td>
          </tr>`;
      }).join('');

      return `
      <div class="panel">
        <div class="panel-header collapsed">
          <span class="panel-title">👤 ${staffName} (${dept}) - ${staffViolations.length} 项冲突</span>
          <span class="panel-toggle">▼</span>
        </div>
        <div class="panel-content">
          <div class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>严重</th>
                  <th>日期</th>
                  <th>规则</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;
    }).join('');

    return `
    <div class="panel">
      <div class="panel-header">
        <span class="panel-title">👥 按人员分组 (${grouped.size} 人)</span>
      </div>
      <div class="panel-content">
        ${staffPanels}
      </div>
    </div>`;
  }

  /**
   * 按规则类型分组渲染违规
   */
  renderRuleList(violations: RuleViolation[]): string {
    if (violations.length === 0) {
      return '';
    }

    // 按规则分组
    const grouped = new Map<string, RuleViolation[]>();
    for (const v of violations) {
      const ruleId = v.ruleId;
      const list = grouped.get(ruleId) || [];
      list.push(v);
      grouped.set(ruleId, list);
    }

    // 按严重程度和数量排序
    const ruleOrder = ['error', 'warn', 'info'];
    const sortedRules = Array.from(grouped.entries())
      .sort((a, b) => {
        const aSeverity = violations.find(v => v.ruleId === a[0])?.severity || 'info';
        const bSeverity = violations.find(v => v.ruleId === b[0])?.severity || 'info';
        const severityDiff = ruleOrder.indexOf(aSeverity) - ruleOrder.indexOf(bSeverity);
        if (severityDiff !== 0) return severityDiff;
        return b[1].length - a[1].length;
      });

    const rulePanels = sortedRules.map(([ruleId, ruleViolations]) => {
      const firstV = ruleViolations[0];
      const ruleName = this.escapeHtml(firstV.ruleName);
      const severity = SEVERITY_CONFIG[firstV.severity] || SEVERITY_CONFIG.info;

      const rows = ruleViolations.slice(0, 10).map(v => {
        const staffName = this.escapeHtml(v.staffName || v.staffId);
        const shiftType = v.details?.shiftType
          ? SHIFT_TYPE_NAMES[v.details.shiftType as string] || v.details.shiftType as string
          : '';

        return `
          <tr>
            <td>${v.date}${shiftType ? ` [${shiftType}]` : ''}</td>
            <td>${staffName}</td>
            <td>${this.escapeHtml(v.message.substring(0, 40))}${v.message.length > 40 ? '...' : ''}</td>
          </tr>`;
      }).join('');

      const moreText = ruleViolations.length > 10
        ? `<p style="color: var(--text-secondary); padding: 8px 0;">... 还有 ${ruleViolations.length - 10} 项</p>`
        : '';

      return `
      <div class="panel">
        <div class="panel-header collapsed">
          <span class="panel-title"><span class="badge badge-${severity.class}">${severity.label}</span> ${ruleName} (${ruleId}) - ${ruleViolations.length} 项</span>
          <span class="panel-toggle">▼</span>
        </div>
        <div class="panel-content">
          <p style="color: var(--text-secondary); margin-bottom: 12px;">${this.escapeHtml(firstV.message)}</p>
          <div class="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>人员</th>
                  <th>说明</th>
                </tr>
              </thead>
              <tbody>
                ${rows}
              </tbody>
            </table>
          </div>
          ${moreText}
        </div>
      </div>`;
    }).join('');

    return `
    <div class="panel">
      <div class="panel-header">
        <span class="panel-title">📌 按规则类型分组 (${grouped.size} 种规则)</span>
      </div>
      <div class="panel-content">
        ${rulePanels}
      </div>
    </div>`;
  }

  /**
   * 渲染调整建议列表
   */
  renderSuggestions(suggestions: AdjustmentSuggestion[]): string {
    if (suggestions.length === 0) {
      return '';
    }

    const suggestionItems = suggestions.map((s, index) => {
      const typeInfo = SUGGESTION_TYPE_NAMES[s.type] || { label: s.type, icon: '📋' };
      const priorityClass = s.priority === 1 ? 'high' : s.priority === 2 ? 'medium' : 'low';
      const priorityLabel = s.priority === 1 ? '高' : s.priority === 2 ? '中' : '低';

      return `
      <div class="suggestion-item ${priorityClass}">
        <div class="suggestion-header">
          <span class="suggestion-type">${typeInfo.icon} ${index + 1}. ${typeInfo.label}</span>
          <span class="suggestion-priority ${priorityClass}">【${priorityLabel}】</span>
        </div>
        <p class="suggestion-message">${this.escapeHtml(s.message)}</p>
        <p class="suggestion-action">💡 ${this.escapeHtml(s.action)}</p>
        ${s.validated
          ? `<p class="suggestion-validated">✅ ${this.escapeHtml(s.impact || '已验证可行')}</p>`
          : `<p class="suggestion-unvalidated">⚠️ ${this.escapeHtml(s.impact || '需进一步验证')}</p>`}
      </div>`;
    }).join('');

    return `
    <div class="panel">
      <div class="panel-header collapsed">
        <span class="panel-title">💡 调整建议 (${suggestions.length} 项)</span>
        <span class="panel-toggle">▼</span>
      </div>
      <div class="panel-content">
        <div class="suggestion-list">
          ${suggestionItems}
        </div>
      </div>
    </div>`;
  }

  /**
   * 加载 HTML 模板
   */
  private loadTemplate(): string {
    try {
      if (fs.existsSync(this.templatePath)) {
        return fs.readFileSync(this.templatePath, 'utf-8');
      }
    } catch (e) {
      // 模板加载失败，使用内联模板
    }
    return this.getInlineTemplate();
  }

  /**
   * 获取内联模板（备用）
   */
  private getInlineTemplate(): string {
    // 返回基础 HTML 结构，不包含完整样式
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>排班冲突检测报告</title>
</head>
<body>
  <div class="container">{{CONTENT}}</div>
</body>
</html>`;
  }

  /**
   * 生成完整 HTML 报告
   */
  generateHtml(report: ConflictReport, suggestions: AdjustmentSuggestion[] = []): string {
    const template = this.loadTemplate();

    // 构建内容
    const header = this.renderHeader(report);
    const summaryCards = this.renderSummaryCards(report);
    const summaryChart = this.renderSummaryChart(report.violations);
    const violationsTable = this.renderViolationsTable(report.violations);
    const staffList = this.renderStaffList(report.violations);
    const ruleList = this.renderRuleList(report.violations);
    const suggestionsHtml = this.renderSuggestions(suggestions);

    // 组合主要内容区域
    let mainContent = header + summaryCards;

    if (report.violations.length > 0) {
      mainContent += summaryChart;
    }

    mainContent += violationsTable;

    if (report.violations.length > 0) {
      mainContent += staffList + ruleList;
    }

    if (suggestions.length > 0) {
      mainContent += suggestionsHtml;
    }

    // 如果模板中有 {{CONTENT}} 占位符，替换它
    if (template.includes('{{CONTENT}}')) {
      return template.replace('{{CONTENT}}', mainContent);
    }

    // 否则假设模板是完整的，直接替换 body 内容
    // 这个简单实现只在完全匹配的模板不存在时使用
    return template;
  }

  /**
   * 保存 HTML 到文件
   */
  saveHtml(filePath: string, html: string): void {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, html, 'utf-8');
  }

  /**
   * 格式化日期时间
   */
  private formatDateTime(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  }

  /**
   * HTML 转义
   */
  private escapeHtml(str: string): string {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

/**
 * 生成 HTML 报告的便捷函数
 */
export function generateHtmlReport(
  report: ConflictReport,
  suggestions: AdjustmentSuggestion[] = [],
  outputPath?: string
): string {
  const reporter = new HtmlReporter();
  const html = reporter.generateHtml(report, suggestions);

  if (outputPath) {
    reporter.saveHtml(outputPath, html);
  }

  return html;
}