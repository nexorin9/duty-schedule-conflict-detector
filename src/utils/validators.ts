/**
 * 数据验证工具
 * 验证排班数据的完整性、一致性和正确性
 */

import type { ScheduleEntry, Staff, Shift } from '../models/types.js';

/**
 * 验证结果类
 */
export class ValidationResult {
  /** 是否通过验证 */
  passed: boolean;
  /** 字段名 */
  field: string;
  /** 验证消息 */
  message: string;
  /** 关联的记录ID（可选） */
  recordId?: string;
  /** 违规严重程度 */
  severity: 'info' | 'warn' | 'error';

  constructor(
    passed: boolean,
    field: string,
    message: string,
    severity: 'info' | 'warn' | 'error' = 'error',
    recordId?: string
  ) {
    this.passed = passed;
    this.field = field;
    this.message = message;
    this.severity = severity;
    this.recordId = recordId;
  }
}

/**
 * 验证工号格式
 * 支持格式：纯数字、字母数字组合、带前缀等
 */
export function validateStaffId(id: string): ValidationResult {
  if (!id || id.trim() === '') {
    return new ValidationResult(false, 'staffId', '工号不能为空', 'error');
  }

  const trimmed = id.trim();

  // 常见工号格式：纯数字、最多12位、字母数字组合
  const validPatterns = [
    /^\d{1,12}$/,                    // 纯数字，最多12位
    /^[A-Z]{0,3}\d{1,10}$/i,         // 可选字母前缀+数字
    /^[A-Z0-9]{1,15}$/i,             // 字母数字组合
  ];

  const isValid = validPatterns.some(pattern => pattern.test(trimmed));

  if (!isValid) {
    return new ValidationResult(
      false,
      'staffId',
      `工号格式不正确: "${trimmed}"，建议使用纯数字或字母数字组合（最多15个字符）`,
      'warn',
      trimmed
    );
  }

  return new ValidationResult(true, 'staffId', '工号格式正确', 'info', trimmed);
}

/**
 * 验证日期范围连续性
 * 检查日期列表是否有断档或无效日期
 */
export function validateDateRange(dates: string[]): ValidationResult[] {
  const results: ValidationResult[] = [];

  if (!dates || dates.length === 0) {
    results.push(new ValidationResult(false, 'dateRange', '日期列表为空', 'error'));
    return results;
  }

  // 解析并排序日期
  const parsedDates: { str: string; date: Date }[] = [];
  for (const dateStr of dates) {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      results.push(new ValidationResult(
        false,
        'dateRange',
        `无效的日期格式: "${dateStr}"`,
        'error'
      ));
      continue;
    }
    parsedDates.push({ str: dateStr, date });
  }

  if (parsedDates.length === 0) {
    results.push(new ValidationResult(false, 'dateRange', '没有有效的日期', 'error'));
    return results;
  }

  // 按日期排序
  parsedDates.sort((a, b) => a.date.getTime() - b.date.getTime());

  // 检查相邻日期间隔是否合理（超过31天给出警告）
  for (let i = 1; i < parsedDates.length; i++) {
    const prev = parsedDates[i - 1].date;
    const curr = parsedDates[i].date;
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));

    if (diffDays > 31) {
      results.push(new ValidationResult(
        false,
        'dateRange',
        `日期断档: ${parsedDates[i - 1].str} 到 ${parsedDates[i].str} 间隔 ${diffDays} 天`,
        'warn'
      ));
    }
  }

  // 检查日期是否在合理范围内（未来不超过1年）
  const now = new Date();
  const oneYearLater = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());

  for (const { str, date } of parsedDates) {
    if (date > oneYearLater) {
      results.push(new ValidationResult(
        false,
        'dateRange',
        `日期超出合理范围: ${str}（未来超过1年）`,
        'warn'
      ));
    }
  }

  if (results.length === 0) {
    results.push(new ValidationResult(
      true,
      'dateRange',
      `日期范围正常，共 ${parsedDates.length} 天`,
      'info'
    ));
  }

  return results;
}

/**
 * 检查同一人员同一时间是否有重叠班次
 */
export function validateShiftOverlap(entries: ScheduleEntry[]): ValidationResult[] {
  const results: ValidationResult[] = [];

  if (!entries || entries.length === 0) {
    return results;
  }

  // 按人员分组
  const staffEntries = new Map<string, ScheduleEntry[]>();
  for (const entry of entries) {
    const staffId = entry.staffId;
    if (!staffEntries.has(staffId)) {
      staffEntries.set(staffId, []);
    }
    staffEntries.get(staffId)!.push(entry);
  }

  // 检查每个人员的班次重叠
  for (const [staffId, staffEntriesList] of staffEntries) {
    // 按日期分组
    const dateEntries = new Map<string, ScheduleEntry[]>();
    for (const entry of staffEntriesList) {
      const date = entry.date;
      if (!dateEntries.has(date)) {
        dateEntries.set(date, []);
      }
      dateEntries.get(date)!.push(entry);
    }

    // 检查每天的重叠
    for (const [date, dayEntries] of dateEntries) {
      if (dayEntries.length < 2) continue;

      // 按开始时间排序
      dayEntries.sort((a, b) => {
        const aStart = a.startTime || '00:00';
        const bStart = b.startTime || '00:00';
        return aStart.localeCompare(bStart);
      });

      for (let i = 1; i < dayEntries.length; i++) {
        const prev = dayEntries[i - 1];
        const curr = dayEntries[i];

        const prevEnd = prev.endTime || '23:59';
        const currStart = curr.startTime || '00:00';

        if (currStart < prevEnd) {
          const prevShift = prev.shiftName || prev.shiftType || '未知班次';
          const currShift = curr.shiftName || curr.shiftType || '未知班次';
          results.push(new ValidationResult(
            false,
            'shiftOverlap',
            `人员 ${staffId} 在 ${date} 有班次时间重叠: ${prevShift}(${prev.startTime || '?'}-${prevEnd}) 与 ${currShift}(${currStart}-${curr.endTime || '?'})`,
            'error',
            staffId
          ));
        }
      }
    }
  }

  return results;
}

/**
 * 检查科室名称一致性
 * 同一人员在不同记录中科室名称应该一致
 */
export function validateDepartmentConsistency(entries: ScheduleEntry[]): ValidationResult[] {
  const results: ValidationResult[] = [];

  if (!entries || entries.length === 0) {
    return results;
  }

  // 按人员ID分组，检查科室一致性
  const staffDepts = new Map<string, Map<string, string[]>>();

  for (const entry of entries) {
    const staffId = entry.staffId;
    if (!staffId) continue;

    const dept = entry.department || '未指定科室';

    if (!staffDepts.has(staffId)) {
      staffDepts.set(staffId, new Map());
    }

    const deptMap = staffDepts.get(staffId)!;
    if (!deptMap.has(dept)) {
      deptMap.set(dept, []);
    }
    deptMap.get(dept)!.push(entry.date);
  }

  // 检查每人是否有多个不同科室
  for (const [staffId, deptMap] of staffDepts) {
    if (deptMap.size > 1) {
      const deptCount: Record<string, number> = {};
      for (const [dept, dates] of deptMap) {
        deptCount[dept] = dates.length;
      }

      const deptList = Object.entries(deptCount)
        .map(([dept, count]) => `${dept}(${count}条记录)`)
        .join('、');

      results.push(new ValidationResult(
        false,
        'departmentConsistency',
        `人员 ${staffId} 存在 ${deptMap.size} 个不同科室: ${deptList}`,
        'warn',
        staffId
      ));
    }
  }

  return results;
}

/**
 * 验证班次时间逻辑（开始时间 < 结束时间）
 */
export function validateShiftTime(shift: Shift): ValidationResult {
  if (!shift) {
    return new ValidationResult(false, 'shiftTime', '班次信息为空', 'error');
  }

  const { startTime, endTime, name } = shift;

  if (!startTime || !endTime) {
    return new ValidationResult(
      false,
      'shiftTime',
      `班次 "${name || '未知'}" 缺少开始或结束时间`,
      'error'
    );
  }

  // 验证时间格式 HH:mm
  const timeRegex = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
  if (!timeRegex.test(startTime)) {
    return new ValidationResult(
      false,
      'shiftTime',
      `班次 "${name}" 开始时间格式不正确: "${startTime}"（应为 HH:mm）`,
      'error'
    );
  }

  if (!timeRegex.test(endTime)) {
    return new ValidationResult(
      false,
      'shiftTime',
      `班次 "${name}" 结束时间格式不正确: "${endTime}"（应为 HH:mm）`,
      'error'
    );
  }

  // 跨天班次（如夜班 22:00 - 06:00）不检查开始<结束
  if (startTime > endTime) {
    // 这是跨天班次，是正常的
    return new ValidationResult(
      true,
      'shiftTime',
      `班次 "${name}" 为跨天班次 (${startTime} - ${endTime})，时间逻辑正常`,
      'info'
    );
  }

  if (startTime === endTime) {
    return new ValidationResult(
      false,
      'shiftTime',
      `班次 "${name}" 开始时间与结束时间相同`,
      'warn'
    );
  }

  return new ValidationResult(
    true,
    'shiftTime',
    `班次 "${name}" 时间逻辑正常 (${startTime} - ${endTime})`,
    'info'
  );
}

/**
 * 检查是否有人员无班次的情况（孤立条目）
 */
export function validateNoOrphanEntries(entries: ScheduleEntry[]): ValidationResult[] {
  const results: ValidationResult[] = [];

  if (!entries || entries.length === 0) {
    return results;
  }

  // 检查必要字段
  for (const entry of entries) {
    const issues: string[] = [];

    if (!entry.staffId || entry.staffId.trim() === '') {
      issues.push('人员ID为空');
    }

    if (!entry.date || entry.date.trim() === '') {
      issues.push('日期为空');
    }

    // 班次名称和类型至少有一个
    if (!entry.shiftName && !entry.shiftType) {
      issues.push('班次名称和类型都缺失');
    }

    if (issues.length > 0) {
      results.push(new ValidationResult(
        false,
        'orphanEntry',
        `排班记录缺失必要信息: ${issues.join('、')}${entry.id ? ` (记录ID: ${entry.id})` : ''}`,
        'error',
        entry.id
      ));
    }
  }

  // 检查同一人同一天是否有多个班次但都缺失关键信息
  const staffDateEntries = new Map<string, ScheduleEntry[]>();
  for (const entry of entries) {
    if (!entry.staffId || !entry.date) continue;
    const key = `${entry.staffId}:${entry.date}`;
    if (!staffDateEntries.has(key)) {
      staffDateEntries.set(key, []);
    }
    staffDateEntries.get(key)!.push(entry);
  }

  for (const [key, dayEntries] of staffDateEntries) {
    if (dayEntries.length > 1) {
      const allMissingShift = dayEntries.every(e => !e.shiftName && !e.shiftType);
      if (allMissingShift) {
        results.push(new ValidationResult(
          false,
          'orphanEntry',
          `人员 ${dayEntries[0].staffId} 在 ${dayEntries[0].date} 有 ${dayEntries.length} 条记录但都缺少班次信息`,
          'error',
          key
        ));
      }
    }
  }

  return results;
}

/**
 * 运行所有验证
 */
export function validateAll(
  entries: ScheduleEntry[],
  staffMap?: Map<string, Staff>
): ValidationResult[] {
  const allResults: ValidationResult[] = [];

  if (!entries || entries.length === 0) {
    allResults.push(new ValidationResult(
      false,
      'general',
      '排班记录为空',
      'error'
    ));
    return allResults;
  }

  // 1. 检查孤立条目
  const orphanResults = validateNoOrphanEntries(entries);
  allResults.push(...orphanResults);

  // 2. 检查班次重叠
  const overlapResults = validateShiftOverlap(entries);
  allResults.push(...overlapResults);

  // 3. 检查科室一致性
  const deptResults = validateDepartmentConsistency(entries);
  allResults.push(...deptResults);

  // 4. 检查日期范围
  const dates = [...new Set(entries.map(e => e.date))];
  const dateRangeResults = validateDateRange(dates);
  allResults.push(...dateRangeResults);

  // 5. 如果提供了人员信息，检查人员工号
  if (staffMap) {
    for (const entry of entries) {
      if (entry.staffId) {
        const staffIdResult = validateStaffId(entry.staffId);
        if (!staffIdResult.passed) {
          staffIdResult.recordId = entry.staffId;
          allResults.push(staffIdResult);
        }
      }
    }
  }

  return allResults;
}

/**
 * 格式化验证结果为可读文本
 */
export function formatValidationResults(results: ValidationResult[]): string {
  if (!results || results.length === 0) {
    return '验证通过，无问题';
  }

  const lines: string[] = [];
  lines.push('='.repeat(60));
  lines.push(`数据验证报告（共 ${results.length} 项）`);
  lines.push('='.repeat(60));

  // 按严重程度分组
  const errors = results.filter(r => r.severity === 'error' && !r.passed);
  const warnings = results.filter(r => r.severity === 'warn' && !r.passed);
  const infos = results.filter(r => r.severity === 'info' || r.passed);

  if (errors.length > 0) {
    lines.push('');
    lines.push(`【错误】${errors.length} 项`);
    lines.push('-'.repeat(40));
    for (const result of errors) {
      lines.push(`  [${result.field}] ${result.message}`);
      if (result.recordId) {
        lines.push(`    关联ID: ${result.recordId}`);
      }
    }
  }

  if (warnings.length > 0) {
    lines.push('');
    lines.push(`【警告】${warnings.length} 项`);
    lines.push('-'.repeat(40));
    for (const result of warnings) {
      lines.push(`  [${result.field}] ${result.message}`);
      if (result.recordId) {
        lines.push(`    关联ID: ${result.recordId}`);
      }
    }
  }

  if (infos.length > 0 && infos.length <= 10) {
    lines.push('');
    lines.push(`【提示】${infos.length} 项`);
    lines.push('-'.repeat(40));
    for (const result of infos) {
      lines.push(`  [${result.field}] ${result.message}`);
    }
  }

  lines.push('');
  lines.push('='.repeat(60));
  lines.push(`验证完成：${errors.length} 错误，${warnings.length} 警告`);
  lines.push('='.repeat(60));

  return lines.join('\n');
}

/**
 * 获取验证结果统计
 */
export function getValidationStats(results: ValidationResult[]): {
  total: number;
  errors: number;
  warnings: number;
  infos: number;
  passed: number;
} {
  if (!results || results.length === 0) {
    return { total: 0, errors: 0, warnings: 0, infos: 0, passed: 0 };
  }

  return {
    total: results.length,
    errors: results.filter(r => r.severity === 'error' && !r.passed).length,
    warnings: results.filter(r => r.severity === 'warn' && !r.passed).length,
    infos: results.filter(r => r.severity === 'info').length,
    passed: results.filter(r => r.passed).length,
  };
}
