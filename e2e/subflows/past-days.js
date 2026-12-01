// Computes the Monday and Wednesday of the week before the one that holds today (the strip runs
// Sun..Sat), as week-strip labels such as "MON, 23". Sets: output.pastMon, output.pastTue,
// output.pastWed, output.pastMonTitle ("Write about November 23" for pastMon).
var DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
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
function label(d) {
  return DAYS[d.getDay()] + ', ' + d.getDate();
}
function shift(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
var now = new Date();
var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
var sunday = shift(today, -today.getDay() - 7);
output.pastMon = label(shift(sunday, 1));
output.pastTue = label(shift(sunday, 2));
output.pastWed = label(shift(sunday, 3));
output.pastMonTitle =
  'Write about ' +
  MONTHS[shift(sunday, 1).getMonth()] +
  ' ' +
  shift(sunday, 1).getDate();
