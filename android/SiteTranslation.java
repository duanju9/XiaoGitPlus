package local.xiaogit.reader;

import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.WebView;
import android.widget.Button;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.function.BiConsumer;

/** Native pull only. No page-callable API, and never pass an old document's results to a new one. */
final class SiteTranslation {
    private final WebView view;
    private final Button modeButton, retryButton;
    private final BiConsumer<String,String> translate;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final Runnable poll=this::pull, timeout=this::fail;
    private String mode,host,guard,script,ticket,last;
    private int version,expected,requests;
    SiteTranslation(WebView view,Button button,Button retry,String initial,BiConsumer<String,String> translate){
        this.view=view;modeButton=button;retryButton=retry;this.translate=translate;
        mode="zh".equals(initial)?"zh":"original".equals(initial)?"original":"both";
        reset();label();
    }
    private void label(){
        String name=mode.equals("both")?"双语":mode.equals("zh")?"仅中文":"原文";
        modeButton.setText(name);modeButton.setContentDescription("离线翻译，当前"+name+"，点按切换");
    }
    private void cancel(){
        version++;ticket=last=null;ui.removeCallbacksAndMessages(null);retryButton.setVisibility(View.GONE);
    }
    void reset(){cancel();host=guard=null;requests=0;}
    private boolean active(int stamp){
        return stamp==version && host!=null && host.equals(ProjectUrl.host(view.getUrl())) && !ProjectUrl.browserOnly(view.getUrl());
    }
    void ready(){
        if(host!=null||ProjectUrl.browserOnly(view.getUrl()))return;
        host=ProjectUrl.host(view.getUrl());
        if(!mode.equals("original"))install();
    }
    void switchMode(){
        mode=mode.equals("both")?"zh":mode.equals("zh")?"original":"both";
        label();cancel();
        if(!active(version))return;
        if(guard==null){if(!mode.equals("original"))install();return;}
        view.evaluateJavascript(guard+"mode('"+mode+"')",null);
        if(!mode.equals("original"))ui.postDelayed(poll,100);
    }
    void retry(){cancel();requests=0;if(active(version))install();}
    private void fail(){
        if(!active(version))return;
        cancel();retryButton.setVisibility(View.VISIBLE);
    }
    private void install(){
        if(script==null)try(InputStream in=view.getContext().getAssets().open("site-text.js")){
            ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[4096];int n;
            while((n=in.read(buf))!=-1)out.write(buf,0,n);
            script=new String(out.toByteArray(),StandardCharsets.UTF_8);
        }catch(IOException e){fail();return;}
        int stamp=version;
        // ProjectUrl restricts host to ASCII domain characters. No path or query is interpolated.
        String origin="window===top && location.origin==='https://"+host+"'",key=UUID.randomUUID().toString();
        guard=origin+" && window.__xgitSite && window.__xgitSite.key==='"+key+"' && window.__xgitSite.";
        view.evaluateJavascript(origin+" && ("+script+"\n)('"+key+"','"+mode+"')",ok->{
            if(!active(stamp))return;
            if(!"true".equals(ok)){guard=null;fail();return;}
            ui.postDelayed(poll,120);
        });
    }
    private void pull(){
        int stamp=version;
        if(!active(stamp)||mode.equals("original")||guard==null||ticket!=null)return;
        if(!view.isShown()||!view.hasWindowFocus()){ui.postDelayed(poll,1500);return;}
        ui.postDelayed(timeout,90000);
        view.evaluateJavascript(guard+"pull()",raw->{
            if(!active(stamp))return;
            try{
                TranslationBatch input=new TranslationBatch(raw);
                if(input.count==0){ui.removeCallbacks(timeout);last=null;ui.postDelayed(poll,850);return;}
                if(input.body.equals(last)||++requests>300){fail();return;}
                last=input.body;expected=input.count;ticket=UUID.randomUUID().toString();
                translate.accept(ticket,input.body);
            }catch(Exception e){fail();}
        });
    }
    void accept(String id,String output){
        int stamp=version;
        if(ticket==null||!ticket.equals(id)||!active(stamp))return;
        ticket=null;
        try{
            view.evaluateJavascript(guard+"accept("+TranslationBatch.reply(output,expected)+")",ok->{
                if(!active(stamp))return;
                if(!"true".equals(ok)){fail();return;}
                ui.removeCallbacks(timeout);ui.postDelayed(poll,180);
            });
        }catch(Exception e){fail();}
    }
}
