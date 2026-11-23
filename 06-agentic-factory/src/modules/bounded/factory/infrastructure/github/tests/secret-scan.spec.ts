import { scanDiff } from '../secret-scan';

describe('scanDiff', () => {
  const diff = (lines: string[]) => ['+++ b/src/app.js', ...lines].join('\n');

  it('detecta tokens conocidos solo en líneas agregadas', () => {
    expect(scanDiff(diff([`+const t = "ghp_${'a'.repeat(36)}";`]))).toEqual([
      { file: 'src/app.js', kind: 'GitHub token' },
    ]);
    expect(scanDiff(diff([`-const t = "ghp_${'a'.repeat(36)}";`]))).toEqual([]);
    expect(
      scanDiff(diff(['+-----BEGIN OPENSSH PRIVATE KEY-----']))[0].kind,
    ).toBe('Clave privada');
    expect(scanDiff(diff(['+const ok = "hola";']))).toEqual([]);
  });

  it('detecta valores reales del .env y no reporta duplicados', () => {
    const found = scanDiff(
      diff(['+a = "valor-muy-secreto"', '+b = "valor-muy-secreto"']),
      ['valor-muy-secreto', 'x'],
    );
    expect(found).toEqual([{ file: 'src/app.js', kind: 'Valor de .env' }]);
  });
});
