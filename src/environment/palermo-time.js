// Only sampled at game entry. Gameplay advances on the selected day cycle,
// independent of the network clock used for traffic.
export function palermoHour(date = new Date()) {
  try {
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', hourCycle: 'h23',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const parts = clock.formatToParts(date);
    const read = type => Number(parts.find(part => part.type === type).value);
    return read('hour') % 24 + read('minute') / 60 + read('second') / 3600;
  } catch {
    // Older webviews without IANA time zone data can still use device time.
    return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  }
}
