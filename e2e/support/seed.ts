import fs from 'node:fs';
import path from 'node:path';

export type FoundationCase = {
  id: string;
  settings: Record<string, boolean | string>;
  expected_state: Record<string, boolean | string>;
};

type FoundationSeed = {
  cases: FoundationCase[];
  scenario_mappings: Array<{
    feature_acceptance_criterion_id: string;
    scenario: string;
    case_ids: string[];
  }>;
};

const seedPath = path.join(process.cwd(), 'fixtures', 'feat-000-foundation.seed.json');

export function foundationCasesForScenario(facId: string, scenario: string): FoundationCase[] {
  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8')) as FoundationSeed;
  const mapping = seed.scenario_mappings.find(
    (candidate) =>
      candidate.feature_acceptance_criterion_id === facId &&
      candidate.scenario === scenario,
  );

  if (!mapping) {
    throw new Error(`No seed mapping found for ${facId}: ${scenario}`);
  }

  return mapping.case_ids.map((caseId) => {
    const seedCase = seed.cases.find((candidate) => candidate.id === caseId);
    if (!seedCase) {
      throw new Error(`No seed case found for ${caseId}`);
    }
    return seedCase;
  });
}

export function previewCredentials() {
  return {
    email: process.env.E2E_PREVIEW_EMAIL ?? 'preview-owner@example.test',
    password: process.env.E2E_PREVIEW_PASSWORD ?? 'preview-pass-000',
    role: process.env.E2E_PREVIEW_ROLE ?? 'owner',
  };
}
