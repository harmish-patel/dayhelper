import { getInitials } from './initials';

describe('getInitials', () => {
  it('uses the first and last name', () => {
    expect(getInitials('Margaret Chen')).toBe('MC');
    expect(getInitials('Ana Maria de Souza')).toBe('AS');
  });
  it('uses the first two letters of a single name', () => {
    expect(getInitials('madonna')).toBe('MA');
  });
  it('is empty for an empty name', () => {
    expect(getInitials('  ')).toBe('');
  });
});
