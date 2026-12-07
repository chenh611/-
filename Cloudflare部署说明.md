# 云端账本部署说明（Cloudflare）

这套方案让台账数据真正存到云端，iPhone / iPad / 电脑看到同一份账，不再依赖 iOS 本地存储。

## 一、它由什么组成

| 文件 | 作用 |
|---|---|
| `index.html` | 网页本体（已改造，增加「云端账本」同步） |
| `functions/api/ledger.js` | 云端接口：读写记录、读写云端 Excel |
| `schema.sql` | 云数据库建表语句（只需执行一次） |

云端用两个免费服务：
- **D1 数据库**：存每一笔记录，多设备按记录 ID 合并，不会互相覆盖。
- **R2 存储桶**：存一份最新的 `ledger.xlsx`，随时用 WPS / Excel 打开。

免费额度（个人完全够用）：D1 每天 5 万次写入 / 500 万次读取、5GB 存储；R2 每月 10GB 存储、100 万次读取。这个台账一天几十笔，用不完。

## 二、部署步骤

### 第 1 步：建 D1 数据库

1. 登录 Cloudflare → 左侧 **Workers & Pages** → **D1 SQL 数据库** → **Create database**
2. 名称填 `recycle-ledger`（随意，但后面要对得上）
3. 建好后点进这个数据库 → **Console** 标签 → 把 `schema.sql` 的全部内容粘贴进去 → **Execute**
4. 记下数据库 **Database ID**（形如 `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`）

### 第 2 步：建 R2 存储桶

1. Cloudflare 左侧 **R2 Object Storage** → **Create bucket**
2. 名称填 `recycle-ledger`（随意）
3. 其他默认，创建即可

> 注意：R2 需要账号绑定过付款方式（信用卡）才能开通，但有免费额度，正常用量不会扣费。

### 第 3 步：把网页和接口部署到 Pages

1. Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Upload assets**（直接上传文件夹）
2. 把本文件夹里的这些文件上传（保持目录结构）：
   ```
   index.html
   functions/api/ledger.js
   ```
   `schema.sql` 和本说明文件不用上传。
3. 项目名填 `recycle-ledger`，部署完成后会得到一个网址，如 `https://recycle-ledger.pages.dev`

### 第 4 步：绑定数据库和存储桶（最关键，别漏）

1. 进入刚建好的 Pages 项目 → **Settings** → **Functions** 标签
2. 找到 **D1 database bindings** → **Add binding**：
   - Variable name 填 `DB`（必须大写，不能改）
   - D1 database 选第 1 步建的 `recycle-ledger`
   - 保存
3. 在同一页找到 **R2 bucket bindings** → **Add binding**：
   - Variable name 填 `LEDGER`（必须大写，不能改）
   - R2 bucket 选第 2 步建的 `recycle-ledger`
   - 保存
4. 绑定后必须**重新部署一次**才生效：Deployments → 最新一次 → **Retry deployment**

### 第 5 步：（可选）设置访问口令

不设置的话，任何拿到网址的人都能看和改这份账。如果只想自己人用：

- Pages 项目 → **Settings** → **Environment variables** → **Add variable**
- 名称填 `LEDGER_TOKEN`，值填一个只有你知道的口令
- 保存后重新部署
- 之后第一次打开网页，会提示输入口令，填一次就记住

### 第 6 步：验证

打开你的 Pages 网址，切到「数据文件」页 → 「云端账本」：

- 显示 **已连接** = 成功
- 记一笔 → 看是否提示同步；换一台设备打开同一网址，应能看到这笔记录
- 点「生成云端 Excel」→ 再点「打开云端 Excel」，应能看到带照片的完整台账

## 三、日常怎么用（给使用者）

- **正常记账**：和以前一样，保存时自动上传云端，不用额外操作。
- **换设备 / 重新打开**：自动拉取云端记录，不用手动导入。
- **看 Excel**：「数据文件」→「云端账本」→「生成云端 Excel」，然后「打开云端 Excel」。在 iPhone 上会走分享菜单，可存到「文件」App 或发微信。
- **断网时**：照常记账，数据先存本机；恢复网络后到「数据文件」页点一次「立即同步」。

## 四、数据安全说明

- 云端 D1 数据库是**主账本**，本机只是缓存。即使 iOS 清掉本地数据，打开网页会从云端拉回来。
- 多台设备同时记账按记录 ID 合并，同一条记录取时间较新的；删除会同步到所有设备，且不会被旧设备「复活」。
- 云端 Excel 是快照，每次点「生成云端 Excel」时按当前全部记录重建，不会累积旧数据。
- 建议仍偶尔点「保存数据文件（下载 xlsx）」留一份本地备份，双保险。

## 五、出问题怎么办

| 现象 | 原因 / 处理 |
|---|---|
| 云端账本显示「连不上」 | 第 4 步绑定没做，或绑定后没重新部署；检查变量名必须是 `DB` 和 `LEDGER` |
| 提示「访问口令不正确」 | 第 5 步设了口令，在页面「云端账本」卡片里填对即可 |
| 生成 Excel 提示未绑定 R2 | R2 绑定名不是 `LEDGER`，或账号没开通 R2（需绑卡） |
| 换设备看不到记录 | 点「立即同步」；确认两台设备访问的是同一个网址 |
| 记录没同步上去 | 检查浏览器是否开了拦截；点「立即同步」手动触发 |
