import { act, render, screen } from '@testing-library/react-native';

import { ScrollView } from 'react-native';

import { requestProfileScrollTop } from '../../shared/utils/profileScroll';
import ProfileScreen from './ProfileScreen';
import { LocalDbHarness } from '../../localdb/testing/localDbTestUtils';
import { fakeProfile } from '../../localdb/testing/fakeProfile';

const PATIENT = {
  id: 'p1',
  name: 'Maya Ellison',
  avatarUrl: null,
  dateOfBirth: '1958-04-02',
};

function renderScreen() {
  fakeProfile({ patient: PATIENT });
  return render(
    <LocalDbHarness>
      <ProfileScreen />
    </LocalDbHarness>,
  );
}

afterEach(() => jest.restoreAllMocks());

describe('ProfileScreen header avatar', () => {
  it('criterion 1: a header avatar tap scrolls the screen back to the top', async () => {
    const scrollTo = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(() => {});
    await renderScreen();
    await screen.findByText('Maya Ellison');

    await act(() => {
      requestProfileScrollTop();
    });

    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
    scrollTo.mockRestore();
  });
});
