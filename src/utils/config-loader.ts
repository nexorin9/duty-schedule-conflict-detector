/**
 * 配置文件加载器
 * 支持 YAML/JSON 格式配置文件加载和合并
 */

import { readFileSync, existsSync } from 'fs';
import { parse as parseYaml } from 'yaml';
import type { SystemConfig, RuleConfig } from '../models/types.js';

/**
 * 配置文件类型
 */
export type ConfigFormat = 'yaml' | 'json';

/**
 * 配置加载错误
 */
export class ConfigLoadError extends Error {
  constructor(message: string, public path?: string) {
    super(message);
    this.name = 'ConfigLoadError';
  }
}

/**
 * 配置验证错误
 */
export class ConfigValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ConfigValidationError';
  }
}

/**
 * 加载 YAML 配置文件
 * @param path 配置文件路径
 * @returns 解析后的配置对象
 */
export function loadYaml(path: string): Record<string, unknown> {
  if (!existsSync(path)) {
    throw new ConfigLoadError(`配置文件不存在: ${path}`, path);
  }

  try {
    const content = readFileSync(path, 'utf-8');
    const result = parseYaml(content);
    return result || {};
  } catch (error) {
    if (error instanceof ConfigLoadError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ConfigLoadError(`加载 YAML 配置文件失败: ${message}`, path);
  }
}

/**
 * 加载 JSON 配置文件
 * @param path 配置文件路径
 * @returns 解析后的配置对象
 */
export function loadJson(path: string): Record<string, unknown> {
  if (!existsSync(path)) {
    throw new ConfigLoadError(`配置文件不存在: ${path}`, path);
  }

  try {
    const content = readFileSync(path, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    if (error instanceof ConfigLoadError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ConfigLoadError(`加载 JSON 配置文件失败: ${message}`, path);
  }
}

/**
 * 根据文件扩展名自动检测配置格式
 * @param path 配置文件路径
 * @returns 配置格式
 */
export function autoDetectFormat(path: string): ConfigFormat {
  const ext = path.toLowerCase().split('.').pop();
  if (ext === 'yaml' || ext === 'yml') {
    return 'yaml';
  }
  if (ext === 'json') {
    return 'json';
  }
  throw new ConfigLoadError(`不支持的配置文件格式: .${ext}，仅支持 .yaml, .yml, .json`, path);
}

/**
 * 统一配置加载接口
 * @param path 配置文件路径
 * @returns 解析后的配置对象
 */
export function loadConfig(path: string): Record<string, unknown> {
  const format = autoDetectFormat(path);
  if (format === 'yaml') {
    return loadYaml(path);
  }
  return loadJson(path);
}

/**
 * 深度合并两个配置对象
 * @param defaults 默认配置
 * @param custom 自定义配置
 * @returns 合并后的配置
 */
export function mergeConfig<T extends Record<string, unknown>>(
  defaults: T,
  custom: Partial<T>
): T {
  const result: Record<string, unknown> = { ...defaults };

  for (const key of Object.keys(custom)) {
    const defaultValue = defaults[key];
    const customValue = custom[key];

    if (
      defaultValue !== null &&
      customValue !== null &&
      typeof defaultValue === 'object' &&
      !Array.isArray(defaultValue) &&
      typeof customValue === 'object' &&
      !Array.isArray(customValue)
    ) {
      result[key] = mergeConfig(
        defaultValue as Record<string, unknown>,
        customValue as Record<string, unknown>
      );
    } else if (customValue !== undefined) {
      result[key] = customValue;
    }
  }

  return result as T;
}

/**
 * 验证配置结构
 * @param config 配置对象
 * @throws ConfigValidationError 配置验证失败
 */
export function validateConfigSchema(config: unknown): void {
  if (!config || typeof config !== 'object') {
    throw new ConfigValidationError('配置必须是对象');
  }

  const cfg = config as Record<string, unknown>;

  // 验证 rules 字段
  if (cfg.rules !== undefined) {
    if (!Array.isArray(cfg.rules)) {
      throw new ConfigValidationError('rules 必须是数组', 'rules');
    }

    for (let i = 0; i < cfg.rules.length; i++) {
      const rule = cfg.rules[i];
      if (!rule || typeof rule !== 'object') {
        throw new ConfigValidationError(`rules[${i}] 必须是对象`, `rules[${i}]`);
      }

      const r = rule as Record<string, unknown>;
      if (typeof r.ruleId !== 'string') {
        throw new ConfigValidationError(`rules[${i}].ruleId 必须是字符串`, `rules[${i}].ruleId`);
      }
      if (typeof r.enabled !== 'boolean') {
        throw new ConfigValidationError(`rules[${i}].enabled 必须是布尔值`, `rules[${i}].enabled`);
      }
    }
  }

  // 验证 holidays 字段
  if (cfg.holidays !== undefined) {
    if (!Array.isArray(cfg.holidays)) {
      throw new ConfigValidationError('holidays 必须是数组', 'holidays');
    }

    for (let i = 0; i < cfg.holidays.length; i++) {
      if (typeof cfg.holidays[i] !== 'string') {
        throw new ConfigValidationError(`holidays[${i}] 必须是字符串`, `holidays[${i}]`);
      }
    }
  }

  // 验证 departments 字段
  if (cfg.departments !== undefined) {
    if (typeof cfg.departments !== 'object' || cfg.departments === null || Array.isArray(cfg.departments)) {
      throw new ConfigValidationError('departments 必须是对象', 'departments');
    }
  }

  // 验证 thresholds 字段
  if (cfg.thresholds !== undefined) {
    if (typeof cfg.thresholds !== 'object' || cfg.thresholds === null || Array.isArray(cfg.thresholds)) {
      throw new ConfigValidationError('thresholds 必须是对象', 'thresholds');
    }

    const thresholds = cfg.thresholds as Record<string, unknown>;
    for (const key of Object.keys(thresholds)) {
      if (typeof thresholds[key] !== 'number') {
        throw new ConfigValidationError(`thresholds.${key} 必须是数字`, `thresholds.${key}`);
      }
    }
  }
}

/**
 * 加载规则配置
 * @param path 规则配置文件路径
 * @returns 规则配置列表
 */
export function loadRuleConfig(path: string): RuleConfig[] {
  const config = loadConfig(path);
  validateConfigSchema({ rules: config.rules });

  if (!config.rules || !Array.isArray(config.rules)) {
    return [];
  }

  return config.rules.map((rule: unknown) => {
    const r = rule as Record<string, unknown>;
    return {
      ruleId: r.ruleId as string,
      enabled: r.enabled as boolean,
      params: (r.params as Record<string, unknown>) || undefined
    };
  });
}

/**
 * 加载阈值配置
 * @param path 阈值配置文件路径
 * @returns 阈值配置对象
 */
export function loadThresholdConfig(path: string): Record<string, number> {
  const config = loadConfig(path);

  // validateConfigSchema 只验证完整系统配置，不单独验证阈值
  // 这里只做基本类型检查
  if (!config.thresholds || typeof config.thresholds !== 'object') {
    return {};
  }

  const thresholds: Record<string, number> = {};
  const raw = config.thresholds as Record<string, unknown>;

  for (const key of Object.keys(raw)) {
    if (typeof raw[key] === 'number') {
      thresholds[key] = raw[key] as number;
    }
  }

  return thresholds;
}

/**
 * 加载科室配置
 * @param path 科室配置文件路径
 * @returns 科室配置对象
 */
export function loadDepartmentConfig(path: string): Record<string, string> {
  const config = loadConfig(path);
  validateConfigSchema({ departments: config.departments });

  if (!config.departments || typeof config.departments !== 'object') {
    return {};
  }

  const departments: Record<string, string> = {};
  const raw = config.departments as Record<string, unknown>;

  for (const key of Object.keys(raw)) {
    if (typeof raw[key] === 'string') {
      departments[key] = raw[key] as string;
    }
  }

  return departments;
}

/**
 * 加载节假日配置
 * @param path 节假日配置文件路径
 * @returns 节假日列表
 */
export function loadHolidayConfig(path: string): string[] {
  const config = loadConfig(path);
  validateConfigSchema({ holidays: config.holidays });

  if (!config.holidays || !Array.isArray(config.holidays)) {
    return [];
  }

  return config.holidays.filter((d: unknown) => typeof d === 'string') as string[];
}

/**
 * 加载完整系统配置
 * @param path 配置文件路径
 * @returns 系统配置对象
 */
export function loadSystemConfig(path: string): SystemConfig {
  const config = loadConfig(path);

  // 验证完整配置结构
  validateConfigSchema(config);

  return {
    rules: loadRuleConfig(path).filter(r => r),
    holidays: config.holidays && Array.isArray(config.holidays)
      ? config.holidays.filter((d: unknown) => typeof d === 'string') as string[]
      : [],
    departments: config.departments && typeof config.departments === 'object'
      ? Object.fromEntries(
          Object.entries(config.departments).filter(([_, v]) => typeof v === 'string')
        )
      : {},
    thresholds: config.thresholds && typeof config.thresholds === 'object'
      ? Object.fromEntries(
          Object.entries(config.thresholds).filter(([_, v]) => typeof v === 'number')
        )
      : {}
  };
}

/**
 * 默认系统配置
 */
export const defaultSystemConfig: SystemConfig = {
  rules: [],
  holidays: [],
  departments: {},
  thresholds: {
    continuousDutyHours: 24,
    emergencyOutpatientGapHours: 8,
    weeklyHoursLimit: 56,
    nightRestHours: 12,
    holidayContinuousDays: 3
  }
};
