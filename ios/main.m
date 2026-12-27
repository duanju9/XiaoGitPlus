#if __has_include(<UIKit/UIKit.h>)
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#else
#import "interfaces.h"
#endif

static NSURL *home(void) {
    return [NSBundle.mainBundle URLForResource:@"index" withExtension:@"html" subdirectory:@"web"];
}

// WebKit cannot read github.com/trending across origins. This is deliberately not
// a generic HTTP proxy: only three public GETs, no credentials, no redirects.
@interface Trend : NSObject <WKScriptMessageHandlerWithReply, NSURLSessionTaskDelegate>
@end
@implementation Trend
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
 willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
 completionHandler:(void (^)(NSURLRequest *))done { done(nil); }
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)msg
 replyHandler:(void (^)(id,NSString *))reply {
    NSString *period = msg.body;
    if (!msg.frameInfo.isMainFrame || ![msg.webView.URL isEqual:home()] ||
        ![period isKindOfClass:NSString.class] ||
        !([period isEqual:@"daily"] || [period isEqual:@"weekly"] || [period isEqual:@"monthly"])) {
        reply(nil,@"无效的热榜请求"); return;
    }
    NSURL *url = [NSURL URLWithString:[@"https://github.com/trending?since=" stringByAppendingString:period]];
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:url];
    [req setValue:@"en" forHTTPHeaderField:@"Accept-Language"];
    req.timeoutInterval = 12;
    NSURLSessionConfiguration *cfg = NSURLSessionConfiguration.ephemeralSessionConfiguration;
    cfg.HTTPCookieStorage = nil;
    cfg.URLCredentialStorage = nil;
    cfg.URLCache = nil;
    NSURLSession *client = [NSURLSession sessionWithConfiguration:cfg delegate:self delegateQueue:NSOperationQueue.mainQueue];
    [[client dataTaskWithRequest:req completionHandler:^(NSData *data,NSURLResponse *response,NSError *error) {
        NSString *result = nil;
        if (!error && [response isKindOfClass:NSHTTPURLResponse.class] &&
            ((NSHTTPURLResponse *)response).statusCode == 200 && [response.MIMEType isEqual:@"text/html"] &&
            data.length && data.length <= 3145728) {
            result = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
        }
        reply(result,result ? nil : @"GitHub 热榜暂不可用，请稍后再试");
    }] resume];
    [client finishTasksAndInvalidate];
}
@end

@interface Reader : UIViewController <WKNavigationDelegate>
@property(nonatomic,strong) WKWebView *web;
@end
@implementation Reader
- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = UIColor.whiteColor;
    WKWebViewConfiguration *configuration = [WKWebViewConfiguration new];
    [configuration.userContentController addScriptMessageHandlerWithReply:[Trend new]
        contentWorld:WKContentWorld.pageWorld name:@"trend"];
    self.web = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:configuration];
    self.web.navigationDelegate = self;
    self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    [self.view addSubview:self.web];
    [self loadHome];
}
- (void)loadHome {
    NSURL *page = home();
    [self.web loadFileURL:page allowingReadAccessToURL:page.URLByDeletingLastPathComponent];
}
- (void)viewDidLayoutSubviews {
    [super viewDidLayoutSubviews];
    self.web.frame = self.view.safeAreaLayoutGuide.layoutFrame;
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)view { [self loadHome]; }
- (void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action
 decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    NSURL *url = action.request.URL;
    if (action.targetFrame.isMainFrame && [url isEqual:home()]) {
        decide(WKNavigationActionPolicyAllow); return;
    }
    decide(WKNavigationActionPolicyCancel);
    if (action.navigationType == WKNavigationTypeLinkActivated && action.sourceFrame.isMainFrame &&
        [view.URL isEqual:home()] && [url.scheme isEqual:@"https"] && url.host.length &&
        !url.user && !url.password && [action.request.HTTPMethod isEqual:@"GET"]) {
        [UIApplication.sharedApplication openURL:url options:[NSDictionary dictionary] completionHandler:nil];
    }
}
@end

@interface Scene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@end
@implementation Scene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [Reader new];
    [self.window makeKeyAndVisible];
}
@end

@interface App : UIResponder <UIApplicationDelegate>
@end
@implementation App
@end
int main(int argc,char **argv) {
    @autoreleasepool { return UIApplicationMain(argc,argv,nil,@"App"); }
}
