# Duty Schedule Conflict Detector and Optimizer

Automatically read schedule tables (CSV/Excel) from the Medical Affairs Department or Nursing Department, detect scheduling conflicts that violate hospital rules, and output conflict reports with adjustment suggestions.

## Project Background

The Medical Affairs Department and Nursing Department need to manually review large numbers of schedule tables monthly. Review items include rules such as consecutive shift overtime, emergency-outpatient consecutive shifts, and dual shifts in a single day. Traditional manual review is inefficient, prone to omissions, and especially difficult to identify potential conflicts in complex scenarios like cross-department scheduling or holiday scheduling.

This tool aims to automate schedule review by using a rule engine to comprehensively detect scheduling violations and provide adjustment suggestions, helping schedulers quickly identify and resolve scheduling conflicts, improving schedule quality and work efficiency.

## Features

- **Multi-format Parsing**: Automatically parse CSV and Excel (.xlsx/.xls) schedule tables, supporting both Chinese and English column name variants
- **Smart Column Detection**: Automatically identify columns such as staff ID, name, department, shift, and date, supporting multiple date formats
- **Rule Engine**: Built-in common Chinese hospital scheduling rules (consecutive shift overtime, emergency-outpatient consecutive, single-day dual shifts, etc.)
- **Conflict Detection**: Comprehensive detection of scheduling violations, categorized by severity level
- **Adjustment Suggestions**: Automatically generate adjustment suggestions to help schedulers quickly optimize schedules
- **Multi-format Reports**: Support for colored console output, HTML visual reports, and JSON data export
- **Flexible Configuration**: Support for YAML/JSON custom rule configuration
- **Logging**: Complete runtime logs with log file output

## Built-in Rules

| Rule Name | Description | Severity |
|-----------|-------------|----------|
| Consecutive Shift Overtime | Same person on consecutive duty for more than 24 hours | Warn |
| Emergency-Outpatient Consecutive | Outpatient shift within 8 hours after emergency shift | Warn |
| Single-Day Dual Shift | Same person has two different shifts on the same day | Error |
| Weekly Hours Overtime | Weekly working hours exceed 56 hours | Warn |
| Insufficient Rest After Night Shift | New shift arranged within 12 hours after night shift | Warn |
| Holiday Consecutive Shifts | Legal holiday consecutive shifts exceed 3 days | Warn |
| Cross-Department Scheduling | Junior doctor on solo cross-department duty | Warn |

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

## Usage

### Basic Usage

```bash
# Detect scheduling conflicts (auto-detect format)
node dist/index.js --file ./data/schedule.csv

# Specify Excel file
node dist/index.js --file ./data/schedule.xlsx

# Output HTML report
node dist/index.js --file ./data/schedule.csv --format html --output report.html

# Output JSON format
node dist/index.js --file ./data/schedule.csv --format json --output report.json

# Use custom rules
node dist/index.js --file ./data/schedule.csv --rules ./config/custom-rules.yaml

# Verbose logging mode
node dist/index.js --file ./data/schedule.csv --verbose
```

### Command Line Arguments

| Argument | Description |
|----------|-------------|
| `--file, -f <path>` | Schedule file path (CSV/Excel) |
| `--format, -o <type>` | Output format: console/html/json (default: console) |
| `--output, -O <path>` | Output file path (when format is not console) |
| `--rules, -r <path>` | Custom rule config file (YAML/JSON) |
| `--verbose, -v` | Verbose log output |
| `--help, -h` | Show help information |
| `--version, -V` | Show version information |

## Configuration Files

Configuration files are located in the `config/` directory:

- `default-rules.yaml` - Default rule set
- `holidays.yaml` - Legal holiday list
- `departments.yaml` - Department configuration
- `thresholds.yaml` - Threshold configuration
- `sample-config.yaml` - Complete configuration example

### Configuration File Details

#### default-rules.yaml (Default Rule Set)

Defines all scheduling rules used in the system and their default states. Each rule contains:

- `ruleId`: Unique rule identifier
- `enabled`: Whether enabled (true/false)
- `severity`: Severity level (info/warn/error)
- `params`: Rule parameters (e.g., max consecutive duty hours)

#### holidays.yaml (Legal Holidays)

Configure the year's legal holiday dates for detecting "holiday consecutive shifts" violations:

- `holidays`: Holiday list with dates and names
- `compensatoryWeekends`: Weekend dates that need to work due to shift adjustments

#### departments.yaml (Department Configuration)

Configure hospital department name mappings and cross-department scheduling rules:

- `departmentMappings`: Department alias mappings (e.g., "心脏内科" → "心内科")
- `crossDepartmentConfig`: Cross-department scheduling special configuration

#### thresholds.yaml (Threshold Configuration)

Configure various threshold parameters used in scheduling rules:

- `continuousDuty.maxHours`: Maximum consecutive duty hours
- `emergencyOutpatient.minGapHours`: Minimum gap hours between emergency and outpatient
- `weeklyHours.maxHours`: Maximum weekly working hours
- `shiftDurations`: Duration definitions for various shift types

#### sample-config.yaml (Complete Configuration Example)

Shows a complete example of all available configuration items; can be copied as `custom-config.yaml` for custom use.

## Project Structure

```
duty-schedule-conflict-detector/
├── src/
│   ├── models/         # Data models
│   ├── parsers/        # CSV/Excel parsers
│   ├── engine/         # Rule engine and conflict detection
│   ├── reporters/      # Report generators
│   ├── cli/            # CLI main program
│   └── utils/          # Utility functions
├── config/             # Configuration files
├── data/                # Sample data
└── templates/           # HTML templates
```

## Tech Stack

- **Node.js / TypeScript** - Main language
- **csv-parse** - CSV parsing
- **xlsx** - Excel parsing
- **commander** - CLI framework
- **yaml** - YAML configuration parsing
- **picocolors** - Colored output

## Example Output

### Console Output Example

After running `node dist/index.js --file ./data/schedule.csv`, the console outputs:

```
╔═══════════════════════════════════════════════════════════════╗
║          Duty Schedule Conflict Detector v1.0.0              ║
║          Detection Time: 2026-04-22 10:30:15                   ║
╚═══════════════════════════════════════════════════════════════╝

📊 Detection Results Summary
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Total Entries: 45
  Total Violations: 7
    🔴 Error: 1
    🟡 Warn: 6
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 Violation Details (Sorted by Severity)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  🔴 [Error] Single-Day Dual Shift
      Staff: Zhang San (A1001) - Internal Medicine
      Date: 2026-04-15
      Description: Same person has two different shifts on the same day (Day + Night)

  🟡 [Warn] Consecutive Shift Overtime
      Staff: Li Si (A1002) - Surgery
      Date: 2026-04-10 ~ 2026-04-12
      Description: Consecutive duty for more than 72 hours

  🟡 [Warn] Insufficient Rest After Night Shift
      Staff: Wang Wu (A1003) - Emergency
      Date: 2026-04-18
      Description: New shift arranged within 8 hours after night shift
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💡 Adjustment Suggestions
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  1. [High Priority] Swap Zhang San's 2026-04-15 day shift with Zhao Liu from Internal Medicine
  2. [Medium Priority] Change Li Si's 2026-04-12 night shift to rest
  3. [Medium Priority] Adjust Wang Wu's 2026-04-18 outpatient shift to after 14:00
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### HTML Report Example

The HTML report includes the following visual content:

- **Top Summary Cards**: Total entries, total violations, Error/Warn distribution pie chart
- **Violation List Table**: Sortable, filterable by department/rule type
- **Staff Violation Grouping**: Collapsible display by staff showing all their violations
- **Rule Distribution Bar Chart**: Comparison of violation counts by rule type
- **Adjustment Suggestions Panel**: Sorted by priority, exportable as checklist

### JSON Output Example

```json
{
  "generatedAt": "2026-04-22T10:30:15.000Z",
  "summary": {
    "totalEntries": 45,
    "totalViolations": 7,
    "errorCount": 1,
    "warnCount": 6
  },
  "violations": [
    {
      "ruleId": "single-day-dual-shift",
      "ruleName": "Single-Day Dual Shift",
      "severity": "error",
      "staffId": "A1001",
      "staffName": "Zhang San",
      "department": "Internal Medicine",
      "date": "2026-04-15",
      "message": "Same person has two different shifts on the same day (Day + Night)"
    }
  ],
  "suggestions": [
    {
      "priority": "high",
      "action": "swap",
      "description": "Swap Zhang San's 2026-04-15 day shift with Zhao Liu from Internal Medicine",
      "estimatedImpact": "No new conflicts"
    }
  ]
}
```

## Output Report Interpretation

### Severity Description

| Level | Icon | Meaning | Handling Suggestion |
|-------|------|---------|---------------------|
| Error | 🔴 | Severe conflict, must be handled | Prioritize shift swaps |
| Warn | 🟡 | Warning, may have issues | Evaluate and decide whether to adjust |

### Rule Descriptions

- **Single-Day Dual Shift**: Same person scheduled for two different shifts on the same day, may result in excessive working hours
- **Consecutive Shift Overtime**: Same person on consecutive duty for more than 24 hours, violates labor protection regulations
- **Emergency-Outpatient Consecutive**: Outpatient shift within 8 hours after emergency shift, insufficient rest for emergency doctors
- **Insufficient Rest After Night Shift**: New shift arranged within 12 hours after night shift
- **Weekly Hours Overtime**: Weekly working hours exceed 56 hours (approximately 8 hours per day)
- **Holiday Consecutive Shifts**: Legal holiday consecutive shifts exceed 3 days
- **Cross-Department Scheduling**: Junior doctor on solo cross-department duty (requires qualification list configuration)

### Adjustment Suggestion Priority

| Priority | Description |
|----------|-------------|
| High | Will cause Error-level violation, needs immediate handling |
| Medium | Warn-level violation, recommended to evaluate and handle |
| Low | Minor issue, handle as appropriate |

## FAQ

### Q: What schedule table formats are supported?

Supports CSV (.csv) and Excel (.xlsx/.xls) formats. The system automatically detects file type and selects the corresponding parser.

### Q: What are the required columns for the schedule table?

Required columns: staff ID/number, name, department, shift type, date. The system automatically recognizes Chinese and English column name variants.

### Q: How to handle non-standard column names?

Supports configuring column name alias mappings in `config/departments.yaml` to map non-standard column names to standard fields.

### Q: How to customize rules?

In `config/default-rules.yaml`, you can enable/disable specific rules or adjust rule parameters (such as the hours limit for consecutive shift overtime).

### Q: How to configure holidays?

Configure the year's legal holiday dates in `config/holidays.yaml`; the system uses this to detect holiday consecutive shift violations.

### Q: Can generated reports be processed further?

Yes. Use `--format json` to output JSON format, which can be integrated with other systems or used for secondary analysis.

### Q: How to view detailed logs?

Use the `--verbose` parameter to output detailed runtime logs, including parsing process and rule matching details.

### Q: Does the tool support batch detection of multiple files?

The current version supports detecting one file at a time. For batch processing, you can use shell scripts to call it in a loop.

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
