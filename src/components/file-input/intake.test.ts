import { describe, expect, it } from 'vitest';
import { intakeFiles, matchesAccept, sameFile, type IntakeRules } from './intake.js';

const file = (name: string, size = 10, type = '', lastModified = 1) => new File(['x'.repeat(size)], name, { type, lastModified });
const rules = (r: Partial<IntakeRules> = {}): IntakeRules => ({ multiple: true, maxFiles: Infinity, maxSize: null, accept: '', ...r });
const names = (files: File[]) => files.map((f) => f.name);

describe('intakeFiles', () => {
  const a = file('a.png', 10, 'image/png');
  const b = file('b.pdf', 10, 'application/pdf');
  const big = file('big.png', 5000, 'image/png');

  it.each([
    ['adds to the current files with multiple', [a], [b], rules(), { files: ['a.png', 'b.pdf'], added: ['b.pdf'] }],
    ['skips a file already there as a duplicate', [a], [file('a.png', 10, 'image/png')], rules(), { files: ['a.png'], duplicates: ['a.png'] }],
    ['rejects by type', [], [b], rules({ accept: 'image/*' }), { files: [], rejected: ['b.pdf:type'] }],
    ['rejects by size', [], [big], rules({ maxSize: 100 }), { files: [], rejected: ['big.png:size'] }],
    ['rejects past max-files', [a], [b], rules({ maxFiles: 1 }), { files: ['a.png'], rejected: ['b.pdf:count'] }],
    ['replaces without multiple', [a], [b], rules({ multiple: false, maxFiles: 1 }), { files: ['b.pdf'], added: ['b.pdf'] }],
    ['keeps the current file without multiple when nothing new is acceptable', [a], [b], rules({ multiple: false, maxFiles: 1, accept: '.png' }), { files: ['a.png'], rejected: ['b.pdf:type'] }],
    ['without multiple, only the first acceptable file counts', [], [a, b], rules({ multiple: false, maxFiles: 1 }), { files: ['a.png'], added: ['a.png'], rejected: ['b.pdf:count'] }],
  ] as const)('%s', (_name, current, incoming, r, expected) => {
    const rejected: string[] = [];
    const result = intakeFiles([...current], [...incoming], r, (f, reason) => rejected.push(`${f.name}:${reason}`));
    expect(names(result.files)).toEqual(expected.files);
    expect(names(result.added)).toEqual('added' in expected ? expected.added : []);
    expect(names(result.duplicates)).toEqual('duplicates' in expected ? expected.duplicates : []);
    expect(rejected).toEqual('rejected' in expected ? expected.rejected : []);
  });

  it('does not change the current list it was given', () => {
    const current = [a];
    intakeFiles(current, [b], rules(), () => {});
    expect(names(current)).toEqual(['a.png']);
  });
});

describe('matchesAccept', () => {
  it.each([
    ['', 'x.txt', 'text/plain', true],
    ['.PNG', 'photo.png', 'image/png', true],
    ['image/*', 'photo.jpg', 'image/jpeg', true],
    ['application/pdf', 'doc.pdf', 'application/pdf', true],
    ['image/*, .pdf', 'doc.pdf', 'application/pdf', true],
    ['image/*', 'doc.pdf', 'application/pdf', false],
  ])('accept=%j, %s (%s) → %s', (accept, name, type, expected) => {
    expect(matchesAccept(file(name, 1, type), accept)).toBe(expected);
  });
});

describe('sameFile', () => {
  it('compares name, size, type and date', () => {
    expect(sameFile(file('a', 1, 'x', 1), file('a', 1, 'x', 1))).toBe(true);
    expect(sameFile(file('a', 1, 'x', 1), file('a', 1, 'x', 2))).toBe(false);
  });
});
