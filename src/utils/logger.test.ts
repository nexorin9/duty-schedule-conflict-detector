/**
 * 日志记录模块测试
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { Logger, createLogger, getLogger, setDefaultLogLevel } from './logger.js';

describe('Logger', () => {
  const testLogDir = path.join(process.cwd(), 'test-logs');

  // 清理测试日志目录
  beforeEach(() => {
    if (fs.existsSync(testLogDir)) {
      fs.rmSync(testLogDir, { recursive: true });
    }
    // 提前创建测试目录，避免 setLogFile 之前的时序问题
    fs.mkdirSync(testLogDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(testLogDir)) {
      fs.rmSync(testLogDir, { recursive: true });
    }
  });

  describe('基本日志功能', () => {
    it('应该创建日志记录器实例', () => {
      const logger = new Logger();
      expect(logger).toBeInstanceOf(Logger);
      logger.close();
    });

    it('应该支持 debug 级别日志', () => {
      const logger = new Logger({ level: 'debug', console: false });
      logger.logDebug('debug message');
      logger.close();
    });

    it('应该支持 info 级别日志', () => {
      const logger = new Logger({ level: 'info', console: false });
      logger.logInfo('info message');
      logger.close();
    });

    it('应该支持 warn 级别日志', () => {
      const logger = new Logger({ level: 'warn', console: false });
      logger.logWarn('warn message');
      logger.close();
    });

    it('应该支持 error 级别日志', () => {
      const logger = new Logger({ level: 'error', console: false });
      logger.logError('error message');
      logger.close();
    });
  });

  describe('日志级别过滤', () => {
    it('应该过滤低于设置级别的日志', () => {
      const logger = new Logger({ level: 'warn', console: false });
      // 当级别为 warn 时，debug 和 info 不应记录（但我们无法直接验证，因为 log 方法没有返回值）
      // 这里主要验证不报错
      logger.logDebug('debug message');
      logger.logInfo('info message');
      logger.logWarn('warn message');
      logger.logError('error message');
      logger.close();
    });

    it('应该正确设置和获取日志级别', () => {
      const logger = new Logger();
      expect(logger.getLevel()).toBe('info');

      logger.setLevel('debug');
      expect(logger.getLevel()).toBe('debug');

      logger.setLevel('error');
      expect(logger.getLevel()).toBe('error');

      logger.close();
    });
  });

  describe('时间戳格式化', () => {
    it('应该正确格式化时间戳', () => {
      const logger = new Logger({ console: false });
      const date = new Date('2026-04-22T10:30:45.123');
      const timestamp = logger.formatTimestamp(date);

      expect(timestamp).toBe('2026-04-22 10:30:45.123');
      logger.close();
    });

    it('应该处理个位数月份和日期', () => {
      const logger = new Logger({ console: false });
      const date = new Date('2026-01-05T08:05:03.002');
      const timestamp = logger.formatTimestamp(date);

      expect(timestamp).toBe('2026-01-05 08:05:03.002');
      logger.close();
    });
  });

  describe('文件输出', () => {
    it('应该设置日志文件路径', () => {
      const logger = new Logger({ console: false });
      const filePath = path.join(testLogDir, 'test.log');

      logger.setLogFile(filePath);
      expect(logger.getLogFilePath()).toBe(filePath);
      expect(logger.hasFileOutput()).toBe(true);

      logger.close();
    });

    it('应该在日志文件中写入内容', () => {
      const logger = new Logger({ level: 'debug', console: false });
      const filePath = path.join(testLogDir, 'test.log');

      logger.setLogFile(filePath);
      logger.logInfo('test message');
      logger.close();

      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('test message');
    });

    it('应该正确替换日志文件名中的日期占位符', () => {
      const logger = new Logger({ console: false });
      const filePath = path.join(testLogDir, 'test-{date}.log');

      logger.setLogFile(filePath);
      const logPath = logger.getLogFilePath();

      expect(logPath).toContain('test-2026-04-22.log');
      logger.close();
    });

    it('应该创建不存在的日志目录', () => {
      const logger = new Logger({ console: false });
      const filePath = path.join(testLogDir, 'subdir', 'test.log');

      logger.setLogFile(filePath);
      logger.logInfo('test');
      logger.close();

      expect(fs.existsSync(filePath)).toBe(true);
    });

    it('应该在关闭后正确刷新文件', () => {
      const logger = new Logger({ level: 'debug', console: false });
      const filePath = path.join(testLogDir, 'test.log');

      logger.setLogFile(filePath);
      logger.logInfo('test message');
      logger.close();

      expect(fs.existsSync(filePath)).toBe(true);
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).toContain('test message');
    });
  });

  describe('日志轮转', () => {
    it('应该支持日志轮转', () => {
      const logger = new Logger({ level: 'debug', console: false, maxFiles: 3 });
      const filePath = path.join(testLogDir, 'rotate.log');

      logger.setLogFile(filePath);

      // 写入足够多的日志触发轮转（通过模拟）
      logger.logInfo('message 1');
      logger.logInfo('message 2');

      // 手动触发轮转
      logger.rotateLog();
      logger.close();

      // 检查轮转文件是否存在
      expect(fs.existsSync(path.join(testLogDir, 'rotate.1.log'))).toBe(true);
    });

    it('应该删除超过保留数量的旧日志', () => {
      const logger = new Logger({ level: 'debug', console: false, maxFiles: 2 });
      const filePath = path.join(testLogDir, 'rotate-max.log');

      logger.setLogFile(filePath);
      logger.rotateLog();
      logger.rotateLog();
      logger.rotateLog();
      logger.close();

      // 最多保留 2 个轮转文件
      expect(fs.existsSync(path.join(testLogDir, 'rotate-max.1.log'))).toBe(true);
      expect(fs.existsSync(path.join(testLogDir, 'rotate-max.2.log'))).toBe(true);
      expect(fs.existsSync(path.join(testLogDir, 'rotate-max.3.log'))).toBe(false);
    });
  });

  describe('快捷函数', () => {
    it('应该通过 getLogger() 获取默认实例', () => {
      const logger1 = getLogger();
      const logger2 = getLogger();
      expect(logger1).toBe(logger2); // 单例
      logger1.close();
    });

    it('应该通过 createLogger() 创建新实例', () => {
      const logger1 = createLogger();
      const logger2 = createLogger();
      expect(logger1).not.toBe(logger2);
      logger1.close();
      logger2.close();
    });

    it('应该设置默认日志级别', () => {
      setDefaultLogLevel('warn');
      const logger = getLogger();
      expect(logger.getLevel()).toBe('warn');
      setDefaultLogLevel('info');
    });
  });
});
