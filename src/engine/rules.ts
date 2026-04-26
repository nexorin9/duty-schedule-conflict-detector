/**
 * 默认排班规则集
 * 实现中国医院常见排班规则
 */

import type { DutyRule, ScheduleEntry, RuleViolation, Staff } from '../models/types.js';
import { parseDate, addDays, isConsecutive, isHoliday, formatDate } from '../utils/date-utils.js';

/**
 * 生成违规ID
 */
function generateViolationId(): string {
  return `v_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * 获取人员的所有排班记录
 */
function getEntriesForStaff(entries: ScheduleEntry[], staffId: string): ScheduleEntry[] {
  return entries.filter(e => e.staffId === staffId);
}

/**
 * 获取人员在指定日期的排班记录
 */
function getEntriesForStaffOnDate(
  entries: ScheduleEntry[],
  staffId: string,
  date: string
): ScheduleEntry[] {
  return entries.filter(e => e.staffId === staffId && e.date === date);
}

/**
 * 计算班次时长（小时）
 */
function calcShiftDuration(entry: ScheduleEntry): number {
  const start = entry.startTime || '08:00';
  const end = entry.endTime || (entry.shiftType === 'night' ? '08:00' : '18:00');

  // 处理跨天情况
  const startHour = parseInt(start.split(':')[0]);
  const endHour = parseInt(end.split(':')[0]);
  let hours = endHour - startHour;
  if (hours < 0) hours += 24;
  return hours;
}

/**
 * 规则1：连续值班超限
 * 同一人员连续值班超过 24 小时
 */
function ruleContinuousDutyCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const staffEntries = getEntriesForStaff(entries, staff.id);

  // 按日期排序
  staffEntries.sort((a, b) => a.date.localeCompare(b.date));

  for (let i = 0; i < staffEntries.length; i++) {
    const entry = staffEntries[i];
    const nextEntry = staffEntries[i + 1];

    if (!nextEntry) continue;

    // 检查是否连续日期
    const nextDate = addDays(parseDate(entry.date), 1);
    if (formatDate(nextDate) !== nextEntry.date) continue;

    // 计算两个班次的时长
    const duration1 = calcShiftDuration(entry);
    const duration2 = calcShiftDuration(nextEntry);

    // 如果两个班次总时长超过 24 小时
    if (duration1 + duration2 > 24) {
      violations.push({
        id: generateViolationId(),
        ruleId: 'RULE_CONTINUOUS_DUTY_OVERTIME',
        ruleName: '连续值班超限',
        entryId: entry.id || `${entry.staffId}_${entry.date}`,
        date: entry.date,
        staffId: staff.id,
        staffName: staff.name,
        department: staff.department,
        message: `连续值班超限：${staff.name}（${staff.department}）在 ${entry.date} 和 ${nextEntry.date} 的班次总时长约 ${duration1 + duration2} 小时，超过 24 小时限制`,
        severity: 'warn',
        details: {
          firstShift: entry.shiftName || entry.shiftType,
          secondShift: nextEntry.shiftName || nextEntry.shiftType,
          totalHours: duration1 + duration2,
          limitHours: 24
        },
        suggestion: `建议调整排班，确保连续两天班次总时长不超过 24 小时`
      });
    }
  }

  return violations;
}

/**
 * 规则2：急诊-门诊相连
 * 急诊班后 8 小时内接门诊班
 */
function ruleEmergencyOutpatientCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const staffEntries = getEntriesForStaff(entries, staff.id);

  for (const entry of staffEntries) {
    if (entry.shiftType !== 'emergency') continue;

    // 查找下一天的所有班次
    const nextDay = addDays(parseDate(entry.date), 1);
    const nextDayStr = formatDate(nextDay);
    const nextDayEntries = getEntriesForStaffOnDate(entries, staff.id, nextDayStr);

    for (const nextEntry of nextDayEntries) {
      if (nextEntry.shiftType === 'outpatient') {
        // 计算间隔时间（假设急诊班结束时间为当天的 18:00，门诊班开始时间为 08:00）
        const emergencyEndHour = 18; // 急诊班通常到 18:00
        const outpatientStartHour = 8; // 门诊班通常从 08:00 开始

        // 如果是同一天内的急诊-门诊（不应出现，但可能由于数据问题存在）
        if (entry.date === nextEntry.date) {
          violations.push({
            id: generateViolationId(),
            ruleId: 'RULE_EMERGENCY_OUTPATIENT_SAME_DAY',
            ruleName: '急诊-门诊相连',
            entryId: entry.id || `${entry.staffId}_${entry.date}`,
            date: entry.date,
            staffId: staff.id,
            staffName: staff.name,
            department: staff.department,
            message: `单日急诊-门诊相连：${staff.name}（${staff.department}）在同一天同时有急诊和门诊班次`,
            severity: 'warn',
            details: {
              emergencyShift: entry.shiftName || entry.shiftType,
              outpatientShift: nextEntry.shiftName || nextEntry.shiftType
            },
            suggestion: `建议取消其中一个班次，避免同一人同时承担急诊和门诊`
          });
        } else {
          // 检查跨天情况（急诊下班后不到 8 小时又上门诊班）
          const gapHours = (24 - emergencyEndHour) + outpatientStartHour;
          if (gapHours < 8) {
            violations.push({
              id: generateViolationId(),
              ruleId: 'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE',
              ruleName: '急诊-门诊相连',
              entryId: entry.id || `${entry.staffId}_${entry.date}`,
              date: entry.date,
              staffId: staff.id,
              staffName: staff.name,
              department: staff.department,
              message: `急诊-门诊相连：${staff.name}（${staff.department}）在 ${entry.date} 急诊班结束后不足 8 小时于 ${nextEntry.date} 承担门诊班，间隔约 ${gapHours} 小时`,
              severity: 'warn',
              details: {
                emergencyDate: entry.date,
                outpatientDate: nextEntry.date,
                gapHours: gapHours,
                minGapHours: 8
              },
              suggestion: `建议在急诊班和门诊班之间安排至少 8 小时休息`
            });
          }
        }
      }
    }
  }

  return violations;
}

/**
 * 规则3：单日双班
 * 同一人员同一天有两个不同班次
 */
function ruleDoubleShiftCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const staffEntries = getEntriesForStaff(entries, staff.id);

  // 按日期分组
  const byDate = new Map<string, ScheduleEntry[]>();
  for (const entry of staffEntries) {
    const list = byDate.get(entry.date) || [];
    list.push(entry);
    byDate.set(entry.date, list);
  }

  for (const [date, dayEntries] of byDate) {
    // 排除休息日
    const workEntries = dayEntries.filter(e => e.shiftType && e.shiftType !== 'rest');
    if (workEntries.length < 2) continue;

    // 检查是否有两个不同的班次
    const shiftTypes = new Set(workEntries.map(e => e.shiftType));
    if (shiftTypes.size >= 2) {
      violations.push({
        id: generateViolationId(),
        ruleId: 'RULE_DOUBLE_SHIFT_SAME_DAY',
        ruleName: '单日双班',
        entryId: workEntries.map(e => e.id || `${e.staffId}_${e.date}`).join(','),
        date: date,
        staffId: staff.id,
        staffName: staff.name,
        department: staff.department,
        message: `单日双班：${staff.name}（${staff.department}）在 ${date} 同时安排了 ${workEntries.map(e => e.shiftName || e.shiftType).join('、')} 等 ${workEntries.length} 个班次`,
        severity: 'error',
        details: {
          shifts: workEntries.map(e => ({
            name: e.shiftName || e.shiftType,
            start: e.startTime,
            end: e.endTime
          }))
        },
        suggestion: `建议调整排班，确保同一人员同一天只安排一个主要班次`
      });
    }
  }

  return violations;
}

/**
 * 规则4：周总时长超限
 * 周工作时长超过 56 小时
 */
function ruleWeeklyHoursCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const staffEntries = getEntriesForStaff(entries, staff.id);

  if (staffEntries.length === 0) return violations;

  // 排序
  staffEntries.sort((a, b) => a.date.localeCompare(b.date));

  // 获取所有不重复的周
  const weeks = new Map<string, ScheduleEntry[]>();
  for (const entry of staffEntries) {
    const date = parseDate(entry.date);
    // 获取周的周一
    const dayOfWeek = date.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = addDays(date, mondayOffset);
    const weekKey = formatDate(monday);

    const list = weeks.get(weekKey) || [];
    list.push(entry);
    weeks.set(weekKey, list);
  }

  // 检查每周工时
  for (const [weekStart, weekEntries] of weeks) {
    // 计算该周总工时（排除休息日）
    let totalHours = 0;
    for (const entry of weekEntries) {
      if (entry.shiftType === 'rest') continue;
      totalHours += calcShiftDuration(entry);
    }

    if (totalHours > 56) {
      // 找到超限的日期
      const weekEnd = addDays(parseDate(weekStart), 6);
      violations.push({
        id: generateViolationId(),
        ruleId: 'RULE_WEEKLY_HOURS_OVERTIME',
        ruleName: '周总时长超限',
        entryId: weekEntries[0].id || `${staff.id}_${weekStart}`,
        date: weekStart,
        staffId: staff.id,
        staffName: staff.name,
        department: staff.department,
        message: `周总时长超限：${staff.name}（${staff.department}）在 ${weekStart} 至 ${formatDate(weekEnd)} 这一周的总工时约 ${totalHours} 小时，超过 56 小时限制`,
        severity: 'warn',
        details: {
          weekStart: weekStart,
          weekEnd: formatDate(weekEnd),
          totalHours: totalHours,
          limitHours: 56,
          shiftCount: weekEntries.filter(e => e.shiftType !== 'rest').length
        },
        suggestion: `建议调整该周排班，确保总工时不超过 56 小时`
      });
    }
  }

  return violations;
}

/**
 * 规则5：夜班后休息不足
 * 夜班结束后 12 小时内排了新班次
 */
function ruleNightRestCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const staffEntries = getEntriesForStaff(entries, staff.id);

  for (const entry of staffEntries) {
    if (entry.shiftType !== 'night') continue;

    // 查找下一天的班次
    const nextDay = addDays(parseDate(entry.date), 1);
    const nextDayStr = formatDate(nextDay);
    const nextDayEntries = getEntriesForStaffOnDate(entries, staff.id, nextDayStr);

    for (const nextEntry of nextDayEntries) {
      // 跳过休息日
      if (nextEntry.shiftType === 'rest') continue;

      // 假设夜班结束时间为当天 08:00（跨天夜班）
      // 新班次开始时间根据类型不同
      let newShiftStartHour = 8;
      if (nextEntry.startTime) {
        newShiftStartHour = parseInt(nextEntry.startTime.split(':')[0]);
      }

      const gapHours = (24 - 8) + newShiftStartHour; // 夜班从 08:00 结束到新班次开始

      if (gapHours < 12) {
        violations.push({
          id: generateViolationId(),
          ruleId: 'RULE_NIGHT_REST_INSUFFICIENT',
          ruleName: '夜班后休息不足',
          entryId: entry.id || `${entry.staffId}_${entry.date}`,
          date: entry.date,
          staffId: staff.id,
          staffName: staff.name,
          department: staff.department,
          message: `夜班后休息不足：${staff.name}（${staff.department}）在 ${entry.date} 夜班结束后仅 ${gapHours} 小时便于 ${nextEntry.date} 承担 ${nextEntry.shiftName || nextEntry.shiftType}，不足 12 小时休息`,
          severity: 'warn',
          details: {
            nightShiftDate: entry.date,
            nextShiftDate: nextEntry.date,
            nextShiftType: nextEntry.shiftType,
            gapHours: gapHours,
            minRestHours: 12
          },
          suggestion: `建议在夜班后安排至少 12 小时休息，再排新班次`
        });
      }
    }
  }

  return violations;
}

/**
 * 规则6：节假日连班
 * 法定节假日连续排班超过 3 天
 */
function ruleHolidayContinousCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];

  if (holidays.length === 0) return violations;

  const staffEntries = getEntriesForStaff(entries, staff.id);

  // 找出所有节假日的连续班次
  const holidayWorkDays: string[] = [];

  for (const entry of staffEntries) {
    if (entry.shiftType === 'rest') continue;
    if (isHoliday(parseDate(entry.date), holidays)) {
      holidayWorkDays.push(entry.date);
    }
  }

  if (holidayWorkDays.length <= 3) return violations;

  // 排序并找出连续超过3天的情况
  holidayWorkDays.sort();
  let consecutiveCount = 1;
  let startDate = holidayWorkDays[0];

  for (let i = 1; i < holidayWorkDays.length; i++) {
    const prevDate = parseDate(holidayWorkDays[i - 1]);
    const currDate = parseDate(holidayWorkDays[i]);

    if (isConsecutive(prevDate, currDate)) {
      consecutiveCount++;
      if (consecutiveCount > 3) {
        violations.push({
          id: generateViolationId(),
          ruleId: 'RULE_HOLIDAY_CONTINUOUS_OVERTIME',
          ruleName: '节假日连班',
          entryId: `${staff.id}_${startDate}_holiday`,
          date: startDate,
          staffId: staff.id,
          staffName: staff.name,
          department: staff.department,
          message: `节假日连班：${staff.name}（${staff.department}）在法定节假日连续值班 ${consecutiveCount} 天，超过 3 天限制`,
          severity: 'warn',
          details: {
            consecutiveDays: consecutiveCount,
            startDate: startDate,
            endDate: holidayWorkDays[i],
            limitDays: 3,
            holidayDates: holidayWorkDays.slice(i - consecutiveCount + 1, i + 1)
          },
          suggestion: `建议在连续节假日班次中间安排休息，避免连续值班超过 3 天`
        });
      }
    } else {
      consecutiveCount = 1;
      startDate = holidayWorkDays[i];
    }
  }

  return violations;
}

/**
 * 规则7：跨科排班
 * 低年资医生单独负责跨科值班
 */
function ruleCrossDepartmentCondition(
  entries: ScheduleEntry[],
  staff: Staff,
  _holidays: string[]
): RuleViolation[] {
  const violations: RuleViolation[] = [];

  // 如果是低年资医生（非主任/副主任/主治）
  const hasSeniorQualification = staff.qualifications?.some(
    q => q.code === 'CHIEF' || q.code === 'DEPUTY_CHIEF' || q.code === 'ATTENDING'
  );

  if (hasSeniorQualification) return violations;

  const staffEntries = getEntriesForStaff(entries, staff.id);

  // 按日期分组
  const byDate = new Map<string, ScheduleEntry[]>();
  for (const entry of staffEntries) {
    const list = byDate.get(entry.date) || [];
    list.push(entry);
    byDate.set(entry.date, list);
  }

  // 检查是否存在跨科情况
  for (const [date, dayEntries] of byDate) {
    const departments = new Set(dayEntries.map(e => e.department).filter(Boolean));
    if (departments.size > 1) {
      violations.push({
        id: generateViolationId(),
        ruleId: 'RULE_CROSS_DEPARTMENT',
        ruleName: '跨科排班',
        entryId: dayEntries.map(e => e.id || `${e.staffId}_${e.date}`).join(','),
        date: date,
        staffId: staff.id,
        staffName: staff.name,
        department: staff.department,
        message: `跨科排班：${staff.name}（${staff.department}，低年资医生）在 ${date} 同时承担多个科室（${Array.from(departments).join('、')}）的值班任务`,
        severity: 'warn',
        details: {
          departments: Array.from(departments),
          date: date,
          qualification: staff.qualifications?.map(q => q.name).join(',') || '无'
        },
        suggestion: `建议低年资医生不要单独承担跨科值班，或由高年资医生带班`
      });
    }
  }

  return violations;
}

/**
 * 默认排班规则集
 */
export const defaultRules: DutyRule[] = [
  {
    id: 'RULE_CONTINUOUS_DUTY_OVERTIME',
    name: '连续值班超限',
    description: '同一人员连续值班超过 24 小时',
    severity: 'warn',
    condition: ruleContinuousDutyCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在 {{date}} 的连续班次总时长超过 24 小时'
  },
  {
    id: 'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE',
    name: '急诊-门诊相连',
    description: '急诊班后 8 小时内接门诊班',
    severity: 'warn',
    condition: ruleEmergencyOutpatientCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在 {{date}} 急诊班后间隔不足 8 小时承担门诊班'
  },
  {
    id: 'RULE_DOUBLE_SHIFT_SAME_DAY',
    name: '单日双班',
    description: '同一人员同一天有两个不同班次',
    severity: 'error',
    condition: ruleDoubleShiftCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在 {{date}} 同时有两个以上班次'
  },
  {
    id: 'RULE_WEEKLY_HOURS_OVERTIME',
    name: '周总时长超限',
    description: '周工作时长超过 56 小时',
    severity: 'warn',
    condition: ruleWeeklyHoursCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在某周的总工时超过 56 小时'
  },
  {
    id: 'RULE_NIGHT_REST_INSUFFICIENT',
    name: '夜班后休息不足',
    description: '夜班结束后 12 小时内排了新班次',
    severity: 'warn',
    condition: ruleNightRestCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在 {{date}} 夜班后休息不足 12 小时'
  },
  {
    id: 'RULE_HOLIDAY_CONTINUOUS_OVERTIME',
    name: '节假日连班',
    description: '法定节假日连续排班超过 3 天',
    severity: 'warn',
    condition: ruleHolidayContinousCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）在法定节假日连续值班超过 3 天'
  },
  {
    id: 'RULE_CROSS_DEPARTMENT',
    name: '跨科排班',
    description: '低年资医生单独负责跨科值班',
    severity: 'warn',
    condition: ruleCrossDepartmentCondition,
    enabled: true,
    messageTemplate: '{{staffName}}（{{department}}）作为低年资医生单独承担跨科值班'
  }
];

/**
 * 获取规则描述
 */
export function getRuleDescriptions(): Array<{ id: string; name: string; description: string; severity: string }> {
  return defaultRules.map(rule => ({
    id: rule.id,
    name: rule.name,
    description: rule.description,
    severity: rule.severity
  }));
}
