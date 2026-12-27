// Small declarations of the public arm64 Objective-C interfaces used in main.m.
// Linux link check only. Apple builds always use the SDK headers instead.
#define nil ((id)0)
typedef long NSInteger, WKNavigationActionPolicy;
typedef unsigned long NSUInteger;
typedef struct { double x,y; } CGPoint;
typedef struct { double width,height; } CGSize;
typedef struct { CGPoint origin; CGSize size; } CGRect;
enum { NSUTF8StringEncoding=4, WKNavigationActionPolicyCancel=0, WKNavigationActionPolicyAllow=1,
       WKNavigationTypeLinkActivated=0, UIScrollViewContentInsetAdjustmentNever=2 };
@protocol WKScriptMessageHandlerWithReply @end
@protocol NSURLSessionTaskDelegate @end
@protocol WKNavigationDelegate @end
@protocol UIWindowSceneDelegate @end
@protocol UIApplicationDelegate @end
@class NSString, NSData, NSError, NSURLSessionTask, UISceneSession, UISceneConnectionOptions;
__attribute__((objc_root_class)) @interface NSObject { Class isa; }
+ (instancetype)alloc;
+ (instancetype)new;
+ (Class)class;
- (_Bool)isEqual:(id)obj;
- (_Bool)isKindOfClass:(Class)cls;
@end
@interface NSDictionary : NSObject
+ (instancetype)dictionary;
@end
@interface NSString : NSObject
@property(readonly) NSUInteger length;
- (instancetype)initWithData:(NSData *)data encoding:(NSUInteger)encoding;
- (NSString *)stringByAppendingString:(NSString *)s;
@end
@interface NSData : NSObject
@property(readonly) NSUInteger length;
@end
@interface NSURL : NSObject
+ (instancetype)URLWithString:(NSString *)s;
@property(readonly) NSString *scheme,*host,*user,*password;
@property(readonly) NSURL *URLByDeletingLastPathComponent;
@end
@interface NSBundle : NSObject
+ (instancetype)mainBundle;
- (NSURL *)URLForResource:(NSString *)name withExtension:(NSString *)ext subdirectory:(NSString *)path;
@end
@interface NSURLRequest : NSObject
@property(readonly) NSURL *URL;
@property(readonly) NSString *HTTPMethod;
@end
@interface NSMutableURLRequest : NSURLRequest
+ (instancetype)requestWithURL:(NSURL *)url;
- (void)setValue:(NSString *)value forHTTPHeaderField:(NSString *)field;
@property double timeoutInterval;
@end
@interface NSURLResponse : NSObject
@property(readonly) NSString *MIMEType;
@end
@interface NSHTTPURLResponse : NSURLResponse
@property(readonly) NSInteger statusCode;
@end
@interface NSOperationQueue : NSObject
+ (instancetype)mainQueue;
@end
@interface NSURLSessionTask : NSObject
- (void)resume;
@end
@interface NSURLSessionConfiguration : NSObject
+ (instancetype)ephemeralSessionConfiguration;
@property(strong) id HTTPCookieStorage,URLCredentialStorage,URLCache;
@end
@interface NSURLSession : NSObject
+ (instancetype)sessionWithConfiguration:(NSURLSessionConfiguration *)c delegate:(id)d delegateQueue:(NSOperationQueue *)q;
- (NSURLSessionTask *)dataTaskWithRequest:(NSURLRequest *)req completionHandler:(void (^)(NSData *,NSURLResponse *,NSError *))block;
- (void)finishTasksAndInvalidate;
@end
@interface UIApplication : NSObject
+ (instancetype)sharedApplication;
- (void)openURL:(NSURL *)url options:(NSDictionary *)options completionHandler:(void (^)(_Bool))done;
@end
int UIApplicationMain(int,char **,NSString *,NSString *);
@interface UIResponder : NSObject @end
@interface UIScene : UIResponder @end
@interface UIWindowScene : UIScene @end
@interface UILayoutGuide : NSObject
@property(readonly) CGRect layoutFrame;
@end
@interface UIColor : NSObject
+ (instancetype)whiteColor;
@end
@interface UIView : UIResponder
@property CGRect frame,bounds;
@property(strong) UIColor *backgroundColor;
@property(readonly) UILayoutGuide *safeAreaLayoutGuide;
- (void)addSubview:(UIView *)v;
@end
@interface UIViewController : UIResponder
@property(readonly) UIView *view;
- (void)viewDidLoad;
- (void)viewDidLayoutSubviews;
@end
@interface UIWindow : UIView
- (instancetype)initWithWindowScene:(UIWindowScene *)scene;
@property(strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
@interface UIScrollView : UIView
@property NSInteger contentInsetAdjustmentBehavior;
@end
@interface WKContentWorld : NSObject
+ (instancetype)pageWorld;
@end
@interface WKUserContentController : NSObject
- (void)addScriptMessageHandlerWithReply:(id)handler contentWorld:(WKContentWorld *)world name:(NSString *)name;
@end
@interface WKWebViewConfiguration : NSObject
@property(readonly) WKUserContentController *userContentController;
@end
@interface WKWebView : UIView
- (instancetype)initWithFrame:(CGRect)frame configuration:(WKWebViewConfiguration *)cfg;
@property(weak) id navigationDelegate;
@property(readonly) NSURL *URL;
@property(readonly) UIScrollView *scrollView;
- (id)loadFileURL:(NSURL *)file allowingReadAccessToURL:(NSURL *)dir;
@end
@interface WKFrameInfo : NSObject
@property(readonly) _Bool isMainFrame;
@end
@interface WKScriptMessage : NSObject
@property(readonly) id body;
@property(readonly) WKFrameInfo *frameInfo;
@property(readonly) WKWebView *webView;
@end
@interface WKNavigationAction : NSObject
@property(readonly) WKFrameInfo *sourceFrame,*targetFrame;
@property(readonly) NSURLRequest *request;
@property(readonly) NSInteger navigationType;
@end
