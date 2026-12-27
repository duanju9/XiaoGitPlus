"""Build and check a local milestone. Never install, publish, or generate an identity."""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

def run(*args, **options):
    print('+', *args, flush=True)
    subprocess.run(args, check=True, **options)

def output(*args):
    return subprocess.check_output(args, text=True)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def check(ok, message):
    if not ok:
        raise RuntimeError(message)

def logged(log,*args):
    print('+',*args,flush=True)
    with log.open('a',encoding='utf-8') as dest, subprocess.Popen(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True) as p:
        for line in p.stdout:
            dest.write(line); print(line,end='',flush=True)
        if p.wait(): raise subprocess.CalledProcessError(p.returncode,args)

def platforms(build):
    # Never run the single-page generator in the source checkout: it writes
    # distribution copies and regenerates a web-only notice.
    web=Path(tempfile.mkdtemp(prefix='web.',dir='.android-build'))
    (web/'dsh').mkdir(); (web/'workbuddy/skills/xiaogit').mkdir(parents=True)
    for name in ('LICENSE','build.mjs','github.mjs'): shutil.copyfile(name,web/name)
    shutil.copytree('public',web/'public')
    (web/'node_modules').symlink_to(Path('node_modules').resolve(),target_is_directory=True)
    run('node','build.mjs',cwd=web)
    check((web/'docs/index.html').read_bytes()==(web/'workbuddy/skills/xiaogit/xiaogit.html').read_bytes(),'Web copies differ')
    pc=Path(output(sys.executable,'-B','desktop/build.py','--stage-only').strip()).resolve().relative_to(Path.cwd())
    apple=output(sys.executable,'-B','ios/build.py')
    print(apple,flush=True)
    ios=Path(apple.splitlines()[0]).resolve().relative_to(Path.cwd())
    check(ios.parent==Path('.ios-build') and pc.parent==Path('.desktop-build'),'Unexpected native paths')
    log=build/'platforms.log'
    logged(log,'node','android/cross-platform.mjs',build,web,pc,ios)
    os.environ['CHROMIUM']='1'
    logged(log,'node','ios/test.mjs',ios)
    return {'web':str(web),'desktop_stage':str(pc),'ios_unsigned':str(ios),'smoke':'Chromium',
            'web_sha256':digest(web/'docs/index.html'),'log_sha256':digest(log)}

def capture(build, modules):
    # Only the registered source/test files of this stage, not future modules,
    # build outputs, dependencies, local fixtures, or private signing files.
    tracked=output('git','diff','HEAD','--name-only').splitlines()
    allowed=set('NOTICE.md android/AndroidManifest.xml android/MainActivity.java android/README.md android/answers-test.mjs android/build.sh android/mobile.js android/recommend-test.mjs android/sync-test.mjs android/test.mjs build.mjs desktop/build.py desktop/main.cjs ios/stage.py ios/test.mjs public/app.js public/index.html public/reader.js public/research.js server.mjs'.split())
    check(set(tracked)<=allowed, 'Review changed files before creating a milestone: '+str(set(tracked)-allowed))
    extra='android/BackupFile.java android/tests/BackupFileTest.java android/offline-regression.sh android/milestone.py android/suite-fixture.mjs'.split()
    for name in 'bookshelf favorites inbox releases'.split():
        extra.append('public/'+name+'.js')
    extra.extend(['public/favorites.css','public/bookshelf.css'])
    for name in 'bookshelf favorites-store favorites inbox readme-path releases'.split():
        extra.append('android/'+name+'-test.mjs')
    for name in modules:
        extra.append('public/'+name)
        if name.endswith('.js'): extra.append('android/'+name[:-3]+'-test.mjs')
    for name in ['android/journey-test.mjs','android/cross-platform.mjs','android/upgrade-test.mjs','android/CHANGELOG-local.md']:
        if Path(name).is_file(): extra.append(name)
    unexpected=set(output('git','ls-files','--others','--exclude-standard').splitlines())^set(extra)
    check(not unexpected,'Review files before packaging: '+str(unexpected))
    patch=subprocess.check_output(['git','diff','--binary','--no-ext-diff','HEAD','--',*tracked])
    for name in sorted(extra):
        check(Path(name).is_file() and not Path(name).is_symlink(),name)
        p=subprocess.run(['git','diff','--no-index','--binary','--no-ext-diff','--','/dev/null',name],stdout=subprocess.PIPE)
        check(p.returncode==1 and p.stdout.startswith(b'diff --git '),name)
        patch+=p.stdout
    run('git','apply','--check','--cached','--whitespace=error','-',input=patch)
    return patch

def main():
    p=argparse.ArgumentParser()
    p.add_argument('tests',nargs='*',help='offline checks only, without -test.mjs')
    p.add_argument('--all',action='store_true',help='run the complete regression')
    p.add_argument('--platforms',action='store_true',help='also stage Web, Windows and unsigned iOS, run Chromium exchange tests')
    args=p.parse_args()
    os.umask(0o077)
    identity=Path(os.getenv('XGIT_SIGN_DIR',Path.home()/'.local/share/xiaogit-signing'))
    for part in ('app.p12','password'):
        check((identity/part).is_file() and (identity/part).stat().st_size>0, 'Original signing identity missing')
    cert='e121d71c37b2de586b806521fc4cdbb27a2309b6c3e46e2fedd10fc23ea05f39'
    manifest=ET.parse('android/AndroidManifest.xml').getroot()
    ns='{http://schemas.android.com/apk/res/android}'
    version,code=(manifest.attrib[ns+name] for name in ['versionName','versionCode'])
    modules=re.findall(r'(?:href|src)="/([a-z]+\.(?:css|js))" data-suite',Path('public/index.html').read_text())
    run('git','diff','--check'); run('git','diff','--cached','--quiet')
    for name in ['app.js',*modules]:
        if name.endswith('.js'): subprocess.run(['node','--check','public/'+name],check=True)
    result=output('bash','android/build.sh')
    apk=Path(result.split('Signed APK: ')[-1].strip()); build=apk.parent
    print('APK:',apk,flush=True)
    check(apk.name=='XiaoGit-'+version+'.apk' and build.parent==Path('.android-build'),'Unexpected APK')
    info=output('apksigner','verify','--verbose','--print-certs',apk)
    check(re.findall(r'certificate SHA-256 digest: (\w+)',info)==[cert] and 'v2 scheme (APK Signature Scheme v2): true' in info and 'v3 scheme (APK Signature Scheme v3): true' in info,'Incorrect signing identity or scheme')
    details=output('aapt2','dump','badging',apk)
    check(f"name='local.xiaogit.reader' versionCode='{code}' versionName='{version}'" in details, 'Version or package mismatch')
    check(re.findall(r"uses-permission[^:]*: name='([^']+)'",details)==['android.permission.INTERNET'], 'Review permissions')
    run('zipalign','-c','4',apk)
    with zipfile.ZipFile(apk) as z:
        names=z.namelist();check(len(names)==len(set(names)) and z.testzip() is None,'Invalid ZIP')
        check(z.read('classes.dex')==(build/'dex/classes.dex').read_bytes(),'DEX mismatch')
        for n in names:
            if n.startswith('assets/'): check(z.read(n)==(build/n).read_bytes(),n)
        html=z.read('assets/index.html').decode()
        check(f'name="xgit-android" content="{version}"' in html,'Wrong app channel')
        for n in re.findall(r'(?:href|src)="/([\w.-]+\.(?:css|js))"',html):check('assets/'+n in names,n)
        for n in [*modules,'app.js','reader.js','releases.js','inbox.js','favorites.js','bookshelf.js']:
            check(z.read('assets/'+n)==Path('public',n).read_bytes(),n)
    patch=capture(build,modules)
    if args.all: logged(build/'offline.log','bash','android/offline-regression.sh',build)
    for name in args.tests:
        check(name in 'backup discovery recommend reports trials briefing inbox appearance knowledge transfer assistant journey favorites sync answers bookshelf'.split(),'offline allowlist')
        run('node','android/'+name+'-test.mjs',build)
    targets=platforms(build) if args.platforms else None
    check(patch==capture(build,modules),'Source changed during testing; rebuild')
    with (build/'source.patch').open('xb') as f: f.write(patch)
    receipt={'version':version,'code':int(code),'base':output('git','rev-parse','HEAD').strip(),'apk':str(apk),'bytes':apk.stat().st_size,
             'sha256':digest(apk),'certificate':cert,'patch':digest(build/'source.patch'),'modules':modules,'full':args.all,'tests':args.tests}
    if args.all: receipt['log_sha256']=digest(build/'offline.log')
    if args.all and os.environ.get('XG_UPGRADE_STAGES'): receipt['upgrade_stages']=os.environ['XG_UPGRADE_STAGES'].split(':')
    if targets: receipt['platforms']=targets
    with (build/'verified.json').open('x') as f: json.dump(receipt,f,indent=2)
    print('PASS:',json.dumps(receipt))

if __name__=='__main__': main()
