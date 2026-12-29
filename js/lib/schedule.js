const DAY_MS = 86_400_000
const TIME_LENGTH = 5 // 'HH:MM'
const DATE_LENGTH = 10 // 'YYYY-MM-DD'

const seoulDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
const seoulTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const todayInSeoul = (now) => seoulDate.format(now)

export const shortTime = (time) => (time ? time.slice(0, TIME_LENGTH) : '')

export const shortDate = (date) => {
  const [, month, day] = date.split('-').map(Number)
  return `${month}/${day}`
}

// 마감을 뒤로 미뤘고 아직 내지 않았다면 마감까지 그 주차에 머문다.
const lastDay = (week) => (!week.submitted && week.due_date > week.end_date ? week.due_date : week.end_date)

export const currentWeek = (weeks, today) => {
  const ordered = [...weeks].sort((a, b) => a.no - b.no)
  return ordered.find((week) => lastDay(week) >= today) ?? ordered.at(-1)
}

export const daysUntil = (date, today) => Math.round((Date.parse(date) - Date.parse(today)) / DAY_MS)

export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, DATE_LENGTH)

export const deadlineLabel = (week, now) => {
  if (week.submitted) return '제출 완료'
  const days = daysUntil(week.due_date, todayInSeoul(now))
  if (days > 0) return `D-${days}`
  const timePassed = week.due_time && seoulTime.format(now) > shortTime(week.due_time)
  return days < 0 || timePassed ? '마감 지남' : 'D-DAY'
}

export const dueWord = (date, today) => {
  const days = daysUntil(date, today)
  if (days < 0) return `${shortDate(date)} 지남`
  if (days === 0) return '오늘까지'
  return days === 1 ? '내일까지' : `${shortDate(date)}까지`
}

export const dueText = (week) => [shortDate(week.due_date), shortTime(week.due_time)].filter(Boolean).join(' ')
