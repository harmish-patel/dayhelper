// Dates for the weekly-series flow, from the phone's date. The series starts on the Tuesday of next
// week and ends eight weeks later (a Tuesday). Sets: tueCell (the date picker's cell label,
// "08 December 2026"), tueMonths (months after today's month), tueLong ("Tuesday, December 8, 2026"),
// endCell (the end date's cell label), endMonths (months from the month the end-date picker opens
// on, the start date plus three weeks, to the end date), endShort ("Feb 2", as the card prints it),
// todayShort ("Dec 1, 2026", what the date field shows when the sheet opens) and endDefault (what the
// end-date field shows before a date is picked: the start date plus three weeks).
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
var SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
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
function monthsBetween(a, b) {
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
}
function cell(d) {
  return pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}
var untilMonday = (8 - today.getDay()) % 7;
if (untilMonday === 0) untilMonday = 7;
var tue = shift(today, untilMonday + 1);
var end = shift(tue, 56);
output.tueCell = cell(tue);
output.tueMonths = monthsBetween(today, tue);
output.tueLong =
  DAYS[tue.getDay()] +
  ', ' +
  MONTHS[tue.getMonth()] +
  ' ' +
  tue.getDate() +
  ', ' +
  tue.getFullYear();
output.endCell = cell(end);
output.endMonths = monthsBetween(shift(tue, 21), end);
output.endShort = SHORT[end.getMonth()] + ' ' + end.getDate();
output.todayShort =
  SHORT[today.getMonth()] + ' ' + today.getDate() + ', ' + today.getFullYear();
var endDefault = shift(tue, 21);
output.endDefault =
  SHORT[endDefault.getMonth()] +
  ' ' +
  endDefault.getDate() +
  ', ' +
  endDefault.getFullYear();
