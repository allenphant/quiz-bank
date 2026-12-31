/**
 * 返回手勢：從螢幕邊緣往回滑、按 Android 的返回鍵，先回到 App 裡的上一個畫面，不會離開 App。
 *
 * The browser's history holds one entry for each level the app is showing (a page such as 章節,
 * the question page on top of it, a dialog on top of that). A back gesture takes one entry off,
 * and this file then closes the top layer, or presses the page's own 返回 button, so whatever
 * that button saves or asks first stays the same. On the first page with nothing open there is
 * no entry left and the gesture leaves the app, as in any other app.
 *
 * The levels are read from the page itself after each change, so nothing else has to report them.
 */
(function (root) {
  "use strict";

  // How deep each page is. Pages not listed (login, 首頁) are the first page.
  const VIEWS = {
    chapters: { depth: 1, back: "backToSubjectsBtn" },
    filter: { depth: 1, back: "filterBackBtn" },
    exams: { depth: 1, back: "examsBackBtn" },
    past: { depth: 1, back: "pastBackBtn" },
    profile: { depth: 1, back: "profileBackBtn" },
    vocab: { depth: 1, back: "vocabBackBtn" },
    admin: { depth: 1, back: "adminToPracticeBtn" },
    workspace: { depth: 2, back: "wsBackBtn" },
    lesson: { depth: 2, back: "lessonBackBtn" },
    examPaper: { depth: 2, back: "examPaperBackBtn" }
  };
  const INK_VIEWS = ["workspace", "examPaper", "lesson"];
  const PEN_REST_MS = 700;   // a back swipe this soon after the Pencil is a hand on the edge
  const SETTLE_MS = 1200;    // time a page gets to open before the levels are counted again
  const GO_MS = 2500;        // longest wait for the browser's answer to our own history.go()

  const $ = (id) => document.getElementById(id);
  const click = (id) => $(id)?.click();
  const escape = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  const isOpen = (id) => Boolean($(id)?.classList.contains("open"));
  const isShown = (id) => { const el = $(id); return Boolean(el && !el.classList.contains("hidden")); };

  let getView = () => "";
  let isViewingStudent = () => false;
  let extraDepth = () => 0; // pages opened on top of each other: a lesson from a question, a question from a lesson
  let editorTouched = false; // something was typed in the question editor since it opened

  // Text typed into the back office and not saved yet (search boxes don't count).
  function hasUnsavedText(box) {
    return Array.from(box?.querySelectorAll("textarea, input") || []).some((el) => {
      if (el.tagName === "INPUT" && !/^(text|number|email|url|)$/i.test(el.getAttribute("type") || "")) return false;
      if (/search|搜尋/i.test(`${el.id} ${el.type} ${el.placeholder}`)) return false;
      return el.value !== el.defaultValue && el.value !== (el.dataset.saved ?? el.defaultValue) && el.value.trim() !== "";
    });
  }
  function askThen(opts, then) {
    root.UI.confirm({ okText: "離開", cancelText: "留在這裡", ...opts }).then((yes) => { if (yes) then(); });
  }

  // From the top down. close() may leave the layer open (a question first, or text half typed).
  const LAYERS = [
    {
      open: () => Boolean(document.querySelector(".ui-dialog-layer")),
      close: () => {
        const layer = document.querySelector(".ui-dialog-layer");
        const input = layer.querySelector(".ui-dialog-input");
        if (layer.querySelector("[data-ui-copy]")) return;              // shown once, e.g. a new password
        if (input && input.value.trim() && input.value !== input.defaultValue) return;
        escape();
      }
    },
    { open: () => Boolean(document.querySelector(".ui-coach-layer")), close: escape },
    { open: () => Boolean(document.querySelector(".cp-backdrop")), close: () => document.querySelector(".cp-backdrop .cp-close")?.click() },
    { open: () => Boolean(document.querySelector(".settings-page")), close: () => document.querySelector(".settings-back")?.click() },
    { open: () => isOpen("reauthModal"), close: () => click("reauthCloseBtn") },
    { open: () => isOpen("releaseNotesModal"), close: () => click("releaseNotesCloseBtn") },
    { open: () => isOpen("nameCardModal"), close: () => click("nameCardCloseBtn") },
    { open: () => isOpen("shopModal"), close: () => click("shopCloseBtn") },
    {
      open: () => isOpen("questionEditorModal"),
      close: () => {
        if (!editorTouched) { click("closeEditorBtn"); return; }
        askThen({ title: "關掉題目編輯？", message: "還沒儲存的修改不會留下來。", okText: "關掉", cancelText: "繼續編輯" }, () => click("closeEditorBtn"));
      }
    },
    { open: () => isOpen("stuSubjectModal"), close: escape },
    { open: () => isShown("syncStatusPopover"), close: escape },
    { open: () => isShown("avatarMenu"), close: escape },
    { open: () => isOpen("appDrawer"), close: () => click("appDrawerCloseBtn") },
    { open: () => Boolean($("adminSidebar")?.classList.contains("mobile-open")), close: () => click("toggleSidebarBtn") },
    { open: () => isOpen("conceptDrawer"), close: () => click("closeDrawerBtn") },
    { open: () => getView() === "examPaper" && isShown("examPauseOverlay"), close: () => click("examResumeBtn") },
    { open: () => getView() === "workspace" && Boolean(root.Calculator?.isOpen?.()), close: () => root.Calculator.close() }
  ];

  const viewDepth = () => (VIEWS[getView()]?.depth || 0) + extraDepth() + (getView() !== "admin" && getView() !== "login" && isViewingStudent() ? 1 : 0);
  const depth = () => viewDepth() + LAYERS.filter((l) => l.open()).length;

  function goBackOnce() {
    const view = getView();
    if ($("forceUpdateOverlay")?.classList.contains("show")) return;
    if (INK_VIEWS.includes(view) && (performance.now() - penAt < PEN_REST_MS || root.QuestionInkController?.penBusy?.())) return;
    const top = LAYERS.find((l) => l.open());
    if (top) { top.close(); return; }
    if (view === "admin" && hasUnsavedText($("adminContent"))) {
      askThen({ title: "離開後台？", message: "這一頁有打好但還沒儲存的字，離開後不會留下來。" }, () => click("adminToPracticeBtn"));
      return;
    }
    if (VIEWS[view]) click(VIEWS[view].back);
    else if (isViewingStudent()) click("subReturnAdminBtn"); // the home page of a student the teacher is looking at
  }

  // ---- history entries: { qbDepth: n } on each one, n = levels above the first page
  let at = 0;                // the entry the browser is on
  let going = null;          // our own history.go() on its way
  let settleUntil = 0;       // just went back: wait for the page before adding entries again
  let untouched = false;     // no touch since the last back gesture
  let started = false;
  let stopped = true;
  let penAt = -Infinity;
  let timer = 0;
  const entryDepth = () => Number(history.state?.qbDepth) || 0;
  const later = (ms = 0) => { clearTimeout(timer); timer = setTimeout(sync, ms); };

  function go(n) {
    const done = (late) => {
      if (!going || going.done !== done) return;
      clearTimeout(going.t);
      const { then } = going;
      going = null;
      // No answer: there was no such entry. Count from here instead of asking again.
      if (late === true) history.replaceState({ ...history.state, qbDepth: at + n }, "");
      at = entryDepth();
      then?.();
      later();
    };
    going = { done, t: setTimeout(() => done(true), GO_MS), then: null };
    history.go(n);
  }

  function sync() {
    if (stopped || going) return;
    const want = depth();
    if (want < at) { go(want - at); return; }
    if (want === at) return;
    const wait = settleUntil - performance.now();
    if (wait > 0) { later(wait + 20); return; }
    // Browsers don't count entries a page adds by itself, without a touch, so wait for the
    // next touch. With no entry left the app could be left at once: add them now.
    if (untouched && at > 0) return;
    while (at < want) { at += 1; history.pushState({ qbDepth: at }, ""); }
  }

  function onPop() {
    if (going) { going.done(); return; }
    if (stopped) return;
    const to = entryDepth();
    if (to >= at) { at = to; later(); return; } // a forward swipe: nothing to reopen, step back again
    at = to;
    untouched = true;
    settleUntil = performance.now() + SETTLE_MS;
    if (depth() > to) goBackOnce();
    later();
  }

  // Before a reload: go down to the first entry, so no entry of the old page stays underneath.
  function leave() {
    return new Promise((resolve) => {
      let told = false;
      const finish = () => {
        if (told) return;
        told = true;
        stopped = true;
        resolve();
        setTimeout(() => { stopped = false; later(); }, 5000); // the new page never came
      };
      const down = () => {
        if (at <= 0 || stopped) { finish(); return; }
        go(-at);
        going.then = finish;
      };
      if (going) going.then = down; else down();
      setTimeout(finish, 1200);
    });
  }

  function start(opts) {
    if (!opts || started || typeof history?.pushState !== "function") return;
    getView = opts.getView;
    isViewingStudent = opts.isViewingStudent || isViewingStudent;
    extraDepth = opts.extraDepth || extraDepth;
    started = true;
    stopped = false;
    try { history.scrollRestoration = "manual"; } catch (_) {}
    at = entryDepth();
    root.addEventListener("popstate", onPop);

    const touched = () => { if (untouched) { untouched = false; later(); } };
    const pen = (e) => { if (e.pointerType === "pen") penAt = performance.now(); };
    document.addEventListener("pointerup", (e) => { pen(e); touched(); }, { capture: true, passive: true });
    ["pointerdown", "pointercancel"].forEach((t) => document.addEventListener(t, pen, { capture: true, passive: true }));
    document.addEventListener("keydown", (e) => { if (e.isTrusted) touched(); }, true);

    // Dialogs, the settings page and the guide are added to <body>; the rest changes class.
    const watch = new MutationObserver(() => later());
    watch.observe(document.body, { childList: true });
    document.querySelectorAll(".view-screen, .modal-backdrop, #conceptDrawer, #appDrawer, #adminSidebar, #syncStatusPopover, #avatarMenu, #examPauseOverlay, #calcWindow")
      .forEach((el) => watch.observe(el, { attributes: true, attributeFilter: ["class"] }));

    const editor = $("questionEditorModal");
    if (editor) {
      editor.addEventListener("input", () => { editorTouched = true; });
      new MutationObserver(() => { if (!isOpen("questionEditorModal")) editorTouched = false; })
        .observe(editor, { attributes: true, attributeFilter: ["class"] });
    }
    later();
  }

  root.BackGesture = { start, leave, depth };
})(window);
