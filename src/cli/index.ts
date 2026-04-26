/**
 * CLI 主程序
 * 命令行主程序，支持文件输入、规则配置、报告输出
 */

import { Command } from 'commander';
import picocolors from 'picocolors';
import * as fs from 'fs';
import * as path from 'path';

import type {
  ScheduleEntry,
  DutyRule,
  ConflictReport,
  AdjustmentSuggestion
} from '../models/types.js';
import { parseFileWithErrorHandling, validateScheduleData } from '../parsers/index.js';
import { ConflictDetector } from '../engine/conflict-detector.js';
import { defaultRules, getRuleDescriptions } from '../engine/rules.js';
import { generateSuggestions } from '../engine/advisor.js';
import { printConsoleReport } from '../reporters/console-reporter.js';
import { generateHtmlReport, HtmlReporter } from '../reporters/html-reporter.js';
import { generateJsonReport, saveJsonReport } from '../reporters/json-reporter.js';

const VERSION = '1.0.0';

/**
 * CLI 选项
 */
interface CommandLineOptions {
  file?: string;
  format?: string;
  output?: string;
  rules?: string;
  verbose?: boolean;
  listRules?: boolean;
  explainRule?: string;
}

/**
 * 解析命令行参数
 */
function parseArgs(): CommandLineOptions {
  const program = new Command();

  program
    .name('duty-detect')
    .description('排班冲突自动检测与优化系统 - 读取排班表，检测规则冲突')
    .version(VERSION)
    .option('-f, --file <path>', '排班表文件路径（CSV/Excel）')
    .option('-o, --format <type>', '输出格式: console/html/json', 'console')
    .option('-O, --output <path>', '输出文件路径')
    .option('-r, --rules <path>', '自定义规则配置文件路径')
    .option('-v, --verbose', '详细日志输出')
    .option('--list-rules', '列出所有可用的检测规则')
    .option('--explain-rule <ruleId>', '显示指定规则的详细说明');

  // 解析命令行参数
  program.parse(process.argv);
  const opts = program.opts();

  return {
    file: opts.file,
    format: opts.format || 'console',
    output: opts.output,
    rules: opts.rules,
    verbose: opts.verbose,
    listRules: opts.listRules,
    explainRule: opts.explainRule,
  };
}

/**
 * 检查必要参数存在、文件存在
 */
function validateArgs(options: CommandLineOptions): { valid: boolean; error?: string } {
  // 检查 --list-rules 和 --explain-rule 选项（这些不需要文件）
  if (options.listRules || options.explainRule) {
    return { valid: true };
  }

  if (!options.file) {
    return { valid: false, error: '错误: 必须指定排班表文件路径（使用 --file <path>）' };
  }

  if (!fs.existsSync(options.file)) {
    return { valid: false, error: `错误: 文件不存在 "${options.file}"` };
  }

  const ext = path.extname(options.file).toLowerCase();
  if (ext !== '.csv' && ext !== '.xlsx' && ext !== '.xls') {
    return { valid: false, error: `错误: 不支持的文件格式 "${ext}"。支持的格式：CSV、XLSX、XLS` };
  }

  if (options.rules && !fs.existsSync(options.rules)) {
    return { valid: false, error: `错误: 规则配置文件不存在 "${options.rules}"` };
  }

  return { valid: true };
}

/**
 * 加载排班文件
 */
function loadScheduleFile(filePath: string): { entries: ScheduleEntry[]; errors: string[] } {
  const result = parseFileWithErrorHandling(filePath);

  if (result.errors.length > 0) {
    const errorMessages = result.errors.map(e => `  - ${e.message}`).join('\n');
    return {
      entries: result.entries,
      errors: [`解析文件时出现以下错误:\n${errorMessages}`]
    };
  }

  if (result.entries.length === 0) {
    return {
      entries: [],
      errors: ['警告: 排班文件中没有找到有效的排班记录']
    };
  }

  // 验证数据一致性
  const validation = validateScheduleData(result.entries);
  const warnings = validation.errors.map(e => `  - ${e.message}`);

  return {
    entries: result.entries,
    errors: warnings
  };
}

/**
 * 加载规则配置
 */
function loadRulesConfig(configPath?: string): DutyRule[] {
  if (!configPath) {
    return [...defaultRules];
  }

  try {
    const content = fs.readFileSync(configPath, 'utf-8');
    const ext = path.extname(configPath).toLowerCase();

    if (ext === '.yaml' || ext === '.yml') {
      // 简单 YAML 解析（支持 enabled 字段）
      const lines = content.split('\n');
      const ruleEnabled: Record<string, boolean> = {};

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const colonIndex = trimmed.indexOf(':');
        if (colonIndex > 0) {
          const key = trimmed.substring(0, colonIndex).trim();
          const value = trimmed.substring(colonIndex + 1).trim().toLowerCase();

          if (key.startsWith('RULE_') && (value === 'true' || value === 'false')) {
            ruleEnabled[key] = value === 'true';
          }
        }
      }

      // 应用配置
      return defaultRules.map(rule => ({
        ...rule,
        enabled: ruleEnabled[rule.id] !== undefined ? ruleEnabled[rule.id] : rule.enabled
      }));
    } else if (ext === '.json') {
      // JSON 配置
      const config = JSON.parse(content);
      if (Array.isArray(config.rules)) {
        const ruleEnabled: Record<string, boolean> = {};
        for (const r of config.rules) {
          if (r.ruleId && typeof r.enabled === 'boolean') {
            ruleEnabled[r.ruleId] = r.enabled;
          }
        }
        return defaultRules.map(rule => ({
          ...rule,
          enabled: ruleEnabled[rule.id] !== undefined ? ruleEnabled[rule.id] : rule.enabled
        }));
      }
    }

    return [...defaultRules];
  } catch {
    console.warn(picocolors.yellow(`警告: 无法加载规则配置文件 "${configPath}"，使用默认规则集`));
    return [...defaultRules];
  }
}

/**
 * 运行冲突检测
 */
function runDetection(entries: ScheduleEntry[], rules: DutyRule[]): {
  report: ConflictReport;
  violations: ReturnType<ConflictDetector['detect']>;
} {
  const detector = new ConflictDetector();
  const violations = detector.detect(entries, rules);
  const report = detector.generateReport(entries, violations);

  return { report, violations };
}

/**
 * 生成指定格式的报告
 */
function generateReports(
  report: ConflictReport,
  suggestions: AdjustmentSuggestion[],
  format: string,
  outputPath?: string
): void {
  switch (format.toLowerCase()) {
    case 'console':
      printConsoleReport(report, suggestions);
      break;

    case 'html': {
      const htmlReporter = new HtmlReporter();
      if (outputPath) {
        const html = htmlReporter.generateHtml(report, suggestions);
        htmlReporter.saveHtml(outputPath, html);
        console.log(picocolors.green(`✅ HTML 报告已保存到: ${outputPath}`));
      } else {
        const html = generateHtmlReport(report, suggestions);
        console.log(html);
      }
      break;
    }

    case 'json':
      if (outputPath) {
        saveJsonReport(outputPath, report, suggestions);
        console.log(picocolors.green(`✅ JSON 报告已保存到: ${outputPath}`));
      } else {
        const json = generateJsonReport(report, suggestions);
        console.log(json);
      }
      break;

    default:
      console.error(picocolors.red(`错误: 不支持的输出格式 "${format}"`));
      console.log('支持的格式: console, html, json');
      process.exit(1);
  }
}

/**
 * 统一错误处理
 */
function handleError(error: string, exitCode: number = 1): never {
  console.error(picocolors.red(`❌ ${error}`));
  process.exit(exitCode);
}

/**
 * 列出所有可用的检测规则
 */
function listRules(): void {
  console.log(picocolors.bold('\n📋 可用的检测规则:'));
  console.log(picocolors.dim('─'.repeat(60)));

  const rules = getRuleDescriptions();
  const severityLabels: Record<string, string> = {
    error: picocolors.red('错误'),
    warn: picocolors.yellow('警告'),
    info: picocolors.blue('提示')
  };

  for (const rule of rules) {
    const severityLabel = severityLabels[rule.severity] || rule.severity;
    console.log(`\n${picocolors.bold(rule.name)} (${rule.id})`);
    console.log(`  ${picocolors.dim('严重级别:')} ${severityLabel}`);
    console.log(`  ${picocolors.dim('说明:')} ${rule.description}`);
  }

  console.log(picocolors.dim('\n─'.repeat(60)));
  console.log(picocolors.green(`共 ${rules.length} 条规则`));
}

/**
 * 显示指定规则的详细说明
 */
function explainRule(ruleId: string): void {
  const rules = getRuleDescriptions();
  const rule = rules.find(r => r.id === ruleId);

  if (!rule) {
    handleError(`未找到规则 "${ruleId}"`);
  }

  const severityLabels: Record<string, string> = {
    error: picocolors.red('错误'),
    warn: picocolors.yellow('警告'),
    info: picocolors.blue('提示')
  };

  console.log(picocolors.bold(`\n📖 规则详情: ${rule.name}`));
  console.log(picocolors.dim('─'.repeat(60)));
  console.log(`规则ID: ${rule.id}`);
  console.log(`严重级别: ${severityLabels[rule.severity] || rule.severity}`);
  console.log(`说明: ${rule.description}`);

  // 显示建议的处理方式
  const defaultRule = defaultRules.find(r => r.id === ruleId);
  if (defaultRule?.messageTemplate) {
    console.log(`提示模板: ${defaultRule.messageTemplate}`);
  }
}

/**
 * 主程序
 */
export async function runCli(): Promise<void> {
  const options = parseArgs();

  // 处理 --list-rules 选项
  if (options.listRules) {
    listRules();
    return;
  }

  // 处理 --explain-rule 选项
  if (options.explainRule) {
    explainRule(options.explainRule);
    return;
  }

  // 验证参数
  const validation = validateArgs(options);
  if (!validation.valid) {
    handleError(validation.error || '参数验证失败');
    return;
  }

  // 打印 Banner
  console.log(picocolors.bold(picocolors.cyan('╔══════════════════════════════════════════════════════════╗')));
  console.log(picocolors.bold(picocolors.cyan('║        排班冲突自动检测与优化系统                        ║')));
  console.log(picocolors.bold(picocolors.cyan('╚══════════════════════════════════════════════════════════╝')));
  console.log();
  console.log(picocolors.dim(`版本: ${VERSION}`));
  console.log(picocolors.dim(`文件: ${options.file}`));

  // 加载排班文件
  const { entries, errors: parseErrors } = loadScheduleFile(options.file!);

  // 显示解析警告
  if (parseErrors.length > 0) {
    console.log();
    console.log(picocolors.yellow('⚠️  解析警告:'));
    for (const err of parseErrors) {
      console.log(picocolors.yellow(err));
    }
  }

  if (entries.length === 0) {
    handleError('没有找到有效的排班记录', 0);
    return;
  }

  console.log(picocolors.dim(`已加载 ${entries.length} 条排班记录`));

  // 加载规则
  const rules = loadRulesConfig(options.rules);
  const enabledRules = rules.filter(r => r.enabled);
  console.log(picocolors.dim(`已加载 ${enabledRules.length} 条规则（共 ${rules.length} 条）`));

  // 运行检测
  console.log();
  console.log(picocolors.blue('🔍 正在检测排班冲突...'));

  const { report, violations } = runDetection(entries, rules);

  console.log(picocolors.blue('✅ 检测完成'));

  // 生成调整建议
  console.log(picocolors.blue('💡 正在生成调整建议...'));
  const suggestions = generateSuggestions(violations, entries);
  console.log(picocolors.blue('✅ 建议生成完成'));

  // 输出报告
  console.log();
  generateReports(report, suggestions, options.format || 'console', options.output);

  // 如果有违规，显示摘要（printConsoleReport 已经打印了汇总，此处不再重复）
  // 注意：runCli 末尾的摘要仅在有违规时显示，用于补充 printConsoleReport 的信息
}

// 注意: 当此模块作为主入口运行时（如 node dist/cli/index.js），
// 应通过 src/index.ts 入口执行，避免重复调用 runCli()
// 若需要直接运行 cli 模块，请使用: node dist/index.js