import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectVerifySteps, NpmProjectVerifier } from '../npm-project-verifier';

describe('NpmProjectVerifier', () => {
  let dir: string;
  const verifier = new NpmProjectVerifier(60_000);
  const pkg = (value: object) =>
    writeFileSync(join(dir, 'package.json'), JSON.stringify(value));

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'factory-verify-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('detecta los pasos según el package.json', () => {
    expect(detectVerifySteps(dir)).toEqual([]);
    pkg({ scripts: { test: 'echo "Error: no test specified" && exit 1' } });
    expect(detectVerifySteps(dir)).toEqual([]);
    pkg({ scripts: { test: 'node --test' } });
    expect(detectVerifySteps(dir)).toEqual([
      { command: 'npm', args: ['test'] },
    ]);
    pkg({ scripts: { test: 'jest' }, devDependencies: { jest: '29' } });
    expect(detectVerifySteps(dir).map((step) => step.args[0])).toEqual([
      'install',
      'test',
    ]);
  });

  it('corre la suite y reporta fallos', async () => {
    pkg({ scripts: { test: 'node -e "process.exit(0)"' } });
    expect(await verifier.verify(dir, {})).toMatchObject({
      ran: true,
      ok: true,
    });

    pkg({
      scripts: { test: 'node -e "console.log(\'rojo\');process.exit(3)"' },
    });
    const failed = await verifier.verify(dir, {});
    expect(failed.ok).toBe(false);
    expect(failed.output).toContain('rojo');
  }, 60_000);

  it('pasa los secretos del proyecto al entorno de los tests', async () => {
    pkg({
      scripts: {
        test: 'node -e "process.exit(process.env.MI_SECRETO===\'s3\'?0:1)"',
      },
    });
    expect((await verifier.verify(dir, { env: { MI_SECRETO: 's3' } })).ok).toBe(
      true,
    );
  }, 60_000);
});
