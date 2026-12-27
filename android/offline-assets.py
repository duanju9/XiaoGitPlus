"""Stage pinned CPU-only translation assets. No network downloads at app runtime."""
from pathlib import Path
import hashlib, io, sys, tarfile, urllib.request

out = Path(sys.argv[1])
cache = Path('.android-build/engine')
cache.mkdir(exist_ok=True, parents=True)
cdn = 'https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/'
model = {
    'model.enzh.intgemm.alphas.bin': ('a7ff7d5e-e67e-406c-a34b-a7edea35b10e.bin', '4e5accc141373565ddc8fa1565bceaa8d0c3482a82cab8131c719ebcc6c2157c'),
    'lex.50.50.enzh.s2t.bin': ('da8fccc0-31df-4665-9703-96d36606e019.bin', '4a5e5827788060f1d718a8132b69440929387514a045796e9b77f935db68c055'),
    'srcvocab.enzh.spm': ('ea98c52c-58dc-45d5-af23-38f2b029d020.spm', 'bd9b65504acc6d9726dd281f7defc2adb7c2c22d0688fe2f84697de25197c8c5'),
    'trgvocab.enzh.spm': ('bddbda68-d4d2-4317-a0a1-119caa47525e.spm', 'aded6993c36e440284d11cec3f6b8aef9c0e43188a772d80be342a713adf223d'),
}

def fetch(name, url, checksum, algorithm='sha256'):
    dest = cache / name
    if dest.exists():
        data = dest.read_bytes()
    else:
        with urllib.request.urlopen(url, timeout=120) as response:
            data = response.read(55_000_000)
    if hashlib.new(algorithm, data).digest() != checksum:
        raise ValueError(f'Checksum mismatch: {name}')
    if not dest.exists():
        dest.write_bytes(data)
    return data

for filename, (remote, sha) in model.items():
    (out / filename).write_bytes(fetch(filename, cdn + remote, bytes.fromhex(sha)))

import base64
package = fetch('bergamot-0.4.9.tgz',
    'https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz',
    base64.b64decode('bNuuCwM/JnsIYQCKXcYKFT4Qc5vLMoB8Nbvz8ReIgs7xzebK8Sa+R8iEK8mLvNBe/WaZ6zrPaUQilLsRT/ea8Q=='), 'sha512')
with tarfile.open(fileobj=io.BytesIO(package), mode='r:gz') as archive:
    for filename in ('translator-worker.js', 'bergamot-translator-worker.js', 'bergamot-translator-worker.wasm'):
        (out / filename).write_bytes(archive.extractfile('package/worker/' + filename).read())

(out / 'MPL-2.0.txt').write_bytes(fetch('MPL-2.0.txt',
    'https://raw.githubusercontent.com/mozilla/firefox-translations-models/main/LICENSE',
    bytes.fromhex('1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5')))
(out / 'translation-notice.txt').write_text(
    'Bergamot Translator 0.4.9 and Firefox Translations en → zh-Hans 2.2 (unmodified), MPL-2.0.\n'
    'License: MPL-2.0.txt (https://www.mozilla.org/MPL/2.0/). Source and original files:\n'
    'https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98\n'
    'https://github.com/mozilla/firefox-translations-models\n' +
    ''.join(f'{name}: {cdn}{remote}\n' for name, (remote, _) in model.items()), encoding='utf-8')
