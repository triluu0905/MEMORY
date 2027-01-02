import assert from 'node:assert/strict';
import test from 'node:test';
import { placeChoices } from '../dist-server/src/shell/place-choices.js';

const team = (id, org, name, role = 'editor') => ({ id, name, slug: id, org_slug: org, org_name: org.toUpperCase(), role });
const listing = (business = [], shared = []) => ({
  workspaces: [{ id: 'me', name: 'An', role: 'owner' }, ...shared],
  businessWorkspaces: business,
});
const bases = (choices) => choices.map((c) => c.base);

test('P1 one place only: nothing to choose', () => {
  assert.deepEqual(bases(placeChoices(listing(), 'me', '/me')), ['/me']);
});

test('P2 teams by lab, personal last, the open place marked', () => {
  const choices = placeChoices(listing([team('a', 'hoa', 'Tổng hợp'), team('b', 'hoa', 'Phân tích')]), 'me', '/hoa/b');
  assert.deepEqual(bases(choices), ['/hoa/a', '/hoa/b', '/me']);
  assert.deepEqual(choices.map((c) => c.lab), ['HOA', 'HOA', null]);
  assert.deepEqual(choices.filter((c) => c.current).map((c) => c.base), ['/hoa/b']);
});

test('P3 a team the person may only view is not offered', () => {
  assert.deepEqual(bases(placeChoices(listing([team('a', 'hoa', 'A', 'viewer')]), 'me', '/me')), ['/me']);
});

test('P4 a shared folder is offered only while it is open and editable', () => {
  const data = listing([], [{ id: 'x', name: 'Bình', role: 'editor' }]);
  assert.deepEqual(bases(placeChoices(data, 'me', '/me')), ['/me']);
  assert.deepEqual(bases(placeChoices(data, 'me', '/w/x')), ['/w/x', '/me']);
});

test('P5 a view-only place is never marked', () => {
  const choices = placeChoices(listing([team('a', 'hoa', 'A', 'viewer'), team('b', 'hoa', 'B')]), 'me', '/hoa/a');
  assert.deepEqual(bases(choices), ['/hoa/b', '/me']);
  assert.ok(!choices.some((c) => c.current));
});
