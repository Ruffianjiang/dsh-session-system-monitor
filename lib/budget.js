function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/**
 * Build the budget condition for the same cumulative energy cost the panel
 * displays: since last reset when available, otherwise since boot.
 *
 * A budget is intentionally a current-cumulative budget, not a calendar-month
 * bill. Reaching 80% starts a warning; reaching 100% escalates it to critical.
 */
export function makeBudgetCondition(snapshot, {
  enabled = false,
  budgetYuan,
  priceYuanPerKwh,
} = {}) {
  if (enabled !== true) return null
  const budget = finite(budgetYuan)
  const price = finite(priceYuanPerKwh)
  if (budget === null || budget <= 0 || price === null || price < 0) return null
  const energyWh = finite(snapshot?.energy?.sinceResetWh)
    ?? finite(snapshot?.energy?.combinedSinceBootWh)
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
