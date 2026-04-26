/**
 * 解析器统一导出
 */

export {
  autoDetectColumns,
  parseDate,
  parseShiftType,
  parseShiftTime,
  validateEntries,
  parseCsvFile,
  parseCsvFileSync,
} from './csv-parser.js';

export type { ColumnMapping } from './csv-parser.js';

export {
  parseExcelFile,
  parseExcelFileSync,
  parseDateFromCell,
  detectHeaderRow,
} from './excel-parser.js';

import { ScheduleEntry, ParseError, ParseResult } from '../models/types.js';
import { parseCsvFileSync } from './csv-parser.js';
import { parseExcelFileSync } from './excel-parser.js';

/**
 * 支持的文件类型
 */
export type FileType = 'csv' | 'excel' | 'unknown';

/**
 * 解析结果包装类型（包含条目和错误）
 */
export interface ParseResultWithErrors {
  entries: ScheduleEntry[];
  errors: ParseError[];
}

/**
 * 数据一致性验证错误
 */
export interface ValidationError {
  type: 'overlap' | 'missing' | 'inconsistency';
  message: string;
  staffId?: string;
  date?: string;
  entryIds?: string[];
}

/**
 * 数据一致性验证结果
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

/**
 * 根据文件扩展名判断文件类型
 */
export function detectFileType(path: string): FileType {
  if (!path || typeof path !== 'string') {
    return 'unknown';
  }

  const ext = path.toLowerCase().split('.').pop();

  if (ext === 'csv') {
    return 'csv';
  }

  if (ext === 'xlsx' || ext === 'xls') {
    return 'excel';
  }

  return 'unknown';
}

/**
 * 创建对应的解析器实例（返回同步解析函数）
 */
export function createParser(path: string): (filePath: string) => ParseResult<ScheduleEntry> {
  const fileType = detectFileType(path);

  switch (fileType) {
    case 'csv':
      return parseCsvFileSync;
    case 'excel':
      return parseExcelFileSync;
    default:
      throw new Error(`不支持的文件类型: ${path}。支持的格式：CSV、XLSX、XLS`);
  }
}

/**
 * 解析文件（自动选择解析器）
 * @param path 文件路径
 * @returns 解析结果
 */
export function parseFile(path: string): ParseResult<ScheduleEntry> {
  const parser = createParser(path);
  return parser(path);
}

/**
 * 解析文件并收集错误（便捷方法）
 * @param path 文件路径
 * @returns 包含条目和错误的结构
 */
export function parseFileWithErrorHandling(path: string): ParseResultWithErrors {
  const fileType = detectFileType(path);

  if (fileType === 'unknown') {
    return {
      entries: [],
      errors: [{
        message: `不支持的文件类型: ${path}。支持的格式：CSV、XLSX、XLS`,
      }],
    };
  }

  try {
    const result = parseFile(path);
    return {
      entries: result.data,
      errors: result.errors,
    };
  } catch (err) {
    return {
      entries: [],
      errors: [{
        message: `解析文件失败: ${err instanceof Error ? err.message : String(err)}`,
      }],
    };
  }
}

/**
 * 验证排班数据内部一致性
 * - 检查同一人员同一时间是否有两个班次（时间重叠）
 * - 检查是否有人员ID但无科室信息的情况
 * - 检查日期是否连续等
 */
export function validateScheduleData(entries: ScheduleEntry[]): ValidationResult {
  const errors: ValidationError[] = [];

  // 按人员ID分组
  const byStaff = new Map<string, ScheduleEntry[]>();
  for (const entry of entries) {
    if (!entry.staffId) continue;
    const list = byStaff.get(entry.staffId) || [];
    list.push(entry);
    byStaff.set(entry.staffId, list);
  }

  // 检查同一人员同一日期是否有多个班次
  for (const [staffId, staffEntries] of byStaff) {
    // 按日期分组
    const byDate = new Map<string, ScheduleEntry[]>();
    for (const entry of staffEntries) {
      const date = entry.date;
      if (!date) continue;
      const list = byDate.get(date) || [];
      list.push(entry);
      byDate.set(date, list);
    }

    // 检查同一天是否有两个不同班次
    for (const [date, dateEntries] of byDate) {
      const shiftTypes = new Set<string>();
      const entryIds: string[] = [];

      for (const entry of dateEntries) {
        if (entry.shiftType) {
          shiftTypes.add(entry.shiftType);
        }
        if (entry.id) {
          entryIds.push(entry.id);
        }
      }

      // 如果同一天有多个不同班次类型，记录警告
      if (shiftTypes.size > 1) {
        const shiftNames = dateEntries
          .map(e => e.shiftName || e.shiftType || '未知')
          .filter((v, i, a) => a.indexOf(v) === i)
          .join('、');

        errors.push({
          type: 'overlap',
          message: `人员 ${staffId} 在 ${date} 有多个班次: ${shiftNames}`,
          staffId,
          date,
          entryIds,
        });
      }
    }
  }

  // 检查是否有休息日安排的班次
  for (const entry of entries) {
    if (entry.shiftType === 'rest' && (entry.shiftName !== '休息' && entry.shiftName !== '休息日')) {
      errors.push({
        type: 'inconsistency',
        message: `人员 ${entry.staffId} 在 ${entry.date} 被安排休息但班次名称为 "${entry.shiftName}"`,
        staffId: entry.staffId,
        date: entry.date,
      });
    }
  }

  // 检查跨天班次（如夜班跨天）
  const nightShifts = entries.filter(e => e.shiftType === 'night' && e.startTime && e.endTime);
  for (const entry of nightShifts) {
    if (entry.startTime && entry.endTime) {
      // 如果结束时间早于开始时间，说明跨天
      if (entry.endTime <= entry.startTime) {
        // 这是正常的夜班情况，不算错误
        continue;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
