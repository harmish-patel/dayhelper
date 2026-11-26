import { reportError } from './reportError';

describe('reportError', () => {
  let spy: jest.SpyInstance;

  beforeEach(() => {
    spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    spy.mockRestore();
  });

  it('logs an Error with the tag, context and message, then its stack', () => {
    const error = new Error('boom');
    reportError(error, 'render Foo');

    expect(spy).toHaveBeenNthCalledWith(1, '[ALSLI] render Foo: boom');
    expect(spy).toHaveBeenNthCalledWith(2, error.stack);
  });

  it('stringifies a non-Error throw', () => {
    reportError('just a string', 'global');
    expect(spy).toHaveBeenCalledWith('[ALSLI] global: just a string');

    reportError({ code: 1 }, 'global');
    expect(spy).toHaveBeenCalledWith('[ALSLI] global: [object Object]');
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
});
