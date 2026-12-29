// Data for tests/ui-language.mjs. No user text here is Vietnamese, so every Vietnamese word on a screen comes from the app.
import { readFileSync } from 'node:fs';
import { isVietnamese } from './vietnamese.mjs';

const plain = (value) => {
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return typeof value === 'string' && isVietnamese(value) ? 'User text' : value;
};
const fixture = () =>
  plain(JSON.parse(readFileSync(new URL('../fixtures/density-project.json', import.meta.url), 'utf8')));
/** Ids are unique in a workspace, so a copy gets its own. */
const renamed = (project, tag, more) => {
  const ids = new Set(
    JSON.stringify(project)
      .match(/"(?:id|fromId|toId|processId)":"[^"]+"/g)
      .map((x) => x.split('"')[3]),
  );
  let text = JSON.stringify(project);
  for (const id of ids) text = text.replaceAll(`"${id}"`, `"${tag}${id}"`);
  return { ...JSON.parse(text), ...more };
};

export const MAIN = 'langmain';
export const DONE = 'langarch';
export function languageProjects() {
  const base = fixture();
  const gone = renamed(base, 't', {}).samples[0];
  const trash = [
    {
      id: 'langtrash',
      kind: 'sample',
      label: 'B9',
      deletedAt: Date.now() - 86_400_000,
      deletedBy: { id: 'someone', name: 'Someone' },
      at: { index: 0 },
      item: gone,
    },
  ];
  return [
    {
      ...base,
      id: MAIN,
      name: 'Main project',
      purpose: 'Purpose text',
      trash,
      children: [renamed(base, 'k', { id: 'langkid', name: 'Child project' })],
    },
    {
      ...renamed(base, 'e', { name: 'Empty project' }),
      id: 'langempty',
      samples: [],
      processes: [],
      flows: [],
    },
    renamed(base, 'a', {
      id: DONE,
      name: 'Archived project',
      archived: Date.UTC(2026, 10, 1),
      status: 'done',
    }),
  ];
}
