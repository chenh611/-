/* 可回收物收货台账 · Cloudflare Worker（Workers + 静态资源模式）
   路由：/api/records  GET 拉取全部 / POST 批量写入（按 id 覆盖）
        /api/records?id=xxx  DELETE 删除（写墓碑，供其它设备同步删除）
        /api/ledger.xlsx  GET 取云端 Excel / PUT 上传前端生成的 Excel
        /api/ping  GET 连通性自检
   其它路径交给静态资源（public/index.html）。

   环境变量：LEDGER_TOKEN 访问口令（可选，在 Cloudflare 后台设置）。
*/

const JSON_H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

function json(data, status) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: JSON_H });
}
function fail(msg, status) { return json({ ok: false, error: msg }, status || 400); }

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();

  /* 可选口令校验 */
  const needToken = env.LEDGER_TOKEN || '';
  if (needToken) {
    const got = request.headers.get('X-Ledger-Token') || '';
    if (got !== needToken) return fail('访问口令不正确', 401);
  }

  const DB = env.DB;
  if (!DB) return fail('服务端未绑定 D1 数据库（绑定名 DB）', 500);

  try {
    /* ---------- 记录：拉取 ---------- */
    if (path === '/api/records' && method === 'GET') {
      const out = await DB.prepare('SELECT data, ts FROM records').all();
      const del = await DB.prepare('SELECT id, ts FROM deleted').all();
      const records = (out.results || []).map(function (r) {
        try { return JSON.parse(r.data); } catch (e) { return null; }
      }).filter(Boolean);
      return json({ ok: true, records: records, deleted: del.results || [], serverTime: Date.now() });
    }

    /* ---------- 记录：批量写入 ---------- */
    if (path === '/api/records' && method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return fail('请求体不是合法 JSON'); }
      const list = Array.isArray(body.records) ? body.records : [];
      if (!list.length) return json({ ok: true, saved: 0 });
      if (list.length > 500) return fail('单次最多写入 500 条');

      /* 已被删除的记录不允许被旧设备推回（“复活”防护） */
      const tombstones = await DB.prepare('SELECT id, ts FROM deleted').all();
      const delMap = {};
      (tombstones.results || []).forEach(function (d) { delMap[d.id] = d.ts; });

      const stmts = list.map(function (r) {
        if (!r || !r.id) return null;
        const tomb = delMap[String(r.id)];
        if (tomb !== undefined && (Number(r.ts) || 0) <= tomb) return null;
        return DB.prepare(
          'INSERT INTO records (id, ts, data) VALUES (?, ?, ?) ' +
          'ON CONFLICT(id) DO UPDATE SET ts=excluded.ts, data=excluded.data ' +
          'WHERE excluded.ts >= records.ts'
        ).bind(String(r.id), Number(r.ts) || 0, JSON.stringify(r));
      }).filter(Boolean);
      if (!stmts.length) return json({ ok: true, saved: 0 });
      await DB.batch(stmts);
      return json({ ok: true, saved: stmts.length });
    }

    /* ---------- 记录：删除 ---------- */
    if (path === '/api/records' && method === 'DELETE') {
      const id = url.searchParams.get('id');
      if (!id) return fail('缺少 id');
      await DB.batch([
        DB.prepare('DELETE FROM records WHERE id = ?').bind(id),
        DB.prepare('INSERT OR REPLACE INTO deleted (id, ts) VALUES (?, ?)').bind(id, Date.now())
      ]);
      return json({ ok: true });
    }

    /* ---------- 云端 Excel：上传 ---------- */
    if (path === '/api/ledger.xlsx' && method === 'PUT') {
      const bucket = env.LEDGER;
      if (!bucket) return fail('服务端未绑定 R2 存储桶（绑定名 LEDGER）', 500);
      const buf = await request.arrayBuffer();
      if (!buf || buf.byteLength < 100) return fail('Excel 内容为空');
      if (buf.byteLength > 40 * 1024 * 1024) return fail('Excel 超过 40MB，请减少照片数量');
      await bucket.put('ledger.xlsx', buf, {
        httpMetadata: { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
      });
      return json({ ok: true, size: buf.byteLength, serverTime: Date.now() });
    }

    /* ---------- 云端 Excel：下载 ---------- */
    if (path === '/api/ledger.xlsx' && method === 'GET') {
      const bucket = env.LEDGER;
      if (!bucket) return fail('服务端未绑定 R2 存储桶（绑定名 LEDGER）', 500);
      const obj = await bucket.get('ledger.xlsx');
      if (!obj) return fail('云端还没有 Excel，请先在页面上点一次「生成云端 Excel」', 404);
      const download = url.searchParams.get('download') === '1' ? 'attachment' : 'inline';
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': download + '; filename="ledger.xlsx"',
          'Cache-Control': 'no-store'
        }
      });
    }

    if (path === '/api/ping' && method === 'GET') {
      /* excel 标记：只有绑定了 R2 才启用「生成/打开云端 Excel」 */
      return json({ ok: true, service: 'recycle-ledger', excel: !!env.LEDGER, serverTime: Date.now() });
    }

    return fail('未知接口：' + path, 404);
  } catch (e) {
    return fail((e && e.message) ? e.message : String(e), 500);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.indexOf('/api/') === 0) {
      return handleApi(request, env);
    }
    /* 非接口请求交给静态资源 */
    return env.ASSETS.fetch(request);
  }
};
