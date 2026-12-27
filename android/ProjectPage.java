package local.xiaogit.reader;

import android.app.Activity;
import android.app.Dialog;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.ByteArrayInputStream;
import java.util.function.BiConsumer;

/** Unprivileged project site. Never load remote pages in the local app's bridged WebView. */
final class ProjectPage extends Dialog {
    private final Activity owner;
    private final String start, initialMode;
    private final BiConsumer<String,String> translate;
    private SiteTranslation reader;
    private WebView site;
    private TextView domain;
    private ProgressBar loading;
    private Button reload;
    private String current;

    private ProjectPage(Activity owner,String url,String mode,BiConsumer<String,String> translate){
        super(owner,android.R.style.Theme_Material_Light_NoActionBar);
        this.owner=owner;this.start=url;this.initialMode=mode;this.translate=translate;
    }
    static ProjectPage open(Activity parent, Uri uri,String mode,BiConsumer<String,String> translate,Runnable close) {
        String address=uri.toString();
        if(ProjectUrl.host(address)==null){
            Toast.makeText(parent,"仅支持公开的 HTTPS 网页",Toast.LENGTH_SHORT).show();return null;
        }
        if(ProjectUrl.browserOnly(address)){confirm(parent,address);return null;}
        ProjectPage page=new ProjectPage(parent,address,mode,translate);
        page.setOnDismissListener(d->close.run());
        page.show();
        return page;
    }
    private static void browser(Activity parent,String url){
        if(ProjectUrl.host(url)==null)return;
        try{parent.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE));}
        catch(RuntimeException e){Toast.makeText(parent,"未找到可用的浏览器",Toast.LENGTH_SHORT).show();}
    }
    private static void confirm(Activity parent,String url){
        String host=ProjectUrl.host(url);
        if(host==null||parent.isFinishing()||parent.isDestroyed())return;
        new AlertDialog.Builder(parent).setTitle("在浏览器中继续？")
            .setMessage(host+"\n账号操作、附件或下载需要使用浏览器。请先核对来源。")
            .setNegativeButton("取消",null).setPositiveButton("打开浏览器",(d,w)->browser(parent,url)).show();
    }
    private Button button(String label,Runnable action){
        Button b=new Button(owner);b.setText(label);b.setTextSize(13);b.setMinWidth(0);b.setMinimumWidth(0);
        int p=Math.round(6*owner.getResources().getDisplayMetrics().density);b.setPadding(p,0,p,0);
        b.setOnClickListener(v->action.run());return b;
    }
    private void showHost(String url){
        String host=ProjectUrl.host(url);
        if(host==null)return;
        current=url;domain.setText(host);
    }
    private void loadFailed(WebView v,WebResourceRequest r,int status){
        if(site!=v||!r.isForMainFrame()||!"GET".equals(r.getMethod()))return;
        String failed=r.getUrl().toString();
        if(ProjectUrl.browserOnly(failed)||(!failed.equals(current)&&!failed.equals(v.getUrl())))return;
        reader.reset();reload.setText(ProjectUrl.loadError(status)+" · 点此重试");
        reload.setVisibility(View.VISIBLE);
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        LinearLayout root=new LinearLayout(owner);root.setOrientation(LinearLayout.VERTICAL);
        LinearLayout bar=new LinearLayout(owner);bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(button("返回",this::onBackPressed));
        domain=new TextView(owner);domain.setSingleLine();domain.setEllipsize(TextUtils.TruncateAt.START);
        domain.setTextDirection(View.TEXT_DIRECTION_LTR);domain.setTextColor(0xff1e3456);domain.setTextSize(14);
        domain.setOnClickListener(v->new AlertDialog.Builder(owner).setTitle("外部网站 · 请核对域名")
            .setMessage(current).setPositiveButton("知道了",null).show());
        bar.addView(domain,new LinearLayout.LayoutParams(0,-2,1));
        Button mode=button("",()->reader.switchMode());bar.addView(mode);
        bar.addView(button("浏览器",()->browser(owner,current)));bar.addView(button("关闭",this::dismiss));
        root.addView(bar,-1,-2);loading=new ProgressBar(owner,null,android.R.attr.progressBarStyleHorizontal);
        root.addView(loading,-1,Math.round(3*owner.getResources().getDisplayMetrics().density));
        reload=button("",()->{if(site!=null&&!ProjectUrl.browserOnly(current))site.loadUrl(current);});
        reload.setVisibility(View.GONE);root.addView(reload,-1,-2);
        Button retry=button("离线翻译失败 · 点此重试",()->reader.retry());root.addView(retry,-1,-2);
        site=new WebView(owner);site.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        reader=new SiteTranslation(site,mode,retry,initialMode,translate);
        WebSettings s=site.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setGeolocationEnabled(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSafeBrowsingEnabled(true);
        s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(site,false);
        site.setDownloadListener((link,agent,disposition,type,size)->confirm(owner,link));
        site.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int n){loading.setProgress(n);loading.setVisibility(n==100?View.INVISIBLE:View.VISIBLE);}
        });
        site.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                String link=r.getUrl().toString();
                if(ProjectUrl.host(link)==null)return true;
                if(!r.isForMainFrame())return false;
                if(ProjectUrl.browserOnly(link)){if(r.hasGesture())confirm(owner,link);return true;}
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(ProjectUrl.host(r.getUrl().toString())!=null)return null;
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView v,String link,Bitmap icon){
                reader.reset();reload.setVisibility(View.GONE);
                if(ProjectUrl.browserOnly(link)){v.stopLoading();dismiss();return;}
                showHost(link);
            }
            @Override public void onPageFinished(WebView v,String link){
                if(site==v && reload.getVisibility()==View.GONE && link!=null && link.equals(v.getUrl()))reader.ready();
            }
            @Override public void doUpdateVisitedHistory(WebView v,String link,boolean reload){showHost(link);}
            @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){
                loadFailed(v,r,0);
            }
            @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse response){
                loadFailed(v,r,response.getStatusCode());
            }
        });
        root.addView(site,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);showHost(start);site.loadUrl(start);
    }
    void acceptTranslation(String id,String text){if(site!=null)reader.accept(id,text);}
    @Override public void onBackPressed(){if(site!=null&&site.canGoBack())site.goBack();else dismiss();}
    @Override public void dismiss(){
        if(site!=null){reader.reset();WebView old=site;site=null;old.stopLoading();((ViewGroup)old.getParent()).removeView(old);old.destroy();}
        super.dismiss();
    }
}
