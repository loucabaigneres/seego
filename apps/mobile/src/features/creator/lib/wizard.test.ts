import { leaveWarning } from './wizard';

describe('leaveWarning', () => {
  it('lets a saved trip without uploads close', () => {
    expect(leaveWarning(false, false)).toBeNull();
  });

  it('names each thing that would be lost', () => {
    expect(leaveWarning(true, false)).toMatch(/^Tes dernières modifications[^\n]*$/);
    expect(leaveWarning(false, true)).toMatch(/^Des photos ou vidéos[^\n]*$/);
    expect(leaveWarning(true, true)).toMatch(/modifications.*\n.*photos/);
  });
});
