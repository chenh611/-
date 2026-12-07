# 可回收物收货台账（云端版）

单文件网页台账，数据存 Cloudflare D1 数据库，自动生成一份云端 Excel 快照。支持 iPhone / iPad / 电脑多设备共用一份账，离线可记账、联网自动同步。

## 部署前必做

**打开 `wrangler.jsonc`，把这一行的占位符换成你真实的 D1 数据库 ID：**

```jsonc
"database_id": "REPLACE_WITH_YOUR_D1_DATABASE_ID"
```

不填这一步，部署会报 `database not found` 失败。

另外建议设置访问口令（否则任何拿到网址的人都能看和改这份账）：
Cloudflare 后台 → 你的 Worker → Settings → Variables and Secrets → Add secret，
名称填 `LEDGER_TOKEN`，值填你的口令。不要把它写进代码库。

## 目录结构

```
仓库根目录/
├── wrangler.jsonc       Worker 配置（需填数据库 ID）
├── src/
│   └── index.js         云端接口（D1 读写 + R2 存 Excel）
├── public/
│   └── index.html       网页本体（已加云端同步）
├── schema.sql           D1 建表语句（只在后台执行一次）
└── README.md            本说明
```

注意：网页文件必须在 `public/` 里，根目录不要放 `index.html`。
仓库里不要出现 `functions/` 目录，否则 wrangler 会判定为 Pages 项目而拒绝部署。

## 部署步骤

1. **建 D1 数据库**：Cloudflare 后台 → Workers & Pages → D1 SQL 数据库 → Create database，名称填 `recycle-ledger`。建好后进 Console，粘贴 `schema.sql` 全部内容并 Execute，然后复制 Database ID。
   > 若报 `No SQL statements detected`：不要连中文注释一起复制，只复制 `CREATE TABLE ...` / `CREATE INDEX ...` 这些语句本身（本仓库的 `schema.sql` 已去掉注释，直接全选复制即可）。
2. **填数据库 ID**：按上面「部署前必做」修改 `wrangler.jsonc`。
3. **推送到 Git 仓库**：把这个目录的内容提交并推送到你连接 Cloudflare 的那个仓库。Cloudflare 会自动跑 `npx wrangler deploy`。
4. **设置访问口令**（可选但推荐）：按上面说明添加 `LEDGER_TOKEN` secret，保存后重新部署一次。

### 关于 R2 / 云端 Excel（当前未启用）

当前配置**不含 R2 存储桶**，这是有意为之：记账、多设备同步、iOS 数据持久化全部只依赖 D1，完全正常；只是没有「生成/打开云端 Excel」这两个按钮（页面会自动隐藏它们）。你仍可在「数据文件」页照常导出 Excel/CSV。

以后想加回云端 Excel：在 Cloudflare 建一个名为 `recycle-ledger` 的 R2 桶，然后在 `wrangler.jsonc` 的 `d1_databases` 后加上（注意前一个 `]` 后要加英文逗号）：

```jsonc
"r2_buckets": [{ "binding": "LEDGER", "bucket_name": "recycle-ledger" }],
```

重新部署后页面会自动显示那两个按钮，无需改网页代码。R2 需账号绑过付款方式，但有免费额度，这个用量不会扣费。

## 验证

打开网址 → 「数据文件」页 → 「云端账本」卡片：

- 显示 **已连接** = 成功
- 记一笔 → 换台设备打开同一网址 → 应能看到这笔
- 点「生成云端 Excel」→「打开云端 Excel」，应能看到带照片的完整台账

## 日常使用

- **正常记账**：和以前一样，保存时自动上传云端。
- **换设备 / 重新打开**：自动拉取云端记录，不用手动导入。
- **看 Excel**：「数据文件」→「云端账本」→「生成云端 Excel」→「打开云端 Excel」。iPhone 上走分享菜单，可存到「文件」App 或发微信。
- **断网时**：照常记账，数据先存本机；恢复网络后点一次「立即同步」。

## 数据说明

- D1 数据库是主账本，本机只是缓存。即使 iOS 清掉本地数据，打开网页会从云端拉回来。
- 多设备同时记账按记录 ID 合并，同一条取时间较新的；删除会同步到所有设备，且不会被旧设备「复活」。
- 云端 Excel 是快照，每次点「生成云端 Excel」按当前全部记录重建。
- 仍建议偶尔点「保存数据文件（下载 xlsx）」留一份本地备份，双保险。

免费额度：D1 每天 5 万次写入 / 500 万次读取、5GB 存储；R2 每月 10GB 存储。这个台账用不完。

## 故障排查

| 现象 | 原因 / 处理 |
|---|---|
| 报 `functions directory` 错误 | 仓库里还留着 `functions/` 目录，删掉它 |
| 报 `database not found` | `wrangler.jsonc` 里数据库 ID 没填或填错 |
| 报 `bucket not found` | 配置里还留着 `r2_buckets` 但没建桶；删掉该段即可 |
| 网页显示「云端连不上」 | 检查 `src/index.js` 是否上传；看 Cloudflare Worker 的 Logs |
| 提示「访问口令不正确」 | 填对 `LEDGER_TOKEN`，或在页面「云端账本」卡片里输入 |
| 换设备看不到记录 | 点「立即同步」；确认两台设备访问同一网址 |
| 记录没同步上去 | 点「立即同步」手动触发；看 Worker Logs 有无报错 |
