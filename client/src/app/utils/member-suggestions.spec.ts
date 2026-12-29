import { appUserSuggestions, memberSuggestionKey, uniqueMemberSuggestions } from './member-suggestions';

describe('member suggestions', () => {
  it('gives a stable key for an app user', () => {
    expect(memberSuggestionKey({ userId: 7, name: 'Asha' })).toBe('user:7');
  });

  it('uses the email for a guest with an email', () => {
    expect(memberSuggestionKey({ name: 'Rahul', email: ' Rahul@Example.com ' })).toBe('email:rahul@example.com');
  });

  it('falls back to the name for a guest without an email', () => {
    expect(memberSuggestionKey({ name: ' Rahul  Sharma ' })).toBe('name:rahul  sharma');
  });

  it('lists each person only once', () => {
    const result = uniqueMemberSuggestions([
      { userId: 3, name: 'Asha' },
      { userId: 3, name: 'Asha R' },
      { name: 'Rahul', email: 'rahul@example.com' },
      { name: 'Rahul S', email: 'RAHUL@example.com' },
      { name: 'Guest' },
      { name: 'Guest' }
    ]);

    expect(result.length).toBe(3);
    expect(result.map(item => item.name)).toEqual(['Asha', 'Rahul', 'Guest']);
  });

  it('keeps app users only', () => {
    const result = appUserSuggestions([
      { userId: 3, name: 'Asha' },
      { name: 'Rahul', email: 'rahul@example.com' },
      { name: 'Guest' }
    ]);

    expect(result.length).toBe(1);
    expect(result[0].name).toBe('Asha');
  });

  it('leaves out the users I give it', () => {
    const result = appUserSuggestions([
      { userId: 1, name: 'Asha' },
      { userId: 2, name: 'Rahul' },
      { userId: 2, name: 'Rahul S' }
    ], [2]);

    expect(result.map(item => item.name)).toEqual(['Asha']);
  });

  it('ignores entries without a name', () => {
    const result = uniqueMemberSuggestions([{ name: '' }, { userId: 1, name: 'Asha' }]);
    expect(result.length).toBe(1);
  });
});
