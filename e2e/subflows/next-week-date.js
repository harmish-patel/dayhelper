// Computes the date picker label for "a date next week" (seven days from the phone's date), as the
// Android calendar names its day cells: "06 December 2026". Sets: output.nextWeekCell, and
// output.nextWeekNextMonth ('yes' when that day is in a later month than today, so the picker
// needs its "Next month" arrow first).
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
var now = new Date();
var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
var day = d.getDate() < 10 ? '0' + d.getDate() : '' + d.getDate();
output.nextWeekCell = day + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
output.nextWeekNextMonth = d.getMonth() !== now.getMonth() ? 'yes' : 'no';
