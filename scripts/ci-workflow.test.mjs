// Der Pflicht-Check „Alle Checks grün“ muss auf jeden CI-Job warten (CHAOS-256).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const jobs = workflow.slice(workflow.indexOf('\njobs:\n'));
const jobIds = [...jobs.matchAll(/^ {2}([\w-]+):$/gm)].map((match) => match[1]);

describe('Sammel-Check in ci.yml', () => {
  it('hängt über `needs` von allen anderen Jobs ab', () => {
    const block = jobs.slice(jobs.indexOf('\n  all:\n'));
    const needs = /^ {4}needs: \[(.+)\]$/m.exec(block)?.[1]?.split(', ') ?? [];

    expect(jobIds).toContain('all');
    expect([...needs].sort()).toEqual(jobIds.filter((id) => id !== 'all').sort());
  });
});
