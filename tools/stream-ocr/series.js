/* Series state for the OCR worker.
 *
 * The broadcast series row is read by colour (see readPips in ocr.js), not by
 * OCR. This module turns frame readings into a series snapshot:
 *   - wins only go up (an old frame or a replay must not lower the score)
 *   - after a game win, a low clock is the replay of the old game, so it is
 *     ignored until the next game starts (5:00, accepted from 4:30)
 *   - a clock that jumps backwards with the same pips is a replay
 *   - when a team reaches the needed wins the phase is "final"
 *
 * It does not use the network and it does not know about BLAST. The page
 * verifies the final result against BLAST.
 */
'use strict';

const NEW_GAME_CLOCK = 270; // 4:30: a new game starts at 5:00, this covers the countdown
const REWIND_TOLERANCE = 20; // a clock jump of more than 20 s back is a replay

function clockSeconds(clock) {
  const match = String(clock == null ? '' : clock).match(/^\+?(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function createSeriesState(options) {
  const opts = options || {};
  const bestOf = [3, 5, 7].indexOf(Number(opts.bestOf)) !== -1 ? Number(opts.bestOf) : 5;

  const state = {
    bestOf: bestOf,
    needed: Math.ceil(bestOf / 2),
    teamA: null,
    teamB: null,
    pips: null,
    pipsCount: 0,
    pipsStatus: 'no-read',
    seriesA: null,
    seriesB: null,
    scoreA: null,
    scoreB: null,
    clock: null,
    phase: 'starting',
    lastClockSec: null,
    pendingStart: false,
    note: null,
    updated: null
  };

  function reset(teamA, teamB) {
    state.teamA = teamA;
    state.teamB = teamB;
    state.pips = null;
    state.pipsCount = 0;
    state.pipsStatus = 'no-read';
    state.seriesA = null;
    state.seriesB = null;
    state.scoreA = null;
    state.scoreB = null;
    state.clock = null;
    state.phase = 'starting';
    state.lastClockSec = null;
    state.pendingStart = false;
    state.note = 'new series';
  }

  function snapshot() {
    const total = (state.seriesA || 0) + (state.seriesB || 0);
    const game = state.phase === 'final'
      ? Math.max(1, Math.min(state.bestOf, total))
      : Math.min(state.bestOf, total + 1);
    return {
      phase: state.phase,
      game: game,
      bestOf: state.bestOf,
      needed: state.needed,
      seriesA: state.seriesA,
      seriesB: state.seriesB,
      pips: state.pips,
      pipsCount: state.pipsCount,
      pipsStatus: state.pipsStatus,
      scoreA: state.phase === 'starting' ? null : state.scoreA,
      scoreB: state.phase === 'starting' ? null : state.scoreB,
      clock: state.phase === 'starting' ? null : state.clock,
      note: state.note
    };
  }

  function apply(read) {
    read = read || {};
    const inTeamA = read.teamA || state.teamA;
    const inTeamB = read.teamB || state.teamB;

    if (inTeamA && inTeamB && (inTeamA !== state.teamA || inTeamB !== state.teamB)) {
      reset(inTeamA, inTeamB);
    } else {
      if (inTeamA) state.teamA = inTeamA;
      if (inTeamB) state.teamB = inTeamB;
    }

    /* Pips: the only source of series wins. A decrease is an old frame or a
       replay of an earlier game; keep the known series and ignore it. */
    let pipsStatus = 'hold';
    if (read.pipsStatus === 'ok' && Array.isArray(read.pips) && read.pips.length >= 5) {
      /* The pip row shows the best-of: 7 pips is a best-of-5, 9 pips is a
         best-of-7. Take the format from the row so a long series is not
         called final at three wins. */
      const pipNeeded = Math.floor((read.pips.length - 1) / 2);
      if (pipNeeded >= 2 && pipNeeded <= 4) {
        state.needed = pipNeeded;
        state.bestOf = pipNeeded * 2 - 1;
      }
      const nextA = read.pips.filter(function (pip) { return pip === 'a'; }).length;
      const nextB = read.pips.filter(function (pip) { return pip === 'b'; }).length;
      const known = state.seriesA != null;
      const before = (state.seriesA || 0) + (state.seriesB || 0);
      const after = nextA + nextB;

      if (known && after < before) {
        pipsStatus = 'reject';
        state.note = 'ignored old series reading';
      } else {
        if (known && after > before) {
          /* A game just ended. The scoreboard still shows that game for a
             while (replays), so hold the next game until its clock shows. */
          state.pendingStart = true;
          state.lastClockSec = null;
          state.scoreA = null;
          state.scoreB = null;
          state.clock = null;
          state.note = 'game won, next game not started';
        }
        state.seriesA = nextA;
        state.seriesB = nextB;
        state.pips = read.pips.slice();
        state.pipsCount = read.pips.length;
        pipsStatus = 'ok';
      }
    }
    state.pipsStatus = pipsStatus;

    const final = state.seriesA != null &&
      (state.seriesA >= state.needed || state.seriesB >= state.needed);
    const sec = clockSeconds(read.clock);
    let rejected = false;

    if (!final && sec != null) {
      const lowStart = state.pendingStart && sec < NEW_GAME_CLOCK;
      const rewind = !state.pendingStart && state.lastClockSec != null &&
        sec < state.lastClockSec - REWIND_TOLERANCE;

      if (lowStart || rewind) {
        rejected = true;
        state.note = lowStart ? 'ignored replay clock' : 'ignored clock rewind';
      } else {
        if (state.pendingStart) {
          state.pendingStart = false;
          state.note = 'new game started';
        }
        state.clock = read.clock;
        state.lastClockSec = sec;
      }
    }

    let scoreAllowed = !rejected && !state.pendingStart && state.clock != null;
    if (final) {
      /* Keep the final game score, but not from a replay of an older moment. */
      if (sec == null) {
        scoreAllowed = false;
      } else if (state.lastClockSec == null || sec >= state.lastClockSec - REWIND_TOLERANCE) {
        state.lastClockSec = sec;
        state.clock = read.clock;
        scoreAllowed = true;
      }
    }

    /* The newest reading wins. An old frame is already stopped by the clock
       check above, so a wrong digit goes away with the next frame. */
    if (scoreAllowed && read.scoreA != null && read.scoreB != null) {
      state.scoreA = read.scoreA;
      state.scoreB = read.scoreB;
    }

    state.phase = final
      ? 'final'
      : (!state.pendingStart && state.clock != null ? 'playing' : 'starting');
    state.updated = new Date().toISOString();
    return snapshot();
  }

  return {
    apply: apply,
    reset: reset,
    snapshot: snapshot,
    state: state
  };
}

module.exports = {
  createSeriesState: createSeriesState,
  clockSeconds: clockSeconds,
  NEW_GAME_CLOCK: NEW_GAME_CLOCK,
  REWIND_TOLERANCE: REWIND_TOLERANCE
};
