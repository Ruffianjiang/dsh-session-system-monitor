function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/**
 * Build the budget condition from an explicit ledger energy value when supplied.
 * Without an override, retain the legacy current-cumulative basis (since reset
 * when available, otherwise since boot). Reaching 80% starts a warning;
 * reaching 100% escalates it to critical.
 */
export function makeBudgetCondition(snapshot, {
  enabled = false,
  budgetYuan,
  priceYuanPerKwh,
  energyWh: energyWhOverride,
} = {}) {
  if (enabled !== true) return null
  const budget = finite(budgetYuan)
  const price = finite(priceYuanPerKwh)
  if (budget === null || budget <= 0 || price === null || price < 0) return null
  const fallbackWh = finite(snapshot?.energy?.sinceResetWh)
    ?? finite(snapshot?.energy?.combinedSinceBootWh)
  const energyWh = energyWhOverride === undefined ? fallbackWh : finite(energyWhOverride)
  if (energyWh === null) return null
  const cost = (energyWh / 1000) * price
  return {
    ruleId: 'electricityBudget',
    scope: 'energy',
    conditionKey: 'electricityBudget',
    value: Math.round(cost * 100) / 100,
    threshold: budget,
    startAt: budget * 0.8,
    exitBelow: budget * 0.75,
    severity: cost >= budget ? 'critical' : 'warning',
    windowSeconds: null,
  }
}
