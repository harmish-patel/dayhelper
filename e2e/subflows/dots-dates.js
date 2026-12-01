// Dates for the week strip dots story (alsli-lite-docs#16), from the phone's date. Sets, for each of
// yday (yesterday) and dat (the day after tomorrow): <name>Cell (the date picker's cell label,
// "08 December 2026"), <name>Months (months after today's month), <name>Strip (the week strip's
// label, "Tuesday, December 8.*", the
// accessibility label that starts the day's cell), <name>Weeks (weeks after the current Sunday-to-Saturday week) and <name>Iso
// ("2026-12-08", used in the dots' test ids).
var MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
var DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
var now = new Date();
var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
function shift(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}
var sunday = shift(today, -today.getDay());
function put(name, d) {
  output[name + 'Cell'] =
    pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  output[name + 'Months'] =
    (d.getFullYear() - today.getFullYear()) * 12 +
    d.getMonth() -
    today.getMonth();
  output[name + 'Strip'] =
    DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() + '.*';
  output[name + 'Weeks'] = Math.round(
    (shift(d, -d.getDay()) - sunday) / 604800000,
  );
  output[name + 'Iso'] =
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
put('yday', shift(today, -1));
put('dat', shift(today, 2));
