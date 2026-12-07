-- 可回收物收货台账 · Cloudflare D1 数据库表结构
-- 用法：Cloudflare 后台 → Workers & Pages → D1 → 你的数据库 → Console → 粘贴执行

-- 每条记录整条 JSON 存进 data 字段，前端解析；id 用于按记录ID合并，ts 用于冲突时取较新
CREATE TABLE IF NOT EXISTS records (
  id   TEXT PRIMARY KEY,
  ts   INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_records_ts ON records(ts);

-- 删除标记：让多台设备都能同步“某条记录已删除”
CREATE TABLE IF NOT EXISTS deleted (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_deleted_ts ON deleted(ts);
