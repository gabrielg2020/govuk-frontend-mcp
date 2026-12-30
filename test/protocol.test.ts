import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Client, ProtocolError, ProtocolErrorCode } from '@modelcontextprotocol/client';
import type { ClientOptions } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import pkg from '../package.json' with { type: 'json' };

// CI sets this to check the compiled server
const entry = process.env.SERVER_ENTRY ?? 'src/index.ts';

const generations: [name: string, era: string, options: ClientOptions][] = [
  ['the older handshake', 'legacy', { versionNegotiation: { mode: 'legacy' } }],
  ['2026-07-28', 'modern', { versionNegotiation: { mode: { pin: '2026-07-28' } } }]
];

for (const [generation, era, options] of generations) {
  describe(`client using ${generation}`, () => {
    const client = new Client({ name: 'protocol-test', version: '0.0.0' }, options);

    async function assertNotFound(uri: string, message: RegExp): Promise<void> {
      await assert.rejects(client.readResource({ uri }), (error: unknown) => {
        assert.ok(error instanceof ProtocolError);
        assert.equal(error.code, ProtocolErrorCode.InvalidParams);
        assert.match(error.message, message);
        assert.deepEqual(error.data, { uri });
        return true;
      });
    }

    before(async () => {
      await client.connect(new StdioClientTransport({
        command: process.execPath,
        args: entry.endsWith('.ts') ? ['--import', 'tsx', entry] : [entry],
        stderr: 'ignore'
      }));
    });

    after(async () => {
      await client.close();
    });

    it('connects with the server name, version and instructions', () => {
      assert.equal(client.getProtocolEra(), era);
      assert.equal(client.getServerVersion()?.name, pkg.name);
      assert.equal(client.getServerVersion()?.version, pkg.version);
      assert.match(client.getInstructions() ?? '', /search_govuk.*get_govuk/s);
    });

    it('lists and calls the tools', async () => {
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map(({ name }) => name).sort(), ['get_govuk', 'search_govuk']);

      const { content: [content], isError } = await client.callTool({
        name: 'search_govuk',
        arguments: { query: 'date input' }
      });
      assert.ok(!isError);
      assert.equal(content.type, 'text');
      assert.match(content.text, /name: date-input/);
    });

    it('lists, completes and reads resources', async () => {
      const { resources } = await client.listResources();
      assert.ok(resources.some(({ uri }) => uri === 'govuk://component/date-input'));

      const { completion } = await client.complete({
        ref: { type: 'ref/resource', uri: 'govuk://component/{name}' },
        argument: { name: 'name', value: 'date' }
      });
      assert.deepEqual(completion.values, ['date-input']);

      const { contents: [content] } = await client.readResource({ uri: 'govuk://component/date-input' });
      assert.ok('text' in content);
      assert.match(content.text, /^## govukDateInput/);
    });

    it('gives an invalid params error for a missing resource', async () => {
      await assertNotFound('govuk://component/date', /^Component "date" not found\. Did you mean: date-input\?$/);
      await assertNotFound('govuk://pattern/zzz', /^Pattern "zzz" not found\. Available patterns: /);
      await assertNotFound('govuk://style/zzz', /^Style "zzz" not found\. Available styles: /);
      await assertNotFound('govuk://unknown', /govuk:\/\/unknown/);
    });

    it('gives an error result, not a protocol error, for a missing name in get_govuk', async () => {
      const { content: [content], isError } = await client.callTool({
        name: 'get_govuk',
        arguments: { type: 'component', name: 'date' }
      });
      assert.equal(isError, true);
      assert.equal(content.type, 'text');
      assert.equal(content.text, 'Component "date" not found. Did you mean: date-input?');
    });
  });
}
