/** Query flags accept nonempty values, except the usual explicit false values. */
export function demoEnabled(value: string | null): boolean {
  const flag = value?.trim().toLowerCase();
  return Boolean(flag && !["false", "0", "no", "off"].includes(flag));
}

/** Deliberately uneven whitespace outside strings; quoted data stays intact. */
function messyJson(value: unknown): string {
  const compact = JSON.stringify(value);
  const whitespace = ["   ", "\n\t", " \n      ", "\t  ", "\n\n ", "", "\n  \t    "];
  let quoted = false, escaped = false, separator = 0, result = " \n\t ";
  for (const char of compact) {
    if (quoted) {
      result += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') {
      quoted = true; result += char;
    } else if ("{}[],:".includes(char)) {
      result += whitespace[separator++ % whitespace.length] + char + whitespace[separator++ % whitespace.length];
    } else result += char;
  }
  return result + "\n   \t";
}

function encoded(value: unknown, layers: number): string {
  let text = messyJson(value);
  for (let i = 1; i < layers; i++) text = JSON.stringify(text);
  return text;
}

const members = [
  { id: 101, name: "林小满", role: "maintainer", active: true,
    profile: { city: "上海", homepage: "https://paseo.sh", score: 98 },
    tags: ["JSON", "工具"], preferences: encoded({ theme: "dark", notifications: { email: true, push: false } }, 2) },
  { id: 102, name: "Alex", role: "developer", active: false,
    profile: { city: "Singapore", homepage: "https://github.com/Mrbunker/paseo-json-formatter", score: 86 },
    tags: ["Web", "插件"], note: null },
  { id: 103, name: "陈一", role: "reviewer", active: true,
    profile: { city: "杭州", score: 92 }, tags: [], note: "引号 \"quoted\"、反斜杠 \\、换行\n都需要保留" },
];

/** A fixed promotional fixture: nested documents decode into tables, folds and links. */
export const DEMO_JSON = messyJson({
  requestId: "demo-release-2026",
  success: true,
  status: 200,
  payload: encoded({
    project: { name: "JSON 格式化体验", version: "1.0.0",
      homepage: "https://mrbunker.github.io/paseo-json-formatter/?demo=true" },
    members: encoded(members, 2),
    checks: encoded([
      { rule: "JSON 字符串嵌套", level: "PASS", detail: encoded({ decoded: true, layers: 3 }, 2) },
      { rule: "废弃 API 检测", level: "WARN", detail: "废弃接口需要迁移", docs: "https://paseo.sh/docs/plugins/" },
      { rule: "URL 与转义字符", level: "PASS", detail: "路径 C:\\projects\\json；字段 a.b；文字 \"hello\"" },
    ], 2),
    settings: encoded({ flags: { enabled: "true", retries: "3", optional: "null", preserve: "00123" } }, 3),
  }, 3),
  activity: [
    encoded({ event: "created", actor: "林小满", changes: [{ path: "$.payload.project.version", before: null, after: "1.0.0" }] }, 2),
    encoded({ event: "reviewed", actor: "陈一", comment: "保留正常文本，展开每一层 JSON 字符串" }, 3),
  ],
  metrics: { durationMs: 12.75, passed: 2, warnings: 1, samples: [0, 1.5, -2, 100] },
  "special.keys": { "a.b": { "中文字段": "复制路径时应保留字段边界" }, "a/b": "斜杠字段", "": "空字段名" },
  ordinaryText: "这是一段普通文字，不会被当作 JSON 解开。",
  malformedInner: "{\"unfinished\":",
  emptyObject: {},
  emptyArray: [],
});
