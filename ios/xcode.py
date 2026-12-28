"""Turn a completed iOS stage into a standalone Xcode source project for device signing."""
import sys, plistlib, zipfile
from pathlib import Path

build=Path(sys.argv[1]); app=build/'Payload/XiaoGitPlus.app'; root='XiaoGitPlus/'
assert app.is_dir() and (app/'web/index.html').exists()
objects=[]
def entry(body):
    key=f'{len(objects)+1:024X}'
    objects.append(f'\t\t{key} = {{ {body} }};')
    return key

def file(name,kind,tree='"<group>"'):
    return entry(f'isa = PBXFileReference; lastKnownFileType = {kind}; path = "{name}"; sourceTree = {tree};')
def phase(name,refs):
    files=[entry('isa = PBXBuildFile; fileRef = '+r+';') for r in refs]
    return entry(f'isa = PBX{name}BuildPhase; buildActionMask = 2147483647; files = ('+', '.join(files)+'); runOnlyForDeploymentPostprocessing = 0;')
def configs(settings):
    nodes=[]
    for name in ['Debug','Release']:
        optimization='0' if name=='Debug' else 's'
        nodes.append(entry('isa = XCBuildConfiguration; name = '+name+'; buildSettings = { GCC_OPTIMIZATION_LEVEL = '+optimization+'; '+settings+' };'))
    return entry('isa = XCConfigurationList; buildConfigurations = ('+', '.join(nodes)+'); defaultConfigurationName = Release; defaultConfigurationIsVisible = 0;')
main=file('main.m','sourcecode.c.objc');info=file('Info.plist','text.plist.xml');resources=[file('web','folder')]+[file(i.name,'image.png') for i in sorted(app.glob('*.png'))]
frameworks=[file('System/Library/Frameworks/'+n+'.framework','wrapper.framework','SDKROOT') for n in ['Foundation','WebKit','UIKit']]
product=file('XiaoGitPlus.app','wrapper.application','BUILT_PRODUCTS_DIR')
products=entry('isa = PBXGroup; children = ('+product+',); name = Products; sourceTree = "<group>";')
group=entry('isa = PBXGroup; children = ('+', '.join([main,info,*resources,*frameworks,products])+'); sourceTree = "<group>";')
phases=[phase('Sources',[main]),phase('Frameworks',frameworks),phase('Resources',resources)]
target_settings=configs('CODE_SIGN_STYLE = Automatic; GENERATE_INFOPLIST_FILE = NO; INFOPLIST_FILE = Info.plist; PRODUCT_BUNDLE_IDENTIFIER = io.github.duanju9.XiaoGitPlus; PRODUCT_NAME = XiaoGitPlus; TARGETED_DEVICE_FAMILY = "1,2"; SUPPORTS_MACCATALYST = NO;')
target=entry('isa = PBXNativeTarget; buildConfigurationList = '+target_settings+'; buildPhases = ('+', '.join(phases)+'); buildRules = (); dependencies = (); name = XiaoGitPlus; productName = XiaoGitPlus; productReference = '+product+'; productType = "com.apple.product-type.application";')
project_settings=configs('CLANG_ENABLE_MODULES = YES; CLANG_ENABLE_OBJC_ARC = YES; IPHONEOS_DEPLOYMENT_TARGET = 16.4; SDKROOT = iphoneos;')
project=entry('isa = PBXProject; buildConfigurationList = '+project_settings+'; compatibilityVersion = "Xcode 14.0"; developmentRegion = "zh-Hans"; hasScannedForEncodings = 0; knownRegions = ("zh-Hans", en, Base); mainGroup = '+group+'; productRefGroup = '+products+'; projectDirPath = ""; projectRoot = ""; targets = ('+target+',);')
contents='// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 56;\n\tobjects = {\n'+'\n'.join(objects)+'\n\t};\n\trootObject = '+project+';\n}\n'
meta=plistlib.loads((app/'Info.plist').read_bytes());meta['CFBundleIdentifier']='$(PRODUCT_BUNDLE_IDENTIFIER)'
for k in ['UIDeviceFamily','CFBundleSupportedPlatforms','MinimumOSVersion']:meta.pop(k,None)
output=build/f"XiaoGitPlus-{meta['CFBundleShortVersionString']}-Xcode.zip"
with zipfile.ZipFile(output,'x',compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr(root+'XiaoGitPlus.xcodeproj/project.pbxproj',contents)
    z.writestr(root+'Info.plist',plistlib.dumps(meta))
    z.write('ios/main.m',root+'main.m');z.write('ios/README.md',root+'README.md')
    for p in sorted(app.rglob('*')):
        if p.is_file() and p.name not in ('Info.plist','XiaoGitPlus'):z.write(p,root+str(p.relative_to(app)))
with zipfile.ZipFile(output) as z:
    assert z.testzip() is None and root+'web/index.html' in z.namelist()
    assert root+'XiaoGitPlus' not in z.namelist()
print(output)
