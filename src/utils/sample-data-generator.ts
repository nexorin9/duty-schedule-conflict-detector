/**
 * 示例数据生成器
 * 生成模拟排班数据用于测试和演示
 */

import { writeFileSync, existsSync, mkdirSync } from 'fs';
import * as XLSX from 'xlsx';
import { ScheduleEntry, Staff, Shift, ShiftType, StaffRole } from '../models/types.js';
import { formatDate, addDays, isWeekend } from './date-utils.js';

/** 中国常见姓氏 */
const SURNAMES = [
  '张', '王', '李', '刘', '陈', '杨', '黄', '赵', '周', '吴',
  '徐', '孙', '马', '朱', '胡', '郭', '何', '林', '高', '罗',
];

/** 中国常见名字 */
const GIVEN_NAMES = [
  '伟', '芳', '娜', '秀英', '敏', '静', '丽', '强', '磊', '军',
  '洋', '勇', '艳', '杰', '娟', '涛', '明', '超', '秀兰', '霞',
  '平', '刚', '桂英', '文', '建华', '建国', '建军', '海', '志强',
];

/** 科室列表 */
const DEPARTMENTS = [
  '内科', '外科', '儿科', '妇产科', '急诊科', '骨科', '神经科',
  '泌尿科', '眼科', '耳鼻喉科', '皮肤科', '康复科', 'ICU', '麻醉科',
];

/** 班次名称映射 */
const SHIFT_NAMES: Record<ShiftType, string> = {
  day: '白班',
  night: '夜班',
  emergency: '急诊班',
  outpatient: '门诊班',
  oncall: '值班',
  rest: '休息',
};

/** 班次时间段 */
const SHIFT_TIMES: Record<ShiftType, { start: string; end: string }> = {
  day: { start: '08:00', end: '17:00' },
  night: { start: '17:00', end: '08:00' },
  emergency: { start: '08:00', end: '20:00' },
  outpatient: { start: '08:00', end: '12:00' },
  oncall: { start: '17:00', end: '17:00' },
  rest: { start: '00:00', end: '00:00' },
};

/** 角色列表 */
const ROLES: StaffRole[] = ['doctor', 'nurse', 'technician', 'pharmacist'];

/** 随机选择数组元素 */
function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 随机选择多个不重复的元素 */
function randomChoices<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

/** 生成随机姓名 */
function generateName(): string {
  return randomChoice(SURNAMES) + randomChoice(GIVEN_NAMES);
}

/**
 * 生成人员列表
 * @param count 人员数量
 * @param department 科室名称
 * @returns 人员列表
 */
export function generateStaffList(count: number, department: string): Staff[] {
  const staff: Staff[] = [];
  for (let i = 1; i <= count; i++) {
    const id = `E${String(i).padStart(3, '0')}`;
    staff.push({
      id,
      name: generateName(),
      department,
      role: randomChoice(ROLES),
      qualifications: [],
    });
  }
  return staff;
}

/**
 * 生成某日所有班次
 * @param date 日期
 * @returns 班次列表
 */
export function generateShifts(date: Date): Shift[] {
  const dateStr = formatDate(date);
  const shifts: Shift[] = [];
  const shiftTypes: ShiftType[] = ['day', 'night', 'emergency', 'outpatient', 'oncall'];

  shiftTypes.forEach((type, idx) => {
    shifts.push({
      id: `shift-${dateStr}-${idx}`,
      name: SHIFT_NAMES[type],
      startTime: SHIFT_TIMES[type].start,
      endTime: SHIFT_TIMES[type].end,
      type,
      durationHours: type === 'day' ? 8 : type === 'night' ? 15 : type === 'emergency' ? 12 : type === 'outpatient' ? 4 : 24,
    });
  });

  return shifts;
}

/**
 * 生成模拟排班表
 * @param departmentCount 科室数量
 * @param staffPerDept 每科室人数
 * @param days 天数
 * @returns 排班记录列表
 */
export function generateSampleSchedule(
  departmentCount: number,
  staffPerDept: number,
  days: number
): ScheduleEntry[] {
  const entries: ScheduleEntry[] = [];
  const startDate = new Date(2026, 3, 1); // 2026-04-01

  // 为每个科室生成人员
  const allStaff: Staff[] = [];
  const selectedDepts = randomChoices(DEPARTMENTS, departmentCount);

  selectedDepts.forEach((dept, deptIdx) => {
    const deptStaff = generateStaffList(staffPerDept, dept);
    // 给工号加上科室前缀以区分
    deptStaff.forEach(staff => {
      staff.id = `E${deptIdx + 1}${staff.id.slice(1)}`;
    });
    allStaff.push(...deptStaff);
  });

  // 为每一天生成排班
  for (let d = 0; d < days; d++) {
    const date = addDays(startDate, d);
    const dateStr = formatDate(date);
    const isWeekendDay = isWeekend(date);

    // 每天每个员工最多一个班次
    allStaff.forEach((staff, staffIdx) => {
      // 随机决定该员工今天是否有班（80%概率有班，周末60%）
      const hasShift = isWeekendDay ? Math.random() < 0.6 : Math.random() < 0.8;
      if (!hasShift) return;

      // 选择班次类型
      let shiftType: ShiftType;
      if (staff.role === 'doctor') {
        // 医生：白班、夜班、门诊、值班
        shiftType = randomChoice(['day', 'night', 'outpatient', 'oncall']);
      } else if (staff.role === 'nurse') {
        // 护士：白班、夜班、急诊班
        shiftType = randomChoice(['day', 'night', 'emergency']);
      } else {
        shiftType = 'day';
      }

      entries.push({
        id: `entry-${dateStr}-${staffIdx}`,
        staffId: staff.id,
        staffName: staff.name,
        department: staff.department,
        shiftId: `shift-${dateStr}-${shiftType}`,
        shiftName: SHIFT_NAMES[shiftType],
        shiftType,
        date: dateStr,
        startTime: SHIFT_TIMES[shiftType].start,
        endTime: SHIFT_TIMES[shiftType].end,
      });
    });
  }

  return entries;
}

/**
 * 故意引入规则违反（用于测试）
 * @param entries 排班记录列表
 * @param ruleIds 要引入的规则ID列表
 * @returns 修改后的排班记录
 */
export function introduceViolations(
  entries: ScheduleEntry[],
  ruleIds: string[]
): ScheduleEntry[] {
  const result = [...entries];

  // 按人员分组
  const staffEntries = new Map<string, ScheduleEntry[]>();
  result.forEach(entry => {
    const list = staffEntries.get(entry.staffId) || [];
    list.push(entry);
    staffEntries.set(entry.staffId, list);
  });

  // 规则1：连续值班超限（同一人员连续值班超过24小时）
  if (ruleIds.includes('consecutive-overtime')) {
    staffEntries.forEach((entriesForStaff, staffId) => {
      // 找连续日期的夜班，制造连续超24小时
      for (let i = 0; i < entriesForStaff.length - 1; i++) {
        const curr = entriesForStaff[i];
        const next = entriesForStaff[i + 1];
        const currDate = new Date(curr.date);
        const nextDate = new Date(next.date);
        const dayDiff = Math.round((nextDate.getTime() - currDate.getTime()) / (1000 * 60 * 60 * 24));

        if (dayDiff === 1 && curr.shiftType === 'night' && next.shiftType === 'night') {
          // 在夜班后紧接再加一个班次（模拟连续值班超过24小时）
          const conflictDate = addDays(currDate, 1);
          const conflictEntry: ScheduleEntry = {
            ...curr,
            id: `entry-violation-${staffId}-consec`,
            date: formatDate(conflictDate),
            shiftType: 'day',
            shiftName: '白班',
          };
          result.push(conflictEntry);
          break;
        }
      }
    });
  }

  // 规则2：急诊-门诊相连（急诊班后8小时内接门诊班）
  if (ruleIds.includes('emergency-outpatient-adjacent')) {
    staffEntries.forEach((entriesForStaff) => {
      for (let i = 0; i < entriesForStaff.length - 1; i++) {
        const curr = entriesForStaff[i];
        const next = entriesForStaff[i + 1];
        const currDate = new Date(curr.date);
        const nextDate = new Date(next.date);
        const dayDiff = Math.round((nextDate.getTime() - currDate.getTime()) / (1000 * 60 * 60 * 24));

        if (dayDiff === 1 && curr.shiftType === 'emergency' && next.shiftType === 'outpatient') {
          // 已经在急诊后接门诊班了，保持这样
          break;
        }
      }
    });
  }

  // 规则3：单日双班（同一人员同一天有两个不同班次）
  if (ruleIds.includes('double-shift')) {
    staffEntries.forEach((entriesForStaff, staffId) => {
      // 按日期分组
      const dateEntries = new Map<string, ScheduleEntry[]>();
      entriesForStaff.forEach(entry => {
        const list = dateEntries.get(entry.date) || [];
        list.push(entry);
        dateEntries.set(entry.date, list);
      });

      // 给某一天再加一个班次
      dateEntries.forEach((dayEntries, date) => {
        if (dayEntries.length >= 1) {
          const existingShift = dayEntries[0].shiftType;
          const newShiftType: ShiftType = existingShift === 'day' ? 'night' : 'day';
          const conflictEntry: ScheduleEntry = {
            ...dayEntries[0],
            id: `entry-violation-${staffId}-double-${date}`,
            shiftType: newShiftType,
            shiftName: SHIFT_NAMES[newShiftType],
          };
          result.push(conflictEntry);
        }
      });
    });
  }

  // 规则4：夜班后休息不足（夜班结束后12小时内排了新班次）
  if (ruleIds.includes('insufficient-rest')) {
    staffEntries.forEach((entriesForStaff) => {
      for (let i = 0; i < entriesForStaff.length - 1; i++) {
        const curr = entriesForStaff[i];
        const next = entriesForStaff[i + 1];
        const currDate = new Date(curr.date);
        const nextDate = new Date(next.date);
        const dayDiff = Math.round((nextDate.getTime() - currDate.getTime()) / (1000 * 60 * 60 * 24));

        if (dayDiff === 1 && curr.shiftType === 'night') {
          // 在夜班后第二天排一个白班（夜班结束到第二天白班开始不满12小时）
          const existingNext = entriesForStaff.find(e => e.date === next.date);
          if (existingNext) {
            existingNext.shiftType = 'day';
            existingNext.shiftName = '白班';
          }
          break;
        }
      }
    });
  }

  return result;
}

/**
 * 引入人员时间冲突（同一人员同一时间有两个班次）
 * @param entries 排班记录列表
 * @returns 修改后的排班记录
 */
export function introduceConflicts(entries: ScheduleEntry[]): ScheduleEntry[] {
  const result = [...entries];

  // 随机找一个条目，在同一天再插入一个不同班次
  if (entries.length > 10) {
    const idx = Math.floor(Math.random() * (entries.length - 10));
    const original = entries[idx];
    const newEntry: ScheduleEntry = {
      ...original,
      id: `entry-conflict-${idx}`,
      shiftType: original.shiftType === 'day' ? 'night' : 'day',
      shiftName: original.shiftType === 'day' ? '夜班' : '白班',
    };
    result.push(newEntry);
  }

  return result;
}

/**
 * 将排班记录保存为 CSV 文件
 * @param path 文件路径
 * @param entries 排班记录列表
 */
export function saveSampleCsv(path: string, entries: ScheduleEntry[]): void {
  // 确保目录存在
  const dir = path.substring(0, path.lastIndexOf('/') > 0 ? path.lastIndexOf('/') : path.lastIndexOf('\\'));
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // CSV 头部
  const header = '工号,姓名,科室,班次,日期,班次类型';
  const rows = entries.map(entry => {
    const values = [
      entry.staffId,
      entry.staffName || '',
      entry.department || '',
      entry.shiftName || '',
      entry.date,
      entry.shiftType || '',
    ];
    // 用双引号包裹并转义内部双引号
    return values.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });

  const csv = [header, ...rows].join('\r\n');
  writeFileSync(path, csv, 'utf-8');
}

/**
 * 将排班记录保存为 Excel 文件
 * @param path 文件路径
 * @param entries 排班记录列表
 */
export function saveSampleExcel(path: string, entries: ScheduleEntry[]): void {
  // 确保目录存在
  const dir = path.substring(0, path.lastIndexOf('/') > 0 ? path.lastIndexOf('/') : path.lastIndexOf('\\'));
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const rows = entries.map(entry => ({
    工号: entry.staffId,
    姓名: entry.staffName || '',
    科室: entry.department || '',
    班次: entry.shiftName || '',
    日期: entry.date,
    班次类型: entry.shiftType || '',
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '排班表');

  // 设置列宽
  worksheet['!cols'] = [
    { wch: 10 }, // 工号
    { wch: 10 }, // 姓名
    { wch: 12 }, // 科室
    { wch: 10 }, // 班次
    { wch: 12 }, // 日期
    { wch: 10 }, // 班次类型
  ];

  XLSX.writeFile(workbook, path);
}

/**
 * 生成小规模示例数据（2科室 x 3人 x 7天 = 约30条记录）
 */
export function generateSmallSample(): ScheduleEntry[] {
  const entries = generateSampleSchedule(2, 3, 7);
  return entries;
}

/**
 * 生成中规模示例数据（4科室 x 5人 x 14天 = 约200条记录）
 */
export function generateMediumSample(): ScheduleEntry[] {
  const entries = generateSampleSchedule(4, 5, 14);
  return entries;
}

/**
 * 生成大规模示例数据（8科室 x 8人 x 30天 = 约1500条记录）
 */
export function generateLargeSample(): ScheduleEntry[] {
  const entries = generateSampleSchedule(8, 8, 30);
  return entries;
}

/**
 * 生成包含违规的示例数据
 */
export function generateSampleWithViolations(): ScheduleEntry[] {
  const entries = generateMediumSample();
  return introduceViolations(entries, [
    'consecutive-overtime',
    'double-shift',
    'insufficient-rest',
  ]);
}
