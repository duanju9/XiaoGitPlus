"""From the repository root after npm ci: python3 ios/build.py"""
import os, sys, tempfile, subprocess, shutil, plistlib, zipfile, hashlib, json
from pathlib import Path
from stage import stage

# Import libraries only describe symbol ownership to LLD; nothing here is shipped
# in the app. On macOS, compile against the Apple SDK with Apple's own linker.
def link(out,exe):
    if sys.platform=='darwin':
        subprocess.run(['xcrun','--sdk','iphoneos','clang','-arch','arm64','-miphoneos-version-min=16.4','-Os','-fobjc-arc','-fblocks','ios/main.m','-framework','UIKit','-framework','WebKit','-framework','Foundation','-o',exe],check=True);return
    def tool(name):return os.environ.get(name.replace('.','_').upper(),name)
    obj=out/'reader.o'
    subprocess.run([tool('clang'),'-target','arm64-apple-ios16.4','-Os','-fobjc-arc','-fblocks','-Werror','-c','ios/main.m','-o',obj],check=True)
    libraries=[]
    def stub(name,classes='',symbols='',install=None):
        path=out/(name+'.tbd');libraries.append(path)
        ident=install or '/System/Library/Frameworks/'+name+'.framework/'+name
        exports=''
        if classes:exports+='    objc-classes: [ '+', '.join(classes.split())+' ]\n'
        if symbols:exports+='    symbols: [ '+', '.join(symbols.split())+' ]\n'
        path.write_text('--- !tapi-tbd\ntbd-version: 4\ntargets: [ arm64-ios ]\ninstall-name: '+ident+'\nexports:\n  - targets: [ arm64-ios ]\n'+exports+'...\n')
    stub('System',symbols='dyld_stub_binder __NSConcreteStackBlock __Block_object_assign __Block_object_dispose ___stack_chk_guard ___stack_chk_fail _memcpy _memset',install='/usr/lib/libSystem.B.dylib')
    stub('objc','NSObject','__objc_empty_cache _objc_alloc _objc_alloc_init _objc_autoreleasePoolPop _objc_autoreleasePoolPush _objc_msgSend _objc_msgSendSuper2 _objc_release _objc_retain _objc_retainBlock _objc_retainAutoreleasedReturnValue _objc_storeStrong _objc_unsafeClaimAutoreleasedReturnValue',install='/usr/lib/libobjc.A.dylib')
    stub('CoreFoundation',symbols='___CFConstantStringClassReference')
    stub('Foundation','NSBundle NSDictionary NSHTTPURLResponse NSMutableURLRequest NSOperationQueue NSString NSURL NSURLSession NSURLSessionConfiguration')
    stub('UIKit','UIApplication UIColor UIResponder UIViewController UIWindow','_UIApplicationMain')
    stub('WebKit','WKContentWorld WKWebView WKWebViewConfiguration')
    subprocess.run([tool('ld64.lld'),'-arch','arm64','-platform_version','ios','16.4','16.4','-pie','-no_adhoc_codesign','-o',exe,obj,*libraries],check=True)

version=json.loads(Path('package.json').read_text(encoding='utf-8'))['version']
icons=lambda names: {'CFBundlePrimaryIcon':{'CFBundleIconFiles':names}}
orientations=['UIInterfaceOrientationPortrait','UIInterfaceOrientationLandscapeLeft','UIInterfaceOrientationLandscapeRight']
manifest=dict(CFBundleName='XiaoGitPlus',CFBundleDisplayName='小Git书',CFBundleExecutable='XiaoGitPlus',
    CFBundleIdentifier='io.github.duanju9.XiaoGitPlus',CFBundleDevelopmentRegion='zh_CN',CFBundleInfoDictionaryVersion='6.0',
    CFBundleVersion='29',CFBundleShortVersionString=version,CFBundlePackageType='APPL',
    CFBundleSupportedPlatforms=['iPhoneOS'],MinimumOSVersion='16.4',LSRequiresIPhoneOS=True,
    UIDeviceFamily=[1,2],UIRequiredDeviceCapabilities=['arm64'],UIUserInterfaceStyle='Light',
    UILaunchScreen={},CFBundleIcons=icons(['Icon60']),UISupportedInterfaceOrientations=orientations,
    UIApplicationSceneManifest={'UIApplicationSupportsMultipleScenes':False,'UISceneConfigurations':{'UIWindowSceneSessionRoleApplication':[
        {'UISceneConfigurationName':'Reader','UISceneDelegateClassName':'Scene','UISceneClassName':'UIWindowScene'}]}})
manifest['CFBundleIcons~ipad']=icons(['Icon76','Icon83.5']);manifest['UISupportedInterfaceOrientations~ipad']=orientations+['UIInterfaceOrientationPortraitUpsideDown']
Path('.ios-build').mkdir(exist_ok=True)
out=Path(tempfile.mkdtemp(prefix='build.',dir='.ios-build'))
print(out,flush=True)
app=out/'Payload/XiaoGitPlus.app';app.mkdir(parents=True)
exe=app/'XiaoGitPlus';link(out,exe);exe.chmod(0o755)
(app/'Info.plist').write_bytes(plistlib.dumps(manifest,fmt=plistlib.FMT_BINARY))
for icon in Path('ios/icons').glob('*.png'):shutil.copy(icon,app)
assets=out/'staging';assets.mkdir();stage(app/'web',assets)
for js in ('ios.js','app.js','stream.js'):subprocess.run(['node','--check',app/'web'/js],check=True)
ipa=out/f'XiaoGitPlus-{version}-iOS-unsigned.ipa'
with zipfile.ZipFile(ipa,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for path in sorted(app.rglob('*')):
        if path.is_file():z.write(path,path.relative_to(out))
with zipfile.ZipFile(ipa) as z:
    assert z.testzip() is None and z.getinfo(str(exe.relative_to(out))).external_attr>>16&0o111==0o111
    assert z.read(str(exe.relative_to(out)))[:8]==bytes.fromhex('cffaedfe0c000001')
print(ipa,ipa.stat().st_size,hashlib.sha256(ipa.read_bytes()).hexdigest())
