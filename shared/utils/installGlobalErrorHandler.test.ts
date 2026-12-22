import { installGlobalErrorHandler } from './installGlobalErrorHandler';

describe('installGlobalErrorHandler', () => {
  it('logs, chains to the previous handler, and installs only once', () => {
    const previous = jest.fn();
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const getSpy = jest
      .spyOn(ErrorUtils, 'getGlobalHandler')
      .mockReturnValue(previous);
    const setSpy = jest
      .spyOn(ErrorUtils, 'setGlobalHandler')
      .mockImplementation(() => {});

    installGlobalErrorHandler();
    installGlobalErrorHandler();

    expect(setSpy).toHaveBeenCalledTimes(1);
    const handler = setSpy.mock.calls[0][0];
    const error = new Error('uncaught');
    handler(error, true);

    expect(errorSpy).toHaveBeenCalledWith('[DayHelper] global fatal: uncaught');
    expect(previous).toHaveBeenCalledWith(error, true);

    getSpy.mockRestore();
    setSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
