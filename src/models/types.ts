/**
 * 排班数据模型
 * 定义系统中使用的核心类型和数据结构
 */

/**
 * 人员角色类型
 */
export type StaffRole = 'doctor' | 'nurse' | 'technician' | 'pharmacist' | 'other';

/**
 * 班次类型
 */
export type ShiftType = 'day' | 'night' | 'emergency' | 'outpatient' | 'oncall' | 'rest';

/**
 * 规则严重级别
 */
export type Severity = 'info' | 'warn' | 'error';

/**
 * 人员资质/资格（如可以单独值班的最高级别）
 */
export interface Qualification {
  /** 资质代码 */
  code: string;
  /** 资质名称 */
  name: string;
  /** 获得日期 */
  obtainedAt?: string;
}

/**
 * 人员信息
 */
export interface Staff {
  /** 人员ID/工号 */
  id: string;
  /** 姓名 */
  name: string;
  /** 科室 */
  department: string;
  /** 角色 */
  role: StaffRole;
  /** 资质列表 */
  qualifications: Qualification[];
  /** 备注 */
  remark?: string;
}

/**
 * 班次定义
 */
export interface Shift {
  /** 班次ID */
  id: string;
  /** 班次名称 */
  name: string;
  /** 开始时间 (HH:mm 格式) */
  startTime: string;
  /** 结束时间 (HH:mm 格式) */
  endTime: string;
  /** 班次类型 */
  type: ShiftType;
  /** 班次时长（小时） */
  durationHours?: number;
}

/**
 * 排班记录条目
 */
export interface ScheduleEntry {
  /** 记录ID */
  id?: string;
  /** 人员ID */
  staffId: string;
  /** 人员姓名（冗余存储，便于显示） */
  staffName?: string;
  /** 科室（冗余存储） */
  department?: string;
  /** 班次ID（解析自外部系统，CSV 场景下可能为空） */
  shiftId?: string;
  /** 班次名称 */
  shiftName?: string;
  /** 班次类型 */
  shiftType?: ShiftType;
  /** 日期 (YYYY-MM-DD 格式) */
  date: string;
  /** 开始时间 */
  startTime?: string;
  /** 结束时间 */
  endTime?: string;
  /** 临时调整标记 */
  isOverride?: boolean;
  /** 调整说明 */
  overrideReason?: string;
}

/**
 * 规则条件函数类型
 * @param entries 排班记录列表
 * @param staff 人员信息
 * @param holidays 节假日列表
 * @returns 违规记录列表
 */
export type RuleCondition = (
  entries: ScheduleEntry[],
  staff: Staff,
  holidays: string[]
) => RuleViolation[];

/**
 * 排班规则定义
 */
export interface DutyRule {
  /** 规则ID */
  id: string;
  /** 规则名称 */
  name: string;
  /** 规则描述 */
  description: string;
  /** 严重级别 */
  severity: Severity;
  /** 规则条件函数 */
  condition: RuleCondition;
  /** 是否启用 */
  enabled: boolean;
  /** 规则参数（可选，用于可配置的阈值等） */
  params?: Record<string, unknown>;
  /** 违反时的提示信息模板 */
  messageTemplate?: string;
}

/**
 * 规则违反记录
 */
export interface RuleViolation {
  /** 违规ID */
  id?: string;
  /** 关联的规则ID */
  ruleId: string;
  /** 规则名称 */
  ruleName: string;
  /** 关联的排班记录ID */
  entryId: string;
  /** 发生日期 */
  date: string;
  /** 人员ID */
  staffId: string;
  /** 人员姓名 */
  staffName?: string;
  /** 科室 */
  department?: string;
  /** 违规信息 */
  message: string;
  /** 严重级别 */
  severity: Severity;
  /** 详情（包含更多上下文信息） */
  details?: Record<string, unknown>;
  /** 建议的调整措施 */
  suggestion?: string;
}

/**
 * 违规汇总统计
 */
export interface ViolationSummary {
  /** 违规总数 */
  total: number;
  /** 按严重级别统计 */
  bySeverity: Record<Severity, number>;
  /** 按规则类型统计 */
  byRule: Record<string, number>;
  /** 按科室统计 */
  byDepartment: Record<string, number>;
  /** 按人员统计 */
  byStaff: Record<string, number>;
  /** 按月份统计 */
  byMonth: Record<string, number>;
}

/**
 * 冲突报告
 */
export interface ConflictReport {
  /** 报告版本 */
  version: string;
  /** 生成时间 (ISO 8601 格式) */
  generatedAt: string;
  /** 报告覆盖的开始日期 */
  startDate?: string;
  /** 报告覆盖的结束日期 */
  endDate?: string;
  /** 违规记录列表 */
  violations: RuleViolation[];
  /** 汇总统计 */
  summary: ViolationSummary;
  /** 关联的排班记录数 */
  totalEntries: number;
  /** 涉及的人员数 */
  totalStaff: number;
  /** 涉及的科室数 */
  totalDepartments: number;
}

/**
 * 调整建议
 */
export interface AdjustmentSuggestion {
  /** 建议ID */
  id: string;
  /** 关联的违规ID */
  violationId: string;
  /** 建议类型 */
  type: 'swap' | 'remove' | 'extend_rest' | 'replace' | 'reorder';
  /** 优先级（数字越小优先级越高） */
  priority: number;
  /** 建议说明 */
  message: string;
  /** 调整操作描述 */
  action: string;
  /** 影响评估 */
  impact?: string;
  /** 是否已验证（不会引入新冲突） */
  validated: boolean;
}

/**
 * 解析错误
 */
export interface ParseError {
  /** 错误行号 */
  row?: number;
  /** 错误列 */
  column?: string;
  /** 错误信息 */
  message: string;
  /** 原始数据 */
  rawData?: string;
}

/**
 * 解析结果
 */
export interface ParseResult<T> {
  /** 解析成功的数据 */
  data: T[];
  /** 解析错误列表 */
  errors: ParseError[];
  /** 元数据 */
  metadata?: {
    totalRows?: number;
    parsedRows?: number;
    fileType?: string;
    fileName?: string;
  };
}

/**
 * 配置文件结构
 */
export interface RuleConfig {
  /** 规则ID */
  ruleId: string;
  /** 是否启用 */
  enabled: boolean;
  /** 自定义参数 */
  params?: Record<string, unknown>;
}

/**
 * 系统配置
 */
export interface SystemConfig {
  /** 规则配置列表 */
  rules: RuleConfig[];
  /** 节假日列表 */
  holidays: string[];
  /** 科室配置 */
  departments: Record<string, string>;
  /** 阈值配置 */
  thresholds: Record<string, number>;
}

/**
 * CLI 参数
 */
export interface CliOptions {
  /** 排班表文件路径 */
  file: string;
  /** 输出格式 */
  format: 'console' | 'html' | 'json';
  /** 输出文件路径 */
  output?: string;
  /** 规则配置文件路径 */
  rules?: string;
  /** 详细日志模式 */
  verbose?: boolean;
}
