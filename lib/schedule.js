function hour(value, fallback) {
  const parsed = Math.round(Number(value))
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 23 ? parsed : fallback
}

/**
 * Whether alerts may run at nowMs. A disabled schedule is always active.
 * startHour === endHour means all day; weekdaysOnly uses local Mon–Fri.
 */
export function isAlertScheduleActive(schedule, nowMs = Date.now()) {
  if (schedule?.enabled !== true) return true
  const date = new Date(nowMs)
  if (Number.isNaN(date.getTime())) return false
  if (schedule.weekdaysOnly === true) {
    const weekday = date.getDay()
    if (weekday === 0 || weekday === 6) return false
  }
  const start = hour(schedule.startHour, 0)
  const end = hour(schedule.endHour, 0)
  if (start === end) return true
  const currentHour = date.getHours()
  return start < end
    ? currentHour >= start && currentHour < end
    : currentHour >= start || currentHour < end
}
