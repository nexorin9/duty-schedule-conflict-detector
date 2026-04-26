/**
 * 配置加载器测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { writeFileSync, unlinkSync, mkdirSync, rmdirSync, existsSync } from 'fs';
import { loadYaml, loadJson, autoDetectFormat, loadConfig, mergeConfig, validateConfigSchema, loadRuleConfig, loadThresholdConfig, loadDepartmentConfig, ConfigLoadError, ConfigValidationError } from './config-loader.js';

const TEST_DIR = './test-config-temp';

function setupTestDir(): void {
  if (!existsSync(TEST_DIR)) {
    mkdirSync(TEST_DIR, { recursive: true });
  }
}

function cleanupTestDir(): void {
  if (existsSync(TEST_DIR)) {
    try {
      unlinkSync(`${TEST_DIR}/test.yaml`);
      unlinkSync(`${TEST_DIR}/test.json`);
      unlinkSync(`${TEST_DIR}/rules.yaml`);
      unlinkSync(`${TEST_DIR}/thresholds.yaml`);
      unlinkSync(`${TEST_DIR}/departments.yaml`);
      unlinkSync(`${TEST_DIR}/invalid.yaml`);
      rmdirSync(TEST_DIR);
    } catch {
      // ignore cleanup errors
    }
  }
}

describe('loadYaml', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该正确加载 YAML 文件', () => {
    const content = `name: test
value: 123
nested:
  key: value`;
    writeFileSync(`${TEST_DIR}/test.yaml`, content);

    const result = loadYaml(`${TEST_DIR}/test.yaml`);
    expect(result.name).toBe('test');
    expect(result.value).toBe(123);
    expect((result.nested as Record<string, unknown>).key).toBe('value');
  });

  it('应该抛出错误当文件不存在', () => {
    expect(() => loadYaml(`${TEST_DIR}/notexist.yaml`)).toThrow(ConfigLoadError);
  });
});

describe('loadJson', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该正确加载 JSON 文件', () => {
    const content = JSON.stringify({ name: 'test', value: 123 });
    writeFileSync(`${TEST_DIR}/test.json`, content);

    const result = loadJson(`${TEST_DIR}/test.json`);
    expect(result.name).toBe('test');
    expect(result.value).toBe(123);
  });

  it('应该抛出错误当文件不存在', () => {
    expect(() => loadJson(`${TEST_DIR}/notexist.json`)).toThrow(ConfigLoadError);
  });

  it('应该抛出错误当 JSON 格式无效', () => {
    writeFileSync(`${TEST_DIR}/test.json`, 'invalid json');
    expect(() => loadJson(`${TEST_DIR}/test.json`)).toThrow(ConfigLoadError);
  });
});

describe('autoDetectFormat', () => {
  it('应该正确检测 YAML 格式', () => {
    expect(autoDetectFormat('config.yaml')).toBe('yaml');
    expect(autoDetectFormat('config.yml')).toBe('yaml');
    expect(autoDetectFormat('config.YAML')).toBe('yaml');
  });

  it('应该正确检测 JSON 格式', () => {
    expect(autoDetectFormat('config.json')).toBe('json');
    expect(autoDetectFormat('config.JSON')).toBe('json');
  });

  it('应该抛出错误当格式不支持', () => {
    expect(() => autoDetectFormat('config.xml')).toThrow(ConfigLoadError);
  });
});

describe('loadConfig', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该根据扩展名自动选择加载器', () => {
    writeFileSync(`${TEST_DIR}/test.yaml`, 'key: yamlvalue');
    writeFileSync(`${TEST_DIR}/test.json`, JSON.stringify({ key: 'jsonvalue' }));

    expect((loadConfig(`${TEST_DIR}/test.yaml`) as Record<string, unknown>).key).toBe('yamlvalue');
    expect((loadConfig(`${TEST_DIR}/test.json`) as Record<string, unknown>).key).toBe('jsonvalue');
  });
});

describe('mergeConfig', () => {
  it('应该深度合并配置对象', () => {
    const defaults = {
      a: 1,
      b: { c: 2, d: 3 },
      e: [1, 2]
    };
    const custom = {
      b: { c: 10, d: 3 },
      f: 4
    };

    const result = mergeConfig(defaults, custom);
    expect(result.a).toBe(1);
    expect(result.b.c).toBe(10);
    expect(result.b.d).toBe(3);
    expect(result.e).toEqual([1, 2]);
    expect((result as Record<string, unknown>).f).toBe(4);
  });

  it('应该处理 undefined 值', () => {
    const defaults = { a: 1, b: 2 };
    const custom = { a: undefined };

    const result = mergeConfig(defaults, custom);
    expect(result.a).toBe(1);
    expect(result.b).toBe(2);
  });
});

describe('validateConfigSchema', () => {
  it('应该验证有效配置', () => {
    const config = {
      rules: [
        { ruleId: 'RULE_1', enabled: true },
        { ruleId: 'RULE_2', enabled: false }
      ],
      holidays: ['2026-01-01', '2026-05-01'],
      departments: { dept1: '内科', dept2: '外科' },
      thresholds: { maxHours: 24 }
    };

    expect(() => validateConfigSchema(config)).not.toThrow();
  });

  it('应该抛出错误当配置不是对象', () => {
    expect(() => validateConfigSchema(null)).toThrow(ConfigValidationError);
    expect(() => validateConfigSchema('string')).toThrow(ConfigValidationError);
  });

  it('应该验证 rules 数组格式', () => {
    expect(() => validateConfigSchema({ rules: 'not-array' })).toThrow(ConfigValidationError);
    expect(() => validateConfigSchema({ rules: [{ ruleId: 1, enabled: true }] })).toThrow(ConfigValidationError);
    expect(() => validateConfigSchema({ rules: [{ ruleId: 'R1', enabled: 'yes' }] })).toThrow(ConfigValidationError);
  });

  it('应该验证 holidays 数组格式', () => {
    expect(() => validateConfigSchema({ holidays: 'not-array' })).toThrow(ConfigValidationError);
    expect(() => validateConfigSchema({ holidays: [1, 2, 3] })).toThrow(ConfigValidationError);
  });

  it('应该验证 thresholds 对象格式', () => {
    expect(() => validateConfigSchema({ thresholds: 'not-object' })).toThrow(ConfigValidationError);
    expect(() => validateConfigSchema({ thresholds: { value: 'not-number' } })).toThrow(ConfigValidationError);
  });
});

describe('loadRuleConfig', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该正确加载规则配置', () => {
    const content = `rules:
  - ruleId: RULE_1
    enabled: true
    params:
      maxHours: 24
  - ruleId: RULE_2
    enabled: false`;
    writeFileSync(`${TEST_DIR}/rules.yaml`, content);

    const rules = loadRuleConfig(`${TEST_DIR}/rules.yaml`);
    expect(rules.length).toBe(2);
    expect(rules[0].ruleId).toBe('RULE_1');
    expect(rules[0].enabled).toBe(true);
    expect(rules[0].params?.maxHours).toBe(24);
    expect(rules[1].ruleId).toBe('RULE_2');
    expect(rules[1].enabled).toBe(false);
  });

  it('应该返回空数组当没有规则配置', () => {
    writeFileSync(`${TEST_DIR}/rules.yaml`, 'other: value');
    const rules = loadRuleConfig(`${TEST_DIR}/rules.yaml`);
    expect(rules).toEqual([]);
  });
});

describe('loadThresholdConfig', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该正确加载阈值配置', () => {
    const content = `thresholds:
  maxHours: 24
  minRest: 12
  weeklyLimit: 56`;
    writeFileSync(`${TEST_DIR}/thresholds.yaml`, content);

    const thresholds = loadThresholdConfig(`${TEST_DIR}/thresholds.yaml`);
    expect(thresholds.maxHours).toBe(24);
    expect(thresholds.minRest).toBe(12);
    expect(thresholds.weeklyLimit).toBe(56);
  });

  it('应该忽略非数字阈值', () => {
    const content = `thresholds:
  valid: 24
  invalid: "string"
  anotherValid: 12`;
    writeFileSync(`${TEST_DIR}/thresholds.yaml`, content);

    const thresholds = loadThresholdConfig(`${TEST_DIR}/thresholds.yaml`);
    expect(thresholds.valid).toBe(24);
    expect(thresholds.anotherValid).toBe(12);
    expect((thresholds as Record<string, unknown>).invalid).toBeUndefined();
  });
});

describe('loadDepartmentConfig', () => {
  beforeEach(setupTestDir);
  afterEach(cleanupTestDir);

  it('应该正确加载科室配置', () => {
    const content = `departments:
  internal: 内科
  surgery: 外科
  emergency: 急诊`;
    writeFileSync(`${TEST_DIR}/departments.yaml`, content);

    const departments = loadDepartmentConfig(`${TEST_DIR}/departments.yaml`);
    expect(departments.internal).toBe('内科');
    expect(departments.surgery).toBe('外科');
    expect(departments.emergency).toBe('急诊');
  });

  it('应该忽略非字符串值', () => {
    const content = `departments:
  valid: 内科
  invalid: 123`;
    writeFileSync(`${TEST_DIR}/departments.yaml`, content);

    const departments = loadDepartmentConfig(`${TEST_DIR}/departments.yaml`);
    expect(departments.valid).toBe('内科');
    expect((departments as Record<string, unknown>).invalid).toBeUndefined();
  });
});
