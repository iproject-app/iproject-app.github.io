import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import app from '../../phone/app.json';

test('the site lets the phone app open the links that share projects, and no other page', () => {
  const site = JSON.parse(readFileSync('public/.well-known/apple-app-site-association', 'utf8'));
  const { appleTeamId, bundleIdentifier, associatedDomains } = app.expo.ios;
  expect(site).toEqual({ applinks: { details: [{ appIDs: [`${appleTeamId}.${bundleIdentifier}`], components: [{ '/': '/join/*' }] }] } });
  expect(associatedDomains).toEqual([`applinks:${readFileSync('public/CNAME', 'utf8').trim()}`]);
});
