// Dates for the appointment flows, from the phone's date. Sets, for each of tue (the Tuesday of next
// week), today, wed (the day after), yday (yesterday), lab (ten days ago) and fri (the next Friday on or
// after today): <name>Cell (the date picker's cell label, "08 December 2026"), <name>Months (months
// after today's month), <name>Long ("Tuesday, December 8, 2026"), <name>Short ("December 8, 2026"), <name>Strip (the Journal week
// strip's label, "TUE, 8") and <name>Weeks (weeks after the current Sunday-to-Saturday week).
// Also output.wedFromTue: months from the Tuesday's month to the Wednesday's.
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
var STRIP = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
var now = new Date();
var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
function shift(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}
function monthsBetween(a, b) {
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
}
var sunday = shift(today, -today.getDay());
function put(name, d) {
  output[name + 'Cell'] =
    pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  output[name + 'Months'] = monthsBetween(today, d);
  output[name + 'Long'] =
    DAYS[d.getDay()] +
    ', ' +
    MONTHS[d.getMonth()] +
    ' ' +
    d.getDate() +
    ', ' +
    d.getFullYear();
  output[name + 'Short'] =
    MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  output[name + 'Strip'] = STRIP[d.getDay()] + ', ' + d.getDate();
  output[name + 'Weeks'] = Math.round(
    (shift(d, -d.getDay()) - sunday) / 604800000,
  );
}
var untilMonday = (8 - today.getDay()) % 7;
if (untilMonday === 0) untilMonday = 7;
var tue = shift(today, untilMonday + 1);
var wed = shift(today, untilMonday + 2);
put('today', today);
put('tue', tue);
put('wed', wed);
put('yday', shift(today, -1));
put('lab', shift(today, -10));
put('fri', shift(today, (5 - today.getDay() + 7) % 7));
output.wedFromTue = monthsBetween(tue, wed);
