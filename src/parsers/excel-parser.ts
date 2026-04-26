/**
 * Excel 排班表解析器
 * 支持 .xlsx/.xls 格式，自动检测表头行、列名映射、日期格式
 */

import * as XLSX from 'xlsx';
import { readFileSync, existsSync } from 'fs';
import { ScheduleEntry, ParseError, ParseResult } from '../models/types.js';
import {
  autoDetectColumns,
  parseDate,
  parseShiftType,
  parseShiftTime,
  validateEntries,
  ColumnMapping,
} from './csv-parser.js';

/**
 * 解析 Excel 日期单元格
 * Excel 日期存储为序列号（1900-01-01 起），或者文本格式
 */
export function parseDateFromCell(cellValue: unknown): string | null {
  if (cellValue === null || cellValue === undefined || cellValue === '') {
    return null;
  }

  // 如果是数字，Excel 日期序列号
  if (typeof cellValue === 'number') {
    // Excel 日期序列号：1900-01-01 是 1
    // 但 Excel 有一个 bug：1900 年被错误地当作闰年，所以序列号 60 = 1900-02-29（不存在）
    // 我们使用 JS Date 转换
    try {
      const excelEpoch = new Date(1899, 11, 30); // 1900-01-01 = 序列号 1
      const date = new Date(excelEpoch.getTime() + cellValue * 24 * 60 * 60 * 1000);
      if (!isNaN(date.getTime())) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      }
    } catch {
      return null;
    }
  }

  // 如果是字符串，尝试用 parseDate 解析
  if (typeof cellValue === 'string') {
    return parseDate(cellValue);
  }

  return null;
}

/**
 * 自动检测表头所在行
 * 扫描前若干行，找到包含关键列名的行
 */
export function detectHeaderRow(
  sheetData: string[][],
  minRow = 0,
  maxRow = 10
): { headerRow: number; mapping: ColumnMapping } | null {
  for (let i = minRow; i <= maxRow && i < sheetData.length; i++) {
    const row = sheetData[i];
    const headers = row.map(cell => String(cell ?? '').trim());
    const mapping = autoDetectColumns(headers);

    // 需要至少识别出 3 个关键列才认为是表头行
    let matchCount = 0;
    if (mapping.staffId !== null) matchCount++;
    if (mapping.staffName !== null) matchCount++;
    if (mapping.date !== null) matchCount++;
    if (mapping.shiftName !== null) matchCount++;

    if (matchCount >= 3) {
      return { headerRow: i, mapping };
    }
  }

  // 找不到合适的表头行，尝试第一行
  if (sheetData.length > 0) {
    const headers = sheetData[0].map(cell => String(cell ?? '').trim());
    const mapping = autoDetectColumns(headers);
    return { headerRow: 0, mapping };
  }

  return null;
}

/**
 * 解析 Excel 文件
 */
export async function parseExcelFile(
  filePath: string
): Promise<ParseResult<ScheduleEntry>> {
  return parseExcelFileImpl(filePath);
}

/**
 * Excel 文件解析实现
 */
function parseExcelFileImpl(filePath: string): ParseResult<ScheduleEntry> {
  const errors: ParseError[] = [];

  if (!existsSync(filePath)) {
    errors.push({
      message: `文件不存在: ${filePath}`,
    });
    return { data: [], errors };
  }

  try {
    // 读取 Excel 文件
    const buffer = readFileSync(filePath);
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });

    // 获取所有 sheet 名称
    const sheetNames = workbook.SheetNames;
    if (sheetNames.length === 0) {
      errors.push({
        message: 'Excel 文件不包含任何工作表',
      });
      return { data: [], errors };
    }

    // 尝试找到包含排班数据的 sheet
    let targetSheet: XLSX.WorkSheet | null = null;

    // 优先查找常见 sheet 名称
    const preferredNames = ['排班', 'schedule', 'duty', '班表', '排班表'];
    for (const name of preferredNames) {
      const idx = sheetNames.findIndex(
        s => s.toLowerCase().includes(name.toLowerCase())
      );
      if (idx >= 0) {
        targetSheet = workbook.Sheets[sheetNames[idx]];
        break;
      }
    }

    // 如果没找到，使用第一个有数据的 sheet
    if (!targetSheet) {
      for (const name of sheetNames) {
        const sheet = workbook.Sheets[name];
        const range = XLSX.utils.decode_range(sheet['!ref'] || '');
        if (range.e.r > 0 && range.e.c > 0) {
          targetSheet = sheet;
          break;
        }
      }
    }

    if (!targetSheet) {
      errors.push({
        message: '无法找到包含数据的工作表',
      });
      return { data: [], errors };
    }

    // 转换为二维数组
    const sheetData: (string | number | null)[][] = XLSX.utils.sheet_to_json(
      targetSheet,
      { header: 1, defval: null, raw: false }
    ) as (string | number | null)[][];

    if (sheetData.length === 0) {
      errors.push({
        message: '工作表为空',
      });
      return { data: [], errors };
    }

    // 检测表头行
    const headerResult = detectHeaderRow(sheetData.map(row => row.map(c => String(c ?? ''))));
    if (!headerResult) {
      errors.push({
        message: '无法自动识别表头行',
      });
      return { data: [], errors };
    }

    const { headerRow } = headerResult;

    // 构建列索引映射
    const range = XLSX.utils.decode_range(targetSheet['!ref'] || 'A1');
    const columnIndexMap: ColumnMapping = {
      staffId: null,
      staffName: null,
      department: null,
      shiftName: null,
      date: null,
      startTime: null,
      endTime: null,
    };

    for (let colIndex = range.s.c; colIndex <= range.e.c; colIndex++) {
      const headerCellValue = sheetData[headerRow]?.[colIndex];
      if (headerCellValue === null || headerCellValue === undefined) continue;

      const headerValue = String(headerCellValue).trim().toLowerCase();

      // staffId
      if (columnIndexMap.staffId === null) {
        const patterns = ['工号', '编号', 'id', 'staff_id', 'employee_id', '人员编号', '职工号'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.staffId = String(colIndex);
        }
      }

      // staffName
      if (columnIndexMap.staffName === null) {
        const patterns = ['姓名', '名称', 'name', 'staff_name', 'employee_name', '人员姓名'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.staffName = String(colIndex);
        }
      }

      // department
      if (columnIndexMap.department === null) {
        const patterns = ['科室', '部门', 'department', 'dept', '科室名称', '所属科室'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.department = String(colIndex);
        }
      }

      // shiftName
      if (columnIndexMap.shiftName === null) {
        const patterns = ['班次', '班别', 'shift', 'shift_name', '班次名称', '班'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.shiftName = String(colIndex);
        }
      }

      // date
      if (columnIndexMap.date === null) {
        const patterns = ['日期', 'date', 'shift_date', '排班日期', '班次日期'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.date = String(colIndex);
        }
      }

      // startTime
      if (columnIndexMap.startTime === null) {
        const patterns = ['开始时间', 'start_time', 'start', '上班时间', '开始'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.startTime = String(colIndex);
        }
      }

      // endTime
      if (columnIndexMap.endTime === null) {
        const patterns = ['结束时间', 'end_time', 'end', '下班时间', '结束'];
        if (patterns.some(p => headerValue === p.toLowerCase() || headerValue.includes(p.toLowerCase()))) {
          columnIndexMap.endTime = String(colIndex);
        }
      }
    }

    // 验证必要的列
    const missingColumns: string[] = [];
    if (columnIndexMap.staffId === null) missingColumns.push('工号/编号');
    if (columnIndexMap.date === null) missingColumns.push('日期');
    if (columnIndexMap.shiftName === null) missingColumns.push('班次');

    if (missingColumns.length > 0) {
      errors.push({
        message: `无法自动识别必要列: ${missingColumns.join(', ')}`,
      });
    }

    // 解析数据行
    const entries: ScheduleEntry[] = [];

    for (let rowIndex = headerRow + 1; rowIndex < sheetData.length; rowIndex++) {
      const row = sheetData[rowIndex];
      if (!row || row.length === 0) continue;

      // 检查是否为空行
      const isEmptyRow = row.every(cell => cell === null || cell === undefined || cell === '');
      if (isEmptyRow) continue;

      try {
        const getValue = (colIndex: string | null): string => {
          if (colIndex === null) return '';
          const idx = parseInt(colIndex, 10);
          const cellValue = row[idx];
          if (cellValue === null || cellValue === undefined) return '';
          if (typeof cellValue === 'number') {
            // 检查是否是日期
            if (cellValue > 25569 && cellValue < 2958465) {
              // Excel 日期序列号范围（约 1970-01-01 到 9999-12-31）
              const parsed = parseDateFromCell(cellValue);
              return parsed || String(cellValue);
            }
            return String(cellValue);
          }
          return String(cellValue).trim();
        };

        const staffIdValue = getValue(columnIndexMap.staffId);
        const dateValue = getValue(columnIndexMap.date);
        const shiftNameValue = getValue(columnIndexMap.shiftName);

        const entry: ScheduleEntry = {
          staffId: staffIdValue,
          staffName: columnIndexMap.staffName ? getValue(columnIndexMap.staffName) : undefined,
          department: columnIndexMap.department ? getValue(columnIndexMap.department) : undefined,
          shiftName: shiftNameValue,
          date: dateValue,
          startTime: columnIndexMap.startTime ? getValue(columnIndexMap.startTime) : undefined,
          endTime: columnIndexMap.endTime ? getValue(columnIndexMap.endTime) : undefined,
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

        // 解析日期
        if (entry.date) {
          const parsedDate = parseDateFromCell(entry.date);
          if (parsedDate) {
            entry.date = parsedDate;
          } else {
            // 尝试 parseDate
            const dateOnly = parseDate(entry.date);
            if (dateOnly) {
              entry.date = dateOnly;
            }
          }
        }

        // 推断班次类型
        if (entry.shiftName) {
          entry.shiftType = parseShiftType(entry.shiftName);
        }

        entries.push(entry);
      } catch (err) {
        errors.push({
          row: rowIndex + 1,
          message: `第 ${rowIndex + 1} 行解析错误: ${err instanceof Error ? err.message : String(err)}`,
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
        totalRows: sheetData.length - headerRow - 1,
        parsedRows: validEntries.length,
        fileType: 'excel',
        fileName: filePath.split(/[\\/]/).pop(),
      },
    };
  } catch (err) {
    errors.push({
      message: `Excel 解析失败: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { data: [], errors };
  }
}

/**
 * 同步版本的 Excel 解析（用于 CLI）
 */
export function parseExcelFileSync(filePath: string): ParseResult<ScheduleEntry> {
  return parseExcelFileImpl(filePath);
}