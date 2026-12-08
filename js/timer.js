/**
 * Active Time Tracker (Silent Backend Telemetry) + Optional Student Practice Timer
 *
 * Silent Active Time Model:
 * - Starts when a question card gains active focus (captures thinking/reading time before first stroke)
 * - Auto-pauses after IDLE_PAUSE_MS (default 90s) of zero pointer/touch/key/scroll activity
 * - Auto-pauses & flushes immediately on visibilitychange (tab/app switch) or pagehide (screen lock)
 * - Drops < MIN_RECORD_SECONDS (3s) pure swipe-through noise when no interaction happened
 * - Splits accumulated time cleanly into:
 *     * solve_seconds: before revealing the solution (or during a fresh retry pass)
 *     * review_seconds: after revealing the solution (reading & annotating corrections)
 */
(function () {
  class ActiveTimeTracker {
    constructor(opts = {}) {
      const cfg = window.CHEM_CONFIG || {};
      this.idleMs = opts.idleMs || cfg.IDLE_PAUSE_MS || 90000;
      this.minSec = opts.minSec || cfg.MIN_RECORD_SECONDS || 3;
      this.onCommit = opts.onCommit || (() => {});
      this.isDisabled = opts.isDisabled || (() => false);

      this.questionId = null;
      this.phase = "solve"; // "solve" | "review"
      this.hadInteraction = false;
      this.pendingSeconds = 0;
      this.lastTickAt = 0;
      this.lastActivityAt = Date.now();
      this.paused = false;

      this.tickInterval = setInterval(() => this.tick(), 1000);
      this.bindGlobalListeners();
    }

    bindGlobalListeners() {
      const markActive = () => {
        this.lastActivityAt = Date.now();
        if (this.paused && !document.hidden && this.questionId) {
          this.paused = false;
          this.lastTickAt = Date.now();
        }
      };
      ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"].forEach((ev) => {
        window.addEventListener(ev, markActive, { passive: true });
      });

      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          this.pauseAndFlush();
        } else {
          this.lastActivityAt = Date.now();
          this.lastTickAt = Date.now();
          this.paused = false;
        }
      });

      window.addEventListener("pagehide", () => {
        this.pauseAndFlush();
      });
    }

    focusQuestion(questionId, phase = "solve") {
      if (this.questionId === questionId && this.phase === phase) return;
      this.flush();
      this.questionId = questionId || null;
      this.phase = phase;
      this.hadInteraction = false;
      this.pendingSeconds = 0;
      this.lastTickAt = Date.now();
      this.lastActivityAt = Date.now();
      this.paused = false;
    }

    setPhase(phase) {
      if (!this.questionId || this.phase === phase) return;
      this.hadInteraction = true;
      this.flush();
      this.phase = phase;
      this.pendingSeconds = 0;
      this.lastTickAt = Date.now();
    }

    markInteraction() {
      this.hadInteraction = true;
      this.lastActivityAt = Date.now();
    }

    tick() {
      if (!this.questionId || this.isDisabled() || document.hidden) return;
      const now = Date.now();
      if (now - this.lastActivityAt > this.idleMs) {
        if (!this.paused) {
          this.paused = true;
          this.flush();
        }
        return;
      }
      if (this.paused) return;
      const elapsed = Math.round((now - this.lastTickAt) / 1000);
      this.lastTickAt = now;
      if (elapsed > 0 && elapsed <= 5) {
        this.pendingSeconds += elapsed;
      }
      // Periodic commit every 15s of active engagement so long calculations never lose timing
      if (this.pendingSeconds >= 15) {
        this.commitDelta(this.pendingSeconds);
        this.pendingSeconds = 0;
      }
    }

    pauseAndFlush() {
      this.paused = true;
      this.flush();
    }

    flush() {
      if (!this.questionId || this.isDisabled()) {
        this.pendingSeconds = 0;
        return;
      }
      // Drop pure swipe-through noise (< minSec with zero interaction)
      if (this.pendingSeconds < this.minSec && !this.hadInteraction) {
        this.pendingSeconds = 0;
        return;
      }
      if (this.pendingSeconds > 0) {
        this.commitDelta(this.pendingSeconds);
        this.pendingSeconds = 0;
      }
    }

    commitDelta(seconds) {
      if (!this.questionId || seconds <= 0) return;
      this.onCommit({
        questionId: this.questionId,
        phase: this.phase,
        seconds
      });
    }

    stop() {
      this.flush();
      this.questionId = null;
    }
  }

  // Optional Student-Facing Practice Timer (Default OFF; opt-in from Filter Explorer)
  class PracticeClock {
    constructor(onUpdate) {
      this.onUpdate = onUpdate || (() => {});
      this.enabled = false;
      this.mode = "stopwatch"; // "stopwatch" | "countdown"
      this.limitSeconds = 900; // 15 min default
      this.elapsedSeconds = 0;
      this.running = false;
      this.interval = null;
    }

    configure({ enabled, mode, limitMinutes }) {
      this.stop();
      this.enabled = !!enabled;
      this.mode = mode === "countdown" ? "countdown" : "stopwatch";
      this.limitSeconds = Math.max(60, (Number(limitMinutes) || 15) * 60);
      this.elapsedSeconds = 0;
      if (this.enabled) this.start();
      this.emit();
    }

    start() {
      if (!this.enabled || this.running) return;
      this.running = true;
      this.interval = setInterval(() => {
        if (document.hidden) return;
        this.elapsedSeconds += 1;
        this.emit();
      }, 1000);
      this.emit();
    }

    togglePause() {
      if (!this.enabled) return;
      if (this.running) {
        clearInterval(this.interval);
        this.interval = null;
        this.running = false;
      } else {
        this.start();
      }
      this.emit();
    }

    stop() {
      if (this.interval) clearInterval(this.interval);
      this.interval = null;
      this.running = false;
    }

    emit() {
      const remaining = this.mode === "countdown"
        ? Math.max(0, this.limitSeconds - this.elapsedSeconds)
        : this.elapsedSeconds;
      const overtime = this.mode === "countdown" && this.elapsedSeconds >= this.limitSeconds;
      this.onUpdate({
        enabled: this.enabled,
        mode: this.mode,
        running: this.running,
        display: window.ChemFormat.formatClock(remaining),
        overtime
      });
    }
  }

  window.ActiveTimeTracker = ActiveTimeTracker;
  window.PracticeClock = PracticeClock;
})();
