/**
 * 规则引擎核心
 * 支持规则加载、配置、动态启用/禁用
 */

import { readFileSync } from 'fs';
import { parse as parseYaml } from 'yaml';
import type { DutyRule } from '../models/types.js';
import { defaultRules } from './rules.js';

/**
 * 规则验证错误
 */
export interface RuleValidationError {
  ruleId: string;
  field: string;
  message: string;
}

/**
 * 规则引擎核心类
 */
export class RuleEngine {
  private rules: Map<string, DutyRule> = new Map();

  constructor() {
    // 初始化时加载默认规则
    this.loadDefaultRules();
  }

  /**
   * 加载规则集合
   */
  loadRules(rules: DutyRule[]): void {
    for (const rule of rules) {
      if (!rule.id) {
        throw new Error('规则缺少 ID');
      }
      this.rules.set(rule.id, { ...rule });
    }
  }

  /**
   * 加载默认规则集
   */
  loadDefaultRules(): void {
    this.rules.clear();
    for (const rule of defaultRules) {
      this.rules.set(rule.id, { ...rule });
    }
  }

  /**
   * 从 YAML 文件加载自定义规则
   */
  loadRulesFromYaml(path: string): void {
    const content = readFileSync(path, 'utf-8');
    const config = parseYaml(content);

    if (!config || !Array.isArray(config.rules)) {
      throw new Error(`无效的 YAML 规则配置文件: ${path}`);
    }

    for (const ruleConfig of config.rules) {
      const rule = this.parseRuleConfig(ruleConfig);
      this.rules.set(rule.id, rule);
    }
  }

  /**
   * 从 JSON 文件加载自定义规则
   */
  loadRulesFromJson(path: string): void {
    const content = readFileSync(path, 'utf-8');
    const config = JSON.parse(content);

    if (!config || !Array.isArray(config.rules)) {
      throw new Error(`无效的 JSON 规则配置文件: ${path}`);
    }

    for (const ruleConfig of config.rules) {
      const rule = this.parseRuleConfig(ruleConfig);
      this.rules.set(rule.id, rule);
    }
  }

  /**
   * 解析规则配置（支持 YAML 和 JSON 格式）
   */
  private parseRuleConfig(config: Record<string, unknown>): DutyRule {
    // 查找对应的默认规则作为模板（用于获取 condition 函数）
    const templateRule = defaultRules.find(r => r.id === config.ruleId);

    const rule: DutyRule = {
      id: config.ruleId as string || `custom_${Date.now()}`,
      name: config.name as string || config.ruleId as string,
      description: config.description as string || '',
      severity: (config.severity as 'info' | 'warn' | 'error') || 'warn',
      enabled: config.enabled !== false,
      condition: templateRule?.condition || (() => []),
      params: config.params as Record<string, unknown> || {},
      messageTemplate: config.messageTemplate as string
    };

    return rule;
  }

  /**
   * 启用某条规则
   */
  enableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (!rule) {
      return false;
    }
    rule.enabled = true;
    return true;
  }

  /**
   * 禁用某条规则
   */
  disableRule(ruleId: string): boolean {
    const rule = this.rules.get(ruleId);
    if (!rule) {
      return false;
    }
    rule.enabled = false;
    return true;
  }

  /**
   * 返回当前启用的规则列表
   */
  listRules(): DutyRule[] {
    return Array.from(this.rules.values()).filter(r => r.enabled);
  }

  /**
   * 获取所有规则（包括禁用的）
   */
  getAllRules(): DutyRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * 获取指定规则详情
   */
  getRuleById(ruleId: string): DutyRule | undefined {
    return this.rules.get(ruleId);
  }

  /**
   * 动态添加自定义规则
   */
  addCustomRule(rule: DutyRule): void {
    if (!rule.id) {
      throw new Error('规则缺少 ID');
    }
    if (!rule.condition) {
      throw new Error(`规则 ${rule.id} 缺少 condition 函数`);
    }
    this.rules.set(rule.id, { ...rule });
  }

  /**
   * 移除规则
   */
  removeRule(ruleId: string): boolean {
    return this.rules.delete(ruleId);
  }

  /**
   * 检查规则定义完整性
   */
  validateRules(): { valid: boolean; errors: RuleValidationError[] } {
    const errors: RuleValidationError[] = [];

    for (const rule of this.rules.values()) {
      // 检查 ID
      if (!rule.id) {
        errors.push({
          ruleId: 'unknown',
          field: 'id',
          message: '规则缺少 ID'
        });
      }

      // 检查名称
      if (!rule.name) {
        errors.push({
          ruleId: rule.id || 'unknown',
          field: 'name',
          message: '规则缺少名称'
        });
      }

      // 检查严重级别
      if (!['info', 'warn', 'error'].includes(rule.severity)) {
        errors.push({
          ruleId: rule.id,
          field: 'severity',
          message: `规则严重级别无效: ${rule.severity}`
        });
      }

      // 检查条件函数
      if (!rule.condition || typeof rule.condition !== 'function') {
        errors.push({
          ruleId: rule.id,
          field: 'condition',
          message: '规则缺少有效的条件函数'
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * 重置为默认规则
   */
  resetToDefaults(): void {
    this.loadDefaultRules();
  }

  /**
   * 获取规则总数
   */
  getRuleCount(): { total: number; enabled: number; disabled: number } {
    const all = Array.from(this.rules.values());
    return {
      total: all.length,
      enabled: all.filter(r => r.enabled).length,
      disabled: all.filter(r => !r.enabled).length
    };
  }
}
