import { existsSync, readdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allowed, launchChrome } from './chrome.ts';
import { findBrowser } from './find-browser.ts';

describe('wf_002_findBrowser', () => {
  it('wf_002_env_override_takes_priority', () => {
    const existing = new Set(['/custom/chrome', '/usr/bin/google-chrome']);
    const found = findBrowser({ BITTEN_BROWSER: '/custom/chrome' }, 'linux', (p) => existing.has(p));
    expect(found).toBe('/custom/chrome');
  });

  it('wf_002_falls_back_when_override_missing', () => {
    const existing = new Set(['/usr/bin/chromium']);
    const found = findBrowser({ BITTEN_BROWSER: '/missing/chrome', PATH: '/usr/local/bin' }, 'linux', (p) =>
      existing.has(p),
    );
    expect(found).toBe('/usr/bin/chromium');
  });

  it('wf_002_linux_checks_usr_bin_and_path_in_browser_order', () => {
    const existing = new Set(['/opt/bin/google-chrome', '/usr/bin/brave-browser']);
    const found = findBrowser({ PATH: '/opt/bin:/usr/local/bin' }, 'linux', (p) => existing.has(p));
    expect(found).toBe('/opt/bin/google-chrome');
  });

  it('wf_002_darwin_checks_applications', () => {
    const edge = '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
    const found = findBrowser({}, 'darwin', (p) => p === edge);
    expect(found).toBe(edge);
  });

  it('wf_002_win32_checks_program_files_and_localappdata', () => {
    const brave = 'C:\\Users\\me\\AppData\\Local\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
    const found = findBrowser(
      {
        ProgramFiles: 'C:\\Program Files',
        'ProgramFiles(x86)': 'C:\\Program Files (x86)',
        LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local',
      },
      'win32',
      (p) => p === brave,
    );
    expect(found).toBe(brave);
  });

  it('wf_002_returns_undefined_when_not_found', () => {
    expect(findBrowser({}, 'linux', () => false)).toBeUndefined();
    expect(findBrowser({}, 'freebsd', () => true)).toBeUndefined();
  });
});

describe('wf_002_allowed', () => {
  const origin = 'http://127.0.0.1:8188';

  it('wf_002_allows_same_origin_get_and_head', () => {
    expect(allowed(origin, 'GET', 'http://127.0.0.1:8188/api/info')).toBe(true);
    expect(allowed(origin, 'head', 'http://127.0.0.1:8188/index.html')).toBe(true);
  });

  it('wf_002_blocks_mutating_methods', () => {
    expect(allowed(origin, 'POST', 'http://127.0.0.1:8188/prompt')).toBe(false);
    expect(allowed(origin, 'PUT', 'http://127.0.0.1:8188/prompt')).toBe(false);
    expect(allowed(origin, 'DELETE', 'http://127.0.0.1:8188/prompt')).toBe(false);
  });

  it('wf_002_blocks_cross_origin_and_invalid_urls', () => {
    expect(allowed(origin, 'GET', 'https://example.com/script.js')).toBe(false);
    expect(allowed(origin, 'GET', 'http://127.0.0.1:9999/other')).toBe(false);
    expect(allowed(origin, 'GET', 'not-a-url')).toBe(false);
    expect(allowed('null', 'GET', 'about:blank')).toBe(false);
  });
});

const browserPath = findBrowser(process.env, process.platform, existsSync);

describe.skipIf(!browserPath)('wf_002_launchChrome_live', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/data') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><body><div id="msg">hello</div></body></html>');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      baseUrl = `http://127.0.0.1:${addr.port}`;
    }
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('wf_002_evaluates_on_local_page_and_cleans_profile_on_close', async () => {
    const beforeDirs = new Set(readdirSync(tmpdir()).filter((d) => d.startsWith('bitten-chrome-')));
    const chrome = await launchChrome(browserPath as string);
    const createdDirs = readdirSync(tmpdir()).filter((d) => d.startsWith('bitten-chrome-') && !beforeDirs.has(d));

    try {
      const page = await chrome.openPage(`${baseUrl}/`);
      const text = await page.evaluate<string>(
        'new Promise((ok) => { const t = setInterval(() => { const e = document.getElementById("msg"); if (e) { clearInterval(t); ok(e.textContent); } }, 20); })',
        5_000,
      );
      expect(text).toBe('hello');

      const fetched = await page.evaluate<{ ok: boolean }>('fetch("/data").then((r) => r.json())', 5_000);
      expect(fetched).toEqual({ ok: true });

      await expect(page.evaluate('(() => { throw new Error("boom\\nsecond"); })()', 5_000)).rejects.toThrow(
        'Error: boom',
      );

      await page.close();
      expect(page.closed).toBe(true);
    } finally {
      await chrome.close();
      // 두 번 호출해도 안전해야 한다.
      await chrome.close();
    }

    expect(chrome.closed).toBe(true);
    for (const dir of createdDirs) {
      expect(existsSync(join(tmpdir(), dir))).toBe(false);
    }
  }, 30_000);

  it('wf_002_rejects_pending_evaluate_when_chrome_closes', async () => {
    const chrome = await launchChrome(browserPath as string);
    const page = await chrome.openPage(`${baseUrl}/`);
    const assertion = expect(page.evaluate('new Promise(() => {})', 15_000)).rejects.toThrow();

    await chrome.close();
    await assertion;
    expect(page.closed).toBe(true);
  }, 30_000);
});
