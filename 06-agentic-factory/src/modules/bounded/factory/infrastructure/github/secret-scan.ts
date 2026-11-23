import type { SecretFinding } from 'lib/factory';

/** Patrones de secretos conocidos. Se revisan solo las líneas agregadas. */
const PATTERNS: ReadonlyArray<{ name: string; regex: RegExp }> = [
  {
    name: 'GitHub token',
    regex: /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/,
  },
  { name: 'Anthropic key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'OpenAI key', regex: /\bsk-(proj-)?[A-Za-z0-9_-]{32,}/ },
  { name: 'AWS access key', regex: /\b(AKIA|ASIA)[A-Z0-9]{16}\b/ },
  { name: 'Slack token', regex: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'Stripe key', regex: /\b[sr]k_live_[A-Za-z0-9]{20,}/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    name: 'Clave privada',
    regex: /-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY( BLOCK)?-----/,
  },
];

/**
 * Revisa un diff unificado (`git diff`) y devuelve los secretos encontrados
 * en líneas agregadas. Nunca devuelve el valor, solo dónde y qué tipo.
 */
export function scanDiff(
  diff: string,
  knownValues: readonly string[] = [],
): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const seen = new Set<string>();
  const values = knownValues.filter((value) => value.length >= 8);
  let file = '';

  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) {
      file = line.replace(/^\+\+\+ (b\/)?/, '');
      continue;
    }
    if (!line.startsWith('+') || line.startsWith('+++')) continue;

    const kinds = PATTERNS.filter((pattern) => pattern.regex.test(line)).map(
      (p) => p.name,
    );
    // Valores reales del .env del proyecto: si aparecen en el diff, se filtraron.
    if (values.some((value) => line.includes(value)))
      kinds.push('Valor de .env');

    for (const kind of kinds) {
      const key = `${file}|${kind}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push({ file, kind });
      }
    }
  }
  return findings;
}
