// 題庫只下載有變的題目：node verify/catalog_sync/run.js [App 資料夾，預設是這個 repo]
// 假雲端＋App 真正的同步程式。每一行都要是 OK。
const path = require("path");
const { Cloud, Device, UID, clone } = require("../stale_device/world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
let bad = 0;
const line = (name, ok, info = "") => { if (!ok) bad += 1; console.log(`${ok ? "OK " : "BAD"} ${name}${info !== "" ? `  ${info}` : ""}`); };

(async () => {
  const cloud = new Cloud();
  const put = (t, rows) => { cloud.tables[t] = rows.map((r) => ({ ...r, updated_at: cloud.now() })); };
  put("subjects", [{ id: "s", title: "S", sort_order: 1 }]);
  put("chapters", [1, 2, 3].map((n) => ({ id: "c" + n, subject_id: "s", sort_order: n })));
  put("concept_rows", [1, 2, 3].map((n) => ({ id: "r" + n, chapter_id: "c" + n, sort_order: 1 })));
  put("mock_exams", []);
  const N = 1250;
  put("questions", Array.from({ length: N }, (_, i) => ({ id: "q" + String(i).padStart(4, "0"), subject_id: "s", chapter_id: "c" + (1 + (i % 3)), row_id: "r" + (1 + (i % 3)), sort_order: i % 7, stem_html: "題目 " + i, review_status: "published" })));
  const table = () => cloud.tables.questions;
  const touch = (id, patch) => cloud.update(table().find((q) => q.id === id), patch);
  const d = new Device(cloud, "iPad", root);
  let sent = 0;
  const boot = async () => {
    await d.start();
    const s = d.sync, real = s.fetchQuestions.bind(s);
    s.catalog.loaded = false;
    s.fetchQuestions = async (h) => { const r = await real(h); sent = r.fetched; return r; };
    return s;
  };
  // Fresh copies: what the app holds must equal the table, in the database's order.
  const inOrder = () => clone(table()).sort((a, b) => a.sort_order - b.sort_order || (a.id < b.id ? -1 : 1));
  const matches = (s) => JSON.stringify(s.catalog.questions.map((q) => [q.id, q.updated_at, q.stem_html, q.chapter_id])) === JSON.stringify(inOrder().map((q) => [q.id, q.updated_at, q.stem_html, q.chapter_id]));

  const perGroup = (list) => JSON.stringify(["r1", "r2", "r3"].map((r) => list.filter((q) => q.row_id === r).map((q) => [q.id, q.updated_at, q.stem_html])));
  const groupsMatch = (s) => s.catalog.questions.length === table().length && perGroup(s.catalog.questions) === perGroup(inOrder());

  let s = await boot();
  await s.loadCatalog(true); await s._catalogSaving;
  line("第一次：全部下載，順序跟資料庫一樣", sent === N && matches(s), `${sent} 題`);
  line("存成每章一份，舊格式不留", !d.disk.has("chem_offline_fb::kv::catalog_bundle") && (await s.readCatalogCopy()).questions.length === N);

  await s.loadCatalog(true); await s._catalogSaving;
  line("沒有變：一題都不用下載", sent === 0 && matches(s), `${sent} 題`);

  s = await boot();
  await s.loadCatalog(true); await s._catalogSaving;
  line("重開 App：用這台裝置存的，一題都不用下載", sent === 0 && matches(s), `${sent} 題`);

  touch("q0004", { stem_html: "改過的題目" });
  table().push({ ...clone(table()[0]), id: "q9999", stem_html: "新題目", updated_at: cloud.now() });
  table().splice(table().findIndex((q) => q.id === "q0010"), 1);
  let writes = [];
  const setKV = s.store.setKV.bind(s.store); s.store.setKV = (k, v) => { writes.push(k); return setKV(k, v); };
  await s.loadCatalog(true); await s._catalogSaving;
  line("改 1 題、加 1 題、收回 1 題：只下載 2 題", sent === 2 && matches(s) && !s.catalog.byQuestionId.has("q0010") && s.catalog.byQuestionId.get("q0004").stem_html === "改過的題目", `${sent} 題`);
  line("只重寫有變的章節", writes.filter((k) => k.startsWith("catalog_part")).length <= 2, writes.join(" "));

  touch("q0004", { chapter_id: "c3", row_id: "r3" });
  await s.loadCatalog(true); await s._catalogSaving;
  s = await boot(); d.setOnline(false);
  await s.loadCatalog(true);
  line("題目換章節後離線打開：每題只有一份，每組順序一樣", groupsMatch(s) && s.catalog.byRowId.get("r3").questions.some((q) => q.id === "q0004") && !s.catalog.byRowId.get("r2").questions.some((q) => q.id === "q0004"));
  d.setOnline(true);

  // Another account on the same device never starts from this account's copy.
  s = await boot();
  s.user = { id: "u2", email: "b@x" };
  await s.loadCatalog(true); await s._catalogSaving;
  line("換另一個帳號：重新下載全部", sent === table().length && matches(s), `${sent} 題`);
  s.user = { id: UID, email: "t@x" };
  s.catalog.loaded = false; s._catalogRaw = null; d.setOnline(false);
  let refused = false; try { await s.loadCatalog(true); } catch (_) { refused = true; }
  line("離線時不會用別的帳號存的題庫", refused);
  d.setOnline(true);

  // A copy saved by the version before this one (everything in one record).
  await s.dropCatalogCopy();
  line("登出會刪掉存在這台的題庫", !(await s.readCatalogCopy()));
  await s.store.setKV("catalog_bundle", { subjects: [], chapters: [], concept_rows: [], mock_exams: [], questions: clone(table()), owner: UID });
  touch("q0020", { stem_html: "又改" });
  s.catalog.loaded = false; await s.loadCatalog(true); await s._catalogSaving;
  line("舊版存的題庫也接得上，只下載 1 題", sent === 1 && matches(s) && !(await s.store.getKV("catalog_bundle")), `${sent} 題`);

  s._catalogRaw = null; s.catalog.loaded = false;
  const from = s.client.from; let n = 0;
  await s.dropCatalogCopy();
  s.client.from = (t) => { const q = from(t); if (t === "questions" && ++n > 5) q.run = async () => ({ data: null, error: { message: "canceling statement due to statement timeout", code: "57014" } }); return q; };
  let failed = false; try { await s.loadCatalog(true); } catch (_) { failed = true; }
  line("下載到一半失敗：整次算失敗，不會留下缺題的題庫", failed && !(await s.readCatalogCopy()));
  console.log(bad ? `${bad} 個不對` : "全部 OK");
  process.exit(bad ? 1 : 0);
})();
