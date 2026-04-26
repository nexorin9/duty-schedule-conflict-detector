/**
 * CSV 排班表解析器
 * 支持多种列名变体、日期格式、编码自动检测
 */

import { parse } from 'csv-parse';
import { readFileSync, existsSync } from 'fs';
import { ScheduleEntry, ShiftType, ParseError, ParseResult } from '../models/types.js';

/** 列名变体映射 */
export interface ColumnMapping {
  staffId: string | null;
  staffName: string | null;
  department: string | null;
  shiftName: string | null;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
}

/** CSV 原始行数据 */
interface RawRow {
  [key: string]: string;
}

/**
 * 自动检测列名映射
 * 支持中英文列名变体
 */
export function autoDetectColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    staffId: null,
    staffName: null,
    department: null,
    shiftName: null,
    date: null,
    startTime: null,
    endTime: null,
  };

  const staffIdPatterns = ['工号', '编号', 'id', 'staff_id', 'employee_id', '人员编号', '职工号'];
  const staffNamePatterns = ['姓名', '名称', 'name', 'staff_name', 'employee_name', '人员姓名'];
  const departmentPatterns = ['科室', '部门', 'department', 'dept', '科室名称', '所属科室'];
  const shiftNamePatterns = ['班次', '班别', 'shift', 'shift_name', '班次名称', '班'];
  const datePatterns = ['日期', 'date', 'shift_date', '排班日期', '班次日期'];
  const startTimePatterns = ['开始时间', 'start_time', 'start', '上班时间', '开始'];
  const endTimePatterns = ['结束时间', 'end_time', 'end', '下班时间', '结束'];

  const findMatch = (header: string, patterns: string[]): boolean => {
    const h = header.trim().toLowerCase();
    return patterns.some(p => h === p.toLowerCase() || h.includes(p.toLowerCase()));
  };

  for (const header of headers) {
    if (mapping.staffId === null && findMatch(header, staffIdPatterns)) {
      mapping.staffId = header;
    } else if (mapping.staffName === null && findMatch(header, staffNamePatterns)) {
      mapping.staffName = header;
    } else if (mapping.department === null && findMatch(header, departmentPatterns)) {
      mapping.department = header;
    } else if (mapping.shiftName === null && findMatch(header, shiftNamePatterns)) {
      mapping.shiftName = header;
    } else if (mapping.date === null && findMatch(header, datePatterns)) {
      mapping.date = header;
    } else if (mapping.startTime === null && findMatch(header, startTimePatterns)) {
      mapping.startTime = header;
    } else if (mapping.endTime === null && findMatch(header, endTimePatterns)) {
      mapping.endTime = header;
    }
  }

  return mapping;
}

/**
 * 解析多种日期格式
 * 支持：YYYY-MM-DD, YYYY/MM/DD, MM-DD, MM/DD, YYYYMMDD
 */
export function parseDate(dateStr: string): string | null {
  if (!dateStr || dateStr.trim() === '') {
    return null;
  }

  const d = dateStr.trim();

  // YYYY-MM-DD 或 YYYY/MM/DD
  const fullDateMatch = d.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (fullDateMatch) {
    const [, year, month, day] = fullDateMatch;
    const m = parseInt(month, 10);
    const dy = parseInt(day, 10);
    if (m >= 1 && m <= 12 && dy >= 1 && dy <= 31) {
      return `${year}-${String(m).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
  }

  // MM-DD 或 MM/DD (使用当前年份)
  const monthDayMatch = d.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (monthDayMatch) {
    const [, month, day] = monthDayMatch;
    const m = parseInt(month, 10);
    const dy = parseInt(day, 10);
    if (m >= 1 && m <= 12 && dy >= 1 && dy <= 31) {
      const year = new Date().getFullYear();
      return `${year}-${String(m).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
  }

  // YYYYMMDD
  const compactMatch = d.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (compactMatch) {
    const [, year, month, day] = compactMatch;
    const m = parseInt(month, 10);
    const dy = parseInt(day, 10);
    if (m >= 1 && m <= 12 && dy >= 1 && dy <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  return null;
}

/**
 * 从班次名称推断班次类型
 */
export function parseShiftType(shiftName: string): ShiftType {
  if (!shiftName || shiftName.trim() === '') {
    return 'day';
  }

  const name = shiftName.trim().toLowerCase();

  // 夜班
  if (name.includes('夜') || name.includes('night')) {
    return 'night';
  }

  // 急诊
  if (name.includes('急诊') || name.includes('emergency') || name.includes('急')) {
    return 'emergency';
  }

  // 门诊
  if (name.includes('门诊') || name.includes('outpatient') || name.includes('外')) {
    return 'outpatient';
  }

  // 值班
  if (name.includes('值班') || name.includes('oncall') || name.includes('call')) {
    return 'oncall';
  }

  // 休息
  if (name.includes('休息') || name.includes('rest') || name.includes('休')) {
    return 'rest';
  }

  // 白班/默认
  return 'day';
}

/**
 * 解析班次时间
 * 支持格式：HH:mm, HH:mm:ss, HHmm
 */
export function parseShiftTime(timeStr: string): { start: string; end: string } | null {
  if (!timeStr || timeStr.trim() === '') {
    return null;
  }

  // 可能是 "08:00-17:00" 或 "08:00" 格式
  const rangeMatch = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?[-~至到](\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (rangeMatch) {
    const [, startH, startM, endH, endM] = rangeMatch;
    return {
      start: `${String(startH).padStart(2, '0')}:${startM}`,
      end: `${String(endH).padStart(2, '0')}:${endM}`,
    };
  }

  // 单个时间 HH:mm
  const singleMatch = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (singleMatch) {
    const [, h, m] = singleMatch;
    return {
      start: `${String(h).padStart(2, '0')}:${m}`,
      end: '',
    };
  }

  return null;
}

/**
 * 检测文件编码并返回内容
 * 简单检测：检查是否包含 UTF-8 BOM
 */
function getFileContent(buffer: Buffer): string {
  // UTF-8 BOM
  if (buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    return buffer.slice(3).toString('utf-8');
  }

  // 默认返回 UTF-8
  return buffer.toString('utf-8');
}

/**
 * 验证排班条目
 */
export function validateEntries(
  entries: ScheduleEntry[],
  errors: ParseError[]
): { validEntries: ScheduleEntry[]; errors: ParseError[] } {
  const validEntries: ScheduleEntry[] = [];
  const localErrors = [...errors];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const rowNum = i + 2; // CSV header is row 1, data starts at row 2

    if (!entry.staffId || entry.staffId.trim() === '') {
      localErrors.push({
        row: rowNum,
        column: 'staffId',
        message: `第 ${rowNum} 行：缺少人员编号`,
        rawData: JSON.stringify(entry),
      });
      continue;
    }

    if (!entry.date || entry.date.trim() === '') {
      localErrors.push({
        row: rowNum,
        column: 'date',
        message: `第 ${rowNum} 行：缺少日期`,
        rawData: JSON.stringify(entry),
      });
      continue;
    }

    // 验证日期格式
    const parsedDate = parseDate(entry.date);
    if (!parsedDate) {
      localErrors.push({
        row: rowNum,
        column: 'date',
        message: `第 ${rowNum} 行：日期格式无效 "${entry.date}"`,
        rawData: JSON.stringify(entry),
      });
      continue;
    }

    // 验证班次名称
    if (!entry.shiftName || entry.shiftName.trim() === '') {
      localErrors.push({
        row: rowNum,
        column: 'shiftName',
        message: `第 ${rowNum} 行：缺少班次名称`,
        rawData: JSON.stringify(entry),
      });
      continue;
    }

    // 推断班次类型
    if (!entry.shiftType) {
      entry.shiftType = parseShiftType(entry.shiftName);
    }

    // 更新为标准化的日期格式
    entry.date = parsedDate;

    validEntries.push(entry);
  }

  return { validEntries, errors: localErrors };
}

/**
 * 解析 CSV 文件
 */
export async function parseCsvFile(
  filePath: string
): Promise<ParseResult<ScheduleEntry>> {
  const errors: ParseError[] = [];

  if (!existsSync(filePath)) {
    errors.push({
      message: `文件不存在: ${filePath}`,
    });
    return { data: [], errors };
  }

  try {
    // 读取文件并检测编码
    const fileContent = readFileSync(filePath);
    const content = getFileContent(fileContent);

    // 解析 CSV
    const records: RawRow[] = [];
    const parser = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    });

    for await (const record of parser) {
      records.push(record as RawRow);
    }

    if (records.length === 0) {
      errors.push({
        message: 'CSV 文件为空或不包含有效数据',
      });
      return { data: [], errors };
    }

    // 自动检测列名映射
    const headers = Object.keys(records[0]);
    const mapping = autoDetectColumns(headers);

    // 验证必要的列
    const missingColumns: string[] = [];
    if (mapping.staffId === null) missingColumns.push('工号/编号');
    if (mapping.date === null) missingColumns.push('日期');
    if (mapping.shiftName === null) missingColumns.push('班次');

    if (missingColumns.length > 0) {
      errors.push({
        message: `无法自动识别必要列: ${missingColumns.join(', ')}`,
      });
    }

    // 解析每行数据
    const entries: ScheduleEntry[] = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 2;

      try {
        const entry: ScheduleEntry = {
          staffId: mapping.staffId ? (row[mapping.staffId] || '').trim() : '',
          staffName: mapping.staffName ? (row[mapping.staffName] || '').trim() : undefined,
          department: mapping.department ? (row[mapping.department] || '').trim() : undefined,
          shiftName: mapping.shiftName ? (row[mapping.shiftName] || '').trim() : '',
          date: mapping.date ? (row[mapping.date] || '').trim() : '',
          startTime: mapping.startTime ? (row[mapping.startTime] || '').trim() : undefined,
          endTime: mapping.endTime ? (row[mapping.endTime] || '').trim() : undefined,
        };

        // 解析班次时间
        if (entry.startTime) {
          const timeResult = parseShiftTime(entry.startTime);
          if (timeResult) {
            entry.startTime = timeResult.start;
            if (timeResult.end) {
              entry.endTime = timeResult.end;
            }
          }
        }

        // 解析班次类型
        if (entry.shiftName) {
          entry.shiftType = parseShiftType(entry.shiftName);
        }

        entries.push(entry);
      } catch (err) {
        errors.push({
          row: rowNum,
          message: `第 ${rowNum} 行解析错误: ${err instanceof Error ? err.message : String(err)}`,
          rawData: JSON.stringify(row),
        });
      }
    }

    // 验证条目
    const { validEntries, errors: validationErrors } = validateEntries(entries, errors);
    const allErrors = [...errors, ...validationErrors];

    return {
      data: validEntries,
      errors: allErrors,
      metadata: {
        totalRows: records.length,
        parsedRows: validEntries.length,
        fileType: 'csv',
        fileName: filePath.split(/[\\/]/).pop(),
      },
    };
  } catch (err) {
    errors.push({
      message: `CSV 解析失败: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { data: [], errors };
  }
}

/**
 * 简单的同步 CSV 解析（用于 CLI）
 * csv-parse 流式 API 无法同步使用，手动解析简单 CSV
 */
function parseCsvSync(content: string): RawRow[] {
  const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) return [];

  const headers = parseCSVLine(lines[0]);
  const records: RawRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: RawRow = {};
    headers.forEach((header, idx) => {
      if (values[idx] !== undefined) {
        row[header] = values[idx];
      }
    });
    records.push(row);
  }

  return records;
}

/**
 * 解析单行 CSV，处理引号和逗号
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        current += '"';
        i++; // skip next quote
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * 同步版本的 CSV 解析（用于 CLI）
 */
export function parseCsvFileSync(filePath: string): ParseResult<ScheduleEntry> {
  const errors: ParseError[] = [];

  if (!existsSync(filePath)) {
    errors.push({
      message: `文件不存在: ${filePath}`,
    });
    return { data: [], errors };
  }

  try {
    const fileContent = readFileSync(filePath);
    const content = getFileContent(fileContent);

    // 使用简单同步解析
    const records = parseCsvSync(content);

    if (records.length === 0) {
      errors.push({
        message: 'CSV 文件为空或不包含有效数据',
      });
      return { data: [], errors };
    }

    const headers = Object.keys(records[0]);
    const mapping = autoDetectColumns(headers);

    const missingColumns: string[] = [];
    if (mapping.staffId === null) missingColumns.push('工号/编号');
    if (mapping.date === null) missingColumns.push('日期');
    if (mapping.shiftName === null) missingColumns.push('班次');

    if (missingColumns.length > 0) {
      errors.push({
        message: `无法自动识别必要列: ${missingColumns.join(', ')}`,
      });
    }

    const entries: ScheduleEntry[] = [];

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      const rowNum = i + 2;

      try {
        const entry: ScheduleEntry = {
          staffId: mapping.staffId ? (row[mapping.staffId] || '').trim() : '',
          staffName: mapping.staffName ? (row[mapping.staffName] || '').trim() : undefined,
          department: mapping.department ? (row[mapping.department] || '').trim() : undefined,
          shiftName: mapping.shiftName ? (row[mapping.shiftName] || '').trim() : '',
          date: mapping.date ? (row[mapping.date] || '').trim() : '',
          startTime: mapping.startTime ? (row[mapping.startTime] || '').trim() : undefined,
          endTime: mapping.endTime ? (row[mapping.endTime] || '').trim() : undefined,
        };

        if (entry.startTime) {
          const timeResult = parseShiftTime(entry.startTime);
          if (timeResult) {
            entry.startTime = timeResult.start;
            if (timeResult.end) {
              entry.endTime = timeResult.end;
            }
          }
        }

        if (entry.shiftName) {
          entry.shiftType = parseShiftType(entry.shiftName);
        }

        entries.push(entry);
      } catch (err) {
        errors.push({
          row: rowNum,
          message: `第 ${rowNum} 行解析错误: ${err instanceof Error ? err.message : String(err)}`,
          rawData: JSON.stringify(row),
        });
      }
    }

    const { validEntries, errors: validationErrors } = validateEntries(entries, errors);
    const allErrors = [...errors, ...validationErrors];

    return {
      data: validEntries,
      errors: allErrors,
      metadata: {
        totalRows: records.length,
        parsedRows: validEntries.length,
        fileType: 'csv',
        fileName: filePath.split(/[\\/]/).pop(),
      },
    };
  } catch (err) {
    errors.push({
      message: `CSV 解析失败: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { data: [], errors };
  }
}
