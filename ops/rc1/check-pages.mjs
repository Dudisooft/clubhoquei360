import fs from 'node:fs';
import path from 'node:path';

const directory = 'work/site';
const files = fs.readdirSync(directory);
for (const name of files) {
  if (name === '.nojekyll') continue;
  if (!/\.(html|js|css|png)$/.test(name)) throw Error('Unexpected artifact file: ' + name);
  if (!/\.(html|js|css)$/.test(name)) continue;
  const source = fs.readFileSync(path.join(directory, name), 'utf8');
  if (/(?:sb_secret_[\w-]+|-----BEGIN [^-]+PRIVATE KEY-----|postgres(?:ql)?:\/\/[^\s'"]+:[^\s'"]+@)/.test(source)) {
    throw Error('Potential private credential in ' + name);
  }
  for (const [jwt] of source.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)) {
    const {role} = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url'));
    if (role !== 'anon') throw Error('Unexpected embedded JWT in ' + name);
  }
}
const client = fs.readFileSync(path.join(directory, 'app-client.js'), 'utf8');
if (!client.includes('https://oevprbchlhyglhvopnvy.supabase.co') || !/sb_publishable_[\w-]+/.test(client)) {
  throw Error('Unexpected Pages client configuration');
}
console.log('Pages artifact checked: ' + files.length + ' files; publishable client credentials only.');
