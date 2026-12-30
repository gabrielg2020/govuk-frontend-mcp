import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import pkg from '../package.json' with { type: 'json' };
import componentData from '../src/data/components.json' with { type: 'json' };
import guidanceData from '../src/data/component-guidance.json' with { type: 'json' };
import patternData from '../src/data/patterns.json' with { type: 'json' };
import styleData from '../src/data/styles.json' with { type: 'json' };

const client = new Client({ name: 'smoke-test', version: '0.0.0' });

async function listUris(): Promise<string[]> {
  const { resources } = await client.listResources();
  return resources.map(resource => resource.uri);
}

async function readText(uri: string): Promise<string> {
  const { contents } = await client.readResource({ uri });
  assert.equal(contents.length, 1, `${uri} should return one content item`);

  const [content] = contents;
  assert.equal(content.uri, uri);
  assert.ok('text' in content, `${uri} should return text`);
  return content.text;
}

before(async (): Promise<void> => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/index.ts']
  }));
});

after(async (): Promise<void> => {
  await client.close();
});

test('server connects and identifies itself', (): void => {
  const server = client.getServerVersion();
  assert.equal(server?.name, pkg.name);
  assert.equal(server?.version, pkg.version);
});

test('listing contains every component, pattern and style', async (): Promise<void> => {
  const uris = new Set(await listUris());
  const expected = [
    ...Object.keys(componentData.components).map(name => `govuk://component/${name}`),
    ...Object.keys(patternData.patterns).map(name => `govuk://pattern/${name}`),
    ...Object.keys(styleData.styles).map(name => `govuk://style/${name}`)
  ];

  assert.deepEqual(expected.filter(uri => !uris.has(uri)), []);
});

for (const type of ['component', 'pattern', 'style']) {
  test(`every listed ${type} has its own title and a description`, async (): Promise<void> => {
    const { resources } = await client.listResources();
    const entries = resources.filter(({ uri }) => uri.startsWith(`govuk://${type}/`));
    assert.ok(entries.length > 0, `no ${type}s listed`);

    for (const { uri, title, description } of entries) {
      assert.ok(title?.trim(), `${uri} has no title`);
      assert.ok(description?.trim(), `${uri} has no description`);
    }

    // Two upstream pages can share a description, so only titles must be unique
    assert.equal(new Set(entries.map(({ title }) => title)).size, entries.length);
    assert.ok(new Set(entries.map(({ description }) => description)).size > entries.length / 2);
  });
}

test('listing falls back when a page has no description', async (): Promise<void> => {
  const { resources } = await client.listResources();
  const find = (uri: string): { title?: string; description?: string } => {
    const { title, description } = resources.find(resource => resource.uri === uri) ?? {};
    return { title, description };
  };

  assert.deepEqual(find('govuk://component/hint'), {
    title: 'Hint',
    description: 'GOV.UK Frontend component (govukHint Nunjucks macro)'
  });
  assert.match(find('govuk://pattern/start-pages').description ?? '', /Start using a service/);
});

test('every listed resource can be read', async (): Promise<void> => {
  const uris = await listUris();
  assert.ok(uris.length > 0, 'no resources listed');

  for (const uri of uris) {
    const text = await readText(uri);
    assert.ok(text.trim().length > 0, `${uri} returned empty text`);
  }
});

test('version resource reports the package version', async (): Promise<void> => {
  const version = JSON.parse(await readText('govuk://version')) as { server: string };
  assert.equal(version.server, pkg.version);
});

test('version resource reports the design-system commits', async (): Promise<void> => {
  const { componentGuidance, patterns, styles } = JSON.parse(await readText('govuk://version')) as
    Record<'componentGuidance' | 'patterns' | 'styles', { source: string; branch: string; commit: string }>;

  assert.deepEqual(componentGuidance, {
    source: 'alphagov/govuk-design-system',
    branch: guidanceData.branch,
    commit: guidanceData.commit
  });
  assert.match(componentGuidance.commit, /^[0-9a-f]{40}$/);
  assert.match(patterns.commit, /^[0-9a-f]{40}$/);
  assert.match(styles.commit, /^[0-9a-f]{40}$/);
  assert.equal(patterns.commit, patternData.commit);
  assert.equal(styles.commit, styleData.commit);
});

test('guidance has no leftover Nunjucks outside code samples', (): void => {
  const entries = [guidanceData.components, patternData.patterns, styleData.styles]
    .flatMap(pages => Object.entries(pages));

  for (const [name, { content }] of entries) {
    const prose = content.replace(/^```[\s\S]*?^```/gm, '');
    assert.doesNotMatch(prose, /\{%|\{\{/, `${name} has leftover Nunjucks`);
    assert.doesNotMatch(content, /^```\w+\n\s*```/m, `${name} has an empty code sample`);
  }
});

test('unknown component is rejected with the available names', async (): Promise<void> => {
  const [knownName] = Object.keys(componentData.components);

  await assert.rejects(
    client.readResource({ uri: 'govuk://component/zzz' }),
    (error: unknown): boolean => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /"zzz" not found/);
      assert.ok(error.message.includes(knownName), error.message);
      return true;
    }
  );
});
