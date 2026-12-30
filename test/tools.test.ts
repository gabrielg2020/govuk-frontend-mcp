import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

type ToolOutput = { text: string; isError: boolean };

const client = new Client({ name: 'test-client', version: '0.0.0' });

async function callTool(name: string, args: Record<string, string>): Promise<ToolOutput> {
  const result = await client.callTool({ name, arguments: args });
  const [content] = result.content;
  assert.equal(content.type, 'text');
  return { text: content.text, isError: result.isError ?? false };
}

async function readResource(uri: string): Promise<string> {
  const { contents: [content] } = await client.readResource({ uri });
  assert.ok('text' in content);
  return content.text;
}

async function search(query: string): Promise<string[]> {
  const { text, isError } = await callTool('search_govuk', { query });
  assert.equal(isError, false);
  return text.split('\n').filter(line => line.startsWith('- '));
}

before(async () => {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/index.ts'],
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stderr: 'ignore'
  }));
});

after(async () => {
  await client.close();
});

describe('server', () => {
  it('lists both tools as read-only and closed-world', async () => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(), ['get_govuk', 'search_govuk']);
    for (const tool of tools) {
      assert.equal(tool.annotations?.readOnlyHint, true);
      assert.equal(tool.annotations?.openWorldHint, false);
    }
  });

  it('says when to use the tools in short instructions', () => {
    const instructions = client.getInstructions() ?? '';
    assert.match(instructions, /^Before writing or changing a GOV\.UK page.*get_govuk.*search_govuk/s);
    assert.ok(instructions.length < 600, `instructions are ${instructions.length} characters`);
  });

  it('still lists resources', async () => {
    const { resources } = await client.listResources();
    const uris = resources.map(resource => resource.uri);
    for (const uri of [
      'govuk://components',
      'govuk://patterns',
      'govuk://styles',
      'govuk://version',
      'govuk://component/date-input'
    ]) {
      assert.ok(uris.includes(uri), `${uri} is not listed`);
    }
  });
});

describe('search_govuk', () => {
  const firstMatches: [query: string, type: string, name: string][] = [
    ['address postcode', 'pattern', 'addresses'],
    ['date input', 'component', 'date-input'],
    ['govukDateInput', 'component', 'date-input'],
    ['text area', 'component', 'textarea'],
    ['dropdown', 'component', 'select'],
    ['colour', 'style', 'colour']
  ];

  for (const [query, type, name] of firstMatches) {
    it(`puts the ${name} ${type} first for "${query}"`, async () => {
      const matches = await search(query);
      assert.ok(matches[0].startsWith(`- type: ${type}, name: ${name} — `), matches[0]);
    });
  }

  it('returns at most five matches', async () => {
    assert.equal((await search('page')).length, 5);
  });

  it('gives a helpful message when nothing matches', async () => {
    const { text, isError } = await callTool('search_govuk', { query: 'zzzxqj' });
    assert.equal(isError, false);
    assert.match(text, /No components, patterns or styles match "zzzxqj"/);
  });

  it('rejects a blank query', async () => {
    assert.equal((await callTool('search_govuk', { query: ' ' })).isError, true);
  });
});

describe('get_govuk', () => {
  for (const [type, name] of [
    ['component', 'button'],
    ['pattern', 'addresses'],
    ['style', 'page-template']
  ]) {
    it(`returns the same text as the ${type} resource`, async () => {
      const { text, isError } = await callTool('get_govuk', { type, name });
      assert.equal(isError, false);
      assert.equal(text, await readResource(`govuk://${type}/${name}`));
    });
  }

  it('accepts a name with a space', async () => {
    const { text, isError } = await callTool('get_govuk', { type: 'component', name: 'date input' });
    assert.equal(isError, false);
    assert.match(text, /^## govukDateInput/);
  });

  it('accepts the name of a guidance page that differs from the component name', async () => {
    const [byPage, byComponent] = await Promise.all(
      ['Text input', 'input'].map(name => callTool('get_govuk', { type: 'component', name }))
    );
    assert.equal(byPage.isError, false);
    assert.equal(byPage.text, byComponent.text);
    assert.equal(await readResource('govuk://component/text-input'), byComponent.text);
  });

  it('returns an error with suggestions for an unknown name', async () => {
    const { text, isError } = await callTool('get_govuk', { type: 'component', name: 'date' });
    assert.equal(isError, true);
    assert.equal(text, 'Component "date" not found. Did you mean: date-input?');
  });
});

describe('name lookup', () => {
  const spacedNames: [type: string, spaced: string, canonical: string][] = [
    ['component', 'date input', 'date-input'],
    ['pattern', 'confirm a phone number', 'confirm-a-phone-number'],
    ['style', 'page template', 'page-template']
  ];

  for (const [type, spaced, canonical] of spacedNames) {
    for (const requested of [spaced, encodeURIComponent(spaced)]) {
      it(`reads the ${canonical} ${type} resource as "${requested}"`, async () => {
        const uri = `govuk://${type}/${canonical}`;
        const { contents: [content] } = await client.readResource({ uri: `govuk://${type}/${requested}` });
        assert.equal(content.uri, uri);
        assert.ok('text' in content);
        assert.equal(content.text, await readResource(uri));
      });
    }
  }

  for (const type of ['component', 'pattern', 'style']) {
    const label = `${type[0].toUpperCase()}${type.slice(1)}`;
    const notFound = (name: string): string => `${label} "${name}" not found. Available ${type}s: `;

    it(`gives the not-found error for a malformed ${type} encoding`, async () => {
      await assert.rejects(readResource(`govuk://${type}/%E0%A4%A`), (error: Error) => {
        assert.ok(error.message.includes(notFound('%E0%A4%A')), error.message);
        return true;
      });
    });

    it(`does not decode a ${type} name given to get_govuk`, async () => {
      const { text, isError } = await callTool('get_govuk', { type, name: 'zzz%20zzz' });
      assert.equal(isError, true);
      assert.ok(text.startsWith(notFound('zzz%20zzz')), text);
    });

    for (const name of ['constructor', 'toString', '__proto__']) {
      it(`gives the not-found error for a ${type} named ${name}`, async () => {
        await assert.rejects(readResource(`govuk://${type}/${name}`), (error: Error) => {
          assert.ok(error.message.includes(notFound(name)), error.message);
          return true;
        });

        const { text, isError } = await callTool('get_govuk', { type, name });
        assert.equal(isError, true);
        assert.ok(text.startsWith(notFound(name)), text);
      });
    }
  }
});
