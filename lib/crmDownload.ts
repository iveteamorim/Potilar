import { lookup } from 'node:dns/promises';
import https from 'node:https';
import http from 'node:http';
import { checkedUrl, publicHost } from './crmXml';

export async function downloadXml(raw: string) {
  const url = checkedUrl(raw);
  const { address } = await lookup(url.hostname, { family: 4 });
  if (!publicHost(address)) throw Error('xml_url');
  // Pin the validated address. Preserve Host and TLS server name, never follow redirects.
  return new Promise<string>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const req = client.get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _options, done) => done(null, address, 4),
        signal: AbortSignal.timeout(12000),
        headers: { accept: 'application/xml,text/xml', 'user-agent': 'PotiLarImporter/2' },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy();
          reject(Error('xml_fetch'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('error', reject);
        res.on('data', (data: Buffer) => {
          size += data.length;
          if (size > 8000000) res.destroy(Error('xml_size'));
          else chunks.push(data);
        });
        res.on('end', () => {
          const bytes = Buffer.concat(chunks);
          const latin = /encoding=["'](iso-8859-1|windows-1252)["']/i.test(bytes.subarray(0, 160).toString());
          try {
            resolve(new TextDecoder(latin ? 'windows-1252' : 'utf-8', { fatal: true }).decode(bytes));
          } catch {
            reject(Error('xml_invalid'));
          }
        });
      },
    );
    req.on('error', reject);
  });
}
