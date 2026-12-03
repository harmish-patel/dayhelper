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
  it('never cuts an emoji in half and skips a leading emoji word', () => {
    expect(
      getInitials('🦄 Bartholomew Maximilian Montgomery-Featherstonehaugh III'),
    ).toBe('BI');
    expect(getInitials('🦄 Bartholomew')).toBe('BA');
    expect(getInitials('Zoë 🦄')).toBe('ZO');
  });
  it('is empty when no word starts with a letter', () => {
    expect(getInitials('🦄 🦄')).toBe('');
  });
});
