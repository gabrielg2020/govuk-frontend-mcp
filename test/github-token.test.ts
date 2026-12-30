import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { fetchFromApi } from '../scripts/guidance-builder.js';
import { fetchFiles } from '../scripts/guidance-content.js';

const TOKEN = 'test-token';

describe('GITHUB_TOKEN', () => {
  const originalToken = process.env.GITHUB_TOKEN;
  let requests: Request[] = [];

  beforeEach(() => {
    requests = [];
    mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit): Promise<Response> => {
      requests.push(new Request(url, init));
      return new Response('content');
    });
  });

  afterEach(() => {
    mock.restoreAll();
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  });

  it('is sent to the GitHub API when set', async () => {
    process.env.GITHUB_TOKEN = TOKEN;
    await fetchFromApi('commits/main', 'text/plain');
    assert.equal(new URL(requests[0].url).host, 'api.github.com');
    assert.equal(requests[0].headers.get('Authorization'), `Bearer ${TOKEN}`);
  });

  it('is not needed for the GitHub API', async () => {
    for (const token of [undefined, '']) {
      if (token === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = token;
      await fetchFromApi('commits/main', 'text/plain');
    }
    assert.deepEqual(requests.map(({ headers }) => headers.has('Authorization')), [false, false]);
  });

  it('is never sent to raw.githubusercontent.com', async () => {
    process.env.GITHUB_TOKEN = TOKEN;
    await fetchFiles('abc', ['a.md']);
    assert.equal(new URL(requests[0].url).host, 'raw.githubusercontent.com');
    assert.equal(requests[0].headers.has('Authorization'), false);
  });

  it('is left out of error messages', async () => {
    process.env.GITHUB_TOKEN = TOKEN;
    mock.method(globalThis, 'fetch', async (): Promise<Response> => new Response('', { status: 401 }));
    await assert.rejects(fetchFromApi('commits/main', 'text/plain'), (error: Error) =>
      error.message.includes('HTTP 401') && !error.message.includes(TOKEN));
  });
});
