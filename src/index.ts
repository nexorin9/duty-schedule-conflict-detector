/**
 * 排班冲突自动检测与优化系统
 * 主入口文件
 */

export { runCli } from './cli/index.js';
export { ConflictDetector } from './engine/conflict-detector.js';
export { defaultRules, getRuleDescriptions } from './engine/rules.js';
export { generateSuggestions } from './engine/advisor.js';
export { parseFileWithErrorHandling, validateScheduleData } from './parsers/index.js';
export { printConsoleReport } from './reporters/console-reporter.js';
export { generateHtmlReport, HtmlReporter } from './reporters/html-reporter.js';
export { generateJsonReport, saveJsonReport } from './reporters/json-reporter.js';

// 直接运行时执行 CLI
import { runCli } from './cli/index.js';
runCli();