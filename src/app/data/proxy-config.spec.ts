import { describe, expect, it } from 'vitest';
import proxyConfig from '../../../proxy.conf.json';

describe('development API proxy', () => {
  it('uses the live API without disabling certificate validation', () => {
    expect(proxyConfig['/api']).toMatchObject({
      target: 'https://unusualanimals.duckdns.org',
      secure: true,
      changeOrigin: true,
    });
  });
});