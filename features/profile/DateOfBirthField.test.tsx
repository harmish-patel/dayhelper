import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import DateOfBirthField from './DateOfBirthField';
import { EARLIEST_PICKER_DATE } from '../../shared/utils/date';

// Android: the calendar dialog (issue #120). Jest has no native dialog; the open call is faked.
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

const NOW = new Date(2026, 11, 6, 12);
const open = DateTimePickerAndroid.open as jest.Mock;

const realOS = Platform.OS;
beforeEach(() => {
  open.mockClear();
  Platform.OS = 'android';
});
afterEach(() => {
  Platform.OS = realOS;
});

describe('Date of birth calendar on Android (issue #120)', () => {
  it('criterion 2: the dialog gets a minimumDate as well as the maximumDate, so a pre-1970 pick is not moved to Dec 31, 1969', async () => {
    await render(
      <DateOfBirthField initial={null} now={NOW} onChange={jest.fn()} />,
    );

    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));

    expect(open).toHaveBeenCalledTimes(1);
    const args = open.mock.calls[0][0];
    expect(args.maximumDate).toBe(NOW);
    expect(args.minimumDate).toBe(EARLIEST_PICKER_DATE);
    expect(EARLIEST_PICKER_DATE.getTime()).toBeLessThan(
      new Date(1961, 6, 13).getTime(),
    );
  });

  it('criterion 1: a pick from the dialog fills the boxes and reports the date', async () => {
    const onChange = jest.fn();
    await render(
      <DateOfBirthField initial={null} now={NOW} onChange={onChange} />,
    );
    await fireEvent.press(screen.getByLabelText('Open date of birth calendar'));

    await act(async () => {
      open.mock.calls[0][0].onValueChange({}, new Date(1961, 6, 13, 12));
    });

    expect(await screen.findByDisplayValue('1961')).toBeOnTheScreen();
    expect(screen.getByLabelText('Date of birth month').props.value).toBe('07');
    expect(screen.getByLabelText('Date of birth day').props.value).toBe('13');
    expect(onChange).toHaveBeenLastCalledWith('1961-07-13', null);
  });
});
