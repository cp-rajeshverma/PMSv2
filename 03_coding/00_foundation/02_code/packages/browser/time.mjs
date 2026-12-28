// Times as a person reads them, in the time zone of the browser: 25 Dec 2026, 09:12

const parts = new Intl.DateTimeFormat('en-US', {
  ...{ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
});

/** text: as the API gives it. now: the time of the computer. */
export function timeOf(text, now = new Date()) {
  const dayAndClock = (time) => {
    const { day, month, year, hour, minute } = Object.fromEntries(
      parts.formatToParts(time).map(({ type, value }) => [type, value]),
    );
    return [`${day} ${month} ${year}`, `${hour}:${minute}`];
  };
  // By the calendar, because a day can have 23 or 25 hours.
  const dayBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  const [day, clock] = dayAndClock(new Date(text));
  if (day === dayAndClock(now)[0]) return `today, ${clock}`;
  if (day === dayAndClock(dayBefore)[0]) return `yesterday, ${clock}`;
  return `${day}, ${clock}`;
}
