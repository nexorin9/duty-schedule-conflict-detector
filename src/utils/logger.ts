/**
 * 日志记录模块
 * 支持文件日志和控制台日志，提供 debug/info/warn/error 四个级别
 */

import * as fs from 'fs';
import * as path from 'path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LOG_LEVEL_NAMES: Record<LogLevel, string> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
};

/**
 * 日志配置
 */
export interface LoggerConfig {
  /** 日志级别 */
  level: LogLevel;
  /** 日志文件路径（可选） */
  logFile?: string;
  /** 日志文件最大大小（字节），超过后轮转 */
  maxFileSize?: number;
  /** 保留的日志文件数量 */
  maxFiles?: number;
  /** 是否输出到控制台 */
  console?: boolean;
}

/**
 * 日志记录器
 * 使用同步文件操作确保数据写入可靠性
 */
export class Logger {
  private level: LogLevel = 'info';
  private logFilePath: string | null = null;
  private maxFileSize: number = 10 * 1024 * 1024; // 10MB
  private maxFiles: number = 5;
  private consoleOutput: boolean = true;
  private logDir: string | null = null;

  constructor(config?: Partial<LoggerConfig>) {
    if (config) {
      if (config.level) this.level = config.level;
      if (config.logFile) this.setLogFile(config.logFile);
      if (config.maxFileSize) this.maxFileSize = config.maxFileSize;
      if (config.maxFiles) this.maxFiles = config.maxFiles;
      if (config.console !== undefined) this.consoleOutput = config.console;
    }
  }

  /**
   * 设置日志级别
   * @param level 日志级别
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * 获取当前日志级别
   */
  getLevel(): LogLevel {
    return this.level;
  }

  /**
   * 设置日志文件输出
   * @param filePath 日志文件路径（支持 {date} 占位符）
   */
  setLogFile(filePath: string): void {
    // 替换日期占位符
    const date = this.formatDate(new Date());
    this.logFilePath = filePath.replace('{date}', date);

    // 确保目录存在
    this.logDir = path.dirname(this.logFilePath);
    if (this.logDir && !fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }

    // 确保文件存在
    if (this.logFilePath && !fs.existsSync(this.logFilePath)) {
      fs.writeFileSync(this.logFilePath, '', { encoding: 'utf-8' });
    }
  }

  /**
   * 关闭日志记录器
   */
  close(): void {
    // 同步模式无需关闭操作
  }

  /**
   * 写入日志
   * @param message 日志消息
   * @param level 日志级别
   */
  log(message: string, level: LogLevel = 'info'): void {
    const messageLevel = LOG_LEVELS[level];

    // 检查是否应该记录此级别
    if (messageLevel < LOG_LEVELS[this.level]) {
      return;
    }

    const timestamp = this.formatTimestamp(new Date());
    const levelName = LOG_LEVEL_NAMES[level];
    const formattedMessage = `${timestamp} [${levelName}] ${message}`;

    // 输出到控制台
    if (this.consoleOutput) {
      this.writeToConsole(formattedMessage, level);
    }

    // 输出到文件
    if (this.logFilePath) {
      this.writeToFile(formattedMessage);
    }
  }

  /**
   * 写入调试级别日志
   * @param message 日志消息
   */
  logDebug(message: string): void {
    this.log(message, 'debug');
  }

  /**
   * 写入信息级别日志
   * @param message 日志消息
   */
  logInfo(message: string): void {
    this.log(message, 'info');
  }

  /**
   * 写入警告级别日志
   * @param message 日志消息
   */
  logWarn(message: string): void {
    this.log(message, 'warn');
  }

  /**
   * 写入错误级别日志
   * @param message 日志消息
   */
  logError(message: string): void {
    this.log(message, 'error');
  }

  /**
   * 格式化时间戳
   * @param date 日期对象
   * @returns 格式化的时间戳字符串 (YYYY-MM-DD HH:mm:ss.SSS)
   */
  formatTimestamp(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    const ms = String(date.getMilliseconds()).padStart(3, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${ms}`;
  }

  /**
   * 格式化日期（仅日期部分）
   * @param date 日期对象
   * @returns 格式化的日期字符串 (YYYY-MM-DD)
   */
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * 内部方法：根据级别输出到控制台
   * @param message 格式化后的消息
   * @param level 日志级别
   */
  private writeToConsole(message: string, level: LogLevel): void {
    switch (level) {
      case 'debug':
        console.log(`\x1b[90m${message}\x1b[0m`); // 灰色
        break;
      case 'info':
        console.log(message);
        break;
      case 'warn':
        console.warn(`\x1b[33m${message}\x1b[0m`); // 黄色
        break;
      case 'error':
        console.error(`\x1b[31m${message}\x1b[0m`); // 红色
        break;
    }
  }

  /**
   * 内部方法：写入文件（同步追加）
   * @param message 格式化后的消息
   */
  private writeToFile(message: string): void {
    if (!this.logFilePath) return;

    try {
      fs.appendFileSync(this.logFilePath, message + '\n', { encoding: 'utf-8' });

      // 检查文件大小，执行轮转
      this.checkRotate();
    } catch (err) {
      console.error('写入日志文件失败:', err);
    }
  }

  /**
   * 检查是否需要日志轮转
   */
  private checkRotate(): void {
    if (!this.logFilePath || !this.logDir) return;

    try {
      const stats = fs.statSync(this.logFilePath);

      if (stats.size >= this.maxFileSize) {
        this.rotateLog();
      }
    } catch {
      // 文件不存在或其他错误，忽略
    }
  }

  /**
   * 执行日志轮转
   * 将当前日志文件重命名为带编号的备份，并创建新文件
   */
  rotateLog(): void {
    if (!this.logFilePath || !this.logDir) return;

    try {
      // 关闭当前文件句柄后进行轮转
      for (let i = this.maxFiles - 1; i >= 1; i--) {
        const oldPath = this.getRotatedPath(i);
        const newPath = this.getRotatedPath(i + 1);

        if (fs.existsSync(oldPath)) {
          if (i + 1 > this.maxFiles) {
            fs.unlinkSync(oldPath); // 删除最旧的
          } else {
            fs.renameSync(oldPath, newPath);
          }
        }
      }

      // 重命名当前日志文件
      const rotatedPath = this.getRotatedPath(1);
      if (fs.existsSync(this.logFilePath)) {
        fs.renameSync(this.logFilePath, rotatedPath);
      }

      // 创建新的空日志文件
      fs.writeFileSync(this.logFilePath, '', { encoding: 'utf-8' });
    } catch (err) {
      console.error('日志轮转失败:', err);
    }
  }

  /**
   * 获取轮转后的日志文件路径
   * @param index 轮转编号
   */
  private getRotatedPath(index: number): string {
    const ext = path.extname(this.logFilePath!);
    const base = this.logFilePath!.replace(ext, '');
    return `${base}.${index}${ext}`;
  }

  /**
   * 获取日志文件路径
   */
  getLogFilePath(): string | null {
    return this.logFilePath;
  }

  /**
   * 检查日志记录器是否已配置文件输出
   */
  hasFileOutput(): boolean {
    return this.logFilePath !== null;
  }

  /**
   * 析构函数
   */
  destructor(): void {
    this.close();
  }
}

// 创建默认日志记录器实例
let defaultLogger: Logger | null = null;

/**
 * 获取默认日志记录器
 */
export function getLogger(): Logger {
  if (!defaultLogger) {
    defaultLogger = new Logger();
  }
  return defaultLogger;
}

/**
 * 创建新的日志记录器实例
 */
export function createLogger(config?: Partial<LoggerConfig>): Logger {
  return new Logger(config);
}

/**
 * 快捷方法：设置默认日志记录器的日志文件
 * 日志文件命名为 schedule-detector-{date}.log 格式
 */
export function setDefaultLogFile(filePath?: string): void {
  const logger = getLogger();
  if (filePath) {
    logger.setLogFile(filePath);
  } else {
    // 默认日志文件路径
    const logDir = path.join(process.cwd(), 'logs');
    const date = new Date().toISOString().split('T')[0];
    logger.setLogFile(path.join(logDir, `schedule-detector-${date}.log`));
  }
}

/**
 * 快捷方法：设置默认日志记录器的级别
 */
export function setDefaultLogLevel(level: LogLevel): void {
  getLogger().setLevel(level);
}
