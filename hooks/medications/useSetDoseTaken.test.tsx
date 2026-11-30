import { act, renderHook } from '@testing-library/react-native';
import { MockedProvider } from '@apollo/client/testing/react';
import type { ReactNode } from 'react';
import Toast from 'react-native-toast-message';

import { SET_DOSE_TAKEN_MUTATION } from './setDoseTaken';
import { useSetDoseTaken } from './useSetDoseTaken';

jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));

const DOSE = {
  scheduleTimeId: 'st1',
  timeOfDay: '07:00',
  date: '2026-11-27',
  taken: true,
};

function wrapperFor(mocks: readonly unknown[]) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <MockedProvider mocks={mocks as never}>{children}</MockedProvider>;
  };
}

describe('useSetDoseTaken', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({
      now: new Date(2026, 10, 28, 23, 50, 0),
      doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick'],
    });
  });
  afterEach(() => jest.useRealTimers());

  it("sends the phone's local date as `today` with the dose and returns true", async () => {
    const result = jest.fn(() => ({
      data: {
        setDoseTaken: {
          __typename: 'IntakeStatus',
          ...DOSE,
          takenAt: '2026-11-28T23:50:00.000Z',
        },
      },
    }));
    const { result: hook } = await renderHook(() => useSetDoseTaken(), {
      wrapper: wrapperFor([
        {
          request: {
            query: SET_DOSE_TAKEN_MUTATION,
            variables: {
              scheduleTimeId: 'st1',
              date: '2026-11-27',
              today: '2026-11-28',
              taken: true,
            },
          },
          result,
        },
      ]),
    });

    let ok: boolean | undefined;
    await act(async () => {
      ok = await hook.current.setDoseTaken(DOSE);
    });

    expect(ok).toBe(true);
    expect(result).toHaveBeenCalledTimes(1);
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('shows "Could not save this dose. Try again." and returns false when the request fails', async () => {
    const { result: hook } = await renderHook(() => useSetDoseTaken(), {
      wrapper: wrapperFor([
        {
          request: { query: SET_DOSE_TAKEN_MUTATION, variables: () => true },
          error: new Error('Network request failed'),
        },
      ]),
    });

    let ok: boolean | undefined;
    await act(async () => {
      ok = await hook.current.setDoseTaken(DOSE);
    });

    expect(ok).toBe(false);
    expect(Toast.show).toHaveBeenCalledWith({
      type: 'error',
      text1: 'Could not save this dose. Try again.',
    });
  });
});
