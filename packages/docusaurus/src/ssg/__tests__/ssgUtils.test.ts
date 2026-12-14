/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import os from 'node:os';
import path from 'node:path';
import {describe, expect, it, onTestFinished} from 'vitest';
import {fs} from '@docusaurus/fs';
import {writeStaticFile} from '../ssgUtils';
import type {SSGParams} from '../ssgParams';
import type {Manifest} from 'react-loadable-ssr-addon-v5-slorber';

function createParams(
  outDir: string,
  overrides: Partial<SSGParams> = {},
): SSGParams {
  return {
    trailingSlash: undefined,
    manifest: {} as Manifest,
    headTags: '',
    preBodyTags: '',
    postBodyTags: '',
    outDir,
    baseUrl: '/',
    DOCUSAURUS_VERSION: '4.0.0',
    serverBundlePath: '/server.js',
    ssgTemplateContent: '',
    ...overrides,
  };
}

async function writeAndReadBack({
  pathname,
  baseUrl,
}: {
  pathname: string;
  baseUrl: string;
}): Promise<string> {
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ssg-utils-test-'));
  onTestFinished(() => fs.rm(outDir, {recursive: true, force: true}));
  await writeStaticFile({
    pathname,
    content: '<html>content</html>',
    params: createParams(outDir, {baseUrl}),
  });
  // The file must land at the pathname with the baseUrl stripped,
  // regardless of the characters the baseUrl contains.
  const expectedPathname = pathname.startsWith(baseUrl)
    ? `/${pathname.slice(baseUrl.length)}`
    : pathname;
  const filePath = path.join(outDir, expectedPathname, 'index.html');
  return fs.readFile(filePath, 'utf8');
}

describe('writeStaticFile', () => {
  it('strips a plain baseUrl prefix', async () => {
    await expect(
      writeAndReadBack({pathname: '/docs/intro', baseUrl: '/docs/'}),
    ).resolves.toBe('<html>content</html>');
  });

  it('keeps the pathname when baseUrl is the root', async () => {
    await expect(
      writeAndReadBack({pathname: '/docs/intro', baseUrl: '/'}),
    ).resolves.toBe('<html>content</html>');
  });

  // The baseUrl used to be interpolated into a RegExp, so metacharacters
  // in it were interpreted as pattern syntax instead of literal text.
  it.each([
    // `.` matched any character, stripping a prefix that is not the baseUrl
    {pathname: '/v2.0/docs/intro', baseUrl: '/v2.0/'},
    // `+` made the literal baseUrl never match, so it was not stripped
    {pathname: '/a+b/docs/intro', baseUrl: '/a+b/'},
    // An unterminated group threw a SyntaxError
    {pathname: '/foo(/docs/intro', baseUrl: '/foo(/'},
  ])(
    'strips a baseUrl containing RegExp metacharacters: $baseUrl',
    async ({pathname, baseUrl}) => {
      await expect(writeAndReadBack({pathname, baseUrl})).resolves.toBe(
        '<html>content</html>',
      );
    },
  );
});
