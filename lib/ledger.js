const MONTHLY = 'monthly'
const CUMULATIVE = 'cumulative'

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function round(value, digits) {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

export function normalizeBudgetPeriod(value) {
  return value === CUMULATIVE ? CUMULATIVE : MONTHLY
}

export function normalizeBudgetStartDay(value) {
  const day = Math.round(Number(value))
  return Number.isFinite(day) && day >= 1 && day <= 28 ? day : 1
}

/** Return the local-time billing cycle containing nowMs. */
export function billingCycleFor(nowMs, startDay = 1) {
  const day = normalizeBudgetStartDay(startDay)
  const date = new Date(Number(nowMs))
  let year = date.getFullYear()
  let month = date.getMonth()
  if (date.getDate() < day) month -= 1
  const startAt = new Date(year, month, day, 0, 0, 0, 0).getTime()
  const endAt = new Date(year, month + 1, day, 0, 0, 0, 0).getTime()
  return { key: `month:${startAt}`, startAt, endAt }
}

/**
 * Advance the persistent electricity ledger by one snapshot.
 * Energy deltas come from the cumulative CPU+GPU counter. A counter decrease
 * is treated as a reboot / driver reset and only the new counter is added.
 */
export function advanceBudgetLedger(previous, {
  nowMs,
  combinedWh,
  period = MONTHLY,
  startDay = 1,
} = {}) {
  const mode = normalizeBudgetPeriod(period)
  const combined = finite(combinedWh)
  const now = finite(nowMs)
  if (combined === null || now === null) return previous ?? null
  const day = normalizeBudgetStartDay(startDay)
  const cycle = mode === MONTHLY ? billingCycleFor(now, day) : null
  const cycleChanged = previous === null || previous?.mode !== mode
    || (cycle !== null && previous.cycleKey !== cycle.key)
  if (cycleChanged) {
    return {
      mode,
      cycleKey: cycle?.key ?? 'cumulative',
      cycleStartAt: cycle?.startAt ?? now,
      cycleEndAt: cycle?.endAt ?? null,
      periodWh: 0,
      lastCounterWh: combined,
      updatedAt: now,
      resetAt: null,
    }
  }
  const previousPeriod = finite(previous.periodWh) ?? 0
  const previousCounter = finite(previous.lastCounterWh)
  let delta = 0
  if (previousCounter !== null) {
    delta = combined - previousCounter
    if (delta < 0) delta = combined
  }
  return {
    ...previous,
    cycleEndAt: cycle?.endAt ?? null,
    periodWh: round(previousPeriod + Math.max(0, delta), 6),
    lastCounterWh: combined,
    updatedAt: now,
  }
}

/** Reset the current period without changing the calendar billing anchor. */
export function resetBudgetLedger(previous, {
  nowMs,
  combinedWh,
  period = MONTHLY,
  startDay = 1,
} = {}) {
  const mode = normalizeBudgetPeriod(period)
  const now = finite(nowMs) ?? Date.now()
  const cycle = mode === MONTHLY ? billingCycleFor(now, startDay) : null
  const sameCycle = previous?.mode === mode
    && (cycle === null || previous.cycleKey === cycle.key)
  return {
    mode,
    cycleKey: cycle?.key ?? 'cumulative',
    cycleStartAt: cycle !== null && sameCycle ? previous.cycleStartAt : (cycle?.startAt ?? now),
    cycleEndAt: cycle?.endAt ?? null,
    periodWh: 0,
    lastCounterWh: finite(combinedWh) ?? finite(previous?.lastCounterWh) ?? 0,
    updatedAt: now,
    resetAt: now,
  }
}

/** Safe JSON payload for the owner-only snapshot. */
export function budgetLedgerView(ledger) {
  if (!ledger) return null
  return {
    mode: normalizeBudgetPeriod(ledger.mode),
    cycleKey: ledger.cycleKey,
    cycleStartAt: ledger.cycleStartAt,
    cycleEndAt: ledger.cycleEndAt ?? null,
    periodWh: ledger.periodWh,
    updatedAt: ledger.updatedAt,
    resetAt: ledger.resetAt ?? null,
  }
}
