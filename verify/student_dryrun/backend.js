/*
  Stand-in for Supabase: a Postgres that runs inside the page (PGlite) with the live project's
  tables, row rules, functions and triggers, behind the same REST addresses supabase-js calls.
  Nothing here can reach the live project. Used by student.html and by node (rules.mjs).
*/
export async function makeBackend(db, seed, { onLog = () => {} } = {}) {
  const has = (await db.query("select to_regclass('public.questions') is not null as ok")).rows[0].ok;
  if (!has) {
    await db.exec(seed.ddl.join("\n"));
    await db.exec("set check_function_bodies=off;\n" + seed.fns.join("\n"));
    for (const [t, rows] of seed.data) {
      for (let i = 0; i < rows.length; i += 50) {
        await db.query(`insert into public."${t}" select * from jsonb_populate_recordset(null::public."${t}", $1::jsonb)`, [JSON.stringify(rows.slice(i, i + 50))]);
      }
    }
    await db.exec(seed.fk.join("\n"));
    await db.exec("set check_function_bodies=off;\n" + seed.post.join("\n"));
    await db.exec(seed.people);
  }
  await db.exec("set timezone='UTC'");
  const ident = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const colType = new Map();
  for (const r of (await db.query("select c.relname t, a.attname n, format_type(a.atttypid,a.atttypmod) ty from pg_attribute a join pg_class c on c.oid=a.attrelid where c.relnamespace='public'::regnamespace and a.attnum>0")).rows) colType.set(r.t + "." + r.n, r.ty);
  const fns = new Map();
  for (const r of (await db.query("select proname, proretset, prorettype::regtype::text ret, proargnames names, (select array_agg(format_type(x,null)) from unnest(proargtypes::oid[]) x) types from pg_proc where pronamespace='public'::regnamespace")).rows) fns.set(r.proname, r);

  const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
  function cond(table, col, expr, args) {
    let not = false;
    if (expr.startsWith("not.")) { not = true; expr = expr.slice(4); }
    const dot = expr.indexOf(".");
    const op = expr.slice(0, dot), val = expr.slice(dot + 1), ty = colType.get(table + "." + col);
    if (!ty) throw { code: "42703", message: `column ${table}.${col} does not exist` };
    let sql;
    if (OPS[op]) { args.push(val); sql = `${ident(col)} ${OPS[op]} ($${args.length}::text)::${ty}`; }
    else if (op === "is") sql = `${ident(col)} is ${{ null: "null", true: "true", false: "false" }[val]}`;
    else if (op === "in") {
      const items = (val.slice(1, -1).match(/"(?:[^"\\]|\\.)*"|[^,]+/g) || []).map((x) => x.startsWith('"') ? x.slice(1, -1).replace(/\\(.)/g, "$1") : x);
      args.push(JSON.stringify(items));
      sql = `${ident(col)} in (select x::${ty} from jsonb_array_elements_text($${args.length}::jsonb) x)`;
    } else throw { code: "PGRST100", message: "stand-in: unknown filter " + op };
    return not ? `not (${sql})` : sql;
  }
  const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

  async function run(uid, work) {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims',$1,true)", [uid ? JSON.stringify({ sub: uid, role: "authenticated" }) : ""]);
      await tx.exec(uid ? "set local role authenticated" : "set local role anon");
      return work(tx);
    });
  }
  const out = (status, body, headers = {}) => ({ status, body: body === undefined ? "" : JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });

  async function handle({ method, url, headers, body, uid }) {
    const u = new URL(url), h = (k) => headers[k.toLowerCase()] || "";
    const p = u.pathname;
    if (p.startsWith("/auth/v1/")) {
      if (p.endsWith("/logout")) return out(204);
      if (p.endsWith("/user")) return uid ? out(200, { id: uid, aud: "authenticated", email: "test01@example.com" }) : out(401, { message: "no session" });
      return out(400, { error_code: "invalid_credentials", code: 400, msg: "Invalid login credentials" });
    }
    if (p.startsWith("/functions/v1/")) return out(503, { error: "stand-in: no Edge Functions" });
    try {
      if (p.startsWith("/rest/v1/rpc/")) {
        const f = fns.get(p.slice(13));
        if (!f) return out(404, { code: "PGRST202", message: "Could not find the function " + p });
        const args = body ? JSON.parse(body) : {}, vals = [], parts = [];
        for (const [k, v] of Object.entries(args)) {
          const i = (f.names || []).indexOf(k), ty = (f.types || [])[i];
          if (!ty) return out(404, { code: "PGRST202", message: "no argument " + k });
          if (ty === "jsonb") { vals.push(JSON.stringify(v)); parts.push(`${ident(k)} => $${vals.length}::text::jsonb`); }
          else if (ty.endsWith("[]")) { vals.push(JSON.stringify(v ?? [])); parts.push(`${ident(k)} => array(select x::${ty.slice(0, -2)} from jsonb_array_elements_text($${vals.length}::text::jsonb) x)`); }
          else { vals.push(v === null || v === undefined ? null : String(v)); parts.push(`${ident(k)} => ($${vals.length}::text)::${ty}`); }
        }
        const call = `public.${ident(f.proname)}(${parts.join(", ")})`;
        const rows = await run(uid, (tx) => tx.query(f.proretset ? `select coalesce(jsonb_agg(t),'[]') r from ${call} t` : `select ${f.ret === "void" ? `${call}::text` : `to_jsonb(${call})`} r`, vals));
        return f.ret === "void" ? out(204) : out(200, rows.rows[0].r);
      }
      const table = p.slice("/rest/v1/".length);
      if (![...colType.keys()].some((k) => k.startsWith(table + "."))) return out(404, { code: "PGRST205", message: "Could not find the table " + table });
      // The one embedded read a student's screen makes: 我的單字本 (progress rows with their word inside).
      const em = /^(.*),vocab_words!inner\(([^)]*)\)$/.exec((u.searchParams.get("select") || "").replace(/\s+/g, ""));
      if (table === "vocab_progress" && em && method === "GET") {
        const mine = em[1].split(",").map((c) => "p." + ident(c)).join(", ");
        const word = em[2].split(",").map((c) => `'${c}', w.${ident(c)}`).join(", ");
        const v = (k) => String(u.searchParams.get(k) || "").replace(/^eq\./, "");
        const r = await run(uid, (tx) => tx.query(`select to_jsonb(x) j from (select ${mine}, jsonb_build_object(${word}) vocab_words from public.vocab_progress p join public.vocab_words w on w.id = p.word_id
          where p.user_id = $1::uuid and p.in_notebook and w.list_id = $2 order by p.added_at desc) x`, [v("user_id"), v("vocab_words.list_id")]));
        return out(200, r.rows.map((x) => x.j));
      }
      const prefer = h("prefer"), args = [], where = [];
      for (const [k, v] of u.searchParams) if (!RESERVED.has(k)) where.push(cond(table, k, v, args));
      const W = where.length ? " where " + where.join(" and ") : "";
      const sel = (u.searchParams.get("select") || "*").replace(/\s+/g, "").split(",").map((c) => {
        if (c === "*") return "*";
        if (!colType.has(table + "." + c)) throw { code: "42703", message: `column ${table}.${c} does not exist` };
        return ident(c);
      }).join(", ");
      const T = `public.${ident(table)}`;
      const one = h("accept").includes("vnd.pgrst.object");
      const reply = (rows, status = 200, extra = {}) => {
        if (one) return rows.length === 1 ? out(status, rows[0]) : out(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${rows.length} rows` });
        return out(status, rows, extra);
      };
      if (method === "GET" || method === "HEAD") {
        const ord = (u.searchParams.get("order") || "").split(",").filter(Boolean).map((o) => { const [c, ...f] = o.split("."); return ident(c) + (f.includes("desc") ? " desc" : " asc") + (f.includes("nullslast") ? " nulls last" : f.includes("nullsfirst") ? " nulls first" : ""); });
        let lim = Number(u.searchParams.get("limit") || 1000), off = Number(u.searchParams.get("offset") || 0);
        const rg = /^(\d+)-(\d*)$/.exec(h("range")); if (rg) { off = Number(rg[1]); if (rg[2]) lim = Number(rg[2]) - off + 1; }
        lim = Math.min(lim, 1000);
        return await run(uid, async (tx) => {
          const r = await tx.query(`select to_jsonb(x) j from (select ${sel} from ${T}${W}${ord.length ? " order by " + ord.join(", ") : ""} limit ${lim} offset ${off}) x`, args);
          let total = "*";
          if (/count=/.test(prefer)) total = (await tx.query(`select count(*)::int n from ${T}${W}`, args)).rows[0].n;
          return reply(r.rows.map((x) => x.j), 200, { "content-range": `${r.rows.length ? off + "-" + (off + r.rows.length - 1) : "*"}/${total}` });
        });
      }
      const ret = /return=representation/.test(prefer);
      let sql, a = args;
      if (method === "POST") {
        const rows = [].concat(JSON.parse(body)), cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        for (const c of cols) if (!colType.has(table + "." + c)) throw { code: "PGRST204", message: `Could not find the '${c}' column of '${table}'` };
        const L = cols.map(ident).join(", ");
        a = [JSON.stringify(rows)];
        sql = `insert into ${T} (${L}) select ${L} from jsonb_populate_recordset(null::${T}, $1::text::jsonb)`;
        const res = /resolution=(\S+?)-duplicates/.exec(prefer);
        if (res) {
          const oc = (u.searchParams.get("on_conflict") || "").split(",").filter(Boolean).map(ident).join(", ");
          sql += ` on conflict (${oc}) ` + (res[1] === "ignore" ? "do nothing" : `do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}`);
        }
      } else if (method === "PATCH") {
        const o = JSON.parse(body), cols = Object.keys(o);
        for (const c of cols) if (!colType.has(table + "." + c)) throw { code: "PGRST204", message: `Could not find the '${c}' column of '${table}'` };
        a = [...args, JSON.stringify(o)];
        sql = `update ${T} set ${cols.map((c) => `${ident(c)} = (select ${ident(c)} from jsonb_populate_record(null::${T}, $${a.length}::text::jsonb))`).join(", ")}${W}`;
      } else if (method === "DELETE") sql = `delete from ${T}${W}`;
      return await run(uid, async (tx) => {
        if (!ret) { await tx.query(sql, a); return out(method === "POST" ? 201 : 204); }
        const r = await tx.query(`with w as (${sql} returning ${sel}) select to_jsonb(w) j from w`, a);
        return reply(r.rows.map((x) => x.j), method === "POST" ? 201 : 200);
      });
    } catch (e) {
      const err = { code: e.code || "XX000", message: e.message || String(e), details: e.detail || null, hint: e.hint || null };
      onLog({ method, url, body: String(body || "").slice(0, 300), err });
      return out(err.code === "42501" ? 403 : err.code === "23505" ? 409 : 400, err);
    }
  }
  return { handle, db };
}
