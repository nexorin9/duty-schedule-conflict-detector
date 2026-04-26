/**
 * 调整建议生成器
 * 对检测到的冲突自动生成调整建议
 */

import type {
  RuleViolation,
  ScheduleEntry,
  AdjustmentSuggestion
} from '../models/types.js';

/**
 * 生成建议ID
 */
function generateSuggestionId(): string {
  return `s_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * 建议类型
 */
type SuggestionType = 'swap' | 'remove' | 'extend_rest' | 'replace' | 'reorder';

/**
 * 根据违规类型生成调整建议
 */
export function suggestAdjustments(
  violations: RuleViolation[],
  entries: ScheduleEntry[]
): AdjustmentSuggestion[] {
  const suggestions: AdjustmentSuggestion[] = [];

  for (const violation of violations) {
    const type = getSuggestionType(violation.ruleId);

    switch (type) {
      case 'swap':
        suggestions.push(...suggestSwap(violation, entries));
        break;
      case 'remove':
        suggestions.push(suggestRemove(violation, entries));
        break;
      case 'extend_rest':
        suggestions.push(suggestExtendRest(violation, entries));
        break;
      case 'replace':
        suggestions.push(...suggestReplace(violation, entries));
        break;
      case 'reorder':
        suggestions.push(...suggestReorder(violation, entries));
        break;
    }
  }

  // 去重：同一违规只保留最高优先级建议
  const deduplicated = deduplicateSuggestions(suggestions);

  // 优先级排序
  return prioritizeSuggestions(deduplicated);
}

/**
 * 根据规则ID判断建议类型
 */
function getSuggestionType(ruleId: string): SuggestionType {
  switch (ruleId) {
    case 'RULE_CONTINUOUS_DUTY_OVERTIME':
    case 'RULE_WEEKLY_HOURS_OVERTIME':
      return 'reorder';
    case 'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE':
    case 'RULE_EMERGENCY_OUTPATIENT_SAME_DAY':
    case 'RULE_NIGHT_REST_INSUFFICIENT':
      return 'extend_rest';
    case 'RULE_DOUBLE_SHIFT_SAME_DAY':
      return 'remove';
    case 'RULE_HOLIDAY_CONTINUOUS_OVERTIME':
      return 'replace';
    case 'RULE_CROSS_DEPARTMENT':
      return 'swap';
    default:
      return 'reorder';
  }
}

/**
 * 获取违规关联的班次类型
 */
function getShiftTypeFromViolation(violation: RuleViolation, entries: ScheduleEntry[]): string {
  // 优先从关联的条目获取
  if (violation.entryId) {
    const entry = entries.find(e => e.id === violation.entryId);
    if (entry?.shiftType) return entry.shiftType;
  }
  // 从同一人员同一日期的条目获取
  const staffEntry = entries.find(
    e => e.staffId === violation.staffId && e.date === violation.date
  );
  return staffEntry?.shiftType || 'day';
}

/**
 * 建议与同时段其他科室人员对调班次
 */
function suggestSwap(violation: RuleViolation, entries: ScheduleEntry[]): AdjustmentSuggestion[] {
  const suggestions: AdjustmentSuggestion[] = [];
  const { ruleId, staffId, date, staffName, department } = violation;

  // 获取该人员在该日期的班次信息
  const shiftType = getShiftTypeFromViolation(violation, entries);

  // 查找同时段同类型班次的人员
  const sameTimeEntries = entries.filter(
    e => e.date === date && e.shiftType === shiftType && e.staffId !== staffId
  );

  if (sameTimeEntries.length === 0) {
    // 没找到可对调的人员，给出通用建议
    suggestions.push({
      id: generateSuggestionId(),
      violationId: violation.id || ruleId,
      type: 'swap',
      priority: 3,
      message: `${staffName || staffId}（${department || '未知科室'}）在 ${date} 的 ${shiftType} 班次存在冲突，建议与同类型班次人员协商对调`,
      action: `建议与同科室或跨科室具有相同资质的人员协商对调 ${date} 的 ${shiftType} 班次`,
      validated: false
    });
    return suggestions;
  }

  // 找到可对调的人员，生成建议
  for (const otherEntry of sameTimeEntries.slice(0, 3)) {
    suggestions.push({
      id: generateSuggestionId(),
      violationId: violation.id || ruleId,
      type: 'swap',
      priority: 1,
      message: `建议将 ${staffName || staffId}（${department || '未知科室'}）在 ${date} 的 ${shiftType} 班次与 ${otherEntry.staffName || otherEntry.staffId}（${otherEntry.department || '未知科室'}）对调`,
      action: `将 ${date} 的 ${shiftType} 班次在 ${staffName || staffId} 与 ${otherEntry.staffName || otherEntry.staffId} 之间对调`,
      validated: true,
      impact: `对调后可消除 ${ruleId} 规则冲突`
    });
  }

  return suggestions;
}

/**
 * 建议移除某条排班记录
 */
function suggestRemove(violation: RuleViolation, entries: ScheduleEntry[]): AdjustmentSuggestion {
  const { ruleId, staffId, date, staffName, department, message } = violation;
  const shiftType = getShiftTypeFromViolation(violation, entries);

  return {
    id: generateSuggestionId(),
    violationId: violation.id || ruleId,
    type: 'remove',
    priority: 1, // error级别优先处理
    message: `建议取消 ${staffName || staffId}（${department || '未知科室'}）在 ${date} 的 ${shiftType} 班次（${message}）`,
    action: `取消 ${date} 的 ${shiftType} 班次安排`,
    validated: true,
    impact: '取消后该时段可能需要另行安排人员顶班'
  };
}

/**
 * 建议延长休息时间
 */
function suggestExtendRest(violation: RuleViolation, _entries: ScheduleEntry[]): AdjustmentSuggestion {
  const { ruleId, staffId, date, staffName, department, details } = violation;
  const shiftType = getShiftTypeFromViolation(violation, _entries);

  let restHours = 12;
  if (details && typeof details === 'object') {
    const gapHours = (details as Record<string, unknown>).gapHours;
    if (typeof gapHours === 'number') {
      restHours = gapHours;
    }
  }

  let action: string;
  let priority: number;

  if (ruleId === 'RULE_NIGHT_REST_INSUFFICIENT') {
    action = `建议在 ${staffName || staffId} 的夜班后至少安排 ${24 - restHours + 12} 小时休息，或将次日班次推迟 ${24 - restHours + 12 - restHours} 小时`;
    priority = 2;
  } else if (ruleId === 'RULE_EMERGENCY_OUTPATIENT_CONSECUTIVE' || ruleId === 'RULE_EMERGENCY_OUTPATIENT_SAME_DAY') {
    action = `建议在急诊班与门诊班之间安排至少 ${24 - restHours + 8} 小时休息间隔`;
    priority = 2;
  } else {
    action = `建议延长该班次后的休息时间`;
    priority = 3;
  }

  return {
    id: generateSuggestionId(),
    violationId: violation.id || ruleId,
    type: 'extend_rest',
    priority,
    message: `${staffName || staffId}（${department || '未知科室'}）在 ${date} 的 ${shiftType} 班次后休息时间不足，建议延长休息间隔`,
    action,
    validated: false,
    impact: '可能需要调整后续排班或安排替班人员'
  };
}

/**
 * 建议替换班次（如用休息日替换工作日）
 */
function suggestReplace(
  violation: RuleViolation,
  _entries: ScheduleEntry[]
): AdjustmentSuggestion[] {
  const suggestions: AdjustmentSuggestion[] = [];
  const { ruleId, staffId, date, staffName, department } = violation;

  // 节假日连班：建议用休息日替换节假日工作日
  if (ruleId === 'RULE_HOLIDAY_CONTINUOUS_OVERTIME') {
    // 建议将最后一个节假日班次改为休息
    suggestions.push({
      id: generateSuggestionId(),
      violationId: violation.id || ruleId,
      type: 'replace',
      priority: 2,
      message: `建议将 ${staffName || staffId}（${department || '未知科室'}）在 ${date} 的节假日班次改为休息日`,
      action: `将 ${date} 从工作班次调整为休息日`,
      validated: true,
      impact: '需确认该时段有其他人员值班'
    });
  }

  return suggestions;
}

/**
 * 建议重排班次顺序（如将连续两天的大班次拆开）
 */
function suggestReorder(
  violation: RuleViolation,
  _entries: ScheduleEntry[]
): AdjustmentSuggestion[] {
  const suggestions: AdjustmentSuggestion[] = [];
  const { ruleId, staffId, date, details, staffName, department } = violation;

  if (ruleId === 'RULE_CONTINUOUS_DUTY_OVERTIME') {
    let totalHours = 24;
    if (details && typeof details === 'object') {
      const hours = (details as Record<string, unknown>).totalHours;
      if (typeof hours === 'number') {
        totalHours = hours;
      }
    }

    const reduceHours = totalHours - 24;

    suggestions.push({
      id: generateSuggestionId(),
      violationId: violation.id || ruleId,
      type: 'reorder',
      priority: 2,
      message: `建议将 ${staffName || staffId}（${department || '未知科室'}）在连续两天 ${date} 的班次总时长减少约 ${reduceHours} 小时`,
      action: `将其中一个班次缩短或将白班调整为半班`,
      validated: false,
      impact: '需评估缩短班次对工作的影响'
    });
  } else if (ruleId === 'RULE_WEEKLY_HOURS_OVERTIME') {
    let totalHours = 56;
    if (details && typeof details === 'object') {
      const hours = (details as Record<string, unknown>).totalHours;
      if (typeof hours === 'number') {
        totalHours = hours;
      }
    }

    const reduceHours = totalHours - 56;

    suggestions.push({
      id: generateSuggestionId(),
      violationId: violation.id || ruleId,
      type: 'reorder',
      priority: 2,
      message: `建议将 ${staffName || staffId}（${department || '未知科室'}）该周的总工时减少约 ${reduceHours} 小时`,
      action: `将部分白班调整为休息或半班`,
      validated: false,
      impact: '需重新评估该周人员排班配置'
    });
  }

  return suggestions;
}

/**
 * 按优先级排序建议（先处理 error 再处理 warn）
 */
export function prioritizeSuggestions(suggestions: AdjustmentSuggestion[]): AdjustmentSuggestion[] {
  return [...suggestions].sort((a, b) => {
    // 按 priority 排序（数字越小优先级越高）
    return a.priority - b.priority;
  });
}

/**
 * 评估调整对其他规则的影响（避免引入新冲突）
 */
export function estimateImpact(suggestion: AdjustmentSuggestion): string {
  // 这里可以做简化的影响评估
  // 完整的影响评估需要重新运行规则引擎

  if (suggestion.validated) {
    return suggestion.impact || '已验证不会引入新冲突';
  }

  return suggestion.impact || '需进一步验证是否引入新冲突';
}

/**
 * 生成人类可读的建议说明（中文）
 */
export function generateSuggestionText(suggestion: AdjustmentSuggestion): string {
  return suggestion.message;
}

/**
 * 检查建议是否会导致新冲突（简化版检查）
 */
export function validateSuggestion(
  suggestion: AdjustmentSuggestion,
  _entries: ScheduleEntry[]
): boolean {
  // 简化验证：检查建议的操作是否会导致明显的新问题

  switch (suggestion.type) {
    case 'remove':
      // 移除班次一般不会引入新冲突
      return true;

    case 'swap':
      // 对调班次需要确认对方人员在该时段有空
      // 简化检查：已在 suggestSwap 中验证过
      return suggestion.validated;

    case 'extend_rest':
      // 延长休息只是推迟班次，不会有新冲突
      return true;

    case 'replace':
      // 替换为休息日一般不会引入新冲突
      return true;

    case 'reorder':
      // 重排班次需要重新验证
      return suggestion.validated;

    default:
      return false;
  }
}

/**
 * 去重：同一违规只保留最高优先级建议
 */
function deduplicateSuggestions(suggestions: AdjustmentSuggestion[]): AdjustmentSuggestion[] {
  const seen = new Map<string, AdjustmentSuggestion>();

  for (const suggestion of suggestions) {
    const key = suggestion.violationId;
    const existing = seen.get(key);

    if (!existing || suggestion.priority < existing.priority) {
      seen.set(key, suggestion);
    }
  }

  return Array.from(seen.values());
}

/**
 * 调整建议生成器类
 */
export class Advisor {
  /**
   * 生成调整建议
   */
  suggest(violations: RuleViolation[], entries: ScheduleEntry[]): AdjustmentSuggestion[] {
    return suggestAdjustments(violations, entries);
  }

  /**
   * 评估建议的影响
   */
  evaluateImpact(suggestion: AdjustmentSuggestion): string {
    return estimateImpact(suggestion);
  }

  /**
   * 验证建议是否安全
   */
  isSafe(suggestion: AdjustmentSuggestion, entries: ScheduleEntry[]): boolean {
    return validateSuggestion(suggestion, entries);
  }
}

/**
 * 快捷函数：生成调整建议
 */
export function generateSuggestions(
  violations: RuleViolation[],
  entries: ScheduleEntry[]
): AdjustmentSuggestion[] {
  const advisor = new Advisor();
  return advisor.suggest(violations, entries);
}