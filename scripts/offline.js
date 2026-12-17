// Optional, dependency-free preview. Pages uses the original ES modules directly.
// Only the named, single-line imports and named declarations in this source tree are supported.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(path,'utf8').replaceAll('\r\n','\n');
const modules = new Map();

function pack(path) {
  const name = relative(root,path).replaceAll('\\','/');
  if (!/^src\/(?:[a-z]+\/)?[a-z-]+\.js$/.test(name)) throw Error('Unexpected module path.');
  const id = JSON.stringify(name);
  if (modules.has(id)) return id;
  const names = [];
  const source = read(path)
    .replace(/^import \{ ([\w$, ]+) \} from '([^']+)';$/gm, (_, keys, local) =>
      `const { ${keys} } = modules[${pack(resolve(dirname(path),local))}];`)
    .replace(/^export ((?:async )?function|const) ([\w$]+)/gm, (_, declaration, key) => {
      names.push(key);
      return declaration + ' ' + key;
    });
  if (/^(?:export|import)\s|<\/script/im.test(source)) throw Error('Unsupported module syntax in ' + name);
  modules.set(id, `modules[${id}] = (() => {\n${source}\nreturn { ${names.join(', ')} };\n})();`);
  return id;
}

pack(resolve(root,'src/app.js'));
const js = 'const modules = Object.create(null);\n' + [...modules.values()].join('\n');
const css = read(resolve(root,'src/styles/main.css'));
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const html = read(resolve(root,'index.html'))
  .replace("script-src 'self'", 'script-src ' + hash(js))
  .replace("style-src 'self'", 'style-src ' + hash(css))
  .replace("img-src 'self' data:", 'img-src data:')
  .replace('<link rel="stylesheet" href="./src/styles/main.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./src/app.js"></script>', () => '<script type="module">' + js + '</script>');
if (/\b(?:src|href)="\.\//.test(html)) throw Error('Unresolved local asset.');
const output = resolve(root,'dist/Editorial-Pipeline-Intelligence.html');
mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,html);
console.log('Built dist/Editorial-Pipeline-Intelligence.html');
