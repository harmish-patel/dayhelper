import { appVariant } from './appVariant';
import { reportError } from './reportError';

jest.mock('./appVariant', () => ({ appVariant: jest.fn() }));

describe('reportError', () => {
  let spy: jest.SpyInstance;

  beforeEach(() => {
    (appVariant as jest.Mock).mockReturnValue('dev');
    spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    spy.mockRestore();
  });

  it('logs an Error with the tag, context and message, then its stack', () => {
    const error = new Error('boom');
    reportError(error, 'render Foo');

    expect(spy).toHaveBeenNthCalledWith(1, '[DayHelper] render Foo: boom');
    expect(spy).toHaveBeenNthCalledWith(2, error.stack);
  });

  it('stringifies a non-Error throw', () => {
    reportError('just a string', 'global');
    expect(spy).toHaveBeenCalledWith('[DayHelper] global: just a string');

    reportError({ code: 1 }, 'global');
    expect(spy).toHaveBeenCalledWith('[DayHelper] global: [object Object]');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('does not throw even if console.error throws', () => {
    spy.mockImplementation(() => {
      throw new Error('logger broke');
    });
    expect(() => reportError(new Error('boom'), 'ctx')).not.toThrow();
  });

  it('does not throw if the value cannot be stringified', () => {
    const hostile = {
      toString() {
        throw new Error('no string for you');
      },
    };
    expect(() => reportError(hostile, 'ctx')).not.toThrow();
  });

  it('criterion 5: a production build logs the context and error kind, never the message or stack', () => {
    (appVariant as jest.Mock).mockReturnValue('production');
    const error = new RangeError('UNIQUE failed: medications.name = Riluzole');
    reportError(error, 'save a medication');

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(
      '[DayHelper] save a medication: RangeError',
    );
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toContain('Riluzole');

    reportError('Riluzole 50mg', 'ctx');
    expect(JSON.stringify(spy.mock.calls)).not.toContain('50mg');
  });
});
