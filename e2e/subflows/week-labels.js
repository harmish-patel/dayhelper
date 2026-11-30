// Computes the week-strip labels ("SAT, 28") the story's walk needs, from the phone's date,
// so the flow does not go stale. Sets: output.yesterday, output.tomorrow, output.wed2w
// (the Wednesday two weeks back, counted from the week that holds today).
var DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
function label(d) {
  return DAYS[d.getDay()] + ', ' + d.getDate();
}
function shift(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
var now = new Date();
var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
var sunday = shift(today, -today.getDay());
output.yesterday = label(shift(today, -1));
output.tomorrow = label(shift(today, 1));
output.wed2w = label(shift(sunday, -14 + 3));
// Whether yesterday / tomorrow fall in another week than today's (the strip runs Sun..Sat).
output.yesterdayPrevWeek = today.getDay() === 0 ? 'yes' : 'no';
output.tomorrowNextWeek = today.getDay() === 6 ? 'yes' : 'no';
